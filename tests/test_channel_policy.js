'use strict';
// The audit numbers pin public measurement identities, not runtime addresses.
const assert=require('assert').strict, fs=require('fs'),os=require('os'),path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=name=>require(path.join(stage,'source/javascript',name));
const policy=load('hz_channel_policy'), P=load('hz_powertrain'), F=load('qm_freshness');
const {Logger}=load('qm_logger'), report=load('hz_report_data'), spec=load('kit/app-spec.json');
const keep={
    1:'rpm',2:'speed',3:'gear',4:'pedal',5:'platePct',6:'boostActual',7:'boostTarget',
    9:'ambient',10:'iat',11:'chargeAir',12:'coolant',13:'oil',15:'egs',16:'maf',17:'stft1',
    18:'ltft1',19:'lambdaCmd',20:'fuelLitres',21:'hpfp',22:'timing',23:'lambda',28:'lpfp',
    29:'ethanol',34:'mapAbs',35:'boostDelta',36:'stft2',37:'ltft2',40:'misfire',41:'torque',
    45:'stage',46:'gearMode',54:'oilPressure',55:'knock',57:'batteryVoltage',58:'portDuty',
    59:'cylinderCorrections',61:'turboSpeed',62:'wastegate'
};
const retired={
    8:'atmosphere baro',14:'gearbox transOil',24:'g gLat gLong',25:'brake brakeOn',
    26:'tyreP pFL pFR pRL pRR',27:'tyreT tFL tFR tRL tRR',30:'boost peak',31:'boostFes',
    32:'boostDme',33:'boost2',38:'loadActual load',39:'loadTarget',42:'powerPct',43:'torquePct',
    44:'power powerCalc',47:'program',48:'gearGuess',49:'splitRear',50:'lmvFront',
    51:'awd',52:'awdQual',53:'ptFL ptFR ptRL ptRR',56:'knockRetard',
    60:'pressureRatio',63:'mapCalc',64:'targetGap',65:'intakeRise',66:'sportPower',67:'camFault'
};
const kept=Object.values(keep), removed=Object.values(retired).join(' ').split(' ');
assert.equal(kept.length,38);assert.equal(Object.keys(retired).length,29);
assert.deepEqual(Object.keys({...keep,...retired}).map(Number),Array.from({length:67},(_,n)=>n+1));
assert.deepEqual(policy.retained,kept);
for(const g of ['P','R','N','D','M','S','1','10']){
    assert.equal(policy.gear({gear:g}),g);
    assert.equal(policy.gear({gear:g,gearEstimated:true}),'');
    assert.equal(policy.gear({gear:g,gearValid:false}),'');
    assert.equal(policy.reported({num:g,est:true}),null);
}
for(const gear of ['0','11','~1',null,'?'])assert.equal(policy.gear({gear}),'');
assert.equal(new Set(kept).size,38);
const diagnostics=new Set(load('qm_sensors').rows.map(([id])=>id));
const internal=['atmosphere','boostFes','boostDme'];
for(const id of removed){
    assert(!policy.includes(id) && !policy.display(id) && !P.byId.has(id) && !diagnostics.has(id),id);
    assert.equal(P.diagnosticId(id),null);
    if(!internal.includes(id))assert(!F.TTL[id],id);
}
for(const row of P.rows)assert(kept.includes(row.id));
for(const key of Object.keys(F.TTL)){
    assert(kept.includes(key)||key==='throttle'||internal.includes(key),key);
}
for(const id of ['batteryVoltage','portDuty','cylinderCorrections','oilPressure','knock']){
    const s=new F.Freshness().snapshot({})[id];
    assert.equal(s,null);
    assert(!P.byId.has(id) && diagnostics.has(id));
}
const settings=spec.settings.filter(s=>policy.gauge.test(s.key));
assert.equal(settings.length,41);
for(const s of settings){
    const ids=s.options.map(([id])=>id);
    const visible=policy.options(s.key,ids);
    assert(visible.includes(s.default),s.key+' missing default');
    assert(!visible.some(k=>removed.includes(k)));
    for(const id of removed)assert(!policy.choice(s.key,id));
    for(const [old,key] of [['boost','boostActual'],['gearbox','egs']])
        if(ids.includes(old))assert(visible.includes(key) && !visible.includes(old));
}
for(const k of ['programSteady','xdrive','powerUnit','powerSource','maxPower','showLoad',
    'showTyres','showTyreTemp','showBoost','showGearbox'])assert(!policy.activeSetting(k));
for(const k of ['stopAll','logChannels','gearboxAlert','boostSource','showEgs','showBoostCtl','arm'])
    assert(policy.activeSetting(k));
for(const preset of Object.values(load('hz_studio').presets))for(const id of preset)assert(policy.display(id));
// Retained instruments can reappear on the gauges they already
// supported. No extra CSV source or new family equivalence is created.
for(const [k,v,label] of [['lpfp',5,'Engine unit (58F3)'],['lpfp',5,'Engine unit (OBD 0A)'],
    ['ethanol',42,'Engine-reported (DME)'],['ethanol',0,'Engine-reported (OBD)'],['torque',440,'Vehicle signal']]){
    const catalog=P.create();
    const show=()=>catalog.options('dashGaugeTwinpro',[k,'boost','power','gearbox','off']);
    const sample=(source=label,ageMs=10,status='VALID',value=v)=>
        ({[k]:value,freshness:{[k]:{source,ageMs,status}}});
    for(const bad of [sample('Engine unit (F422)'),sample('Sensor brand'),sample(label,0,'STALE'),
        sample(label,-1),sample(label,20000),sample(label,0,'VALID',-1)]){
        catalog.observe(bad);assert.deepEqual(show(),['off']);
    }
    catalog.observe(sample(),{present:true,family:'other'});assert.deepEqual(show(),['off']);
    catalog.observe(sample());assert.deepEqual(show(),[k,'off']);
    assert(!catalog.allows(k));assert.deepEqual(catalog.list(),[]);
    catalog.observe(sample(label,1,'UNSUPPORTED'));assert.deepEqual(show(),['off']);
    catalog.observe(sample());catalog.reset();assert.deepEqual(show(),['off']);
}
const oldColumns='rpm boost_bar lambda iat_c oil_c coolant_c throttle_pct timing_deg speed_kmh gear g_lat g_long hpfp_bar lpfp_bar gearbox_c torque_nm power_kw brake_on ambient_c tyre_fl tyre_fr tyre_rl tyre_rr tyre_t_fl tyre_t_fr tyre_t_rl tyre_t_rr ethanol_pct pedal_pct throttle_plate_pct boost_actual_bar boost_target_bar ambient_bar charge_air_c transmission_oil_c egs_oil_c maf_g_s stft1_pct ltft1_pct lambda_target fuel_l'.split(' ');
assert.equal(oldColumns.length,41);
const rawHeader=oldColumns.join(','), numbers=oldColumns.map((_,i)=>String(i+1)).join(',');
const historical='t_iso,t_ms,'+rawHeader+',mark,sample_quality,ethanol_source\nprivate,100,'+numbers+',M1,rpm=VALID,OBD\n';
const clean='t_ms,'+rawHeader+'\n100,'+numbers+'\n';
const annotated='t_ms,'+rawHeader+',pedal_source\n100,'+numbers+',UNKNOWN\n';
assert.equal(report.recording(historical,true),annotated);
assert.equal(report.recording(annotated,false),annotated);
assert.equal(report.recording(clean,false),clean);
for(const bad of ['unrecognized','rpm','__proto__','pressureRatio'])assert.throws(()=>report.recording(clean.replace('boost_bar',bad),false));
assert.throws(()=>report.recording(clean.replace('100,1,','100,=1,'),false));
const all=removed.join(','), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-held-'));
try{
    for(const catalog of [null,P.create()]){
        const state={logChannels:all,logMine1:'gearbox,boost,g',logMine2:'speed,torquePct',logMine3:','};
        const saved={...state}, settings={get:k=>state[k],set:(k,v)=>{state[k]=v;}};
        const logger=new Logger({dir:tmp,settings,powertrain:catalog,log:{info(){},warn(){}}});
        if(catalog)for(const r of P.rows){
            const n=r.id==='gear'?3:Math.max(0,r.min);
            const data={[r.key]:n,freshness:{[r.key]:{source:[].concat(r.source)[0],status:'VALID',ageMs:0}}};
            if(/^boost/.test(r.id))require('../tools/synthetic_sources').qualify(load,data);
            catalog.observe(data);
        }
        assert.equal(logger.allChannels().some(c=>removed.includes(c[0])),false);
        for(const k of ['pull','track','temp'])assert(logger.presets[k].every(id=>kept.includes(id)));
        const empty=()=>{
            const files=fs.readdirSync(logger.dir);
            assert.deepEqual(logger.channels(),[]);
            for(const auto of [false,true]){logger.start(auto);assert.equal(logger.rec,null);}
            assert.deepEqual(fs.readdirSync(logger.dir),files);
        };
        empty();
        for(const k of removed)logger.toggle(k);
        assert.deepEqual(state,saved);
        logger.loadMine(1);empty();
        logger.loadMine(3);empty();
        logger.loadMine(2);assert.deepEqual(logger.channels(),['speed']);
        assert.equal(state.logMine2,saved.logMine2);
        for(const bad of [',','constructor,__proto__','unknown,,g','boost,gearbox','gLat,gLong']){
            state.logChannels=bad;empty();assert.equal(state.logChannels,bad);
        }
        state.logChannels='gearbox,boost,rpm,rpm,tyreP';
        assert.deepEqual(logger.channels(),['rpm']);
        logger.start(false);
        assert.deepEqual(logger.rec.ch,['rpm']);
        const origin=logger.rec.file;
        for(const key of ['gearbox','boost','speed'])logger.toggle(key);
        logger.loadMine(2);logger.preset('track');
        assert.equal(state.logChannels,'gearbox,boost,rpm,rpm,tyreP');
        for(let i=0;i<12;i++)logger.feed({rpm:1999,freshness:{rpm:{status:'VALID',ageMs:0,source:'Vehicle signal'}}},null,logger.rec.t0+i*110);
        logger.stop();
        assert.equal(fs.readFileSync(origin,'utf8').split('\n')[0],'t_iso,t_ms,rpm,mark');
        logger.toggle('rpm');empty();
        assert.equal(state.logChannels,'gearbox,boost,tyreP');
        state.logChannels='rpm';logger.toggle('rpm');empty();
        assert.equal(state.logChannels,',','no surprise defaults after last deselection');
    }
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
console.log('38 retained, 29 retired, 41 gauge/trace menus, 41 historical columns, presets and retired-only recordings passed.');
