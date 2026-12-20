'use strict';
const Units=require('./hz_units');
const Policy=require('./hz_channel_policy');
const {temperatureDelta,inputLabel}=require('./hz_measurements');

/**
 * qm_cluster.js - Queensland Motorsport on the instrument cluster and the head-up display (iDrive 8),
 * through cluster-render (robertnisipeanu/idrive-apps, native/cluster-render; its client,
 * cluster_render_client.js, is MPL-2.0 and copied here unchanged).
 *
 *   - Cluster widget "QM Boost" (setting clusterWidget): one image layer on cluster-render's 'widget' target
 *     (2240 x 896 canvas). The cluster shows it once the driver picks the renderer's entry in its widget menu.
 *     It is drawn inside the safe area of both cluster layouts (layout 4: 630x570 at 805,125; layout 5:
 *     612x527 at 814,170) and below the driver camera's cut-out (seen on a car): 600 x 470 at 820,215. Boost to 37 psi on a slanted LED bar, the QM wordmark,
 *     oil / coolant / gearbox temperatures; at high boost the frame glows and shakes, a lift-off from high
 *     boost flashes "PSSHH!" (setting boostFx).
 *   - HUD (setting hud: off / on / test): one image layer on the 'hud' target (352 x 203 of its 353 on iDrive 8, above
 *     BMW's own speed bar). Shift lights, gear, and optionally boost, temperatures and the QM logo. Dark
 *     pixels are see-through on the glass, so everything is drawn on a transparent background. "test"
 *     draws a grid every 25 px with its coordinates, to photograph and measure the visible window.
 *   - Only the changed boxes of a frame are sent, at most 10 frames a second, nothing when the picture is
 *     the same. Never throws: an uncaught error would end the app.
 *   - The HUD claim (kit hud_claim.js) is held while the HUD shows, so other kit HUD apps give way.
 *   - Cluster popups (settings popups, popupStart): the 'popup' target, which the cluster shows by itself on a
 *     black middle and then goes back to the picked widget. The QM badge for a few seconds once per head-unit
 *     start (when the first live car data arrives), and warnings: overboost, oil or coolant hot, revving hard
 *     with cold oil. Each is drawn once and sent once.
 *
 *   const out = require('./qm_cluster').start(ctx, src)
 *     src.data() -> { rpm, boostActual (psi or the unit shown), boostMax, pUnit, oil, coolant, egs, tUnit,
 *                     T(c), gear (string), red (rpm) }
 *   out.status() -> a short line for the log;  out.stop()
 */
const fs = require('fs');
const { Canvas } = require('./kit/canvas');
const Slots = require('./hz_slots');
const { HudClaim } = require('./kit/hud_claim');
const ART = require('./qm_art');
const HEZIFIED = require('./hezified_layout');
const XMAS = require('./qm_xmas');
const TH = require('./qm_theme7');
const MSTYLE = require('./qm_mstyle');
const Hold = require('./qm_hold');
const BRAND = () => (MSTYLE.on() ? '#ff2b3d' : GOLD);
/** The size (<= size) at which txt fits maxW px: wider fonts (M Sport's Michroma) shrink instead of running into the next part. */
function fitSize(cv, txt, size, maxW, font) { const w = cv.textWidth(String(txt), size, { font: font || 'num' }); return w > maxW && w > 0 ? Math.max(Math.round(size * 0.55), Math.floor(size * maxW / w)) : size; }     // the wordmark's MOTORSPORT: gold, or M red in M Sport
const CD = require('./hz_cluster_diag');
let ClusterRender = null;
try { ClusterRender = CD.withSubscriptions(require('./cluster_render_client').ClusterRender); } catch (e) { /* logged at start */ }

const GOLD = '#f5b814', CREAM = '#f4f0e6', RED = '#e5172f', ORANGE = '#ff7a1a', DIM = '#9ea2a9', TRACK = '#2a2d33';
// inside both layouts' safe rects, and below the driver camera's cut-out at the top middle of the cluster
const WIDGET = { x: 820, y: 215, w: 600, h: 470 };
/*
 * The wide widget (setting clusterSize = wide): the widget target's canvas is the whole cluster and most of it
 * shows (cluster-render README, iDrive 8: about x 400-1720, y 143-765 in the normal layout); the big picture fits
 * best at 1140 x 480 at 550,220, under the camera notch. The popups stay the compact size.
 */
// (car photos: in the normal layout the cluster's speed and gear panels cover the widget left of about x 740 and
// right of about x 1580; the M / sport layout shows only x 690-1530 (cluster-render README). The wide widget keeps
// inside both: 780 wide, a third more than the compact one, whichever layout the driver picks)
const WIDE = { x: 745, y: 220, w: 780, h: 480 };
// the big widget (clusterSize = big): the whole space the cluster leaves between its gauge panels, which moves with
// the cluster's layout (car photos: the normal layout shows about x 740-1580, the M / sport layout x 690-1530; both
// y 185-700 under the camera notch). 840 wide, as much as either shows, placed for the layout the cluster is in
// (setting clusterLayout: from the driving mode, or fixed)
const BIG_N = { x: 740, y: 210, w: 840, h: 480 }, BIG_M = { x: 690, y: 210, w: 840, h: 480 };
// Explicit layout 4 test size. Never select it from an unknown mode or on ID7.
const PANORAMA = { x:550, y:220, w:1140, h:480 };
function panoramaFor(s) {
    return s && /^(normal|comfort|eco)(?:\b|\+)/i.test(s.driveName||'') ? PANORAMA : BIG_M;
}
const HUD_DEFAULT = { w: 352, h: 203 };
/*
 * The HUD's picture is drawn a multiple of 16 pixels wide (352 of the iDrive 8 HUD's 353): an odd width (1412-byte
 * rows) came up sheared and wrapped round at the car's start (each row a pixel further over, as when the rows are
 * read 354 wide) until the HUD was switched off and on. 352 (1408-byte rows) is the same under any row rounding.
 */
const HUD_ROW = 16;
/** A clock that only goes forward (the head unit's wall clock can be set while the car starts). */
const mono = () => { const t = process.hrtime(); return t[0] * 1e3 + t[1] / 1e6; };
const FRAME_MS = 100;
const isNum = (x) => typeof x === 'number' && isFinite(x);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const asBuffer = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.length);
const SK = 0.58;
function seg(cv, x, y, w, h, c) { const s = h * SK; cv.quad([[x + s, y], [x + w + s, y], [x + w, y + h], [x, y + h]], c); }
function led(f) { return f > 0.85 ? RED : f > 0.7 ? ORANGE : f > 0.35 ? GOLD : CREAM; }
const fmt = (v, d) => (isNum(v) ? v.toFixed(d) : '--');

/** Bounding box of the pixels that differ between a and b (w x h RGBA), or null. */
function changedBox(a, b, w, h, start=0, end=w) {
    // compared a pixel (4 bytes) at a time through 32-bit views: about 4x quicker than byte by byte
    const A = new Uint32Array(a.buffer, a.byteOffset, (a.byteLength >> 2)), B = new Uint32Array(b.buffer, b.byteOffset, (b.byteLength >> 2));
    let x0 = w, x1 = -1, y0 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
        const row = y * w;
        let l = -1, r = -1;
        for (let i = start; i < end; i++) if (A[row + i] !== B[row + i]) { if (l < 0) l = i; r = i; }
        if (l < 0) continue;
        if (y0 < 0) y0 = y;
        y1 = y;
        if (l < x0) x0 = l;
        if (r > x1) x1 = r;
    }
    return y1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
/** Changed boxes per horizontal band, so a change at the top and one at the bottom stay two small boxes. */
function changedBoxes(a, b, w, h, bands) {
    const out = [];
    bands.forEach(([y0, y1]) => {
        const r = changedBox(a.subarray(y0 * w * 4, y1 * w * 4), b.subarray(y0 * w * 4, y1 * w * 4), w, y1 - y0);
        if (r) { r.y += y0; out.push(r); }
    });
    return out;
}
// Pro instruments can change on opposite edges of a nearly empty band.
// Bound the search to 36 tiles. The native client promotes a 17th dirty
// rect to a whole bitmap, so merge the cheapest pairs before submission.
function panelBoxes(a,b,w,bands) {
    const joined=(a,b)=>{
        const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
        return {x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y};
    };
    const cost=r=>r.w*r.h*4+8;
    const tiles=[], rows=[];
    for (const [y,end] of bands) {
        const A=a.subarray(y*w*4,end*w*4),B=b.subarray(y*w*4,end*w*4);
        let row=null;
        for(let x=0;x<w;x+=120){
            const r=changedBox(A,B,w,end-y,x,Math.min(w,x+120));
            if(!r) continue;
            r.y+=y; tiles.push(r);
            row=row?joined(row,r):r;
        }
        if(row) rows.push(row);
    }
    while(tiles.length>16){
        let best=Infinity, left, right;
        for(let i=0;i<tiles.length;i++) for(let j=0;j<i;j++){
            const extra=cost(joined(tiles[i],tiles[j]))-cost(tiles[i])-cost(tiles[j]);
            if(extra<best){best=extra;left=j;right=i;}
        }
        tiles[left]=joined(tiles[left],tiles[right]);
        tiles.splice(right,1);
    }
    const size=list=>list.reduce((n,r)=>n+cost(r),0);
    return size(tiles)<size(rows)?tiles:rows;
}
function packRects(d, w, rs) {
    let n = 0; rs.forEach((r) => { n += r.w * r.h * 4; });
    const out = Buffer.alloc(n), src = asBuffer(d);
    let off = 0;
    rs.forEach((r) => { for (let y = 0; y < r.h; y++) { src.copy(out, off, ((r.y + y) * w + r.x) * 4, ((r.y + y) * w + r.x + r.w) * 4); off += r.w * 4; } });
    return out;
}

/* ------------------------------------------------------------------ drawing */

/*
 * Streak rows of the "boost rush": thin lines that fly across the widget above ~16 psi (design: Cluster
 * centre display). They sit in the gaps between the rows, so a frame with streaks only sends those strips.
 */
const STREAKS = [[118, 180, GOLD], [128, 120, CREAM], [306, 220, GOLD], [318, 140, CREAM], [448, 160, GOLD], [460, 110, CREAM]];

/**
 * Cluster widget, 600 x 500, after the design's centre display: the QM wordmark, boost number left with the
 * slanted LED bar right (0-37 psi, cream -> gold -> orange -> red, taller to the right), "MAX BOOST" /
 * "PSSHH!" over the bar, the temperatures in a row under a rule. fx = { rush 0..1, psst bool, t ms }.
 * The glow, the flash and the shake are separate layers / offsets (no pixels per frame).
 */
/*
 * The window's background (dark rounded panel, the warm glow from below, the gold line round it) is the same every
 * frame and was most of a frame's drawing time (about two thirds: big alpha-blended circles in JS): drawn once per
 * size into a cache and copied in (a buffer copy) on each frame.
 */
const BG = {};
function background(cv, r, a, glowR, glowStep, glowA, cy) {
    const ms = MSTYLE.on(), k = cv.w + 'x' + cv.h + (ms ? 'm' : '');
    let c = BG[k];
    if (!c) {
        c = BG[k] = new Canvas(cv.w, cv.h);
        c.clear([0, 0, 0, 0]);
        c.roundRect(0, 0, cv.w, cv.h, r, [11, 12, 14, a]);
        for (let i = 0; i < 8; i++) c.circle(cv.w / 2, cv.h + cy, glowR - i * glowStep, [42, 34, 8, glowA]);
        if (ms) {
            // M Sport: the M cluster's frame, blue down the left, red down the right, a faint white line between
            c.strokeRoundRect(1, 1, cv.w - 2, cv.h - 2, r - 1, 1.5, [255, 255, 255, 34]);
            for (let i = 0; i < 3; i++) {
                c.fillRect(3 + i * 2, r, 3, cv.h - 2 * r, [47, 116, 255, 110 - i * 35]);
                c.fillRect(cv.w - 6 - i * 2, r, 3, cv.h - 2 * r, [255, 43, 61, 110 - i * 35]);
            }
        } else c.strokeRoundRect(1, 1, cv.w - 2, cv.h - 2, r - 1, 2, [245, 184, 20, 70]);
    }
    cv.d.set(c.d);
}

function drawWidget(cv, s, fx) {
    if (!s.design || s.design === 'hezified') return HEZIFIED.drawWidget(cv, s);
    if (/^hez_/.test(s.design)) return HEZIFIED.drawWidget(cv, Object.assign({}, s, { playLayout: s.design.slice(4) }));
    if(s.widgetFields){
        s.widgetFields.add('boostActual');
        if(!['gauge','race'].includes(s.design))s.widgetFields.add('egs');
    }
    Hold.scope('cluster.legacy.', [s.design, cv.w, cv.h, s.pUnit, s.tUnit].join('|'));
    // other looks, picked in Settings (clusterDesign); the classic one below stays the default
    if (s.design === 'gauge') return drawGaugeW(cv, s, fx);
    if (s.design === 'digital') return drawDigitalW(cv, s, fx);
    if (s.design === 'race') return drawRaceW(cv, s, fx);
    if (cv.w >= 700) return drawWide(cv, s, fx);
    const W = cv.w, H = cv.h;
    // the window: dark, a warm glow from below, a thin gold line round it (cached)
    background(cv, 26, 240, 360, 30, 30, 120);
    // boost rush: streaks moving right to left
    if (fx.rush > 0) {
        STREAKS.forEach(([y, len, c], i) => {
            const speed = 1.6 + (i % 3) * 0.35, x = W + 40 - ((fx.t * speed / 4 + i * 137) % (W + len + 80));
            const a = Math.round(220 * fx.rush);
            for (let k = 0; k < 6; k++) cv.fillRect(Math.round(x + k * len / 6), y, Math.ceil(len / 6), 2, c === GOLD ? [245, 184, 20, Math.round(a * (k + 1) / 6)] : [244, 240, 230, Math.round(a * (k + 1) / 6)]);
        });
    }
    // the Queensland Motorsport badge, top middle
    const bd = ART.get('badge100');
    if (bd) cv.blit(bd, Math.round((W - bd.w) / 2), 8);
    else cv.text('HEZIFIED', W / 2, 42, 24, CREAM, { align: 'center', font: 'bold', spacing: 0.15 });
    topRow(cv, s, W, bd ? bd.w : 300);

    // boost: number left, LED bar right
    const b = s.boostActual, max = s.boostMax || 37;
    const peak = isNum(b) && b > max * 0.89, warm = isNum(b) && b > max * 0.49;
    cv.text('BOOST · ' + (s.pUnit || 'psi').toUpperCase(), 32, 150, 16, '#bdb9b0', { font: 'bold', spacing: 0.4 });
    const bTxt = Hold.txt('cluster.legacy.boost', isNum(b) ? (b < 0 ? '-' : '') + Math.abs(b).toFixed(1) : '--', undefined, peak);
    cv.text(bTxt, 28, 268, fitSize(cv, bTxt, 112, 262 - 28 - 16), peak ? '#ff5a4e' : warm ? GOLD : CREAM, { font: 'num' });
    const bx = 262, bw = W - bx - 30 - Math.ceil(78 * SK), N = 26, g = 4, sw = (bw - g * (N - 1)) / N, base = 266;
    if (fx.psst) cv.text('PSSHH!', W - 30, 162, 26, CREAM, { align: 'right', font: 'bold', spacing: 0.2 });
    else if (peak) cv.text('MAX BOOST', W - 30, 162, 24, '#ff5a4e', { align: 'right', font: 'bold', spacing: 0.2 });
    for (let i = 0; i < N; i++) {
        const thr = (i + 1) / N * max, on = isNum(b) && b >= thr - 0.01, h = 26 + 52 * (i / (N - 1));
        const c = thr > max * 0.865 ? RED : thr > max * 0.7 ? ORANGE : thr > max * 0.32 ? GOLD : CREAM;
        if (on) seg(cv, bx + i * (sw + g) - 2, base - h - 2, sw + 4, h + 4, [245, 184, 20, 50]);
        seg(cv, bx + i * (sw + g), base - h, sw, h, on ? c : '#22252a');
    }
    [[0, '0'], [10, '10'], [20, '20'], [30, '30']].forEach(([v, l]) => cv.text(l, bx + v / max * bw, base + 26, 15, '#8c9097', { font: 'mslant' }));      // (scale numbers: M slanted)
    // the ghost's boost at this rpm: a white marker over the bar
    if (s.ghost && isNum(s.ghost.boost) && s.ghost.boost > 0) {
        const gx = bx + clamp(s.ghost.boost / max, 0, 1) * bw, gh2 = 26 + 52 * clamp(s.ghost.boost / max, 0, 1);
        seg(cv, gx - 3, base - gh2 - 14, 6, gh2 + 14, [255, 255, 255, 220]);
        cv.text('GHOST', gx, base - gh2 - 20, 12, '#ffffff', { align: 'center', font: 'bold', spacing: 0.2 });
    }
    cv.text(fmt(max, 0), bx + bw, base + 26, 15, '#ff5a4e', { align: 'right', font: 'mslant' });

    // temperatures under a rule
    cv.fillRect(30, 318, W - 60, 2, '#26292f');
    [['OIL', s.oil, 120], ['COOLANT', s.coolant, 110], ['EGS OIL', s.egs, 115]].forEach(([n, v, warn], i) => {
        const x = 32 + i * ((W - 64) / 3);
        cv.text(n, x, 348, 15, '#bdb9b0', { font: 'bold', spacing: 0.3 });
        const w2 = cv.text(Hold.txt('cluster.legacy.temp.' + n, isNum(v) ? fmt(s.T(v), 0) : '--', undefined, isNum(v) && v >= warn), x, 400, 50, isNum(v) && v >= warn ? '#ff5a4e' : CREAM, { font: 'num' });
        cv.text(s.tUnit, x + w2 + 6, 400, 18, '#8c9097');
    });
    bottomRow(cv, s, W, H);
}
/* ---------------------------------------------------------------- other widget looks (Settings: Cluster widget design)
 * Each fills the widget's canvas (600 x 470 compact, 780 x 480 wide: laid out from W and H), on the same dark window,
 * with the same data. Warm colours by boost share as the classic: cream, gold, orange, red near the gauge's top. */
const bcol = (f) => (f > 0.865 ? RED : f > 0.7 ? ORANGE : f > 0.32 ? GOLD : CREAM);
const boostTxt = (b) => (isNum(b) ? (b < 0 ? '-' : '') + Math.abs(b).toFixed(1) : '--');
function smallBadge(cv, cx, y, key) {
    const bd = ART.get(key || 'badge44');
    if (bd) cv.blit(bd, Math.round(cx - bd.w / 2), Math.round(y));
    return bd ? bd.h : 0;
}
function tempCell(cv, s, x, y, name, v, warn, align) {
    cv.text(name, x, y, 14, '#bdb9b0', { font: 'bold', spacing: 0.3, align });
    const txt = Hold.txt('cluster.legacy.tempCell.' + name, isNum(v) ? fmt(s.T(v), 0) + (s.tUnit || '') : '--', undefined, isNum(v) && v >= warn);
    cv.text(txt, x, y + 40, 34, isNum(v) && v >= warn ? '#ff5a4e' : CREAM, { font: 'num', align });
}
/** Round gauge: a 270° ring of boost segments, the rpm on a thin inner ring, boost big in the middle. */
function drawGaugeW(cv, s, fx) {
    const W = cv.w, H = cv.h;
    background(cv, 26, 240, 360, 30, 30, 120);
    const cx = W / 2, cy = Math.round(H * 0.52), R1 = Math.min(W * 0.36, H * 0.44), R0 = R1 - 30;
    const b = s.boostActual, max = s.boostMax || 37, N = 30, A0 = -135, A1 = 135, span = (A1 - A0) / N;
    const fb = isNum(b) ? clamp(b / max, 0, 1) : 0, lit = Math.round(fb * N);
    for (let i = 0; i < N; i++) {
        const a = A0 + i * span, on = i < lit, c = bcol((i + 1) / N);
        if (on) cv.arc(cx, cy, R0 - 3, R1 + 3, a, a + span - 1.2, [245, 184, 20, 40]);
        cv.arc(cx, cy, R0, R1, a + 0.6, a + span - 1.6, on ? c : '#22252a');
    }
    [0, 10, 20, 30].concat([max]).forEach((v) => {
        const a = (A0 + clamp(v / max, 0, 1) * (A1 - A0)) * Math.PI / 180, r = R1 + 20;
        cv.text(fmt(v, 0), cx + Math.sin(a) * r, cy - Math.cos(a) * r + 6, 15, v === max ? '#ff5a4e' : '#8c9097', { font: 'mslant', align: 'center' });      // (scale numbers: M slanted)
    });
    // rpm: a thin inner ring, red from 90 % of the redline, flashing at it
    const red = s.red || 7000, rpm = s.rpm, fr = isNum(rpm) ? clamp(rpm / red, 0, 1) : 0, flash = isNum(rpm) && rpm >= red;
    cv.arc(cx, cy, R0 - 18, R0 - 10, A0, A1, '#1b1d21');
    if (fr > 0 && (!flash || Math.floor(Date.now() / 120) % 2 === 0)) cv.arc(cx, cy, R0 - 18, R0 - 10, A0, A0 + fr * (A1 - A0), flash || fr > 0.9 ? RED : fr > 0.75 ? ORANGE : '#cfcbc2');
    // the middle
    const peak = isNum(b) && b > max * 0.89, warm = isNum(b) && b > max * 0.49;
    cv.text('BOOST · ' + (s.pUnit || 'psi').toUpperCase(), cx, cy - 58, 15, '#bdb9b0', { font: 'bold', spacing: 0.4, align: 'center' });
    cv.text(fx.psst ? 'PSSHH!' : boostTxt(b), cx, cy + 34, fx.psst ? 40 : 92, peak ? '#ff5a4e' : warm ? GOLD : CREAM, { font: fx.psst ? 'bold' : 'num', align: 'center' });
    cv.text((isNum(rpm) ? fmt(Math.round(rpm / 50) * 50, 0) : '--') + ' RPM', cx, cy + 70, 16, flash ? '#ff5a4e' : '#bdb9b0', { font: 'bold', spacing: 0.2, align: 'center' });
    if (isNum(s.peak)) cv.text('PEAK ' + s.peak.toFixed(1), cx, cy + 96, 14, GOLD, { font: 'bold', spacing: 0.3, align: 'center' });
    smallBadge(cv, cx, cy + R0 - 4, 'badge44');
    // temperatures in the corners
    tempCell(cv, s, 30, H - 62, 'OIL', s.oil, 120);
    tempCell(cv, s, W - 30, H - 62, 'COOLANT', s.coolant, 110, 'right');
}
/** Digital: one huge boost number, a thin rpm line across the top, four readings along the bottom. */
function drawDigitalW(cv, s, fx) {
    const W = cv.w, H = cv.h;
    background(cv, 26, 240, 360, 30, 30, 120);
    const red = s.red || 7000, rpm = s.rpm, fr = isNum(rpm) ? clamp(rpm / red, 0, 1) : 0, flash = isNum(rpm) && rpm >= red;
    cv.fillRect(30, 28, W - 60, 6, '#1b1d21');
    if (fr > 0 && (!flash || Math.floor(Date.now() / 120) % 2 === 0)) cv.fillRect(30, 28, Math.round((W - 60) * fr), 6, flash || fr > 0.9 ? RED : fr > 0.75 ? ORANGE : GOLD);
    cv.text(isNum(rpm) ? fmt(Math.round(rpm / 50) * 50, 0) + ' RPM' : '-- RPM', 30, 62, 16, flash ? '#ff5a4e' : '#bdb9b0', { font: 'bold', spacing: 0.2 });
    const bh = smallBadge(cv, W / 2, 46, 'badge40');
    const gh = s.ghost;
    if (gh && isNum(gh.delta)) cv.text('GHOST ' + (gh.delta <= 0 ? '-' : '+') + Math.abs(gh.delta).toFixed(2), W - 30, 62, 16, gh.delta <= 0 ? '#3ddc84' : '#ff5a4e', { font: 'bold', align: 'right' });
    else if (isNum(s.peak)) cv.text('PEAK ' + s.peak.toFixed(1), W - 30, 62, 16, GOLD, { font: 'bold', spacing: 0.2, align: 'right' });
    const b = s.boostActual, max = s.boostMax || 37, peak = isNum(b) && b > max * 0.89, warm = isNum(b) && b > max * 0.49;
    const top = 46 + bh + 34;
    cv.text('BOOST · ' + (s.pUnit || 'psi').toUpperCase(), W / 2, top, 15, '#bdb9b0', { font: 'bold', spacing: 0.4, align: 'center' });
    cv.text(fx.psst ? 'PSSHH!' : boostTxt(b), W / 2, top + Math.round(H * 0.33), fx.psst ? 60 : Math.round(H * 0.34), peak ? '#ff5a4e' : warm ? GOLD : CREAM, { font: fx.psst ? 'bold' : 'num', align: 'center' });
    // a thin bar under it, the colour of where it is on the gauge
    const by = top + Math.round(H * 0.33) + 26, bx = 60, bw = W - 120, f = isNum(b) ? clamp(b / max, 0, 1) : 0;
    cv.fillRect(bx, by, bw, 4, '#1b1d21');
    if (f > 0) cv.fillRect(bx, by, Math.round(bw * f), 4, bcol(f));
    // four readings
    if (s.widgetFields) s.widgetFields.add('lambda');
    const lam = s.lambda, cells = [['OIL', s.oil, 120], ['COOLANT', s.coolant, 110], ['EGS OIL', s.egs, 115]];
    const cw = (W - 60) / 4;
    cells.forEach(([n, v, w2], i) => tempCell(cv, s, 30 + cw * i + cw / 2, H - 72, n, v, w2, 'center'));
    const lc = !isNum(lam) ? '#8c9097' : lam < 0.95 ? GOLD : lam > 1.05 ? '#ff5a4e' : '#3ddc84';
    cv.text(Units.compactMixture(), 30 + cw * 3.5, H - 72, 14, '#bdb9b0', { font: 'bold', spacing: 0.3, align: 'center' });
    const reading=Hold.txt('cluster.legacy.'+Units.name(),Units.ratio(lam,s),undefined,lc);
    cv.text(reading,30+cw*3.5,H-32,fitSize(cv,reading,34,cw-8),lc,{font:'num',align:'center'});
}
/** Race: shift lights right across the top, the gear huge in the middle, boost and rpm left, temperatures right. */
function drawRaceW(cv, s, fx) {
    const W = cv.w, H = cv.h;
    background(cv, 26, 240, 360, 30, 30, 120);
    const red = s.red || 7000, rpm = s.rpm, from = red * 0.5, N = 15, g = 6, x0 = 30, sw = (W - 60 - g * (N - 1)) / N;
    const lit = isNum(rpm) ? Math.round(clamp((rpm - from) / (red - from), 0, 1) * N) : 0, flash = isNum(rpm) && rpm >= red;
    const blink = flash && Math.floor(Date.now() / 120) % 2 === 0;
    for (let i = 0; i < N; i++) {
        const f = (i + 1) / N, c = flash ? RED : f > 0.8 ? RED : f > 0.55 ? ORANGE : f > 0.3 ? GOLD : (MSTYLE.on() ? '#eef4ff' : '#3ddc84'), on = flash ? blink : i < lit;
        if (on) seg(cv, x0 + i * (sw + g) - 2, 24, sw + 4, 32, [245, 184, 20, 45]);
        seg(cv, x0 + i * (sw + g), 26, sw, 28, on ? c : '#22252a');
    }
    // the gear
    const gear = s.gear || '-', gs = Math.round(H * 0.5);
    cv.text(gear, W / 2, Math.round(H * 0.66), gs, flash ? '#ff5a4e' : GOLD, { font: 'gear', align: 'center' });
    // left: boost, rpm
    const b = s.boostActual, max = s.boostMax || 37, peak = isNum(b) && b > max * 0.89, warm = isNum(b) && b > max * 0.49;
    cv.text('BOOST', 30, 104, 14, '#bdb9b0', { font: 'bold', spacing: 0.3 });
    cv.text(fx.psst ? 'PSSH' : Hold.txt('cluster.legacy.boost', boostTxt(b), undefined, peak), 30, 160, 54, peak ? '#ff5a4e' : warm ? GOLD : CREAM, { font: fx.psst ? 'bold' : 'num' });
    cv.text((s.pUnit || 'psi').toUpperCase(), 32, 184, 13, '#8c9097', { font: 'bold', spacing: 0.3 });
    cv.text('RPM', 30, 230, 14, '#bdb9b0', { font: 'bold', spacing: 0.3 });
    cv.text(Hold.txt('cluster.legacy.rpm', isNum(rpm) ? fmt(Math.round(rpm / 50) * 50, 0) : '--', undefined, flash), 30, 278, 40, flash ? '#ff5a4e' : CREAM, { font: 'num' });
    // right: temperatures
    tempCell(cv, s, W - 30, 104, 'OIL', s.oil, 120, 'right');
    tempCell(cv, s, W - 30, 200, 'COOLANT', s.coolant, 110, 'right');
    const gh = s.ghost;
    if (gh && isNum(gh.delta)) { cv.text('GHOST', W - 30, 296, 14, '#bdb9b0', { font: 'bold', spacing: 0.3, align: 'right' }); cv.text((gh.delta <= 0 ? '-' : '+') + Math.abs(gh.delta).toFixed(2), W - 30, 332, 30, gh.delta <= 0 ? '#3ddc84' : '#ff5a4e', { font: 'num', align: 'right' }); }
    else if (isNum(s.peak)) { cv.text('PEAK', W - 30, 296, 14, '#bdb9b0', { font: 'bold', spacing: 0.3, align: 'right' }); cv.text(s.peak.toFixed(1), W - 30, 332, 30, GOLD, { font: 'num', align: 'right' }); }
    smallBadge(cv, 30 + 19, H - 104, 'badge44');
    bottomRow(cv, s, W, H);
}
/**
 * The wide widget, 1140 x 480: the badge with the shift lights across the top, boost number, LED bar and a live
 * boost trace (the last 12 s, the ghost's boost marked) in the middle, five readings under a rule (oil, coolant,
 * gearbox, intake air, lambda), the throttle along the bottom.
 */
function drawWide(cv, s, fx) {
    const W = cv.w, H = cv.h;
    background(cv, 28, 252, 480, 40, 26, 140);
    if (fx.rush > 0) {
        STREAKS.forEach(([y, len, c], i) => {
            const speed = 2.4 + (i % 3) * 0.5, x = W + 40 - ((fx.t * speed / 4 + i * 211) % (W + len * 2 + 80)), ln = len * 1.8;
            const a = Math.round(220 * fx.rush);
            for (let k = 0; k < 6; k++) cv.fillRect(Math.round(x + k * ln / 6), y, Math.ceil(ln / 6), 2, c === GOLD ? [245, 184, 20, Math.round(a * (k + 1) / 6)] : [244, 240, 230, Math.round(a * (k + 1) / 6)]);
        });
    }
    const bd = ART.get('badge100');
    if (bd) cv.blit(bd, Math.round((W - bd.w) / 2), 8);
    topRow(cv, s, W, bd ? bd.w : 300, 10);

    // boost: number, LED bar, trace
    const b = s.boostActual, max = s.boostMax || 37;
    const peak = isNum(b) && b > max * 0.89, warm = isNum(b) && b > max * 0.49;
    cv.text('BOOST · ' + (s.pUnit || 'psi').toUpperCase(), 32, 150, 16, '#bdb9b0', { font: 'bold', spacing: 0.4 });
    const bTxt = Hold.txt('cluster.legacy.boost', isNum(b) ? (b < 0 ? '-' : '') + Math.abs(b).toFixed(1) : '--', undefined, peak);
    cv.text(bTxt, 24, 274, fitSize(cv, bTxt, 96, 214 - 24 - 14), peak ? '#ff5a4e' : warm ? GOLD : CREAM, { font: 'num' });
    const bx = 214, bw = 262, N = 20, g = 4, sw = (bw - g * (N - 1)) / N, base = 272;
    if (fx.psst) cv.text('PSSHH!', bx + bw, 162, 26, CREAM, { align: 'right', font: 'bold', spacing: 0.2 });
    else if (peak) cv.text('MAX BOOST', bx + bw, 162, 24, '#ff5a4e', { align: 'right', font: 'bold', spacing: 0.2 });
    for (let i = 0; i < N; i++) {
        const thr = (i + 1) / N * max, on = isNum(b) && b >= thr - 0.01, h = 24 + 56 * (i / (N - 1));
        const c = thr > max * 0.865 ? RED : thr > max * 0.7 ? ORANGE : thr > max * 0.32 ? GOLD : CREAM;
        if (on) seg(cv, bx + i * (sw + g) - 2, base - h - 2, sw + 4, h + 4, [245, 184, 20, 50]);
        seg(cv, bx + i * (sw + g), base - h, sw, h, on ? c : '#22252a');
    }
    [[0, '0'], [10, '10'], [20, '20'], [30, '30']].forEach(([v, l]) => cv.text(l, bx + v / max * bw, base + 26, 15, '#8c9097', { font: 'mslant' }));      // (scale numbers: M slanted)
    cv.text(fmt(max, 0), bx + bw, base + 26, 15, '#ff5a4e', { align: 'right', font: 'mslant' });
    if (s.ghost && isNum(s.ghost.boost) && s.ghost.boost > 0) {
        const gx = bx + clamp(s.ghost.boost / max, 0, 1) * bw, gh2 = 24 + 56 * clamp(s.ghost.boost / max, 0, 1);
        seg(cv, gx - 3, base - gh2 - 14, 6, gh2 + 14, [255, 255, 255, 220]);
        cv.text('GHOST', gx, base - gh2 - 20, 12, '#ffffff', { align: 'center', font: 'bold', spacing: 0.2 });
    }
    // the trace: boost over the last 12 s
    const tx = bx + bw + 62, tw = W - 24 - tx, ty = 164, th = 128, now = fx.t || Date.now(), span = 12000;
    cv.text('LAST 12 S', tx, 150, 15, '#bdb9b0', { font: 'bold', spacing: 0.3 });
    if (isNum(s.peak)) cv.text('PEAK ' + s.peak.toFixed(1), W - 30, 150, 15, GOLD, { align: 'right', font: 'bold', spacing: 0.2 });
    cv.roundRect(tx, ty, tw, th, 10, '#121418');
    const lo = Math.min(-12, -max * 0.35), yv = (v) => ty + th - 6 - clamp((v - lo) / (max - lo), 0, 1) * (th - 12);
    cv.fillRect(tx + 6, Math.round(yv(0)), tw - 12, 1, '#2a2d33');
    const pts = (s.trace || []).filter((q) => now - q[0] <= span).map((q) => [tx + 6 + (1 - (now - q[0]) / span) * (tw - 12), yv(q[1])]);
    if (pts.length > 1) {
        for (let i = 1; i < pts.length; i++) cv.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 3, GOLD);
        const lp = pts[pts.length - 1];
        cv.circle(lp[0], lp[1], 5, CREAM);
    } else cv.text('WAITING FOR BOOST', tx + tw / 2, ty + th / 2 + 6, 15, '#5a5e66', { align: 'center', font: 'bold', spacing: 0.2 });

    // five readings under a rule
    cv.fillRect(30, 318, W - 60, 2, '#26292f');
    if (s.widgetFields) s.widgetFields.add('lambda');
    const lam = s.lambda, lc = !isNum(lam) ? CREAM : lam < 0.95 ? GOLD : lam > 1.05 ? '#ff5a4e' : '#3ddc84';
    [['OIL', s.oil, 120, true], ['COOLANT', s.coolant, 110, true], ['EGS OIL', s.egs, 115, true], ['INTAKE AIR', s.iat, 60, true], [Units.compactMixture(), lam, null, false]].forEach(([n, v, warn, temp], i) => {
        const x = 28 + i * ((W - 56) / 5);
        cv.text(n === 'INTAKE AIR' ? 'INTAKE' : n, x, 348, 14, '#bdb9b0', { font: 'bold', spacing: 0.25 });
        if (!temp) {
            const reading=Hold.txt('cluster.legacy.'+Units.name(),Units.ratio(v,s),undefined,lc);
            cv.text(reading,x,398,fitSize(cv,reading,44,W-x-28),lc,{font:'num'});
            return;
        }
        const w2 = cv.text(Hold.txt('cluster.legacy.temp.' + n, isNum(v) ? fmt(s.T(v), 0) : '--', undefined, isNum(v) && v >= warn), x, 398, 44, isNum(v) && v >= warn ? '#ff5a4e' : CREAM, { font: 'num' });
        cv.text(s.tUnit, x + w2 + 5, 398, 16, '#8c9097');
    });
    // throttle along the bottom
    cv.fillRect(30, H - 56, W - 60, 1, '#1e2126');
    const y = H - 36, n2 = 28, g2 = 4, x0 = 118, x1 = W - 32, sw2 = (x1 - x0 - g2 * (n2 - 1)) / n2, thr = s.throttle;
    cv.text(inputLabel(s), 32, y + 13, 14, '#bdb9b0', { font: 'bold', spacing: 0.3 });
    const lit = isNum(thr) ? Math.round(clamp(thr / 100, 0, 1) * n2) : 0;
    for (let i = 0; i < n2; i++) seg(cv, x0 + i * (sw2 + g2), y, sw2, 14, i < lit ? (i >= n2 - 5 ? ORANGE : GOLD) : '#22252a');
}
/** Under the temperatures: the throttle as a slim LED bar and lambda. */
function bottomRow(cv, s, W, H) {
    cv.fillRect(30, H - 56, W - 60, 1, '#1e2126');
    const y = H - 36, N = 24, g = 4, x0 = 128, x1 = W - 222, sw = (x1 - x0 - g * (N - 1)) / N, thr = s.throttle;
    cv.text(inputLabel(s), 32, y + 13, 14, '#bdb9b0', { font: 'bold', spacing: 0.3 });
    const lit = isNum(thr) ? Math.round(clamp(thr / 100, 0, 1) * N) : 0;
    for (let i = 0; i < N; i++) seg(cv, x0 + i * (sw + g), y, sw, 14, i < lit ? (i >= N - 3 ? ORANGE : GOLD) : '#22252a');
    if (s.widgetFields) s.widgetFields.add('lambda');
    const lam = s.lambda, lc = !isNum(lam) ? '#8c9097' : lam < 0.95 ? GOLD : lam > 1.05 ? '#ff5a4e' : '#3ddc84';
    const label=Units.compactMixture(), options={font:'bold',spacing:.3};
    const reading=Hold.txt('cluster.legacy.'+Units.name(),Units.ratio(lam,s),undefined,lc);
    const labelWidth=cv.textWidth(label,14,options), right=W-30;
    // Keep the pedal bar clear even with LAMBDA and PAUSED together.
    const left=Math.max(x1+12,Math.min(W-156,right-labelWidth-8-cv.textWidth(reading,26,{font:'num'})));
    cv.text(label,left,y+13,14,'#bdb9b0',options);
    cv.text(reading,right,y+16,fitSize(cv,reading,26,right-left-labelWidth-8),lc,{align:'right',font:'num'});
}
const GRADE_COL = { A: '#3ddc84', B: GOLD, C: ORANGE, D: '#ff5a4e', F: RED };
/**
 * The Pull Report popup (qm_pull.js): the grade big on the left, the pull and its numbers on the right, the time
 * against the best pull in that gear at the bottom. r = report with peakP / pUnit / T / tUnit added (main.js).
 */
function drawPullReport(cv, r) {
    const tempUnit=r.tUnit || Units.unit('tempUnit');
    const rise=temperatureDelta(r.iatRise,tempUnit);
    const W = cv.w, H = cv.h, ms = MSTYLE.on(), graded = !!r.grade && isNum(r.score);
    const gc0 = graded ? (GRADE_COL[r.grade] || CREAM) : '#ffbd67', gc = ms && gc0 === ORANGE ? '#ff3b4e' : gc0;
    cv.strokeRoundRect(1, 1, W - 2, H - 2, 25, 3, [245, 184, 20, 140]);
    cv.fillRect(28, 4, 110, 4, GOLD);
    cv.text('PULL REPORT', 34, 52, 22, CREAM, { font: 'bold', spacing: 0.35 });
    cv.text('GEAR ' + r.gear + ' · ' + fmt(r.rpm0, 0) + '–' + fmt(r.rpm1, 0) + ' RPM · ' + fmt(r.secs, 1) + ' S', 34, 80, 15, '#bdb9b0', { font: 'bold', spacing: 0.2 });
    // the grade
    cv.roundRect(42, 108, 176, 226, 22, '#111d2b');
    cv.strokeRoundRect(42, 108, 176, 226, 22, 4, gc);
    if (graded) {
        cv.text(r.grade, 130, 253, 134, gc, { align: 'center', font: 'num' });
        cv.text(r.score + ' / 100', 130, 318, 17, CREAM, { align: 'center', font: 'bold' });
    } else {
        const label = r.coverage ? r.coverage.label : 'COVERAGE UNKNOWN';
        cv.fillRect(91, 175, 78, 5, gc);
        cv.text(label, 130, 226, Math.min(17,fitSize(cv,label,17,158,'bold')),gc,{align:'center',font:'bold'});
        cv.text(isNum(r.coverage && r.coverage.sampleCount) ? r.coverage.sampleCount + ' SAMPLES' : 'GRADE UNAVAILABLE',
            130, 305, 13, '#aabbd0', {align:'center',font:'bold'});
    }
    // the numbers
    const rows = [
        ['PEAK BOOST', isNum(r.peakP) ? r.peakP.toFixed(1) + ' ' + (r.pUnit || 'psi') : '--', CREAM],
        [Units.compactMixture(), isNum(r.lamMin) ? Units.ratio(r.lamMin) + (isNum(r.lamMax) && r.lamMax - r.lamMin > 0.02 ? '–' + Units.ratio(r.lamMax) : '') : '--', isNum(r.lamMax) && r.lamMax > 0.92 ? '#ff5a4e' : CREAM],
        ['IAT RISE', isNum(r.iatRise) ? (r.iatRise >= 0 ? '+' : '') + Math.round(rise) + ' ' + tempUnit : '--', isNum(r.iatRise) && r.iatRise > 15 ? ORANGE : CREAM],
        ['BOOST HOLD', isNum(r.fade) ? Math.round((1 - r.fade) * 100) + ' %' : '--', isNum(r.fade) && r.fade > 0.2 ? ORANGE : CREAM],
    ];
    rows.forEach(([n, v, c], i) => {
        const y = 130 + i * 52;
        cv.text(n, 254, y, 14, '#8c9097', { font: 'bold', spacing: 0.3 });
        cv.text(v, W - 34, y + 4, 30, c, { align: 'right', font: 'num' });
        cv.fillRect(254, y + 16, W - 288, 1, '#22252a');
    });
    const gaps = r.coverage && r.coverage.incomplete || [];
    // Reformat the two numeric flags from the original samples at display
    // time. Never reinterpret the rounded note text or change the score.
    const flag = note => {
        if (/^LEAN /.test(note) && isNum(r.lamMax)) return 'LEAN '+Units.compactMixture()+' '+Units.ratio(r.lamMax);
        if (/^IAT /.test(note) && isNum(rise)) return 'IAT +'+Math.round(rise)+' '+tempUnit;
        return note;
    };
    const nTxt = r.notes && r.notes.length ? r.notes.map(flag).join(' · ') : r.coverage && r.coverage.status === 'complete' ? 'NO FLAGS IN SAMPLED DATA' : gaps.length ? 'NEED '+gaps.join(' / ').toUpperCase() : 'CHECK DATA COVERAGE';
    cv.text(nTxt, 254, 344, Math.min(15, fitSize(cv, nTxt, 15, W - 34 - 254, 'bold')), r.notes && r.notes.length ? ORANGE : DIM, { font: 'bold', spacing: 0.2 });
    // against the best
    cv.fillRect(30, 362, W - 60, 2, '#26292f');
    if (r.shift && r.shift.word) cv.text('SHIFT · ' + r.shift.word + ' · ' + fmt(r.shift.rpm, 0) + ' RPM', W / 2, H - 14, 15, HEZIFIED.shiftTone(r.shift), { align: 'center', font: 'bold' });
    if (r.timingBest && !r.grade) {
        cv.text('TIMING ONLY · REFERENCE SAVED', W / 2, 403, 22, GOLD, {align:'center',font:'bold'});
        cv.text('INSUFFICIENT ENGINE DATA FOR GRADE', W / 2, 432, 15, CREAM, {align:'center',font:'bold'});
    } else if (r.timingBest || r.best) {
        cv.text(r.first ? 'FIRST PULL IN GEAR ' + r.gear + ' · NOW YOUR GHOST' : 'NEW TIME BEST IN GEAR ' + r.gear, W / 2, 406, 26, GOLD, { align: 'center', font: 'bold', spacing: 0.15 });
        if (isNum(r.delta)) cv.text(Math.abs(r.delta).toFixed(2) + ' S QUICKER THAN YOUR LAST BEST', W / 2, 436, 15, '#bdb9b0', { align: 'center', font: 'bold', spacing: 0.2 });
    } else if (isNum(r.delta)) {
        cv.text('+' + r.delta.toFixed(2) + ' S', W / 2 - 10, 418, 40, '#ff5a4e', { align: 'right', font: 'num' });
        cv.text('BEHIND YOUR GHOST', W / 2 + 4, 412, 18, '#bdb9b0', { font: 'bold', spacing: 0.2 });
    } else cv.text('NOT ENOUGH RPM IN COMMON WITH YOUR BEST', W / 2, 412, 16, '#8c9097', { align: 'center', font: 'bold', spacing: 0.2 });
}

/**
 * Beside the badge: shift lights in two halves that close in on it as the revs climb (from 55 % of the redline,
 * cream -> gold -> orange -> red, all red and flashing at the redline), the rpm over the left half and the boost
 * peak (held, as on the Dash) over the right.
 */
function topRow(cv, s, W, bw, segs) {
    const red = s.red || 7000, rpm = s.rpm, from = red * 0.55, N = segs || 9, gap = 6;
    const x0 = 30, x1 = Math.round((W - bw) / 2) - 18, sw = (x1 - x0 - gap * (N - 1)) / N, y = 66, h = 22;
    const lit = isNum(rpm) ? Math.round(clamp((rpm - from) / (red - from), 0, 1) * N) : 0;
    const flash = isNum(rpm) && rpm >= red, blink = flash && Math.floor(Date.now() / 120) % 2 === 0;
    for (let i = 0; i < N; i++) {
        const f = (i + 1) / N, c = flash ? RED : f > 0.85 ? RED : f > 0.6 ? ORANGE : f > 0.3 ? GOLD : CREAM;
        const on = flash ? blink : i < lit;
        // left half fills towards the badge, the right half mirrors it
        [x0 + i * (sw + gap), W - x0 - sw - i * (sw + gap)].forEach((x) => {
            if (on) seg(cv, x - 2, y - 2, sw + 4, h + 4, [245, 184, 20, 45]);
            seg(cv, x, y, sw, h, on ? c : '#22252a');
        });
    }
    cv.text('RPM', x0, 48, 15, '#bdb9b0', { font: 'bold', spacing: 0.3 });
    cv.text(Hold.txt('cluster.legacy.rpm', isNum(rpm) ? fmt(Math.round(rpm / 50) * 50, 0) : '--', undefined, flash), x1, 50, 30, flash ? '#ff5a4e' : CREAM, { align: 'right', font: 'num' });
    const pk = s.peak, gh = s.ghost;
    if (gh && isNum(gh.delta)) {      // a pull with a ghost: ahead (green, -) or behind (red, +) your best in this gear
        cv.text('GHOST', W - x1, 48, 15, '#bdb9b0', { font: 'bold', spacing: 0.3 });
        cv.text((gh.delta <= 0 ? '-' : '+') + Math.abs(gh.delta).toFixed(2), W - x0, 50, 30, gh.delta <= 0 ? '#3ddc84' : '#ff5a4e', { align: 'right', font: 'num' });
    } else {
        cv.text(gh ? 'PULL' : 'PEAK', W - x1, 48, 15, gh ? GOLD : '#bdb9b0', { font: 'bold', spacing: 0.3 });
        cv.text(isNum(pk) ? pk.toFixed(1) : '--', W - x0, 50, 30, GOLD, { align: 'right', font: 'num' });
    }
}
/** The widget's glow (shown more as boost climbs, by opacity) and the blow-off flash: drawn once. */
function drawGlow(cv, k) {
    const W = cv.w, H = cv.h, n = Math.max(6, Math.round(14 * (k || 1)));
    cv.clear([0, 0, 0, 0]);
    for (let i = 0; i < n; i++) cv.strokeRoundRect(i * 2, i * 2, W - i * 4, H - i * 4, Math.max(2, 26 * (k || 1) - i), 2, [245, 184, 20, Math.round(150 * (1 - i / n))]);
}
function drawFlash(cv, k) { cv.clear([0, 0, 0, 0]); cv.roundRect(0, 0, cv.w, cv.h, Math.max(2, 26 * (k || 1)), [244, 240, 230, 255]); }

function logo() { return ART.get('badge160'); }

/**
 * A cluster popup, 600 x 500 (the widget's safe rect): p = { kind: 'start' } for the badge, or
 * { kind: 'warn', title, value, unit, note, colour }.
 */
function drawPopup(cv, p) {
    const W = cv.w, H = cv.h;
    cv.clear([0, 0, 0, 0]);
    cv.roundRect(0, 0, W, H, 26, [11, 12, 14, 250]);
    if (p.kind === 'start') {
        for (let i = 0; i < 10; i++) cv.circle(W / 2, H / 2 - 10, 260 - i * 22, [245, 184, 20, 9]);
        const L = logo();
        if (L) { cv.blit(L, Math.round((W - L.w) / 2), 70); HEZIFIED.wordmark(cv, W / 2, H * .72, 50, 'center'); }
        else HEZIFIED.wordmark(cv, W / 2, H / 2, 50, 'center');
        cv.fillRect(W / 2 - 120, 360, 240, 3, GOLD);
        cv.text('READY TO RACE', W / 2, 414, 26, CREAM, { align: 'center', font: 'bold', spacing: 0.4 });
        cv.strokeRoundRect(1, 1, W - 2, H - 2, 25, 2, [245, 184, 20, 110]);
        return;
    }
    if (p.kind === 'pull') return drawPullReport(cv, p.r);
    const c = MSTYLE.on() && p.colour === ORANGE ? RED : (p.colour || RED);     // M Sport: every warning in M red
    cv.strokeRoundRect(1, 1, W - 2, H - 2, 25, 4, c);
    cv.fillRect(28, 4, 110, 4, GOLD);
    // wordmark, small
    const bd = ART.get('badge100');
    if (bd) cv.blit(bd, 22, 18);
    // warning sign
    cv.triangle([[W / 2, 92], [W / 2 + 46, 172], [W / 2 - 46, 172]], c);
    cv.fillRect(W / 2 - 4, 112, 8, 36, [11, 12, 14, 255]);
    cv.fillRect(W / 2 - 4, 154, 8, 9, [11, 12, 14, 255]);
    cv.text(p.title, W / 2, 244, 58, c, { align: 'center', font: 'bold', spacing: 0.1 });
    const vw = cv.textWidth(p.value || '', 110, { font: 'num' }), uw = p.unit ? cv.textWidth(p.unit, 30, { font: 'bold' }) + 10 : 0;
    const vx = (W - vw - uw) / 2;
    cv.text(p.value || '', vx, 364, 110, CREAM, { font: 'num' });
    if (p.unit) cv.text(p.unit, vx + vw + 10, 364, 30, DIM, { font: 'bold' });
    if (p.note) cv.text(p.note, W / 2, 426, 24, DIM, { align: 'center', font: 'bold', spacing: 0.15 });
}

/**
 * HUD, w x h (352 x 203 on iDrive 8), after the design's HUD builder: shift indicator across the top, RPM and
 * boost on the left, speed and the gold gear in the middle, oil / coolant / gearbox on the right, the QM
 * wordmark at the bottom. Dark pixels are see-through on the glass: transparent background.
 */
function drawHud(cv, s, o, flash) { return HEZIFIED.drawHud(cv, s, o, flash); }

/** HUD test pattern: lines every 25 px with their coordinates, a frame round the edge. */
/**
 * The QM guide strip: cluster-render's 'guide' target (the cluster's guiding panel, 702 x 213, top centre over the
 * map; the cluster shows it as soon as it is offered). o.mode 'shift': only the shift lights, from 65 % of the redline,
 * nothing (see-through) below; 'full': a dark slanted plate with the shift lights across the top, boost big in the
 * middle on its own bar, oil left, intake air right and the QM wordmark. flash: the redline blink's phase.
 */
const GUIDE_DEFAULT = { w: 702, h: 213 };
function drawGuide(cv, s, o, flash) {
    const W = cv.w, H = cv.h;
    cv.clear([0, 0, 0, 0]);
    const rpm = s.rpm, red = s.red || 7000, start = red * 0.65, max = s.boostMax || 37;
    const lit = isNum(rpm) && rpm >= start ? Math.min(8, Math.ceil((rpm - start) / (red - start) * 8)) : 0, shift = isNum(rpm) && rpm >= red;
    const full = o.mode === 'full';
    if (!full && !lit) return;
    if (full) {
        // the plate: slanted ends, a gold edge underneath
        const k = 30;
        cv.fill([[k, 36], [W - k, 36], [W - 4, H - 4], [4, H - 4]], [10, 11, 14, 225]);
        cv.fill([[4 + 10, H - 8], [W - 4 - 10, H - 8], [W - 4 - 8, H - 4], [4 + 8, H - 4]], GOLD);
    }
    // shift lights: 8 a side from the outer edges in, leaning; cream, gold, orange, red; all red blinking at the redline
    const y0 = full ? 44 : 40, bh = full ? 22 : 44, bw = full ? 30 : 36, pitch = full ? 36 : 40, in0 = full ? 50 : 32;
    for (let i = 0; i < 8; i++) {
        const on = shift ? flash : i < lit, f = (i + 1) / 8;
        const col = shift ? RED : f > 0.875 ? RED : f > 0.625 ? ORANGE : f > 0.25 ? GOLD : CREAM;
        const c = on ? col : full ? [52, 56, 64, 255] : null;
        if (!c) continue;
        const xl = in0 + i * pitch, xr = W - in0 - i * pitch - bw;
        seg(cv, xl, y0, bw, bh, c);
        cv.quad([[xr, y0], [xr + bw, y0], [xr + bw + bh * SK, y0 + bh], [xr + bh * SK, y0 + bh]], c);   // the right side leans the other way
    }
    if (!full) return;
    // boost: the number big in the middle, its bar under it with the peak marked
    const b = s.boostActual, hot = isNum(b) && b > max * 0.89;
    Hold.scope('cluster.guide.', [s.pUnit, s.tUnit, s.playLayout].join('|'));
    const num = Hold.txt('cluster.guide.boost', isNum(b) ? b.toFixed(1) : '--', undefined, hot), ns = 66;
    const nw = cv.textWidth(num, ns, { font: 'num' });
    cv.text(num, W / 2 - 14, 140, ns, hot ? '#ff5a4e' : CREAM, { font: 'num', align: 'center' });
    cv.text((s.pUnit || 'psi').toUpperCase(), W / 2 - 14 + nw / 2 + 6, 140, 15, GOLD, { font: 'bold', spacing: 0.2 });
    cv.text('BOOST', W / 2, 84, 13, DIM, { font: 'bold', spacing: 0.4, align: 'center' });
    const bx = 196, bw2 = W - 2 * bx, by = 152, N = 20, g = 3, sw = (bw2 - g * (N - 1)) / N, on2 = isNum(b) ? Math.round(clamp(b / max, 0, 1) * N) : 0;
    for (let i = 0; i < N; i++) seg(cv, bx + i * (sw + g), by, sw, 9, i < on2 ? led((i + 1) / N) : TRACK);
    if (isNum(s.peak) && s.peak > 0) { const px = bx + clamp(s.peak / max, 0, 1) * bw2; cv.fillRect(Math.round(px) - 1, by - 4, 3, 17, CREAM); }
    // oil left, intake air right
    const side = (x, align, lbl, v, warn) => {
        cv.text(lbl, x, 92, 13, DIM, { font: 'bold', spacing: 0.3, align });
        cv.text(Hold.txt('cluster.guide.temp.' + lbl, isNum(v) ? fmt(s.T ? s.T(v) : v, 0) : '--', undefined, warn), x, 132, 38, warn ? '#ff5a4e' : CREAM, { font: 'num', align });
        cv.text(s.tUnit || '°C', x, 150, 12, DIM, { font: 'bold', align });
    };
    side(70, 'left', 'OIL', s.oil, isNum(s.oil) && s.oil >= 125);
    side(W - 70, 'right', 'INTAKE', s.iat, isNum(s.iat) && s.iat >= 60);
    // the wordmark under the bar
    HEZIFIED.wordmark(cv, W / 2, 190, 14, 'center');
}

function drawHudTest(cv) {
    const W = cv.w, H = cv.h;
    cv.clear([0, 0, 0, 0]);
    for (let x = 0; x <= W; x += 25) cv.fillRect(Math.min(x, W - 2), 0, 2, H, x % 100 === 0 ? GOLD : [244, 240, 230, 140]);
    for (let y = 0; y <= H; y += 25) cv.fillRect(0, Math.min(y, H - 2), W, 2, y % 100 === 0 ? GOLD : [244, 240, 230, 140]);
    for (let x = 0; x < W; x += 50) for (let y = 0; y < H; y += 50) cv.text(x + ',' + y, x + 4, y + 18, 13, CREAM, { font: 'bold' });
    cv.text(W + 'x' + H, W - 6, H - 6, 16, GOLD, { align: 'right', font: 'bold' });
}

/* ------------------------------------------------------------------ output */

function start(ctx, src) {
    const appId = ctx.spec.id;
    const { settings, log } = ctx;
    let cr = null, timer = null, connected = false, sizes = {}, lastStatus = '';
    const out = {
        widget: { layer: 0, cur: null, prev: null, first: true, key: '' },
        glow: { layer: 0, op: -1, sent: false },          // drawn once, shown by opacity
        flash: { layer: 0, op: -1, sent: false },
        shake: '',
        popup: { layer: 0, until: 0, kind: '' },
        hud: { layer: 0, cur: null, prev: null, first: true, key: '', mode: '' },
        guide: { layer: 0, cur: null, prev: null, first: true, key: '', mode: '' },
        xHud: { layer: 0, cur: null, prev: null, first: true, key: '' },
        xPop: { layer: 0, cur: null, prev: null, first: true, key: '' },
    };
    let xmasAt = 0;
    const claim = new HudClaim(appId, log);
    /*
     * iDrive 7 (cluster-render's targets map 1088x480, panel 1920x720, hud 800x480 or 480x240: no widget, popup or
     * guide): the widget and the popups go in the middle of the 'map' target (the cluster's central area under the
     * gauges), the shift-light strip at its top while the widget is off, and the HUD's 352x203 picture is scaled up to
     * the HUD's size. Told from the targets the service names after each connect.
     */
    let id7 = false, W7 = WIDGET, WIDE7 = WIDE, GUIDE7 = null;
    const inMap = (g, top) => { const m = sizes.map || { w: 1088, h: 480 }; const w = Math.min(g.w, m.w), h = Math.min(g.h, m.h); return { x: Math.round((m.w - w) / 2), y: top ? 0 : Math.round((m.h - h) / 2), w, h }; };
    // the cluster's layout: sport (M) or normal, from the setting, or (auto) from the driving mode the car reports
    const SPORT = /^(sport|boost)/i;
    const sportLayout = (s) => { const L = settings.get('clusterLayout') || 'auto'; if (L !== 'auto') return L === 'sport'; const m = s && s.driveName; return !!(m && SPORT.test(m)); };
    let lastS = null;
    const geo = () => { const z = lastS && lastS.compactWidget ? 'compact' : settings.get('clusterSize'); return z === 'panorama' ? (id7 ? WIDE7 : panoramaFor(lastS)) : z === 'big' ? (id7 ? WIDE7 : sportLayout(lastS) ? BIG_M : BIG_N) : z === 'wide' ? (id7 ? WIDE7 : WIDE) : (id7 ? W7 : WIDGET); };
    // (the QM cluster theme on iDrive 7, qm_theme7.js: on the panel, over the middle column)
    let themeOn = false, known8 = !!(ctx.ui && ctx.ui.id8 === true);
    const popT = () => (themeOn ? 'panel' : id7 ? 'map' : 'popup');
    const popG = () => (themeOn ? TH.LAYOUT.pop : id7 ? W7 : WIDGET);
    /** The HUD's canvas and where it goes: 352x203 drawn, scaled up to fit (centred) on a bigger HUD (iDrive 7). */
    const hudGeo = () => {
        const sz = sizes.hud || HUD_DEFAULT;
        if (sz.w <= 400 && sz.h <= 240 && !id7) return { cw: Math.max(HUD_ROW, sz.w - sz.w % HUD_ROW), ch: sz.h, place: null };
        const k = Math.min(sz.w / HUD_DEFAULT.w, sz.h / HUD_DEFAULT.h), w = Math.round(HUD_DEFAULT.w * k), h = Math.round(HUD_DEFAULT.h * k);
        return { cw: HUD_DEFAULT.w, ch: HUD_DEFAULT.h, place: { x: Math.round((sz.w - w) / 2), y: Math.round((sz.h - h) / 2), w, h } };
    };
    /*
     * Where the widget goes (setting clusterMode): 'always' draws it on the cluster's popup target, which asks the
     * cluster to show it by itself (focus) on a black middle, so it comes back by itself after a drive mode / layout
     * change; 'menu' on the widget target, shown once picked in the cluster's widget menu (the cluster forgets the
     * pick on a layout change). Warnings and the pull report still pop up over it.
     */
    // (Cluster background, a test: the QM cluster backgrounds tool, tools/qm-cluster-bg, adds widget targets with the
    // cluster's own artwork blacked out behind them; used when the cluster-render service names them)
    const wTarget = () => {
        if (id7) return 'map';
        const bg = settings.get('clusterBg') || 'default', t = 'hzified' + bg;
        if (bg !== 'default' && sizes[t]) return t;
        return settings.get('clusterMode') === 'always' ? 'popup' : 'widget';
    };
    let targetNow = wTarget();
    let geoNow = geo();
    const trace = [];
    let widgetAt = 0;
    const widgetFields = new Set(), hudFields = new Set(), panelFields = new Set();
    function paintWidget(cv,s,fx) {
        widgetFields.clear();
        if(s.compactWidget)return Slots.compact(cv,s.compactWidget,false,widgetFields);
        drawWidget(cv, Object.assign({},s,{widgetFields}), fx);
    }
    const layerState = {}, targetState = {}, faults = {};
    const REDO_MS = 8000;
    // Protocol 1 creates the image before its first pixels arrive. The client
    // can still have those bytes queued behind socket backpressure. Allow a
    // single bounded wait for a fresh ID8 widget or HUD, never for lost output.
    const FIRST_PIXELS_MS = 3000;
    const waitingPixels = o => !!(o.layer && layerState[o.layer] && layerState[o.layer].state==='stalled');
    function expireFirstPixels() {
        for (const part of [out.widget,out.hud]) {
            if (!waitingPixels(part) || mono()<part.pixelsUntil) continue;
            failedTarget(part===out.hud?'hud':targetNow,'layer stalled');
            observe();
        }
    }
    // A parked offer can wait indefinitely for selection. The service owns
    // arbitration. Never force reacquisition by recycling an accepted layer.
    function paused(o) {
        const st=layerState[o.layer];
        return !!(st && (st.state==='suspended'||st.state==='hidden'));
    }
    function failedTarget(name, reason) {
        faults[name]=reason;
        if (recovery[name]) { recovery[name].retryAt=0; recovery[name].healthy=0; }
        // Retry only a local widget / HUD / strip transfer fault. Refusals,
        // disputed ownership and experimental panels require explicit action.
        if (name!=='panel' && (reason==='layer stalled' || reason==='upload rejected' || reason==='update rejected')) {
            const entry=recovery[name] || (recovery[name]={attempts:0});
            if (entry.attempts<2) entry.retryAt=mono()+15000;
        }
        reject(reason);
        withdraw(name);
    }
    function withdraw(name) {
        if (name==='panel') releasePanel();
        if (name==='hud') { drop(out.hud); drop(out.xHud); claim.hold(false); }
        if (name==='guide' || (id7 && name==='map')) drop(out.guide);
        if (name===targetNow) { drop(out.widget); drop(out.glow); drop(out.flash); }
        if (name===popT()) { drop(out.popup); out.popup.report=null; drop(out.xPop); }
    }
    function withdrawAll() {
        releasePanel();
        Object.keys(out).forEach(k=>{ if(out[k] && out[k].layer) drop(out[k]); });
        claim.hold(false);
    }
    /** The trace has something to show moving (boost changed in the last 12 s): else no redraws for it. */
    const traceMoves = () => { let lo = Infinity, hi = -Infinity; trace.forEach((q) => { if (q[1] < lo) lo = q[1]; if (q[1] > hi) hi = q[1]; }); return hi - lo > 0.3; };      // when the widget layer was made (the overlays wait a little after it)      // boost over the last seconds, for the wide widget's trace
    // boost effects: blow-off flash after a quick drop from high boost
    const fxs = { peakAt: 0, peak: 0, psstUntil: 0, last: null };
    // popups: the start badge once per head-unit start (a marker on tmpfs), warnings each with its own pause
    const PAUSE = { overboost: 20000, oil: 60000, coolant: 60000, warmup: 45000 };
    const lastPop = {};
    let splashUntil = 0, lastReport = null, welcomed = false, connectedAt = 0, nextReportConnect = 0, nextReportAttempt = 0;
    const REPORT_MAX_AGE = 30000;
    function pendingReport(s, w, now) {
        const r = s && s.report;
        if (!w.pull || !s || s.stopped || (ctx.panic && ctx.panic.on) || !r || r.id == null || r.id === lastReport) return null;
        const end = isNum(r.endedAt) ? r.endedAt : isNum(r.at) && isNum(r.secs) ? r.at + r.secs * 1000 : NaN;
        return isNum(end) && now >= end - 250 && now - end <= REPORT_MAX_AGE ? r : null;
    }
    let generation = 'unknown', core = CD.core({}), panelFault = '', requested = '', pendingSince = 0;
    const stats = {targetEvents:0, targetAcks:0, layerEvents:0, layerAcks:0, refusals:0,
        rejection:'none', lastFrame:0, lastOutput:'none', retries:0, reconnects:0, disconnects:0,
        allocations:0, releases:0, lastDrawMs:0, lastHudMs:0};
    // There is no authoritative ignition transition in this client.
    // Keep the native loss guard latched for the lifetime of this instance.
    let linkHold='';
    let retryAfter=0, ended=false, linkError=false, linkDeadline=0, degraded=false;
    let otherHud=false, peerCheck=0;
    const recovery=Object.create(null);
    // A missing hello or a drawing exception gets a finite retry window.
    // Keep a live connection's ownership and refusal evidence during backoff.
    const backoff=[5000,15000,30000];
    // A good half-minute resets the short backoff only. Count actual
    // attempts on the monotonic clock across reconnects and pauses.
    const frameRetries=[], layerRetries=Object.create(null);
    function roomForRetry(attempts, now) {
        while (attempts.length && now-attempts[0]>=3600000) attempts.shift();
        return attempts.length<6;
    }
    let resumeAt=0, failures=0, manual=0, healthySince=0;
    function pauseFrames() {
        if (degraded || linkHold || ended) return;
        degraded=true; healthySince=0;
        cancelOverlay();
        const now=mono();
        resumeAt=failures<backoff.length && roomForRetry(frameRetries,now) ? now+backoff[failures++] : 0;
        if (connected) { withdrawAll(); observe(); }
        else disconnect();
    }
    function trackOutput() {
        const now=mono();
        const active=name=>!subscriptionPending(name) && (
            (name==='panel' && observed.panel) || (name==='hud' && observed.hud) ||
            (name===targetNow && observed.widget) || (name===(id7?'map':'guide') && observed.guide));
        // Only sustained target AND layer acknowledgement earns fresh retries.
        for (const name of Object.keys(recovery)) {
            const entry=recovery[name];
            if (!active(name)) entry.healthy=0;
            else if (!entry.healthy) entry.healthy=now;
            else if (now-entry.healthy>=30000) delete recovery[name];
        }
        if (degraded || !connected || !['panel','hud',targetNow,id7?'map':'guide'].some(active)) healthySince=0;
        else if (!healthySince) healthySince=now;
        else if (now-healthySince>=30000) { failures=manual=0; }
    }
    function checkPeer() {
        // Read the existing cooperative claim, never another app's settings.
        if (typeof HudClaim.others!=='function' || mono()<peerCheck) return;
        peerCheck=mono()+2000;
        try {otherHud=HudClaim.others(appId).length>0;} catch (_) {otherHud=true;}
    }
    function recoverLayers(w,s,nowMs) {
        for (const name of Object.keys(recovery)) {
            const entry=recovery[name];
            if (!faults[name] || !entry.retryAt || entry.retryAt>mono() || CD.block(targetState[name])) continue;
            // A menu widget is a separate target. Preserve the popup retry
            // until it can serve a widget, alert, startup or pull report.
            if (name==='popup' && !(w.widget && wTarget()===name) && !w.popups &&
                !(w.start && !welcomed) && !xmasAt && !pendingReport(s,w,nowMs)) continue;
            if (name==='hud' && otherHud) continue;
            const attempts=layerRetries[name] || (layerRetries[name]=[]);
            const now=mono();
            if (!roomForRetry(attempts,now)) {
                entry.hold=true; entry.retryAt=0;
                continue; // leave only the affected output withdrawn until manual retry
            }
            attempts.push(now);
            entry.attempts++; entry.retryAt=0; delete faults[name];
            stats.layerRetries=(stats.layerRetries||0)+1; stats.lastRecovery=Date.now();
            debugEvent('layerRetry');
        }
    }
    const held = () => !!(settings.get('hezifiedActive')===false || (ctx.panic && ctx.panic.on) || (src.stopped && src.stopped()));
    function allocate(method, opts) {
        const ref=cr[method](opts);
        if (!Number.isSafeInteger(ref) || ref<=0) {
            if (opts.target==='panel') panelFault='layer rejected';
            failedTarget(opts.target,'layer rejected');
            throw new Error('Layer rejected');
        }
        stats.allocations++;
        return ref;
    }
    function release(ref) {
        delete layerState[ref];
        try { cr.drop(ref); } catch (e) { /* socket already closed */ }
        stats.releases++;
    }
    function validSize(name) {
        const sz=sizes[name];
        if (!sz || !sz.w || !sz.h) return false;
        if (name==='panel') return sz.w===TH.LAYOUT.W && sz.h===TH.LAYOUT.H;
        if (name==='hud') return sz.w>=352 && sz.h>=203 && sz.w<=800 && sz.h<=480;
        if (name==='guide') return sz.w===GUIDE_DEFAULT.w && sz.h===GUIDE_DEFAULT.h;
        if (name==='map') return sz.w>=WIDGET.w && sz.h>=WIDGET.h && sz.w<=1920 && sz.h<=720;
        return sz.w>=WIDGET.w && sz.h>=WIDGET.h && sz.w<=2240 && sz.h<=896;
    }
    function restriction(name) {
        if (generation==='conflict') return 'generation conflict';
        if (generation==='unknown') return 'awaiting target state';
        if (!validSize(name)) return 'invalid dimensions';
        if (name==='hud' && otherHud) return 'competing owner';
        if (recovery[name] && recovery[name].hold) return 'layer stalled';
        if (faults[name]) return faults[name];
        const denied=CD.block(targetState[name]);
        if (denied) return denied;
        // Respect the shared ID8 category even when automatic mode or an
        // alert requests popup. Never switch targets to evade priority.
        if (!id7 && (name==='popup'||name==='widget'||/^hzified/.test(name))) {
            for (const n of Object.keys(sizes)) {
                if (n===name || !(n==='popup'||n==='widget'||/^hzified/.test(n))) continue;
                const why=CD.block(targetState[n]);
                if (why && why!=='unavailable') return why;
            }
        }
        if (name==='map' && id7 && sizes.panel) {
            const why=CD.block(targetState.panel);
            if (why && why!=='unavailable') return why;
        }
        return '';
    }
    function reject(reason) { stats.rejection = reason; }
    function availableTarget(name) {
        return !!(connected && sizes[name] && !restriction(name));
    }
    function panelBlock(w, checkCore) {
        if (!w.theme) return 'off';
        if (!connected) return 'disconnected';
        if (generation === 'conflict') return 'generation conflict';
        if (!id7) return 'not ID7';
        if (!sizes.panel) return 'panel absent';
        if (sizes.panel.w !== TH.LAYOUT.W || sizes.panel.h !== TH.LAYOUT.H) return 'invalid dimensions';
        const block = CD.block(targetState.panel);
        if (block) return block;
        if (CD.designs.indexOf(settings.get('clusterTheme7')) < 0) return 'unknown design';
        if (panelFault || faults.panel) return panelFault || faults.panel;
        if (checkCore && !(core.speed && core.rpm && core.gear)) return 'missing core';
        return '';
    }
    function layerSummary() {
        const ids = [];
        let ready = true;
        TH_PARTS.forEach(k => {
            const o = th[k];
            if (o.layer) { ids.push(o.layer); if (o.first) ready = false; }
        });
        EFFECTS.forEach(k => { if (th[k]) ids.push(th[k].ref); });
        const expected = {hezified:3, modern:14, dials:9, race:6}[th.style] || 0;
        const shown = ids.filter(ref => layerState[ref] && layerState[ref].state === 'shown').length;
        const complete = ready && expected > 0 && ids.length === expected;
        return {ids,expected,shown,complete,active:complete && expected === shown && targetShown('panel')};
    }
    function targetShown(name) {
        const t = targetState[name];
        return availableTarget(name) && t.state === 'shown' && t.owner === 'renderer';
    }
    // Keep this observation separate from layer lifetime, watchdogs and HUD claims.
    function subscriptionPending(name) {
        const t=targetState[name];
        return !!(t && t.state==='shown' && t.owner==='renderer' && t.rendering==='checking');
    }
    // A connected socket may stop accepting pixels. Observe only: do not
    // change pacing, arbitration, retries or the pinned client's write path.
    let blockedSince=null, watchedSocket=null;
    function observePressure() {
        if (!cr.blocked) { blockedSince=null; return; }
        if (blockedSince===null) blockedSince=mono();
        const sock=cr.sock;
        if (sock && sock!==watchedSocket && typeof sock.on==='function') {
            watchedSocket=sock;
            // A drain followed by immediate re-blocking between ticks is progress.
            sock.on('drain',()=>{ if (watchedSocket===sock) blockedSince=null; });
        }
    }
    const stalled=()=>connected && cr && cr.blocked && blockedSince!==null && mono()-blockedSince>=15000;
    function phaseOf(name,part,gate,panel) {
        if (held() || ended) return 'stopped';
        if (!name || name==='none') return 'off';
        if (linkHold) return linkHold;
        if (!ClusterRender) return 'missing';
        if (degraded) return resumeAt?'recovery':'failed';
        if (linkError && !connected) return 'failed';
        if (!connected) return observed.lostLink?'recovery':'connecting';
        if (generation==='conflict') return 'conflict';
        if (!Object.keys(sizes).length || generation==='unknown') return 'discovering';
        if (!sizes[name]) return 'unsupported';
        const denied=gate || restriction(name);
        if (denied) return CD.classify(denied);
        if (stalled()) return 'stalled';
        if (panel) {
            if (panel.active) return subscriptionPending(name)?'waiting':'shown';
            if (panel.ids.some(ref=>layerState[ref] && layerState[ref].state==='suspended')) return 'suspended';
            return panel.complete?'submitted':panel.ids.length?'registered':'available';
        }
        if (part===out.widget) {
            const g=geo(), sz=sizes[name];
            if (g.x+g.w>sz.w || g.y+g.h>sz.h) return 'invalid';
        }
        if (!part || !part.layer) return 'available';
        if (paused(part) || part.hid) return 'suspended';
        if (shown(part,name)) return subscriptionPending(name)?'waiting':'shown';
        if (waitingPixels(part)) return 'waiting';
        if (part.first) return 'registered';
        const t=targetState[name];
        if (name==='widget' && (t.state==='idle'||t.state==='parked')) return 'menu';
        return t.state==='waiting' ? 'waiting' : 'submitted';
    }
    function diagnostics() {
        const w = want(), panel = layerSummary(), targets = {};
        if (connected) Object.keys(sizes).forEach(n => { targets[n] = Object.assign({state:'missing'},sizes[n],targetState[n]); });
        const wantsPanel=w.theme && !known8;
        const requestedTarget=wantsPanel?'panel':w.widget?wTarget():w.guide!=='off'?(id7?'map':'guide'):
            w.hud!=='off'?'hud':out.popup.layer?popT():'none';
        const mode=wantsPanel?'panel':!w.widget?'off':id7?'map':requestedTarget==='widget'?'menu':
            requestedTarget==='popup'?'popup':'custom';
        const output = !connected ? 'none' : th.on ? 'panel' : out.widget.layer ? targetNow :
            out.guide.layer ? (id7 ? 'map' : 'guide') : out.hud.layer ? 'hud' : 'none';
        const gate = panelBlock(w,true);
        const reason = gate || (!panel.complete ? 'awaiting layers' : !targetShown('panel') || subscriptionPending('panel') ? 'awaiting target shown' :
            !panel.active ? 'awaiting layer shown' : 'acknowledged');
        const one = output==='hud'?out.hud:output==='guide'||(output==='map'&&!out.widget.layer)?out.guide:out.widget;
        const main = output === 'panel', other = output !== 'none' && !main;
        const req=w.widget?out.widget:w.guide!=='off'?out.guide:w.hud!=='off'?out.hud:out.popup;
        const phase=phaseOf(requestedTarget,req,wantsPanel?gate:'',wantsPanel?panel:null);
        const candidate=wTarget(), zone=sizes[candidate];
        const fits=g=>!!(connected && validSize(candidate) && g.x+g.w<=zone.w && g.y+g.h<=zone.h &&
            g.w>=WIDGET.w && g.h>=WIDGET.h);
        const widgetSizes={compact:fits(id7?W7:WIDGET),wide:fits(id7?WIDE7:WIDE),
            big:!id7 && fits(BIG_N) && fits(BIG_M),panorama:!id7 && fits(PANORAMA)};
        const hudPhase=w.hud==='off'?'off':phaseOf('hud',out.hud);
        return CD.clean(Object.assign({},stats,{connected,widgetSizes,client:!!ClusterRender,requestedTarget,phase,hudPhase,mode,held:held(),backend:connected && cr.backend,generation,targets,output,
            design:settings.get('clusterTheme7'),widget:settings.get('clusterDesign'),core,
            panelAvailable:availableTarget('panel'),panelEligible:!gate,reason,
            created:main?panel.ids.length:other?1:0,expected:main?panel.expected:other?1:0,
            shown:stalled()?0:main?panel.shown:other && shown(one,output)?1:0,targetShown:!stalled() && targetShown(output)}));
    }
    const popupAvailable = () => {
        const name=popT(), sz=sizes[name], g=popG();
        return availableTarget(name) && g.x+g.w<=sz.w && g.y+g.h<=sz.h;
    };
    // Observe renderer acknowledgements only. Never copy target names, holders,
    // service messages, settings or the display's telemetry into the debug history.
    const observed = { panel:false, widget:false, hud:false, lostHud:false, lostLink:false,
        missing:false, dimensions:false, display:'dashboard' };
    function debugEvent(code, error) {
        try {
            if (!ctx.debug) return;
            if (code === 'rendererError' && error instanceof Error) ctx.debug.event(code, error);
            else ctx.debug.event(code);
        } catch (ignored) { /* optional observer */ }
    }
    function shown(part, name) {
        const layer = layerState[part.layer];
        return !!(part.layer && !part.hid && !part.first && targetShown(name) && layer && layer.state === 'shown');
    }
    function transition(key, active, acquired, released) {
        if (observed[key] === active) return;
        observed[key] = active;
        if (active) { stats.lastAck = Date.now(); stats.lastAckOutput = key==='widget'?targetNow:key; }
        debugEvent(active ? acquired : released);
    }
    function observe() {
        try {
            transition('panel', th.on && layerSummary().active, 'panelAcquired', 'panelReleased');
            transition('widget', shown(out.widget, targetNow), 'widgetAcquired', 'widgetReleased');
            transition('hud', shown(out.hud, 'hud'), 'hudAcquired', 'hudReleased');
            const guideShown=shown(out.guide,id7?'map':'guide');
            if (guideShown && !observed.guide) { stats.lastAck=Date.now(); stats.lastAckOutput=id7?'map':'guide'; }
            observed.guide=guideShown;
            trackOutput();
            if (observed.lostHud && observed.hud && targetState.hud && targetState.hud.state === 'shown') {
                observed.lostHud = false;
                debugEvent('hudRestored');
            }
            const surface = !connected ? 'dashboard' : observed.panel ? 'panel' :
                observed.widget && geoNow ? (geoNow.w >= PANORAMA.w ? 'panorama' : geoNow.w >= BIG_M.w ? 'large' :
                    geoNow.w >= WIDE.w ? 'wide' : 'compact') : observed.hud ? 'hud' : 'dashboard';
            if (surface !== observed.display) { observed.display = surface; if (ctx.debug) ctx.debug.display(surface); }
        } catch (ignored) { /* observer failures must not affect renderer ownership */ }
    }
    const safe = (what, fn) => (...a) => {
        try { return fn(...a); }
        catch (e) {
            if (what==='frame' || what==='egg') { reject('render failure'); pauseFrames(); }
            debugEvent('rendererError', e); log.warn('cluster: ' + what + ' failed');
        }
    };
    const want = () => ({
        widget: settings.get('clusterWidget') === 'on',
        hud: settings.get('hud') || 'off',
        theme: (settings.get('clusterTheme7') || 'car') !== 'car',       // (iDrive 7 only: the whole cluster in QM's design)
        popups: settings.get('popups') !== false,
        pull: settings.get('pullCoach') !== false && settings.get('pullPopup') !== false,
        start: settings.get('popupStart') !== false,
        // with the cluster widget on, the strip shows only the shift lights: the full plate runs into the widget's top
        guide: (settings.get('clusterGuide') === 'full' && settings.get('clusterWidget') === 'on') ? 'shift' : (settings.get('clusterGuide') || 'off'),
    });

    function clearLink() {
        Object.keys(faults).forEach(name=>delete faults[name]);
        Object.keys(targetState).forEach(name => delete targetState[name]);
        Object.keys(layerState).forEach(ref => delete layerState[ref]);
        panelRate=panelBytes=nextPanel=0;
        sizes = {}; core = CD.core({}); themeOn = false; generation = 'unknown';
        panelFault = ''; requested = ''; pendingSince = 0;
        blockedSince=null; watchedSocket=null;
    }
    function connect() {
        if (!ClusterRender && !observed.missing) { observed.missing = true; debugEvent('unavailable'); log.warn('cluster: no cluster-render client'); }
        if (cr || !ClusterRender || degraded || linkHold) return;
        linkDeadline=mono()+45000;
        debugEvent('connect');
        cr = new ClusterRender(appId);
        cr.on('quarantine', safe('quarantine', () => {
            linkHold='quarantine';
            disconnect();
            log.warn('cluster: renderer protection active');
        }));
        cr.on('incompatible', safe('incompatible', () => {
            linkHold='incompatible';
            disconnect();
            log.warn('cluster: unsupported renderer protocol');
        }));
        cr.on('ready', safe('ready', () => {
            withdrawAll();
            if (observed.lostLink) { stats.reconnects++; stats.lastRecovery=Date.now(); }
            clearLink(); linkDeadline=0; linkError=false; connected=true; sizes=CD.parse(cr.targets); if (!connectedAt) connectedAt = Date.now();
            debugEvent(observed.lostLink ? 'recovery' : 'connected');
            observed.lostLink = false;
            const was7 = id7;
            generation = CD.generation(cr.backend,sizes,ctx.ui);
            id7 = generation === 'ID7'; known8 = generation === 'ID8';
            if (id7) { W7 = inMap(WIDGET); WIDE7 = inMap(WIDE); GUIDE7 = inMap(GUIDE_DEFAULT, true); }
            if (id7 !== was7) { geoNow = null; targetNow = null; out.widget.cur = null; out.hud.cur = null; out.guide.cur = null; log.info('cluster: ' + (id7 ? 'iDrive 7 targets: widget and popups in the map area' : 'iDrive 8 targets')); }
            log.info('cluster: connected, generation ' + generation);
            out.widget.layer = 0; out.hud.layer = 0; out.guide.layer = 0; out.guide.first = true; out.glow.layer = 0; out.flash.layer = 0; out.popup.layer = 0; out.popup.report = null; out.widget.first = out.hud.first = true;
        }));
        // Protocol 1 fps_cap is for videos. These are image layers. Keep
        // their normal tick and respect the shared upload governor instead.
        cr.on('budget', safe('budget', (kb,max,reason) => {
            if (!connected) return;
            if (kb===0 && max===0 && reason==='no limit') {
                panelRate=nextPanel=0;
            } else if (Number.isSafeInteger(kb) && kb>0 && Number.isSafeInteger(max) && kb<=max) {
                if (kb*1024>panelRate) nextPanel=0;
                panelRate=kb*1024;
            }
        }));
        cr.on('disconnected', safe('disconnected', () => {
            if (connected) {
                observed.lostLink = true; stats.disconnects++; linkDeadline=mono()+45000;
                if (observed.hud) observed.lostHud = true;
                debugEvent('disconnect');
            }
            // Native client retains its own layer registry and replays it on reconnect.
            // Forget all our references before reconnect, including acknowledged alerts,
            // so a report cannot be replayed or leave an orphaned overlay.
            withdrawAll();
            clearLink();
            connected = false; out.widget.layer = 0; out.hud.layer = 0; out.guide.layer = 0; out.guide.first = true; out.glow.layer = 0; out.flash.layer = 0; out.popup.layer = 0; out.popup.report = null; observe(); log.warn('cluster: cluster-render went away, reconnecting'); }));
        cr.on('target', safe('target', (name, state, holder, reason, guideDisabled, disabled, rendering) => {
            if (!connected || !Object.prototype.hasOwnProperty.call(sizes,name)) return;
            const t = CD.target(state,holder,disabled || (name === 'guide' && guideDisabled),reason,rendering || cr.targetRendering);
            stats.targetEvents++;
            if (t.state === 'shown' && t.owner === 'renderer' && !t.disabled) stats.targetAcks++;
            const denied = CD.block(t);
            if (denied) {
                reject(denied);
                if (name === 'panel' && denied === 'renderer refused') panelFault = denied;
            }
            const l = 'target ' + name + ' ' + t.state + ' ' + t.owner;
            if (l !== lastStatus) { lastStatus = l; log.info('cluster: ' + l); }
            // a target shown again (after the car took it for navigation, a call, a layout change ...): send the whole
            // picture again, the frames sent meanwhile may not have reached it
            const o = name === 'hud' ? out.hud : name === 'guide' ? out.guide : name === targetNow ? out.widget : null;
            if (id7 && name === 'map' && state === 'shown') { out.guide.first = true; out.guide.key = ''; }
            const was = targetState[name];
            if (name === 'hud' && observed.hud && (state !== 'shown' || denied)) {
                observed.lostHud = true;
            }
            t.since = was && was.state === state ? was.since : Date.now();
            targetState[name] = t;
            if (denied) {
                withdraw(name);
                if (name==='panel' && id7 && denied!=='unavailable') withdraw('map');
                if (!id7 && denied!=='unavailable' && (name==='popup'||name==='widget'||/^hzified/.test(name))) {
                    withdraw('popup'); withdraw(targetNow);
                }
            }
            // A fresh full frame on restoration, never a new ownership bid.
            if (o && state==='shown' && (!was || was.state!=='shown' || was.owner!==t.owner)) {
                o.first=true; o.key='';
            }
            observe();
        }));
        // each layer's state (shown, waiting, suspended, stalled, hidden, error), for the watchdog in the frame tick
        cr.on('layer', safe('layer', (ref, state, reason) => {
            if (!connected || !Number.isSafeInteger(ref) || ref <= 0 || !owned(ref)) return;
            stats.layerEvents++;
            if (state === 'shown') stats.layerAcks++;
            if (!/^(shown|waiting|suspended|stalled|hidden|error)$/.test(state)) state = 'error';
            const was = layerState[ref];
            const part=[out.hud,out.widget,out.guide].find(o=>o.layer===ref);
            if (state==='stalled' && part && !part.first && (!was || was.state==='stalled') &&
                    mono()<part.pixelsUntil) {
                if (!was) {
                    stats.initialStalls=(stats.initialStalls||0)+1;
                    layerState[ref]={state, since:Date.now()};
                    observe();
                }
                return; // no resend, no claim, no extended deadline on repeats
            }
            if (state === 'error' || state === 'suspended' || state === 'stalled') {
                const why = state === 'error' ? 'layer rejected' : state === 'suspended' ? 'layer suspended' : 'layer stalled';
                reject(why);
                if (panelOwns(ref) && state !== 'suspended') { panelFault = why; releasePanel(); observe(); return; }
            }
            if (part) {
                const name=part===out.hud?'hud':part===out.widget?targetNow:(id7?'map':'guide');
                if (state==='error'||state==='stalled') {
                    failedTarget(name,state==='error'?'layer rejected':'layer stalled'); observe(); return;
                }
                if (state==='shown' && was && (was.state==='suspended'||was.state==='hidden')) {
                    part.first=true; part.key='';
                }
                if (part===out.hud && state!=='shown') {
                    if (observed.hud) observed.lostHud=true;
                    claim.hold(false);
                }
            }
            if (ref === out.popup.layer && state === 'shown' && out.popup.report) {
                lastReport = out.popup.report.id;
                out.popup.report = null;
            }
            if (!was || was.state !== state) {
                if (state === 'error' || state === 'stalled') debugEvent('rendererError');
                layerState[ref] = { state, since: Date.now() };
                observe();
                log.info('cluster: layer ' + state); }
        }));
        cr.on('refused', safe('refused', (op, ref, reason) => {
            stats.refusals++; reject('renderer refused');
            if (ref && panelOwns(ref)) { panelFault = 'renderer refused'; releasePanel(); observe(); }
            if (ref && ref===out.widget.layer) failedTarget(targetNow,'renderer refused');
            if (ref && ref===out.hud.layer) failedTarget('hud','renderer refused');
            if (ref && ref===out.guide.layer) failedTarget(id7?'map':'guide','renderer refused');
            if (ref === out.popup.layer && out.popup.report) { drop(out.popup); out.popup.report = null; }
            debugEvent('rendererError');
            log.warn('cluster: renderer refused request');
        }));
        cr.on('error', safe('error', (e) => { linkError=true; debugEvent('rendererError', e); log.warn('cluster: renderer error'); }));
        cr.connect();
    }
    function disconnect() {
        cancelOverlay();
        if (!cr) return;
        withdrawAll();
        try { cr.removeAllListeners(); cr.close(); } catch (e) { /* closing */ }
        Hold.reset('cluster.');
        clearLink();
        cr = null; connected = false; out.widget.layer = 0; out.hud.layer = 0; out.guide.layer = 0; out.guide.first = true; out.glow.layer = 0; out.flash.layer = 0; out.popup.layer = 0; out.popup.report = null;
        claim.hold(false);
        observed.lostLink = observed.lostHud = observed.dimensions = false;
        observe();
        debugEvent('clusterClosed');
        log.info('cluster: off');
    }

    /*
     * A popup on the cluster (the welcome, a pull report, a warning, the Christmas egg) sits over the widget's place:
     * the widget and its glow are hidden meanwhile (opacity 0, kept, so they come back at once), not drawn through it.
     */
    // A pending or unsupported welcome must never leave opacity at zero.
    const covered = () => !!(out.popup.layer || out.xPop.layer);
    function cover() {
        const o = out.widget, c = covered();
        if (!cr) return;
        try {
            if (o.layer && o.hid !== c) {
                cr.set(o.layer, { opacity: c ? 0 : 1 });
                o.hid = c;
            }
            if (c) [out.glow, out.flash].forEach(g => {
                if (g && g.layer && g.op !== 0) { cr.set(g.layer, { opacity: 0 }); g.op = 0; }
            });
        } catch (e) {
            // Cached opacity is unreliable after a failed transition. Drop the
            // whole group and use the bounded, ownership-aware retry path.
            debugEvent('rendererError', e);
            failedTarget(targetNow,'update rejected');
        }
    }
    function drop(o) { if (o.layer && cr) { release(o.layer); } o.layer = 0; o.first = true; o.key = ''; o.op = -1; o.sent = false; }
    /** A layer drawn once (glow, flash) whose opacity follows op (0..1); dropped when not wanted. */
    /*
     * The glow and the flash: made only once first needed, and not in the widget's first seconds, at a fraction of the
     * widget's size (the cluster scales them up): uploading three full-size pictures at once is more than the
     * cluster link takes (the wide widget's three made it go black). k: the fraction.
     */
    function overlay(o, z, draw, op, k) {
        if (!o.layer) {
            if (!(op > 0) || Date.now() - widgetAt < 3000) return;
            const G0 = geoNow, iw = Math.round(G0.w * k), ih = Math.round(G0.h * k), cv = new Canvas(iw, ih); draw(cv, k);
            o.layer = allocate('image',{ target: targetNow, klass: 'overlay', z, x: G0.x, y: G0.y, w: G0.w, h: G0.h, iw, ih, fps: 1, opacity: 0, sampling: 'bilinear' });
            o.sent = cr.pixels(o.layer, null, asBuffer(cv.d)); o.op = 0;
        }
        const v = covered() ? 0 : Math.round(clamp(op, 0, 1) * 20) / 20;      // (hidden under a popup)
        if (v !== o.op) { cr.set(o.layer, { opacity: v }); o.op = v; }
    }

    function push(o, target, draw, key, bands, place, klass, z) {
        if (paused(o) || !availableTarget(target)) return;
        if (!o.layer) {
            if (o === out.hud) debugEvent('hudInit');
            if (o === out.widget) widgetAt = Date.now();
            const sz = place || { x: 0, y: 0, w: o.cur.w, h: o.cur.h };
            o.layer = allocate('image',{ target, klass: klass || 'overlay', z: z || 0, x: sz.x, y: sz.y, w: sz.w, h: sz.h, iw: o.cur.w, ih: o.cur.h, fps: 10, sampling: 'bilinear', opacity: o === out.widget && covered() ? 0 : 1 });
            o.pixelsUntil=known8 && (target==='widget' || target==='hud') ? mono()+FIRST_PIXELS_MS : 0;
            o.failedUploads=0;
            if (o === out.widget) o.hid = covered();
            o.first = true; o.key = '';
        }
        const holdScope = o === out.hud ? 'cluster.hud.' : o === out.widget ? (o.holdPrefix || 'cluster.widget.') :
            o === out.guide ? 'cluster.guide.' : target === 'panel' ? o.holdPrefix : null;
        if (!o.first && key === o.key && !(holdScope && Hold.pending(holdScope))) return;
        o.key = key;
        draw(o.cur);
        // Only advance the delta base after the client accepted the upload.
        let queued = false;
        const splitPanel=target==='panel' && th.style==='hezified';
        if (o.first) {
            queued = cr.pixels(o.layer, null, asBuffer(o.cur.d));
            if (splitPanel && queued) panelBytes+=o.cur.d.byteLength+19;
        }
        else {
            const rs = splitPanel ? panelBoxes(o.cur.d,o.prev.d,o.cur.w,bands) :
                changedBoxes(o.cur.d, o.prev.d, o.cur.w, o.cur.h, bands);
            if (!rs.length) return;
            const pixels=packRects(o.cur.d, o.cur.w, rs);
            queued = cr.pixels(o.layer, rs, pixels);
            if (splitPanel && queued) panelBytes+=pixels.length+19+rs.length*8;
        }
        if (!o.layer) return; // a synchronous refusal can withdraw the layer
        if (!queued) {
            if (target!=='panel' && ++o.failedUploads>=3) failedTarget(target,'upload rejected');
            reject('upload rejected'); o.first = true; o.key = '';
            if (target === 'panel') panelFault = 'upload rejected';
            return;
        }
        o.first = false; o.failedUploads=0;
        if (target === 'panel') th.queued = true;
        if (o === out.widget || o===out.hud || o===out.guide) { stats.lastFrame = Date.now(); stats.lastOutput = target; }
        const t = o.prev; o.prev = o.cur; o.cur = t;
    }

    /* ---- the QM cluster theme on iDrive 7 (qm_theme7.js): the panel's layers, made once, then only what changed */
    const TH_PARTS = ['bg', 'faceL', 'faceR', 'speed', 'gear', 'centre', 'bottom', 'face', 'brand', 'leds', 'revs', 'boost', 'lambda', 'left', 'right'];
    const th = { on: false, faceKey: '', style: '', nL: null, nR: null, arc: null, arcB: null, arcT: null };
    TH_PARTS.forEach((k) => { th[k] = { layer: 0, cur: null, prev: null, first: true, key: '' }; });
    const EFFECTS = ['nL', 'nR', 'arc', 'arcB', 'arcT'];
    const panelOwns = ref => !!ref && (TH_PARTS.some(k => th[k].layer === ref) ||
        EFFECTS.some(k => th[k] && th[k].ref === ref));
    const owned = ref => panelOwns(ref) || Object.keys(out).some(k => out[k] && out[k].layer === ref);
    function releasePanel() {
        if (themeOn) {
            if (out.popup.layer) { drop(out.popup); out.popup.report = null; }
            if (out.xPop.layer) drop(out.xPop);
        }
        themeOn = false; themeDrop();
    }
    function themeDrop() {
        if (!th.on) return;
        Hold.reset('cluster.id7.');
        TH_PARTS.forEach((k) => { if (cr) drop(th[k]); else th[k].layer = 0; th[k].cur = null; th[k].prev = null; });
        EFFECTS.forEach((k) => { if (th[k] && cr) { release(th[k].ref); } th[k] = null; });
        th.on = false; th.faceKey = ''; th.style = ''; th.queued = false; pendingSince = 0;
        log.info('cluster: QM cluster theme off');
    }
    const canv = (o, w, h) => { if (!o.cur) { o.cur = new Canvas(w, h); o.prev = new Canvas(w, h); } };
    /** a needle: an effect layer the renderer turns; to a new angle over 110 ms (one small message) */
    function needleTo(k, c, a, now) {
        const N = TH.LAYOUT.needle;
        let n = th[k];
        if (!n) {
            const ref = allocate('effect',{ target: 'panel', klass: 'content', z: 3, x: Math.round(c[0] - N.w / 2), y: Math.round(c[1] - N.len), w: N.w, h: N.len, px: N.w / 2, py: N.len, rotate: a, fs: TH.NEEDLE_FS, blend: 'premultiplied' });
            n = th[k] = { ref, from: a, to: a, since: now, ms: 1, anim: 0 };
            cr.uniform(ref, 'u_color', [1.0, 0.17, 0.24, 1]);     // the needles in M red
            return;
        }
        if (Math.abs(a - n.to) < 0.25) return;
        const at = n.from + (n.to - n.from) * Math.min(1, (now - n.since) / n.ms);
        n.anim = cr.animate(n.ref, { property: 'rotate', anim: n.anim, keys: '0:' + at.toFixed(1) + ' 110:' + a.toFixed(1) });
        n.from = at; n.to = a; n.since = now; n.ms = 110;
    }
    /** the modern cluster (the default): the rev ring, the side arcs and their readouts, temperature tiles */
    function arcLayer(k, box, fs, val, red, fl, now) {
        if (!th[k]) {
            const ref = allocate('effect',{ target: 'panel', klass: 'content', z: 2, x: box.x, y: box.y, w: box.w, h: box.h, fs, blend: 'premultiplied' });
            th[k] = { ref, from: val, to: val, since: now, ms: 1, anim: 0, red, fl };
            cr.uniform(ref, 'u_val', [val]); cr.uniform(ref, 'u_red', [red]); cr.uniform(ref, 'u_flash', [fl]);
            return;
        }
        const A = th[k];
        if (Math.abs(val - A.to) > 0.002) {
            const at = A.from + (A.to - A.from) * Math.min(1, (now - A.since) / A.ms);
            A.anim = cr.animate(A.ref, { property: 'uniform', name: 'u_val', anim: A.anim, keys: '0:' + at.toFixed(4) + ' 100:' + val.toFixed(4) });
            A.from = at; A.to = val; A.since = now; A.ms = 100;
        }
        if (A.red !== red) { A.red = red; cr.uniform(A.ref, 'u_red', [red]); }
        if (A.fl !== fl) { A.fl = fl; cr.uniform(A.ref, 'u_flash', [fl]); }
    }
    function themeModern(s, now) {
        const M = TH.MODERN, o = { mph: s.vUnit === 'mph', red: s.red || 7000 }, fk = JSON.stringify(o);
        if (fk !== th.faceKey) { drop(th.face); th.face.cur = null; th.faceKey = fk; }
        const flash = Math.floor(now / 120) % 2 === 0, shift = isNum(s.rpm) && s.rpm >= o.red, sc = TH.scale('rpm', o);
        const one = (k, G, draw, key, bands, z) => { canv(th[k], G.w, G.h); push(th[k], 'panel', draw, key, bands || [[0, G.h]], G, 'content', z == null ? 3 : z); };
        canv(th.bg, 960, 360);
        push(th.bg, 'panel', TH.drawModernBg, 'mbg3', [[0, 360]], { x: 0, y: 0, w: TH.LAYOUT.W, h: TH.LAYOUT.H }, 'content', 0);
        one('face', M.face, (cv) => TH.drawModernFace(cv, o), fk, null, 1);
        one('brand', M.brand, TH.drawBrand, 'brand', null, 1);
        // the arcs: effect layers, their lit length a uniform moved over 100 ms (a few bytes a change)
        const max = s.boostMax || 37;
        arcLayer('arc', M.revBox, TH.REV_FS, isNum(s.rpm) ? clamp(s.rpm / 1000 / sc.max, 0, 1) : 0, sc.red / sc.max, shift && flash ? 1 : 0, now);
        arcLayer('arcB', M.boostBox, TH.BOOST_FS, isNum(s.boostActual) ? clamp(s.boostActual / max, 0, 1) : 0, 1, 0, now);
        arcLayer('arcT', M.thrBox, TH.THR_FS, isNum(s.throttle) ? clamp(s.throttle / 100, 0, 1) : 0, 1, 0, now);
        const lit = isNum(s.rpm) && s.rpm >= o.red * 0.62 ? Math.min(15, Math.ceil((s.rpm - o.red * 0.62) / (o.red * 0.38) * 15)) : 0;
        one('leds', M.leds, (cv) => TH.drawLeds(cv, s, flash), [lit, shift ? flash : ''].join('|'));
        one('gear', M.gear, (cv) => TH.drawMGear(cv, s, flash), [s.gear, shift ? flash : ''].join('|'));
        one('revs', M.revs, (cv) => TH.drawMRevs(cv, s), isNum(s.rpm) ? String(Math.round(s.rpm / 50)) : '');
        one('speed', M.speed, (cv) => TH.drawMSpeed(cv, s), [isNum(s.speed) ? Math.round(s.speed) : '', s.vUnit].join('|'));
        one('boost', M.boost, (cv) => TH.drawMBoost(cv, s), [fmt(s.boostActual, 1), fmt(s.peak, 1), s.pUnit].join('|'), [[0, 200], [200, M.boost.h]]);
        one('lambda', M.lambda, (cv) => TH.drawMLambda(cv, s), [Units.get('mixtureUnit')+Units.ratio(s.lambda,s), inputLabel(s), isNum(s.throttle) ? Math.round(s.throttle) : '', s.ghost && isNum(s.ghost.delta) ? Math.round(s.ghost.delta * 50) : ''].join('|'), [[0, 200], [200, M.lambda.h]]);
        one('left', M.left, (cv) => TH.drawSide(cv, s, 'left'), [fmt(s.oil, 0), fmt(s.coolant, 0), s.tUnit].join('|'), [[0, 220], [220, M.left.h]]);
        one('right', M.right, (cv) => TH.drawSide(cv, s, 'right'), [fmt(s.egs, 0), fmt(s.iat, 0), s.tUnit].join('|'), [[0, 220], [220, M.right.h]]);
        if (!th.face.layer) themeDrop();
    }
    /** the race dash (the default): the tacho with its needle, the data rows either side */
    function themeRace(s, now) {
        const R = TH.RACE, o = { mph: s.vUnit === 'mph', red: s.red || 7000 }, fk = JSON.stringify(o);
        if (fk !== th.faceKey) { drop(th.face); th.face.cur = null; th.faceKey = fk; }
        const flash = Math.floor(now / 120) % 2 === 0, shift = isNum(s.rpm) && s.rpm >= o.red;
        const one = (k, G, draw, key, bands, z) => { canv(th[k], G.w, G.h); push(th[k], 'panel', draw, key, bands || [[0, G.h]], G, 'content', z == null ? 3 : z); };
        canv(th.bg, 960, 360);
        push(th.bg, 'panel', TH.drawRaceBg, 'rbg', [[0, 360]], { x: 0, y: 0, w: TH.LAYOUT.W, h: TH.LAYOUT.H }, 'content', 0);
        one('face', R.face, (cv) => TH.drawRaceFace(cv, o), fk, null, 1);
        const rowBands = [0, 1, 2, 3, 4].map((i) => [R.rows[i] - 50 - R.left.y, R.rows[i] + 50 - R.left.y]);
        one('left', R.left, (cv) => TH.drawRaceSide(cv, s, 'left'), [isNum(s.ambient) ? Math.round(s.ambient) : '', fmt(s.iat, 0), fmt(s.boostActual, 1), isNum(s.torque) ? Math.round(s.torque) : '', Units.get('mixtureUnit')+Units.ratio(s.lambda,s), s.tUnit, s.pUnit].join('|'), rowBands, 2);
        one('right', R.right, (cv) => TH.drawRaceSide(cv, s, 'right'), [inputLabel(s), isNum(s.throttle) ? Math.round(s.throttle) : '', fmt(s.coolant, 0), fmt(s.oil, 0), fmt(s.egs, 0), fmt(s.peak, 1), s.tUnit, s.pUnit].join('|'), rowBands, 2);
        one('centre', R.centre, (cv) => TH.drawRaceCentre(cv, s, flash), [isNum(s.rpm) ? Math.round(s.rpm / 50) : '', isNum(s.speed) ? Math.round(s.speed) : '', s.gear, s.vUnit, shift ? flash : ''].join('|'), [[0, 70], [70, 200], [200, R.centre.h]], 3);
        // the needle: an effect layer the renderer turns, over everything
        const a = TH.raceAngle(s.rpm, o), N = R.needle, c = R.c;
        if (!th.nL) {
            const ref = allocate('effect',{ target: 'panel', klass: 'content', z: 5, x: Math.round(c.cx - N.w / 2), y: Math.round(c.cy - N.len), w: N.w, h: N.len, px: N.w / 2, py: N.len, rotate: a, fs: TH.RACE_NEEDLE_FS, blend: 'premultiplied' });
            th.nL = { ref, from: a, to: a, since: now, ms: 1, anim: 0 };
        } else if (Math.abs(a - th.nL.to) >= 0.25) {
            const n = th.nL, at = n.from + (n.to - n.from) * Math.min(1, (now - n.since) / n.ms);
            n.anim = cr.animate(n.ref, { property: 'rotate', anim: n.anim, keys: '0:' + at.toFixed(1) + ' 110:' + a.toFixed(1) });
            n.from = at; n.to = a; n.since = now; n.ms = 110;
        }
        if (!th.face.layer) themeDrop();
    }
    const shiftKey = (s) => s.shiftCall ? [s.shiftCall.word, s.shiftCall.tone, s.shiftCall.rpm, s.shiftCall.from, s.shiftCall.to].join('/') : '';
    const styleKey = (s) => [s.boostAlert && s.boostAlert.high,s.boostAlert && s.boostAlert.widgetLoad,Units.get('mixtureUnit'),s.appearance?s.appearance.key:'',s.appearanceAccent,s.contrast,s.coolantWarn,s.gearboxWarn,s.oilWarn,s.iatWarn,s.shiftIndicator, s.displayProfile, s.coldLimit, s.red].join('|');
    const Pro = require('./hz_pro'), Studio=require('./hz_studio');
    const studioSignals=['rpm','speed','boostActual','boostTarget','egs','oil','coolant','iat','lpfp','hpfp','throttle','lambda','ethanol'];
    function proKey(s,layout) {
        if(Studio.has(layout))return [JSON.stringify(s.studioFor?s.studioFor(layout):s.studio),
            s.lpfp,s.hpfp,s.ethanol,s.gearEstimated,s.max,s.redlineAvailable,
            // Include validity transitions without making age alone trigger a full repaint.
            studioSignals.reduce((bits,k)=>bits*2+Number(Studio.ready(s,k)),0),s.egs].join('|');
        if(!Pro.isPro(layout)) return '';
        const cfg=s.proFor?s.proFor(layout):s.pro;
        return [JSON.stringify(cfg),s.ethanol,s.lpfp,s.hpfp,s.timing,
            s.proTorque,s.torque,s.torqueU,s.torqueMax,s.gearEstimated,
            s.intro<1?Math.floor(s.intro*30):1].join('|');
    }
    const telemetryKey = (s) => [
        Units.get('mixtureUnit'),
        proKey(s,s.playLayout), /^hez_/.test(s.design) && proKey(s,s.design.slice(4)),
        s.rpm, s.speed, s.gear, s.boostActual, s.boostTarget, s.boostOverlay, s.boostMax, s.peak,
        s.oil, s.coolant, s.egs, s.iat, s.throttle, inputLabel(s), s.lambda, s.mixturePaused,
        s.vUnit, s.pUnit, s.tUnit, (s.playLayout==='trace'||s.design==='hez_trace') && s.graph && s.graph.revision, s.ghost && s.ghost.delta, shiftKey(s), styleKey(s)
    ].join('|');

    let panelRate=0, panelBytes=0, nextPanel=0;
    function themeHezified(s, now) {
        // Pace entire revisions, never individual instruments. Eligibility,
        // warning priority and handback are evaluated on every normal tick.
        const at=mono();
        if (at<nextPanel && th.left.layer && th.centre.layer && th.right.layer) return;
        panelBytes=0;
        drawSections(s,now);
        // Leave headroom for other clients. The renderer owns the shared
        // budget. Bound our own delay so a first upload cannot freeze the panel.
        const delay=panelRate ? Math.min(500,1250*panelBytes/panelRate) : 0;
        nextPanel=at+delay;
    }
    function drawSections(s, now) {
        panelFields.clear();
        // The three sections share alert inputs. Track configurable rails
        // even when an unchanged section reuses its previous raster.
        if(Pro.isPro(s.playLayout)) {
            const cfg=s.proFor?s.proFor(s.playLayout):s.pro;
            for(let i=0;i<Pro.slots.length;i++)panelFields.add(Pro.signal(cfg,i));
        }else if(Studio.has(s.playLayout)){
            const cfg=s.studioFor?s.studioFor(s.playLayout):s.studio;
            for(let i=0;i<Studio.signals.length;i++)panelFields.add(Studio.signal(cfg,i));
        }else panelFields.add('lambda');
        if(s.accentFor) s.appearanceAccent=s.accentFor(s.playLayout);
        const width = 480, height = 540, layerW = TH.LAYOUT.W / 3;
        const keys = {
            left: [s.playLayout, s.speed, s.vUnit, s.throttle, inputLabel(s), styleKey(s)],
            centre: [s.playLayout, s.playLayout==='trace' && s.graph && s.graph.revision, s.gear, s.rpm, s.red, s.lambda, s.mixturePaused, s.boostActual, s.boostMax, s.oil, s.coolant, s.egs, s.iat, s.ghost && s.ghost.delta, shiftKey(s), styleKey(s), isNum(s.rpm) && s.rpm >= s.red ? Math.floor(now / 120) % 2 : ''],
            right: [s.playLayout, s.boostActual, s.boostTarget, s.boostOverlay, s.peak, s.boostMax, s.pUnit, s.oil, s.coolant, s.egs, s.iat, s.tUnit, styleKey(s)],
        };
        const parts = Object.keys(keys);
        // The Pro instruments cross the seams. Honor all dependencies on every
        // panel and let the existing dirty-band uploader elide unchanged rows.
        if(s.playLayout==='strata'||Pro.isPro(s.playLayout)||Studio.has(s.playLayout)) {
            const revision=telemetryKey(s);
            parts.forEach(part=>keys[part].push(revision));
        }
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            const layer = th[part];
            layer.holdPrefix = 'cluster.id7.' + part + '.';
            const first = !layer.layer;
            canv(layer, width, height);
            push(layer, 'panel', (cv) => HEZIFIED.drawPanel7(cv, s, part), keys[part].join('|'),
                Array.from({ length: 9 }, (_, j) => [j * 60, (j + 1) * 60]),
                { x: i * layerW, y: 0, w: layerW, h: TH.LAYOUT.H }, 'content', 1);
            if (!layer.layer) { themeDrop(); return; }
            if (first) return; // Upload a single new bitmap per renderer tick.
        }
    }
    function themeFrame(s, now) {
        const v = settings.get('clusterTheme7'), style = v === 'm' || v === 'hezified' || /^hez_/.test(v) ? 'hezified' : v === 'dials' ? 'dials' : v === 'ring' ? 'modern' : 'race';
        const revision = v === 'hezified' ? s.playLayout : v;
        th.revision = revision;
        if (!th.on) { th.on = true; th.style = style; log.info('cluster: QM cluster theme (' + style + ') on the panel'); }
        if (v === 'm') return themeHezified(Object.assign({},s,{playLayout:'strata'}),now);
        if (style === 'hezified') return themeHezified(/^hez_/.test(v) ? Object.assign({}, s, { playLayout: v.slice(4) }) : s, now);
        if (style === 'race') return themeRace(s, now);
        if (style === 'modern') return themeModern(s, now);
        return themeDials(s, now);
    }
    function themeDials(s, now) {
        const L = TH.LAYOUT, o = { mph: s.vUnit === 'mph', red: s.red || 7000 }, fk = JSON.stringify(o);
        if (fk !== th.faceKey) { drop(th.faceL); drop(th.faceR); th.faceL.cur = th.faceR.cur = null; th.faceKey = fk; }
        const flash = Math.floor(now / 120) % 2 === 0, shift = isNum(s.rpm) && s.rpm >= o.red;
        canv(th.bg, 960, 360);
        push(th.bg, 'panel', TH.drawBg, 'bg', [[0, 360]], { x: 0, y: 0, w: L.W, h: L.H }, 'content', 0);
        canv(th.faceL, 600, 600);
        push(th.faceL, 'panel', (cv) => TH.drawFace(cv, 'speed', o), fk, [[0, 600]], L.faceL, 'content', 1);
        canv(th.faceR, 600, 600);
        push(th.faceR, 'panel', (cv) => TH.drawFace(cv, 'rpm', o), fk, [[0, 600]], L.faceR, 'content', 1);
        needleTo('nL', L.cL, TH.angle('speed', s.speed, o), now);
        needleTo('nR', L.cR, TH.angle('rpm', s.rpm, o), now);
        const hb = L.speedBox.w;
        canv(th.speed, hb, hb);
        push(th.speed, 'panel', (cv) => TH.drawSpeed(cv, s), [isNum(s.speed) ? Math.round(s.speed) : '', s.vUnit].join('|'), [[0, hb]], L.speedBox, 'content', 4);
        canv(th.gear, hb, hb);
        push(th.gear, 'panel', (cv) => TH.drawGear(cv, s, flash), [s.gear, isNum(s.rpm) ? Math.round(s.rpm / 50) : '', shift ? flash : ''].join('|'), [[0, hb / 2], [hb / 2, hb]], L.gearBox, 'content', 4);
        canv(th.centre, L.centre.w, L.centre.h);
        const lit = isNum(s.rpm) && s.rpm >= o.red * 0.6 ? Math.min(12, Math.ceil((s.rpm - o.red * 0.6) / (o.red * 0.4) * 12)) : 0;
        const ck = [lit, shift ? flash : '', fmt(s.boostActual, 1), fmt(s.peak, 1), Units.get('mixtureUnit')+Units.ratio(s.lambda,s), inputLabel(s), isNum(s.throttle) ? Math.round(s.throttle) : '', s.ghost && isNum(s.ghost.delta) ? Math.round(s.ghost.delta * 50) : '', s.pUnit].join('|');
        push(th.centre, 'panel', (cv) => TH.drawCentre(cv, s, flash), ck, [[0, 176], [176, 214], [214, 380], [380, 500], [500, L.centre.h]], L.centre, 'content', 2);
        canv(th.bottom, L.bottom.w, L.bottom.h);
        push(th.bottom, 'panel', (cv) => TH.drawBottom(cv, s), [fmt(s.oil, 0), fmt(s.coolant, 0), fmt(s.egs, 0), fmt(s.iat, 0), s.tUnit].join('|'), [[0, L.bottom.h]], L.bottom, 'content', 2);
        // the watchdog on the middle column: a lost panel layer makes the whole theme again
        if (!th.centre.layer) themeDrop();
    }

    /** Show a popup as a renderer alert, within its existing safe target. */
    function showPopup(p, ms) {
        const o = out.popup;
        if (!popupAvailable()) return false;
        if (o.layer) drop(o);
        const cv = new Canvas(WIDGET.w, WIDGET.h), G = popG();
        drawPopup(cv, p);
        o.layer = allocate('image',{ target: popT(), klass: 'alert', z: id7 ? 20 : 0, x: G.x, y: G.y, w: G.w, h: G.h, iw: WIDGET.w, ih: WIDGET.h, fps: 1 });
        if (!o.layer) return false;
        o.report = p.kind === 'pull' ? p.r : null;
        if (!cr.pixels(o.layer, null, asBuffer(cv.d))) { drop(o); o.report = null; return false; }
        o.started = Date.now(); o.until = o.started + ms; o.kind = p.kind + (p.title ? ':' + p.title : '');
        log.info('cluster: popup ' + o.kind);
        if (o.report && layerState[o.layer] && layerState[o.layer].state === 'shown') {
            lastReport = o.report.id; o.report = null;
        }
        return true;
    }
    function popups(w, s, now) {
        const o = out.popup, pending = pendingReport(s, w, now);
        if (o.layer && (now >= o.until || now < o.started || !w.pull && o.kind === 'pull' || (layerState[o.layer] && /error|stalled|refused/i.test(layerState[o.layer].state)) || !popupAvailable() || s.stopped || (ctx.panic && ctx.panic.on) ||
            (o.report && (!pending || pending.id !== o.report.id)))) {
            drop(o); o.report = null;
        }
        // A report-only connection has no welcome delay when startup branding is disabled.
        if (!welcomed && !w.start) welcomed = true;
        if (s.stopped || (ctx.panic && ctx.panic.on)) return;

        const due = (k) => !lastPop[k] || now - lastPop[k] > PAUSE[k];
        const fire = (k, p) => {
            // Warning alerts take priority over welcome and pull feedback. The renderer
            // retains ownership and decides when the target can appear over factory content.
            if (o.layer && o.kind.indexOf('warn:') === 0) return;
            if (showPopup(Object.assign({ kind: 'warn' }, p), 3500)) lastPop[k] = now;
        };
        if (w.popups) {
            const onW = { overboost: settings.get('popupBoost') !== false, oil: settings.get('popupHot') !== false, coolant: settings.get('popupHot') !== false, warmup: settings.get('popupWarmup') !== false };
            const max = s.boostMax || 37;
            if ((s.boostAlert?s.boostAlert.high:isNum(s.boostActual) && s.boostActual>=max*.97) &&
                onW.overboost && due('overboost')) return fire('overboost', {
                    title:'OVERBOOST', value:max.toFixed(1), unit:(s.pUnit||'psi').toUpperCase()+' LIMIT',
                    note:(s.boostAlert?s.boostAlert.source:'Engine input').toUpperCase()+' · NEAR OR OVER LIMIT', colour:RED });
            if (isNum(s.oil) && s.oil >= 125 && onW.oil && due('oil')) return fire('oil', { title: 'OIL HOT', value: fmt(s.T(s.oil), 0), unit: s.tUnit, note: 'EASE OFF AND LET IT COOL', colour: RED });
            if (isNum(s.coolant) && s.coolant >= 113 && onW.coolant && due('coolant')) return fire('coolant', { title: 'COOLANT HOT', value: fmt(s.T(s.coolant), 0), unit: s.tUnit, note: 'EASE OFF AND LET IT COOL', colour: RED });
            if (isNum(s.oil) && s.oil < 60 && isNum(s.rpm) && s.rpm > 4500 && onW.warmup && due('warmup')) return fire('warmup', { title: 'WARM UP', value: fmt(s.T(s.oil), 0), unit: s.tUnit, note: 'OIL COLD · KEEP UNDER 4500 RPM', colour: '#5aa9ff' });
        }
        if (!welcomed && connectedAt && now-connectedAt>6000) welcomed=true;
        if (!welcomed && connectedAt && now - connectedAt > 1500 && !o.layer) {
            if (showPopup({ kind: 'start' }, 4000)) { welcomed = true; splashUntil = now + 4000; }
            return;
        }
        if (!welcomed || o.layer) return;
        if (pending && now >= nextReportAttempt && popupAvailable()) {
            nextReportAttempt = now + 1000;
            showPopup({ kind: 'pull', r: pending }, 7000);
        }
    }

    /*
     * The Christmas easter egg (qm_xmas.js): the sleigh across the cluster, then over the HUD, 20 frames a second while
     * it runs (its own timer: the frame tick is 10 a second); each its own layer on top, dropped when its part is over.
     * Only the sleigh's band changes from frame to frame, so little is sent.
     */
    function eggFrame(now) {
        if (held() || ended) { suspend(); return; }
        if (!xmasAt || !connected || !cr || degraded || linkHold) return;
        const e = now - xmasAt, T = XMAS.TIMES, fr = Math.floor(e / 50);
        if (e < T.cluster[0]) XMAS.prepCluster(Canvas, WIDGET.w, WIDGET.h, 6);      // the cluster's picture, a slice a frame
        if (availableTarget('hud') && e >= T.hud[0] && e < T.hud[1]) {
            const o = out.xHud, hg = hudGeo();
            if (!o.cur) { o.cur = new Canvas(hg.cw, hg.ch); o.prev = new Canvas(hg.cw, hg.ch); }
            push(o, 'hud', (cv) => XMAS.drawHud(cv, e), 'x' + fr, [[0, 60], [60, hg.ch]], hg.place, 'overlay', 5);
        } else if (out.xHud.layer) { drop(out.xHud); out.xHud.cur = null; }
        if (popupAvailable() && e >= T.cluster[0] && e < T.cluster[1]) {
            const o = out.xPop;
            if (!o.cur) { o.cur = new Canvas(WIDGET.w, WIDGET.h); o.prev = new Canvas(WIDGET.w, WIDGET.h); }
            push(o, popT(), (cv) => XMAS.drawCluster(cv, e), 'x' + fr, [[0, 120], [120, 360], [360, WIDGET.h]], popG(), 'alert', id7 ? 25 : 5);
        } else if (out.xPop.layer) { drop(out.xPop); out.xPop.cur = null; }
        cover();
        if (e > XMAS.MS) { xmasAt = 0; XMAS.release(); if (eggTimer) { clearInterval(eggTimer); eggTimer = null; } }
    }
    let eggTimer = null;
    function cancelOverlay() {
        if (eggTimer) { clearInterval(eggTimer); eggTimer = null; XMAS.release(); }
        xmasAt = 0;
    }
    function suspend() {
        themeOn = false;
        disconnect();
    }
    const tick = safe('frame', () => {
        if (ended || held()) { suspend(); return; }
        const w = want();
        const now = Date.now();
        // Checking the pending report is a passive snapshot and does not request fast
        // telemetry or keep diagnostic polling awake. Only an actual report opens a link.
        const ordinary = w.widget || w.hud !== 'off' || w.guide !== 'off' || w.popups || (w.start && !welcomed) || xmasAt || (w.theme && !known8);
        const passive = !ordinary && (w.pull || out.popup.layer) ? src.data(false) : null;
        const pending = passive && pendingReport(passive, w, now);
        if (!ordinary && !pending && !(out.popup.layer && now < out.popup.until)) { disconnect(); return; }
        if (!ordinary && !cr && now < nextReportConnect) return;
        if (degraded) {
            if (!resumeAt || mono()<resumeAt || linkHold) return;
            frameRetries.push(mono());
            degraded=false; resumeAt=0; linkError=false;
            stats.lastRecovery=now; debugEvent('frameRetry');
        }
        // The native socket client already retries with backoff. Stop its
        // timer after a bounded outage, even if hello never arrived.
        if (cr && !connected && linkDeadline && mono()>=linkDeadline) {
            pauseFrames(); debugEvent('rendererError'); return;
        }
        connect();
        if (!connected) return;
        if (w.hud!=='off' || xmasAt) checkPeer();
        observePressure();
        expireFirstPixels();
        const design = settings.get('clusterTheme7');
        if (requested !== design) { if (requested) { panelFault=''; delete faults.panel; } requested = design; }
        // An unavailable or parked display does not justify extra diagnostic
        // work. Its layer can be offered with the normal passive snapshot.
        const demand=(name,o)=>availableTarget(name) && !paused(o) && !o.hid &&
            !/^(parked|waiting|loading|loaded)$/.test(targetState[name].state);
        const fast=!panelBlock(w,false) || (w.widget && demand(wTarget(),out.widget)) ||
            (w.hud!=='off' && demand('hud',out.hud)) || (w.guide!=='off' && !(id7 && w.widget) && demand(id7?'map':'guide',out.guide));
        const s = passive || src.data(fast);
        if (!s || s.stopped) { suspend(); return; }
        recoverLayers(w,s,now);
        core = CD.core(s);
        const eligible = !panelBlock(w,true);
        if (themeOn && !eligible) releasePanel();
        if (th.on && th.revision !== (design === 'hezified' ? s.playLayout : design)) {
            themeDrop(); observe();
        }
        if (!themeOn && eligible) {
            // A pending map popup cannot become a panel overlay by association.
            if (out.popup.layer) { drop(out.popup); out.popup.report = null; }
            if (out.xPop.layer) drop(out.xPop);
        }
        themeOn = eligible;
        if (s.appearanceAccent) HEZIFIED.setAccent(s.appearanceAccent);
        popups(w, s, now);
        if (!ordinary && !out.popup.layer && (!pendingReport(s, w, now) || !sizes[popT()])) {
            nextReportConnect = now + 2000;
            disconnect(); return;
        }
        cover();

        // boost effects
        const fxOn = !s.compactWidget && settings.get('boostFx') !== false;
        if (isNum(s.boostActual)) {
            if (s.boostActual > (s.boostMax || 37) * 0.45) { fxs.peak = s.boostActual; fxs.peakAt = now; }
            if (fxOn && fxs.peak && now - fxs.peakAt < 600 && s.boostActual < fxs.peak * 0.4) { fxs.psstUntil = now + 900; fxs.peak = 0; }
        }
        const max = s.boostMax || 37;
        const rush = fxOn && isNum(s.boostActual) ? clamp((s.boostActual - 16 / 37 * max) / (10 / 37 * max), 0, 1) : 0;
        const peakNow = fxOn && isNum(s.boostActual) && s.boostActual > max * 0.89;
        const psst = fxOn && now < fxs.psstUntil;
        const fx = { rush, psst, t: now };

        const drawStart=mono();
        // cluster widget: the picture, its glow (opacity by boost) and the blow-off flash, the shake as an offset
        if (themeOn) {
            try {
                th.queued = false;
                themeFrame(s, now);
                const panel = layerSummary();
                if (th.queued && panel.complete) { stats.lastFrame = now; stats.lastOutput = 'panel'; }
                // Never contend or rebuild a partial panel over a suspended layer.
                if (panel.active) pendingSince = 0;
                else if (!pendingSince || pendingSince > now) pendingSince = now;
                else if (now - pendingSince >= REDO_MS) panelFault = 'ack timeout';
            } catch (e) {
                // Never turn a rejected allocation into an automatic retry.
                if (!panelFault && !faults.panel) throw e;
                debugEvent('rendererError',e);
            }
            if (panelFault) { reject(panelFault); releasePanel(); observe(); }
        } else if (th.on) themeDrop();
        const zone=availableTarget(wTarget()) && sizes[wTarget()];
        lastS=s;
        const region=geo();
        const badSize = !!((w.theme && id7 && sizes.panel && (sizes.panel.w !== 1920 || sizes.panel.h !== 720)) ||
            (w.hud !== 'off' && sizes.hud && (sizes.hud.w < 352 || sizes.hud.h < 203)) ||
            (w.widget && !themeOn && zone && (region.x+region.w > zone.w || region.y+region.h > zone.h || region.w < 600 || region.h < 470)));
        if (badSize !== observed.dimensions) {
            observed.dimensions = badSize;
            if (badSize) debugEvent('dimensions');
        }
        if (w.widget && !themeOn && zone && region.x+region.w<=zone.w && region.y+region.h<=zone.h && region.w>=600 && region.h>=470) {
            const o = out.widget;
            // the size changed (setting clusterSize): the widget's layers made again at the new size
            lastS = s;
            const G1 = geo();
            const T1 = wTarget();
            // the same size somewhere else (the big widget following the cluster's layout): only moved, nothing redrawn
            if (G1 !== geoNow && T1 === targetNow && geoNow && G1.w === geoNow.w && G1.h === geoNow.h && o.layer) {
                try {
                    [o, out.glow, out.flash].forEach(g => { if (g.layer) cr.set(g.layer, { x: G1.x, y: G1.y }); });
                    geoNow = G1; out.shake = '';
                } catch (e) {
                    debugEvent('rendererError', e);
                    failedTarget(targetNow,'update rejected');
                    return;
                }
            }
            if (G1 !== geoNow || T1 !== targetNow) { geoNow = G1; targetNow = T1; drop(o); drop(out.glow); drop(out.flash); o.cur = null; out.shake = ''; }
            if (!o.cur) { o.cur = new Canvas(geoNow.w, geoNow.h); o.prev = new Canvas(geoNow.w, geoNow.h); }
            if (isNum(s.boostActual) && (!trace.length || now - trace[trace.length - 1][0] >= 100)) trace.push([now, s.boostActual]);
            while (trace.length && now - trace[0][0] > 13000) trace.shift();
            s.trace = trace;
            s.design = settings.get('clusterDesign') || 'hezified';
            if (s.accentFor && /^hez_/.test(s.design)) s.appearanceAccent=s.accentFor(s.design.slice(4));
            o.holdPrefix = s.design === 'hezified' || /^hez_/.test(s.design) ? 'cluster.widget.' : 'cluster.legacy.';
            const key = s.compactWidget?'compact|'+JSON.stringify(s.compactWidget):[telemetryKey(s), s.design, s.playLayout, s.design === 'race' || s.design === 'hezified' || /^hez_/.test(s.design) ? s.gear : '', s.ghost ? [isNum(s.ghost.delta) ? Math.round(s.ghost.delta * 50) : 'g', fmt(s.ghost.boost, 1)].join(',') : '', fmt(s.boostActual, 1), isNum(s.rpm) ? Math.round(s.rpm / 50) : '', fmt(s.peak, 1), isNum(s.throttle) ? Math.round(s.throttle / 4) : '', Units.get('mixtureUnit')+Units.ratio(s.lambda,s), isNum(s.rpm) && s.rpm >= (s.red || 7000) ? Math.floor(now / 120) % 2 : '', fmt(s.oil, 0), fmt(s.coolant, 0), fmt(s.egs, 0), fmt(s.iat, 0), fmt(s.speed, 0), s.vUnit, rush > 0 ? Math.floor(now / FRAME_MS) : 0, Math.round(rush * 10), psst, s.pUnit, s.tUnit].join('|');
            const wide = geoNow.w >= WIDE.w, big = false;
            const hh = geoNow.h, rows = [];
            for (let y = 0; y < hh; y += 48) rows.push([y, Math.min(hh, y + 48)]);      // (the other looks: even bands)
            const bands = s.design !== 'classic' || big ? rows : wide ? [[0, 112], [112, 134], [134, 310], [310, 326], [326, 420], [420, WIDE.h]] : [[0, 112], [112, 134], [134, 300], [300, 326], [326, 440], [440, WIDGET.h]];
            push(o, targetNow, (cv) => paintWidget(cv, s, fx), wide || big ? key + '|' + (traceMoves() ? Math.floor(now / 1000) : '') + '|' + fmt(s.iat, 0) + (big ? '|' + [s.gear, isNum(s.speed) ? Math.round(s.speed) : '', isNum(s.torque) ? Math.round(s.torque / 5) : '', fmt(s.ambient, 0)].join(',') : '') : key, bands, geoNow);
            const hot = isNum(s.boostActual) ? clamp((s.boostActual - max * 0.45) / (max * 0.45), 0, 1) : 0;
            overlay(out.glow, 1, drawGlow, fxOn ? (peakNow ? 0.75 + 0.25 * Math.sin(now / 50) : hot * 0.6) : 0, 0.5);
            overlay(out.flash, 2, drawFlash, now - (fxs.psstUntil - 900) < 200 && psst ? 0.16 : 0, 0.125);
            const sh = peakNow ? [Math.round(Math.sin(now / 11) * 2), Math.round(Math.cos(now / 13) * 1)] : [0, 0];
            const shk = sh.join();
            if (o.layer && shk !== out.shake) { cr.set(o.layer, { x: geoNow.x + sh[0], y: geoNow.y + sh[1] }); out.shake = shk; }

        } else { Hold.reset('cluster.widget.'); Hold.reset('cluster.legacy.'); drop(out.widget); drop(out.glow); drop(out.flash); out.shake = ''; }

        const hudStart=mono();
        stats.lastDrawMs=Math.ceil(hudStart-drawStart);
        // HUD
        if (w.hud !== 'off' && availableTarget('hud') && sizes.hud.w>=352 && sizes.hud.h>=203) {
            const o = out.hud, hg = hudGeo(), sz = { w: hg.cw, h: hg.ch };
            const hk = JSON.stringify(hg.place);
            if (!o.cur || o.cur.w !== sz.w || o.cur.h !== sz.h || o.mode !== w.hud || o.hk !== hk) { drop(o); o.cur = new Canvas(sz.w, sz.h); o.prev = new Canvas(sz.w, sz.h); o.mode = w.hud; o.hk = hk; }
            const grow = settings.get('hudGrow') !== false && isNum(s.boostActual) ? clamp(s.boostActual / (s.boostMax || 37), 0, 1) : 0;
            const opts = { logoSize: Math.round((15 + 7 * grow) * 2) / 2, splash: now < splashUntil, shift: settings.get('hudShift') !== false, boost: settings.get('hudBoost') !== false, temps: settings.get('hudTemps') !== false, logo: settings.get('hudLogo') !== false };
            const flash = Math.floor(now / 100) % 2 === 0;
            if (w.hud === 'test') push(o, 'hud', drawHudTest, 'test', [[0, sz.h]], hg.place);
            else {
                const key = s.compactHud?'compact|'+JSON.stringify(s.compactHud):[telemetryKey(s), s.playLayout, s.ghost && isNum(s.ghost.delta) ? Math.round(s.ghost.delta * 50) : '', opts.logoSize, opts.splash, s.gear, isNum(s.speed) ? Math.round(s.speed) : '', isNum(s.rpm) ? Math.round(s.rpm / 10) : '', fmt(s.boostActual, 1), fmt(s.oil, 0), fmt(s.coolant, 0), fmt(s.egs, 0), isNum(s.rpm) && s.rpm >= s.red ? flash : '', JSON.stringify(opts)].join('|');
                push(o, 'hud', (cv) => {
                    hudFields.clear();
                    if(s.compactHud)return Slots.compact(cv,s.compactHud,true,hudFields);
                    drawHud(cv, Object.assign({},s,{hudFields}), opts, flash);
                }, key, [[0, 30], [30, sz.h - 30], [sz.h - 30, sz.h]], hg.place);
            }
            claim.hold(shown(o,'hud'));
        } else { Hold.reset('cluster.hud.'); drop(out.hud); claim.hold(false); }

        stats.lastHudMs=Math.ceil(mono()-hudStart);
        // the QM guide strip (setting clusterGuide: off / shift / full): the cluster's guiding panel, top centre
        // (iDrive 7 has no guide target: the strip goes at the top of the map area, and only while the widget is off)
        if (w.guide !== 'off' && availableTarget(id7?'map':'guide') && !(id7 && w.widget) && !themeOn) {
            const o = out.guide, sz = id7 ? GUIDE_DEFAULT : (sizes.guide || GUIDE_DEFAULT), gT = id7 ? 'map' : 'guide';
            if (!o.cur || o.cur.w !== sz.w || o.cur.h !== sz.h || o.mode !== w.guide) { drop(o); o.cur = new Canvas(sz.w, sz.h); o.prev = new Canvas(sz.w, sz.h); o.mode = w.guide; }
            const red = s.red || 7000, flash = Math.floor(now / 100) % 2 === 0;
            const lit = isNum(s.rpm) && s.rpm >= red * 0.65 ? Math.min(8, Math.ceil((s.rpm - red * 0.65) / (red * 0.35) * 8)) : 0;
            const key = w.guide === 'full'
                ? [lit, isNum(s.rpm) && s.rpm >= red ? flash : '', fmt(s.boostActual, 1), fmt(s.peak, 1), fmt(s.oil, 0), fmt(s.iat, 0), s.pUnit, s.tUnit].join('|')
                : [lit, isNum(s.rpm) && s.rpm >= red ? flash : ''].join('|');
            push(o, gT, (cv) => drawGuide(cv, s, { mode: w.guide }, flash), key, [[0, 70], [70, 160], [160, sz.h]], id7 ? GUIDE7 : null);

        } else { Hold.reset('cluster.guide.'); drop(out.guide); }

        if (w.hud === 'off') observed.lostHud = false;
        observe();
        if (xmasAt) eggFrame(now);
    });

    if (ctx.debug && ctx.debug.attachCluster) ctx.debug.attachCluster(diagnostics);
    timer = setInterval(tick, FRAME_MS);
    if (timer.unref) timer.unref();
    settings.onChange(safe('settings', (k) => { if (/^hud|^cluster|^boostFx|^gaugeSlots_/.test(k)) { out.hud.key = out.widget.key = out.guide.key = ''; } }));
    function needs(key) {
        if (!Policy.includes(key) || ended || held() || stalled()) return false;
        const requested=want();
        const visible=(part,name)=>availableTarget(name) && !subscriptionPending(name) && shown(part,name);
        if(themeOn && !panelBlock(requested,true) && layerSummary().active &&
            (key==='egs' || key==='boostActual' || (th.style==='hezified' ? panelFields.has(key):key==='lambda')))return true;
        if(requested.widget && targetNow===wTarget() && visible(out.widget,targetNow) && widgetFields.has(key))return true;
        if(requested.guide==='full' && key==='boostActual' && visible(out.guide,id7?'map':'guide'))return true;
        return requested.hud==='on' && out.hud.mode==='on' && visible(out.hud,'hud') &&
            ((lastS && lastS.compactHud) || settings.get(key==='egs'?'hudTemps':'hudBoost')!==false) && hudFields.has(key);
    }
    return {
        needs, needsLambda:()=>needs('lambda'),
        stop: () => { ended=true; clearInterval(timer); suspend(); },
        suspend,
        retry() {
            if (ended || held() || settings.get('hezifiedActive')===false) return 'Stopped. Resume HEZIFIED first.';
            if (linkHold==='incompatible') return 'Check the renderer protocol in Store.';
            if (linkHold) return 'Wait for the next ignition cycle.';
            if (!ClusterRender) return 'Renderer client unavailable';
            const d=diagnostics();
            if (d.requestedTarget==='none') return 'Enable a display first';
            if (d.generation==='conflict') return 'Check the display platform';
            if (want().hud!=='off') { peerCheck=0; checkPeer(); }
            if ((otherHud && want().hud!=='off') || Object.keys(targetState).some(n=>{
                const why=CD.block(targetState[n]);
                return why && why!=='renderer refused' && why!=='unavailable';
            }) || Object.keys(layerState).some(k=>layerState[k].state==='suspended')) return 'Wait for display priority to clear';
            if (manual>=3) return 'Retry limit reached. Wait for healthy output.';
            if (mono()<retryAfter) return 'Wait 15 seconds between retries';
            // A deliberate retry allows one fresh connection. It does not
            // replenish either rolling limit or clear native protection.
            for (const name of Object.keys(recovery)) delete recovery[name];
            degraded=false; resumeAt=0; linkError=false; manual++; stats.retries++; retryAfter=mono()+15000; stats.lastRecovery=Date.now();
            suspend(); // normal guarded tick rediscovers capabilities
            return 'Reconnecting HEZIFIED';
        },
        xmas: () => { if(ended || held() || degraded || linkHold) return; xmasAt = Date.now(); if (!eggTimer) { eggTimer = setInterval(safe('egg', () => eggFrame(Date.now())), 50); if (eggTimer.unref) eggTimer.unref(); } },
        diagnostics,
        status: () => linkHold==='incompatible'?'Unsupported renderer protocol':linkHold?'Renderer protection active':(cr ? (connected ? 'cluster-render connected' : 'connecting to cluster-render') : 'off'),
        // Fixed status codes for Support. Only requested, persistent outputs are assessed.
        health: () => {
            const w = want();
            if (!w.widget && w.hud === 'off' && !w.theme && w.guide === 'off') return null;
            if (ended || held()) return { ok: false, warn: true, state: 'stopped', text: 'Cluster output stopped' };
            if (linkHold==='incompatible') return {ok:false,warn:true,state:linkHold,text:'Unsupported renderer protocol'};
            if (linkHold) return {ok:false,warn:true,state:'quarantine',text:'Renderer paused until next ignition cycle.'};
            if (!ClusterRender) return { ok: false, warn: true, state: 'missing', text: 'Cluster renderer client unavailable' };
            if (degraded && resumeAt) return {ok:false,warn:true,state:'recovery',text:'Waiting to retry renderer'};
            if (degraded || (linkError && !connected)) return {ok:false,warn:true,state:'failed',text:'Renderer unavailable. Retry in Diagnostics.'};
            if (!cr || !connected) return { ok: false, warn: true, state: 'connecting', text: 'Waiting for cluster-render' };
            if (generation === 'conflict') return { ok: false, warn: true, state: 'conflict', text: 'Display generation mismatch' };
            let state = 'waiting';
            const block = reason => {
                if (/factory priority|competing owner|disabled|unknown owner|renderer refused/.test(reason)) state = 'blocked';
                else if (/absent|invalid dimensions|unavailable/.test(reason)) state = 'absent';
                else if (reason === 'missing core') state = 'signals';
                else if (/rejected|timeout|failure|stalled/.test(reason)) state = 'failed';
            };
            const part = (label,name,o) => {
                if (!sizes[name]) { block('absent'); return label + ' target absent'; }
                if (waitingPixels(o)) return label + ' awaiting first pixels';
                if (shown(o,name)) return label + (subscriptionPending(name)?' waiting for display':' shown');
                const t = targetState[name];
                const region=o===out.widget && geo();
                const invalid=region && (region.x+region.w>sizes[name].w || region.y+region.h>sizes[name].h);
                const reason = restriction(name) || (invalid?'invalid dimensions':'') || (paused(o)||o.hid?'layer suspended':'') || (t.state === 'shown' ? 'awaiting layer' : t.state);
                block(reason);
                if (name==='widget' && (reason==='parked'||reason==='idle')) {
                    if (state==='waiting') state='menu';
                    return 'Pick the widget in the BMW cluster widget menu';
                }
                return label + ' ' + reason;
            };
            const parts = [], d = diagnostics();
            if (w.theme && !known8) block(d.reason);
            if (w.theme && !known8) parts.push('Panel ' + (d.reason === 'acknowledged' ? 'shown' :
                d.reason === 'missing core' ? 'missing ' + Object.keys(core).filter(k => !core[k]).join('/') : d.reason));
            if (!themeOn && w.widget) parts.push(part(id7?'Map':'Widget',wTarget(),out.widget));
            if (w.guide !== 'off' && !(id7 && w.widget) && !themeOn) parts.push(part('Guide',id7?'map':'guide',out.guide));
            if (w.hud !== 'off') parts.push(part('HUD','hud',out.hud));
            if (!parts.length) return { ok: false, warn: true, state: 'id8', text: 'ID8 uses the cluster widget' };
            if (stalled() && state!=='blocked') return {ok:false,warn:true,state:'stalled',text:'Renderer link delayed. Check displays.'};
            const ok = parts.every(p => /^(Panel|Map|Widget|Guide|HUD) shown$/.test(p));
            return { ok, warn: !ok, state: ok ? 'acknowledged' : state, text: parts.join(' · ') };
        },
        // for previews: draw the pictures without a renderer
        _draw: { drawWidget, drawGlow, drawFlash, drawHud, drawHudTest, drawGuide },
    };
}

module.exports = { start, drawPullReport, drawWidget, drawGlow, drawFlash, drawPopup, drawHud, drawHudTest, drawGuide, WIDGET, WIDE, BIG_M, BIG_N, PANORAMA, panoramaFor };



