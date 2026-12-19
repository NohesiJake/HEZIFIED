'use strict';
require('../tools/fixture_clock').createFixtureClock();
// Staged software-renderer regression for secondary pages. Every action here
// is a fixture callback; there is no vehicle transport or real file export.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const output = process.argv[3] && path.resolve(process.argv[3]);
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const { Canvas } = load('kit/canvas');
const { Recorder, play } = load('kit/record');
const G = load('kit/gauges'), style = load('qm_mstyle');
style.install(G); style.enable(true);
const fonts = load('qm_fontswap');
fonts.install(); fonts.enable(true);
load('qm_dash').registerTheme(load('kit/themes'));
const t = load('kit/themes').theme('qm_msport');
// Compare the real icon render at identical size and selection state.
function rail(icon) {
    const cv=new Recorder(140,520);
    const choices=[];
    cv.target=(_x,_y,_w,_h,run,key)=>{if(key==='side.0')choices.push(run);};
    let selected=-1;
    load('qm_side').drawSide(cv,G,{items:[{icon}],sel:-1,w:140,top:0,bottom:520,
        glow:false,pick:i=>{selected=i;}});
    assert.equal(choices.length,1);
    choices[0]();assert.equal(selected,0);
    const image=new Canvas(140,520);
    play(cv.words(),image);
    return image.png();
}
assert(!rail('support').equals(rail('settings')));
assert(!rail('support').equals(rail('missing')));
const { drawLogger, CHANNELS, PRESETS } = load('qm_logger');
const { drawTune } = load('qm_tune');
const { drawFaults } = load('qm_faults');
const { drawExhaust } = load('qm_exhaust');
const Quality = load('qm_coverage');
if (output) fs.mkdirSync(output, { recursive: true });

function render(name, fn, wide) {
    const W = wide ? 1660 : 1600, bottom = wide ? 620 : G.BOTTOM, offX = wide ? 220 : 0;
    const cv = new Recorder(W + offX, bottom + 8);
    cv.clear(t.bg);
    const labels=[],text=cv.text;
    cv.text=function(value,...args){labels.push(String(value));return text.call(this,value,...args);};
    fn(cv, { W, bottom, offX });
    if(name==='datalogger'){
        assert(labels.includes('AFR') && labels.includes('14.70') && labels.includes('psi'),labels.join('|'));
        assert.equal(history[history.length-1][3],1);
    }
    if(name==='tune-observations-2')assert(labels.includes('BACK'));
    if(name==='tune-partial-warnings'){
        assert(labels.includes('NEXT'));
        assert(labels.some(label=>label.includes('AFR')) && labels.some(label=>label.includes('11.76') && label.includes('14.26')),labels.join('|'));
        assert(!labels.some(label=>label.includes('°C')));
    }
    cv.targets.forEach((target) => {
        assert(target.w >= 20 && target.h >= 20, name + ': small target ' + target.key);
        assert(target.x >= offX && target.x + target.w <= W + offX + 1, name + ': horizontal bounds ' + target.key);
        assert(target.y >= G.TOP && target.y + target.h <= bottom, name + ': vertical bounds ' + target.key);
    });
    const image = new Canvas(W + offX, bottom + 8);
    play(cv.words(), image);
    const png = image.png();
    assert(png.length > 2000, name + ': empty frame');
    if (output) fs.writeFileSync(path.join(output, name + (wide ? '-wide' : '') + '.png'), png);
    return cv.targets;
}
function target(targets, key) {
    const item = targets.find((x) => x.key === key);
    assert(item, 'Missing ' + key);
    return item;
}

const history = Array.from({ length: 240 }, (_, i) =>
    [Date.now() - (240 - i) * 100, 2500 + 1200 * Math.sin(i / 22), i % 40 === 0 ? null : 0.6 + 0.9 * Math.sin(i / 23), 0.82 + 0.12 * Math.sin(i / 25)]);
let selected = PRESETS.pull.slice(), saved = null, toggled = null, marks = 0, exportCount = 0, starts = 0, stops = 0;
const logger = {
    chPage: 0, rec: null, hist: history, usb: { note: '' }, settings: { get: (k) => k === 'logAuto' ? true : 4000 },
    channels: () => selected, preset: (k) => { selected = PRESETS[k]; },
    preset_on: (k) => selected.join(',') === PRESETS[k].join(','),
    mine_on: () => false, mine: (i) => i === 1 ? saved : null, saveMine: () => { saved = selected.slice(); return 1; },
    loadMine: () => { selected = saved; }, toggle: (k) => { toggled = k; },
    start: () => { starts++; }, stop: () => { stops++; }, mark: () => { marks++; }, elapsed: () => 12345,
    list: () => [{ name: '20261217-160000.csv', size: 1400, at: new Date() }], exportUsb: async () => { exportCount++; },
};
const units=load('hz_units');
history[history.length-1]=[Date.now(),3200,1,1];
const loggerFrame = (cv, lay) => drawLogger(cv, t, logger, G, {...lay,units:{pU:'psi',pDec:1,P:v=>units.convert(v,'pressUnit'),tU:'°F',vU:'mph',tqU:'lb-ft',pwU:'HP'}});
let targets = render('datalogger', loggerFrame);
['log.p.pull', 'log.p.track', 'log.p.temp', 'log.save', 'log.rec', 'log.usb'].forEach((key) => target(targets, key));
target(targets, 'log.save').run();
target(targets, 'log.c.rpm').run(); assert.strictEqual(toggled, 'rpm');
target(targets, 'log.rec').run(); assert.strictEqual(starts, 1);
target(targets, 'log.usb').run(); assert.strictEqual(exportCount, 1);
target(targets, 'log.pg1').run();
targets = render('datalogger-channels-2', loggerFrame, true);
target(targets, 'log.c.ethanol').run(); assert.strictEqual(toggled, 'ethanol');
target(targets, 'log.m.1').run();
logger.rec = { file: 'fixture.csv', auto: true,rows:123,marks:2 };
targets = render('datalogger-recording', loggerFrame);
assert(!targets.some((x) => x.key.startsWith('log.c.')));
target(targets, 'log.mark').run(); assert.strictEqual(marks, 1);
target(targets, 'log.rec').run(); assert.strictEqual(stops, 1);
assert.strictEqual(CHANNELS.length, 21);

const now = Date.now();
const samples = Array.from({ length: 31 }, (_, i) => {
    const d = { rpm: 2500 + i * 100, throttle: 100, boost: 1.3, boostTarget: 1.2, lambda: i > 20 ? 0.97 : 0.8,
        timing: i > 15 ? -8 : 12, iat: 30 + i, hpfp: 200, lpfp: 2.5, oil: 60, loadTarget: 130, loadActual: 85 };
    d.freshness = Object.keys(Quality.INDEX).reduce((m, k) => { m[k] = { status: d[k] == null ? 'UNAVAILABLE' : 'VALID', ageMs: 0 }; return m; }, {});
    d.freshness.hpfp = { status: 'STALE' };
    return Quality.sample(d, now + i * 100);
});
const makePull = (id, S) => ({ report: { id, at: now, gear: 3 }, samples: S });
const tune = { pulls: [makePull(1, samples), makePull(2, samples.map((r) => [r[0], r[1]]))], state: {}, P: (n) => n * 14.5038, pU: 'psi', tU: '°F', oil: 60 };
const tuneFrame = (cv, lay) => drawTune(cv, t, G, tune, lay);
targets = render('tune-partial-warnings', tuneFrame);
target(targets, 'tune.h0'); target(targets, 'tune.h1');
target(targets, 'tune.find.next').run();
targets = render('tune-observations-2', tuneFrame);
target(targets, 'tune.find.prev').run();
target(targets, 'tune.h1').run();
render('tune-insufficient', tuneFrame, true);
tune.pulls = [];
render('tune-waiting', tuneFrame);

let scan = 0, clear = 0;
const F = { last: null, busy: false, count: () => F.last ? F.last.ecus.reduce((n, e) => n + e.dtcs.length, 0) : 0,
    scan: () => { scan++; }, clearAll: () => { clear++; }, msg: '', armed: 0 };
const faultState = {}, faultFrame = (cv, lay) => drawFaults(cv, t, G, F, lay, faultState);
targets = render('faults-waiting', faultFrame); target(targets, 'flt.scan').run(); assert.strictEqual(scan, 1);
assert(!targets.some((x) => x.key === 'flt.clear'));
F.last = { at: now, ecus: [], pcodes: [] };
render('faults-unavailable', faultFrame);
F.last = { at: now, ecus: [{ addr: 0x12, dtcs: [], nrc: null }], pcodes: [] };
render('faults-no-codes', faultFrame);
F.last.ecus[0].dtcs = Array.from({ length: 12 }, (_, i) => ({ code: '12340' + (i % 10), status: i % 2 ? 0x08 : 0x01 }));
targets = render('faults-codes', faultFrame);
target(targets, 'flt.clear').run(); assert.strictEqual(clear, 1);
target(targets, 'flt.pg1').run();
targets = render('faults-codes-page-2', faultFrame, true); target(targets, 'flt.pg-1');
F.phase='error';F.msg='Link busy. Try SCAN again.';
let previous=false;
targets=render('faults-rescan-busy',(cv,lay)=>{
    const text=cv.text;
    cv.text=function(s,...args){if(s==='PREVIOUS SCAN')previous=true;return text.call(this,s,...args);};
    faultFrame(cv,lay);
});
assert(previous,'retained fault results must be identified as previous');
target(targets,'flt.scan');
F.msg='';
F.busy = true; F.phase = 'scanning'; F.started = now; F.replies = 1;
targets = render('faults-busy', faultFrame);
assert(!targets.some((x) => x.key === 'flt.clear' || x.key === 'flt.scan'));

const exhaust = { flap: { angle: 0.5, confirmed: 'UNKNOWN', requested: 'OPEN', selected: 'OPEN', note: { text: 'A simulated control request' } },
    tune: { tuner: 'mhd', map: 2, cooling: null, rpm: 2000, minCoolingRpm: 500 }, armed: false };
const clicks = [];
const actions = { oem: () => clicks.push('auto'), open: () => clicks.push('open'), close: () => clicks.push('close'),
    drive: () => clicks.push('drive'), map: (n) => () => clicks.push('map' + n), cooling: (v) => () => clicks.push(v ? 'on' : 'off') };
const exFrame = (cv, lay) => drawExhaust(cv, 0, exhaust, actions, G, lay);
targets = render('exhaust-disarmed', exFrame);
assert(!targets.some(t=>t.key.startsWith('flap.')));
target(targets,'map.1'); // separate authorization paths
exhaust.armed=true;
exhaust.inactive=true;
assert(!render('exhaust-inactive',exFrame).length);
exhaust.inactive=false;
exhaust.stopped=true;
assert.deepEqual(render('exhaust-stopped',exFrame,true).map(t=>t.key),['flap.OEM']);
exhaust.stopped=false;
targets = render('exhaust-simulated', exFrame);
['flap.OEM', 'flap.OPEN', 'flap.CLOSED', 'flap.DRIVE', 'map.1', 'map.2', 'map.3', 'map.4', 'cool.on', 'cool.off'].forEach((key) => target(targets, key).run());
assert.strictEqual(clicks.length, 10);
exhaust.tune.rpm = 0; exhaust.flap.error = 'real control blocked: simulated long message to show the explanation without obscuring controls';
targets = render('exhaust-disabled-cooling', exFrame, true);
assert(!targets.some((x) => x.key === 'cool.on'));
target(targets, 'cool.off');
console.log('Secondary page renderer and touch targets passed (standard and side-rail layouts, synthetic fixtures only).');
