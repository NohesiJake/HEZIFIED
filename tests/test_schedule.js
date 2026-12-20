'use strict';
const assert=require('assert');
const {select,centerMixture,displayRoom,spare,recordedOrder}=require('../apps/hezified/hz_schedule');
const {Freshness,coherent,ethanolValue}=require('../apps/hezified/qm_freshness');
const cases=['cold','direct','performance','custom','afterLive','afterFuel','logging','stopLogging','shared','noActual','noTarget','stale','recovery','sleep','unsupported','pull'];
for (const name of cases) {
    let now=0;
    const telemetry=new Freshness(()=>now);
    const data={boost:1,boostTarget:1.2,ethanol:35}, seen={};
    for(let i=0;i<80;i++,now+=400){
        const recording=name==='logging'||(name==='stopLogging' && i<30);
        const base=recording?['lambda','hpfp','timing','throttle']:['iat','lambda','throttle'];
        const options={round:i,ethanol:true,pressure:true,available:true,recording,shared:name==='shared',pulling:name==='pull',
            stopped:name==='sleep' && i>=10,dashboard:!(i<10 && ['afterFuel','afterLive'].includes(name)),allowed:()=>name!=='unsupported'};
        const keys=select(base,options);
        if(options.stopped) assert(!keys.length);
        if(!options.dashboard||options.shared||options.pulling) assert.deepStrictEqual(keys,base);
        assert(keys.length+Number(keys.includes('boostCtl'))<=(recording?8:3));
        if(recording) assert(base.every(k=>keys.includes(k)));
        if(name!=='noActual')telemetry.update('boost',1);
        for(const key of keys){
            seen[key]=(seen[key]||0)+1;
            if(key==='boostCtl' && name!=='noTarget' && !(name==='stale'&&i>20) && !(name==='recovery'&&i>10&&i<40))telemetry.update('boostTarget',1.2);
            if(key==='ethanol')telemetry.update('ethanol',35);
        }
        const sample=telemetry.snapshot(data);
        if(i>49){
            const live=!['sleep','shared','unsupported','stale','pull','noTarget'].includes(name);
            assert.strictEqual(coherent(sample,['boost','boostTarget']),live&&name!=='noActual',name);
            if(live)assert.strictEqual(sample.ethanol,35,name);
            if(name==='stale'||name==='sleep')assert.equal(sample.freshness.boostTarget.status,'STALE');
        }
    }
}
for(const banks of [[],['boost'],['boost','boost2']]){
    for(const group of [[],['boostCtl']]){
        const keys=[...banks,'timing','lambda','hpfp',...group];
        const ordered=recordedOrder(Object.freeze(keys),banks.length);
        assert.deepEqual(ordered,[...banks,'lambda',...group,'timing','hpfp']);
        assert.equal(spare(ordered,true),spare(keys,true));
        assert.deepEqual(recordedOrder(ordered,banks.length),ordered);
        const noMixture=keys.filter(k=>k!=='lambda');
        assert.equal(recordedOrder(noMixture,banks.length),noMixture);
    }
}
for(const page of ['qm','fuel','live','thermal','sensors']){
    const visible={[page]:100};
    assert(centerMixture(page,1300,visible));
    assert(!centerMixture(page,1600,visible));
    assert(!centerMixture(page,90,visible));
    assert(!centerMixture(page,300,{[page]:null}));
    assert(!centerMixture('logger',300,visible));
}
for(const dt of [-1,601,Infinity,NaN])assert(!displayRoom(dt));
for(const dt of [0,25,400,599,600])assert(displayRoom(dt));
assert.equal(spare(['boost','boostCtl','iat']),0);
assert.equal(spare(['boost','timing','hpfp','egs']),0);
assert.equal(spare(['boost','boostCtl','iat'],true),5);
for(const v of [undefined,null,NaN,Infinity,-1,0,.1,.5,.6,5,30,50,85,100,101]){
    const known=new Set(), good=v>0&&v<=100;
    assert.strictEqual(ethanolValue(v,'A',known),good?v:null);
    assert.strictEqual(ethanolValue(0,'A',known),good?0:null);
    assert.strictEqual(ethanolValue(0,'B',known),null);
    assert.strictEqual(ethanolValue(0,'A',new Set()),null);
}
console.log(cases.length+' scheduler traces x 32 simulated seconds and ethanol boundaries passed.');
