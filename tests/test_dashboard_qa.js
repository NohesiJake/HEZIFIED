'use strict';
// Independent QA regressions for the unified dashboards. Offline only: no SDK, renderer or vehicle.
//  1. Digit hold. Shared rows must stay steady against sample jitter on every face.
//  2. Gauge accuracy. Bar fill follows the native value over a fixed scale, clamps at both ends.
//  3. Valid zeros and vacuum are readings, not missing data.
//  4. Retired G-force never reappears, even when the car still reports acceleration.
//  5. The twelve faces remain visually distinct and inside a draw-operation budget.
//  6. Transmission temperature always requires fresh, qualified EGS.
//  7. Legacy aliases are preserved on disk and held out of current readings.
const assert=require('assert').strict, fs=require('fs'), os=require('os'), path=require('path');
const {draw,layouts,load,d,o}=require('../tools/telemetry_gallery');
const H=load('hezified_layout'), T=load('hz_telemetry'), Hold=load('qm_hold'), Pro=load('hz_pro');
const {Recorder}=load('kit/record');
const place={ox:0,oy:0,scale:1,w:1600,h:900,x:0,y:0,full:true};
const valid={status:'VALID',ageMs:0};

function frame(layout,data,opts={}) {
    const rec=new Recorder(1600,720), labels=[], rounded=[], rects=[];
    rec.place=place;rec.extra=0;
    const text=rec.text, round=rec.roundRect, fill=rec.fillRect;
    rec.text=function(v){labels.push(String(v));return text.apply(this,arguments);};
    rec.roundRect=function(x,y,w,h){rounded.push({x,y,w,h});return round.apply(this,arguments);};
    rec.fillRect=function(x,y,w,h){rects.push({x,y,w,h});return fill.apply(this,arguments);};
    H.drawQm(rec,{},data,{...o,...opts,playLayout:layout,full:true,left:0});
    return {labels,rounded,rects,ops:rec.words().length};
}

for(const id of ['ID7','ID8'])for(const layout of layouts){
    const empty={...d,rpm:null,speed:null};
    assert(draw(id,layout,empty,o,false).labels.includes('NO DATA'),id+' '+layout+' missing');
    assert(!draw(id,layout,d,o,false).labels.includes('NO DATA'),id+' '+layout+' live');
}

// 1. Digit hold with a deterministic clock. Production keeps the hold on.
{
    const realTime=process.hrtime;
    let now=1e6;
    process.hrtime=Object.assign(()=>[Math.floor(now/1000),(now%1000)*1e6],{bigint:realTime.bigint});
    try {
        Hold.setOn(true);
        for(const layout of layouts) {
            Hold.reset();
            const rows=[];
            for(let i=0;i<100;i++){
                now+=20;
                const noisy={...d,boostActual:d.boostActual+(i%2?.03:-.03)+Math.sin(i)*.02,throttle:24+i%3,oil:d.oil+(i%2?.4:-.4)};
                rows.push(frame(layout,noisy).labels.filter(v=>/^-?\d+(\.\d+)?%?$/.test(v)&&!/^[0-8]$/.test(v)).join('|'));
            }
            const changes=rows.reduce((n,v,i)=>n+(i&&v!==rows[i-1]?1:0),0);
            assert(changes<=14,layout+' digits changed '+changes+' times in 100 frames');
            // Unavailable data must replace the held digits at once.
            now+=20;
            const gone=frame(layout,{...d,boostActual:null,freshness:{...d.freshness,boostActual:{status:'UNAVAILABLE',ageMs:null}}}).labels;
            assert(gone.includes('--'),layout+' held a missing boost');
        }
        Hold.setOn(false);
        const raw=[];
        for(let i=0;i<30;i++){now+=20;raw.push(frame('phantom',{...d,boostActual:d.boostActual+(i%2?.04:-.04)}).labels.join('|'));}
        assert(raw.reduce((n,v,i)=>n+(i&&v!==raw[i-1]?1:0),0)>=25,'jitter probe must change with the hold off');
    } finally { process.hrtime=realTime; Hold.setOn(false); }
}

// 2. Gauge accuracy on Phantom. Thermal bars are native Celsius over 160/140/100/150 degrees.
{
    const reading={...d,oil:30,coolant:100,iat:20,egs:105,boostActual:1,boostTarget:1.6,
        freshness:{...d.freshness,oil:valid,coolant:valid,iat:valid}};
    for(const metric of [false,true]) {
        const opts=metric?{pU:'bar',pDec:2,P:x=>x,T:x=>x,V:x=>x,tU:'°C',vU:'km/h',boostMax:2.55}:{};
        const unknown=frame('phantom',reading,opts);
        assert(!unknown.rects.some(r=>r.w===2&&r.h===12),'unknown site must hide target');
        const qualified=k=>({...d.freshness[k],pressure:{...d.freshness[k].pressure,location:'synthetic'}});
        const {rounded,rects}=frame('phantom',{...reading,freshness:{...reading.freshness,
            boostActual:qualified('boostActual'),boostTarget:qualified('boostTarget')}},opts);
        const bars=h=>{
            const out=[];
            for(let i=0;i<rounded.length-1;i++){
                const a=rounded[i],b=rounded[i+1];
                if(a.h===h&&b.h===h&&a.x===b.x&&a.y===b.y&&b.w<=a.w)out.push(b.w/a.w);
            }
            return out;
        };
        const thermal=bars(3);
        assert.equal(thermal.length,4,'four thermal bars');
        [30/160,100/140,20/100,105/150].forEach((want,i)=>assert(Math.abs(thermal[i]-want)<.01,'thermal bar '+i+' '+thermal[i]));
        const max=metric?2.55:37, native=metric?1:1*14.503773773020923;
        const boost=bars(6);
        assert(boost.length===1&&Math.abs(boost[0]-native/max)<.01,'boost fill '+boost);
        const marker=rects.find(r=>r.w===2&&r.h===12);
        const track=rounded.find(r=>r.h===6);
        const targetNative=metric?1.6:1.6*14.503773773020923;
        assert(marker&&Math.abs((marker.x+1-track.x)/track.w-targetNative/max)<.01,'target marker position');
    }
    // The ends of the scale do not depend on the reading: empty draws no fill, over range clamps to full.
    const low=frame('phantom',{...reading,boostActual:0}).rounded.filter(r=>r.h===6);
    assert.equal(low.length,1,'zero boost draws only the track');
    const high=frame('phantom',{...reading,boostActual:3.9}).rounded.filter(r=>r.h===6);
    assert(high.length===2&&high[1].w===high[0].w,'over-range boost clamps to the full track');
}

// 3. Zero, vacuum and normal values are readings.
{
    const zero={...d,boostActual:0,throttle:0,hpfp:0,ethanol:0,oilPressure:0,knock:0,misfire:[0,0],
        freshness:{...d.freshness,oilPressure:valid,knock:valid,misfire:valid}};
    const {items}=T.snapshot(zero,o);
    for(const key of ['boostActual','throttle','hpfp','ethanol','oilPressure','knock','misfire'])
        assert(items[key].valid&&items[key].text!=='--',key+' zero treated as missing');
    assert.equal(items.misfire.text,'0');
    assert.equal(T.snapshot({...zero,boostActual:-.5,boostTarget:null},o).items.boostActual.text,'-7.3');
    for(const layout of layouts){
        const labels=frame(layout,zero).labels;
        for(const key of ['boostActual','throttle','hpfp','ethanol','oilPressure','knock','misfire'])
            assert(labels.some(v=>v.includes(items[key].text)),layout+' '+key+' zero');
    }
}

// 4. No G-force anywhere on a dashboard, even with acceleration present in the input.
{
    const moving={...d,gLat:1.1,gLong:-.9,freshness:{...d.freshness,gLat:valid,gLong:valid}};
    for(const id of ['ID7','ID8'])for(const layout of layouts){
        const {labels}=draw(id,layout,moving,{...o,peakG:1.4,flipLong:true},false);
        assert(!labels.some(v=>/G-FORCE|LATERAL|LONGIT|BRAKING|^\d\.\d\d? ?g$/i.test(v)),id+' '+layout+' shows acceleration');
    }
    const config=Pro.config({get:k=>({proL1Twinpro:'gLat',dashGaugeTwinpro:'gLong'})[k]});
    assert(!config.slots.some(k=>k==='gLat'||k==='gLong'));
}

// 5. Twelve designs stay visually distinct and inside a draw budget.
{
    const shots=layouts.map(layout=>draw('ID7',layout,d,o,true).screen);
    let closest=Infinity, pair='';
    for(let i=0;i<shots.length;i++)for(let j=i+1;j<shots.length;j++){
        const a=shots[i].d,b=shots[j].d;
        let sum=0;
        for(let k=0;k<a.length;k+=4)sum+=Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2]);
        const mean=sum/(a.length/4*3);
        if(mean<closest){closest=mean;pair=layouts[i]+'/'+layouts[j];}
    }
    // DEV03 closest pair measured 9.7 and DEV04 10.4 (twin/trace) on the comparison fixture.
    assert(closest>8,'faces converged: '+pair+' differ by '+closest.toFixed(2));
    const signatures=new Set(layouts.map(layout=>frame(layout,d).labels.join('|')));
    assert.equal(signatures.size,layouts.length,'two faces draw identical text');
    // Measured on the warning fixture: 3,423 words at most. DEV03 peaked at 3,144.
    for(const layout of layouts)assert(frame(layout,d).ops<=4200,layout+' draw budget');
}

// 6. Transmission temperature.
{
    const read=(patch,f={})=>T.snapshot({...d,...patch,freshness:{...d.freshness,...f}},o).items.egs;
    for(const gearbox of [91,null,255,0]){
        assert.equal(read({gearbox,egs:80}).text,'176','EGS independent of vehicle signal');
        assert.equal(read({gearbox,egs:null}).text,'--');
        assert.equal(read({gearbox,egs:80},{egs:{...d.freshness.egs,ageMs:15000}}).text,'--');
        assert.equal(read({gearbox,egs:80},{egs:{...valid,source:'Vehicle signal'}}).text,'--');
    }
    assert.equal(read({egs:255}).text,'--');
    assert.equal(read({egs:0}).text,'32','zero Celsius is a reading');
    assert(read({egs:115}).hot&&!read({egs:114}).hot);
}

// 7. Retired selectors on disk.
{
    process.env.MGU_RENDERER='software';
    const {headUnit}=require('../kit/tools/hu-stub');
    const spec=require('../apps/hezified/app.json');
    const stage=path.resolve(process.argv[2]||'dist/hezified');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-dev04-'));
    try {
        const saved={playLayout:'racepro',peaks:true,tempUnit:'c',pressUnit:'bar',flipLong:true,oilWarn:130};
        const retired=spec.settings.filter(s=>s.aliases&&s.aliases.gLat==='gearbox');
        assert.equal(retired.length,16);
        retired.forEach((s,i)=>{saved[s.key]=i%2?'gLat':'gLong';});
        fs.writeFileSync(path.join(dir,'settings.json'),JSON.stringify(saved));
        const hu=headUnit(stage,{dataDir:dir,production:true});
        for(const s of retired)assert.equal(hu.settings.get(s.key),'gearbox',s.key);
        for(const [key,value] of Object.entries(saved))
            if(!retired.some(s=>s.key===key))assert.deepStrictEqual(hu.settings.get(key),value,'preserved '+key);
    } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
console.log('Dashboard QA passed: digit hold, gauge scales, zeros, G-force absence, distinctness, EGS oil and retired-selector migration');
process.exit(0);
