'use strict';
// Synthetic, in-process head-unit replay. Never open a diagnostic transport.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { headUnit } = require('../kit/tools/hu-stub');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const load = name => require(path.join(stage,'source/javascript',name));
const M = load('hz_measurements'), schedule = load('hz_schedule'), sensors = load('qm_sensors');
const clock = require('../tools/fixture_clock').createFixtureClock();
const log = load('qm_logger'), live = load('qm_live'), { Recorder } = load('kit/record');
const G = load('kit/gauges');
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'hezified-fields-'));
function textOf(draw, width = 1600) {
    const cv = new Recorder(width,640), lines = [], text = cv.text.bind(cv);
    cv.text = (str,...args) => { lines.push(String(str)); return text(str,...args); };
    draw(cv);
    return lines;
}
function measurements() {
    assert.equal(M.intakeCaption,undefined);
    const pair = { actual:65,target:165,unit:'%',decimals:0,tol:10,idle:40,comparable:true,rpm:0 };
    const compare = opts => M.comparison(Object.assign({},pair,opts));
    assert.deepStrictEqual(compare({}),{text:'Engine off'});
    assert.deepStrictEqual(compare({rpm:null}),{text:'RPM unavailable'});
    assert.deepStrictEqual(compare({rpm:-1}),{text:'RPM unavailable'});
    assert.deepStrictEqual(compare({rpm:800,actual:50,target:50,tol:0}),{text:'Within tolerance'});
    assert.equal(compare({rpm:800,actual:51,target:50,tol:0}).text,'1 pp above request');
    assert.equal(compare({rpm:800,actual:155}).text,'10 pp below request');
    assert.equal(compare({rpm:800}).text, '100 pp below request');
    assert.equal(compare({rpm:800,actual:180}).text, '15 pp above request');
    assert(!compare({rpm:800,actual:165}).gap);
    for (const opts of [{comparable:false},{actual:null},{target:null},{target:32}])
        assert(!compare(Object.assign({rpm:1200},opts)).gap);
    assert.equal(compare({rpm:1200,unit:'psi',decimals:1}).text,'100.0 psi below target');
    for (let page=0;page<5;page++) {
        const visible = sensors.visibleKeys(page);
        for(let n=0;n<12;n++) {
            const batch = schedule.sensors(visible,n,()=>true);
            assert(batch.reduce((cost,k)=>cost+(k==='boostCtl'?2:1),0)<=3);
            assert.deepStrictEqual(schedule.sensors(visible,n,()=>false),[]);
            assert(!batch.includes('load'));
            if(page>=3) assert.equal(batch.length,0);
        }
    }
}
function displays(theme,units) {
    const L = new log.Logger({dir,settings:{get:()=>null},log:{info(){}}});
    L.hist = [[Date.now(),1200,1,1.01]];
    for (const width of [1600,1850]) {
        const layout = { W:width,bottom:600,units };
        const loggerPage = () => textOf(cv=>log.drawLogger(cv,theme,L,G,layout),width);
        L.chPage = 0;
        let text = loggerPage();
        for (const word of ['14.5','psi','AFR','14.85','°F','mph','SAVED LOGS  ·  METRIC CSV']) assert(text.includes(word),word);
        L.chPage = 1;
        text = text.concat(loggerPage());
        assert(!text.includes('HP') && !text.includes('POWER'));
        for (const word of ['°F','psi','lb-ft']) assert(text.includes(word),word);
        assert.equal(L.hist[0][2],1);assert.equal(L.hist[0][3],1.01);
        const d = {iat:32,ambient:6,rpm:0,boost:1,boostTarget:2,ethanol:38.4};
        const page = tab => textOf(cv=>live.drawLive(cv,1,d,{tab},G,layout,
            Object.assign({},units,{baro:101,portFitted:false,demo:false})),width);
        const turbo = page('turbo');
        assert(!turbo.some(t=>/over outside|under target|below outside/.test(t)) && turbo.includes('Engine off'));
        assert(!page('port').some(t=>t.includes('MAP SENSOR')));
        d.freshness={iat:{source:'Charge air cooler'}};
        assert(page('turbo').includes('CHARGE AIR COOLER'));
        assert(!page('port').some(t=>/MAP|CAM SENSOR/.test(t)));
        assert(page('port').some(t=>t.includes('38.4%') && t.includes('Engine-reported')));
        d.lambda=null;d.mixturePaused=true;
        d.freshness.lambda={status:'STALE',ageMs:3001};
        assert(page('turbo').includes('PAUSED') && page('port').includes('PAUSED'));
        const table=i=>textOf(cv=>sensors.draw(cv,theme,G,d,{page:i},layout,units),width);
        assert(table(1).includes('PAUSED'));
        d.mixturePaused=false;
        assert(!table(1).includes('PAUSED'));
        for(const [source,title] of [['Engine pedal','Absolute pedal'],['Throttle plate sensor','Throttle plate'],
            ['Accelerator pedal','Accelerator pedal']]){
            d.freshness.throttle={status:'VALID',ageMs:0,source};d.throttle=12;
            assert(table(0).some(str=>str.toLowerCase()===title.toLowerCase()));
        }
    }
    assert.equal(units.P(null),null);
    clock.advance(1200);
    assert(!textOf(cv=>log.drawLogger(cv,theme,L,G,{units})).includes('14.5'));
}
async function replay() {
    measurements();
    const timers=load('hz_timers'), {Diag}=load('kit/diag'), {DidReader}=load('kit/dids');
    const realValue=DidReader.prototype.value,realRead=DidReader.prototype.read;
    const freshness=load('qm_freshness'), {Freshness}=freshness;
    freshness.Freshness=class extends Freshness { constructor(){ super(Date.now); } };
    let pending, snapshot, units, sharing=false, ethanol=40, attempts=0;
    // Inject an offline qualification record at the module boundary only.
    // No settings, file or command-line switch in the app can do this.
    const D=load('hz_dme_channels'), create=D.create;
    const row={sgbdIndex:'fixture',hw:'fixture',sw:'fixture',calibration:'fixture',tuneState:'stock',oilPressure:true};
    const flags={...row,sw:'flags',oilPressure:false,knock:true,knockRetard:true};
    const crowded={...flags,sw:'all',oilPressure:true};
    let identity,link,latest;
    const identify=(profile=row)=>{identity={present:true,address:18,family:'B58',...profile};};
    D.create=(reader,clock,record)=>{
        link=reader.diag;
        return create(reader,clock,record,()=>identity,{B58:[row,flags,crowded],S58:[]});
    };
    const snapshotOf=Freshness.prototype.snapshot;
    Freshness.prototype.snapshot=function(...args){
        latest=snapshotOf.apply(this,args);
        return latest;
    };
    const calls=[];
    const dummy = {unref(){}};
    timers.create=()=>({
        later(fn,ms) {
            if(fn.name!=='pollFuel') return dummy;
            assert(!pending,'only one fuel timer');
            pending={fn,ms};return pending;
        },
        clear(h){if(h===pending)pending=null;},every(){return dummy;},size:()=>0,close(){}
    });
    let clusterSource, visibleWidget=false;
    load('qm_cluster').start=(_,src)=>{
        clusterSource=src;
        return {needsLambda:()=>visibleWidget,stop(){},suspend(){}};
    };
    load('qm_share').state=()=>({shared:sharing});
    Diag.prototype.init=async function(){this.available=true;return this;};
    // No misfire replies in this offline mixture fixture. Stub both fallback routes.
    DidReader.prototype.monitor=async()=>null;
    Diag.prototype.functional=async()=>[];
    const fixture={boost:120,baro:100,boostTarget:150,boostActual:145,loadTarget:130,loadActual:125,
        hpfp:140,lpfp:5,lambda:1.02,timing:4,throttle:10,iat:25,oil:91,egs:78};
    DidReader.prototype.value=async function(k,list){
        if(k==='egs')assert.deepEqual(list.map(x=>[x.ecu,x.did,x.bytes]),[[24,'6000',1]]);
        calls.push(k);clock.advance(25);
        if(fixture[k]!=null)this.pick[k]=0;
        return fixture[k] ?? null;
    };
    DidReader.prototype.read=async function(){attempts++;clock.advance(25);return ethanol;};
    const secondary=load('qm_secondary'),stat=secondary.stat;
    const tiles=new Map();
    secondary.stat=function(cv,t,g,box,reading){
        tiles.set(reading.label,reading);return stat(cv,t,g,box,reading);
    };
    let sensorDraws=0;
    const draw=sensors.draw;
    sensors.draw=function(cv,t,g,d,...rest){sensorDraws++;snapshot=d;return draw(cv,t,g,d,...rest);};
    let recorder;
    const drawLog=log.drawLogger;
    log.drawLogger=function(cv,t,L,g,layout){recorder=L;units=layout.units;return drawLog(cv,t,L,g,layout);};
    const app = headUnit(stage,{dataDir:dir,fresh:true,image(){},sets:{demo:'off',playLayout:'twinpro',
        tempUnit:'f',pressUnit:'psi',speedUnit:'mph',torqueUnit:'lbft',powerUnit:'hp',portInjection:'none'}});
    let panic;
    app.ctx.panic={on:false};
    app.ctx.onPanic=fn=>{panic=fn;};
    app.start();
    for(let i=0;i<80&&!app.handlers.BTN_PAGE;i++) await new Promise(r=>setTimeout(r,50));
    assert(app.handlers.BTN_PAGE);
    async function round(){
        const task=pending;pending=null;
        // Keep the dashboard visible while a shared slow timer winds down.
        if(identity && task && task.ms>1000){
            clock.advance(task.ms-400);task.ms=400;await app.loopFn();
        }
        assert(task);clock.advance(task.ms);await task.fn();assert(pending);
    }
    await app.ctx.display.onTab(4);
    for(let frame=0;frame<18;frame++){await round();await app.loopFn();}
    assert(calls.includes('lambda'));
    assert.equal(tiles.get('AFR').text,'14.99');
    assert.equal(tiles.get('HPFP Actual').unit,'psi');assert.equal(tiles.get('LPFP').unit,'psi');
    assert(Math.abs(tiles.get('HPFP Actual').value-2030.528328)<.001);
    assert.equal(tiles.get('Ignition Timing (BTDC)').unit,'°');
    // Isolate the engine timer from the renderer. test_displays checks
    // real ownership, slot selection and redraw on both generations.
    visibleWidget=true;
    async function thermal(ms) {
        calls.length=0;
        const start=Date.now(), samples=[];
        while(Date.now()-start<ms){
            // Keep polling the renderer while the link's 5 s idle timer
            // counts down. A visible consumer may kick it at >600 ms.
            while(pending.ms>400){
                clock.advance(400);pending.ms-=400;
                await app.loopFn();clusterSource.data(true);
            }
            clusterSource.data(true);
            await round();await app.loopFn();
            samples.push(clusterSource.data(true).lambda);
        }
        return {reads:calls.filter(k=>k==='lambda').length, blanks:samples.filter(x=>x==null).length};
    }
    await app.ctx.display.onTab(3);
    const channelButton=key=>app.display.pageTargets.find(t=>t.key==='powertrain.'+key);
    tiles.clear();
    await channelButton('open').run();
    assert(tiles.has('Boost actual'),'stationary gate must leave read-only channel cards visible');
    assert.equal(tiles.get('Boost actual').unit,'psi');
    assert.equal(tiles.get('Boost target').unit,'psi');
    assert.equal(tiles.get('Intake air').unit,'°F');
    assert(!tiles.has('Charge air') && !tiles.has('ENGINE ETHANOL'));
    const oldFilter=channelButton('filter');
    await channelButton('platform.MHD').run();
    assert(channelButton('family.MHD+'));
    await channelButton('family.MHD+').run();
    await oldFilter.run();
    assert(!channelButton('group'));
    assert(!channelButton('platform.REV2')&&!channelButton('platform.8HP')&&!channelButton('platform.ReFlex+'));
    assert(channelButton('topic') && channelButton('next'));
    await channelButton('back').run();
    await channelButton('open').run();
    assert(channelButton('topic'));
    await channelButton('platform.BM3').run();
    assert(channelButton('family.RAM') && !channelButton('family.MHD+'));
    await channelButton('native').run();
    await channelButton('filter').run();
    await channelButton('back').run();
    const trace=await thermal(15000);
    await app.ctx.display.onTab(4);
    await round();await app.loopFn();
    console.log('Thermals 15s',trace,'Fuel return',clusterSource.data(true).lambda);
    assert.equal(clusterSource.data(true).lambda,1.02);
    assert(trace.reads>=5 && trace.reads<=15 && !trace.blanks);
    await app.ctx.display.onTab(3);
    await channelButton('open').run();
    const savedReader=DidReader.prototype.read,monitorPids=[];
    DidReader.prototype.read=async c=>{
        if(!c.obd || c.obd==='52')return savedReader(c);
        monitorPids.push(c.obd);
        return ({'00':0xffffffff,'20':1,'40':0x10000000,'10':34.6,'06':2,'07':-4,'44':1})[c.obd];
    };
    for(let i=0;i<12;i++){tiles.clear();await round();await app.loopFn();}
    assert.deepEqual(monitorPids.slice(0,3),['00','20','40']);
    for(const [pid,label] of [['06','Short trim B1'],['07','Long trim B1'],['10','Mass air flow'],['44','Target mixture']]){
        const reads=monitorPids.slice(3).filter(p=>p===pid).length;
        if(tiles.has(label))assert(reads>1,label+' must refresh while visible');
        else assert.equal(reads,1,label+' discovery only while hidden');
    }
    assert(monitorPids.length<=12);
    await channelButton('group').run();
    sharing=true;
    const prior=monitorPids.length;
    await round();await app.loopFn();assert.equal(monitorPids.length,prior);
    sharing=false;
    DidReader.prototype.read=savedReader;
    await channelButton('back').run();
    await round();await app.loopFn();
    await round();await app.loopFn();
    assert.equal(clusterSource.data(true).lambda,1.02);
    link.parkedSince=Date.now();
    assert.equal((await thermal(4000)).reads,0);
    assert.equal(clusterSource.data(true).lambda,null);
    link.parkedSince=0;
    const wokeAt=Date.now(), recovery=await thermal(2000);
    assert(recovery.reads>0 && Date.now()-wokeAt<=2600,'bounded widget recovery after parking');
    assert.equal(clusterSource.data(true).lambda,1.02);
    fixture.lambda=null;
    const loss=await thermal(6000);
    assert.equal(loss.reads,3);
    assert.equal(clusterSource.data(true).lambda,null);
    fixture.lambda=.94;
    assert.equal((await thermal(5000)).reads,0);
    clock.advance(31000);
    await thermal(2000);
    assert.equal(clusterSource.data(true).lambda,.94);
    sharing=true;
    assert.equal((await thermal(6000)).reads,0);
    sharing=false;
    visibleWidget=false;
    assert.equal((await thermal(6000)).reads,0);
    fixture.lambda=1.02;
    await app.ctx.display.onTab(5);
    const logButtons=app.display.pageTargets.map(t=>t.key);
    const logTap=async key=>{await app.display.pageTargets.find(t=>t.key===key).run();await app.loopFn();};
    if(logButtons.includes('log.pg1')){
        await logTap('log.pg1');
        logButtons.push(...app.display.pageTargets.map(t=>t.key));
    }
    for(const id of ['iat','boostTarget','boostActual','lambda','timing','hpfp'])assert(logButtons.includes('log.c.'+id),id);
    for(const id of ['boost','atmosphere','gearbox','transOil','ethanol','throttle','platePct','power','chargeAir'])
        assert(!logButtons.includes('log.c.'+id),id);
    // The Logger is still visible while a shared/idle 5 s timer
    // counts down. Keep its normal rendering heartbeat in the replay.
    async function loggerRound(){
        while(pending.ms>400){
            clock.advance(400);pending.ms-=400;
            await app.loopFn();
        }
        await round();await app.loopFn();
    }
    calls.length=0;
    await loggerRound();
    assert(calls.includes('boostActual') && calls.includes('boostTarget'));
    assert(!calls.includes('loadActual') && !calls.includes('lambda'));
    const logPids=[];
    DidReader.prototype.read=async c=>{logPids.push(c.obd);return 2;};
    for(let i=0;i<8&&!app.display.pageTargets.some(t=>t.key==='log.c.stft1');i++)await logTap('log.group');
    await logTap('log.c.stft1');
    for(let i=0;i<6;i++)await loggerRound();
    assert(logPids.includes('06')&&!logPids.includes('07'),JSON.stringify({logPids,saved:recorder.saved(),channels:recorder.channels(),calls}));
    await logTap('log.c.stft1');
    DidReader.prototype.read=savedReader;
    displays(app.ctx.theme(),units);
    visibleWidget=true;
    const savedChannels=app.settings.get('logChannels');
    // While previewing, share the three slots across successive rounds.
    await thermal(4000);
    const preview=await thermal(4000);
    assert(preview.reads>0 && !preview.blanks);
    for(const k of ['iat','boostActual','boostTarget'])assert(calls.includes(k),k);
    assert.equal(app.settings.get('logChannels'),savedChannels);
    // Once a file opens, the pair and IAT own all three slots again.
    app.settings.set('logChannels','boostActual,boostTarget,iat');
    recorder.start(false);
    assert.deepEqual(recorder.rec.ch,['boostActual','boostTarget','iat']);
    const saturated=await thermal(5000);
    assert.equal(saturated.reads,0);
    assert(saturated.blanks>0 && clusterSource.data(false).mixturePaused);
    recorder.stop();
    app.settings.set('logChannels','boostActual,boostTarget');
    await thermal(4000);
    for(const page of [5,8]){
        await app.ctx.display.onTab(page);
        const run=await thermal(8000);
        assert(run.reads>0 && run.blanks===0,'widget on page '+page+' '+JSON.stringify(run));
    }
    // The center fuel strip and widget share a single refresh. Keep the
    // same frozen selection during both halves of the recording.
    visibleWidget=false;
    await app.ctx.display.onTab(5);
    await app.loopFn();
    recorder.start(false);
    assert.deepEqual(recorder.rec.ch,['boostActual','boostTarget']);
    await app.ctx.display.onTab(0);
    await thermal(3000);
    const center=await thermal(12000);
    visibleWidget=true;
    const both=await thermal(12000);
    assert(!center.blanks && !both.blanks && center.reads>0);
    assert(Math.abs(center.reads-both.reads)<=1 && both.reads<=9,'duplicate mixture refresh');
    assert.deepEqual(recorder.rec.ch,['boostActual','boostTarget']);
    recorder.stop();
    visibleWidget=false;
    await app.ctx.display.onTab(8);
    app.settings.set('logChannels',savedChannels);
    const next=async()=>app.display.pageTargets.find(t=>t.key==='sensors.next').run();
    await next();
    const start=Date.now();
    const keys=sensors.visibleKeys(1).filter(k=>k!=='boostDelta');
    while(Date.now()-start<61000) {
        await round();await app.loopFn();
        if(Date.now()-start>3500) for(const k of keys)
            assert.equal(snapshot.freshness[k].status,'VALID',k+' at '+(Date.now()-start));
    }
    assert.equal(snapshot.ethanol,40);
    assert.equal(snapshot.freshness.ethanol.source,'Engine-reported (DME)');
    assert.equal(snapshot.freshness.portDuty.status,'UNAVAILABLE');
    ethanol=null;
    for(let i=0;i<10;i++){await round();await app.loopFn();}
    assert.equal(snapshot.ethanol,null);
    assert.equal(snapshot.freshness.ethanol.source,'DME / OBD candidates');
    const before=attempts;
    for(let i=0;i<5;i++){await round();await app.loopFn();}
    assert.equal(attempts,before,'read failure backoff');
    sharing=true;
    calls.length=0;
    // Sharing permits one background group every six slow rounds.
    // Cover every phase, independent of prior page dwell time.
    for(let i=0;i<6;i++){await round();assert.equal(pending.ms,5000);}
    assert.equal(calls.filter(k=>k==='timing').length,1);
    assert(!calls.some(k=>/^load/.test(k)));
    assert(!calls.includes('lambda'));
    sharing=false;
    clock.advance(31000);ethanol=0;
    await app.loopFn();
    assert.equal(snapshot.freshness.lambda.status,'STALE');
    for(let i=0;i<3;i++){await round();await app.loopFn();}
    assert.strictEqual(snapshot.ethanol,null,'unconfirmed zero after interruption');
    assert.equal(snapshot.freshness.ethanol.source,'Zero unconfirmed');
    clock.advance(31000);ethanol=35;
    await app.loopFn();
    for(let i=0;i<4;i++){await round();await app.loopFn();}
    assert.equal(snapshot.ethanol,35);
    await next();calls.length=0;
    for(let i=0;i<5;i++){await round();await app.loopFn();}
    assert(calls.includes('iat') && calls.includes('timing') && !calls.includes('loadActual') && !calls.includes('lpfp'));
    // Replay all three real intake candidates through the staged decoder.
    // Extra bytes invalidate the signal. The first valid fallback restores it.
    const savedValue=DidReader.prototype.value;
    let validFallback=false;
    DidReader.prototype.value=async function(key,candidates){
        if(key!=='iat')return savedValue.call(this,key,candidates);
        const test=Object.create(this);
        test.read=realRead;
        test.diag={physical:async(_,sid,id)=>{
            if(sid===1)return validFallback?[65,15,64]:[65,15,64,0];
            return [98,...id,...(id[1]===119?[1,64,0,0,0,0]:[64,0])];
        }};
        return realValue.call(test,key,candidates);
    };
    for(let i=0;i<4 && snapshot.freshness.iat.status!=='INVALID';i++){await round();await app.loopFn();}
    assert.equal(snapshot.freshness.iat.status,'INVALID');
    assert.equal(snapshot.iat,null);
    validFallback=true;
    for(let i=0;i<4 && snapshot.iat===null;i++){await round();await app.loopFn();}
    assert.equal(snapshot.iat,24);assert.equal(snapshot.freshness.iat.status,'VALID');
    DidReader.prototype.value=savedValue;
    const pids=[];
    DidReader.prototype.read=async function(c){
        pids.push(c.obd);clock.advance(15);
        return ({'00':0xffffffff,'20':1,'40':0x10000000,'10':34.6,'0B':1.01,
            '06':2,'07':-4,'08':5,'09':0,'44':1})[c.obd];
    };
    await next();
    for(let i=0;i<15;i++){await round();await app.loopFn();}
    assert.equal(snapshot.maf,34.6);assert.equal(snapshot.mapAbs,1.01);
    assert.deepEqual([snapshot.stft1,snapshot.stft2,snapshot.ltft1,snapshot.ltft2],[2,5,-4,0]);
    sharing=true;const count=pids.length;
    await round();assert.equal(pids.length,count);
    // The shared slow timer can be five seconds away. Keep the foreground
    // Sensor page drawing as the real UI does during that interval.
    sharing=false;clock.advance(1700);await app.loopFn();
    for(let i=0;i<12;i++){await round();await app.loopFn();}
    assert.equal(snapshot.lambdaCmd,1);assert.equal(snapshot.lambda,1.02);
    for(let i=0;i<2;i++)await app.display.pageTargets.find(t=>t.key==='sensors.prev').run();
    for(let i=0;i<4;i++){await round();await app.loopFn();}
    assert.equal(snapshot.boostDelta,null);
    assert.equal(snapshot.freshness.boostActual.pressure.provider,'DME 580B');
    assert.equal(snapshot.freshness.boostTarget.pressure.provider,'DME 4AB0');
    for(const [actual,target] of [[1,0],[1,1],[2,2]]){
        DidReader.prototype.value=async function(key,list){
            const value=await savedValue.call(this,key,list);
            if(key==='boostActual')this.pick[key]=actual;
            if(key==='boostTarget')this.pick[key]=target;
            return value;
        };
        for(let i=0;i<4;i++){await round();await app.loopFn();}
        const a=snapshot.freshness.boostActual.pressure,t=snapshot.freshness.boostTarget.pressure;
        assert.equal(a.provider,actual===1?'DME F470':'OBD 70');
        assert.equal(t.provider,['DME 4AB0','DME F470','OBD 70'][target]);
        assert.equal(a.at-t.at,25);
        assert.equal(snapshot.boostDelta,null);
    }
    fixture.baro=null;clock.advance(121000);
    for(let i=0;i<5;i++){await round();await app.loopFn();}
    assert.equal(snapshot.boostActual,null);
    assert.equal(snapshot.boostTarget,null);
    fixture.baro=100;
    DidReader.prototype.value=savedValue;
    const end=pids.length;await app.ctx.display.onTab(0);
    await round();assert.equal(pids.length,end);
    // Replay the absolute rail path. A barometer sample belongs to one active session.
    const rail=()=>tiles.get('HPFP Actual').value;
    let sawLow=false, interrupt=false, afterPause=[];
    DidReader.prototype.value=async function(k,list){
        clock.advance(25);
        if(k==='lpfp'){
            assert(Array.isArray(list)&&list.length&&!list.some(x=>x.did==='F422'||x.obd==='22'));
            sawLow=true;
        }
        if(k==='hpfp'){
            this.pick[k]=list.findIndex(x=>x.did==='F459');
            assert(this.pick[k]>=0);
            return 140+list[this.pick[k]].offset;
        }
        if(k==='baro' && interrupt){
            interrupt=false;
            app.settings.set('hezifiedActive',false,'user');
            app.settings.set('hezifiedActive',true,'user');
            fixture.baro=null;
            return 85; // late reply from the previous generation
        }
        if(!interrupt)afterPause.push(k);
        return fixture[k] ?? null;
    };
    const frames=async n=>{for(let i=0;i<n;i++){await round();await app.loopFn();}};
    await app.ctx.display.onTab(4);
    clock.advance(121000);fixture.baro=85;await frames(18);
    assert(sawLow);
    assert(Math.abs(rail()-(140-.85)*14.50377377)<.001);
    fixture.baro=null;clock.advance(120100);await frames(12);
    assert(rail()==null,'barometer stale');
    fixture.baro=85;clock.advance(61000);await frames(12);
    assert(Math.abs(rail()-(140-.85)*14.50377377)<.001);
    fixture.baro=null;
    app.settings.set('hezifiedActive',false,'user');
    app.settings.set('hezifiedActive',true,'user');
    await frames(10);
    assert(rail()==null,'previous session barometer reused after resume');
    clock.advance(61000);interrupt=true;afterPause=[];
    for(let i=0;interrupt&&i<18;i++)await frames(1);
    assert(!interrupt,'delayed reply fixture was not reached');
    assert.deepEqual(afterPause,[],'read continued across activity generation');
    await frames(12);
    assert(rail()==null,'late barometer reply populated resumed session');
    await app.ctx.display.onTab(8);
    const button=()=>app.display.pageTargets.find(t=>t.key==='sensors.prev'||t.key==='sensors.next');
    const queued=button();assert(queued);
    app.settings.set('hezifiedActive',false,'user');
    app.settings.set('hezifiedActive',true,'user');
    await app.loopFn();
    const initial=sensorDraws;
    await queued.run();
    assert.equal(sensorDraws,initial,'a delayed sensor tap crossed an activity change');
    await button().run();
    assert(sensorDraws>initial,'new sensor interaction should work');
    const onExit=button();
    await app.ctx.display.onTab(0);
    // Real app timer and real Schedule.select/slot admission. Replace only
    // the offline identity and response providers, never the scheduler.
    const requests=[];
    DidReader.prototype.read=async spec=>{
        const values={'4436':5000,'4201':1000,'4A36':1,'554C':-1.5};
        if(!Object.prototype.hasOwnProperty.call(values,spec.did))return null;
        requests.push(spec.did);
        return values[spec.did];
    };
    await frames(6);
    assert.deepEqual(requests,[]);
    // On the default busy dashboard none of these can be scheduled reliably.
    for(const profile of [row,flags,crowded]){
        identify(profile);
        await frames(8);
        for(const k of D.fields)assert.equal(latest[k],null);
        assert.deepEqual(requests,[]);
    }
    // Synthetic sparse candidate set. Source manifests and polling budgets
    // stay unchanged. The single remaining lambda slot leaves two spare.
    for(const k of ['showIat','showBoostCtl','showHpfp','showLpfp','showEgs'])app.settings.set(k,'off','user');
    app.spec.config.dme.throttle.length=0;
    app.spec.config.dme.ethanol.length=0;
    await frames(8);
    assert.equal(requests.filter(k=>k==='4436').length,4);
    assert.equal(requests.filter(k=>k==='4201').length,4);
    assert.equal(requests.filter(k=>k==='4A36').length,4);
    assert(!requests.includes('554C'));
    requests.length=0;
    identify();
    await frames(1);
    assert.equal(latest.oilPressure,4);
    identify(flags);
    await frames(2);
    assert.equal(latest.oilPressure,null,'no pressure from previous identity');
    assert.equal(latest.knock,1);
    assert(!('knockRetard' in latest));
    assert.deepEqual(requests.slice(0,2),['4436','4201']);
    assert.deepEqual(requests.slice(2).sort(),['4A36','4A36']);
    identify();
    await frames(1);
    assert.equal(latest.oilPressure,4);
    for(const mode of ['power','parked','share','link','panic']){
        const before=requests.length;
        if(mode==='power')link.offSince=Date.now();
        if(mode==='parked')link.parkedSince=Date.now();
        if(mode==='share')sharing=true;
        if(mode==='link'){link.available=false;link.emit('available',false);}
        if(mode==='panic'){app.ctx.panic.on=true;panic(true,'fixture');}
        await app.loopFn();
        for(const key of D.fields)assert.equal(latest[key],null,mode+' '+key);
        await frames(3);
        link.offSince=link.parkedSince=0;
        sharing=false;link.available=true;app.ctx.panic.on=false;
        if(mode==='panic')panic(false,'fixture');
        await frames(3);
        assert.equal(requests.length,before,'old identity after '+mode);
        identify();
        // Wait for a scheduled pair after obtaining a fresh fixture identity.
        for(let i=0;i<4 && latest.oilPressure==null;i++)await frames(1);
        assert.equal(latest.oilPressure,4,mode);
    }
    console.log('DME dashboard replay passed power, park, sharing, disconnect and panic holds with fresh identity after each.');
    app.shutdown();
    const final=sensorDraws;
    await onExit.run();
    assert.equal(sensorDraws,final,'late tap repainted after shutdown');
    console.log('Field readouts, both display widths, 61-second sensor refresh, retry, pressure session boundaries and delayed Sensors controls passed.');
}
replay().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
