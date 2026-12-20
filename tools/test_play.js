'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { headUnit } = require('../kit/tools/hu-stub');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const output = path.resolve(process.argv[3] || 'preview/validation');
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const layouts = ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo'];
// Freeze only this test's wall clock and feed the production subscriptions
// using in-process signal callbacks. There is no vehicle connection.
const clock = require('./fixture_clock').createFixtureClock();
// Pin the signal acquisition clock for the startup frame. Leave elapsed
// performance measurements, sleep, ownership and production sources untouched.
const telemetryModule = load('qm_freshness');
const RuntimeFreshness = telemetryModule.Freshness;
telemetryModule.Freshness = class extends RuntimeFreshness {
    constructor(time=Date.now){super(time);}
};

async function test() {
    fs.mkdirSync(output, { recursive: true });
    const dataDir = fs.mkdtempSync(path.join(output, 'settings-'));
    const { Canvas } = load('kit/canvas');
    const { Recorder, play } = load('kit/record');
    const G = load('kit/gauges');
    const settingsPage = load('qm_settings');
    const style = load('qm_mstyle'); style.install(G); style.enable(true);
    const fonts = load('qm_fontswap'); fonts.install(); fonts.enable(true);
    const dash = load('qm_dash'); dash.registerTheme(load('kit/themes'));
    const t = load('kit/themes').theme('qm_msport');
    const hu = headUnit(stage, { dataDir, fresh: true, image() {} });
    assert(!hu.settings.schema.some(s=>s.key==='demo' || s.key==='vehicleSession'));
    assert.strictEqual(hu.settings.get('hezifiedActive'),true);
    const ui = { settings: hu.settings, state: { group: 'Quick settings', page: 0 }, presentationEdit: () => true };
    function renderSettings() {
        const cv = new Recorder(1600, 520);
        cv.clear(t.bg); settingsPage.drawSettings(cv, t, G, ui, { W: 1600, bottom: G.BOTTOM });
        return cv;
    }
    const target = (cv, key) => {
        const found = cv.targets.find((item) => item.key === key);
        assert(found, 'Settings control missing: ' + key);
        assert([found.x,found.y,found.w,found.h].every(Number.isFinite) && found.w > 0 && found.h > 0,
            'Invalid touch target: ' + key);
        return found;
    };
    function saveScreenshot(cv, name) {
        const image = new Canvas(1600, 520); play(cv.words(), image);
        fs.writeFileSync(path.join(output, name + '.png'), image.png());
    }
    for (const [i, layout] of layouts.entries()) {
        target(renderSettings(), 'set.playLayout').run();
        const selection = renderSettings();
        if (i === 0) saveScreenshot(selection, 'settings-layout-picker');
        target(selection, 'set.v.' + i).run();
        assert.strictEqual(hu.settings.get('playLayout'), layout);
        const reopened = headUnit(stage, { dataDir, fresh: false, image() {} });
        assert.strictEqual(reopened.settings.get('playLayout'), layout, 'layout did not persist across a new Settings instance');
    }
    saveScreenshot(renderSettings(), 'settings-quick');
    ui.state.group = 'Appearance'; ui.state.page = 0;
    target(renderSettings(), 'set.advanced').run();
    assert.strictEqual(hu.settings.get('advanced'),true);
    assert.strictEqual(headUnit(stage,{dataDir,fresh:false,image(){}}).settings.get('advanced'),true);
    target(renderSettings(), 'set.layoutReset').run();
    assert.strictEqual(hu.settings.get('playLayout'), 'phantom');
    assert.strictEqual(hu.settings.get('arm'), 'off');
    saveScreenshot(renderSettings(), 'settings-appearance');
    function appearanceControl(key) {
        ui.state.group='Appearance';ui.state.page=0;ui.state.pick=null;
        for(let i=0;i<12;i++){
            const cv=renderSettings(), match=cv.targets.find(item=>item.key===key);
            if(match)return match;
            const next=cv.targets.find(item=>item.key==='set.next');
            if(!next)break;
            next.run();
        }
        throw Error('Appearance control missing: '+key);
    }
    appearanceControl('set.displayProfile').run();
    saveScreenshot(renderSettings(),'settings-display-profile');
    target(renderSettings(),'set.v.3').run();
    assert.strictEqual(hu.settings.get('displayProfile'),'track');
    assert.strictEqual(hu.settings.get('arm'),'off');
    appearanceControl('set.displayProfile').run();
    target(renderSettings(),'set.v.0').run();
    appearanceControl('set.dashGaugePhantom').run();
    saveScreenshot(renderSettings(),'settings-gauge-picker');
    target(renderSettings(),'set.v.0').run();
    assert.strictEqual(hu.settings.get('dashGaugePhantom'),'oil');
    const blocked=appearanceControl('set.displayProfile');
    ui.presentationEdit=()=>false;blocked.run();
    assert(!ui.state.pick,'Presentation edit must be unavailable while moving');
    ui.presentationEdit=()=>true;
    for (const [n,layout] of layouts.entries()) {
        hu.settings.set('playLayout',layout,'user');
        const suffix=layout.charAt(0).toUpperCase()+layout.slice(1);
        for (const prefix of ['dashAux','dashGauge','dashAccent']){
            const key=prefix+suffix;
            appearanceControl('set.'+key).run();target(renderSettings(),prefix==='dashAccent'?'set.v.1':'set.v.0').run();
            const reopened=headUnit(stage,{dataDir,fresh:false,image(){}});
            assert.strictEqual(reopened.settings.get(key),prefix==='dashAccent'?(layout.endsWith('pro')?'yellow':'phantom'):'oil');
        }
    }
    hu.settings.set('playLayout','racepro','user');
    for(const key of ['proL2','proL3','proL4','proR2','proR3','proR4','proRpm','proRed','proSpeed','proBoost','proNeedle','proFace','proValue','proBar','proAccent','proShift','proBackground','proTheme']){
        const k=key+'Racepro', field=hu.settings.schema.find(f=>f.key===k);
        const choices=field.options.filter(([id])=>load('hz_channel_policy').choice(k,id));
        const before=hu.settings.get(k), index=before===choices[0][0]?1:0;
        const control=appearanceControl('set.'+k);
        ui.presentationEdit=()=>false;control.run();assert(!ui.state.pick);
        ui.presentationEdit=()=>true;control.run();target(renderSettings(),'set.v.'+index).run();
        const reopened=headUnit(stage,{dataDir,fresh:false,image(){}});
        assert.strictEqual(reopened.settings.get(k),choices[index][0],k);
        assert.strictEqual(reopened.settings.get(key+'Twinpro'),hu.settings.schema.find(f=>f.key===key+'Twinpro').default);
    }
    appearanceControl('set.currentReset').run();
    for(const key of ['proFace','proValue','proBar','proAccent','proShift','proBackground','proTheme']){
        const k=key+'Racepro';
        assert.strictEqual(hu.settings.get(k),hu.settings.schema.find(f=>f.key===k).default);
    }
    assert.strictEqual(hu.settings.get('proRpmRacepro'),'9000');
    assert.strictEqual(hu.settings.get('dashAuxRacepro'),'lpfp');
    assert.strictEqual(hu.settings.get('dashAccentTwinpro'),'yellow');
    hu.settings.set('playLayout','trace','user');
    appearanceControl('set.currentReset').run();
    assert.strictEqual(hu.settings.get('dashAuxTrace'),'off');
    assert.strictEqual(hu.settings.get('dashAuxPhantom'),'oil');
    hu.settings.set('playLayout','phantom','user');
    appearanceControl('set.dashAuxPhantom').run(); target(renderSettings(),'set.v.0').run();
    assert.strictEqual(hu.settings.get('dashAuxPhantom'),'oil');
    appearanceControl('set.presentationReset').run();
    assert.strictEqual(hu.settings.get('dashGaugePhantom'),'oil','reset needs confirmation');
    appearanceControl('set.presentationReset').run();
    assert.strictEqual(hu.settings.get('dashAuxPhantom'),'off');
    assert.strictEqual(hu.settings.get('displayProfile'),'custom');
    assert.strictEqual(hu.settings.get('dashGaugePhantom'),'egs');
    assert.strictEqual(hu.settings.get('arm'),'off');
    console.log('twelve layout choices and persisted selection: passed');
    const legacyDir = fs.mkdtempSync(path.join(output, 'legacy-settings-'));
    fs.writeFileSync(path.join(legacyDir, 'settings.json'), JSON.stringify({playLayout:'circuit', appearanceAccent:'blue',
        arm:'off', statsShare:'off', futurePreference:'preserve-me'}));
    const legacy = headUnit(stage, {dataDir:legacyDir, fresh:false, image() {}});
    assert.strictEqual(legacy.settings.get('playLayout'), 'circuit');
    assert.strictEqual(legacy.settings.get('displayProfile'), 'custom');
    assert.strictEqual(legacy.settings.get('futurePreference'), 'preserve-me');
    legacy.settings.set('displayProfile', 'track', 'user');
    const migrated = headUnit(stage, {dataDir:legacyDir, fresh:false, image() {}});
    assert.strictEqual(migrated.settings.get('displayProfile'), 'track');
    assert.strictEqual(migrated.settings.get('arm'), 'off');
    assert.strictEqual(migrated.settings.get('statsShare'), 'off');
    fs.writeFileSync(path.join(legacyDir, 'settings.json'), '{invalid');
    const recovered = headUnit(stage, {dataDir:legacyDir, fresh:false, image() {}});
    assert.strictEqual(recovered.settings.get('playLayout'), 'phantom');
    assert.strictEqual(recovered.settings.get('arm'), 'off');
    console.log('legacy and corrupt settings; profile persistence and safe defaults: passed');

    // Use the exact diagnostic wrapper with a fake transport.
    const { guard, WRITES } = load('qm_guard');
    const requests = [], mock = { send: (...args) => { requests.push(args); return Promise.resolve(); } };
    guard(mock, { warn() {} }, WRITES);
    await mock.send(0x12, 0x22, [0xf1, 0x90]);
    await mock.send(0x12, 0x2f, [0x01, 0x03]);
    for (const [sid, payload] of [[0x27, [1]], [0x34, []], [0x2e, [1, 2]], [0x2f, [1, 4]]]) {
        await assert.rejects(mock.send(0x12, sid, payload));
    }
    assert.strictEqual(requests.length, 2);
    console.log('diagnostic guard: allowed reads/feature command and blocked unauthorized services in mock');

    const { CHANNELS, Logger } = load('qm_logger');
    const original = ['rpm','boost','lambda','iat','oil','coolant','throttle','timing','speed','gear','g','hpfp','lpfp','gearbox','torque','power','brake','ambient','tyreP','tyreT'];
    assert.deepStrictEqual(CHANNELS.slice(0,20).map(c=>c[0]), original);
    assert(CHANNELS.some(c=>c[0]==='ethanol'));
    assert.strictEqual(new Set(CHANNELS.map((c) => c[0])).size, CHANNELS.length);
    console.log('all 20 original logger channels and opt-in ethanol: passed');
    const logDir = fs.mkdtempSync(path.join(output, 'logs-'));
    const usbRoot = path.join(logDir, 'mock-usb'), mount = path.join(logDir, 'mock-stick');
    fs.mkdirSync(usbRoot); fs.mkdirSync(mount);
    fs.writeFileSync(path.join(usbRoot, 'status'), JSON.stringify({ mount, rw: true, label: 'Synthetic test stick' }));
    const logger = new Logger({ dir: logDir, usbRoot, settings: hu.settings, log: { info() {}, warn() {} } });
    hu.settings.set('logChannels', 'rpm,boost,lambda,speed,gear', 'user');
    const now = Date.now(); logger.start(false);
    for (let n = 0; n < 12; n++) {
        if (n === 5) logger.mark();
        const freshness = Object.fromEntries(['rpm','boost','lambda','speed','gear'].map(k=>[k,{status:'VALID',ageMs:0,source:'synthetic'}]));
        logger.feed({ rpm: 1500 + n * 100, boost: .4, lambda: .95, speed: 10 + n, freshness }, { num: '3' }, now + n * 105);
    }
    logger.stop();
    const list = logger.list(); assert.strictEqual(list.length, 1);
    const csv = fs.readFileSync(path.join(logger.dir, list[0].name), 'utf8');
    assert(csv.includes('rpm,lambda,speed_kmh,gear,mark') && !csv.includes('boost_bar') && csv.includes(',M1'));
    await logger.exportUsb();
    assert.strictEqual(fs.readFileSync(path.join(mount, 'HEZIFIED_logs', list[0].name), 'utf8'), csv);
    console.log('recorded 12 synthetic rows, event marking and mock USB export: passed');

    // Actual entry point, empty startup, parked input and real navigation handlers.
    const runDir = fs.mkdtempSync(path.join(output, 'app-'));
    let frames = 0, last = null;
    const app = headUnit(stage, { dataDir: runDir, production: true, fresh: true, sets: { speedUnit: 'mph', tempUnit: 'f' },
        image(name, cv) { frames++; last = Buffer.isBuffer(cv) ? cv : cv.png(); } });
    const inputs = {}, draw = dash.drawQm;
    let latest, connectionAttempts=0;
    const subscriptions = new Set();
    const net = require('net'), connect = net.Socket.prototype.connect;
    net.Socket.prototype.connect = function(){ connectionAttempts++; throw Error('No external transport in UI test'); };
    app.ctx.signals.watch = async (iface,version,handlers) => {
        const subscription = { iface, shutdown(){ subscriptions.delete(subscription); } };
        subscriptions.add(subscription);
        Object.assign(inputs,handlers);
        return subscription;
    };
    dash.drawQm = function(cv,theme,data,...args){
        latest={rpm:data.rpm,speed:data.speed};
        return draw(cv,theme,data,...args);
    };
    const begun = process.hrtime.bigint();
    clock.captureHistory();
    app.start();
    for (let i = 0; i < 80 && !app.handlers.BTN_PAGE; i++) await new Promise((r) => setTimeout(r, 100));
    assert(app.handlers.BTN_PAGE, 'app never registered navigation');
    assert.strictEqual(clock.historyCount(),1,'Unexpected fixture history sampler count');
    const startupMs = Number(process.hrtime.bigint() - begun) / 1e6;
    const wait = () => { clock.advance(330); return new Promise((r) => setTimeout(r, 240)); };
    await app.loopFn();
    if (last) fs.writeFileSync(path.join(output, 'startup-frame.png'), last);
    assert(app.ctx.session.active());
    assert(latest && latest.rpm == null && latest.speed == null, 'Startup invented measurements');
    assert(inputs.statusCarSpeed2 && inputs.statusEngineSpeed2, 'Missing production signal handlers');
    inputs.statusCarSpeed2({speedVehicleCentreOfGravity:0});
    inputs.statusEngineSpeed2({actualValueRPMEngineCrankshaft:2800});
    await app.loopFn();
    assert.deepStrictEqual(latest,{rpm:700,speed:0},'Parked input did not reach the dashboard');
    const cockpit=(app.display.pageTargets||[]).find(t=>t.key==='dash.settings');
    assert(cockpit,'top-tab settings shortcut missing');
    await cockpit.run();
    assert(app.display.pageTargets.some(t=>t.key==='set.playLayout'));
    async function tap(key) {
        const target=app.display.pageTargets.find(t=>t.key===key);
        assert(target,key);await target.run();await app.loopFn();
    }
    await tap('set.playLayout');await tap('set.tryMode');await tap('set.v.7');
    assert.equal(app.settings.get('playLayout'),'phantom');
    await tap('trial.BACK');await tap('set.v.7');await tap('trial.APPLY');
    assert.equal(app.settings.get('playLayout'),'trace');
    await app.ctx.display.onTab(0);
    const timings = [];
    for (const layout of layouts) {
        app.settings.set('playLayout', layout, 'user');
        await wait();
        const before = frames;
        const started = process.hrtime.bigint();
        await app.loopFn();
        timings.push(Number(process.hrtime.bigint() - started) / 1e6);
        assert(frames > before && last && last.length > 2000, 'missing emulator frame: ' + layout);
        assert(!dash.rightIsXdrive && !dash.toggleRight);
        assert(!app.display.onTap,'retired xDrive gesture');
        assert.strictEqual(app.settings.get('playLayout'),layout);
        assert(!app.display.pageTargets.some(t=>/xdrive/i.test(t.key)));
    }
    app.settings.set('playLayout', 'invalid-layout', 'user');
    assert.strictEqual(app.settings.get('playLayout'), 'phantom');
    app.settings.set('playLayout', 'phantom', 'user');
    app.settings.set('displayProfile','not-a-profile','user');
    assert.strictEqual(app.settings.get('displayProfile'),'custom');
    app.settings.set('dashGaugePhantom','not-a-gauge','user');
    assert.strictEqual(app.settings.get('dashGaugePhantom'),'egs');
    for (const name of ['exhaust', 'engine-live', 'thermals', 'fuel-ignition', 'datalogger', 'tune-analyser', 'faults', 'sensors']) {
        await app.handlers.BTN_PAGE({ row: 0 });
        await wait();
        const before = frames;
        await app.loopFn();
        assert(frames > before && last && last.length > 2000, 'missing emulator page: ' + name);
        fs.writeFileSync(path.join(output, name + '.png'), last);
    }
    app.settings.set('flexBlend', true, 'user');
    await app.handlers.BTN_PAGE({ row: 0 }); await wait(); await app.loopFn();
    fs.writeFileSync(path.join(output, 'fuel-mix.png'), last);
    app.settings.set('flexBlend', false, 'user');
    const navStart = process.hrtime.bigint();
    const navFrames = frames;
    for (let n = 0; n < 18; n++) {
        clock.advance(50);
        await app.handlers.BTN_PAGE({row:0});
        await app.loopFn();
    }
    const navigationMs = Number(process.hrtime.bigint() - navStart) / 1e6;
    assert(frames > navFrames, 'Rapid navigation failed to render');
    if (typeof app.display._ccu === 'function') {
        const event = n => ({frontRotaryEncoderOperation:n,frontRotaryEncoderPushButton:0,frontRotaryEncoderDeflection:0});
        app.display._ccu(event(1)); app.display._ccu(event(2));
        assert(app.display.focusKey, 'Controller focus missing after rotary event');
    }
    clock.advance(30000);
    await app.ctx.display.onTab(0);
    await app.loopFn();
    await wait();
    await app.loopFn();
    assert(last && last.length > 2000);
    assert(latest && latest.speed == null && latest.rpm == null, 'Expired signal replaced by a generated measurement');
    fs.writeFileSync(path.join(output, 'dashboard-no-data.png'), last);
    app.shutdown();
    net.Socket.prototype.connect=connect;
    dash.drawQm=draw;
    assert.strictEqual(connectionAttempts,0);
    assert.deepStrictEqual([...subscriptions].map(sub=>sub.iface),[],'Active subscriptions left open at shutdown');
    timings.sort((a,b)=>a-b);
    fs.writeFileSync(path.join(output,'app-performance.json'), JSON.stringify({startupMs,layoutFrameMedianMs:timings[Math.floor(timings.length/2)],
        layoutFrameMaxMs:timings[timings.length-1],rapidPageSwitches:18,navigationMs,rssBytes:process.memoryUsage().rss},null,2));
    console.log('all twelve dashboards, eight secondary pages, optional fuel mix, controller focus, rapid navigation and missing-data screen: passed through emulator');
}

test().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
