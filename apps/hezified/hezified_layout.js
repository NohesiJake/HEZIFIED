'use strict';
const Units=require('./hz_units');

const Hold = require('./qm_hold');
const Pro = require('./hz_pro');
const Appearance = require('./hz_appearance');
const { HMI7 } = require('./kit/display');

// HEZIFIED Phantom Blue cockpit. This module draws telemetry supplied by the app;
// it has no diagnostic transport or vehicle-control responsibilities.
const P = {
    bg: '#080d16', panel: '#101b29', inset: '#0c1521', line: '#26394d',
    text: '#e8eef5', dim: '#9eb4c7', blue: '#0088ff', ice: '#64b5ff',
    green: '#41d8a5', amber: '#ffad45', red: '#ff4056', track: '#203249',
};
const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function setAccent(name) {
    P.blue = name==='cobalt'?'#2460e8':Appearance.color(name,'#0088ff');
    P.ice = P.blue==='#0088ff'?'#64b5ff':Appearance.color(name,'#64b5ff',1);
}
function palette(s) {
    const a=s.appearance||{},day=(a.contrast||s.contrast)==='day';
    P.bg=day?'#020509':'#050a12'; P.panel=day?'#142a40':'#081321';
    P.bg=Appearance.background(a.background,P.bg);
    P.panel=Appearance.background(a.background,P.panel);
    P.text=day?'#ffffff':'#f4f8ff'; P.dim=day?'#c4daef':'#b0c8df';
    P.line=day?'#456783':'#304663'; P.track=day?'#344a60':'#162b41';
    P.amber='#ffb340'; P.red='#ff354d'; P.green='#30d695';
    setAccent((s.accentFor?s.accentFor(normalizeLayout(s.playLayout)):s.appearanceAccent)||a.primary);
    if (P.blue==='#0088ff') P.ice=day?'#9be0ff':'#7dccff';
    P.ice=Appearance.color(a.secondary,P.ice,1);
    P.needle=Appearance.color(a.needle,P.text,1);
    P.outline=Appearance.color(a.outline,P.line,1);
    P.highlight=Appearance.color(a.highlight,P.ice,1);
    P.bar=Appearance.color(a.bar,P.blue);
    P.band=Appearance.color(a.bar,P.ice,1);
}
const isNum = (v) => typeof v === 'number' && isFinite(v);
const fmt = (v, digits = 0) => isNum(v) ? v.toFixed(digits) : '--';
let holdPrefix = 'dash.';
function held(key, v, digits = 0, identity) {
    return Hold.txt(holdPrefix + key, fmt(v, digits), undefined, identity);
}
function scope(prefix, values) {
    Hold.scope(prefix, values.join('|'));
    holdPrefix = prefix;
}
function shiftTone(call) {
    const colors = { red: P.red, amber: P.amber, green: P.green, blue: P.ice };
    return call && owns(colors, call.tone) ? colors[call.tone] : P.text;
}
function shiftLabel(call) {
    return call && call.word ? call.word + ' · ' + fmt(call.rpm) + ' RPM' : '';
}
function warning(s) {
    const hot=(key,lim)=>isNum(s[key]) && s[key]>=lim;
    if(hot('oil',s.oilWarn||120))return 'OIL HOT';
    if(hot('coolant',s.coolantWarn||110))return 'COOLANT HOT';
    if(hot('gearbox',s.gearboxWarn||115))return 'GEARBOX HOT';
    if(hot('iat',s.iatWarn||60))return 'INTAKE HOT';
    if(isNum(s.boostMax)&&hot('boost',s.boostMax*.97))return 'BOOST HIGH';
    if(isNum(s.red)&&hot('rpm',s.red)&&(!s.appearance&&!s.freshness || Appearance.validRpm(s)))return 'SHIFT';
    return '';
}
function critical(s, max, oilWarn = 120) {
    return (isNum(s.rpm) && isNum(s.red) && s.rpm >= s.red) ||
        (isNum(s.boost) && isNum(max) && s.boost >= max * .97) ||
        (isNum(s.oil) && s.oil >= oilWarn) || (isNum(s.coolant) && s.coolant >= 110) ||
        (isNum(s.gearbox) && s.gearbox >= 115) || (isNum(s.iat) && s.iat >= 60);
}
function shiftNotice(cv, s, x, y, size, width) {
    const alarm=warning(s);
    if (alarm) { fit(cv,alarm,x,y,size,width,P.red,{font:'bold',align:'center'}); return true; }
    if (!s.shiftCall || critical(s, s.boostMax, s.oilWarn)) return false;
    fit(cv, shiftLabel(s.shiftCall), x, y, size, width, shiftTone(s.shiftCall), { font: 'bold', align: 'center' });
    return true;
}
const PROFILE_GAUGE = { daily: 'gearbox', performance: 'boostTarget', track: 'iat', diagnostics: 'lambda' };
const PROFILE_LIGHTS = { daily: 'dots', performance: 'split', track: 'segments', diagnostics: 'segments' };
function shiftStyle(profile, style) {
    return owns(PROFILE_LIGHTS, profile) ? PROFILE_LIGHTS[profile] : style === 'dots' || style === 'split' ? style : 'segments';
}
function extraGauge(d, o) {
    let choice = owns(PROFILE_GAUGE, o.displayProfile) ? PROFILE_GAUGE[o.displayProfile] : o.gaugeChoice;
    const readings = {
        gearbox: ['GEARBOX', isNum(d.gearbox) ? d.gearbox : d.egs, o.T, o.tU, 0, o.gearboxWarn || 115],
        oil: ['OIL', d.oil, o.T, o.tU, 0, o.oilWarn || 120],
        coolant: ['COOLANT', d.coolant, o.T, o.tU, 0, o.coolantWarn || 110],
        iat: ['INTAKE', d.iat, o.T, o.tU, 0, o.iatWarn || 60],
        lambda: [Units.name(), d.lambda, Units.mix, '', 2],
        ethanol: ['ETOH · ENGINE', d.ethanol, (v) => v, '%', 1],
        boostTarget: ['BOOST TARGET', d.boostTarget, o.P, o.pU, o.pDec],
        lpfp: ['LP FUEL',d.lpfp,o.P,o.pU,o.pDec],
        hpfp: ['HP FUEL',d.hpfp,o.P,o.pU,0],
        throttle: ['THROTTLE', d.throttle, (v) => v, '%', 0],
    };
    if (choice === 'off') return null;
    if (!owns(readings, choice)) choice = 'gearbox';
    const reading = readings[choice];
    const [name, raw, convert, unit, decimals, hot] = reading;
    const value = isNum(raw) ? convert(raw) : null;
    const warn = isNum(raw) && isNum(hot) && raw >= hot;
    const freshness = d.freshness && d.freshness[choice];
    const status = freshness && freshness.status;
    const unavailable = ['STALE', 'UNSUPPORTED', 'INVALID'].includes(String(status || '').toUpperCase()) ? String(status).toUpperCase() : 'NO DATA';
    const numericText = choice==='lambda'?Units.ratio(raw):held('extra.' + choice, value, decimals, warn);
    return { name, value: isNum(value) ? numericText + ' ' + (unit || '') : unavailable, warn, available: isNum(value) };
}
function headerInfo(cv, W, y, d, o) {
    const extra = extraGauge(d, o);
    if (extra) fit(cv, extra.name + ' ' + extra.value, W * .635, y + 26, 16, W * .17, extra.warn ? P.red : extra.available ? P.ice : P.dim, { font: 'bold', align: 'center' });
    if (isNum(o.coldLimit)) fit(cv, 'COLD LIMIT ' + fmt(o.coldLimit), W * .79, y + 26, 14, W * .12, P.amber, { font: 'bold', align: 'center' });
    const notice = shiftNotice(cv, Object.assign({}, d, { appearance:o.appearance,redlineAvailable:o.redlineAvailable,coolantWarn:o.coolantWarn,iatWarn:o.iatWarn,gearboxWarn:o.gearboxWarn,shiftCall: o.shiftCall, red: o.red, boostMax: o.boostMax, boost: o.P(d.boost), oilWarn: o.oilWarn }), W * .295, y + 26, 17, W * .22);
    if (!notice) {
        const aux=extraGauge(d,Object.assign({},o,{displayProfile:'custom',gaugeChoice:o.auxChoice||'off'}));
        const diag=o.displayProfile==='diagnostics' && d.freshness && d.freshness.boost;
        const line=diag?'BOOST · '+diag.status+(isNum(diag.ageMs)?' '+diag.ageMs+' ms':''):
            aux?aux.name+' '+aux.value:o.displayProfile==='performance'?'HP FUEL '+fmt(o.P(d.hpfp))+' '+o.pU:
            o.replay?'REPLAY':!isNum(d.speed)&&!isNum(d.rpm)?'NO DATA':'';
        if(line)fit(cv,line,W*.295,y+26,16,W*.22,aux&&aux.warn?P.red:P.ice,{font:'bold',align:'center'});
    }
    if(!notice && Appearance.sweep(o)){
        const f=1-Math.pow(1-o.intro,3), segments=32, step=(W-50)/segments;
        const sweep=Math.sin(Math.PI*o.intro);
        for(let i=0;i<segments;i++){
            const lit=(i+1)/segments<=f;
            const pulse=Math.abs(i/(segments-1)-sweep)<.065;
            cv.fillRect(25+i*step,y+34,step-2,3,lit?(pulse?P.ice:P.blue):P.track);
        }
    }
}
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
    cv.strokeRoundRect(x, y, w, h, 13, 1, P.outline);
}
function meter(cv, x, y, w, h, value, max, color) {
    cv.roundRect(x, y, w, h, h / 2, P.track);
    const length = w * fraction(value, max);
    if (length > 0) cv.roundRect(x, y, length, h, Math.min(length, h) / 2, color);
}

// The slanted H mark is independent of the original app's crest.
function mark(cv, x, y, size, color = P.highlight || P.ice) {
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
        const col = threshold < red*.82 ? P.band : rpmColor(threshold, red);
        const inactive = threshold >= red ? '#542934' : P.track;
        cv.roundRect(x + i * step, y, sw, h, 2, on ? col : inactive);
    }
}
function shiftLights(cv, x, y, w, s) {
    const count = 10, gap = 8, step = (w + gap) / count;
    const lit=Appearance.strip(s,count,[P.blue,P.amber]);
    const flash=s.rpm>=s.red && !(s.appearance && s.appearance.reduced) && Date.now()%240>=120;
    for (let i = 0; i < count; i++) {
        const color=flash?P.track:lit[i]||P.track;
        if (s.shiftIndicator === 'dots') cv.circle(x + i * step + (step - gap) / 2, y + 4.5, Math.min(4.5, (step - gap) / 2), color);
        else cv.roundRect(x + i * step, y, step - gap, 9, 3, color);
    }
}

function tempColor(v, hot, cold) {
    return !isNum(v) ? P.dim : v >= hot ? P.red : cold && v < 50 ? P.ice : P.text;
}
function tempRow(cv, x, y, w, name, v, value, unit, hot, cold) {
    const color = tempColor(v, hot, cold);
    const reading = held('temp.' + name, value, 0, color) + ' ' + unit;
    const state = !isNum(v) ? 'NO DATA' : v >= hot ? 'HOT' : cold && v < 50 ? 'COLD' : 'OK';
    // Keep both the reading and status legible before fitting a translated label.
    const gap = 10, nameStyle = { font: 'bold', spacing: .3 };
    const stateWidth = cv.textWidth(state, 12, font);
    const limit = w - cv.textWidth(reading, 25, num) - gap - stateWidth;
    let size = 15, width = cv.textWidth(name, size, nameStyle);
    while (size > 10 && width + gap > limit) width = cv.textWidth(name, --size, nameStyle);
    const stateLeft = Math.min(limit, Math.max(width + gap, w * .46 - stateWidth / 2));
    text(cv, name, x, y + 19, size, P.dim, nameStyle);
    text(cv, reading, x + w, y + 20, 25, color, { font: 'num', align: 'right' });
    text(cv, state, x + stateLeft + stateWidth / 2, y + 19, 12,
        state === 'OK' ? P.green : color, { font: 'bold', align: 'center' });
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
        text(cv, fmt(Units.convert(nm,'torqueUnit')) + ' '+Units.unit('torqueUnit')+' FRONT', x + w, y + 36, 12, P.dim, { font: 'bold', align: 'right' });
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
        text(cv, held('gForce', valid ? Math.hypot(d.gLat, d.gLong) : null, 2) + (valid ? ' g' : ''), x, y + 49, 30, P.text, num);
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

// The native ID7 renderer clears the factory Home/Back column AFTER the
// dashboard draws. Keep the kit's centered page origin there. Other full
// surfaces still expand up to the side rail. Targets use page coordinates.
function dashboardFrame(pl, expand, rail) {
    if (expand === false || !pl || !pl.full || !(pl.scale > 0))
        return { full: false, width: 1600, left: 0, touchX: 0, touchY: 0 };
    const id7 = !rail && !pl.x && !pl.y && pl.w === HMI7.screen.w && pl.h === HMI7.screen.h;
    const left = id7 ? (pl.ox || 0) / pl.scale : Math.max(0, rail || 0);
    const width = id7 ? 1600 : Math.max(1600, Math.floor(pl.w / pl.scale) - left);
    return { full: true, width, left,
        touchX: left + ((pl.x || 0) - (pl.ox || 0)) / pl.scale, touchY: (pl.y || 0) / pl.scale };
}
function drawPhantom(cv, W, y, bottom, d, o) {
    cv.fillRect(0, y, W, bottom - y, P.bg);
    const edge = 25, gap = 14, width = W - edge * 2;
    const rpm = d.rpm, max = isNum(o.max) && o.max > 0 ? o.max : 8000;
    const red = isNum(o.red) && o.red > 0 ? o.red : 7000;
    mark(cv, edge, y + 6, 34);
    wordmark(cv, edge + 43, y + 28, 26);
    label(cv, 'PHANTOM', W / 2, y + 27, 'center');
    headerInfo(cv, W, y, d, o);
    label(cv, 'RPM', W - edge - 159, y + 26, 'right');
    text(cv, held('rpm', isNum(rpm) ? Math.round(rpm / 10) * 10 : rpm, 0, rpmColor(rpm, red)), W - edge, y + 29, 31, rpmColor(rpm, red), { font: 'num', align: 'right' });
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
    panel(cv, lx, cy, lw, ch); panel(cv, rx, cy, rw, ch);
    cv.fill([[mx,cy],[mx+mw,cy],[mx+mw-16,cy+ch],[mx+16,cy+ch]],P.panel);
    for (const dir of [-1,1]) {
        const px=dir===1?mx:mx+mw;
        cv.line(px+dir*2,cy+4,px+dir*15,cy+ch-6,3,P.blue);
    }

    // Engine data, with a measured boost value and a target marker if available.
    const b = o.P(d.boost), target = o.P(d.boostTarget), peak = o.P(o.peakBoost);
    const bx = lx + 20, bw = lw - 40;
    label(cv, 'BOOST', bx, cy + 31);
    label(cv, o.pU.toUpperCase(), lx + lw - 20, cy + 31, 'right');
    fit(cv, held('boost', b, o.pDec, isNum(b) && b >= o.boostMax * .9), bx, cy + 108, 71, bw, isNum(b) && b >= o.boostMax * .9 ? P.red : P.ice);
    meter(cv, bx, cy + 122, bw, 12, b, o.boostMax, P.blue);
    if (isNum(target)) cv.fillRect(bx + bw * fraction(target, o.boostMax) - 1, cy + 117, 2, 22, P.text);
    if (isNum(peak)) cv.fillRect(bx + bw * fraction(peak, o.boostMax) - 1, cy + 122, 2, 12, P.ice);
    text(cv, 'TARGET ' + held('target', target, o.pDec), bx, cy + 165, 18, P.text, font);
    text(cv, 'PEAK ' + held('peakBoost', peak, o.pDec), lx + lw - 20, cy + 165, 18, P.text, { font: 'bold', align: 'right' });
    const valueY = cy + ch - 20, sw = bw / 3;
    cv.fillRect(bx, valueY - 66, bw, 1, P.line);
    [[o.powerEstimated ? 'POWER CALC' : 'POWER', o.power, o.powerU, 0, o.peakPower, o.powerMax], ['TORQUE', o.torque, o.torqueU, 0, o.peakTorque, o.torqueMax], ['LAMBDA', d.lambda, '', 2, null, 1.25]].forEach(([name, v, unit, dec, pk, max], i) => {
        const x = bx + i * sw;
        if (i) cv.fillRect(x - 8, valueY - 51, 1, 44, P.line);
        text(cv, name==='LAMBDA'?Units.name():name, x, valueY - 42, 12, P.dim, font);
        const lean = name === 'LAMBDA' && isNum(v) && v > 1.05 && isNum(d.boost) && d.boost > .5;
        fit(cv, name==='LAMBDA'?Units.ratio(v):held('metric.' + name,v,dec,lean), x, valueY - 12, 31, sw - 13, lean ? P.red : P.text);
        if (unit) text(cv, unit, x, valueY + 4, 12, P.dim, font);
        else if (name === 'LAMBDA') text(cv, !isNum(v) ? 'NO DATA' : v < .95 ? 'RICH' : v > 1.05 ? 'LEAN' : 'OK', x, valueY + 4, 12, lean ? P.red : P.dim, font);
        if (isNum(pk)) text(cv, 'PK ' + fmt(pk), x + sw - 14, valueY + 4, 11, P.dim, { font: 'bold', align: 'right' });
        meter(cv, x, valueY + 10, sw - 14, 3, v, max, P.blue);
    });

    // Speed and gear are the largest elements, separated for rapid reading.
    const split = mx + mw * .64, speedX = (mx + split) / 2, gearX = (split + mx + mw) / 2;
    const gear = o.gearText(d), gText = gear ? gear.num || gear.letter : '--';
    shiftLights(cv, mx + 52, cy + 22, mw - 104,o);
    const labelY = cy + 66, numberY = cy + ch * .76;
    label(cv, 'SPEED', speedX, labelY, 'center');
    label(cv, 'GEAR', gearX, labelY, 'center');
    cv.fillRect(split, cy + 50, 3, ch - 86, P.line);
    fit(cv, held('speed', o.V(d.speed)), speedX, numberY, 150, (split - mx) * .80, P.text, { font: 'num', align: 'center' });
    fit(cv, gText, gearX, numberY, 158, (mx + mw - split) * .80, rpmColor(rpm, red), { font: 'gear', align: 'center' });
    label(cv, o.vU.toUpperCase(), speedX, cy + ch - 19, 'center');
    label(cv, gear && gear.est ? 'ESTIMATED' : gear && gear.num ? gear.letter : '', gearX, cy + ch - 19, 'center');

    // Separate thermal rows deliberately use explicit units and missing-value dashes.
    const tx = rx + 19, tw = rw - 38;
    tempRow(cv, tx, cy + 15, tw, 'OIL', d.oil, o.T(d.oil), o.tU, o.oilWarn || 120, true);
    tempRow(cv, tx, cy + 59, tw, 'COOLANT', d.coolant, o.T(d.coolant), o.tU, o.coolantWarn || 110, true);
    tempRow(cv, tx, cy + 103, tw, 'INTAKE', d.iat, o.T(d.iat), o.tU, o.iatWarn || 60, false);
    const gy = cy + 155, gh = ch - 167;
    gCard(cv, tx, gy, tw, gh, d, o);
    rightRect = { x: rx + o.frame.touchX, y: gy + o.frame.touchY, w: rw, h: gh };

    const py = bottom - 45, half = (width - 38) / 2;
    const decel = isNum(d.gLong) ? Math.max(0, -d.gLong) : null;
    pedal(cv, edge, py, half, 'THROTTLE', d.throttle, 100, held('throttle', d.throttle) + (isNum(d.throttle) ? '%' : ''), P.blue);
    pedal(cv, edge + half + 38, py, half, d.brakeOn ? 'BRAKE ACTIVE' : 'BRAKING', decel, 1, held('braking', decel, 2) + (isNum(decel) ? ' g' : ''), P.red);
}

const LAYOUTS = ['phantom', 'apex', 'velocity', 'stealth', 'circuit', 'drag', 'twin', 'trace', 'twinpro', 'racepro', 'vector', 'halo'];
const normalizeLayout = (value) => LAYOUTS.includes(value) ? value : 'phantom';
function variantHeader(cv, W, y, name, d, o) {
    mark(cv, 25, y + 3, 32); wordmark(cv, 65, y + 26, 25);
    label(cv, name.toUpperCase(), W / 2, y + 26, 'center');
    if(name!=='CIRCUIT' && name!=='APEX' && name!=='STEALTH' && name!=='TWIN') label(cv, 'RPM ' + held('rpmHeader', d.rpm), W - 25, y + 25, 'right');
    headerInfo(cv, W, y, d, o);
}
function metric(cv, x, y, w, h, name, v, unit, max, pk, target, dec = 0, color = P.ice) {
    const val = Math.max(20, Math.min(42, h * .35)), by = y + h - 15;
    if (name === 'BOOST' && isNum(v) && v >= max * .9) color = P.red;
    label(cv, name, x, y + 16);
    text(cv, unit || '', x + w, y + 16, 12, P.dim, { font: 'bold', align: 'right' });
    fit(cv, held('metric.' + name, v, dec, name === 'BOOST' && isNum(v) && v >= max * .9), x, y + 18 + val, val, isNum(pk)?w*.53:w, color, {font:'num'});
    const peakText = held('peak.' + name, pk, dec), targetText = held('target.' + name, target, dec);
    if (isNum(pk)) fit(cv, 'PEAK ' + peakText, x + w, y + 18 + val, 16, w*.44, P.dim, { font: 'bold', align: 'right' });
    meter(cv, x, by, w, 8, v, max, color);
    if (isNum(target)) cv.fillRect(x + w * fraction(target, max) - 1, by - 3, 2, 14, P.text);
    if (isNum(pk)) cv.fillRect(x + w * fraction(pk, max) - 1, by, 2, 8, P.text);
    if (isNum(target)) {
        if (h < 95) text(cv, 'TARGET ' + targetText, x + w * .66, y + 18 + val, 14, P.dim, { font: 'bold', align: 'right' });
        else text(cv, 'TARGET ' + targetText, x, by - 4, 14, P.dim, font);
    }
}
function engineRows(cv, x, y, w, h, d, o) {
    const bh = (h - 8) / 3;
    metric(cv, x, y, w, bh, 'BOOST', o.P(d.boost), o.pU, o.boostMax, o.P(o.peakBoost), o.P(d.boostTarget), o.pDec);
    metric(cv, x, y + bh + 4, w, bh, o.powerEstimated ? 'POWER CALC' : 'POWER', o.power, o.powerU, o.powerMax, o.peakPower, null, 0, P.blue);
    metric(cv, x, y + 2 * (bh + 4), w, bh, 'TORQUE', o.torque, o.torqueU, o.torqueMax, o.peakTorque, null, 0, P.ice);
}
function lambda(cv, x, y, w, d) {
    label(cv, Units.name(), x, y);
    const status = !isNum(d.lambda) ? 'NO DATA' : d.lambda < .95 ? 'RICH' : d.lambda > 1.05 ? 'LEAN' : 'OK';
    const warning = status === 'LEAN' && isNum(d.boost) && d.boost > .5;
    text(cv, Units.ratio(d.lambda), x + w * .61, y + 3, 27, warning ? P.red : P.text, { font: 'num', align: 'right' });
    text(cv, status, x + w, y, 13, warning ? P.red : status === 'LEAN' ? P.amber : P.dim, { font: 'bold', align: 'right' });
    meter(cv, x, y + 8, w, 3, isNum(d.lambda) ? d.lambda - .65 : null, .6, P.ice);
}
function thermals(cv, x, y, w, d, o) {
    tempRow(cv, x, y, w, 'OIL', d.oil, o.T(d.oil), o.tU, o.oilWarn || 120, true);
    tempRow(cv, x, y + 42, w, 'COOLANT', d.coolant, o.T(d.coolant), o.tU, o.coolantWarn || 110, true);
    tempRow(cv, x, y + 84, w, 'INTAKE', d.iat, o.T(d.iat), o.tU, o.iatWarn || 60, false);
}
function rightTarget(cv, x, y, w, h, d, o) {
    gCard(cv, x, y, w, h, d, o);
    rightRect = { x: x + o.frame.touchX, y: y + o.frame.touchY, w, h };
}
function speedGear(cv, x, y, w, h, d, o, size) {
    const split = x + w * .68, gear = o.gearText(d), cx = (x + split) / 2, gx = (split + x + w) / 2;
    label(cv, 'SPEED', cx, y + 22, 'center'); label(cv, 'GEAR', gx, y + 22, 'center');
    fit(cv, held('speed', o.V(d.speed)), cx, y + h * .76, size, w * .62, P.text, { font: 'num', align: 'center' });
    fit(cv, gear ? gear.num || gear.letter : '--', gx, y + h * .76, size * 1.08, w * .265, rpmColor(d.rpm, o.red), { font: 'gear', align: 'center' });
    label(cv, o.vU.toUpperCase(), cx, y + h - 5, 'center');
    label(cv, gear && gear.est ? 'EST.' : gear && gear.num ? gear.letter : '', gx, y + h - 5, 'center');
}
function pedals(cv, W, bottom, d) {
    const each = (W - 84) / 2, decel = isNum(d.gLong) ? Math.max(0, -d.gLong) : null;
    pedal(cv, 25, bottom - 43, each, 'THROTTLE', d.throttle, 100, held('throttle', d.throttle) + (isNum(d.throttle) ? '%' : ''), P.blue);
    pedal(cv, 59 + each, bottom - 43, each, d.brakeOn ? 'BRAKE ACTIVE' : 'BRAKING', decel, 1, held('braking', decel, 2) + (isNum(decel) ? ' g' : ''), P.red);
}
function tachometer(cv, cx, cy, r, rpm, red, max, ticks = true) {
    const start = -132, end = 132, a = (v) => start + (end - start) * fraction(v, max);
    cv.arc(cx, cy, r - 12, r + 4, start, end, P.track);
    cv.arc(cx, cy, r - 12, r + 4, a(red), end, '#542934');
    if (isNum(rpm) && rpm > 0) {
        [[0, red * .82, P.bar], [red * .82, red * .96, P.amber], [red * .96, max, P.red]].forEach(([lo, hi, c]) => {
            if (rpm > lo) cv.arc(cx, cy, r - 12, r + 4, a(lo), a(Math.min(rpm, hi)), c);
        });
    }
    if (isNum(rpm)) {
        const theta=a(rpm)*Math.PI/180, sx=Math.sin(theta), sy=-Math.cos(theta);
        cv.line(cx+sx*(r-26),cy+sy*(r-26),cx+sx*(r+9),cy+sy*(r+9),4,P.needle);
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
    metric(cv,43,cy+14,side-36,91,o.powerEstimated?'POWER CALC':'POWER',o.power,o.powerU,o.powerMax,o.peakPower,null);
    metric(cv,43,cy+111,side-36,91,'TORQUE',o.torque,o.torqueU,o.torqueMax,o.peakTorque,null);
    metric(cv,43,cy+208,side-36,92,'BOOST',o.P(d.boost),o.pU,o.boostMax,o.P(o.peakBoost),o.P(d.boostTarget),o.pDec);
    lambda(cv, 43, cy + h - 20, side - 36, d);
    thermals(cv, right + 18, cy + 13, side - 36, d, o);
    rightTarget(cv, right + 18, cy + 150, side - 36, h - 165, d, o);
    const cx = W / 2, r = Math.min(167, (h - 20) / 2), mid = cy + h * .49;
    tachometer(cv, cx, mid, r, d.rpm, o.red, o.max);
    shiftLights(cv,cx-90,mid-88,180,o);
    const gr=o.gearText(d);
    fit(cv,gr?gr.num||gr.letter:'--',cx,mid+41,143,168,rpmColor(d.rpm,o.red),{font:'gear',align:'center'});
    label(cv,gr&&gr.est?'GEAR EST.':'GEAR',cx,mid+68,'center');
    text(cv,held('rpm',d.rpm)+' RPM',cx,mid+111,25,P.text,{font:'num',align:'center'});
    label(cv,'RPM x 1000',cx,mid+139,'center');
    const sx=cx-W*.18;
    fit(cv,held('speed',o.V(d.speed)),sx,mid+11,80,W*.118,P.text,{font:'num',align:'center'});
    label(cv,o.vU.toUpperCase(),sx,mid+39,'center');
    const tx=cx+W*.18;
    label(cv,'HP FUEL '+o.pU.toUpperCase(),tx,mid-41,'center');
    fit(cv,held('apexFuel',o.P(d.hpfp),0),tx,mid+20,51,W*.117,P.ice,{font:'num',align:'center'});
    fit(cv,'LP '+fmt(o.P(d.lpfp),o.pDec)+' '+o.pU,tx,mid+47,16,W*.11,P.dim,{font:'bold',align:'center'});
    pedals(cv, W, bottom, d);
}
function drawVelocity(cv, W, y, bottom, d, o) {
    variantHeader(cv, W, y, 'VELOCITY', d, o);
    const x = 25, w = W - 50, top = y + 42, barH = 68;
    cv.fillRect(x, top, w, barH, P.track);
    const filled = w * fraction(d.rpm, o.max), redX = x + w * fraction(o.red, o.max);
    cv.fillRect(redX, top, x + w - redX, barH, '#542934');
    if (filled > 0) {
        [[0, o.red * .82, P.bar], [o.red * .82, o.red * .96, P.amber], [o.red * .96, o.max, P.red]].forEach(([lo, hi, c]) => {
            const a = w * fraction(lo, o.max), b = Math.min(filled, w * fraction(hi, o.max));
            if (b > a) cv.fillRect(x + a, top, b - a, barH, c);
        });
    }
    for(let j=1;j<64;j++)cv.fillRect(x+j*w/64,top,j%8===0?4:2,barH,P.bg);
    if (isNum(d.rpm)) cv.fillRect(x + filled - 2, top - 3, 4, barH + 6, P.needle);
    for (let n = 0; n <= o.max; n += 1000) {
        const px = x + w * n / o.max;
        cv.fillRect(px, top + barH, 1, 7, P.dim);
        text(cv, n / 1000, px, top + barH + 25, 17, n >= o.red ? P.red : P.dim, { font: 'num', align: n === 0 ? 'left' : n === o.max ? 'right' : 'center' });
    }
    shiftLights(cv, x, top + barH + 34, w,o);
    const cy = top + barH + 55, h = bottom - cy - 54, lw = w * .33, rw = w * .27, mx = x + lw + 18, rx = W - x - rw, mw = rx - mx - 18;
    panel(cv, x, cy, lw, h); speedGear(cv,x+12,cy+5,lw-24,h-57,d,o,124);
    const fuelLine='E · '+fmt(d.ethanol,1)+'%    LP '+fmt(o.P(d.lpfp),o.pDec)+'    HP '+fmt(o.P(d.hpfp))+' '+o.pU;
    fit(cv,fuelLine,x+lw/2,cy+h-17,19,lw-28,P.ice,{font:'bold',align:'center'});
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
    text(cv, held('rpm', d.rpm, 0, rpmColor(d.rpm, o.red)), cx, cy + 59, 45, rpmColor(d.rpm, o.red), { font: 'num', align: 'center' });
    meter(cv, middleX + 20, cy + 77, middleW - 40, 5, d.rpm, o.max, rpmColor(d.rpm, o.red));
    cv.fillRect(middleX + 20 + (middleW - 40) * fraction(o.red, o.max), cy + 71, 2, 17, P.red);
    shiftLights(cv, middleX + 40, cy + 94, middleW - 80,o);
    speedGear(cv, middleX, cy + 123, middleW, h - 134, d, o, 158);
    pedals(cv, W, bottom, d);
}
function verticalGauge(cv, x, y, w, h, name, v, max, pk, target, unit, dec, color) {
    if (name === 'BOOST' && isNum(v) && v >= max * .9) color = P.red;
    label(cv, name, x + w / 2, y + 16, 'center');
    fit(cv, held('metric.' + name, v, dec, color), x + w / 2, y + 54, 37, w - 10, name === 'RPM' ? color : name === 'BOOST' && isNum(v) && v >= max * .9 ? P.red : P.text, { font: 'num', align: 'center' });
    if(unit!==name) label(cv, unit, x + w / 2, y + 74, 'center');
    const px = x + w * .24, pw = w * .52, py = y + 88, ph = h - 137;
    cv.roundRect(px, py, pw, ph, 4, P.track);
    const val = ph * fraction(v, max);
    if (val > 0) cv.fillRect(px + 1, py + ph - val, pw - 2, val, color);
    for (let i = 1; i <= 4; i++) cv.fillRect(px, py + ph * i / 4, pw, 1, P.dim);
    if (isNum(pk)) cv.fillRect(px - 3, py + ph * (1 - fraction(pk, max)), pw + 6, 2, P.text);
    if (isNum(target)) cv.fillRect(px - 5, py + ph * (1 - fraction(target, max)), pw + 10, 2, P.amber);
    const peakText = held('peak.' + name, pk, dec), targetText = held('target.' + name, target, dec);
    const title=name==='RPM'?'COLD ':'TARGET ';
    if (isNum(pk)) fit(cv,'PEAK '+peakText,x+w/2,y+h-29,15,w-8,P.ice,{font:'bold',align:'center'});
    fit(cv,isNum(target)?title+targetText:'MAX '+fmt(max),x+w/2,y+h-8,15,w-8,isNum(target)?P.amber:P.dim,{font:'bold',align:'center'});
}
function drawCircuit(cv, W, y, bottom, d, o) {
    variantHeader(cv, W, y, 'CIRCUIT', d, o);
    const cy = y + 42, h = bottom - cy - 55, lw = W * .252, rw = W * .278, rx = W - 25 - rw, mx = 25 + lw + 13, mw = rx - mx - 13;
    panel(cv, 25, cy, lw, h); panel(cv, mx, cy, mw, h); panel(cv, rx, cy, rw, h);
    speedGear(cv, 42, cy + 7, lw - 34, h * .44, d, o, 87);
    cv.fillRect(42, cy + h * .49, lw - 34, 1, P.line);
    label(cv, 'RPM', 42, cy + h * .57); text(cv, held('rpm', d.rpm, 0, rpmColor(d.rpm, o.red)), 25 + lw - 17, cy + h * .58, 29, rpmColor(d.rpm, o.red), { font: 'num', align: 'right' });
    revBand(cv, 42, cy + h * .63, lw - 34, 21, d.rpm, o.max, o.red, 18);
    shiftLights(cv, 42, cy + h * .76, lw - 34,o);
    lambda(cv, 42, cy + h - 22, lw - 34, d);
    const cell = (mw - 16) / 3;
    verticalGauge(cv, mx + 8, cy + 15, cell, h - 25, 'BOOST', o.P(d.boost), o.boostMax, o.P(o.peakBoost), o.P(d.boostTarget), o.pU, o.pDec, P.ice);
    verticalGauge(cv, mx + 8 + cell, cy + 15, cell, h - 25, o.powerEstimated ? 'POWER CALC' : 'POWER', o.power, o.powerMax, o.peakPower, null, o.powerU, 0, P.blue);
    verticalGauge(cv, mx + 8 + 2 * cell, cy + 15, cell, h - 25, 'TORQUE', o.torque, o.torqueMax, o.peakTorque, null, o.torqueU, 0, P.ice);
    thermals(cv, rx + 16, cy + 14, rw - 32, d, o); rightTarget(cv, rx + 16, cy + 154, rw - 32, h - 168, d, o);
    pedals(cv, W, bottom, d);
}
// Graph uses actual presentation samples. Invalid or interrupted values create gaps.
function graph(cv,g,x,y,w,h){
    g=Units.graph(g);
    const ok=g && g.samples && g.samples.length;
    const [title,lo,hi]=ok?g.range:['TRACE',0,1];
    label(cv,title,x,y+17);
    label(cv,ok?(g.window/1000)+' s':'NO DATA',x+w,y+17,'right');
    y+=29; h-=32;
    for(let i=0;i<=4;i++)cv.fillRect(x,y+i*h/4,w,1,P.line);
    for(let i=1;i<8;i++)cv.fillRect(x+i*w/8,y,1,h,P.line);
    if(!ok)return;
    let prev=null;
    for(const [time,value] of g.samples){
        if(!isNum(value)){prev=null;continue;}
        const px=x+w*clamp(1-(g.last-time)/g.window), py=y+h*(1-clamp((value-lo)/(hi-lo)));
        if(prev)cv.line(prev[0],prev[1],px,py,3,P.ice);
        prev=[px,py];
    }
    if(prev)cv.circle(prev[0],prev[1],4,P.blue);
    const latest=g.samples[g.samples.length-1][1];
    fit(cv,title===Units.name()?Units.fixed(latest):fmt(latest,title.includes('BAR')?2:1),x+w*.60,y-12,19,w*.26,P.ice,{font:'num',align:'center'});
}
function sideBank(cv,x,y,w,h,d,o){
    thermals(cv,x,y,w,d,o);
    rightTarget(cv,x,y+140,w,h-145,d,o);
}
function drawDrag(cv,W,y,bottom,d,o){
    variantHeader(cv,W,y,'DRAG',d,o);
    const top=y+53,h=bottom-top-65,left=W*.235,right=W*.74,cx=W*.49;
    const gr=o.gearText(d);
    metric(cv,25,top,left-45,115,'BOOST',o.P(d.boost),o.pU,o.boostMax,o.P(o.peakBoost),o.P(d.boostTarget),o.pDec);
    const rows=[['LP FUEL',fmt(o.P(d.lpfp),o.pDec)+' '+o.pU],['HP FUEL',fmt(o.P(d.hpfp))+' '+o.pU],['ENGINE E',fmt(d.ethanol,1)+' %']];
    rows.forEach(([name,val],i)=>{
        label(cv,name,25,top+157+i*61);
        fit(cv,val,left-25,top+157+i*61,25,left-154,P.text,{font:'num',align:'right'});
    });
    lambda(cv,25,top+h-13,left-45,d);
    for(const sign of [-1,1]){
        const x=cx+sign*W*.196;
        for(let j=0;j<15;j++){
            const t=(j+1)/15, px=x+sign*j*2;
            cv.fillRect(px-25,top+h-24-j*h/15,50,17,t<=fraction(d.rpm,o.red)?rpmColor(t*o.red,o.red):P.track);
        }
    }
    shiftLights(cv,cx-184,top,368,o);
    fit(cv,gr?gr.num||gr.letter:'--',cx,top+200,224,284,rpmColor(d.rpm,o.red),{font:'gear',align:'center'});
    label(cv,gr&&gr.est?'GEAR EST.':'GEAR',cx,top+231,'center');
    fit(cv,held('speed',o.V(d.speed))+' '+o.vU,cx,top+h-19,66,W*.30,P.text,{font:'num',align:'center'});
    sideBank(cv,right,top,W-right-25,h,d,o);
    pedals(cv,W,bottom,d);
}
function drawTwin(cv,W,y,bottom,d,o){
    variantHeader(cv,W,y,'TWIN',d,o);
    const cy=(bottom+y)/2-27,l=W*.33,r=W*.66,rad=149;
    const limit=o.vU==='mph'?200:320;
    tachometer(cv,l,cy,rad,d.rpm,o.red,o.max);
    fit(cv,held('rpm',d.rpm),l,cy+12,56,197,P.text,{font:'num',align:'center'});
    label(cv,'RPM x 1000',l,cy+47,'center');
    speedDial(cv,r,cy,rad,o.V(d.speed),limit,o.vU);
    const gr=o.gearText(d);
    shiftLights(cv,W*.5-84,cy-121,168,o);
    fit(cv,gr?gr.num||gr.letter:'--',W*.5,cy+45,146,W*.109,rpmColor(d.rpm,o.red),{font:'gear',align:'center'});
    label(cv,gr&&gr.est?'GEAR EST.':'GEAR',W*.5,cy+78,'center');
    engineRows(cv,25,y+60,W*.195,bottom-y-170,d,o);
    lambda(cv,25,bottom-81,W*.195,d);
    sideBank(cv,W*.773,y+61,W*.227-25,bottom-y-127,d,o);
    pedals(cv,W,bottom,d);
}
function speedDial(cv,x,y,r,v,limit,unit){
    cv.arc(x,y,r-12,r+4,-132,132,P.track);
    if(isNum(v)&&v>0)cv.arc(x,y,r-12,r+4,-132,-132+264*fraction(v,limit),P.ice);
    for(let j=0;j<=8;j++){
        if(r<125 && j%2)continue;
        const a=(-132+33*j)*Math.PI/180;
        text(cv,Math.round(limit*j/8),x+Math.sin(a)*(r-36),y-Math.cos(a)*(r-36)+5,14,P.dim,{font:'num',align:'center'});
    }
    fit(cv,held('speed',v),x,y+14,61,r<125?r*.86:r*1.17,P.text,{font:'num',align:'center'});
    label(cv,unit.toUpperCase(),x,y+43,'center');
}
function drawTrace(cv,W,y,bottom,d,o){
    variantHeader(cv,W,y,'TRACE',d,o);
    const x=25,top=y+55,h=bottom-top-63,w=W*.28,m=W*.33,r=W*.75;
    speedGear(cv,x,top,w,h*.53,d,o,104);
    shiftLights(cv,x,top+h*.56,w,o);
    metric(cv,x,top+h*.62,w,h*.37,'BOOST',o.P(d.boost),o.pU,o.boostMax,o.P(o.peakBoost),o.P(d.boostTarget),o.pDec);
    graph(cv,o.graph,m,top,W*.38,h-62);
    lambda(cv,m,top+h-14,W*.38,d);
    sideBank(cv,r,top,W-r-25,h,d,o);
    pedals(cv,W,bottom,d);
}
const Studio = require('./hz_studio');
function proFace(cv,s,box) {
    box.alarm = warning(s);
    box.coach = shiftLabel(s.shiftCall);
    if(Studio.has(s.playLayout))return Studio.draw(cv,s,box);
    return Pro.draw(cv,s,box);
}
function drawQm(cv, t, d, o) {
    o = Object.assign({}, o, {
        rpm:d.rpm,speed:d.speed,freshness:d.freshness,redlineAvailable:isNum(o.red) && o.red>0,
        red: isNum(o.red) && o.red > 0 ? o.red : 7000,
        max: isNum(o.max) && o.max > 0 ? o.max : 8000,
        boostMax: isNum(o.boostMax) && o.boostMax > 0 ? o.boostMax : 37,
    });
    palette(o);
    const selection = normalizeLayout(o.playLayout);
    scope('dash.', [selection, o.vU, o.tU, o.pU, o.powerU, o.torqueU, o.gaugeChoice, o.displayProfile]);
    o.shiftIndicator = shiftStyle(o.displayProfile, o.shiftIndicator);
    const pl = cv.place;
    o.frame = dashboardFrame(pl, o.full, o.left);
    const { full, width: W, left } = o.frame;
    const extra = full ? Math.max(0, Math.min(200, cv.extra || 0)) : 0;
    const y = o.G.TOP, bottom = o.G.BOTTOM + extra;
    if (full) cv.xf(pl.scale, left * pl.scale, pl.oy + (o.dy || 0) * pl.scale);
    try {
        if (selection === 'phantom') return drawPhantom(cv, W, y, bottom, d, o);
        if(Studio.has(selection)){
            rightRect={x:W*.739+o.frame.touchX,y:y+.68*(bottom-y)+o.frame.touchY,w:W*.24,h:.295*(bottom-y)};
            const rear=o.xd&&o.xd.rear;
            const detail=showDrive?'xDRIVE   '+(isNum(rear)?fmt(100-rear)+'% F':'--'):
                'G-FORCE   '+(isNum(d.gLat)&&isNum(d.gLong)?fmt(Math.hypot(d.gLat,d.gLong),2):'--');
            return proFace(cv,Pro.dashboard(d,o),{w:W,h:bottom-y,y,detail});
        }
        if (Pro.isPro(selection)) {
            const s=Pro.dashboard(d,o);
            const part = W*.18;
            const x = W-part-12, yy = y+40;
            rightRect={x:x+o.frame.touchX,y:yy+o.frame.touchY,w:part,h:bottom-yy};
            return proFace(cv,s,{w:W,y,h:bottom-y,aux:()=>{
                const valid=isNum(d.gLat)&&isNum(d.gLong);
                const split = o.xd && o.xd.rear;
                const copy=showDrive ? 'xDRIVE SPLIT   FRONT '+(isNum(split)?fmt(100-split)+'%':'--') :
                    'G-FORCE   '+(valid?fmt(Math.hypot(d.gLat,d.gLong),2)+' G':'--');
                fit(cv,copy,W*.976,y+27,16,W*.18,P.dim,{font:'bold',align:'right'});
            }});
        }
        cv.fillRect(0, y, W, bottom - y, selection === 'stealth' ? Appearance.background(o.appearance && o.appearance.background,'#05090f') : P.bg);
        ({ apex: drawApex, velocity: drawVelocity, stealth: drawStealth, circuit: drawCircuit, drag:drawDrag, twin:drawTwin, trace:drawTrace })[selection](cv, W, y, bottom, d, o);
    } finally { if (full) cv.xf(); }
}

// iDrive 8 widgets and iDrive 7 panels share typography and status colors,
// while each composition deliberately prioritizes a different instrument.
function widgetSpeed(cv, s, x, y, w, size) {
    fit(cv, held('speed', s.speed), x, y, size, w, P.text, { font: 'num', align: 'center' });
    label(cv, (s.vUnit || 'km/h').toUpperCase(), x, y + 23, 'center');
}
function widgetGear(cv, s, x, y, w, size) {
    fit(cv, s.gear || '--', x, y, size, w, rpmColor(s.rpm, s.red), { font: 'gear', align: 'center' });
    label(cv, 'GEAR', x, y + 21, 'center');
}
function widgetRpm(cv, s, x, y, w, h, segments = false) {
    label(cv, 'RPM', x, y);
    fit(cv, held('rpm', s.rpm, 0, rpmColor(s.rpm, s.red)), x + w, y, 25, w - 50, rpmColor(s.rpm, s.red), { font: 'num', align: 'right' });
    if (segments) revBand(cv, x, y + 12, w, h, s.rpm, s.red, s.red, 22);
    else meter(cv, x, y + 12, w, h, s.rpm, s.red, rpmColor(s.rpm, s.red));
    if (isNum(s.coldLimit)) cv.fillRect(x + w * fraction(s.coldLimit, s.red) - 1, y + 8, 2, h + 8, P.amber);
    shiftLights(cv, x + 5, y + h + 20, w - 10,s);
}
function boostBox(cv, s, x, y, w, h) {
    const warn = isNum(s.boost) && s.boost >= s.boostMax * .9;
    label(cv, 'BOOST', x, y + 14);
    label(cv, (s.pUnit || 'psi').toUpperCase(), x + w, y + 14, 'right');
    const value = held('boost', s.boost, 1, warn);
    fit(cv, value, x, y + Math.min(90, h * .59), Math.min(70, h * .45), w, warn ? P.red : P.ice);
    const by = y + h - 28;
    meter(cv, x, by, w, 10, s.boost, s.boostMax, warn ? P.red : P.blue);
    if (isNum(s.boostTarget)) cv.fillRect(x + w * fraction(s.boostTarget, s.boostMax) - 1, by - 3, 2, 16, P.amber);
    if (isNum(s.peak)) cv.fillRect(x + w * fraction(s.peak, s.boostMax) - 1, by, 2, 10, P.text);
    fit(cv, 'TARGET ' + held('boostTarget', s.boostTarget, 1), x, y + h, 17, w * .47, P.dim, font);
    fit(cv, 'PEAK ' + held('peakBoost', s.peak, 1), x + w, y + h, 17, w * .46, P.dim, { font: 'bold', align: 'right' });
}
function thermalCells(cv, s, x, y, w, size) {
    const values = [['OIL', s.oil, s.oilWarn||120], ['COOLANT', s.coolant, s.coolantWarn||110], ['GEARBOX', s.gearbox, s.gearboxWarn||115], ['INTAKE', s.iat, s.iatWarn||60]];
    const cw = w / values.length;
    values.forEach(([name, raw, warn], i) => {
        const px = x + i * cw, colour = tempColor(raw, warn, name !== 'INTAKE');
        const value = held('temp.' + name, isNum(raw) ? s.T(raw) : null, 0, colour);
        fit(cv,name,px+cw/2,y,18,cw-9,P.dim,{font:'bold',align:'center'});
        fit(cv, value + (isNum(raw) ? s.tUnit : ''), px + cw / 2, y + size + 4, size, cw - 8, colour, { font: 'num', align: 'center' });
        if (i) cv.line(px, y - 11, px, y + size + 4, 1, P.line);
    });
}
function widgetFooter(cv, s, x, W, H) {
    const w = W - x * 2;
    cv.fillRect(x, H - 117, w, 1, P.line);
    thermalCells(cv, s, x, H - 96, w, W >= 780 ? 35 : 29);
    cv.fillRect(x, H - 47, w, 1, P.line);
    const lean = isNum(s.lambda) && s.lambda > 1.05 && isNum(s.boost) && s.boost > (s.pUnit === 'psi' ? 7.25 : String(s.pUnit).toLowerCase() === 'kpa' ? 50 : .5);
    fit(cv, Units.name()+' '+Units.ratio(s.lambda), x, H - 16, 14, w * .30, lean ? P.red : P.dim, font);
    fit(cv, 'THR ' + held('throttle', s.throttle) + (isNum(s.throttle) ? '%' : ''), W / 2, H - 16, 14, w * .24, P.dim, { font: 'bold', align: 'center' });
    if (s.brake) text(cv, 'BRAKE', W - x, H - 16, 14, P.red, { font: 'bold', align: 'right' });
    else if (s.ghost && isNum(s.ghost.delta)) fit(cv, 'GHOST ' + fmt(s.ghost.delta, 2) + 's', W - x, H - 16, 14, w * .31, s.ghost.delta <= 0 ? P.green : P.amber, { font: 'bold', align: 'right' });
    else if (!isNum(s.rpm) || !isNum(s.speed) || !isNum(s.boost)) label(cv, 'NO DATA', W - x, H - 16, 'right');
}
function widgetState(s) {
    palette(s);
    return Object.assign({}, s, {
        redlineAvailable:isNum(s.red) && s.red>0,
        red: isNum(s.red) && s.red > 0 ? s.red : 7000,
        boostMax: isNum(s.boostMax) && s.boostMax > 0 ? s.boostMax : 37,
        T: s.T || ((n) => n),
        shiftIndicator: shiftStyle(s.displayProfile, s.shiftIndicator),
    });
}
function drawWidget(cv, s) {
    s = widgetState(s);
    const W = cv.w, H = cv.h, pad = 22, width = W - 2 * pad;
    const layout = normalizeLayout(s.playLayout), wide = W >= 780, large = W >= 840;
    if(Studio.has(layout)||Pro.isPro(layout)) return proFace(cv,s,{w:W,h:H});
    scope('cluster.widget.', [layout, W, H, s.vUnit, s.tUnit, s.pUnit]);
    cv.clear([0, 0, 0, 0]);
    if (layout === 'stealth') cv.roundRect(1, 1, W - 2, H - 2, 5, Appearance.background(s.appearance && s.appearance.background,'#05080c'));
    else if (layout === 'velocity' || layout === 'circuit') {
        cv.fillRect(1, 1, W - 2, H - 2, P.bg);
        cv.strokeRoundRect(1, 1, W - 2, H - 2, 3, 1, P.line);
    } else panel(cv, 1, 1, W - 2, H - 2);
    mark(cv, pad, 9, 29);
    wordmark(cv, pad + 35, 32, 22);
    if (isNum(s.coldLimit)) fit(cv, 'COLD LIMIT ' + fmt(s.coldLimit), W - pad, 32, 15, width * .29, P.amber, { font: 'bold', align: 'right' });
    const x = pad, bottom = H - 132;
    const hasNotice = shiftNotice(cv, s, W * .60, 32, 15, width * .34);
    if (!hasNotice && wide) label(cv, layout.toUpperCase(), W * .59, 32, 'center');
    if (layout === 'phantom') {
        const split = W * (large ? .53 : .56), right = split + 15;
        panel(cv, x, 49, split - x - 9, bottom - 49);
        widgetSpeed(cv, s, x + (split - x) * .31, large ? 183 : 202, (split - x) * .565, wide ? 116 : 88);
        widgetGear(cv, s, x + (split - x) * .795, large ? 183 : 202, (split - x) * .27, wide ? 110 : 96);
        cv.fillRect(x+(split-x)*.63,96,2,147,P.line);
        if (large) {
            label(cv, 'THROTTLE INPUT', x + 14, bottom - 38);
            meter(cv, x + 14, bottom - 29, split - x - 37, 8, s.throttle, 100, P.blue);
        }
        widgetRpm(cv, s, right, 79, W - pad - right, 23, true);
        boostBox(cv, s, right, 159, W - pad - right, bottom - 164);
    } else if (layout === 'apex') {
        const cx = W * (large ? .30 : wide ? .35 : .33), cy = 191, r = wide ? 139 : 123;
        tachometer(cv,cx,cy,r,s.rpm,s.red,Math.ceil(s.red/1000)*1000,true);
        shiftLights(cv,cx-62,cy-59,124,s);
        widgetGear(cv,s,cx,cy+22,r*.9,91);
        fit(cv,'RPM x 1000',cx,cy+72,15,120,P.dim,{font:'bold',align:'center'});
        fit(cv,held('speed',s.speed)+' '+s.vUnit,cx,cy+128,38,r*1.84,P.text,{font:'num',align:'center'});
        const bx = W * (large ? .54 : .61), bw = W - pad - bx;
        label(cv, 'RPM', bx, 80);
        fit(cv, held('rpm', s.rpm, 0, rpmColor(s.rpm, s.red)), bx + bw, 85, 34, bw * .85, rpmColor(s.rpm, s.red), { font: 'num', align: 'right' });
        boostBox(cv, s, bx, 122, bw, bottom - 135);
    } else if (layout === 'velocity') {
        widgetRpm(cv, s, x, 68, width, wide ? 47 : 36);
        const mid = large ? W * .60 : wide ? W * .56 : W * .54;
        widgetSpeed(cv, s, x + (mid - x) * .35, 269, (mid - x) * .65, wide ? 106 : 86);
        widgetGear(cv, s, x + (mid - x) * .81, 260, (mid - x) * .29, wide ? 83 : 65);
        cv.fillRect(mid, 161, 1, bottom - 165, P.line);
        boostBox(cv, s, mid + 19, 159, W - pad - mid - 19, bottom - 164);
    } else if (layout === 'stealth') {
        const cx = W * .565;
        widgetSpeed(cv, s, cx, 198, width * .46, wide ? 135 : 101);
        widgetGear(cv, s, W * .86, 200, W * .16, wide ? 77 : 60);
        label(cv, 'RPM', x, 94);
        fit(cv, held('rpm', s.rpm, 0, rpmColor(s.rpm, s.red)), x, 133, 46, W * .24, rpmColor(s.rpm, s.red));
        meter(cv, x, 141, W * .22, 4, s.rpm, s.red, rpmColor(s.rpm, s.red));
        shiftLights(cv, x, 154, W * .22,s);
        boostBox(cv, s, x, 200, W * .35, bottom - 203);
        const tx = W * .44;
        label(cv, 'THROTTLE INPUT', tx, 287);
        meter(cv, tx, 300, W - pad - tx, 5, s.throttle, 100, P.blue);
    } else {
        if(layout==='drag'){
            const side=width*.275;
            widgetSpeed(cv,s,x+side/2,211,side,75);
            for(const sign of [-1,1]){
                const px=W/2+sign*W*.135;
                for(let i=0;i<12;i++)cv.fillRect(px-7,314-21*i,14,15,(i+1)/12<=fraction(s.rpm,s.red)?rpmColor((i+1)*s.red/12,s.red):P.track);
            }
            widgetGear(cv,s,W/2,226,W*.218,141);
            shiftLights(cv,W/2-64,106,128,s);
            fit(cv,held('rpm',s.rpm)+' RPM',W/2,302,22,W*.24,P.ice,{font:'num',align:'center'});
            boostBox(cv,s,W*.68,98,W*.32-pad,205);
        } else if(layout==='twin'){
            const r=Math.min(118,width*.178),cy=174;
            tachometer(cv,W*.22,cy,r,s.rpm,s.red,Math.ceil(s.red/1000)*1000,false);
            fit(cv,held('rpm',s.rpm),W*.22,cy+12,38,r*1.45,P.text,{font:'num',align:'center'});
            label(cv,'RPM',W*.22,cy+35,'center');
            speedDial(cv,W*.78,cy,r,s.speed,s.vUnit==='mph'?200:320,s.vUnit||'km/h');
            widgetGear(cv,s,W/2,cy+25,W*.15,89);
            shiftLights(cv,W/2-52,cy-60,104,s);
            fit(cv,'BOOST '+held('boost',s.boost,1)+' '+s.pUnit+'    TARGET '+held('target',s.boostTarget,1)+'    PEAK '+held('pk',s.peak,1),W/2,314,20,width,P.ice,{font:'bold',align:'center'});
        } else if(layout==='trace'){
            widgetRpm(cv,s,x,73,width,12);
            graph(cv,s.graph,x,140,width*.53,178);
            widgetSpeed(cv,s,W*.675,200,W*.235,65);
            widgetGear(cv,s,W*.884,200,W*.135,63);
            fit(cv,'BOOST '+held('boost',s.boost,1)+' '+s.pUnit,W*.76,277,22,width*.40,P.ice,{font:'bold',align:'center'});
            fit(cv,'TARGET '+held('target',s.boostTarget,1)+'   PEAK '+held('pk',s.peak,1),W*.76,312,16,width*.41,P.dim,{font:'bold',align:'center'});
        } else {
        const cell = W * (large ? .28 : .33), right = cell + 12, mid = (W - pad - right) / 2;
        widgetGear(cv, s, cell * .52, 131, cell * .72, 72);
        widgetSpeed(cv, s, cell * .52, 271, cell * .84, wide ? 91 : 74);
        cv.fillRect(cell, 52, 1, bottom - 55, P.line);
        verticalGauge(cv, right, 53, mid - 8, bottom - 59, 'BOOST', s.boost, s.boostMax, s.peak, s.boostTarget, s.pUnit, 1, P.ice);
        verticalGauge(cv, right + mid, 53, mid - 8, bottom - 76, 'RPM', s.rpm, s.red, null, s.coldLimit, 'RPM', 0, rpmColor(s.rpm, s.red));
        shiftLights(cv, right + mid + 12, bottom - 12, mid - 32,s);
    }
    }
    widgetFooter(cv, s, pad, W, H);
}

// The original cluster-render panel is built in three bitmap layers and retains
// the original target bounds. No selection adds a layer to a factory warning surface.
function drawPanel7(cv, s, part) {
    s = widgetState(s);
    const W = cv.w, H = cv.h, pad = 30, inner = W - pad * 2, cx = W / 2;
    const layout = normalizeLayout(s.playLayout);
    if(s.playLayout==='strata')return require('./hz_strata').draw(cv,s,part,warning(s),shiftLabel(s.shiftCall));
    if(Studio.has(layout)||Pro.isPro(layout)) return proFace(cv,s,{w:W*3,h:H,offset:W*['left','centre','right'].indexOf(part)});
    scope('cluster.id7.' + part + '.', [layout, s.vUnit, s.tUnit, s.pUnit]);
    cv.clear(layout === 'stealth' ? Appearance.background(s.appearance && s.appearance.background,'#05080c') : P.bg);
    if (layout === 'phantom' || layout === 'apex') panel(cv, 10, 24, W - 20, H - 48);
    if (layout === 'circuit') cv.strokeRoundRect(10, 24, W - 20, H - 48, 3, 1, P.line);
    if (part === 'left') {
        mark(cv, pad, 45, 29); wordmark(cv, pad + 36, 68, 25);
        if(layout==='drag'){
            label(cv,'ROAD SPEED',cx,132,'center');
            widgetSpeed(cv,s,cx,265,inner,148);
            meter(cv,pad,324,inner,23,s.speed,s.vUnit==='mph'?180:300,P.blue);
            label(cv,s.brake?'BRAKE ACTIVE':'BRAKE',cx,391,'center');
        } else if (layout === 'apex' || layout==='twin') {
            const r = 152, cy = 269, limit = s.vUnit === 'mph' ? 180 : 300;
            cv.arc(cx, cy, r - 10, r, -132, 132, P.track);
            if (isNum(s.speed) && s.speed > 0) cv.arc(cx, cy, r - 10, r, -132, -132 + 264 * fraction(s.speed, limit), P.blue);
            for (let v = 0; v <= limit; v += limit / 6) {
                const a = (-132 + 264 * v / limit) * Math.PI / 180;
                text(cv, Math.round(v), cx + Math.sin(a) * 127, cy - Math.cos(a) * 127 + 5, 16, P.dim, { font: 'num', align: 'center' });
            }
            widgetSpeed(cv, s, cx, 302, inner * .60, 88);
        } else if (layout === 'velocity') {
            label(cv, 'ROAD SPEED', pad, 131);
            widgetSpeed(cv, s, cx, 267, inner, 155);
            meter(cv, pad, 324, inner, 21, s.speed, s.vUnit === 'mph' ? 180 : 300, P.blue);
        } else if (layout === 'circuit') {
            label(cv, 'ROAD SPEED', pad, 128);
            widgetSpeed(cv, s, cx, 253, inner, 132);
            cv.line(pad, 301, W - pad, 301, 1, P.line);
            label(cv, 'BRAKE', pad, 346);
            text(cv, s.brake ? 'ACTIVE' : '--', W - pad, 347, 22, s.brake ? P.red : P.dim, { font: 'bold', align: 'right' });
        } else {
            label(cv, 'SPEED', cx, layout === 'stealth' ? 199 : 153, 'center');
            widgetSpeed(cv, s, cx, 311, inner, layout === 'stealth' ? 162 : 136);
        }
        pedal(cv, pad, H - 120, inner, 'THROTTLE', s.throttle, 100, held('throttle', s.throttle) + (isNum(s.throttle) ? '%' : ''), P.blue);
    } else if (part === 'centre') {
        if (isNum(s.coldLimit)) text(cv, 'COLD LIMIT ' + fmt(s.coldLimit), cx, 58, 15, P.amber, { font: 'bold', align: 'center' });
        if (layout === 'apex') {
            tachometer(cv, cx, 261, 173, s.rpm, s.red, s.red, true);
            shiftLights(cv, cx - 95, 162, 190,s);
            widgetGear(cv, s, cx, 318, 208, 125);
            fit(cv, held('rpm', s.rpm, 0, rpmColor(s.rpm, s.red)) + ' RPM', cx, 400, 28, inner, rpmColor(s.rpm, s.red), { font: 'num', align: 'center' });
        } else if(layout==='drag'){
            for(const side of [-1,1])for(let j=0;j<15;j++){
                const v=(j+1)/15;
                cv.fillRect(cx+side*183-17,394-j*21,34,15,fraction(s.rpm,s.red)>=v?rpmColor(v*s.red,s.red):P.track);
            }
            shiftLights(cv,cx-112,106,224,s);
            widgetGear(cv,s,cx,300,259,189);
            fit(cv,held('rpm',s.rpm)+' RPM',cx,392,32,294,P.text,{font:'num',align:'center'});
        } else if(layout==='twin'){
            shiftLights(cv,pad,105,inner,s);
            widgetGear(cv,s,cx,311,inner,236);
            widgetRpm(cv,s,pad,382,inner,14,true);
        } else if(layout==='trace'){
            widgetRpm(cv,s,pad,92,inner,15);
            widgetGear(cv,s,cx,237,inner,121);
            graph(cv,s.graph,pad,280,inner,135);
        } else if (layout === 'velocity') {
            widgetRpm(cv, s, pad, 113, inner, 67);
            widgetGear(cv, s, cx, 381, inner, 158);
        } else if (layout === 'stealth') {
            widgetGear(cv, s, cx, 322, inner, 190);
            widgetRpm(cv, s, pad + 39, 121, inner - 78, 4);
        } else if (layout === 'circuit') {
            verticalGauge(cv, pad, 105, 185, 284, 'RPM', s.rpm, s.red, null, s.coldLimit, 'RPM', 0, rpmColor(s.rpm, s.red));
            widgetGear(cv, s, W * .73, 299, W * .40, 112);
            shiftLights(cv, pad, 407, inner,s);
        } else {
            widgetRpm(cv, s, pad, 110, inner, 25, true);
            widgetGear(cv, s, cx, 350, inner, 146);
        }
        if (!shiftNotice(cv, s, cx, 447, 19, inner) && s.ghost && isNum(s.ghost.delta)) {
            label(cv, 'GHOST ' + fmt(s.ghost.delta, 2) + 's', cx, 447, 'center');
        }
        label(cv, Units.name(), pad, H - 54);
        const lambdaColor = isNum(s.lambda) && s.lambda > 1.05 && isNum(s.boost) && s.boost > (s.pUnit === 'psi' ? 7.25 : String(s.pUnit).toLowerCase() === 'kpa' ? 50 : .5) ? P.red : P.text;
        text(cv, Units.ratio(s.lambda), W - pad, H - 54, 30, lambdaColor, { font: 'num', align: 'right' });
    } else {
        if (layout === 'apex'||layout==='twin') {
            const cy = 183, r = 120;
            cv.arc(cx, cy, r - 13, r, -125, 125, P.track);
            if (isNum(s.boost) && s.boost > 0) cv.arc(cx, cy, r - 13, r, -125, -125 + 250 * fraction(s.boost, s.boostMax), P.ice);
            label(cv, 'BOOST ' + (s.pUnit || 'psi'), cx, cy - 10, 'center');
            fit(cv, held('boost', s.boost, 1), cx, cy + 55, 66, 180, P.ice, { font: 'num', align: 'center' });
            fit(cv, 'TARGET ' + held('boostTarget', s.boostTarget, 1) + '   PEAK ' + held('peakBoost', s.peak, 1), cx, 269, 15, inner, P.dim, { font: 'bold', align: 'center' });
        } else if (layout === 'circuit') {
            verticalGauge(cv, pad, 52, 180, 224, 'BOOST', s.boost, s.boostMax, s.peak, s.boostTarget, s.pUnit, 1, P.ice);
            label(cv,'SCALE',238,117);
            fit(cv,fmt(s.boostMax)+' '+s.pUnit,238,164,32,W-268,P.ice);
            label(cv,'OIL ALERT',238,213);
            fit(cv,fmt(s.T(s.oilWarn||120))+' '+s.tUnit,238,251,28,W-268,P.amber);
        } else {
            boostBox(cv, s, pad, layout === 'stealth' ? 108 : 71, inner, layout === 'velocity' ? 176 : 179);
        }
        const entries = [['OIL', s.oil, s.oilWarn||120], ['COOLANT', s.coolant, s.coolantWarn||110], ['GEARBOX', s.gearbox, s.gearboxWarn||115], ['INTAKE', s.iat, s.iatWarn||60]];
        if (layout === 'circuit' || layout === 'stealth') {
            entries.forEach(([name, raw, hot], i) => {
                const col = i % 2, row = Math.floor(i / 2), x = pad + col * inner / 2, y = 307 + row * 94;
                label(cv, name, x, y);
                const color = tempColor(raw, hot, name !== 'INTAKE');
                fit(cv, held('temp.' + name, isNum(raw) ? s.T(raw) : null, 0, color) + (isNum(raw) ? s.tUnit : ''), x, y + 44, 38, inner / 2 - 10, color);
            });
        } else {
            entries.forEach(([name, raw, hot], i) => tempRow(cv, pad, 286 + i * 51, inner, name, raw, isNum(raw) ? s.T(raw) : null, s.tUnit || '', hot, name !== 'INTAKE'));
        }
    }
}

// HUD hardware scales this logical surface. All five arrangements retain the
// user's independent boost, shift, temperature and logo visibility options.
function drawHud(cv, state, opts, flash) {
    const s = widgetState(state), W = cv.w, H = cv.h, layout = normalizeLayout(s.playLayout);
    if(s.appearance && s.appearance.reduced)flash=true;
    if(!Appearance.validRpm(s))opts=Object.assign({},opts,{shift:false});
    scope('cluster.hud.', [layout, W, H, s.vUnit, s.pUnit, s.tUnit]);
    cv.clear([0, 0, 0, 0]);
    if (opts.splash) { wordmark(cv, W / 2, H / 2, Math.min(42, W / 8), 'center'); return; }
    const shiftColor = rpmColor(s.rpm, s.red), activeRed = isNum(s.rpm) && s.rpm >= s.red;
    const boostColor = isNum(s.boost) && s.boost >= s.boostMax * .9 ? P.red : P.ice;
    function read(key, val, x, y, size, width, color, align = 'center', dec = 0) {
        fit(cv, held(key, val, dec, color), x, y, size, width, color, { font: 'num', align });
    }
    function hLabel(value, x, y, align = 'center') { fit(cv, value, x, y, 12, W - 14, P.dim, { font: 'bold', align }); }
    function speed(x, y, size, width) {
        read('speed', s.speed, x, y, size, width, P.text);
        hLabel((s.vUnit || 'km/h').toUpperCase(), x, y + 14);
    }
    function gear(x, y, size, width) {
        fit(cv, s.gear || '--', x, y, size, width, shiftColor, { font: 'gear', align: 'center' });
        hLabel('GEAR', x, y + 14);
    }
    function rpm(x, y, w) {
        hLabel('RPM', x, y, 'left');
        read('rpm', s.rpm, x + w, y, 23, w - 30, shiftColor, 'right');
        if (opts.shift !== false) {
            meter(cv, x, y + 5, w, layout === 'stealth' ? 3 : 7, activeRed && !flash ? null : s.rpm, s.red, shiftColor);
            if (isNum(s.coldLimit)) cv.fillRect(x + w * fraction(s.coldLimit, s.red), y + 3, 2, 11, P.amber);
            if (s.shiftIndicator !== 'segments' && w > 110) shiftLights(cv, x, y + 15, w,s);
        }
    }
    function boost(x, y, w, align) {
        if (!opts.boost) return;
        hLabel('BOOST ' + (s.pUnit || 'psi'), x, y - 20, align);
        read('boost', s.boost, x, y, 25, w, boostColor, align, 1);
    }
    if(Studio.has(layout)){
        const halo=layout==='halo';
        // Preserve the standard thermal / logo band. Use only the negotiated HUD area.
        if(halo && opts.shift!==false){
            cv.arc(W*.51,79,49,55,-124,124,P.track);
            if(isNum(s.rpm)&&s.rpm>0&&(!activeRed||flash))cv.arc(W*.51,79,49,55,-124,-124+248*fraction(s.rpm,s.red),shiftColor);
        }
        if(!halo)rpm(14,27,W-28);
        speed(W*.198,halo?93:111,47,W*.32);
        gear(W*.51,halo?93:111,54,W*.23);
        // A mixture gauge in slot A can use the existing secondary readout.
        // Keep the driver's HUD visibility setting and reserved lower band intact.
        const design=s.studioFor?s.studioFor(layout):s.studio;
        if(opts.boost&&design&&design.dashGauge==='lambda'){
            const item=Studio.reading(s,design,0);
            hLabel(item.label,W*.831,halo?75:87);
            fit(cv,item.text,W*.831,halo?95:107,25,W*.272,item.marked?P.amber:P.ice,{font:'num',align:'center'});
        }else boost(W*.831,halo?95:107,W*.272,'center');
        if(halo)fit(cv,fmt(s.rpm)+' RPM',W*.51,146,16,W*.38,shiftColor,{font:'bold',align:'center'});
    } else if(Pro.isPro(layout)) {
        const c=Pro.config(s), tint=c.shift[1];
        if (layout==='racepro') {
            if(opts.shift!==false) {
                cv.arc(167,86,68,76,-125,125,P.track);
                if(isNum(s.rpm) && s.rpm>0 && (!activeRed||flash)) cv.arc(167,86,68,76,-125,-125+250*Pro.scale(s.rpm,c.rpm),activeRed?P.red:tint);
            }
            gear(167,88,62,91);
            speed(46,92,39,80);
            boost(W-48,95,88,'center');
            read('rpm',s.rpm,167,130,24,120,shiftColor);
            hLabel('RPM',167,144);
        } else {
            if(opts.shift!==false) {
                for (const x of [79,273]) cv.arc(x,78,59,64,-124,124,P.track);
                if(s.rpm>0 && (!activeRed||flash))cv.arc(79,78,59,64,-124,-124+248*Pro.scale(s.rpm,c.rpm),activeRed?P.red:tint);
                if(s.speed>0)cv.arc(273,78,59,64,-124,-124+248*Pro.scale(s.speed,c.speed),c.accent);
            }
            read('rpm',s.rpm,79,80,30,101,shiftColor);
            hLabel('RPM',79,100);
            speed(273,81,40,92);gear(176,73,42,63);
            boost(176,128,94,'center');
        }
    } else if (layout === 'phantom') {
        rpm(12, 24, W - 24);
        speed(W * .43, 102, 60, W * .45);
        gear(W * .80, 102, 55, W * .29);
        boost(12, 102, W * .20, 'left');
    } else if (layout === 'apex') {
        const cx = W * .36, cy = 80, r = Math.min(60, W * .17);
        if (opts.shift !== false) {
            cv.arc(cx, cy, r - 5, r, -125, 125, P.track);
            if (isNum(s.rpm) && s.rpm > 0 && (!activeRed || flash)) cv.arc(cx, cy, r - 5, r, -125, -125 + 250 * fraction(s.rpm, s.red), shiftColor);
        }
        speed(cx, 92, 52, r * 1.75);
        gear(W * .78, 85, 50, W * .28);
        read('rpm', s.rpm, cx, 129, 20, W * .40, shiftColor);
        hLabel('RPM', cx, 143);
        boost(W * .78, 131, W * .33, 'center');
    } else if (layout === 'velocity') {
        rpm(10, 27, W - 20);
        speed(W * .28, 109, 65, W * .52);
        gear(W * .62, 107, 55, W * .23);
        boost(W - 10, 104, W * .24, 'right');
    } else if (layout === 'stealth') {
        rpm(12, 25, W * .40);
        speed(W * .45, 115, 83, W * .62);
        gear(W * .85, 109, 64, W * .23);
        boost(W - 12, 36, W * .25, 'right');
    } else {
        if(layout==='drag'){
            rpm(12,25,W-24);
            gear(W*.51,118,92,W*.26);speed(W*.18,100,46,W*.31);boost(W*.82,100,W*.29,'center');
        } else if(layout==='twin'){
            for(const x of [W*.225,W*.775])cv.arc(x,75,61,64,-116,116,P.track);
            speed(W*.225,85,46,W*.31);gear(W/2,93,57,W*.19);
            read('rpm',s.rpm,W*.775,76,29,W*.31,shiftColor);hLabel('RPM',W*.775,93);
            if(opts.shift!==false)meter(cv,W*.64,107,W*.27,5,s.rpm,s.red,shiftColor);
            if(opts.boost)fit(cv,'BOOST '+held('boost',s.boost,1)+' '+s.pUnit,W/2,136,16,W*.54,boostColor,{font:'bold',align:'center'});
        } else if(layout==='trace'){
            rpm(9,25,W*.55);boost(W-9,39,W*.32,'right');
            speed(W*.25,113,59,W*.43);gear(W*.75,114,69,W*.32);
            cv.line(W*.51,60,W*.51,131,2,P.blue);
        } else {
        speed(W * .25, 92, 59, W * .47);
        gear(W * .52, 88, 48, W * .20);
        const x = W * .70, bw = W - x - 10;
        hLabel('RPM', x, 19, 'left');
        read('rpm', s.rpm, x + bw, 42, 23, bw, shiftColor, 'right');
        if (opts.shift !== false) meter(cv, x, 48, bw, 8, activeRed && !flash ? null : s.rpm, s.red, shiftColor);
        boost(x + bw, 100, bw, 'right');
    }
    }
    if (opts.temps) {
        const values = [['OIL', s.oil, s.oilWarn||120], ['COOL', s.coolant, s.coolantWarn||110], ['GEARBOX', s.gearbox, s.gearboxWarn||115]];
        values.forEach(([name, raw, hot], i) => {
            const x = W * (i + .5) / 3, c = tempColor(raw, hot, true);
            const v = held('temp.' + name, isNum(raw) ? s.T(raw) : null, 0, c);
            fit(cv, name + ' ' + v + (isNum(raw) ? (s.tUnit || '') : ''), x, H - 42, 14, W / 3 - 7, c, { font: 'bold', align: 'center' });
        });
    }
    let feedback = shiftNotice(cv, s, W / 2, H - 24, 14, W - 20);
    if (!feedback && isNum(s.coldLimit)) {
        fit(cv, 'COLD LIMIT ' + fmt(s.coldLimit), W / 2, H - 24, 14, W - 20, P.amber, { font: 'bold', align: 'center' });
        feedback = true;
    } else if (!feedback && s.ghost && isNum(s.ghost.delta)) {
        fit(cv, 'GHOST ' + fmt(s.ghost.delta, 2) + 's', W / 2, H - 24, 14, W - 20, s.ghost.delta <= 0 ? P.green : P.amber, { font: 'bold', align: 'center' });
        feedback = true;
    }
    if (opts.logo) wordmark(cv, W / 2, H - 5, Math.min(feedback ? 15 : 22, opts.logoSize || 15), 'center');
}

module.exports = { warning, P, mark, wordmark, drawBrand, dashboardFrame, drawQm, drawWidget, drawPanel7, drawHud, shiftTone, toggleRight, rightIsXdrive, hitRight, normalizeLayout, setAccent };
