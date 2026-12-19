'use strict';
// Drive the staged app and its real settings, subscription, debug and display
// code through repeated pauses. All inputs and the second app are test doubles.
const assert=require('assert'), fs=require('fs'), path=require('path'), os=require('os'), net=require('net');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2] || 'dist/hezified');
const load=file=>require(path.join(stage,'source/javascript',file));
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function test(){
    const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-activity-'));
    const live=new Set(), guards=new Set(), errors=[];
    let attempts=0, writes=0, duplicate=0, latest=null, frames=0, starts=0, suspensions=0;
    const connect=net.Socket.prototype.connect;
    net.Socket.prototype.connect=function(){attempts++;throw Error('No network in lifecycle replay');};
    const logger=load('qm_logger'), Original=logger.Logger;
    let observed;
    logger.Logger=class extends Original { constructor(opts){super(opts);observed=this;} };
    const app=headUnit(stage,{dataDir,production:true,fresh:true,
        sets:{playLayout:'twinpro',tempUnit:'f',speedUnit:'mph',arm:'on',statsShare:'on',hud:'on',
            clusterWidget:'on',clusterTheme7:'hez_twinpro',logAuto:true},
        image(){frames++;},log:{info(){},warn(){},error(){errors.push('application error');},debug(){}}});
    const privateMarker='private-fixture-f8f903';
    app.ctx.panic={on:false,by:privateMarker,set(){writes++;}};
    app.ctx.signals.watch=async (iface,instance,handlers)=>{
        const guard=iface===load('kit/condition').IFACE || iface.endsWith('.Lifecycle');
        const set=guard ? guards : live;
        const sub={iface,handlers,available:true,shutdown(){if(!set.delete(sub))duplicate++;}};
        set.add(sub);
        return sub;
    };
    app.ctx.signals.set=app.ctx.signals.call=()=>{writes++;throw Error('Unexpected command');};
    const cluster=load('qm_cluster'), start=cluster.start;
    cluster.start=(...args)=>{
        starts++;
        const client=start(...args), suspend=client.suspend;
        client.suspend=()=>{suspensions++;return suspend();};
        return client;
    };
    const faults=load('qm_faults'), Base=faults.FaultScanner;
    let scanner;
    faults.FaultScanner=class extends Base { constructor(options){ super(options);scanner=this; } };
    const dash=load('qm_dash'), draw=dash.drawQm;
    dash.drawQm=(cv,theme,data,...args)=>{
        latest={rpm:data.rpm,speed:data.speed};
        return draw(cv,theme,data,...args);
    };
    const protections=()=>{
        for(const [key,value] of Object.entries({arm:'off',statsShare:'off',clusterWidget:'off',
            clusterTheme7:'car',hud:'off',logAuto:false}))assert.strictEqual(app.settings.get(key),value,key);
        assert.strictEqual(app.settings.get('playLayout'),'twinpro');
        assert.strictEqual(app.settings.get('speedUnit'),'mph');
    };
    try {
        app.start();
        for(let i=0;i<100&&!app.handlers.BTN_PAGE;i++)await new Promise(resolve=>setTimeout(resolve,25));
        assert(app.handlers.BTN_PAGE,'navigation missing');
        await tick();
        const lifecycle=app.ctx.lifecycle;
        const guardHandles=Array.from(guards);
        const expected=live.size, timerLimit=lifecycle.timers();
        assert(expected>0 && guardHandles.length>0 && lifecycle.subscriptions()===expected);
        const receive=key=>Array.from(live).find(s=>s.handlers[key]).handlers[key];
        assert(scanner.blocked());
        const input=(k,v)=>receive(k)(v);
        input('statusEngineSpeed2',{actualValueRPMEngineCrankshaft:0});
        input('statusCarSpeed2',{speedVehicleCentreOfGravity:0});
        assert.strictEqual(scanner.blocked(),'');
        scanner.scan_={ecus:[{addr:1,dtcs:[{code:'001234',status:1}]}],pcodes:[],at:Date.now()};
        const clearButton=()=>{
            const cv=new (load('kit/canvas').Canvas)(1600,720);
            let tap;
            cv.target=(x,y,w,h,fn,key)=>{if(key==='flt.clear')tap=fn;};
            faults.drawFaults(cv,{},load('kit/gauges'),scanner,{W:1600,bottom:720});
            return tap;
        };
        const stopped=()=>{
            input('statusEngineSpeed2',{actualValueRPMEngineCrankshaft:0});
            input('statusCarSpeed2',{speedVehicleCentreOfGravity:0});
        };
        clearButton()();
        assert(scanner.armed);
        input('statusEngineSpeed2',null);
        assert(!scanner.armed && !clearButton());
        stopped();
        input('statusCarSpeed2',undefined);
        assert(!clearButton());
        stopped();
        app.ctx.panic.on=true;
        assert(!clearButton());
        app.ctx.panic.on=false;
        const sent=[];
        const Diag=load('kit/diag').Diag, init=Diag.prototype.init;
        Diag.prototype.init=async function(){this.p={};};
        const quiet=scanner.quiet;
        scanner.quiet=async()=>{};
        // Exercise both real button taps, the guarded link and Diag.send with a busy stub.
        try {
            for (const interrupt of [
                ()=>{input('statusCarSpeed2',{speedVehicleCentreOfGravity:2});stopped();},
                ()=>{app.ctx.panic.on=true;},
                ()=>{app.settings.set('hezifiedActive',false,'user');},
            ]) {
                stopped();
                scanner.signals={call:async(p,method,req)=>{
                    sent.push(req.serviceID);await tick();interrupt();return 'BUSY';
                }};
                scanner.diag=null;
                const before=sent.length;
                clearButton()();assert(scanner.armed);
                await clearButton()();
                assert.deepStrictEqual(sent.slice(before),[0x14]);
                assert(!scanner.busy && !scanner.armed && /stopped/i.test(scanner.msg));
                app.ctx.panic.on=false;
            }
        } finally {
            Diag.prototype.init=init;scanner.quiet=quiet;scanner.diag=null;
            scanner.signals=app.ctx.signals;
        }
        app.settings.set('hezifiedActive',true,'user');await tick();
        suspensions=0;stopped();
        scanner.armed=Date.now();
        input('statusCarSpeed2',{speedVehicleCentreOfGravity:1});
        assert(scanner.blocked());assert(!scanner.armed);
        input('statusCarSpeed2',{speedVehicleCentreOfGravity:'0'});
        assert(scanner.blocked());
        input('statusCarSpeed2',{speedVehicleCentreOfGravity:0});
        input('statusEngineSpeed2',{actualValueRPMEngineCrankshaft:2400});
        assert(scanner.blocked());
        for(let i=0;i<100;i++){
            protections();
            const rpm=receive('statusEngineSpeed2'), speed=receive('statusCarSpeed2');
            rpm({actualValueRPMEngineCrankshaft:27159});
            speed({speedVehicleCentreOfGravity:0});
            const check=i%20===0||i===99;
            if(check){
                await app.loopFn();
                assert.deepStrictEqual(latest,{rpm:6789.75,speed:0});
            }
            const activeTimers=lifecycle.timers();
            app.ctx.panic.on=i%2===0;
            observed.hist.push({rpm:5587});observed.lastRow=Date.now();
            app.settings.set('hezifiedActive',false,'user');
            await tick();
            assert(!app.ctx.session.active());
            assert.equal(lifecycle.subscriptions(),0);
            assert.equal(live.size,0);
            assert.deepStrictEqual(Array.from(guards),guardHandles,'Sleep guards changed during pause');
            assert(lifecycle.timers()<activeTimers,'Optional timers remained active');
            assert.equal(observed.hist.length,0);
            assert.equal(observed.lastRow,0);
            assert.equal(suspensions,i+1);
            // Vehicle callbacks arriving after unsubscription cannot restore data.
            rpm({actualValueRPMEngineCrankshaft:12000});
            if(check){
                await app.loopFn();
                assert(latest.rpm==null && latest.speed==null);
                assert.equal(app.ctx.debug.info().session.mode,'inactive');
            }
            app.settings.set('hezifiedActive',true,'user');
            await tick();
            assert(app.ctx.session.active());
            assert.equal(live.size,expected);
            assert.equal(lifecycle.subscriptions(),expected);
            assert(lifecycle.timers()<=timerLimit,'Timer count grew on resume');
            assert.deepStrictEqual(Array.from(guards),guardHandles,'Sleep guards duplicated on resume');
            assert.strictEqual(app.ctx.panic.on,i%2===0,'Peer hold changed');
            assert.strictEqual(app.ctx.panic.by,privateMarker);
            speed({speedVehicleCentreOfGravity:128});
            if(check){
                await app.loopFn();
                assert(latest.rpm==null && latest.speed==null,'Previous generation callback repopulated data');
                assert.equal(app.ctx.debug.info().session.mode,'active');
            }
        }
        protections();
        app.ctx.log.warn(privateMarker);
        const report=JSON.stringify(app.ctx.debug.files());
        assert(report.includes('HEZIFIED-Debug-Report.txt'));
        assert(!report.includes(privateMarker) && !report.includes('6789.75'));
        assert(app.ctx.debug.info().session.timeline.length<=72);
        assert(frames>0);
        assert.equal(starts,1);
        assert.deepStrictEqual(errors,[]);
        app.shutdown();
        await tick();
        assert.equal(lifecycle.timers(),0);
        assert.equal(live.size+guards.size,0);
        assert.equal(duplicate,0);
        assert.equal(writes+attempts,0);
        console.log('100 activity cycles passed with '+expected+' data subscriptions, '+guardHandles.length+
            ' stable sleep guards, no external attempts, bounded reports and full shutdown');
    } finally {
        net.Socket.prototype.connect=connect;
        cluster.start=start;
        dash.drawQm=draw;
    }
}
test().then(()=>process.exit(0),err=>{console.error(err);process.exit(1);});
