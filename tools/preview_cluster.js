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
    design: 'hezified', demo: true, rpm: f.rpm, red: 7200, speed: f.speedMph, vUnit: 'mph',
    gear: String(f.gear), boost: f.boostPsi, boostTarget:f.targetPsi, peak: f.peakPsi, boostMax: 37, pUnit: 'psi',
    oil: C(f.oilF), coolant: C(f.coolantF), gearbox: C(f.gearboxF), iat: C(f.intakeF), T: (n) => n * 9 / 5 + 32, tUnit: '°F',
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
const { drawPanel7 } = load('hezified_layout');
for (const layout of ['phantom', 'apex', 'velocity', 'stealth', 'circuit']) {
    const data = Object.assign({}, s, { playLayout: layout });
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
    render('hud-' + layout, 352, 203, (cv) => cluster.drawHud(cv, data, hud, false));
    const shiftData=Object.assign({},data,{rpm:4860,gear:'4',shiftCall:{word:'SPOT ON',tone:'green',rpm:6900,from:3,to:4}});
    render('hud-shift-' + layout, 352, 203, (cv)=>cluster.drawHud(cv,shiftData,hud,false));
    render('id8-shift-' + layout, cluster.WIDE.w, cluster.WIDE.h,(cv)=>cluster.drawWidget(cv,shiftData,fx));
    const missing=Object.assign({},data,{rpm:null,gear:null,speed:null,boost:null,peak:null,oil:null,coolant:null,gearbox:null,iat:null,lambda:null,throttle:null});
    render('id8-missing-' + layout, cluster.WIDGET.w, cluster.WIDGET.h, (cv)=>cluster.drawWidget(cv,missing,fx));
}
for (const design of ['classic', 'gauge', 'digital', 'race']) {
    render('legacy-id8-' + design, cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, Object.assign({}, s, { design }), fx));
}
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
            if(completeness==='complete')Object.assign(d,{boost:1.2,boostTarget:1.25,lambda:.83,iat:36,timing:12,hpfp:225,lpfp:5.2,oil:95,coolant:90,loadTarget:150,loadActual:150});
            d.freshness=Object.fromEntries(Object.keys(d).map(key=>[key,{status:'VALID',ageMs:0,source:'Synthetic test fixture'}]));
            coach.feed(d,3,base+i*100,{red:7000,cold:7000});
        }
        coach.feed({rpm:4200,speed:101,throttle:100,gearMode:'M'},4,base+3100,{red:7000,cold:7000});
        const report=coach.report();
        if(!report || (completeness==='partial'&&report.grade!=null))throw Error('Unexpected preview pull report');
        const r=Object.assign({},report,{peakP:report.peak==null?null:report.peak*14.5038,pUnit:'psi',tUnit:'°F',T:n=>n*9/5+32});
        render('pull-report-'+completeness, 780, 480,(cv)=>cluster.drawPullReport(cv,r));
    }
} finally {fs.rmSync(tmp,{recursive:true,force:true});}
