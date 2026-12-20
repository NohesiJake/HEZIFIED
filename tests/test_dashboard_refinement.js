'use strict';
// Physical scales, peak readouts and the space recovered under the Pro dials.
const assert=require('assert').strict;
const {draw,layouts,d,o,load}=require('../tools/telemetry_gallery');
const T=load('hz_telemetry'), Pro=load('hz_pro'), Studio=load('hz_studio');
const Hold=load('qm_hold'), {Recorder}=load('kit/record');
const maxima={oil:160,coolant:140,iat:100,egs:150};
assert.deepEqual(T.thermalMax,maxima);
const thermal={oil:80,coolant:35,iat:20,egs:105};
const colors=['oil','coolant','iat','egs'];
const us={...o,peakPower:520,peakTorque:514};
const metric={...o,pU:'bar',pDec:2,T:n=>n,P:n=>n,V:n=>n,tU:'°C',vU:'km/h',boostMax:2.55,
    powerU:'kW',torqueU:'Nm',power:368,torque:660,peakPower:388,peakTorque:697};
const peakFaces=['phantom','apex','stealth','drag','twin','trace'];
const valid={status:'VALID',ageMs:0};
const data={...d,...thermal,torque:660,powerPct:85,freshness:{...d.freshness,torque:valid,powerPct:valid}};
const approx=(a,b,msg)=>assert(Math.abs(a-b)<1e-6,msg+' '+a+' vs '+b);

// Intercept real gauge commands without substituting the display placement.
function measured(id,face,input,opts){
    const rounded=[], ticks=[];
    const proto=Recorder.prototype, round=proto.roundRect, fill=proto.fillRect;
    proto.roundRect=function(x,y,w,h){
        if(h===3)rounded.push({x,y,w});
        return round.apply(this,arguments);
    };
    proto.fillRect=function(x,y,w,h){
        if(w===2 && h===9)ticks.push(x);
        return fill.apply(this,arguments);
    };
    try {
        const result=draw(id,face,input,opts,false), levels=[];
        for(let i=1;i<rounded.length;i++){
            const a=rounded[i-1],b=rounded[i];
            if(a.x===b.x && a.y===b.y && a.w>=b.w)levels.push(b.w/a.w);
        }
        return {...result,levels,ticks};
    } finally { proto.roundRect=round;proto.fillRect=fill; }
}
for(const id of ['ID7','ID8'])for(const face of layouts)for(const opts of [us,metric]){
    const name=id+' '+face+' '+opts.tU;
    const {labels,boxes,levels,ticks}=measured(id,face,data,opts);
    assert(labels.includes('ETHANOL') && !labels.includes('ENGINE E'),name);
    assert.equal(T.snapshot(data,opts).items.ethanol.unit,'%');
    if(Pro.isPro(face)||Studio.has(face)){
        const {items}=T.snapshot(data,opts);
        const state=Pro.dashboard(data,{...opts,playLayout:face,items});
        for(const [key,v] of Object.entries(thermal)){
            const ratio=Pro.isPro(face)?Pro.reading(state,Pro.config(state),key).ratio:
                Studio.reading(state,{dashGauge:key},0).level;
            approx(ratio,v/maxima[key],name+' '+key);
        }
        if(Studio.has(face)){
            const custom=Studio.reading(state,{dashGauge:'oil',rangeA:'1',markA:'70'},0);
            approx(custom.level,80/110,'custom range');
            assert.equal(custom.trip,.70);assert(custom.marked&&!custom.hot);
        }else{
            const size=str=>boxes.find(b=>b.str===str).n;
            const twin=face==='twinpro';
            assert(size('6500')>=(twin?48:39),name+' RPM');
            assert(size('4')>=(twin?54:49),name+' gear');
            assert(size(opts===us?'100':'161')>=(twin?49:44),name+' speed');
            assert.equal(Pro.config({...state,pro:{proBoost:80},pUnit:'psi'}).boost,80);
            draw(id,face,{...data,rpm:12000,gear:10,speed:400},{...opts,gearText:()=>({num:'10',est:true})},false);
        }
    }else{
        assert.equal(levels.length,4,name+' bar count');
        colors.forEach((k,i)=>approx(levels[i],thermal[k]/maxima[k],name+' '+k));
    }
    if(peakFaces.includes(face)){
        assert(!labels.some(v=>/\b(POWER|HP|kW)\b/.test(v)));
        for(const [k,u] of [['peakTorque','torqueU']])
            assert(labels.some(s=>s.startsWith('PEAK ')&&s.endsWith(opts[k]+' '+opts[u])),name+' '+k);
        if(face!=='apex')assert.equal(ticks.length,1,name+' retains torque tick');
        const peaks=(input,patch)=>measured(id,face,input,{...opts,...patch}).labels
            .filter(s=>/^PEAK .+ (?:HP|lb-ft|kW|Nm)$/.test(s));
        for(const invalid of [null,NaN,-1,Infinity])
            assert.deepEqual(peaks(data,{peakPower:invalid,peakTorque:invalid}),[],name);
        const stale={status:'STALE',ageMs:2e4};
        assert.deepEqual(peaks({...data,freshness:{...data.freshness,powerPct:stale,torque:stale}},{}),[],name);
        assert.equal(peaks(data,{peakPower:0,peakTorque:0}).filter(v=>/ 0 /.test(v)).length,1,name+' zero peak');
        assert.equal(peaks(data,{peakPower:null}).length,1,name+' one available');
    }
}
// The 50 ms sample must move the bars before the 200 ms number changes.
const clock=process.hrtime;
let ms=0;
process.hrtime=Object.assign(()=>[99,ms*1e6],{bigint:clock.bigint});
try{
    Hold.setOn(true);
    for(const id of ['ID7','ID8'])for(const face of layouts){
        Hold.reset();ms=0;
        const a=measured(id,face,data,us);ms=50;
        const now={...data,oil:90}, b=measured(id,face,now,us);
        assert(a.labels.includes('176') && b.labels.includes('176'),face+' holds oil digits');
        if(!Pro.isPro(face)&&!Studio.has(face)){
            approx(a.levels[0],.5,face);approx(b.levels[0],90/160,face);
        } else {
            const state=Pro.dashboard(now,{...us,items:T.snapshot(now,us).items,playLayout:face});
            const level=Pro.isPro(face)?Pro.reading(state,Pro.config(state),'oil').ratio:
                Studio.reading(state,{dashGauge:'oil'},0).level;
            approx(level,90/160,face);
        }
        ms=200;
        assert(measured(id,face,now,us).labels.includes('194'),face+' refreshes digits');
    }
} finally {Hold.setOn(false);process.hrtime=clock;}
console.log('48 ID7/ID8 US/metric dashboards passed native scales, immediate fill, peaks, custom ranges and Pro readout size checks');
