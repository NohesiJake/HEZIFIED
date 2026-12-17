'use strict';

// HEZIFIED Phantom Blue cockpit. This module draws telemetry supplied by the app;
// it has no diagnostic transport or vehicle-control responsibilities.
const P = {
    bg: '#080d16', panel: '#101b29', inset: '#0c1521', line: '#26394d',
    text: '#e8eef5', dim: '#9eb4c7', blue: '#0088ff', ice: '#64b5ff',
    green: '#41d8a5', amber: '#ffad45', red: '#ff4056', track: '#203249',
};
const ACCENT_PRESETS = { phantom: ['#0088ff', '#64b5ff'], ice: ['#38a8ff', '#8ed7ff'], cobalt: ['#2460e8', '#82acff'] };
function setAccent(name) {
    const accent = ACCENT_PRESETS[name] || ACCENT_PRESETS.phantom;
    P.blue = accent[0]; P.ice = accent[1];
}
const isNum = (v) => typeof v === 'number' && isFinite(v);
const fmt = (v, digits = 0) => isNum(v) ? v.toFixed(digits) : '--';
const clamp = (v) => Math.max(0, Math.min(1, v));
const fraction = (v, max) => isNum(v) && isNum(max) && max > 0 ? clamp(v / max) : 0;
const font = { font: 'bold' };
const num = { font: 'num' };

function text(cv, value, x, y, size, color, opts) {
    return cv.text(String(value), x, y, size, color, opts || font);
}
function fit(cv, value, x, y, size, maxW, color, opts) {
    const w = cv.textWidth(String(value), size, opts || num);
    return text(cv, value, x, y, Math.max(10, Math.floor(size * Math.min(1, maxW / Math.max(1, w)))), color, opts || num);
}
function label(cv, value, x, y, align = 'left') {
    text(cv, value, x, y, 15, P.dim, { font: 'bold', align, spacing: 0.3 });
}
function panel(cv, x, y, w, h) {
    cv.roundRect(x, y, w, h, 13, P.panel);
    cv.strokeRoundRect(x, y, w, h, 13, 1, P.line);
}
function meter(cv, x, y, w, h, value, max, color) {
    cv.roundRect(x, y, w, h, h / 2, P.track);
    const length = w * fraction(value, max);
    if (length > 0) cv.roundRect(x, y, length, h, Math.min(length, h) / 2, color);
}

// The slanted H mark is independent of the original app's crest.
function mark(cv, x, y, size, color = P.ice) {
    const pt = (xx, yy) => [x + size * xx, y + size * yy];
    const shape = (pts) => cv.fill(pts.map(([a, b]) => pt(a, b)), color);
    shape([[.28,.12],[.48,.12],[.29,.88],[.09,.88]]);
    shape([[.72,.12],[.91,.12],[.72,.88],[.52,.88]]);
    shape([[.30,.42],[.74,.42],[.69,.61],[.25,.61]]);
}
function wordmark(cv, x, y, size, align = 'left') {
    text(cv, 'HEZIFIED', x, y, size, P.text, { font: 'mslant', align, spacing: 1.1 });
}
function drawBrand(cv, t, right, G, compact) {
    if (compact) mark(cv, right - 33, 2, 32);
    else wordmark(cv, right, 29, 24, 'right');
}

function rpmColor(rpm, red) {
    const f = fraction(rpm, red);
    return f >= 0.96 ? P.red : f >= 0.82 ? P.amber : P.ice;
}
function revBand(cv, x, y, w, h, rpm, max, red, count) {
    const gap = 5, step = (w + gap) / count, sw = step - gap;
    for (let i = 0; i < count; i++) {
        const threshold = (i + 1) * max / count;
        const on = isNum(rpm) && rpm >= threshold - max / (count * 2);
        const col = rpmColor(threshold, red);
        const inactive = threshold >= red ? '#542934' : P.track;
        cv.roundRect(x + i * step, y, sw, h, 2, on ? col : inactive);
    }
}
function shiftLights(cv, x, y, w, rpm, red) {
    const count = 10, gap = 8, step = (w + gap) / count;
    const f = isNum(rpm) ? clamp((rpm / red - .60) / .40) : 0;
    const atRedline = isNum(rpm) && rpm >= red, flash = (Date.now() % 240) < 120;
    for (let i = 0; i < count; i++) {
        const c = i < 5 ? P.blue : i < 8 ? P.amber : P.red;
        cv.roundRect(x + i * step, y, step - gap, 9, 3, atRedline ? (flash ? P.red : P.track) : i < Math.round(f * count) ? c : P.track);
    }
}

function tempColor(v, hot, cold) {
    return !isNum(v) ? P.dim : v >= hot ? P.red : cold && v < 50 ? P.ice : P.text;
}
function tempRow(cv, x, y, w, name, v, value, unit, hot, cold) {
    label(cv, name, x, y + 19);
    text(cv, fmt(value) + ' ' + unit, x + w, y + 20, 25, tempColor(v, hot, cold), { font: 'num', align: 'right' });
    const state = !isNum(v) ? 'NO DATA' : v >= hot ? 'HOT' : cold && v < 50 ? 'COLD' : 'OK';
    text(cv, state, x + w * .46, y + 19, 12, state === 'OK' ? P.green : tempColor(v, hot, cold), { font: 'bold', align: 'center' });
    const max = name === 'OIL' ? 150 : name === 'COOLANT' ? 125 : name === 'GEARBOX' ? 140 : 80;
    meter(cv, x, y + 31, w, 3, v, max, state === 'HOT' ? P.red : state === 'COLD' ? P.ice : P.blue);
}

let showDrive = false, rightRect = null;
const splitTrace = [];
let splitAt = 0;
function toggleRight() { showDrive = !showDrive; }
function rightIsXdrive() { return showDrive; }
function hitRight(x, y) {
    const r = rightRect;
    return !!(r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

function gCard(cv, x, y, w, h, d, o) {
    const cx = x + w - 57, cy = y + h / 2, r = Math.min(43, h / 2 - 4);
    if (showDrive) {
        label(cv, 'xDRIVE SPLIT', x, y + 16);
        const rear = o.xd && o.xd.rear;
        const nm = o.xd && o.xd.nm, gb = isNum(d.gearbox) ? d.gearbox : d.egs;
        const mode = { _4WD_STANDARD: '4WD', _4WD_ALTERNATIV: '4WD SPORT', _2WD: '2WD' }[d.awd] || '--';
        text(cv, mode, x + w, y + 16, 13, P.ice, { font: 'bold', align: 'right' });
        fit(cv, isNum(rear) ? 'F ' + fmt(100 - rear) + '%  R ' + fmt(rear) + '%' : '--', x, y + 43, 26, w * .61, P.text);
        text(cv, fmt(nm) + ' Nm FRONT', x + w, y + 36, 12, P.dim, { font: 'bold', align: 'right' });
        text(cv, (isNum(nm) ? nm <= 5 ? 'OPEN' : 'LOCKED' : '--') + '  /  ' + fmt(o.T(gb)) + o.tU, x + w, y + 51, 12, P.dim, { font: 'bold', align: 'right' });
        meter(cv, x, y + 56, w * .60, 8, rear, 100, P.ice);
        if (isNum(rear)) {
            const now = Date.now();
            if (now - splitAt >= 250 || now < splitAt) { splitAt = now; splitTrace.push(rear); if (splitTrace.length > 60) splitTrace.shift(); }
            if (splitTrace.length > 1) cv.polyline(splitTrace.map((v, i) => [x + w * .67 + i * w * .32 / 59, y + 66 - v * .12]), 1.7, P.ice);
        }
    } else {
        label(cv, 'G-FORCE', x, y + 17);
        const valid = isNum(d.gLat) && isNum(d.gLong);
        text(cv, valid ? fmt(Math.hypot(d.gLat, d.gLong), 2) + ' g' : '--', x, y + 49, 30, P.text, num);
        if (isNum(o.peakG)) text(cv, 'PEAK ' + fmt(o.peakG, 2), x, y + 66, 12, P.dim, font);
        if (r > 0) {
            cv.arc(cx, cy, r - 1, r + 1, 0, 360, P.line);
            cv.arc(cx, cy, r / 2 - 1, r / 2 + 1, 0, 360, P.line);
            cv.line(cx - r, cy, cx + r, cy, 1, P.line);
            cv.line(cx, cy - r, cx, cy + r, 1, P.line);
            if (valid) {
                const dx = Math.max(-1, Math.min(1, d.gLat / 1.5));
                const dy = Math.max(-1, Math.min(1, d.gLong / 1.5)) * (o.flipLong ? -1 : 1);
                const scale = Math.max(1, Math.hypot(dx, dy));
                cv.circle(cx + dx / scale * (r - 5), cy - dy / scale * (r - 5), 5, P.ice);
            }
        }
    }
    text(cv, showDrive ? 'TAP: G-FORCE' : 'TAP: xDRIVE', x, y + h - 3, 12, P.ice, font);
}

function pedal(cv, x, y, w, name, value, max, display, colour) {
    label(cv, name, x, y + 19);
    text(cv, display, x + w, y + 19, 22, P.text, { font: 'num', align: 'right' });
    meter(cv, x, y + 27, w, 9, value, max, colour);
}

function drawPhantom(cv, t, d, o) {
    const G = o.G, pl = cv.place, left = Math.max(0, o.left || 0);
    const full = o.full !== false && pl && pl.full && pl.scale > 0;
    const extra = full ? Math.max(0, Math.min(200, cv.extra || 0)) : 0;
    const W = full ? Math.max(1600, Math.floor(pl.w / pl.scale) - left) : 1600;
    const y = G.TOP, bottom = G.BOTTOM + extra;
    if (full) cv.xf(pl.scale, left * pl.scale, pl.oy + (o.dy || 0) * pl.scale);
    try {
        cv.fillRect(0, y, W, bottom - y, P.bg);
        const edge = 25, gap = 14, width = W - edge * 2;
        const rpm = d.rpm, max = isNum(o.max) && o.max > 0 ? o.max : 8000;
        const red = isNum(o.red) && o.red > 0 ? o.red : 7000;
        mark(cv, edge, y + 6, 34);
        wordmark(cv, edge + 43, y + 28, 26);
        label(cv, 'PHANTOM', W / 2, y + 27, 'center');
        if (isNum(o.coldLimit)) text(cv, 'COLD LIMIT ' + fmt(o.coldLimit), W * .69, y + 26, 14, P.amber, { font: 'bold', align: 'center' });
        label(cv, 'RPM', W - edge - 159, y + 26, 'right');
        text(cv, fmt(isNum(rpm) ? Math.round(rpm / 10) * 10 : rpm), W - edge, y + 29, 31, rpmColor(rpm, red), { font: 'num', align: 'right' });
        revBand(cv, edge, y + 42, width, 23, rpm, max, red, 32);
        if (isNum(o.coldLimit)) cv.fillRect(edge + width * fraction(o.coldLimit, max), y + 38, 3, 31, P.amber);
        for (let n = 0; n <= max; n += 1000) {
            const px = edge + width * n / max;
            cv.fillRect(px - .5, y + 70, 1, 6, P.line);
            text(cv, String(n / 1000), px, y + 93, 17, n >= red ? P.red : P.dim, { font: 'num', align: n === 0 ? 'left' : n === max ? 'right' : 'center' });
        }

        const cy = y + 109, ch = bottom - cy - 64;
        const lw = Math.round(width * .255), rw = Math.round(width * .275);
        const lx = edge, rx = W - edge - rw, mx = lx + lw + gap, mw = rx - gap - mx;
        panel(cv, lx, cy, lw, ch); panel(cv, mx, cy, mw, ch); panel(cv, rx, cy, rw, ch);

        // Engine data, with a measured boost value and a target marker if available.
        const b = o.P(d.boost), target = o.P(d.boostTarget), peak = o.P(o.peakBoost);
        const bx = lx + 20, bw = lw - 40;
        label(cv, 'BOOST', bx, cy + 31);
        label(cv, o.pU.toUpperCase(), lx + lw - 20, cy + 31, 'right');
        fit(cv, fmt(b, o.pDec), bx, cy + 108, 71, bw, isNum(b) && b >= o.boostMax * .9 ? P.red : P.ice);
        meter(cv, bx, cy + 122, bw, 12, b, o.boostMax, P.blue);
        if (isNum(target)) cv.fillRect(bx + bw * fraction(target, o.boostMax) - 1, cy + 117, 2, 22, P.text);
        if (isNum(peak)) cv.fillRect(bx + bw * fraction(peak, o.boostMax) - 1, cy + 122, 2, 12, P.ice);
        text(cv, 'TARGET ' + fmt(target, o.pDec), bx, cy + 159, 14, P.dim, font);
        text(cv, 'PEAK ' + fmt(peak, o.pDec), lx + lw - 20, cy + 159, 14, P.dim, { font: 'bold', align: 'right' });
        const valueY = cy + ch - 20, sw = bw / 3;
        cv.fillRect(bx, valueY - 66, bw, 1, P.line);
        [[o.powerEstimated ? 'POWER CALC' : 'POWER', o.power, o.powerU, 0, o.peakPower, o.powerMax], ['TORQUE', o.torque, o.torqueU, 0, o.peakTorque, o.torqueMax], ['LAMBDA', d.lambda, '', 2, null, 1.25]].forEach(([name, v, unit, dec, pk, max], i) => {
            const x = bx + i * sw;
            if (i) cv.fillRect(x - 8, valueY - 51, 1, 44, P.line);
            text(cv, name, x, valueY - 42, 12, P.dim, font);
            const lean = name === 'LAMBDA' && isNum(v) && v > 1.05 && isNum(d.boost) && d.boost > .5;
            fit(cv, fmt(v, dec), x, valueY - 12, 31, sw - 13, lean ? P.red : P.text);
            if (unit) text(cv, unit, x, valueY + 4, 12, P.dim, font);
            else if (name === 'LAMBDA') text(cv, !isNum(v) ? 'NO DATA' : v < .95 ? 'RICH' : v > 1.05 ? 'LEAN' : 'OK', x, valueY + 4, 12, lean ? P.red : P.dim, font);
            if (isNum(pk)) text(cv, 'P ' + fmt(pk), x + sw - 14, valueY + 4, 11, P.dim, { font: 'bold', align: 'right' });
            meter(cv, x, valueY + 10, sw - 14, 3, v, max, P.blue);
        });

        // Speed and gear are the largest elements, separated for rapid reading.
        const split = mx + mw * .67, speedX = (mx + split) / 2, gearX = (split + mx + mw) / 2;
        const gear = o.gearText(d), gText = gear ? gear.num || gear.letter : '--';
        shiftLights(cv, mx + 52, cy + 22, mw - 104, rpm, red);
        const labelY = cy + 66, numberY = cy + ch * .73;
        label(cv, 'SPEED', speedX, labelY, 'center');
        label(cv, 'GEAR', gearX, labelY, 'center');
        cv.fillRect(split, cy + 61, 1, ch - 95, P.line);
        fit(cv, fmt(o.V(d.speed)), speedX, numberY, 136, (split - mx) * .86, P.text, { font: 'num', align: 'center' });
        fit(cv, gText, gearX, numberY, 120, (mx + mw - split) * .80, rpmColor(rpm, red), { font: 'gear', align: 'center' });
        label(cv, o.vU.toUpperCase(), speedX, cy + ch - 19, 'center');
        label(cv, gear && gear.est ? 'ESTIMATED' : gear && gear.num ? gear.letter : '', gearX, cy + ch - 19, 'center');

        // Separate thermal rows deliberately use explicit units and missing-value dashes.
        const tx = rx + 19, tw = rw - 38;
        tempRow(cv, tx, cy + 15, tw, 'OIL', d.oil, o.T(d.oil), o.tU, o.oilWarn || 120, true);
        tempRow(cv, tx, cy + 59, tw, 'COOLANT', d.coolant, o.T(d.coolant), o.tU, 110, true);
        tempRow(cv, tx, cy + 103, tw, 'INTAKE', d.iat, o.T(d.iat), o.tU, 60, false);
        const gy = cy + 155, gh = ch - 167;
        gCard(cv, tx, gy, tw, gh, d, o);
        rightRect = full ? { x: rx + left + ((pl.x || 0) - (pl.ox || 0)) / pl.scale, y: gy + (pl.y || 0) / pl.scale, w: rw, h: gh } : { x: rx, y: gy, w: rw, h: gh };

        const py = bottom - 45, half = (width - 38) / 2;
        const decel = isNum(d.gLong) ? Math.max(0, -d.gLong) : null;
        pedal(cv, edge, py, half, 'THROTTLE', d.throttle, 100, isNum(d.throttle) ? fmt(d.throttle) + '%' : '--', P.blue);
        pedal(cv, edge + half + 38, py, half, d.brakeOn ? 'BRAKE ACTIVE' : 'BRAKING', decel, 1, isNum(decel) ? fmt(decel, 2) + ' g' : '--', P.red);
    } finally {
        if (full) cv.xf();
    }
}

const LAYOUTS = ['phantom', 'apex', 'velocity', 'stealth', 'circuit'];
const normalizeLayout = (value) => LAYOUTS.includes(value) ? value : 'phantom';
function variantHeader(cv, W, y, name, d, o) {
    mark(cv, 25, y + 3, 32); wordmark(cv, 65, y + 26, 25);
    label(cv, name.toUpperCase(), W / 2, y + 26, 'center');
    label(cv, 'RPM ' + fmt(d.rpm), W - 25, y + 25, 'right');
    if (isNum(o.coldLimit)) text(cv, 'COLD LIMIT ' + fmt(o.coldLimit), W - 190, y + 25, 14, P.amber, { font: 'bold', align: 'right' });
}
function metric(cv, x, y, w, h, name, v, unit, max, pk, target, dec = 0, color = P.ice) {
    const val = Math.max(20, Math.min(42, h * .35)), by = y + h - 15;
    label(cv, name, x, y + 16);
    text(cv, unit || '', x + w, y + 16, 12, P.dim, { font: 'bold', align: 'right' });
    fit(cv, fmt(v, dec), x, y + 18 + val, val, w, color);
    if (isNum(pk)) text(cv, 'PEAK ' + fmt(pk, dec), x + w, y + 18 + val, 12, P.dim, { font: 'bold', align: 'right' });
    meter(cv, x, by, w, 8, v, max, color);
    if (isNum(target)) cv.fillRect(x + w * fraction(target, max) - 1, by - 3, 2, 14, P.text);
    if (isNum(pk)) cv.fillRect(x + w * fraction(pk, max) - 1, by, 2, 8, P.text);
    if (isNum(target)) {
        if (h < 95) text(cv, 'TARGET ' + fmt(target, dec), x + w * .65, y + 18 + val, 12, P.dim, { font: 'bold', align: 'right' });
        else text(cv, 'TARGET ' + fmt(target, dec), x, by - 4, 11, P.dim, font);
    }
}
function engineRows(cv, x, y, w, h, d, o) {
    const bh = (h - 8) / 3;
    metric(cv, x, y, w, bh, 'BOOST', o.P(d.boost), o.pU, o.boostMax, o.P(o.peakBoost), o.P(d.boostTarget), o.pDec);
    metric(cv, x, y + bh + 4, w, bh, o.powerEstimated ? 'POWER CALC' : 'POWER', o.power, o.powerU, o.powerMax, o.peakPower, null, 0, P.blue);
    metric(cv, x, y + 2 * (bh + 4), w, bh, 'TORQUE', o.torque, o.torqueU, o.torqueMax, o.peakTorque, null, 0, P.ice);
}
function lambda(cv, x, y, w, d) {
    label(cv, 'LAMBDA', x, y);
    const status = !isNum(d.lambda) ? 'NO DATA' : d.lambda < .95 ? 'RICH' : d.lambda > 1.05 ? 'LEAN' : 'OK';
    const warning = status === 'LEAN' && isNum(d.boost) && d.boost > .5;
    text(cv, fmt(d.lambda, 2), x + w * .61, y + 3, 27, warning ? P.red : P.text, { font: 'num', align: 'right' });
    text(cv, status, x + w, y, 13, warning ? P.red : status === 'LEAN' ? P.amber : P.dim, { font: 'bold', align: 'right' });
    meter(cv, x, y + 8, w, 3, isNum(d.lambda) ? d.lambda - .65 : null, .6, P.ice);
}
function thermals(cv, x, y, w, d, o) {
    tempRow(cv, x, y, w, 'OIL', d.oil, o.T(d.oil), o.tU, o.oilWarn || 120, true);
    tempRow(cv, x, y + 42, w, 'COOLANT', d.coolant, o.T(d.coolant), o.tU, 110, true);
    tempRow(cv, x, y + 84, w, 'INTAKE', d.iat, o.T(d.iat), o.tU, 60, false);
}
function rightTarget(cv, x, y, w, h, d, o) {
    gCard(cv, x, y, w, h, d, o);
    const pl = cv.place, left = o.left || 0;
    rightRect = o.full !== false && pl && pl.full && pl.scale > 0 ? {
        x: x + left + ((pl.x || 0) - (pl.ox || 0)) / pl.scale, y: y + (pl.y || 0) / pl.scale, w, h,
    } : { x, y, w, h };
}
function speedGear(cv, x, y, w, h, d, o, size) {
    const split = x + w * .68, gear = o.gearText(d), cx = (x + split) / 2, gx = (split + x + w) / 2;
    label(cv, 'SPEED', cx, y + 22, 'center'); label(cv, 'GEAR', gx, y + 22, 'center');
    fit(cv, fmt(o.V(d.speed)), cx, y + h * .76, size, w * .62, P.text, { font: 'num', align: 'center' });
    fit(cv, gear ? gear.num || gear.letter : '--', gx, y + h * .76, size * .85, w * .27, rpmColor(d.rpm, o.red), { font: 'gear', align: 'center' });
    label(cv, o.vU.toUpperCase(), cx, y + h - 5, 'center');
    label(cv, gear && gear.est ? 'EST.' : gear && gear.num ? gear.letter : '', gx, y + h - 5, 'center');
}
function pedals(cv, W, bottom, d) {
    const each = (W - 84) / 2, decel = isNum(d.gLong) ? Math.max(0, -d.gLong) : null;
    pedal(cv, 25, bottom - 43, each, 'THROTTLE', d.throttle, 100, isNum(d.throttle) ? fmt(d.throttle) + '%' : '--', P.blue);
    pedal(cv, 59 + each, bottom - 43, each, d.brakeOn ? 'BRAKE ACTIVE' : 'BRAKING', decel, 1, isNum(decel) ? fmt(decel, 2) + ' g' : '--', P.red);
}
function tachometer(cv, cx, cy, r, rpm, red, max, ticks = true) {
    const start = -132, end = 132, a = (v) => start + (end - start) * fraction(v, max);
    cv.arc(cx, cy, r - 12, r + 4, start, end, P.track);
    cv.arc(cx, cy, r - 12, r + 4, a(red), end, '#542934');
    if (isNum(rpm) && rpm > 0) {
        [[0, red * .82, P.ice], [red * .82, red * .96, P.amber], [red * .96, max, P.red]].forEach(([lo, hi, c]) => {
            if (rpm > lo) cv.arc(cx, cy, r - 12, r + 4, a(lo), a(Math.min(rpm, hi)), c);
        });
    }
    if (!ticks) return;
    for (let n = 0; n <= max; n += 500) {
        const angle = a(n) * Math.PI / 180, major = n % 1000 === 0;
        const at = (radius) => [cx + Math.sin(angle) * radius, cy - Math.cos(angle) * radius];
        const aa = at(r - (major ? 24 : 17)), bb = at(r - 13);
        cv.line(aa[0], aa[1], bb[0], bb[1], major ? 2 : 1, n >= red ? P.red : P.dim);
        if (major) { const pos = at(r - 39); text(cv, n / 1000, pos[0], pos[1] + 6, 17, n >= red ? P.red : P.dim, { font: 'num', align: 'center' }); }
    }
}
function drawApex(cv, W, y, bottom, d, o) {
    variantHeader(cv, W, y, 'APEX', d, o);
    const cy = y + 43, h = bottom - cy - 55, side = W * .245, right = W - side - 25;
    panel(cv, 25, cy, side, h); panel(cv, right, cy, side, h);
    engineRows(cv, 43, cy + 12, side - 36, h - 57, d, o);
    lambda(cv, 43, cy + h - 20, side - 36, d);
    thermals(cv, right + 18, cy + 13, side - 36, d, o);
    rightTarget(cv, right + 18, cy + 150, side - 36, h - 165, d, o);
    const cx = W / 2, r = Math.min(167, (h - 20) / 2), mid = cy + h * .49;
    tachometer(cv, cx, mid, r, d.rpm, o.red, o.max);
    shiftLights(cv, cx - 98, mid - 83, 196, d.rpm, o.red);
    const gr = o.gearText(d);
    fit(cv, fmt(o.V(d.speed)), cx, mid + 28, 86, 200, P.text, { font: 'num', align: 'center' });
    label(cv, o.vU.toUpperCase(), cx, mid + 48, 'center');
    fit(cv, gr ? gr.num || gr.letter : '--', cx, mid + 119, 72, 95, rpmColor(d.rpm, o.red), { font: 'gear', align: 'center' });
    label(cv, 'GEAR' + (gr && gr.est ? ' EST.' : gr && gr.num ? ' ' + gr.letter : ''), cx, mid + 140, 'center');
    text(cv, fmt(d.rpm) + ' RPM', cx, cy + h - 4, 20, P.dim, { font: 'num', align: 'center' });
    pedals(cv, W, bottom, d);
}
function drawVelocity(cv, W, y, bottom, d, o) {
    variantHeader(cv, W, y, 'VELOCITY', d, o);
    const x = 25, w = W - 50, top = y + 42, barH = 68;
    cv.fillRect(x, top, w, barH, P.track);
    const filled = w * fraction(d.rpm, o.max), redX = x + w * fraction(o.red, o.max);
    cv.fillRect(redX, top, x + w - redX, barH, '#542934');
    if (filled > 0) {
        [[0, o.red * .82, P.blue], [o.red * .82, o.red * .96, P.amber], [o.red * .96, o.max, P.red]].forEach(([lo, hi, c]) => {
            const a = w * fraction(lo, o.max), b = Math.min(filled, w * fraction(hi, o.max));
            if (b > a) cv.fillRect(x + a, top, b - a, barH, c);
        });
    }
    if (isNum(d.rpm)) cv.fillRect(x + filled - 2, top - 3, 4, barH + 6, P.text);
    for (let n = 0; n <= o.max; n += 1000) {
        const px = x + w * n / o.max;
        cv.fillRect(px, top + barH, 1, 7, P.dim);
        text(cv, n / 1000, px, top + barH + 25, 17, n >= o.red ? P.red : P.dim, { font: 'num', align: n === 0 ? 'left' : n === o.max ? 'right' : 'center' });
    }
    shiftLights(cv, x, top + barH + 34, w, d.rpm, o.red);
    const cy = top + barH + 55, h = bottom - cy - 54, lw = w * .33, rw = w * .27, mx = x + lw + 18, rx = W - x - rw, mw = rx - mx - 18;
    panel(cv, x, cy, lw, h); speedGear(cv, x + 12, cy + 10, lw - 24, h - 20, d, o, 104);
    engineRows(cv, mx, cy + 4, mw, h - 32, d, o); lambda(cv, mx, cy + h - 4, mw, d);
    thermals(cv, rx, cy - 3, rw, d, o);
    rightTarget(cv, rx, cy + 116, rw, Math.max(83, h - 116), d, o);
    pedals(cv, W, bottom, d);
}
function drawStealth(cv, W, y, bottom, d, o) {
    variantHeader(cv, W, y, 'STEALTH', d, o);
    const cy = y + 54, h = bottom - cy - 55, side = W * .25, right = W - side - 25;
    cv.fillRect(side + 45, cy, 1, h, P.line); cv.fillRect(right - 20, cy, 1, h, P.line);
    engineRows(cv, 25, cy + 5, side - 22, h - 65, d, o); lambda(cv, 25, cy + h - 21, side - 22, d);
    thermals(cv, right, cy + 7, side, d, o); rightTarget(cv, right, cy + 145, side, h - 160, d, o);
    const middleX = side + 58, middleW = right - middleX - 33, cx = middleX + middleW / 2;
    label(cv, 'RPM', cx, cy + 16, 'center');
    text(cv, fmt(d.rpm), cx, cy + 59, 45, rpmColor(d.rpm, o.red), { font: 'num', align: 'center' });
    meter(cv, middleX + 20, cy + 77, middleW - 40, 5, d.rpm, o.max, rpmColor(d.rpm, o.red));
    cv.fillRect(middleX + 20 + (middleW - 40) * fraction(o.red, o.max), cy + 71, 2, 17, P.red);
    shiftLights(cv, middleX + 40, cy + 94, middleW - 80, d.rpm, o.red);
    speedGear(cv, middleX, cy + 123, middleW, h - 134, d, o, 133);
    pedals(cv, W, bottom, d);
}
function verticalGauge(cv, x, y, w, h, name, v, max, pk, target, unit, dec, color) {
    label(cv, name, x + w / 2, y + 16, 'center');
    fit(cv, fmt(v, dec), x + w / 2, y + 54, 37, w - 10, P.text, { font: 'num', align: 'center' });
    label(cv, unit, x + w / 2, y + 74, 'center');
    const px = x + w * .24, pw = w * .52, py = y + 88, ph = h - 137;
    cv.roundRect(px, py, pw, ph, 4, P.track);
    const val = ph * fraction(v, max);
    if (val > 0) cv.fillRect(px + 1, py + ph - val, pw - 2, val, color);
    for (let i = 1; i <= 4; i++) cv.fillRect(px, py + ph * i / 4, pw, 1, P.dim);
    if (isNum(pk)) cv.fillRect(px - 3, py + ph * (1 - fraction(pk, max)), pw + 6, 2, P.text);
    if (isNum(target)) cv.fillRect(px - 5, py + ph * (1 - fraction(target, max)), pw + 10, 2, P.amber);
    text(cv, isNum(pk) ? 'P ' + fmt(pk, dec) : 'P --', x + w / 2, y + h - 29, 12, P.dim, { font: 'bold', align: 'center' });
    text(cv, isNum(target) ? 'T ' + fmt(target, dec) : 'MAX ' + fmt(max), x + w / 2, y + h - 9, 12, P.dim, { font: 'bold', align: 'center' });
}
function drawCircuit(cv, W, y, bottom, d, o) {
    variantHeader(cv, W, y, 'CIRCUIT', d, o);
    const cy = y + 42, h = bottom - cy - 55, lw = W * .252, rw = W * .278, rx = W - 25 - rw, mx = 25 + lw + 13, mw = rx - mx - 13;
    panel(cv, 25, cy, lw, h); panel(cv, mx, cy, mw, h); panel(cv, rx, cy, rw, h);
    speedGear(cv, 42, cy + 7, lw - 34, h * .44, d, o, 87);
    cv.fillRect(42, cy + h * .49, lw - 34, 1, P.line);
    label(cv, 'RPM', 42, cy + h * .57); text(cv, fmt(d.rpm), 25 + lw - 17, cy + h * .58, 29, rpmColor(d.rpm, o.red), { font: 'num', align: 'right' });
    revBand(cv, 42, cy + h * .63, lw - 34, 21, d.rpm, o.max, o.red, 18);
    shiftLights(cv, 42, cy + h * .76, lw - 34, d.rpm, o.red);
    lambda(cv, 42, cy + h - 22, lw - 34, d);
    const cell = (mw - 16) / 3;
    verticalGauge(cv, mx + 8, cy + 15, cell, h - 25, 'BOOST', o.P(d.boost), o.boostMax, o.P(o.peakBoost), o.P(d.boostTarget), o.pU, o.pDec, P.ice);
    verticalGauge(cv, mx + 8 + cell, cy + 15, cell, h - 25, o.powerEstimated ? 'POWER CALC' : 'POWER', o.power, o.powerMax, o.peakPower, null, o.powerU, 0, P.blue);
    verticalGauge(cv, mx + 8 + 2 * cell, cy + 15, cell, h - 25, 'TORQUE', o.torque, o.torqueMax, o.peakTorque, null, o.torqueU, 0, P.ice);
    thermals(cv, rx + 16, cy + 14, rw - 32, d, o); rightTarget(cv, rx + 16, cy + 154, rw - 32, h - 168, d, o);
    pedals(cv, W, bottom, d);
}
function drawQm(cv, t, d, o) {
    o = Object.assign({}, o, {
        red: isNum(o.red) && o.red > 0 ? o.red : 7000,
        max: isNum(o.max) && o.max > 0 ? o.max : 8000,
        boostMax: isNum(o.boostMax) && o.boostMax > 0 ? o.boostMax : 37,
    });
    const selection = normalizeLayout(o.playLayout);
    if (selection === 'phantom') return drawPhantom(cv, t, d, o);
    const pl = cv.place, left = Math.max(0, o.left || 0);
    const full = o.full !== false && pl && pl.full && pl.scale > 0;
    const W = full ? Math.max(1600, Math.floor(pl.w / pl.scale) - left) : 1600;
    const extra = full ? Math.max(0, Math.min(200, cv.extra || 0)) : 0;
    const y = o.G.TOP, bottom = o.G.BOTTOM + extra;
    if (full) cv.xf(pl.scale, left * pl.scale, pl.oy + (o.dy || 0) * pl.scale);
    try {
        cv.fillRect(0, y, W, bottom - y, selection === 'stealth' ? '#05090f' : P.bg);
        ({ apex: drawApex, velocity: drawVelocity, stealth: drawStealth, circuit: drawCircuit })[selection](cv, W, y, bottom, d, o);
    } finally { if (full) cv.xf(); }
}

// iDrive 8's instrument-cluster widget uses the same visual language. The
// underlying renderer still controls the target, safe placement and warnings.
function drawWidget(cv, s) {
    const W = cv.w, H = cv.h, pad = 22, width = W - 2 * pad;
    const layout = LAYOUTS.includes(s.playLayout) ? s.playLayout : 'phantom';
    cv.clear([0, 0, 0, 0]);
    if (layout === 'stealth') cv.roundRect(1, 1, W - 2, H - 2, 5, P.bg);
    else if (layout === 'circuit' || layout === 'velocity') { cv.fillRect(1, 1, W - 2, H - 2, P.panel); cv.strokeRoundRect(1, 1, W - 2, H - 2, 3, 1, P.line); }
    else panel(cv, 1, 1, W - 2, H - 2);
    mark(cv, pad, 14, 31);
    wordmark(cv, pad + 37, 38, 25);
    if (s.demo) text(cv, 'DEMO', W - pad, 36, 17, P.amber, { font: 'bold', align: 'right' });
    const rpm = s.rpm, red = s.red || 7000;
    if (layout === 'velocity') meter(cv, pad, 53, width, 27, rpm, red, P.blue);
    else if (layout === 'stealth') meter(cv, pad, 65, width, 4, rpm, red, P.ice);
    else revBand(cv, pad, 53, width, 20, rpm, red, red, 20);
    label(cv, 'RPM', pad, 97);
    text(cv, fmt(rpm), W - pad, 98, 24, rpmColor(rpm, red), { font: 'num', align: 'right' });
    const split = layout === 'circuit' ? W * .55 : W * .61, speedY = 208;
    label(cv, 'SPEED', split / 2, 133, 'center');
    label(cv, 'GEAR', (split + W) / 2, layout === 'apex' ? 115 : 133, 'center');
    if (layout === 'apex') tachometer(cv, (split + W) / 2, 183, 55, rpm, red, red, false);
    else cv.fillRect(split, 115, 1, 112, P.line);
    fit(cv, fmt(s.speed), split / 2, speedY, 88, split - 36, P.text, { font: 'num', align: 'center' });
    fit(cv, s.gear || '--', (split + W) / 2, speedY, layout === 'apex' ? 48 : 86, W - split - 38, P.ice, { font: 'gear', align: 'center' });
    label(cv, (s.vUnit || 'km/h').toUpperCase(), split / 2, 234, 'center');
    cv.fillRect(pad, 247, width, 1, P.line);
    label(cv, 'BOOST', pad, 274);
    const btxt = fmt(s.boost, 1), barX = W * .43, barW = W - pad - barX;
    fit(cv, btxt, pad, 327, 52, barX - pad - 10, P.ice);
    label(cv, (s.pUnit || 'psi').toUpperCase(), pad, 349);
    meter(cv, barX, 302, barW, 16, s.boost, s.boostMax, P.blue);
    text(cv, 'PEAK ' + fmt(s.peak, 1), W - pad, 343, 15, P.dim, { font: 'bold', align: 'right' });
    cv.fillRect(pad, 363, width, 1, P.line);
    const cellW = width / 4;
    [['OIL', s.oil, 120, true], ['COOLANT', s.coolant, 110, true], ['GEARBOX', s.gearbox, 115, true], ['INTAKE', s.iat, 60, false]].forEach(([n, v, hot, cold], i) => {
        const x = pad + cellW * i;
        label(cv, n, x, 390);
        fit(cv, fmt(isNum(v) ? s.T(v) : null) + (s.tUnit || ''), x, Math.min(H - 35, 425), 31, cellW - 10, tempColor(v, hot, cold));
    });
    label(cv, 'LAMBDA ' + fmt(s.lambda, 2), pad, H - 13);
    label(cv, 'THR ' + (isNum(s.throttle) ? fmt(s.throttle) + '%' : '--'), W / 2, H - 13, 'center');
    if (s.brake) text(cv, 'BRAKE', W - pad, H - 13, 14, P.red, { font: 'bold', align: 'right' });
    else if (s.ghost && isNum(s.ghost.delta)) label(cv, 'GHOST ' + fmt(s.ghost.delta, 2) + 's', W - pad, H - 13, 'right');
}

// Three modest-sized bitmap layers for the optional iDrive 7 full cluster.
// The existing cluster-render panel target retains ownership of warning priority.
function drawPanel7(cv, s, part) {
    const W = cv.w, H = cv.h, pad = 20, inner = W - pad * 2, cx = W / 2;
    const layout = LAYOUTS.includes(s.playLayout) ? s.playLayout : 'phantom';
    cv.clear(P.bg);
    if (layout === 'stealth') cv.line(W - 1, 24, W - 1, H - 24, 1, P.line);
    else if (layout === 'velocity' || layout === 'circuit') { cv.fillRect(9, 24, W - 18, H - 48, P.panel); cv.strokeRoundRect(9, 24, W - 18, H - 48, 2, 1, P.line); }
    else panel(cv, 9, 24, W - 18, H - 48);
    const red = s.red || 7000;
    if (part === 'left') {
        mark(cv, pad + 10, 44, 32);
        wordmark(cv, pad + 47, 68, 26);
        label(cv, 'SPEED', cx, 153, 'center');
        fit(cv, fmt(s.speed), cx, 308, 136, inner - 20, P.text, { font: 'num', align: 'center' });
        label(cv, (s.vUnit || 'km/h').toUpperCase(), cx, 344, 'center');
        pedal(cv, pad + 10, H - 120, inner - 20, 'THROTTLE', s.throttle, 100,
            isNum(s.throttle) ? fmt(s.throttle) + '%' : '--', P.blue);
        if (s.demo) text(cv, 'DEMO', cx, H - 46, 17, P.amber, { align: 'center', font: 'bold' });
    } else if (part === 'centre') {
        label(cv, 'REVOLUTIONS / MIN', cx, 69, 'center');
        if (layout === 'velocity') meter(cv, pad + 10, 85, inner - 20, 34, s.rpm, red, P.blue);
        else if (layout === 'stealth') meter(cv, pad + 10, 90, inner - 20, 5, s.rpm, red, P.ice);
        else revBand(cv, pad + 10, 85, inner - 20, 22, s.rpm, red, red, 20);
        text(cv, fmt(s.rpm), cx, 164, 56, rpmColor(s.rpm, red), { align: 'center', font: 'num' });
        shiftLights(cv, pad + 35, 182, inner - 70, s.rpm, red);
        label(cv, 'GEAR', cx, layout === 'apex' ? 286 : 230, 'center');
        if (layout === 'apex') tachometer(cv, cx, 323, 120, s.rpm, red, red);
        fit(cv, s.gear || '--', cx, 385, layout === 'apex' ? 104 : 150, inner - 30, rpmColor(s.rpm, red), { align: 'center', font: 'gear' });
        label(cv, 'LAMBDA', pad + 12, H - 68);
        text(cv, fmt(s.lambda, 2), W - pad - 12, H - 64, 30, P.text, { font: 'num', align: 'right' });
    } else {
        label(cv, 'BOOST', pad + 12, 69);
        label(cv, (s.pUnit || 'psi').toUpperCase(), W - pad - 12, 69, 'right');
        fit(cv, fmt(s.boost, 1), pad + 12, 168, 91, inner - 24, P.ice);
        meter(cv, pad + 12, 194, inner - 24, 15, s.boost, s.boostMax, P.blue);
        text(cv, 'PEAK ' + fmt(s.peak, 1), W - pad - 12, 235, 17, P.dim, { font: 'bold', align: 'right' });
        const convert = (v) => isNum(v) ? s.T(v) : null;
        [['OIL', s.oil, 120, true], ['COOLANT', s.coolant, 110, true], ['GEARBOX', s.gearbox, 115, true], ['INTAKE', s.iat, 60, false]].forEach(([n, v, hot, cold], i) => {
            tempRow(cv, pad + 12, 265 + 51 * i, inner - 24, n, v, convert(v), s.tUnit || '', hot, cold);
        });
    }
}

module.exports = { P, mark, wordmark, drawBrand, drawQm, drawWidget, drawPanel7, toggleRight, rightIsXdrive, hitRight, normalizeLayout, setAccent };
