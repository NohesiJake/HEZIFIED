'use strict';
// Passive, session-only estimates. Existing speed samples in km/h and monotonic milliseconds.
// No polling, requests, persistence, inferred launch, forward extrapolation or timer callbacks.
const {TTL}=require('./qm_freshness');
const ranges=[[0,30],[0,60],[0,100],[30,70],[60,130],[100,150]];
const metric=[[0,50],[0,100],[0,160],[50,110],[100,200],[160,240]];
function definitions(st){
    const mph=st.get('speedUnit')==='mph',ft=st.get('shortUnit')==='ft',mi=st.get('distanceUnit')==='mi';
    const factor=mph?1.609344:1;
    return (mph?ranges:metric).map(r=>({label:r.join('–')+(mph?' MPH':' km/h'),lo:r[0]*factor,hi:r[1]*factor}))
        .concat([{label:ft?'60 ft':'20 m',m:ft?18.288:20}])
        .concat((mi?['1/8 mile','1/4 mile','1/2 mile']:['200 m','400 m','800 m'])
        .map((label,i)=>({label,m:(mi?201.168:200)*Math.pow(2,i)})));
}
function create(st){
    let previous=null,start=null,metres=0,rows=[],signature='';
    function interrupt(){
        previous=null;start=null;metres=0;
        for(const r of rows)r.begin=null;
    }
    function check(){
        const key=['speedUnit','shortUnit','distanceUnit'].map(k=>st.get(k)).join('/');
        if(signature!==key){signature=key;rows=definitions(st);interrupt();}
    }
    function sample(kmh,ms){
        check();
        if(!Number.isFinite(kmh)||kmh<0||kmh>450||!Number.isFinite(ms))return interrupt();
        const old=previous;
        if(old&&(ms<=old.ms||ms-old.ms>=Math.min(1000,TTL.speed)))interrupt();
        if(!previous||kmh===0){interrupt();previous={v:kmh,ms};return;}
        const dt=ms-old.ms,dv=kmh-old.v;
        previous={v:kmh,ms};
        if(old.v===0){start=old.ms;metres=0;}
        if(start!==null&&ms-start>120000)start=null;
        const step=(old.v+kmh)*dt/7200;
        for(const r of rows){
            if(r.m){
                if(start!==null&&metres<r.m&&metres+step>=r.m){
                    // Invert the integral of linearly interpolated velocity without cancellation.
                    const x=(r.m-metres)*3600/dt;
                    const f=2*x/(old.v+Math.sqrt(Math.max(0,old.v*old.v+2*dv*x)));
                    r.time=old.ms+dt*f-start;
                }
                continue;
            }
            if(kmh<=r.lo)r.begin=null;
            if(old.v<=r.lo&&kmh>r.lo)r.begin=old.ms+dt*(r.lo-old.v)/dv;
            if(r.begin!=null&&ms-r.begin>120000)r.begin=null;
            if(r.begin!=null&&old.v<r.hi&&kmh>=r.hi){
                r.time=old.ms+dt*(r.hi-old.v)/dv-r.begin;r.begin=null;
            }
        }
        if(start!==null)metres+=step;
    }
    return {sample,interrupt,clear(){signature='';check();},list(){check();return rows.map(r=>[r.label,Number.isFinite(r.time)?(r.time/1000).toFixed(2)+' s':'--']);}};
}
module.exports={definitions,create};
