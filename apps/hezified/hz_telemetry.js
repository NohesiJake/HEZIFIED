'use strict';

// One snapshot per center frame. Native temperatures in °C and pressures in bar.
// No read requests here. The SDK-free replay tools also pass prefiltered samples.
const Units = require('./hz_units');
const Dme = require('./hz_dme_channels');
const {TTL} = require('./qm_freshness');
const Pressure = require('./hz_pressure');
const Measurements = require('./hz_measurements');
const finite = Number.isFinite;
const MIS_WARN=100, MIS_CRIT=500;
const limits = {
    rpm:[0,12000], speed:[0,999], oil:[-40,170], coolant:[-40,160], iat:[-40,160],
    gearbox:[-40,160], egs:[-40,160], lambda:[.5,1.6], ethanol:[0,100], throttle:[0,100],
    boost:[-1,4], boostTarget:[-1,4], hpfp:[0,400], lpfp:[.5,15]
};
const keys = Object.keys(limits).concat(['gear','gearGuess','stage','program','gearMode','brakeOn','misfire',...Dme.fields,'torque','timing']);
// Gauge limits in native Celsius, independent of alert thresholds and labels.
const thermalMax = Object.freeze({oil:160,coolant:140,iat:100,gearbox:150});
const thermal = Object.keys(thermalMax);
const fuel = ['lambda','hpfp','ethanol','oilPressure'];
const combustion = ['knock','knockRetard','misfire'];
// Only continuous display values. Status flags and event counts must retain
// every sampled transition, even when their source happens to be numeric.
const continuous = ['rpm','speed','boost','boostTarget',...fuel,'lpfp','throttle',
    ...thermal,'knockRetard','power','torque'];
const ribbon = ['boost','boostTarget',...fuel,'throttle',...thermal,...combustion,'power','torque'];

function current(data,key) {
    const f=data.freshness && data.freshness[key];
    if (!f) return !data.freshness;
    return f.status==='VALID' && finite(f.ageMs) && f.ageMs>=0 && f.ageMs<(TTL[key] || 15000);
}
function misfires(list) {
    if (!Array.isArray(list) || !list.length) return null;
    let total=0;
    for (const value of list) {
        if (!Number.isInteger(value) || value<0 || value>=65535) return null;
        total+=value;
    }
    return total;
}
function snapshot(input,o) {
    const d=Object.assign({},input);
    for (const key of keys) {
        const v=input[key], range=limits[key];
        if (!current(input,key) || (range && (!finite(v) || v<range[0] || v>range[1]))) d[key]=null;
    }
    d.boostTarget=Pressure.overlay(d);
    if (d.gearbox===null && d.egs!==null) {
        d.gearbox=d.egs;
        if (d.freshness) d.freshness=Object.assign({},d.freshness,{gearbox:d.freshness.egs});
    }
    for(const k of Dme.fields)if(!input.freshness || !Dme.valid(k,d[k]))d[k]=null;
    // Power and torque arrive in the selected display unit. Reject stale
    // upstream values even when the converted copy is still present.
    const fields=input.freshness;
    const powerKey=o.powerEstimated?'powerCalc':'powerPct';
    const source=fields && fields[powerKey];
    const estimated=o.powerEstimated && source && source.status==='ESTIMATED' &&
        finite(source.ageMs) && source.ageMs>=0 && source.ageMs<1000;
    const power=source && !estimated && !current(input,powerKey)?null:o.power;
    const torque=fields && fields.torque && d.torque==null?null:o.torque;
    const items={};
    function add(key,label,value,unit,digits,hot=false) {
        const valid=finite(value);
        items[key]={key,label,unit,text:valid?value.toFixed(digits):'--',valid,hot:valid && hot,zero:value===0};
    }
    const pressure=(key,label,digits,hot)=>add(key,label,finite(d[key])?o.P(d[key]):null,o.pU,digits,hot);
    pressure('boost','BOOST',o.pDec,finite(d.boost) && o.P(d.boost)>=o.boostMax*.97);
    pressure('boostTarget','TARGET',o.pDec);
    pressure('hpfp','HPFP',0);
    pressure('lpfp','LPFP',o.pDec);
    pressure('oilPressure','OIL PRESS',o.pDec);
    add('lambda',Units.compactMixture(),Units.mix(d.lambda),'',2,d.lambda>1.05 && d.boost>.5);
    items.lambda.text=Units.ratio(d.lambda,d);
    add('ethanol','ETHANOL',d.ethanol,'%',1);
    add('throttle',Measurements.inputLabel(d),d.throttle,'%',0);
    const temp=(key,label,limit)=>add(key,label,finite(d[key])?o.T(d[key]):null,o.tU,0,d[key]>=(o[key+'Warn']||limit));
    temp('oil','OIL TEMP',120);
    temp('coolant','COOLANT',110);
    temp('iat',Measurements.chargeAir(d)?'CHARGE':'INTAKE',60);
    temp('gearbox','TRANS TEMP',115);
    // A sampled condition is informational. It does not establish severity.
    add('knock','KNOCK',d.knock,'',0);
    items.knock.active=d.knock===1;
    items.knock.text=Dme.flagText(d.knock);
    add('knockRetard','KR AVG',d.knockRetard,'°',1);
    const total=misfires(d.misfire);
    add('misfire','MISFIRE',total,'',0,total>=MIS_WARN);
    items.misfire.critical=total>=MIS_CRIT;
    add('power',o.powerEstimated?'POWER EST':'POWER',power,o.powerU,0);
    add('torque','TORQUE',torque,o.torqueU,0);
    add('rpm','RPM',d.rpm,'',0,d.rpm>=o.red);
    add('speed','SPEED',finite(d.speed)?o.V(d.speed):null,o.vU,0);
    return {data:d,items,power,torque};
}
module.exports={MIS_WARN,MIS_CRIT,snapshot,misfires,thermal,thermalMax,fuel,combustion,continuous,ribbon};
