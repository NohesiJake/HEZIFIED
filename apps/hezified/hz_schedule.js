'use strict';
// Only redistribute approved keys inside the caller's existing timer.
// One paired key uses two slots. Leave sharing and pull selection untouched.
function select(base, ctx) {
    if (ctx.stopped || !ctx.available) return [];
    if (!ctx.dashboard || ctx.shared || ctx.pulling) return base;
    const extra = [], n = ctx.round % 10;
    const add = k => { if (ctx.allowed(k) && !base.includes(k)) extra.push(k); };
    if (n % 2 === 0) add('boostCtl');
    else {
        if (ctx.ethanol && (n === 1 || n === 7)) add('ethanol');
        if (ctx.pressure && n === 3) add('lpfp');
        if (ctx.pressure && n === 5) add('hpfp');
    }
    const bank = base.filter(k => k === 'boost' || k === 'boost2');
    const cost = keys => keys.reduce((v,k)=>v+(k==='boostCtl'||k==='load'?2:1),0);
    // Never displace selected recording channels or exceed Live View's envelope.
    if (ctx.recording) return cost(base)+cost(extra) <= bank.length+8 ? base.concat(extra) : base;
    if (!extra.length) return base;
    const priority = n%2 ? ['lambda','throttle','iat'] : ['throttle','lambda','iat'];
    return bank.concat(extra, priority.filter(k=>base.includes(k)).slice(0,3-cost(extra)));
}
module.exports = { select };
