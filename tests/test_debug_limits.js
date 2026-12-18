'use strict';
// Offline fixture only. Exercise the packaged software logger on untrusted history.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const debug=require(path.join(path.resolve(process.argv[2]||'dist/hezified'),'source/javascript/hz_debug'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-limits-'));
const root=path.join(dir,'software-debug'),saved=path.join(root,'session-000000001.json');
let now=Date.UTC(2026,11,18);
const start=()=>debug.create({dir,isolated:true,clock:()=>now,spec:{version:'0.3.2',buildRevision:'0.3.2-beta.2'}});
const json=log=>JSON.parse(log.files()['HEZIFIED-Debug-Report.json']);
try{
    const one=start(),fn=()=>{};
    one.view('racepro','dash',1600,520,'software',3,false,[fn,fn]);
    now+=300;
    one.frame(300,true);
    one.frame(301,true);
    const snap=one.info().session;
    assert.equal(snap.ms,300);
    for(const code of ['slowFrame','duplicateCallback'])
        assert.equal(snap.timeline.filter(e=>e.code===code).length,1,code);
    now-=200;
    assert.equal(one.info().session.ms,300,'clock rollback shortened session');
    now+=500;
    const err=new TypeError('UNTRUSTED_FIXTURE');
    err.stack='TypeError\n    at draw (/fixture/hz_pro.js:44:7)';
    one.event('layoutFailed',err);
    assert(one.mark());
    for(let i=0;i<200;i++){now+=10;one.event('page',null,i%2?'support':'dash');}
    one.event('exception',new Error('UNTRUSTED_FIXTURE'));
    one.shutdown();
    const record=JSON.parse(fs.readFileSync(saved,'utf8'));
    assert(fs.statSync(saved).size<=65536);
    assert.equal(record.timeline.length,72);
    assert(!record.timeline.some(e=>e.code==='layoutFailed'));
    assert(record.marked.some(e=>e.code==='layoutFailed'&&e.error.stack[0]==='hz_pro.js:44:7'));
    const bad='UNTRUSTED_FIXTURE';
    const poisoned={code:'exception',at:now,ms:100,level:bad,payload:bad,error:{type:bad,message:bad,stack:[bad,'/'+bad+'/app.js:19:2']}};
    Object.assign(record,{build:bad,platform:bad,layout:bad,page:bad,version:bad,ms:1e15,lastError:poisoned,
        lastAction:{code:'layout',value:bad},extra:bad,timeline:Array(90).fill(poisoned),marked:Array(20).fill(poisoned)});
    fs.writeFileSync(saved,JSON.stringify(record));
    const two=start();
    assert(!JSON.stringify(two.files()).includes(bad),'previous history leaked');
    two.select(1);
    assert.equal(two.checkpoint(true).id,2,'health must ignore support history selection');
    assert.equal(two.checkpoint().id,1,'report must follow support history selection');
    assert(!JSON.stringify(two.files()).includes(bad),'selected history leaked');
    const older=json(two).session;
    assert.equal(older.id,1);
    assert.equal(older.ms,0);
    assert.equal(older.timeline.length,72);
    assert.equal(older.marked.length,16);
    assert.deepStrictEqual(older.lastError.error.stack,['app.js:19:2']);
    assert.equal(older.lastError.level,'ERROR');
    two.select(0);
    two.toggle();two.shutdown();
    const three=start();
    assert.strictEqual(three.info().enabled,false);
    three.event('exception',err);three.frame(400,true);
    assert.strictEqual(three.mark(),false);
    assert.equal(three.info().session.timeline.length,0);
    assert.equal(three.info().session.frames,0);
    three.toggle();
    assert(three.info().enabled && three.exportLocal());
    const keep=[path.join(dir,'settings.json'),path.join(root,'session-other.json'),path.join(root,'reports','readme.txt')];
    for(const p of keep)fs.writeFileSync(p,'sentinel');
    assert(three.clear());
    for(const p of keep)assert.equal(fs.readFileSync(p,'utf8'),'sentinel');
    assert.equal(three.info().count,1);
    assert.equal(json(three).previous,null);
    assert.deepStrictEqual(fs.readdirSync(path.join(root,'reports')),['readme.txt']);
    assert.deepStrictEqual(fs.readdirSync(root).filter(n=>/^session-\d+\.json$/.test(n)),[path.basename(saved)]);
    three.shutdown();
    console.log('Software history limits, persisted redaction, issue pinning, timing, callback detection, opt-out and scoped clearing passed.');
}finally{
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && /^hezified-limits-[\w-]+$/.test(path.basename(dir)))
        fs.rmSync(dir,{recursive:true,force:true});
}
