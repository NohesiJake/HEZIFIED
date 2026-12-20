'use strict';
// Exercise the actual full-screen layout entry point at both kit placements.
const assert=require('assert').strict;
const {draw,layouts,load,d,o,Units}=require('../tools/telemetry_gallery');
const H=load('hezified_layout'), T=load('hz_telemetry'), {TTL}=load('qm_freshness');
const state={status:'VALID',ageMs:0};
const sample={...d,oilPressure:4.75,knock:1,knockRetard:-1.5,misfire:[0,0,0,2,0,0],freshness:{...d.freshness,
    oilPressure:state,knock:state,knockRetard:state,misfire:state}};
assert.equal(layouts.length,12);
for(const [source,label] of [['Throttle plate sensor','PLATE'],['Accelerator pedal','PEDAL'],['Engine pedal','ABS PED']]){
    const view=T.snapshot({...sample,boost:1,boostTarget:1.25,freshness:{...sample.freshness,boost:state,boostTarget:state,
        throttle:{...state,source},iat:{...state,source:'Charge air cooler'}}},o);
    assert.equal(view.items.throttle.label,label);
    assert.equal(view.items.iat.label,'CHARGE');
    assert.equal(view.items.boostTarget.text,'--','unqualified overlay');
}
assert.equal(T.misfires([0,0,0,0]),0);
for(const list of [[],new Array(4),null,[null],[0,0,null],[65535],[1,-1],[1.5],['0']])
    assert.equal(T.misfires(list),null);
const unreliable={...sample,misfire:[0,null],knock:3,knockRetard:NaN,oilPressure:NaN,timing:8};
const stale={...sample,freshness:Object.fromEntries(Object.keys(sample.freshness)
    .map(k=>[k,{status:'VALID',ageMs:TTL[k]||15000}]))};
const unavailable=T.snapshot(stale,o);
for(const key of [...T.fuel,...T.thermal,...T.combustion,'rpm','speed','boost','boostTarget','throttle']){
    assert.equal(unavailable.items[key].text,'--',key);
    for(const status of ['UNAVAILABLE','UNSUPPORTED','STALE','INVALID']){
        const bad={...sample,freshness:{...sample.freshness,[key]:{status,ageMs:0}}};
        assert.equal(T.snapshot(bad,o).items[key].text,'--',key+' '+status);
    }
}
assert.equal(T.snapshot({...sample,gearbox:null,egs:91,freshness:{...sample.freshness,egs:state}},o).items.gearbox.text,'196');
assert.equal(T.snapshot({...sample,freshness:{...sample.freshness,boostTarget:{...state,ageMs:1501}}},o).items.boostTarget.text,'--');
for(const k of ['oilPressure','misfire','knock','knockRetard'])assert.equal(T.snapshot(unreliable,o).items[k].text,'--');
const ids=['ID7','ID8'];
let frames=0;
for(const metric of [false,true]){
    const prefs=metric?{...Units.metric,mixtureUnit:'lambda'}:Units.usa;
    Units.bind({get:k=>prefs[k]});
    const opts=metric?{...o,P:x=>x,V:x=>x,T:x=>x,pDec:2,pU:'bar',vU:'km/h',tU:'°C',boostMax:2.55,
        powerU:'kW',torqueU:'Nm',power:368,torque:660}:o;
    const {items}=T.snapshot(sample,opts);
    assert.equal(items.lambda.text,metric?'0.82':'12.05');
    assert.equal(items.oilPressure.text,metric?'4.75':'68.9');
    assert.equal(items.throttle.text,'100');
    assert.equal(items.misfire.text,'2');
    assert.equal(items.knock.text,'SET');
    assert.equal(items.knockRetard.text,'-1.5');
    for(const id of ids)for(const face of layouts) {
        const run=(data,patch={})=>{
            frames++;
            return draw(id,face,data,{...opts,...patch},false);
        };
        const verify=(data,patch={})=>{
            const {labels}=run(data,patch), all=labels.join(' ').toUpperCase();
            for(const key of ['rpm',...T.ribbon]){
                const item=items[key];
                assert(all.includes(item.label),id+' '+face+' '+item.label);
                assert(labels.some(v=>v.includes(item.text)),id+' '+face+' '+key+' '+item.text);
            }
            for(const u of [opts.vU,opts.pU,opts.tU,opts.powerU,opts.torqueU])assert(all.includes(u.toUpperCase()),face+' '+u);
        };
        verify(sample);
        const clear=run({...sample,knock:0,knockRetard:0,oilPressure:0});
        assert(clear.labels.includes('CLR'),face);
        assert(!clear.labels.includes('SET'),face);
        assert(clear.labels.includes(metric?'0.00':'0.0'),face);
        const pro=Object.fromEntries(load('hz_pro').slots.map(k=>[k,'off']));
        const studio={dashGauge:'lpfp',dashAux:'lpfp',studioC:'lpfp',studioD:'lpfp'};
        H.toggleRight();
        try { verify(sample,{pro,studio}); } finally { H.toggleRight(); }
        const expired=run(stale,{graph:null,peakBoost:null,torque:null,power:null,peakTorque:null,peakPower:null}).labels;
        assert(!expired.some(t=>/SET|CLR|-1\.5|6500|42\.3|68\.9|4\.75|3002|12\.05/.test(t)),face);
        assert(expired.filter(t=>t.includes('--')).length>=12,face);
        const paused=run({...sample,lambda:null,mixturePaused:true,
            freshness:{...sample.freshness,lambda:{status:'STALE',ageMs:3001}}},{gaugeChoice:'lambda'}).labels;
        assert(paused.some(t=>t.includes('PAUSED')),face+' / '+id+' missing recording pause');
        assert(!paused.includes(items.lambda.text),'held an expired mixture');
        assert(run(sample).labels.includes(items.lambda.text),'no automatic recovery');
        const missing=run(unreliable).labels;
        assert(missing.filter(t=>t.includes('--')).length>=3,face);
        const hot=run({...sample,gearbox:115,misfire:[500]},{gearboxWarn:115});
        assert(hot.labels.includes('GEARBOX HOT'),face);
        assert(hot.boxes.some(b=>b.str==='500' && b.color==='#ff354d'),face);
        const cool=run({...sample,gearbox:114.9},{gearboxWarn:115});
        assert(!cool.labels.includes('GEARBOX HOT'));
    }
}
console.log(frames+' full dashboard frames passed on ID7 and ID8 with US, metric, overrides, missing, expired and warning states');
