'use strict';
const Units=require('./hz_units');

/**
 * HEZIFIED for iDrive 7 and 8, based on Queensland Motorsport and M Vitals
 * from the MGU App Kit (cauliflowermossgrape/idrive7-apps, MIT).
 *
 * The dashboard includes an optional xDrive card. Sensors lists passive
 * tyre readings and their targets. Its tyre card uses the same snapshot.
 * Thermals, Fuel & ignition and Live view use the shared signal paths.
 *
 * Signals come straight from the car over SOME/IP (see app.json "signals").
 * Readings are accepted only from the live transport.
 */
// first: a throw in any timer (QM's or the kit's) is logged and QM goes on, never ended by it (qm_safe.js)
const QMSafe = require('./qm_safe');
QMSafe.install();
const Support = require('./hz_support');
const Cost = require('./hz_cost');
const Measurements = require('./hz_measurements');
const ClusterDiag = require('./hz_cluster_diag');
let sessionDebug = null;
try {
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const QMSave = require('./qm_save');      // files kept whole through a power cut
const QM = require('./qm_dash');
const Telemetry = require('./hz_telemetry');
const Hold = require('./qm_hold');
const Instruments = require('./hz_instruments');
const Pro = require('./hz_pro');
const Timers = require('./hz_timers');
const Schedule = require('./hz_schedule');
const { FAST_SAMPLE_MS, driverPedal } = require('./qm_coverage');
const Powertrain = require('./hz_powertrain');
const Pressure = require('./hz_pressure');
const DmeChannels = require('./hz_dme_channels');
const { Freshness, readReportedEthanol, failureStatus, coherent } = require('./qm_freshness');
const Sensors = require('./qm_sensors');
const Observations = require('./hz_observations');
const Secondary = require('./qm_secondary');
const QMCluster = require('./qm_cluster');
const QMStrip = require('./qm_strip');
const QMXmas = require('./qm_xmas');
const QMCabin = require('./qm_cabin');
let cabin = null;
let xmasAt = 0, clusterOut = null;
// the egg's wallpaper (qm_xmas_mesh.js: ~350,000 colour-blended triangles) in 12 strips, a layer each (~1 MB to
// send each). Recorded and sent ahead, one strip a frame from 45 s after the start (xmasWarm), so the egg waits for nothing.
const XSTRIPS = 12;
let xmasSt = null, xmasStKey = '', xmasWarm = 0, xmasWarmOn = false;
/** the strips for a page w x h shown at the renderer's scale p */
function xmasPlan(w, h, p) {
    const key = w + 'x' + h + '@' + p;
    if (xmasStKey !== key) { xmasStKey = key; xmasSt = QMXmas.wallStrips(Math.round(w * p), Math.round(h * p), XSTRIPS); xmasWarm = 0; }
    return xmasSt;
}
/** strip i's layer (in the page's units: the renderer renders it at p itself), recorded once (asked for each time:
 * the layer cache gives it back, or makes it again if it was ever let go) */
function xmasStrip(i, p) {
    if (!xmasSt) return null;
    const st = xmasSt;
    return G.layer('qm.xmas.wall.' + xmasStKey + '.' + i, Math.ceil((st.d[i + 1] - st.d[i]) / p) + 1, Math.ceil(st.dh / p) + 1, (c) => QMXmas.drawWallStrip(c, st, i, p)) || null;
}
let tuneBusy = () => false;
let stopAllOn = false;
let wheelView = null;             // (the steering-wheel shortcut's state for Settings: qm_wheel.js)
let driveNow = null;              // (the driving mode the car reports: the big cluster widget follows the cluster's layout by it)            // (Stop all pressed in any app of the kit: QM sends nothing to the car meanwhile)      // (set once the tune control exists: the fuel poll holds off while it sends)
const QMAmbient = require('./qm_ambient');
const QMEx = require('./qm_exhaust');
const QMLive = require('./qm_live');
const QMSide = require('./qm_side');
const QMGlass = require('./qm_mglass');      // M Sport glass panels / page frame
const QMMotion = require('./qm_motion');    // page transitions, fades, press pulses, the welcome sweep
const QMLog = require('./qm_logger');
const QMSet = require('./qm_settings');
const QMPull = require('./qm_pull');
const QMTune = require('./qm_tune');
const QMFaults = require('./qm_faults');
const QMLights = require('./qm_lights');
const QMMusic = require('./qm_music');
const QMGuard = require('./qm_guard');
// exhaust flap and MHD tune: the MGU App Kit's Live Adjustments (MIT), unchanged: controller / adapters / auto / tune
const { Controller: FlapController, REFRESH_KEYS: FLAP_KEYS } = require('./hz_flap');
const { TuneControl } = require('./tune');
const { AutoFlap } = require('./auto');
QM.registerTheme(require('./kit/themes'));
require('./qm_fontswap').install();      // QM's type in the M-cluster style (Michroma + Inter), this app only
const { Program } = require('./program');
const { withAlpha } = require('./kit/canvas');
const G = require('./kit/gauges');
const QMStyle = require('./qm_mstyle');
QMStyle.install(G);                       // the M Sport look (Style setting): colours swapped as drawn
const QMFont = require('./qm_fontswap');
const { t: translate } = require('./kit/i18n');
const Activity = require('./hz_activity');
const Engine = require('./kit/engine');
const { GearGuess, selectionOf } = require('./kit/car');
const { Diag } = require('./kit/diag');
const QMShare = require('./qm_share');
QMShare.install(Diag, null, null);      // (every Diag request watched for an OBD tool sharing the engine unit: qm_share.js)
const { DidReader } = require('./kit/dids');
const TwinDme = require('./kit/twin_dme');

const W = 1600, H = 520;
/*
 * iDrive 8: BMW's change notifications often don't fire on the MGU, so the getters are also read on a timer
 * (as the car-tested iDrive 8 apps do). A notification that does arrive is used at once as before.
 */
const POLL_MS = { CDS: 150, Vehicle2: 250, CDS2: 250, FES: 250, AcceleratorPedal: 150, VehicleStabilizationManagement: 200, TPMS: 10000 };
const PAGES = ['qm', 'exhaust', 'live', 'thermal', 'fuel', 'logger', 'tune', 'faults', 'sensors'];
const { blend } = require('./blend');
const FUEL = ['iat', 'hpfp', 'lpfp', 'timing', 'boostCtl', 'load'];   // engine unit values read fast on the Fuel & ignition page
/** Target-vs-actual pairs on the Fuel & ignition page: read together, [target, actual] keys of config.dme. */
const PAIR = { boostCtl: ['boostTarget', 'boostActual'], load: ['loadTarget', 'loadActual'] };
const HIST_SEC = 300;
/*
 * Plausible ranges (deg C / bar). A value outside is the car's "no data" marker or a field this
 * car fills differently (a tyre at 255 deg C, a pressure of 0): shown as no data, never drawn.
 */
const TYRE_T = [-40, 150], TYRE_P = [0.5, 6], TYRE_PT = [1, 6];
const RANGE = {
    rpm: [0, 12000], coolant: [-40, 160], oil: [-40, 170], gearbox: [-40, 160], egs: [-40, 160], ambient: [-50, 60], timing: [-64, 64],
    lambda: [0.5, 1.6], throttle: [0, 100], ethanol: [0, 100], lpfp: [0.5, 15],
    boostFes: [-1, 4], boostDme: [-1, 4], boost2: [-1, 4], boostTarget: [-1, 4], boostActual: [-1, 4], loadTarget: [0, 250], loadActual: [0, 250], tFL: TYRE_T, tFR: TYRE_T, tRL: TYRE_T, tRR: TYRE_T,
    pFL: TYRE_P, pFR: TYRE_P, pRL: TYRE_P, pRR: TYRE_P, ptFL: TYRE_PT, ptFR: TYRE_PT, ptRL: TYRE_PT, ptRR: TYRE_PT,
};
/*
 * Fields some cars never fill sit at one number (gearbox oil at 0 deg C): they only count once
 * they have changed by this much. Once seen working the car is remembered (seen.json), so the
 * next start shows them straight away.
 */
// (tyre temperatures are not doubtful any more: with the right scaling a car's "no data" is 65535)
/** boostMax setting -> the boost dial's top in bar, in psi and in kPa */
const BOOST_MAX = Units.BOOST_MAX;
/**
 * Pressure units (values arrive in bar): [factor from bar, label, decimals for boost / LPFP / tyres].
 * kPa reads in whole numbers like psi (1 bar = 100 kPa = 14.5038 psi).
 */
const PRESS = { bar: [1, 'bar', 2, 1, 1], psi: [Units.PSI, 'psi', 1, 0, 0], kpa: [100, 'kPa', 0, 0, 0] };
// (the EGS reading is a real gearbox unit value, with its own plausible range in config.dme: not held back until it moves,
// which a gearbox idling in P can take a long time to do)
const MOVE = { gearbox: 1, boostFes: 0.03, boostDme: 0.03 };
/** Remembered per car: which groups sent real data (the "Auto" setting shows only those). */
const GROUP = { gearbox: 'gearbox', boostFes: 'boost', boostDme: 'boost', tFL: 'tyreTemp', tFR: 'tyreTemp', tRL: 'tyreTemp', tRR: 'tyreTemp',
    pFL: 'tyres', pFR: 'tyres', pRL: 'tyres', pRR: 'tyres', iat: 'iat', hpfp: 'hpfp', lpfp: 'lpfp', timing: 'timing', egs: 'egs',
    boostTarget: 'boostCtl', boostActual: 'boostCtl', loadTarget: 'load', loadActual: 'load' };
/**
 * "Auto / Show / Hide" setting of each group. Auto: shown once the car / engine unit has sent real
 * data for it (remembered), so values a car doesn't have never take space.
 */
const SHOW = { boost: 'showBoost', gearbox: 'showGearbox', tyres: 'showTyres', tyreTemp: 'showTyreTemp',
    iat: 'showIat', hpfp: 'showHpfp', lpfp: 'showLpfp', timing: 'showTiming', misfire: 'showMisfire', egs: 'showEgs',
    boostCtl: 'showBoostCtl', load: 'showLoad' };
// gearbox enum: names or wire numbers (G1 = 3 ... G10 = 12, R = 1, N_OR_P = 2), as in kit/car.js
const GEARS = { G1: 1, G2: 2, G3: 3, G4: 4, G5: 5, G6: 6, G7: 7, G8: 8, G9: 9, G10: 10, R: -1, N_OR_P: 0 };
const gearOf = (x) => (typeof x === 'number' ? (x >= 3 && x <= 12 ? x - 2 : x === 1 ? -1 : x === 2 ? 0 : undefined) : GEARS[x]);
// selector position (statusActualStageDrive), names or wire numbers (P = 1, R = 2, N = 3, D = 4), as in kit/car.js
const STAGES = { P: 'P', R: 'R', N: 'N', D: 'D', 1: 'P', 2: 'R', 3: 'N', 4: 'D' };
// MDrive.dataDisplayGearbox: the programme the cluster shows next to the gear (names or wire numbers)
const PROGRAMS = { S_MINUS_PROGRAMM: 'S', M_MINUS_PROGRAMM: 'M', 1: 'S', 2: 'M' };

/**
 * Selector programme (D / S / M / P / R / N) from the gearbox status. Field names differ
 * between cars, so look at every selector-like field: enum names or on/off flags.
 */
function modeOf(o) {
    for (const k of Object.keys(o || {})) {
        if (k === 'statusActualGearDrive' || /StageDrive/.test(k) || !/select|lever|position|program|mode|range|manual|sport|tip/i.test(k)) continue;
        const v = o[k];
        if (v === true || v === 1) { if (/manual|tip/i.test(k)) return 'M'; if (/sport/i.test(k)) return 'S'; continue; }
        const x = String(v).toUpperCase();
        if (/NOT|INACTIVE|INVALID|SIGNAL|UNKNOWN|OFF|NO_/.test(x)) continue;
        if (/MANU|TIPP|^M$|^M_|_M$|^M\d/.test(x)) return 'M';
        if (/SPORT|^S$|_S$|^DS$/.test(x)) return 'S';
        if (/PARK|^P$/.test(x)) return 'P';
        if (/REVERSE|^R$/.test(x)) return 'R';
        if (/NEUTRAL|^N$/.test(x)) return 'N';
        if (/DRIVE|^D$|^D_|_D$/.test(x)) return 'D';
    }
    return null;
}

const starting = mgu.run({
    async start(ctx) {
        const debug = Support.attach(ctx);
        ctx.debug = sessionDebug = debug;
        try { return await startApplication(ctx,debug); }
        catch(e) { debug.event('startupFailed',e); throw e; }
    }
});
if (starting && typeof starting.catch==='function') starting.catch(e=>{
    if(sessionDebug)sessionDebug.event('startupFailed',e);
    else Support.earlyFailure(e,'startupFailed');
    throw e; // preserve native rejection handling
});
async function startApplication(ctx,debug) {
        const { ui, settings, log } = ctx;
        Units.bind(settings);
        let closed = false, startedServices = false, running = false, activatedAt = 0;
        const isActive = () => !closed && (ctx.session && ctx.session.active ? ctx.session.active() : settings.get('hezifiedActive') === true);
        const platform = () => typeof ui.id8 === 'boolean' ? (ui.id8 ? 'ID8' : 'ID7') : 'unknown';
        const shareState = () => isActive() ? QMShare.state() : {shared:false};
        const timers = Timers.create();
        const support = Support.create(ctx.spec, ctx.dataDir);
        const scope = require('./hz_scope').create(ctx.signals);
        ctx.signals = scope.signals;
        const subscriptions = Activity.create(ctx.signals, timers, log);
        // Keep the real store for profiles and saves, and scope only our
        // registrations, including those made by the engine and controls.
        const onSetting = fn => {
            if (closed) return;
            const detach = settings.onChange(fn);
            if (ctx.onShutdown && typeof detach === 'function') ctx.onShutdown(detach);
        };
        const serviceSettings = {get: settings.get.bind(settings), set: settings.set.bind(settings), onChange: onSetting};
        ctx.lifecycle = {timers:timers.size, subscriptions:subscriptions.count};
        if (ctx.onShutdown) ctx.onShutdown(()=>{
            closed = true; Units.unbind(settings); subscriptions.set(false); scope.close(); timers.close();
            if(logger && logger.rec)logger.stop();
            if(clusterOut)clusterOut.stop();
            if(wheel)wheel.stop();
            if(ambient)ambient.stop();
            if(cabin)cabin.stop();
            QMSafe.setLog({error:()=>log.error('Timer after shutdown')});
            debug.shutdown();
            // The native app process owns the remaining SDK handles.
        });
        QMSafe.setLog(log);
        const originalError = log.error;
        log.error = function () { support.error('other'); return originalError.apply(log, arguments); };
        const S = (ctx.spec.config && ctx.spec.config.scaling) || {};
        const sc = (k, raw) => {
            const c = S[k];
            if (!c || raw === undefined || raw === null || raw === c.invalid || (c.invalidFrom != null && raw >= c.invalidFrom)) return null;
            return raw * c.factor + (c.offset || 0);
        };

        /*
         * The car's display units (Vehicle.statusNewCurrentUnitsStatusExt, as BMW's x_call reads them):
         * the TPMS sends tyre pressures as 0.1 x raw in the car's pressure unit and tyre temperatures
         * as the car's degrees + 40. A car set to psi / deg F read 41 psi as 4.1 bar (59 psi) and
         * 82 deg F as 82 deg C (180 deg F).
         */
        const carUnits = { press: null, temp: null, psiSeen: false };
        const PRESS_UNITS = { 1: 'BAR', 2: 'KPA', 3: 'PSI' }, TEMP_UNITS = { 1: 'C', 2: 'F' };
        const PRESS_TO_BAR = { BAR: 1, KPA: 0.01, PSI: 1 / 14.5038 };
        const unitName = (map, v) => (map[v] || (Object.values(map).indexOf(v) >= 0 ? v : null));
        /**
         * A tyre pressure in bar. Until the car's unit is known: each unit's plausible tyre pressures
         * lie apart (bar 0.5-6, psi 7-60, kPa 60-600), so only one fits; psi also means deg F.
         */
        const tyreP = (raw) => {
            const v = sc('tyrePress', raw);
            if (v === null) return null;
            const k = PRESS_TO_BAR[carUnits.press];
            if (k) return v * k;
            if (v >= TYRE_P[0] && v <= TYRE_P[1]) return v;
            if (v >= 7 && v < 60) { carUnits.psiSeen = true; return v / 14.5038; }
            if (v >= 60 && v <= 600) return v / 100;
            return v;
        };
        /** A tyre temperature in deg C (the car sends deg F when it is set to Fahrenheit). */
        const tyreT = (raw) => {
            const v = sc('tyreTemp', raw), f = carUnits.temp ? carUnits.temp === 'F' : carUnits.psiSeen;
            return v !== null && f ? (v - 32) * 5 / 9 : v;
        };
        /*
         * g-force: an owner's car read 0.6-0.7 g idling (the sport display showed 0). At a
         * standstill the car's acceleration is 0, so whatever an axis reads then is its offset:
         * learned while the car stands (an average, so a door or a blip hardly counts) and taken
         * off. Parked on a slope, the slope is zeroed too until the next stop.
         */
        const G0 = 9.80665, G_ZERO_MAX = 1;
        const gZero = { gLong: { z: 0, n: 0 }, gLat: { z: 0, n: 0 } };
        let stillSince = 0;
        const standing = () => telemetry.fresh('speed') && stillSince > 0 && Date.now() - stillSince > 2000;
        const putG = (k, raw) => {
            const a = sc('accel', raw);
            if (a === null) { telemetry.fail(k, 'INVALID'); return; }
            const g = a / G0, z = gZero[k];
            if (standing() && Math.abs(g) <= G_ZERO_MAX) { z.n = Math.min(z.n + 1, 50); z.z += (g - z.z) / z.n; }
            put(k, g - z.z);
        };

        /* ---------- live data ---------- */
        let pedalAt = 0;
        const telemetry = new Freshness(), ethanolConfirmed = new Set();
        const powertrain = Powertrain.create();
        let powertrainIdentity = () => null;
        const splits=require('./hz_splits').create(settings);
        const live = {}, peak = {}, hist = { lambda: [], coolant: [], oil: [], gearbox: [], egs: [], ambient: [], iat: [], hpfp: [], lpfp: [], iatRise: [], timing: [],
            boostTarget: [], boostActual: [], loadTarget: [], loadActual: [] };
        /*
         * Peak hold: a peak follows new highs, and "peakHold" s after it was last raised it drops back
         * to the current value (0 = until "Reset peaks"). Called per sample and per frame, so it also
         * drops while the car sends nothing new.
         */
        // Trial dashboards and reset peaks use short-lived objects. Do not retain them.
        const peakAt = new WeakMap();
        const raise = (o, k, v) => {
            if (!G.isNum(v)) return;
            const at = peakAt.get(o) || peakAt.set(o, {}).get(o), now = Date.now(), hold = settings.get('peakHold') * 1000;
            if (o[k] === undefined || v >= o[k] || (hold > 0 && now - (at[k] || 0) > hold)) { o[k] = v; at[k] = now; }
        };

        // xDrive card: 'auto' shows it once the car has reported all-wheel drive (remembered),
        // so rear-wheel-drive cars never see an empty card
        const AWD_FILE = path.join(ctx.dataDir, 'awd.json');
        let awdSeen = false;
        try { awdSeen = !!JSON.parse(fs.readFileSync(AWD_FILE, 'utf8')).seen; } catch (e) { /* not yet */ }
        const markAwd = () => {
            if (awdSeen) return;
            awdSeen = true; log.info('all-wheel drive detected');
            try { QMSave.write(AWD_FILE, JSON.stringify({ seen: true })); } catch (e) { log.warn('awd save: ' + e); }
        };
        // the misfire counter's reset: the counts per cylinder when Reset was pressed, kept until the engine unit
        // starts a new driving cycle (a count lower than its base) - nothing is cleared in the car
        const MIS_FILE = path.join(ctx.dataDir, 'misfire.json');
        let misBase = null;
        try { misBase = JSON.parse(fs.readFileSync(MIS_FILE, 'utf8')) || null; } catch (e) { /* none */ }
        const saveMisBase = (b) => {
            misBase = b;
            try { if (b) QMSave.write(MIS_FILE, JSON.stringify(b)); else fs.unlinkSync(MIS_FILE); } catch (e) { /* none to remove */ }
        };
        /** The counts since Reset ({ counts, since } or { counts } this drive), from the engine unit's counts. */
        const misShown = (counts, readOnly = false) => {
            if (!Array.isArray(counts) || !counts.length || !misBase) return { counts };
            // more cylinders than at the Reset (a V8's bank 2 from its second engine unit, found later): those
            // count from now on, the Reset stays
            if (Array.isArray(misBase.counts) && misBase.counts.length < counts.length && counts.slice(misBase.counts.length).every(G.isNum)) {
                if (readOnly) return {counts:null};
                saveMisBase(Object.assign({}, misBase, { counts: misBase.counts.concat(counts.slice(misBase.counts.length)) }));
            }
            const b = misBase.counts;
            if (b.length !== counts.length || counts.some((c, i) => G.isNum(c) && G.isNum(b[i]) && c < b[i])) {
                if (readOnly) return {counts};
                log.info('misfire counter: a new driving cycle, the reset is done with');
                saveMisBase(null);
                return { counts };
            }
            return { counts: counts.map((c, i) => (G.isNum(c) ? c - (b[i] || 0) : c)), since: misBase.t };
        };
        // which groups / sources this car has sent real data for (see MOVE, GROUP)
        const SEEN_FILE = path.join(ctx.dataDir, 'seen.json');
        let seen = {};
        try { seen = JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')) || {}; } catch (e) { /* not yet */ }
        const remember = (keys) => {
            const add = keys.filter((x, i) => x && !seen[x] && keys.indexOf(x) === i);
            if (!add.length) return;
            add.forEach((x) => { seen[x] = true; });
            log.info('real data from the car: ' + add.join(', '));
            try { QMSave.write(SEEN_FILE, JSON.stringify(seen)); } catch (e) { log.warn('seen save: ' + e); }
        };
        const bad = {}, first = {}, moved = {};
        /** A MOVE value counts once it changed this session or the car is known to send it. */
        const trusted = (k) => MOVE[k] == null || !!moved[k] || !!seen[k] || (/^t(FL|FR|RL|RR)$/.test(k) && !!seen.tyreTemp);
        // No raw payloads or measurements in application diagnostics.
        const logRaw = () => {};
        let lastCar = 0, oilCarT = 0;          // oilCarT: last valid oil temperature from the car's own signal
        // xDrive split sources, first one with data wins (see xdriveSplit):
        //   1. BasicDataSet torque split, fresh (under 10 s), valid qualifier, not 0
        //   2. the drive mode: in 2WD the front axle gets nothing, so 100 % rear
        //   3. none: the bars show no data rather than a made-up number
        const SPLIT_OK = (q) => q === undefined || q === null || q === 2 || q === 10 ||
            q === 'SIGNALWERT_IST_GUELTIG' || q === 'SIGNALWERT_IST_GUELTIG__REKALIBRIERUNGSBEDARF';
        const xdriveSplit = (d) => {
            if (G.isNum(d.splitRear)) return { rear: d.splitRear, from: null };
            // transfer case: front axle torque against what the gearbox puts out (engine torque x gear ratio)
            if (G.isNum(d.lmvFront) && Date.now() - lmvAt >= 0 && Date.now() - lmvAt < 3000) {
                const nm = d.lmvFront, ratio = xcfg.gearRatios[(d.gear || 0) - 1];
                const input = G.isNum(d.torque) && ratio && Math.abs(d.freshness.lmvFront.ageMs - d.freshness.torque.ageMs) < 1000 ? d.torque * ratio : null;
                if (nm <= 5) return { rear: 100, from: 'transfer case: clutch open', nm };
                if (input > 50) return { rear: 100 - Math.max(0, Math.min(100, nm / input * 100)), from: 'transfer case, estimated', nm };
                return { rear: null, from: 'transfer case', nm };
            }
            if (d.awd === '_2WD') return { rear: 100, from: '2WD mode' };
            return { rear: null, from: null };
        };
        let guess = new GearGuess();
        let selOwns = false;     // live.gear / stage came from DataPowerTrain2's gear selection
        let gearLogs = 0, lastModeKey = '';
        const put = (k, v, source = 'Vehicle signal', options) => {
            if ((k === 'rpm' || k === 'speed') && faults && (v !== 0 || !telemetry.fresh(k))) faults.cancelClear();
            if (!G.isNum(v)) { telemetry.fail(k, 'INVALID', source); return; }
            lastCar = Date.now();
            const r = RANGE[k];
            if (r && (v < r[0] || v > r[1])) { bad[k] = v; telemetry.fail(k, 'INVALID', source); return; }
            telemetry.update(k, v, source, options);
            delete bad[k];
            if (MOVE[k] != null) {
                if (first[k] === undefined) first[k] = v;
                else if (!moved[k] && Math.abs(v - first[k]) >= MOVE[k]) { moved[k] = true; remember([GROUP[k], k]); }
            } else if (GROUP[k]) remember([GROUP[k]]);
            live[k] = v;
            if (k === 'boostFes' || k === 'boostDme') { updBoost(); return; }
            raise(peak, k, v);
            if (k === 'speed') stillSince = v < 0.5 ? stillSince || Date.now() : 0;
            if ((k === 'rpm' || k === 'speed') && telemetry.fresh('rpm') && telemetry.fresh('speed') && Math.abs(telemetry.state('rpm').ageMs - telemetry.state('speed').ageMs) < 1000) {
                const g = guess.feed(live.rpm, live.speed);
                // nothing at a standstill: the guess can't tell P, N or D there (it showed "N" in park / in D)
                live.gearGuess = live.speed < 3 ? null : g;
                telemetry.update('gearGuess', live.gearGuess, 'Estimated from RPM and speed');
            }
        };
        // engine profile (diesel / petrol): rpm bar end and the Auto redline
        const engine = new Engine({ settings: serviceSettings, dataDir: ctx.dataDir, log });
        // S / M from the cluster's programme display, steadied with the setting programSteady (program.js, #193)
        const enumValue = (k, v) => { live[k] = v; telemetry.update(k, v); };
        const program = new Program({ steady: () => settings.get('programSteady') === true, onChange: (v) => { live.program = v; } });
        onSetting((key) => { if (key === 'programSteady') program.recheck(); });
        let tankLive = null, tankT = 0, handL = null;     // the Fuel mix page's fuel in the tank (drawMix)
        let fuelSample = null;
        const watches = [
            ['de.bmw.infotainment.vehicle.CDS', {
                statusEngineSpeed2: (v) => put('rpm', v && Number.isFinite(v.actualValueRPMEngineCrankshaft) ? sc('rpm', v.actualValueRPMEngineCrankshaft) : null),
                statusEngineTemperature: (v) => {
                    logRaw('engine temperatures', [v.temperatureEngineDrive, v.temperatureEngineOilDrive]);
                    put('coolant', sc('engineTemp', v.temperatureEngineDrive));
                    const oil = sc('engineTemp', v.temperatureEngineOilDrive);
                    if (oil !== null) { oilCarT = Date.now(); put('oil', oil); }
                    else if (telemetry.state('oil').source === 'Vehicle signal') telemetry.fail('oil', 'INVALID');
                },
            }],
            // accelerator pedal: a 12-bit value whose nibbles the getter hands over swapped, 0.025 % a count
            // (calibrated on an iDrive 8 G87 by mfreitas84/id8_motorsportDash, MIT)
            ['de.bmw.powertrain.AcceleratorPedal', {
                AngleAcceleratorPedal: (v) => {
                    const r = v && v.actualValueAngleAcceleratorPedal;
                    if (!Number.isInteger(r) || r < 0 || r > 0xfff) { if (telemetry.state('throttle').source === 'Accelerator pedal') telemetry.fail('throttle', 'INVALID'); return; }
                    pedalAt = Date.now();
                    put('throttle', Math.max(0, Math.min(100, ((((r & 0xff) << 4) | (r >> 8)) / 40))), 'Accelerator pedal', { ttl: 2000 });
                },
            }],
            // brake pedal on / off from the DSC: 16 released, 23 pressed on the G87 (any of the low 3 bits)
            ['de.bmw.chassis.VehicleStabilizationManagement', {
                StabilizationManagement: (v) => {
                    const r = v && v.statusBrakingDriver;
                    if (r === undefined || r === null) { telemetry.fail('brakeOn'); return; }
                    live.brakeOn = typeof r === 'number' ? (r & 7) !== 0 : /BETAETIGT|ACTIVE|BRAK/i.test(String(r)) && !/NICHT|NOT|INAKTIV/i.test(String(r));
                    telemetry.update('brakeOn', live.brakeOn);
                },
            }],
            ['de.bmw.infotainment.vehicle.CDS2', {
                statusLongitudinalAccelerationMassCenter: (v) => {
                    logRaw('longitudinal acceleration' + (standing() ? ' (standing)' : ''), v.longitudinalAccelerationCentreOfGravity);
                    putG('gLong', v.longitudinalAccelerationCentreOfGravity);
                },
                statusLateralAccelerationMassCenter: (v) => {
                    logRaw('lateral acceleration' + (standing() ? ' (standing)' : ''), v.lateralAccelerationCentreOfGravity);
                    putG('gLat', v.lateralAccelerationCentreOfGravity);
                },
            }],
            ['de.bmw.infotainment.vehicle.Vehicle', {
                statusNewCurrentUnitsStatusExt: (v) => {
                    const press = unitName(PRESS_UNITS, v && v.unitOfMeasurementAirPressure), temp = unitName(TEMP_UNITS, v && v.unitOfMeasurementTemperature);
                    if (press === carUnits.press && temp === carUnits.temp) return;
                    carUnits.press = press; carUnits.temp = temp;
                    log.info('car units: pressure ' + (press || '?') + ', temperature ' + (temp || '?'));
                },
            }],
            ['de.bmw.infotainment.vehicle.Vehicle2', Object.assign({ statusCarSpeed2: (v) => {
                const speed=v && Number.isFinite(v.speedVehicleCentreOfGravity) ? sc('speed', v.speedVehicleCentreOfGravity) : null;
                put('speed',speed);
                if(!isActive()||stopAllOn||!telemetry.fresh('speed')||bad.speed!==undefined)splits.interrupt();
                else splits.sample(speed,telemetry.clock());
            } }, engine.handlers())],
            ['de.bmw.infotainment.drivingexcitement.FES', {
                statusSwitchDriveDynamicSport2: (v) => {
                    logRaw('FES boost', v.displayBoostPressure);
                    logRaw('FES g [lat, long]', [v.displayLateralAcceleration, v.displayLongitudinalAcceleration]);
                    // in the car's pressure unit: 0.01 bar (or 1 kPa) a step, 0.1 psi a step on a car set to psi (issue #186)
                    const b = sc('boost', v.displayBoostPressure);
                    put('boostFes', G.isNum(b) && carUnits.press === 'PSI' ? b * 10 / 14.5038 : b,'Sport display');
                },
                // the HMI's sport display: power / torque in % of the car's maximum
                statusVehicleDynamicEngine: (v) => { put('powerPct', sc('sportPct', v.displaySportEnginePower)); put('torquePct', sc('sportPct', v.displaySportEngineTorque)); },
                // negative = engine braking (falling rpm): shown as 0
                statusActualValueTorque2: (v) => { const tq = sc('torque', v.actualValueTorqueCrankshaft); put('torque', tq === null ? null : Math.max(0, tq)); },
            }],
            ['de.bmw.infrastructure.VehicleInformation', {
                statusGearboxDrive: (v) => {
                    const g = gearOf(v && v.statusActualGearDrive);
                    if (g !== undefined) { enumValue('gear', g); lastCar = Date.now(); selOwns = false; }
                    else if (!selOwns) enumValue('gear', null);
                    enumValue('stage', STAGES[v && v.statusActualStageDrive]);
                    enumValue('gearMode', modeOf(v));
                    // field names / values differ per car: log them so the D/S/M detection can be checked
                    const key = JSON.stringify(Object.keys(v || {}).filter((x) => x !== 'statusActualGearDrive').map((x) => [x, v[x]]));
                    if (key !== lastModeKey && gearLogs < 40) { gearLogs++; lastModeKey = key; log.info('gearbox: ' + JSON.stringify(v) + ' -> ' + (live.gearMode || '?')); }
                },
                // this car never sent statusGearboxDrive (2.8.0 logs): P / R / N / gear from here too
                DataPowerTrain2: (v) => {
                    logRaw('gear selection', v && v.statusGearSelectionDrive);
                    const sel = selectionOf(v && v.statusGearSelectionDrive);
                    // no value: a manual sends "R" with reverse in and this otherwise, so that R no longer holds (#209)
                    if (!sel) { if (selOwns) { enumValue('stage', null); enumValue('gear', null); selOwns = false; } return; }
                    if (sel.stage !== undefined) enumValue('stage', sel.stage);
                    enumValue('gear', sel.gear); lastCar = Date.now(); selOwns = true;
                },
            }],
            ['de.bmw.infrastructure.analytics.BasicDataSet', {
                basicDataSet: (v) => {
                    logRaw('gearbox oil', v.valueTemperatureTransmissionOil);
                    put('gearbox', sc('gearboxTemp', v.valueTemperatureTransmissionOil));
                    // xDrive split: the only signal the car has for it. Taken only when its qualifier
                    // says valid (or the car leaves the qualifier out) and it isn't 0 - a car that
                    // doesn't fill the field sends 0 or 65535; xdriveSplit() then falls back.
                    const rawSplit = v.valueDistributionLongitudinalTorqueRearAxisFrontAxis;
                    const q = v.qualifierValueDistributionLongitudinalTorqueRearAxisFrontAxis;
                    logRaw('torque split [value, qualifier]', [rawSplit, q]);
                    const split = SPLIT_OK(q) ? sc('torqueSplitRear', rawSplit) : null;
                    if (G.isNum(split) && split > 0) { put('splitRear', split); }
                    else telemetry.fail('splitRear', 'INVALID');
                    if (G.isNum(split) && split > 1 && split < 97) markAwd();     // torque going to the front axle
                },
            }],
            ['de.bmw.infrastructure.EnvironmentalInformation', { ExteriorTemperature: (v) => put('ambient', sc('ambient', v.temperatureExterior)) }],
            ['de.bmw.infotainment.vehicle.TPMS', {
                statusTyreTemperature: (v) => {
                    logRaw('tyre temperature', [v.actualValueTemperatureTyreFLH, v.actualValueTemperatureTyreFRH, v.actualValueTemperatureTyreRLH, v.actualValueTemperatureTyreRRH]);
                    put('tFL', tyreT(v.actualValueTemperatureTyreFLH)); put('tFR', tyreT(v.actualValueTemperatureTyreFRH));
                    put('tRL', tyreT(v.actualValueTemperatureTyreRLH)); put('tRR', tyreT(v.actualValueTemperatureTyreRRH));
                },
                // 0.1 x raw in the car's pressure unit, >= 65532 invalid (BMW x_call's converter); tyreP makes it bar
                statusTyrePressure: (v) => {
                    logRaw('tyre pressure', [v.actualValuePressureTyreFLH, v.actualValuePressureTyreFRH, v.actualValuePressureTyreRLH, v.actualValuePressureTyreRRH]);
                    if (v && v.actualValuePressureTyreFLH === undefined) logRaw('tyre pressure fields', Object.keys(v));
                    put('pFL', tyreP(v.actualValuePressureTyreFLH)); put('pFR', tyreP(v.actualValuePressureTyreFRH));
                    put('pRL', tyreP(v.actualValuePressureTyreRLH)); put('pRR', tyreP(v.actualValuePressureTyreRRH));
                },
                statusTargetTyrePressure: (v) => {
                    logRaw('target tyre pressure', [v.targetPressureTyreFLH, v.targetPressureTyreFRH, v.targetPressureTyreRLH, v.targetPressureTyreRRH]);
                    put('ptFL', tyreP(v.targetPressureTyreFLH)); put('ptFR', tyreP(v.targetPressureTyreFRH));
                    put('ptRL', tyreP(v.targetPressureTyreRLH)); put('ptRR', tyreP(v.targetPressureTyreRRH));
                },
            }],
            ['de.bmw.infotainment.misc.MDrive', {
                statusMSystem: (v) => {
                    enumValue('awd', v.statusAllWheelSetup); enumValue('awdQual', v.qualifierFunctionAllWheel);
                    if (/^_4WD|SAND/.test(String(live.awd))) markAwd();
                },
                // S / M next to the gear: this car sends no selector programme with the gearbox status
                dataDisplayGearbox: (v) => {
                    logRaw('gear programme', v && v.displayProgramGearbox);
                    program.set(PROGRAMS[v && v.displayProgramGearbox] || null);
                    telemetry.update('program', live.program);
                },
            }],
        ];
        // the fuel in the tank for the Fuel mix page, only with it switched on (issue #203)
        if (settings.get('flexBlend') === true) {
            watches.push(['de.bmw.infotainment.KombiIF', {
                statusRangeTankStatus: (v) => {
                    const l = v && Number(v.fluidLevelFuelTank);
                    if (G.isNum(l) && l > 0 && l < 255) { tankLive = l; tankT = Date.now(); }
                    fuelSample = v && Number.isFinite(v.fluidLevelFuelTank) && l>=0 && l<255 ?
                        {value:l,at:telemetry.clock()} : null;
                },
            }]);
        }
        log.info('subscribing signals');
        // tyre values: also read every 10 s - BMW's own x_call only ever reads them, so a car may not notify them
        for (const [iface, h] of watches) subscriptions.register(iface, h, POLL_MS[iface.split('.').pop()]);
        function deviceStatus() {
            if (!isActive()) return 'Inactive';
            const rpm = telemetry.fresh('rpm'), speed = telemetry.fresh('speed');
            if (rpm && speed) return 'Live';
            if (rpm || speed || Object.keys(telemetry.entries).some(k=>telemetry.fresh(k))) return 'Partially available';
            if (subscriptions.retrying()) return 'Reconnecting';
            if (lastCar) return 'Disconnected';
            return Date.now() - activatedAt < 1500 ? 'Initializing' : 'Waiting for vehicle data';
        }
        let channels;
        const dmeReady = () => isActive() && !(ctx.session && ctx.session.isolated) &&
            !stopAllOn && !(ctx.panic && ctx.panic.on) && link.available &&
            !link.offSince && !link.parkedSince && !shareState().shared;
        const data = () => {
            if (channels && channels.refresh() && !dmeReady()) channels.reset();
            const v = telemetry.snapshot(live, false, Object.keys(MOVE).filter((k) => !trusted(k)));
            // Never turn a missing reader, refusal or signal failure into a
            // capacity message. Expiry still masks the number in every view.
            v.mixturePaused=!!(logger && logger.rec && logger.rec.mixtureLimited &&
                v.freshness.lambda.status==='STALE' && dmeReady());
            const src = settings.get('boostSource');
            const k = src === 'fes' ? 'boostFes' : src === 'dme' ? 'boostDme' : v.boostFes != null ? 'boostFes' : v.boostDme != null ? 'boostDme' : null;
            v.boost = k ? v[k] : null;
            const boostStates = src === 'fes' ? [v.freshness.boostFes] : src === 'dme' ? [v.freshness.boostDme] : [v.freshness.boostFes, v.freshness.boostDme];
            v.freshness.boost = k ? v.freshness[k] : boostStates.find((x) => x.status === 'STALE') || boostStates.find((x) => x.status === 'INVALID') || boostStates[0];
            const age = Math.max(v.freshness.rpm.ageMs || 0, v.freshness.torque.ageMs || 0);
            v.powerCalc = G.isNum(v.rpm) && G.isNum(v.torque) && age < 1000 ? Math.max(0, v.torque * v.rpm / 9549) : null;
            v.freshness.powerCalc = { status: G.isNum(v.powerCalc) ? 'ESTIMATED' : 'UNAVAILABLE', ageMs: G.isNum(v.powerCalc) ? age : null, source: 'Calculated from RPM and torque' };
            v.freshness.power = v.freshness.powerCalc;
            if (v.gearGuess != null && !coherent(v, ['rpm', 'speed'])) { v.gearGuess = null; v.freshness.gearGuess.status = 'UNAVAILABLE'; }
            Observations.deviation(v);
            if (!baroEstimated()) {
                v.atmosphere=baro/100;
                v.freshness.atmosphere={status:'VALID',ageMs:Math.round(telemetry.clock()-baroValidAt),source:'Barometer'};
            }
            if (!(dme.ethanol || []).length) { v.ethanol = null; v.freshness.ethanol = {status:'UNAVAILABLE',source:'No reader',ageMs:null}; }
            const tankAge = fuelSample && telemetry.clock()-fuelSample.at;
            if (fuelSample && tankAge>=0 && tankAge<120000 && fuelSample.value<=Number(settings.get('tankSize') || 60)+5) {
                v.fuelLitres=fuelSample.value;
                v.freshness.fuelLitres={status:'VALID',source:'Vehicle signal',ageMs:tankAge};
            }
            if(isActive() && !stopAllOn && !(ctx.session && ctx.session.isolated))
                powertrain.observe(v,powertrainIdentity());
            return v;
        };
        /** Boost from the source the setting asks for; Auto: the sport display if it works, else the engine unit. */
        function updBoost() {
            const src = settings.get('boostSource');
            const fes = telemetry.fresh('boostFes') && G.isNum(live.boostFes) ? live.boostFes : null, dmeB = telemetry.fresh('boostDme') && G.isNum(live.boostDme) ? live.boostDme : null;
            const v = src === 'fes' ? fes : src === 'dme' ? dmeB
                : fes !== null && trusted('boostFes') ? fes : dmeB !== null && trusted('boostDme') ? dmeB : null;
            live.boost = v;
            if (v !== null) raise(peak, 'boost', v);
        }
        /** Boost still needed from the engine unit (UDS)? */
        const boostFromDme = () => (dme.boost || []).length > 0 && (settings.get('boostSource') === 'dme'
            || (settings.get('boostSource') !== 'fes' && !(telemetry.fresh('boostFes') && G.isNum(live.boostFes) && trusted('boostFes'))));
        /** Auto / Show / Hide: Auto shows a group once the car has sent real data for it. */
        const shown = (g) => { const s = settings.get(SHOW[g]); return s === 'on' || (s !== 'off' && (!!seen[g])); };
        /** Why a temperature is missing, for its tile. */
        function why(k) {
            if (telemetry.state(k).status === 'STALE') return 'Reading expired';
            if (bad[k] !== undefined) return 'car sends ' + G.fmt(T(bad[k]), 0) + tU() + ' - not a real value';
            if (G.isNum(live[k]) && !trusted(k)) return 'stuck at ' + G.fmt(T(live[k]), 0) + tU() + ' - waiting for it to change';
            return 'no data from the car';
        }

        /* ---------- intake + fuel from the DME (UDS 0x22; candidates in app.json config.dme) ----------
         * Fast (~2/s) while the Fuel & ignition page is on screen, every 5 s otherwise so the history
         * keeps filling. A value the DME refuses is only re-tried every 30 s. */
        const dme = Object.assign({ ecu: 18 }, (ctx.spec.config && ctx.spec.config.dme) || {});
        // Quarantine the provisional gearbox fallback for all consumers.
        dme.egs=(dme.egs||[]).filter(c=>c.ecu===24 && c.did==='6000' && c.bytes===1);
        // connect in the background: the screen must not wait for the diagnostic link
        const link = new Diag(ctx.signals, log);
        require('./qm_guard').guard(link, log);         // read-only: refuses any write / routine / reset (qm_guard.js)
        link.quiet = true;
        const guardedSend = link.send.bind(link);
        link.send = (...args) => isActive() && !stopAllOn ? guardedSend(...args) : Promise.resolve(null);
        const observations=Observations.create(), monitor=Observations.create();
        const channelView = require('./hz_channels').create();
        let channelsOpen=false, channelSeen=0, channelVisit=0;
        function recordObservation(key,value,status,at){
            if(value===null)telemetry.fail(key,status,'OBD supported PIDs');
            else put(key,value,'OBD engine',{at});
        }
        // A rail reading relative to the manifold is not LPFP. Absolute rail pressure
        // needs measured atmospheric pressure before it can be reported as gauge.
        dme.lpfp=(dme.lpfp||[]).filter(c=>c.did!=='F422' && c.obd!=='22');
        const rd = new DidReader(link, { ecu: dme.ecu });
        // a V8 with a second engine unit (0x13, bank 2): its misfire monitors after the master's (kit/twin_dme.js)
        const twin = new TwinDme(link, { dataDir: ctx.dataDir, log, vin: false });
        // a V8's own Auto redline for the tach (6500 an N63, 7200 an M car's S63 / S68), once its engine units are known
        engine.setAuto(twin.redline);
        // xDrive front axle torque from the transfer case unit (config.xdrive), while the dashboard xDrive card is on screen
        const xcfg = Object.assign({ front: [], gearRatios: [] }, (ctx.spec.config && ctx.spec.config.xdrive) || {});
        let chassisSeen = 0, lmvAt = 0;
        let logger = null, loggerSeen = 0, ambient = null, pulls = null, faults = null, lights = null;
        let showSet = false;     // the QM settings page open (page menu: SETTINGS)
        const setState = { group: 'Quick settings', page: 0 };     // the Datalogger (set up with the pages below)
        const fuelT = {}, fuelFail = {}, fuelTry = {};
        let sensorSeen = 0, sensorRound = 0;
        let fuelSeen = 0, qmSeen = 0, engineSeen = 0, liveSeen = 0, fuelTimer = null, fuelBusy = false, fuelLast = 0;
        let baro = 101.3, baroT = null, baroValidAt = null, pressureEpoch = 0;
        const baroEstimated = () => baroValidAt == null || telemetry.clock() - baroValidAt >= 120000 || telemetry.clock() < baroValidAt;                                       // outside air pressure, kPa
        /*
         * Misfires per cylinder (OBD service 06 monitor results, MIDs A2.. = cylinder 1..; test
         * config.dme.misfire.tid, default 0C = this driving cycle). misMode: which request this engine
         * answers (false = service 06, true = UDS F6xx, null = not found yet); misCyl: cylinders found.
         */
        let misMode = null, misCyl = 0, misEcu = null, misRetryAt = 0;
        const MIS_RETRY_MS = 300000;
        const hx = (n) => n.toString(16).toUpperCase().padStart(2, '0');
        /* One misfire monitor's results from the unit that has them: asked directly (service 06 or UDS F6xx), or, for a
         * unit that only answers OBD requests sent to all units (misMode 'all'), that way and its own reply taken. */
        async function misMonitor(mid) {
            if (misMode !== 'all') return rd.monitor(misEcu, mid, misMode);
            const reps = await link.functional(0x06, [mid], { idleMs: 600, maxMs: 2500 });
            const u = reps.get(misEcu);
            return u && u[0] === 0x46 ? DidReader.records06(u, mid, false) : null;
        }
        /* Which unit and request give the misfire counts: the engine unit (config.dme.misfire.ecu, else the DME) asked
         * directly, then the V8's second unit (on an S63 it has all eight cylinders' monitors and the master none), then
         * UDS F6xx, then service 06 to all units (their lists of monitors, MID A0, say which has cylinder 1's).
         * Nothing found: asked again after MIS_RETRY_MS. */
        async function findMisfire(m) {
            const own = m.ecu == null ? dme.ecu : m.ecu;
            const units = m.ecu == null && own !== TwinDme.SLAVE ? [own, TwinDme.SLAVE] : [own];
            for (const e of units) if (await rd.monitor(e, 0xA2, false)) { misEcu = e; misMode = false; return true; }
            if (await rd.monitor(own, 0xA2, true)) { misEcu = own; misMode = true; return true; }
            const reps = await link.functional(0x06, [0xA0], { idleMs: 800, maxMs: 3000 });
            for (const [e, u] of reps) {
                const mids = DidReader.bitmap06(u, 0xA0, false);
                if (!mids || !mids.includes(0xA2)) continue;
                let n = 0;
                while (n < 12 && mids.includes(0xA2 + n)) n++;
                misEcu = e; misMode = 'all'; misCyl = n;
                log.info('misfire counter: ' + n + ' cylinders at 0x' + hx(e) + ' (OBD to all units)');
                return true;
            }
            return false;
        }
        // when the misfire counts are coloured: the total from MIS_WARN (yellow) and MIS_CRIT (red), a cylinder from
        // MIS_CYL_WARN
        const {MIS_WARN, MIS_CRIT} = Telemetry, MIS_CYL_WARN = 50;
        // the second engine unit's misfire monitor ids (its own list, MID A0): null = not asked yet, false = it has none
        let misSlave = null, misSlaveT = 0, misSlaveFails = 0;
        const SLAVE_RETRY_MS = 60000;
        /**
         * Bank 2's counts from the second engine unit (0x13) of a twin-unit V8, in its own order, or null.
         * Only the ids its list (MID A0) names are asked (A2.. on its own numbering, or A6.. on the engine's); a unit
         * that doesn't answer is asked again after a minute, so the master's counts never wait for it.
         */
        // (asked only after the master's counts came: whether the second unit answered at all goes to twin.slaveReply(),
        // so a head unit moved from a V8 to a car with one engine unit asks the index again)
        const slaveHeard = (mid) => { const r = rd.raws[rd.monitorKey(TwinDme.SLAVE, mid, misMode)]; heard2(!!(r && r.bytes)); };
        // when the second unit last left a request unanswered (0 = it answers): its misfires, asked with service 06's
        // 4 s wait, are left alone a minute after that, so the master's counts don't wait for a unit that isn't there
        let quiet2T = 0;
        const heard2 = (ok) => { quiet2T = ok ? 0 : Date.now(); twin.slaveReply(ok); };
        async function readSlaveMisfire(tid) {
            if (misSlave === false || (misSlaveFails >= 2 && Date.now() - misSlaveT < SLAVE_RETRY_MS)) return null;
            if (quiet2T && Date.now() - quiet2T < SLAVE_RETRY_MS) return null;
            misSlaveT = Date.now();
            if (misSlave === null) {
                const sup = await rd.supported(TwinDme.SLAVE, 0xA0, misMode);
                slaveHeard(0xA0);
                if (!sup) { misSlaveFails++; return null; }
                const mids = sup.filter((m) => m >= 0xA2 && m < 0xA2 + 12);
                misSlave = mids.length ? mids : false;
                log.info('misfire counter: second engine unit ' + (mids.length ? mids.length + ' cylinders (MID ' + mids.map((m) => m.toString(16).toUpperCase()).join(' ') + ')' : 'has no misfire monitors'));
                if (!misSlave) return null;
            }
            const out = [];
            for (const mid of misSlave) {
                const res = await rd.monitor(TwinDme.SLAVE, mid, misMode);
                slaveHeard(mid);
                if (!res) { misSlaveFails++; return null; }
                const tr = res.find((x) => x.tid === tid) || res[0];
                out.push(tr.value >= 65535 ? null : tr.value);
            }
            misSlaveFails = 0;
            return out;
        }
        async function readMisfire() {
            const counts = await readMasterMisfire();
            if (!counts) return null;
            // the counts came from the second unit itself, or by asking all units: nothing more to add
            if (misEcu !== (dme.misfire && dme.misfire.ecu != null ? dme.misfire.ecu : dme.ecu) || misMode === 'all') return counts;
            // a twin-unit engine whose master lists only its own bank: bank 2's after it (cylinders perBank + 1 ..)
            const m = dme.misfire || {};
            if (m.ecu == null && await twin.detect() && misCyl <= twin.perBank) {
                const more = await readSlaveMisfire(parseInt(m.tid || '0C', 16));
                if (more && more.length) return counts.concat(more);
                // its cylinders known but no answer this time: '-' for them, so the count of cells (and a Reset) stays
                if (Array.isArray(misSlave)) return counts.concat(misSlave.map(() => null));
            }
            return counts;
        }
        async function readMasterMisfire() {
            const m = dme.misfire || {}, tid = parseInt(m.tid || '0C', 16);
            if (misMode === null) {
                if (Date.now() < misRetryAt) return null;
                if (!(await findMisfire(m))) { misRetryAt = Date.now() + MIS_RETRY_MS; return null; }
                if (misMode !== 'all') log.info('misfire counter: at 0x' + hx(misEcu) + (misMode ? ' (UDS F6xx)' : ' (OBD 06)'));
            }
            const ecu = misEcu;
            if (!misCyl && misMode !== 'all') {
                // the engine unit's own list of its misfire monitors (MID A0) gives the cylinder count
                const sup = await rd.supported(ecu, 0xA0, misMode);
                let n = 0;
                while (sup && n < 12 && sup.indexOf(0xA2 + n) >= 0) n++;
                if (n) { misCyl = n; log.info('misfire counter: ' + n + ' cylinders (engine unit list)'); }
            }
            const counts = [];
            for (let c = 0; c < (misCyl || 12); c++) {
                const res = await misMonitor(0xA2 + c);
                if (!res) {
                    // counting without the list: a refusal past cylinder 1 ends the engine; no reply is
                    // a missed round, not the end (it would cut a 6-cylinder short)
                    const r = rd.raws[rd.monitorKey(ecu, 0xA2 + c, misMode)];
                    if (misCyl || !c || !r || !/^NRC/.test(r.why)) return null;
                    break;
                }
                const tr = res.find((x) => x.tid === tid) || res[0];
                counts.push(tr.value >= 65535 ? null : tr.value);
            }
            if (!misCyl) { misCyl = counts.length; log.info('misfire counter: ' + misCyl + ' cylinders (counted)'); }
            return counts.length === misCyl ? counts : null;
        }
        /** Boost from the engine unit: charge / manifold pressure (absolute, kPa) minus outside air pressure. */
        async function readBoost(current) {
            await freshBaro(current);
            if (!current()) return null;
            const m = await rd.value('boost', dme.boost);
            return m === null ? null : (m - (baroEstimated() ? 101.3 : baro)) / 100;
        }
        /*
         * Bank 2's boost on a twin-unit V8: the second engine unit (0x13) answers the same identifiers for its own
         * bank's turbo. Asked only while the master's SGBD index says two units, and Boost isn't set to Hide; only
         * the identifier bank 1 is read from (one request a round), with a short wait: a second unit that doesn't
         * answer (a head unit moved to another car, the unit asleep) mustn't hold up bank 1's readings.
         */
        const B2_MS = 600;
        const boost2List = (dme.boost || []).map((c) => Object.assign({}, c, { ecu: TwinDme.SLAVE, timeoutMs: B2_MS }));
        const boost2Wanted = () => boost2List.length > 0 && settings.get(SHOW.boost) !== 'off' && twin.on();
        async function readBoost2(current) {
            if (!await twin.detect()) return null;       // a twin answer kept from another car: not before the index says so
            await freshBaro(current);
            if (!current()) return null;
            const c = boost2List[rd.pick.boost || 0];
            const m = await rd.value('boost2', [c]);
            const r = rd.raws[rd.key(c)];
            // the master's boost answered just before (this round, not an earlier one): whether the second unit answered
            // at all (a value or a refusal) goes to twin.slaveReply()
            if (fuelT.boost && fuelT.boost >= (fuelTry.boost || 0) && Date.now() - fuelT.boost < 3000) heard2(!!(r && r.bytes));
            // its first replies go to the log, to check the second unit's scaling against the master's
            if (r) logRaw('boost bank 2 ' + DidReader.label(c), r.bytes || r.why);
            return m === null ? null : (m - (baroEstimated() ? 101.3 : baro)) / 100;
        }
        /** Outside air pressure (kPa), read again once a minute: boost = absolute pressure minus it. */
        function forgetPressureReference() {
            pressureEpoch++;
            if (channels) channels.reset();
            baroValidAt = null; baroT = null; baro = 101.3;
        }
        async function freshBaro(current) {
            if (!current()) return;
            if (baroT == null || Date.now() - baroT > 60000 || Date.now() < baroT) {
                baroT = Date.now(); const b = await rd.value('baro', dme.baro);
                if (current() && G.isNum(b)) { baro = b; baroValidAt = telemetry.clock(); }
            }
        }
        /**
         * A target-vs-actual pair (PAIR): { target, actual }, or null while the target doesn't answer.
         * Boost comes as absolute kPa and is turned into bar above the outside air pressure;
         * air charge is in % as the engine unit sends it.
         */
        async function readPair(k, current) {
            const [tk, ak] = PAIR[k];
            let target = await rd.value(tk, dme[tk]);
            const targetAt = telemetry.clock(), targetSpec=dme[tk][rd.pick[tk]];
            if (target === null || !current()) return null;
            let actual = await rd.value(ak, dme[ak]);
            const actualAt = telemetry.clock(), actualSpec=dme[ak][rd.pick[ak]];
            if (k === 'boostCtl') {
                await freshBaro(current);
                if (!current()) return null;
                const measured=!baroEstimated();
                const targetInfo=Pressure.describe(tk,targetSpec,targetAt,measured);
                const actualInfo=actual===null?null:Pressure.describe(ak,actualSpec,actualAt,measured);
                return {target:measured && targetInfo?(target-baro)/100:null,
                    actual:measured && actualInfo?(actual-baro)/100:null,
                    targetInfo,actualInfo,targetAt,actualAt};
            }
            return { target, actual, targetAt, actualAt };
        }
        /** Front axle torque from the transfer case (Nm); the raw reply goes to the log once per new value shape. */
        async function readLmv(token) {
            const v = await rd.value('lmvFront', xcfg.front);
            if (!isActive() || token !== subscriptions.generation()) return;
            const c = xcfg.front[rd.pick.lmvFront || 0], r = c && rd.raws[rd.key(c)];
            if (r) logRaw('xDrive transfer case 22 DB32', r.bytes ? r.bytes.split(' ').slice(3, 11).join(' ') : r.why);
            if (v === null) { fuelFail.lmv = (fuelFail.lmv || 0) + 1; telemetry.fail('lmvFront'); return; }
            fuelFail.lmv = 0;
            put('lmvFront', v, 'Transfer case'); lmvAt = Date.now(); lastCar = lmvAt;
            if (v > 20) markAwd();                    // torque going to the front axle
        }
        /*
         * Fast (~2/s) for the values of the page on screen (Fuel & ignition, or boost on Engine when it
         * comes from the engine unit), all of them every 5 s otherwise so the history keeps filling.
         */
        let backgroundDue = 0;
        async function pollFuel() {
            if (!isActive()) return;
            if (fuelBusy) return;
            const token = subscriptions.generation();
            // the Fault codes page scanning or clearing: hold off (the transport takes one request at a time)
            // (also while the light control is being found or runs, and while a tune command goes to the engine unit)
            if (stopAllOn || (faults && faults.busy) || (lights && (lights.running || lights.finding)) || tuneBusy() || (xmasAt && Date.now() - xmasAt < QMXmas.MS)) { fuelTimer = timers.later(pollFuel, 500); return; }      // (the easter egg: its cabin light has the link)
            fuelBusy = true; fuelLast = Date.now();
            const now = Date.now(), needBoost = boostFromDme(), needB2 = boost2Wanted();
            // oil temperature from the engine unit while the car's own signal has none (a 330e sends none)
            const needOil = (dme.oil || []).length > 0 && (now - oilCarT > 15000 || !telemetry.fresh('oil'));
            // a value set to Hide is not asked for at all
            const want = (k) => (!SHOW[k] || settings.get(SHOW[k]) !== 'off') && (k === 'misfire' ? !!dme.misfire : (dme[PAIR[k] ? PAIR[k][0] : k] || []).length > 0);
            const visible = (name, at) => !showSet && PAGES[page] === name && now - at < 1500;
            const onFuelPage = visible('fuel', fuelSeen), onSensors = visible('sensors', sensorSeen);
            const ethanolAvailable = (dme.ethanol || []).length > 0;
            const allowed = k => {
                if (k === 'oil') return needOil;
                if (k === 'throttle' && now - pedalAt < 2000) return false;
                return want(k) && (!PAIR[k] || (dme[PAIR[k][1]] || []).length > 0);
            };
            // transfer case: only with the dashboard xDrive card shown, and only while the car's own split is missing
            const onChassis = now - chassisSeen < 1500 && xcfg.front.length > 0 && settings.get('xdrive') !== 'off'
                && !telemetry.fresh('splitRear');
            // bank 2 is compared with bank 1 from the same identifier, so the master's is read too
            const engineKeys = [(needBoost || needB2) && 'boost', needB2 && 'boost2'].filter(Boolean);
            // the Dash page: boost (when from the engine unit), intake air, lambda and throttle
            const qmKeys = visible('qm', qmSeen) ? engineKeys.concat(['iat', 'lambda', 'throttle'].filter(allowed)) : null;
            // the Live view page: boost (when from the engine unit), boost target, intake air, lambda, throttle, fuel pressures
            const liveKeys = visible('live', liveSeen) ? engineKeys.concat(['iat', 'lambda', 'throttle', 'boostCtl', 'lpfp', 'hpfp'].filter(allowed),
                liveSt.tab === 'port' && ethanolAvailable ? ['ethanol'] : []) : null;
            const pulling = pulls && pulls.active();
            const logging = logger && (logger.rec || visible('logger', loggerSeen) || pulling);
            const selectedLog = logging ? logger.channels().filter(powertrain.allows) : [];
            const singles = logging ? ['iat', 'lambda', 'throttle', 'timing', 'hpfp', 'lpfp', 'egs', 'ethanol'].filter(k =>
                (selectedLog.includes(k) || (k==='iat' && selectedLog.includes('chargeAir')) ||
                    (k==='throttle' && (selectedLog.includes('pedal') || selectedLog.includes('platePct'))) ||
                    (pulling && ['iat','lambda','throttle','timing','hpfp','lpfp'].includes(k))) &&
                allowed(k)) : [];
            // Reuse one serialized slot. Discovery is confined to the open
            // monitor. A recording only refreshes its own frozen selection.
            const visit=channelVisit;
            const monitoring=()=>channelsOpen && channelView.live() && visit===channelVisit && !showSet &&
                PAGES[page]==='thermal' && Date.now()>=channelSeen && Date.now()-channelSeen<1500;
            const monitorReady=()=>dmeReady() && !(faults && faults.busy) && !tuneBusy() &&
                !(lights && (lights.running || lights.finding)) && !(pulls && pulls.active()) &&
                !(xmasAt && Date.now()-xmasAt<QMXmas.MS);
            const monitorKeys=logging ? (logger.rec?logger.channels():logger.saved()).filter(k=>Powertrain.observations.has(k)) :
                monitoring() ? channelView.monitorKeys() : [];
            const monitorDue=monitorKeys.length && monitorReady();
            if(logging && monitorDue)singles.unshift('monitor');
            const pair = logging && !pulling && dmeReady() && allowed('boostCtl') &&
                (selectedLog.includes('boostActual') || selectedLog.includes('boostTarget'));
            const logKeys = logging ? engineKeys.concat(pulling ? singles :
                Schedule.logRound(singles,pair,pollFuel.logRound||0)) : null;
            if(logging && !pulling)pollFuel.logRound=(pollFuel.logRound||0)+1;
            if (logKeys && pulling && (dme.boostTarget || []).length && logKeys.indexOf('boostCtl') < 0) logKeys.push('boostCtl');
            if (logKeys && pulling && (dme.loadTarget || []).length && logKeys.indexOf('load') < 0) logKeys.push('load');
            let fast = logKeys && logKeys.length ? logKeys : onFuelPage ? FUEL.concat('lambda').filter(allowed) : liveKeys && liveKeys.length ? liveKeys : qmKeys && qmKeys.length ? qmKeys : now - engineSeen < 1500 && engineKeys.length ? engineKeys : onChassis ? ['lmv'] : null;
            // another tool on the OBD port (an MHD adapter logging): only what the car's own signals can't give
            // (boost when the sport display has none, a recording's channels), and a slower round (qm_share.js)
            const sharing = shareState().shared;
            // An old callback may finish after a complete pause/resume or Stop all cycle.
            const pressureSession = pressureEpoch;
            const currentRound = () => isActive() && token === subscriptions.generation() &&
                pressureSession === pressureEpoch && !stopAllOn && link.available && (sharing || !shareState().shared);
            if (sharing) {
                fast = logKeys && logKeys.length ? logKeys : onFuelPage ? FUEL.concat('lambda').filter(allowed) : liveKeys && liveKeys.length ? liveKeys : engineKeys.length && (now - engineSeen < 1500 || now - qmSeen < 1500) ? engineKeys : null;
                if (!fast && (pollFuel.n || 0) % 6 !== 0) { pollFuel.n = (pollFuel.n || 0) + 1; fuelBusy = false; fuelTimer = timers.later(pollFuel, 5000); return; }
            }
            // Diagnostics on Sensors use the same serialized timer and retry policy.
            // Logging, pulls, and other users of the link retain priority.
            if (onSensors && !sharing && !logging) {
                const rows=Sensors.visibleKeys(sensorState.page);
                const keys = Schedule.sensors(rows, sensorRound++, allowed);
                // Use a single extra Sensors slot only on the requested page.
                // A boost pair costs two. Keep the original schedule elsewhere.
                if(rows.includes('maf')||rows.includes('lambdaCmd')){
                    if(rows.includes('boostDelta')){
                        if(sensorRound%2 && allowed('boostCtl'))keys.push('boostCtl');
                        else if(allowed('lambda'))keys.push('lambda');
                    }
                    keys.push('observations');
                }
                if (keys.length) fast = engineKeys.concat(keys);
            }
            let dashBase, dashSchedule;
            if (qmKeys && !sharing && !pulling && !onFuelPage && !liveKeys) {
                // All full faces need the same rails. Keep the existing bounded rotation,
                // sharing gate, recording priorities and per-channel opt-outs.
                dashBase=fast || [];
                dashSchedule={
                    round: pollFuel.dashRound || 0, dashboard:true, recording:!!logKeys,
                    shared:sharing, pulling, stopped:stopAllOn, available:link.available,
                    ethanol:true, pressure:true, allowed,
                    fuelRound:(pollFuel.n || 0)+1, egs:want('egs')
                };
                fast = Schedule.select(dashBase,dashSchedule);
                pollFuel.dashRound = (pollFuel.dashRound || 0) + 1;
            }
            // One mixture acquisition serves a frozen CSV column, the visible
            // center display and acknowledged external readouts. Recheck the
            // consumer and the session before spending a supplemental slot.
            const recording=logger && logger.rec;
            const recordedLambda=!!recording && singles.includes('lambda');
            const centerMixture=()=>recording && recording===logger.rec && !showSet &&
                Schedule.centerMixture(PAGES[page],Date.now(),{
                    qm:qmSeen, fuel:fuelSeen,
                    live:liveSt.tab!=='port' || settings.get('portInjection')!=='fitted' ? liveSeen:null,
                    sensors:onSensors && Sensors.visibleKeys(sensorState.page).some(k=>k==='lambda' || k==='lambdaCmd') ? sensorSeen:null,
                    thermal:channelsOpen && channelView.needsLambda() ? channelSeen:null
                });
            const mixtureReady = () => monitorReady() && allowed('lambda') &&
                ((recordedLambda && recording===logger.rec) || centerMixture() ||
                    (clusterOut && clusterOut.needsLambda && clusterOut.needsLambda()));
            const mixtureDemand = !sharing && !pulling && (logging || (!qmKeys && !liveKeys && !onFuelPage)) &&
                mixtureReady();
            const reserveEgs = want('egs') && ((pollFuel.n || 0)+1)%4===0 &&
                !(telemetry.fresh('gearbox') && G.isNum(live.gearbox) && trusted('gearbox'));
            const dashRecording=!!(dashSchedule && dashSchedule.recording);
            const displayOnly=recording && !recordedLambda;
            let extraLambda=false;
            if(recording && (!displayOnly || !mixtureDemand))recording.mixtureLimited=false;
            if(mixtureDemand && (fast || now<backgroundDue) && !(fast || []).includes('lambda')){
                if(Schedule.spare(fast || [],dashRecording) > (reserveEgs && !(fast || []).includes('egs') ? 1 : 0)){
                    fast=(fast || []).concat('lambda');
                    extraLambda=true;
                }else if(displayOnly)recording.mixtureLimited=true;
            }
            // Use the same position for scheduled and supplementary recorded
            // samples. Keep the bank reads together and never move display-only
            // work ahead of a selected column.
            if(dashRecording && recordedLambda)fast=Schedule.recordedOrder(fast,engineKeys.length);
            if (!logging && monitorDue && (fast || now < backgroundDue) && Schedule.spare(fast || []))
                fast=(fast || []).concat('monitor');
            if (!fast) backgroundDue = now + 5000;
            // misfire counts change slowly: every 4th fast round on its page (~2 s), every slow round otherwise
            pollFuel.n = (pollFuel.n || 0) + 1;
            const misNow = want('misfire') && (!fast || (onFuelPage && pollFuel.n % 4 === 0));
            // the gearbox oil from the EGS, every 4th fast round too (~2 s) while the car's own field has none: the fast
            // rounds (Dash, Datalogger) used to leave it out altogether, so it never showed there
            const egsNow = fast && reserveEgs && !fast.includes('egs');
            try {
                if (link.available) {
                    const keys = (fast || FUEL.filter(want).concat(engineKeys, needOil ? ['oil'] : [], want('egs') ? ['egs'] : [])).concat(misNow ? ['misfire'] : [], egsNow ? ['egs'] : []);
                    // A reserved gearbox read cannot be delayed by the display.
                    if(displayOnly && extraLambda && egsNow){
                        keys.splice(keys.indexOf('lambda'),1);
                        keys.push('lambda');
                    }
                    for (const k of keys) {
                        if (!currentRound()) break;
                        if (extraLambda && k==='lambda') {
                            if(recording!==(logger && logger.rec) || !mixtureReady())continue;
                            if(displayOnly && !Schedule.displayRoom(Date.now()-now)){
                                recording.mixtureLimited=true;
                                continue;
                            }
                            const sample=telemetry.state('lambda');
                            const minAge=recordedLambda ? FAST_SAMPLE_MS : displayOnly ? 1800 : 1000;
                            if(sample.status==='VALID' && sample.ageMs<minAge)continue;
                        }
                        if ((fuelFail[k] || 0) >= 3 && Date.now() - (fuelTry[k] || 0) < 30000) continue;
                        fuelTry[k] = Date.now();
                        if (k === 'monitor') {
                            const current=()=>currentRound() && monitorReady() && (logging ?
                                (logger.rec || (!showSet && PAGES[page]==='logger' && Date.now()-loggerSeen<1500)) &&
                                    monitorKeys.every(id=>logger.saved().includes(id)) :
                                monitoring() && !logger.rec);
                            await monitor.step(rd,monitorKeys,token+'/'+pressureSession,current,
                                recordObservation,()=>telemetry.clock());
                            continue;
                        }
                        if (k === 'observations') {
                            const visit=sensorVisit,selectedPage=sensorState.page;
                            const current=()=>currentRound() &&
                                sensorVisit===visit && selectedPage===sensorState.page && !showSet && PAGES[page]==='sensors' &&
                                Date.now()>=sensorSeen && Date.now()-sensorSeen<1500 && link.available && !shareState().shared &&
                                !(logger&&logger.rec) && !(pulls&&pulls.active()) && !(faults&&faults.busy) &&
                                !(lights&&(lights.running||lights.finding)) && !tuneBusy();
                            await observations.step(rd,Sensors.visibleKeys(selectedPage),token+'/'+visit+'/'+selectedPage,current,
                                recordObservation,()=>telemetry.clock());
                            continue;
                        }
                        if (k === 'lmv') { await readLmv(token); continue; }
                        if (k === 'ethanol' && !telemetry.fresh(k)) ethanolConfirmed.clear();
                        const attempt=k==='ethanol'?{}:null;
                        let v = k === 'ethanol' ? await readReportedEthanol(rd, dme.ethanol, ethanolConfirmed,attempt) : k === 'boost' ? await readBoost(currentRound) : k === 'boost2' ? await readBoost2(currentRound) : k === 'misfire' ? await readMisfire() : PAIR[k] ? await readPair(k, currentRound) : await rd.value(k, dme[k]);
                        if (!currentRound()) { ethanolConfirmed.clear(); break; }
                        if (k === 'oil' && Date.now() - oilCarT < 15000 && telemetry.fresh('oil') && telemetry.state('oil').source === 'Vehicle signal') continue;      // the car's own value came meanwhile
                        const selected = k==='boost2' ? boost2List[rd.pick.boost || 0] :
                            Array.isArray(dme[k]) ? dme[k][rd.pick[k] || 0] : null;
                        if (k==='hpfp' && v!==null && selected && selected.did==='F459'){
                            v=baroEstimated()?null:v-selected.offset-baro/100;
                            if(v!==null && v<0)v=null;
                        }
                        if (k === 'throttle' && Date.now() - pedalAt < 2000 && telemetry.fresh('throttle') && telemetry.state('throttle').source === 'Accelerator pedal') continue;
                        const decoded = Number.isInteger(rd.pick[k]) && Powertrain.decodedSource(k,selected,!baroEstimated());
                        const source = decoded || (k === 'ethanol' ? (selected && selected.obd ? 'Engine-reported (OBD)' : 'Engine-reported (DME)') :
                            k === 'egs' ? 'Gearbox unit' :
                            k === 'lpfp' && selected ? 'Engine unit (' + DidReader.label(selected) + ')' :
                            ['boost', 'boost2', 'boostCtl'].includes(k) && baroEstimated() ? 'Engine unit (baro estimated)' : 'Engine unit');
                        if (v === null) {
                            fuelFail[k] = (fuelFail[k] || 0) + 1;
                            const list = PAIR[k] ? PAIR[k] : [k === 'boost' ? 'boostDme' : k];
                            if (attempt) {
                                const status=failureStatus(attempt.replies);
                                telemetry.fail(k,status,attempt.zero && status==='UNAVAILABLE' ?
                                    'Zero unconfirmed' : 'DME / OBD candidates');
                            } else for (const key of list) telemetry.fail(key,readFailure(k),source);
                            continue;
                        }
                        fuelT[k] = Date.now(); fuelFail[k] = 0;
                        if(k==='lambda' && recording)recording.mixtureLimited=false;
                        if (k === 'misfire') { logRaw('misfires', v); live.misfire = v; telemetry.update('misfire', v, source); lastCar = Date.now(); remember(['misfire']); }
                        else if (k==='boostCtl') {
                            for(const role of ['target','actual']){
                                const key=role==='target'?'boostTarget':'boostActual', info=v[role+'Info'];
                                if(v[role]===null)telemetry.fail(key,info?'UNAVAILABLE':readFailure(key),
                                    info?'Barometer unavailable':'Engine pressure unavailable');
                                else put(key,v[role],info.source,{at:info.at,pressure:info});
                            }
                        }
                        else if (PAIR[k]) { put(PAIR[k][0], v.target, source, { at: v.targetAt }); if (v.actual !== null) put(PAIR[k][1], v.actual, source, { at: v.actualAt }); else telemetry.fail(PAIR[k][1], readFailure(PAIR[k][1]), source); }
                        else put(k === 'boost' ? 'boostDme' : k, v, source, k === 'throttle' ? { ttl: 3000 } : undefined);
                    }
                    // Keep existing channels, logger and gearbox reads ahead of
                    // any qualified additions. A pressure pair needs two slots.
                    if(qmKeys && fast && !logging && !sharing && !pulling && channels.refresh()){
                        const current=()=>currentRound() && dmeReady() && !showSet && PAGES[page]==='qm' &&
                            Date.now()>=qmSeen && Date.now()-qmSeen<1500 &&
                            !(logger && logger.rec) && !(pulls && pulls.active()) &&
                            !(faults && faults.busy) && !(lights && (lights.running || lights.finding)) &&
                            !tuneBusy() && !(xmasAt && Date.now()-xmasAt<QMXmas.MS);
                        await channels.dashboard(dashBase,dashSchedule,keys,current);
                    }
                }
            } catch (e) { log.warn('engine unit poll: ' + e); }
            fuelBusy = false;
            if (!isActive()) return;
            fuelTimer = timers.later(pollFuel, sharing ? (fast ? 900 : 5000) : pulls && pulls.active() ? 20 : fast || mixtureDemand || monitorDue ? Schedule.DASH_WAIT_MS : 5000);     // during a pull: as fast as the link goes (sharing: gently)
        }
        /** Page opened: don't wait for the slow timer. */
        const kickFuel = () => { if (isActive() && !fuelBusy && Date.now() - fuelLast > Schedule.KICK_MS) { timers.clear(fuelTimer); fuelTimer = timers.later(pollFuel, 0); } };
        /** Why a fuel value is missing, for its tile. */
        function readFailure(k) {
            const candidates = dme[PAIR[k] ? PAIR[k][0] : k];
            return failureStatus(Array.isArray(candidates) ? candidates.map(c=>rd.raws[rd.key(c)]) : []);
        }
        function fuelWhy(k) {
            const state = telemetry.state(k === 'boost' ? 'boostDme' : PAIR[k] ? PAIR[k][0] : k);
            if (state.status === 'STALE') return 'Reading expired';
            if (k === 'ethanol' && !(dme.ethanol || []).length) return 'No engine ethanol reader';
            if (k === 'ethanol' && state.status === 'UNSUPPORTED') return 'Engine reads refused / tuner unknown';
            if (state.status === 'INVALID') return 'Reading failed validation';
            if (k === 'ethanol' && state.source === 'Zero unconfirmed') return state.source;
            if (!link.p) return 'no diagnostic link';
            if (!link.available) return 'diagnostic link down';
            // Never infer ethanol support from the reader's historical cache.
            if (k === 'ethanol') return 'No current engine reading';
            const r = k === 'misfire' ? Object.keys(rd.raws).filter((x) => /MID A2|F6A2/.test(x)).map((x) => rd.raws[x])
                : (dme[PAIR[k] ? PAIR[k][0] : k] || []).map((c) => rd.raws[rd.key(c)]).filter(Boolean);
            if (!r.length) return 'reading...';
            // plain words on the tile; the reply codes are in the log
            if (r.every((x) => /NRC 31|NRC 11|NRC 12/.test(x.why))) return 'not available on this car';
            if (k === 'misfire' && misMode === null) return 'not available on this car';
            return /NRC|refused|reply/.test(r[0].why) ? 'no reading from the engine unit' : r[0].why || 'no data';
        }

        // 1 Hz history sampler for the thermal traces
        timers.every(() => {
            const d = data();
            const fuelOk = (k) => telemetry.fresh(k);
            Object.keys(hist).forEach((k) => {
                let v = d[k] == null ? null : d[k];
                const fk = GROUP[k] && PAIR[GROUP[k]] ? GROUP[k] : k;
                if (FUEL.indexOf(fk) >= 0 && !fuelOk(k)) v = null;
                if (k === 'iatRise') v = fuelOk('iat') && G.isNum(d.iat) && G.isNum(d.ambient) ? d.iat - d.ambient : null;
                hist[k].push(v); if (hist[k].length > HIST_SEC) hist[k].shift();
            });
        }, 1000);

        /* ---------- units ---------- */
        const T = c => Units.convert(c,'tempUnit',settings);
        const tU = () => Units.unit('tempUnit',settings);
        const pressU = () => PRESS[Units.get('pressUnit',settings)] || PRESS.psi;
        const P = (b) => (b == null ? null : b * pressU()[0]);
        const pU = () => pressU()[1];
        const V = (k) => (k == null ? null : Units.convert(k,'speedUnit'));

        /* ---------- drawing ---------- */
        // the app's one look: M Sport (the BMW M cluster's style: M blue / red / white on navy glass, Michroma numbers and Inter text,
        // the plain-white QM badge). The kit theme setting stays hidden and is held on QM M Sport (a theme picked
        // before, QM Gold included, is set back).
        const applyStyle = () => {
            QMStyle.enable(true); QMFont.enable(true);
            if (settings.get('theme') !== 'qm_msport') settings.set('theme', 'qm_msport');
        };
        applyStyle();
        const normalizeDashboardLayout = () => {
            const value = settings.get('playLayout'), valid = QM.normalizeLayout(value);
            if (value !== valid) { debug.event('invalidSetting'); settings.set('playLayout', valid); }
        };
        const presentationKeys = ['appearanceAccent', 'displayProfile', 'shiftIndicator', 'dashGaugePhantom', 'dashGaugeApex', 'dashGaugeVelocity', 'dashGaugeStealth', 'dashGaugeCircuit'];
        for (const field of ctx.spec.settings) {
            if (field.type==='choice' && field.group==='Appearance' && !presentationKeys.includes(field.key)) presentationKeys.push(field.key);
        }
        const presentationSpecs = new Map((ctx.spec.settings || []).filter((spec) => presentationKeys.includes(spec.key)).map((spec) => [spec.key, spec]));
        function normalizePresentation(key) {
            const spec = presentationSpecs.get(key); if (!spec) return;
            if (!spec.options.some((option) => (Array.isArray(option) ? option[0] : option) === settings.get(key))) { debug.event('invalidSetting'); settings.set(key, spec.default); }
        }
        normalizeDashboardLayout();
        presentationKeys.forEach(normalizePresentation);
        QM.setAccent(settings.get('appearanceAccent'));
        onSetting((k) => { if (k === 'theme') applyStyle(); });
        onSetting((k) => { if (k === 'playLayout') normalizeDashboardLayout(); });
        onSetting((k) => { if (presentationSpecs.has(k)) normalizePresentation(k); if (k === 'appearanceAccent') QM.setAccent(settings.get(k)); });
        // (the Engine page made way for Live view: a page saved as engine opens Live view)
        const pageIdx = (v) => Math.max(0, PAGES.indexOf(v === 'engine' ? 'live' : v));
        let page = pageIdx(settings.get('page'));

        /** G20-style frame: tab bar with the page names along the top. */
        const TAB_NAMES = () => ['Dash', 'Exhaust & Tune', 'Live view', 'Thermals', 'Fuel & ignition', 'Datalogger', 'Tune Analyser', 'Fault codes', 'Sensors'].concat(mixOn() ? ['Fuel mix'] : []).concat(['Support']);
        const SIDE_ITEMS = () => [['DASH', 'dash'], ['EXHAUST', 'exhaust'], ['LIVE', 'turbo'], ['THERMALS', 'thermal'], ['FUEL', 'fuel'], ['LOGGER', 'logger'], ['TUNE', 'tune'], ['FAULTS', 'faults'], ['SENSORS', 'engine']]
            .concat(mixOn() ? [['MIX', 'mix']] : []).concat([['SUPPORT', 'support'],['SETTINGS', 'settings']]).map((a) => ({ name: a[0], icon: a[1] }));
        /*
         * The design's page rail on the left (qm_side.js), in the room iDrive 8 leaves left of the centred page;
         * null where there is no such room (or setting sideNav off): the tabs along the top then.
         */
        const SIDE_W = 132;
        function sideRoom(cv) {
            if (settings.get('sideNav') === false || settings.get('dashFull') === false) return null;
            if (ctx.display && ctx.display.sheet) return side;     // (the settings open: as it was)
            const pl = cv.place;
            if (!pl || !pl.full || !(pl.scale > 0)) return null;
            const mL = Math.floor(pl.ox / pl.scale);
            if (mL < (ctx.display && ctx.display.headOff ? 60 : 100)) return null;     // (some give, so it doesn't flip back and forth)
            const w = Math.min(SIDE_W, mL), ext = Math.max(0, Math.min(200, cv.extra || 0));
            return { w, mL, s: pl.scale, oy: pl.oy, W: Math.floor(pl.w / pl.scale), bottom: G.BOTTOM + ext };
        }
        let side = null;
        function drawSidePage(cv) {
            if (!side) return;
            cv.xf(side.s, 0, side.oy);
            QMSide.drawSide(cv, G, { w: side.w, top: G.TOP, bottom: side.bottom, items: SIDE_ITEMS(), sel: showSet ? pageCount() : page, logoTap: xmasTap, focus: (function () { const m = /^tgt:side\.(\d+)$/.exec(ctx.display && ctx.display.focusKey || ''); return m ? +m[1] : -1; })(),   // the icon the controller is on (the kit's display keeps it)
                offX: -side.mL, glow: settings.get('logoSweep') !== false, chip: !isActive() ? 'INACTIVE' : shareState().shared ? 'OBD SHARED' : '',
                pick: (i) => {
                    QMMotion.pulse('rail.' + i);     // the press answers on the icon (qm_side.js)
                    if (i >= pageCount()) { showSet = true; return render(); }   // SETTINGS: the QM settings page
                    showSet = false; page = i; return render();
                } });
            cv.xf();
        }
        function header(cv, t) {
            // with the rail the kit shows no header (app.json "header": false); its tabs come back over the settings
            G.frame(cv, t, TAB_NAMES(), page, [!isActive() && { text: 'INACTIVE' }, shareState().shared && { text: 'OBD SHARED' }]);
            const tabCount = TAB_NAMES().length, compact = !side && tabCount > 6, sh = shareState().shared;
            // Nine standard pages (ten with Fuel mix) fill the compact header.
            // Keep every tab and badge legible; the dashboard itself has its
            // HEZIFIED mark and the side rail keeps its logo interaction.
            if (!cv.chrome && !(compact && (sh || tabCount >= 9))) QM.drawBrand(cv, t, 1576 - (!isActive() ? 138 : 0) - (sh ? 168 : 0), G, compact);
        }

        /** Power in kW: { kw, calc } (calc = estimated from torque x rpm, no sport-display data). */
        let sportOk = Activity.sportGuard(), unreliablePower = false;
        function power(d) {
            const trustedSport=sportOk(d,telemetry.clock());
            if (!unreliablePower && sportOk.latched()) {
                unreliablePower = true; delete peak.power; log.warn('Sport power inconsistent, using estimate');
            }
            const useSport = trustedSport && !unreliablePower && settings.get('powerSource') !== 'calc' && G.isNum(d.powerPct);
            if (useSport) return { kw: d.powerPct / 100 * settings.get('maxPower'), calc: false };
            return { kw: G.isNum(d.powerCalc) ? d.powerCalc : null, calc: true };
        }
        const PW = (kw) => (G.isNum(kw) ? Units.convert(kw,'powerUnit') : null);
        const pwU = () => Units.unit('powerUnit',settings);
        // torque: the car sends Nm; lb-ft or kgm on request (1 Nm = 0.737562 lb-ft = 1 / 9.80665 kgm)
        const TQ = (nm) => (G.isNum(nm) ? Units.convert(nm,'torqueUnit') : null);
        const tqU = () => Units.unit('torqueUnit',settings);
        /**
         * End of the torque bar. kgm: the "Torque gauge max (kgm only)" setting as it is (40 = a 0-40 kgm bar);
         * its default 100 is the Nm scale's end in kgm (900 Nm = 91.8 kgm, rounded up), as before this setting.
         * Nm / lb-ft: as the original app, 900 Nm in the unit shown, rounded up (the setting is ignored).
         */
        function tqScale() {
            if (settings.get('torqueUnit') === 'kgm') {
                const m = settings.get('maxTorqueKgm') || 100;
                return { max: m, niceMax: false, step: m <= 25 ? 5 : m <= 50 ? 10 : 20 };
            }
            return { max: TQ(900), niceMax: true };
        }

        /**
         * { letter, num, est } for the gear readout, or null without any gear information.
         * P / R / N come from the selector position: the gear field says N_OR_P for both P and N,
         * and while stopped in D (no gear engaged yet) it says N_OR_P too - that shows as D.
         */
        function gearText(d) {
            const st = d.stage, m = d.gearMode || d.program;
            if (st === 'P' || st === 'R' || st === 'N') return { letter: st, num: '', est: false };
            let g = d.gear, est = false;
            if (!G.isNum(g)) { g = d.gearGuess; est = true; }
            const letter = m === 'S' || m === 'M' ? m : 'D';
            if (!G.isNum(g)) return st === 'D' ? { letter, num: '', est: false } : null;
            if (g < 0) return { letter: 'R', num: '', est };
            if (g === 0) return st === 'D' ? { letter, num: '', est } : { letter: m === 'P' ? 'P' : 'N', num: '', est };
            return { letter, num: String(g), est };
        }

        /** Speed + gear card; tall = the full-height card of the Engine page without boost. */
        function speedCard(cv, t, d, x, y, w, h) {
            const tall = h > 300, sz = tall ? 150 : 96, gz = tall ? 230 : 120;
            const p = G.panel(cv, t, x, y, w, h, 'Speed');
            const sp = V(G.hold('speed', d.speed, 1000 / settings.get('speedRate'))), sy = tall ? y + 220 : y + 160;
            const sw = cv.text(G.fmt(sp, 0), x + 22, sy, sz, sp == null ? t.dim : t.text, { font: 'num' });
            cv.text(Units.unit('speedUnit',settings), x + 30 + sw, sy, tall ? 34 : 26, t.dim);
            // gear: D / S / M + number (R, N, P alone)
            const gr = gearText(d), gy = tall ? p.y + p.h - 30 : y + 162;
            if (gr) {
                const nw = gr.num ? cv.text(gr.num, x + w - 24, gy, gz, t.text, { align: 'right', font: 'gear' }) : 0;
                cv.text(gr.letter, x + w - 28 - nw, gy, gz, gr.letter === 'M' ? t.crit : gr.letter === 'S' ? t.accent : t.dim, { align: 'right', font: 'gear' });
                if (gr.est) cv.text('Est.', x + w - 24, y + 36, 22, t.dim, { align: 'right', font: 'bold', spacing: 0.3 });
            }
        }

        /** The rpm the cold zone starts at while the oil is cold (setting coldZone), or null. */
        function coldZone(oil, red) {
            if (settings.get('coldZone') === false || !G.isNum(oil) || oil >= 80 || !G.isNum(red)) return null;
            const cold = Math.min(engine.value('coldLimit', { diesel: 3000, petrol: 4500 }), red);
            const z = Math.round((cold + (red - cold) * G.clamp((oil - 30) / 50, 0, 1)) / 50) * 50;
            return z < red ? z : null;
        }

        const sampleTrace = Instruments.history(), started = telemetry.clock();
        const Appearance = require('./hz_appearance');
        const startup = require('./hz_startup').create(settings,()=>telemetry.clock(),started);
        function visualState(d,cluster,selected) {
            const layout = selected || settings.get('playLayout');
            const display=ctx.display;
            const night=display && typeof display.isNight==='boolean' ? display.isNight : null;
            const appearance=Appearance.settings(settings,night,!!cluster);
            return Object.assign(Instruments.presentation(settings,layout), {
                appearance, contrast:appearance.contrast,
                studioFor:name=>require('./hz_studio').settings(settings,name),
                graph:sampleTrace(d,telemetry.clock(),settings.get('traceChannel'),settings.get('traceWindow'),false),
                intro:cluster||!isActive()||stopAllOn||showSet?1:startup.intro(d.speed)
            });
        }
        function drawQmPage(cv, t, d, trial) {
            if (settings.readFailure && !trial) {
                const x = side ? 880 : 800;
                cv.text('HEZIFIED paused', x, 214, 42, '#ffffff', {align:'center',font:'bold'});
                cv.text('Saved settings could not be read. Changes are locked.', x, 283, 27, '#ffc977', {align:'center'});
                cv.text(settings.backupSaved ? 'Original file kept. A backup was saved.' :
                    'Original file left unchanged. No backup confirmed.', x, 334, 25, '#ffffff', {align:'center'});
                cv.text('Contact support before resetting or reinstalling.', x, 390, 24, '#ffffff', {align:'center'});
                return;
            }
            const selected=trial||settings.get('playLayout');
            if(!trial) qmSeen = Date.now();
            // keep the transfer-case (front-axle torque) read alive while the Dash's xDrive card is showing
            if (!trial && QM.rightIsXdrive()) chassisSeen = Date.now();
            if (!trial) kickFuel();
            const pk = trial ? {} : peak;
            ["boost", "torque"].forEach((k) => raise(pk, k, d[k]));
            const output=power(d);
            raise(pk, 'power', output.kw);
            const pu = Units.get('pressUnit',settings), bm = BOOST_MAX[settings.get('boostMax')] || BOOST_MAX['2.55'];
            const dashData = Object.assign({}, d, { boostTarget: Pressure.overlay(d) });
            try { QM.drawQm(cv, t, Object.assign({},dashData,{misfire:misShown(d.misfire,true).counts}), Object.assign({}, visualState(d,false,selected), {
                G, P, pU: pU(), pDec: pressU()[2], T, tU: tU(), V, vU: Units.unit('speedUnit',settings),
                red: engine.redline(), max: engine.scaleMax(), boostMax: pu === 'psi' ? bm[1] : pu === 'kpa' ? bm[2] : bm[0],
                pro:Pro.settings(settings,selected), gearText, peakBoost: settings.get('peaks') && G.isNum(d.boost) ? pk.boost : null, xd: xdriveSplit(d),
                shiftCall: pulls && settings.get('pullCoach') !== false ? pulls.call() : null,
                displayProfile: settings.get('displayProfile'), gaugeChoice: settings.get('dashGauge' + String(selected).replace(/^./, (c) => c.toUpperCase())), shiftIndicator: settings.get('shiftIndicator'),
                peakPower: settings.get('peaks') && G.isNum(output.kw) ? PW(pk.power) : null, peakTorque: settings.get('peaks') && G.isNum(d.torque) ? TQ(pk.torque) : null,
                powerMax: PW(settings.get('maxPower')), torqueMax: tqScale().max,
                playLayout: selected,
                oilWarn: settings.get('oilWarn'), coldLimit: coldZone(d.oil, engine.redline()), powerEstimated: output.calc,
                torque: TQ(d.torque), torqueU: tqU(), power: PW(output.kw), powerU: pwU(),
                full: !trial && settings.get('dashFull') !== false, left: side ? side.w : 0, dy: QMMotion.dy(),
            })); } catch(e) { debug.event('layoutFailed',e);throw e; }
        }

        /* ---- Exhaust & Tune (qm_exhaust.js): the flap and the MHD tune ---- */
        const liveRpm = () => (!isActive() || !telemetry.fresh('rpm') || !G.isNum(live.rpm) ? null : live.rpm);
        const flap = new FlapController(ctx);
        powertrainIdentity = () => flap.ident;
        // Reuse only already available identification. Never trigger detection,
        // arm a control, read a VIN or assume a family from the display type.
        channels = DmeChannels.create(rd,()=>telemetry.clock(),(key,value,status,source,at)=>{
            if(value===null){delete live[key]; telemetry.fail(key,status,source);}
            else put(key,value,source,{at});
        },()=>flap.ident);
        link.on('available',available=>{ if(!available) channels.reset(); });
        // (Stop all: the flap only ever goes back to the car, whoever asks - a press, the driving-mode link, the hold)
        const setMode0 = flap.setMode.bind(flap);
        flap.setMode = (m) => (!isActive() || stopAllOn && m !== 'OEM' ? Promise.resolve(flap.state) : setMode0(m));
        const tune = new TuneControl(ctx, { rpm: liveRpm });
        tuneBusy = () => tune.busy || !!(flap.state && flap.state.busy);       // (the fuel poll steps aside for a flap command too)
        const autoFlap = new AutoFlap({ controller: flap, get: (k) => settings.get(k), set: (k, v) => settings.set(k, v), rpm: liveRpm, log, onChange: () => {} });
        let flapAngle = 0.18;
        const flapPress = (mode) => () => (!isActive() || !flap.armedSetting || stopAllOn && mode !== 'OEM' ? Promise.resolve() : autoFlap.press(mode)).catch((e) => log.warn('flap: ' + (e && e.message || e)));
        const tuneAct = (fn) => () => (!isActive() || settings.get('tuner') !== 'mhd' || stopAllOn ? Promise.resolve() : fn()).catch((e) => log.warn('tune: ' + (e && e.message || e)));
        const exActs = {
            oem: flapPress('OEM'), open: flapPress('OPEN'), close: flapPress('CLOSED'), drive: flapPress('DRIVE'),
            map: (n) => tuneAct(() => tune.setMap(n)), cooling: (on) => tuneAct(() => tune.setCooling(on)),
        };
        /*
         * Steering-wheel shortcut (qm_wheel.js, Off unless turned on in Settings): hold the cruise Cancel key and QM
         * switches the exhaust flap or the MHD map, Sport on / back (experimental), starts / stops (or marks) a log, Max
         * Cooling, the cabin light, the boost light, the cluster widget or the HUD. Only while the car's live data is there (ignition on), never
         * while Stop all is on; the flap and the map go through the same presses as the screen's buttons.
         */
        /*
         * Sport on / back (wheel action 'sport', experimental): the car's own driving-mode switch, as its button does
         * (FES fesVehicleDynamicSwitchHMI, the setter the MGU App Kit's eDrive uses for a plug-in hybrid's modes). The
         * mode asked for is written in the form the car reports its modes in (a number, a PHEV_ name or a name), and
         * the way back is the mode the car was in before, exactly as it reported it.
         */
        let fesSub = null, sportBack = null;
        const isSport = (m) => { const n = Number(m); return m != null && (String(m).trim() !== '' && !isNaN(n) ? (n >= 1 && n <= 3) || n === 15 || n === 16 || n === 23 || n === 28 : /SPORT|BOOST/i.test(String(m))); };
        const sportValue = (m) => { const n = Number(m); return m != null && String(m).trim() !== '' && !isNaN(n) ? (n >= 15 ? 15 : 1) : /^PHEV_/.test(String(m)) ? 'PHEV_SPORT_STANDARD' : 'SPORT_DYNAMIC'; };
        async function sportToggle() {
            if (!fesSub || !fesSub.proxy || typeof ctx.signals.set !== 'function') return 'drive mode: not reachable on this car';
            if (driveNow == null) return 'drive mode: the car has not reported one yet';
            // the way back: the mode before; after a restart in Sport (not known), Comfort when the car reports numbers
            const n = Number(driveNow), plain = String(driveNow).trim() !== '' && !isNaN(n) && n >= 1 && n <= 3;
            const on = isSport(driveNow), target = on ? (sportBack != null && !isSport(sportBack) ? sportBack : plain ? 4 : null) : sportValue(driveNow);
            if (target == null) return 'already in Sport (changed by hand: use the car\'s button)';
            if (!on) sportBack = driveNow;
            const before = driveNow;
            await ctx.signals.set(fesSub.proxy, 'fesVehicleDynamicSwitchHMI', {
                operationTargetModeDrivingExperience: target,
                operationSetupStartUpModusDrivingExperience: 'SIGNAL_UNBEFUELLT',
                operationUpdateTargetModusDrivingExperience: 3,
            }, 4000);
            log.info('wheel: drive mode ' + driveNow + ' -> ' + target);
            await new Promise((r) => timers.later(r, 2500));
            if (isSport(driveNow) !== on) { if (on) sportBack = null; return on ? 'Sport off' : 'Sport on'; }
            return driveNow !== before ? 'the car went to another mode' : 'the car did not change mode';
        }
        const FLAP_NEXT = { flap: { OPEN: 'OEM' }, flapClose: { CLOSED: 'OEM' }, flapCycle: { OEM: 'OPEN', OPEN: 'CLOSED', CLOSED: 'OEM' } };
        const wheel = new (require('./qm_wheel').Wheel)({signals:ctx.signals, log, settings:serviceSettings}, {
            stopped: () => !isActive() || stopAllOn,
            window: () => { if (!isActive()) return false; const d = data(); return typeof d.speed === 'number' || typeof d.rpm === 'number'; },
            fire: async (action) => {
                if (stopAllOn) return null;
                if (action === 'map') {
                    if (!tune.armed) return 'MHD is off in Settings';
                    const a = +settings.get('wheelMapA') || 1, b = +settings.get('wheelMapB') || 2, n = tune.map === a ? b : a;
                    await tune.setMap(n);
                    return 'map ' + n;
                }
                // the rest: the datalogger, Max Cooling and switches from Settings (each held press flips it)
                if (action === 'log') {
                    if (!logger) return null;
                    if (logger.rec) { logger.stop(); return 'log saved'; }
                    logger.start(); return logger.rec ? 'recording' : 'log could not start';
                }
                if (action === 'logMark') {
                    if (!logger) return null;
                    if (!logger.rec) { logger.start(); return logger.rec ? 'recording' : 'log could not start'; }
                    logger.mark(); return 'marked';
                }
                if (action === 'cooling') {
                    if (!tune.armed) return 'MHD is off in Settings';
                    const on = tune.cooling !== 'ON';
                    await tune.setCooling(on);
                    return 'Max Cooling ' + (on ? 'on' : 'off');
                }
                if (action === 'sport') return sportToggle();
                const FLIP = { boostLight: ['ambientBoost', false, true], clusterWidget: ['clusterWidget', 'off', 'on'], hud: ['hud', 'off', 'on'] };
                if (FLIP[action]) {
                    const [k, off, on] = FLIP[action], now = settings.get(k), next = now === on ? off : on;
                    settings.set(k, next, 'user');
                    return k + ' ' + (next === on ? 'on' : 'off');
                }
                if (action === 'cabin') {     // the cabin light off, or back to the mode it had (one colour the first time)
                    const m = settings.get('cabinMode');
                    if (m && m !== 'off') { settings.set('wheelCabinLast', m, 'app'); settings.set('cabinMode', 'off', 'user'); return 'cabin light off'; }
                    settings.set('cabinMode', settings.get('wheelCabinLast') || 'solid', 'user'); return 'cabin light on';
                }
                if (!flap.armedSetting) return 'Exhaust control is off';
                const T = FLAP_NEXT[action] || FLAP_NEXT.flap, cur = autoFlap.desired || 'OEM';
                const next = T[cur] || (action === 'flapCycle' ? 'OPEN' : action === 'flapClose' ? 'CLOSED' : 'OPEN');
                await autoFlap.press(next);
                return 'exhaust ' + (next === 'OEM' ? 'to the car' : next.toLowerCase());
            },
        });
        wheelView = () => wheel.view();

        /* ---- Datalogger (qm_logger.js): records in the background, the screen open or not ---- */
        logger = new QMLog.Logger({ dir: ctx.dataDir, settings, log, powertrain, usbDisabled:!!(ctx.session && ctx.session.isolated), active:isActive });
        // Pull Report + Ghost (qm_pull.js): full-throttle pulls graded, the best per gear run as a ghost
        pulls = new QMPull.PullCoach({ dir: ctx.dataDir, log });
        if (settings.get('pullReset') === true) { pulls.reset(); settings.set('pullReset', false); }
        onSetting((k) => { if (k === 'pullReset' && settings.get('pullReset') === true) { pulls.reset(); settings.set('pullReset', false); log.info('pull: best pulls cleared'); } });
        function feedLog() {
            if (!isActive()) return;
            try {
                const d = data(), now = Date.now(), gr = gearText(d);
                logger.feed(d, gr, now);
                if (settings.get('pullCoach') !== false) { const red = engine.redline(); pulls.feed(d, gr && gr.num != null && gr.num !== '' ? Number(gr.num) : null, now, { red, cold: coldZone(d.oil, red), mode: d.gearMode || d.program || null }); }
            } catch (e) { log.warn('logger: ' + e.message); }
        }
        const supportInput = () => ({
                layout: settings.get('playLayout'), profile: settings.get('displayProfile'),
                active: isActive(), session:deviceStatus(),
                renderer: !!(ctx.display && ctx.display.gpu && ctx.display.gpu.ready),
                cluster: !isActive() ? 'off' : clusterOut && clusterOut.health ? (clusterOut.health() || { state: 'off' }).state : 'waiting',
                freshness: data().freshness
            });
        if (settings.get('betaFeedback')) settings.set('betaFeedback',false);
        onSetting(k=>{
            if(k==='betaFeedback' && settings.get(k)===true){
                support.exportLocal(supportInput());
                settings.set(k,false);
            }
        });
        const presentationEdit = () => !isActive() || data().speed === 0;
        const presentationHint = () => !isActive() || G.isNum(data().speed) ? '' : 'Waiting for vehicle speed';
        const profiles = require('./hz_profiles').create(settings,ctx.dataDir,presentationEdit);
        const ProfilePage = require('./hz_profile_page');
        let profilePage=null,studioPage=null,unitPage=null;
        const Designer=require('./hz_designer');
        function studioPreview(id,q) {
            const d=data(),g=gearText(d),pu=Units.get('pressUnit',settings),bm=BOOST_MAX[settings.get('boostMax')]||BOOST_MAX['2.55'];
            const s=Object.assign({},d,Instruments.presentation(settings,id),{
                playLayout:id,studio:q,contrast:Appearance.settings(settings,ctx.display && ctx.display.isNight,false).contrast,
                speed:V(d.speed),vUnit:Units.unit('speedUnit',settings),gear:g?(g.est?'~':'')+(g.num||g.letter):'',
                boost:P(d.boost),boostTarget:P(Pressure.overlay(d)),
                boostMax:pu==='psi'?bm[1]:pu==='kpa'?bm[2]:bm[0],pUnit:pU(),tUnit:tU(),
                red:engine.redline(),max:engine.scaleMax(),coldLimit:coldZone(d.oil,engine.redline())
            });
            s.alarm=require('./hezified_layout').warning(s);
            return s;
        }
        const clusterDiagnostics = () => clusterOut && clusterOut.diagnostics ? clusterOut.diagnostics() : null;
        const reports = require('./hz_reports').create({dir:ctx.dataDir,logger,debug,
            allowed:()=>!closed && !stopAllOn && !(ctx.panic && ctx.panic.on) &&
                (!isActive() || (standing() && live.speed===0 && bad.speed===undefined)),
            active:()=>isActive() && !!ctx.session && !ctx.session.isolated});
        if(ctx.onShutdown)ctx.onShutdown(reports.close);
        function restoreCluster() {
            const off = { clusterTheme7:'car', clusterWidget:'off', hud:'off', clusterGuide:'off', popups:false, pullPopup:false, popupStart:false };
            for (const k of Object.keys(off)) settings.set(k,off[k],'user');
            if (clusterOut) clusterOut.suspend();
            return 'Factory display requested';
        }
        let healthPage = null, initializedAt = 0, recoveredAt = 0, healthCache = null;
        const Health = require('./hz_health');
        function settingsContent(cv,t,ui,lay) {
            if(unitPage){
                const state=unitPage;
                return require('./hz_unit_page').draw(cv,state,ui,Object.assign({top:G.TOP},lay),render,
                    ()=>{unitPage=null;return render();},()=>showSet&&unitPage===state);
            }
            if(studioPage){
                const draft=studioPage;
                return Designer.draw(cv,draft,ui,Object.assign({top:G.TOP},lay),render,saved=>{
                    studioPage=null;
                    if(saved){showSet=false;page=0;}
                    return render();
                },()=>showSet&&studioPage===draft);
            }
            if (profilePage) return ProfilePage.draw(cv,profilePage,profiles,ui,Object.assign({top:G.TOP},lay),
                render,()=>{profilePage=null;return render();});
            if (!healthPage) return QMSet.drawSettings(cv,t,G,ui,lay);
            const now = Date.now();
            if (!healthCache || now < healthCache.at || now - healthCache.at >= 500) {
                const gpu = ctx.display && ctx.display.gpu;
                healthCache = {at:now, build:require('./hz_build').label(ctx.spec), version:ctx.spec.version, platform:platform(),
                    screen:gpu && gpu.ready ? gpu.screen : null, surface:cv.place || {w:W,h:H},
                    uptime:telemetry.clock()-started, initializedAt, recovery:Math.max(recoveredAt, subscriptions.lastRecovery()),
                    timers:timers.size(), status:deviceStatus(), cluster:clusterDiagnostics(), debug:debug.checkpoint(true),
                    signals:subscriptions.snapshot(), freshness:data().freshness,
                    readFailure:!!settings.readFailure, writeFailure:!!settings.writeFailure, memoryOnly:!!settings.memoryOnly,
                    invalidCurrentKey:settings.invalidCurrentKey, invalidHistoryKey:settings.invalidHistoryKey,
                    historyFailure:!!settings.historyFailure, settingsIssue:!!(settings.invalidSettings || settings.readFailure || settings.historyFailure)};
            }
            Health.draw(cv,healthPage,Object.assign({top:G.TOP},lay),healthCache,render,()=>{healthPage=null;return render();});
        }
        function drawSettingsPage(cv, t) {
            // The isolated layout editor can still open every historical
            // template. No preview can establish a vehicle capability.
            const ui = { settings, powertrain:ctx.session && ctx.session.isolated ? null : powertrain,
                state: setState, debug, reports, support:()=>support.snapshot(supportInput()),
                feedback:()=>support.exportLocal(supportInput()), feedbackStatus:support.status, trial:value=>{setState.trial=QM.normalizeLayout(value);}, presentationEdit, presentationHint, platform, deviceStatus, clusterDiagnostics, restoreCluster,
                retryCluster:()=>isActive() && clusterOut ? clusterOut.retry() : 'HEZIFIED inactive',
                splits,setUnits:profiles.setUnits,
                openUnits:()=>{if(showSet){unitPage={times:false,step:0};return render();}},
                openStudio:()=>{if(showSet&&presentationEdit()){studioPage=Designer.open(settings);return render();}},
                studioPreview,saveDesign:profiles.saveDesign,
                openProfiles:()=>{profilePage={index:0};return render();},
                openHealth: tab=>{ healthPage={tab,offset:0}; return render(); },
                previewDashboard: () => { showSet = false; page = 0; return render(); }, logger, ambient, cabin: cabin ? { snapshot:()=>cabin, status: () => cabin.status(), lookAgain: () => cabin.lookAgain() } : null, cluster: () => (clusterOut && clusterOut.health ? clusterOut.health() : null), wheel: () => (wheelView ? wheelView() : null), running: () => !isActive() ? { apps: [], tools: [], unavailable: true } : require('./qm_running').scan(), obd: () => (shareState().shared ? 'OBD shared with another tool' : ''), stopAll: () => (ctx.panic && ctx.panic.on ? 'ON (from ' + (ctx.panic.by === ctx.spec.id ? 'HEZIFIED' : ctx.panic.by) + '): press again to resume' : ''), openKit: () => { if (ctx.display && ctx.display.openSettings) ctx.display.openSettings(); } };
            if (!side) {
                settingsContent(cv,t,ui,{W:1600,bottom:G.BOTTOM});
                return;
            }
            { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
            settingsContent(cv, t, ui, { W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL });
            cv.xf();
        }
        /* ---- Fault codes (qm_faults.js): its own guarded link, opened on first use ---- */
        faults = new QMFaults.FaultScanner({ signals: ctx.signals, log, dataDir: ctx.dataDir,
            clearBlock: () => !isActive() || stopAllOn || (ctx.panic && ctx.panic.on) ? 'Vehicle diagnostics paused' :
                QMFaults.clearReason(telemetry, live, bad) });
        for (const name of ['scan','clearAll']) {
            const run = faults[name].bind(faults);
            faults[name] = async (...args) => {
                if (isActive() && !stopAllOn) return run(...args);
                faults.cancelClear(); faults.msg = 'Vehicle diagnostics paused'; return null;
            };
        }
        // Mirror the existing action guard without opening the diagnostic link.
        faults.paused = () => !isActive() || !!stopAllOn;
        const faultState = { page: 0 };
        function drawFaultsPage(cv, t) {
            if (side) {
                { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
                QMFaults.drawFaults(cv, t, G, faults, { W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL }, faultState);
                cv.xf();
            } else QMFaults.drawFaults(cv, t, G, faults, null, faultState);
        }
        let tuneSeen = 0;
        const tuneState = { sel: 0 };
        function drawTunePage(cv, t) {
            tuneSeen = Date.now();
            const list = pulls ? pulls.pulls() : [];
            if (list.length && tuneState.id !== list[0].report.id) { tuneState.id = list[0].report.id; tuneState.sel = 0; }    // a new pull: show it
            const paused = !isActive() || stopAllOn || settings.get('pullCoach') === false;
            const ui = { pulls: list, state: tuneState, paused, active: !paused && !!(pulls && pulls.active()), P, pU: pU(), T, tU: tU(), oil: data().oil };
            if (side) {
                { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
                QMTune.drawTune(cv, t, G, ui, { W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL });
                cv.xf();
            } else QMTune.drawTune(cv, t, G, ui);
        }
        const sensorState = { page: 0 };
        let sensorVisit = 0;
        let lastHoldView = null;
        const displayUnits = () => ({
            P, T, V, TQ, PW, pU: pU(), pDec: pressU()[2], tU: tU(), tqU: tqU(), pwU: pwU(),
            vU: Units.unit('speedUnit',settings)
        });
        function drawSensorPage(cv, t, d) {
            const now = Date.now();
            if (now - sensorSeen >= 1500 || sensorState.lastPage !== sensorState.page) {
                sensorState.lastPage = sensorState.page;
                sensorRound = 0;
                if (isActive() && !shareState().shared) kickFuel();
            }
            sensorSeen = now;
            const L = side && { W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL };
            if (side) { cv.xf(side.s, side.w * side.s, side.oy); QMGlass.frame(cv, L.W, G.TOP, side.bottom); }
            const visit = sensorVisit;
            Sensors.draw(cv, t, G, d, sensorState, L, Object.assign(displayUnits(), {
                drawTyres: shown('tyres') ? drawTyres : null,
                channels: logger.channels(), loggingChannels: Powertrain.rows.map(r=>r.id).concat('g'), render,
                current: () => !closed && !showSet && PAGES[page] === 'sensors' && sensorVisit === visit
            }));
            if (side) cv.xf();
        }
        function drawLoggerPage(cv, t, d) {
            loggerSeen = Date.now();
            if (side) {
                { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
                QMLog.drawLogger(cv, t, logger, G, { sample:d, units: displayUnits(), W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL });
                cv.xf();
            } else QMLog.drawLogger(cv, t, logger, G, { sample:d, units: displayUnits() });
        }
        /* ---- Lights (qm_lights.js): a tab on the Exhaust page, private property only ---- */
        // Convert only the UI note. The guarded module keeps its original
        // cutoff, status text, logs and control implementation.
        class DisplayLights extends QMLights.Lights {
            get note() { return Units.lightNote(super.note,settings); }
        }
        lights = new DisplayLights({ signals: ctx.signals, log, settings,
            stopped: () => !isActive() || stopAllOn,
            parked: () => { const d = data(); if (!isActive()) return null; return G.isNum(d.speed) ? d.speed < 1 : null; } });
        const lightsEnabled = lights.enabled.bind(lights);
        lights.enabled = () => isActive() && lightsEnabled();
        const exTab = { tab: 'exhaust' };
        const music = new QMMusic.Music({ lights, log, dataDir: ctx.dataDir });
        /** EXHAUST & TUNE | LIGHTS, top right of the page (slanted tabs as the rest of the app) */
        function exTabs(cv, W, top) {
            const items = [['EXHAUST & TUNE', 'exhaust'], ['LIGHTS', 'lights'], ['LIGHT MUSIC', 'music']], bw = [170, 104, 140];
            let x = W - 24 - 22 - bw[0] - bw[1] - bw[2] - 24;
            items.forEach((it, i) => {
                const on = exTab.tab === it[1], y = top + 14, h = 32;
                cv.quad([[x + 8, y], [x + bw[i] + 8, y], [x + bw[i], y + h], [x, y + h]], on ? '#f5b814' : '#24272c');
                cv.text(it[0], x + bw[i] / 2 + 4, y + 22, 14, on ? '#111111' : '#f4f0e6', { align: 'center', font: 'bold', spacing: 0.2 });
                if (typeof cv.target === 'function') cv.target(x + (side ? side.w - side.mL : 0), y, bw[i] + 8, h, () => { exTab.tab = it[1]; if (it[1] !== 'exhaust') lights.ensure(); }, 'ex.tab.' + it[1], 6, 8, null, on);
                x += bw[i] + 12;
            });
        }
        function drawExhaustPage(cv, t) {
            if (exTab.tab !== 'exhaust') {
                if (lights.enabled() && !(lights.lamps && lights.lamps.kind) && !lights.finding) lights.ensure();
                const W = side ? Math.max(1600, side.W - side.w) : 1600, lay = side ? { W, bottom: side.bottom, offX: side.w - side.mL } : null;
                if (side) { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
                if (exTab.tab === 'music') QMMusic.drawMusic(cv, t, G, music, lay); else QMLights.drawLights(cv, t, G, lights, lay);
                exTabs(cv, W, G.TOP + 18);
                if (side) cv.xf();
                return;
            }
            const v = flap.view(), armed = flap.armedSetting, tgt = armed ? QMEx.targetAngle(v) : 0.18;
            flapAngle += (tgt - flapAngle) * 0.25; if (Math.abs(tgt - flapAngle) < 0.003) flapAngle = tgt;
            v.angle = armed ? flapAngle : null;
            v.requested = armed ? autoFlap.desired : null;
            v.selected = armed ? autoFlap.selected() : null;
            v.note = armed ? autoFlap.note() : null;
            const ex = { flap: v, tune: tune.view(), armed, inactive: !isActive(), stopped: !!stopAllOn };
            if (side) {     // full screen, right of the rail
                { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
                QMEx.drawExhaust(cv, t, ex, exActs, G, { W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL });
                exTabs(cv, Math.max(1600, side.W - side.w), G.TOP + 18);
                cv.xf();
            } else { QMEx.drawExhaust(cv, t, ex, exActs, G); exTabs(cv, 1600, G.TOP + 18); }
        }
        // start: detect the engine unit (read-only), then lock its link to the exact flap / MHD writes (qm_guard.js)
        async function startControls() {
            await flap.start();
            if (flap.link && flap.link.diag) QMGuard.guard(flap.link.diag, log, QMGuard.WRITES);
            await tune.start(flap.link);
            if (flap.link && flap.link.onAvailable) flap.link.onAvailable((on) => isActive() && flap.refresh().then(() => tune.refresh()).then(() => (on ? autoFlap.linkUp() : null)).catch((e) => log.warn('flap link: ' + e)));
            log.info('Control setup complete');
        }
        subscriptions.register('de.bmw.infotainment.drivingexcitement.FES', {
            statusFESVehicleDynamicSwitchHMI: (s) => { driveNow = s ? s.actualValueModeDrivingExperience : null; const p = autoFlap.driveMode(s && s.actualValueModeDrivingExperience); if (p && p.catch) p.catch(() => {}); },
        }, null, sub => { fesSub = sub; });
        onSetting((key) => isActive() && Promise.resolve(FLAP_KEYS.indexOf(key) >= 0 && flap.refresh())
            .then(() => key === 'tuner' && tune.refresh()).then(() => autoFlap.settingsChanged(key))
            .catch((e) => log.warn('exhaust settings: ' + e)));

        function qmOpts() {
            const pu = Units.get('pressUnit',settings), bm = BOOST_MAX[settings.get('boostMax')] || BOOST_MAX['2.55'];
            return {
                G, P, pU: pU(), pDec: pressU()[2], T, tU: tU(), V, vU: Units.unit('speedUnit',settings),
                red: engine.redline(), max: engine.scaleMax(), boostMax: pu === 'psi' ? bm[1] : pu === 'kpa' ? bm[2] : bm[0],
                gearText, full: settings.get('dashFull') !== false, side: !!side,
            };
        }
        function drawRailsPage(cv, t, d) {
            try { QM.drawRails(cv, t, d, qmOpts()); } catch (e) { log.warn('rails: ' + (e && e.message || e)); }
        }

        /* Live view (qm_live.js): QM's turbo and port-injection drawings moving with the car, in place of the Engine page */
        const liveSt = { tab: 'turbo' };
        /** The engine unit's codes from the last fault scan (its own and the OBD ones), for the Live view's sensors. */
        function engineCodes() {
            const S = faults && faults.last;
            if (!S) return null;
            const codes = (S.pcodes || []).slice();
            S.ecus.forEach((e) => { if (e.addr === 0x12 || e.addr === 0x13) e.dtcs.forEach((x) => codes.push(String(x.code).toUpperCase())); });
            const min = Math.round((Date.now() - S.at) / 60000);
            return { codes, at: S.at, ago: min < 1 ? 'just now' : min < 60 ? min + ' min ago' : Math.round(min / 60) + ' h ago' };
        }
        function drawLivePage(cv, t, d) {
            liveSeen = engineSeen = Date.now();
            kickFuel();
            const v = Object.assign({}, d, { boostTarget: Pressure.overlay(d) });
            const o = { P, pU: pU(), pDec: pressU()[2], T, tU: tU(), baro: baroEstimated() ? 101.3 : baro, baroEstimated: baroEstimated(), port: null, portFitted: settings.get('portInjection') === 'fitted', sensorFaults: engineCodes(),
                lpWhy: !G.isNum(v.lpfp) ? fuelWhy('lpfp') : null, etWhy: !G.isNum(v.ethanol) ? fuelWhy('ethanol') : null };
            const now = Date.now() / 1000;
            if (side) {     // full screen, right of the rail
                { cv.xf(side.s, side.w * side.s, side.oy + QMMotion.dy() * side.s); QMGlass.frame(cv, Math.max(1600, side.W - side.w), G.TOP, side.bottom); }
                QMLive.drawLive(cv, now, v, liveSt, G, { W: Math.max(1600, side.W - side.w), bottom: side.bottom, offX: side.w - side.mL }, o);
                cv.xf();
            } else QMLive.drawLive(cv, now, v, liveSt, G, null, o);
        }

        function drawEngine(cv, t, d) {
            engineSeen = Date.now();
            if (boostFromDme() || boost2Wanted()) kickFuel();
            const red = engine.redline();
            const max = engine.scaleMax();
            const showPk = settings.get('peaks');
            const pk = peak;
            const pw = power(d), powMax = PW(settings.get('maxPower'));
            ['rpm', 'boost', 'torque'].forEach((k) => raise(pk, k, d[k]));
            raise(pk, 'power', pw.kw);
            // rpm + boost as tach bars (Redline style): theme colour -> red at the redline / warning zone.
            // The room below the page (on the car, with no bar under it): half to the rpm bar, half to the
            // panel under it, which ends at the page's bottom: G.panel adds the room back to it
            const room = G.pageBottom(cv) - G.BOTTOM, half = Math.round(room / 2);
            // the oil cold: from the cold limit (Redline's cold guard) to the redline faded yellow, the limit moving up as
            // the oil warms to 80 °C, as an M car's rev band (#194; setting coldZone)
            const cz = coldZone(d.oil, red);
            G.segBar(cv, t, 24, G.TOP, 1062, 226 + half, {
                label: 'Engine speed', value: d.rpm, unit: 'rpm', decimals: 0, min: 0, max, step: 500,
                scale: { every: 1000, div: 1000 }, ramp: 'hot', limit: red, marks: [{ value: red, color: 'crit' }].concat(cz ? [{ value: cz, color: 'warn' }] : []),
                zones: cz ? [{ from: cz, to: red, color: 'warn' }] : undefined,
                peak: showPk ? pk.rpm : null,
            });
            // power: the sport display's % x your car's max power (tuned cars: set the tuned max);
            // without sport-display data, torque x rpm. Shown in kW, hp or PS.
            const bars = (x, y, w, gap) => {
                G.bar(cv, t, x, y, w, 92, {
                    label: pw.calc ? 'Power (torque x rpm)' : 'Power', value: PW(pw.kw), unit: pwU(), max: powMax, niceMax: true, ramp: 'hot',
                    peak: showPk && G.isNum(pk.power) ? PW(pk.power) : null, peakText: true,
                });
                G.bar(cv, t, x, y + gap, w, 92, Object.assign({ label: 'Torque', value: TQ(d.torque), unit: tqU(), decimals: settings.get('torqueUnit') === 'kgm' ? 1 : 0, ramp: 'hot', peak: showPk ? TQ(pk.torque) : null, peakText: true }, tqScale()));
            };
            if (shown('boost')) {
                const pu = Units.get('pressUnit',settings), psi = pu === 'psi', kpa = pu === 'kpa';
                const bmax = BOOST_MAX[settings.get('boostMax')] || BOOST_MAX['2.5'], pmax = psi ? bmax[1] : kpa ? bmax[2] : bmax[0];
                G.segBar(cv, t, 24, G.TOP + 242 + half, 1062, 226 - half, {
                    label: 'Boost', value: P(d.boost), unit: pU(), decimals: pressU()[2], min: 0, max: pmax,
                    step: psi ? 2 : kpa ? 12.5 : 0.125, scale: { every: psi ? (pmax > 40 ? 10 : 6) : kpa ? 50 : 0.5, decimals: psi || kpa ? 0 : 1 }, ramp: 'hot', limit: pmax * 0.85,
                    marks: [{ value: pmax * 0.85, color: 'warn' }], peak: showPk ? P(pk.boost) : null,
                });
                if (!G.isNum(d.boost)) cv.text(boostWhy(), 48, G.pageBottom(cv) - 14, 22, t.dim);
                bank2Boost(cv, t, d, 24, G.TOP + 242 + half, 1062);
                speedCard(cv, t, d, 1110, G.TOP, 466, 190);
                bars(1110, 272 + half, 466, 132 + room - half);
            } else {
                // no boost: power + torque take its place, speed + gear the whole right column
                const p = G.panel(cv, t, 24, G.TOP + 242 + half, 1062, 226 - half, null);
                bars(48, p.y + 14, 1014, p.h - 118);       // torque stays 12 over the panel's bottom
                speedCard(cv, t, d, 1110, G.TOP, 466, G.BOTTOM - G.TOP);
            }
        }
        /**
         * A twin-unit V8's bank 2 boost, left of the bar's own (bank 1) value, once the second engine unit has
         * answered: '--' while it doesn't. In the warning colour when the banks differ by more than 0.2 bar
         * under boost (one turbo making less than the other), bank 1 read from the master's same identifier.
         */
        function bank2Boost(cv, t, d, x, y, w) {
            // (only once the master's boost has proven real, as bank 1's readout from it waits for)
            if (twin.twin !== true || !fuelT.boost2 || !trusted('boostDme')) return;
            const v = G.isNum(d.boost2) ? d.boost2 : null;
            const b1 = G.isNum(d.boost) ? d.boost : null, dec = pressU()[2];
            // apart: against bank 1 from the same identifier of the master (the bar may show the sport display's)
            const m1 = G.isNum(d.boostDme) ? d.boostDme : null;
            const apart = v !== null && m1 !== null && Math.max(v, m1) > 0.3 && Math.abs(v - m1) > 0.2;
            const uw1 = cv.textWidth(' ' + pU(), 26), nw = cv.textWidth(G.fmt(P(b1), dec), 64, { font: 'num' });
            let rx = x + w - 24 - uw1 - nw - 44;
            rx -= cv.text(' ' + pU(), rx, y + 60, 22, t.dim, { align: 'right' });
            rx -= cv.text(Hold.txt('main.bank2', G.fmt(P(v), dec), undefined, pU() + apart), rx, y + 60, 34, v === null ? t.dim : apart ? t.warn : t.text, { align: 'right', font: 'num' });
            cv.text('Bank 2', rx - 12, y + 60, 22, t.dim, { align: 'right', font: 'bold' });
        }
        /** Why boost is missing (Auto: tells which sources were tried). */
        function boostWhy() {
            const src = settings.get('boostSource');
            const dmeMsg = !link.p ? 'no diagnostic link' : !link.available ? 'diagnostic link down' : fuelFail.boost ? 'engine unit: no boost DID answers' : 'engine unit: reading...';
            if (src === 'fes') return bad.boostFes !== undefined ? 'sport display sends ' + G.fmt(bad.boostFes, 2) + ' - not a real value' : 'no boost from the sport display';
            if (src === 'dme') return dmeMsg;
            return 'sport display: ' + (G.isNum(live.boostFes) ? 'not changing' : 'nothing') + '  ·  ' + dmeMsg;
        }

        /**
         * Boxes for n tiles: 2 per row up to 4 tiles, 3 per row from 5; the last row's tiles share its
         * width. From 7 tiles there are three rows - too low for a graph, so stat() leaves it out.
         */
        function grid(n, primary = 0) {
            const per = n <= 2 ? Math.max(1, n) : n <= 4 ? 2 : n <= 6 ? 3 : n===9 ? 5 : 4;
            const rowCounts = primary && n > primary ? [primary, n - primary] : Array.from({ length: Math.ceil(n / per) }, (_, row) => Math.min(per, n - row * per));
            const rows = rowCounts.length, gap = 14;
            const h = (G.BOTTOM - G.TOP - gap * (rows - 1)) / rows, out = [];
            for (let r = 0; r < rows; r++) {
                const k = rowCounts[r], w = (1552 - 16 * (k - 1)) / k;
                for (let c = 0; c < k; c++) out.push({ x: 24 + c * (w + 16), y: G.TOP + r * (h + gap), w, h });
            }
            return out;
        }
        /** min / max of a history for a tile's last line. */
        const mm = (h, f, dec, what) => {
            const v = h.filter(G.isNum);
            return v.length ? (what || 'last 5 min') + '  ·  min ' + G.fmt(f(Math.min.apply(null, v)), dec) + '  max ' + G.fmt(f(Math.max.apply(null, v)), dec) : 'Collecting history';
        };
        /** Draw the tiles of a page; a page with nothing to show says so. */
        function drawTiles(cv, t, tiles, primary) {
            if (!tiles.length) {
                const p = G.panel(cv, t, 24, G.TOP, 1552, G.BOTTOM - G.TOP, null), dy = Math.round((p.h - (G.BOTTOM - G.TOP)) / 2);
                const paused = !isActive() || stopAllOn;
                cv.text(paused ? 'Live readings paused' : 'No visible readings yet', 800, 260 + dy, 32, t.dim, { align: 'center', font: 'bold' });
                cv.text(paused ? 'Check HEZIFIED active and Stop All in Car & safety.' : 'Check Signal Health and your Page Tiles settings.', 800, 304 + dy, 24, t.dim, { align: 'center' });
                return;
            }
            grid(tiles.length, primary).forEach((b, i) => {
                const g = tiles[i];
                if (g.draw) g.draw(cv, t, b.x, b.y, b.w, b.h);
                else Secondary.stat(cv, t, G, b, Object.assign({ text: Hold.txt('main.stat.' + g.label, G.fmt(g.value, g.decimals), undefined, Secondary.digitBand(g)) }, g));
            });
        }

        function drawChannels(cv,t,d) {
            const visit = channelVisit;
            channelSeen = Date.now();
            channelView.draw(cv,t,G,d,{
                catalog:powertrain, logger, units:displayUnits(), snapshot:data,
                current:()=>!closed && !showSet && channelsOpen && visit===channelVisit && PAGES[page]==='thermal',
                canEdit:()=>isActive() && !(ctx.session && ctx.session.isolated) && !stopAllOn &&
                    !(ctx.panic && ctx.panic.on) && standing() && live.speed===0 && bad.speed===undefined,
                back:()=>{channelsOpen=false;},
                refresh:()=>{channelVisit++;return render();}
            });
        }
        function drawThermal(cv, t, d) {
            if(channelsOpen)return drawChannels(cv,t,d);
            const oilWarn = settings.get('oilWarn'), unit = tU();
            const tile = (k, label, zones, color, valueColor) => ({
                label, value: T(d[k]), unit, zones, color, valueColor, status: d.freshness[k].status, history: hist[k].map(T),
                sub: d[k] == null ? (k === 'egs' && !G.isNum(live.egs) ? fuelWhy('egs') : why(k)) : mm(hist[k], T, 0),
            });
            drawTiles(cv, t, [
                tile('coolant', 'Coolant', [{ from: T(112), to: 999, color: 'crit' }, { from: -99, to: T(60), color: 'cold' }]),
                tile('oil', 'Engine oil', [{ from: T(oilWarn), to: 999, color: 'crit' }, { from: -99, to: T(70), color: 'cold', tintOnly: true }], 'oil'),
                shown('gearbox') && tile('gearbox', 'Gearbox oil', [{ from: T(120), to: 999, color: 'warn' }, { from: -99, to: T(50), color: 'cold' }]),
                shown('egs') && tile('egs', 'Gearbox (EGS)', [{ from: T(120), to: 999, color: 'warn' }, { from: -99, to: T(50), color: 'cold' }]),
                tile('ambient', 'Ambient', [{ from: -99, to: T(3), color: 'cold' }]),
                {draw:(c,th,x,y,w,h)=>Secondary.button(c,G,th,x,y,w,h,'Powertrain channels',()=>{
                    if(closed || showSet || channelsOpen || PAGES[page]!=='thermal')return;
                    channelView.open(powertrain);channelVisit++;channelsOpen=true;return render();
                },{key:'powertrain.open'})},
            ].filter(Boolean), 2);
        }

        /** Misfires this driving cycle, or since Reset: the total big, each cylinder below (from OBD service 06). */
        function misfireTile(cv, t, x, y, w, h, raw) {
            const { counts, since } = misShown(raw);
            const ok = Array.isArray(counts) && counts.length, total = Telemetry.misfires(counts);
            const C = Secondary.C, col = !ok ? C.muted : total >= MIS_CRIT ? C.red : total >= MIS_WARN ? C.amber : t.text;
            Secondary.panel(cv, x, y, w, h, ok && total >= MIS_WARN ? col : C.blue);
            Secondary.heading(cv, 'Misfires', x + 18, y + 36, w - 150);
            const at = since ? new Date(since) : null, pad = (n) => (n < 10 ? '0' : '') + n;
            if (ok) {
                Secondary.button(cv, G, t, x + w - 112, y + 13, 94, 30, 'Reset', () => {
                    saveMisBase({ counts: raw.slice(), t: Date.now() });
                    log.info('misfire counter reset at ' + raw.join(', '));
                    return render();
                }, { key: 'misfire', confirm: true });
            }
            const sub = !ok ? (fuelWhy('misfire')) : at ? translate('since reset') + ' ' + pad(at.getHours()) + ':' + pad(at.getMinutes()) : 'This drive';
            Secondary.value(cv, total !== null ? String(total) : '--', '', x + 18, y + 86, w - 150, 44, col);
            Secondary.fit(cv, sub, x + w - 18, y + 84, 17, C.muted, w * .5, { align: 'right' });
            if (!ok) return;
            const n = counts.length, perRow = Math.min(6, n), rows = Math.ceil(n / perRow), gap = 5;
            const cw = (w - 36 - gap * (perRow - 1)) / perRow, ch = Math.min(74, (h - 105 - gap * (rows - 1)) / rows);
            counts.forEach((c, i) => {
                const cx = x + 18 + (i % perRow) * (cw + gap), cy = y + h - 14 - rows * ch - (rows - 1) * gap + Math.floor(i / perRow) * (ch + gap);
                const hit = G.isNum(c) && c >= MIS_CYL_WARN;
                cv.roundRect(cx, cy, cw, ch, 5, C.raised);
                Secondary.fit(cv, String(i + 1), cx + cw / 2, cy + Math.min(20, ch * .34), 17, C.muted, cw - 5, { align: 'center' });
                Secondary.fit(cv, G.isNum(c) ? String(c) : '--', cx + cw / 2, cy + ch - 7, ch > 52 ? 29 : 20, !G.isNum(c) ? t.dim : hit ? C.amber : t.text, cw - 5, { align: 'center', font: 'num' });
            });
        }

        /**
         * Target against actual (boost, air charge): the actual value big, the target beside it, how far
         * under / over it is, and both over the last 5 minutes (target as a thin line). Only judged while
         * the target asks for something (above 'idle'): at idle a gap means nothing.
         */
        function pairTile(cv, t, x, y, w, h, g) {
            const a = g.actual, tg = g.target, has = G.isNum(a), C = Secondary.C;
            const comparison = Measurements.comparison(g);
            const col = comparison.gap ? comparison.gap > 0 ? C.red : C.amber : has ? t.text : C.muted;
            Secondary.panel(cv, x, y, w, h, col === C.red || col === C.amber ? col : C.blue);
            Secondary.heading(cv, g.label, x + 18, y + 36, w - 36);
            const span = (w - 54) / 2, right = x + 36 + span, base = y + (h > 180 ? 116 : 86);
            Secondary.fit(cv, g.actualLabel || 'Actual', x + 18, y + 62, 17, C.muted, span);
            Secondary.fit(cv, g.targetLabel, right, y + 62, 17, C.muted, span);
            Secondary.value(cv, Hold.txt('main.actual.' + g.label, has ? G.fmt(a, g.decimals) : '--', undefined, g.unit + col), g.unit, x + 18, base, span, 43, col);
            Secondary.value(cv, Hold.txt('main.target.' + g.label, G.fmt(tg, g.decimals), undefined, g.unit + col), g.unit, right, base, span, 38, G.isNum(tg) ? t.text : C.muted);
            const ha = g.histA || [], ht = g.histT || [], all = ha.concat(ht).filter(G.isNum), th = h - (base - y) - 42;
            if (all.length > 2 && th >= 18) {
                const range = [Math.min(...all), Math.max(...all)];
                Secondary.trace(cv, ha, C.blue, x + 18, base + 8, w - 36, th - 8, range);
                Secondary.trace(cv, ht, C.muted, x + 18, base + 8, w - 36, th - 8, range);
            }
            Secondary.fit(cv, g.note || comparison.text, x + 18, y + h - 16, 19, comparison.gap ? col : C.muted, w - 36);
        }

        function pressureLabel(role,meta) {
            return meta && meta.pressure ? role+' '+meta.pressure.provider+' / '+meta.ageMs+' ms' : role;
        }
        function drawFuel(cv, t, d) {
            fuelSeen = Date.now();
            kickFuel();
            const pu = pU(), pd = pressU(), running = G.isNum(d.rpm) && d.rpm > 500;
            const val = (k) => d[k];
            const dT = (x) => Measurements.temperatureDelta(x, tU());
            const iatRise = G.isNum(val('iat')) && G.isNum(d.ambient) ? d.iat - d.ambient : null;
            const off = running ? '' : '  ·  ' + Measurements.enginePause(d.rpm);
            drawTiles(cv, t, [
                shown('hpfp') && { label: 'HPFP Actual', status: d.freshness.hpfp.status, value: P(val('hpfp')), unit: pu, decimals: 0, history: hist.hpfp.map(P),
                    zones: running ? [{ from: -99, to: P(20), color: 'crit' }] : [],
                    sub: G.isNum(val('hpfp')) ? mm(hist.hpfp, P, 0) + off : fuelWhy('hpfp') },
                shown('lpfp') && { label: 'LPFP', status: d.freshness.lpfp.status, value: P(val('lpfp')), unit: pu, decimals: pd[3], history: hist.lpfp.map(P),
                    zones: running ? [{ from: -99, to: P(3), color: 'crit' }, { from: P(3), to: P(4), color: 'warn' }] : [],
                    sub: G.isNum(val('lpfp')) ? mm(hist.lpfp, P, pu === 'kPa' ? 0 : 1) + off : fuelWhy('lpfp') },
                shown('iat') && { label: Measurements.chargeAir(d)?'Charge air cooler':'Intake air (IAT)', status: d.freshness.iat.status, value: T(val('iat')), unit: tU(), decimals: 0, history: hist.iat.map(T),
                    zones: [{ from: T(50), to: T(65), color: 'warn' }, { from: T(65), to: 999, color: 'crit' }],
                    sub: G.isNum(val('iat')) ? mm(hist.iat, T, 0) : fuelWhy('iat') },
                shown('iat') && { label: Measurements.chargeAir(d)?'Charge air above outside':'Intake air above outside', status: d.freshness.iat.status === 'SIMULATED' ? 'SIMULATED' : undefined, value: dT(iatRise), unit: tU(), decimals: 0, history: hist.iatRise.map(dT),
                    zones: [{ from: dT(25), to: dT(40), color: 'warn' }, { from: dT(40), to: 999, color: 'crit' }],
                    sub: G.isNum(iatRise) ? mm(hist.iatRise, dT, 0, 'heat soak') : 'needs IAT + outside temperature' },
                (isActive() || G.isNum(d.lambda) || hist.lambda.some(G.isNum)) && { label: Units.name(), status: d.freshness.lambda.status, value: Units.mix(d.lambda), text: Units.ratio(d.lambda,d),
                    unit: '', decimals: 2, history: hist.lambda.map(Units.mix),
                    sub: G.isNum(d.lambda) ? (Units.name()==='AFR'?'Gas equiv. 14.7 / ':'')+mm(hist.lambda, Units.mix, 2) : d.mixturePaused ? 'Paused while logging' : fuelWhy('lambda') },
                shown('timing') && { label: 'Ignition Timing (BTDC)', status: d.freshness.timing.status, value: val('timing'), unit: '°', decimals: 1, history: hist.timing,
                    sub: G.isNum(val('timing')) ? mm(hist.timing, (x) => x, 1) : fuelWhy('timing') },
                shown('boostCtl') && { draw: (c, th, x, y, w, h) => pairTile(c, th, x, y, w, h, {
                    label: 'Engine pressures', actualLabel:pressureLabel('Actual',d.freshness.boostActual),
                    targetLabel:pressureLabel('Target',d.freshness.boostTarget), rpm:d.rpm,
                    comparable:Pressure.comparable(d),
                    note: d.freshness.boostTarget.source==='Barometer unavailable' ? 'Measured barometer required' :
                        'Gauge / pressure locations unverified',
                    actual: P(val('boostActual')), target: P(val('boostTarget')),
                    unit: pu, decimals: pd[2], tol: P(0.15), idle: P(0.2), why: fuelWhy('boostCtl'),
                    histA: [], histT: [] }) },
                shown('load') && { draw: (c, th, x, y, w, h) => pairTile(c, th, x, y, w, h, {
                    label: 'Air charge vs request', targetLabel: 'Requested', rpm: d.rpm, comparable: coherent(d, ['loadTarget', 'loadActual']), actual: val('loadActual'), target: val('loadTarget'),
                    unit: '%', decimals: 0, tol: 10, idle: 40, why: fuelWhy('load'),
                    histA: hist.loadActual, histT: hist.loadTarget }) },
                shown('misfire') && { draw: (c, th, x, y, w, h) => misfireTile(c, th, x, y, w, h, d.misfire) },
            ].filter(Boolean));
        }

        /*
         * Fuel mix (issue #203, with its setting): how much E85 and pump fuel to put in for a target ethanol share. The
         * fuel in the tank is the cluster's (KombiIF, only watched with the setting on), or set by hand without it.
         * What is in the tank now and the target are kept in the settings; Filled in remembers the mix it reached.
         */
        const mixOn = () => settings.get('flexBlend') === true;
        const supportIndex = () => PAGES.length + (mixOn() ? 1 : 0);
        const pageCount = () => supportIndex() + 1;
        const num = (k, d) => (G.isNum(Number(settings.get(k))) ? Number(settings.get(k)) : d);
        function drawMix(cv, t) {
            const tank = num('tankSize', 60), liveL = G.isNum(tankLive) && Date.now() - tankT < 120000 && tankLive <= tank + 5 ? Math.min(tankLive, tank) : null;
            const nowL = liveL !== null ? liveL : handL !== null ? handL : Math.round(tank / 4);
            const nowE = num('mixNow', 10), target = num('mixTarget', 30), e85 = num('e85Share', 85), pump = num('pumpShare', 10);
            const r = blend({ tank, now: nowL, nowE, target, e85, pump });
            const volume=n=>Units.fixed(Units.convert(n,'volumeUnit'),2), volUnit=Units.unit('volumeUnit');
            const stepL=volUnit==='US gal'?Units.GAL:5;
            const step = (k, by, lo, hi, d) => () => { settings.set(k, Math.max(lo, Math.min(hi, num(k, d) + by))); return render(); };
            const C = Secondary.C, top = G.TOP, h = G.BOTTOM - G.TOP, left = 24, right = 784;
            Secondary.panel(cv, left, top, 744, h); Secondary.panel(cv, right, top, 792, h);
            Secondary.heading(cv, 'Blend inputs', left + 20, top + 36, 405);
            Secondary.badge(cv, liveL !== null ? 'TANK REPORTED' : 'MANUAL TANK', left + 560, top + 16, 164, liveL !== null ? C.blue : C.muted);
            const row = (y, label, amount, unit, sub, minus, plus, key) => {
                cv.roundRect(left + 18, y, 708, 96, 7, C.raised);
                Secondary.fit(cv, label, left + 36, y + 29, 22, t.text, 290, { font: 'bold' });
                Secondary.fit(cv, sub, left + 36, y + 61, 18, C.muted, 295);
                Secondary.value(cv, String(amount), unit, left + 365, y + 61, 167, 45, t.text);
                if (minus) Secondary.button(cv, G, t, left + 551, y + 21, 66, 54, '-', minus, { key: key + '-' });
                if (plus) Secondary.button(cv, G, t, left + 629, y + 21, 66, 54, '+', plus, { key: key + '+' });
            };
            row(top + 52, 'Fuel in the tank', volume(nowL), volUnit, (liveL !== null ? 'Reported by car' : 'Entered by hand') + ' · capacity ' + volume(tank) + ' ' + volUnit,
                liveL === null ? () => { handL = Math.max(0, nowL - stepL); return render(); } : null,
                liveL === null ? () => { handL = Math.min(tank, nowL + stepL); return render(); } : null, 'mix-l');
            row(top + 158, 'Current ethanol', nowE, '%', 'Blend from previous fill', step('mixNow', -5, 0, 100, 10), step('mixNow', 5, 0, 100, 10), 'mix-now');
            row(top + 264, 'Target ethanol', target, '%', 'Desired blend', step('mixTarget', -5, 0, 100, 30), step('mixTarget', 5, 0, 100, 30), 'mix-target');
            Secondary.fit(cv, 'E85 pump: ' + e85 + '% · pump fuel: ' + pump + '% · tank ' + volume(tank) + ' ' + volUnit + ' (Settings)', left + 24, top + 392, 18, C.muted, 696);
            Secondary.fit(cv, 'E85 often varies from 70–85%; check the station label.', left + 24, top + 423, 18, C.muted, 696);
            Secondary.heading(cv, 'Fuel to add' + (r.fill > 0 ? ' · ' + volume(r.fill) + ' ' + volUnit + ' total' : ''), right + 22, top + 36, 570);
            Secondary.badge(cv, 'CALCULATED', right + 636, top + 16, 134, C.blue);
            if (r.fill <= 0) Secondary.fit(cv, r.why || 'Tank is full', right + 24, top + 120, 28, t.dim, 738, { font: 'bold' });
            else {
                const resultCards = [{ lab: 'E85', amount: r.e85L, color: C.blue }, { lab: 'PUMP FUEL', amount: r.pumpL, color: C.cold }];
                resultCards.forEach((m, i) => {
                    const xx = right + 22 + i * 376;
                    cv.roundRect(xx, top + 54, 370, 152, 8, C.raised);
                    Secondary.heading(cv, m.lab, xx + 18, top + 90, 330, m.color);
                    Secondary.value(cv, volume(m.amount), volUnit, xx + 18, top + 173, 334, 74, t.text);
                });
                const fraction = Math.max(0, Math.min(1, r.e85L / r.fill));
                cv.roundRect(right + 22, top + 222, 746, 14, 5, C.cold);
                if (fraction > 0) cv.roundRect(right + 22, top + 222, 746 * fraction, 14, 5, C.blue);
                Secondary.fit(cv, 'Predicted blend', right + 24, top + 271, 20, C.muted, 430);
                Secondary.value(cv, String(r.result), '%', right + 24, top + 325, 330, 52, r.ok ? t.text : C.amber);
                Secondary.fit(cv, r.ok ? 'Matches your target' : r.why, right + 375, top + 321, 20, r.ok ? C.muted : C.amber, 380);
                Secondary.fit(cv, 'Add E85 first, then the remaining pump fuel.', right + 24, top + 365, 19, C.muted, 734);
            }
            Secondary.button(cv, G, t, right + 24, top + 382, 320, 56, 'Filled in', () => { settings.set('mixNow', Math.round(r.result)); handL = null; return render(); },
                { primary: true, key: 'mix-filled', busy: r.fill <= 0 });
            Secondary.fit(cv, 'Updates current blend to ' + Math.round(r.result) + '%', right + 365, top + 415, 18, C.muted, 402);
        }

        /** Top-down car with each tyre's pressure (against the car's target) and temperature (when shown). */
        function drawTyres(cv, t, x, y, w, h, d) {
            const temps = shown('tyreTemp');
            Secondary.panel(cv,x,y,w,h);
            Secondary.heading(cv,'Tyres',x+20,y+36,w-40);
            const unitP = pU(), dec = pressU()[4];
            const cx = x + w / 2, top = y + 60, bh = h - 100, bw = 150;
            // body: rounded shell, windscreen + rear window, FRONT marker
            cv.roundRect(cx - bw / 2, top, bw, bh, 52, withAlpha(t.track, 0.9));
            cv.strokeRoundRect(cx - bw / 2, top, bw, bh, 52, 3, t.tick);
            cv.roundRect(cx - bw / 2 + 18, top + bh * 0.24, bw - 36, 34, 12, withAlpha(t.tick, 0.45));
            cv.roundRect(cx - bw / 2 + 22, top + bh * 0.70, bw - 44, 26, 10, withAlpha(t.tick, 0.35));
            cv.text('Front', cx, top + 36, 20, t.dim, { align: 'center', font: 'bold', spacing: 0.3 });
            const tyw = 34, tyh = 84, big = w > 900;
            const corners = [['FL', -1, top + 30], ['FR', 1, top + 30], ['RL', -1, top + bh - 30 - tyh], ['RR', 1, top + bh - 30 - tyh]];
            for (const [k, side, ty] of corners) {
                const temp = d['t' + k], pr = P(d['p' + k]), tgt = P(d['pt' + k]);
                // pressure: big, coloured against the target
                let pc = G.isNum(pr) ? t.text : t.dim;
                if (G.isNum(pr) && G.isNum(tgt) && tgt > 0) { const r = pr / tgt; pc = r < 0.85 ? t.crit : r < 0.93 || r > 1.15 ? t.warn : '#2fd27a'; }
                // tyre colour: temperature, or the pressure state when temperatures are hidden
                const tc = !temps ? (G.isNum(pr) ? pc : t.tick) : !G.isNum(temp) ? t.tick : temp < 20 ? t.cold : temp > 105 ? t.crit : temp > 90 ? t.warn : t.accent;
                const tx0 = side < 0 ? cx - bw / 2 - tyw - 8 : cx + bw / 2 + 8;
                cv.roundRect(tx0, ty, tyw, tyh, 10, tc);
                for (let i = 1; i < 4; i++) cv.fillRect(tx0 + 6, ty + i * tyh / 4, tyw - 12, 2, withAlpha(t.bg, 0.35));
                const al = side < 0 ? 'right' : 'left', lx = side < 0 ? tx0 - 26 : tx0 + tyw + 26;
                const ps = Hold.txt('main.tyre.' + side + '.' + Math.round(ty), G.isNum(pr) ? G.fmt(pr, dec) : '--', undefined, unitP + pc + (pr === 0 ? '0' : '')), size = (big ? 72 : 56) + (temps ? 0 : 16), py = ty + (temps ? 52 : 62);
                const pw = cv.text(ps, lx + (side < 0 ? -cv.textWidth(' ' + unitP, 24) : 0), py, size, pc, { align: al, font: 'num' });
                cv.text(' ' + unitP, side < 0 ? lx : lx + pw, py, 24, t.dim, { align: al });
                cv.text(G.isNum(tgt) ? 'target ' + G.fmt(tgt, dec) : 'no target', lx, py + 30, 22, t.dim, { align: al });
                if (temps) cv.text(G.isNum(temp) ? G.fmt(T(temp), 0) + tU() : '--' + tU(), lx, ty + 118, 30, G.isNum(temp) ? tc : t.dim, { align: al, font: 'bold' });
            }
        }

        debug.event('renderer');
        let lastFrameView = '', failedView = '', failureCount = 0, retryAt = 0;
        async function fallback(message,reset) {
            const cv=ctx.canvas(W,H).clear('#060f21');
            cv.text('HEZIFIED',64,110,38,'#67c6ff',{font:'bold'});
            cv.text(message,64,191,24,'#e8efff');
            cv.text('Open Settings to inspect System Health.',64,236,21,'#b1c0df');
            cv.roundRect(64,281,248,62,9,'#175595');
            cv.text('Settings',87,322,24,'#ffffff');
            if (cv.target) cv.target(64,281,248,62,()=>{ showSet=true; healthPage=null;
                setState.group='System'; setState.page=0; setState.pick=null; setState.trial=null;
                if(reset)retryAt=0; return render(); },'recovery.settings',6);
            return ui.image('MAIN_GFX',cv);
        }
        async function render() {
            if (closed) return;
            if (showSet || PAGES[page] !== 'thermal') channelVisit++;
            if (showSet || PAGES[page] !== 'sensors') { sensorVisit++; sensorState.tyres = false; }
            const key = (showSet ? 'settings/'+setState.group : String(page))+'/'+settings.get('playLayout');
            if (failedView !== key) { failureCount=0; retryAt=0; failedView=key; }
            const frameStarted = telemetry.clock();
            if (frameStarted < retryAt) return;
            const cost={start:frameStarted,resources:Cost.total()};
            let ok=false;
            try {
                if (failureCount) recoveredAt=Date.now();
                ok=await renderFrame(cost);
                if(ok){failureCount=0;retryAt=0;}
            } catch(e) {
                support.error('render');
                debug.event('renderFailed',e);
                failureCount++;
                retryAt = failureCount >= 3 ? Infinity : telemetry.clock()+failureCount*1500;
                try { await fallback(failureCount>=3 ? 'Page paused. Select another view.' : 'Page unavailable. Retrying shortly.',false); }
                catch (_) { support.error('render'); }
            } finally {
                const ms=Math.max(0,telemetry.clock()-frameStarted);
                support.frame(ms);
                cost.present=cost.show?Math.max(0,ms-(cost.show-frameStarted)):0;
                debug.frame(ms,ok,cost);
            }
        }
        async function renderFrame(cost) {
            QMGlass.setLayout(settings.get('playLayout'));
            const t = ctx.theme(), d = data();
            const cv = ctx.canvas(W, H).clear(t.bg);
            if (!showSet) { healthPage = null; profilePage = null; studioPage=null;unitPage=null; }
            if (!(page >= 0 && page < pageCount())) page = 0;
            const surface=cv.place||{};
            const debugPage=showSet?(setState.group==='Developer & Support'?'developer':'settings'):
                page===supportIndex()?'support':page===0?'dash':PAGES[page]||'mix';
            if(debugPage!=='support' && debugPage!=='developer')reports.close();
            debug.view(settings.get('playLayout'),debugPage,surface.w||W,surface.h||H,
                ctx.display&&ctx.display.gpu&&ctx.display.gpu.ready?'gpu':'software',
                timers.size(),!!(ctx.display&&ctx.display.focusGone>=2),settings.listeners);
            side = sideRoom(cv);
            // the rail replaces the kit's header row (tabs, Settings), so the page moves up and grows into it
            if (ctx.display && ctx.display.setHeader) ctx.display.setHeader(!side);
            // With top tabs, the dashboard header opens the same cockpit editor.
            // a new page eases in (qm_motion.js): a short slide from the menu's side and a fade, on its colours
            const viewKey = showSet ? 'set:' + setState.group + ':' + setState.page : page + (page === 1 ? ':' + exTab.tab : page === 2 ? ':' + liveSt.tab : '');
            const activeView=viewKey+'|'+settings.get('playLayout');
            cost.page=debugPage;
            cost.kind=!lastFrameView?'startup':activeView!==lastFrameView?'transition':'steady';
            lastFrameView=activeView;
            cost.setup=telemetry.clock()-cost.start;
            if (viewKey !== lastHoldView) { Hold.reset('main.'); Hold.reset('dash.'); Hold.reset('live.'); lastHoldView = viewKey; }
            const tr = QMMotion.pageIn(viewKey, showSet ? pageCount() : page);
            QMMotion.fade(tr.a, cv);
            try {
                if (!showSet || !presentationEdit()) setState.trial=null;
                if (showSet && setState.trial) {
                    const value=setState.trial;
                    drawQmPage(cv,t,d,value);
                    cv.fillRect(0,G.BOTTOM-56,1600,56,'#081321');
                    cv.text('PREVIEW   /   '+value.toUpperCase(),30,G.BOTTOM-19,24,'#7dccff',{font:'bold'});
                    for(const [i,label] of ['BACK','APPLY'].entries()){
                        const x=1110+i*235;
                        cv.roundRect(x,G.BOTTOM-52,210,46,6,i?'#006ac7':'#24394f');
                        cv.text(label,x+105,G.BOTTOM-21,21,'#ffffff',{font:'bold',align:'center'});
                        cv.target(x,G.BOTTOM-52,210,46,()=>{
                            if(i && setState.trial===value && presentationEdit()){
                                settings.set('playLayout',value,'user');setState.pick=null;setState.tryMode=false;showSet=false;page=0;
                            }
                            setState.trial=null;return render();
                        },'trial.'+label,6);
                    }
                } else if (showSet) drawSettingsPage(cv, t);
                else {
                    if(page===supportIndex()){
                        const width=side?Math.max(1600,side.W-side.w):1600;
                        if(side)cv.xf(side.s,side.w*side.s,side.oy);
                        Support.draw(cv,support.snapshot(supportInput()),{reports,width,top:G.TOP+10,bottom:side?side.bottom:G.BOTTOM,
                            status:support.status(),targetOffset:side?side.w-side.mL:0,save:()=>support.exportLocal(supportInput())});
                        if(side)cv.xf();
                    }else [drawQmPage, drawExhaustPage, drawLivePage, drawThermal, drawFuel, drawLoggerPage, drawTunePage, drawFaultsPage, drawSensorPage, drawMix][page](cv, t, d);
                    if (page > 2 && page < 5) drawRailsPage(cv, t, d);
                }     // QM side panels in the room beside the M Vitals pages
            } finally { QMMotion.fade(); }
            if (!side && !showSet && page===0 && typeof cv.target==='function') {
                const frame=QM.dashboardFrame(cv.place,settings.get('dashFull'),0);
                const x=frame.touchX,y=G.TOP+frame.touchY;
                cv.target(x+18,y,205,37,()=>{showSet=true;setState.group='Quick settings';setState.page=0;setState.pick=null;return render();},'dash.settings',5);
            }
            if (!startup.done())
                startup.draw(cv,{dashboard:!setState.trial && page===0 && !showSet && !xmasAt,active:isActive(),held:stopAllOn,speed:d.speed,top:G.TOP,
                    frame:QM.dashboardFrame(cv.place,settings.get('dashFull'),side?side.w:0),
                    dy:QMMotion.dy(),layout:settings.get('playLayout')});
            if (!setState.trial) drawSidePage(cv);
            header(cv, t);
            // the egg's wallpaper made ahead: one strip a frame recorded and sent (blitted where nothing shows)
            if (xmasWarmOn && side && !xmasAt && typeof cv.blit === 'function' && G.layer) {
                try {
                    if (xmasPlan(side.W, side.bottom, side.s) && xmasWarm < XSTRIPS) {
                        const L = xmasStrip(xmasWarm++, side.s);
                        if (L) { cv.xf(); cv.clip(0, 0, 0, 0); cv.blit(L, 0, 0); cv.noclip(); }
                    }
                } catch (e) { xmasWarmOn = false; log.warn('xmas: ' + e); }
            }
            // the Christmas easter egg over the whole screen, 10 s
            if (xmasAt) { const e = Date.now() - xmasAt; if (e < QMXmas.MS) { const s0 = side ? side.s : 1, ox0 = 0, oy0 = side ? side.oy : 0;
                    // the badge: a layer of runs over the night sky's middle colour, scaled up with the recorder's xf
                    const logo = (c, x, y, h) => {
                        const B = QMSide.bigBadge(G, [13, 32, 66]);
                        if (!B || typeof c.blit !== 'function') return;
                        const k = h / B.h;
                        c.xf(s0 * k, ox0 + x * s0, oy0 + y * s0); c.blit(B.L, 0, 0); c.xf(s0, ox0, oy0);
                    };
                    const XW = side ? side.W : W, XH = side ? side.bottom : H;
                    // the still sky, moon and hills: one layer, drawn once for this size
                    const bg = (c) => { if (typeof c.blit === 'function' && G.layer) c.blit(G.layer('qm.xmas.bg.' + XW + 'x' + XH, XW, XH, (l) => QMXmas.drawBackground(l, XW, XH)), 0, 0); else QMXmas.drawBackground(c, XW, XH); };
                    // QM's own Christmas wallpaper covering the screen: its strips (made ahead, the renderer keeps them)
                    const image = typeof cv.blit === 'function' && G.layer ? (c) => {
                        // the layer in the page's own units: the renderer draws it at the screen's scale itself
                        // (a layer is rendered at the placement's scale and blitted 1:1; sized in screen pixels it was
                        // scaled twice, over the renderer's 4096 px limit, and refused)
                        if (!side || !xmasPlan(XW, XH, s0)) return QMXmas.drawBackground(c, XW, XH);
                        for (let i = 0; i < XSTRIPS; i++) {
                            const L = xmasStrip(i, s0);
                            if (L) { c.xf(s0, ox0 + xmasSt.d[i], oy0); c.blit(L, 0, 0); }
                        }
                        c.xf(s0, ox0, oy0);
                    } : null;
                    cv.xf(s0, ox0, oy0); QMXmas.drawMain(cv, XW, XH, e, { logo, bg, image }); cv.xf(); } else xmasAt = 0; }
            if (!render.n) { render.n = 1; log.info('first frame drawn'); }
            const blank=cv.recording&&cv.n<=2;
            if(blank)debug.event('blank');
            cost.show=telemetry.clock();
            cost.draw=cost.show-cost.start-cost.setup;
            cost.decode=Cost.total()-cost.resources;
            await ui.image('MAIN_GFX', cv);
            return !blank;
        }

        ui.onClick('BTN_PAGE', () => { showSet=false; page = (page + 1) % pageCount(); return render(); });
        ui.onClick('BTN_PREV', () => { showSet=false; page = (page + pageCount() - 1) % pageCount(); return render(); });
        ctx.onTab((i) => { reports.close(); showSet = false; page = i; return render(); });
        // Dash: tap the right panel to inspect xDrive
        ctx.onTap((x, y) => { if (page === 0 && !showSet && QM.hitRight(x, y)) { QM.toggleRight(); return render(); } });
        // every screen refresh (60 fps) with the GPU renderer; 10 fps in software (PNG frames)
        ctx.loop('MAIN', 10, render, { gpuFps: 30 });     // (30 fps on the GPU renderer: smooth, half the work of 60)
        onSetting((k) => {
            if (k === 'maxPower' || k === 'powerSource') { delete peak.power; }
            if (k === 'boostSource') { delete peak.boost; updBoost(); }
            if (k === 'page') page = pageIdx(settings.get('page'));
        });
        // Queensland Motorsport on the cluster (widget) and the HUD: settings clusterWidget / hud (qm_cluster.js)
        /* the Christmas easter egg (qm_xmas.js): the QM badge tapped 5 times within 3 s; 7 s on the HUD, the cluster
         * and the centre screen */
        const xmasTaps = [];
        function xmasTap() {
            const now = Date.now();
            while (xmasTaps.length && now - xmasTaps[0] > 3000) xmasTaps.shift();
            xmasTaps.push(now);
            if (xmasTaps.length >= 5 && !(xmasAt && now - xmasAt < QMXmas.MS)) {
                xmasTaps.length = 0; xmasAt = now;
                log.info('easter egg: merry christmas');
                if (clusterOut && clusterOut.xmas) clusterOut.xmas();
                if (cabin) cabin.xmas(QMXmas.MS);         // the cabin light red and white meanwhile
            }
        }
        const clusterSrc = {
            stopped: () => !isActive() || stopAllOn,
            data: (fast) => {
                // boost from the engine unit is read fast only while the widget or the HUD shows (popups alone don't)
                if (fast) { engineSeen = Date.now(); kickFuel(); }   // also keeps the gearbox (EGS) read going
                const d = data(), pu = Units.get('pressUnit',settings), bm = BOOST_MAX[settings.get('boostMax')] || BOOST_MAX['2.55'];
                const gr = gearText(d), pedal=driverPedal(d), output=power(d);
                return Object.assign({}, visualState(d,true), ClusterDiag.selector(d,gr), {
                    proFor:name=>Pro.settings(settings,name),
                    lpfp:d.lpfp,hpfp:d.hpfp,timing:d.timing,
                    power:PW(output.kw),powerEstimated:output.calc,powerU:pwU(),powerMax:PW(settings.get('maxPower')),
                    proTorque:TQ(d.torque),torqueU:tqU(),torqueMax:tqScale().max,
                    accentFor:name=>Instruments.presentation(settings,name).appearanceAccent,
                    rpm: d.rpm, boostTarget: P(Pressure.overlay(d)), coldLimit: coldZone(d.oil, engine.redline()), stopped: !isActive() || stopAllOn, displayProfile: settings.get('displayProfile'), shiftIndicator: settings.get('shiftIndicator'), ethanol: d.ethanol, freshness: d.freshness, speed: V(d.speed), vUnit: Units.unit('speedUnit',settings), boost: P(d.boost), peak: settings.get('peaks') && G.isNum(d.boost) ? P((peak).boost) : null,
                    ghost: pulls && settings.get('pullGhost') !== false ? (function () { const g = pulls.ghost(); return g ? { delta: g.delta, boost: P(g.boost) } : null; })() : null,
                    // the report pops up once you're off the throttle (not mid-run when the gearbox shifts into the next gear)
                    report: pulls && pulls.report() && !pulls.active() && pedal!==null && pedal<=40 ? Object.assign({}, pulls.report(), { peakP: P(pulls.report().peak), pUnit: pU(), tUnit: tU(), iatDelta: G.isNum(pulls.report().iatRise) ? (tU() === '°F' ? pulls.report().iatRise * 1.8 : pulls.report().iatRise) : null }) : null, boostMax: pu === 'psi' ? bm[1] : pu === 'kpa' ? bm[2] : bm[0], pUnit: pU(),
                    oil: d.oil, coolant: d.coolant, egs:d.egs, gearbox: G.isNum(d.gearbox) ? d.gearbox : d.egs, T, tUnit: tU(), iat: d.iat, throttle: d.throttle, lambda: d.lambda, mixturePaused:d.mixturePaused, brake: d.brakeOn === true,
                    shiftCall: pulls && settings.get('pullCoach') !== false ? pulls.call() : null,
                    red: engine.redline(), ambient: d.ambient, torque: d.torque, driveName: require('./auto').modeName(driveNow), playLayout: settings.get('playLayout'),
                });
            },
        };
        function startServices() {
        QMShare.install(Diag, settings, log);
        Promise.resolve().then(() => isActive() && link.init()).catch(() => log.warn('Read link unavailable'));
        wheel.start();
        startControls().catch(() => log.warn('Controller initialization failed'));
        clusterOut = QMCluster.start(ctx, clusterSrc);
        timers.later(() => { xmasWarmOn = true; }, 45000).unref();      // (the wallpaper's strips made and sent ahead from then: xmasWarm)
        // the cabin light (qm_cabin.js): any colour on the ambient light modules; nothing sent while it is off
        cabin = new QMCabin.Cabin({ signals: ctx.signals, log, settings: serviceSettings, data: () => clusterSrc.data(false) });
        // held while the light show or the fault scan use the body controller's link (one request at a time)
        // (and during a pull, unless it is the boost colour: the pull's data comes first)
        timers.every(() => { if (isActive() && cabin) cabin.hold('qm', !!((lights && (lights.running || lights.finding)) || (faults && faults.busy) || (pulls && pulls.active() && cabin.mode() !== 'boost'))); }, 500).unref();
        // the climate bar feature is gone: QM taken out of any Overlays slot once, quietly (qm_strip.js)
        timers.later(() => { if (isActive()) QMStrip.cleanup(log, ctx.spec.id); }, 20000).unref();
        timers.later(() => { if (isActive()) QMStrip.cleanup(log, ctx.spec.id); }, 90000).unref();       // (again: Overlays may start after QM)
        // the ambient light follows boost and revs: settings ambientBoost, ambientShift, colours (qm_ambient.js)
        ambient = QMAmbient.start(ctx, {
            data: () => {
                const d = data(), pu = Units.get('pressUnit',settings), bm = BOOST_MAX[settings.get('boostMax')] || BOOST_MAX['2.55'];
                return { boost: P(d.boost), boostMax: pu === 'psi' ? bm[1] : pu === 'kpa' ? bm[2] : bm[0], rpm: d.rpm, red: engine.redline() };
            },
        });
        /*
         * Safety (Stop all, the kit's panic.js): pressed in any app of the kit, QM gives the car back - the exhaust
         * flap to the car (OEM), a light show stopped, the cabin light back to the car's colour - and sends nothing
         * more to the car (engine-unit reads, flap, maps) until it is resumed. QM's own STOP ALL button
         * (Settings, Exhaust & Tune) presses it for every app. With an OBD tool seen on the port (qm_share.js) and the
         * setting obdStopOthers on, QM holds Stop all for the other apps so they leave the engine unit alone, and lets
         * go once the tool has gone; QM itself goes on, gently, meanwhile.
         */
        }
        let feedTimer, twinTimer, flapTimer;
        function updateActivity() {
            const on = isActive();
            if (running === on) return;
            running = on;
            reports.close();
            // A queued Sensors control must not turn a page in a later activity.
            sensorVisit++;
            if (faults) faults.cancelClear();
            sensorSeen = 0;
            if (on) {
                activatedAt = Date.now();
                subscriptions.set(true);
                if (!startedServices) { startedServices = true; startServices(); }
                else debug.event('resumed');
                if (cabin) cabin.hold('inactive',false);
                feedTimer = timers.every(feedLog,50);
                twinTimer = timers.every(() => { if (!stopAllOn) { twin.on(); engine.setAuto(twin.redline); } },5000);
                flapTimer = timers.every(() => { if (!stopAllOn && flap.armedSetting) autoFlap.tick().catch(() => log.warn('Flap monitoring failed')); },250);
                if (!fuelBusy) fuelTimer = timers.later(pollFuel,1000);
            } else {
                subscriptions.set(false);
                [feedTimer,twinTimer,flapTimer,fuelTimer].forEach(timers.clear);
                fesSub = null; driveNow = null;
                if (clusterOut) clusterOut.suspend();
                if (logger.rec) logger.stop();
                logger.hist.length = 0; logger.lastRow = 0; logger.graphPedal=null;     // no numbers or trace from before the pause
                if (lights && (lights.running || lights.finding)) lights.stop();
                if (cabin) cabin.hold('inactive',true);
                for (const group of [live, peak, first, moved, bad, fuelT, fuelFail, fuelTry]) {
                    for (const key of Object.keys(group)) delete group[key];
                }
                Object.keys(hist).forEach(k=>{ if (Array.isArray(hist[k])) hist[k].length=0; });
                telemetry.entries = Object.create(null);
                powertrain.reset(); fuelSample=null;
                channelVisit++;channelsOpen=false;channelView.reset();
                ethanolConfirmed.clear(); guess = new GearGuess();
                stillSince = oilCarT = lastCar = 0;
                forgetPressureReference();
                sportOk = Activity.sportGuard(); unreliablePower = false;
                Hold.reset('main.'); Hold.reset('dash.'); Hold.reset('live.');
                debug.event('paused');
            }
        }
        onSetting(k => { if (k === 'hezifiedActive') updateActivity(); });
        updateActivity();
        const panic = ctx.panic || null;
        let obdHold = false;
        const mineForObd = (by) => obdHold && by === ctx.spec.id;
        ctx.panicQuiet = () => !!(panic && panic.on && mineForObd(panic.by));
        if (ctx.onPanic) ctx.onPanic((on, by) => {
            if (on && mineForObd(by)) return;                        // our own hold for the OBD tool: QM goes on
            stopAllOn = !!on;
            if(on)reports.close();
            if (on) { forgetPressureReference(); if (faults) faults.cancelClear(); }
            if (!on) { log.info('stop all ended: QM goes on'); return; }
            log.warn('stop all (from ' + by + '): QM gives the car back');
            if (isActive()) autoFlap.press('OEM').catch(() => {});
            if (lights) { try { lights.stop(); } catch (e) { /* stopped */ } }
            if (cabin) { try { if (cabin.lights && cabin.ours) cabin.lights.carColour(); cabin.hold('stopall', true); } catch (e) { /* gone */ } }
        });
        if (ctx.onPanic) ctx.onPanic((on) => { if (!on && cabin) cabin.hold('stopall', false); });
        const stopAllBtn = () => {
            if (settings.get('stopAll') !== true) return;
            settings.set('stopAll', false);
            if (!panic) return;
            if (panic.on) { obdHold = false; panic.set(false); } else { obdHold = false; panic.set(true); }
        };
        stopAllBtn();
        onSetting((k) => { if (k === 'stopAll') stopAllBtn(); });
        timers.every(() => {
            if (!isActive() || !panic) return;
            const want = shareState().shared && settings.get('obdStopOthers') !== 'off';
            if (want && !panic.on) { obdHold = true; panic.set(true); log.warn('obd share: the other apps stopped while the OBD tool uses the engine unit'); }
            else if (!want && obdHold) { obdHold = false; if (panic.on && panic.by === ctx.spec.id) panic.set(false); log.info('obd share: the other apps go on again'); }
        }, 2000).unref();
        initializedAt = Date.now();
        debug.event('ready');debug.flush();
        log.info('first render');
        const t0 = Date.now();
        render().then(() => log.info('first frame done ' + (Date.now() - t0) + ' ms')).catch((e) => log.warn('first render: ' + e));
}
} catch (error) {
    Support.earlyFailure(error,'moduleFailed');
    throw error;
}

