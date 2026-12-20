'use strict';
/**
 * Pull sample coverage and validation. The original positional sample columns
 * are unchanged; index 15 optionally contains the source freshness map.
 *
 * Full coverage requires at least five samples, 1.2 s of consecutive observed
 * time (2 s for Tune), the required RPM span, and >=80% fresh sample count
 * AND elapsed-duration coverage for every analysis's inputs. A gap over
 * 500 ms or invalid/duplicate/reversed timestamp interrupts the window.
 * Unversioned rows can still yield observations, but cannot verify freshness.
 */
const Powertrain = require('./hz_powertrain');
const Pressure = require('./hz_pressure');
const {inputKind} = require('./hz_measurements');
const NUM = (v) => typeof v === 'number' && isFinite(v);
const INDEX = { rpm: 1, boost: 2, lambda: 3, iat: 4, timing: 5, boostTarget: 6,
    hpfp: 7, lpfp: 8, throttle: 9, speed: 10, oil: 11, coolant: 12 };
const FRESH = 15, GAP_MS = 500, MIN_FRACTION = 0.8;
// Broad physical ranges reject invalid/sentinel measurements while preserving
// plausible extreme observations (including zero and negative boost/timing).
const RANGES = {
    rpm: [0, 15000], boost: [-1.5, 10], lambda: [0.1, 3], iat: [-80, 180],
    timing: [-90, 90], boostTarget: [-1.5, 10], hpfp: [0, 1000], lpfp: [0, 30],
    throttle: [0, 100], speed: [0, 500], oil: [-80, 220], coolant: [-80, 220],
    ethanol: [0, 100],
};
const LABELS = {
    complete: 'NO FLAGS IN SAMPLED DATA', partial: 'PARTIAL DATA', insufficient: 'INSUFFICIENT DATA',
};
const GROUPS = {
    pull: {
        context: ['rpm', 'throttle'],
        fuelling: ['boost', 'lambda'],
        boost: ['boost'],
        timing: ['timing'],
        intake: ['iat'],
        highPressure: ['hpfp'],
        lowPressure: ['lpfp'],
    },
    tune: {
        context: ['rpm', 'throttle'],
        fuelling: ['boost', 'lambda'],
        boost: ['boost', 'boostTarget'],
        timing: ['timing'],
        intake: ['iat'],
        highPressure: ['hpfp'],
        lowPressure: ['lpfp'],
        oil: ['oil'],
    },
};

function validValue(key, value) {
    if (!NUM(value)) return false;
    const range = RANGES[key];
    return !range || (value >= range[0] && value <= range[1]);
}

const FAST_SAMPLE_MS = 750;
function readingStatus(key, value, freshness) {
    const entry = freshness && freshness[key];
    const status = entry && typeof entry === 'object' ? entry.status : null;
    const age = NUM(entry) ? entry : entry && entry.ageMs;
    if (status === 'STALE') return 'stale';
    if (status === 'INVALID') return 'invalid';
    if (status === 'UNAVAILABLE' || status === 'UNSUPPORTED') return 'missing';
    if (value === null || value === undefined) return 'missing';
    if (!validValue(key, value)) return 'invalid';
    if (status === 'SIMULATED') return 'simulated';
    const maxAge = ['oil', 'coolant', 'iat', 'gearbox', 'ambient'].indexOf(key) >= 0 ? 2000 : FAST_SAMPLE_MS;
    if (NUM(age)) return age >= 0 && age <= maxAge ? 'fresh' : 'stale';
    return 'unverified';
}

/** Runtime logging keeps known-bad or expired readings blank. Legacy callers
 * that supply direct sample values can still record the observations. */
function loggerValue(key, value, freshness) {
    const status = readingStatus(key, value, freshness);
    return status === 'fresh' || status === 'unverified' || status === 'simulated' ? value : null;
}

// Only an identified, fresh pedal can indicate driver demand. Never
// normalize an absolute position or apply a guessed rest / travel range.
function driverPedal(d) {
    const kind=inputKind(d);
    return (kind==='vehicle' || kind==='absolute') &&
        readingStatus('throttle',d.throttle,d.freshness)==='fresh' &&
        d.freshness.throttle.status==='VALID' ? d.throttle : null;
}

function sample(d, now) {
    // Preserve all original offsets. Retired load cells stay blank. Only
    // the qualified actual channel may enter the historical pressure slot.
    const row = [now];
    row[13]=row[14]=null;
    const f=d.freshness||{};
    d=Object.assign({},d,{boost:Powertrain.value('boostActual',d),
        boostTarget:Powertrain.value('boostTarget',d),
        freshness:Object.assign({},f,{boost:f.boostActual})});
    const meta = {};
    Object.keys(INDEX).forEach((key) => {
        const v = d[key], status = readingStatus(key, v, d.freshness);
        row[INDEX[key]] = validValue(key, v) ? v : null;
        // Persist status even when a stale/invalid reading was masked upstream.
        if (status === 'invalid' || status === 'stale' || status === 'missing' || status === 'simulated') {
            const provided = d.freshness && d.freshness[key];
            const code = ({ invalid: 'INVALID', stale: 'STALE', missing: 'UNAVAILABLE', simulated: 'SIMULATED' })[status];
            meta[key] = Object.assign({}, typeof provided === 'object' ? provided : null, { status: code });
        } else if (d.freshness && d.freshness[key] != null) {
            meta[key] = d.freshness[key];
        }
    });
    row[FRESH] = meta;
    return row;
}

function assess(input, kind) {
    const groups = GROUPS[kind], required = Object.keys(INDEX).filter((k) =>
        Object.keys(groups).some((g) => groups[g].indexOf(k) >= 0));
    const rows = [], statuses = [], times = [];
    let breaks = 0, observedDurationMs = 0, previous = null, contiguous = true;
    (Array.isArray(input) ? input : []).forEach((r) => {
        if (!Array.isArray(r) || !NUM(r[0]) || (previous !== null && r[0] <= previous)) {
            breaks++;
            contiguous = false;
            return;
        }
        const dt = previous === null ? 0 : r[0] - previous;
        const continuous = contiguous && dt <= GAP_MS;
        if (continuous) observedDurationMs += dt; else breaks++;
        const line = [r[0]], state = {};
        Object.keys(INDEX).forEach((key) => {
            // Keep the original target in storage. Old rows without a
            // compatible measurement site cannot support a comparison.
            const meta=r[FRESH] || {};
            const blocked=key==='boostTarget' && !Pressure.compatible(meta.boost,meta.boostTarget);
            const v = blocked ? null : r[INDEX[key]], s = readingStatus(key, v, r[FRESH]);
            state[key] = s;
            line[INDEX[key]] = s === 'fresh' || s === 'unverified' ? v : null;
        });
        rows.push(line);
        statuses.push(state);
        times.push(continuous ? dt : 0);
        previous = r[0];
        contiguous = true;
    });
    const count = rows.length, durationMs = count > 1 ? rows[count - 1][0] - rows[0][0] : 0;
    const rpms = rows.map((r) => r[INDEX.rpm]).filter(NUM);
    const rpmSpan = rpms.length ? Math.max.apply(null, rpms) - Math.min.apply(null, rpms) : 0;
    const minimumDuration = kind === 'tune' ? 2000 : 1200, minimumSpan = kind === 'tune' ? 2500 : 1200;
    const fullThrottle = rows.filter((r) => r[INDEX.throttle] >= 90).length;
    const adequateWindow = count >= 5 && observedDurationMs >= minimumDuration && rpmSpan >= minimumSpan &&
        fullThrottle / count >= MIN_FRACTION && breaks === 0;
    function coverage(keys) {
        const result = { fresh: 0, unverified: 0, stale: 0, missing: 0, invalid: 0, simulated: 0,
            durationMs: 0, sampleFraction: 0, durationFraction: 0, complete: false };
        const fresh = (state) => keys.every((key) => state[key] === 'fresh');
        statuses.forEach((state, i) => {
            const states = keys.map((key) => state[key]);
            if (fresh(state)) {
                result.fresh++;
                if (i && fresh(statuses[i - 1])) result.durationMs += times[i];
            } else {
                ['unverified', 'stale', 'missing', 'invalid', 'simulated'].forEach((s) => {
                    if (states.indexOf(s) >= 0) result[s]++;
                });
            }
        });
        result.sampleFraction = count ? result.fresh / count : 0;
        result.durationFraction = durationMs ? result.durationMs / durationMs : 0;
        result.complete = adequateWindow && result.fresh >= 5 && result.sampleFraction >= MIN_FRACTION && result.durationFraction >= MIN_FRACTION;
        return result;
    }
    const channels = {}, analyses = {};
    Object.keys(INDEX).forEach((key) => { channels[key] = coverage([key]); });
    Object.keys(groups).forEach((g) => { analyses[g] = coverage(groups[g]); });
    const completeChannels = required.filter((key) => channels[key].complete).length;
    const completeAnalyses = Object.keys(analyses).filter((key) => analyses[key].complete).length;
    const anyMeasurement = required.some((key) => key !== 'rpm' && key !== 'throttle' &&
        (channels[key].fresh > 0 || channels[key].unverified > 0));
    const status = completeAnalyses === Object.keys(groups).length ? 'complete' :
        count >= 5 && observedDurationMs > 0 && anyMeasurement ? 'partial' : 'insufficient';
    return {
        rows, coverage: {
            status, label: status === 'complete' ? 'COVERAGE MET' : LABELS[status],
            completeChannels, requiredChannels: required.length, channels, analyses,
            sampleCount: count, inputSampleCount: Array.isArray(input) ? input.length : 0,
            durationMs, observedDurationMs, rpmSpan, fullThrottleSamples: fullThrottle, interruptions: breaks,
            missing: required.filter((key) => !count || channels[key].missing > 0),
            stale: required.filter((key) => channels[key].stale > 0),
            invalid: required.filter((key) => channels[key].invalid > 0),
            unverified: required.filter((key) => channels[key].unverified > 0),
            incomplete: required.filter((key) => !channels[key].complete),
        },
    };
}

function verdict(coverage, findings) {
    if (findings.some((f) => f.sev === 'check' && f.urgent)) return 'STOP AND CHECK';
    if (findings.some((f) => f.sev === 'check')) return 'CHECK';
    if (findings.some((f) => f.sev === 'watch')) return 'MONITOR';
    return LABELS[coverage.status];
}

module.exports = { INDEX, FRESH, GAP_MS, FAST_SAMPLE_MS, driverPedal, validValue, readingStatus, loggerValue, sample, assess, verdict };
