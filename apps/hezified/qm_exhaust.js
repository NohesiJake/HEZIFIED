'use strict';
/**
 * qm_exhaust.js - the Queensland Motorsport "Exhaust & Tune" page (after the design's Exhaust & Tune screen),
 * on the 1600 x 520 page. What it controls comes from the MGU App Kit's Live Adjustments (MIT): controller.js
 * (the flap's state machine and per-DME adapters), auto.js (Drive mode, hold, the Close rpm guard) and tune.js
 * (MHD map, Max Cooling). Every write also passes qm_guard.js's exact list.
 *
 *   drawExhaust(cv, t, v, acts, G, L)   L = { W (width), bottom, offX } on the full-screen layout
 *     v = { flap: controller.view() (+ selected, note, angle), tune: tune.view(), armed, tuner }
 *     acts = { oem, open, close, drive, map(n), cooling(on) } (functions the taps run)
 */
const GOLD = '#f5b814', CREAM = '#f4f0e6', RED = '#e5172f', DIM = '#9ea2a9', TRACK = '#24272c', GREEN = '#3ddc84', ORANGE = '#ff7a1a';
const UI = require('./qm_secondary_style'), U = UI.C;
const panel = UI.panel, label = UI.heading;
/** Disabled controls keep their existing guards and never register a target. */
let OFFX = 0;     // local x -> page x for the touch targets (the page rail's transform)
let WX = 0;       // where the state word starts (right of the tips)
function button(cv, x, y, w, h, text, on, run, key, grey) {
    UI.buttonFace(cv, x, y, w, h, text, grey ? U.inset : on ? U.blueDeep : U.card, grey ? U.quiet : U.text, 18);
    if (run && !grey && typeof cv.target === 'function') cv.target(x + OFFX, y, w, h, run, key, 6, 0, null, on);
}
function tag(cv, text, x, y, c) {
    const w = cv.textWidth(text, 14, { font: 'bold', spacing: 0.2 }) + 28;
    cv.roundRect(x - w, y, w, 26, 5, U.inset);
    cv.circle(x - w + 10, y + 13, 3, c);
    cv.text(text, x - w / 2, y + 18, 14, c, { align: 'center', font: 'bold', spacing: 0.2 });
}

const WORD = { OPEN: 'OPEN', CLOSED: 'CLOSED', OEM: 'AUTO', UNKNOWN: '—' };

function drawExhaust(cv, t, v, acts, G, L) {
    L = L || {};
    const T0 = G.TOP, f = v.flap || {}, tn = v.tune || {}, W = L.W || 1600;
    const top = T0 + 18, bot = (L.bottom || G.BOTTOM) - 8;
    OFFX = L.offX || 0;

    /* ---- left: the exhaust flap ---- */
    const lx = 24, lw = Math.min(720, Math.round(W * 0.43)), lh = bot - top;
    panel(cv, lx, top, lw, lh);
    label(cv, 'EXHAUST FLAP', lx + 24, top + 34);
    tag(cv, v.armed ? 'ARMED' : 'DISARMED', lx + lw - 24, top + 14, v.armed ? U.blue : U.amber);
    // the exhaust tips: two chrome tips in the bumper, the butterfly in each turning (0 = shut, 1 = open)
    const a = Math.max(0, Math.min(1, f.angle == null ? 0.18 : f.angle));
    // the drawing of the tips (qm_flap_art.js) where this canvas draws pictures, else the tips drawn in shapes
    // the mode buttons low in the panel, above the note; the picture fills the room above them
    const by = Math.max(top + 285, bot - 122), artW = Math.round(lw * 0.53);
    cv.roundRect(lx + 20, top + 53, artW, by - top - 67, 9, U.inset);
    const artR = drawTipsArt(cv, lx + 28, top + 61, artW - 16, by - top - 85, a);
    if (!artR) drawTips(cv, lx + 28, top + 68, artW - 16, Math.min(204, by - top - 90), a, t);
    const wx = lx + artW + 40;
    WX = wx;
    const state = !v.armed ? null : f.confirmed && f.confirmed !== 'UNKNOWN' ? f.confirmed : f.requested;
    const word = !v.armed ? 'OFF' : WORD[state] || String(state || '—');
    // the flap's state: an indicator, in the cluster's upright M face
    const confirmed = f.confirmed && f.confirmed !== 'UNKNOWN';
    cv.text(v.armed ? (confirmed ? 'CONFIRMED STATE' : 'REQUESTED STATE') : 'CONTROL STATUS', wx, top + 82, 13, U.dim, UI.FONT.label);
    const ws = UI.fit(cv, word, 58, lx + lw - 22 - wx, { font: 'bold' }, 25);
    cv.text(word, wx, top + 150, ws, f.error ? U.amber : state === 'OPEN' ? U.blue : U.text, { font: 'bold' });
    // a blocked control says so in plain words ('real control blocked: ...' is the controller's log wording)
    const err = f.error ? String(f.error).replace(/^real control blocked:\s*/, '') : '';
    const sub = !v.armed ? 'No command requested' : f.busy ? 'Sending...' : err ? err.charAt(0).toUpperCase() + err.slice(1) : state === 'OEM' ? 'The car controls the flap' : state === 'OPEN' ? 'Held open' : state === 'CLOSED' ? 'Held shut' : '';
    // wrapped to the panel (up to 3 lines), never past its edge
    const sw = lx + lw - 22 - (WX + 4), ss = err ? 17 : 20, lines = [];
    let cur = '';
    sub.split(' ').forEach((wd) => { const tt = cur ? cur + ' ' + wd : wd; if (cur && cv.textWidth(tt, ss) > sw) { lines.push(cur); cur = wd; } else cur = tt; });
    if (cur) lines.push(cur);
    if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].replace(/\s*\S*$/, '') + '…'; }
    lines.forEach((l, i) => cv.text(UI.trim(cv, l, ss, sw), WX + 4, top + 184 + i * (ss + 4), ss, err ? U.amber : U.dim));
    cv.text('FLAP MODE', lx + 24, by - 8, 13, U.dim, UI.FONT.label);
    // modes: AUTO (hand back to the car), OPEN, CLOSED, DRIVE MODE (follows the driving mode)
    const sel = v.armed ? f.selected || 'OEM' : null, bw = (lw - 48 - 3 * 14) / 4;
    [['AUTO', 'OEM', acts.oem], ['OPEN', 'OPEN', acts.open], ['CLOSED', 'CLOSED', acts.close], ['DRIVE MODE', 'DRIVE', acts.drive]].forEach(([txt, m, run], i) => {
        button(cv, lx + 24 + i * (bw + 14), by, bw, 60, txt, sel === m, run, 'flap.' + m, !v.armed || v.inactive || (v.stopped && m !== 'OEM'));
    });
    const note = v.inactive ? 'Controls paused while HEZIFIED is inactive' : v.stopped ? 'Stop all is on' : f.note && f.note.text ? f.note.text : v.armed ? 'Closed · back to the car above the set rpm' : 'Nothing is sent to the car';
    cv.text(UI.trim(cv, note, 16, lw - 48), lx + 24, bot - 22, 16, f.note && f.note.warn ? U.amber : U.dim);

    /* ---- right: MHD map, Max Cooling ---- */
    const rx = lx + lw + 24, rw = W - 24 - rx;
    const mhd = tn.tuner === 'mhd';
    const mapH = 180;
    panel(cv, rx, top, rw, mapH);
    label(cv, 'MHD MAP', rx + 24, top + 34);
    // (the note beside the title, its right end kept clear for the EXHAUST / LIGHTS tabs main.js draws there)
    const paused = v.inactive || v.stopped;
    const mn = paused ? 'Controls paused' : mhd ? (tn.map ? 'Map ' + tn.map + ' accepted by the DME' : 'Select a map while parked') : 'Turn on MHD in Settings';
    cv.text(UI.trim(cv, mn, 16, rw - 48), rx + 24, top + 57, 16, U.dim);
    const tw = (rw - 48 - 3 * 14) / 4;
    for (let n = 1; n <= 4; n++) {
        const x = rx + 24 + (n - 1) * (tw + 14), on = mhd && tn.map === n;
        button(cv, x, top + 73, tw, 66, 'MAP ' + n, on, acts.map ? acts.map(n) : null, 'map.' + n, paused || !mhd || tn.busy);
    }
    const y2 = top + mapH + 16, h2 = bot - y2, cw = rw, bw2 = Math.min(210, (cw - 62) / 2);
    panel(cv, rx, y2, cw, h2);
    label(cv, 'MAX COOLING', rx + 24, y2 + 34);
    const cOn = mhd && tn.cooling === true;
    // a fan (turning while on) beside the state: radiator fan and water pump flat out
    const fx = rx + 70, fy = y2 + 100, fr = 34, spin = cOn ? Date.now() / 160 : 0.4, fc = cOn ? U.blue : mhd ? U.text : U.quiet;
    cv.arc(fx, fy, fr, fr + 3, 0, 360, fc);
    for (let i = 0; i < 5; i++) {
        const q = spin + i * Math.PI * 2 / 5, c = Math.cos(q), s2 = Math.sin(q), c2 = Math.cos(q + 0.75), s3 = Math.sin(q + 0.75);
        cv.fill([[fx + c * 7, fy + s2 * 7], [fx + c * (fr - 5), fy + s2 * (fr - 5)], [fx + c2 * (fr - 7), fy + s3 * (fr - 7)]], fc);
    }
    cv.circle(fx, fy, 8, U.panel); cv.circle(fx, fy, 5, fc);
    cv.text(mhd ? (cOn ? 'ON' : tn.cooling === false ? 'OFF' : 'UNKNOWN') : 'NEEDS MHD', rx + 130, y2 + 104, mhd ? 43 : 26, cOn ? U.blue : mhd ? U.text : U.dim, { font: 'bold' });
    cv.text(mhd ? 'Fan + water pump flat out · engine running' : 'Fan + water pump flat out', rx + 130, y2 + 130, 15, U.dim);
    const engineOn = typeof tn.rpm === 'number' && tn.rpm > (tn.minCoolingRpm || 500);
    const bx = rx + rw - 24 - bw2 * 2 - 14, by2 = y2 + h2 - 62;
    button(cv, bx, by2, bw2, 46, 'ON', cOn, acts.cooling ? acts.cooling(true) : null, 'cool.on', paused || !mhd || !engineOn || tn.busy);
    button(cv, bx + bw2 + 14, by2, bw2, 46, 'OFF', mhd && tn.cooling === false, acts.cooling ? acts.cooling(false) : null, 'cool.off', paused || !mhd || tn.busy);
    const unavailable = paused ? 'Controls paused' : !mhd ? 'Enable MHD in Settings' : tn.busy ? 'Request in progress' : !engineOn ? 'Engine running required to turn ON' : 'Cooling control available';
    cv.text(UI.trim(cv, unavailable, 14, bx - rx - 41), rx + 24, by2 + 28, 14, !engineOn || !mhd ? U.amber : U.dim);

    if (tn.note) cv.text(UI.trim(cv, tn.note, 15, rw - 48), rx + 24, top + mapH - 12, 15, tn.noteType === 'warn' ? U.amber : U.dim);
}

/* ---- the exhaust tips (drawn, cel style: flat shades and ink edges, no image) ---- */
const INK = '#0b0b0c';
function ell(cx, cy, rx, ry, rot, n) {
    const c = Math.cos(rot), s = Math.sin(rot), p = [];
    n = n || 32;
    for (let i = 0; i < n; i++) { const q = i / n * Math.PI * 2, x = Math.cos(q) * rx, y = Math.sin(q) * ry; p.push([cx + x * c - y * s, cy + x * s + y * c]); }
    return p;
}
/** One tip at (cx, cy), scale k, butterfly angle a (0 shut .. 1 open). */
function drawTip(cv, cx, cy, k, a, t) {
    const rot = -0.16, c = Math.cos(rot), s = Math.sin(rot), at = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
    const rx = 78 * k, ry = 60 * k, irx = 65 * k, iry = 49 * k, frx = 59 * k, fry = 44 * k;
    cv.fill(ell(cx + 5 * k, cy + 9 * k, rx + 9 * k, ry + 9 * k, rot), [0, 0, 0, 150]);
    cv.fill(ell(cx, cy, rx + 3.5, ry + 3.5, rot), INK);
    cv.fill(ell(cx, cy, rx, ry, rot), '#c9ced3');
    cv.fill(ell(cx + 1 * k, cy + 4 * k, rx - 4 * k, ry - 4 * k, rot), '#7f878f');
    cv.fill(ell(cx - 2 * k, cy - 3 * k, rx - 8 * k, ry - 8 * k, rot), '#eef1f4');
    cv.fill(ell(cx, cy + 1 * k, rx - 11 * k, ry - 10 * k, rot), '#aab1b8');
    cv.fill(ell(cx, cy, irx + 3, iry + 3, rot), INK);
    cv.fill(ell(cx, cy, irx, iry, rot), '#15171a');
    cv.fill(ell(cx + 3 * k, cy + 3 * k, irx * 0.8, iry * 0.8, rot), '#060708');
    if (a > 0.3) {
        const g = (a - 0.3) / 0.7;     // a glow deep in the pipe, brighter at its middle
        [[0.8, [255, 110, 30], 45], [0.6, [255, 130, 45], 55], [0.4, [255, 165, 80], 70], [0.22, [255, 205, 130], 85]].forEach(([f, col, al]) =>
            cv.fill(ell(cx + 2 * k, cy + 2 * k, irx * f, iry * f, rot), col.concat([Math.round(al * g)])));
    }
    // the shaft, then the butterfly: face-on (wide) when shut, edge-on (thin) when open
    const p0 = at(0, -iry - 3 * k), p1 = at(0, iry + 3 * k);
    cv.line(p0[0], p0[1], p1[0], p1[1], 8 * k, INK);
    cv.line(p0[0], p0[1], p1[0], p1[1], 4 * k, '#9aa2ab');
    const hw = Math.max(2.5 * k, frx * Math.cos(a * Math.PI / 2 * 0.95));
    cv.fill(ell(cx, cy, hw + 3, fry + 3, rot), INK);
    cv.fill(ell(cx, cy, hw, fry, rot), '#9aa2ab');
    const hp = at(-hw * 0.32, 0);
    if (hw > 6 * k) cv.fill(ell(hp[0], hp[1], hw * 0.22, fry * 0.78, rot), '#d7dce1');
    [-1, 1].forEach((d) => { const q = at(0, d * fry); cv.circle(q[0], q[1], 5.5 * k, INK); cv.circle(q[0], q[1], 3.5 * k, '#c9ced3'); });
    // heat haze over an open tip
    if (a > 0.5) {
        const al = Math.round(130 * (a - 0.5) / 0.5), pts = [];
        for (let i = 0; i <= 10; i++) pts.push([cx + Math.sin(i * 0.9 + t * 4) * 5 * k, cy - ry - 8 * k - i * 6 * k]);
        cv.polyline(pts, 3.5 * k, [238, 232, 220, al]);
    }
}
/** The bumper and both tips in the box (x, y, w, h). */
function drawTips(cv, x, y, w, h, a, t) {
    cv.fill([[x, y + 22], [x + w, y + 4], [x + w, y + h - 14], [x, y + h]], '#0f1114');
    cv.line(x + 10, y + 32, x + w - 10, y + 16, 2, '#2a2d33');
    cv.line(x + 16, y + h - 18, x + w - 16, y + h - 30, 5, '#191b1f');
    const k = Math.min(0.96, w / 410);
    drawTip(cv, x + w * 0.25, y + h * 0.56, k, a, t);
    drawTip(cv, x + w * 0.75, y + h * 0.5, k, a, t + 0.6);
}

/* ---- the tips as pictures: QM's own drawing, the flap turning in 6 steps (qm_flap_art.js) ---- */
const ART_ID = 0x514d40;      // pixel image ids: base, then tip 1 frames, tip 2 frames
let artSet = false;
/** Draws the tips into the box (x, y, w, h), left-aligned; returns the picture's right edge, or 0 when it can't. */
function drawTipsArt(cv, x, y, w, h, a) {
    const gpu = typeof cv.image === 'function', soft = !gpu && typeof cv.drawImage === 'function';
    if (!gpu && !soft) return 0;
    let art;
    try { art = require('./qm_flap_art'); } catch (e) { return 0; }
    const base = art.base();
    if (!base) return 0;
    const n = art.angles.length, deg = a * 88;
    let fi = 0;
    for (let i = 1; i < n; i++) if (Math.abs(art.angles[i] - deg) < Math.abs(art.angles[fi] - deg)) fi = i;
    const k = Math.min(w / base.w, h / base.h), ox = x, oy = y + (h - base.h * k) / 2;
    if (gpu && !artSet) {
        const rec = require('./kit/record');
        rec.setImage(ART_ID, base.w, base.h, base.d);
        for (let tip = 1; tip <= 2; tip++) for (let i = 0; i < n; i++) { const f = art.frame(tip, i); if (f) rec.setImage(ART_ID + tip * 16 + i, f.w, f.h, f.d); }
        artSet = true;
    }
    if (gpu) cv.image(ART_ID, ox, oy, base.w * k, base.h * k); else cv.drawImage(base.d, base.w, base.h, ox, oy, base.w * k, base.h * k);
    for (let tip = 1; tip <= 2; tip++) {
        const f = art.frame(tip, fi);
        if (!f) continue;
        const fx = ox + f.x * k, fy = oy + f.y * k;
        if (gpu) cv.image(ART_ID + tip * 16 + fi, fx, fy, f.w * k, f.h * k); else cv.drawImage(f.d, f.w, f.h, fx, fy, f.w * k, f.h * k);
    }
    return ox + base.w * k;
}

/** The valve angle the state asks for (0 shut .. 1 open), as Live Adjustments draws it. */
function targetAngle(v) {
    const s = v.confirmed !== 'UNKNOWN' ? v.confirmed : v.requested;
    return s === 'OPEN' ? 1 : s === 'CLOSED' ? 0 : s === 'OEM' ? 0.18 : 0.5;
}

module.exports = { drawExhaust, targetAngle, drawTips, drawTipsArt };
