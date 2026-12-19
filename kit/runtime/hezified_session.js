'use strict';
const INACTIVE = Object.freeze({
    arm: 'off', tuner: 'off', wheelHold: 'off', driveLink: 'off', lightsEnable: false, stopAll: false,
    ambientBoost: false, ambientShift: false, cabinMode: 'off', cabinShift: false, cabinXmas: false,
    clusterWidget: 'off', clusterTheme7: 'car', clusterGuide: 'off', hud: 'off',
    popups: false, popupStart: false, pullPopup: false, boostFx: false,
    obdStopOthers: 'off', statsShare: 'off', logAuto: false
});

// Activation is never inferred from a previous launch, a rollback or an import.
// Pause clears all grants even if the saved preference was on.
const sessions = new WeakMap();
function choose(settings) {
    if (sessions.has(settings)) return sessions.get(settings);
    const rawGet = settings.get.bind(settings), rawSet = settings.set.bind(settings);
    const unlocked = new Set();
    const active = () => {
        if (!settings.memoryOnly && !settings.readFailure) return rawGet('hezifiedActive') === true;
        // A safe-mode observation invalidates optional grants. Keep Stop All available.
        unlocked.forEach(key => { if (key !== 'stopAll') unlocked.delete(key); });
        return false;
    };
    const locked = key => Object.prototype.hasOwnProperty.call(INACTIVE, key) &&
        (key === 'statsShare' || (!active() && key !== 'stopAll') || !unlocked.has(key));
    settings.get = key => locked(key) ? INACTIVE[key] : rawGet(key);
    settings.set = (key, value, by) => {
        if (key === 'hezifiedActive' && value !== true) unlocked.clear();
        // Never let a background import borrow an earlier grant for a different value.
        if (by !== 'user' && unlocked.has(key) && rawGet(key) !== value) unlocked.delete(key);
        if (by === 'user' && (active() || key === 'stopAll') && key !== 'statsShare' &&
            Object.prototype.hasOwnProperty.call(INACTIVE, key)) unlocked.add(key);
        try {
            const result = rawSet(key, value, by);
            if (value === INACTIVE[key] || rawGet(key) !== value) unlocked.delete(key);
            return result;
        } catch (e) { unlocked.delete(key); throw e; }
    };
    if (settings._replace) {
        const replace = settings._replace.bind(settings);
        settings._replace = (values, by) => { unlocked.clear(); return replace(values, by); };
    }
    if (settings.load) {
        const load = settings.load.bind(settings);
        settings.load = () => { unlocked.clear(); return load(); };
    }
    const session = Object.freeze({active, locked});
    sessions.set(settings,session);
    return session;
}
module.exports = { choose, INACTIVE };
