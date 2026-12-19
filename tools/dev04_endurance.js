'use strict';
// Real elapsed time, offline software app loop and isolated renderer recovery.
// Run inside a clean git archive with an adjacent <directory>.sha file.
// node --expose-gc tools/dev04_endurance.js dist/hezified ID7 new-output-dir
// --smoke is a separate, clearly marked 36 s harness check.
const fs=require('fs'), path=require('path'), assert=require('assert').strict;
const {createHash}=require('crypto');
const {performance,createHistogram}=require('perf_hooks');
const {Worker}=require('worker_threads');
const {once}=require('events');
const {boot,layouts,pages}=require('./profile033');
const {syntheticDme}=require('./simulator/render');
const fixtures=require('../tests/telemetry-fixtures.json');
const [stageArg,id,folder,flag]=process.argv.slice(2);
const smoke=flag==='--smoke';
assert(process.argv.length===(smoke?6:5) && folder && (id==='ID7'||id==='ID8') && global.gc);
const root=path.resolve(__dirname,'..'),stage=path.resolve(stageArg),out=path.resolve(folder);
assert.equal(stage,path.join(root,'dist','hezified'));
const sha=smoke?'smoke':fs.readFileSync(root+'.sha','utf8').trim();
assert(smoke||/^[a-f0-9]{40}$/.test(sha));
const duration=smoke?36000:4*3600*1000, period=smoke?3000:60000;
const framePeriod=100, pagePeriod=smoke?1150:15000;
fs.mkdirSync(out); // An earlier run can never be overwritten.
const save=(base,data)=>fs.writeFileSync(path.join(out,base+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
const clock=()=>performance.now(),utc=()=>new Date().toISOString(),round=n=>Number(n.toFixed(3));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function digest(){
    const hash=createHash('sha256');
    function walk(sub){
        for(const name of fs.readdirSync(path.join(stage,sub)).sort()){
            const key=sub?sub+'/'+name:name, file=path.join(stage,key);
            const stat=fs.lstatSync(file);
            assert(!stat.isSymbolicLink());
            if(stat.isDirectory())walk(key);
            else{
                assert(stat.isFile());
                hash.update(key+'\0'+stat.size+'\0').update(fs.readFileSync(file));
            }
        }
    }
    walk('');return hash.digest('hex');
}
const run={id,sha,stageSha256:digest(),pid:process.pid,node:process.version,smoke,duration,period,framePeriod,pagePeriod,
    scope:'Offline desktop. Real elapsed time and software app frame loop. Synthetic data after snapshot. Renderer disconnects, priority changes and subscriptions use in-memory services.'};
save('run',run);
function retained(){
    global.gc();global.gc();
    const {heapUsed,external,arrayBuffers,rss}=process.memoryUsage();
    const handles={};
    for(const key of process.getActiveResourcesInfo())handles[key]=(handles[key]||0)+1;
    return {heapUsed,external,arrayBuffers,rss,handles};
}
function subscriptions(load){
    let opened=0,closed=0,delivered=0;
    const callbacks=[];
    const fail=()=>assert.fail('unexpected retry or subscription error');
    const activity=load('hz_activity').create({
        async watch(iface,version,handlers){
            opened++;callbacks.push(handlers.sample);
            return {shutdown(){closed++;}};
        }
    },{clear(){},later:fail},{warn:fail});
    for(let i=0;i<6;i++)activity.register('fixture.'+i,{sample(){delivered++;}});
    return async()=>{
        activity.set(true);await new Promise(resolve=>setImmediate(resolve));
        assert.equal(activity.count(),6);
        callbacks.forEach(fn=>fn(1));
        activity.set(false);
        callbacks.forEach(fn=>fn(2));
        callbacks.length=0;
        assert.equal(activity.count(),0);assert.equal(delivered,opened);assert.equal(closed,opened);
        return {opened,delivered,closed,active:activity.count()};
    };
}
function stats(h){
    if(!h.count)return {n:0};
    const q=p=>round(h.percentile(p)/1e6);
    return {n:h.count,medianMs:q(50),p95Ms:q(95),p99Ms:q(99),maxMs:round(h.max/1e6),meanMs:round(h.mean/1e6)};
}
const fixtureNames=Object.keys(fixtures).filter(k=>k.startsWith('dme-'));
function resolve(name){
    const f=fixtures[name];return f.extends?{...resolve(f.extends),...f}:f;
}
const dme=fixtureNames.map(resolve);
function varySnapshot(load){
    const proto=load('qm_freshness').Freshness.prototype,base=proto.snapshot;
    let frame=0;
    proto.snapshot=function(){
        const data=base.call(this,{}), wave=Math.sin(frame/37),block=Math.floor(frame/20)%9;
        if(block!==8){
            const signal={rpm:Math.round(4200+wave*3400),speed:100+wave*45,gear:4,torque:500+wave*140,powerPct:55+wave*24,
                boostFes:1.2+wave,boostDme:1.2+wave,boostActual:1.2+wave,boostTarget:1.35+wave,lambda:.9+wave*.1,
                iat:28+wave*4,oil:block===7?140:100,gearbox:80,coolant:88,throttle:55+wave*44,
                hpfp:160+wave*30,lpfp:5.6,ethanol:35,timing:12,loadTarget:100,loadActual:97,ambient:18};
            for(const key in signal){
                data[key]=signal[key];
                data.freshness[key]={status:'VALID',ageMs:0,source:'Synthetic',value:signal[key]};
            }
            syntheticDme(data,dme[block%dme.length]);
        }
        frame++;return data;
    };
    return ()=>frame;
}
async function runApp(){
    function measure(script,argv){
        const worker=new Worker(path.join(__dirname,script),{argv,workerData:{id,offlineRecovery:true}});
        const exit=once(worker,'exit');
        // Fail immediately even if an error occurs between checkpoints.
        worker.on('error',e=>{throw e;});
        return async message=>{
            const promise=once(worker,'message');
            worker.postMessage(message);
            const [result]=await promise;
            if(message.stop)assert.equal((await exit)[0],0);
            return result;
        };
    }
    const recover=measure('dev04_recovery.js',[stage]);
    const project=measure('dev04_projection.js',[stage,'unused','dme-set']);
    const {app,counters,resources,cleanup,startup,load}=await boot(stage,id);
    try{
        const subscribe=subscriptions(load),snapshots=varySnapshot(load);
        const before=resources();
        assert.equal(before.settingsListeners,12);
        assert.equal(before.subscriptions,0);
        const faces=layouts.map((name,i)=>({name,tab:0,face:i}));
        const itinerary=[...faces,...pages.slice(1).map((name,i)=>({name,tab:i+1})),{name:'settings',tab:0}];
        const times={},all=createHistogram(),switches=createHistogram(),intervals=createHistogram();
        const sample=(h,ms)=>h.record(Math.max(1,Math.round(ms*1e6)));
        for(const p of itinerary)times[p.name]=createHistogram();
        let current=-1,lateFrames=0,missedSlots=0,last=0,checkpoints=0;
        const initial=retained(),startCPU=process.cpuUsage(),started=utc(),start=clock();
        let due=start,next=start+period;
        async function checkpoint(end){
            const layout=layouts[checkpoints%layouts.length];
            const [renderer,projection]=await Promise.all([recover({layout}),project({layout})]);
            const syntheticSubscriptions=await subscribe();
            const live=resources(),metrics=counters();
            assert.deepEqual(live,before);assert.equal(metrics.attempts,0);assert.equal(metrics.errors,0);
            const memory=retained(),cpu=process.cpuUsage(startCPU),elapsedMs=clock()-start;
            const record={id,sha,smoke,at:utc(),index:++checkpoints,elapsedMs:round(elapsedMs),cpu,
                cpuOneCorePct:round((cpu.user+cpu.system)/(10*elapsedMs)),memory,live,metrics,snapshots:snapshots(),
                appFrames:stats(all),navigation:stats(switches),frameInterval:stats(intervals),lateFrames,missedSlots,
                syntheticSubscriptions,renderer,projection};
            fs.appendFileSync(path.join(out,'checkpoints.jsonl'),JSON.stringify(record)+'\n',{flush:true});
            if(smoke||end||checkpoints===1||checkpoints%15===0)console.log(id,checkpoints,record.elapsedMs,all.count,memory.heapUsed,metrics.attempts);
            return record;
        }
        while(clock()-start<duration){
            const instant=clock();
            if(instant>=next && next<start+duration){
                await checkpoint(false);next+=period;continue;
            }
            if(instant<due){await pause(Math.min(due-instant,start+duration-instant));continue;}
            if(last)sample(intervals,instant-last);last=instant;
            const slot=Math.floor((instant-start)/pagePeriod)%itinerary.length;
            const page=itinerary[slot];
            if(slot!==current){
                if(page.face!=null){
                    app.settings.set('playLayout',page.name,'user');
                    assert.equal(app.settings.get('playLayout'),page.name);
                }
                await app.display.onTab(page.tab);
                if(page.name==='settings'){
                    const b=app.display.pageTargets.find(t=>t.key==='dash.settings');
                    assert(b);await b.run();
                }
                current=slot;sample(switches,clock()-instant);
            }
            const begin=clock();await app.loopFn();
            const ms=clock()-begin;
            sample(times[page.name],ms);sample(all,ms);
            if(ms>framePeriod)lateFrames++;
            due+=framePeriod;
            while(due<clock()){missedSlots++;due+=framePeriod;}
        }
        const final=await checkpoint(true);
        const byPage=Object.fromEntries(itinerary.map(({name})=>[name,stats(times[name])]));
        app.shutdown();await pause(20);
        const stopped=resources(),rendererStopped=await recover({stop:true});
        const projectionStopped=await project({stop:true});
        assert.equal(projectionStopped.frames,checkpoints);
        assert.equal(projectionStopped.attempts,0);
        const after=retained(),stageAfter=digest();
        const result={...run,started,ended:utc(),startup,initial,before,final,byPage,stopped,rendererStopped,projectionStopped,
            after,countersAfterShutdown:counters(),stageAfter};
        save('measurements',result);
        assert.equal(stageAfter,run.stageSha256);
        assert.equal(checkpoints,duration/period);
        assert.equal(rendererStopped.cycles,checkpoints);
        assert.equal(rendererStopped.timers,0);assert.equal(rendererStopped.attempts,0);
        for(const k in stopped)assert.equal(stopped[k],0,k);
        for(const k in byPage)assert(byPage[k].n>0,k);
        assert.equal(counters().attempts,0);assert.equal(counters().errors,0);
        assert(final.elapsedMs>=duration && final.snapshots>=all.count && counters().submissions>=all.count);
        save('final',{...result,passed:true});
        console.log('PASS',smoke?'SMOKE':'4H',id,sha,final.appFrames);
    } finally {cleanup();}
}
runApp().then(()=>process.exit(0),error=>{
    save('failure',{...run,at:utc(),reason:error.stack});console.error(error.stack);process.exit(1);
});
