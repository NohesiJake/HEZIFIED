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
    if(!providers[key] || !providers[key].includes(provider))return null;
    return {provider,key,at,location:'unknown',reference:measured?'gauge':'estimated',
        source:provider+(measured?' gauge':' estimated')+' / site ?'};
}
function trusted(key,f){
    const p=f && f.pressure;
    return !!p && p.key===key && providers[key].includes(p.provider) &&
        Number.isFinite(p.at) && p.reference==='gauge' && f.source===p.source;
}
function compatible(a,t){
    // No current reader qualifies a physical comparison site. Do not infer
    // it from a shared transport, similar readings, or an old log column.
    const x=a && a.pressure,y=t && t.pressure;
    return !!(x && y && x.location && x.location!=='unknown' && x.location===y.location &&
        x.reference==='gauge' && y.reference==='gauge' &&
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
// Dashboard boost may come from sport display or another sensor.
function overlay(d){
    const f=d.freshness;
    if(!f)return null;
    const demo=f.boost && f.boost.status==='SIMULATED' && f.boostTarget && f.boostTarget.status==='SIMULATED';
    if(!demo && !compatible(f.boost,f.boostTarget))return null;
    return coherent(d,['boost','boostTarget'],500)?d.boostTarget:null;
}
module.exports={describe,trusted,compatible,comparable,overlay};
