'use strict';
// Renders the actual cluster and HUD drawing modules from an offline build.
const fs = require('fs');
const path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const out = path.resolve(process.argv[3] || 'preview/cluster');
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const { Canvas } = load('kit/canvas');
load('qm_hold').setOn(false);
const style = load('qm_mstyle');
style.install(load('kit/gauges'));
style.enable(true);
const fonts = load('qm_fontswap');
fonts.install();
fonts.enable(true);
const cluster = load('qm_cluster');
const f = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'telemetry-fixtures.json'), 'utf8')).comparison;
const C = (n) => (n - 32) * 5 / 9;
const s = {
    design: 'hezified', demo: true, freshness:{rpm:{status:'VALID',ageMs:0}}, rpm: f.rpm, red: 7200, speed: f.speedMph, vUnit: 'mph',
    gear: String(f.gear), boostActual: f.boostPsi, boostTarget:f.targetPsi, peak: f.peakPsi, boostMax: 37, pUnit: 'psi',
    oil: C(f.oilF), coolant: C(f.coolantF), egs: C(f.gearboxF), iat: C(f.intakeF), T: (n) => n * 9 / 5 + 32, tUnit: '°F',
    throttle: f.throttle, lambda: f.lambda, displayProfile:'custom', shiftIndicator:'segments',
};
const fx = { rush: 0, psst: false, t: 0 };
const hud = { shift: true, boost: true, temps: true, logo: true, logoSize: 15 };
fs.mkdirSync(out, { recursive: true });
function render(name, w, h, draw) {
    const cv = new Canvas(w, h);
    draw(cv);
    const png = cv.png();
    if (png.length < 500 || !cv.d.some((v,i)=>i%4!==3 && v>100)) throw Error('Blank or unreadable display: '+name);
    fs.writeFileSync(path.join(out, name + '.png'), png);
}
render('cluster', cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, s, fx));
render('cluster-wide', cluster.WIDE.w, cluster.WIDE.h, (cv) => cluster.drawWidget(cv, s, fx));
render('cluster-no-data', cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, { design: 'hezified', red: 7200, pUnit: 'psi', tUnit: '°C', T: (n) => n }, fx));
render('hud', 352, 203, (cv) => cluster.drawHud(cv, s, hud, false));
Date.now=()=>0;
const { drawPanel7 } = load('hezified_layout');
render('id7-strata',1440,540,cv=>{
    ['left','centre','right'].forEach((part,i)=>{
        const layer=new Canvas(480,540);
        drawPanel7(layer,{...s,playLayout:'strata'},part);
        cv.blit(layer,i*480,0);
    });
});
for (const layout of ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo']) {
    const data = Object.assign({}, s, { playLayout: layout, graph:require('./preview_layouts').o.graph });
    render('id7-' + layout, 1440, 540, (cv) => {
        ['left', 'centre', 'right'].forEach((part, i) => {
            const layer = new Canvas(480, 540);
            drawPanel7(layer, data, part);
            cv.blit(layer, i * 480, 0);
        });
    });
    render('id8-' + layout, cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, data, fx));
    render('id8-wide-' + layout, cluster.WIDE.w, cluster.WIDE.h, (cv) => cluster.drawWidget(cv, data, fx));
    render('id8-big-' + layout, 840, 480, (cv) => cluster.drawWidget(cv, data, fx));
    render('id8-panorama-'+layout,1140,480,cv=>cluster.drawWidget(cv,data,fx));
    render('hud-' + layout, 352, 203, (cv) => cluster.drawHud(cv, data, hud, false));
    const shiftData=Object.assign({},data,{rpm:4860,gear:'4',shiftCall:{word:'SPOT ON',tone:'green',rpm:6900,from:3,to:4}});
    render('hud-shift-' + layout, 352, 203, (cv)=>cluster.drawHud(cv,shiftData,hud,false));
    render('id8-shift-' + layout, cluster.WIDE.w, cluster.WIDE.h,(cv)=>cluster.drawWidget(cv,shiftData,fx));
    const missing=Object.assign({},data,{graph:null},{rpm:null,gear:null,speed:null,boostActual:null,boostTarget:null,peak:null,oil:null,coolant:null,egs:null,iat:null,lambda:null,throttle:null});
    render('id8-missing-' + layout, cluster.WIDGET.w, cluster.WIDGET.h, (cv)=>cluster.drawWidget(cv,missing,fx));
}
for (const design of ['classic', 'gauge', 'digital', 'race']) {
    render('legacy-id8-' + design, cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, Object.assign({}, s, { design }), fx));
}
// Legacy ID7 panel bitmap layers use the same native drawing functions and
// coordinates as the runtime. The head-unit renderer's needle/arc effects
// require its GPU service; this software composite omits those effect layers.
const TH=load('qm_theme7'), panel=TH.LAYOUT, opts={mph:true,red:s.red};
function panelBitmap(cv,rect,draw){
    const layer=new Canvas(rect.w,rect.h);draw(layer);cv.blit(layer,rect.x,rect.y);
}
const legacyData=Object.assign({},s,{ambient:20,torque:487});
render('legacy-id7-dials-bitmap',panel.W,panel.H,cv=>{
    TH.drawBg(cv);
    panelBitmap(cv,panel.faceL,c=>TH.drawFace(c,'speed',opts));
    panelBitmap(cv,panel.faceR,c=>TH.drawFace(c,'rpm',opts));
    panelBitmap(cv,panel.speedBox,c=>TH.drawSpeed(c,legacyData));
    panelBitmap(cv,panel.gearBox,c=>TH.drawGear(c,legacyData,false));
    panelBitmap(cv,panel.centre,c=>TH.drawCentre(c,legacyData,false));
    panelBitmap(cv,panel.bottom,c=>TH.drawBottom(c,legacyData));
});
render('legacy-id7-ring-bitmap',panel.W,panel.H,cv=>{
    TH.drawModernBg(cv);const m=TH.MODERN;
    panelBitmap(cv,m.face,c=>TH.drawModernFace(c,opts));
    panelBitmap(cv,m.brand,TH.drawBrand);
    panelBitmap(cv,m.leds,c=>TH.drawLeds(c,legacyData,false));
    for(const [key,draw] of [['gear',TH.drawMGear],['revs',TH.drawMRevs],['speed',TH.drawMSpeed],['boost',TH.drawMBoost],['lambda',TH.drawMLambda]])panelBitmap(cv,m[key],c=>draw(c,legacyData,false));
    panelBitmap(cv,m.left,c=>TH.drawSide(c,legacyData,'left'));
    panelBitmap(cv,m.right,c=>TH.drawSide(c,legacyData,'right'));
});
render('legacy-id7-race-bitmap',panel.W,panel.H,cv=>{
    TH.drawRaceBg(cv);const r=TH.RACE;
    panelBitmap(cv,r.face,c=>TH.drawRaceFace(c,opts));
    panelBitmap(cv,r.left,c=>TH.drawRaceSide(c,legacyData,'left'));
    panelBitmap(cv,r.right,c=>TH.drawRaceSide(c,legacyData,'right'));
    panelBitmap(cv,r.centre,c=>TH.drawRaceCentre(c,legacyData,false));
});
render('hud-test', 352, 203, cluster.drawHudTest);
const { PullCoach }=load('qm_pull');
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(),'hezified-preview-pull-'));
try {
    const base = 1767355200000;
    for (const completeness of ['partial','complete']) {
        const dir = path.join(tmp,completeness); fs.mkdirSync(dir);
        const coach = new PullCoach({dir,log:{info(){},warn(){}},mono:()=>4000});
        for (let i=0;i<=30;i++){
            const d={rpm:2500+i*100,speed:70+i,throttle:100,gearMode:'M'};
            if(completeness==='complete')Object.assign(d,{boostActual:1.2,boostTarget:1.25,lambda:.83,iat:36,timing:12,hpfp:225,lpfp:5.2,oil:95,coolant:90});
            d.freshness=Object.fromEntries(Object.keys(d).map(key=>[key,{status:'VALID',ageMs:0,source:key==='throttle'?'Accelerator pedal':'Synthetic test fixture'}]));
        require('./synthetic_sources').qualify(load,d,true);
            coach.feed(d,3,base+i*100,{red:7000,cold:7000});
        }
        coach.feed({rpm:4200,speed:101,throttle:100,gearMode:'M',freshness:{throttle:{status:'VALID',ageMs:0,source:'Accelerator pedal'}}},4,base+3100,{red:7000,cold:7000});
        const report=coach.report();
        if(!report || (completeness==='partial'&&report.grade!=null))throw Error('Unexpected preview pull report');
        const r=Object.assign({},report,{peakP:report.peak==null?null:report.peak*14.5038,pUnit:'psi',tUnit:'°F',T:n=>n*9/5+32});
        render('pull-report-'+completeness, 780, 480,(cv)=>cluster.drawPullReport(cv,r));
    }
} finally {
    if (path.dirname(path.resolve(tmp))===path.resolve(require('os').tmpdir()) && path.basename(tmp).startsWith('hezified-preview-pull-'))
        fs.rmSync(tmp,{recursive:true,force:true});
}
