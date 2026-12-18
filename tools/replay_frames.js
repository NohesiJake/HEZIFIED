'use strict';
// Desktop-only renderer. No head-unit main entry point or transport is loaded.
const fs = require('fs');
const path = require('path');
const [stageArg, inputArg, outputArg] = process.argv.slice(2);
if (!stageArg || !inputArg || !outputArg) throw new Error('Usage: replay_frames.js STAGE FRAME_JSON OUTPUT');
const stage = path.resolve(stageArg);
const output = path.resolve(outputArg);
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const { Canvas } = load('kit/canvas');
const { Recorder, play } = load('kit/record');
const G = load('kit/gauges');
const style = load('qm_mstyle');
const fonts = load('qm_fontswap');
const dash = load('qm_dash');
const themes = load('kit/themes');
const hold = load('qm_hold');
style.install(G); style.enable(true);
fonts.install(); fonts.enable(true);
dash.registerTheme(themes);
hold.setOn(false);
const theme = themes.theme('qm_msport');
const layouts = ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo'];
const frames = JSON.parse(fs.readFileSync(inputArg, 'utf8'));
if (!Array.isArray(frames) || !frames.length || frames.length > 600) throw new Error('Unsupported replay frame count');
fs.mkdirSync(output, { recursive: true });
const convert = (n, f) => typeof n === 'number' && Number.isFinite(n) ? f(n) : null;
const peak = (prior, val) => val == null ? prior : prior == null ? val : Math.max(prior, val);
const trace=load('hz_instruments').history();
let peakBoost = null, peakTorque = null, peakPower = null, peakG = null;
for (let index = 0; index < frames.length; index++) {
    const f = frames[index];
    const d = {
        rpm: f.rpm, speed: f.speed_kmh, gear: f.gear, boost: f.boost_bar,
        boostTarget: f.boost_target_bar, oil: f.oil_c, coolant: f.coolant_c, iat: f.iat_c, gearbox: f.gearbox_c,
        lambda: f.lambda, throttle: f.throttle_pct, gLat: f.g_lat, gLong: f.g_long,
        brakeOn: f.brake_on == null ? null : Boolean(f.brake_on),
        ethanol: f.ethanol_pct, hpfp: f.hpfp_bar, lpfp: f.lpfp_bar, timing: f.timing_deg,
    };
    const torque = convert(f.torque_nm, n => n / 1.355817948);
    const power = convert(f.power_kw, n => n / .745699872);
    peakBoost = peak(peakBoost, d.boost);
    peakTorque = peak(peakTorque, torque);
    peakPower = peak(peakPower, power);
    if (d.gLat != null && d.gLong != null) peakG = peak(peakG, Math.hypot(d.gLat, d.gLong));
    const o = {
        G, P: n => convert(n, v => v * 14.5037738), pU: 'psi', pDec: 1,
        T: n => convert(n, v => v * 9 / 5 + 32), tU: '°F', V: n => convert(n, v => v / 1.609344), vU: 'mph',
        red: 7200, max: 8000, boostMax: 37,
        gearText: data => data.gear == null ? null : { letter: '', num: String(data.gear), est: false },
        graph:trace(d,f.time_s*1000,'boost',8,false), peakBoost:d.boost==null?null:peakBoost, torque, torqueU: 'lb-ft', torqueMax: 665, peakTorque:torque==null?null:peakTorque,
        power, powerU: 'hp', powerMax: 600, peakPower:power==null?null:peakPower,
        peakG:d.gLat==null||d.gLong==null?null:peakG, demo: false, full: false, replay: true, xd: null,
    };
    for (const layout of layouts) {
        const rec = new Recorder(1600, 520);
        rec.clear(theme.bg);
        dash.drawQm(rec, theme, d, Object.assign({}, o, { playLayout: layout }));
        G.frame(rec, theme, ['Dash'], 0, [{ text: 'REPLAY' }]);
        dash.drawBrand(rec, theme, 1470, G, true);
        const cv = new Canvas(1600, 520);
        play(rec.words(), cv);
        fs.writeFileSync(path.join(output, layout + '-' + String(index).padStart(4, '0') + '.png'), cv.png());
    }
}
console.log(`Rendered ${frames.length} offline replay frames for ${layouts.length} layouts.`);
