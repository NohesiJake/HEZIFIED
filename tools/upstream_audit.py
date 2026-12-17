"""Generate a versioned contract and three-way inventory from pinned Git archives."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL = '2e781ad2e585e949cdf741b1df25ab8998536452'
UPDATED = 'b294426c20adce0ac29802c72cec14c031d1bcef'
BETA = 'e442ba11cf197da7e29f320793ec1e539845dd9f'
APP = 'apps/qm_motorsport/'
HX = 'apps/hezified/'
TEXT_EXTENSIONS = {'.js', '.json', '.md', '.py', '.txt', '.tsv', '.conf', '.patch', '.sh', '.toml', '.yml'}


def read_archive(file, upstream=False):
    with ZipFile(file) as source:
        if source.testzip() is not None:
            raise ValueError(f'Corrupt archive: {file.name}')
        return {(name.replace(APP, HX, 1) if upstream and name.startswith(APP) else name): source.read(name)
                for name in source.namelist() if not name.endswith('/')}


def normalized(name, blob):
    if blob is None:
        return None
    if Path(name).suffix in TEXT_EXTENSIONS or Path(name).name in ('LICENSE', '.gitignore'):
        return blob.decode('utf-8-sig').replace('\r\n', '\n').replace('\r', '\n').encode()
    return blob


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def settings_contract(setting):
    result = {k: v for k, v in setting.items() if k not in ('label', 'description', 'options')}
    if 'options' in setting:
        result['options'] = [v[0] if isinstance(v, list) else v for v in setting['options']]
    return result


def spec(files):
    return json.loads(files[HX + 'app.json'].decode('utf-8-sig'))


def stats(files):
    app = spec(files)
    settings = app['settings']
    return {'files': len(files), 'settings': len(settings),
            'option_ids': sum(len(s.get('options', [])) for s in settings),
            'numeric_steps': sum(len(s.get('steps', [])) for s in settings),
            'signal_groups': len(app['signals']),
            'screen_buttons': sum(len(s.get('buttons', [])) for s in app['screens']),
            'hmi_targets': app['mguHmi'],
            'dependencies': app.get('requires', {}),
            'app_js_modules': sum(key.startswith(HX) and key.endswith('.js') for key in files)}


def compare(a, b, name):
    if a == b:
        return 'identical'
    if a is None:
        return 'added'
    if b is None:
        return 'removed'
    if normalized(name, a) == normalized(name, b):
        return 'formatting only'
    return 'changed'


def classify(old, new, beta, final, name):
    change = compare(old, new, name)
    beta_state = compare(old, beta, name)
    final_state = compare(new, final, name)
    if new is None and final is not None:
        classification = 'intentional HEZIFIED customization'
    elif name in (HX + 'qm_logo.js', HX + 'qm_xmas_mesh.js'):
        classification = 'intentional HEZIFIED artwork replacement'
    elif name == 'tools/qm-cluster-bg/cluster-render.d/qm.conf':
        classification = 'intentional HEZIFIED renderer ownership configuration replacement'
    elif new is not None and final is None:
        classification = 'requires review (upstream file absent)'
    elif final_state in ('identical', 'formatting only'):
        classification = final_state
    elif change == 'changed' or change == 'added':
        classification = 'improved functionality; adapted upstream integration, hardware verification pending'
    else:
        classification = 'intentional HEZIFIED customization; preserved-function checks and hardware qualification required'
    return {'qm_1_1_5_to_1_1_8': change, 'qm_1_1_5_to_hezified_beta': beta_state,
            'qm_1_1_8_to_candidate': final_state, 'classification': classification}


def make_contract(new, baseline):
    app = spec(new)
    config_hash = digest(json.dumps(app['config'], sort_keys=True, separators=(',', ':')).encode())
    logger = normalized(HX + 'qm_logger.js', new[HX + 'qm_logger.js']).decode()
    channels = logger.split('const CHANNELS = [', 1)[1].split('const PRESETS', 1)[0]
    return {
        'upstream': 'https://github.com/schnimo/qm-apps/commit/' + UPDATED,
        'upstream_version': app['version'], 'id': app['id'],
        'requires': app['requires'], 'mguHmi': app['mguHmi'],
        'settings': [settings_contract(s) for s in app['settings']],
        'signals': app['signals'],
        'screens': [{k: v for k, v in screen.items() if k != 'title'} for screen in app['screens']],
        'config_sha256': config_hash, 'config': app['config'],
        'faults_behavior_sha256': digest(normalized(HX + 'qm_faults.js', new[HX + 'qm_faults.js']).split(b'/* ---------------- the page ---------------- */', 1)[0]),
        'diagnostic_and_feature_source_hashes': {
            name: digest(normalized(name, new[name])) for name in baseline['diagnostic_and_feature_source_hashes']},
        'kit_hashes': {name: digest(normalized(name, new[name])) for name in baseline['kit_hashes']},
        'logger_channels_sha256': digest(channels.encode()),
        'app_module_hashes': {name[len(HX):]: digest(normalized(name, source))
                              for name, source in new.items() if name.startswith(HX) and name.endswith('.js')},
        'counts': stats(new),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('qm_115', type=Path)
    parser.add_argument('qm_118', type=Path)
    parser.add_argument('hezified_beta', type=Path)
    parser.add_argument('--candidate', type=Path, help='optional final committed source archive')
    args = parser.parse_args()
    old, new = read_archive(args.qm_115, True), read_archive(args.qm_118, True)
    beta = read_archive(args.hezified_beta)
    candidate = read_archive(args.candidate) if args.candidate else beta
    baseline = json.loads((ROOT / 'tests/upstream-contract.json').read_text(encoding='utf-8'))
    frozen = make_contract(new, baseline)
    (ROOT / 'tests/upstream-1.1.8-contract.json').write_text(json.dumps(frozen, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    names = sorted(set(old) | set(new) | set(beta) | set(candidate))
    report = {'commits': {'qm_1_1_5': ORIGINAL, 'qm_1_1_8': UPDATED, 'hezified_beta': BETA},
              'counts': {key: stats(value) for key, value in [('qm_1_1_5', old), ('qm_1_1_8', new),
                                                              ('hezified_beta', beta), ('candidate', candidate)]},
              'files': {name: classify(old.get(name), new.get(name), beta.get(name), candidate.get(name), name)
                        for name in names}}
    (ROOT / 'docs/upstream-file-audit.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print(json.dumps(report['counts'], indent=2))
    print('Three-way audit:', len(names), 'normalized paths')


if __name__ == '__main__':
    main()
