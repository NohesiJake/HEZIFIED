"""Organize real offline rendering outputs into the HEZIFIED preview gallery."""
import argparse
import html
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
PREVIEW = ROOT / 'preview'
LAYOUTS = ['phantom', 'apex', 'velocity', 'stealth', 'circuit']

def copy(src, folder, name=None):
    folder.mkdir(parents=True, exist_ok=True)
    if not src.is_file(): raise FileNotFoundError(src)
    shutil.copy2(src, folder / (name or src.name))

def create(output):
    folders = {}
    def group(number, name):
        p = output / f'{number:02d}_{name}'
        p.mkdir(parents=True, exist_ok=True)
        folders[name] = p
        return p
    upstream = group(1, 'Upstream_Reference')
    if (PREVIEW / 'upstream' / 'upstream.png').exists(): copy(PREVIEW / 'upstream' / 'upstream.png', upstream)
    for i, layout in enumerate(LAYOUTS, 2):
        target = group(i, 'HEZIFIED_' + layout.title())
        copy(PREVIEW / 'layouts' / (layout + '.png'), target, 'comparison.png')
        for scenario in sorted((PREVIEW / 'scenarios').glob('*')):
            if (scenario / (layout + '.png')).is_file(): copy(scenario / (layout + '.png'), target, scenario.name + '.png')
    settings = group(7, 'Settings')
    for f in ('settings-layout-picker.png','settings-quick.png','settings-appearance.png'): copy(PREVIEW / 'validation' / f, settings)
    for number, kind, name in [(8,'id7','ID7_Cluster'), (9,'id8','ID8_Cluster'), (10,'hud','HUD')]:
        target = group(number,name)
        for layout in LAYOUTS:
            copy(PREVIEW / 'clusters' / (kind+'-'+layout+'.png'),target)
            if kind == 'id8':
                copy(PREVIEW / 'clusters' / ('id8-wide-'+layout+'.png'),target)
                copy(PREVIEW / 'clusters' / ('id8-big-'+layout+'.png'),target)
    logger = group(11,'Datalogger'); copy(PREVIEW / 'validation' / 'datalogger.png',logger)
    tuning = group(12,'Tune_Analyser'); copy(PREVIEW / 'validation' / 'tune-analyser.png',tuning)
    pages = group(13,'Additional_Pages')
    for f in ('exhaust','engine-live','thermals','fuel-ignition','fuel-mix','faults','dashboard-no-data'): copy(PREVIEW / 'validation' / (f+'.png'),pages)
    icons = group(14,'Application_Icons'); copy(ROOT / 'apps' / 'hezified' / 'icon.png', icons)
    compare = group(15,'Before_And_After'); copy(PREVIEW / 'layouts' / 'compare.png',compare,'all-five.png');
    if (upstream / 'upstream.png').exists(): copy(upstream / 'upstream.png',compare,'original.png')
    copy(PREVIEW / 'layouts' / 'phantom.png',compare,'hezified.png')
    html_parts = ['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HEZIFIED preview gallery</title>',
                  '<style>body{margin:0;background:#080d16;color:#e8eef5;font:16px system-ui}main{max-width:1500px;margin:auto;padding:24px}h1{margin:0 0 6px;color:#64b5ff}h2{margin-top:30px}p{color:#a7b9ce}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}.card{background:#101b29;border:1px solid #26394d;border-radius:8px;padding:8px}.card img{width:100%;height:auto;display:block}.card a{color:#64b5ff;text-decoration:none}.caption{padding:8px}</style><main><h1>HEZIFIED</h1><p>Native application preview renders · synthetic fixture, no vehicle data. Select an image to view its full resolution.</p>']
    for name, folder in folders.items():
        html_parts.append('<h2>'+html.escape(name.replace('_',' '))+'</h2><div class="grid">')
        for png in sorted(folder.glob('*.png')):
            relative = png.relative_to(output).as_posix()
            html_parts.append(f'<div class="card"><a href="{html.escape(relative)}"><img loading="lazy" src="{html.escape(relative)}" alt="{html.escape(png.stem)}"><div class="caption">{html.escape(png.stem.replace("-"," "))}</div></a></div>')
        html_parts.append('</div>')
    html_parts.append('</main>')
    (output/'index.html').write_text('\n'.join(html_parts),encoding='utf-8')

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('output', nargs='?', type=Path, default=PREVIEW/'gallery')
    create(p.parse_args().output)
