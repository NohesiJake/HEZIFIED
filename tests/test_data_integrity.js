'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PullCoach, shiftWord } = require('../apps/hezified/qm_pull');
const { analyse } = require('../apps/hezified/qm_tune');
const Q = require('../apps/hezified/qm_coverage');
const { Logger, CHANNELS, PRESETS } = require('../apps/hezified/qm_logger');

const base = Date.now();
const noopLog = { info() {}, warn() {} };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hezified-data-'));
let count = 0;
function fixture(values) {
    const data = Object.assign({
        rpm: 2500, speed: 70, throttle: 100, boostActual: 1.2, boostTarget: 1.2, lambda: 0.82,
        iat: 30, timing: 12, hpfp: 200, lpfp: 5.5, oil: 95, coolant: 90,
        loadTarget: 150, loadActual: 150, gearMode: 'M',
    }, values);
    data.freshness = Object.keys(Q.INDEX).reduce((m, key) => {
        m[key] = { status: data[key] == null ? 'UNAVAILABLE' : 'VALID', ageMs: 0, source: key==='throttle'?'Accelerator pedal':'fixture' };
        return m;
    }, {});
    // Matched, synthetic comparison site for the positive-control analyses.
    delete data.freshness.boost;
    for(const [key,did] of [['boostActual','580B'],['boostTarget','4AB0']]){
        const pressure=require('../apps/hezified/hz_pressure').describe(key,{did},base,true);
        pressure.location='fixture';
        data.freshness[key]={status:'VALID',ageMs:0,source:pressure.source,pressure};
    }
    return data;
}
function rows(change) {
    return Array.from({ length: 31 }, (_, i) => {
        const d = fixture({ rpm: 2500 + i * 100, speed: 70 + i });
        if (change) change(d, i);
        return Q.sample(d, base + 100 * i);
    });
}
function coach() {
    const dir = path.join(tmp, 'p' + ++count);
    fs.mkdirSync(dir);
    let m = 0;
    const p = new PullCoach({ dir, log: noopLog, mono: () => m });
    return { p, dir, setTime(ms) { m = ms; } };
}
function feed(p, changes, start, step) {
    for (let i = 0; i <= 30; i++) {
        const d = fixture({ rpm: 2500 + 100 * i, speed: 70 + i });
        if (changes) changes(d, i);
        p.feed(d, 3, start + (step || 100) * i, { red: 7000, cold: 7000 });
    }
    p.feed(fixture({ rpm: 4200 }), 4, start + 31 * (step || 100), { red: 7000, cold: 7000 });
    return p.report();
}
function remove(d, key) {
    if(key==='boost')key='boostActual';
    delete d[key]; d.freshness[key] = { status: 'UNAVAILABLE', ageMs: null };
}
function only(d, keys) {
    Object.keys(Q.INDEX).forEach((k) => { if (keys.indexOf(k) < 0) remove(d, k); });
}

try {
    assert.strictEqual(analyse([]).verdict, 'INSUFFICIENT DATA');
    assert.strictEqual(analyse([rows()[0]]).verdict, 'INSUFFICIENT DATA');
    assert.strictEqual(analyse(rows((d) => only(d, ['rpm']))).verdict, 'INSUFFICIENT DATA');
    assert.strictEqual(analyse(rows((d) => only(d, ['speed']))).verdict, 'INSUFFICIENT DATA');

    // Confirmed 31-sample reproduction. A useful speed/time profile remains,
    // but no engine measurement justifies a grade, BEST or OK verdict.
    const c = coach();
    const repro = feed(c.p, (d) => only(d, ['rpm', 'speed', 'throttle']), base);
    assert.strictEqual(repro.coverage.sampleCount, 31);
    assert.strictEqual(repro.coverage.durationMs, 3000);
    assert.strictEqual(repro.grade, null);
    assert.strictEqual(repro.score, null);
    assert.strictEqual(repro.best, false);
    assert.strictEqual(repro.timingBest, true);
    assert.strictEqual(repro.verdict, 'INSUFFICIENT DATA');
    assert.strictEqual(analyse(c.p.lastPull().samples).verdict, 'INSUFFICIENT DATA');
    const next = feed(c.p, (d) => only(d, ['rpm', 'speed', 'throttle']), base + 10000, 80);
    assert(next.delta < 0, 'timing comparison survives unavailable engine channels');
    assert.strictEqual(next.best, false);
    const preserved=JSON.stringify(c.p.data.best);
    const gap=feed(c.p,(d,i)=>{if(i===23)d.freshness.throttle={status:'STALE',ageMs:5000};},base+20000,65);
    assert.equal(gap.id,base+20000);
    assert(!gap.timingEligible && !gap.timingBest);
    assert.equal(JSON.stringify(c.p.data.best),preserved);

    ['boost', 'lambda', 'hpfp', 'lpfp', 'timing'].forEach((key) => {
        const change = (d) => remove(d, key);
        const result = analyse(rows(change));
        assert.strictEqual(result.verdict, 'PARTIAL DATA', key);
        assert(result.coverage.incomplete.includes(key), key);
        assert(result.coverage.missing.includes(key), key);
        assert.strictEqual(feed(coach().p, change, base).grade, null, key);
    });
    assert(rows().every(row=>row[13]===null && row[14]===null && !row[15].loadActual && !row[15].loadTarget));
    ['boostTarget', 'oil'].forEach((key) => {
        assert.strictEqual(analyse(rows((d) => remove(d, key))).verdict, 'PARTIAL DATA', key);
    });
    const stale = rows((d, i) => {
        d.freshness.boostActual = { status: 'STALE', ageMs: i + 800 };
        d.boostActual = null;      // Runtime has already masked its value.
        d.freshness.lambda = { status: 'VALID', ageMs: 1000 };
    });
    const staleResult = analyse(stale);
    assert.strictEqual(staleResult.verdict, 'PARTIAL DATA');
    assert(staleResult.coverage.stale.includes('boost'));
    assert(staleResult.coverage.stale.includes('lambda'));
    assert.strictEqual(staleResult.coverage.channels.boost.fresh, 0);
    const invalid = analyse(rows((d) => {
        d.timing = Infinity; d.lambda = -0.5; d.hpfp = NaN; d.lpfp = 500;
    }));
    assert.strictEqual(invalid.verdict, 'PARTIAL DATA');
    ['timing', 'lambda', 'hpfp', 'lpfp'].forEach((k) => assert(invalid.coverage.invalid.includes(k)));

    const interrupted = rows();
    interrupted.forEach((r, i) => { if (i > 15) r[0] += 2500; });
    assert.strictEqual(analyse(interrupted).coverage.interruptions, 1);
    assert.strictEqual(analyse(interrupted).verdict, 'PARTIAL DATA');
    assert(analyse(interrupted).coverage.observedDurationMs < analyse(interrupted).coverage.durationMs);
    const reversed = rows();
    reversed[10][0] = reversed[9][0];
    assert.strictEqual(analyse(reversed).verdict, 'PARTIAL DATA');
    assert(analyse(reversed).coverage.interruptions > 0);

    const valid = analyse(rows());
    assert.strictEqual(valid.verdict, 'NO FLAGS IN SAMPLED DATA');
    assert.strictEqual(valid.coverage.status, 'complete');
    assert.strictEqual(valid.coverage.completeChannels, valid.coverage.requiredChannels);
    const report = feed(coach().p, null, base);
    assert.strictEqual(report.grade, 'A');
    assert.strictEqual(report.score, 100);
    assert.strictEqual(report.best, true);
    assert.strictEqual(report.endedAt, base + 3100);
    assert.strictEqual(Q.validValue('timing', -10), true);
    assert.strictEqual(Q.validValue('boost', -0.5), true);
    assert.strictEqual(Q.validValue('hpfp', 0), true);
    assert.strictEqual(Q.validValue('lambda', 0), false);

    const partialWarning = (d, i) => {
        remove(d, 'timing'); remove(d, 'hpfp'); d.lambda = i > 15 ? 0.98 : 0.82;
    };
    const flagged = analyse(rows(partialWarning));
    assert.strictEqual(flagged.coverage.status, 'partial');
    assert.strictEqual(flagged.verdict, 'STOP AND CHECK');
    const warnedPull = feed(coach().p, partialWarning, base);
    assert.strictEqual(warnedPull.grade, null);
    assert(warnedPull.notes.some((note) => /LEAN/.test(note)));
    assert.strictEqual(warnedPull.verdict, 'STOP AND CHECK');
    const low = analyse(rows((d) => { remove(d, 'boost'); d.lpfp = 2.5; }));
    assert.strictEqual(low.verdict, 'STOP AND CHECK');
    assert(low.findings.some((f) => /Low-pressure fuel/.test(f.title)));
    const monitor = analyse(rows((d) => { remove(d, 'timing'); d.lpfp = 4; }));
    assert.strictEqual(monitor.verdict, 'MONITOR');
    const check = analyse(rows((d) => { remove(d, 'lambda'); d.boostActual = 0.7; }));
    assert.strictEqual(check.verdict, 'CHECK');
    assert(!analyse(rows((d) => { d.lambda = 0.82; remove(d, 'boost'); })).findings.some((f) => f.sev === 'ok' && /LAMBDA|AFR/.test(f.title)));

    const mixed=rows(d=>{d.boostActual=0.5;d.freshness.boostTarget.pressure.location='unknown';});
    const unqualified=analyse(mixed);
    assert.equal(unqualified.stats.boostErr,undefined);
    assert(unqualified.rows.every(row=>row[6]===null));
    assert(mixed.every(row=>row[6]===1.2));
    const old = coach();
    const oldRows = rows().map((r) => r.slice(0, 15));
    fs.writeFileSync(path.join(old.dir, 'pulls.json'), JSON.stringify({
        best: {}, reports: [{ id: base, at: base, gear: 3, grade: 'A', score: 100, best: true, notes: [] }],
        lastPull: { report: { id: base, at: base, gear: 3, grade: 'A', score: 100, best: true }, samples: oldRows },
    }));
    const loaded = new PullCoach({ dir: old.dir, log: noopLog });
    assert.strictEqual(loaded.history()[0].legacyGrade, 'A');
    assert.strictEqual(loaded.history()[0].grade, null);
    assert.strictEqual(loaded.lastPull().report.shift, null);
    assert.strictEqual(loaded.lastPull().samples[0].length, 15);
    assert.strictEqual(analyse(oldRows).verdict, 'PARTIAL DATA');
    assert(analyse(oldRows).coverage.unverified.includes('boost'));

    // Upstream classification boundaries and cold-zone precedence.
    assert.deepStrictEqual(shiftWord(6400, 0, 7000, 7000), { word: 'SPOT ON', tone: 'green' });
    assert.strictEqual(shiftWord(6399, 0, 7000, 7000).word, 'EARLY');
    assert.strictEqual(shiftWord(6920, 149, 7000, 7000).word, 'LATE');
    assert.strictEqual(shiftWord(7000, 150, 7000, 7000).word, 'LIMITER');
    assert.strictEqual(shiftWord(5110, 500, 7000, 5000).word, 'COLD REV');
    assert.strictEqual(shiftWord(4300, 0, 7000, 5000).word, 'SPOT ON');
    assert.strictEqual(shiftWord(4299, 0, 7000, 5000).word, 'EARLY');
    assert.strictEqual(shiftWord(2999, 0, 7000, 7000), null);
    assert.strictEqual(shiftWord(6500, 0, null, null), null);

    // A number is insufficient when the snapshot contradicts it.
    for(const fields of [{gearEstimated:true},{gear:3},{gear:2},{gear:4},{stage:'P'},{stage:'R'},{stage:'N'}]){
        const {p}=coach(), d=fixture(fields);
        if(d.gear!==3 && d.gear!=null)d.freshness.gear={status:'VALID',source:'Vehicle signal',ageMs:0};
        p.feed(d,3,base);assert(!p.active(),JSON.stringify(fields));
    }
    for(const change of [{status:'STALE'},{ageMs:-1},{ageMs:2000},{source:'Estimated'},{source:'Unknown'}]){
        const {p}=coach(),d=fixture({gear:3});
        d.freshness.gear={status:'VALID',source:'Vehicle signal',ageMs:0};
        p.feed(d,3,base);assert(p.active());
        Object.assign(d.freshness.gear,change);
        p.feed(d,3,base+100);assert(!p.active());assert(!p.call());
    }
    {
        const {p}=coach(), d=fixture({gearGuess:3});
        p.feed(d,null,base);assert(!p.active());
        const row=Q.sample(d,base);
        assert.equal(row[13],null);assert.equal(row[14],null);
        d.boost=3;d.boostFes=2;d.boostDme=1;d.boostActual=null;
        assert.equal(Q.sample(d,base+100)[Q.INDEX.boost],null);
    }
    function upshift(opts) {
        const run = coach(), p = run.p, opt = { red: 7000, cold: opts.cold == null ? 7000 : opts.cold };
        const top = opts.top || 6600;
        const mode = opts.mode === undefined ? 'M' : opts.mode;
        for (let i = 0; i <= 20; i++) p.feed(fixture({
            rpm: 2500 + (top - 2500) * i / 20, gearMode: mode,
        }), 3, base + 100 * i, opt);
        let at = base + 2100;
        if (opts.dwell) {
            p.feed(fixture({ rpm: top, gearMode: mode }), 3, at, opt);
            at += 100;
            p.feed(fixture({ rpm: top, gearMode: mode }), 3, at, opt);
            at += 100;
        }
        const nextMode = opts.nextGear === undefined ? 4 : opts.nextGear;
        p.feed(fixture({ rpm: 4800, gearMode: mode }), nextMode, at, opt);
        return { run, p, at, opt };
    }
    const normal = upshift({});
    assert.strictEqual(normal.p.call().word, 'SPOT ON');
    assert.deepStrictEqual(normal.p.report().shift, { word: 'SPOT ON', tone: 'green', rpm: 6600, from: 3, to: 4 });
    normal.run.setTime(2999); assert(normal.p.call());
    normal.run.setTime(3000); assert.strictEqual(normal.p.call(), null);
    assert.strictEqual(upshift({ top: 5900 }).p.call().word, 'EARLY');
    assert.strictEqual(upshift({ top: 7000 }).p.call().word, 'LATE');
    assert.strictEqual(upshift({ top: 7000, dwell: true }).p.call().word, 'LIMITER');
    assert.strictEqual(upshift({ top: 5800, cold: 5000 }).p.call().word, 'COLD REV');
    ['D', 'S'].forEach((mode) => assert.strictEqual(upshift({ mode }).p.call(), null));
    assert.strictEqual(upshift({ mode: null }).p.call().word, 'SPOT ON');
    assert.strictEqual(upshift({ nextGear: 2 }).p.call(), null);
    assert.strictEqual(upshift({ nextGear: 5 }).p.call(), null);
    const delayed = upshift({ nextGear: null });
    assert.strictEqual(delayed.p.call(), null);
    delayed.p.feed(fixture({ rpm: 4750 }), 3, delayed.at + 100, delayed.opt);
    delayed.p.feed(fixture({ rpm: 4900 }), 4, delayed.at + 800, delayed.opt);
    assert.strictEqual(delayed.p.call().word, 'SPOT ON');
    assert.strictEqual(delayed.p.report().shift.to, 4);
    assert.strictEqual(JSON.parse(fs.readFileSync(delayed.p.file, 'utf8')).pulls[0].report.shift.to, 4);
    const expired = upshift({ nextGear: null });
    expired.p.feed(fixture({ rpm: 4900 }), 4, expired.at + 801, expired.opt);
    assert.strictEqual(expired.p.call(), null);
    const lost = upshift({ nextGear: null });
    lost.p.feed(fixture({ rpm: null }), 4, lost.at + 100, lost.opt);
    assert.strictEqual(lost.p.call(), null);

    // A subsequent gear in the same run inherits the last confirmed shift.
    const consecutive = upshift({});
    for (let i = 0; i <= 20; i++) consecutive.p.feed(fixture({ rpm: 4500 + i * 110 }), 4, consecutive.at + 100 + i * 100, consecutive.opt);
    consecutive.p.feed(fixture({ rpm: 4600 }), 5, consecutive.at + 2200, consecutive.opt);
    assert.strictEqual(consecutive.p.report().shift.from, 4);
    assert.strictEqual(consecutive.p.report().shift.to, 5);

    // The original CSV header and precision are unchanged unless the new
    // optional ethanol channel is selected. Stale/invalid readings are blank.
    assert.strictEqual(CHANNELS.length, 21);
    assert(!PRESETS.pull.includes('ethanol'));
    const cfg = { logChannels: 'rpm,boost,lambda,hpfp,lpfp,timing,ethanol' };
    const logger = new Logger({ dir: tmp, settings: { get: (k) => cfg[k], set: (k, v) => { cfg[k] = v; } }, log: noopLog });
    logger.start(false);
    const filename = logger.rec.file, start = logger.rec.t0;
    for (let i = 0; i < 12; i++) {
        const d = fixture({ boost: 1.23456, hpfp: 199.86, lpfp: 5.456, ethanol: 44.25 });
        d.freshness.ethanol = { status: 'VALID', source: 'Engine-reported (DME)', ageMs: 0 };
        if (i === 0) d.freshness.lambda = { status: 'STALE' };
        if (i === 1) d.freshness.ethanol = { status: 'VALID', source: 'User-entered', ageMs: 0 };
        logger.feed(d, { num: 3 }, start + i * 100);
    }
    logger.stop();
    const csv = fs.readFileSync(filename, 'utf8').trim().split('\n').map((s) => s.split(','));
    assert.deepStrictEqual(csv[0], ['t_iso', 't_ms', 'rpm', 'lambda', 'timing_deg', 'hpfp_bar', 'lpfp_bar', 'ethanol_pct', 'mark']);
    assert.strictEqual(csv[1][3], '');
    assert.strictEqual(csv[1][5], '199.9');
    assert.strictEqual(csv[1][6], '5.46');
    assert.strictEqual(csv[1][7], '44.3');
    assert.strictEqual(csv[2][7], '');
    assert.strictEqual(cfg.logChannels,'rpm,boost,lambda,hpfp,lpfp,timing,ethanol');
    cfg.logQuality='on';
    const first=fs.readFileSync(filename);
    for(let n=0;n<12;n++){
        logger.start(false);assert(logger.rec);
        const dest=logger.rec.file;
        for(let i=0;i<12;i++){
            const d=fixture({ethanol:.1});
            d.freshness.ethanol={status:'VALID',source:'Engine-reported (OBD)',ageMs:0};
            if(i===1)d.freshness.lambda={status:'STALE'};
            logger.feed(d,{num:3},start+2000+n*1500+i*100);
        }
        logger.stop();
        const lines=fs.readFileSync(dest,'utf8').trim().split('\n');
        assert(lines[0].endsWith('mark,sample_quality,ethanol_source'));
        assert(lines[1].includes(',0.1,') && lines[1].endsWith(',OBD'));
        assert(lines[2].includes('lambda=STALE'));
    }
    assert.deepStrictEqual(fs.readFileSync(filename),first);
    console.log('Data completeness, pull grades, shift assessment, legacy reports and logger regressions passed.');
} finally {
    fs.rmSync(tmp, { recursive: true, force: true });
}
