'use strict';

/** Shared secondary page geometry and typography. Draw-only; no data reads,
 * touch callbacks or controller actions live here. */
const C = {
    panel: '#101d2b', border: '#263b50', card: '#15283b', inset: '#0a1623',
    blue: '#0088ff', blueDeep: '#075693', text: '#eef5fb', dim: '#a6b8ca',
    quiet: '#738ba2', red: '#ff465b', amber: '#ffc16b', green: '#3ddc84',
};
const FONT = { heading: { font: 'bold', spacing: 0.2 }, label: { font: 'bold', spacing: 0.15 } };

function panel(cv, x, y, w, h) {
    cv.roundRect(x, y, w, h, 12, C.border);
    cv.roundRect(x + 1, y + 1, w - 2, h - 2, 11, C.panel);
}

function heading(cv, title, x, y, color) {
    cv.fillRect(x, y - 18, 3, 21, C.blue);
    return cv.text(title, x + 13, y, 20, color || C.text, FONT.heading);
}

function fit(cv, text, size, w, opt, minSize) {
    const s = String(text == null ? '' : text);
    const width = cv.textWidth(s, size, opt);
    return Math.max(minSize || 12, Math.min(size, Math.floor(size * w / Math.max(1, width))));
}

function trim(cv, text, size, w, opt) {
    const original = String(text == null ? '' : text);
    if (cv.textWidth(original, size, opt) <= w) return original;
    let s = original;
    while (s.length > 1 && cv.textWidth(s + '…', size, opt) > w) s = s.slice(0, -1);
    return s + '…';
}

function buttonFace(cv, x, y, w, h, text, color, textColor, size) {
    cv.roundRect(x, y, w, h, 7, C.border);
    cv.roundRect(x + 1, y + 1, w - 2, h - 2, 6, color);
    const opt = Object.assign({ align: 'center' }, FONT.label);
    const s = fit(cv, text, size || 18, w - 20, opt, 11);
    cv.text(trim(cv, text, s, w - 20, opt), x + w / 2, y + h / 2 + s * 0.34, s, textColor, opt);
}

function metric(cv, x, y, w, h, title, value, unit, color) {
    cv.roundRect(x, y, w, h, 7, C.inset);
    const opt = FONT.label;
    cv.text(trim(cv, title, 12, w - 20, opt), x + 10, y + 17, 12, C.dim, opt);
    const v = String(value), u = unit || '', uw = cv.textWidth(u, 13);
    const size = fit(cv, v, Math.min(29, h - 29), w - 24 - uw, opt, 12);
    const baseline = y + h - 10, vw = cv.text(v, x + 10, baseline, size, color || C.text, { font: 'bold' });
    if (u) cv.text(u, x + 14 + vw, baseline, 13, C.dim);
}

module.exports = { C, FONT, panel, heading, fit, trim, buttonFace, metric };
