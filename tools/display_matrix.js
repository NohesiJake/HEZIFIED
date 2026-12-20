'use strict';
// Run after the staged kit build. Draw through the production renderers only.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {d,o,layouts,load,Canvas,scenario}=require('./preview_layouts');
const hz=load('hezified_layout'),cluster=load('qm_cluster'),fx={rush:0,psst:false,t:0};
const out=path.resolve(process.argv[3]||'preview/matrix',scenario);
fs.mkdirSync(out,{recursive:true});
const gear=o.gearText(d);
const state={...d,...o,design:'hezified',gear:gear?(gear.num||gear.letter):null,
    speed:o.V(d.speed),vUnit:o.vU,tUnit:o.tU,pUnit:o.pU,boostActual:o.P(d.boostActual),
    boostTarget:o.P(d.boostTarget),peak:o.P(o.peakBoost),boostOverlay:o.P(load("hz_pressure").overlay(d))};
const blank=['missing','invalid','stale','disconnected','unsupported'].includes(scenario);
if(blank)for(const key of ['speed','gear','rpm','boostActual','boostTarget','peak','egs','torque','peakTorque','throttle','ethanol','lambda','iat','hpfp','lpfp'])assert(state[key]==null,key);
const issues=new Set();
let count=0;
function check(cv,name){
    const orig=cv.text, boxes=[];
    cv.text=function(value,x,y,size,c,opt={}){
        const str=String(value),w=cv.textWidth(str,size,opt);
        const left=x-(opt.align==='right'?w:opt.align==='center'?w/2:0);
        const box={left,right:left+w,top:y-size*.62,bottom:y,str};
        if(left< -1||left+w>cv.w+1||box.top< -2||y>cv.h||!Number.isFinite(w)||/NaN|Infinity|undefined/.test(str)) issues.add(name+' bounds '+str);
        if(str.trim())for(const b of boxes){
            if(Math.min(b.right,box.right)-Math.max(b.left,left)>3 && Math.min(b.bottom,y)-Math.max(b.top,box.top)>3)
                issues.add(name+' overlap '+b.str+' / '+str);
        }
        boxes.push(box);
        return orig.call(this,value,x,y,size,c,opt);
    };
    return boxes;
}
function store(cv,name){
    // Composite the transparent HUD onto a separate dark preview only.
    // Preserve the raw alpha image used by the regression gallery.
    if (name.startsWith('hud-') && scenario==='dme-clr') {
        const preview=new Canvas(cv.w,cv.h);
        preview.clear('#050a12');
        preview.drawImage(cv.d,cv.w,cv.h,0,0,cv.w,cv.h);
        fs.writeFileSync(path.join(out,'dark-'+name+'.png'),preview.png());
    }
    const png=cv.png();
    assert(png.length>500 && png.readUInt32BE(16)===cv.w && png.readUInt32BE(20)===cv.h && cv.d.some((b,i)=>i%4!==3&&b>150),name);
    fs.writeFileSync(path.join(out,name+'.png'),png);count++;
}
function frame(name,w,h,draw){
    const cv=new Canvas(w,h), boxes=check(cv,name);
    draw(cv);
    const text=boxes.map(b=>b.str).join(' ');
    if(blank)assert(!/TARGET 29|PEAK 30|493|487|6500|42\.3/.test(text),name+' retained data');
    if(name.startsWith('id8-')||name.startsWith('hud-')||name.startsWith('centre-')){
        if(scenario==='warning-shift')assert(text.includes('OIL HOT')&&!text.includes('LATE'),name);
        if(scenario==='shift')assert(text.includes('SPOT ON'),name);
    }
    store(cv,name);
    return cv;
}
for(const layout of layouts){
    const s={...state,playLayout:layout};
    const probe=new Canvas(1600,520);
    check(probe,'dash-'+layout);hz.drawQm(probe,{},d,{...o,playLayout:layout});
    const full=new Canvas(1920,720);
    ['left','centre','right'].forEach((part,i)=>{
        const layer=frame(part+'-'+layout,480,540,cv=>hz.drawPanel7(cv,s,part));
        full.drawImage(layer.d,480,540,i*640,0,640,720);
    });
    store(full,'id7-'+layout);
    for(const [size,rect] of Object.entries({compact:cluster.WIDGET,wide:cluster.WIDE,large:cluster.BIG_M,panorama:cluster.PANORAMA})){
        const widget=frame('id8-'+size+'-'+layout,rect.w,rect.h,cv=>cluster.drawWidget(cv,s,fx));
        if(scenario==='comparison'){
            const scene=new Canvas(2240,896);
            scene.clear('#040912');
            const m=size!=='panorama',left=m?690:400,right=m?1530:1720;
            for(const dir of [-1,1]){
                const cx=1120+dir*758;
                scene.arc(cx,462,278,301,-133,133,'#152434');
                scene.arc(cx,462,292,296,-133,dir===1?54:-14,'#37657e');
                for(let i=0;i<36;i++){
                    const a=(i*7.6-133)*Math.PI/180;
                    const p=r=>[cx+r*Math.sin(a),462-r*Math.cos(a)];
                    scene.line(...p(271),...p(i%5?261:248),2,'#799bad');
                }
                scene.text(dir===1?'RPM':'SPEED',cx,465,28,'#89abc2',{align:'center'});
            }
            scene.fillRect(left,m?185:167,right-left,m?515:598,'#081320');
            scene.blit(widget,rect.x,rect.y);
            scene.text('HEZIFIED    /    '+layout.toUpperCase()+'    /    '+size.toUpperCase(),1120,76,34,'#d9eeff',{align:'center'});
            scene.text('SIMULATED FIT   ·   '+(m?'M':'NORMAL')+' VIEW   ·   '+rect.w+' x '+rect.h+' AT '+rect.x+', '+rect.y+'   ·   FACTORY INSTRUMENTS SCHEMATIC',1120,842,24,'#86aece',{align:'center'});
            store(scene,'fit-'+size+'-'+layout);
        }
    }
    frame('hud-'+layout,352,203,cv=>cluster.drawHud(cv,s,{shift:true,boost:true,temps:true,logo:true,logoSize:15},scenario!=='flashOff'));
}
const expected=layouts.length*(scenario==='comparison'?13:9);
if(count!==expected)throw Error(scenario+' produced '+count+' frames, expected '+expected);
if(issues.size)throw Error([...issues].join('\n'));
console.log(scenario+' '+count+' native panels, composites, widgets and HUD frames verified.');
