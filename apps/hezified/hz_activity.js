'use strict';
const {inputKind}=require('./hz_measurements');

// Successfully created native subscriptions already observe availability.
// Retry only failed setup. A late completion belongs to its original generation.
const delays = [1000, 4000, 15000, 60000];
function create(signals, timers, log) {
    let active = false, epoch = 0, lastRecovery = 0;
    const rows = [];
    function release(s) {
        if (s && s.shutdown) {
            try { Promise.resolve(s.shutdown()).catch(() => log.warn('Subscription cleanup failed')); }
            catch (_) { log.warn('Subscription cleanup failed'); }
        }
    }
    function register(iface, handlers, pollMs, ready) {
        const row = {iface, handlers, pollMs, ready, sub:null, retry:null, attempts:0, samples:{}, state:'inactive'};
        rows.push(row);
        if (active) connect(row, epoch);
    }
    async function connect(row, token) {
        if (!active || token !== epoch) return;
        row.state = row.attempts ? 'retrying' : 'starting';
        if (row.attempts) lastRecovery = Date.now();
        const h = {};
        let valid = true;
        for (const name of Object.keys(row.handlers)) {
            h[name] = value => {
                if (!valid || !active || epoch !== token) return;
                try {
                    row.handlers[name](value);
                    row.samples[name] = Date.now();
                } catch (_) { log.warn('Signal callback rejected'); }
            };
        }
        let sub;
        try { sub = await signals.watch(row.iface, '1', h, log, row.pollMs ? {pollMs:row.pollMs} : undefined); }
        catch (_) { sub = null; }
        if (!active || token !== epoch) { valid = false; release(sub); return; }
        if (sub && !sub.error && row.ready) {
            try { row.ready(sub); }
            catch (_) { valid = false; }
        }
        if (!valid || !sub || sub.error) {
            valid = false; release(sub);
            if (row.attempts === delays.length) {
                row.state = 'failed'; log.warn('Signal setup exhausted'); return;
            }
            row.state = 'cooldown';
            row.retry = timers.later(() => connect(row, token), delays[row.attempts++]);
            return;
        }
        row.sub = sub; row.state = 'subscribed';
    }
    function set(on) {
        if (active === on) return;
        active = on; epoch++;
        for (const row of rows) {
            timers.clear(row.retry); row.attempts = 0; row.samples = {};
            if (on) connect(row, epoch);
            else { release(row.sub); row.sub = null; row.state = 'inactive'; }
        }
    }
    return {register, set, generation:()=>epoch, lastRecovery:()=>lastRecovery,
        count:()=>rows.filter(r=>r.sub).length,
        retrying:()=>rows.some(r=>r.state === 'retrying' || r.state === 'cooldown'),
        snapshot:()=>rows.map(r=>({iface:r.iface.split('.').pop(), state:r.state, available:r.sub && r.sub.available,
            fields:Object.keys(r.handlers), pollMs:r.pollMs, samples:Object.assign({},r.samples)}))};
}

// A stuck sport-display channel can indicate high power with no engine load.
// Missing samples cannot prove a fault. A long gap breaks the evidence window.
function sportGuard() {
    let start = null, last = null, failed = false;
    function check(d, now) {
        if (failed) return false;
        const suspect=Number.isFinite(d.speed) && d.speed>=0 && d.speed<1 &&
            Number.isFinite(d.torque) && Math.abs(d.torque)<40 &&
            Number.isFinite(d.powerPct) && d.powerPct>=15;
        // The <5% rest test is defined only for normalized vehicle travel.
        // Decline an unverified input while the output looks inconsistent.
        // It cannot prove a stuck display or latch a failure for this drive.
        const meta=d.freshness && d.freshness.throttle;
        if(suspect && (inputKind(d)!=='vehicle' || meta.status!=='VALID' ||
            !Number.isFinite(meta.ageMs) || meta.ageMs<0 || meta.ageMs>=2000)){
            start=last=null;
            return false;
        }
        if (!suspect || !Number.isFinite(d.throttle) || d.throttle<0 || d.throttle>=5) {
            start = last = null; return true;
        }
        if (start === null || now < last || now - last > 1000) start = now;
        last = now;
        failed = now - start >= 3000;
        return !failed;
    }
    check.latched=()=>failed;
    return check;
}
module.exports = {create, sportGuard};
