'use strict';
// Identical, deterministic simulated vehicle values for all five layouts.
const fs = require('fs');
const path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified_play');
const output = path.resolve(process.argv[3] || 'preview/layouts');
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const { Canvas } = load('kit/canvas');
const { Recorder, play } = load('kit/record');
const G = load('kit/gauges');
const style = load('qm_mstyle');
style.install(G); style.enable(true);
const fonts = load('qm_fontswap');
fonts.install(); fonts.enable(true);
const dash = load('qm_dash');
dash.registerTheme(load('kit/themes'));
const theme = load('kit/themes').theme('qm_msport');
const d = {
    rpm: 6120, speed: 138 / .621371, gear: 4, gearMode: 'S', boost: 22.8 / 14.5038,
    boostTarget: 24.2 / 14.5038, oil: 99, coolant: 92, iat: 32, gearbox: 75,
    lambda: .82, throttle: 89, gLat: .27, gLong: .31, brakeOn: false, awd: '_4WD_ALTERNATIV',
};
const o = {
    G, P: (n) => n == null ? null : n * 14.5038, pU: 'psi', pDec: 1,
    T: (n) => n == null ? null : n * 9 / 5 + 32, tU: '°F', V: (n) => n == null ? null : n * .621371,
    vU: 'mph', red: 7200, max: 8000, boostMax: 37, gearText: (d) => d.gear ? { letter: d.gearMode, num: String(d.gear), est: false } : null,
    peakBoost: 25.1 / 14.5038, xd: { rear: 70, nm: 204 }, demo: true,
    torque: 487, torqueU: 'lb-ft', torqueMax: 665, peakTorque: 514,
    power: 493, powerU: 'hp', powerMax: 600, peakPower: 520,
    peakG: .79, full: false,
};
const layouts = ['phantom', 'apex', 'velocity', 'stealth', 'circuit'];
const tabs = ['Dash', 'Exhaust & Tune', 'Live view', 'Thermals', 'Fuel & ignition', 'Datalogger', 'Tune Analyser', 'Fault codes'];
fs.mkdirSync(output, { recursive: true });
const sheet = new Canvas(3240, 1660);
sheet.clear('#080d16');
layouts.forEach((layout, i) => {
    const rec = new Recorder(1600, 520);
    rec.clear(theme.bg);
    dash.drawQm(rec, theme, d, Object.assign({}, o, { playLayout: layout }));
    G.frame(rec, theme, tabs, 0, [{ text: 'DEMO' }]);
    dash.drawBrand(rec, theme, 1470, G, true);
    const cv = new Canvas(1600, 520);
    play(rec.words(), cv);
    fs.writeFileSync(path.join(output, layout + '.png'), cv.png());
    sheet.blit(cv, 10 + (i % 2) * 1620, 15 + Math.floor(i / 2) * 550);
});
fs.writeFileSync(path.join(output, 'compare.png'), sheet.png());
