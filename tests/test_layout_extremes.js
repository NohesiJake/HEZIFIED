'use strict';
// In-memory audit. Exercise the stage's translator, draw commands and font metrics
// with the repository's locale fixtures; don't rebuild a localized package.
const assert = require('assert').strict, path = require('path');
const root = path.resolve(process.argv[2] || 'dist/hezified', 'source/javascript');
const load = id => require(path.join(root, id));
const locale = load('kit/locale.json'), saved = {...locale}, translations = {};
const translator = require.resolve(path.join(root, 'kit/i18n'));
let language = 'en';
for (const lang of ['en', 'es', 'ru', 'zh-CN', 'zh-TW', 'ko']) {
    locale.language = lang;
    locale.strings = lang === 'en' ? {} : require('../kit/runtime/locales/' + lang + '.json');
    delete require.cache[translator];
    translations[lang] = load('kit/i18n').t;
}
Object.assign(locale, saved);
delete require.cache[translator];
const translate = load('kit/i18n').t = value => translations[language](value);
const fonts = load('kit/fonts'), get = fonts.get;
const fixture = path.relative(path.join(root, 'kit/fonts'), path.resolve(__dirname, '../kit/localization/fonts'));
fonts.get = (family, size, text) => {
    const atlas = language === 'ru' && /[\u0400-\u04ff]/.test(text) ? 'cyrillic-ru'
        : language === 'ko' && /[\uac00-\ud7ff]/.test(text) ? 'korean'
        : language === 'zh-TW' && /[\u3000-\u9fff]/.test(text) ? 'cjk-zh-TW'
        : language === 'es' && /^(bold|label|num|light)$/.test(family) ? 'es/' + family : null;
    if (!atlas) return get(family, size, text);
    const name = path.join(fixture, atlas);
    assert(fonts.has(name), 'Missing font fixture ' + atlas);
    return get(name, size);
};
const { Recorder, play } = load('kit/record'), { Canvas } = load('kit/canvas');
const G = load('kit/gauges'), style = load('qm_mstyle'), swap = load('qm_fontswap');
style.install(G); style.enable(true); swap.install(); swap.enable(true);
const H = load('hezified_layout'), A = load('hz_appearance'), Hold = load('qm_hold');
const spec = load('kit/app-spec.json').settings, defaults = Object.fromEntries(spec.map(i => [i.key, i.default]));
const layouts = spec.find(i => i.key === 'playLayout').options.map(i => i[0]);
assert.equal(new Set(layouts).size, 12);
const surfaces = [['dash',1600,520],['compact',600,470],['big',840,480],['wide',1140,480],
    ['left',480,540],['centre',480,540],['right',480,540],['hud',352,203]];
const high = {rpm:10000, speed:360, gear:'10', boost:4.2, boostTarget:4, lpfp:15, hpfp:400, oil:155,
    coolant:141, gearbox:150, iat:119, throttle:100, ethanol:100, lambda:1.6, power:1234, torque:1300};
const low = {rpm:0, speed:0, gear:'P', boost:-1, oil:-30, coolant:-30, gearbox:-35, iat:-39, throttle:0};
const missing = Object.fromEntries(Object.keys(high).map(key => [key, null]));
let frames = 0, labels = 0;
const longer = new Set(), localized = new Set(), clips = new Set(), same = v => v;
// A bounding box can include whitespace. Only fail a potential collision if
// foreground pixels from both runs coincide in the overlapping rectangle.
function intersects(a,b) {
    const x = Math.floor(Math.max(a.left,b.left)), y = Math.floor(Math.max(a.y-a.size,b.y-b.size));
    const w = Math.ceil(Math.min(a.right,b.right))-x, h = Math.ceil(Math.min(a.y+a.size*.2,b.y+b.size*.2))-y;
    if (w < 2 || h < 2 || a.rendered === b.rendered) return false;
    const mask = run => {
        const cv = new Canvas(w,h);
        cv.text(run.str,run.x-x,run.y-y,run.size,'#ffffff',run.opts);
        return cv.d;
    };
    const p = mask(a), q = mask(b);
    let shared = 0;
    for (let i = 3; i < p.length; i+=4) if (p[i] > 90 && q[i] > 90 && ++shared >= 2) return true;
    return false;
}
function audit(playLayout, theme, values, [part,w,h], imperial) {
    const convert = fn => n => Number.isFinite(n) ? fn(n) : null;
    const T = imperial ? convert(n=>n*1.8+32) : same;
    const P = imperial ? convert(n=>n*14.5038) : same;
    const V = imperial ? convert(n=>n*.621371) : same;
    const vUnit = imperial?'mph':'km/h', tUnit = imperial?'°F':'°C', pUnit = imperial?'psi':'bar';
    Hold.reset();
    const prefs = {...defaults, dashTheme:theme, clusterTheme:theme};
    const appearance = A.settings({get:key => prefs[key]}, theme === 'night', part !== 'dash');
    assert.equal(appearance.contrast, theme);
    const s = {...values, playLayout, appearance, red:7200, max:10000, boostMax:P(3),
        vUnit, tUnit, pUnit, T,
        freshness:Object.fromEntries(Object.keys(values).map(k=>[k,values===missing?{status:'UNAVAILABLE',ageMs:null}:{status:'VALID',ageMs:0}]))};
    if (part!=='dash') Object.assign(s,{boost:P(s.boost),boostTarget:P(s.boostTarget),speed:V(s.speed)});
    const cv = new Recorder(w,h), text = cv.text.bind(cv);
    const tag = [language,playLayout,part,theme,vUnit,values===high?'high':values===low?'low':'missing'].join('/');
    const runs = [];
    cv.text = (value,x,y,size,color,opts={}) => {
        const str = String(value), rendered = opts.literal ? str : translate(str);
        if (rendered !== str) localized.add(language);
        if (rendered.length > str.length) longer.add(rendered);
        const width = cv.textWidth(str,size,opts);
        const left = x - (opts.align === 'center' ? width/2 : opts.align === 'right' ? width : 0);
        assert([x,y,size,width].every(Number.isFinite) && size > 0, tag + ' invalid dimensions for ' + str);
        assert(!/\b(NaN|Infinity|undefined|null)\b/.test(rendered), tag + ' invalid text ' + rendered);
        if (left < -1 || left + width > w + 1 || y < Math.min(9,size*.75) || y > h)
            clips.add(tag + ' ' + rendered + ' x=' + Math.round(left) + '..' + Math.round(left+width) + ' y=' + Math.round(y));
        const current = {str,rendered,left,right:left+width,x,y,size,opts};
        for (const old of runs) if (intersects(old,current))
            clips.add(tag + ' overlap ' + old.rendered + ' / ' + rendered + ' y=' + Math.round(y));
        runs.push(current);
        return text(value,x,y,size,color,opts);
    };
    if (part === 'dash') H.drawQm(cv,{},s,{...s,G,P,T,V,pU:pUnit,tU:tUnit,vU:vUnit,
        powerMax:900,torqueMax:1300,powerU:'hp',torqueU:'lb-ft',full:false,
        gearText:d => d.gear == null ? null : d.gear==='P' ? {letter:'P'} : {letter:'M',num:d.gear}});
    else if (part === 'compact' || part === 'big' || part === 'wide') H.drawWidget(cv,s);
    else if (part === 'hud') H.drawHud(cv,s,{shift:true,boost:true,temps:true,logo:true,logoSize:15},false);
    else H.drawPanel7(cv,s,part);
    assert(cv.n && runs.length, tag + ' empty frame');
    if (part === 'compact' && values === high && language === 'en') {
        const canvas = new Canvas(w,h);
        play(cv.words(),canvas);
        assert(canvas.d.some(Boolean), tag + ' blank raster');
    }
    frames++; labels += runs.length;
}
for (language of Object.keys(translations)) for (const layout of layouts)
    for (const theme of ['day','night']) for (const values of [high,low,missing])
        for (const surface of surfaces) for (const imperial of [false,true]) audit(layout,theme,values,surface,imperial);
assert.deepEqual([...localized].sort(), Object.keys(translations).filter(k => k !== 'en').sort());
assert(longer.size > 0);
assert.equal(clips.size,0,Array.from(clips).slice(0,10).join('\n'));
console.log(frames + ' in-memory layout frames, ' + labels + ' labels, ' + longer.size + ' distinct expanded translations');
