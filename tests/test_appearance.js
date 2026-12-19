'use strict';
// Synthetic readings and the packaged canvas. No subscriptions, controls or timers.
const assert=require('assert').strict, path=require('path'),crypto=require('crypto');
const root=path.resolve(process.argv[2]||'dist/hezified','source/javascript');
const load=id=>require(path.join(root,id));
const A=load('hz_appearance'), H=load('hezified_layout'), Pro=load('hz_pro');
const {Canvas}=load('kit/canvas'), G=load('kit/gauges'), {TTL}=load('qm_freshness');
const choices=load('kit/app-spec.json').settings;
const defaults=Object.fromEntries(choices.map(f=>[f.key,f.default]));
const prefs=(options={},night=null,cluster=false)=>A.settings({
    get:k=>Object.prototype.hasOwnProperty.call(options,k)?options[k]:defaults[k]
},night,cluster);
const baseline=prefs(), clock={status:'VALID', ageMs:0};
const s={rpm:5600,red:7000,speed:0,freshness:{rpm:clock,oil:clock,speed:clock,coolant:clock,iat:clock,gearbox:clock,lambda:clock,throttle:clock,ethanol:clock,boost:clock},appearance:baseline,gear:'P',
    oil:90,coolant:86,iat:25,boost:.8,lambda:1,throttle:20,gearbox:74,ethanol:50};
assert.equal(baseline.primary,'phantom');
assert.equal(baseline.contrast,'night');
assert.equal(baseline.pattern,'outside');
assert.equal(baseline.intensity,100);
for(const value of [false,true,null,undefined,'night',0]) {
    assert.equal(prefs({dashTheme:'auto'},value).contrast,value===false?'day':'night');
    assert.equal(prefs({dashTheme:'day',clusterTheme:'night'},value,true).contrast,'night');
    assert.equal(prefs({dashTheme:'day',clusterTheme:'inherit'},value,true).contrast,'day');
    assert.equal(prefs({dashTheme:'night',clusterTheme:'auto'},value,true).contrast,value===false?'day':'night');
}
const two={dashboardHighlight:'green',clusterHighlight:'purple'};
assert.equal(prefs(two).highlight,'green');
assert.equal(prefs(two,null,true).highlight,'purple');
assert.notEqual(prefs(two).key,prefs(two,null,true).key);
assert.equal(prefs({appearanceAccent:'__proto__',shiftIntensity:'0',shiftHigh:'constructor'}).key,baseline.key);
const base=['#0088ff','#ffc329'];
const strip=(changes={},data={})=>A.strip({...s,appearance:prefs(changes),...data},10,base);
const indices=colors=>colors.flatMap((c,i)=>c?[i]:[]);
assert.deepEqual(indices(strip({shiftPattern:'progressive'})),[0,1,2,3,4]);
assert.deepEqual(indices(strip({shiftPattern:'outside'})),[0,1,2,7,8,9]);
assert.deepEqual(indices(strip({shiftPattern:'center'})),[2,3,4,5,6,7]);
const zones={shiftPattern:'progressive',shiftLow:'gray',shiftMid:'purple',shiftHigh:'orange'};
const colors=strip(zones,{rpm:6960});
assert.deepEqual([colors[0],colors[5],colors[9]],['gray','purple','orange'].map(id=>A.color(id)));
assert.equal(new Set(strip({...zones,shiftColorMode:'single'},{rpm:6960})).size,1);
assert.deepEqual(strip(zones,{rpm:5000,red:5000}),Array(10).fill('#ff172d'));
assert.deepEqual(indices(strip(zones,{rpm:5000,red:9000})),[]);
const levels=['100','75','50','25'].map(shiftIntensity=>parseInt(strip({...zones,shiftIntensity})[0].slice(1,3),16));
assert(levels.every((v,i)=>i===0||v<levels[i-1]));
for(const invalid of [null,undefined,-1,NaN,Infinity,12001]) {
    assert(!strip({}, {rpm:invalid}).some(Boolean));
    assert(!strip({}, {red:invalid}).some(Boolean));
}
for(const rpm of [undefined,{status:'VALID'}, {status:'VALID',ageMs:-1},{status:'VALID',ageMs:TTL.rpm},
        ...['STALE','INVALID','SIMULATED','ESTIMATED','UNAVAILABLE'].map(status=>({status,ageMs:0}))]){
    assert(!strip({}, {rpm:8500,freshness:{rpm}}).some(Boolean));
}
assert(!strip({}, {demo:true,rpm:8500,freshness:{rpm:{status:'SIMULATED',ageMs:0}}}).some(Boolean));
assert(!strip({}, {redlineAvailable:false}).some(Boolean));
assert(A.validRpm({...s,freshness:{rpm:{status:'VALID',ageMs:TTL.rpm-1}}}));
assert(A.sweep({...s,intro:.2}));
for(const changes of [{dashMotion:'reduced'},{startupStyle:'off'},{dashIntro:'off'}]) {
    assert(!A.sweep({...s,intro:.2,appearance:prefs(changes)}));
}
assert(!A.sweep({...s,intro:.2,speed:1}));
const selected=prefs({gaugeNeedle:'gray',gaugeOutline:'green',rpmBarColor:'ice',secondaryAccent:'purple',
    dashboardHighlight:'yellow',appearanceBackground:'dim',dashTheme:'day'});
const c=Pro.config({...s,appearance:selected,pro:{proRed:'5500'}});
assert.deepEqual([c.needle,c.outline,c.band,c.value,c.accent,c.bg,c.day],
    [A.color('gray'),A.color('green',null,1),A.color('ice',null,1),A.color('purple',null,2),
        A.color('yellow',null,1),'#090e13',true]);
assert.equal(c.red,5500);
assert.equal(s.red,7000);
for(const [id,expected] of [['inherit','green'],['phantom','phantom'],['white','white']]){
    const p=Pro.config({...s,appearance:prefs({appearanceAccent:'green'}),pro:{dashAccent:id}});
    assert.equal(p.colors[0],A.color(expected));
}
const hash=cv=>crypto.createHash('sha256').update(cv.d).digest('hex');
function frame(layout,appearance,patch={},surface='dash') {
    const data={...s,playLayout:layout,appearance,...patch};
    const cv=surface==='dash'?new Canvas(1600,520):surface==='widget'?new Canvas(1140,480):
        surface==='hud'?new Canvas(352,203):new Canvas(480,540);
    const labels=[], text=cv.text;
    cv.text=function(label,x,y,n,col){
        labels.push([String(label),col]);
        return text.apply(this,arguments);
    };
    const same=v=>v;
    if(surface==='dash')H.drawQm(cv,{},data,{...data,G,P:same,T:same,V:same,
        pU:'bar',vU:'km/h',tU:'°C',max:8000,boostMax:3,powerMax:500,torqueMax:600,
        gearText:()=>({letter:'P'}),full:false});
    else if(surface==='widget')H.drawWidget(cv,data);
    else if(surface==='hud')H.drawHud(cv,data,{shift:true,boost:true,temps:true},false);
    else H.drawPanel7(cv,data,'centre');
    return {pixels:hash(cv),labels};
}
const presets=choices.find(k=>k.key==='appearanceAccent').options.map(v=>v[0]);
assert(presets.length>=10);
for(const layout of ['phantom','racepro','twinpro']) {
    const images=new Set();
    for(const appearanceAccent of presets) {
        const a=prefs({appearanceAccent});
        images.add(frame(layout,a).pixels);
        const hot=frame(layout,a,{oil:150,rpm:7500,intro:.2}).labels;
        assert(hot.some(([label,color])=>label==='OIL HOT' && ['#ff354d','#f7faff'].includes(color)));
        assert(!hot.some(([label])=>/STARTUP|SHIFT/.test(label)));
    }
    assert.equal(images.size,presets.length);
}
for(const layout of ['phantom','apex','racepro','twinpro']) {
    for(const surface of ['dash','widget','panel']) {
        const first=frame(layout,baseline,{},surface);
        const other=frame(layout,prefs(zones),{},surface);
        assert.notEqual(first.pixels,other.pixels,layout+' '+surface);
        assert.equal(first.pixels,frame(layout,baseline,{},surface).pixels,'palette reset');
    }
}
for(const surface of ['dash','widget','panel','hud']) {
    const stale=frame('racepro',baseline,{rpm:8000,freshness:{rpm:{status:'STALE',ageMs:5000}}},surface);
    assert(!stale.labels.some(([label])=>label==='SHIFT'));
}
assert(load('kit/record').layerById.size<=8);
console.log('Appearance passed for '+presets.length+' presets, independent themes, RPM validity, zones, warning priority and cache restoration');
