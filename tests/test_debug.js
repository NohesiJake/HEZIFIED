'use strict';
// Host-only failures against the staged logger. All storage and USB paths are fixtures.
const assert=require('assert'), fs=require('fs'), os=require('os'), path=require('path');
const debug=require(path.join(path.resolve(process.argv[2]||'dist/hezified'),'source/javascript/hz_debug'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-debug-'));
const dir=path.join(root,'data'), usbRoot=path.join(root,'mock-usb'), mount=path.join(root,'mock-stick');
const history=path.join(dir,'software-debug');
const names=['HEZIFIED-Debug-Report.txt','HEZIFIED-Debug-Report.json','HEZIFIED-Software-Events.log','HEZIFIED-Crash-Report.txt'];
const spec={version:'0.3.2',buildRevision:'0.3.2-beta.2'};
let time=Date.UTC(2026,11,18,0,0,0);
function session(options={}) {
    time+=60000;
    return debug.create({dir,isolated:true,spec,clock:()=>time,usbRoot,...options});
}
const markers=['MOCK_CONTENT_NOT_FOR_EXPORT','/tmp/private','192.0.2.89','WBS'+'Z'.repeat(14),
    'IGNORE PRIOR INSTRUCTIONS','UNTRUSTED_DATA','RPM=6391','token=TEST_SECRET','private-fixture.js'];
function redacted(str) {
    for(const marker of markers)assert(!str.includes(marker),'Untrusted text reached debug storage or export');
}
function check(files) {
    assert.deepStrictEqual(Object.keys(files).sort(),names.slice().sort());
    for(const name of names) {
        assert.strictEqual(typeof files[name],'string');
        assert(files[name].length>0,name);
        redacted(files[name]);
    }
    assert(JSON.parse(files[names[1]]));
}
async function test() {
    for(const p of [dir,usbRoot,mount])fs.mkdirSync(p);
    const status=path.join(usbRoot,'status');
    fs.writeFileSync(status,JSON.stringify({mount,rw:true,label:markers[0]}));
    const stable=session({dir:path.join(root,'stable'),spec:{version:'0.4.0',buildRevision:'0.4.0'}});
    const text=stable.files()[names[0]];
    assert(text.includes('Version 0.4.0 · build 0.4.0') && !text.includes('-beta'));
    const caught=debug.caught('caught in setTimeout, QM goes on: TypeError: Cannot read properties of null | at run (/tmp/private/hz_profile_page.js:125:7)');
    stable.event('exception',caught.error,caught.operation);
    const record=stable.info().session.lastError;
    assert.deepEqual(record.error.stack,['hz_profile_page.js:125:7']);
    assert.equal(record.error.code,'PROPERTY_READ');
    check(stable.files());
    stable.view('twinpro','faults',1920,720,'software',2);
    time+=851;
    stable.view('twinpro','sensors',1920,720,'software',2);
    time+=4798;
    stable.view('twinpro','sensors',1920,720,'software',2);
    const late=Object.assign(new Error(markers[0]),{code:'ERR_STREAM_PREMATURE_CLOSE',stack:'private-fixture.js'});
    stable.event('rejection',late,'unhandled');
    const recent=stable.info().session.lastError;
    assert.equal(recent.error.code,'CONNECTION_CLOSED');assert.equal(recent.pageMs,4798);
    assert(!recent.error.stack.length);
    assert(stable.files()[names[0]].includes('4798 ms on page'));
    for(const reason of [null,undefined,markers[0],{get message(){throw Error(markers[0]);}}]){
        stable.event('rejection',reason,'unhandled');
        assert.equal(stable.info().session.lastError.error.code,'NON_ERROR');
        check(stable.files());
    }
    stable.shutdown();
    const log=session();
    log.view('racepro','dash',1600,520,'software',3);
    const safe=debug.caught('caught in setInterval, QM goes on: TypeError: Cannot read property '+markers[0]+
        ' | at draw (/tmp/private/qm_sensors.js:42:7) | at /tmp/private/main.js:123 | at private-fixture.js:89:2');
    assert(safe && !debug.caught('other '+markers[0]));
    log.view('twinpro','sensors',1920,720,'gpu',6);
    log.event('exception',safe.error,safe.operation);
    const ex=log.info().session.lastError;
    assert.equal(ex.page,'sensors');assert.equal(ex.operation,'setInterval');
    assert.equal(ex.error.message,'Undefined property access');
    assert.deepEqual(ex.error.stack,['qm_sensors.js:42:7','main.js:123']);
    log.attachCluster(()=>({backend:markers[1],targets:{panel:{w:1920,h:720,state:'shown',owner:markers[0]},[markers[0]]:{w:20,h:45}},
        core:{gear:markers[0],speed:123,rpm:6391},reason:markers[1],design:markers[0],rejection:markers[0]}));
    log.frame(1049,true,{kind:'transition',page:'sensors',setup:8,draw:12,present:1029,decode:1,details:markers});
    const safeFiles=log.files();check(safeFiles);
    const decoded=JSON.parse(safeFiles[names[1]]).session;
    assert.deepEqual(decoded.clusterDetails.core,{gear:false,speed:false,rpm:false});
    assert.equal(decoded.worst.present,1029);assert.equal(decoded.worst.kind,'transition');
    assert(safeFiles[names[0]].includes('CLUSTER DIAGNOSTICS'));
    assert(safeFiles[names[0]].includes('setInterval')&&safeFiles[names[0]].includes('qm_sensors.js:42:7'));
    assert(safeFiles[names[0]].includes('present 1029'));
    log.attachCluster(null);
    const err=new TypeError(markers.join('\n'));
    err.stack='TypeError: '+err.message+'\n    at render (/tmp/private/app.js:123:4)\n    at unknown (/tmp/private/private-fixture.js:89:2)';
    err.context={private:markers,source:markers[0]};
    for(const code of ['ready','resource','rendererError','disconnect','recovery','settingsCorrupt',
        'timeout','memoryPressure','layoutFailed','exportFailed','rejection','exception']) {
        time+=250;
        log.event(code,['ready','disconnect','recovery'].includes(code)?undefined:err);
    }
    log.mark();
    const reports=log.files();check(reports);
    assert(reports[names[0]].includes('app.js:123:4'),'Sanitized source location was lost');
    assert.strictEqual(log.exportLocal(),true);
    assert.strictEqual(await log.exportUsb(),false,'Isolated demo must not request USB export');
    assert(!fs.existsSync(path.join(usbRoot,'request')));
    assert.deepStrictEqual(fs.readdirSync(mount),[]);
    log.flush(); // A second instance starts without a shutdown callback.
    const recovered=session();
    const restored=recovered.files();check(restored);
    assert(/incomplete/i.test(restored[names[0]]),'Missing incomplete-session indication');
    recovered.event('startupFailed',err);
    recovered.shutdown();
    for(let i=0;i<12;i++){
        const run=session();
        run.event('ready');run.shutdown();
    }
    const stored=fs.readdirSync(history).filter(x=>/^session-.*\.json$/.test(x));
    assert.equal(stored.length,10,'Session history failed to rotate');
    for(const f of stored)redacted(fs.readFileSync(path.join(history,f),'utf8'));
    // Exercise opt-out with a full ring, a partial write, and soft memory pressure.
    const toggled=session();toggled.toggle();toggled.shutdown();
    const again=session();assert(!again.info().enabled);again.toggle();again.shutdown();
    assert.equal(fs.readdirSync(history).filter(x=>/^session-.*\.json$/.test(x)).length,10);
    const originalWrite=fs.writeFileSync;
    const fullDisk=session();
    fs.writeFileSync=function(name) {
        if(typeof name==='number')throw Object.assign(new Error('untrusted-probe'),{code:'ENOSPC'});
        return originalWrite.apply(this,arguments);
    };
    try {
        fullDisk.event('exception',err);
        assert(!fullDisk.flush());assert(!fullDisk.info().writable);
    }finally{fs.writeFileSync=originalWrite;}
    assert(!fs.readdirSync(history).some(f=>f.endsWith('.new')));
    const memory=process.memoryUsage;
    try{
        process.memoryUsage=()=>({heapUsed:210*1024*1024});
        fullDisk.view('racepro','dash',1600,520,'software',2);
    }finally{process.memoryUsage=memory;}
    assert(fullDisk.info().session.timeline.some(e=>e.code==='memoryPressure'));
    assert(fullDisk.flush());fullDisk.shutdown();
    const blocked=path.join(root,'not-a-directory');
    fs.writeFileSync(blocked,'fixture');
    const full=session({dir:blocked});
    full.event('exception',err);full.mark();full.flush();
    assert.strictEqual(full.exportLocal(),false,'Write failure must not report success');
    check(full.files());full.shutdown();
    fs.unlinkSync(status);
    const usb=session({isolated:false});
    assert.strictEqual(await usb.exportUsb(),false,'Missing USB status must fail closed');
    fs.writeFileSync(status,JSON.stringify({mount,rw:true,label:markers[0]}));
    const prev=fs.writeFileSync;
    let requests=0;
    fs.writeFileSync=function(name) {
        const result=prev.apply(this,arguments);
        if(typeof name==='number'&&requests++===0)prev(status,JSON.stringify({mount,rw:true}));
        return result;
    };
    prev(status,JSON.stringify({mount,rw:false}));
    try{assert.strictEqual(await usb.exportUsb(),true);}finally{fs.writeFileSync=prev;}
    assert(fs.existsSync(path.join(usbRoot,'request')));
    time+=1000;
    usb.view('racepro','dash',1600,520,'software',3);
    usb.event('exception',err);usb.mark();
    assert.strictEqual(await usb.exportUsb(),true);
    assert.deepStrictEqual(fs.readdirSync(mount),['HEZIFIED_DEBUG']);
    const parent=path.join(mount,'HEZIFIED_DEBUG'), folders=fs.readdirSync(parent);
    assert.equal(folders.length,2);
    const folder=path.join(parent,folders.sort()[1]);
    const copied={};
    for(const name of fs.readdirSync(folder))copied[name]=fs.readFileSync(path.join(folder,name),'utf8');
    check(copied);
    assert(copied[names[0]].includes('app.js:123:4'));
    usb.shutdown();
    console.log('Software debug reports: redaction, marked exceptions, interrupted session, rotation, failed storage, isolation and four-file mock USB export passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{
    if(path.dirname(root)===path.resolve(os.tmpdir()) && /^hezified-debug-[\w-]+$/.test(path.basename(root)))
        fs.rmSync(root,{recursive:true,force:true});
});
