'use strict';
// Tests the real cluster frame loop and drawing modules with an isolated in-memory renderer.
const assert = require('assert');
const path = require('path');
const EventEmitter = require('events');
const fs = require('fs');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const output = process.argv[3] && path.resolve(process.argv[3]);
const modulePath = (name) => path.join(stage, 'source', 'javascript', name);
const load = (name) => require(modulePath(name));
const { Canvas } = load('kit/canvas');
const Hold = load('qm_hold');
const STYLE = load('qm_mstyle');
STYLE.install(load('kit/gauges'));
STYLE.enable(true);
const fonts = load('qm_fontswap'); fonts.install(); fonts.enable(true);
let instances = [], mockTarget = 'widget:2240x896 popup:2240x896 hud:353x203 guide:702x213';
let peer=false, delayedWire=null;
let holder = null, ack = true, uploads = true, activeCallbacks = [];
const claims = [];

// Exercise the pinned client decoder with real length-prefixed JSON records.
// No socket is ever opened. Only layer creation and the service are emulated.
const Native = load('cluster_render_client').ClusterRender;
let guardResponse=false, badHello=null, silent=false;
class MockRenderer extends EventEmitter {
    constructor(id) {
        super();
        assert.strictEqual(id, 'hezified');
        this.targets = mockTarget; this.backend = 'mock';
        this.bytes=0;this.frames = []; this.layers = new Map(); this.created = [];
        this.closed = false;
        instances.push(this);
    }
    connect() {
        this.wire = new (load('hz_cluster_diag').withSubscriptions(Native))('hezified');
        this.wire.on('ready',()=>{
            this.backend=this.wire.backend; this.targets=this.wire.targets; this.emit('ready');
        });
        for(const name of ['target','layer','refused','budget','fps_cap'])this.wire.on(name,(...args)=>this.emit(name,...args,this.wire.targetRendering));
        this.wire.on('quarantine',(...args)=>{assert.equal(args.length,0);this.emit('quarantine');});
        this.wire.on('incompatible',()=>this.emit('incompatible'));
        if(silent)return;
        if(badHello)return this.event(Object.assign({ev:'hello',backend:'id8',targets:this.targets},badHello));
        if(guardResponse) return this.event({ev:'quarantine',reason:'private-service-detail'});
        if (delayedWire) {
            this.wire.connected=true;
            this.wire.sock=delayedWire;
        }
        this.readyNative();
        if (holder) this.emit('target', 'popup', 'suspended', holder, 'factory priority');
    }
    event(ev) {
        const data=Buffer.from(JSON.stringify(ev)), frame=Buffer.alloc(5+data.length);
        frame.writeUInt32LE(data.length+1,0); frame[4]=0x4a; data.copy(frame,5);
        this.wire._data(frame.slice(0,3));this.wire._data(frame.slice(3));
    }
    target(target,state='idle',holder='none',extra={}) {
        this.event(Object.assign({ev:'target',target,state,holder,reason:'',disabled:0,guide_disabled:0},extra));
    }
    effect(opts) { return this.image(opts,true); }
    uniform(ref) { assert(this.layers.has(ref)); }
    animate(ref) { assert(this.layers.has(ref));return 1; }
    image(opts,effect=false) {
        const ref = effect?this.wire.effect(opts):this.wire.image(opts);
        assert(ref>0,'native layer creation');
        this.layers.set(ref, opts); this.created.push({ ref, opts });
        return ref;
    }
    pixels(ref,rects,bytes) {
        assert(this.layers.has(ref));
        if (!uploads) return false;
        if(!this.wire.pixels(ref,rects,bytes))return false;
        if(this.layers.get(ref).target==='panel') {
            assert(!rects || rects.length<=16);
            this.bytes+=bytes.length+19+(rects?rects.length*8:0);
        }
        this.frames.push(ref);
        if (ack) this.event({ev:'layer',ref,state:'shown'});
        return true;
    }
    set(ref, options) { assert(this.layers.has(ref), 'set on missing ref'); Object.assign(this.layers.get(ref),options); }
    drop(ref) { this.wire.drop(ref); this.layers.delete(ref); }
    close() { this.closed = true; this.layers.clear(); }
    disconnectNative() { this.emit('disconnected'); }
    readyNative(backend=/panel:|^map:1088x480/.test(this.targets)?'id7':'id8', announce=true) {
        this.event({ev:'hello',proto:1,backend,targets:this.targets});
        if (announce) for(const item of this.targets.split(/[,\s]+/))this.target(item.split(':')[0]);
    }
    alerts() { return this.created.filter(({ opts }) => opts.klass === 'alert'); }
}

const replace = (name, exports) => {
    const filename = require.resolve(modulePath(name));
    require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
replace('cluster_render_client', { ClusterRender: MockRenderer });
replace('kit/hud_claim', { HudClaim: class {
    constructor(id) { assert.strictEqual(id, 'hezified'); this.held = false; }
    static others() { return peer?['qm']:[]; }
    hold(v) { if (v !== this.held) { claims.push(v); this.held = v; } }
} });
const cluster = load('qm_cluster');
const HZ = load('hezified_layout');
const original = { now: Date.now, setInterval: global.setInterval, clearInterval: global.clearInterval };
let time = 1000000;
Date.now = () => time;
global.setInterval = (fn) => {
    const id = { fn, active: true, unref() {} }; activeCallbacks.push(id); return id;
};
global.clearInterval = (id) => { if (id) id.active = false; };
const layouts = ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace'];
const sample = {
    design: 'hezified', playLayout: 'phantom', rpm: 5800, red: 7200, speed: 123, gear: '4', vUnit: 'mph',
    boostActual: 22.3, peak: 27, boostTarget: 23.1, boostMax: 37, pUnit: 'psi',
    oil: 95, coolant: 101, egs: 89, iat: 37, T: (v) => v == null ? null : v * 1.8 + 32, tUnit: '\u00b0F',
    lambda: .81, throttle: 81, demo: false, shiftCall: { word: 'SPOT ON', tone: 'green', rpm: 6850, from: 3, to: 4 },
};
const report = (delta = 0) => ({
    id: time + delta, at: time + delta - 3000, endedAt: time + delta, secs: 3,
    gear: 3, rpm0: 2500, rpm1: 5500, grade: null, score: null, coverage: { label: 'INSUFFICIENT DATA', status: 'insufficient' },
    notes: [], timingBest: false, best: false, shift: sample.shiftCall,
});
function harness(config = {}, target = null) {
    peer=false; instances = []; claims.length = 0; activeCallbacks = []; holder = null; ack = true; uploads = true;
    mockTarget = target || 'widget:2240x896 popup:2240x896 hud:353x203 guide:702x213';
    Hold.reset(); time = 1000000;
    const prefs = Object.assign({ clusterWidget: 'off', hud: 'off', clusterGuide: 'off', clusterTheme7: 'car',
        popupStart: false, popups: false, pullCoach: true, pullPopup: true, boostFx: false }, config);
    const settings = { get: (k) => prefs[k], onChange() {} };
    const logs = [], calls = [];
    const data = Object.assign({}, sample, { report: null });
    const ctx = { spec: { id: 'hezified' }, settings, panic: { on: false }, log: {
        info: (m) => logs.push(m), warn: (m) => logs.push(m)
    } };
    const app = cluster.start(ctx, { data(fast) { calls.push(fast); return Object.assign({}, data); } });
    return {
        prefs, data, ctx, calls, logs, app,
        acknowledge(enabled) { ack = !!enabled; },
        get cr() { return instances[instances.length - 1]; },
        step(ms = 100) { time += ms; activeCallbacks.filter((i) => i.active).forEach((i) => i.fn()); },
        stop() { app.stop(); assert(!logs.some((m) => /cluster: frame: .*(Error|TypeError|ReferenceError)/.test(m)), logs.join('\n')); },
    };
}

function testDefault() {
    const h = harness();
    h.step(); assert.strictEqual(instances.length, 0, 'preference alone must not connect');
    h.data.report = report(); h.step();
    assert.strictEqual(h.cr.alerts().length, 1, 'default preferences must deliver pending report');
    assert(h.calls.every((f) => f === false), 'popup-only connection must not request fast telemetry');
    assert.deepStrictEqual(claims, [], 'report cannot claim HUD');
    for (let n = 0; n < 4; n++) h.step();
    assert.strictEqual(h.cr.alerts().length, 1);
    h.step(7100); assert(h.cr.closed);
    h.step(3000); assert.strictEqual(instances.length, 1, 'shown report repeated after expiry');
    h.stop();
}
function testDisabled() {
    for (const prefs of [{ pullCoach: false }, { pullPopup: false }]) {
        const h = harness(prefs);
        h.data.report = report(); h.step();
        assert.strictEqual(instances.length, 0, 'disabled report preference must not connect');
        h.stop();
    }
    for (const state of [{ inactive: true }, { stopped: true }]) {
        const h = harness();
        if (state.inactive) h.prefs.hezifiedActive=false;
        Object.assign(h.data, state, { report: report() }); h.step();
        assert.strictEqual(instances.length, 0);
        h.stop();
    }
    let h = harness();
    h.ctx.panic.on = true; h.data.report = report(); h.step();
    assert.strictEqual(instances.length, 0); h.stop();
    h = harness(); h.data.report = report(-31000); h.step();
    assert.strictEqual(instances.length, 0, 'stale report must not wake renderer'); h.stop();
}
function testOwnershipAndRecovery() {
    const paused = harness({clusterWidget:'on',hud:'on'});
    paused.step();
    const prior = paused.cr;
    paused.ctx.panic.on = true;
    for(let i=0;i<10;i++) paused.step();
    assert(prior.closed && instances.length===1,'Stop all must disconnect and suppress retries');
    paused.ctx.panic.on = false;
    paused.step();
    assert(paused.cr !== prior,'resuming should reconnect');
    paused.stop();
    let h = harness();
    holder = 'factory'; h.data.report = report(); h.step();
    assert.strictEqual(h.cr.alerts().length, 0, 'competing target must be left alone');
    h.cr.emit('target', 'popup', 'shown', 'us', 'free');
    h.step(); assert.strictEqual(h.cr.alerts().length, 1, 'pending report delivered when target becomes free');
    let client = h.cr;
    client.disconnectNative();
    assert.strictEqual(client.layers.size, 0, 'acknowledged popup must be removed from replay registry');
    client.readyNative();
    h.step(); assert.strictEqual(client.alerts().length, 1, 'acknowledged popup must not replay after reconnect');
    h.stop();

    h = harness();
    ack = false; h.data.report = report(); h.step();
    assert.strictEqual(h.cr.alerts().length, 1);
    client = h.cr;
    client.disconnectNative(); client.readyNative(); ack = true; h.step(1200);
    assert.strictEqual(client.alerts().length, 2, 'undelivered popup should retry after restart');
    h.step(8000); assert(client.closed); h.stop();

    h = harness(); ack = false; h.data.report = report(); h.step();
    h.data.report = null; h.step();
    assert(h.cr.closed, 'canceled undelivered report must release the connection');
    h.stop();
    h = harness({}, 'widget:2240x896 hud:353x203');
    h.data.report = report(); h.step();
    assert.strictEqual(h.cr.alerts().length, 0, 'missing target must not create an alert');
    assert(h.cr.closed, 'missing target cannot retain report-only connection');
    h.step(100); assert.strictEqual(instances.length, 1, 'unavailable targets must back off');
    h.stop();
    h = harness(); uploads = false; h.data.report = report(); h.step();
    uploads = true; h.step(1200);
    assert.strictEqual(h.cr.alerts().length, 2, 'rejected upload did not retry');
    h.stop();
}

function testProtocol0911() {
    const CD=load('hz_cluster_diag');
    assert.equal(CD.selector({stage:'P',gear:0},null).gear,'P');
    assert.equal(CD.selector({gearMode:'P'},null).gear,'P');
    assert(!CD.selector({speed:0,gear:0},{letter:'N'}).gearValid);
    assert.equal(CD.selector({speed:0,gear:0},{letter:'N'}).gear,'');
    assert(!CD.core({gear:'P',gearValid:true,gearSource:'stage',freshness:{stage:{status:'STALE'}}}).gear);
    assert(!CD.selector({speed:0},null).gearValid);
    assert(!CD.selector({stage:'D'},{num:'4',est:true}).gearValid);
    const targets = 'map:1088x480,panel:1920x720,hud:800x480';
    const both = {clusterTheme7:'hez_twinpro',clusterWidget:'on',clusterDesign:'hez_twinpro',clusterSize:'compact'};
    const make = (offer=targets,opts=both) => {
        const h=harness(opts,offer);
        Object.assign(h.data,{playLayout:'phantom',speed:0,rpm:0,gear:'P'});
        h.frames=(n=4)=>{for(let j=0;j<n;j++)h.step();};
        h.refs=name=>[...h.cr.layers].filter(([ref,o])=>o.target===name).map(([ref])=>ref);
        h.diag=()=>h.app.diagnostics();
        return h;
    };
    let h=make();
    const drawn=new Set(), panelDraw=HZ.drawPanel7;
    HZ.drawPanel7=function(cv,s,part){drawn.add(s.playLayout+'-'+part);return panelDraw(cv,s,part);};
    const events=[];
    h.ctx.debug={event:k=>events.push(k),display:()=>{}};
    h.frames();
    assert.equal(h.diag().generation,'ID7');
    assert.equal(h.diag().backend,'id7');
    assert.equal(h.diag().targets.panel.w,1920);
    assert.equal(h.diag().targets.map.h,480);
    assert.deepEqual(h.diag().core,{speed:true,rpm:true,gear:true});
    assert.deepEqual(h.refs('panel'),[1,2,3]);
    assert.equal(h.refs('map').length,0);
    assert(!h.app.health().ok && !events.includes('panelAcquired'));
    assert.equal(h.app.health().state,'waiting');
    assert.equal(h.diag().reason,'awaiting target shown');
    assert.deepEqual([...h.cr.layers.values()].map(o=>[o.x,o.y,o.w,o.h]),[[0,0,640,720],[640,0,640,720],[1280,0,640,720]]);
    h.cr.target('panel','shown','us');h.step();
    assert.equal(h.diag().reason,'acknowledged');assert(h.app.health().ok);
    assert.equal(h.app.health().state,'acknowledged');
    assert(events.includes('panelAcquired') && h.diag().lastFrame>0 && h.diag().layerAcks===3);
    h.data.rpm=1234;h.step();assert(!h.diag().refusals);
    const prev=h.cr.frames.length;
    h.step(31000);h.step();
    assert.equal(h.cr.frames.length,prev,'unchanged ID7 tiles must not be sent periodically');
    h.prefs.clusterTheme7='hez_racepro';h.step();
    assert.equal(h.diag().created,1);
    assert(!h.app.health().ok);
    assert(!h.cr.layers.has(1));
    h.frames();
    assert(h.app.health().ok);
    HZ.drawPanel7=panelDraw;
    for(const layout of ['twinpro','racepro'])for(const part of ['left','centre','right'])
        assert(drawn.has(layout+'-'+part),layout+' '+part+' did not reach native panel drawing');
    h.cr.target('panel','waiting','none',{reason:'slot locked'});
    h.frames();assert.equal(h.cr.layers.size,0);assert.equal(h.diag().reason,'factory priority');
    h.cr.target('panel');h.frames();h.cr.target('panel','shown','us');assert(h.app.health().ok);
    h.cr.target('panel','parked','stock',{reason:'PRIVATE_TEXT'});
    assert.equal(h.refs('panel').length,0);
    h.frames();assert.equal(h.cr.layers.size,0);assert(!JSON.stringify(h.diag()).includes('PRIVATE_TEXT'));
    assert.equal(h.diag().reason,'factory priority');
    h.cr.target('panel','waiting','foreign');h.step();assert.equal(h.cr.layers.size,0);
    assert.equal(h.diag().reason,'competing owner');
    h.cr.target('panel','shown','untrusted');h.step();assert.equal(h.cr.layers.size,0);
    h.cr.target('panel','idle','none',{disabled:1});h.step();assert.equal(h.cr.layers.size,0);
    h.cr.target('panel');h.frames();h.cr.target('panel','shown','us');assert(h.app.health().ok);
    h.cr.disconnectNative();
    assert(!h.diag().connected && !h.diag().targetShown && !h.cr.layers.size);
    h.cr.readyNative('id7',false);h.frames();assert.equal(h.cr.layers.size,0);
    assert.equal(h.diag().reason,'awaiting target state');
    h.cr.target('panel');h.frames();assert.equal(h.refs('panel').length,3);
    h.cr.target('panel','shown','us');assert(h.app.health().ok);
    h.cr.disconnectNative();h.cr.readyNative('id8');h.frames();
    assert.equal(h.diag().generation,'conflict');assert.equal(h.cr.layers.size,0);h.stop();
    for(const design of ['qm','ring','dials','m','hez_racepro','hez_twinpro','hez_vector','hez_halo']) {
        h=make(targets,{clusterTheme7:design});h.frames();
        h.cr.target('panel','shown','us');
        for (const ref of h.refs('panel'))h.cr.event({ev:'layer',ref,state:'shown'});
        h.step();assert.equal(h.diag().reason,'acknowledged',design+' '+JSON.stringify(h.diag()));
        assert.equal(h.diag().shown,h.diag().expected);
        h.prefs.clusterTheme7='car';h.step();assert(!h.cr.layers.size);h.stop();
    }
    for(const offer of ['map:1088x480','map:1088x480,panel:1600x520','map:1088x480,panel:0x720',
        'map:1088x480,panel:1920x720,panel:1920x720']) {
        h=make(offer);h.frames();assert.equal(h.refs('panel').length,0);
        h.cr.target('map','shown','us');h.step();
        assert.equal(h.diag().output,'map');assert(h.diag().targetShown);
        assert(h.app.health().text.includes('Map shown'));
        assert.equal(h.diag().reason,offer.includes('panel')?'invalid dimensions':'panel absent');h.stop();
    }
    for(const bad of [{speed:null},{rpm:null},{gear:''},{gear:'--'},{gearEstimated:true},
        {freshness:{rpm:{status:'VALID'},speed:{status:'STALE'},stage:{status:'VALID'}}}]) {
        h=make();h.frames(); Object.assign(h.data,bad);h.step();
        assert.equal(h.diag().reason,'missing core');assert.deepEqual(h.refs('panel'),[]);
        assert.equal(h.diag().output,'map');h.stop();
    }
    h=make();h.frames();h.cr.target('panel','unavailable','none');h.step();
    assert.equal(h.diag().reason,'unavailable');assert.equal(h.diag().output,'map');h.stop();
    h=make();ack=false;h.frames();h.cr.target('panel','shown','us');h.step();
    assert.equal(h.diag().reason,'awaiting layer shown');assert(!h.app.health().ok);
    const ids=h.refs('panel');
    for (const ref of ids.slice(0,2))h.cr.event({ev:'layer',ref,state:'shown'});
    assert(!h.app.health().ok);assert.equal(h.diag().shown,2);
    h.step(8200);assert.equal(h.diag().reason,'ack timeout');
    h.cr.event({ev:'layer',ref:ids[2],state:'shown'});h.step();
    assert.equal(h.refs('panel').length,0);assert(!h.app.health().ok);
    h.cr.disconnectNative();ack=true;h.cr.readyNative();h.frames();h.cr.target('panel','shown','us');
    assert(h.app.health().ok);
    h.cr.event({ev:'error',op:'layer',ref:h.refs('panel')[0],reason:'PRIVATE_TEXT'});
    assert.equal(h.diag().reason,'renderer refused');assert.equal(h.diag().refusals,1);
    assert(!JSON.stringify(h.diag()).includes('PRIVATE_TEXT'));assert(!h.refs('panel').length);h.stop();
    h=make();uploads=false;h.step();assert.equal(h.diag().reason,'upload rejected');
    assert(!h.diag().lastFrame && !h.refs('panel').length);h.stop();
    const pl={w:1920,h:720,x:0,y:0,scale:1.164,ox:70,oy:57,full:true};
    const frame=HZ.dashboardFrame(pl,true,0);
    assert(frame.width===1600 && frame.touchX===0 && (frame.left+25)*pl.scale>84);
    assert.equal(HZ.dashboardFrame(pl,false,0).left,0);
    assert.equal(HZ.dashboardFrame(pl,true,150).left,150);
    console.log('0.9.11 handshake, all ID7 panel paths, map fallback, warning release, ACKs and X3 inset passed');
}

function testMissingRenderer() {
    const filename=require.resolve(modulePath('qm_cluster')),prior=require.cache[filename];
    delete require.cache[filename];replace('cluster_render_client',{});
    try {
        const events=[],logs=[],ctx={spec:{id:'hezified'},settings:{get:k=>k==='clusterWidget'?'on':undefined,onChange(){}},
            debug:{event:k=>events.push(k)},log:{info(){},warn:v=>logs.push(v)}};
        const out=load('qm_cluster').start(ctx,{data(){throw Error('no telemetry needed');}});
        for(let i=0;i<10;i++)activeCallbacks.filter(o=>o.active).forEach(o=>o.fn());
        assert.equal(out.diagnostics().phase,'missing');assert.equal(out.health().state,'missing');
        assert.equal(events.filter(k=>k==='unavailable').length,1);assert.equal(logs.length,1);
        out.stop();
    } finally {require.cache[filename]=prior;replace('cluster_render_client',{ClusterRender:MockRenderer});}
}
function testRestoreOpacity() {
    for(const [name,targets] of [['map','map:1088x480'],['widget','widget:2240x896 popup:2240x896']]) {
        const h=harness({clusterWidget:'on',clusterMode:'menu',clusterSize:'compact',clusterDesign:'hez_twinpro'},targets);
        h.step();
        const widget=()=>[...h.cr.layers].find(([k,o])=>o.target===name && o.klass!=='alert');
        assert(widget() && h.cr.frames.includes(widget()[0]),name+' first submission');
        assert(!h.app.health().ok,'connection and free target alone cannot prove display');
        for(const k of ['boostActual','egs','lpfp'])assert(!h.app.needs(k),name+' unacknowledged '+k);
        h.cr.target(name,'shown','us');h.step();
        assert(h.app.health().ok,name+' layer plus ownership');
        assert(h.app.needsLambda(),name+' visible AFR');
        for(const k of ['boostActual','egs','lpfp'])assert(h.app.needs(k),name+' visible '+k);
        assert(!h.app.needs('hpfp'));
        h.data.compactWidget=[{id:'egs',label:'Trans oil',text:'--',unit:'',reason:'Waiting'},null,null,null];
        h.step();assert(h.app.needs('egs')&&!h.app.needs('lpfp')&&!h.app.needsLambda());
        h.cr.target(name,'parked','stock');h.step();assert(!h.app.needs('egs'));
        h.cr.target(name,'shown','us');h.step();assert(h.app.needs('egs'));
        h.data.compactWidget=null;
        h.data.pro={dashAux:'hpfp'};h.step();
        assert(!h.app.needs('lpfp') && h.app.needs('hpfp'));
        h.data.pro={dashAux:'gearbox'};h.step();
        assert(!h.app.needs('gearbox') && !h.app.needs('hpfp'));
        for(const value of [null,.93]){
            const frames=h.cr.frames.length;
            h.data.lambda=value;h.step();
            assert(h.cr.frames.length>frames,name+' redraw on lambda change');
        }
        h.data.pro={proL2:'oil'};h.step();
        assert(!h.app.needsLambda(),name+' AFR slot removed');
        h.data.pro={proL2:'lambda'};h.step();
        assert(h.app.needsLambda());
        h.prefs.clusterWidget='off';
        assert(!h.app.needsLambda());
        h.prefs.clusterWidget='on';
        h.data.report=report();h.step();
        assert.equal(widget()[1].opacity,0,name+' temporary cover');
        assert(!h.app.needs('boostActual') && !h.app.needs('egs'));
        assert(!h.app.needsLambda());
        const set=h.cr.set.bind(h.cr);
        let rejected=0;
        h.cr.set=(ref,opts)=>{
            if(opts.opacity===1 && !rejected++) throw Error('layer lost');
            return set(ref,opts);
        };
        h.data.report=null;h.step(9000);
        assert(rejected,name+' failed restoration exercised');
        assert(!h.app.health().ok,name+' failed restore must not be reported shown');
        assert(!widget(),name+' stale transparent layer dropped');
        h.cr.target(name,'waiting','foreign');h.step(16000);
        assert(!widget(),'do not compete for the display on recovery');
        h.cr.target(name);h.step(16000);
        assert(widget() && widget()[1].opacity===1,name+' fresh opaque submission');
        h.stop();
    }
}
function testDeliveryEvidence() {
    const CD=load('hz_cluster_diag');
    assert.equal(CD.generation('',CD.parse('map:874x749')),'ID8');
    assert.equal(CD.generation('',CD.parse('map:700x700')),'unknown');
    assert.equal(CD.generation('id7',CD.parse('widget:2240x896')),'conflict');
    assert.equal(CD.generation('id8',CD.parse('widget:2240x896'),{id8:false}),'conflict');
    const prefs={clusterMode:'menu',clusterWidget:'on',hud:'on',clusterDesign:'hez_twinpro'};
    let h=harness(prefs); h.step();
    assert.equal(h.app.diagnostics().phase,'menu');
    assert.deepStrictEqual(h.app.diagnostics().widgetSizes,{compact:true,wide:true,big:true,panorama:true});
    assert(h.app.health().text.includes('HUD'));
    assert.equal(h.app.diagnostics().hudPhase,'submitted');
    assert(!/taken by none/i.test(h.app.health().text));
    assert(!h.app.health().ok);
    for(const name of ['widget','hud']) {
        for(const value of [null,undefined,'','None','NONE',' us ','hezified','qm',{},0]) {
            assert.equal(CD.target('idle',value).owner,'unknown');
            h.cr.event({ev:'target',target:name,state:'idle',holder:value});
            h.step(); const d=h.app.diagnostics();
            assert.equal(d.targets[name].owner,'unknown');
            assert(![...h.cr.layers.values()].some(o=>o.target===name));
            assert(!h.app.health().ok && !/taken by/i.test(h.app.health().text));
        }
        h.cr.target(name,'idle','none');h.step();
        assert.equal(h.app.diagnostics().targets[name].owner,'free');
        h.cr.target(name,'shown','none');h.step();
        assert(!h.app.health().ok,'free does not confirm visibility');
        h.cr.target(name,'shown','us');h.step();
    }
    assert(h.app.health().ok);assert.equal(h.app.diagnostics().hudPhase,'shown');
    const realTime=process.hrtime;
    try {
        process.hrtime=()=>[Math.floor(time/1000),(time%1000)*1000000];
        const socket=new EventEmitter(), count=h.cr.created.length;
        h.cr.sock=socket; h.cr.blocked=true;h.step();h.step(5000);
        assert.equal(h.app.diagnostics().phase,'shown');
        socket.emit('drain');h.step();h.step(12000);
        assert.equal(h.app.diagnostics().phase,'shown','a drain resets the observation window');
        h.step(3100);
        const stalled=h.app.diagnostics();
        assert.equal(stalled.phase,'stalled');assert.equal(stalled.hudPhase,'stalled');
        assert(!stalled.shown&&!stalled.targetShown&&!h.app.health().ok);
        assert.equal(h.cr.created.length,count);assert.equal(socket.listenerCount('drain'),1);
        h.cr.blocked=false;socket.emit('drain');h.step();
        assert.equal(h.app.diagnostics().phase,'shown');assert(h.app.health().ok);
    } finally {process.hrtime=realTime;}
    h.cr.target('widget','parked','none');
    const n=h.cr.created.length;
    for(let j=0;j<5;j++)h.step(65000);
    assert.equal(h.cr.created.length,n,'parked menu offer cannot churn');
    h.cr.target('hud','parked','none');h.step();
    assert.equal(h.calls[h.calls.length-1],false,'parked targets cannot request fast telemetry');
    h.cr.target('hud','shown','us');h.step();
    const ref=[...h.cr.layers].find(([k,o])=>o.target==='widget')[0];
    h.cr.event({ev:'layer',ref,state:'suspended'});
    h.step(65000);assert.equal(h.app.diagnostics().phase,'suspended');
    assert(/priority/.test(h.app.retry()));assert.equal(h.cr.created.length,n);
    h.cr.event({ev:'layer',ref,state:'shown'});h.cr.target('widget','shown','us');h.step();
    assert(h.app.health().ok);
    h.cr.target('widget','waiting','foreign');h.step();
    assert.equal(h.app.diagnostics().phase,'occupied');
    assert(/priority/.test(h.app.retry()));
    h.cr.target('widget','idle','none');h.step();h.ctx.panic.on=true;
    assert(/Stopped/.test(h.app.retry()));h.step();assert(h.cr.closed);
    h.ctx.panic.on=false;h.step();assert(/Reconnecting/.test(h.app.retry()));h.step();
    assert(/15 seconds/.test(h.app.retry())); h.stop();
    h=harness({clusterWidget:'on',popupStart:true},'widget:2240x896');
    h.step(); h.cr.target('widget','shown','us'); h.step(7100);
    assert.equal([...h.cr.layers.values()][0].opacity,1,'missing welcome target cannot hide widget');
    assert(h.app.health().ok);h.stop();
    h=harness({clusterWidget:'on',clusterMode:'always'});
    h.step();assert.equal(h.app.diagnostics().requestedTarget,'popup');
    h.cr.target('widget','parked','stock');h.step();
    assert.equal(h.cr.layers.size,0,'no automatic-mode bypass');
    assert.equal(h.app.diagnostics().phase,'priority');
    h.cr.target('widget');h.step();assert.equal([...h.cr.layers.values()][0].target,'popup');
    h.cr.target('popup','shown','us');h.step();assert(h.app.health().ok);h.stop();
    h=harness(prefs,'widget:2240x896');h.step();
    assert.equal(h.app.diagnostics().hudPhase,'unsupported');h.stop();
    h=harness(prefs,'widget:100x100 hud:40x23 guide:8192x8192');
    h.prefs.clusterGuide='shift';h.step(); assert(!h.cr.layers.size);assert.equal(h.app.diagnostics().phase,'invalid');h.stop();
    h=harness(prefs);peer=true;h.step();
    assert.equal(h.app.diagnostics().hudPhase,'occupied'); assert(!claims.includes(true));
    assert(![...h.cr.layers.values()].some(o=>o.target==='hud'));h.stop();
    h=harness(prefs);h.step();h.cr.disconnectNative();h.cr.targets='';h.cr.readyNative('id8',false);h.step();
    assert.equal(h.app.diagnostics().phase,'discovering');assert(!h.cr.layers.size);h.stop();
    h=harness(prefs);h.step();
    for(let i=0;i<100;i++){
        const prior=h.cr;
        prior.target('widget','waiting',i%2?'foreign':'stock');
        assert(![...prior.layers.values()].some(o=>o.target==='widget'),'priority must release immediately');
        prior.target('widget','idle','none'); h.step();
        h.prefs.hezifiedActive=false;h.step();
        assert(prior.closed && !prior.layers.size);
        assert.strictEqual(h.app.diagnostics().allocations,h.app.diagnostics().releases);
        assert.equal(h.app.diagnostics().phase,'stopped');
        h.prefs.hezifiedActive=true;h.step();
        assert(h.cr!==prior);assert.equal(h.cr.layers.size,2);
    }
    h.stop();assert.equal(h.app.diagnostics().allocations,h.app.diagnostics().releases);
    console.log('ID8 ownership sentinels, menu/focus, HUD peer, 100 conflicts and 100 suspension/resume cycles passed');
}
function testRendererGuard() {
    for(const hello of [{},{proto:'1'},{proto:2},{proto:1,backend:'future'}]) {
        const h=harness({clusterWidget:'on'});
        badHello=hello;
        try {
            h.step();
            assert.equal(h.app.diagnostics().phase,'incompatible');
            assert(h.cr.closed && !h.app.diagnostics().connected);
            assert.equal(h.app.health().state,'incompatible');
            h.cr.readyNative();h.step(90000);
            assert.equal(h.cr.created.length,0);
            assert.equal(instances.length,1);
            assert(/protocol/.test(h.app.retry()));
        } finally {badHello=null;h.stop();}
    }
    for(const config of [{clusterWidget:'on'},{hud:'on'},{clusterTheme7:'hez_twinpro'}]) {
        const h=harness(config);
        guardResponse=true;
        try {
            h.step();
            const first=h.cr;
            assert(first && first.closed, 'close when renderer guard replaces hello');
            first.readyNative(); // late frame must not reopen the session
            assert(!first.wire.ready);
            assert.equal(h.app.health().state,'quarantine');
            assert.equal(h.app.diagnostics().phase,'quarantine');
            assert(!h.app.diagnostics().connected);
            assert(!JSON.stringify([h.logs,h.app.diagnostics()]).includes('private-service-detail'));
            assert(/ignition cycle/.test(h.app.retry()));
            h.step(90000);h.app.suspend();h.step(90000);
            assert.equal(instances.length,1);
            assert.equal(first.created.length,0);
            assert.equal(h.app.diagnostics().retries,0);
        } finally { guardResponse=false;h.stop(); }
    }
}

function testPanelTraffic(){
    for(const layout of ['twinpro','racepro']){
        const h=harness({clusterTheme7:'hez_'+layout},'map:1088x480 panel:1920x720');
        h.step();h.cr.target('panel','shown','us');h.step();h.step();
        assert.equal(h.cr.layers.size,3);
        const first=h.cr.bytes;
        // This reference frame depicts the normalized accelerator pedal.
        h.data.freshness=Object.fromEntries(Object.keys(h.data).map(k=>[k,{
            status:'VALID',ageMs:0,source:k==='throttle'?'Accelerator pedal':'fixture'
        }]));
        require('../tools/synthetic_sources').qualify(load,h.data);
        const digest=require('crypto').createHash('sha256');
        for(let i=0;i<50;i++){
            Object.assign(h.data,{speed:50+i,rpm:2000+75*i,boostActual:5+i/3,throttle:10+i});
            h.step();
            for(const layer of h.cr.wire.layers.values())digest.update(layer.image);
        }
        // SHA-256 over the native client's reconstructed RGBA layers after
        // every tick, with AFR EQ and the verified PEDAL label.
        const reference=layout==='twinpro'?
            '9ab075c8f0acf39a57fa5c143ff4199f62047541c08255494ee8dbf5a38357a7':
            '6f8e604c9cdaf3834030d3b76d7a0fcafce960f3121e48ebee59f863490b35d2';
        assert.equal(digest.digest('hex'),reference);
        assert.equal(first,3*(480*540*4+19));
        const rate=(h.cr.bytes-first)/5;
        assert(rate<(layout==='twinpro'?1500000:1200000));
        console.log(layout,'first bytes',first,'mean B/s',rate);
        const update=()=>{h.data.speed++;h.data.rpm+=80;h.data.boostActual+=1;h.step();};
        h.cr.event({ev:'budget',cap_kb_per_s:128,max_kb_per_s:5500});
        update();let before=h.cr.bytes;
        update();assert.equal(h.cr.bytes,before,'rate hint must pace complete revisions');
        h.cr.event({ev:'budget',cap_kb_per_s:'invalid',max_kb_per_s:5500});
        update();assert.equal(h.cr.bytes,before);
        h.cr.event({ev:'budget',cap_kb_per_s:5500,max_kb_per_s:5500});
        update();assert(h.cr.bytes>before);
        // Video-only caps must neither slow image instruments nor bypass
        // the shared upload budget. Use the native event decoder.
        for (const fps of [1,2,15,0]){
            h.cr.event({ev:'fps_cap',fps,app:'private-app'});
            for(let n=0;n<3;n++){
                before=h.cr.bytes;update();
                assert(h.cr.bytes>before,'image update skipped for video cap '+fps);
            }
        }
        h.cr.event({ev:'budget',cap_kb_per_s:128,max_kb_per_s:5500});
        update();before=h.cr.bytes;
        h.cr.event({ev:'fps_cap',fps:0});
        h.cr.event({ev:'budget',cap_kb_per_s:128,max_kb_per_s:5500});
        h.cr.event({ev:'budget',cap_kb_per_s:0,max_kb_per_s:5500});
        update();assert.equal(h.cr.bytes,before,'invalid cap or peer release bypassed budget');
        h.cr.event({ev:'budget',cap_kb_per_s:0,max_kb_per_s:0,reason:'no limit'});
        update();assert(h.cr.bytes>before);
        h.cr.event({ev:'budget',cap_kb_per_s:128,max_kb_per_s:5500});
        update();
        h.cr.target('panel','waiting','stock');
        assert.equal(h.cr.layers.size,0,'priority release cannot wait for pacing');
        h.cr.event({ev:'fps_cap',fps:0});
        h.cr.target('panel','shown','us');h.step();h.step();h.step();
        assert(!JSON.stringify([h.logs,h.app.diagnostics()]).includes('private-app'));
        assert.equal(h.cr.layers.size,3);
        h.stop();
    }
}
// A drawing exception while the ID7 panel is shown: every layer is withdrawn so the factory cluster is never
// blocked, retries are bounded and paced, a failure that follows sustained healthy output starts a fresh budget,
// and nothing leaks. (The HUD loop in testRecoveryBounds does not reach the panel path.)
function testPanelRecovery(){
    const real=process.hrtime;
    try {
        process.hrtime=()=>[Math.floor(time/1000),(time%1000)*1000000];
        const h=harness({clusterTheme7:'hez_twinpro'},'map:1088x480 panel:1920x720');
        h.step();h.cr.target('panel','shown','us');h.step();h.step();
        assert.equal(h.cr.layers.size,3);
        for(const k of ['boostActual','egs','lambda','lpfp'])assert(h.app.needs(k),'visible ID7 panel '+k);
        const realPixels=h.cr.pixels;
        const fail=()=>{h.cr.pixels=()=>{throw Error('synthetic panel failure');};h.data.rpm+=300;h.data.speed+=5;h.step();h.cr.pixels=realPixels;};
        for(let i=0;i<4;i++){                                    // spaced failures, each after sustained healthy output
            fail();
            assert.equal(h.cr.layers.size,0,'a failed frame must withdraw every panel layer');
            assert(!h.app.needs('egs') && !h.app.needs('lambda') && !h.app.needs('lpfp'));
            assert.equal(h.app.health().state,'recovery');
            h.step(4999);assert.equal(h.cr.layers.size,0,'no retry before the first backoff step');
            h.step(1);h.step();h.step();
            assert.equal(h.cr.layers.size,3,'the panel must come back after the first backoff step');
            h.step(30001);h.step();
        }
        assert.equal(instances.length,1,'recovery keeps the renderer connection');
        // Two more recoveries, then a recurring fault must stay withdrawn
        // even after an hour, a pause and a renderer reconnect.
        for(let i=0;i<2;i++){
            fail();h.step(5000);h.step();h.step();assert.equal(h.cr.layers.size,3);
            h.step(31000);
        }
        fail();assert.equal(h.app.health().state,'failed');
        h.step(60000);assert.equal(h.cr.layers.size,0);
        h.cr.target('panel','waiting','stock');assert(/priority/.test(h.app.retry()));
        h.cr.target('panel','shown','us');
        h.ctx.panic.on=true;h.step();assert(/Stopped/.test(h.app.retry()));
        h.ctx.panic.on=false;h.step(3600000);assert.equal(h.cr.layers.size,0);
        assert(/Reconnecting/.test(h.app.retry()));h.step();h.cr.target('panel','shown','us');h.step();h.step();
        assert.equal(h.cr.layers.size,3);
        h.step(31000);
        // rapid failures walk the backoff 5 s, 15 s, 30 s and then stop for good
        for(const wait of [5000,15000,30000]){
            fail();assert.equal(h.cr.layers.size,0);
            h.step(wait-1);assert.equal(h.cr.layers.size,0);
            h.step(1);h.step();h.step();assert.equal(h.cr.layers.size,3);
        }
        fail();
        assert.equal(h.cr.layers.size,0);
        h.step(3600000);h.step();
        assert.equal(h.cr.layers.size,0,'after the budget is spent nothing retries by itself');
        assert.equal(h.app.health().state,'failed');
        // a manual retry is limited too, and needs no healthy period to be refused politely
        let tries=0;
        for(let i=0;i<8 && /Reconnecting/.test(h.app.retry());i++){tries++;h.step(16000);h.step();}
        assert(tries>=1 && tries<=3,'manual retries are bounded ('+tries+')');
        assert(/limit/.test(h.app.retry()));
        h.stop();
        assert.equal(h.app.diagnostics().allocations,h.app.diagnostics().releases,'every layer allocated must be released');
    } finally {process.hrtime=real;}
}
function testHudMixture() {
    for(const targets of ['map:1088x480 hud:353x203','widget:2240x896 popup:2240x896 hud:353x203']){
        const h=harness({hud:'on',hudBoost:true,hudTemps:true},targets);
        try {
            h.data.playLayout='vector';
            h.data.studio={dashGauge:'lambda'};
            h.data.lambda=null;
            h.acknowledge(false);
            h.step();
            const layer=()=>[...h.cr.layers].find(([,o])=>o.target==='hud');
            const ref=layer()[0];
            h.cr.target('hud','parked','none');h.step(5000);
            assert(!h.app.needsLambda() && !claims.includes(true));
            h.cr.target('hud','shown','us');h.step();
            assert(!h.app.needsLambda(),'target without layer');
        assert(!h.app.needs('egs'));
            h.cr.event({ev:'layer',ref,state:'shown'});h.acknowledge(true);h.step();
            assert(h.app.needsLambda(),'visible empty HUD mixture needs a fresh value');
        assert(h.app.needs('egs') && !h.app.needs('boostActual'));
        h.prefs.hudTemps=false;h.step();assert(!h.app.needs('egs'));
        h.prefs.hudTemps=true;h.step();assert(h.app.needs('egs'));
            const frames=h.cr.frames.length;
            h.data.lambda=.98;h.step();
            assert(h.cr.frames.length>frames,'HUD refresh');
            h.data.playLayout='halo';h.step();assert(h.app.needsLambda());
            h.cr.target('hud','parked','none');h.step(32000);
            assert(!h.app.needsLambda() && !claims.at(-1));
            assert.equal(layer()[0],ref,'parked offer must not churn');
        assert(!h.app.needs('egs'));
            h.cr.target('hud','shown','us');h.step();
            assert(h.app.needsLambda() && claims.at(-1));
            h.prefs.hudBoost=false;h.step();assert(!h.app.needsLambda());
            h.prefs.hudBoost=true;h.data.studio.dashGauge='rpm';h.step();assert(!h.app.needsLambda());
            h.data.studio.dashGauge='lambda';h.step();assert(h.app.needsLambda());
            h.data.playLayout='twinpro';h.step();assert(!h.app.needsLambda());
        assert(h.app.needs('boostActual') && h.app.needs('egs') && !h.app.needs('gearbox'));
            h.data.playLayout='halo';h.step();assert(h.app.needsLambda());
            h.cr.target('hud','suspended','factory');h.step();
            assert(!h.app.needsLambda() && !claims.at(-1));
            assert(!layer(),'withdraw under factory priority');
        assert(!h.app.needs('egs') && !h.app.needs('boostActual'));
            h.step(65000);assert(!layer());
            h.cr.target('hud');h.step();assert(layer() && !h.app.needsLambda());
            h.cr.target('hud','shown','us');h.step();assert(h.app.needsLambda());
            h.prefs.hud='test';h.step();assert(!h.app.needsLambda());
            h.prefs.hud='off';h.step();assert(!h.app.needsLambda());
        } finally { h.stop(); }
        assert.equal(h.app.diagnostics().allocations,h.app.diagnostics().releases);
    }
}
function testPopupToMenu() {
    const h=harness({clusterWidget:'on',clusterMode:'always',clusterSize:'compact',clusterDesign:'hez_twinpro',hud:'on'});
    try {
        h.step();
        const layer=name=>[...h.cr.layers].find(([,o])=>o.target===name);
        const ref=layer('popup')[0], parked=layer('hud')[0];
        h.cr.target('hud','parked','none');h.step();
        assert(!claims.includes(true));
        h.cr.event({ev:'layer',ref,state:'stalled'});
        assert(!layer('popup') && !h.app.needsLambda());
        assert.equal(h.app.diagnostics().phase,'failed');
        h.prefs.clusterMode='menu';h.step();
        assert(layer('widget'));
        h.cr.target('widget','shown','us');h.step();
        const d=h.app.diagnostics();
        assert.equal(d.phase,'shown');
        assert.notEqual(d.hudPhase,'shown');
        assert(h.app.needsLambda());
        h.step(16000);
        assert.equal(layer('hud')[0],parked);
        assert(!claims.includes(true));
        // A renderer grant can arrive without a settings change. A factory
        // interruption must release only the target it actually owns.
        h.cr.target('hud','shown','us');h.step();
        assert.equal(h.app.diagnostics().hudPhase,'shown');
        assert(claims.at(-1));
        h.cr.target('hud','suspended','factory');h.step();
        assert(!layer('hud') && !claims.at(-1) && h.app.needsLambda());
        h.cr.target('widget','suspended','factory');h.step();
        assert(!h.app.needsLambda());
        h.cr.target('hud');h.cr.target('widget');h.step();
        assert(!claims.at(-1) && !h.app.needsLambda());
        h.cr.target('widget','shown','us');h.cr.target('hud','shown','us');h.step();
        assert(h.app.needsLambda() && claims.at(-1));
        assert(!layer('popup'));
        assert.equal(h.app.diagnostics().layerRetries,0,'inactive popup consumed a retry');
        h.cr.target('popup','suspended','factory');
        h.prefs.clusterMode='always';h.step(16000);
        assert(!layer('popup') && !h.app.needsLambda());
        h.cr.target('popup');h.step();
        assert(layer('popup'));
        assert.equal(h.app.diagnostics().layerRetries,1);
        h.cr.target('popup','shown','us');h.step();
        assert(h.app.needsLambda());
    } finally {h.stop();}
}
function testRecoveryBounds() {
    const real=process.hrtime;
    try {
        process.hrtime=()=>[Math.floor(time/1000),(time%1000)*1000000];
        testPanelTraffic();testRestoreOpacity();testPopupToMenu();testHudMixture();
        const late=harness({hud:'on'});
        try {
            silent=true;late.step();late.step(45000);assert(late.cr.closed);
            late.step(4999);assert.equal(instances.length,1);
            silent=false;late.step(101);assert.equal(instances.length,2);assert(late.cr.layers.size);
            late.cr.target('hud','shown','us');late.step();
            for(let i=0;i<5;i++){
                late.step(30100);
                const ref=[...late.cr.layers.keys()][0];
                late.cr.event({ev:'layer',ref,state:'stalled'});
                assert(!late.cr.layers.size && !claims.at(-1));
                peer=true;late.step(15500);assert(!late.cr.layers.size);
                peer=false;late.step(2100);assert.equal(late.cr.layers.size,1);
            }
            assert.equal(late.app.diagnostics().layerRetries,5);
            for (let n=0;n<2;n++) {
                late.step(31000);
                late.cr.event({ev:'layer',ref:[...late.cr.layers.keys()][0],state:'stalled'});
                late.step(16000);
                assert.equal(late.cr.layers.size,n===0?1:0);
            }
            late.cr.disconnectNative();late.cr.readyNative();late.step(3600000);
            assert.equal(late.cr.layers.size,0,'a reconnect cannot bypass the hourly layer limit');
            assert(/Reconnecting/.test(late.app.retry()));late.step();assert.equal(late.cr.layers.size,1);
        } finally {silent=false;late.stop();}
        const absent=harness({clusterWidget:'on'});
        try {
            silent=true;absent.step();
            for(const wait of [5000,15000,30000]){
                absent.step(45000);assert(absent.cr.closed);
                absent.step(wait);assert(!absent.cr.closed);
            }
            absent.step(45000);absent.step(600000);
            assert(absent.cr.closed && instances.length===4);
            assert.equal(absent.app.health().state,'failed');
        } finally {silent=false;absent.stop();}
        const overlay=harness({hud:'on'});
        overlay.step();overlay.app.xmas();
        const send=overlay.cr.pixels;
        let fail=true;
        overlay.cr.pixels=function(...args){
            if(fail){fail=false;throw Error('transient draw failure');}
            return send.apply(this,args);
        };
        overlay.data.speed+=10;overlay.step(6500);
        assert(!fail);
        assert(!overlay.cr.layers.size,'secondary timer bypassed render backoff');
        assert.equal(activeCallbacks.filter(c=>c.active).length,1);
        overlay.app.xmas();overlay.step(200);
        assert.equal(activeCallbacks.filter(c=>c.active).length,1);
        overlay.step(4800);assert.equal(overlay.cr.layers.size,1);
        overlay.stop();
        const broken=harness({hud:'on'});
        broken.step();
        for(let i=0;i<5;i++){
            const pixels=broken.cr.pixels;
            broken.cr.pixels=()=>{throw Error('synthetic frame failure');};
            broken.data.rpm+=300;broken.data.speed+=5;broken.step();
            assert(!broken.cr.layers.size);assert.equal(broken.app.health().state,'recovery');
            broken.cr.pixels=pixels;
            broken.step(4999);assert(!broken.cr.layers.size);
            broken.cr.target('hud','waiting','stock');broken.step(1);assert(!broken.cr.layers.size);
            broken.cr.target('hud','shown','us');broken.step();assert.equal(broken.cr.layers.size,1);
            broken.step(30001);
        }
        assert.equal(instances.length,1);
        broken.stop();
        assert.equal(broken.app.diagnostics().allocations,broken.app.diagnostics().releases);
        const h=harness({clusterWidget:'on'});h.step();h.cr.disconnectNative();
        assert.equal(h.app.diagnostics().phase,'recovery');
        h.step(45000);assert(h.cr.closed);assert.equal(h.app.diagnostics().phase,'recovery');
        const n=instances.length;h.step(4999);assert.equal(instances.length,n);
        h.step(1);assert.equal(instances.length,n+1);assert(h.cr.layers.size);
        for(let i=0;i<3;i++){assert(/Reconnecting/.test(h.app.retry()));h.step(16000);}
        assert(/limit/.test(h.app.retry()));assert.equal(h.app.diagnostics().retries,3);
        for(let i=0;i<3;i++){
            const ref=[...h.cr.layers.keys()][0];
            h.cr.event({ev:'layer',ref,state:'stalled'}); assert(!h.cr.layers.size);
            h.step(10000);assert(!h.cr.layers.size);h.step(5100);
        }
        assert(!h.cr.layers.size);assert.equal(h.app.diagnostics().layerRetries,2);h.stop();
    } finally {process.hrtime=real;}
}
// Reconstructed from four ID8 R02 screens. Delay bytes in the real client's
// queue. The screenshots do not establish the actual timing or service build.
function testID8FirstPixels() {
    const expected=require('./id8-r02-stall.json').clusterDetails;
    const advertised=Object.entries(expected.targets).map(([k,t])=>k+':'+t.w+'x'+t.h).join(' ');
    const config={clusterWidget:'on',clusterMode:'menu',clusterDesign:'hezified',hud:'on'};
    const real=process.hrtime, writes=[], events=[];
    const start=()=>{
        const h=harness(config,advertised);
        writes.length=events.length=0;
        h.ctx.debug={event:c=>events.push(c),display(){}};
        ack=false;
        h.step();
        return h;
    };
    const stall=h=>{
        assert.deepStrictEqual([...h.cr.layers.values()].map(o=>o.target).sort(),['hud','widget']);
        for(const ref of h.cr.layers.keys()){
            assert(h.cr.wire.layers.get(ref).whole,'first pixels buffered by the client');
            h.cr.event({ev:'layer',ref,state:'stalled'});
        }
        assert.equal(h.app.diagnostics().phase,'waiting');
        assert.equal(h.app.diagnostics().hudPhase,'waiting');
        assert(!claims.at(-1));
    };
    const drain=h=>{h.cr.wire.blocked=false;h.cr.wire._pump();};
    try {
        process.hrtime=()=>[Math.floor(time/1000),(time%1000)*1000000];
        delayedWire={write(buf){
            assert.equal(buf.readUInt32LE(0),buf.length-4);
            if(buf[4]===0x46) {
                writes.push({op:'pixels',ref:buf.readUInt32LE(5),bytes:buf.length-19});
                return true;
            }
            const msg=JSON.parse(buf.slice(5).toString());
            writes.push(msg);
            return msg.op!=='layer'; // create delivered, socket needs drain
        }};
        let h=start();
        for(let round=0;round<3;round++){
            stall(h);
            h.step(2999); stall(h); // repeat must not extend the deadline
            const stale=[...h.cr.layers.keys()];
            h.step(1);
            assert.equal(h.cr.layers.size,0);assert.equal(h.cr.wire.layers.size,0);
            drain(h);
            for(const ref of stale)h.cr.event({ev:'layer',ref,state:'shown'});
            h.step(14999);assert(!h.cr.layers.size);
            h.step(1);
        }
        h.step(60000);
        const d=h.app.diagnostics();
        for(const key of Object.keys(expected)){
            if(key!=='targets')assert.deepStrictEqual(d[key],expected[key],key);
        }
        assert.equal(Object.keys(d.targets).length,5);
        for(const [k,t] of Object.entries(expected.targets)){
            for(const field of Object.keys(t))assert.equal(d.targets[k][field],t[field]);
        }
        assert.equal(d.initialStalls,6);
        assert.equal(d.layerAcks,0);assert.equal(d.targetAcks,0);
        assert.equal(h.app.health().state,'failed');
        assert.equal(events.filter(e=>e==='layerRetry').length,4);
        assert(!events.includes('recovery'));assert(!claims.length);
        assert.deepStrictEqual(writes.filter(m=>m.op==='drop').map(m=>m.ref).sort(),
            writes.filter(m=>m.op==='layer').map(m=>m.ref).sort());
        assert(!writes.some(m=>m.op==='pixels'));
        h.cr.target('widget','waiting','stock');
        assert(/priority/.test(h.app.retry()));h.cr.target('widget');
        assert(/Reconnecting/.test(h.app.retry()));h.step();
        assert.equal(h.app.diagnostics().retries,1);
        stall(h);h.step(2000);drain(h);
        const refs=[...h.cr.layers.keys()];
        for(const ref of refs){
            const o=h.cr.layers.get(ref);
            assert(writes.some(m=>m.op==='pixels' && m.ref===ref && m.bytes===o.iw*o.ih*4));
            h.cr.event({ev:'layer',ref,state:'waiting'});
        }
        h.step(4000);assert(!h.app.health().ok);assert(!claims.at(-1));
        for(const ref of refs)h.cr.event({ev:'layer',ref,state:'shown'});
        assert(!h.app.health().ok);assert(!claims.at(-1));
        for(const target of ['widget','hud'])h.cr.target(target,'shown','us');
        h.step();assert(h.app.health().ok);assert(claims.at(-1));
        assert.equal(h.app.diagnostics().allocations,8);
        h.cr.event({ev:'layer',ref:refs[1],state:'stalled'});
        assert(!h.cr.layers.has(refs[1]),'post-ack loss releases immediately');
        h.stop();assert(!claims.at(-1));
        h=start();stall(h);
        h.cr.target('popup','waiting','stock');h.cr.target('hud','waiting','foreign');
        assert.equal(h.cr.layers.size,0);drain(h);h.step(20000);
        assert(!writes.some(m=>m.op==='pixels'));assert.equal(h.app.diagnostics().layerRetries,0);
        h.stop();
        h=start();stall(h);h.ctx.panic.on=true;h.step();
        assert(h.cr.closed);assert.equal(h.app.diagnostics().releases,2);h.stop();
        console.log('ID8 R02 delayed first pixels, 6/6 releases, 4 retries, 0 reconnects, priority and recovery passed');
    } finally {process.hrtime=real;delayedWire=null;ack=true;}
}
function testSupport() {
    const h = harness({clusterMode:'menu'});
    assert.strictEqual(h.app.health(), null);
    h.prefs.clusterWidget = 'on';
    assert.equal(h.app.health().state, 'connecting');
    h.step();
    h.cr.target('widget','acquiring'); h.step();
    assert.equal(h.app.health().state, 'waiting');
    h.cr.target('widget'); h.step();
    assert.equal(h.app.health().state, 'menu');
    h.cr.target('widget','shown','us'); h.step();
    assert.equal(h.app.health().state, 'acknowledged');
    h.cr.target('widget','parked','stock'); h.step();
    assert.equal(h.app.health().state, 'blocked');
    h.ctx.panic.on = true;
    assert.equal(h.app.health().state, 'stopped');
    h.stop();
    const support = load('hz_support').create({}, output);
    for (const key of ['inactive','off','connecting','acknowledged','blocked','signals','menu']) {
        const entry = support.snapshot({renderer:true, cluster:key});
        assert.equal(entry.cluster,key);
        assert.equal(entry.renderer,'available');
    }
    for (const key of ['__proto__','RAW INFO',true,{state:'off'}])
        assert.equal(support.snapshot({cluster:key}).cluster, 'inactive-or-unavailable');
}
function testObservedTransitions() {
    const h=harness({clusterWidget:'on',clusterMode:'menu',hud:'on'});
    const events=[],displays=[];
    h.ctx.debug={event:code=>events.push(code),display:which=>displays.push(which)};
    for(let i=0;i<5;i++)h.step();
    h.cr.emit('target','hud','shown','us','ready');h.step();
    h.cr.emit('target','hud','suspended','other','private text');h.step();
    h.cr.emit('target','hud','shown','us','ready');h.step();
    h.cr.disconnectNative();h.cr.readyNative();
    for(let i=0;i<4;i++)h.step();
    h.stop();
    for(const k of ['connect','connected','hudInit','hudAcquired','hudReleased','hudRestored','disconnect','recovery','clusterClosed'])
        assert(events.includes(k),k+' absent from '+events.join(','));
    assert(!events.join('').includes('private'));
    assert(displays.length>0);
}
function testSubscriptionEvidence() {
    for (const id7 of [true,false]) {
        const name=id7?'panel':'widget';
        const h=id7?harness({clusterTheme7:'hez_twinpro'},'map:1088x480 panel:1920x720'):
            harness({clusterMode:'menu',clusterWidget:'on',clusterDesign:'hez_twinpro'},'widget:2240x896');
        h.frames=()=>{for(let j=0;j<5;j++)h.step();};
        h.frames();
        h.cr.target(name,'shown','us',{rendering:'checking'});h.frames();
        const before=h.cr.created.length;
        assert.equal(h.app.diagnostics().phase,'waiting');
        assert.equal(h.app.diagnostics().targets[name].rendering,'checking');
        assert(!h.app.health().ok);
        h.cr.target(name,'shown','us',{rendering:'verified'});h.frames();
        assert.equal(h.app.diagnostics().phase,'shown');
        assert.equal(h.app.diagnostics().targets[name].rendering,'verified');
        assert.equal(h.cr.created.length,before,'subscription event must not reclaim a layer');
        h.cr.target(name,'shown','us',{rendering:'unobservable'});
        assert.equal(h.app.diagnostics().targets[name].rendering,'unobservable');
        h.cr.target(name,'shown','us',{rendering:'private-future-value'});
        assert.equal(h.app.diagnostics().targets[name].rendering,'unknown');
        assert(!JSON.stringify(h.app.diagnostics()).includes('private-future-value'));
        h.cr.target(name,'waiting','stock',{rendering:'verified'});h.step();
        assert.equal(h.cr.layers.size,0);
        h.cr.disconnectNative();assert.deepEqual(h.app.diagnostics().targets,{});
        h.cr.readyNative();h.frames();assert.equal(h.app.diagnostics().targets[name].rendering,'unknown');
        h.stop();
    }
}
function testLifecycle() {
    for(const targets of ['map:1088x480 hud:800x480','widget:2240x896 hud:353x203']){
        const h=harness({hud:'on'},targets);
        h.data.compactHud=[{id:'lambda',label:'AFR EQ',text:'14.70',unit:''},null];
        h.step();assert(!h.app.needsLambda());
        h.cr.target('hud','parked','stock');h.step();assert(!h.app.needsLambda());
        h.cr.target('hud','shown','us');h.step();assert(h.app.needsLambda());
        h.cr.emit('target','hud','suspended','stock','priority');h.step();
        assert(!h.app.needsLambda()&&!claims[claims.length-1]);
        h.stop();
    }
    assert.equal(cluster.panoramaFor({driveName:'Sport'}).w,840);
    assert.equal(cluster.panoramaFor({driveName:'Comfort'}).w,1140);
    assert.equal(cluster.panoramaFor({}).w,840);
    for (const layout of layouts.concat(['racepro','twinpro','vector','halo'])) {
        const h=harness({clusterTheme7:'hez_'+layout,hud:'on'},'map:1088x480 panel:1920x720 hud:800x480');
        h.data.playLayout=layout;
        for(let j=0;j<6;j++)h.step();
        const layers=name=>[...h.cr.layers.values()].filter(q=>q.target===name).length;
        assert.equal(layers('panel'),3,layout+' panel');
        h.cr.emit('target','panel','suspended','stock','priority');h.step();
        assert.equal(layers('panel'),0);
        h.cr.emit('target','panel','shown','us','ready');
        for(let j=0;j<5;j++)h.step();
        assert.equal(layers('panel'),3);
        h.data.speed=null; h.step();assert.equal(layers('panel'),0);
        assert(!claims.includes(true),'idle HUD cannot claim the kit slot');
        h.cr.target('hud','shown','us');h.step();assert.strictEqual(claims[claims.length-1],true);
        h.cr.emit('target','hud','suspended','stock','priority'); h.step();
        assert.equal(layers('hud'),0);assert.equal(claims[claims.length-1],false);
        h.data.speed=100;
        h.cr.disconnectNative();h.cr.readyNative();for(let j=0;j<5;j++)h.step();
        assert.equal(layers('panel'),3);
        h.stop();assert(!activeCallbacks.some(t=>t.active));
    }
    const h=harness({clusterWidget:'on',clusterMode:'menu',clusterSize:'panorama'},'widget:2240x896');
    const cycles=Number(process.env.HEZIFIED_RENDER_ENDURANCE)||250;
    for(let i=0;i<cycles;i++){
        h.data.driveName=i%2?'Comfort':'Sport';h.step();
        assert.equal(h.cr.layers.size,1);
        h.cr.disconnectNative(); h.cr.readyNative(); h.step();
        assert.equal(h.cr.layers.size,1,'renderer recovery layer count');
        assert.equal(activeCallbacks.filter(t=>t.active).length,1,'renderer timer accumulation');
        h.prefs.clusterWidget='off';h.step();
        assert(h.cr.closed);
        h.prefs.clusterWidget='on';
    }
    h.stop();
    console.log(cycles+' renderer enable/loss/recovery/release cycles passed');
}
function testPopupsAndSurfaces() {
    for (const widget of ['off', 'on']) for (const hud of ['off', 'on']) {
        const h = harness({ clusterWidget: widget, hud });
        h.data.report = report(); h.step();
        assert.strictEqual(h.cr.alerts().length, 1);
        assert(h.calls.includes(widget === 'on' || hud === 'on'));
        assert(!claims.includes(true),'creating HUD layer is not acknowledgement');
        h.cr.target('hud','shown','us');h.step();
        assert.strictEqual(claims.includes(true), hud === 'on');
        h.stop();
    }
    let h = harness({ clusterTheme7: 'car' }, 'map:1088x480 panel:1920x720 hud:800x480');
    h.data.report = report(); h.step();
    assert.strictEqual(h.cr.alerts()[0].opts.target, 'map'); h.stop();
    h = harness({ popups: true });
    h.data.report = report(); h.data.oil = 135; h.step();
    assert(h.logs.some((x) => x.includes('popup warn:OIL HOT')));
    assert(!h.logs.some((x) => x.includes('popup pull')));
    h.data.oil = 95; h.step(3600); assert(h.logs.some((x) => x.includes('popup pull')));
    h.stop();
    h = harness({ popupStart: true });
    h.step(); h.data.report = report(); h.step(1600);
    assert(h.logs.some((x) => x.includes('popup start')));
    assert(!h.logs.some((x) => x.includes('popup pull')));
    h.step(4100); assert(h.logs.some((x) => x.includes('popup pull'))); h.stop();
}

function picture(name, w, h, draw, expected, forbidden = []) {
    Hold.reset(); const cv = new Canvas(w, h);
    const strings = [], nativeText = cv.text;
    cv.text = function (value, x, y, size, color, opts = {}) {
        const valueText = String(value), measured = cv.textWidth(valueText, size, opts);
        const left = opts.align === 'center' ? x - measured / 2 : opts.align === 'right' ? x - measured : x;
        assert(left >= -1 && left + measured <= w + 1, name + ': clipped text ' + valueText + ' left=' + left + ' width=' + measured);
        assert(y >= Math.min(9, size * .75) && y <= h, name + ': vertical text clipping ' + valueText + ' at ' + y);
        strings.push(valueText);
        return nativeText.call(this, value, x, y, size, color, opts);
    };
    draw(cv);
    expected.forEach((value) => assert(strings.some((text) => text.includes(value)), name + ': missing ' + value));
    forbidden.forEach((value) => assert(!strings.some((text) => text.includes(value)), name + ': unexpectedly contains ' + value));
    if (output) {
        fs.mkdirSync(output, { recursive: true });
        fs.writeFileSync(path.join(output, name + '.png'), cv.png());
    }
    return cv.d;
}
function testDashboards() {
    const G = load('kit/gauges');
    const D = {
        rpm: 5800, red: 7200, speed: 200, gear: 4, boostActual: 1.5, boostTarget: 1.7, oil: 95, coolant: 101,
        iat: 37, egs: 89, lambda: .81, throttle: 81, gLat: .4, gLong: .25, brakeOn: false, awd: '_4WD_STANDARD',
        ethanol: 52,
    };
    const O = {
        G, P: (v) => v == null ? null : v * 14.5, pU: 'psi', pDec: 1,
        T: (v) => v == null ? null : v * 1.8 + 32, tU: '\u00b0F', V: (v) => v,
        vU: 'km/h', red: 7200, max: 8000, boostMax: 37, gearText: (d) => d.gear == null ? null : { letter: 'M', num: String(d.gear) },
        power: 470, peakPower: 520, powerMax: 600, powerU: 'hp', torque: 450, peakTorque: 480, torqueMax: 640, torqueU: 'lb-ft',
        peakBoost: 1.9, peakG: .8, xd: { rear: 70, nm: 204 }, shiftCall: sample.shiftCall, full: false, demo: false,
    };
    // Apply the actual PRO draw transform before the kit masks the native Back column.
    const { Recorder } = load('kit/record');
    const { HMI7 } = load('kit/display');
    for (const pl of [
        {w:1920,h:720,x:0,y:0,scale:1.164,ox:70,oy:57,full:true},
        {w:2880,h:764,x:0,y:76,scale:1.5,ox:240,oy:0,full:true}
    ]) {
        const cv = new Recorder(pl.w,pl.h);
        const rail = pl.y ? 148 : 0, limit = pl.y ? rail * pl.scale : HMI7.left;
        let tx = 0, scale = 1, title = false;
        const xf = cv.xf.bind(cv), text = cv.text.bind(cv);
        cv.place = pl;
        cv.xf = (...args) => { scale = args[0] || 1; tx = args[1] || 0; return xf(...args); };
        cv.text = (value,x,...rest) => {
            if (value === 'TWIN PRO') {
                assert(tx + x * scale >= limit + 8,'PRO header overlaps native navigation');
                title = true;
            }
            return text(value,x,...rest);
        };
        HZ.drawQm(cv,{},D,Object.assign({},O,{playLayout:'twinpro',full:true,left:rail}));
        assert(title,'TWIN PRO header missing');
    }
    for (const playLayout of layouts) {
        const o = Object.assign({}, O, { playLayout, gaugeChoice: 'ethanol' });
        assert(!HZ.rightIsXdrive && !HZ.toggleRight);
        picture('dash-' + playLayout + '-engine', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, o), ['200', 'BOOST', 'AFR', 'ETHANOL 52.0 %', '52', 'SPOT ON', 'EGS OIL', 'KNOCK', 'MISFIRE'], ['G-FORCE']);
        picture('dash-' + playLayout + '-retired', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, {...o,gaugeChoice:'gearbox'}),
            ['200','EGS OIL'], ['SPLIT','FRONT','POWER','G-FORCE','KR AVG']);
        picture('dash-' + playLayout + '-warning', 1600, 520, (cv) => HZ.drawQm(cv, {}, Object.assign({}, D, { oil: 135, rpm: 7500 }), o), ['HOT', 'BOOST'], ['SPOT ON']);
        picture('dash-' + playLayout + '-missing', 1600, 520, (cv) => HZ.drawQm(cv, {}, {}, Object.assign({},o,{power:null,torque:null,peakPower:null,peakTorque:null,peakBoost:null,peakG:null,xd:null,shiftCall:null})), ['--', 'NO DATA'], ['52 %','52.0 %','SPOT ON']);
        picture('dash-' + playLayout + '-invalid-profile', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, Object.assign({}, o, { displayProfile: '__proto__', gaugeChoice: 'constructor', shiftIndicator: 'invalid' })), ['EGS OIL'], ['ETHANOL ', 'ETOH']);
        picture('dash-' + playLayout + '-track-profile', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, Object.assign({}, o, { displayProfile: 'track' })), ['INTAKE', '99'], ['ETHANOL ', 'ETOH']);
    }
}
function testSurfaceExtremes() {
    const theme=load('qm_theme7'),fx={rush:0,psst:false,t:0};
    assert.equal(theme.scale('speed',{mph:false}).label,40);
    assert.equal(theme.scale('speed',{mph:true}).label,20);
    assert.equal(theme.angle('speed',160,{mph:true}),theme.angle('speed',260,{mph:false}));
    const cases=[
        {speed:0,rpm:0,gear:'P',boostActual:-1.1,oil:-30,coolant:-30,egs:-35,iat:-39,throttle:0},
        {speed:257,rpm:8900,gear:'10',boostActual:37,oil:135,coolant:119,egs:129,iat:101,throttle:100,vUnit:'km/h',tUnit:'°C',T:x=>x},
        {speed:null,rpm:null,gear:'',boostActual:null,oil:null,coolant:null,egs:null,iat:null,throttle:null}
    ];
    let n=0;
    for (const playLayout of layouts.concat(['twinpro','racepro','vector','halo'])) for(let i=0;i<cases.length;i++) {
        const s=Object.assign({},sample,cases[i],{playLayout,shiftCall:null});
        const id=playLayout+'-'+i;
        for(const [w,h] of [[600,470],[780,480],[840,480],[1140,480]]) {
            picture('limits-'+id+'-'+w,w,h,cv=>cluster.drawWidget(cv,s,fx),[],['NaN','Infinity']);n++;
        }
        for(const part of ['left','centre','right']) {
            picture('limits-'+id+'-'+part,480,540,cv=>HZ.drawPanel7(cv,s,part),[],['NaN','Infinity']);n++;
        }
        picture('limits-'+id+'-hud',352,203,cv=>cluster.drawHud(cv,s,{shift:true,boost:true,temps:true,logo:true,logoSize:15},false),[],['NaN','Infinity']);n++;
    }
    console.log(n+' additional cluster/HUD numeric boundary and absence frames passed');
}
function testMixtureBounds(){
    const units=load('hz_units'),theme=load('qm_theme7');
    const fx={t:0,rush:0,psst:false};
    let frames=0;
    function verify(name,w,h,paint,reading){
        const cv=new Canvas(w,h), native=cv.text, boxes=[];
        cv.text=function(str,x,y,size,color,opts={}){
            const width=cv.textWidth(String(str),size,opts);
            const left=x-(opts.align==='right'?width:opts.align==='center'?width/2:0);
            boxes.push({text:String(str),left,right:left+width,top:y-.8*size,y});
            return native.apply(this,arguments);
        };
        Hold.reset();paint(cv);frames++;
        const value=boxes.find(q=>q.text===reading);
        assert(value && value.left>=0 && value.right<=w,name+' clipped '+reading);
        for(const b of boxes){
            if(!b.text || b===value || b.top>=value.y || b.y<=value.top)continue;
            assert(value.left>=b.right || value.right<=b.left,name+' overlaps '+b.text);
        }
    }
    for(const unit of ['afr','lambda']){
        units.bind({get:k=>k==='mixtureUnit'?unit:null});
        for(const lambda of [null,1.6]){
            const s={...sample,lambda,mixturePaused:lambda===null,brake:true};
            const reading=lambda===null?'PAUSED':units.ratio(lambda);
            for(const design of ['classic','race','digital']){
                for(const w of [600,780,840,1140]){
                    verify(design+w,w,w===600?470:480,
                        cv=>cluster.drawWidget(cv,{...s,design},fx),reading);
                }
            }
            const g=theme.MODERN.lambda;
            verify('modern',g.w,g.h,cv=>theme.drawMLambda(cv,s),reading);
        }
    }
    units.bind(null);
    console.log(frames+' legacy mixture positions passed clip and overlap checks');
}
function testVisuals() {
    const hud = { shift: true, boost: true, temps: true, logo: true, logoSize: 15 };
    const fx = { rush: 0, psst: false, t: 0 };
    for (const playLayout of layouts) {
        const s = Object.assign({}, sample, { playLayout });
        for (const [w, h] of [[600, 470], [780, 480], [840, 480], [1140, 480]]) {
            picture('id8-' + playLayout + '-' + w, w, h, (cv) => cluster.drawWidget(cv, s, fx), ['123', '4', 'BOOST', 'AFR', 'SPOT ON']);
            picture('id8-no-data-' + playLayout + '-' + w, w, h, (cv) => cluster.drawWidget(cv, { playLayout, design: 'hezified', pUnit: 'psi' }, fx), ['--', 'NO DATA']);
        }
        picture('id7-' + playLayout + '-left', 480, 540, (cv) => HZ.drawPanel7(cv, s, 'left'), ['123', 'INPUT']);
        picture('id7-' + playLayout + '-centre', 480, 540, (cv) => HZ.drawPanel7(cv, s, 'centre'), ['5800', 'AFR', 'SPOT ON']);
        picture('id7-' + playLayout + '-right', 480, 540, (cv) => HZ.drawPanel7(cv, s, 'right'), ['BOOST', 'OIL', 'EGS OIL']);
        picture('hud-' + playLayout, 352, 203, (cv) => cluster.drawHud(cv, s, hud, false), ['123', 'BOOST', 'OIL', 'SPOT ON', 'HEZIFIED']);
        picture('hud-hide-options-' + playLayout, 352, 203, (cv) => cluster.drawHud(cv, s, { shift: false, boost: false, temps: false, logo: false }, false), ['123'], ['BOOST', 'OIL', 'HEZIFIED']);
        const danger = Object.assign({}, s, { oil: 135, rpm: 7300 });
        picture('hud-warning-' + playLayout, 352, 203, (cv) => cluster.drawHud(cv, danger, hud, false), ['123', '7300'], ['SPOT ON']);
        picture('id8-warning-' + playLayout, 600, 470, (cv) => cluster.drawWidget(cv, danger, fx), ['123', '7300'], ['SPOT ON']);
    }
    const paused={...sample,lambda:null,mixturePaused:true};
    for(const playLayout of ['vector','halo']){
        const s={...paused,playLayout,studio:{dashGauge:'lambda'},hudFields:new Set()};
        picture('paused-hud-'+playLayout,352,203,cv=>cluster.drawHud(cv,s,hud,false),['PAUSED']);
        assert(s.hudFields.has('lambda'));
        picture('paused-widget-'+playLayout,600,470,cv=>cluster.drawWidget(cv,s,fx),['PAUSED']);
    }
    for(const [source,label] of [['Accelerator pedal','PEDAL'],['Engine pedal','ABS PED'],['Throttle plate sensor','PLATE']]){
        const s={...paused,freshness:{throttle:{source}}};
        picture('input-'+label.replace(' ','-'),480,540,cv=>HZ.drawPanel7(cv,s,'left'),[label]);
    }
    picture('paused-panel',480,540,cv=>HZ.drawPanel7(cv,paused,'centre'),['PAUSED']);
    picture('paused-widget',600,470,cv=>cluster.drawWidget(cv,paused,fx),['PAUSED']);
    picture('partial-report', 600, 470, (cv) => cluster.drawPopup(cv, { kind: 'pull', r: report() }), ['INSUFFICIENT DATA', 'CHECK DATA COVERAGE', 'SPOT ON'], ['CLEAN PULL']);
}
// The endurance worker has its own clock, module cache and mock wire. The
// normal test command always runs the entire suite below.
const worker=require('worker_threads');
if(!worker.isMainThread && worker.workerData && worker.workerData.offlineRecovery===true){
    module.exports={harness,active:()=>activeCallbacks.filter(t=>t.active).length};
} else try {
    testID8FirstPixels(); testPanelRecovery();
    testRendererGuard(); testMissingRenderer(); testProtocol0911(); testDeliveryEvidence(); testRecoveryBounds(); testSupport(); testObservedTransitions(); testSubscriptionEvidence(); testLifecycle(); testDefault(); testDisabled(); testOwnershipAndRecovery(); testPopupsAndSurfaces(); testDashboards(); testVisuals(); testSurfaceExtremes(); testMixtureBounds();
    console.log('Cluster delivery, ownership, restart, popup priorities and extended display bounds checks passed');
} finally {
    Date.now = original.now;
    global.setInterval = original.setInterval; global.clearInterval = original.clearInterval;
}



