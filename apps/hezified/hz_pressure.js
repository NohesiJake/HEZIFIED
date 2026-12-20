'use strict';
// Keep the reader's actual selection. The same fallback ID can supply two
// different fields. Neither a matching ID nor a close timestamp proves site.
const {coherent,TTL}=require('./qm_freshness');
const providers={
    boostActual:['DME 580B','DME F470','OBD 70'],
    boostTarget:['DME 4AB0','DME F470','OBD 70']
};
function describe(key,candidate,at,measured){
    const provider=candidate && (candidate.did?'DME '+candidate.did:'OBD '+candidate.obd);
    if(!Array.isArray(providers[key]) || !providers[key].includes(provider) || !Number.isFinite(at))return null;
    return {provider,key,at,location:'unknown',reference:measured?'gauge':'estimated',
        source:provider+(measured?' gauge':' estimated')+' / site ?'};
}
function trusted(key,f){
    const p=f && f.pressure;
    return !!p && p.key===key && Array.isArray(providers[key]) && providers[key].includes(p.provider) &&
        Number.isFinite(p.at) && p.reference==='gauge' && typeof p.source==='string' &&
        p.source.startsWith(p.provider+' gauge') && f.source===p.source;
}
function compatible(a,t){
    // No current reader qualifies a physical comparison site. Do not infer
    // it from a shared transport, similar readings, or an old log column.
    const x=a && a.pressure,y=t && t.pressure;
    return !!(x && y && x.location && x.location!=='unknown' && x.location===y.location &&
        x.reference==='gauge' && y.reference==='gauge' &&
        Number.isFinite(x.at) && Number.isFinite(y.at) && Math.abs(x.at-y.at)<=500 &&
        a.status==='VALID' && t.status==='VALID' &&
        Number.isFinite(a.ageMs) && a.ageMs>=0 && a.ageMs<TTL.boostActual &&
        Number.isFinite(t.ageMs) && t.ageMs>=0 && t.ageMs<TTL.boostTarget &&
        Math.abs(a.ageMs-t.ageMs)<=500);
}
function comparable(d){
    const f=d.freshness || {},a=f.boostActual,t=f.boostTarget;
    return trusted('boostActual',a) && trusted('boostTarget',t) &&
        compatible(a,t) && coherent(d,['boostActual','boostTarget'],500);
}
// Independent readings may be displayed separately. Comparing them or
// overlaying a target on an actual gauge requires a verified common site.
function overlay(d){
    const f=d.freshness || {};
    if(f.boostActual && f.boostActual.status==='SIMULATED' && f.boostTarget &&
        f.boostTarget.status==='SIMULATED' && coherent(d,['boostActual','boostTarget'],500))return d.boostTarget;
    return comparable(d)?d.boostTarget:null;
}
// Warning predicates retain the selected source and the original thresholds.
// Expose only flags and their provenance, never an alternative pressure gauge.
function alerts(input,scale,units) {
    const {value,meta}=input;
    const known=Number.isFinite(value) && meta && meta.status==='VALID';
    const displayed=known?value*units[0]:null;
    return {high:!!known && displayed>=scale*.97,
        load:!!known && value>.5, liveLoad:!!known && value>.6,
        widgetLoad:!!known && displayed>(units[1]==='psi'?7.25:units[1]==='kPa'?50:.5),
        source:!known?'Unavailable':meta.source==='Sport display'?'Sport display':
            /estimated/i.test(meta.source)?'Engine estimate':'Engine input'};
}
module.exports={alerts,describe,trusted,compatible,comparable,overlay};
