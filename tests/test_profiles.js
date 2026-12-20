'use strict';
// Offline only. Use the real Settings and permission wrapper, never start
// the app or a renderer. All test writes live in a fresh disposable folder.
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
process.env.MGU_RENDERER='software';
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const root=path.join(stage,'source','javascript');
const Profiles=require(path.join(root,'hz_profiles'));
const Session=require(path.join(root,'kit','hezified_session'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-profiles-'));
const names=['settings.json','settings-history.json','hezified-profiles.json','hezified-presentation.json','hezified-before-import.json'];
const [settingsFile,history,bank,backup,prior]=names.map(n=>path.join(dir,n));
const read=f=>fs.readFileSync(f,'utf8'), json=f=>JSON.parse(read(f));
const ok=r=>assert.strictEqual(r.ok,true,r.message);
const fail=r=>assert.strictEqual(r.ok,false,r.message);
let checks=0;
function test() {
    let editing=true;
    const hu=headUnit(stage,{dataDir:dir,production:true});
    const st=hu.settings, Settings=st.constructor;
    const open=s=>Profiles.create(s,dir,()=>editing);
    const p=open(st);
    assert.deepEqual(p.list().map(x=>x.name),['STREET','PERFORMANCE','TRACK','DRAG','CUSTOM 1','CUSTOM 2']);
    assert(p.list().every(x=>!x.saved));
    assert(!fs.existsSync(bank));
    fail(p.apply(0)); fail(p.restoreLast()); fail(p.importLocal());
    for (const bad of [-1,6,NaN,1.5,'2',null,undefined,{},[]]) {
        fail(p.save(bad));fail(p.rename(bad,'NIGHT'));fail(p.reset(bad));fail(p.remove(bad));
    }
    fail(p.resetLayout(undefined)); fail(p.resetLayout('x')); fail(p.resetLayout('__proto__'));
    fail(p.rename(1,'STREET')); fail(p.rename(1,'PRIVATE_TEST')); fail(p.rename(1,'../x'));
    fail(p.duplicate(0,2)); assert(!fs.existsSync(bank));

    const user=(k,v)=>st.set(k,v,'user');
    user('arm','on');user('hud','on');user('tuner','mhd');user('clusterTheme7','hez_twinpro');
    user('clusterWidget','on');user('clusterGuide','off');
    user('redline',6500);user('engine','petrol');user('oilWarn',115);
    st.values.secret='PRIVATE_TEST';st.values.savedVin='TESTONLY012345678';
    user('playLayout','twinpro');user('tempUnit','f');user('speedUnit','mph');user('pressUnit','bar');
    user('dashTheme','auto');user('dashIntro','off');user('dashMotion','reduced');user('startupStyle','minimal');
    user('shiftIntensity','50');user('clusterSize','wide');user('clusterTheme','day');user('hudTemps',false);
    user('dashGaugeApex','ethanol');user('dashAccentApex','ice');
    user('dashGaugeTwinpro','hpfp');user('proL3Twinpro','rpm');user('proR4Twinpro','gear');
    user('proR3Racepro','speed');user('traceChannel','iat');user('traceWindow','12');
    const locked=Object.keys(Session.INACTIVE).map(k=>[k,hu.ctx.session.locked(k),st.get(k),st.values[k]]);
    function grants() {
        checks++;
        for(const [k,b,v,raw] of locked) {
            assert.strictEqual(hu.ctx.session.locked(k),b,k);
            assert.strictEqual(st.get(k),v,k);
            assert.strictEqual(st.values[k],raw,k);
        }
        assert.equal(st.get('redline'),6500);assert.equal(st.get('engine'),'petrol');
        assert.equal(st.get('oilWarn'),115);assert.equal(st.get('secret'),'PRIVATE_TEST');
    }
    const events=[];
    st.onChange(k=>events.push(k));
    st.onChange(()=>{throw new Error('observer failure');});
    ok(p.save(0));ok(p.duplicate(0,1));ok(p.rename(1,'TOURING'));
    fail(p.duplicate(1,1));
    ok(p.reset(0));assert.equal(p.list()[0].layout,'phantom');
    assert.equal(p.list()[1].layout,'twinpro');
    const oldList=p.list();oldList[1].name='OTHER';
    assert.equal(p.list()[1].name,'TOURING');
    ok(p.apply(0)); assert.equal(st.get('dashTheme'),'night');assert.equal(st.get('proL3Twinpro'),'ethanol');
    assert.equal(st.get('hudTemps'),true);
    ok(p.apply(1));
    assert.equal(st.get('dashTheme'),'auto');assert.equal(st.get('proL3Twinpro'),'rpm');
    assert.equal(st.get('hudTemps'),false);assert.equal(st.get('startupStyle'),'minimal');
    grants();

    for(let i=2;i<6;i++)ok(p.save(i));
    ok(p.exportLocal());
    assert(fs.statSync(backup).size<32768);
    const original=read(backup),doc=JSON.parse(original);
    assert.equal(doc.version,5);assert.equal(doc.product,'HEZIFIED');
    assert.equal(doc.profiles.length,6);
    const keys=Object.keys(doc.current);
    for(const k of ['playLayout','speedUnit','shiftIndicator','shiftIntensity','hudTemps','clusterSize','startupStyle','proR4Twinpro',
        'dashGaugeApex','dashAccentApex','traceWindow','proNeedleRacepro','clusterTheme','dashMotion','proL2Twinpro'])assert(keys.includes(k),k);
    const banned=Object.keys(Session.INACTIVE).concat(['engine','redline','oilWarn','iatAlert','coolantAlert','gearboxAlert','hezifiedActive',
        'clusterMode','diagnostics','vin','savedVin','quiet','secret','statsShare','theme','platform','betaFeedback','page','renderer','cabinBright']);
    for(const key of banned)assert(!keys.includes(key),key);
    assert(events.length && events.every(k=>keys.includes(k)));
    assert(!/TESTONLY|PRIVATE_TEST/.test(original+read(bank)));

    // DEV03 allowed lateral/longitudinal G in all eight slots of either Pro face.
    const retired=JSON.parse(original);
    const gauges=st.schema.filter(item=>item.aliases && item.aliases.gLat==='gearbox');
    assert.equal(gauges.length,16);
    for(const [i,item] of gauges.entries()){
        assert(!item.options.some(([v])=>v==='gLat'||v==='gLong'));
        for (const v of ['gLat','gLong']) assert.equal(st._clean({[item.key]:v})[item.key],'gearbox');
        for(const values of [retired.current,...retired.profiles.map(o=>o.values)])values[item.key]=i%2?'gLat':'gLong';
    }
    assert(st.item('flipLong').hidden);
    fs.writeFileSync(backup,JSON.stringify(retired));ok(p.importLocal());
    ok(p.exportLocal());
    const migrated=JSON.parse(read(backup));
    for(const values of [migrated.current,...migrated.profiles.map(o=>o.values)])
        for(const item of gauges)assert.equal(values[item.key],'gearbox');
    fs.writeFileSync(backup,original);ok(p.importLocal());

    // The complete six-slot R02 format must migrate without erasing older customizations.
    const dev01=JSON.parse(original);dev01.version=4;
    for(const values of [dev01.current,...dev01.profiles.map(o=>o.values)])
        for(const k of Object.keys(values))if(/^(studioTone|studioShift|range[A-D])(Halo|Vector)$/.test(k))delete values[k];
    fs.writeFileSync(backup,JSON.stringify(dev01));ok(p.importLocal());
    assert.equal(st.get('rangeAHalo'),'auto');assert.equal(st.get('studioShiftVector'),'inherit');
    const studioBackup=JSON.parse(JSON.stringify(dev01));studioBackup.version=3;
    for(const values of [studioBackup.current,...studioBackup.profiles.map(o=>o.values)]){
        for(const k of ['distanceUnit','shortUnit','volumeUnit','economyUnit','massUnit','flowUnit','mixtureUnit','customUnits'])delete values[k];
        values.tempUnit='c';values.speedUnit='kmh';values.pressUnit='bar';
    }
    fs.writeFileSync(backup,JSON.stringify(studioBackup));
    ok(p.importLocal());assert.equal(st.get('speedUnit'),'kmh');assert.equal(st.get('mixtureUnit'),'afr');
    ok(p.setUnits('flowUnit','lbmin'));ok(p.setUnits('mixtureUnit','lambda'));
    ok(p.save(0));ok(p.setUnits('preset','usa'));assert.equal(st.get('tempUnit'),'f');
    ok(p.apply(0));assert.equal(st.get('tempUnit'),'c');assert.equal(st.get('flowUnit'),'lbmin');
    assert.equal(st.get('mixtureUnit'),'lambda');assert.equal(st.get('pressUnit'),'bar');
    const old=JSON.parse(original);old.version=2;
    for(const values of [old.current,...old.profiles.map(o=>o.values)])
        for(const k of Object.keys(values))if(/(Vector|Halo)$/.test(k)||['distanceUnit','shortUnit','volumeUnit','economyUnit','massUnit','flowUnit','mixtureUnit','customUnits'].includes(k))delete values[k];
    fs.writeFileSync(backup,JSON.stringify(old));
    ok(p.importLocal());assert.equal(st.get('proR4Twinpro'),'gear');
    assert.equal(st.get('dashGaugeVector'),st.item('dashGaugeVector').default);
    assert(p.list().every(x=>x.saved));grants();
    delete old.current.proR4Twinpro;
    fs.writeFileSync(backup,JSON.stringify(old));fail(p.importLocal());
    fs.writeFileSync(backup,original);
    // Targeted resets preserve the active layout and the other layouts.
    ok(p.resetLayout('twinpro'));
    assert.equal(st.get('proR4Twinpro'),'iat');
    assert.equal(st.get('proR3Racepro'),'speed');assert.equal(st.get('playLayout'),'twinpro');
    ok(p.resetLayout('trace'));assert.equal(st.get('traceChannel'),'boostActual');assert.equal(st.get('traceWindow'),'8');
    ok(p.restoreLayout('twinpro'));assert.equal(st.get('proR4Twinpro'),'gear');assert.equal(st.get('traceChannel'),'boostActual');
    assert.equal(json(prior).current.proR4Twinpro,'iat');
    ok(p.remove(1));fail(p.apply(1));
    ok(p.restoreProfile(1));assert.equal(p.list()[1].name,'TOURING');assert(p.list()[1].saved);
    assert.equal(st.get('traceChannel'),'boostActual');
    ok(p.resetDefaults());ok(p.remove(5));grants();
    assert.equal(st.get('playLayout'),'phantom');assert.equal(st.get('proR3Racepro'),'oil');
    ok(p.importLocal());
    assert.equal(st.get('playLayout'),'twinpro');assert.equal(json(settingsFile).traceChannel,'iat');
    assert(p.list()[5].saved);
    const savedUndo=read(prior);
    assert(!/TESTONLY|PRIVATE_TEST/.test(savedUndo));grants();
    const restarted=new Settings(hu.spec.settings);
    const session=Session.choose(restarted),after=open(restarted);
    assert(session.locked('arm') && session.locked('clusterWidget'));
    assert.equal(restarted.get('proR4Twinpro'),'gear');
    assert.equal(after.list()[1].name,'TOURING');assert(after.list()[5].saved);
    ok(after.restoreLast());assert(!after.list()[5].saved);
    assert.equal(restarted.get('playLayout'),'phantom');assert.equal(read(prior),savedUndo);
    assert(session.locked('arm') && session.locked('clusterWidget'));
    ok(p.importLocal());grants();

    // Earlier partial profiles migrate with safe, current defaults.
    const legacy=JSON.parse(original);legacy.version=1;
    for(const slot of legacy.profiles) if(slot.values)
        for(const k in slot.values)if(/(Halo|Vector)$/.test(k)||!(k in old.profiles[0].values))delete slot.values[k];
    legacy.current={playLayout:'apex',tempUnit:'F',dashGaugeApex:'iat'};
    legacy.profiles[3].values={playLayout:'drag',tempUnit:'C'};
    fs.writeFileSync(backup,JSON.stringify(legacy)); ok(p.importLocal());
    assert.equal(st.get('playLayout'),'apex');assert.equal(st.get('tempUnit'),'f');
    assert.equal(st.get('proR4Twinpro'),'iat');
    ok(p.apply(3));assert.equal(st.get('playLayout'),'drag');assert.equal(st.get('tempUnit'),'c');
    ok(p.exportLocal());assert.equal(json(backup).version,5);
    grants();

    const snapshots=()=>[read(settingsFile),read(bank),read(prior),read(history),JSON.stringify(st.values),JSON.stringify(p.list()),events.length];
    const before=snapshots();
    let malformed=0;
    function reject(text) {
        malformed++;
        fs.writeFileSync(backup,text);fail(p.importLocal());
        assert.deepStrictEqual(snapshots(),before);grants();
    }
    for(const text of ['',null,'{}','{','"text"','[]','\0',' '.repeat(32769),'['.repeat(4000)+']'.repeat(4000),
        original.replace('"version":5','"version":5,"version":5'),original.replace('"current":','"__proto__":{},"current":'),
        original.replace('"playLayout"', '"\\u0070layLayout"')]) reject(String(text));
    for(const mutate of [d=>d.version='2',d=>d.version=6,d=>d.product='other',d=>delete d.current.playLayout,
        d=>delete d.current.proR3Racepro,d=>d.current.tempUnit='F',d=>d.current.hudTemps=1,d=>d.current.playLayout=['drag'],
        d=>d.current.dashGaugeTrace='not-a-source',d=>d.current.startupStyle='alert()',d=>d.current.speedUnit=null,
        d=>d.profiles.pop(),d=>d.profiles.push(d.profiles[0]),d=>d.profiles[0].name='TESTONLY012345678',
        d=>d.profiles[0].name=d.profiles[2].name,d=>d.profiles[1].x=true,d=>d.profiles[1].values.constructor=1,
        d=>d.profiles[2].values.clusterDesign='bad',d=>d.profiles[2].values=[],d=>d.extra='test']) {
        const bad=JSON.parse(original);mutate(bad);reject(JSON.stringify(bad));
    }
    for(const key of banned){
        const bad=JSON.parse(original);
        bad.current[key]='on';reject(JSON.stringify(bad));
        delete bad.current[key];bad.profiles[1].values[key]=true;reject(JSON.stringify(bad));
    }

    fs.writeFileSync(backup,original);
    editing=false;
    fail(p.exportLocal());fail(p.importLocal());fail(p.remove(1));fail(p.apply(0));fail(p.restoreLast());
    assert.deepStrictEqual(snapshots(),before);
    editing=true;
    const safe=new Settings(hu.spec.settings,{memoryOnly:true});
    const deferred=open(safe);fail(deferred.save(0));fail(deferred.importLocal());fail(deferred.exportLocal());
    assert.deepStrictEqual(snapshots(),before);
    const realWrite=Settings.writeWhole;
    try {
        for(const target of [prior,bank,settingsFile]){
            const snapshot=snapshots();
            Settings.writeWhole=(f,text)=>{
                if (f===target) throw new Error('out of space');
                realWrite(f,text);
            };
            fail(p.importLocal());
            const now=snapshots();
            if(target!==prior) {
                assert.equal(json(prior).current.playLayout,st.get('playLayout'));
                now[2]=snapshot[2];
            }
            assert.deepStrictEqual(now,snapshot);grants();
        }
    } finally {Settings.writeWhole=realWrite;}
    ok(p.importLocal());grants();
    fs.writeFileSync(bank,'{corrupt');
    const corrupted=open(st);assert(!corrupted.list()[0].saved);fail(corrupted.save(0));
    assert.equal(read(bank),'{corrupt');grants();
    fail(corrupted.importLocal());
    ok(corrupted.restoreLast());
    assert.deepStrictEqual(json(bank).profiles,json(prior).profiles);
    assert.equal(st.get('playLayout'),json(prior).current.playLayout);
    ok(corrupted.importLocal());
    ok(corrupted.rename(1,'DAILY'));
    ok(corrupted.rename(2,'TOURING'));
    const oldSnapshot=read(prior);
    fail(corrupted.restoreProfile(1));
    assert.equal(read(prior),oldSnapshot);
    grants();
    // The first export may predate any import. There is no prior library to
    // recover in that case, but a good local backup can still repair it.
    fs.unlinkSync(prior);fs.writeFileSync(bank,'{bad');
    const first=open(st);
    fail(first.save(0));ok(first.importLocal());
    assert(first.list().every(x=>x.saved));
    assert(json(prior).profiles.every(x=>x.values===null));grants();
    hu.shutdown();
    console.log('Profiles passed with '+keys.length+' presentation keys, '+malformed+' rejected backups, '+checks+' permission checks, migration, restart, rollback and simulated storage failures.');
}
try { test(); }
finally {
    for(const name of names) {
        const file=path.join(dir,name);
        if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
}
