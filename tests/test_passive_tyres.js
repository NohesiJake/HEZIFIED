'use strict';
// The original switches may be present after an upgrade. Neither they
// nor stale payloads can reactivate a retired card, request or subscription.
const assert=require('assert').strict, path=require('path');
const {boot}=require('../tools/profile033');
const stage=path.resolve(process.argv[2]||'dist/hezified');
async function check(platform){
    let registered;
    function observe(app,load){
        const activity=load('hz_activity'), create=activity.create;
        activity.create=function(...args){
            activity.create=create;
            registered=create(...args);
            return registered;
        };
    }
    const {app,load,counters,cleanup}=await boot(stage,platform,observe);
    const keys=new Set(registered.snapshot().flatMap(r=>r.fields));
    const sensors=load('qm_sensors'),schedule=load('hz_schedule');
    const original=sensors.draw, legacy={}, freshness={};
    for(const wheel of ['FL','FR','RL','RR'])for(const prefix of ['p','t','pt']){
        const key=prefix+wheel;
        legacy[key]=prefix==='t'?40:2.4;
        freshness[key]={status:'VALID',ageMs:11};
    }
    let labels;
    sensors.draw=function(cv,t,G,d,st,L,o){
        assert(!o.drawTyres);
        const text=cv.text;
        labels=[];
        cv.text=function(v){labels.push(String(v));return text.apply(this,arguments);};
        try{return original(cv,t,G,{...d,...legacy,freshness:{...d.freshness,...freshness}},st,L,o);}
        finally{cv.text=text;}
    };
    try{
        for(const name of ['statusTyreTemperature','statusTyrePressure','statusTargetTyrePressure',
            'StabilizationManagement','statusVehicleDynamicEngine','statusLateralAccelerationMassCenter',
            'statusLongitudinalAccelerationMassCenter','statusMSystem','dataDisplayGearbox'])
            assert(!keys.has(name),name);
        for(const name of ['statusEngineSpeed2','statusCarSpeed2','AngleAcceleratorPedal','statusGearboxDrive',
            'DataPowerTrain2','statusActualValueTorque2','statusSwitchDriveDynamicSport2',
            'statusFESVehicleDynamicSwitchHMI','statusNewCurrentUnitsStatusExt'])assert(keys.has(name),name);
        for(const val of ['on','off']){
            for(const key of ['showTyres','showTyreTemp','showLoad','showGearbox'])app.settings.set(key,val,'user');
            await app.display.onTab(8);
            const button=k=>app.display.pageTargets.find(t=>t.key==='sensors.'+k);
            while(button('prev'))await button('prev').run();
            const rendered=[];
            for(let i=0;i<5;i++){
                assert(!button('tyres')&&!button('back'));
                assert(!labels.some(v=>/tyre|tire|tread|psi target/i.test(v)));
                const visible=sensors.visibleKeys(i);
                rendered.push(...visible);
                for(let j=0;j<8;j++){
                    const batch=schedule.sensors(visible,j,()=>true);
                    assert(!batch.some(k=>['load','loadActual','loadTarget','lmv','boost2','gearbox'].includes(k)));
                }
                if(i===4)assert(!button('next'));
                else await button('next').run();
            }
            assert.deepEqual(rendered,sensors.rows.map(r=>r[0]));
            assert.equal(new Set(rendered).size,34);
            for(const k of Object.keys(legacy))assert(!rendered.includes(k));
            for(const k of ['torque','gear','stage','gearMode','egs','boostActual','boostTarget','mapAbs','lambdaCmd'])
                assert(rendered.includes(k),k);
            for(const k of ['showTyres','showTyreTemp','showLoad','showGearbox'])assert.equal(app.settings.get(k),val);
        }
        assert.equal(counters().attempts,0);assert.equal(counters().errors,0);
    }finally{sensors.draw=original;cleanup();}
}
(async()=>{
    if(['ID7','ID8'].includes(process.argv[3]))return check(process.argv[3]);
    for(const id of ['ID7','ID8']){
        require('child_process').execFileSync(process.execPath,[__filename,stage,id],{stdio:'inherit'});
    }
    console.log('Both generations preserve shared subscriptions, 34 sensor rows and held switches without retired readers or targets.');
})().catch(e=>{console.error(e);process.exitCode=1;});
