'use strict';

// A temperature interval has no Fahrenheit offset. Keep history in Celsius.
function temperatureDelta(c, unit) {
    return Number.isFinite(c) ? (unit === '°F' ? c * 1.8 : c) : null;
}
function intakeCaption(iat, outside, unit) {
    if (!Number.isFinite(iat) || !Number.isFinite(outside)) return '';
    const delta = temperatureDelta(iat - outside, unit);
    const magnitude = Math.round(Math.abs(delta));
    if (!magnitude) return 'Same as outside';
    return (delta > 0 ? '+' : '') + magnitude + unit + (delta > 0 ? ' over outside' : ' below outside');
}
function enginePause(rpm) {
    if (!Number.isFinite(rpm) || rpm < 0) return 'RPM unavailable';
    return rpm === 0 ? 'Engine off' : rpm <= 500 ? 'Low RPM' : '';
}
// Keep real, individual measurements visible even when judging a gap is inappropriate.
function comparison(g) {
    const paused = enginePause(g.rpm);
    if (paused) return { text: paused };
    if (!Number.isFinite(g.target)) return { text: g.why };
    if (!Number.isFinite(g.actual)) return { text: 'Actual unavailable' };
    if (!g.comparable) return { text: 'Different sample times' };
    if (g.target <= g.idle) return { text: 'Low request' };
    const gap = g.actual - g.target, magnitude = Math.abs(gap);
    if (magnitude === 0 || magnitude < g.tol) return { text: 'Within tolerance' };
    const unit = g.unit === '%' ? 'pp' : g.unit;
    const direction = gap > 0 ? ' above ' : ' below ';
    return { gap, text: magnitude.toFixed(g.decimals) + ' ' + unit + direction + (g.unit === '%' ? 'request' : 'target') };
}
function chargeAir(d) {
    return !!(d.freshness && d.freshness.iat && d.freshness.iat.source==='Charge air cooler');
}
// Provider identity matters even when two input percentages happen to agree.
function inputKind(d) {
    const meta=d.freshness && d.freshness.throttle;
    const source=meta && meta.source;
    if(source==='Accelerator pedal')return 'vehicle';
    if(source==='Engine pedal')return 'absolute';
    if(source==='Throttle plate sensor')return 'plate';
    return null;
}
function inputLabel(d) {
    const kind=inputKind(d);
    return kind==='vehicle'?'PEDAL':kind==='absolute'?'ABS PED':kind==='plate'?'PLATE':'INPUT';
}
module.exports = { chargeAir, inputKind, inputLabel, temperatureDelta, intakeCaption, enginePause, comparison };
