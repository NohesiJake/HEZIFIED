'use strict';
/**
 * qm_tune.js - the Queensland Motorsport Tune Analyser page.
 *
 * Do a full-throttle pull (qm_pull.js catches it by itself); this page then goes through the whole pull and says,
 * in plain words, what it found: lambda (too lean / too rich), boost against the engine's own boost target
 * (under, over, spikes, spool), ignition timing drops (knock), intake air heat, fuel pressure (HPFP / LPFP), and
 * whether the pull was long enough to tell. Coverage is assessed separately from warning findings, and a
 * chart over rpm shows boost against target, lambda and timing.
 *
 * The limits are general ones for a turbo petrol engine on pump fuel (BMW B58 / S58 tunes run about lambda
 * 0.78-0.88 at full load); they are a guide, not a dyno.
 *
 *   analyse(samples) -> { verdict, findings: [{ sev: 'ok'|'watch'|'check'|'info', title, detail }], stats, coverage, rows }
 *   drawTune(cv, t, G, ui, lay)   ui = { pull: lastPull or null, P, pU, T, tU, active (a pull running) }
 */
const GOLD = '#f5b814', CREAM = '#f4f0e6', DIM = '#9ea2a9', RED = '#e5172f', GREEN = '#3ddc84', BLUE = '#5aa9ff', ORANGE = '#ff7a1a';
const SEV = { ok: [GREEN, 'OK'], watch: [ORANGE, 'WATCH'], check: [RED, 'CHECK'], info: [BLUE, 'INFO'] };
const isNum = (x) => typeof x === 'number' && isFinite(x);
const I = { t: 0, rpm: 1, boost: 2, lam: 3, iat: 4, tim: 5, bt: 6, hp: 7, lp: 8, thr: 9, spd: 10, oil: 11, cool: 12, lt: 13, la: 14 };
const Quality = require('./qm_coverage');

function analyse(samples, report) {
    const assessment = Quality.assess(samples, 'tune'), S = assessment.rows, coverage = assessment.coverage;
    if (report && report.coverage && report.coverage.endReason) {
        coverage.endReason = report.coverage.endReason;
        if (coverage.status === 'complete') { coverage.status = 'partial'; coverage.label = 'PARTIAL DATA'; }
    }
    const F = [], at = (i) => S.filter((s) => isNum(s[i]));
    const rpmFmt = (r) => isNum(r) ? Math.round(r / 100) * 100 : 'unknown';
    const boosts = at(I.boost), peak = boosts.length ? Math.max.apply(null, boosts.map((s) => s[I.boost])) : null;
    const rpm = at(I.rpm), rpm0 = rpm.length ? rpm[0][I.rpm] : null;
    const rpm1 = rpm.length ? Math.max.apply(null, rpm.map((s) => s[I.rpm])) : null;
    const stats = { rpm0, rpm1, secs: coverage.durationMs / 1000, peak };

    // the pull itself: long enough, and the engine warm
    if (coverage.rpmSpan < 2500) F.push({ sev: 'info', title: 'Limited RPM coverage', detail: 'A wider RPM window is required for the full analysis.' });
    const oil = at(I.oil);
    if (oil.length && oil[0][I.oil] < 75) F.push({ sev: 'watch', title: 'Oil wasn\'t warm', detail: 'Oil at {t0} at the start: the engine runs safe-mode fuelling and timing until it\'s warm, and full throttle on cold oil wears it. Pull again with the oil over 80 °C.', t0: oil[0][I.oil] });

    // lambda at full load (boost at 60 % of its peak or more)
    const hi = S.filter((s) => isNum(s[I.lam]) && (peak > 0.5 && isNum(s[I.boost]) ? s[I.boost] >= peak * 0.6 : s[I.thr] >= 90));
    if (!hi.length) F.push({ sev: 'info', title: 'No lambda data', detail: 'The engine unit sent no lambda during the pull.' });
    else {
        const mx = hi.reduce((a, s) => (s[I.lam] > a[I.lam] ? s : a)), mn = hi.reduce((a, s) => (s[I.lam] < a[I.lam] ? s : a));
        stats.lamMin = mn[I.lam]; stats.lamMax = mx[I.lam];
        if (mx[I.lam] > 0.92) F.push({ sev: 'check', urgent: true, title: 'Lean at ' + rpmFmt(mx[I.rpm]) + ' rpm · LAMBDA ' + mx[I.lam].toFixed(2), detail: 'Lean reading at sampled high load. Stop pulling and check the fuel system and tune fuelling.' });
        else if (mx[I.lam] > 0.88) F.push({ sev: 'watch', title: 'Leaning out to LAMBDA ' + mx[I.lam].toFixed(2) + ' at ' + rpmFmt(mx[I.rpm]) + ' rpm', detail: 'On the lean side for full boost. Watch it on hot days and on fuel you don\'t know.' });
        if (mn[I.lam] < 0.72) F.push({ sev: 'watch', title: 'Very rich · LAMBDA ' + mn[I.lam].toFixed(2) + ' at ' + rpmFmt(mn[I.rpm]) + ' rpm', detail: 'Richer than it needs to be: costs power and fouls plugs. The tune may be over-fuelling, or the ethanol setting is higher than what\'s in the tank.' });
        if (coverage.analyses.fuelling.complete && mx[I.lam] <= 0.88 && mn[I.lam] >= 0.72) F.push({ sev: 'ok', title: 'Sampled LAMBDA ' + mn[I.lam].toFixed(2) + '–' + mx[I.lam].toFixed(2), detail: 'Observed within the analyser reference range.' });
    }

    // boost against the engine's own target
    const pairs = S.filter((s) => isNum(s[I.boost]) && isNum(s[I.bt]));
    if (pairs.length >= 4) {
        const tmax = Math.max.apply(null, pairs.map((s) => s[I.bt]));
        const steady = pairs.filter((s) => s[I.bt] >= tmax * 0.7);
        const err = steady.length ? steady.reduce((a, s) => a + (s[I.boost] - s[I.bt]), 0) / steady.length : 0;
        const over = pairs.reduce((a, s) => (s[I.boost] - s[I.bt] > a.d ? { d: s[I.boost] - s[I.bt], r: s[I.rpm] } : a), { d: -9, r: 0 });
        const spool = pairs.find((s) => s[I.boost] >= tmax * 0.9);
        stats.target = tmax; stats.boostErr = err; stats.spool = spool ? spool[I.rpm] : null;
        if (err < -0.25) F.push({ sev: 'check', title: 'Boost under target', detail: 'About {u} below what the engine asks for. Look for a boost leak (smoke test), the wastegate, or the turbo at its limit.', u: -err });
        else if (err < -0.12) F.push({ sev: 'watch', title: 'Boost a little under target', detail: 'About {u} short. A small leak or a hot day; worth a smoke test if it grows.', u: -err });
        if (over.d > 0.25) F.push({ sev: 'watch', title: 'Boost spike at ' + rpmFmt(over.r) + ' rpm', detail: '{u} over target for a moment: wastegate control in the tune (or a sticking wastegate).', u: over.d });
        if (coverage.analyses.boost.complete && err >= -0.12 && over.d <= 0.25) F.push({ sev: 'ok', title: 'Sampled boost near target', detail: 'Observed average error within {u}.', u: Math.max(Math.abs(err), 0.03) });
        if (spool) F.push({ sev: 'info', title: 'Full boost from ' + rpmFmt(spool[I.rpm]) + ' rpm', detail: '90 % of the target reached here (spool).' });
    } else if (boosts.length) {
        const tail = S.slice(Math.floor(S.length * 0.8)).map((s) => s[I.boost]).filter(isNum), avg = tail.length ? tail.reduce((a, b) => a + b, 0) / tail.length : null;
        if (peak > 0.3 && avg != null && avg < peak * 0.8) F.push({ sev: 'watch', title: 'Boost fades at the top', detail: 'Drops to ' + Math.round(avg / peak * 100) + ' % of its peak near the redline (no boost target from this engine unit to compare).' });
        else F.push({ sev: 'info', title: 'Boost target coverage limited', detail: 'Actual boost only, with no sufficient target comparison.' });
    }

    // engine load against its target: the engine (or the tune) holding torque back
    const ld = S.filter((s) => isNum(s[I.lt]) && isNum(s[I.la]) && s[I.lt] > 40);
    if (ld.length >= 4) {
        const short = ld.reduce((a, s) => a + (s[I.la] - s[I.lt]) / s[I.lt], 0) / ld.length;
        stats.loadErr = short;
        if (short < -0.12) F.push({ sev: 'check', title: 'Torque held back · load ' + Math.round(-short * 100) + ' % under target', detail: 'The engine isn\'t making the load it asks for: a torque limit in the tune, or the engine protecting itself (heat, knock, boost). Check the other findings for why.' });
        else if (short < -0.06) F.push({ sev: 'watch', title: 'Load a little under target', detail: 'About ' + Math.round(-short * 100) + ' % short of what the engine asks for.' });
        else if (coverage.analyses.load.complete) F.push({ sev: 'ok', title: 'Sampled load near target', detail: 'Observed load within the analyser reference range.' });
    }

    // ignition timing: a sudden drop is the engine pulling timing (knock)
    const tim = at(I.tim);
    if (tim.length >= 2) {
        let drop = { d: 0, r: 0 };
        for (let i = 1; i < tim.length; i++) {
            const d = tim[i - 1][I.tim] - tim[i][I.tim];
            if (tim[i][0] - tim[i - 1][0] <= Quality.GAP_MS && d > drop.d) drop = { d, r: tim[i][I.rpm] };
        }
        stats.timMin = Math.min.apply(null, tim.map((s) => s[I.tim]));
        const topT = tim.filter((s) => s[I.rpm] >= rpm0 + (rpm1 - rpm0) * 0.7), avgTop = topT.length ? topT.reduce((a, s) => a + s[I.tim], 0) / topT.length : null;
        stats.timTop = avgTop;
        if (avgTop != null && avgTop < 2) F.push({ sev: 'watch', title: 'Low timing at the top · ' + avgTop.toFixed(1) + '°', detail: 'Little ignition advance near the redline: the engine is protecting itself (fuel quality or heat), so power is down. Higher octane or a cooler engine helps.' });
        if (drop.d > 4) F.push({ sev: 'check', urgent: true, title: 'Timing drop ' + drop.d.toFixed(1) + '° at ' + rpmFmt(drop.r) + ' rpm', detail: 'A large timing drop can indicate correction; investigate the cause.' });
        else if (drop.d > 2.5) F.push({ sev: 'watch', title: 'Small timing drop ' + drop.d.toFixed(1) + '° at ' + rpmFmt(drop.r) + ' rpm', detail: 'A little knock correction. Normal now and then; worth watching if it repeats.' });
        else if (coverage.analyses.timing.complete) F.push({ sev: 'ok', title: 'No large sampled timing drop', detail: 'No large timing drop observed in the available samples.' });
    } else F.push({ sev: 'info', title: 'No timing data', detail: 'The engine unit sent no ignition timing during the pull.' });

    // intake air heat
    const iat = at(I.iat);
    if (iat.length >= 2) {
        const rise = iat[iat.length - 1][I.iat] - iat[0][I.iat];
        stats.iatRise = rise; stats.iatEnd = iat[iat.length - 1][I.iat];
        if (rise > 25) F.push({ sev: 'check', title: 'Intake air heats up fast', detail: 'Up {t} in one pull: the intercooler is heat-soaked or too small. Let it cool before the next one.', t: rise });
        else if (rise > 15) F.push({ sev: 'watch', title: 'Intake air warms up', detail: 'Up {t} in the pull. An upgraded intercooler would hold power for longer.', t: rise });
        else if (coverage.analyses.intake.complete) F.push({ sev: 'ok', title: 'Sampled intake air rise', detail: 'Up {t} through the pull.', t: Math.max(0, rise) });
    }

    // fuel pressure
    const hp = at(I.hp);
    if (hp.length >= 3) {
        const start = hp.slice(0, 2).reduce((a, s) => a + s[I.hp], 0) / 2, min = hp.reduce((a, s) => (s[I.hp] < a[I.hp] ? s : a));
        stats.hpMin = min[I.hp];
        if (min[I.hp] < 50 || (start > 50 && min[I.hp] < start * 0.8)) F.push({ sev: 'check', urgent: true, title: 'High-pressure fuel low at ' + rpmFmt(min[I.rpm]) + ' rpm', detail: 'From ' + Math.round(start) + ' to ' + Math.round(min[I.hp]) + ' bar. Investigate fuel pressure.' });
        else if (coverage.analyses.highPressure.complete) F.push({ sev: 'ok', title: 'Sampled high-pressure fuel', detail: 'Lowest ' + Math.round(min[I.hp]) + ' bar.' });
    } else if (hp.some((s) => s[I.hp] < 50)) {
        F.push({ sev: 'check', urgent: true, title: 'Low high-pressure fuel reading', detail: 'Limited readings include a low rail pressure; investigate the fuel system.' });
    }
    const lp = at(I.lp);
    if (lp.length) {
        const min = lp.reduce((a, s) => (s[I.lp] < a[I.lp] ? s : a));
        stats.lpMin = min[I.lp];
        if (min[I.lp] < 3.5) F.push({ sev: 'check', urgent: true, title: 'Low-pressure fuel drops to ' + min[I.lp].toFixed(1) + ' bar', detail: 'Low supply pressure can cause a lean pull. Investigate the fuel system.' });
        else if (min[I.lp] < 4.5) F.push({ sev: 'watch', title: 'Low-pressure fuel ' + min[I.lp].toFixed(1) + ' bar', detail: 'On the low side at full load.' });
    }

    const worst = Quality.verdict(coverage, F);
    const order = { check: 0, watch: 1, ok: 2, info: 3 };
    F.sort((a, b) => order[a.sev] - order[b.sev]);
    return { verdict: worst, findings: F, stats, coverage, rows: S };
}

/* ---------------- the page ---------------- */
/** An empty panel's grid of tiles (what this page will show), title over it, a line under it. */
function infoTiles(cv, x, y, w, h, title, items, foot, footColor) {
    cv.text(title, x + 26, y + 40, 14, '#9ea2a9', { font: 'bold', spacing: 0.3 });
    const cols = w > 1050 && items.length % 4 === 0 ? 4 : w > 900 && items.length % 3 === 0 ? 3 : 2, gap = 12, tw = (w - 52 - (cols - 1) * gap) / cols, rows = Math.ceil(items.length / cols);
    const th = Math.max(56, Math.min(84, (h - 64 - 44 - (rows - 1) * gap) / rows));
    items.forEach((it, i) => {
        const tx = x + 26 + (i % cols) * (tw + gap), ty = y + 60 + Math.floor(i / cols) * (th + gap);
        cv.fill([[tx, ty], [tx + tw - 10, ty], [tx + tw, ty + 10], [tx + tw, ty + th], [tx, ty + th]], '#1b1e23');
        cv.fillRect(tx, ty, 36, 3, it[2] || '#f5b814');
        cv.text(it[0], tx + 16, ty + th / 2 - 2, 17, '#f4f0e6', { font: 'bold', spacing: 0.15 });
        let s = it[1];
        while (s.length > 6 && cv.textWidth(s, 14) > tw - 30) s = s.slice(0, -2);
        if (s !== it[1]) s = s.replace(/\s*\S?$/, '') + '…';
        cv.text(s, tx + 16, ty + th / 2 + 20, 14, '#9ea2a9');
    });
    if (foot) cv.text(foot, x + w / 2, y + h - 22, 18, footColor || '#5a5e66', { align: 'center', font: 'bold', spacing: 0.3 });
}
function panel(cv, x, y, w, h) {
    const k = 22;
    if (require('./qm_mglass').glass(cv, x, y, w, h, k)) return;     // M Sport: deep-blue glass
    cv.fill([[x, y], [x + w - k, y], [x + w, y + k], [x + w, y + h], [x + k, y + h], [x, y + h - k]], '#15171b');
    cv.fillRect(x, y, 96, 3, GOLD);
}
function wrap(cv, s, size, w, opt) {
    const words = String(s).split(' '), lines = [];
    let cur = '';
    words.forEach((wd) => { const t = cur ? cur + ' ' + wd : wd; if (cv.textWidth(t, size, opt) > w && cur) { lines.push(cur); cur = wd; } else cur = t; });
    if (cur) lines.push(cur);
    return lines;
}
const fitTxt = (cv, s2, size, w, opt) => { if (cv.textWidth(s2, size, opt) <= w) return s2; while (s2.length > 3 && cv.textWidth(s2 + '...', size, opt) > w) s2 = s2.slice(0, -1); return s2 + '...'; };
const VERDICT = {
    'NO FLAGS IN SAMPLED DATA': GREEN, 'MONITOR': ORANGE, 'CHECK': RED,
    'STOP AND CHECK': RED, 'PARTIAL DATA': ORANGE, 'INSUFFICIENT DATA': DIM,
};

let cache = { id: null, res: null };
function drawTune(cv, t, G, ui, lay) {
    lay = lay || {};
    const W = lay.W || 1600, top = G.TOP + 18, bot = (lay.bottom || G.BOTTOM) - 8, offX = lay.offX || 0;
    const list = ui.pulls || (ui.pull ? [ui.pull] : []), st0 = ui.state || {};
    st0.sel = Math.max(0, Math.min(list.length - 1, st0.sel || 0));
    const pull = list[st0.sel] || null;
    const lx = 24, lw = 700, rx = lx + lw + 24, rw = W - 24 - rx;
    panel(cv, lx, top, lw, bot - top);
    panel(cv, rx, top, rw, bot - top);
    if (ui.active) {
        cv.text('PULL RUNNING...', lx + lw / 2, top + (bot - top) / 2, 40, GOLD, { align: 'center', font: 'bold', spacing: 0.2 });
        cv.text('Pinned to the redline, then lift', lx + lw / 2, top + (bot - top) / 2 + 40, 18, DIM, { align: 'center' });
    }
    if (!pull) {
        if (!ui.active) {
            cv.text('TUNE ANALYSER', lx + 26, top + 44, 28, CREAM, { font: 'bold', spacing: 0.1 });
            // the steps, live: done ones ticked green, the one you're on gold, the rest grey
            const oil = ui.oil, warm = isNum(oil) && oil >= 80;
            const oilTxt = isNum(oil) ? ' · now ' + Math.round(ui.tU === '°F' ? oil * 1.8 + 32 : oil) + ' ' + (ui.tU || '°C') : '';
            const steps = ['Warm up: oil over ' + (ui.tU === '°F' ? '176 °F' : '80 °C') + (oilTxt || '.'), 'Track or closed road only', '3rd gear · 2,500 rpm · full throttle', 'Hold to the redline, then lift', 'Results here and on the cluster'];
            const at = warm ? 2 : 0;       // step 2 can't be seen from the car: it counts as done once warm
            steps.forEach((s2, i) => {
                const y = top + 100 + i * 62, done = i < at, now = i === at;
                cv.circle(lx + 46, y - 6, 18, done ? GREEN : now ? GOLD : '#2a2d33');
                if (done) cv.polyline([[lx + 38, y - 6], [lx + 44, y], [lx + 55, y - 13]], 3, '#111111');
                else cv.text(String(i + 1), lx + 46, y + 1, 18, now ? '#111111' : CREAM, { align: 'center', font: 'bold' });
                cv.text(s2, lx + 80, y + 1, 19, done ? DIM : now ? CREAM : '#cfcbc2', now ? { font: 'bold' } : undefined);
            });
            cv.text(warm ? 'Ready · full-throttle pull' : 'Warming up...', lx + 26, bot - 24, 16, warm ? GREEN : ORANGE, { font: 'bold', spacing: 0.2 });
        }
        infoTiles(cv, rx, top, rw, bot - top, 'WHAT A PULL IS CHECKED FOR', [
            ['FUELLING', 'Lean or rich under boost', GREEN], ['BOOST', 'Target, spikes, fade', GOLD],
            ['LOAD', 'Torque asked vs made', GOLD], ['TIMING', 'Timing pulled · knock', ORANGE],
            ['INTAKE AIR', 'Charge air heat-up', BLUE], ['HIGH-PRESSURE FUEL', 'Holds to the redline', BLUE],
            ['LOW-PRESSURE FUEL', 'In-tank pump keeps up', BLUE], ['OIL', 'Warm enough to count', ORANGE]],
            'WAITING FOR A PULL');
        return;
    }
    if (cache.pull !== pull) cache = { pull, res: analyse(pull.samples, pull.report) };
    const res = cache.res, st = res.stats, P = ui.P || ((b) => b), pU = ui.pU || 'bar';
    const fill = (s2, f) => s2.replace('{u}', isNum(f.u) ? P(f.u).toFixed(1) + ' ' + pU : '').replace('{t}', isNum(f.t) ? Math.round(ui.tU === '°F' ? f.t * 1.8 : f.t) + ' ' + (ui.tU || '°C') : '')
        .replace('{t0}', isNum(f.t0) ? Math.round(ui.tU === '°F' ? f.t0 * 1.8 + 32 : f.t0) + ' ' + (ui.tU || '°C') : '');

    if (!ui.active) {
        // verdict and findings
        const v = VERDICT[res.verdict];
        const histW = 96 + (list.length - 1) * 48;
        const titleStyle = { font: 'bold', spacing: 0.15 };
        const titleW = lw - histW - 64, titleSize = Math.max(14, Math.min(26, Math.floor(26 * titleW / cv.textWidth(res.verdict, 26, titleStyle))));
        cv.text(fitTxt(cv, res.verdict, titleSize, titleW, titleStyle), lx + 26, top + 46, titleSize, v, titleStyle);
        const r = pull.report, d = new Date(r.at);
        // the last pulls: LATEST, 2 .. 5 (tap one to see it)
        list.forEach((pp, i) => {
            const bw = i ? 40 : 84, bx = lx + lw - 26 - (list.length - 1) * 48 - 92 + (i ? 92 + (i - 1) * 48 : 0), on = i === st0.sel, by = top + 20;
            cv.quad([[bx + 6, by], [bx + bw + 6, by], [bx + bw, by + 30], [bx, by + 30]], on ? GOLD : '#1e2126');
            cv.text(i ? String(i + 1) : 'LATEST', bx + bw / 2 + 3, by + 21, 14, on ? '#111111' : CREAM, { align: 'center', font: 'bold', spacing: 0.15 });
            if (typeof cv.target === 'function') cv.target(bx + offX, by, bw + 6, 30, () => { st0.sel = i; }, 'tune.h' + i, 6, 6, null, on);
        });
        const rpmText = isNum(st.rpm0) ? Math.round(st.rpm0 / 10) * 10 + '–' + Math.round(st.rpm1 / 10) * 10 + ' RPM' : 'RPM UNAVAILABLE';
        cv.text('GEAR ' + r.gear + ' · ' + rpmText + ' · ' + st.secs.toFixed(1) + ' S · ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2), lx + 26, top + 72, 14, DIM, { font: 'bold', spacing: 0.2 });
        const q = res.coverage, covLine = q.label + ' · ' + q.completeChannels + '/' + q.requiredChannels + ' CHANNELS · ' +
            q.sampleCount + ' SAMPLES · ' + (q.observedDurationMs / 1000).toFixed(1) + ' S OBSERVED';
        cv.text(covLine, lx + 26, top + 95, 14, q.status === 'complete' ? DIM : ORANGE, { font: 'bold' });
        const unavailable = q.incomplete.length ? 'Incomplete: ' + q.incomplete.join(', ') : 'All required channels sampled at the required coverage.';
        const coverageLines = wrap(cv, unavailable, 14, lw - 58, {}).slice(0, 2);
        coverageLines.forEach((s, i) => cv.text(s, lx + 26, top + 114 + i * 17, 14, DIM));
        let y = top + 114 + 17 * coverageLines.length;
        if (q.status !== 'complete' || q.stale.length || q.invalid.length || q.missing.length) {
            cv.text('Missing ' + q.missing.length + ' · stale ' + q.stale.length + ' · invalid ' + q.invalid.length +
                ' · unverified age ' + q.unverified.length + ' · interruptions ' + q.interruptions, lx + 26, y, 14, DIM);
            y += 18;
        }
        y += 8;
        let hidden = 0;
        res.findings.forEach((f, k) => {
            const c = SEV[f.sev], left = res.findings.length - k;
            // two lines of detail while there's room for the rest, else one
            let lines = wrap(cv, fill(f.detail, f), 15, lw - 160, {});
            if (lines.length > 1 && (bot - 10 - y) < left * 50 + 20) lines = [fitTxt(cv, lines.join(' '), 15, lw - 160, {})];
            lines = lines.slice(0, 2);
            if (f.sev === 'ok' || f.sev === 'info') lines = [];      // the good news: the title says it
            const h = lines.length ? 34 + lines.length * 19 : 40;
            if (y + h > bot - 10) { hidden++; return; }
            cv.fillRect(lx + 20, y, lw - 40, h - 6, '#1a1d21');
            cv.fillRect(lx + 20, y, 4, h - 6, c[0]);
            cv.roundRect(lx + 36, y + 9, 70, 22, 5, c[0]);
            cv.text(c[1], lx + 71, y + 25, 13, '#111111', { align: 'center', font: 'bold', spacing: 0.2 });
            cv.text(fill(f.title, f), lx + 120, y + 26, 18, CREAM, { font: 'bold' });
            lines.forEach((ln, i) => cv.text(ln, lx + 120, y + 47 + i * 19, 15, '#cfcbc2'));
            y += h;
        });
        if (hidden) cv.text('+' + hidden + ' MORE', lx + lw - 26, top + 72, 14, GOLD, { align: 'right', font: 'bold', spacing: 0.2 });
    }

    // the chart over rpm: boost (gold) vs target (white), lambda (blue), timing (green)
    cv.text('OVER RPM', rx + 26, top + 40, 16, DIM, { font: 'bold', spacing: 0.3 });
    [['BOOST', GOLD], ['TARGET', CREAM], ['LAMBDA', BLUE], ['TIMING', GREEN]].forEach((l, i) => {
        const x = rx + rw - 410 + i * 100;
        cv.fillRect(x, top + 33, 16, 4, l[1]);
        cv.text(l[0], x + 22, top + 40, 13, '#cfcbc2', { font: 'bold', spacing: 0.15 });
    });
    const px = rx + 50, py = top + 62, pw = rw - 80, ph = bot - py - 120;
    const S = res.rows, r0 = isNum(st.rpm0) ? Math.floor(st.rpm0 / 500) * 500 : 0, r1 = isNum(st.rpm1) ? Math.ceil(st.rpm1 / 500) * 500 : 1000;
    const X = (r) => px + (r - r0) / Math.max(1, r1 - r0) * pw;
    for (let r = r0; r <= r1; r += 500) {
        cv.fillRect(Math.round(X(r)), py, 1, ph, '#22252a');
        if (r % 1000 === 0) cv.text(String(r / 1000), X(r), py + ph + 18, 13, DIM, { align: 'center', font: 'bold' });
    }
    cv.text('×1000 rpm', px + pw, py + ph + 36, 12, '#5a5e66', { align: 'right' });
    const bmax = Math.max(0.5, st.peak || 0, st.target || 0) * 1.1;
    const line = (i, lo, hi, c, w) => {
        let pts = [], last = null;
        S.forEach((s) => {
            if (!isNum(s[i]) || !isNum(s[I.rpm]) || (last != null && s[I.t] - last > Quality.GAP_MS)) {
                if (pts.length > 1) cv.polyline(pts, w, c);
                pts = [];
            }
            if (isNum(s[i]) && isNum(s[I.rpm])) pts.push([X(s[1]), py + ph * (1 - Math.max(0, Math.min(1, (s[i] - lo) / (hi - lo))))]);
            last = s[I.t];
        });
        if (pts.length > 1) cv.polyline(pts, w, c);
    };
    line(I.bt, -0.2, bmax, CREAM, 2);
    line(I.boost, -0.2, bmax, GOLD, 3.5);
    line(I.lam, 0.65, 1.1, BLUE, 2.5);
    line(I.tim, -5, 25, GREEN, 2);
    cv.text(P(bmax).toFixed(0) + ' ' + pU, px - 8, py + 12, 12, GOLD, { align: 'right', font: 'bold' });
    cv.text('1.1', px + pw + 6, py + 12, 12, BLUE, { font: 'bold' });
    cv.text('0.65', px + pw + 6, py + ph, 12, BLUE, { font: 'bold' });
    // the numbers under the chart
    const nums = [
        ['PEAK BOOST', isNum(st.peak) ? P(st.peak).toFixed(1) + ' ' + pU : '--'],
        ['TARGET', isNum(st.target) ? P(st.target).toFixed(1) + ' ' + pU : '--'],
        ['LAMBDA', isNum(st.lamMin) ? st.lamMin.toFixed(2) + '–' + st.lamMax.toFixed(2) : '--'],
        ['IAT RISE', isNum(st.iatRise) ? '+' + Math.round(ui.tU === '°F' ? st.iatRise * 1.8 : st.iatRise) + (ui.tU || '°C') : '--'],
        ['SPOOL', isNum(st.spool) ? Math.round(st.spool / 100) * 100 + '' : '--'],
    ];
    const nw = (rw - 52) / nums.length;
    nums.forEach((n, i) => {
        const x = rx + 26 + i * nw, y = bot - 56;
        cv.text(n[0], x, y, 13, DIM, { font: 'bold', spacing: 0.25 });
        cv.text(n[1], x, y + 32, 24, CREAM, { font: 'bold' });
    });
}

module.exports = { analyse, drawTune };
