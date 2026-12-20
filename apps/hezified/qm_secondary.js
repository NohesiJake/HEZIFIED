'use strict';
/** Shared HEZIFIED secondary screen components in logical pixels. */
const C = { surface: '#101d2b', raised: '#142537', edge: '#294159', muted: '#9eb4c6', blue: '#0088ff', sky: '#8acaff', cold: '#40d6f7', amber: '#ffb44b', red: '#ff435a', green: '#39d995' };
const LABEL = { font: 'bold', spacing: .4 };
const num = (v) => typeof v === 'number' && Number.isFinite(v);
function fit(cv, text, x, y, size, color, width, opts = {}) {
    const value = String(text == null ? '' : text);
    const chosen = Math.max(8, Math.min(size, Math.floor(size * Math.max(0, width) / Math.max(1, cv.textWidth(value, size, opts)))));
    return cv.text(value, x, y, chosen, color, opts);
}
function panel(cv, x, y, w, h, accent = C.blue) {
    cv.roundRect(x, y, w, h, 10, C.surface);
    cv.strokeRoundRect(x, y, w, h, 10, 1, C.edge);
    cv.roundRect(x + 16, y + 2, 48, 3, 1, accent);
}
function heading(cv, title, x, y, width, color = C.muted) {
    return fit(cv, title.toUpperCase(), x, y, 21, color, width, LABEL);
}
function badge(cv, text, x, y, w, color) {
    const opts = { font: 'bold', spacing: .3, align: 'center' };
    cv.roundRect(x, y, w, 24, 5, C.raised);
    cv.fillRect(x + 4, y + 5, 2, 14, color);
    fit(cv, text, x + w / 2 + 3, y + 17, 15, color, w - 16, opts);
}
function value(cv, text, unit, x, y, w, preferred, color, unitColor = C.muted) {
    const opts = { font: 'num' }, s = String(text), u = unit || '', us = Math.max(14, Math.min(29, Math.round(preferred * .34)));
    const unitWidth = u ? cv.textWidth(u, us) + 8 : 0;
    const size = Math.max(14, Math.min(preferred, Math.floor(preferred * Math.max(1, w - unitWidth) / Math.max(1, cv.textWidth(s, preferred, opts)))));
    const tw = cv.text(s, x, y, size, color, opts);
    if (u) cv.text(u, x + tw + 8, y, us, unitColor);
    return size;
}
/** Draw history only across consecutive valid points; gaps stay blank and do not imply zero. */
function trace(cv, series, color, x, y, w, h, range) {
    if (!Array.isArray(series) || series.length < 2 || h < 8) return;
    let lo = Infinity, hi = -Infinity;
    if (range && num(range[0]) && num(range[1])) {
        lo = range[0]; hi = range[1];
    } else {
        for (const sample of series) {
            if (!num(sample)) continue;
            lo = Math.min(lo, sample); hi = Math.max(hi, sample);
        }
        if (lo === Infinity) return;
    }
    if (hi - lo < 1e-8) { lo--; hi++; }
    let run = [];
    const flush = () => { if (run.length > 1) cv.polyline(run, 1.7, color); run = []; };
    // Indexed iteration sees holes in a sparse series as missing samples.
    for (let i = 0; i < series.length; i++) {
        const v = series[i];
        if (!num(v)) { if (run.length) flush(); continue; }
        const fraction = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
        run.push([x + i / Math.max(1, series.length - 1) * w, y + h - fraction * h]);
    }
    flush();
}
function stateFor(g, has) {
    if (!has) return { text: g.status && g.status !== 'VALID' ? g.status : 'UNAVAILABLE', color: g.status === 'STALE' || g.status === 'INVALID' ? C.amber : C.muted };
    const zones = (g.zones || []).filter(z => g.value >= z.from && g.value <= z.to);
    const zone = zones[zones.length - 1];
    if (zone && zone.color === 'crit') return { text: 'CHECK', color: C.red };
    if (zone && zone.color === 'warn') return { text: 'CAUTION', color: C.amber };
    if (zone && zone.color === 'cold') return { text: 'COLD', color: C.cold };
    return { text: 'READING', color: C.sky };
}
function digitBand(g) {
    const state=stateFor(g, num(g.value) && (g.status == null || g.status === 'VALID'));
    return g.unit + '|' + state.text + (g.value===0 ? '|zero' : '');
}
function stat(cv, t, G, r, g) {
    const has = num(g.value) && (g.status == null || g.status === 'VALID');
    const { x, y, w, h } = r, pad = 18, state = stateFor(g, has);
    const reading = has ? (g.text == null ? String(g.value) : g.text) :
        g.status==='STALE' && g.text==='PAUSED' ? 'PAUSED' : '--';
    panel(cv, x, y, w, h, state.color);
    const bw = Math.min(126, Math.round(w * .34));
    heading(cv, g.label, x + pad, y + 36, w - pad * 2 - bw - 10);
    badge(cv, state.text, x + w - pad - bw, y + 16, bw, state.color);
    const rawColor = has ? G.zoneColor(t, g, g.value, g.valueColor || t.text) : t.dim;
    const vColor = state.text === 'CHECK' || state.text === 'CAUTION' ? state.color : rawColor;
    value(cv, reading, g.unit, x + pad, y + h * .57, w - pad * 2, w > 500 && h > 210 ? 96 : h > 210 ? 82 : h > 145 ? 58 : 40, vColor);
    const traceTop = y + h * .69, traceHeight = h - (traceTop - y) - 43;
    if (traceHeight >= 15) {
        cv.line(x + pad, traceTop + traceHeight, x + w - pad, traceTop + traceHeight, 1, C.edge);
        trace(cv, g.history || [], state.color, x + pad, traceTop, w - pad * 2, traceHeight);
    }
    if (g.sub) fit(cv, g.sub, x + pad, y + h - 16, 19, C.muted, w - pad * 2);
}
/** Keep buttons visible on the software recorder; native renderer still delegates pressed/focus behavior to the kit. */
function button(cv, G, t, x, y, w, h, label, run, options = {}) {
    if (cv.own) return G.button(cv, t, x, y, w, h, label, run, options);
    if (options.confirm) {
        const own = cv.own; cv.own = true;
        try { return G.button(cv, t, x, y, w, h, label, run, options); } finally { cv.own = own; }
    }
    cv.roundRect(x, y, w, h, 6, C.raised);
    cv.strokeRoundRect(x, y, w, h, 6, 1, options.primary ? C.blue : C.edge);
    fit(cv, label, x + w / 2, y + h * .67, Math.min(21, Math.round(h * .42)), options.busy ? t.dim : t.text, w - 12, { font: 'bold', align: 'center' });
    if (run && !options.busy && typeof cv.target === 'function') cv.target(x, y, w, h, run, options.key || label, 6);
    return w;
}
module.exports = { C, LABEL, fit, panel, heading, badge, value, trace, stat, button, digitBand };
