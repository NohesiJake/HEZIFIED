'use strict';
const Units=require('./hz_units');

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
    if (oil.length && oil[0][I.oil] < 75) F.push({ sev: 'watch', title: 'Oil wasn\'t warm', detail: 'Oil at {t0} at the start: the engine runs safe-mode fuelling and timing until it\'s warm, and full throttle on cold oil wears it. Warm the oil above {warm} first.', t0: oil[0][I.oil] });

    // lambda at full load (boost at 60 % of its peak or more)
    const hi = S.filter((s) => isNum(s[I.lam]) && (peak > 0.5 && isNum(s[I.boost]) ? s[I.boost] >= peak * 0.6 : s[I.thr] >= 90));
    if (!hi.length) F.push({ sev: 'info', title: 'No '+Units.name()+' data', detail: 'Mixture readings were unavailable for this pull.' });
    else {
        const mx = hi.reduce((a, s) => (s[I.lam] > a[I.lam] ? s : a)), mn = hi.reduce((a, s) => (s[I.lam] < a[I.lam] ? s : a));
        stats.lamMin = mn[I.lam]; stats.lamMax = mx[I.lam];
        if (mx[I.lam] > 0.92) F.push({ sev: 'check', urgent: true, title: 'Lean at ' + rpmFmt(mx[I.rpm]) + ' rpm · ' + Units.name()+' '+Units.ratio(mx[I.lam]), detail: 'Lean reading at sampled high load. Stop pulling and check the fuel system and tune fuelling.' });
        else if (mx[I.lam] > 0.88) F.push({ sev: 'watch', title: 'Leaning out to ' + Units.name()+' '+Units.ratio(mx[I.lam]) + ' at ' + rpmFmt(mx[I.rpm]) + ' rpm', detail: 'On the lean side for full boost. Watch it on hot days and on fuel you don\'t know.' });
        if (mn[I.lam] < 0.72) F.push({ sev: 'watch', title: 'Very rich · ' + Units.name()+' '+Units.ratio(mn[I.lam]) + ' at ' + rpmFmt(mn[I.rpm]) + ' rpm', detail: 'Richer than it needs to be: costs power and fouls plugs. The tune may be over-fuelling, or the ethanol setting is higher than what\'s in the tank.' });
        if (coverage.analyses.fuelling.complete && mx[I.lam] <= 0.88 && mn[I.lam] >= 0.72) F.push({ sev: 'ok', title: 'Sampled ' + Units.name()+' '+Units.ratio(mn[I.lam]) + '–' + Units.ratio(mx[I.lam]), detail: 'Observed within the analyser reference range.' });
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
        if (min[I.hp] < 50 || (start > 50 && min[I.hp] < start * 0.8)) F.push({ sev: 'check', urgent: true, title: 'High-pressure fuel low at ' + rpmFmt(min[I.rpm]) + ' rpm', detail: 'From ' + Units.pressure(start) + ' to ' + Units.pressure(min[I.hp]) + '. Investigate fuel pressure.' });
        else if (coverage.analyses.highPressure.complete) F.push({ sev: 'ok', title: 'Sampled high-pressure fuel', detail: 'Lowest ' + Units.pressure(min[I.hp]) + '.' });
    } else if (hp.some((s) => s[I.hp] < 50)) {
        F.push({ sev: 'check', urgent: true, title: 'Low high-pressure fuel reading', detail: 'Limited readings include a low rail pressure; investigate the fuel system.' });
    }
    const lp = at(I.lp);
    if (lp.length) {
        const min = lp.reduce((a, s) => (s[I.lp] < a[I.lp] ? s : a));
        stats.lpMin = min[I.lp];
        if (min[I.lp] < 3.5) F.push({ sev: 'check', urgent: true, title: 'Low-pressure fuel drops to ' + Units.pressure(min[I.lp]), detail: 'Low supply pressure can cause a lean pull. Investigate the fuel system.' });
        else if (min[I.lp] < 4.5) F.push({ sev: 'watch', title: 'Low-pressure fuel ' + Units.pressure(min[I.lp]), detail: 'On the low side at full load.' });
    }

    const worst = Quality.verdict(coverage, F);
    const order = { check: 0, watch: 1, ok: 2, info: 3 };
    F.sort((a, b) => order[a.sev] - order[b.sev]);
    return { verdict: worst, findings: F, stats, coverage, rows: S };
}

/* ---------------- the page ---------------- */
const UI = require('./qm_secondary_style'), U = UI.C;
const VERDICT = {
    'NO FLAGS IN SAMPLED DATA': U.green, 'MONITOR': U.amber, 'CHECK': U.red,
    'STOP AND CHECK': U.red, 'PARTIAL DATA': U.amber, 'INSUFFICIENT DATA': U.dim,
};
function wrap(cv, text, size, width) {
    const lines = [];
    let current = '';
    String(text).split(' ').forEach((word) => {
        const next = current ? current + ' ' + word : word;
        if (current && cv.textWidth(next, size) > width) { lines.push(current); current = word; }
        else current = next;
    });
    if (current) lines.push(current);
    return lines;
}
function pageButton(cv, text, x, y, w, h, selected, run, key, offX) {
    UI.buttonFace(cv, x, y, w, h, text, selected ? U.blueDeep : U.card, U.text, 14);
    if (run && typeof cv.target === 'function') cv.target(x + offX, y, w, h, run, key, 6, 0, null, selected);
}
function waiting(cv, ui, x, y, w, h) {
    if (ui.paused) {
        cv.text('ANALYSIS PAUSED', x + 24, y + 62, 23, U.amber, UI.FONT.label);
        cv.text('Check HEZIFIED and Stop all in Settings.', x + 24, y + 106, 17, U.text);
        cv.text('Pull Report is under Recording.', x + 24, y + 138, 17, U.dim);
        return;
    }
    if (ui.active) {
        cv.text('PULL RUNNING…', x + w / 2, y + h * 0.45, 34, U.blue, { align: 'center', font: 'bold' });
        cv.text('Results available when the pull ends', x + w / 2, y + h * 0.45 + 32, 16, U.dim, { align: 'center' });
        return;
    }
    const oil = ui.oil, warm = isNum(oil) && oil >= 80;
    const oilTxt = isNum(oil) ? ' · now ' + Math.round(ui.tU === '°F' ? oil * 1.8 + 32 : oil) + ' ' + (ui.tU || '°C') : ' · unavailable';
    const steps = ['Warm oil above ' + (ui.tU === '°F' ? '176 °F' : '80 °C') + oilTxt,
        'Track or closed road only', '3rd gear · 2,500 rpm · full throttle', 'Continue to the redline, then lift', 'Review results here and on the cluster'];
    const rowH = Math.min(57, (h - 34) / steps.length);
    steps.forEach((step, i) => {
        const yy = y + 10 + i * rowH;
        const color = i === 0 && warm ? U.green : i === 0 ? U.amber : U.quiet;
        cv.roundRect(x + 18, yy, w - 36, rowH - 8, 7, U.inset);
        cv.circle(x + 42, yy + (rowH - 8) / 2, 5, color);
        cv.text(UI.trim(cv, step, 18, w - 74), x + 58, yy + (rowH - 8) / 2 + 6, 18, i === 0 ? U.text : U.dim);
    });
    cv.text(warm ? 'Oil warmed · ready for a pull' : 'Warm oil required', x + 24, y + h - 12, 16, warm ? U.green : U.amber, UI.FONT.label);
}
function checks(cv, x, y, w, h, paused) {
    const items = [
        ['FUELLING', 'Lean or rich under boost'], ['BOOST', 'Target, spikes, fade'],
        ['LOAD', 'Torque asked vs made'], ['TIMING', 'Timing drops'],
        ['INTAKE AIR', 'Charge air heat rise'], ['HIGH-PRESSURE FUEL', 'Pressure holds through pull'],
        ['LOW-PRESSURE FUEL', 'Supply pressure holds'], ['OIL', 'Temperature at pull start'],
    ];
    const gap = 10, tw = (w - 48 - gap) / 2, th = (h - 44 - gap * 3) / 4;
    items.forEach((it, i) => {
        const tx = x + 24 + (i % 2) * (tw + gap), ty = y + Math.floor(i / 2) * (th + gap);
        cv.roundRect(tx, ty, tw, th, 7, U.inset);
        cv.text(it[0], tx + 16, ty + th * 0.42, 17, U.text, UI.FONT.label);
        cv.text(it[1], tx + 16, ty + th * 0.71, 14, U.dim);
    });
    cv.text(paused ? 'NO ACTIVE ANALYSIS' : 'WAITING FOR A PULL', x + w / 2, y + h - 12, 15, U.dim, { font: 'bold', align: 'center' });
}
function coverageCard(cv, q, x, y, w) {
    cv.roundRect(x, y, w, 112, 8, U.inset);
    const covColor = q.status === 'complete' ? U.green : U.amber;
    const fraction = q.completeChannels + '/' + q.requiredChannels;
    cv.text(fraction, x + 14, y + 40, 35, covColor, { font: 'bold' });
    cv.text('REQUIRED CHANNELS', x + 14, y + 57, 11, U.dim, UI.FONT.label);
    const bx = x + 157, bw = w - 172;
    cv.text(q.label, bx, y + 23, 16, covColor, UI.FONT.label);
    cv.roundRect(bx, y + 31, bw, 6, 3, U.border);
    if (q.requiredChannels && q.completeChannels) cv.roundRect(bx, y + 31, bw * q.completeChannels / q.requiredChannels, 6, 3, covColor);
    cv.text(q.sampleCount + ' samples · ' + (q.observedDurationMs / 1000).toFixed(1) + ' s observed', bx, y + 56, 15, U.text);
    const incomplete = q.incomplete.length ? 'Incomplete: ' + q.incomplete.join(', ') : 'All required channels meet sampled coverage.';
    const lines = wrap(cv, incomplete, 13, w - 28);
    lines.slice(0, 2).forEach((s, i) => cv.text(UI.trim(cv, s, 13, w - 28), x + 14, y + 76 + i * 15, 13, U.dim));
    if (q.missing.length || q.stale.length || q.invalid.length || q.unverified.length || q.interruptions) {
        cv.text('Missing ' + q.missing.length + ' · stale ' + q.stale.length + ' · invalid ' + q.invalid.length +
            ' · age unknown ' + q.unverified.length + ' · gaps ' + q.interruptions, x + 14, y + 106, 12, U.dim);
    }
}
function findings(cv, res, state, x, y, w, h, offX, convert) {
    const visible = Math.max(1, Math.floor((h - 38) / 62)), pages = Math.max(1, Math.ceil(res.findings.length / visible));
    state.findPage = Math.max(0, Math.min(pages - 1, state.findPage || 0));
    cv.text('OBSERVATIONS', x + 13, y + 20, 14, U.dim, UI.FONT.label);
    if (pages > 1) {
        cv.text((state.findPage + 1) + '/' + pages, x + w - 128, y + 18, 14, U.dim, { align: 'right' });
        if (state.findPage > 0) pageButton(cv, 'BACK', x + w - 120, y, 50, 28, false, () => { state.findPage--; }, 'tune.find.prev', offX);
        if (state.findPage < pages - 1) pageButton(cv, 'NEXT', x + w - 60, y, 50, 28, false, () => { state.findPage++; }, 'tune.find.next', offX);
    }
    res.findings.slice(state.findPage * visible, state.findPage * visible + visible).forEach((f, i) => {
        const yy = y + 30 + 62 * i, palette = { ok: U.green, watch: U.amber, check: U.red, info: U.dim }, color = palette[f.sev];
        cv.roundRect(x, yy, w, 56, 7, U.inset);
        cv.fillRect(x + 5, yy + 8, 3, 40, color);
        cv.text(SEV[f.sev][1], x + 15, yy + 21, 12, color, UI.FONT.label);
        const textX = x + 80, textW = w - 94;
        cv.text(UI.trim(cv, convert(f.title, f), 16, textW, UI.FONT.label), textX, yy + 20, 16, U.text, UI.FONT.label);
        const detail = wrap(cv, convert(f.detail, f), 13, textW);
        detail.slice(0, 2).forEach((s, n) => {
            const line = n === 1 && detail.length > 2 ? s + '…' : s;
            cv.text(UI.trim(cv, line, 13, textW), textX, yy + 36 + 14 * n, 13, U.dim);
        });
    });
    if (!res.findings.length) cv.text('No observations available', x + 14, y + 49, 16, U.dim);
}
let cache = { pull: null, res: null };
function drawTune(cv, t, G, ui, lay) {
    lay = lay || {};
    const W = lay.W || 1600, top = G.TOP + 18, bot = (lay.bottom || G.BOTTOM) - 8, offX = lay.offX || 0;
    const list = ui.pulls || (ui.pull ? [ui.pull] : []), state = ui.state || {};
    state.sel = Math.max(0, Math.min(list.length - 1, state.sel || 0));
    const pull = list[state.sel] || null;
    const lx = 24, lw = Math.min(720, Math.round(W * 0.415)), rx = lx + lw + 20, rw = W - rx - 24;
    UI.panel(cv, lx, top, lw, bot - top);
    UI.panel(cv, rx, top, rw, bot - top);
    UI.heading(cv, 'TUNE ANALYSER', lx + 20, top + 31);
    UI.heading(cv, pull ? (ui.active ? 'PREVIOUS PULL · OVER RPM' : 'PULL TRACE · OVER RPM') : 'ANALYSIS CHANNELS', rx + 20, top + 31);
    if (!pull) {
        waiting(cv, ui, lx, top + 50, lw, bot - top - 58);
        checks(cv, rx, top + 52, rw, bot - top - 64, ui.paused);
        return;
    }
    const unitsKey=Units.get('pressUnit')+'/'+Units.get('mixtureUnit');
    if (cache.pull !== pull || cache.unitsKey!==unitsKey) cache = { pull, unitsKey, res: analyse(pull.samples, pull.report) };
    if (state.findPull !== pull.report.id) { state.findPull = pull.report.id; state.findPage = 0; }
    const res = cache.res, st = res.stats, P = ui.P || ((b) => b), pU = ui.pU || 'bar';
    const fill = (s, f) => s.replace('{warm}',ui.tU==='°F'?'176 °F':'80 °C').replace('{u}', isNum(f.u) ? P(f.u).toFixed(1) + ' ' + pU : '').replace('{t}', isNum(f.t) ? Math.round(ui.tU === '°F' ? f.t * 1.8 : f.t) + ' ' + (ui.tU || '°C') : '')
        .replace('{t0}', isNum(f.t0) ? Math.round(ui.tU === '°F' ? f.t0 * 1.8 + 32 : f.t0) + ' ' + (ui.tU || '°C') : '');
    if (ui.active) waiting(cv, ui, lx, top + 50, lw, bot - top - 58);
    else {
        const vopt = { font: 'bold' }, size = UI.fit(cv, res.verdict, 31, lw - 42, vopt, 18);
        cv.text(res.verdict, lx + 20, top + 73, size, VERDICT[res.verdict], vopt);
        const r = pull.report, date = new Date(r.at), rpm = isNum(st.rpm0) ? Math.round(st.rpm0 / 10) * 10 + '–' + Math.round(st.rpm1 / 10) * 10 + ' rpm' : 'RPM unavailable';
        cv.text('Gear ' + r.gear + ' · ' + rpm + ' · ' + st.secs.toFixed(1) + ' s · ' + ('0' + date.getHours()).slice(-2) + ':' + ('0' + date.getMinutes()).slice(-2), lx + 22, top + 96, 15, U.dim);
        coverageCard(cv, res.coverage, lx + 18, top + 107, lw - 36);
        findings(cv, res, state, lx + 18, top + 226, lw - 36, bot - top - 238, offX, fill);
    }
    // Saved pull targets occupy the right header, retaining the original IDs.
    list.forEach((entry, i) => {
        const w = i ? 40 : 82, x = rx + rw - 20 - (list.length - 1) * 46 - 82 + (i ? 88 + (i - 1) * 46 : 0);
        pageButton(cv, i ? String(i + 1) : 'LATEST', x, top + 12, w, 30, i === state.sel,
            () => { state.sel = i; state.findPage = 0; }, 'tune.h' + i, offX);
    });
    const S = res.rows;
    function limits(indices, lo, hi) {
        const values = [];
        S.forEach((s) => indices.forEach((i) => { if (isNum(s[i])) values.push(s[i]); }));
        return [Math.min.apply(null, [lo].concat(values)), Math.max.apply(null, [hi].concat(values))];
    }
    const bmax = Math.max(0.5, st.peak || 0, st.target || 0) * 1.1;
    const pressure = limits([I.boost, I.bt], -0.2, bmax), lambda = limits([I.lam], 0.65, 1.1);
    const timing = limits([I.tim], -5, 25);
    const traces = [
        [I.boost, pressure[0], pressure[1], U.blue, 'BOOST · ' + pU], [I.bt, pressure[0], pressure[1], U.text, 'TARGET · ' + pU],
        [I.lam, lambda[0], lambda[1], '#4dd9ff', Units.name()], [I.tim, timing[0], timing[1], U.green, 'TIMING · ' + Math.floor(timing[0]) + ' to ' + Math.ceil(timing[1]) + '°'],
    ];
    const legendW = (rw - 40) / traces.length;
    traces.forEach((trace, i) => {
        const x = rx + 20 + i * legendW;
        cv.fillRect(x, top + 55, 12, 3, trace[3]);
        cv.text(UI.trim(cv, trace[4], 13, legendW - 18), x + 17, top + 61, 13, U.dim, UI.FONT.label);
    });
    const px = rx + 56, py = top + 75, pw = rw - 108, ph = Math.max(60, bot - py - 99);
    cv.roundRect(px, py, pw, ph, 6, U.inset);
    const rpmValues = S.map((s) => s[I.rpm]).filter(isNum);
    const r0 = rpmValues.length ? Math.floor(Math.min.apply(null, rpmValues) / 500) * 500 : 0;
    const r1 = isNum(st.rpm1) ? Math.ceil(st.rpm1 / 500) * 500 : 1000;
    const X = (r) => px + (r - r0) / Math.max(500, r1 - r0) * pw;
    for (let r = r0; r <= r1; r += 500) {
        cv.fillRect(Math.round(X(r)), py, 1, ph, U.border);
        if (r % 1000 === 0) cv.text(String(r / 1000), X(r), py + ph + 15, 12, U.dim, { align: 'center' });
    }
    [0.25, 0.5, 0.75].forEach((f) => cv.fillRect(px, py + ph * f, pw, 1, U.border));
    let any = false;
    traces.forEach((trace) => {
        let pts = [], last = null;
        S.forEach((s) => {
            if (!isNum(s[trace[0]]) || !isNum(s[I.rpm]) || (last != null && s[I.t] - last > Quality.GAP_MS)) {
                if (pts.length > 1) cv.polyline(pts, 2.5, trace[3]);
                pts = [];
            }
            if (isNum(s[trace[0]]) && isNum(s[I.rpm])) {
                pts.push([X(s[I.rpm]), py + ph * (1 - G.clamp((s[trace[0]] - trace[1]) / (trace[2] - trace[1]), 0, 1))]);
                any = true;
            }
            last = s[I.t];
        });
        if (pts.length > 1) cv.polyline(pts, 2.5, trace[3]);
        else if (pts.length === 1) cv.circle(pts[0][0], pts[0][1], 2.5, trace[3]);
    });
    if (!any) cv.text('No sampled trace data', px + pw / 2, py + ph / 2, 20, U.dim, { align: 'center' });
    cv.text(P(pressure[1]).toFixed(1), px - 8, py + 11, 12, U.blue, { align: 'right' });
    cv.text(P(pressure[0]).toFixed(1), px - 8, py + ph, 12, U.blue, { align: 'right' });
    cv.text(Units.ratio(lambda[1]), px + pw + 8, py + 11, 12, '#4dd9ff');
    cv.text(Units.ratio(lambda[0]), px + pw + 8, py + ph, 12, '#4dd9ff');
    cv.text('×1000 rpm', px + pw + 24, py + ph + 31, 11, U.dim, { align: 'right' });
    const nums = [
        ['PEAK BOOST', isNum(st.peak) ? P(st.peak).toFixed(1) : '--', pU],
        ['TARGET', isNum(st.target) ? P(st.target).toFixed(1) : '--', pU],
        [Units.name(), isNum(st.lamMin) ? Units.ratio(st.lamMin) + '–' + Units.ratio(st.lamMax) : '--', ''],
        ['IAT RISE', isNum(st.iatRise) ? (st.iatRise > 0 ? '+' : '') + Math.round(ui.tU === '°F' ? st.iatRise * 1.8 : st.iatRise) : '--', ui.tU || '°C'],
        ['SPOOL', isNum(st.spool) ? String(Math.round(st.spool / 100) * 100) : '--', 'rpm'],
    ];
    const nw = (rw - 48 - 32) / nums.length;
    nums.forEach((n, i) => UI.metric(cv, rx + 24 + i * (nw + 8), bot - 64, nw, 54, n[0], n[1], n[2]));
}

module.exports = { analyse, drawTune };
