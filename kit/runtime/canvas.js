'use strict';
/**
 * canvas.js - tiny anti-aliased RGBA canvas that encodes to PNG.
 *
 * Pure JavaScript (node 8 on the head unit has no native canvas). Apps draw
 * their gauges into a Canvas, write the PNG into rhmiData/ and hand the file
 * to the HMI (see mgu.js Screen.setImage). Coordinates are pixels, angles are
 * degrees clockwise from 12 o'clock (gauge convention).
 */
const zlib = require('zlib');
const fonts = require('./fonts');
const { t } = require('./i18n');

/* ---------- colours ---------- */
const cache = Object.create(null);
function rgba(c) {
    if (Array.isArray(c)) return c.length === 4 ? c : [c[0], c[1], c[2], 255];
    if (cache[c]) return cache[c];
    let s = String(c).replace('#', '');
    if (s.length === 3) s = s.split('').map((x) => x + x).join('');
    const v = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16),
        s.length >= 8 ? parseInt(s.slice(6, 8), 16) : 255];
    cache[c] = v;
    return v;
}
function mix(a, b, t) {
    a = rgba(a); b = rgba(b);
    return [0, 1, 2, 3].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}
function withAlpha(c, a) { const v = rgba(c); return [v[0], v[1], v[2], Math.round(a * 255)]; }

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Signed distance from (dx, dy) (relative to the centre) to a rounded rect of half size hw, hh, radius r. */
function rrDist(dx, dy, hw, hh, r) {
    const qx = Math.abs(dx) - (hw - r), qy = Math.abs(dy) - (hh - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Colour at position f (0..1) of a ramp [c0, c1, ...] (evenly spaced stops). */
function ramp(stops, f) {
    if (stops.length === 1) return rgba(stops[0]);
    const x = clamp01(f) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x));
    return mix(stops[i], stops[i + 1], x - i);
}
const RAD = Math.PI / 180;

/* per-glyph column tables for Canvas._blit (grown on demand, reused: no allocation per glyph) */
const GLYPH_COLS = { cap: 0, ix: null, fx: null, ofx: null, c0: null, c1: null };
function glyphCols(n) {
    const cap = Math.max(64, n);
    GLYPH_COLS.cap = cap; GLYPH_COLS.ix = new Int32Array(cap); GLYPH_COLS.fx = new Float64Array(cap);
    GLYPH_COLS.ofx = new Float64Array(cap); GLYPH_COLS.c0 = new Uint8Array(cap); GLYPH_COLS.c1 = new Uint8Array(cap);
}

class Canvas {
    constructor(w, h) {
        this.w = w | 0; this.h = h | 0;
        this.d = new Uint8Array(this.w * this.h * 4);
    }

    clear(c) {
        const v = rgba(c || [0, 0, 0, 0]);
        // one pixel, then doubling copies: a few memcpys instead of 4 writes per pixel
        const d = this.d, n = d.length;
        if (!n) return this;
        d[0] = v[0]; d[1] = v[1]; d[2] = v[2]; d[3] = v[3];
        for (let len = 4; len < n; len *= 2) d.copyWithin(len, 0, Math.min(len, n - len));
        return this;
    }

    /** Draw an opaque RGBA image (sw x sh bytes) scaled into x, y, w, h, nearest pixel. */
    drawImage(src, sw, sh, x, y, w, h) {
        const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
        const x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
        if (x1 <= x0 || y1 <= y0) return this;
        const d = this.d, fx = sw / w, fy = sh / h;
        for (let py = y0; py < y1; py++) {
            const sy = Math.min(sh - 1, ((py - y + 0.5) * fy) | 0) * sw;
            let di = (py * this.w + x0) * 4;
            for (let px = x0; px < x1; px++, di += 4) {
                const si = (sy + Math.min(sw - 1, ((px - x + 0.5) * fx) | 0)) * 4;
                d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = 255;
            }
        }
        return this;
    }

    /**
     * Draw another canvas (a pre-drawn layer) at (x, y), alpha-blended. Fully
     * transparent pixels are skipped and opaque ones copied, so blitting a cached
     * layer costs far less than drawing it again.
     */
    blit(src, x, y) {
        x = Math.round(x); y = Math.round(y);
        const sw = src.w, d = this.d, s = src.d;
        const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.w, x + sw), y1 = Math.min(this.h, y + src.h);
        // Large, flat software panels (notably an empty Fuel page) repeat
        // identical translucent-over-opaque pairs across most of each row.
        // Only compare packed words for equality, independent of byte order.
        if (x1 - x0 >= 1024 && y1 - y0 >= 320 && s.buffer !== d.buffer &&
            s instanceof Uint8Array && !(s.byteOffset % 4) && !(d.byteOffset % 4)) {
            const mid = ((Math.floor((y0 + y1) / 2) - y) * sw + Math.floor((x0 + x1) / 2) - x) * 4;
            const at = (Math.floor((y0 + y1) / 2) * this.w + Math.floor((x0 + x1) / 2)) * 4;
            // Leave detailed full-screen artwork on the ordinary path.
            const flat = (bytes, start) => {
                for (let k = 0; k < 32; k++) if (bytes[start + k] !== bytes[start + k + 4]) return false;
                return true;
            };
            if (s[mid + 3] > 0 && s[mid + 3] < 255 && flat(s, mid) && flat(d, at))
                return this._flatBlit(src, x, y, x0, y0, x1, y1);
        }
        const px = [0, 0, 0, 255];
        for (let py = y0; py < y1; py++) {
            let si = ((py - y) * sw + (x0 - x)) * 4, di = (py * this.w + x0) * 4;
            for (let qx = x0; qx < x1; qx++, si += 4, di += 4) {
                const a = s[si + 3];
                if (a === 0) continue;
                if (a === 255) { d[di] = s[si]; d[di + 1] = s[si + 1]; d[di + 2] = s[si + 2]; d[di + 3] = 255; continue; }
                // translucent over an opaque pixel (panels over the background - most of every frame):
                // _blend's maths with da = 1, inlined - same result without a call per pixel
                if (d[di + 3] === 255) {
                    const sa = a / 255, k = 1 - sa;
                    d[di] = s[si] * sa + d[di] * k; d[di + 1] = s[si + 1] * sa + d[di + 1] * k; d[di + 2] = s[si + 2] * sa + d[di + 2] * k;
                    continue;
                }
                px[0] = s[si]; px[1] = s[si + 1]; px[2] = s[si + 2]; px[3] = a;
                this._blend(qx, py, px, 1);
            }
        }
        return this;
    }

    _flatBlit(src, x, y, x0, y0, x1, y1) {
        const d = this.d, s = src.d;
        const from = new Uint32Array(s.buffer, s.byteOffset, src.w * src.h);
        const to = new Uint32Array(d.buffer, d.byteOffset, this.w * this.h);
        const px = [0, 0, 0, 0];
        for (let py = y0; py < y1; py++) {
            let i = (py - y) * src.w + x0 - x, j = py * this.w + x0;
            const end = j + x1 - x0;
            while (j < end) {
                const a = s[4 * i + 3];
                if (a === 255) to[j] = from[i];
                else if (a) {
                    const fg = from[i], bg = to[j];
                    px[0] = s[4 * i]; px[1] = s[4 * i + 1]; px[2] = s[4 * i + 2]; px[3] = a;
                    this._blend(j - py * this.w, py, px, 1);
                    const result = to[j];
                    while (j + 1 < end && from[i + 1] === fg && to[j + 1] === bg) {
                        i++; j++; to[j] = result;
                    }
                }
                i++; j++;
            }
        }
        return this;
    }

    /** Copy an opaque canvas to (x, y) row by row (no blending: memcpy per row), clipped. */
    copyRows(src, x, y) {
        x = Math.round(x); y = Math.round(y);
        const x0 = Math.max(0, x), x1 = Math.min(this.w, x + src.w);
        if (x1 <= x0) return this;
        for (let py = Math.max(0, y); py < Math.min(this.h, y + src.h); py++) {
            const s = ((py - y) * src.w + (x0 - x)) * 4;
            this.d.set(src.d.subarray(s, s + (x1 - x0) * 4), (py * this.w + x0) * 4);
        }
        return this;
    }

    /** src-over blend of colour c with coverage cov (0..1) at integer pixel. */
    _blend(x, y, c, cov) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        const sa = (c[3] / 255) * cov;
        if (sa <= 0) return;
        const i = (y * this.w + x) * 4, d = this.d;
        // Premultiplied contributions sum to unit alpha over an opaque pixel.
        if (d[i + 3] === 255 && sa <= 1) {
            const keep = 1 - sa;
            d[i] = c[0] * sa + d[i] * keep;
            d[i + 1] = c[1] * sa + d[i + 1] * keep;
            d[i + 2] = c[2] * sa + d[i + 2] * keep;
            return;
        }
        const da = d[i + 3] / 255;
        const oa = sa + da * (1 - sa);
        if (oa <= 0) return;
        const k = da * (1 - sa);
        d[i] = (c[0] * sa + d[i] * k) / oa;
        d[i + 1] = (c[1] * sa + d[i + 1] * k) / oa;
        d[i + 2] = (c[2] * sa + d[i + 2] * k) / oa;
        d[i + 3] = oa * 255;
    }

    fillRect(x, y, w, h, c) {
        c = rgba(c);
        const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
        if (x1 <= x0 || y1 <= y0 || c[3] === 0) return this;
        const d = this.d, W4 = this.w * 4, r = c[0], g = c[1], b = c[2], ca = c[3] / 255;
        // Only full pixels can be copied. Use the first painted row as the
        // source, preserving Uint8 conversion without a per-fill allocation.
        if (ca === 1 && x0 >= x && x1 <= x + w && y0 >= y && y1 <= y + h && y1-y0 > 1 && x1-x0 >= 8) {
            const start = y0 * W4 + x0 * 4, end = y0 * W4 + x1 * 4;
            for (let i = start; i < end; i += 4) {
                d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
            }
            for (let py = y0 + 1; py < y1; py++) d.copyWithin(py * W4 + x0 * 4, start, end);
            return this;
        }
        // the pixel loop is inlined (no call per pixel); edge pixels get fractional coverage
        for (let py = y0; py < y1; py++) {
            const cy = clamp01(Math.min(py + 1, y + h) - Math.max(py, y));
            let i = py * W4 + x0 * 4;
            for (let px = x0; px < x1; px++, i += 4) {
                const cov = (px === x0 || px === x1 - 1) ? cy * clamp01(Math.min(px + 1, x + w) - Math.max(px, x)) : cy;
                const sa = ca * cov;
                if (sa >= 1) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; continue; }
                if (sa <= 0) continue;
                if (d[i + 3] === 255) {
                    const keep = 1 - sa;
                    d[i] = r * sa + d[i] * keep;
                    d[i + 1] = g * sa + d[i + 1] * keep;
                    d[i + 2] = b * sa + d[i + 2] * keep;
                    continue;
                }
                const da = d[i + 3] / 255, oa = sa + da * (1 - sa), k = da * (1 - sa);
                d[i] = (r * sa + d[i] * k) / oa;
                d[i + 1] = (g * sa + d[i + 1] * k) / oa;
                d[i + 2] = (b * sa + d[i + 2] * k) / oa;
                d[i + 3] = oa * 255;
            }
        }
        return this;
    }

    /** Vertical gradient fill; stops = [[t, colour], ...] with t in 0..1. */
    gradientRect(x, y, w, h, stops) {
        const st = stops.map((s) => [s[0], rgba(s[1])]);
        for (let py = Math.max(0, y | 0); py < Math.min(this.h, y + h); py++) {
            const t = (py - y) / Math.max(1, h - 1);
            let k = 0;
            while (k < st.length - 2 && t > st[k + 1][0]) k++;
            const a = st[k], b = st[Math.min(k + 1, st.length - 1)];
            const tt = b[0] === a[0] ? 0 : clamp01((t - a[0]) / (b[0] - a[0]));
            this.fillRect(x, py, w, 1, mix(a[1], b[1], tt));
        }
        return this;
    }

    /** Anti-aliased rounded rectangle (fill). */
    roundRect(x, y, w, h, r, c) {
        c = rgba(c);
        r = Math.min(r, w / 2, h / 2);
        const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
        // Only skip pixels guaranteed fully inside the straight middle.
        // Retain signed-distance coverage on borders and all translucent fills.
        const left = Math.max(x0, Math.ceil(x + r + 1)), right = Math.min(x1, Math.floor(x + w - r - 1));
        const solid = c[3] === 255 && r >= 0 && right - left >= 32;
        const d = this.d;
        let source = -1;
        for (let py = y0; py < y1; py++) {
            const span = solid && py >= y + 1 && py + 2 <= y + h;
            if (span) {
                const start = (py * this.w + left) * 4, bytes = (right - left) * 4;
                if (source < 0) {
                    source = start;
                    d[start] = c[0]; d[start+1] = c[1]; d[start+2] = c[2]; d[start+3] = 255;
                    for (let n = 4; n < bytes; n *= 2) d.copyWithin(start+n, start, start+Math.min(n, bytes-n));
                } else d.copyWithin(start, source, source+bytes);
            }
            for (let px = x0; px < x1; px++) {
                if (span && px === left) { px = right - 1; continue; }
                const cx = px + 0.5, cy = py + 0.5;
                const dist = rrDist(cx - (x + w / 2), cy - (y + h / 2), w / 2, h / 2, r);
                const cov = clamp01(0.5 - dist);
                if (cov > 0) this._blend(px, py, c, cov);
            }
        }
        return this;
    }

    /** Rounded-rectangle outline of the given stroke width. */
    strokeRoundRect(x, y, w, h, r, width, c) {
        c = rgba(c);
        r = Math.min(r, w / 2, h / 2);
        const x0 = Math.max(0, Math.floor(x - 1)), y0 = Math.max(0, Math.floor(y - 1));
        const x1 = Math.min(this.w, Math.ceil(x + w + 1)), y1 = Math.min(this.h, Math.ceil(y + h + 1));
        // Inside the inner edge coverage is exactly zero, including on alpha layers.
        const pad = Math.max(r, width) + 1;
        const left = Math.max(x0, Math.ceil(x + pad)), right = Math.min(x1, Math.floor(x + w - pad));
        for (let py = y0; py < y1; py++) {
            const span = r >= 0 && width >= 0 && right > left && py >= y + width + 1 && py + width + 2 <= y + h;
            for (let px = x0; px < x1; px++) {
                if (span && px === left) { px = right - 1; continue; }
                const cx = px + 0.5, cy = py + 0.5;
                const dist = rrDist(cx - (x + w / 2), cy - (y + h / 2), w / 2, h / 2, r);      // <0 inside
                const cov = clamp01(0.5 - dist) * clamp01(dist + width + 0.5);
                if (cov > 0) this._blend(px, py, c, cov);
            }
        }
        return this;
    }

    /**
     * Rounded card with a vertical gradient (stops as gradientRect). Only the
     * corner squares are shaded per pixel, so it costs about as much as a fillRect.
     */
    card(x, y, w, h, r, stops) {
        const st = stops.map((v) => [v[0], rgba(v[1])]);
        r = Math.min(r, w / 2, h / 2);
        const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(this.h, Math.ceil(y + h));
        for (let py = y0; py < y1; py++) {
            const t = (py - y) / Math.max(1, h - 1);
            let k = 0;
            while (k < st.length - 2 && t > st[k + 1][0]) k++;
            const a = st[k], b = st[Math.min(k + 1, st.length - 1)];
            const c = mix(a[1], b[1], b[0] === a[0] ? 0 : clamp01((t - a[0]) / (b[0] - a[0])));
            const cy = py + 0.5;
            const inCorner = cy < y + r || cy > y + h - r;
            if (!inCorner) { this.fillRect(x, py, w, 1, c); continue; }
            const qy = Math.max(Math.abs(cy - (y + h / 2)) - (h / 2 - r), 0);
            const covY = clamp01(Math.min(py + 1, y + h) - Math.max(py, y));
            this.fillRect(x + r, py, w - 2 * r, covY, c);
            for (const [ex0, ex1] of [[x, x + r], [x + w - r, x + w]]) {
                for (let px = Math.max(0, Math.floor(ex0)); px < Math.min(this.w, Math.ceil(ex1)); px++) {
                    const qx = Math.max(Math.abs(px + 0.5 - (x + w / 2)) - (w / 2 - r), 0);
                    const cov = clamp01(0.5 - (Math.sqrt(qx * qx + qy * qy) - r)) * covY;
                    if (cov > 0) this._blend(px, py, rgba(c), cov);
                }
            }
        }
        return this;
    }

    /**
     * Rounded bar filled with a horizontal colour ramp. The ramp spans
     * spanX..spanX+spanW (default the bar itself), so a partly filled bar
     * keeps the colours of its position on the scale.
     */
    rampRect(x, y, w, h, r, stops, spanX, spanW) {
        if (w <= 0 || h <= 0) return this;
        r = Math.min(r, w / 2, h / 2);
        const sx = spanX == null ? x : spanX, sw = Math.max(1, spanW == null ? w : spanW);
        const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
        const col = [];
        for (let px = x0; px < x1; px++) col.push(ramp(stops, (px + 0.5 - sx) / sw));
        for (let py = y0; py < y1; py++) {
            for (let px = x0; px < x1; px++) {
                const cov = clamp01(0.5 - rrDist(px + 0.5 - (x + w / 2), py + 0.5 - (y + h / 2), w / 2, h / 2, r));
                if (cov > 0) this._blend(px, py, col[px - x0], cov);
            }
        }
        return this;
    }

    /** Filled circle. */
    circle(cx, cy, r, c) { return this.arc(cx, cy, 0, r, 0, 360, c); }

    /**
     * Annulus sector (ring segment) from angle a0 to a1 (degrees, clockwise
     * from 12 o'clock), radii r0..r1. opts.round = round end caps.
     * opts.ramp = [c0, c1, ...] colours the ring by angle instead of c, spread
     * over opts.rampFrom..opts.rampTo (default a0..a1; rampTo < rampFrom runs it
     * anticlockwise), so a value arc keeps the
     * colour of its position on the scale. opts.skip(py) = [[xa, xb], ...] (in order) or null: row py's pixels
     * xa..xb-1 left untouched (for a caller that copied them in already).
     */
    arc(cx, cy, r0, r1, a0, a1, c, opts) {
        c = rgba(c);
        let lut = null, rf = 0, rs = 1;
        if (opts && opts.ramp) {
            rf = opts.rampFrom == null ? Math.min(a0, a1) : opts.rampFrom;
            rs = (opts.rampTo == null ? Math.max(a0, a1) : opts.rampTo) - rf;      // signed span
            if (Math.abs(rs) < 1e-6) rs = 1e-6;
            lut = [];
            for (let i = 0; i <= 64; i++) lut.push(ramp(opts.ramp, i / 64));
        }
        if (a1 < a0) { const t = a0; a0 = a1; a1 = t; }
        const full = a1 - a0 >= 360;
        const round = opts && opts.round && !full;
        const rm = (r0 + r1) / 2, hw = (r1 - r0) / 2;
        const capA = [a0 * RAD, a1 * RAD];
        const caps = round ? capA.map((a) => [cx + Math.sin(a) * rm, cy - Math.cos(a) * rm]) : null;
        // bounding box of the sector only (end points + any 90-degree extremes inside it),
        // not the whole circle: a short arc scans a small area
        let bx0 = cx - r1, bx1 = cx + r1, by0 = cy - r1, by1 = cy + r1;
        if (!full) {
            const pts = [];
            [a0, a1].forEach((a) => { const t = a * RAD; [r0, r1].forEach((r) => pts.push([cx + Math.sin(t) * r, cy - Math.cos(t) * r])); });
            for (let k = Math.ceil(a0 / 90) * 90; k <= a1; k += 90) { const t = k * RAD; pts.push([cx + Math.sin(t) * r1, cy - Math.cos(t) * r1]); }
            const pad = round ? (r1 - r0) / 2 + 1 : 1;
            bx0 = Math.min.apply(null, pts.map((p) => p[0])) - pad; bx1 = Math.max.apply(null, pts.map((p) => p[0])) + pad;
            by0 = Math.min.apply(null, pts.map((p) => p[1])) - pad; by1 = Math.max.apply(null, pts.map((p) => p[1])) + pad;
        }
        const x0 = Math.max(0, Math.floor(bx0 - 1)), x1 = Math.min(this.w, Math.ceil(bx1 + 1));
        const y0 = Math.max(0, Math.floor(by0 - 1)), y1 = Math.min(this.h, Math.ceil(by1 + 1));
        const mid = ((a0 + a1) / 2) * RAD, half = ((a1 - a0) / 2) * RAD;
        const skipOf = opts && opts.skip;
        // DEV05 perf P21: per row, the pixels that the radius test below would reject anyway (outside the outer radius, or
        // inside the hole) are never visited. The row limits are conservative (padded), and every pixel still visited goes
        // through the original test, so the result is identical. Canvas.noFast = { arc: true } restores the full scan.
        const prune = !(Canvas.noFast && Canvas.noFast.arc);
        const O2 = (r1 + 1 + 1e-6) * (r1 + 1 + 1e-6), I2 = r0 - 1 - 1e-6 > 0 ? (r0 - 1 - 1e-6) * (r0 - 1 - 1e-6) : 0;
        for (let py = y0; py < y1; py++) {
            const dy = py + 0.5 - cy, sk = skipOf ? skipOf(py) : null;
            let si = 0, xa = x0, xb = x1, ha = 0, hb = 0;
            if (prune) {
                const o2 = O2 - dy * dy;
                if (o2 < 0) continue;
                const L = Math.sqrt(o2);
                xa = Math.max(x0, Math.floor(cx - 0.5 - L)); xb = Math.min(x1, Math.ceil(cx - 0.5 + L) + 1);
                const i2 = I2 - dy * dy;
                if (i2 > 0) { const H = Math.sqrt(i2); ha = Math.floor(cx - 0.5 - H) + 2; hb = Math.ceil(cx - 0.5 + H) - 1; }
            }
            for (let px = xa; px < xb; px++) {
                if (px >= ha && px < hb) { px = hb - 1; continue; }
                if (sk) {
                    while (si < sk.length && sk[si][1] <= px) si++;
                    if (si < sk.length && px >= sk[si][0]) { px = sk[si][1] - 1; continue; }
                }
                const dx = px + 0.5 - cx;
                const dd = Math.sqrt(dx * dx + dy * dy);
                if (dd > r1 + 1 || dd < r0 - 1) continue;
                let cov = clamp01(r1 - dd + 0.5) * (r0 > 0 ? clamp01(dd - r0 + 0.5) : 1);
                if (cov <= 0) continue;
                if (!full) {
                    // angle of the pixel, measured relative to the sector middle
                    let ang = Math.atan2(dx, -dy) - mid;
                    while (ang > Math.PI) ang -= 2 * Math.PI;
                    while (ang < -Math.PI) ang += 2 * Math.PI;
                    const outside = (Math.abs(ang) - half) * Math.max(dd, 1);   // px beyond the edge
                    let v = cov * clamp01(0.5 - outside);
                    if (round && v < 1) {
                        for (const p of caps) {
                            const ex = px + 0.5 - p[0], ey = py + 0.5 - p[1];
                            v = Math.max(v, clamp01(hw - Math.sqrt(ex * ex + ey * ey) + 0.5));
                        }
                    }
                    cov = v;
                }
                if (cov > 0) {
                    if (lut) {
                        // angle travelled from rampFrom in the ramp's direction (0..360)
                        const span = Math.abs(rs);
                        let da = (Math.atan2(dx, -dy) / RAD - rf) * (rs < 0 ? -1 : 1);
                        da = ((da % 360) + 360) % 360;
                        if (da > span + (360 - span) / 2) da -= 360;            // just before the start
                        c = lut[Math.round(clamp01(da / span) * 64)];
                    }
                    this._blend(px, py, c, cov);
                }
            }
        }
        return this;
    }

    /** Anti-aliased thick line with round caps. */
    line(xa, ya, xb, yb, width, c) {
        c = rgba(c);
        const hw = width / 2;
        const x0 = Math.max(0, Math.floor(Math.min(xa, xb) - hw - 1)), x1 = Math.min(this.w, Math.ceil(Math.max(xa, xb) + hw + 1));
        const y0 = Math.max(0, Math.floor(Math.min(ya, yb) - hw - 1)), y1 = Math.min(this.h, Math.ceil(Math.max(ya, yb) + hw + 1));
        const vx = xb - xa, vy = yb - ya, len2 = vx * vx + vy * vy || 1;
        for (let py = y0; py < y1; py++) {
            for (let px = x0; px < x1; px++) {
                const qx = px + 0.5 - xa, qy = py + 0.5 - ya;
                const t = clamp01((qx * vx + qy * vy) / len2);
                const ex = qx - vx * t, ey = qy - vy * t;
                const cov = clamp01(hw - Math.sqrt(ex * ex + ey * ey) + 0.5);
                if (cov > 0) this._blend(px, py, c, cov);
            }
        }
        return this;
    }

    /**
     * Filled convex polygon (quad / triangle), anti-aliased: coverage is the product of each
     * edge's distance ramp (as the GPU renderer does it). pts = [[x,y],...] in either order.
     */
    convex(pts, c) {
        c = rgba(c);
        const n = pts.length;
        let area = 0;
        for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
        if (Math.abs(area) < 1e-6) return this;
        const s = area > 0 ? 1 : -1, E = [];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < n; i++) {
            const a = pts[i], b = pts[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.sqrt(ex * ex + ey * ey);
            if (l > 1e-6) { const nx = -ey / l * s, ny = ex / l * s; E.push([nx, ny, -(nx * a[0] + ny * a[1])]); }
            x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]);
        }
        for (let py = Math.max(0, Math.floor(y0) - 1); py < Math.min(this.h, Math.ceil(y1) + 1); py++) {
            for (let px = Math.max(0, Math.floor(x0) - 1); px < Math.min(this.w, Math.ceil(x1) + 1); px++) {
                const qx = px + 0.5, qy = py + 0.5;
                let cov = 1;
                for (let k = 0; k < E.length && cov > 0; k++) cov *= clamp01(E[k][0] * qx + E[k][1] * qy + E[k][2] + 0.5);
                if (cov > 0) this._blend(px, py, c, cov);
            }
        }
        return this;
    }
    quad(pts, c) { return this.convex(pts, c); }
    triangle(pts, c) { return this.convex(pts, c); }

    /**
     * Any simple polygon (concave too), filled in one pass, anti-aliased: 4 sub-rows a pixel, each span's ends covered
     * by their exact share of a pixel. One shape where pieces drawn side by side would leave hairline seams between
     * them. pts = [[x,y],...] (even-odd).
     */
    fill(pts, c) { return this.fillPolys([pts], c); }
    /**
     * Several polygons as one shape, even-odd over all their edges: polygons side by side (a shape cut into triangles)
     * fill with no seam where they meet. polys = [[[x,y],...],...]
     */
    fillPolys(polys, c) {
        polys = (polys || []).filter((q) => q && q.length >= 3);
        if (!polys.length) return this;
        c = rgba(c);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        polys.forEach((q) => q.forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }));
        const X0 = Math.max(0, Math.floor(x0)), X1 = Math.min(this.w, Math.ceil(x1)), Y0 = Math.max(0, Math.floor(y0)), Y1 = Math.min(this.h, Math.ceil(y1));
        if (X1 <= X0 || Y1 <= Y0) return this;
        const S = 4, acc = new Float32Array(X1 - X0), xs = [];
        const d = this.d, alpha = c[3] / 255, keep = 1 - alpha;
        const red = c[0] * alpha, green = c[1] * alpha, blue = c[2] * alpha;
        const span = (l, r) => {
            l = Math.max(l, X0); r = Math.min(r, X1);
            if (r <= l) return;
            const a = Math.floor(l), b = Math.floor(r);
            if (a === b) { acc[a - X0] += r - l; return; }
            acc[a - X0] += a + 1 - l;
            for (let px = a + 1; px < b; px++) acc[px - X0]++;
            if (r > b) acc[b - X0] += r - b;
        };
        for (let py = Y0; py < Y1; py++) {
            acc.fill(0);
            for (let k = 0; k < S; k++) {
                const sy = py + (k + 0.5) / S;
                xs.length = 0;
                for (const pts of polys) {
                    const n = pts.length;
                    for (let i = 0; i < n; i++) {
                        const a = pts[i], b = pts[(i + 1) % n];
                        if ((a[1] <= sy) !== (b[1] <= sy)) xs.push(a[0] + (sy - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
                    }
                }
                xs.sort((p, q) => p - q);
                for (let j = 0; j + 1 < xs.length; j += 2) span(xs[j], xs[j + 1]);
            }
            let i = (py * this.w + X0) * 4;
            for (let px = X0; px < X1; px++, i += 4) {
                const coverage = acc[px - X0];
                if (coverage >= S && d[i + 3] === 255 && alpha > 0 && alpha <= 1) {
                    d[i] = red + d[i] * keep;
                    d[i + 1] = green + d[i + 1] * keep;
                    d[i + 2] = blue + d[i + 2] * keep;
                } else if (coverage > S * 0.002) {
                    this._blend(px, py, c, Math.min(1, coverage / S));
                }
            }
        }
        return this;
    }

    /**
     * A thick path with round joins and ends, anti-aliased once over the whole path: where its pieces overlap (at a
     * bend) the edge isn't blended twice, so a bend has no bump. pts = [[x,y],...]
     */
    stroke(pts, width, c) {
        if (!pts || pts.length < 2) return this;
        c = rgba(c);
        const hw = width / 2;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        pts.forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
        x0 = Math.max(0, Math.floor(x0 - hw - 1)); x1 = Math.min(this.w, Math.ceil(x1 + hw + 1));
        y0 = Math.max(0, Math.floor(y0 - hw - 1)); y1 = Math.min(this.h, Math.ceil(y1 + hw + 1));
        for (let py = y0; py < y1; py++) {
            for (let px = x0; px < x1; px++) {
                let d2 = Infinity;
                for (let i = 1; i < pts.length; i++) {
                    const xa = pts[i - 1][0], ya = pts[i - 1][1], vx = pts[i][0] - xa, vy = pts[i][1] - ya;
                    const qx = px + 0.5 - xa, qy = py + 0.5 - ya, t = clamp01((qx * vx + qy * vy) / (vx * vx + vy * vy || 1));
                    const ex = qx - vx * t, ey = qy - vy * t;
                    d2 = Math.min(d2, ex * ex + ey * ey);
                }
                const cov = clamp01(hw - Math.sqrt(d2) + 0.5);
                if (cov > 0) this._blend(px, py, c, cov);
            }
        }
        return this;
    }

    /** Polyline (e.g. a history trace). pts = [[x,y],...] */
    polyline(pts, width, c) {
        for (let i = 1; i < pts.length; i++) this.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], width, c);
        return this;
    }

    /** Fill the area under a trace down to baseline y (for sparkline glow). */
    fillUnder(pts, baseY, c) {
        c = rgba(c);
        for (let i = 1; i < pts.length; i++) {
            const [xa, ya] = pts[i - 1], [xb, yb] = pts[i];
            for (let px = Math.floor(xa); px < Math.ceil(xb); px++) {
                const t = xb === xa ? 0 : (px + 0.5 - xa) / (xb - xa);
                const top = ya + (yb - ya) * clamp01(t);
                this.fillRect(px, top, 1, baseY - top, c);
            }
        }
        return this;
    }

    /**
     * Text. font = family name baked by kit/tools/bake_fonts.py ('label', 'num').
     * align: 'left' | 'center' | 'right'; y is the BASELINE.
     * Returns the drawn width in px.
     */
    text(str, x, y, size, c, opts) {
        opts = opts || {};
        const s = opts.literal ? String(str) : t(str);
        const f = fonts.get(opts.font || 'label', size, s);
        if (!f) return 0;
        c = rgba(c);
        const scale = size / f.size;
        const w = fonts.measure(f, s) * scale + (opts.spacing || 0) * Math.max(0, s.length - 1);
        let pen = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
        for (const ch of s) {
            const g = f.glyphs[ch.codePointAt(0)] || f.glyphs[63];
            if (!g) continue;
            const [gx, gy, gw, gh, ox, oy, adv] = g;
            if (gw && gh) this._blit(f, gx, gy, gw, gh, pen + ox * scale, y + oy * scale, scale, c);
            pen += adv * scale + (opts.spacing || 0);
        }
        return w;
    }

    textWidth(str, size, opts) {
        const s = opts && opts.literal ? String(str) : t(str), f = fonts.get((opts && opts.font) || 'label', size, s);
        return f ? fonts.measure(f, s) * (size / f.size) + ((opts && opts.spacing) || 0) * Math.max(0, s.length - 1) : 0;
    }

    /**
     * Blit an alpha glyph from the atlas, scaled (bilinear) and tinted.
     * DEV05 perf P20: the per-column source coordinates (and their weights) are worked out once per glyph instead of once
     * per pixel, rows that read no atlas pixel are skipped, and the opaque-destination blend is inlined with the SAME
     * floating-point expressions as _blend (so the bytes are identical). Set Canvas.noFast = { glyph: true } to use the
     * previous implementation (_blitRef); the default is the fast path.
     */
    _blit(f, gx, gy, gw, gh, dx, dy, scale, c) {
        if (Canvas.noFast && Canvas.noFast.glyph) return this._blitRef(f, gx, gy, gw, gh, dx, dy, scale, c);
        const A = f.alpha, AW = f.atlasW, d = this.d, W = this.w;
        const tw = gw * scale, th = gh * scale;
        const x0 = Math.floor(dx), y0 = Math.floor(dy);
        const pxA = Math.max(0, x0), pxB = Math.min(W, Math.ceil(dx + tw));
        const pyA = Math.max(0, y0), pyB = Math.min(this.h, Math.ceil(dy + th));
        const n = pxB - pxA;
        if (n <= 0 || pyB <= pyA) return;
        if (n > GLYPH_COLS.cap) glyphCols(n);
        const IX = GLYPH_COLS.ix, FX = GLYPH_COLS.fx, OFX = GLYPH_COLS.ofx, C0 = GLYPH_COLS.c0, C1 = GLYPH_COLS.c1;
        const cr = c[0], cg = c[1], cb = c[2], ca = c[3] / 255;
        if (scale === 1) {
            for (let k = 0; k < n; k++) IX[k] = Math.round((pxA + k + 0.5 - dx) / scale - 0.5);
            for (let py = pyA; py < pyB; py++) {
                const sy = (py + 0.5 - dy) / scale - 0.5;
                const ry = Math.round(sy);
                if (!(ry >= 0 && ry < gh)) continue;                        // whole row reads outside the glyph: v = 0
                const rb = (gy + ry) * AW + gx;
                let di = (py * W + pxA) * 4;
                for (let k = 0; k < n; k++, di += 4) {
                    const rx = IX[k];
                    if (!(rx >= 0 && rx < gw)) continue;
                    const v = A[rb + rx];
                    if (v > 0) {
                        const sa = ca * (v / 255);
                        if (sa <= 0) continue;
                        if (d[di + 3] === 255 && sa <= 1) {
                            const keep = 1 - sa;
                            d[di] = cr * sa + d[di] * keep; d[di + 1] = cg * sa + d[di + 1] * keep; d[di + 2] = cb * sa + d[di + 2] * keep;
                        } else this._blend(pxA + k, py, c, v / 255);
                    }
                }
            }
            return;
        }
        for (let k = 0; k < n; k++) {
            const sx = (pxA + k + 0.5 - dx) / scale - 0.5;
            const ix = Math.floor(sx), fx = sx - ix;
            IX[k] = ix; FX[k] = fx; OFX[k] = 1 - fx;
            C0[k] = ix >= 0 && ix < gw ? 1 : 0; C1[k] = ix + 1 >= 0 && ix + 1 < gw ? 1 : 0;
        }
        for (let py = pyA; py < pyB; py++) {
            const sy = (py + 0.5 - dy) / scale - 0.5;
            const iy = Math.floor(sy), fy = sy - iy, ofy = 1 - fy;
            const r0 = iy >= 0 && iy < gh, r1 = iy + 1 >= 0 && iy + 1 < gh;
            if (!r0 && !r1) continue;                                       // no source row: v = 0 for the whole row
            const b0 = (gy + iy) * AW + gx, b1 = b0 + AW;
            let di = (py * W + pxA) * 4;
            for (let k = 0; k < n; k++, di += 4) {
                const c0 = C0[k], c1 = C1[k];
                if (!c0 && !c1) continue;
                const ix = IX[k], fx = FX[k], ofx = OFX[k];
                const v = (r0 && c0 ? A[b0 + ix] : 0) * ofx * ofy + (r0 && c1 ? A[b0 + ix + 1] : 0) * fx * ofy
                    + (r1 && c0 ? A[b1 + ix] : 0) * ofx * fy + (r1 && c1 ? A[b1 + ix + 1] : 0) * fx * fy;
                if (v > 0) {
                    const sa = ca * (v / 255);
                    if (sa <= 0) continue;
                    if (d[di + 3] === 255 && sa <= 1) {
                        const keep = 1 - sa;
                        d[di] = cr * sa + d[di] * keep; d[di + 1] = cg * sa + d[di + 1] * keep; d[di + 2] = cb * sa + d[di + 2] * keep;
                    } else this._blend(pxA + k, py, c, v / 255);
                }
            }
        }
    }

    /** The previous _blit (reference for the fast path; Canvas.noFast.glyph selects it). */
    _blitRef(f, gx, gy, gw, gh, dx, dy, scale, c) {
        // the same sums as a per-pixel lookup helper, with what only changes per row worked out once per row and no
        // function made per pixel (about a fifth of a frame; the pixels are the same)
        const A = f.alpha, AW = f.atlasW;
        const tw = gw * scale, th = gh * scale;
        const x0 = Math.floor(dx), y0 = Math.floor(dy);
        const pxA = Math.max(0, x0), pxB = Math.min(this.w, Math.ceil(dx + tw));
        for (let py = Math.max(0, y0); py < Math.min(this.h, Math.ceil(dy + th)); py++) {
            const sy = (py + 0.5 - dy) / scale - 0.5;
            if (scale === 1) {
                const ry = Math.round(sy), rowOk = ry >= 0 && ry < gh, rb = (gy + ry) * AW + gx;
                for (let px = pxA; px < pxB; px++) {
                    const rx = Math.round((px + 0.5 - dx) / scale - 0.5);
                    const v = rowOk && rx >= 0 && rx < gw ? A[rb + rx] : 0;
                    if (v > 0) this._blend(px, py, c, v / 255);
                }
                continue;
            }
            const iy = Math.floor(sy), fy = sy - iy;
            const r0 = iy >= 0 && iy < gh, r1 = iy + 1 >= 0 && iy + 1 < gh, b0 = (gy + iy) * AW + gx, b1 = b0 + AW;
            for (let px = pxA; px < pxB; px++) {
                const sx = (px + 0.5 - dx) / scale - 0.5;
                const ix = Math.floor(sx), fx = sx - ix;
                const c0 = ix >= 0 && ix < gw, c1 = ix + 1 >= 0 && ix + 1 < gw;
                const v = (r0 && c0 ? A[b0 + ix] : 0) * (1 - fx) * (1 - fy) + (r0 && c1 ? A[b0 + ix + 1] : 0) * fx * (1 - fy)
                    + (r1 && c0 ? A[b1 + ix] : 0) * (1 - fx) * fy + (r1 && c1 ? A[b1 + ix + 1] : 0) * fx * fy;
                if (v > 0) this._blend(px, py, c, v / 255);
            }
        }
    }

    /**
     * Encode as PNG (RGBA, 8 bit). Level 1 (default) is the fastest zlib setting: about
     * half the encode time of level 4 for a slightly larger file.
     */
    png(level) {
        const w = this.w, h = this.h, d = this.d;
        // RGBA rows as they are, copied natively. Packing opaque frames to RGB in a JS loop
        // (832k pixels) took longer on the head unit than the extra quarter of data costs deflate:
        // ~50 ms per frame there; on a PC 9.6 -> 6.1 ms for a 9 % larger file.
        const stride = w * 4 + 1, raw = Buffer.allocUnsafe(stride * h);
        const src = Buffer.from(d.buffer, d.byteOffset, d.length);
        for (let y = 0; y < h; y++) { raw[y * stride] = 0; src.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4); }
        const chunk = (type, body) => {
            const len = Buffer.alloc(4); len.writeUInt32BE(body.length, 0);
            const tb = Buffer.concat([Buffer.from(type, 'ascii'), body]);
            const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(tb) >>> 0, 0);
            return Buffer.concat([len, tb, crc]);
        };
        const ihdr = Buffer.alloc(13);
        ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
        ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;             // 8 bit RGBA
        return Buffer.concat([
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            chunk('IHDR', ihdr),
            chunk('IDAT', zlib.deflateSync(raw, { level: level == null ? 1 : level })),
            chunk('IEND', Buffer.alloc(0)),
        ]);
    }
}

let CRC_T = null;
function crc32(buf) {
    if (!CRC_T) {
        CRC_T = new Int32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            CRC_T[n] = c;
        }
    }
    let c = -1;
    for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return c ^ -1;
}

/**
 * A Canvas of k times the pixels, drawn on in the coordinates of w x h: for a picture the HMI scales
 * up (the home-screen widget), so it stays sharp. Push .canvas.
 */
class ScaledCanvas {
    constructor(w, h, k) { this.w = w; this.h = h; this.k = k; this.canvas = new Canvas(Math.round(w * k), Math.round(h * k)); }
    _pts(pts) { return pts.map((p) => [p[0] * this.k, p[1] * this.k]); }
    clear(c) { this.canvas.clear(c); return this; }
    fillRect(x, y, w, h, c) { const k = this.k; this.canvas.fillRect(x * k, y * k, w * k, h * k, c); return this; }
    gradientRect(x, y, w, h, stops) { const k = this.k; this.canvas.gradientRect(x * k, y * k, w * k, h * k, stops); return this; }
    roundRect(x, y, w, h, r, c) { const k = this.k; this.canvas.roundRect(x * k, y * k, w * k, h * k, r * k, c); return this; }
    strokeRoundRect(x, y, w, h, r, width, c) { const k = this.k; this.canvas.strokeRoundRect(x * k, y * k, w * k, h * k, r * k, width * k, c); return this; }
    card(x, y, w, h, r, stops) { const k = this.k; this.canvas.card(x * k, y * k, w * k, h * k, r * k, stops); return this; }
    rampRect(x, y, w, h, r, stops, spanX, spanW) {
        const k = this.k;
        this.canvas.rampRect(x * k, y * k, w * k, h * k, r * k, stops, spanX === undefined ? spanX : spanX * k, spanW === undefined ? spanW : spanW * k);
        return this;
    }
    circle(cx, cy, r, c) { return this.arc(cx, cy, 0, r, 0, 360, c); }
    arc(cx, cy, r0, r1, a0, a1, c, opts) { const k = this.k; this.canvas.arc(cx * k, cy * k, r0 * k, r1 * k, a0, a1, c, opts); return this; }
    line(xa, ya, xb, yb, width, c) { const k = this.k; this.canvas.line(xa * k, ya * k, xb * k, yb * k, width * k, c); return this; }
    convex(pts, c) { this.canvas.convex(this._pts(pts), c); return this; }
    quad(pts, c) { return this.convex(pts, c); }
    triangle(pts, c) { return this.convex(pts, c); }
    fill(pts, c) { this.canvas.fill(this._pts(pts), c); return this; }
    fillPolys(polys, c) { this.canvas.fillPolys(polys.map((q) => this._pts(q)), c); return this; }
    polyline(pts, width, c) { this.canvas.polyline(this._pts(pts), width * this.k, c); return this; }
    stroke(pts, width, c) { this.canvas.stroke(this._pts(pts), width * this.k, c); return this; }
    fillUnder(pts, baseY, c) { this.canvas.fillUnder(this._pts(pts), baseY * this.k, c); return this; }
    drawImage(src, sw, sh, x, y, w, h) { const k = this.k; this.canvas.drawImage(src, sw, sh, x * k, y * k, w * k, h * k); return this; }
    blit(src, x, y) { return this.drawImage(src.d, src.w, src.h, x, y, src.w, src.h); }
    text(str, x, y, size, c, opts) {
        const k = this.k, o = opts && opts.spacing ? Object.assign({}, opts, { spacing: opts.spacing * k }) : opts;
        return this.canvas.text(str, x * k, y * k, size * k, c, o) / k;
    }
    textWidth(str, size, opts) {
        const k = this.k, o = opts && opts.spacing ? Object.assign({}, opts, { spacing: opts.spacing * k }) : opts;
        return this.canvas.textWidth(str, size * k, o) / k;
    }
    _blit(f, gx, gy, gw, gh, dx, dy, scale, c) { const k = this.k; this.canvas._blit(f, gx, gy, gw, gh, dx * k, dy * k, scale * k, c); }
}

module.exports = { Canvas, ScaledCanvas, rgba, mix, ramp, withAlpha, RAD };
