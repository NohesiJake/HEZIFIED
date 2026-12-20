'use strict';
const Policy=require('./hz_channel_policy');
// Queensland Motorsport secondary-page rails and themes. Active dashboard
// renderers and touch handlers are exported from hezified_layout.
const QM_GOLD = {
    name: 'HEZIFIED Gold',
    bg: '#0b0c0e', panelTop: '#1a1d21', panelBottom: '#121417', panelEdge: '#2a2d33',
    tab: '#f4f0e6', track: '#22252a', tick: '#5a5e66', text: '#f4f0e6', dim: '#9ea2a9',
    accent: '#f5b814', accent2: '#ffd24d', ok: '#3ddc84', warn: '#ff7a1a', crit: '#e5172f', cold: '#5aa9ff',
    glow: '#f5b81455', stripes: ['#f5b814'], oil: '#f5b814', bar: '#f5b814', sel: '#f5b814', marker: '#f4f0e6',
    ramp: ['#8a6a08', '#f5b814', '#ffd24d'],
    hotRamp: ['#f4f0e6', '#f5b814', '#f5b814', '#ff7a1a', '#e5172f'],
};
/** M Sport (BMW M cluster style): M blue on navy, white text, M red; the Style setting picks it (qm_mstyle.js). */
const QM_MSPORT = {
    name: 'HEZIFIED Phantom Blue',
    bg: '#080d16', panelTop: '#101b29', panelBottom: '#101b29', panelEdge: '#26394d',
    tab: '#eef4ff', track: '#122443', tick: '#4f6488', text: '#eef4ff', dim: '#8fa3c4',
    accent: '#0088ff', accent2: '#64b5ff', ok: '#3ddc84', warn: '#ff7a1a', crit: '#ff1e3c', cold: '#41d6ff',
    glow: '#0088ff55', stripes: ['#0088ff'], oil: '#0088ff', bar: '#0088ff', sel: '#0088ff', marker: '#eef4ff',
    ramp: ['#0b3f86', '#0088ff', '#64b5ff'],
    hotRamp: ['#eef4ff', '#2c8dff', '#2c8dff', '#ff7a1a', '#ff1e3c'],
};
function registerTheme(themes) { themes.THEMES.qm_gold = QM_GOLD; themes.THEMES.qm_msport = QM_MSPORT; }

const QMStyle = require('./qm_mstyle');
const MS = () => QMStyle.on();
const GOLD = '#f5b814', CREAM = '#f4f0e6', RED = '#e5172f', ORANGE = '#ff7a1a', DIM = '#9ea2a9', TRACK = '#24272c', GREEN = '#3ddc84';
/** Panel with the design's cut corners (top right, bottom left) and the short gold edge at the top left. */
function panel(cv, G, x, y, w, h, c, acc) {
    const k = c || 22;
    if (require('./qm_mglass').glass(cv, x, y, w, h, k, acc && acc !== GOLD ? acc : null)) return;
    cv.fill([[x, y], [x + w - k, y], [x + w, y + k], [x + w, y + h], [x + k, y + h], [x, y + h - k]], '#15171b');
    cv.fill([[x, y], [x + w - k, y], [x + w - k + 2, y + 2], [x, y + 2]], '#1f2226');
    cv.fillRect(x, y, 96, 3, acc || GOLD);
    // M Sport: a thin edge down the cut corner in the panel's side colour, as the cluster's frames
    if (MS()) cv.line(x + w - k, y, x + w, y + k, 2, G.withAlpha(acc || GOLD, 0.7));
}
function label(cv, s, x, y, c) { return cv.text(s, x, y, 18, c || DIM, { font: 'bold', spacing: 0.3 }); }

// Secondary-page rail history.
const hist = {};
function resetRails() {
    for(const k of Object.keys(hist))delete hist[k];
}
function sample(k, v, source) {
    if(!hist[k] || hist[k].source!==source)hist[k]={t:0,v:[],source};
    const h = hist[k];
    const now = Date.now(), dt = now - h.t;
    if (dt >= 0 && dt < 250) return h.v;            // (a clock set back: sample on, don't wait for it)
    h.t = now; h.v.push(v == null ? null : v); if (h.v.length > 60) h.v.shift();
    return h.v;
}
function spark(cv, G, vals, x, y, w, h, c) {
    const ok = vals.filter(G.isNum); if (ok.length < 2) return;
    let lo = Math.min.apply(null, ok), hi = Math.max.apply(null, ok); if (hi - lo < 1e-6) { hi += 0.5; lo -= 0.5; }
    const pts = [];
    vals.forEach((v, i) => { if (G.isNum(v)) pts.push([x + i * w / 59, y + h - (v - lo) / (hi - lo) * h]); });
    cv.polyline(pts, 2.5, c);
}

/** Tile: label, status dot + word, big value + unit, sparkline under it. */
function tile(cv, G, x, y, w, h, o) {
    panel(cv, G, x, y, w, h, 0, o.acc);
    if (w < 150) {     // narrow (beside the page menu): smaller type, the state as a dot
        // the label shrinks to clear the state dot (wider fonts such as Michroma)
        const lw0 = cv.textWidth(o.label, 13, { font: 'bold', spacing: 0.2 }), avail = w - 40;
        cv.text(o.label, x + 12, y + 26, lw0 > avail ? Math.max(9, 13 * avail / lw0) : 13, DIM, { font: 'bold', spacing: 0.2 });
        if (o.state) cv.circle(x + w - 14, y + 21, 5, o.stateColour);
        // the value fits the tile with its unit beside it; when that would make it too small, the unit goes under it
        const fit = (room) => Math.min(40, Math.floor(40 * room / Math.max(1, cv.textWidth(o.value, 40, { font: 'num' }))));
        const uw = o.unit ? cv.textWidth(o.unit, 15, { font: 'bold' }) : 0, side = fit(w - 24 - (uw ? uw + 6 : 0));
        const inline = !o.unit || side >= 30, vs = inline ? side : fit(w - 24);
        const vw = cv.text(o.value, x + 12, y + 72, vs, o.colour || CREAM, { font: 'num' });
        if (o.unit && inline) cv.text(o.unit, x + 16 + vw, y + 72, 15, DIM, { font: 'bold' });
        else if (o.unit) cv.text(o.unit, x + 12, y + 92, 14, DIM, { font: 'bold' });
        if (h > 130) spark(cv, G, o.hist, x + 12, y + h - 34, w - 24, 20, GOLD);
        return;
    }
    label(cv, o.label, x + 20, y + 32);
    if (o.state) {
        const sw = cv.textWidth(o.state, 16, { font: 'bold' });
        cv.circle(x + w - 34 - sw, y + 26, 5, o.stateColour);
        cv.text(o.state, x + w - 24, y + 32, 16, DIM, { align: 'right', font: 'bold' });
    }
    const vw = cv.text(o.value, x + 20, y + 96, 60, o.colour || CREAM, { font: 'num' });
    cv.text(o.unit, x + 28 + vw, y + 96, 22, DIM, { font: 'bold' });
    spark(cv, G, o.hist, x + 20, y + 106, w - 44, 24, GOLD);
}

function drawRails(cv, t, d, o) {
    const G = o.G, pl = cv.place;
    if (o.full === false || !pl || !pl.full || !(pl.scale > 0)) return;
    const ext = Math.max(0, Math.min(200, cv.extra || 0));
    const W = Math.floor(pl.w / pl.scale), mL = Math.floor(pl.ox / pl.scale), mR = W - mL - 1600;
    const minR = o.side ? 100 : 180;     // beside the page menu: the room on the right is narrower
    if (mL < 180 && mR < minR) return;
    cv.xf(pl.scale, 0, pl.oy);
    const top = G.TOP, bot = G.BOTTOM + ext, h = bot - top;
    const bg = (x, w) => {
        const L = G.layer('qm.rail.' + w + 'x' + h, w, h, (c) => {
            c.fillRect(0, 0, w, h, '#020409');     // black, as every page
        });
        cv.blit(L, x, top);
    };
    const stack = (x, w, items) => {
        const gap = 14, n = items.length, th = (h - 16 - gap * (n - 1)) / n;
        items.forEach((it, i) => tile(cv, G, x, top + 8 + i * (th + gap), w, th, it));
    };
    const b = o.P(d.boostActual), max = o.boostMax;
    const source=key=>d.freshness && d.freshness[key] && d.freshness[key].source;
    const boostHistory=()=>sample('rail.boostActual', b, o.pU+'/'+source('boostActual'));
    if (mL >= 180 && !o.side) {
        bg(0, mL);
        const gr = Policy.reported(o.gearText(d));
        stack(20, mL - 40, [
            { label: 'BOOST', value: G.isNum(b) ? G.fmt(b, o.pDec) : '--', unit: o.pU, colour: G.isNum(b) && b >= max * 0.85 ? RED : GOLD, hist: boostHistory() },
            { label: 'RPM', value: G.isNum(d.rpm) ? G.fmt(Math.round(d.rpm / 10) * 10, 0) : '--', unit: '', colour: G.isNum(d.rpm) && d.rpm >= o.red ? RED : CREAM, hist: sample('rail.rpm', d.rpm) },
            { label: 'GEAR', value: gr ? String(gr.num || gr.letter) : '-', unit: '', colour: GOLD, hist: [] },
        ]);
    }
    if (mR >= minR) {
        const x = W - mR;
        bg(x, mR);
        const temp = (name, v, warn, key) => ({
            label: name, value: G.isNum(v) ? G.fmt(o.T(v), 0) : '--', unit: o.tU, colour: G.isNum(v) && v >= warn ? RED : CREAM,
            state: !G.isNum(v) ? 'NO DATA' : v >= warn ? 'HOT' : v < 50 ? 'COLD' : 'OK', stateColour: !G.isNum(v) ? DIM : v >= warn ? RED : v < 50 ? '#5aa9ff' : GREEN,
            hist: sample('rail.' + name, v, source(key)),
        });
        const items = [temp('OIL', d.oil, 120, 'oil'), temp('COOLANT', d.coolant, 110, 'coolant'), temp('EGS OIL', d.egs, 115, 'egs')];
        if (o.side) {     // beside the page menu: boost too, the room's narrow and tall
            items.unshift({ label: 'BOOST', value: G.isNum(b) ? G.fmt(b, o.pDec) : '--', unit: o.pU, colour: G.isNum(b) && b >= max * 0.85 ? RED : GOLD, hist: boostHistory() });
            stack(x + 10, mR - 20, items);
        } else stack(x + 20, mR - 40, items);
    }
    cv.xf();
    return mR >= minR;
}

module.exports = Object.assign({registerTheme, drawRails, resetRails, QM_GOLD, QM_MSPORT}, require("./hezified_layout"));
