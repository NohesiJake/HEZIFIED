'use strict';
// Desktop software renderer. All instrument faces are the staged production JS.
const fs = require('fs');
const path = require('path');
const layouts = ['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro','vector','halo'];
const limits = {
    rpm:[0,10000,50],speed:[0,360,1],boost:[-1,4.2,.05],boostTarget:[-1,4,.05],
    oil:[-30,155,1],coolant:[-30,145,1],gearbox:[-30,155,1],iat:[-30,120,1],
    throttle:[0,100,1],lambda:[.55,1.6,.01],ethanol:[0,100,.5],lpfp:[0,15,.1],
    hpfp:[0,400,2],torque:[0,1300,5],power:[0,900,5]
};
const statuses = ['normal','missing','stale','disconnected','invalid'];
// Desktop input only. Rebuild the object from fixed keys and exact six-digit RGB.
function customColors(input) {
    const colors={};
    if(!input || typeof input!=='object' || Array.isArray(input))return colors;
    for(const key of ['face','needle','value','bar','accent','shift']) {
        if(!Object.prototype.hasOwnProperty.call(input,key))continue;
        const v=input[key];
        if(typeof v==='string' && /^#[0-9a-f]{6}$/i.test(v)) colors[key]=v.toLowerCase();
    }
    return colors;
}
// Synthetic renderer events only. Use the same holder and core-data gates as
// the staged app, without opening a renderer client or a vehicle session.
function simulatedOutput(diag, surface, config, data) {
    const t = config || {};
    const generation = t.generation === 'id7' ? 'ID7' : 'ID8';
    const output = surface === 'hud' ? 'hud' : generation === 'ID7' ? 'panel' : 'widget';
    const expected = output === 'panel' ? 3 : 1;
    const peer = t.peer === 'claim' ? 'Queensland Motorsport using target' :
        t.peer === 'idle' ? 'Queensland Motorsport idle' : 'HEZIFIED only';
    const result = {generation,output,peer,expected,shown:0,holder:'unknown',state:'unknown'};
    const wait = reason => Object.assign(result,{reason});
    if (t.link === 'disconnected') return wait('Renderer disconnected');
    if (t.link === 'discovering') return wait('Discovering targets');
    if (t.link !== 'connected') return wait('Renderer unavailable');
    if ((surface === 'id7' && output !== 'panel') ||
        (!['dashboard','hud','id7'].includes(surface) && output !== 'widget'))
        return wait('Incompatible display');
    if (t.hold !== 'off') return wait('Shared safety hold');
    if (output === 'hud' && t.hud !== 'enabled') return wait('HUD disabled');
    if (t.slot === 'unsupported') return wait('Target unsupported');
    if (t.slot === 'invalid') return wait('Invalid target size');
    if (t.slot === 'waiting') return wait('Awaiting target event');
    const parked = output === 'widget' && t.selection === 'unselected';
    const granted = ['ack','partial','suspended','refused'].includes(t.slot);
    const owner = t.slot === 'stock' ? 'stock' : t.slot === 'occupied' ? 'foreign' :
        t.slot === 'free' ? 'none' : granted ? 'us' : null;
    const target = diag.target(parked ? 'parked' : granted ? 'shown' : 'waiting',owner,false,'');
    result.holder = target.owner;
    result.state = target.state;
    const blocked = diag.block(target);
    if (blocked) return wait(blocked);
    if (output === 'panel' && !Object.values(diag.core(data)).every(Boolean))
        return wait('Missing core signals');
    if (parked) return wait('Waiting for widget selection');
    if (output === 'widget' && t.selection !== 'selected') return wait('Selection unknown');
    if (!granted) return wait('No holder, awaiting target');
    if (t.slot === 'refused') return wait('Layer refused');
    // A second client of the same renderer can suspend a layer even when
    // holder=us. Its identity is chosen here, never inferred from the event.
    if (t.slot === 'suspended' || t.peer === 'claim') return wait('Layer suspended');
    result.shown = t.slot === 'partial' ? expected-1 : expected;
    return wait(result.shown === expected ? 'Renderer reports shown' : 'Awaiting layer acknowledgement');
}

// Test-only data at the presentation boundary. No diagnostic reader,
// approval table or production setting is used or changed by the simulator.
function syntheticDme(d,fixture) {
    const mode=fixture.dmeState;
    const status=mode==='synthetic'?'VALID':mode==='stale'?'STALE':mode==='missing'?'UNAVAILABLE':'UNSUPPORTED';
    for(const key of ['oilPressure','knock','knockRetard']){
        const value=fixture[key];
        d[key]=(status==='VALID'||status==='STALE')&&Number.isFinite(value)?value:null;
        d.freshness[key]={status:status==='VALID'&&d[key]==null?'UNAVAILABLE':status,
            ageMs:status==='STALE'?1000:d[key]==null?null:0,source:'Synthetic fixture'};
    }
    if(Array.isArray(fixture.misfire)){
        d.misfire=fixture.misfire.slice();
        d.freshness.misfire={status:'VALID',ageMs:0,source:'Synthetic fixture'};
    }
}
function create(stage, fixtureFile) {
    const load = name => require(path.join(stage,'source/javascript',name));
    const spec = JSON.parse(fs.readFileSync(path.join(stage,'source/javascript/kit/app-spec.json'),'utf8'));
    const {Canvas}=load('kit/canvas'), {Recorder,play}=load('kit/record'), G=load('kit/gauges');
    const Studio=load('hz_studio'), style=load('qm_mstyle'), fonts=load('qm_fontswap'), dash=load('qm_dash'), faces=load('hezified_layout'), cluster=load('qm_cluster');
    style.install(G); style.enable(true); fonts.install(); fonts.enable(true); dash.registerTheme(load('kit/themes'));
    load('qm_hold').setOn(false);
    const theme=load('kit/themes').theme('qm_msport');
    const fixtures=JSON.parse(fs.readFileSync(fixtureFile,'utf8'));
    const settings=new Map(spec.settings.map(s=>[s.key,s]));
    const opts=key=>settings.get(key).options;
    const resolve = name => Object.assign({},fixtures.comparison,
        fixtures[name] && fixtures[name].extends ? resolve(fixtures[name].extends) : {},fixtures[name] || {});
    const finite=(n,f)=>typeof n==='number' && Number.isFinite(n)?f(n):null;
    const c=n=>finite(n,x=>(x-32)*5/9), bar=n=>finite(n,x=>x/14.503773773020923);
    function scenario(name) {
        const f=resolve(name);
        return {rpm:f.rpm,speed:finite(f.speedMph,x=>x/0.621371192237334),gear:f.gear?String(f.gear):f.gearMode||'P',
            boost:bar(f.boostPsi),boostTarget:bar(f.targetPsi),oil:c(f.oilF),coolant:c(f.coolantF),
            gearbox:c(f.gearboxF),iat:c(f.intakeF),throttle:f.throttle,lambda:f.lambda,ethanol:f.ethanol,
            lpfp:f.lpfp,hpfp:f.hpfp,torque:finite(f.torqueLbFt,x=>x*1.3558179483314004),power:finite(f.powerHp,x=>x*0.7456998715822702),
            peakBoost:bar(f.peakPsi),peakPower:finite(f.peakPowerHp,x=>x*0.7456998715822702),
            peakTorque:finite(f.peakTorqueLbFt,x=>x*1.3558179483314004),brakeOn:!!f.brakeOn};
    }
    const dmeFixtures={
        'dme-unqualified':'Unqualified · off','dme-set':'SET · −1.5° mean','dme-clr':'CLR · 0.0° mean',
        'dme-positive':'SET · +1.1° mean','dme-stale':'Stale · 1 second','dme-missing':'Missing'
    };
    const scenarios={cold:scenario('cold'),idle:scenario('idle'),normal:scenario('normal'),high:scenario('redline'),
        warning:scenario('warning-shift'),recovered:scenario('recovered'),reference:scenario('comparison')};
    scenarios.highBoost=scenario('high-boost');
    scenarios.performance=Object.assign({}, scenarios.reference,{rpm:6500,gear:'4',speed:120/0.621371192237334,boost:bar(42.5),ethanol:70,lpfp:bar(76),throttle:100});
    scenarios.approved=Object.assign({}, scenarios.reference,{rpm:4100,gear:'3',speed:62/0.621371192237334,boost:bar(12.4),ethanol:72,lpfp:bar(76),throttle:68,lambda:.82,oil:c(215),coolant:c(194),iat:c(85)});
    scenarios.shift=Object.assign({}, scenarios.approved,{rpm:7200,gear:'4',speed:117/0.621371192237334});
    // Manual reconstructions of visible readings. Unobserved channels stay empty.
    const parked = {...Object.fromEntries(Object.keys(limits).map(k=>[k,null])),speed:0,gear:'P',throttle:0};
    scenarios.g80={...parked,rpm:0,lambda:1,oil:c(93),coolant:c(93),iat:c(90)};
    scenarios.x3={...parked,rpm:700,lambda:1.01,boost:bar(-1),lpfp:bar(87),oil:c(183),coolant:c(187),iat:c(79)};
    const diag=load('hz_cluster_diag');
    const Pro=load('hz_pro');
    const base=scenarios.reference;
    let history=load('hz_instruments').history();
    const choose=(value,list,fallback)=>list.includes(value)?value:fallback;
    const surfaces=['dashboard','id7','compact','wide','big','panorama','hud'];
    function render(input={},report) {
        const p=input.preferences || {}, raw=input.telemetry || {}, layout=choose(p.layout,layouts,'phantom');
        const surface=choose(p.surface,surfaces,'dashboard'), metric=p.units==='metric';
        const units=load('hz_units');
        units.bind({get:k=>k==='mixtureUnit'?(p.mixture==='lambda'?'lambda':'afr'):(metric?units.metric:units.usa)[k]});
        const status=choose(p.status,statuses,'normal'), missing=status!=='normal';
        const num=(key)=>{
            const val=Object.prototype.hasOwnProperty.call(raw,key)?raw[key]:base[key];
            return !missing && typeof val==='number' && Number.isFinite(val) && val>=limits[key][0] && val<=limits[key][1]?val:null;
        };
        const d=Object.fromEntries(Object.keys(limits).map(k=>[k,num(k)]));
        const gear=missing?null:choose(String(Object.prototype.hasOwnProperty.call(raw,'gear')?raw.gear:base.gear),['P','R','N','D','1','2','3','4','5','6','7','8','9','10'],null);
        d.gear=gear && /^\d+$/.test(gear)?Number(gear):null; d.gearMode=gear && d.gear==null?gear:d.gear==null?null:'D';
        d.brakeOn=missing?null:!!raw.brakeOn; d.awd=missing?null:'_4WD_ALTERNATIV';
        d.powerCalc=d.power; d.freshness=Object.fromEntries(Object.keys(d).map(k=>[k,{status:d[k]==null?(status==='stale'?'STALE':status==='invalid'?'INVALID':'UNAVAILABLE'):'VALID',
            ageMs:d[k]==null?(status==='stale'?20000:null):0,source:'Synthetic simulator'}]));
        if(!missing)syntheticDme(d,resolve(choose(p.dmeFixture,Object.keys(dmeFixtures),'dme-unqualified')));
        // The desktop canvas models a fresh RPM signal only in normal mode.
        // Keep the source and DEMO label explicit. Never ship a simulated
        // signal exception in the app or light the strip for missing samples.
        if(!missing && Number.isFinite(d.rpm))d.freshness.rpm.status='VALID';
        const preview = input.transport ? simulatedOutput(diag,surface,input.transport,
            {speed:d.speed,rpm:d.rpm,gear}) : null;
        if (preview && report) report(preview);
        if (surface !== 'dashboard' && preview && preview.shown !== preview.expected) {
            const size={id7:{w:1920,h:720},hud:{w:352,h:203},compact:cluster.WIDGET,
                wide:cluster.WIDE,big:cluster.BIG_M,panorama:cluster.PANORAMA}[surface];
            const cv=new Canvas(size.w,size.h), scale=Math.min(1.4,size.w/650);
            const x=size.w/2,y=size.h/2, center={align:'center',literal:true};
            cv.clear('#081322');
            cv.text('SIMULATION  /  '+preview.generation+'  /  '+preview.output.toUpperCase(),x,y-48*scale,20*scale,'#67bbff',center);
            cv.text(preview.reason.toUpperCase(),x,y,28*scale,'#ffc464',center);
            cv.text('HEZIFIED layers shown   '+preview.shown+' / '+preview.expected,x,y+42*scale,21*scale,'#b0c9e1',center);
            return cv;
        }
        const P=n=>finite(n,x=>metric?x:x*14.503773773020923), T=n=>finite(n,x=>metric?x:x*9/5+32), V=n=>finite(n,x=>metric?x:x*0.621371192237334);
        const gaugeList=opts('dashGauge'+layout[0].toUpperCase()+layout.slice(1)).map(x=>x[0]);
        const accent=choose(p.accent,opts('appearanceAccent').map(x=>x[0]),'phantom');
        const profile=choose(p.profile,opts('displayProfile').map(x=>x[0]),'custom');
        const gauge=choose(p.gauge,gaugeList,'gearbox'), aux=choose(p.aux,gaugeList,'off');
        const channel=choose(p.trace,opts('traceChannel').map(x=>x[0]),'boost');
        if(input.reset)history=load('hz_instruments').history();
        const graph=history(d,Number(process.hrtime.bigint()/1000000n),channel,8,true);
        const scale=Object.values(units.BOOST_MAX).find(v=>String(v[1])===p.boostScale)||units.BOOST_MAX['2.55'];
        const peak=(key,v)=>Number.isFinite(raw[key]) && Number.isFinite(v) && raw[key]>=v?raw[key]:null;
        const options={G,P,T,V,pU:metric?'bar':'psi',pDec:metric?2:1,tU:metric?'°C':'°F',vU:metric?'km/h':'mph',
            red:7200,max:8000,boostMax:scale[metric?0:1],playLayout:layout,
            gearText:x=>x.gear?{letter:'D',num:String(x.gear),est:false}:x.gearMode?{letter:x.gearMode,num:'',est:false}:null,
            peakBoost:peak('peakBoost',d.boost),xd:missing?null:{rear:70,nm:204},demo:true,torque:finite(d.torque,x=>metric?x:x/1.3558179483314004),
            torqueU:metric?'Nm':'lb-ft',torqueMax:metric?902:665,power:finite(d.power,x=>metric?x:x/0.7456998715822702),
            powerU:metric?'kW':'HP',powerMax:metric?447:600,peakTorque:finite(peak('peakTorque',d.torque),x=>metric?x:x/1.3558179483314004),
            peakPower:finite(peak('peakPower',d.power),x=>metric?x:x/0.7456998715822702),peakG:null,
            full:false,coldLimit:d.oil!=null&&d.oil<50?4500:null,contrast:p.theme==='day'?'day':'night',
            appearanceAccent:accent,displayProfile:profile,gaugeChoice:gauge,auxChoice:aux,
            shiftIndicator:'segments',graph,oilWarn:120,coolantWarn:110,gearboxWarn:115,iatWarn:60,
            intro:Number.isFinite(p.intro)?Math.max(0,Math.min(1,p.intro)):1};
        if(Pro.isPro(layout)||Studio.has(layout)){
            const st={get(key){
                const field=settings.get(key);
                const k=key.slice(0,-layout.length);
                const value=({dashAccent:p.accent,dashGauge:p.gauge,dashAux:p.aux})[k] || p[k];
                return choose(value,field.options.map(x=>x[0]),field.default);
            }};
            if(Studio.has(layout))options.studio=Studio.settings(st,layout);
            else options.pro=Pro.settings(st,layout);
            const custom=customColors(p.custom);
            if(options.pro && Object.keys(custom).length)options.pro.custom=custom;
        }
        faces.setAccent(accent);
        if(surface==='dashboard'){
            const rec=new Recorder(1600,520),cv=new Canvas(1600,520);
            rec.clear(theme.bg);dash.drawQm(rec,theme,d,options);
            G.frame(rec,theme,['Dash','Exhaust & Tune','Live view','Thermals','Fuel & ignition','Datalogger','Tune Analyser','Fault codes','Sensors','Support'],0,[{text:'DEMO'}]);
            play(rec.words(),cv);return cv;
        }
        const state=Object.assign({},d,options,{design:'hezified',gear,speed:V(d.speed),vUnit:options.vU,tUnit:options.tU,pUnit:options.pU,
            boost:P(d.boost),boostTarget:P(d.boostTarget),peak:P(options.peakBoost),brake:d.brakeOn});
        if(surface==='id7'){
            const cv=new Canvas(1920,720);
            ['left','centre','right'].forEach((part,i)=>{
                const layer=new Canvas(480,540);faces.drawPanel7(layer,state,part);cv.drawImage(layer.d,480,540,i*640,0,640,720);
            });
            return cv;
        }
        if(surface==='hud'){
            const cv=new Canvas(352,203);
            cluster.drawHud(cv,state,{shift:true,boost:true,temps:true,logo:true,logoSize:15},true);return cv;
        }
        const rect={compact:cluster.WIDGET,wide:cluster.WIDE,big:cluster.BIG_M,panorama:cluster.PANORAMA}[surface];
        const cv=new Canvas(rect.w,rect.h); cluster.drawWidget(cv,state,{rush:0,psst:false,t:0});return cv;
    }
    const layoutDefaults=Object.fromEntries(layouts.map(layout=>{
        const suffix=layout[0].toUpperCase()+layout.slice(1);
        const accent=settings.get('dashAccent'+suffix).default;
        return [layout,{gauge:settings.get('dashGauge'+suffix).default,aux:settings.get('dashAux'+suffix).default,accent:accent==='inherit'?'phantom':accent}];
    }));
    const proFields=Pro.fields.map(k=>{
        const f=settings.get(k+'Racepro');
        return {key:k,label:f.label.replace(/^.*?· /,''),options:f.options};
    });
    for(const layout of layouts.filter(Pro.isPro))for(const k of Pro.fields.filter(k=>k.startsWith('pro')))
        layoutDefaults[layout][k]=settings.get(k+Pro.suffix(layout)).default;
    for(const layout of layouts.filter(Pro.isPro))layoutDefaults[layout].custom={};
    const studioFields=Studio.fields.map(key=>{
        const f=settings.get(key+'Vector');
        return {key,label:f.label,options:f.options};
    });
    for(const layout of Studio.layouts)for(const k of Studio.fields.filter(k=>!k.startsWith('dash')))
        layoutDefaults[layout][k]=settings.get(k+Studio.suffix(layout)).default;
    // Ask the staged renderer for the normalized position of one canonical
    // unit. This keeps the editor's scale menu tied to the actual dial.
    const ranges={};
    for(const [k] of opts('dashGaugeVector')){
        ranges[k]=[1,2,3,4,5].map(i=>{
            const reading=Studio.reading({pUnit:'bar',tUnit:'°C',[k]:1},{dashGauge:k,rangeA:String(i)},0);
            if(!Number.isFinite(reading.level)||reading.level<=0)throw Error('Missing gauge scale '+k);
            return 1/reading.level;
        });
    }
    const schema={dmeFixtures,boostScales:Object.values(load('hz_units').BOOST_MAX),ranges,studioFields,studioLayouts:Studio.layouts,studioPresets:Studio.presets,proFields,version:spec.version,build:load('hz_build').label(spec),layouts,surfaces,limits,scenarios,layoutDefaults,
        accents:opts('appearanceAccent'),gauges:opts('dashGaugePhantom'),profiles:opts('displayProfile'),traces:opts('traceChannel')};
    return {render,schema};
}
module.exports={create,layouts,limits,customColors,simulatedOutput,syntheticDme};
