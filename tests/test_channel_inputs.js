'use strict';
// No transport. Verify the surviving pressure consumers with synthetic inputs.
const assert=require('assert').strict, path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=k=>require(path.join(stage,'source/javascript',k));
const Live=load('qm_live'), Pressure=load('hz_pressure'), P=load('hz_powertrain');
const engine=P.decodedSource('boost',{did:'F470'},true);
const d={rpm:4000,ambient:25,throttle:90,boostActual:1.7,boostTarget:1.9,freshness:{}};
const src=(source='Sport display',ageMs=0,value=.75,status='VALID')=>({value,meta:{status,ageMs,source}});
const run=(input,fields={},options={})=>Live.estimates({...d,...fields},{baro:100,estimateInput:input,...options});
const valid=run(src());
assert.equal(valid.basis,'Sport display');
assert.equal(valid.speed,Live.turboSpeed(1.75,25,4000));
assert.equal(valid.position,13); // Existing no-target EST, not a measured duty or position.
assert.equal(run(src(engine)).basis,'Engine input');
assert.equal(run(src(engine)).position,valid.position);
assert.deepEqual(run(src(),{boostActual:0,boostTarget:null}),valid);
assert.deepEqual(run(src(),{boostActual:3.2,boostTarget:4}),valid);
for(const input of [null,{},src('Engine unit'),src('Driver demand'),src('DME wrong'),
    src('Sport display',2000),src('Sport display',-1),src(engine,3000),
    src(P.decodedSource('boost',{did:'F470'},false)),src(engine,0,null),
    src(engine,0,Infinity),src(engine,30,1,'STALE')]){
    const {speed,position}=run(input);
    assert.equal(speed,null);assert.equal(position,null);
}
for(const rpm of [null,NaN,-1,0,400,500]){
    const model=run(src(),{rpm});
    assert.equal(model.speed,null);
    assert.equal(model.position,null);
}
for(const baro of [null,0,-1,NaN,Infinity])assert.equal(run(src(),{},{baro}).speed,null);
assert.equal(run(src(),{},{baroEstimated:true}).speed,null);
assert.equal(run(src(),{ambient:null}).speed,null);
assert.equal(run(src(),{throttle:null}).position,null);
assert.equal(Live.pressureRatio(-1.01,100),null);
assert.equal(Live.pressureRatio(.9,90),2);
assert.equal(Live.wgEstimate({rpm:2000,boost:.05,throttle:30}),70);
assert.equal(Live.wgEstimate({rpm:2000,boost:.9,throttle:30,boostTarget:1.3}),0);
const warn=(n,base=2.55,units=[1,'bar'])=>Pressure.alerts(src('Sport display',0,n),base,units);
assert(!warn(.5).load && warn(.51).load);
assert(!warn(.6).liveLoad && warn(.61).liveLoad);
assert(!warn(2.46).high && warn(2.48).high);
assert(warn(2.48,37,[14.5038,'psi']).high);
assert(!warn(.50,255,[100,'kPa']).widgetLoad && warn(.51,255,[100,'kPa']).widgetLoad);
assert.equal(warn(2.48).source,'Sport display');assert(!('value' in warn(2.48)));
assert(!Pressure.alerts(src(engine,3000,2.5,'STALE'),2,[1,'bar']).high);
function qualified(key,at){
    const pressure=Pressure.describe(key,{did:'F470'},at,true);
    return {pressure,source:pressure.source,ageMs:25,status:'VALID'};
}
const a=qualified('boostActual',1000),t=qualified('boostTarget',1500);
const pair={...d,freshness:{boostActual:a,boostTarget:t}};
assert.equal(Pressure.describe('boostActual',{did:'4AB0'},1234,true),null);
assert.equal(Pressure.describe('boostActual',{did:'F470'},NaN,true),null);
assert(!Pressure.trusted('bogus',{pressure:{key:'bogus'}}));
assert(!Pressure.trusted('boostActual',t));
assert.equal(P.value('boostActual',pair),1.7);
assert.equal(P.value('boostTarget',pair),1.9);
assert.equal(Pressure.overlay(pair),null); // Same fallback PID and timing cannot establish measurement site.
a.pressure.location=t.pressure.location='synthetic';
assert(Pressure.comparable(pair));assert.equal(Pressure.overlay(pair),1.9);
t.pressure.at=1501;assert(!Pressure.comparable(pair));
t.pressure.at=1500;t.ageMs=526;assert(!Pressure.comparable(pair));
t.ageMs=25;t.pressure.location='synthetic-2';assert(!Pressure.comparable(pair));
for(const m of [{status:'UNAVAILABLE'},{ageMs:3000},{ageMs:-1},{source:'Sport display'}])
    assert.equal(P.value('boostActual',{...d,freshness:{boostActual:{...a,...m}}}),null);
console.log('Qualified pressure, comparison coherence, private alert thresholds and model input failures passed.');
