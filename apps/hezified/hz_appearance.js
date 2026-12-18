'use strict';
// Presentation only. No timers, display writes, or vehicle interfaces.
// Palette columns are instrument face, light accent, readable value and shade.
const {TTL} = require('./qm_freshness');
const palettes = {
    phantom: ['#0088ff','#26cfff','#75faff','#0041f3'],
    yellow: ['#ffd500','#fff065','#ffed7a','#e66a00'],
    crimson: ['#ff2545','#ff7890','#ffafba','#b52951'],
    purple: ['#963cff','#c48dff','#e2c4ff','#7641cf'],
    green: ['#70ff00','#b6ff66','#c6ff84','#479400'],
    white: ['#f2f7ff','#ceeafe','#f2f7ff','#768da7'],
    orange: ['#ff7900','#ffb64e','#ffcd89','#c16113'],
    pink: ['#ff299d','#ff79c7','#ffafdb','#b61373'],
    ice: ['#38a8ff','#8ed7ff','#d0f1ff','#206dc2'],
    midnight: ['#00b6c8','#54e4ec','#a0f7fa','#006586'],
    gray: ['#96a6ba','#bbc6d3','#e3e9f2','#536778'],
    cobalt: ['#427aed','#82acff','#c6dcff','#183b9e']
};
const palette=(id,fallback)=>typeof id==='string'&&Object.prototype.hasOwnProperty.call(palettes,id)?palettes[id]:fallback;
function color(id,fallback,shade) {
    const p=palette(id,null);
    return p?p[shade || 0]:fallback;
}
const choose=(v,a,fallback)=>a.includes(v)?v:fallback;
function theme(mode,isNight) {
    return mode==='day'||(mode==='auto' && isNight===false)?'day':'night';
}
function settings(store,isNight,cluster) {
    const get=k=>store.get(k);
    const preset=(key,fallback)=>{const id=get(key);return palette(id,null)?id:fallback||'inherit';};
    const mode=cluster?choose(get('clusterTheme'),['day','night','auto'],get('dashTheme')):get('dashTheme');
    const a={
        primary:preset('appearanceAccent','phantom'),secondary:preset('secondaryAccent'),
        needle:preset('gaugeNeedle'),outline:preset('gaugeOutline'),bar:preset('rpmBarColor'),
        highlight:preset(cluster?'clusterHighlight':'dashboardHighlight'),
        background:choose(get('appearanceBackground'),['black','dim','bright'],'auto'),
        contrast:theme(mode,isNight), reduced:get('dashMotion')==='reduced',
        startupStyle:get('dashIntro')==='off'?'off':
            choose(get('startupStyle'),['motorsport','stealth','minimal','off'],'phantom'),
        pattern:choose(get('shiftPattern'),['center','progressive'],'outside'),
        single:get('shiftColorMode')==='single',
        low:preset('shiftLow'),mid:preset('shiftMid'),high:preset('shiftHigh'),
        intensity:+choose(get('shiftIntensity'),['25','50','75'],'100')
    };
    // Only normalized choices participate in the cluster's presentation key.
    a.key=Object.keys(a).map(k=>a[k]).join('/');
    return a;
}
function background(id,fallback) {
    return id==='black'?'#000000':id==='dim'?'#090e13':id==='bright'?'#192639':fallback;
}
// The display scale and cosmetic PRO red band are never shift thresholds.
// Freshness uses the same clock contract as the application snapshot.
function validRpm(s) {
    const r=s.freshness && s.freshness.rpm;
    const source=r && r.status==='VALID';
    return !!source && Number.isFinite(r.ageMs) && r.ageMs>=0 && r.ageMs<TTL.rpm &&
        Number.isFinite(s.rpm) && s.rpm>=0 && s.rpm<=12000 && Number.isFinite(s.red) &&
        s.red>0 && s.red<=12000 && s.redlineAvailable!==false;
}
function dim(hex,intensity) {
    if(intensity===100)return hex;
    const factor=Math.sqrt(intensity/100);
    return '#'+[1,3,5].map(i=>('0'+Math.round(parseInt(hex.slice(i,i+2),16)*factor).toString(16)).slice(-2)).join('');
}
// A pair lights together in both mirrored modes. The PRO strip covers the
// whole dial. Compact strips start at 60% of the current engine redline.
function strip(s,n,base,pro) {
    const a=s.appearance || {};
    const result=new Array(n).fill(null);
    if(!validRpm(s) || !s.rpm)return result;
    if(s.rpm>=s.red)return result.fill('#ff172d');
    const f=pro?s.rpm/s.red:Math.max(0,(s.rpm/s.red-.6)/.4);
    const pattern=a.pattern || (pro||s.shiftIndicator==='split'?'outside':'progressive');
    const steps=pattern==='progressive'?n:Math.ceil(n/2);
    const active=pro?Math.floor(f*steps):Math.round(f*steps);
    const low=color(a.low,base[0]), mid=color(a.mid,base[1]);
    const high=color(a.high,pro?'#ffc329':'#ff354d');
    const intensity=a.intensity || 100;
    const hues=[low,mid,high,pro && a.high!=='inherit' && a.high?high:'#ff172d'].map(c=>dim(c,intensity));
    for(let i=0;i<n;i++) {
        const side=Math.min(i,n-1-i);
        const index=pattern==='progressive'?i:pattern==='center'?steps-1-side:side;
        if(index>=active)continue;
        const t=index/steps;
        const zone=pro?(t<5/16?0:t<10/16?1:t<13/16?2:3):(t<.5?0:t<.8?1:2);
        result[i]=hues[a.single?0:zone];
    }
    return result;
}
// Only the original Phantom startup supplies a gauge decoration. The
// dashboard title animation is managed independently by hz_startup.
function sweep(s) {
    const a=s.appearance;
    return Number.isFinite(s.intro) && s.intro>=0 && s.intro<1 && !s.shiftCall &&
        !Number.isFinite(s.coldLimit) && (!a || (a.startupStyle==='phantom' && !a.reduced &&
            s.speed===0 && validRpm(s)));
}
module.exports={palette,color,settings,theme,background,validRpm,strip,sweep};
