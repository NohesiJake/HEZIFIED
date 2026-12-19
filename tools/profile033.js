'use strict';
// Desktop only. Run each build in a fresh node --expose-gc process.
// Identical missing-signal input, page callbacks, layouts and software display.
// The old application still executes its historical presentation branches.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),net=require('net');
const {headUnit}=require('../kit/tools/hu-stub');
const layouts=['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro','vector','halo'];
const pages=['dash','exhaust','live','thermal','fuel','logger','tune','faults','sensors'];
const now=()=>Number(process.hrtime.bigint())/1e6;
const round=v=>Math.round(v*100)/100;
const mib=n=>round(n/1048576);
function stats(samples){
    const s=samples.slice().sort((a,b)=>a-b);
    const q=p=>round(s[Math.ceil(s.length*p)-1]);
    return {count:s.length,averageMs:round(s.reduce((a,b)=>a+b,0)/s.length),medianMs:q(.5),p95Ms:q(.95),p99Ms:q(.99),maxMs:q(1)};
}
function memory(force) {
    if(force&&global.gc)global.gc();
    const m=process.memoryUsage();
    return {rssMiB:mib(m.rss),heapMiB:mib(m.heapUsed),externalMiB:mib(m.external)};
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function boot(stage,platform='ID7',observe) {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz033-profile-'));
    const load=k=>require(path.join(stage,'source/javascript',k));
    let attempts=0,errors=0,submissions=0,app;
    const deny=()=>{attempts++;throw new Error('Unexpected transport in desktop workload');};
    // Same process exits after the workload. Block real transports up front.
    net.Socket.prototype.connect=deny;
    require('dgram').createSocket=deny;
    for(const api of [require('http'),require('https')])api.get=api.request=deny;
    const marker=now();
    const log={info(){},warn(){},debug(){},error(){errors++;}};
    const counters=()=>({errors,attempts,submissions});
    function cleanup(){
        try{if(app)app.shutdown();}finally{
            if(path.dirname(dir)===path.resolve(os.tmpdir())&&/^hz033-profile-[\w-]+$/.test(path.basename(dir)))
                fs.rmSync(dir,{recursive:true,force:true});
        }
    }
    try{
        app=headUnit(stage,{dataDir:dir,fresh:true,isolated:true,sets:{
            playLayout:'phantom',renderer:'software',hezifiedActive:false,dashMotion:'reduced',dashIntro:'off'
        },image(){submissions++;},log});
        assert(app.ctx.session.isolated,'requires desktop transport barrier');
        // Older staged versions expect pending() on the desktop session.
        if(!app.ctx.session.pending)app.ctx.session.pending=()=>false;
        const {Freshness}=load('qm_freshness'),snapshot=Freshness.prototype.snapshot;
        Freshness.prototype.snapshot=function(){return snapshot.call(this,{});};
        if(fs.existsSync(path.join(stage,'source/javascript/demo.js')))load('demo').prototype.sample=()=>({});
        assert(['ID7','ID8'].includes(platform));
        app.ui.id8=platform==='ID8';
        if(observe)observe(app,load);
        app.start();
        for(let i=0;i<300&&(!app.handlers.BTN_PAGE||!app.ctx.lifecycle);i++)await delay(10);
        assert(app.handlers.BTN_PAGE&&app.ctx.lifecycle,'startup did not complete');
        app.settings.memoryOnly=true;
        const initialized=now();
        await app.loopFn();
        const first=now();
        assert(submissions>0,'no software display submission');
        const resources=()=>({mainTimers:app.ctx.lifecycle.timers(),subscriptions:app.ctx.lifecycle.subscriptions(),
            settingsListeners:app.settings.listeners.length,layoutListeners:app.display.layoutHandlers.length,
            tickListeners:app.display.tickHandlers.length});
        return {app,load,counters,resources,cleanup,snapshot,startup:{initializedMs:round(initialized-marker),
            readyWithFrameMs:round(first-marker),firstLoopMs:round(first-initialized)}};
    }catch(e){cleanup();throw e;}
}
async function profile(stage,cycles){
    const h=await boot(stage),{app,startup,resources,counters}=h;
    try{
        const before=resources(),memoryBefore=memory(true),samples=[],categories={},peak=Object.assign({},memoryBefore);
        const startSubmissions=counters().submissions;
        async function time(key,fn){
            const start=now();await fn();
            const ms=now()-start;
            samples.push(ms);(categories[key]||(categories[key]=[])).push(ms);
            const m=memory(false);
            for(const k in peak)peak[k]=Math.max(peak[k],m[k]);
        }
        for(let n=0;n<cycles;n++){
            for(const layout of layouts){
                app.settings.set('playLayout',layout,'user');
                await time('layout',()=>app.display.onTab(0));
                await time('steadyDashboard',()=>app.loopFn());
            }
            for(let i=1;i<pages.length;i++){
                await time(pages[i]+'Transition',()=>app.display.onTab(i));
                await time(pages[i]+'Steady',()=>app.loopFn());
            }
            await time('dashboardReturn',()=>app.display.onTab(0));
            const button=app.display.pageTargets.find(t=>t.key==='dash.settings');
            assert(button,'missing dashboard Settings button');
            await time('openSettings',()=>button.run());
            await time('settingsSteady',()=>app.loopFn());
            await time('closeSettings',()=>app.display.onTab(0));
        }
        const memoryAfter=memory(true),after=resources(),counts=counters();
        const reportTimes=[];
        for(let i=0;i<10;i++){
            const t=now();app.ctx.debug.files();reportTimes.push(now()-t);
        }
        const result={host:'desktop software display, offline, missing signals, ID7 fixture',node:process.version,
            build:app.spec.buildRevision,cycles,startup,frames:stats(samples),byCategory:{},
            rendererSubmissions:counts.submissions-startSubmissions,startupSubmissions:startSubmissions,
            memory:{gc:!!global.gc,before:memoryBefore,peakSampled:peak,after:memoryAfter,
                heapGrowthMiB:round(memoryAfter.heapMiB-memoryBefore.heapMiB),rssGrowthMiB:round(memoryAfter.rssMiB-memoryBefore.rssMiB)},
            softwareReport:stats(reportTimes),before,after,errors:counts.errors,transportAttempts:counts.attempts};
        Object.keys(categories).forEach(k=>{result.byCategory[k]=stats(categories[k]);});
        assert.strictEqual(counts.attempts,0);assert.strictEqual(counts.errors,0);
        app.shutdown();result.timersAfterShutdown=app.ctx.lifecycle.timers();
        assert.strictEqual(result.timersAfterShutdown,0);
        return result;
    }finally{h.cleanup();}
}
module.exports={boot,pages,layouts};
if(require.main===module){
    function arg(name,fallback){const i=process.argv.indexOf(name);return i<0?fallback:process.argv[i+1];}
    const cycles=Number(arg('--cycles',5));
    assert(Number.isInteger(cycles)&&cycles>=1&&cycles<=100);
    profile(path.resolve(arg('--dir','dist/hezified')),cycles).then(result=>{
        const body=JSON.stringify(result,null,2)+'\n',out=arg('--out',null);
        if(out)fs.writeFileSync(out,body);
        process.stdout.write(body,()=>process.exit(0));
    },e=>{console.error(e.stack);process.exit(1);});
}
