'use strict';
// Offline only. A separate peer uses the shared kit file formats. No QM process,
// real sockets, USB writes, vehicle subscriptions or diagnostic clients.
const assert=require('assert'), fs=require('fs'), path=require('path'), os=require('os'), net=require('net');
const EventEmitter=require('events');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const js=path.join(stage,'source/javascript');
const load=name=>require(path.join(js,name));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hz033-peer-'));
process.env.MGU_HUD_CLAIMS=path.join(tmp,'claims');
process.env.MGU_PANIC_DIR=tmp;
process.env.MGU_LIVE_DIR=tmp;
const {Panic}=load('kit/panic'), {HudClaim}=load('kit/hud_claim');
const id=load('kit/app-spec.json').id, peer='qm_motorsport', secret='peer-private-f9db799';
const quiet=()=>({info(){},warn(){},debug(){},error(){}});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

// Each app loads its own wrapper and has its own Diag prototype and counters.
// Only exercise fake reads. Busy replies can be caused by more than one client.
function sharing(){
    delete require.cache[require.resolve(path.join(js,'qm_share'))];
    const mod=load('qm_share');
    class Fake {
        parked(){return !!this.held;}
        async send(target,sid,data,options){return options;}
        async physical(target,sid,data,ms){this.ms=ms;return this.held?null:[0x7f,sid,0x21];}
    }
    mod.install(Fake,{get:()=> 'auto'},quiet());
    return {diag:new Fake(),state:mod.state};
}
async function checkSharing(){
    const one=sharing(),two=sharing();
    const now=Date.now;
    let time=100000;
    Date.now=()=>time;
    try {
        one.diag.held=true;
        for(let i=0;i<3;i++)await one.diag.physical(0x12,0x22,[],4000);
        assert.equal(one.state().events,0,'sleep holds cannot mean contention');
        one.diag.held=false;
        for(let i=1;i<=3;i++){
            await one.diag.physical(0x12,0x22,[],4000);
            assert.strictEqual(one.state().shared,i===3);
        }
        assert.equal(two.state().events,0);
        assert(!two.state().shared);
        const options={maxRetries:4,callTimeoutMs:4000};
        assert.deepStrictEqual(await one.diag.send(0x12,0x22,[],options),{maxRetries:0,callTimeoutMs:1500});
        assert.deepStrictEqual(await two.diag.send(0x12,0x22,[],options),{maxRetries:4,callTimeoutMs:4000});
        await one.diag.physical(0x12,0x22,[],4000);
        assert.equal(one.diag.ms,1000);
        time+=60000;assert(one.state().shared);
        time++;assert(!one.state().shared);
        assert(!two.state().shared);
    } finally { Date.now=now; }
    delete require.cache[require.resolve(path.join(js,'qm_share'))];
}

async function overlay(){
    const ctl='/run/iteriodev-overlays/ctl.sock', stat=fs.statSync, connect=net.createConnection, changes=[];
    const strip=load('qm_strip');
    for(const appId of [id,peer])fs.writeFileSync(path.join(tmp,appId+'.png'),secret);
    fs.statSync=(p,...args)=>p===ctl?{isSocket:()=>true}:stat(p,...args);
    net.createConnection=p=>{
        assert.equal(p,ctl);
        const socket=new EventEmitter();
        socket.setEncoding=socket.destroy=()=>{};
        socket.write=line=>{
            const request=JSON.parse(line);
            let reply={ok:true};
            if(request.op==='get')reply={state:{slots:[{kind:'app',app:peer},{kind:'app',app:id},{kind:'app',app:peer,title:'HEZIFIED'}]}};
            else if(request.op==='targets')reply={targets:{bmw:[{title:'Media'},{title:'Navigation',state:1,applet:5}]}};
            else changes.push(request);
            setImmediate(()=>socket.emit('data',JSON.stringify(reply)+'\n'));
        };
        setImmediate(()=>socket.emit('connect'));
        return socket;
    };
    try {
        await strip.cleanup(quiet(),id);
        assert(!fs.existsSync(path.join(tmp,id+'.png')));
        assert.equal(fs.readFileSync(path.join(tmp,peer+'.png'),'utf8'),secret);
        assert.deepStrictEqual(changes,[{op:'slot',i:1,target:{state:1,applet:5}},{op:'icon',i:1,icon:null}]);
    } finally {fs.statSync=stat;net.createConnection=connect;}
}
async function coexist(){
    assert.equal(id,'hezified');
    assert.equal(load('kit/hud_claim').DIR,process.env.MGU_HUD_CLAIMS);
    const dataDir=path.join(tmp,id), peerDir=path.join(tmp,peer);
    for(const dir of [dataDir,peerDir,path.join(tmp,'desktop')])fs.mkdirSync(dir);
    const peerFile=path.join(peerDir,'settings.json');
    fs.writeFileSync(peerFile,secret);
    const peerClaim=new HudClaim(peer,quiet()), claim=new HudClaim(id,quiet());
    const globalStop=new Panic(peer), observer=new Panic(id), holdPath=path.join(tmp,'mgu-panic-'+peer+'.json');
    const app=headUnit(stage,{production:true,dataDir,fresh:true,log:quiet(),
        sets:{hezifiedActive:true,obdStopOthers:'on',hud:'on',clusterWidget:'on',arm:'on'}});
    const ctx=app.ctx;
    ctx.panic=observer;
    ctx.onPanic=fn=>observer.watch(fn);
    const history=[];
    observer.watch(on=>history.push(on));
    let closed=false;
    try {
        peerClaim.hold(true);
        assert.deepStrictEqual(HudClaim.others(id),[peer]);
        // Deliberately collide the advisory claims without allocating any surface.
        claim.hold(true);
        assert.deepStrictEqual(HudClaim.others(peer),[id]);
        claim.hold(false);
        assert.deepStrictEqual(HudClaim.others(peer),[]);
        assert.deepStrictEqual(HudClaim.others(id),[peer]);
        assert(globalStop.set(true));
        assert(observer.poll()&&observer.by===peer);
        const original=fs.readFileSync(holdPath,'utf8');
        app.start();
        for(let i=0;i<100&&!app.handlers.BTN_PAGE;i++)await sleep(25);
        assert(app.handlers.BTN_PAGE);
        assert(ctx.session.active());
        const d=ctx.debug;
        // Test eligibility only. Never call the real USB export path.
        assert(d.info().usbAvailable,'production session must not inherit desktop isolation');
        const isolated=load('hz_support').attach({session:{isolated:true,active:()=>true},settings:app.settings,
            spec:ctx.spec,ui:{id8:false},dataDir:path.join(tmp,'desktop'),log:quiet()});
        assert(!isolated.info().usbAvailable);
        isolated.shutdown();
        assert.equal(app.settings.get('obdStopOthers'),'off');
        app.settings.set('obdStopOthers','on','user');
        assert.equal(app.settings.get('obdStopOthers'),'on');
        await app.loopFn();
        app.settings.set('hezifiedActive',false,'user');
        await app.loopFn();
        assert(!ctx.session.active());
        assert(!d.info().usbAvailable);
        const paused=d.checkpoint(true);
        assert.equal(paused.mode,'inactive');
        assert(paused.clusterDetails);
        assert(!paused.clusterDetails.connected);
        assert.equal(paused.clusterDetails.output,'none');
        assert.equal(paused.clusterDetails.hudPhase,'off');
        assert.equal(paused.clusterDetails.created,0);
        assert.deepStrictEqual(paused.clusterDetails.targets,{});
        assert.equal(ctx.lifecycle.subscriptions(),0);
        ctx.log.warn(secret);
        assert(d.clear());
        const files=JSON.stringify(d.files());
        assert(!files.includes(secret)&&!files.includes(peer),'peer identity leaked into report');
        assert.equal(fs.readFileSync(peerFile,'utf8'),secret);
        assert(observer.poll()&&observer.by===peer);
        app.settings.set('hezifiedActive',true,'user');
        assert.equal(app.settings.get('obdStopOthers'),'off','pause must revoke any opt-in to stop peers');
        assert(d.info().usbAvailable);
        assert(observer.poll()&&observer.by===peer);
        app.shutdown();closed=true;
        assert.deepStrictEqual(history,[true]);
        assert.equal(fs.readFileSync(holdPath,'utf8'),original);
        assert(!fs.existsSync(path.join(tmp,'mgu-panic-'+id+'.json')));
        assert.deepStrictEqual(HudClaim.others(id),[peer]);
        assert.equal(fs.readFileSync(peerFile,'utf8'),secret);
        assert(globalStop.set(false));assert(!observer.poll());
        assert.deepStrictEqual(history,[true,false]);
    } finally {
        if(!closed)app.shutdown();
        observer.close();globalStop.close();claim.hold(false);peerClaim.hold(false);
    }
}

async function test(){
    let sockets=0;
    const connect=net.Socket.prototype.connect;
    net.Socket.prototype.connect=()=>{sockets++;throw Error('offline only');};
    try {
        await checkSharing();
        await overlay();
        await coexist();
        assert.equal(sockets,0);
        console.log('Offline peer, OBD contention, Stop All, HUD, overlay, USB eligibility and local report isolation passed');
    } finally {
        net.Socket.prototype.connect=connect;
        assert.equal(path.dirname(tmp),path.resolve(os.tmpdir()));
        assert(/^hz033-peer-\w+$/.test(path.basename(tmp)));
        fs.rmSync(tmp,{recursive:true,force:true});
    }
}
test().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
