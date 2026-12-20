'use strict';
const assert=require('assert').strict,fs=require('fs'),os=require('os'),path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=k=>require(path.join(stage,'source/javascript',k));
const P=load('hz_powertrain'),{Logger}=load('qm_logger'),{TTL}=load('qm_freshness');
assert.deepEqual(Object.values(P.groups).flat().sort(),P.rows.map(r=>r.id).sort());
assert.deepEqual(P.categories(['gear','ltft1']),['All','Fuel and ethanol','Transmission']);
const {headUnit}=require('../kit/tools/hu-stub');
const ids=P.rows.map(r=>r.id);
const {logRound}=load('hz_schedule');
const available=['iat','lambda','throttle','timing','hpfp','egs'];
for(let mask=0;mask<64;mask++)for(const pair of [false,true]){
    const chosen=available.filter((_,i)=>mask&(1<<i)), seen=new Set();
    for(let n=0;n<6;n++){
        const keys=logRound(chosen,pair,n);
        assert.equal(keys.length,new Set(keys).size);
        assert(keys.length+Number(keys.includes('boostCtl'))<=3);
        keys.forEach(k=>seen.add(k));
    }
    assert.deepEqual(seen,new Set(pair?chosen.concat('boostCtl'):chosen));
}
assert.equal(P.diagnosticId('throttle','Accelerator pedal'),'pedal');
assert.equal(P.diagnosticId('throttle','Engine pedal'),'pedal');
assert.equal(P.diagnosticId('throttle','Engine unit'),null);
assert.equal(P.diagnosticId('egs','EGS oil sensor'),'egs');
assert.equal(P.diagnosticId('gearbox','Vehicle signal'),null);
assert.equal(new Set(ids).size,21);
assert.equal(P.candidates(['MHD']).length,16);
assert.equal(P.candidates(['BM3']).length,11);
assert.deepEqual(P.candidates(['BM3','MHD','MHD','BM3']).map(r=>r.id),ids.filter(k=>!['boostActual','platePct'].includes(k)));
const extensions=['MHD+','PI+','ReFlex legacy','ReFlex+','REV2'];
assert.deepEqual(P.candidates(extensions),[]);
assert.equal(new Set(P.rows.map(r=>r.column)).size,P.rows.length);
const sample=(r,v,source)=>{
    const pressure=load('hz_pressure').describe(r.key,{did:r.key==='boostActual'?'580B':'4AB0'},0,true);
    return {[r.key]:v,freshness:{[r.key]:{status:'VALID',pressure,
        source:source || (pressure?pressure.source:Array.isArray(r.source)?r.source[0]:r.source),ageMs:0}}};
};
// Source selection uses the existing reader result, never identity hints.
for(const tune of ['off','MHD','BM3'])for(const config of [
    {family:'S58',tune:'MHD',sensor:'BM3',flex:true},
    {family:'B58',tune:'BM3',controller:'ReFlex',sharedCAN:false},
    {family:'B58',tune:'BM3',controller:'REV2',sharedCAN:true},
    {family:'S58',tune:'MHD+',controller:'ReFlex+',pi:true}
]){
    const c=P.create(), identity={present:true,...config,tune};
    const d=sample(P.byId.get('rpm'),900);
    for(const key of ['ethanol','ethanolMain','ethanolCAN','ethanolActive','piDuty','auxPressure','rev2Ethanol','reflexEthanol']){
        d[key]=35;d.freshness[key]={source:'Engine-reported (DME)',status:'VALID',ageMs:0};
    }
    c.observe(d,identity);
    assert.deepEqual(c.list().map(r=>r.id),['rpm']);
    assert.deepEqual(c.readiness(d,extensions),{observed:0,fresh:0});
    assert.deepEqual(c.readiness(d,['MHD','BM3']),{observed:1,fresh:1});
    d.freshness.rpm.status='STALE';c.observe(d,identity);
    assert.deepEqual(c.readiness(d),{observed:1,fresh:0});
}
const dme=require('../apps/hezified/app.json').config.dme;
for(const [key,id] of [['lambda','lambda'],['timing','timing'],['hpfp','hpfp'],['throttle','platePct']]){
    for(const spec of dme[key]){
        const source=P.decodedSource(key,spec,true);
        const expected=key==='throttle' && (spec.did==='F449'||spec.obd==='49')?'pedal':id;
        assert(source);
        const d=sample(P.byId.get(expected),1,source);
        assert.equal(P.value(expected,d),1);
        if(key==='throttle')assert.equal(P.value(expected==='pedal'?'platePct':'pedal',d),null);
    }
    assert.equal(P.decodedSource(key,{},true),null);
}
assert.equal(P.decodedSource('hpfp',{did:'F459'},false),null);
assert.equal(P.decodedSource('hpfp',{did:'F422'},true),null);
assert.equal(P.decodedSource('throttle',{obd:'11'},true),'Throttle plate sensor');
assert.equal(P.diagnosticId('throttle','Throttle plate sensor'),'platePct');
assert.equal(P.decodedSource('boost2',{did:'F470'},true),null);
    {const key='boost';
    for(const [candidate,label] of [[{did:'F470'},'DME F470 sensor A gauge / site ?'],
        [{did:'F487'},'DME F487 manifold gauge'],[{did:'F40B'},'DME F40B manifold gauge'],
        [{obd:'0B'},'OBD 0B manifold gauge']]){
        assert.equal(P.decodedSource(key,candidate,true),label);
        assert.match(P.decodedSource(key,candidate,false),/baro estimated/);
    }
    assert.equal(P.decodedSource(key,{did:'580B'},true),null);
}
for(const [id,wrong] of [['timing','Cylinder 2 advance'],['timing','Cylinder 1 correction'],
    ['lambda','Bank 2'],['lambda','Commanded mixture'],['hpfp','Rail absolute'],['hpfp','Rail target'],
    ['maf','Modelled airflow'],['boostActual','Pre-throttle RAM']])
    assert.equal(P.value(id,sample(P.byId.get(id),1,wrong)),null);
for(const family of ['B58','S58']){
    const c=P.create(),identity={family,present:true};
    assert.deepEqual(c.list(),[]);
    for(const r of P.rows){
        const d=sample(r,Math.max(0,r.min)), f=d.freshness[r.key];
        c.observe(d,identity);
        assert(c.allows(r.id));
        assert.equal(P.value(r.id,d),d[r.key]);
        assert.notEqual(P.display(r,d,{}).text,'--');
        assert.equal(P.value(r.id,sample(r,r.max+1)),null);
        assert.equal(P.value(r.id,sample(r,d[r.key],'Unknown')),null);
        assert.equal(P.value(r.id,{}),null);
        for(const age of [NaN,-1,TTL[r.key]||120000]){
            f.ageMs=age;c.observe(d,identity);
            assert.equal(P.value(r.id,d),null);assert(c.allows(r.id));
        }
        f.ageMs=1;
        for(const status of ['ESTIMATED','INVALID','STALE','UNAVAILABLE','SIMULATED']){
            f.status=status;c.observe(d,identity);
            assert.equal(P.value(r.id,d),null);assert(c.allows(r.id));
        }
        f.status='UNSUPPORTED';c.observe(d,identity);
        assert(!c.allows(r.id));
        f.status='VALID';c.observe(d,identity);
    }
    // An unsupported result on the shared intake reader withdraws both
    // candidates. Only fresh source-specific evidence brings each one back.
    assert(!c.allows('iat') && c.allows('chargeAir'));
    c.observe(sample(P.byId.get('iat'),21),identity);
    assert(!c.allows('pedal') && c.allows('platePct'));
    c.observe(sample(P.byId.get('pedal'),0),identity);
    assert.deepEqual(c.list().map(r=>r.id),ids);
    for(const key of ['dashAuxTwinpro','studioCVector','proL2Racepro','traceChannel'])
        assert.deepEqual(c.options(key,['rpm','lambda','power','torque','boost','throttle','ethanol','oil','off']),['rpm','lambda','throttle','oil','off']);
    assert.deepEqual(c.options('tempUnit',['c','f']),['c','f']);
    c.observe(sample(P.byId.get('rpm'),1500),{family:'other',present:true});
    assert.equal(c.list().length,0);
    c.observe(sample(P.byId.get('rpm'),1500),null);
    assert.deepEqual(c.list().map(r=>r.id),['rpm']);
    c.reset();assert.equal(c.list().length,0);
}
assert.equal(P.value('pedal',sample(P.byId.get('pedal'),80,'Engine unit')),null);
assert.equal(P.value('iat',sample(P.byId.get('chargeAir'),40)),null);
assert.equal(P.value('chargeAir',sample(P.byId.get('iat'),40)),null);
assert.equal(P.value('boostActual',sample(P.byId.get('boostTarget'),1)),null);
assert.equal(P.value('boostActual',sample(P.byId.get('boostActual'),1,'Engine unit (baro estimated)')),null);
assert.equal(P.value('transOil',sample(P.byId.get('egs'),60)),null);
assert.equal(P.display(P.byId.get('oil'),sample(P.byId.get('oil'),0),{T:v=>v*1.8+32,tU:'°F'}).text,'32.0');
assert.equal(P.display(P.byId.get('speed'),sample(P.byId.get('speed'),100),{V:v=>v/1.609344,vU:'mph'}).text,'62.1');
const units=load('hz_units'), prefs={get:k=>({volumeUnit:'gal',flowUnit:'lbmin'})[k]};
units.bind(prefs);
for(const [id,raw,text,unit] of [['fuelLitres',units.GAL,'1.0','US gal'],['maf',453.59237/60,'1.00','lb/min']]){
    const r=P.byId.get(id);
    assert.deepEqual(P.display(r,sample(r,raw),{}),{text,unit});
    assert.equal(P.display(r,{},{}).text,'--');
}
units.unbind(prefs);
assert.equal(P.display(P.byId.get('boostActual'),sample(P.byId.get('boostActual'),1),{P:v=>v*14.5038,pDec:1,pU:'psi'}).text,'14.5');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-channel-fixture-'));
try{
    process.env.MGU_RENDERER='software';
    const file=path.join(dir,'settings.json');
    const old={logChannels:'rpm,gearbox,ethanol,lambda,g',logMine1:'gear,torque,throttle',
        playLayout:'twinpro',proL2Twinpro:'lambda',traceChannel:'ethanol'};
    fs.writeFileSync(file,JSON.stringify(old));
    const hu=headUnit(stage,{dataDir:dir,production:true});
    const Settings=hu.settings.constructor, settings=new Settings(hu.spec.settings);
    const catalog=P.create(), logger=new Logger({dir,settings,powertrain:catalog,log:{info(){},warn(){}}});
    assert.deepEqual(logger.channels(),[]);
    assert.equal(fs.readFileSync(file,'utf8'),JSON.stringify(old));
    catalog.observe(sample(P.byId.get('rpm'),0));
    const late=sample(P.byId.get('rpm'),1550);
    late.freshness.rpm.ageMs=751;
    assert.equal(P.value('rpm',late),1550);
    assert.equal(logger.measured('rpm',late),null);
    logger.toggle('rpm');
    logger.toggle('ethanol'); // stale callbacks cannot remove held choices
    assert(!logger.channels().includes('ethanol'));
    const restored=new Settings(hu.spec.settings);
    assert.equal(restored.get('logChannels'),'gearbox,ethanol,lambda,g');
    for(const k of ['logMine1','playLayout','proL2Twinpro','traceChannel'])assert.equal(restored.get(k),old[k]);
    for(const r of P.rows)catalog.observe(sample(r,Math.max(0,r.min)));
    assert.deepEqual(logger.channels(),['lambda']);
    logger.loadMine(1);
    assert.deepEqual(logger.channels(),['gear']);
    assert.deepEqual(logger.pending(),['torque','throttle']);
    assert.equal(settings.get('logMine1'),old.logMine1);
    assert.deepEqual(logger.allChannels().map(r=>r[0]).filter(k=>P.byId.has(k)),ids);
    settings.set('logChannels',ids.join(','));
    settings.set('logQuality','on');
    logger.start();
    const rec=logger.rec;
    assert.deepEqual(rec.ch,ids);
    for(const [i,r] of P.rows.entries()){
        const d=sample(r,Math.max(0,r.min));
        logger.feed(d,{num:8},rec.t0+i*100);
    }
    const alt=sample(P.byId.get('boostActual'),1);
    const pressure=load('hz_pressure').describe('boostActual',{did:'F470'},1234,true);
    Object.assign(alt.freshness.boostActual,{pressure,source:pressure.source});
    assert.equal(P.value('boostActual',alt),1);
    assert.equal(logger.measured('boostActual',alt),null,'do not splice providers into one column');
    assert.equal(logger.measured('boostActual',sample(P.byId.get('boostActual'),1)),1);
    catalog.reset();
    logger.feed(sample(P.byId.get('rpm'),850),null,rec.t0+ids.length*100);
    logger.stop();
    const [header,...lines]=fs.readFileSync(rec.file,'utf8').trim().split('\n');
    assert.deepEqual(header.split(',').slice(2,2+ids.length),P.rows.map(r=>r.column));
    for(const [i,line] of lines.entries()){
        const values=line.split(',').slice(2,2+ids.length);
        assert.deepEqual(values,P.rows.map((r,j)=>i===j?Math.max(0,r.min).toFixed(r.digits):''));
    }
    assert.equal(lines.length,ids.length+1);
    settings.set('logChannels','pedal,gearbox');
    const pedal=P.byId.get('pedal');
    const vehicle=sample(pedal,0,'Accelerator pedal'), engine=sample(pedal,15.7,'Engine pedal');
    for(const [first,other] of [[vehicle,engine],[engine,vehicle]]){
        catalog.observe(first);
        logger.start();
        const current=logger.rec;
        assert.deepEqual(current.ch,['pedal']);
        const stale=sample(pedal,other.throttle,other.freshness.throttle.source);
        stale.freshness.throttle.status='STALE';
        const start=Math.max(current.t0,logger.lastRow+100);
        [stale,first,other,first,...Array(8).fill(first)].forEach((d,i)=>logger.feed(d,null,start+i*100));
        logger.stop();
        const csv=fs.readFileSync(current.file,'utf8').trim().split('\n').map(s=>s.split(','));
        assert.equal(csv[0][2],'pedal_pct');
        const expected=first.throttle.toFixed(1);
        assert.deepEqual(csv.slice(1,5).map(row=>row[2]),['',expected,'',expected]);
        assert(csv[3].includes('pedal=UNAVAILABLE'));
        assert.equal(new Settings(hu.spec.settings).get('logChannels'),'pedal,gearbox');
    }
}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Powertrain mixed configurations, source separation, freshness, persisted selections and 21 CSV columns passed.');
