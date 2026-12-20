'use strict';
// Offline fixtures only. Exercise the same admission checks as the app.
// Metadata here models a synthetic provider, never vehicle evidence.
const examples={
    rpm:'Vehicle signal',speed:'Vehicle signal',ambient:'Vehicle signal',oil:'Vehicle signal',
    coolant:'Vehicle signal',torque:'Vehicle signal',iat:'Intake air sensor',
    hpfp:'Rail gauge sensor',timing:'Cylinder 1 advance',lambda:'Wideband sensor 1',
    boostFes:'Sport display'
};
function qualify(load,d,paired=false,now=1000){
    const f=d.freshness;
    for(const k of Object.keys(examples)){
        if(f[k] && f[k].status==='VALID' && f[k].source==='Synthetic')
            Object.assign(f[k],{source:examples[k],fixture:true});
    }
    for(const [key,source] of [['gear','Vehicle signal'],['egs','EGS oil sensor'],['throttle','Accelerator pedal']]){
        if(f[key] && f[key].status==='VALID')Object.assign(f[key],{source,fixture:true});
    }
    for(const [key,did] of [['boostActual','580B'],['boostTarget','4AB0']]){
        if(!f[key] || f[key].status!=='VALID')continue;
        const pressure=load('hz_pressure').describe(key,{did},now-f[key].ageMs,true);
        if(paired)pressure.location='synthetic';
        Object.assign(f[key],{source:pressure.source,pressure,fixture:true});
    }
    return d;
}
module.exports={qualify};
