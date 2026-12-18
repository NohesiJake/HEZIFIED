'use strict';
// HEZIFIED uses only the passive decoding helpers from this kit module.
const SCALE = {
    rpm: { factor: 0.25, offset: 0, invalid: 65535 },
    speed: { factor: 0.015625, offset: 0, invalid: 65535 },
    accel: { factor: 0.002, offset: -65, invalid: 65535 },
    temp: { factor: 1, offset: -48, invalid: 255 },
    // 12 bit, 0.5 Nm per bit with 0 Nm at raw 2047 (negative = engine braking), 4095 = 'no value'
    torque: { factor: 0.5, offset: -1023.5, invalid: 65535, invalidFrom: 4095 },
};
const GEARS = { G1: 1, G2: 2, G3: 3, G4: 4, G5: 5, G6: 6, G7: 7, G8: 8, G9: 9, G10: 10, R: -1, N_OR_P: 0 };
// the binding may hand enums over as names or as wire numbers (G1 = 3 ... G10 = 12, R = 1, N_OR_P = 2)
const gearOf = (x) => (typeof x === 'number' ? (x >= 3 && x <= 12 ? x - 2 : x === 1 ? -1 : x === 2 ? 0 : undefined) : GEARS[x]);
// selector position (statusActualStageDrive): names or wire numbers (P = 1, R = 2, N = 3, D = 4);
// the gear field alone can't tell P from N (both N_OR_P)
const STAGES = { P: 'P', R: 'R', N: 'N', D: 'D', 1: 'P', 2: 'R', 3: 'N', 4: 'D' };
const stageOf = (x) => STAGES[x];
// VehicleCondition.statusConditionVehicle (BMW's vehicle state): names or wire numbers -> number.
// 5 = WOHNEN (living, no ignition), 7 = PRUEFEN_ANALYSE_DIAGNOSE (ignition on), 8 = drive
// readiness starting, 10 = FAHREN (drive-ready / READY, also with the engine off on a hybrid),
// 12 = drive readiness ending; 15 = no value.
const { conditionOf } = require('./condition');
/**
 * DataPowerTrain2.statusGearSelectionDrive: P / R / N and the engaged gear in one enum, names or
 * wire numbers (N = 1, R = 2, P = 3, NP = 4, _1 = 5 ... _9 = 13) -> { stage, gear } or undefined.
 * Some cars never send statusGearboxDrive; this field comes in another event group.
 */
function selectionOf(x) {
    const n = typeof x === 'number' ? x : { N: 1, R: 2, P: 3, NP: 4 }[x] || (/^_\d$/.test(String(x)) ? 4 + Number(String(x).slice(1)) : undefined);
    if (n === 1) return { stage: 'N', gear: 0 };
    if (n === 2) return { stage: 'R', gear: -1 };
    if (n === 3) return { stage: 'P', gear: 0 };
    if (n === 4) return { stage: undefined, gear: 0 };              // N or P, not told apart
    if (n >= 5 && n <= 13) return { stage: 'D', gear: n - 4 };
    return undefined;                                               // initialising / invalid
}

/**
 * The gear the cluster shows (de.bmw.powertrain.Powertrain dataDisplayGearboxSecure; the head unit's catalog names its
 * parts dummy1..8): dummy1 the gear (_1_P_GANG .. _9_P__GANG = 1..9, 0 blank, 15 no value), dummy4 the position
 * (P = 1, R = 2, N = 3, D = 4, 0 off, 7 no value). A manual's gear comes only from here (no gearbox unit, the engine
 * unit sends it for the cluster, issue #301); BMW's own car-data app reads it too. -> { stage, gear } or undefined.
 */
const DISPLAY_POS = { P: 'P', R: 'R', N: 'N', D: 'D', 1: 'P', 2: 'R', 3: 'N', 4: 'D' };
function displayGearOf(v) {
    if (!v || typeof v !== 'object') return undefined;
    const g = v.dummy1 !== undefined ? v.dummy1 : v.displayGear, pos = DISPLAY_POS[v.dummy4 !== undefined ? v.dummy4 : v.displayPositionGearbox];
    const m = /^_(\d)_P_+GANG$/.exec(String(g));
    const n = typeof g === 'number' ? (g >= 1 && g <= 9 ? g : undefined) : m ? Number(m[1]) : undefined;
    if (pos === 'R') return { stage: 'R', gear: -1 };
    if (pos === 'P' || pos === 'N') return { stage: pos, gear: 0 };
    if (n !== undefined) return { stage: pos, gear: n };
    return undefined;
}
const DISPLAY_GEAR = ['de.bmw.powertrain.Powertrain', 'dataDisplayGearboxSecure'];

// app.json "signals" entries per group (copy into the app)
const SIGNALS = {
    rpm: ['de.bmw.infotainment.vehicle.CDS', 'statusEngineSpeed2'],
    temps: ['de.bmw.infotainment.vehicle.CDS', 'statusEngineTemperature'],
    speed: ['de.bmw.infotainment.vehicle.Vehicle2', 'statusCarSpeed2'],
    accel: ['de.bmw.infotainment.vehicle.CDS2', 'statusLongitudinalAccelerationMassCenter', 'statusLateralAccelerationMassCenter'],
    gear: ['de.bmw.infrastructure.VehicleInformation', 'statusGearboxDrive', 'DataPowerTrain2'],
    torque: ['de.bmw.infotainment.drivingexcitement.FES', 'statusActualValueTorque2'],
    condition: ['de.bmw.infrastructure.VehicleCondition', 'VehicleCondition'],
    clusterGear: DISPLAY_GEAR,
};

/* No engine runs below this. A hybrid's engine stopping leaves its last value of the run-down as
 * the signal (160 rpm seen with the engine off), so anything lower reads as stopped. */
const ENGINE_STOPPED_RPM = 400;
const engineRpm = (v) => (typeof v === 'number' && v < ENGINE_STOPPED_RPM ? 0 : v);

/**
 * Learns the gearbox from rpm/speed ratios (one cluster per gear) so a gear
 * can be shown even when the car doesn't publish statusGearboxDrive.
 */
class GearGuess {
    constructor() { this.cl = []; }
    feed(rpm, kmh) {
        if (!(rpm > 1100 && kmh > 8)) return null;
        const k = rpm / kmh;
        let c = this.cl.find((x) => Math.abs(x.k - k) / x.k < 0.05);
        if (!c) { if (this.cl.length > 24) this.cl.sort((a, b) => b.n - a.n).pop(); c = { k, n: 0 }; this.cl.push(c); }
        c.n++; c.k += (k - c.k) / Math.min(c.n, 50);
        if (c.n > 30 && c.age !== 0) { c.age = 0; this.changed = true; }
        const gears = this.cl.filter((x) => x.n > 30).sort((a, b) => b.k - a.k);
        const i = gears.findIndex((x) => Math.abs(x.k - k) / x.k < 0.05);
        return i < 0 ? null : i + 1;
    }
    /** The gears learned on earlier drives (save()'s list): each counts at once, so a gear is numbered right
     * before the lower ones were used this drive (a manual: the car sends no gear). One not used for 5 drives
     * is dropped (a ratio from a slipping clutch, a changed final drive). */
    load(list) {
        if (!Array.isArray(list)) return;
        list.forEach((x) => {
            if (!x || !(x.k > 0) || !isFinite(x.k) || this.cl.length > 24) return;
            const age = (Number(x.age) || 0) + 1;
            if (age <= 5) this.cl.push({ k: x.k, n: 31, age });
        });
    }
    save() { this.changed = false; return this.cl.filter((x) => x.n > 30).map((x) => ({ k: Math.round(x.k * 1e4) / 1e4, age: x.age || 0 })); }
}

module.exports = { SIGNALS, GearGuess, selectionOf, gearOf, displayGearOf, DISPLAY_GEAR, conditionOf };
