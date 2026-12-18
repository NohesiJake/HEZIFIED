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
let holder = null, ack = true, uploads = true, activeCallbacks = [];
const claims = [];

class MockRenderer extends EventEmitter {
    constructor(id) {
        super();
        assert.strictEqual(id, 'hezified');
        this.targets = mockTarget; this.backend = 'mock';
        this.frames = []; this.layers = new Map(); this.created = [];
        this.closed = false; this.next = 1;
        instances.push(this);
    }
    connect() {
        this.emit('ready');
        if (holder) this.emit('target', 'popup', 'suspended', holder, 'factory priority');
    }
    image(opts) {
        const ref = this.next++;
        this.layers.set(ref, opts); this.created.push({ ref, opts });
        return ref;
    }
    pixels(ref) {
        assert(this.layers.has(ref));
        if (!uploads) return false;
        this.frames.push(ref);
        if (ack) this.emit('layer', ref, 'shown');
        return true;
    }
    set(ref, options) { assert(this.layers.has(ref), 'set on missing ref'); }
    drop(ref) { this.layers.delete(ref); }
    close() { this.closed = true; this.layers.clear(); }
    disconnectNative() { this.emit('disconnected'); }
    readyNative() { this.emit('ready'); }
    alerts() { return this.created.filter(({ opts }) => opts.klass === 'alert'); }
}

const replace = (name, exports) => {
    const filename = require.resolve(modulePath(name));
    require.cache[filename] = { id: filename, filename, loaded: true, exports };
};
replace('cluster_render_client', { ClusterRender: MockRenderer });
replace('kit/hud_claim', { HudClaim: class {
    constructor(id) { assert.strictEqual(id, 'hezified'); this.held = false; }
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
    boost: 22.3, peak: 27, boostTarget: 23.1, boostMax: 37, pUnit: 'psi',
    oil: 95, coolant: 101, gearbox: 89, iat: 37, T: (v) => v == null ? null : v * 1.8 + 32, tUnit: '\u00b0F',
    lambda: .81, throttle: 81, demo: false, shiftCall: { word: 'SPOT ON', tone: 'green', rpm: 6850, from: 3, to: 4 },
};
const report = (delta = 0) => ({
    id: time + delta, at: time + delta - 3000, endedAt: time + delta, secs: 3,
    gear: 3, rpm0: 2500, rpm1: 5500, grade: null, score: null, coverage: { label: 'INSUFFICIENT DATA', status: 'insufficient' },
    notes: [], timingBest: false, best: false, shift: sample.shiftCall,
});
function harness(config = {}, target = null) {
    instances = []; claims.length = 0; activeCallbacks = []; holder = null; ack = true; uploads = true;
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
    for (const state of [{ demo: true }, { stopped: true }]) {
        const h = harness();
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
    h.cr.emit('target', 'popup', 'shown', '', 'free');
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
function testObservedTransitions() {
    const h=harness({clusterWidget:'on',clusterMode:'menu',hud:'on'});
    const events=[],displays=[];
    h.ctx.debug={event:code=>events.push(code),display:which=>displays.push(which)};
    for(let i=0;i<5;i++)h.step();
    h.cr.emit('target','hud','shown','hezified','ready');h.step();
    h.cr.emit('target','hud','suspended','other','private text');h.step();
    h.cr.emit('target','hud','shown','hezified','ready');h.step();
    h.cr.disconnectNative();h.cr.readyNative();
    for(let i=0;i<4;i++)h.step();
    h.stop();
    for(const k of ['connect','connected','hudInit','hudAcquired','hudReleased','hudRestored','disconnect','recovery','clusterClosed'])
        assert(events.includes(k),k+' absent from '+events.join(','));
    assert(!events.join('').includes('private'));
    assert(displays.length>0);
}
function testLifecycle() {
    assert.equal(cluster.panoramaFor({driveName:'Sport'}).w,840);
    assert.equal(cluster.panoramaFor({driveName:'Comfort'}).w,1140);
    assert.equal(cluster.panoramaFor({}).w,840);
    for (const layout of layouts.concat(['racepro','twinpro'])) {
        const h=harness({clusterTheme7:'hez_'+layout,hud:'on'},'map:1088x480 panel:1920x720 hud:800x480');
        h.data.playLayout=layout;
        for(let j=0;j<6;j++)h.step();
        const layers=name=>[...h.cr.layers.values()].filter(q=>q.target===name).length;
        assert.equal(layers('panel'),3,layout+' panel');
        h.cr.emit('target','panel','suspended','factory','priority');h.step();
        assert.equal(layers('panel'),0);
        h.cr.emit('target','panel','shown','hezified','ready');
        for(let j=0;j<5;j++)h.step();
        assert.equal(layers('panel'),3);
        h.data.speed=null; h.step();assert.equal(layers('panel'),0);
        h.cr.emit('target','hud','suspended','factory','priority'); h.step();
        assert.equal(layers('hud'),0);assert.equal(claims[claims.length-1],false);
        h.data.speed=100;
        h.cr.disconnectNative();h.cr.readyNative();for(let j=0;j<5;j++)h.step();
        assert.equal(layers('panel'),3);
        h.stop();assert(!activeCallbacks.some(t=>t.active));
    }
    const h=harness({clusterWidget:'on',clusterMode:'menu',clusterSize:'panorama'},'widget:2240x896');
    const cycles=Number(process.env.HEZIFIED_RENDER_ENDURANCE)||20;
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
        rpm: 5800, red: 7200, speed: 200, gear: 4, boost: 1.5, boostTarget: 1.7, oil: 95, coolant: 101,
        iat: 37, gearbox: 89, lambda: .81, throttle: 81, gLat: .4, gLong: .25, brakeOn: false, awd: '_4WD_STANDARD',
        ethanol: 52, freshness: { ethanol: { status: 'VALID' } },
    };
    const O = {
        G, P: (v) => v == null ? null : v * 14.5, pU: 'psi', pDec: 1,
        T: (v) => v == null ? null : v * 1.8 + 32, tU: '\u00b0F', V: (v) => v,
        vU: 'km/h', red: 7200, max: 8000, boostMax: 37, gearText: (d) => d.gear == null ? null : { letter: 'M', num: String(d.gear) },
        power: 470, peakPower: 520, powerMax: 600, powerU: 'hp', torque: 450, peakTorque: 480, torqueMax: 640, torqueU: 'lb-ft',
        peakBoost: 1.9, peakG: .8, xd: { rear: 70, nm: 204 }, shiftCall: sample.shiftCall, full: false, demo: false,
    };
    for (const playLayout of layouts) {
        const o = Object.assign({}, O, { playLayout, gaugeChoice: 'ethanol' });
        if (HZ.rightIsXdrive()) HZ.toggleRight();
        picture('dash-' + playLayout + '-g', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, o), ['200', 'BOOST', 'LAMBDA', 'ETOH', '52', 'SPOT ON', 'G-FORCE']);
        HZ.toggleRight();
        picture('dash-' + playLayout + '-xdrive', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, o), ['200', 'SPLIT', 'FRONT']);
        HZ.toggleRight();
        picture('dash-' + playLayout + '-warning', 1600, 520, (cv) => HZ.drawQm(cv, {}, Object.assign({}, D, { oil: 135, rpm: 7500 }), o), ['HOT', 'BOOST'], ['SPOT ON']);
        picture('dash-' + playLayout + '-missing', 1600, 520, (cv) => HZ.drawQm(cv, {}, {}, Object.assign({},o,{power:null,torque:null,peakPower:null,peakTorque:null,peakBoost:null,peakG:null,xd:null,shiftCall:null})), ['--', 'NO DATA'], ['52 %','52.0 %','SPOT ON']);
        picture('dash-' + playLayout + '-invalid-profile', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, Object.assign({}, o, { displayProfile: '__proto__', gaugeChoice: 'constructor', shiftIndicator: 'invalid' })), ['GEARBOX'], ['ETOH']);
        picture('dash-' + playLayout + '-track-profile', 1600, 520, (cv) => HZ.drawQm(cv, {}, D, Object.assign({}, o, { displayProfile: 'track' })), ['INTAKE', '99'], ['ETOH']);
    }
}
function testVisuals() {
    const hud = { shift: true, boost: true, temps: true, logo: true, logoSize: 15 };
    const fx = { rush: 0, psst: false, t: 0 };
    for (const playLayout of layouts) {
        const s = Object.assign({}, sample, { playLayout });
        for (const [w, h] of [[600, 470], [780, 480], [840, 480], [1140, 480]]) {
            picture('id8-' + playLayout + '-' + w, w, h, (cv) => cluster.drawWidget(cv, s, fx), ['123', '4', 'BOOST', 'LAMBDA', 'SPOT ON']);
            picture('id8-no-data-' + playLayout + '-' + w, w, h, (cv) => cluster.drawWidget(cv, { playLayout, design: 'hezified', pUnit: 'psi' }, fx), ['--', 'NO DATA']);
        }
        picture('id7-' + playLayout + '-left', 480, 540, (cv) => HZ.drawPanel7(cv, s, 'left'), ['123', 'THROTTLE']);
        picture('id7-' + playLayout + '-centre', 480, 540, (cv) => HZ.drawPanel7(cv, s, 'centre'), ['5800', 'LAMBDA', 'SPOT ON']);
        picture('id7-' + playLayout + '-right', 480, 540, (cv) => HZ.drawPanel7(cv, s, 'right'), ['BOOST', 'OIL', 'GEARBOX']);
        picture('hud-' + playLayout, 352, 203, (cv) => cluster.drawHud(cv, s, hud, false), ['123', 'BOOST', 'OIL', 'SPOT ON', 'HEZIFIED']);
        picture('hud-hide-options-' + playLayout, 352, 203, (cv) => cluster.drawHud(cv, s, { shift: false, boost: false, temps: false, logo: false }, false), ['123'], ['BOOST', 'OIL', 'HEZIFIED']);
        const danger = Object.assign({}, s, { oil: 135, rpm: 7300 });
        picture('hud-warning-' + playLayout, 352, 203, (cv) => cluster.drawHud(cv, danger, hud, false), ['123', '7300'], ['SPOT ON']);
        picture('id8-warning-' + playLayout, 600, 470, (cv) => cluster.drawWidget(cv, danger, fx), ['123', '7300'], ['SPOT ON']);
    }
    picture('partial-report', 600, 470, (cv) => cluster.drawPopup(cv, { kind: 'pull', r: report() }), ['INSUFFICIENT DATA', 'CHECK DATA COVERAGE', 'SPOT ON'], ['CLEAN PULL']);
}
try {
    testObservedTransitions(); testLifecycle(); testDefault(); testDisabled(); testOwnershipAndRecovery(); testPopupsAndSurfaces(); testDashboards(); testVisuals();
    console.log('Cluster delivery, ownership, restart, popup priorities and extended display bounds checks passed');
} finally {
    Date.now = original.now;
    global.setInterval = original.setInterval; global.clearInterval = original.clearInterval;
}



