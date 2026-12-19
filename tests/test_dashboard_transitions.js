'use strict';
// Use the same head-unit placement and Record commands as the gallery. The
// gallery disables the hold by default, so turn it on AFTER requiring it.
const assert=require('assert').strict,fs=require('fs'),path=require('path');
const out=process.argv[3];
if(out)fs.mkdirSync(out,{recursive:true});
const {draw,d,o,load,layouts,Units}=require('../tools/telemetry_gallery');
const hold=load('qm_hold'), clock=process.hrtime;
const valid={status:'VALID',ageMs:0}, gone={status:'UNAVAILABLE',ageMs:null};
const data={...d,oilPressure:4.75,knock:0,knockRetard:-1.5,misfire:[0,0],gearbox:114,
    freshness:{...d.freshness,oilPressure:valid,knock:valid,knockRetard:valid,misfire:valid}};
let time=0,frames=0;
process.hrtime=Object.assign(()=>[500,time*1e6],{bigint:clock.bigint});
hold.setOn(true);
try {
    for(const id of ['ID7','ID8'])for(const face of layouts){
        const name=id+' '+face;
        const run=(t,patch={},options={},layout=face)=>{
            time=t;frames++;
            const capture=!!out && t<=100;
            const frame=draw(id,layout,{...data,...patch},{...o,...options},capture);
            if(capture)fs.writeFileSync(path.join(out,id+'-'+face+'-'+t+'.png'),frame.screen.png());
            return frame;
        };
        const text=(frame,label)=>{
            const i=frame.labels.indexOf(label);
            assert(i>=0,name+' '+label);
            return frame.boxes[i+1];
        };
        const has=(frame,value)=>assert(frame.labels.includes(value),name+' missing '+value+' at '+time);
        hold.reset();
        const a=run(0), b=run(50,{knock:1,gearbox:115,ethanol:44.7,misfire:[101]}),
            c=run(100,{knock:0,gearbox:114,ethanol:45.3,misfire:[500]});
        for(const [frame,status] of [[a,'CLR'],[b,'SET'],[c,'CLR']]){
            assert.equal(text(frame,'KNOCK').str,status,name+' sampled status');
            has(frame,'42.3'); // shared row is still smoothed
        }
        assert.notEqual(text(a,'KNOCK').color,text(b,'KNOCK').color,name);
        assert.equal(text(b,'KNOCK').color,'#71c9ff',name+' informational flag');
        assert.equal(text(c,'MISFIRE').color,'#ff354d',name+' critical alarm');
        assert.equal(text(a,'KNOCK').color,text(c,'KNOCK').color,name);
        assert.equal(text(b,'MISFIRE').str,'101');assert.equal(text(c,'MISFIRE').str,'500');
        assert.notEqual(text(b,'MISFIRE').color,text(c,'MISFIRE').color,name+' critical');
        has(a,'237');has(b,'239');has(c,'237');
        has(b,'GEARBOX HOT');assert(!c.labels.includes('GEARBOX HOT'));
        assert.notEqual(a.boxes.find(t=>t.str==='237').color,b.boxes.find(t=>t.str==='239').color,name);
        const unavailable=run(140,{freshness:{...data.freshness,knock:gone,oilPressure:gone,knockRetard:gone}});
        assert.equal(text(unavailable,'KNOCK').str,'--');
        assert(text(unavailable,'KR AVG').str.startsWith('--'));
        assert(!unavailable.labels.includes('68.9'));
        const back=run(150,{knock:1,oilPressure:3,knockRetard:-.75});
        assert.equal(text(back,'KNOCK').str,'SET');has(back,'43.5');
        assert(text(back,'KR AVG').str.startsWith('-0.8'));
        has(run(199,{ethanol:46.2}),'42.3');
        has(run(200,{ethanol:46.2}),'46.2');
        const zero=run(210,{oilPressure:0,knock:0,knockRetard:0,ethanol:0});
        assert.equal(text(zero,'KNOCK').str,'CLR');
        assert(text(zero,'KR AVG').str.startsWith('0.0'));
        assert(zero.labels.filter(s=>s==='0.0').length>=2,name+' zero pressure and ethanol');
        const metric=run(220,{}, {pU:'bar',P:n=>n,pDec:2,tU:'°C',T:n=>n,boostMax:2.55});
        has(metric,'4.75');has(metric,'114');
        has(run(230,{ethanol:65.2}),'65.2');
        has(run(240,{ethanol:62.8},{displayProfile:'daily'}),'62.8');
        const next=layouts[(layouts.indexOf(face)+1)%layouts.length];
        has(run(250,{ethanol:61.7},{displayProfile:'daily'},next),'61.7');
        has(run(260,{ethanol:60.6},{displayProfile:'daily'}),'60.6');
        const prefs={get:k=>k==='mixtureUnit'?'lambda':Units.usa[k]};
        Units.bind(prefs);
        try {has(run(270,{}, {displayProfile:'daily'}),'0.82');}
        finally {Units.unbind(prefs);}
        has(run(280,{}, {displayProfile:'daily'}),'12.05');
    }
} finally { process.hrtime=clock;hold.setOn(false); }
console.log(frames+' smoothed frames passed, including 24 CLR/SET/CLR pulses, warning edges, current colors, missing/recovery, units, profiles, switches, zeros and jitter');
