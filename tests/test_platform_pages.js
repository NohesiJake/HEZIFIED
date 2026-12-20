'use strict';
// Walk the actual display targets on synthetic data. No vehicle session.
const assert = require('assert'), path = require('path'), fs = require('fs');
const load = p => require(path.resolve(process.argv[2] || 'dist/hezified', 'source/javascript', p));
const { Recorder, play } = load('kit/record');
const { Canvas } = load('kit/canvas');
const G = load('kit/gauges');
load('qm_mstyle').install(G);
load('qm_mstyle').enable(true);
load('qm_fontswap').install();
load('qm_fontswap').enable(true);
load('qm_dash').registerTheme(load('kit/themes'));
const t = load('kit/themes').theme('qm_msport');
const labels = load('hz_channel_labels'), P = load('hz_powertrain');
const view = load('hz_channels').create(), catalog = P.create();
const units = { P:n=>n*14.50377, pU:'psi', pDec:1, V:n=>n*.621371, vU:'mph', T:n=>n*1.8+32, tU:'°F' };
const d = {rpm:3240, speed:84, gear:4, throttle:36, boostActual:.81, boostTarget:.83, iat:31,maf:16.5,
    coolant:91, oil:96, hpfp:220, timing:11, lambda:1, gearbox:64, freshness:{}};
for (const r of P.rows) {
    if (d[r.key] === undefined || d.freshness[r.key]) continue;
    d.freshness[r.key] = {source:Array.isArray(r.source) ? r.source[0] : r.source, status:'VALID', ageMs:0};
}
const pressure=load('hz_pressure');
for(const id of ['boostActual','boostTarget']){
    const info=pressure.describe(id,{did:id==='boostActual'?'580B':'4AB0'},0,true);
    Object.assign(d.freshness[id],{pressure:info,source:info.source});
}
let cv, lines, visit=0, editable=false;
const picked = new Set(['boostActual','boostTarget']);
const logger = {channels:()=>Array.from(picked), toggle:id=>picked.has(id) ? picked.delete(id) : picked.add(id)};
function render() {
    const here = visit;
    cv = new Recorder(1600,520);
    cv.clear(t.bg);
    lines = [];
    const text = cv.text.bind(cv);
    cv.text = (s,...args) => {lines.push(String(s)); return text(s,...args);};
    view.draw(cv,t,G,d,{units,catalog,logger,canEdit:()=>editable,snapshot:()=>d,current:()=>here===visit,
        refresh:()=>{visit++;render();},back:()=>view.reset()});
    for (const [i,a] of cv.targets.entries()) {
        assert(a.x>=0 && a.x+a.w<=1600 && a.y>=G.TOP && a.y+a.h<=G.BOTTOM, a.key);
        for (const b of cv.targets.slice(i+1)) {
            assert(a.key!==b.key);
            assert(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y, a.key+' '+b.key);
        }
    }
}
function save(name) {
    if (!process.argv[3]) return;
    fs.mkdirSync(process.argv[3],{recursive:true});
    cv.text('HEZIFIED     /     POWERTRAIN CHANNELS                                         SIMULATED DATA',28,28,18,'#96b8dc',{font:'bold'});
    const image = new Canvas(1600,520);
    play(cv.words(),image);
    fs.writeFileSync(path.join(process.argv[3],name+'.png'),image.png());
}
const target = key=>cv.targets.find(x=>x.key==='powertrain.'+key);
function click(key) {assert(target(key),key);target(key).run();}
render();
assert.deepStrictEqual(view.monitorKeys(),Array.from(P.observations));
const counts = {MHD:[102,13,20,12],BM3:[31,35,2]};
assert.deepStrictEqual(cv.targets.filter(x=>x.key.includes('platform.')).map(x=>x.key),['powertrain.platform.MHD','powertrain.platform.BM3']);
assert.equal(['REV2','ReFlex+','8HP'].reduce((n,k)=>n+Object.values(labels[k])[0].length,0),25);
for (const name of Object.keys(counts)) {
    click('platform.'+name);
    assert(!view.live());
    const groups = Object.keys(labels[name]);
    assert.deepStrictEqual(groups.map(g=>labels[name][g].length),counts[name]);
    const ids = new Set();
    for (const g of groups) {
        if (groups.length>1) click('family.'+g);
        if (g==='MHD+' || g==='RAM') save(g);
        for (let i=0;i<labels[name][g].length;i+=10) {
            if (i) click('next');
            assert.deepStrictEqual(view.monitorKeys(),[]);
            assert(!cv.targets.some(x=>x.key.startsWith('powertrain.log.')));
            const items=labels[name][g].slice(i,i+10);
            const reference=items.filter(([,id])=>!['MHD','BM3'].includes(name)||(id && !P.byId.has(id)));
            assert.equal(lines.filter(text=>text==='Reference only').length,reference.length);
            for (const [label,id] of items) {
                assert(lines.includes(label),label);
                if (id) ids.add(id);
            }
        }
        assert(!target('next'));
    }
    const withheld={MHD:['atmosphere','transOil'],BM3:['transOil']};
        assert.deepStrictEqual(ids,new Set([...P.candidates([name]).map(r=>r.id),...(withheld[name]||[])]));
        for(const key of withheld[name]||[])assert(!P.byId.has(key));
}
click('platform.MHD');click('family.Standard');click('next');
click('platform.BM3');click('family.RAM');click('next');click('next');
click('platform.MHD');assert(lines.includes(labels.MHD.Standard[10][0]));
click('platform.BM3');assert(lines.includes(labels.BM3.RAM[20][0]));
click('topic');assert(!view.live()&&view.monitorKeys().length===0);
catalog.observe(d,{present:true,family:'S58'});
click('platform.MHD');click('live');
assert(lines.includes('ACCELERATOR PEDAL') && lines.includes('BOOST TARGET') && lines.includes('psi'));
assert(!lines.includes('BOOST ACTUAL') && !lines.includes('BOOST'));
assert(lines.some(l=>l.includes('vendor equivalence unverified')));
assert(!labels.MHD.Standard.find(r=>r[0]==='Boost (PSI)')[1]);
assert(!labels.BM3.Standard.find(r=>r[0]==='Throttle Angle')[1]);
assert(!labels.BM3.Standard.find(r=>r[0]==='Ambient pressure')[1]);
assert(!target('log.rpm'));
save('MHD');
click('family.Standard');
assert(lines.includes('Related only') && !lines.includes('Vehicle match'));
click('live');
click('platform.BM3');click('live');
assert.deepStrictEqual(view.monitorKeys(),[],'no hidden MAF refresh');
click('next');
assert.deepStrictEqual(view.monitorKeys(),['maf']);
click('prev');
assert(lines.includes('RPM') && !lines.includes('BOOST'));
save('bootmod3');
editable=true; d.speed=0; render();
const delayed = target('log.rpm');
click('family.Flex & maps');
assert(lines.includes('Unmapped') && !target('log.rpm'));
delayed.run();
assert(!picked.has('rpm'));
click('live');
const add = target('log.rpm');
editable=false;add.run();
assert(!picked.has('rpm'));
editable=true;render();
d.freshness.rpm.status='STALE';target('log.rpm').run();
assert(!picked.has('rpm') && !target('log.rpm') && lines.includes('STALE'));
d.freshness.rpm.status='VALID';render();
logger.rec={};target('log.rpm').run();
assert(!picked.has('rpm') && !target('log.rpm'));
logger.rec=null;render();
click('log.rpm');
click('platform.MHD');
click('filter');
assert(lines.includes('RPM') && !lines.includes('SPEED'));
assert.deepStrictEqual(view.monitorKeys(),[],'log picks do not poll hidden observations');
click('log.rpm');
assert(!picked.has('rpm') && !target('log.rpm'));
catalog.reset();render();
assert(!target('log.boostActual'));
assert(!view.needsLambda());
catalog.observe({lambda:1,freshness:{lambda:d.freshness.lambda}});
view.open(catalog,'All');render();
assert(view.needsLambda() && target('log.lambda'));
Object.assign(d,{lambda:null,mixturePaused:true});
d.freshness.lambda.status='STALE';
render();
assert(view.needsLambda() && !target('log.lambda') && lines.includes('PAUSED'));
d.mixturePaused=false;d.freshness.lambda.status='UNSUPPORTED';
render();
assert(!lines.includes('PAUSED'));
view.reset();
assert(!view.needsLambda());
console.log('Platform pages passed 215 labels, 25 capabilities, source filters, navigation and log guards.');
