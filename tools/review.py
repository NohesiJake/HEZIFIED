"""Build self-contained review pages. Only whitelisted synthetic render folders are read."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import struct
import re

ROOT = Path(__file__).resolve().parents[1]
P = ROOT/'preview'
SETTINGS = {s['key']:s for s in json.loads((ROOT/'apps/hezified/app.json').read_text('utf8'))['settings']}
LAYOUTS = [v[0] for v in SETTINGS['playLayout']['options']]
SCENES = list(json.loads((ROOT/'tests/telemetry-fixtures.json').read_text('utf8')))
SIZES = {'dash':(1600,520),'id7':(1920,720),'left':(480,540),'centre':(480,540),'right':(480,540),
         'id8-compact':(600,470),'id8-wide':(780,480),'id8-large':(840,480),'id8-panorama':(1140,480),'hud':(352,203)}
FIT = {'fit-'+n:(2240,896) for n in ('compact','wide','large','panorama')}
OLD = {'dash':'','id7':'id7-','id8-compact':'id8-','id8-wide':'id8-wide-','id8-large':'id8-big-','hud':'hud-'}
PREFIX = 'HEZIFIED-v0.4.2-'
PAGE = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>HEZIFIED · __TITLE__</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#050a12;color:#f4f8ff;font:16px system-ui;font-variant-numeric:tabular-nums}
main{width:min(96%,1860px);margin:26px auto}header,nav,.controls,.caption{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,.caption{justify-content:space-between}h1{font:italic 900 26px system-ui;letter-spacing:3px;margin:0}h1 b{color:#0088ff;font-size:35px;margin-right:12px}
small,footer,.caption,label{color:#a7bfd6;font-size:14px}header small{letter-spacing:1.5px;text-transform:uppercase}
nav{margin:26px 0 18px;gap:5px}button,select{padding:10px 15px;border:1px solid #284058;background:#0d1b2c;color:inherit;font:600 14px system-ui;border-radius:5px;cursor:pointer}
button:hover,button:focus-visible,select:focus{border-color:#7dccff}button.active{background:#0088ff;color:#021120;border-color:#0088ff}
label{display:grid;gap:6px}select{color:#f4f8ff}select:disabled{opacity:.55}.controls{align-items:end}.controls button{margin-left:auto}
.caption{margin:23px 0 9px}.caption strong{font-weight:600;color:#7dccff;letter-spacing:1px}
#grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(580px,100%),1fr))}
figure{margin:0;min-width:0}figcaption{margin-bottom:8px;color:#b2c7dd}section{background:#02060a;border:1px solid #192f46;border-radius:8px;overflow:auto;min-height:205px;display:grid;place-items:center}
img{max-width:100%;height:auto;display:block;cursor:zoom-in}.native img{max-width:none;cursor:zoom-out}
.native{display:block}footer{margin:18px 0;line-height:1.65}a{color:#7dccff}
@media(max-width:700px){main{margin:14px auto}nav{margin:16px 0}button,select{padding:9px;font-size:12px}}
</style>
<main><header><h1><b>H</b>HEZIFIED</h1><small>v0.4.2 &nbsp; / &nbsp; __TITLE__ &nbsp; / &nbsp; Offline simulation</small></header>
<nav id="tabs" aria-label="Dashboard"></nav>
<div class="controls"><label>Display<select id="surface"></select></label><label>Scenario<select id="scene"></select></label>
<label id="otherLabel">Secondary view<select id="other"></select></label><button id="all">Compare layouts</button></div>
<div class="caption"><strong id="label"></strong><span>Click a frame for native pixels</span></div>
<div id="grid"></div><footer id="note"></footer></main><script>
const db=__DB__, $=k=>document.getElementById(k), buttons=[], surfaces={
'dash':'Main dashboard','id7':'iDrive 7 · full panel','left':'iDrive 7 · left','centre':'iDrive 7 · centre','right':'iDrive 7 · right',
'id8-compact':'iDrive 8 · compact','id8-wide':'iDrive 8 · wide','id8-large':'iDrive 8 · large / M','id8-panorama':'iDrive 8 · panorama',
'fit-compact':'Cluster fit · compact','fit-wide':'Cluster fit · wide','fit-large':'Cluster fit · large / M','fit-panorama':'Cluster fit · panorama',
'hud':'HUD','other':'Pro themes, support and secondary screens'};
const layoutName=k=>k.toUpperCase().replace(/PRO$/,' PRO');
const viewName=k=>db.labels[k]||k.replace(/-/g,' ');
let selected=!db.compare&&db.layouts.includes('racepro')?'racepro':db.layouts[0], all=false;
function option(id,k,v){const el=document.createElement('option');el.value=k;el.textContent=v;$(id).append(el);}
for(const k of db.surfaces)option('surface',k,surfaces[k]);
for(const k of db.scenes)option('scene',k,k==='comparison'?'Reference drive':k.replace(/-/g,' ').replace(/^./,s=>s.toUpperCase()));
for(const k of db.other)option('other',k,viewName(k));
for(const k of db.layouts){
 const b=document.createElement('button');b.textContent=layoutName(k);
 b.onclick=()=>{selected=k;all=false;if($('surface').value==='other')$('surface').value='dash';render()};buttons.push(b);$('tabs').append(b);
}
function frame(key,title){
 const id=db.keys[key], el=document.createElement('figure'),cap=document.createElement('figcaption'),box=document.createElement('section'),img=document.createElement('img');
 if(id==null)throw Error('Missing asset '+key);
 cap.textContent=title+'   /   '+db.dims[id];img.alt=title;img.src='data:image/png;base64,'+db.images[id];
 img.onclick=()=>box.classList.toggle('native');box.append(img);el.append(cap,box);$('grid').append(el);
}
function render(){
 const surface=$('surface').value, other=surface==='other', fit=surface.startsWith('fit-');
 $('scene').disabled=fit||other;
 const scene=$('scene').disabled?'comparison':$('scene').value;
 $('otherLabel').style.display=other?'grid':'none';$('grid').replaceChildren();
 $('all').style.display=other||db.compare?'none':'';$('all').textContent=all?'Single layout':'Compare layouts';
 buttons.forEach((b,i)=>b.className=!other&&!all&&db.layouts[i]===selected?'active':'');
 $('label').textContent=(other?'':all?'All layouts':layoutName(selected)+'   /   ')+surfaces[surface];
 if(other)frame('other/'+$('other').value,viewName($('other').value));
 else for(const layout of all?db.layouts:[selected]){
    if(db.compare)frame('old/'+scene+'/'+surface+'/'+layout,db.previousVersion);
    frame(scene+'/'+surface+'/'+layout,db.compare?'v0.4.2':layoutName(layout)+' · '+scene);
 }
 $('note').textContent=(fit?'Schematic fit on the 2240 × 896 canvas. Factory gauges, occlusion and warnings require vehicle checks. ':
 surface==='id7'?'Three native 480 × 540 layers scaled to the 1920 × 720 target. ':
 surface==='hud'?'352 × 203 content. Windshield projection and priority unverified. ':
 surface.includes('panorama')?'Experimental 1140 × 480 normal layout only. ':'')+
 'Synthetic data only. No vehicle connection. '+(db.compare?'Before and after · identical synthetic fixture scenario.':'');
}
for(const k of ['surface','scene','other'])$(k).onchange=render;
$('all').onclick=()=>{all=!all;render()};render();
</script></html>"""

def extra_previews():
    # Only read files produced by the fixture tests. Never traverse app
    # data, exported reports, USB paths or arbitrary tests/ subdirectories.
    for layout in ('racepro','twinpro'):
        options = SETTINGS['dashAccent'+layout.title()]['options']
        if len(options)>16:
            raise ValueError('Unexpected Pro palette size')
        for code,label in [*options, ('demo','42.5 PSI demo'), ('sweep','Startup sweep')]:
            if not re.fullmatch('[a-z0-9_]{1,24}',code):
                raise ValueError('Unexpected theme key')
            yield 'test_pro',layout+'-'+code,layout[:-3].upper()+' PRO · '+label
    yield 'test_debug_menu','developer-support','Developer & Support'
    yield 'test_debug_menu','debug-report','Software debug report · synthetic example'

def build(dest, previous=None):
    compare=previous is not None
    prior = None
    old_text = previous.read_text('utf8') if compare else ''
    if compare and 'const db=' in old_text:
        prior = json.JSONDecoder().raw_decode(old_text.split('const db=',1)[1])[0]
    layouts = [x for x in LAYOUTS if x in prior['layouts']] if prior else LAYOUTS[:5] if compare else LAYOUTS
    scenes = [x for x in SCENES if x in prior['scenes']] if prior else ['comparison'] if compare else SCENES
    surfaces = [k for k in SIZES if k in prior['surfaces']] if prior else list(OLD) if compare else [*SIZES,*FIT,'other']
    version=re.search(r'<small>(v[0-9]+[.][0-9]+[.][0-9]+(?:-beta(?:\.[0-9]+)?)?) ',old_text[:8192])
    previous_version=version.group(1) if version else ('v0.3.0-beta' if prior else 'v0.2.0-beta')
    db=dict(layouts=layouts,scenes=scenes,surfaces=surfaces,other=[],labels={},compare=compare,previousVersion=previous_version,keys={},dims=[],images=[])
    seen={}
    def add(key,b,expected=None):
        assert b.startswith(b'\x89PNG') and len(b)>500,key
        dims=struct.unpack('>II',b[16:24])
        assert expected is None or dims==expected,(key,dims)
        sha=hashlib.sha256(b).hexdigest()
        if sha not in seen:
            seen[sha]=len(seen)
            db['images'].append(base64.b64encode(b).decode('ascii'))
            db['dims'].append('%d × %d'%dims)
        assert key not in db['keys'],key
        db['keys'][key]=seen[sha]
    if prior:
        for scene in scenes:
            for layout in layouts:
                for surface in surfaces:
                    key='/'.join((scene,surface,layout))
                    add('old/'+key,base64.b64decode(prior['images'][prior['keys'][key]]),SIZES[surface])
    elif compare:
        data=json.JSONDecoder().raw_decode(old_text.split('const assets=',1)[1])[0]
        old={k.split('/')[-1]:v for k,v in data.items() if k.startswith(('08_ID7','09_ID8','10_HUD'))}
        for i,layout in enumerate(layouts,2):
            for surface,prefix in OLD.items():
                src=data[f'{i:02d}_HEZIFIED_{layout.title()}/comparison.png'] if surface=='dash' else old[prefix+layout+'.png']
                add('old/comparison/'+surface+'/'+layout,base64.b64decode(src.split(',')[1]))
    for scene in scenes:
        for layout in layouts:
            for surface in surfaces:
                if surface=='other' or (scene!='comparison' and surface in FIT): continue
                if surface=='dash':
                    path=(P/'layouts' if scene=='comparison' else P/'scenarios'/scene)/(layout+'.png')
                else:path=P/'matrix'/scene/f'{surface}-{layout}.png'
                add('/'.join((scene,surface,layout)),path.read_bytes(),{**SIZES,**FIT}[surface])
    if not compare:
        for folder,name,label in extra_previews():
            path=P/'tests'/folder/(name+'.png')
            if not path.exists():continue
            if (path.resolve()!=P.resolve()/'tests'/folder/path.name or not path.is_file()
                    or path.stat().st_size>4*1024*1024):
                raise ValueError('Invalid synthetic preview '+name)
            add('other/'+name,path.read_bytes(),SIZES['dash'])
            db['other'].append(name)
            db['labels'][name]=label
        for folder in [P/'validation',P/'tests/test_secondary_render',P/'tests/test_secondary_screens',P/'tests/test_isolation',P/'tests/test_health',P/'tests/test_cluster_settings',P/'clusters']:
            for path in sorted(folder.glob('*.png')):
                if folder.name=='clusters' and not path.stem.startswith(('pull-','legacy-','hud-test')):continue
                name=path.stem
                if name in db['other']:name+='-detail'
                db['other'].append(name)
                add('other/'+name,path.read_bytes())
    dest.parent.mkdir(parents=True,exist_ok=True)
    with dest.open('w',encoding='utf8') as out:
        start,end=PAGE.replace('__TITLE__','Before and after' if compare else 'Display gallery').split('__DB__')
        out.write(start)
        # Escape the inline script boundary even if a fixture name contains markup.
        for token in json.JSONEncoder(separators=(',',':')).iterencode(db):
            out.write(token.replace('<','\\u003c'))
        out.write(end)
    print(dest.name,len(db['keys']),'verified views,',len(seen),'unique PNGs')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--previous',type=Path)
    args=parser.parse_args()
    build(args.output/(PREFIX+'Gallery.html'))
    if args.previous:build(args.output/(PREFIX+'Before-After.html'),args.previous)
