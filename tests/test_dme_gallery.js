'use strict';
// Fixed presentation expectations for every synthetic DME gallery preset.
// The production data paths are never qualified by these fixture labels.
const assert=require('assert').strict;
const {d,o,layouts,draw,load}=require('../tools/telemetry_gallery');
const {syntheticDme}=require('../tools/simulator/render');
const fixtures=require('./telemetry-fixtures.json');
const fixture=k=>({...fixtures[k].extends?fixture(fixtures[k].extends):{},...fixtures[k]});
const T=load('hz_telemetry');
const cases={
    'dme-set':['68.9','SET'],
    'dme-clr':['68.9','CLR'],
    'dme-positive':['4.75','SET'],
    'dme-zero':['0.0','CLR'],
    'dme-stale':['--','--'],
    'dme-missing':['--','--'],
    'dme-unqualified':['--','--']
};
let frames=0;
for(const [key,expected] of Object.entries(cases)){
    const raw=fixture(key);
    const data={...d,freshness:{...d.freshness}};
    syntheticDme(data,raw);
    const opts=raw.metric?{...o,P:x=>x,pU:'bar',pDec:2}:o;
    if(key==='dme-stale'){
        assert.equal(data.oilPressure,4.75);
        assert.equal(data.freshness.knock.ageMs,1000);
    }
    if(key==='dme-unqualified'){
        assert.equal(raw.knock,1);
        assert.equal(data.knock,null);
        assert.equal(data.freshness.knock.status,'UNSUPPORTED');
    }
    const {items}=T.snapshot(data,opts);
    assert.deepEqual([items.oilPressure.text,items.knock.text],expected,key);
    for(const id of ['ID7','ID8'])for(const face of layouts){
        const frame=draw(id,face,data,opts,false);
        assert(!items.knockRetard && !frame.labels.includes('KR AVG'));
        for(const [i,label] of ['OIL PRESS','KNOCK'].entries()){
            const j=frame.labels.indexOf(label);
            assert(j>=0,face+' '+label);
            const value=frame.labels[j+1]===opts.pU?frame.labels[j+2]:frame.labels[j+1];
            assert.equal(value.replace(/°$/,''),expected[i],face+' '+key+' '+label);
        }
        if(expected[1]==='--')assert(!frame.labels.some(v=>['SET','CLR','68.9','-1.5°'].includes(v)),face+' '+key);
        frames++;
    }
}
assert.equal(frames,168);
console.log(frames+' synthetic dashboard views passed retirement, zero, SET, CLR, stale, missing and unqualified checks.');
