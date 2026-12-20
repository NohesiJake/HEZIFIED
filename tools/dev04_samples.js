'use strict';
// Desktop endurance probes only. The app must remain disarmed and isolated.
// No attempt to activate the vehicle session, start services or use the SDK.
const assert=require('assert').strict;
const {performance}=require('perf_hooks');
const fixtures=require('../tests/telemetry-fixtures.json');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function subscriptionProbe(){
    let app,activity,opened=0,closed=0,delivered=0,cycles=0,peak=0;
    const rows=[];
    const verify=()=>{
        assert(app.ctx.session.isolated && !app.ctx.session.active());
        assert(Object.values(app.ctx.session.counters).every(v=>v===0));
    };
    function observe(unit,load){
        app=unit;verify();
        // Capture the application's actual registrations. Route its scoped
        // watch calls through a memory-only service, before start() binds it.
        const api=load('hz_activity'),create=api.create;
        api.create=function(){
            api.create=create;
            activity=create.apply(this,arguments);
            return activity;
        };
        app.ctx.signals={
            async watch(iface,version,handlers){
                verify();opened++;
                rows.push(handlers);
                return {available:true,shutdown(){closed++;}};
            }
        };
    }
    async function cycle(){
        verify();
        const count=app.ctx.lifecycle.subscriptions;
        assert.equal(count(),0);
        const n=activity.snapshot().length;
        assert(n>0);
        // End the first generation while setup promises are still pending.
        activity.set(true);activity.set(false);
        activity.set(true);await settle();
        assert.equal(rows.length,2*n);
        assert.equal(count(),n);
        peak=Math.max(peak,count());
        function send(batch){
            const handler=batch.find(r=>r.ExteriorTemperature);
            assert(handler);
            // Only a passive, synthetic temperature field is exercised.
            handler.ExteriorTemperature({temperatureExterior:80});
        }
        const sampled=()=>activity.snapshot().filter(r=>r.samples.ExteriorTemperature).length;
        send(rows.slice(0,n));assert.equal(sampled(),0);
        send(rows.slice(n));assert.equal(sampled(),1);delivered++;
        activity.set(false);await settle();
        send(rows.slice(n));assert.equal(sampled(),0);
        rows.length=0;
        verify();assert.equal(count(),0);assert.equal(opened,closed);
        return {cycles:++cycles,registered:n,opened,closed,delivered,active:count(),peak};
    }
    return {observe,cycle};
}
function resolve(name){
    const f=fixtures[name];
    return f.extends?{...resolve(f.extends),...f}:f;
}
const dme=['set','clr','positive','zero','stale','missing','unqualified'].map(name=>resolve('dme-'+name));
function varySnapshot(load,snapshot){
    const {Freshness,DME_FIELDS,TTL}=load('qm_freshness');
    const legacy=!!TTL.gearbox, {qualify}=require('./synthetic_sources');
    for(const k of DME_FIELDS)assert.equal(TTL[k],1000);
    let frame=0,stamp=0,lastBlock=-1,staleAt=0,staleEdges=0,restored=0,wasStale=false;
    const age=new Freshness(()=>stamp),counts={VALID:0,STALE:0,UNSUPPORTED:0,UNAVAILABLE:0};
    // Use the unmodified production expiry logic on a synthetic sample bank.
    // Fresh samples stop for two seconds of real elapsed time in block 4.
    const start=performance.now();
    Freshness.prototype.snapshot=function(){
        stamp=performance.now()-start;
        const block=Math.floor(stamp/2000)%9,wave=Math.sin(stamp/3700);
        const signal=block===8?{}:{rpm:Math.round(4200+wave*3400),speed:100+wave*45,gear:4,torque:500+wave*140,
            boostFes:1.2+wave,boostDme:1.2+wave,boostActual:1.2+wave,boostTarget:1.35+wave,lambda:.9+wave*.1,
            iat:28+wave*4,oil:block===7?140:100,coolant:88,throttle:55+wave*44,
            hpfp:160+wave*30,lpfp:5.6,ethanol:35,timing:12,ambient:18};
        if(block!==8){
            if(legacy)Object.assign(signal,{gearbox:80,powerPct:55+wave*24,loadTarget:100,loadActual:97});
            else signal.egs=80;
        }
        const f=dme[block%dme.length];
        if(block!==8 && f.misfire)signal.misfire=f.misfire.slice();
        for(const key in signal)age.update(key,signal[key],'Synthetic');
        if(block===4 && lastBlock!==4)staleAt=stamp;
        const missing=block===8||f.dmeState==='missing',unqualified=f.dmeState==='unqualified';
        for(const k of DME_FIELDS){
            if(missing||unqualified)age.fail(k,missing?'UNAVAILABLE':'UNSUPPORTED','Synthetic');
            else{
                signal[k]=f[k];
                if(block!==4||lastBlock!==4)age.update(k,signal[k],'Synthetic');
            }
        }
        const data=snapshot.call(age,signal);
        if(!legacy)qualify(load,data,false,stamp);
        const expected=missing?'UNAVAILABLE':unqualified?'UNSUPPORTED':
            block===4 && stamp-staleAt>=1000?'STALE':'VALID';
        for(const k of DME_FIELDS){
            assert.equal(data.freshness[k].status,expected,k);
            assert.equal(data[k],expected==='VALID'?f[k]:null,k);
        }
        if(expected==='STALE'&&!wasStale){staleEdges++;wasStale=true;}
        if(expected==='VALID'&&wasStale){restored++;wasStale=false;}
        counts[expected]++;
        frame++;lastBlock=block;return data;
    };
    return ()=>({snapshots:frame,ageing:{...counts,staleEdges,restored}});
}
module.exports={subscriptionProbe,varySnapshot};
