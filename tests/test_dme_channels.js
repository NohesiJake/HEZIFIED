'use strict';
// Entirely synthetic. No identifiers here represent a qualified production DME.
const assert=require('assert').strict, path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified','source/javascript');
const load=k=>require(path.join(stage,k));
const D=load('hz_dme_channels'), {Freshness,TTL}=load('qm_freshness');
const {DidReader}=load('kit/dids'), schedule=load('hz_schedule'), T=load('hz_telemetry');
const b={calibration:'fixture-b',tuneState:'stock',sgbdIndex:'fixture',hw:'B-test',sw:'B-1',oilPressure:true,knock:true,knockRetard:true};
const s={calibration:'fixture-s',tuneState:'stock',sgbdIndex:'fixture',hw:'S-test',sw:'S-1',knock:true,zeroIsClear:true};
const profiles={B58:[b],S58:[s]};
const id=(row=b)=>({present:true,address:18,sgbdIndex:row.sgbdIndex,sw:row.sw,hw:row.hw,
    family:row.hw==='S-test'?'S58':'B58',calibration:row.calibration,tuneState:row.tuneState});
const options={P:x=>x,pU:'bar',pDec:2};
function rig(row=b,approved=profiles){
    const env={time:0,active:true,id:id(row),calls:[],values:{},replies:{
        '4436':[19,136], '4201':[100,0], '4A36':[1], '554C':[252]
    }};
    const f=env.f=new Freshness(()=>env.time);
    const reader=new DidReader({physical:async (ecu,sid,bytes,timeout,accept)=>{
        const did=Buffer.from(bytes).toString('hex').toUpperCase();
        env.calls.push([did,ecu,sid,timeout]);
        const payload=env.replies[did];
        if(env.interrupt)env.interrupt(did);
        if(!payload)return null;
        const reply=[0x62,...bytes,...payload];
        return accept(reply)?reply:null;
    }});
    const record=(key,v,status,src,at)=>{
        env.values[key]=v;
        if(v===null)f.fail(key,status,src);
        else f.update(key,v,src,{at});
    };
    env.channel=D.create(reader,f.clock,record,()=>env.id,approved);
    env.step=(slots=3)=>env.channel.step(slots,()=>env.active);
    env.sample=()=>f.snapshot(env.values);
    env.display=()=>T.snapshot(env.sample(),options).items;
    return env;
}
async function gates(){
    for(const family of ['B58','S58']){
        const row=family==='B58'?b:s;
        const identity={...id(row),family};
        assert.equal(D.match(identity),null);
        assert.equal(D.match(identity,profiles),row);
        for(const patch of [{family:'B46'},{family:family==='B58'?'S58':'B58'},{twin:true},{address:19},
            {present:false},{sw:'other'},{hw:null},{sgbdIndex:''},{sw:null},{family:null},{calibration:null},
            {calibration:'other'},{tuneState:undefined},{tuneState:'unknown'},{tuneState:'modified'},
            {mhd:{flashed:true}},{bm3:{flashed:true}},{mhd:{}},{bm3:{flashed:'unknown'}}])
            assert.equal(D.match({...identity,...patch},profiles),null);
        let calls=0;
        const prod=D.create({read:async()=>{calls++;return null;}},()=>0,()=>{},()=>identity);
        assert(!prod.refresh());
        for(let i=0;i<1000;i++)await prod.step(3,()=>true);
        assert.equal(calls,0);
    }
    assert.equal(D.match(id(),{B58:[b],S58:[b]}),null);
    const unknown=rig({...b},{B58:[{...b,oilPressure:false,knockRetard:false}],S58:[]});
    unknown.replies['4A36']=[0];await unknown.step();
    assert.equal(unknown.display().knock.text,'--');
    unknown.time+=400;unknown.replies['4A36']=[1];await unknown.step();
    assert.equal(unknown.display().knock.text,'SET');
    assert.equal(unknown.calls.length,2);
    const e=rig(s);
    e.replies['4A36']=[0];
    await e.step();
    assert.equal(e.display().knock.text,'CLR');
    assert(!e.display().knock.active && !e.display().knock.hot);
    assert.equal(e.sample().oilPressure,null);
    assert.equal(e.sample().knockRetard,null);
    assert.deepEqual(e.calls.map(x=>x[0]),['4A36']);
    e.id=id(b);
    assert(e.channel.refresh());
    assert.equal(e.sample().knock,null);
    e.id.sw='unverified';
    await e.step();
    assert.equal(e.calls.length,1);
}
async function readings(){
    const e=rig();
    for(const key of D.fields)assert.equal(e.sample().freshness[key].status,'UNAVAILABLE');
    await e.step();await e.step();await e.step();
    assert.deepEqual(e.calls,['4436','4201','4A36','554C'].map(k=>[k,18,34,250]));
    assert.equal(e.sample().oilPressure,4);
    assert.equal(e.sample().knock,1);
    assert.equal(e.sample().knockRetard,-1.5);
    assert.equal(e.display().knock.text,'SET');
    assert(e.display().knock.active && !e.display().knock.hot && !e.display().knockRetard.hot);
    e.time=999;
    for(const k of D.fields)assert(e.display()[k].valid);
    e.time=1000;
    for(const k of D.fields){
        assert.equal(e.display()[k].text,'--');
        e.f.update(k,e.values[k],'fixture',{at:0,ttl:15000});
        assert.equal(e.sample()[k],null);
        assert.equal(e.sample().freshness[k].status,'STALE');
        assert.equal(TTL[k],1000);
    }
    e.replies['4436']=[3,232];e.replies['4A36']=[0];e.replies['554C']=[1];
    await e.step();await e.step();await e.step();
    assert.equal(e.sample().oilPressure,0);
    assert.equal(e.display().oilPressure.text,'0.00');
    assert.equal(e.display().knock.text,'--');
    assert.equal(e.sample().knockRetard,.375);
    for(const [did,bytes] of [['4201',null],['4201',[0,0]],['4201',[255,255]],['4436',null],
        ['4436',[3,231]],['4436',[255,255]],['4436',[19,136,0]],['4436',[19]]]){
        const r=rig({...b},{B58:[{...b,knock:false,knockRetard:false}],S58:[]});
        await r.step();
        assert.equal(r.sample().oilPressure,4);
        r.replies[did]=bytes;
        await r.step();
        assert.equal(r.sample().oilPressure,null);
        const n=r.calls.length;
        await r.step();
        assert.equal(r.calls.length,n);
        r.time=30000;r.replies['4436']=[19,136];r.replies['4201']=[100,0];
        await r.step();
        assert.equal(r.sample().oilPressure,4);
    }
    for(const bytes of [[2],[255],[1,0],[],null]){
        const r=rig(s);r.replies['4A36']=bytes;
        await r.step();assert.equal(r.display().knock.text,'--');
    }
    // No stale, estimated or untracked values at the rendering boundary.
    for(const k of D.fields){
        const data=e.sample();
        for(const meta of [null,{status:'ESTIMATED',ageMs:0},{status:'VALID',ageMs:NaN},
            {status:'VALID',ageMs:-1},{status:'VALID',ageMs:1000}]){
            const input={...data,[k]:1,freshness:{...data.freshness,[k]:meta}};
            assert.equal(T.snapshot(input,options).items[k].text,'--');
        }
    }
    const late=rig();
    late.interrupt=k=>{if(k==='4201')late.time+=250;};
    await late.step();assert.equal(late.sample().oilPressure,null);
}
async function lifecycle(){
    for(const did of ['4436','4201','4A36','554C']){
        for(const action of ['pause','reset','change','timeout']){
            const e=rig();
            e.interrupt=k=>{
                if(k!==did)return;
                if(action==='pause')e.active=false;
                if(action==='reset')e.channel.reset();
                if(action==='change')e.id=id(s);
                if(action==='timeout')e.time+=1000;
            };
            const key=did==='4A36'?'knock':did==='554C'?'knockRetard':'oilPressure';
            if(key!=='oilPressure')await e.step();
            if(key==='knockRetard')await e.step();
            await e.step();
            assert.equal(e.sample()[key],null,action+' '+did);
            if(did==='4436')assert.equal(e.calls.length,1);
        }
    }
    const e=rig();
    await Promise.all([e.step(),e.step()]);
    assert.equal(e.calls.length,2);
    e.active=false;e.channel.reset();
    for(const key of D.fields)assert.equal(e.sample()[key],null);
    await e.step();e.active=true;await e.step();
    assert.equal(e.calls.length,2,'cached pre-sleep identity is ineligible');
    e.id=id();await e.step();
    assert.equal(e.sample().oilPressure,4);
    assert.equal(e.calls.length,4);
    const budget=rig();
    let added=0;
    for(let round=0;round<256;round++){
        const base=['boost','lambda','iat','throttle'].slice(0,1+round%4);
        const keys=schedule.select(base,{round,dashboard:true,available:true,pressure:true,ethanol:true,allowed:()=>true});
        const slots=schedule.spare(keys), before=budget.calls.length;
        const used=keys.reduce((n,k)=>n+(k==='boost'?0:k==='boostCtl'?2:1),0);
        await budget.step(slots);
        const extra=budget.calls.length-before;
        assert(used+extra<=3);
        added+=extra;
    }
    assert(added>0);
    console.log('256 synthetic approved rounds stayed within three slots, '+added+' fixture reads');
}
async function malformed(){
    let reply, count=0;
    const rd=new DidReader({physical:async()=>reply});
    for(const [spec,header,n] of [
        [{did:'4436',bytes:2},[98,68,54],2],[{did:'4201',bytes:2},[98,66,1],2],
        [{did:'4A36'},[98,74,54],1],[{did:'554C',signed:true},[98,85,76],1],
        [{obd:'0E'},[65,14],1],[{obd:'24',bytes:2},[65,36],4],
        [{did:'F434',bytes:2},[98,244,52],4],[{did:'F470',at:3,bytes:2},[98,244,112],10],
        [{obd:'70',at:1,bytes:2},[65,112],10],[{did:'F477',at:1},[98,244,119],5],
        [{did:'F487',at:1,bytes:2},[98,244,135],5],[{did:'DB32',bytes:2},[98,219,50],8]
    ]){
        const full=header.concat(Array(n).fill(1));
        if(spec.did==='F470')full[header.length]=3;
        reply=full;
        assert.equal(await rd.read(spec),spec.bytes===2?257:1);
        for(const bad of [null,[],{...full,length:full.length},full.slice(0,-1),full.concat(0),full.concat(Array(4096).fill(0)),
            [0,...full.slice(1)],full.map((x,i)=>i===1?x+1:x),[127,34,49],[127,34,49,0],
            ...[NaN,-1,256,1.1,undefined,'1'].map(x=>full.slice(0,-1).concat(x))]){
            reply=bad;
            assert.equal(await rd.read(spec),null);count++;
        }
    }
    console.log(count+' malformed, missing, mismatched and negative replies suppressed across 12 schemas');
}
(async()=>{
    await gates();await readings();await lifecycle();await malformed();
    console.log('DME channels passed, including 2,000 disabled rounds and 16 interrupted reads');
})().catch(e=>{console.error(e);process.exitCode=1;});
