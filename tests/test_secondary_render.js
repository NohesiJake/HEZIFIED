'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), os = require('os');
const { headUnit } = require('../kit/tools/hu-stub');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const output = process.argv[3] ? path.resolve(process.argv[3]) : fs.mkdtempSync(path.join(os.tmpdir(), 'hezified-secondary-'));
const clock=require('../tools/fixture_clock').createFixtureClock();
// The 200 ms digit hold must advance with the sample, independent of host
// draw duration. The production module already exposes clock injection.
const hold = require(path.join(stage,'source/javascript/qm_hold'));
Object.assign(hold,hold.create(Date.now));
fs.mkdirSync(output, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(output, 'synthetic-'));
(async () => {
    let bytes, frames = 0;
    const app = headUnit(stage, { dataDir, fresh: true, sets: { demo: 'on', flexBlend: true, tempUnit: 'f', pressUnit: 'kpa' }, image: (_, cv) => { bytes = Buffer.isBuffer(cv) ? cv : cv.png(); frames++; } });
    clock.captureHistory();app.start();
    for (let i = 0; i < 80 && !app.handlers.BTN_PAGE; i++) await new Promise(r => setTimeout(r, 100));
    assert(app.handlers.BTN_PAGE);
    assert.strictEqual(clock.historyCount(),1);
    async function save(name) {
        clock.advance(350);
        const f = frames; await app.loopFn();
        assert(frames > f && bytes && bytes.length > 3000, 'Frame missing ' + name);
        fs.writeFileSync(path.join(output, name + '.png'), bytes);
    }
    async function page(index, name) { await app.ctx.display.onTab(index); await save(name); }
    // Prime the turbo animation at a fixed time before the recorded step.
    await app.ctx.display.onTab(2);
    await app.loopFn();
    await save('engine-live');
    const port = (app.display.pageTargets || []).find(t => t.key === 'live.tab.port');
    if (port) port.run();
    else throw new Error('Port tab target not reachable');
    await save('port-simulated');
    app.settings.set('demo', 'off'); app.settings.set('portInjection', 'fitted');
    await save('port-unsupported');
    app.settings.set('demo', 'on');
    await page(3, 'thermals'); await page(4, 'fuel-ignition');
    app.settings.set('demo', 'off'); app.settings.set('showLpfp', 'on'); app.settings.set('showHpfp', 'on'); app.settings.set('showIat', 'on'); app.settings.set('showTiming', 'on'); app.settings.set('showBoostCtl', 'on'); app.settings.set('showLoad', 'on'); app.settings.set('showMisfire', 'on');
    await save('fuel-no-data');
    await page(8, 'sensor-availability');
    const next = (app.display.pageTargets || []).find(t => t.key === 'sensors.next'); assert(next, 'Sensor next target missing'); await next.run(); await save('sensors-page-two');
    await page(9, 'fuel-mix');
    const increment = (app.display.pageTargets || []).find(t => t.key === 'mix-target+'); assert(increment, 'Fuel mix target control missing');
    const old = app.settings.get('mixTarget'); await increment.run(); assert(app.settings.get('mixTarget') > old); await save('fuel-mix-updated');
    // Synthetic wide-layout calls use the same staged production draw functions and logical target offsets.
    const load = name => require(path.join(stage, 'source', 'javascript', name));
    const { Recorder, play } = load('kit/record'), { Canvas } = load('kit/canvas'), G = load('kit/gauges'), live = load('qm_live'), sensors = load('qm_sensors'), Secondary = load('qm_secondary');
    const theme = app.ctx.theme(), layout = { W: 1760, bottom: 620, offX: 132 }, sample = { rpm: 3600, boost: 2.2, boostTarget: 2.4, lpfp: 5.5, hpfp: 350, iat: -20, oil: 122, lambda: 0.88, ambient: -25, throttle: 95, freshness: {} };
    const o = { P: n => n == null ? null : n * 100, T: n => n == null ? null : n * 1.8 + 32, V: n => n, pU: 'kPa', pDec: 0, tU: '°F', vU: 'km/h', demo: true, portFitted: true, baro: 101.3, render() {} };
    for (const page of ['turbo', 'port', 'sensors']) {
        const rec = new Recorder(1892, 640); rec.clear(theme.bg);
        if (page === 'sensors') sensors.draw(rec, theme, G, sample, { page: 0 }, layout, o);
        else live.drawLive(rec, 13, sample, { tab: page }, G, layout, o);
        assert(rec.targets.length > 0); assert(rec.targets.every(t => t.x >= 0 && t.y >= 0 && t.x + t.w <= 1892 && t.y + t.h <= 640), 'Secondary wide-layout target outside bounds');
        const cv = new Canvas(1892, 640); play(rec.words(), cv); fs.writeFileSync(path.join(output, 'wide-' + page + '.png'), cv.png());
    }
    const segments = []; Secondary.trace({ polyline: points => segments.push(points) }, [0, 1, null, 3, 4], '#ffffff', 0, 0, 100, 50);
    assert.deepEqual(segments.map(s => s.length), [2, 2], 'History gaps must stay disconnected');
    console.log('Secondary renderer page navigation, Port states, Sensors paging and fuel mix control passed. PNGs: ' + output);
})().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
