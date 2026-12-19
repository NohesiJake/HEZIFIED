'use strict';
/** Shared expiry and provenance for already-acquired telemetry; no transport or polling here. */
const mono = () => { const t = process.hrtime(); return t[0] * 1000 + t[1] / 1000000; };
const DYNAMIC = 2000, DIAGNOSTIC = 15000;
const TTL = {
    rpm: DYNAMIC, speed: DYNAMIC, gear: DYNAMIC, gearGuess: DYNAMIC, gearMode: DYNAMIC, stage: DYNAMIC,
    program: DYNAMIC, brakeOn: DYNAMIC, torque: DYNAMIC, powerPct: DYNAMIC, torquePct: DYNAMIC,
    powerCalc: DYNAMIC, gLat: DYNAMIC, gLong: DYNAMIC, boostFes: DYNAMIC, throttle: DYNAMIC,
    boostDme: 3000, boost2: 3000, boost: 3000, lmvFront: 3000, splitRear: 10000, awd: 10000, awdQual: 10000,
    oil: DIAGNOSTIC, coolant: DIAGNOSTIC, iat: DIAGNOSTIC, gearbox: DIAGNOSTIC, egs: DIAGNOSTIC,
    ambient: 60000, hpfp: 5000, lpfp: 5000, timing: 5000, lambda: 3000,
    ethanol: DIAGNOSTIC, boostTarget: 3000, boostActual: 3000, loadTarget: 3000,
    maf:5000, mapAbs:5000, stft1:5000, ltft1:5000, stft2:5000, ltft2:5000,
    lambdaCmd:3000, boostDelta:3000, atmosphere:120000,
    loadActual: 3000, misfire: 30000,
    tFL: 25000, tFR: 25000, tRL: 25000, tRR: 25000, pFL: 25000, pFR: 25000, pRL: 25000, pRR: 25000,
    ptFL: 25000, ptFR: 25000, ptRL: 25000, ptRR: 25000,
    oilPressure: 1000, knock: 1000, knockRetard: 1000,
    batteryVoltage: DIAGNOSTIC, portDuty: DIAGNOSTIC, cylinderCorrections: DIAGNOSTIC,
};
const DME_FIELDS = Object.freeze(['oilPressure','knock','knockRetard']);
const FUTURE = [...DME_FIELDS, 'batteryVoltage', 'portDuty', 'cylinderCorrections'];
const valid = (v) => v !== null && v !== undefined && (typeof v !== 'number' || Number.isFinite(v));
class Freshness {
    constructor(clock = mono) { this.clock = clock; this.entries = Object.create(null); }
    update(k, value, source = 'Vehicle signal', options = {}) {
        if (!valid(value)) return this.fail(k, typeof value === 'number' ? 'INVALID' : 'UNAVAILABLE', source);
        const ttl = DME_FIELDS.includes(k) ? Math.min(options.ttl || TTL[k], TTL[k]) : options.ttl;
        this.entries[k] = { at: options.at == null ? this.clock() : options.at, status: 'VALID', source, ttl, pressure:options.pressure };
    }
    fail(k, status = 'UNAVAILABLE', source) {
        const prior = this.entries[k];
        this.entries[k] = { at: prior ? prior.at : null, status, source: source || (prior && prior.source) || 'Vehicle signal', ttl: prior && prior.ttl };
    }
    state(k, now = this.clock()) {
        const e = this.entries[k], ttl = e && e.ttl || TTL[k] || DIAGNOSTIC;
        if (!e) return { status: FUTURE.includes(k) ? 'UNSUPPORTED' : 'UNAVAILABLE', ageMs: null,
            source:DME_FIELDS.includes(k)?'Qualification disabled':FUTURE.includes(k)?'No reader':null };
        const age = e.at == null ? null : now - e.at;
        const status = e.status === 'VALID' && (!Number.isFinite(age) || age < 0 || age >= ttl) ? 'STALE' : e.status;
        const state={ status, ageMs: age == null || age < 0 ? null : Math.round(age), source: e.source };
        if(e.pressure)state.pressure=e.pressure;
        return state;
    }
    fresh(k) { return this.state(k).status === 'VALID'; }
    snapshot(values, _legacy, untrusted = []) {
        const out = {}, freshness = {}, now = this.clock();
        for (const k of Object.keys(TTL)) {
            const value = values[k];
            const s = this.state(k, now);
            if (untrusted.includes(k) && s.status === 'VALID') s.status = 'UNAVAILABLE';
            if (!valid(value) && s.status === 'VALID') s.status = 'UNAVAILABLE';
            freshness[k] = s;
            out[k] = s.status === 'VALID' ? value : null;
        }
        out.freshness = freshness;
        return out;
    }
}
/** Reported zero alone may be an unpopulated tune field. Remember only validated positive values per candidate. */
function ethanolValue(value, candidate, confirmed) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) return null;
    if (value > 0) confirmed.add(candidate);
    return value > 0 || confirmed.has(candidate) ? value : null;
}
/** A calculation may combine only values from comparable sample times. Legacy preview fixtures lack metadata. */
function coherent(data, keys, maxSkew = 1000) {
    if (!keys.every((k) => typeof data[k] === 'number' && Number.isFinite(data[k]))) return false;
    if (!data.freshness) return true;
    const states = keys.map((key) => data.freshness[key]);
    return states.every((s) => s && s.status === 'SIMULATED') || states.every((s) => s && s.status === 'VALID' && Number.isFinite(s.ageMs) && s.ageMs >= 0) &&
        Math.max(...states.map((s) => s.ageMs)) - Math.min(...states.map((s) => s.ageMs)) <= maxSkew;
}
// Negative service replies can contain the words "out of range". Only
// a decoder failure can invalidate bytes. Silence is not a refusal.
function failureStatus(replies) {
    if(replies.length && replies.every(r=>r && /^NRC (31|11|12)\b/.test(r.why)))return 'UNSUPPORTED';
    if(replies.some(r=>r && !/^NRC /.test(r.why) &&
        /out of range|reply too short|unexpected reply length|invalid byte|invalid reply|wrong reply|invalid field/.test(r.why)))return 'INVALID';
    return 'UNAVAILABLE';
}
async function readReportedEthanol(reader, candidates, confirmed, attempt={}) {
    attempt.zero=false;
    attempt.replies=[];
    const start = reader.pick.ethanol || 0;
    for (let n = 0; n < candidates.length; n++) {
        const i = (start + n) % candidates.length, candidate = candidates[i];
        const key=reader.key(candidate), previous=reader.raws && reader.raws[key];
        const raw=await reader.read(candidate), reply=reader.raws && reader.raws[key];
        attempt.replies.push(reply && reply!==previous ? {why:reply.why} : null);
        if(raw===0)attempt.zero=true;
        if (i !== start) confirmed.clear();
        const value = ethanolValue(raw, key, confirmed);
        if (value === null) { confirmed.delete(key); continue; }
        reader.pick.ethanol = i;
        return value;
    }
    return null;
}
module.exports = { failureStatus, Freshness, TTL, DME_FIELDS, ethanolValue, readReportedEthanol, coherent };

