'use strict';
/** Keep formatted digits steady without delaying the acquisition, bars or warning colors. */
const HOLD_MS = 200, IDLE_MS = 1000, MAX_KEYS = 400;
const mono = () => { const t = process.hrtime(); return t[0] * 1000 + t[1] / 1000000; };
function create(clock = mono) {
    const entries = new Map(), scopes = new Map();
    let on = true;
    // Preserve formatted numeric leaders (including their units). Flags,
    // missing samples and status words never occupy a digit slot.
    const numeric = v => typeof v === 'string' && /^[+−-]?\d/.test(v) && !/(?:--|—)/.test(v);
    function reset(prefix) {
        if (prefix == null) { entries.clear(); scopes.clear(); return; }
        for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key);
        scopes.delete(prefix);
    }
    function scope(prefix, identity) {
        if (scopes.get(prefix) !== identity) { reset(prefix); scopes.set(prefix, identity); }
    }
    function txt(key, value, ms = HOLD_MS, identity, frameTime) {
        if (!on) return value;
        if (!numeric(value)) { entries.delete(key); return value; }
        const now = frameTime === undefined ? clock() : frameTime, old = entries.get(key);
        if (!old || old.identity !== identity || now < old.seen || now - old.seen >= IDLE_MS) {
            entries.delete(key);
            entries.set(key, { value, requested: value, at: now, seen: now, identity });
            if (entries.size > MAX_KEYS) entries.delete(entries.keys().next().value);
            return value;
        }
        old.seen = now; old.requested = value;
        if (now - old.at >= ms) { old.value = value; old.at = now; }
        entries.delete(key); entries.set(key, old);
        return old.value;
    }
    function setOn(v) { on = v !== false; if (!on) reset(); }
    function pending(prefix = '') {
        const now = clock();
        for (const [key, entry] of entries) if (key.startsWith(prefix) && now - entry.seen < IDLE_MS && entry.requested !== entry.value) return true;
        return false;
    }
    return { txt, reset, scope, setOn, pending, frameTime: () => on ? clock() : undefined };
}
module.exports = Object.assign({ HOLD_MS, create }, create());
