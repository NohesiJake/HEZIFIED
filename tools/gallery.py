"""Organize real offline rendering outputs into the HEZIFIED preview gallery."""
import argparse
import base64
import html
import json
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
PREVIEW = ROOT / 'preview'
LAYOUTS = ['phantom', 'apex', 'velocity', 'stealth', 'circuit']

def copy(src, folder, name=None):
    folder.mkdir(parents=True, exist_ok=True)
    if not src.is_file(): raise FileNotFoundError(src)
    shutil.copy2(src, folder / (name or src.name))

def create(output, standalone=None):
    folders = {}
    def group(number, name):
        p = output / f'{number:02d}_{name}'
        p.mkdir(parents=True, exist_ok=True)
        folders[name] = p
        return p
    upstream = group(1, 'Upstream_Reference')
    if (PREVIEW / 'upstream' / 'upstream.png').exists(): copy(PREVIEW / 'upstream' / 'upstream.png', upstream)
    if (PREVIEW / 'upstream' / 'upstream-1.1.5.png').exists(): copy(PREVIEW / 'upstream' / 'upstream-1.1.5.png', upstream)
    for i, layout in enumerate(LAYOUTS, 2):
        target = group(i, 'HEZIFIED_' + layout.title())
        copy(PREVIEW / 'layouts' / (layout + '.png'), target, 'comparison.png')
        for scenario in sorted((PREVIEW / 'scenarios').glob('*')):
            if (scenario / (layout + '.png')).is_file(): copy(scenario / (layout + '.png'), target, scenario.name + '.png')
    settings = group(7, 'Settings')
    for f in ('settings-layout-picker.png','settings-quick.png','settings-appearance.png','settings-display-profile.png','settings-gauge-picker.png'):
        if (PREVIEW / 'validation' / f).is_file(): copy(PREVIEW / 'validation' / f, settings)
    for number, kind, name in [(8,'id7','ID7_Cluster'), (9,'id8','ID8_Cluster'), (10,'hud','HUD')]:
        target = group(number,name)
        for layout in LAYOUTS:
            copy(PREVIEW / 'clusters' / (kind+'-'+layout+'.png'),target)
            if kind == 'id8':
                copy(PREVIEW / 'clusters' / ('id8-wide-'+layout+'.png'),target)
                copy(PREVIEW / 'clusters' / ('id8-big-'+layout+'.png'),target)
                for state in ('shift','missing'):
                    f='id8-'+state+'-'+layout+'.png'
                    if (PREVIEW / 'clusters' / f).is_file(): copy(PREVIEW / 'clusters' / f,target)
            if kind == 'hud' and (PREVIEW / 'clusters' / ('hud-shift-'+layout+'.png')).is_file():
                copy(PREVIEW / 'clusters' / ('hud-shift-'+layout+'.png'),target)
        if kind=='id8':
            for f in sorted((PREVIEW/'clusters').glob('legacy-id8-*.png')): copy(f,target)
        if kind=='id7':
            for f in sorted((PREVIEW/'clusters').glob('legacy-id7-*-bitmap.png')): copy(f,target)
    logger = group(11,'Datalogger'); copy(PREVIEW / 'validation' / 'datalogger.png',logger)
    tuning = group(12,'Tune_Analyser'); copy(PREVIEW / 'validation' / 'tune-analyser.png',tuning)
    pages = group(13,'Additional_Pages')
    for f in ('exhaust','engine-live','thermals','fuel-ignition','fuel-mix','faults','dashboard-no-data','sensors','startup-frame'):
        if (PREVIEW / 'validation' / (f+'.png')).is_file(): copy(PREVIEW / 'validation' / (f+'.png'),pages)
    for f in sorted((PREVIEW/'clusters').glob('pull-report-*.png')): copy(f,pages)
    for test_name in ('test_secondary_screens','test_secondary_render','test_displays'):
        for f in sorted((PREVIEW/'tests'/test_name).glob('*.png')):
            copy(f,pages,test_name.replace('test_','')+'-'+f.name)
    icons = group(14,'Application_Icons'); copy(ROOT / 'apps' / 'hezified' / 'icon.png', icons)
    compare = group(15,'Before_And_After'); copy(PREVIEW / 'layouts' / 'compare.png',compare,'all-five.png');
    if (upstream / 'upstream.png').exists(): copy(upstream / 'upstream.png',compare,'original.png')
    copy(PREVIEW / 'layouts' / 'phantom.png',compare,'hezified.png')
    if (PREVIEW / 'before' / 'phantom.png').is_file(): copy(PREVIEW/'before'/'phantom.png',compare,'hezified-v0.1.0.png')
    if (PREVIEW / 'before' / 'compare.png').is_file(): copy(PREVIEW/'before'/'compare.png',compare,'all-five-v0.1.0.png')
    offline=output/'16_Offline_Log_Tools'
    if (PREVIEW/'replay'/'index.html').is_file(): shutil.copytree(PREVIEW/'replay',offline/'replay',dirs_exist_ok=True)
    if (PREVIEW/'comparison.html').is_file(): copy(PREVIEW/'comparison.html',offline,'comparison.html')
    html_parts = ['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HEZIFIED preview gallery</title>',
                  '<style>body{margin:0;background:#080d16;color:#e8eef5;font:16px system-ui}main{max-width:1500px;margin:auto;padding:24px}h1{margin:0 0 6px;color:#0088ff}h2{margin-top:30px}p{color:#a7b9ce}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}.card{background:#101b29;border:1px solid #26394d;border-radius:8px;padding:8px}.card img,.picker img{width:100%;height:auto;display:block}.card a,a{color:#64b5ff;text-decoration:none}.caption{padding:8px}.controls{display:flex;gap:14px;margin:12px 0;flex-wrap:wrap}select{font:inherit;background:#142536;color:#e8eff7;border:1px solid #394e64;padding:8px;border-radius:5px}.picker{background:#0b1520;padding:12px;border:1px solid #26394d}.comparison{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}.comparison img{width:100%}</style><main><h1>HEZIFIED</h1><p>Native application preview renders · synthetic fixture, no vehicle data. Select an image to view its full resolution.</p>']
    scenarios=sorted({p.stem for p in folders['HEZIFIED_Phantom'].glob('*.png')})
    options=''.join('<option value="'+html.escape(v)+'">'+html.escape(v.replace('-',' ').title())+'</option>' for v in scenarios)
    layout_options=''.join(f'<option>{v}</option>' for v in LAYOUTS)
    html_parts.append('<section class="picker"><h2>Explore cockpit designs</h2><div class="controls">'
                      '<label>Surface <select id="surface"><option value="dash">Dashboard</option><option value="id7">ID7</option><option value="id8">ID8</option><option value="hud">HUD</option></select></label>'
                      '<label>Layout <select id="layout">'+layout_options+'</select></label>'
                      '<label>Scenario <select id="scenario">'+options+'</select></label>'
                      '<label>ID8 size <select id="size"><option value="">Compact</option><option value="wide-">Wide</option><option value="big-">Large</option></select></label>'
                      '</div><img id="selected" alt="Selected HEZIFIED native display"></section>')
    html_parts.append('<h2>Before and after</h2><div class="comparison">')
    for name,label in [('original.png','Queensland Motorsport 1.1.8'),('hezified-v0.1.0.png','HEZIFIED 0.1.0-beta'),('hezified.png','HEZIFIED 0.2.0-beta')]:
        if (compare/name).is_file():
            relative=(compare/name).relative_to(output).as_posix()
            html_parts.append(f'<div><p>{label}</p><img data-asset="{relative}" alt="{label}"></div>')
    html_parts.append('</div>')
    log_links=[]
    if (offline/'replay'/'index.html').is_file(): log_links.append('<a href="16_Offline_Log_Tools/replay/index.html">Synthetic log replay</a>')
    if (offline/'comparison.html').is_file(): log_links.append('<a href="16_Offline_Log_Tools/comparison.html">Synthetic log comparison</a>')
    if log_links: html_parts.append('<p id="offline-links">'+' · '.join(log_links)+'</p>')
    assets={}
    for name, folder in folders.items():
        html_parts.append('<h2>'+html.escape(name.replace('_',' '))+'</h2><div class="grid">')
        for png in sorted(folder.glob('*.png')):
            relative = png.relative_to(output).as_posix()
            assets[relative]=relative
            html_parts.append(f'<div class="card"><a data-link="{relative}"><img loading="lazy" data-asset="{relative}" alt="{html.escape(png.stem)}"><div class="caption">{html.escape(png.stem.replace("-"," "))}</div></a></div>')
        html_parts.append('</div>')
    html_parts.append('</main>')
    script="""<script>
const assets=__ASSETS__, $=id=>document.getElementById(id);
for(const img of document.querySelectorAll('[data-asset]'))img.src=assets[img.dataset.asset];
for(const link of document.querySelectorAll('[data-link]'))link.href=assets[link.dataset.link];
const choices=['phantom','apex','velocity','stealth','circuit'];
const dashScenarios=Array.from($('scenario').options).map(option=>option.value);
function scenariosForSurface(){
  const surface=$('surface').value;
  const supported=surface==='dash'?dashScenarios:surface==='id8'?['comparison','shift','missing']:surface==='hud'?['comparison','shift']:['comparison'];
  $('scenario').replaceChildren(...supported.map(value=>{const option=document.createElement('option');option.value=value;option.textContent=value.replaceAll('-',' ');return option;}));
  $('scenario').value='comparison';
}
function render(){
  const surface=$('surface').value,l=$('layout').value,scenario=$('scenario').value,size=$('size').value;
  $('scenario').disabled=surface==='id7';$('size').disabled=surface!=='id8'||scenario!=='comparison';
  let key='';
  if(surface==='dash')key=String(choices.indexOf(l)+2).padStart(2,'0')+'_HEZIFIED_'+l.charAt(0).toUpperCase()+l.slice(1)+'/'+scenario+'.png';
  if(surface==='id7')key='08_ID7_Cluster/id7-'+l+'.png';
  if(surface==='id8')key='09_ID8_Cluster/id8-'+(scenario==='comparison'?size:scenario+'-')+l+'.png';
  if(surface==='hud')key='10_HUD/hud-'+(scenario==='shift'?'shift-':'')+l+'.png';
  if(assets[key])$('selected').src=assets[key];
}
for(const id of ['layout','size','scenario'])$(id).onchange=render;
$('surface').onchange=()=>{scenariosForSurface();render();};
$('scenario').value='comparison';render();
</script>"""
    page='\n'.join(html_parts)
    (output/'index.html').write_text(page+'\n'+script.replace('__ASSETS__',json.dumps(assets)),encoding='utf-8')
    if standalone:
        embedded={key:'data:image/png;base64,'+base64.b64encode((output/key).read_bytes()).decode('ascii') for key in assets}
        offline_page=page.replace('<p id="offline-links">'+' · '.join(log_links)+'</p>','<p>Interactive log tools are included in the preview ZIP.</p>') if log_links else page
        standalone.parent.mkdir(parents=True,exist_ok=True)
        standalone.write_text(offline_page+'\n'+script.replace('__ASSETS__',json.dumps(embedded,separators=(',',':'))),encoding='utf-8')

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('output', nargs='?', type=Path, default=PREVIEW/'gallery')
    p.add_argument('--standalone', type=Path, help='self-contained HTML with embedded preview assets')
    args=p.parse_args()
    create(args.output,args.standalone)
