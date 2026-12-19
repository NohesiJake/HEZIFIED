'use strict';
// Offline only. All request methods record calls and return synthetic replies.
const assert=require('assert/strict'),path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified','source/javascript');
const {FaultScanner,clearReason}=require(path.join(stage,'qm_faults'));
const {Freshness}=require(path.join(stage,'qm_freshness'));
async function run(){
    let now=100,blocked='Moving',calls=[],onRequest=()=>{},opened=0;
    const make=()=> {
        const f=new FaultScanner({dataDir:stage,log:{info(){},warn(){}},clearBlock:()=>blocked});
        f.scan_={ecus:[{addr:1,dtcs:[{}]},{addr:2,dtcs:[{}]}],pcodes:['mock']};
        const record=async(kind)=>{calls.push(kind);onRequest(kind);return kind==='group'?new Map():null;};
        f.link=async()=>{opened++;return {functional:()=>record('group'),physical:()=>record('unit')};};
        f.quiet=async()=>{};
        f.scan=async()=>record('rescan');
        return f;
    };
    const tap=async f=>{await f.clearAll();await f.clearAll();assert(!f.busy);assert(!f.armed);};
    await tap(make());
    assert.deepEqual(calls,[],'moving must block before opening the link');
    assert.equal(opened,0);
    const t=new Freshness(()=>now),v={},bad={};
    const sample=(speed,rpm)=>{
        v.speed=speed;v.rpm=rpm;
        for(const k of ['speed','rpm']) t.update(k,v[k],'Vehicle signal');
    };
    const reasons=()=>clearReason(t,v,bad);
    assert(reasons());
    for(const [speed,rpm] of [[1,0],[0.01,0],[-1,0],[0,1],[0,700],[null,0],[0,null],[0,NaN],['0',0]]){
        sample(speed,rpm);blocked=reasons();assert(blocked);await tap(make());
    }
    sample(0,0);assert.equal(reasons(),'');
    bad.speed=1;assert(reasons());delete bad.speed;
    now+=2001;assert(reasons());t.update('speed',0,'Vehicle signal');assert(reasons());
    sample(0,0);t.fail('speed','INVALID');assert(reasons());
    assert.equal(opened,0);
    blocked='';
    const noGate=make();noGate.clearBlock=null;await tap(noGate);assert.equal(opened,0);
    const armed=make();await armed.clearAll();assert(armed.armed);blocked='Moving';await armed.clearAll();
    assert(!armed.armed);assert.equal(opened,0);
    blocked='';
    const waiting=make();waiting.quiet=async()=>{blocked='Missing speed';};
    await tap(waiting);assert.deepEqual(calls,[]);
    for(const stop of [1,2,3,4,5]){
        calls=[];blocked='';
        onRequest=()=>{if(calls.length===stop)blocked='Moving';};
        const f=make();await tap(f);
        assert.equal(calls.length,stop);assert(!calls.includes('rescan'));assert.match(f.msg,/Moving/);
    }
    blocked='';calls=[];
    // A refusal can lead to an extended-session request, a guarded
    // second attempt and restoration. Interrupt each await in turn.
    for(let stop=1;stop<=5;stop++){
        blocked='';const f=make(),sequence=[];
        f.link=async()=>({
            functional:async()=>{sequence.push('group');if(stop===1)blocked='Moving';return new Map();},
            physical:async(addr,sid,data)=>{
                sequence.push(sid===0x10?'session'+data[0]:'unit');
                await Promise.resolve();
                if(sequence.length===stop)blocked='Moving';
                return sid===0x10?[0x50,data[0]]:[0x7f,0x14,0x22];
            }
        });
        await tap(f);
        assert.deepEqual(sequence,['group','unit','session3','unit','session1'].slice(0,stop));
        assert.match(f.msg,/Moving/);
    }
    blocked='';calls=[];
    const transient=make();onRequest=()=>transient.cancelClear();
    await tap(transient);assert.deepEqual(calls,['group']);
    console.log('Fault clear interlock passed including lost motion evidence, interrupted retries and rescans.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
