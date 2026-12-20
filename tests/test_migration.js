'use strict';
// Use the staged Settings class through the same offline head-unit harness
// as the application tests. No SDK, app startup, vehicle or renderer calls.
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os');
process.env.MGU_RENDERER='software'; // Never poll for or open a renderer socket.
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=name=>require(path.join(stage,'source/javascript',name));
const Session=load('kit/hezified_session');
const Activity=load('hz_activity');
const {Freshness}=load('qm_freshness');

function testMigration(dir) {
    const file=path.join(dir,'settings.json'),history=path.join(dir,'settings-history.json');
    const legacy={demo:true,vehicleSession:'demo',playLayout:'twinpro',speedUnit:'mph',tempUnit:'F',
        page:'engine',clusterTheme7:'hez_twinpro',clusterWidget:'on',arm:'on',tuner:'mhd',hud:'on',
        statsShare:'on',logAuto:true,hezifiedActive:true};
    const write=values=>fs.writeFileSync(file,JSON.stringify(values));
    const read=()=>JSON.parse(fs.readFileSync(file,'utf8'));
    const clean=obj=>{
        for(const key of ['demo','vehicleSession'])assert(!Object.hasOwn(obj,key),'retired '+key);
    };
    write(legacy);
    fs.writeFileSync(history,JSON.stringify([
        {changes:[{key:'demo'},{key:'hud'}],before:{...legacy,playLayout:'apex'}},
        {changes:[{key:'vehicleSession'}],before:legacy},null,{changes:[{key:'page'}],before:[]}
    ]));
    const hu=headUnit(stage,{dataDir:dir,production:true});
    const {settings:s,ctx,spec}=hu, Settings=s.constructor;
    assert.equal(ctx.dataDir,dir);
    assert.strictEqual(ctx.session,Session.choose(s),'wrapping a second time must preserve the same guard');
    assert(ctx.session.active());
    assert(!fs.existsSync(path.join(dir,'isolated-demo')));
    assert(!s.item('demo') && !s.item('vehicleSession'));
    assert.equal(s.file,file);
    clean(s.values);clean(read());
    assert.equal(read().playLayout,'twinpro');
    assert.equal(read().clusterTheme7,'hez_twinpro','preserve the ID7 preference');
    assert.equal(s.get('speedUnit'),'mph');assert.equal(s.get('tempUnit'),'f');
    assert.equal(s.get('page'),'live');
    for(const [key,value] of Object.entries(Session.INACTIVE))assert.strictEqual(s.get(key),value,key);
    assert.equal(s.display('arm'),s.item('arm').options.find(opt=>opt[0]==='off')[1]);
    assert.equal(s.history().length,1);
    clean(s.history()[0].before);assert.deepEqual(s.history()[0].changes.map(c=>c.key),['hud']);
    s.set('demo',true,'user');s.set('vehicleSession','demo','user');
    clean(read());clean(s.values);
    s.set('arm','on','user');assert.equal(s.get('arm'),'on');
    s.restore(0);assert.equal(s.get('playLayout'),'apex');assert.equal(s.get('arm'),'off');
    clean(read());clean(s.values);
    s.set('hud','on','user');assert.equal(s.get('hud'),'on');
    s._replace(legacy,'import');clean(read());assert.equal(s.get('hud'),'off');
    s.set('hud','on','user');assert.equal(s.get('hud'),'on');
    assert.deepEqual(s._replace({...s.values},'rollback'),[]);
    assert.equal(s.get('hud'),'off','an unchanged replacement must revoke grants');
    s.set('arm','on','user');
    assert.throws(()=>s._replace([],'rollback'),/Settings format/);
    assert.equal(s.get('arm'),'off','failed replacement must revoke grants');
    s.set('hud','on','user');write({...legacy,playLayout:'racepro'});s.load();
    assert.equal(s.get('hud'),'off');assert.equal(s.get('playLayout'),'racepro');clean(read());
    // Loading and restoring a retired selection must keep its original
    // identity. Only a deliberate new pick changes the stored field.
    const policy=load('hz_channel_policy');
    const held={logChannels:'boost,gearbox,tyreP,g',logMine1:'gearbox,torque,ethanol',
        logMine2:'boost,lambda,boostActual',logMine3:',',powerUnit:'kw',showLoad:'on'};
    for(const item of spec.settings.filter(s=>policy.gauge.test(s.key))){
        const old=item.options.find(([v])=>!policy.display(v));
        assert(old,item.key);held[item.key]=old[0];
    }
    assert.equal(Object.keys(held).length,47);
    const verify=current=>{for(const [k,v] of Object.entries(held))assert.equal(current.get(k),v,k);};
    s._replace({...s.values,...held},'import');verify(s);
    const stored={...s.values};
    s.set('traceChannel','lambda','user');
    s._replace(stored,'rollback');verify(s);
    for(const item of spec.settings.filter(s=>policy.gauge.test(s.key))){
        s.set(item.key,item.default,'user');
        assert.equal(s.get(item.key),item.default,item.key);
    }
    s._replace(stored,'rollback');verify(s);verify(new Settings(spec.settings));
    assert.equal(s.get('arm'),'off');
    hu.shutdown();

    // A memory-only start cannot inherit a saved grant or change the file.
    write(legacy);
    const safe=new Settings(spec.settings,{memoryOnly:true}),safeSession=Session.choose(safe);
    assert(!safeSession.active());assert.equal(safe.get('playLayout'),'phantom');
    safe.set('arm','on','user');assert.equal(safe.get('arm'),'off');assert.deepEqual(read(),legacy);
    safe.load();assert(safeSession.active());assert.equal(safe.get('arm'),'off');clean(read());
    assert.equal(safe.get('playLayout'),'twinpro');

    // A normal launch can be active while every guarded feature stays off.
    const cases=[
        [[], 'arm','off'],
        [[['arm','on','user']],'arm','on'],
        [[['arm','on','system']],'arm','off'],
        [[['tuner','mhd','user'],['tuner','off','user']],'tuner','off'],
        [[['statsShare','on','user']],'statsShare','off'],
        [[['arm','on','user'],['hezifiedActive',false,'user']],'arm','off'],
        [[['arm','on','user'],['hezifiedActive',false,'user'],['hezifiedActive',true,'user']],'arm','off'],
        [[['hezifiedActive',false,'user'],['hud','on','user'],['hezifiedActive',true,'user']],'hud','off'],
        [[['hud','on','user'],['tuner','mhd','import']],'hud','on'],
        [[['hud','on','user'],['hud','test','import']],'hud','off'],
        [[['hud','on','user'],['hud','test','system']],'hud','off'],
        [[['hud','on','user'],['hud','test','user']],'hud','test'],
        [[['hezifiedActive',false,'user']],'hezifiedActive',false]
    ];
    for(const [steps,key,want] of cases) {
        write({});
        const store=new Settings(spec.settings), session=Session.choose(store);
        assert(session.active());assert.equal(store.get('arm'),'off');
        for(const [k,v,by] of steps) {
            const item=store.item(k);
            assert(item && (item.type==='bool'?typeof v==='boolean':item.options.some(o=>o[0]===v)),k+' schema');
            store.set(k,v,by);
        }
        assert.strictEqual(store.get(key),want,JSON.stringify(steps));
        if (key==='hud' && want==='on')assert.equal(store.get('tuner'),'off','imports cannot grant tuner');
    }
    write({});
    const faulty=new Settings(spec.settings),raw=faulty.set.bind(faulty);
    faulty.set=(k,v,by)=>{
        if(k==='tuner')return; // rejected by the setting provider
        raw(k,v,by);
        if(k==='hud')throw new Error('Injected setter failure');
    };
    const guarded=Session.choose(faulty);
    assert.throws(()=>faulty.set('hud','on','user'),/Injected setter failure/);
    assert(guarded.locked('hud'));assert.equal(faulty.get('hud'),'off');
    faulty.set('tuner','mhd','user');assert(guarded.locked('tuner'));
    faulty.set('arm','on','user');faulty.resetDefaults();
    assert(guarded.locked('arm'));assert.equal(faulty.get('arm'),'off');

    write({...legacy,hezifiedActive:'true',playLayout:'invalid',tankSize:-99});
    const bad=new Settings(spec.settings);
    assert(bad.invalidSettings);assert(!Session.choose(bad).active());clean(read());
    assert.equal(bad.get('playLayout'),'phantom');assert.equal(bad.get('tankSize'),bad.item('tankSize').default);
    fs.writeFileSync(file,'{bad json');
    const broken=new Settings(spec.settings);
    assert(broken.readFailure);const safeBroken=Session.choose(broken);
    assert(!safeBroken.active(),'unreadable settings must start inactive');
    const backup=file+'.damaged';
    assert.equal(fs.readFileSync(backup,'utf8'),'{bad json');
    const historyBefore=fs.readFileSync(history,'utf8');
    broken.set('hezifiedActive',true,'user');broken.set('hud','on','user');
    broken.resetDefaults();broken.restore(0);
    assert(!safeBroken.active());assert(safeBroken.locked('hud'));
    assert.equal(fs.readFileSync(history,'utf8'),historyBefore);
    assert.equal(fs.readFileSync(file,'utf8'),'{bad json');
    const again=new Settings(spec.settings);
    assert(again.readFailure);assert(again.backupSaved);
    fs.writeFileSync(file,'null');
    const changed=new Settings(spec.settings);
    assert(changed.readFailure);assert(!Session.choose(changed).active());
    assert.equal(fs.readFileSync(backup,'utf8'),'{bad json');
    assert.equal(fs.readFileSync(backup+'.1','utf8'),'null');
    const invalid=Buffer.concat([Buffer.from('{"note":"'),Buffer.from([255]),Buffer.from('"}')]);
    fs.writeFileSync(file,invalid);
    again.load();
    assert(again.readFailure && again.backupSaved);
    assert.deepStrictEqual(fs.readFileSync(backup+'.2'),invalid);
    for(let i=0;i<4;i++){
        const bytes=Buffer.from([255,i,0]);
        fs.writeFileSync(file,bytes);
        again.load();
        const guard=Session.choose(again);
        again.set('hezifiedActive',true,'user');
        assert(again.readFailure && !again.backupSaved && !guard.active() && guard.locked('arm'));
        assert.deepStrictEqual(fs.readFileSync(file),bytes);
        assert(!fs.existsSync(backup+'.3'));
    }
    const originalOpen=fs.openSync;
    let copies=0;
    try {
        fs.openSync=(dest,...args)=>{
            if(dest===backup && args[0]==='wx'){copies++;throw Object.assign(new Error('full'),{code:'ENOSPC'});}
            return originalOpen(dest,...args);
        };
        again.load();
        assert(again.readFailure && !again.backupSaved && copies===1);
    } finally {fs.openSync=originalOpen;}
    assert.deepStrictEqual(fs.readFileSync(backup+'.2'),invalid);
    assert.deepStrictEqual(fs.readFileSync(file),Buffer.from([255,3,0]));
    write({hezifiedActive:true,hud:'on',arm:'on'});
    again.load();
    assert(!again.readFailure && Session.choose(again).active());
    assert.equal(again.get('hud'),'off');assert.equal(again.get('arm'),'off');
    fs.writeFileSync(file,'{bad json');
    assert.equal(broken.get('arm'),'off');assert.equal(fs.readFileSync(file,'utf8'),'{bad json');
    console.log(cases.length+' session cases, production file migration, history, load, replacement, memory-only, failed setters and corrupt settings passed');
}

function testSport() {
    const values={speed:0,throttle:0,torque:0,powerPct:15};
    const idle={...values,freshness:{throttle:{status:'VALID',source:'Accelerator pedal',ageMs:0}}};
    const guard=Activity.sportGuard();
    for(const t of [0,500,1500,2500,2999])assert(guard(idle,t));
    assert(!guard(idle,3000),'15 percent sustained for three seconds must latch the fallback');
    assert(!guard({...idle,powerPct:0},3100),'do not oscillate back within the same session');
    for(const change of [{powerPct:14.99},{speed:1},{speed:-1},{throttle:5},{torque:40},{torque:-40},
        {speed:null},{throttle:null},{torque:null},{powerPct:null},{powerPct:NaN},{speed:Infinity}]) {
        const check=Activity.sportGuard();
        for(let t=0;t<=5000;t+=500)assert(check({...idle,...change},t),JSON.stringify(change));
    }
    for(const cut of [2001,500]) {
        const check=Activity.sportGuard();
        assert(check(idle,0));assert(check(idle,1000));
        assert(check(idle,cut)); // either a gap over one second or a clock reversal
        assert(check(idle,cut+1000));assert(check(idle,cut+2000));assert(!check(idle,cut+3000));
    }
    let now=0;
    const freshness=new Freshness(()=>now), check=Activity.sportGuard();
    for(const [k,v] of Object.entries(values))freshness.update(k,v,k==='throttle'?'Accelerator pedal':'Vehicle signal');
    // Legacy guard API only. A live snapshot no longer collects power.
    const sample=()=>({...freshness.snapshot(values,false),powerPct:values.powerPct});
    for(now=0;now<=5000;now+=500) {
        const d=sample();
        assert(!d.freshness.powerPct);
        if(now>=2000)assert.equal(d.freshness.throttle.status,'STALE');
        assert(check(d,now),'expired samples cannot sustain the three-second window');
    }
    for(now=6000;now<=9000;now+=500) {
        for(const [k,v] of Object.entries(values))freshness.update(k,v,k==='throttle'?'Accelerator pedal':'Vehicle signal');
        assert.strictEqual(check(sample(),now),now<9000);
    }
    console.log('Sport power boundary, sustained samples, stale values, missing data, timing gaps and recovery passed');
}

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-migration-'));
try {testMigration(dir);testSport();}
finally {
    // Only remove this test's files. Leave unexpected output for inspection.
    for(const name of ['settings.json','settings-history.json','settings.json.damaged','settings.json.damaged.1','settings.json.damaged.2']) {
        const file=path.join(dir,name);
        if(fs.existsSync(file))fs.unlinkSync(file);
    }
    if(!fs.readdirSync(dir).length)fs.rmdirSync(dir);
}
