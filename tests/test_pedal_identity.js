'use strict';
// Synthetic providers only. The USB status, mount and every CSV are under tmp.
const assert=require('assert').strict, fs=require('fs'), os=require('os'), path=require('path');
const stage=path.resolve(process.argv[2] || 'dist/hezified');
const load=n=>require(path.join(stage,'source/javascript',n));
const Powertrain=load('hz_powertrain'), {Logger}=load('qm_logger'), {PullCoach}=load('qm_pull');
const {sportGuard}=load('hz_activity'), {driverPedal}=load('qm_coverage');
const {history}=load('hz_instruments'), {readLog}=load('hz_reports');
const vehicle='Accelerator pedal', engine='Engine pedal', plate='Throttle plate sensor';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-input-'));
const log={info(){},warn(){}}, start=Date.now();
function sample(source,throttle=100,ageMs=0,status='VALID'){
    return {rpm:4600,speed:60,throttle,freshness:{
        rpm:{source:'Vehicle signal',status:'VALID',ageMs:0},
        throttle:{source,status,ageMs}
    }};
}
function fixture(quality='on',auto=false) {
    const cfg={logChannels:'pedal,platePct',logQuality:quality,logAuto:auto};
    const dir=fs.mkdtempSync(path.join(temp,'case-'));
    const catalog=Powertrain.create();
    for(const source of [vehicle,engine,plate])catalog.observe(sample(source));
    const settings={get:k=>cfg[k],set:(k,v)=>{cfg[k]=v;}};
    return {cfg,dir,L:new Logger({dir,log,settings,powertrain:catalog,usbRoot:dir}),P:new PullCoach({dir,log,mono:()=>0})};
}
function behavior(){
    const rejected=[sample(plate),sample('unknown'),sample(vehicle,100,751),
        sample(engine,100,0,'STALE'),sample(vehicle,99,0,'INVALID'),sample(engine,100,-1),
        sample(vehicle,101),sample(engine,NaN),sample(vehicle,null),{throttle:100,rpm:4200}];
    for(const invalid of rejected){
        assert.equal(driverPedal(invalid),null);
        for(const source of [engine,vehicle]){
            const {L,P}=fixture('off',true);
            const send=(d,dt)=>{
                L.feed(d,{num:3},start+dt);
                P.feed(d,3,start+dt);
            };
            const valid=sample(source,100,750);
            send(invalid,0);
            assert(!P.active() && !L.rec);
            send(valid,100);
            assert(P.active() && L.rec.auto);
            send(invalid,200);
            assert(!P.active(), 'any loss ends a pull');
            const ageOnly = invalid.freshness && invalid.freshness.throttle.source===source &&
                invalid.freshness.throttle.ageMs===751;
            assert.equal(!!L.rec, !!ageOnly, 'only same-source age gap preserves the file');
            send(valid,300);
            assert(P.active() && L.rec.auto,'recovery');
            send(sample(source===engine?vehicle:engine),400);
            assert(!P.active() && !L.rec,'provider transition ends the run');
            assert.equal(L.list().length,0);
            assert(!fs.readdirSync(L.dir).length,'discarded records leave no notes');
        }
    }
    const {L,cfg}=fixture('on',true);
    L.feed(sample(engine,80),null,start);
    assert(!L.rec,'cannot assume a calibrated full-travel range');
    L.feed(sample(vehicle),null,start+100);
    for(let i=1;i<=50;i++)L.feed(sample(vehicle,0),null,start+100+100*i);
    assert(L.rec.auto,'valid lift keeps normal tail');
    L.feed(sample(vehicle,0),null,start+5200);
    assert(!L.rec);
    L.feed(sample(vehicle),null,start+5300);
    assert(L.rec.auto);
    cfg.logAuto=false;
    L.feed(sample(plate),null,start+5400);
    assert(!L.rec);
    const guard=sportGuard(), suspect={speed:0,torque:0,powerPct:30};
    for(const d of [sample(engine,0),sample(engine,16),sample(plate,0),sample(vehicle,0,2000),
        sample(vehicle,0,0,'INVALID'),{throttle:0}]){
        for(let i=0;i<5;i++)assert(!guard({...d,...suspect},i*1000));
        assert(!guard.latched(),'unknown travel cannot latch a fault');
        assert(guard({...d,...suspect,speed:40},5000),'normal output recovers');
    }
    const rest={...sample(vehicle,0),...suspect};
    assert(guard(rest,6000) && guard(rest,7000) && guard(rest,8000));
    assert(!guard({...sample(engine,1),...suspect},9000) && !guard.latched());
    for(let i=10;i<13;i++)assert(guard(rest,i*1000));
    assert(!guard(rest,13000) && guard.latched());
    const trace=history();
    const {L:graph}=fixture();
    for(const [i,source] of [vehicle,vehicle,engine,plate,vehicle].entries()){
        const d=sample(source,46);
        const v=trace(d,i*200,'throttle',4,false);
        assert.equal(v.samples.length,i===1?2:1);
        assert(v.range[0].startsWith(['PEDAL','PEDAL','ABS PED','PLATE','PEDAL'][i]));
        graph.feed(d,null,start+200*i);
        assert.equal(graph.hist.filter(r=>r[3]!=null).length,[1,2,1,1,1][i]);
    }
}
async function recording(quality,source){
    const {L,dir,cfg}=fixture(quality);
    const tag=source===engine?'ENGINE_ABSOLUTE':'VEHICLE_NORMALIZED';
    const other=source===engine?vehicle:engine;
    L.start(false);
    const {file,t0}=L.rec;
    const inputs=[sample(plate,98),sample(source,38,751),sample(source,20),sample(other,45),
        sample(source,60,0,'STALE'),sample(plate,10),sample(source,30)];
    for(let i=0;i<12;i++){
        if(i===6)L.mark();
        L.feed(inputs[i]||sample(source,60),null,t0+i*100);
        assert(L.rec && !L.rec.auto);
    }
    L.stop();
    assert.equal(cfg.logChannels,'pedal,platePct');
    assert.equal(cfg.logQuality,quality);
    const text=fs.readFileSync(file,'utf8');
    const [header,...rows]=text.trimEnd().split('\n');
    const extra=quality==='on'?',sample_quality,ethanol_source':'';
    assert.equal(header,'t_iso,t_ms,pedal_pct,throttle_plate_pct,mark'+extra);
    assert.equal(rows.length,12);
    const cells=rows.map(row=>row.split(','));
    for(const row of cells)assert.equal(row.length,header.split(',').length);
    assert.deepEqual(cells.slice(0,7).map(r=>r.slice(2,4)),[
        ['','98.0'],['',''],['20.0',''],['',''],['',''],['','10.0'],['30.0','']]);
    assert.equal(cells[6][4],'M1');
    if(quality==='on'){
        for(const row of cells)assert.equal(row[5].includes('pedalSource='+tag),row[2]!=='');
        assert(!fs.existsSync(file+'.pedal.txt'));
    } else assert.equal(fs.readFileSync(file+'.pedal.txt','utf8'),'pedal_pct='+tag+'\n');
    const csv=readLog(L,path.basename(file));
    assert(csv.startsWith('t_ms,pedal_pct,throttle_plate_pct,pedal_source\n'));
    assert(csv.trim().split('\n').slice(1).every(row=>row.endsWith(','+tag)));
    assert.equal(load('hz_report_data').recording(csv,false),csv);
    const note=file+'.pedal.txt';
    if(quality==='off'){
        fs.unlinkSync(note);
        assert(readLog(L,path.basename(file)).includes('UNKNOWN'));
    }else{
        fs.writeFileSync(file,text.replace('pedalSource='+tag,'pedalSource='+(source===engine?'VEHICLE_NORMALIZED':'ENGINE_ABSOLUTE')));
        assert(readLog(L,path.basename(file)).includes('UNKNOWN'));
        fs.writeFileSync(file,text);
    }
    fs.writeFileSync(note,'untrusted private path');
    const unknown=readLog(L,path.basename(file));
    assert(unknown.includes('UNKNOWN')&&!unknown.includes('untrusted'));
    if(quality==='off')fs.writeFileSync(note,'pedal_pct='+tag+'\n');
    else fs.unlinkSync(note);
    // Exercise the existing opt-in copy with a synthetic temporary mount.
    const mount=path.join(dir,'mount');
    fs.mkdirSync(mount);
    fs.writeFileSync(path.join(dir,'status'),JSON.stringify({mount,rw:true}));
    const out=path.join(mount,'HEZIFIED_logs',path.basename(file));
    await L.exportUsb();
    assert.equal(fs.readFileSync(out,'utf8'),text);
    if(quality==='off')assert.equal(fs.readFileSync(out+'.pedal.txt','utf8'),'pedal_pct='+tag+'\n');
    await L.exportUsb();assert.match(L.usb.note,/already/);
    if(quality==='off'){
        fs.unlinkSync(out+'.pedal.txt');
        fs.writeFileSync(out,'prior log');
        await L.exportUsb();
        assert.match(L.usb.note,/conflict/);
        assert.equal(fs.readFileSync(out,'utf8'),'prior log');
        assert(!fs.existsSync(out+'.pedal.txt'));
        fs.writeFileSync(out+'.pedal.txt','malformed');
        const next='20000101-010101.csv';
        fs.writeFileSync(path.join(L.dir,next),'second log');L.files=null;
        const clear=global.clearInterval;
        let releases=0;
        global.clearInterval=h=>{releases++;clear(h);};
        try{await L.exportUsb();}finally{global.clearInterval=clear;}
        assert.equal(releases,1);assert(!L.usb.busy);
        assert.equal(L.usb.note,'1 copied / 0 already saved / 1 conflicts');
        assert.equal(fs.readFileSync(out+'.pedal.txt','utf8'),'malformed');
        assert.equal(fs.readFileSync(out,'utf8'),'prior log');
        assert.equal(fs.readFileSync(path.join(path.dirname(out),next),'utf8'),'second log');
    }
}
async function run(){
    behavior();
    for(const source of [vehicle,engine])for(const q of ['on','off'])await recording(q,source);
    const {L}=fixture('off');
    L.start(false);
    const {file,t0}=L.rec;
    fs.writeFileSync(file+'.pedal.txt','unrelated');
    for(let i=0;i<12;i++)L.feed(sample(vehicle),null,t0+i*100);
    L.stop();
    assert.match(L.usb.note,/left blank/);
    assert(fs.readFileSync(file,'utf8').trimEnd().split('\n').slice(1).every(r=>!r.split(',')[2]));
    assert.equal(fs.readFileSync(file+'.pedal.txt','utf8'),'unrelated');
    console.log('Pedal and plate transitions, pull and automatic capture, sport guard, CSV identity, local export and history passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
