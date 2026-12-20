'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const {spawnSync}=require('child_process');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const out=path.resolve(process.argv[3]||'preview/endurance.json');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-endurance-'));
const load=n=>require(path.join(stage,'source/javascript',n));
const {Logger}=load('qm_logger');
const Simulator=require('./simulator/render');
const sim=Simulator.create(stage,path.resolve(__dirname,'../tests/telemetry-fixtures.json'));
const samples=[], pageTimes=[], errors=[], mem=[];
const log={info(){},warn(){},error(...args){errors.push(args.map(a=>String(a)).join(' '));},debug(){}};
const now=()=>Number(process.hrtime.bigint())/1e6;
const snapshot=label=>{if(global.gc)global.gc();const m=process.memoryUsage();mem.push({label,heap:m.heapUsed,rss:m.rss,external:m.external});};
const summarize=a=>{const s=a.slice().sort((x,y)=>x-y);return {count:s.length,medianMs:+s[Math.floor(s.length*.5)].toFixed(2),p95Ms:+s[Math.ceil(s.length*.95)-1].toFixed(2),maxMs:+s[s.length-1].toFixed(2)}};
const result={};
(async()=>{
    // Actual page/navigation and settings callbacks, with memory-only
    // persistence after the separate startup persistence tests.
    let frames=0;
    const app=headUnit(stage,{dataDir:root,fresh:true,live:true,isolated:true,sets:{hezifiedActive:false,flexBlend:true,renderer:'software'},
        image:()=>{frames++;},log});
    app.start();
    for(let i=0;i<100&&(!app.ctx.lifecycle||typeof app.display.onTab!=='function');i++)await new Promise(r=>setTimeout(r,20));
    assert(app.ctx.lifecycle&&typeof app.display.onTab==='function','startup failed');
    app.settings.memoryOnly=true;
    const before={listeners:app.settings.listeners.length,timers:app.ctx.lifecycle.timers(),subscriptions:app.ctx.lifecycle.subscriptions(),
        ticks:app.display.tickHandlers.length,layouts:app.display.layoutHandlers.length};
    await app.ctx.display.onTab(0);snapshot('start');const frameStart=frames;
    for(let i=0;i<1000;i++){
        const t=now();
        app.settings.set('playLayout',Simulator.layouts[i%Simulator.layouts.length],'user');
        if(i%5===0)app.settings.set('displayProfile',['custom','daily','performance','track','diagnostics'][(i/5)%5],'user');
        if(i%9===0)app.settings.set('appearanceAccent',['phantom','ice','cobalt'][Math.floor(i/9)%3],'user');
        await app.ctx.display.onTab(0);samples.push(now()-t);
        if((i+1)%250===0)snapshot('dashboard '+(i+1));
    }
    for(let i=0;i<1000;i++){
        const t=now();await app.ctx.display.onTab(i%11);pageTimes.push(now()-t);
        if((i+1)%250===0)snapshot('page '+(i+1));
    }
    assert(frames-frameStart>=2000,'both navigation and dashboard frames required');
    // Corrupt saved choices normalize without activating a vehicle session.
    app.settings.set('playLayout','unsupported-value','app');
    app.settings.set('displayProfile','unsupported-value','app');
    await app.ctx.display.onTab(0);assert(Simulator.layouts.includes(app.settings.get('playLayout')));assert(['custom','daily','performance','track','diagnostics'].includes(app.settings.get('displayProfile')));
    const after={listeners:app.settings.listeners.length,timers:app.ctx.lifecycle.timers(),subscriptions:app.ctx.lifecycle.subscriptions(),
        ticks:app.display.tickHandlers.length,layouts:app.display.layoutHandlers.length};
    assert.deepStrictEqual(after,before,'callback or timer accumulation');
    assert.deepStrictEqual(app.ctx.session.counters,{watch:0,proxy:0,set:0,call:0});
    app.shutdown();assert.equal(app.ctx.lifecycle.timers(),0);
    result.dashboard=summarize(samples);result.pageNavigation=summarize(pageTimes);result.callbacks={before,after,mainTimersAfterShutdown:app.ctx.lifecycle.timers()};
    result.emulatorFrames=frames;assert.equal(errors.length,0,errors.join(';'));result.applicationErrors=0;
    // Long synthetic history and repeated recording using the real logger.
    let time=Date.now(),history=load('hz_instruments').history(),maxHistory=0;
    for(let i=0;i<14400;i++){const data={boostActual:i%40/20};const h=history(data,time+i*125,'boostActual',12,true);maxHistory=Math.max(maxHistory,h.samples.length);}
    assert(maxHistory>=96 && maxHistory<=98);
    const powertrain=load('hz_powertrain').create();
    const sample={rpm:2000,boostActual:.8,lambda:1,egs:80,freshness:{}};
    for(const k of ['rpm','boostActual','lambda','egs'])
        sample.freshness[k]={source:'Synthetic',ageMs:0,status:'VALID'};
    require('./synthetic_sources').qualify(load,sample);
    powertrain.observe(sample);
    const values={logChannels:'rpm,boost,boostActual,lambda,egs,gearbox',logQuality:'on',logAuto:false};
    const settings={get:k=>values[k],set:(k,v)=>{values[k]=v;}};
    const logger=new Logger({dir:root,settings,log,powertrain,usbDisabled:true});
    assert.deepEqual(logger.channels(),['rpm','boostActual','egs','lambda']);
    let captures=0;
    for(let i=0;i<100;i++){
        logger.start(false);assert(logger.rec,'recording open failed');logger.mark();
        for(let j=0;j<14;j++){time+=125;sample.rpm=2000+i;logger.feed(sample,{num:3},time);}
        assert(logger.rec.rows>=10);logger.stop();assert(!logger.rec);captures++;
    }
    result.recordings={cycles:captures,retained:logger.list().length};assert(result.recordings.retained<=30);
    result.trace={samples:14400,virtualSeconds:1800,maxEntries:maxHistory};
    // Data loss and recovery across all real renderer targets.
    let transitions=0;const targetTimes=[];
    for(let i=0;i<100;i++){
        const preferences={layout:Simulator.layouts[i%Simulator.layouts.length],surface:sim.schema.surfaces[i%7],status:['missing','stale','disconnected'][i%3]};
        let t=now();const no=sim.render({preferences,telemetry:sim.schema.scenarios.reference});assert(no.d.length>0);
        preferences.status='normal';const recovered=sim.render({preferences,telemetry:sim.schema.scenarios.recovered});assert(recovered.d.length===no.d.length);
        targetTimes.push(now()-t);transitions++;
    }
    result.lossRecovery={cycles:transitions,drawPairs:summarize(targetTimes)};
    snapshot('end');
    result.memory=mem;
    // Separate processes model actual MainApp startup/shutdown and isolate
    // module globals. Fail each process on real service calls.
    const children=[];
    for(let i=0;i<8;i++){
        const t=now(),r=spawnSync(process.execPath,[path.join(__dirname,'../tests/test_isolation.js'),stage],{encoding:'utf8',timeout:20000});
        assert.equal(r.status,0,r.stderr);children.push(now()-t);
    }
    result.launchShutdown=summarize(children);
    const cluster=spawnSync(process.execPath,[path.join(__dirname,'../tests/test_displays.js'),stage,path.join(path.dirname(out),'endurance-cluster')],{
        encoding:'utf8',timeout:120000,env:Object.assign({},process.env,{HEZIFIED_RENDER_ENDURANCE:'100'})});
    assert.equal(cluster.status,0,cluster.stderr);result.rendererMock=cluster.stdout.trim().split('\n').slice(-2);
    result.node=process.version;result.gcRequested=!!global.gc;
    fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify({dashboard:result.dashboard,pages:result.pageNavigation,callbacks:result.callbacks,recordings:result.recordings,
        trace:result.trace,connections:result.lossRecovery.cycles,starts:result.launchShutdown.count,errors:result.applicationErrors}));
})().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
