'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { headUnit } = require('../kit/tools/hu-stub');
const stage = path.resolve(process.argv[2] || 'dist/hezified_play');
const output = path.resolve(process.argv[3] || 'preview/validation');
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const layouts = ['phantom', 'apex', 'velocity', 'stealth', 'circuit'];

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
    const hu = headUnit(stage, { dataDir, fresh: true, sets: { demo: 'on' }, image() {} });
    const ui = { settings: hu.settings, state: { group: 'Quick settings', page: 0 } };
    function renderSettings() {
        const cv = new Recorder(1600, 520);
        cv.clear(t.bg); settingsPage.drawSettings(cv, t, G, ui, { W: 1600, bottom: G.BOTTOM });
        return cv;
    }
    const target = (cv, key) => {
        const found = cv.targets.find((item) => item.key === key);
        assert(found, 'Settings control missing: ' + key);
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
    console.log('five layout choices and persisted selection: passed');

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

    const { CHANNELS } = load('qm_logger');
    assert.strictEqual(CHANNELS.length, 20);
    assert.strictEqual(new Set(CHANNELS.map((c) => c[0])).size, 20);
    console.log('all 20 unique logger channels: passed');

    // Actual entry point, simulated car data and real page navigation handlers.
    const runDir = fs.mkdtempSync(path.join(output, 'app-'));
    let frames = 0, last = null;
    const app = headUnit(stage, { dataDir: runDir, fresh: true, sets: { demo: 'on', speedUnit: 'mph', tempUnit: 'f' },
        image(name, cv) { frames++; last = Buffer.isBuffer(cv) ? cv : cv.png(); } });
    app.start();
    for (let i = 0; i < 80 && !app.handlers.BTN_PAGE; i++) await new Promise((r) => setTimeout(r, 100));
    assert(app.handlers.BTN_PAGE, 'app never registered navigation');
    const wait = () => new Promise((r) => setTimeout(r, 330));
    for (const layout of layouts) {
        app.settings.set('playLayout', layout, 'user');
        await wait();
        const before = frames;
        await app.loopFn();
        assert(frames > before && last && last.length > 2000, 'missing emulator frame: ' + layout);
    }
    app.settings.set('playLayout', 'phantom', 'user');
    for (const name of ['exhaust', 'engine-live', 'thermals', 'fuel-ignition', 'datalogger', 'tune-analyser', 'faults']) {
        await app.handlers.BTN_PAGE({ row: 0 });
        await wait();
        const before = frames;
        await app.loopFn();
        assert(frames > before && last && last.length > 2000, 'missing emulator page: ' + name);
        fs.writeFileSync(path.join(output, name + '.png'), last);
    }
    app.settings.set('demo', 'off', 'user');
    await app.handlers.BTN_PAGE({ row: 0 });
    await wait();
    await app.loopFn();
    assert(last && last.length > 2000);
    fs.writeFileSync(path.join(output, 'dashboard-no-data.png'), last);
    console.log('all five dashboard layouts, seven secondary pages and missing-data screen: passed through emulator');
}

test().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
