'use strict';
// A session is selected once, before loading any vehicle transport.
// Settings changes select the next launch; the active mode never changes in place.
const INACTIVE = Object.freeze({
    arm: 'off', tuner: 'off', wheelHold: 'off', driveLink: 'off', lightsEnable: false, stopAll: false,
    ambientBoost: false, ambientShift: false, cabinMode: 'off', cabinShift: false, cabinXmas: false,
    clusterWidget: 'off', clusterTheme7: 'car', clusterGuide: 'off', hud: 'off',
    popups: false, popupStart: false, pullPopup: false, boostFx: false,
    obdStopOthers: 'off', statsShare: 'off', logAuto: false
});

function isolatedSignals() {
    const counters = { watch: 0, proxy: 0, set: 0, call: 0 };
    const unavailable = () => Promise.reject(new Error('Isolated demo transport'));
    const signals = Object.freeze({
        watch: async iface => { counters.watch++; return { iface, available: false, error: 'Isolated demo', shutdown() {} }; },
        proxy: () => { counters.proxy++; return unavailable(); },
        set: () => { counters.set++; return unavailable(); },
        call: () => { counters.call++; return unavailable(); },
        watching: () => 0
    });
    return { signals, counters };
}

function localPanic(id) {
    const listeners = [];
    const state = {
        local: true, on: false, by: '', set(on) {
            state.on = !!on; state.by = state.on ? id : '';
            listeners.slice().forEach(fn => fn(state.on, state.by));
            return state.on;
        }, watch(fn) { listeners.push(fn); }, close() { listeners.length = 0; }
    };
    return state;
}

function choose(settings, safe) {
    const rawGet = settings.get.bind(settings);
    const rawSet = settings.set.bind(settings);
    const allowed = () => rawGet('vehicleSession') === 'vehicle' && ['auto','off'].includes(rawGet('demo'));
    const isolated = !!safe || !allowed();
    const unlocked = new Set();
    // Preserve the on-disk preferences. On a vehicle session, activation
    // settings stay inactive until a user explicitly changes them in that session.
    if (!isolated) {
        settings.get = key => Object.prototype.hasOwnProperty.call(INACTIVE, key) && !unlocked.has(key)
            ? INACTIVE[key] : rawGet(key);
        settings.set = (key, value, by) => {
            if (by === 'user' && Object.prototype.hasOwnProperty.call(INACTIVE, key)) unlocked.add(key);
            return rawSet(key, value, by);
        };
    }
    const transport = isolated ? isolatedSignals() : null;
    return Object.freeze({
        isolated, signals: transport && transport.signals, counters: transport && transport.counters,
        mode: isolated ? 'ISOLATED DEMO' : 'VEHICLE SESSION',
        pending: () => (!allowed()) !== isolated,
        locked: key => !isolated && Object.prototype.hasOwnProperty.call(INACTIVE,key) && !unlocked.has(key)
    });
}
module.exports = { choose, isolatedSignals, localPanic, INACTIVE };
