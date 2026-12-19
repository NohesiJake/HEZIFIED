'use strict';
// Only redistribute approved keys inside the caller's existing timer.
// One paired key uses two slots. Leave sharing and pull selection untouched.
const cost = keys => keys.reduce((v,k)=>v+(k==='boostCtl'||k==='load'?2:1),0);
function select(base, ctx) {
    if (ctx.stopped || !ctx.available) return [];
    if (!ctx.dashboard || ctx.shared || ctx.pulling) return base;
    const extra = [], n = ctx.round % 8;
    const add = k => { if (ctx.allowed(k) && !base.includes(k)) extra.push(k); };
    if (n % 2 === 0) add('boostCtl');
    else {
        // Pressure expires in five seconds. Visit both rails every four rounds.
        if (ctx.pressure && (n === 1 || n === 5)) { add('lpfp'); add('hpfp'); }
        if (ctx.ethanol && n === 7) add('ethanol');
    }
    const bank = base.filter(k => k === 'boost' || k === 'boost2');
    // Never displace selected recording channels or exceed Live View's envelope.
    if (ctx.recording) return cost(base)+cost(extra) <= bank.length+8 ? base.concat(extra) : base;
    // Even rounds reserve room for throttle. The spare odd rounds guarantee
    // intake temperature and lambda even with both rails and ethanol selected.
    const priority = n % 2 ? ['lambda','iat','throttle'] : ['throttle','lambda','iat'];
    return bank.concat(extra, priority.filter(k=>base.includes(k)).slice(0,3-cost(extra)));
}

// Refresh only visible diagnostic rows. Never request a signal-only field.
// A round has at most three slots beyond the engine banks, as on the dashboard.
function sensors(visible, round, allowed) {
    const groups = [], has = k => visible.includes(k);
    const add = (group, key, needed) => {
        if (needed && allowed(key)) group.push(key);
    };
    const boost = [], charge = [], pressure = [], thermal = [];
    add(boost, 'boostCtl', has('boostTarget') || has('boostActual'));
    add(boost, 'lambda', has('lambda'));
    add(boost, 'throttle', has('throttle'));
    add(charge, 'load', has('loadTarget') || has('loadActual'));
    add(charge, 'timing', has('timing'));
    add(pressure, 'lpfp', has('lpfp'));
    add(pressure, 'hpfp', has('hpfp'));
    add(pressure, 'ethanol', has('ethanol'));
    add(thermal, 'iat', has('iat'));
    add(thermal, 'oil', has('oil'));
    if (boost.length) groups.push(boost);
    if (charge.length) groups.push(charge);
    if (pressure.length) groups.push(pressure);
    if (thermal.length) groups.push(thermal);
    return groups.length ? groups[round % groups.length] : [];
}
function spare(keys){
    const used=cost(keys.filter(k=>k!=='boost' && k!=='boost2'));
    return Math.max(0,3-used);
}
module.exports = { select, sensors, spare };
