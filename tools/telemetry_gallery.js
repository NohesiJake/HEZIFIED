'use strict';
// The kit skips GPU transforms during software playback. Capture the page in
// logical coordinates, then project it into the actual Display placement.
const assert=require('assert').strict, fs=require('fs'), path=require('path');
const {d,o,layouts,load,Canvas,scenario}=require('./preview_layouts');
const {Display,HMI7,HMI8,FULL}=load('kit/display');
const H=load('hezified_layout'), Side=load('qm_side'), {Recorder,play}=load('kit/record');
const Units=load('hz_units'), G=o.G;
const faces={ID7:HMI7,ID8:HMI8};
function placement(id) {
    const device={
        gpu:{ready:true,screen:faces[id].screen,place(){}},layout:()=>'full',
        headH:()=>id==='ID7'?FULL.headH:0,barH:()=>0,reaches:true,
        _area:Display.prototype._area,_grab(){},_hmiBar(){},_layoutChanged(){},
        recorders:new Map(),log:{info(){}},own:()=>true
    };
    Display.prototype._place.call(device);
    return device.place;
}
function draw(id,layout,data,opts,paint) {
    const pl=placement(id), left=id==='ID8'?Math.min(132,Math.floor(pl.ox/pl.scale)):0;
    const bounds=H.dashboardFrame(pl,true,left);
    const w=bounds.width, h=G.BOTTOM+(pl.extra||0);
    const rec=new Recorder(w,h), labels=[], boxes=[];
    rec.place=pl;
    rec.extra=pl.extra||0;
    const text=rec.text;
    let scale,ox,oy,reset=false;
    rec.xf=(s,x,y)=>{if (s) {scale=s;ox=x;oy=y;}else reset=true;};
    rec.text=function(value,x,y,n,color,style={}) {
        const str=String(value), width=this.textWidth(str,n,style);
        const x1=x-(style.align==='center'?width/2:style.align==='right'?width:0);
        const x2=x1+width, y1=y-n*.66;
        const desc=id+' '+layout+' '+str;
        assert(!/G-FORCE|LATERAL|LONGIT\.|NaN|Infinity|undefined/.test(str),desc);
        assert(x1*scale+ox>=Math.max(faces[id].left,left*scale)-1 && x2*scale+ox<=pl.w+1 &&
            y1*scale+oy>=-1 && y*scale+oy<=pl.h+1,desc+' outside content');
        if(str.trim()){
            for(const b of boxes)assert(Math.min(b.x2,x2)-Math.max(b.x1,x1)<=3 ||
                Math.min(b.y2,y)-Math.max(b.y1,y1)<=3,desc+' overlaps '+b.str);
            boxes.push({str,x1,x2,y1,y2:y,color,n});
            labels.push(str);
        }
        return text.apply(this,arguments);
    };
    H.drawQm(rec,{},data,{...opts,playLayout:layout,full:true,left});
    assert(reset && scale===pl.scale);
    if(!paint)return {labels,boxes};
    const page=new Canvas(w,h), screen=new Canvas(pl.w,pl.h);
    page.clear('#050a12');screen.clear('#050a12');
    play(rec.words(),page);
    screen.drawImage(page.d,w,h,ox,oy,w*scale,h*scale);
    if(left) {
        const nav=new Recorder(left,h), pixels=new Canvas(left,h);
        const items=['dash','exhaust','turbo','thermal','fuel','logger','tune','faults','engine','support','settings'].map(icon=>({icon}));
        Side.drawSide(nav,G,{items,w:left,top:G.TOP,bottom:h,sel:0,focus:-1,glow:false,offX:0});
        play(nav.words(),pixels);
        screen.drawImage(pixels.d,left,h,0,oy,left*scale,h*scale);
    }else screen.fillRect(0,0,HMI7.left,pl.h,'#050a12');
    return {labels,boxes,screen};
}
function viewer(out,names) {
    const buttons=names.map((name,i)=>'<button type="button" data-i="'+i+'" aria-pressed="'+(i===0)+'">'+name+'</button>').join('');
    const sections=layouts.map((layout,i)=>{
        const panels=Object.keys(faces).map(id=>{
            const image=fs.readFileSync(path.join(out,id+'-'+layout+'.png')).toString('base64');
            const caption=id==='ID7'?'ID7 · X3':'ID8 · M3';
            return '<figure><figcaption>'+caption+'</figcaption><button class="expand" aria-label="Enlarge '+caption+' '+names[i]+'">'+
                '<img alt="'+names[i]+' dashboard on '+caption+'" src="data:image/png;base64,'+image+'"></button></figure>';
        });
        return '<section '+(i===0?'':'hidden')+'>'+panels.join('')+'</section>';
    }).join('');
    const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>HEZIFIED · Offline simulation · ${scenario}</title><style>
    *{box-sizing:border-box}body{margin:0;font:14px var(--font-sans,system-ui);color:var(--foreground,#162033)}
    nav{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}button{font:inherit;color:inherit;cursor:pointer}
    nav button{border:1px solid var(--border,#bac6d4);background:transparent;min-height:34px;border-radius:7px;font-size:11px;font-weight:650}
    nav button[aria-pressed=true]{background:#005cb8;color:white;border-color:#005cb8}
    section{display:grid;align-items:center;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}section[hidden]{display:none}
    figure{margin:0;align-self:stretch;display:flex;flex-direction:column}figcaption{font-weight:650;margin:13px 0 7px}
    .expand{display:flex;flex:1;align-items:center;padding:0;background:#050a12;border:none;overflow:hidden;border-radius:7px;cursor:zoom-in}
    img{width:100%;height:auto;display:block}p{margin:10px 0 4px;line-height:1.45;font-size:12px}
    section.zoom{display:block}section.zoom .expand{cursor:zoom-out;width:100%}
    @media(max-width:570px){nav{grid-template-columns:repeat(3,1fr)}section{grid-template-columns:1fr}}
    </style></head><body><p><strong>HEZIFIED</strong> · Offline simulation · ${scenario}</p><nav aria-label="Select a dashboard">${buttons}</nav>${sections}
    <p>Offline simulation · ${scenario} · Select a dashboard, then click a display to switch between paired and full-width views. Dashes indicate unavailable readings.</p>
    <script>
    const rows=Array.from(document.querySelectorAll('section')), tabs=Array.from(document.querySelectorAll('nav button'));
    tabs.forEach((b,i)=>b.onclick=()=>{tabs.forEach((x,j)=>x.setAttribute('aria-pressed',String(j===i)));rows.forEach((x,j)=>x.hidden=j!==i);});
    document.querySelectorAll('.expand').forEach(b=>b.onclick=()=>rows.forEach(row=>row.classList.toggle('zoom')));
    </script></body></html>`;
    fs.writeFileSync(path.join(out,'index.html'),html);
}

function gallery(out) {
    fs.mkdirSync(out,{recursive:true});
    const names=layouts.map(x=>x.toUpperCase().replace('PRO',' PRO'));
    const report={scenario,synthetic:true,frames:[]};
    let sheet;
    for(const [i,layout] of layouts.entries()){
        const row=i%4;
        if(!row){
            sheet=new Canvas(2920,2350);
            sheet.clear('#080e16');
            ['ID7   /   X3','ID8   /   M3'].forEach((s,j)=>{
                sheet.text(s,30+1450*j,49,32,'#69c4ff',{font:'bold'});
                sheet.text('OFFLINE SIMULATION     /     '+scenario.toUpperCase(),1436+1450*j,49,23,'#a6b7cc',{font:'bold',align:'right'});
            });
        }
        const y=68+row*568;
        sheet.text(names[i],30,y+37,25,'#e7f2ff',{font:'bold'});
        for(const [j,id] of Object.keys(faces).entries()){
            const {screen,boxes}=draw(id,layout,d,o,true);
            const fields=load('hz_telemetry').snapshot(d,o).items;
            const selected={};
            for(const k of ['knock','knockRetard','oilPressure']){
                const item=fields[k], idx=boxes.findIndex(b=>b.str===item.label);
                const value=boxes[idx+1].str===item.unit?boxes[idx+2].str:boxes[idx+1].str;
                assert(idx>=0 && (value===item.text || value===item.text+item.unit),
                    id+' '+layout+' '+scenario+' '+k+' '+value+' / '+item.text);
                selected[k]=item.text;
            }
            const pl=placement(id);
            report.frames.push({id,layout,width:screen.w,height:screen.h,scale:pl.scale,
                textCount:boxes.length,minimumLogicalSize:Math.min(...boxes.map(b=>b.n)),
                dme:selected,boxes});
            fs.writeFileSync(path.join(out,id+'-'+layout+'.png'),screen.png());
            const width=1410, height=screen.h*width/screen.w;
            sheet.drawImage(screen.d,screen.w,screen.h,30+j*1450,y+45+(520-height)/2,width,height);
        }
        if(row===3)fs.writeFileSync(path.join(out,'pair-'+(1+Math.floor(i/4))+'.png'),sheet.png());
    }
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report));
    viewer(out,names);
    console.log('Rendered 12 dashboard pairs on ID7 and ID8 • '+scenario);
}
module.exports={draw,layouts,load,d,o,Units,placement};
if(require.main===module)gallery(path.resolve(process.argv[3]||'preview/telemetry'));
