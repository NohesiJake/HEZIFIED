'use strict';
// Identical, deterministic simulated vehicle values for all twelve layouts.
const fs = require('fs');
const path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const output = path.resolve(process.argv[3] || 'preview/layouts');
const scenario = process.argv[4] || 'comparison';
const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'telemetry-fixtures.json'), 'utf8'));
if (!fixtures[scenario]) throw new Error('Unknown fixture: ' + scenario);
const resolveFixture = (name) => Object.assign({}, fixtures.comparison, fixtures[name].extends ? resolveFixture(fixtures[name].extends) : {}, fixtures[name]);
const f = Object.assign(resolveFixture(scenario), process.argv[5] ? JSON.parse(process.argv[5]) : {});
const map = (v, conversion) => typeof v === 'number' && isFinite(v) ? conversion(v) : null;
const bounded = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : null;
const celsius = (v) => map(v, (n) => (n - 32) * 5 / 9);
const bar = (v) => map(v, (n) => n / 14.503773773020923);
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const { Canvas } = load('kit/canvas');
const { Recorder, play } = load('kit/record');
const G = load('kit/gauges');
const style = load('qm_mstyle');
style.install(G); style.enable(true);
const fonts = load('qm_fontswap');
fonts.install(); fonts.enable(true);
const dash = load('qm_dash');
dash.registerTheme(load('kit/themes'));
const theme = load('kit/themes').theme('qm_msport');
const d = {
    rpm: bounded(f.rpm, 0, 15000), speed: map(bounded(f.speedMph, 0, 300), (n) => n / 0.621371192237334), gear: bounded(f.gear, 0, 20), gearMode: f.gearMode,
    boostActual: bar(bounded(f.boostPsi, -20, 145)), boostTarget: bar(bounded(f.targetPsi, -20, 145)),
    oil: celsius(bounded(f.oilF, -112, 428)), coolant: celsius(bounded(f.coolantF, -112, 428)),
    iat: celsius(bounded(f.intakeF, -112, 356)), egs: celsius(bounded(f.gearboxF, -112, 428)),
    ethanol:bounded(f.ethanol,0,100), hpfp:bounded(f.hpfp,0,400), lpfp:bounded(f.lpfp,.5,15),
    lambda: bounded(f.lambda, .1, 3), throttle: bounded(f.throttle, 0, 100),
};
const o = {
    G, P: (n) => n == null ? null : n * 14.503773773020923, pU: 'psi', pDec: 1,
    T: (n) => n == null ? null : n * 9 / 5 + 32, tU: '°F', V: (n) => n == null ? null : n * 0.621371192237334,
    vU: 'mph', red: 7200, max: 8000, boostMax: 37, gearText: (d) => d.gear ? { letter: d.gearMode || 'D', num: String(d.gear), est: false } : d.gearMode ? { letter: d.gearMode, num: '', est: false } : null,
    peakBoost: bar(f.peakPsi), demo: true,
    torque: f.torqueLbFt, torqueU: 'lb-ft', torqueMax: 665, peakTorque: f.peakTorqueLbFt,
    full: false, coldLimit:scenario==='cold'?4500:null, intro:f.intro, contrast:f.contrast,
    shiftCall: f.shiftCall || null, shiftIndicator: 'segments', displayProfile: 'custom', gaugeChoice: 'egs',
};
const spec = JSON.parse(fs.readFileSync(path.join(stage, 'source', 'javascript', 'kit', 'app-spec.json'), 'utf8'));
const upstream = spec.id === 'qm_motorsport';
const qualified=spec.settings.some(s=>s.key==='traceChannel' && s.options.some(q=>q[0]==='boostActual'));
if(!qualified){
    // Preserve original upstream and historical reference playback.
    Object.assign(d,{boost:d.boostActual,gearbox:d.egs,brakeOn:f.brakeOn,gLat:f.gLat,gLong:f.gLong,awd:'_4WD_ALTERNATIV'});
    Object.assign(o,{power:f.powerHp,powerU:'HP',powerMax:600,peakPower:f.peakPowerHp,peakG:f.peakG,
        gaugeChoice:'gearbox',xd:d.speed==null?null:{rear:70,nm:204}});
}
try { load('qm_hold').setOn(false); } catch (error) { if (!upstream) throw error; }
const fixtureKeys = Object.keys(d);
d.freshness = Object.fromEntries(fixtureKeys.map(key => [key, {status: d[key] == null ? (scenario==='invalid'?'INVALID':scenario==='stale'?'STALE':scenario==='unsupported'?'UNSUPPORTED':'UNAVAILABLE') : 'VALID', ageMs: d[key] == null ? null : 0, source:'Synthetic fixture'}]));
if (!upstream) {
    if(qualified)require('./synthetic_sources').qualify(load,d);
    if(f.dmeState)require('./simulator/render').syntheticDme(d,f);
    if(f.custom)Object.assign(o,{appearanceAccent:'purple',gaugeChoice:'iat',auxChoice:'hpfp',
        appearance:{primary:'purple',secondary:'ice',needle:'orange',bar:'ice'},
        pro:{custom:{needle:'#ff9b54',bar:'#52e3ff',value:'#f7ede2',face:'#54257c'}},
        studio:{dashGauge:'iat',dashAux:'hpfp',studioC:'oil',studioD:qualified?'egs':'gearbox',rangeA:'4'}});
    if(fs.existsSync(path.join(stage,'source/javascript/hz_units.js'))){
        const u=load('hz_units');u.bind({get:k=>(f.metric?u.metric:u.usa)[k]});
    }
    const sample=load('hz_instruments').history();
    for(let i=0;i<=64;i++){
        const boost=d.boostActual==null?null:d.boostActual*(.16+.84*i/64)+.23*Math.sin(i*.39)*Math.sin(i*Math.PI/64);
        const key=qualified?'boostActual':'boost';
        o.graph=sample({[key]:boost},i*125,key,8,true);
    }
    if(!qualified && d.speed==null)d.awd=null;
    if(f.metric)Object.assign(o,{pU:'bar',pDec:2,P:n=>n,T:n=>n,V:n=>n,tU:'°C',vU:'km/h',boostMax:2.55,
        ...(!qualified?{power:map(o.power,n=>n*0.7456998715822702),powerU:'kW',powerMax:447,peakPower:map(o.peakPower,n=>n*0.7456998715822702)}:{}),
        torque:map(o.torque,n=>n*1.3558179483314004),torqueU:'Nm',torqueMax:902,peakTorque:map(o.peakTorque,n=>n*1.3558179483314004)});
    if(f.boostScalePsi){
        const scale=Object.values(load('hz_units').BOOST_MAX).find(v=>v[1]===f.boostScalePsi);
        if(!scale)throw Error('Unknown boost scale');
        o.boostMax=scale[f.metric?0:1];
        o.pro=Object.assign({},o.pro,{proBoost:String(f.boostScalePsi)});
    }
    Date.now=()=>scenario==='flashOff'?180:0;
}
const layouts = upstream ? ['upstream'] : ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo'];
module.exports={d,o,layouts,f,load,Canvas,scenario};
if(require.main===module){
const tabs = ['Dash', 'Exhaust & Tune', 'Live view', 'Thermals', 'Fuel & ignition', 'Datalogger', 'Tune Analyser', 'Fault codes'];
if (!upstream && ['0.2.0','0.3.0','0.3.1','0.3.2','0.3.3','0.3.4','0.4.0','0.4.1','0.4.2','0.5.0','0.5.1','0.5.2','0.5.3','0.5.4'].includes(spec.version)) tabs.push('Sensors');
if (!upstream && ['0.3.1','0.3.2','0.3.3','0.3.4','0.4.0','0.4.1','0.4.2','0.5.0','0.5.1','0.5.2','0.5.3','0.5.4'].includes(spec.version)) tabs.push('Support');
fs.mkdirSync(output, { recursive: true });
// Allow 550 px per pair, then reserve a separate caption for every sheet.
const rows=Math.ceil(layouts.length/2), sheet = new Canvas(3240, rows*550+220);
sheet.clear('#080d16');
const benchmarkRuns = Math.max(0, Number(process.env.HEZIFIED_BENCHMARK) || 0), measurements = {};
const memoryBefore = process.memoryUsage();
const seen = new Set();
layouts.forEach((layout, i) => {
    const rec = new Recorder(1600, 520);
    rec.clear(theme.bg);
    dash.drawQm(rec, theme, d, Object.assign({}, o, { playLayout: layout }));
    G.frame(rec, theme, tabs, 0, [{ text: 'TEST' }]);
    if(tabs.length<=8)dash.drawBrand(rec, theme, 1470, G, true);
    const cv = new Canvas(1600, 520);
    play(rec.words(), cv);
    const png = cv.png();
    const signature = require('crypto').createHash('sha256').update(png).digest('hex');
    if (png.length < 2000 || seen.has(signature)) throw new Error('Missing/distinct layout image: '+layout);
    seen.add(signature);
    let contrast = 0;
    for(let p=0;p<cv.d.length;p+=64) if(Math.max(cv.d[p],cv.d[p+1],cv.d[p+2])>100) contrast++;
    if (contrast < 100) throw new Error('Layout appears unreadable: '+layout);
    for (const target of rec.targets) {
        if (![target.x,target.y,target.w,target.h].every(Number.isFinite) || target.w <= 0 || target.h <= 0)
            throw new Error('Invalid target in '+layout);
    }
    fs.writeFileSync(path.join(output, layout + '.png'), png);
    if (!upstream) sheet.blit(cv, 10 + (i % 2) * 1620, 15 + Math.floor(i / 2) * 550);
    if (benchmarkRuns) {
        const times = { record: [], replay: [] };
        for (let n = 0; n < benchmarkRuns; n++) {
            const rr = new Recorder(1600, 520), cc = new Canvas(1600, 520);
            const a = process.hrtime.bigint();
            rr.clear(theme.bg); dash.drawQm(rr, theme, d, Object.assign({}, o, { playLayout: layout }));
            const b = process.hrtime.bigint(); play(rr.words(), cc); const c = process.hrtime.bigint();
            times.record.push(Number(b - a) / 1e6); times.replay.push(Number(c - b) / 1e6);
        }
        const stats = (values) => {
            const sorted = values.slice().sort((a, b) => a - b);
            return { medianMs: +sorted[Math.floor(sorted.length / 2)].toFixed(2), p95Ms: +sorted[Math.ceil(sorted.length*.95)-1].toFixed(2), maxMs: +sorted[sorted.length - 1].toFixed(2) };
        };
        measurements[layout] = { recording: stats(times.record), softwareReplay: stats(times.replay) };
    }
});
if (!upstream) {
    const y = rows*550+60;
    const fmt = (n, digits=0) => Number.isFinite(n) ? n.toFixed(digits) : '--';
    const gear = o.gearText(d);
    sheet.text('HEZIFIED   /   '+spec.version, 48, y, 48, '#e8eef5', {font:'bold'});
    sheet.text('SIMULATION   /   '+scenario.toUpperCase(), 48, y+72, 32, '#64b5ff', {font:'bold'});
    sheet.text([fmt(d.rpm)+' RPM',fmt(o.V(d.speed))+' '+o.vU,'GEAR '+(gear?(gear.num||gear.letter):'--'),
        fmt(o.P(d.boostActual),o.pDec)+' '+o.pU].join('    /    '), 1670, y, 36, '#e8eef5', {font:'bold'});
    sheet.text(['OIL '+fmt(o.T(d.oil))+o.tU,'COOLANT '+fmt(o.T(d.coolant))+o.tU,
        'INTAKE '+fmt(o.T(d.iat))+o.tU].join('    /    '), 1670, y+72, 32, '#9eb4c7');
    fs.writeFileSync(path.join(output, 'compare.png'), sheet.png());
}
if (benchmarkRuns) fs.writeFileSync(path.join(output, 'performance.json'), JSON.stringify({ framesPerLayout: benchmarkRuns, node: process.version, memoryBefore, memory: process.memoryUsage(), measurements }, null, 2));
}
