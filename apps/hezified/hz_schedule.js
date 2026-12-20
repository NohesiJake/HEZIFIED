'use strict';
// Only redistribute approved keys inside the caller's existing timer.
// One paired key uses two slots. Leave sharing and pull selection untouched.
const cost = keys => keys.reduce((v,k)=>v+(k==='boostCtl'?2:1),0);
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
    const bank = base.filter(k => k === 'boost');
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
function spare(keys, dashboardRecording=false){
    // Same combined envelope as select() after its existing dashboard extras.
    const used=cost(keys.filter(k=>k!=='boost'));
    return Math.max(0,(dashboardRecording?8:3)-used);
}
// A partial final group can refresh a recorded mixture after the full
// group. On secondary pages, placing lambda in the first group keeps the
// next opportunity from landing just *before* the 750 ms age threshold.
// Latch at the start of a rotation so changing pages cannot skip a
// selected field. Keep dashboard ordering and observation priority.
function logPeriod(singles,pair) {
    const first=pair?1:3;
    return 1+Math.max(0,Math.ceil((singles.length-first)/3));
}
function leadMixture(singles,pair,round,secondary,prior){
    const tail=singles.length-1;
    if(!pair || singles[0]!=='iat' || singles[1]!=='lambda' || tail<=3 || tail%3===0)return false;
    return round%logPeriod(singles,pair)===0 ? secondary : prior;
}
// Pack selected single reads around the indivisible boost pair. A full
// selection must not starve the pair. Engine banks remain in the caller.
function logRound(singles, pair, round, lead=false){
    if(lead && pair && singles[0]==='iat' && singles[1]==='lambda')
        singles=['lambda','iat'].concat(singles.slice(2));
    const keys=pair?['boostCtl',...singles]:singles;
    if(cost(keys)<=3)return keys;
    const first=pair?1:3;
    const phase=round%logPeriod(singles,pair);
    if(!phase)return pair?['boostCtl',...singles.slice(0,1)]:singles.slice(0,3);
    const start=first+3*(phase-1);
    return singles.slice(start,start+3);
}
// The open logger can preview more work than an external AFR display
// can wait behind. When no file is open, reserve one of every six
// slots for that display. Visit the pair together and rotate through
// the other preview keys. Never change what a recording selects.
function previewRound(singles,pair,round){
    const rest=singles.filter(k=>k!=='lambda'), first=round%2===0;
    if(first && pair)return ['lambda','boostCtl'];
    const keys=first?['lambda']:[];
    const start=Math.floor(round/2)*(pair?3:5)+(pair || first?0:2);
    const n=Math.min(rest.length,3-keys.length);
    for(let i=0;i<n;i++)keys.push(rest[(start+i)%rest.length]);
    return keys;
}
// Stabilize the completion time of the recorded mixture and the whole
// pressure pair, even on rounds where the dashboard also wants the pair.
// Only reorder existing keys. Keep any engine banks at the front.
function recordedOrder(keys, banks){
    if(!keys.includes('lambda'))return keys;
    const rest=keys.filter(k=>k!=='lambda' && k!=='boostCtl');
    if(keys.includes('boostCtl'))rest.splice(banks,0,'lambda','boostCtl');
    else rest.splice(banks,0,'lambda');
    return rest;
}
// Only active pages which paint a mixture readout can spend a spare
// slot. The recorder and external renderer have independent demand.
function centerMixture(page, now, surfaces){
    const seen=surfaces[page];
    return Number.isFinite(seen) && now>=seen && now-seen<1500;
}
// The existing dashboard timer waits 400 ms after all replies.
const DASH_WAIT_MS=400, KICK_MS=600;
// An optional display request must finish behind the selected log reads.
// Once the next kick is already due there is no idle budget to borrow.
function displayRoom(elapsed){
    return Number.isFinite(elapsed) && elapsed>=0 && elapsed<=KICK_MS;
}
// At most one extra group may use a round. With 1 s expiry, even
// zero-latency reads cannot revisit three groups in time. Never displace
// the existing rotation, assume a skipped request is free or split a pair.
function dashboardSlot(base,ctx,needs,actual){
    if(!ctx || !ctx.dashboard || !ctx.available || ctx.stopped || ctx.recording || ctx.shared || ctx.pulling ||
        !Array.isArray(base) || !Array.isArray(actual) || typeof ctx.allowed!=='function' ||
        !Number.isSafeInteger(ctx.round) || ctx.round<0 || !Number.isSafeInteger(ctx.fuelRound) || ctx.fuelRound<0 ||
        !Array.isArray(needs) || !needs.length || needs.length>2 || new Set(needs).size!==needs.length ||
        needs.some(k=>!['oilPressure','knock'].includes(k)))return null;
    // Evaluate the full eight-round production rotation. Reserve the EGS
    // fallback even when a current signal might let that read be skipped.
    const free=[3,3];
    for(let i=0;i<8;i++){
        const round=ctx.round+i, parity=round%2;
        const keys=select(base,Object.assign({},ctx,{round}));
        const egs=ctx.egs && (ctx.fuelRound+i)%4===0 && !keys.includes('egs');
        free[parity]=Math.min(free[parity],Math.max(0,spare(keys)-(egs?1:0)));
    }
    const costOf=k=>k==='oilPressure'?2:k?1:0;
    // Fixed phases give the two groups equal service even after a timeout.
    // A single group may also use the opposite phase when every round fits.
    const first=needs[0], second=needs[1]||null;
    let plan;
    if(free[0]>=costOf(first) && free[1]>=costOf(second))plan=[first,second];
    else if(free[1]>=costOf(first) && free[0]>=costOf(second))plan=[second,first];
    else return null;
    const phase=ctx.round%2;
    const key=plan[phase] || (free[phase]>=costOf(first)?first:'');
    // Check the actual scheduled reads as well. '' means a planned idle
    // phase, null means the requested configuration has no safe assignment.
    return spare(actual)>=costOf(key)?key:null;
}
module.exports = { select, sensors, spare, logRound, previewRound, leadMixture, recordedOrder, centerMixture, displayRoom, dashboardSlot, DASH_WAIT_MS, KICK_MS };
