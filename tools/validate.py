"""Offline release validation. Use --package with a locally supplied BMW SDK."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
APP_ID = 'hezified'
APP = ROOT / 'apps' / APP_ID
STAGE = ROOT / 'dist' / APP_ID
VERSION = '0.5.4'
RELEASE_VERSION = '0.5.4'

def read(path):
    return path.read_text(encoding='utf-8-sig')

def load(path):
    return json.loads(read(path))

def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()

def require(condition, description):
    if not condition:
        raise AssertionError(description)

def run(*args):
    subprocess.run([str(a) for a in args], cwd=ROOT, check=True)

def contract(s):
    result = {k: v for k, v in s.items() if k not in ('label', 'description', 'options')}
    if 'options' in s:
        result['options'] = [o[0] if isinstance(o, list) else o for o in s['options']]
    return result

def validate_source():
    spec = load(APP / 'app.json')
    baseline = load(ROOT / 'tests' / 'upstream-contract.json')
    upstream = load(ROOT / 'tests' / 'upstream-1.1.8-contract.json')
    require(baseline['upstream_version'] == '1.1.5' and upstream['upstream_version'] == '1.1.8', 'pinned upstream contracts')
    for key in ('settings', 'signals', 'screens', 'logger_channels_sha256'):
        require(upstream[key] == baseline[key], f'baseline and 1.1.8 {key} comparison')
    require(spec['id'] == APP_ID and spec['id'] != upstream['id'], 'independent app ID')
    require(spec['title'] == 'HEZIFIED' and spec['version'] == VERSION and spec['releaseVersion'] == RELEASE_VERSION, 'release identity and Store-compatible version')
    require(re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,63}', spec['id']) is not None and re.fullmatch(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)', spec['version']) is not None, 'MGU Store source validates numeric x.y.z versions and lowercase IDs')
    require(spec['loggingId'] == 'HZ01', 'existing HEZIFIED logging ID')
    require(spec['requires'] == upstream['requires'], 'original dependency contract')
    require(spec['mguHmi'] == upstream['mguHmi'], 'ID7 and ID8 declared')
    require(spec['signals'] == upstream['signals'], 'original SOME/IP signal contract changed')
    require(sha(json.dumps(spec.get('config'), sort_keys=True, separators=(',', ':'))) == upstream['config_sha256'], '1.1.8 diagnostic and scaling config changed')
    screens = [{k: v for k, v in s.items() if k != 'title'} for s in spec['screens']]
    require(screens == upstream['screens'], 'original screen and button contract changed')
    settings = {s['key']: contract(s) for s in spec['settings']}
    require(len(settings) == len(spec['settings']), 'duplicate setting keys')
    us_defaults = {'tempUnit':'f','speedUnit':'mph','powerUnit':'hp','torqueUnit':'lbft'}
    # Explicit new-install/reset defaults only. Historical keys, option
    # order and saved values stay valid through the normal Settings loader.
    gauge_defaults = {
        **{'dashGauge'+suffix: ('gearbox', 'egs') for suffix in
           ('Phantom','Apex','Velocity','Stealth','Circuit','Drag','Twin','Trace')},
        **{'dashGauge'+suffix: ('boost', 'boostActual') for suffix in
           ('Twinpro','Racepro','Vector','Halo')},
        'traceChannel': ('boost', 'boostActual')
    }
    for key, (previous, current) in gauge_defaults.items():
        item = settings[key]
        require(item['default'] == current and {previous, current} <= set(item['options']),
                f'preserve historical option and use measured default for {key}')
    def gauge_default(prior, field, old):
        if field != 'default' or prior['key'] not in gauge_defaults:
            return old
        previous, current = gauge_defaults[prior['key']]
        require(old == previous, f"unexpected prior gauge default for {prior['key']}")
        return current
    default_overrides = {**us_defaults, 'clusterDesign': 'hezified', 'clusterTheme7': 'car', 'clusterMode': 'menu', 'popupStart': False, 'popups': False, 'statsShare': 'off'}
    require('demo' not in settings and 'vehicleSession' not in settings and settings['hezifiedActive']['default'] is True, 'production startup')
    for old in upstream['settings']:
        if old['key'] == 'demo': continue
        key = old['key']
        require(key in settings, f'missing upstream setting {key}')
        new = settings[key]
        for k, v in old.items():
            if k == 'options':
                require(all(value in new[k] for value in v), f'missing original option in {key}')
            elif k == 'default' and key in default_overrides:
                require(new.get(k) == default_overrides[key], f'unexpected beta default for {key}')
            else:
                require(new.get(k) == v, f'changed upstream setting {key}.{k}')
    for prior in load(ROOT / 'tests' / 'v020-settings.json'):
        if prior['key'] in ('demo','vehicleSession'): continue
        item = settings[prior['key']]
        for key, old in prior.items():
            if key=='default' and prior['key'] in us_defaults:
                require(old in item['options'], 'legacy unit no longer selectable')
                old=us_defaults[prior['key']]
            old = gauge_default(prior, key, old)
            require((item[key][:len(old)] == old if key=='options' else item[key]==old), f"0.2 migration contract: {prior['key']}.{key}")
    for prior in load(ROOT / 'tests' / 'v030-settings.json'):
        if prior['key'] in ('demo','vehicleSession'): continue
        item = settings[prior['key']]
        for key, old in prior.items():
            if key=='default' and prior['key'] in us_defaults:
                require(old in item['options'], 'legacy unit no longer selectable')
                old=us_defaults[prior['key']]
            old = gauge_default(prior, key, old)
            require((item[key][:len(old)] == old if key=='options' else item[key]==old), f"0.3 migration contract: {prior['key']}.{key}")
    previous = load(ROOT / 'tests' / 'v031-settings.json')
    require(len(previous)==149 and sum(len(s.get('options', [])) for s in previous)==586, 'complete v0.3.1 settings baseline')
    for prior in previous:
        if prior['key'] in ('demo','vehicleSession'): continue
        item = settings[prior['key']]
        for key, old in prior.items():
            if key=='default' and prior['key'] in us_defaults:
                require(old in item['options'], 'legacy unit no longer selectable')
                old=us_defaults[prior['key']]
            old = gauge_default(prior, key, old)
            require((item[key][:len(old)] == old if key=='options' else item[key]==old), f"0.3.1 migration contract: {prior['key']}.{key}")
    for name in settings['playLayout']['options']:
        for prefix in ('dashGauge','dashAux','dashAccent'):
            item = settings[prefix+name.title()]
            require(item['default'] in item['options'], 'slot default')
        for key in ('clusterTheme7','clusterDesign'):
            require('hez_'+name in settings[key]['options'], 'missing independent display')
    require(settings['playLayout']['options'] == ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo'], 'twelve selectable layouts')
    require(settings['arm']['default'] == 'off' and settings['tuner']['default'] == 'off' and settings['wheelHold']['default'] == 'off', 'control features must start disarmed')
    # Pull and tune analysis are intentionally upgraded in 0.2.0. Dedicated
    # regression tests cover them; transport, write allowlists and safety
    # modules remain byte-identical after normalizing line endings. DEV03
    # intentionally strengthens the scanner orchestration (see docs/DEV03.md).
    # The two pinned identity-minimization changes below preserve adapters,
    # selection, authorization and write handling.
    upgraded_analysis = {'apps/hezified/qm_pull.js', 'apps/hezified/qm_tune.js', 'apps/hezified/qm_faults.js'}
    # Privacy edits have their own exact pins. Check both sides so a change
    # to a protected controller or to the baseline itself cannot pass silently.
    privacy_revisions = {
        'apps/hezified/controller.js': (
            '3dba9dfea888c926a9c3dae2a100beae8b72110c85d79d690c426d8bc6562d47',
            'd301c4a46add487ce57b0fa1ae58931bf8974fb0b98bb2fd61fa68160337617c'),
        'apps/hezified/diaglink.js': (
            '86ff10bd940e73e821fa5d9976edaf356622267d2ec2bd7ccdc68a7d345b8194',
            'a74119d137c87ef749f341a9d773332d7e3ac248d89a8b248f0d279fb83f033f'),
    }
    for filename, expected in {**upstream['diagnostic_and_feature_source_hashes'], **upstream['kit_hashes']}.items():
        if filename in privacy_revisions:
            original, reviewed = privacy_revisions[filename]
            require(original == expected, f'guarded code changed in baseline: {filename}')
            expected = reviewed
        if filename not in upgraded_analysis:
            require(sha(read(ROOT / filename)) == expected, f'original guarded code changed: {filename}')
    fault_behavior = read(APP / 'qm_faults.js').split('/* ---------------- the page ---------------- */', 1)[0]
    # Preserve the upstream contract and its exact request allowlist. A
    # return to the old unguarded implementation must also fail validation.
    require(upstream['faults_behavior_sha256'] == 'd9ffc8f1087a16b27db0ddebb7b0ee9b70a8fd4fdbd1b811b811a07c22889fe9',
            'upstream fault read/clear reference changed')
    require(sha(fault_behavior.split('const SHARED =', 1)[0]) ==
            'f2f4da5ded58d39884f630ca5f2e8792ce232700d66c7c86b655f7611a6ba731',
            'original fault read/clear allowlist changed')
    require(sha(fault_behavior) == '2c60545292f8f1914b3bd8dd00def461b837221b3358071fbd5b6e0894b324ec',
            'guarded fault read/clear implementation changed')
    block = read(APP / 'qm_logger.js').split('const CHANNELS = [', 1)[1].split('const PRESETS', 1)[0]
    require(sha(block) == upstream['logger_channels_sha256'], 'original logger channels or precision changed')
    require("'HEZIFIED_logs'" in read(APP / 'qm_logger.js'), 'USB export directory must be independent')
    require('QM_logs' not in read(APP / 'qm_logger.js'), 'legacy USB export conflict')
    require('ctx.spec.id' in read(APP / 'qm_cluster.js'), 'cluster owner must use installed app ID')
    require('qm_motorsport' not in read(APP / 'qm_strip.js'), 'old overlay app ID must not be used')
    catalog = load(ROOT / 'mgu-repo.json')
    require(catalog['schema'] == 1 and catalog['apps']['path'] == 'apps/*', 'Store repository tree structure')
    require(catalog['apps']['manifest'] == 'app.json' and catalog['apps']['build']['args'] == ['{id}'], 'Store build entry point')
    require(catalog['apps']['build']['output'] == 'dist/{id}@{version}.tgz', 'Store build output pattern')
    require((APP / 'icon.png').stat().st_size <= 128 * 1024, 'Store icon <= 128 KiB')
    comp = catalog['components'][0]
    require(comp['id'] == 'hezified-cluster-bg' and comp['mguHmi'] == ['ID8'], 'separate optional background component')
    conf = read(ROOT / comp['path'] / 'cluster-render.d' / 'hezified.conf')
    require('id8_hzified' in conf and 'id8_qm' not in conf and '4320471' not in conf and '0x4d475500471' not in conf, 'QM target/scene/content ID conflict')
    for key in ('playLayout', 'clusterWidget', 'hud', 'statsShare'):
        require(key in settings, f'missing setting {key}')
    print(f'Parity contract passed: {len(upstream["settings"])} baseline settings including retired demo, {sum(len(s.get("options", [])) for s in upstream["settings"])} option IDs, {len(spec["signals"])} interfaces, updated 1.1.8 config, original allowlists and guarded fault scanner.', flush=True)

def validate_build(package, full_gallery=False):
    for path in sorted(APP.glob('*.js')):
        run('node', '--check', path)
    run(sys.executable, 'kit/tools/build.py', '--preview-only', APP_ID)
    staged = load(STAGE / 'source' / 'javascript' / 'kit' / 'app-spec.json')
    require(staged['id'] == APP_ID and staged['version'] == VERSION, 'staged identity does not match release')
    # Host Node can execute syntax that is outside the Store runtime contract.
    run('node', '--expose-internals', 'tools/check_store_runtime.js', STAGE / 'source/javascript')
    run('node', 'kit/tools/test_diag_sleep_guard.js')
    run('node', 'tools/preview_layouts.js', STAGE, 'preview/layouts')
    overview = (ROOT / 'preview/layouts/compare.png').read_bytes()
    layouts = next(x['options'] for x in staged['settings'] if x['key'] == 'playLayout')
    require(int.from_bytes(overview[20:24], 'big') >= ((len(layouts)+1)//2)*550+200,
            'overview must fit every dashboard and the footer')
    run('node', 'tools/preview_cluster.js', STAGE, 'preview/clusters')
    run('node', 'tools/test_play.js', STAGE, 'preview/validation')
    run(sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py')
    for test in sorted((ROOT / 'tests').glob('test_*.js')):
        if test.stem == 'test_profile_navigation':
            for platform in ('ID7', 'ID8'):
                run('node', test, STAGE, platform)
        else:
            run('node', test, STAGE, ROOT/'preview'/'tests'/test.stem)
    run(sys.executable, 'tools/offline_preview.py')
    if full_gallery:
        fixtures = load(ROOT / 'tests/telemetry-fixtures.json')
        for scenario in fixtures:
            run('node', 'tools/display_matrix.js', STAGE, 'preview/matrix', scenario)
            run('node', 'tools/telemetry_gallery.js', STAGE, 'preview/centers/' + scenario, scenario)
            if scenario != 'comparison':
                run('node', 'tools/preview_layouts.js', STAGE, 'preview/scenarios/' + scenario, scenario)
    for name in ('phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo', 'compare'):
        require((ROOT / 'preview' / 'layouts' / (name + '.png')).stat().st_size > 1000, f'missing dashboard render {name}')
    if package:
        require(all((ROOT / 'oap-sdk' / name).is_file() for name in ('index.js', 'package.json')), 'SDK unavailable; obtain it from the vehicle you own')
        run(sys.executable, 'kit/tools/build.py', APP_ID)
        require((ROOT / 'dist' / f'{APP_ID}@{VERSION}.tgz').is_file(), 'installable package missing')
    else:
        print('Offline build passed. Installable SDK-linked package remains a separate validation.', flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--package', action='store_true', help='also build an installable package with a locally provided SDK')
    parser.add_argument('--source-only', action='store_true', help='validate pinned static contracts only')
    parser.add_argument('--full-gallery', action='store_true', help='render every deterministic dashboard scenario')
    args = parser.parse_args()
    validate_source()
    if not args.source_only:
        validate_build(args.package,args.full_gallery)
