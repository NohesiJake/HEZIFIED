'use strict';
// Real elapsed time, offline software app loop and isolated renderer recovery.
// Run inside a clean git archive with an adjacent <directory>.sha file.
// node --expose-gc tools/dev04_endurance.js dist/hezified ID7 new-output-dir
// The default is a ten-minute check. Only an explicit --extended run
// computes the four-hour trend. --smoke is a 36 s harness check only.
const fs=require('fs'), path=require('path'), assert=require('assert').strict;
const {createHash}=require('crypto');
const {performance,createHistogram}=require('perf_hooks');
const {Worker}=require('worker_threads');
const {once}=require('events');
const {boot,layouts,pages}=require('./profile033');
const {subscriptionProbe,varySnapshot}=require('./dev04_samples');
const {memoryTrend,nextSample}=require('./dev04_limits');
const [stageArg,id,folder,flag]=process.argv.slice(2);
const smoke=flag==='--smoke',extended=flag==='--extended';
assert([undefined,'--short','--smoke','--extended'].includes(flag));
assert(process.argv.length===(flag?6:5) && folder && (id==='ID7'||id==='ID8') && global.gc);
const mode=smoke?'smoke':extended?'extended':'short';
const root=path.resolve(__dirname,'..'),stage=path.resolve(stageArg),out=path.resolve(folder);
assert.equal(stage,path.join(root,'dist','hezified'));
const sha=smoke?'smoke':fs.readFileSync(root+'.sha','utf8').trim();
assert(smoke||/^[a-f0-9]{40}$/.test(sha));
const duration=smoke?36000:extended?4*3600*1000:600000;
const period=smoke?3000:extended?60000:25000,trialEvery=extended?15:6;
const framePeriod=100, pagePeriod=smoke?1150:extended?15000:5500;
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
const run={id,sha,stageSha256:digest(),pid:process.pid,node:process.version,smoke,mode,duration,period,framePeriod,pagePeriod,
    scope:'Offline desktop. Real elapsed time and software app frame loop. Synthetic data through the real expiry and app subscription logic. Renderer and service are memory-only. Timed fault trials use monotonic deadlines.'};
save('run',run);
function retained(){
    global.gc();global.gc();
    const {heapUsed,external,arrayBuffers,rss}=process.memoryUsage();
    const handles={};
    for(const key of process.getActiveResourcesInfo())handles[key]=(handles[key]||0)+1;
    return {heapUsed,external,arrayBuffers,rss,handles};
}
function stats(h){
    if(!h.count)return {n:0};
    const q=p=>round(h.percentile(p)/1e6);
    return {n:h.count,medianMs:q(50),p95Ms:q(95),p99Ms:q(99),maxMs:round(h.max/1e6),meanMs:round(h.mean/1e6)};
}
function failure(error){
    const reason=String(error&&error.stack||error);
    save('failure',{...run,at:utc(),reason});console.error(reason);process.exit(1);
}
async function runApp(){
    function measure(script,argv){
        const worker=new Worker(path.join(__dirname,script),{argv,workerData:{id,offlineRecovery:true}});
        // Capture early and between-sample failures in the same durable report.
        let stopping=false;
        worker.once('error',failure);
        const exit=new Promise(resolve=>worker.once('exit',code=>{
            if(!stopping||code!==0)failure(new Error(script+' unexpected exit '+code));
            resolve();
        }));
        return async message=>{
            assert(!stopping);
            stopping=!!message.stop;
            const timer=setTimeout(()=>failure(new Error(script+' reply timed out')),90000);
            try{
                const promise=once(worker,'message');
                worker.postMessage(message);
                const [result]=await promise;
                if(stopping)await exit;
                return result;
            }finally{clearTimeout(timer);}
        };
    }
    const recover=measure('dev04_recovery.js',[stage]);
    const project=measure('dev04_projection.js',[stage,'unused','dme-set']);
    const fault=measure('dev04_faults.js',[stage]);
    const probe=subscriptionProbe();
    const {app,counters,resources,cleanup,startup,load,snapshot}=await boot(stage,id,probe.observe);
    try{
        const snapshots=varySnapshot(load,snapshot);
        const before=resources();
        assert.equal(before.settingsListeners,12);
        assert.equal(before.subscriptions,0);
        const faces=layouts.map((name,i)=>({name,tab:0,face:i}));
        const itinerary=[...faces,...pages.slice(1).map((name,i)=>({name,tab:i+1})),{name:'settings',tab:0}];
        const times={},all=createHistogram(),switches=createHistogram(),intervals=createHistogram();
        const steady=createHistogram(),overheads=createHistogram();
        const sample=(h,ms)=>h.record(Math.max(1,Math.round(ms*1e6)));
        for(const p of itinerary)times[p.name]=createHistogram();
        let current=-1,lateFrames=0,missedSlots=0,last=0,checkpoints=0;
        const initial=retained(),startCPU=process.cpuUsage(),started=utc(),start=clock();
        let due=start,previousSteady=false,priorCheckpoint=start,maxGapMs=0;
        const next=()=>nextSample(start,period,duration,checkpoints);
        const trials=[];
        // Run timed faults alongside the application. Never sleep on
        // the main loop to imitate the renderer's 3 s / 15 s deadlines.
        let pending=fault({}).catch(failure);
        async function checkpoint(end){
            const began=clock();
            if(pending && (!smoke||end)){
                trials.push(await pending);pending=null;
            }
            if(!smoke && !end && (checkpoints+1)%trialEvery===0)pending=fault({}).catch(failure);
            const layout=layouts[checkpoints%layouts.length];
            const [renderer,projection]=await Promise.all([recover({layout}),project({layout})]);
            const syntheticSubscriptions=await probe.cycle();
            const live=resources(),metrics=counters();
            assert.deepEqual(live,before);assert.equal(metrics.attempts,0);assert.equal(metrics.errors,0);
            const memory=retained(),cpu=process.cpuUsage(startCPU),elapsedMs=clock()-start;
            const gapMs=clock()-priorCheckpoint;priorCheckpoint=clock();
            maxGapMs=Math.max(maxGapMs,gapMs);
            sample(overheads,clock()-began);
            const record={id,sha,smoke,at:utc(),index:++checkpoints,elapsedMs:round(elapsedMs),cpu,
                cpuOneCorePct:round((cpu.user+cpu.system)/(10*elapsedMs)),memory,live,metrics,...snapshots(),
                gapMs:round(gapMs),steadyInterval:stats(steady),sampleWork:stats(overheads),
                faultTrials:trials.length,lastFault:trials[trials.length-1],
                appFrames:stats(all),navigation:stats(switches),frameInterval:stats(intervals),lateFrames,missedSlots,
                syntheticSubscriptions,renderer,projection};
            fs.appendFileSync(path.join(out,'checkpoints.jsonl'),JSON.stringify(record)+'\n',{flush:true});
            previousSteady=false;
            if(smoke||end||checkpoints===1||checkpoints%trialEvery===0)console.log(id,checkpoints,record.elapsedMs,all.count,memory.heapUsed,metrics.attempts);
            return record;
        }
        while(clock()-start<duration){
            const instant=clock();
            if(instant>=next()){
                await checkpoint(false);continue;
            }
            if(instant<due){await pause(Math.min(due-instant,start+duration-instant));continue;}
            if(last)sample(intervals,instant-last);
            const slot=Math.floor((instant-start)/pagePeriod)%itinerary.length;
            const page=itinerary[slot];
            if(previousSteady && slot===current)sample(steady,instant-last);
            previousSteady=slot===current;last=instant;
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
        // Record any due work even on a late final tick. Keep the actual
        // spacing and fail an extended gap instead of concealing a host sleep.
        while(Number.isFinite(next()))await checkpoint(false);
        const final=await checkpoint(true);
        const byPage=Object.fromEntries(itinerary.map(({name})=>[name,stats(times[name])]));
        app.shutdown();await pause(20);
        const stopped=resources(),rendererStopped=await recover({stop:true});
        const projectionStopped=await project({stop:true});
        assert.equal(projectionStopped.frames,checkpoints);
        assert.equal(projectionStopped.attempts,0);
        const faultStopped=await fault({stop:true});
        const after=retained(),stageAfter=digest();
        const series=fs.readFileSync(path.join(out,'checkpoints.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
        const trend=extended?memoryTrend(series):null;
        const result={...run,started,ended:utc(),startup,initial,before,final,byPage,stopped,rendererStopped,projectionStopped,
            trials,faultStopped,trend,maxGapMs:round(maxGapMs),after,countersAfterShutdown:counters(),stageAfter};
        save('measurements',result);
        assert.equal(stageAfter,run.stageSha256);
        assert.equal(checkpoints,duration/period);
        if(!smoke){
            assert(maxGapMs<period*1.5,'missed observation window, see gapMs');
            if(extended)assert(trend.passed,'post-GC growth exceeds desktop guard rails, see measurements');
        }
        for(const k of ['VALID','STALE','UNSUPPORTED','UNAVAILABLE','staleEdges','restored'])assert(final.ageing[k]>0,k);
        assert.equal(faultStopped.cycles,smoke?1:extended?16:4);
        assert.equal(faultStopped.attempts,0);
        assert.equal(trials.length,faultStopped.cycles);
        assert.equal(rendererStopped.cycles,checkpoints);
        assert.equal(rendererStopped.timers,0);assert.equal(rendererStopped.attempts,0);
        for(const k in stopped)assert.equal(stopped[k],0,k);
        for(const k in byPage)assert(byPage[k].n>0,k);
        assert.equal(counters().attempts,0);assert.equal(counters().errors,0);
        assert(final.elapsedMs>=duration && final.snapshots>=all.count && counters().submissions>=all.count);
        save('final',{...result,passed:true});
        console.log('PASS',mode,id,sha,final.appFrames);
    } finally {cleanup();}
}
runApp().then(()=>process.exit(0),failure);
