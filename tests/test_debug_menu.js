'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const out=process.argv[3]&&path.resolve(process.argv[3]);
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-support-'));
const load=k=>require(path.join(stage,'source/javascript',k));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let last,errors=0;
fs.writeFileSync(path.join(dataDir,'settings.json'),'{invalid');
const app=headUnit(stage,{dataDir,fresh:true,isolated:true,sets:{vehicleSession:'isolated',demo:'on',playLayout:'racepro'},
    log:{info(){},debug(){},warn(){},error(){errors++;}},image:(_,cv)=>{last=cv;}});
async function test(){
    const before=process.listenerCount('uncaughtException');
    app.start();
    for(let i=0;i<100&&!app.handlers.BTN_PAGE;i++)await sleep(40);
    assert(app.handlers.BTN_PAGE);
    await app.loopFn();
    const d=app.ctx.debug;
    const state=()=>d.info().session;
    const codes=()=>state().timeline.map(e=>e.code);
    assert(codes().includes('settingsCorrupt'),'corrupt settings event');
    assert(codes().includes('ready')&&codes().includes('firstFrame'));
    const has=k=>app.display.pageTargets.find(t=>t.key===k);
    const tap=async k=>{const t=has(k);assert(t,'Missing button '+k);await t.run();await app.loopFn();};
    await tap('dash.settings');await tap('set.developer');
    const shots=async name=>{
        if(!out)return;
        await sleep(250);await app.loopFn();await sleep(100);
        fs.mkdirSync(out,{recursive:true});
        fs.writeFileSync(path.join(out,name+'.png'),Buffer.isBuffer(last)?last:last.png());
    };
    await shots('developer-support');
    assert(!has('debug.usb'),'isolated USB control must be disabled');
    assert.equal(state().beforeMenu,'dash');
    await tap('debug.mark');
    assert(state().marked.length);
    await tap('debug.log');await tap('debug.back');
    await tap('debug.report');await tap('debug.next');await shots('debug-report');
    await tap('debug.previous');await tap('debug.back');
    await tap('debug.local');
    const reports=path.join(app.ctx.dataDir,'software-debug','reports');
    const session=path.join(reports,fs.readdirSync(reports)[0]);
    assert.equal(fs.readdirSync(session).length,4);
    assert.equal(errors,0);
    await tap('debug.toggle');assert(!d.info().enabled);
    await tap('debug.toggle');assert(d.info().enabled);
    await tap('debug.clear');assert(state().marked.length,'cleared without confirmation');
    await tap('debug.clear');assert(!state().marked.length);
    await app.ctx.display.onTab(0);
    const face=load('qm_dash'),actual=face.drawQm;
    face.drawQm=()=>{throw new TypeError('untrusted-probe');};
    try {await assert.rejects(app.loopFn(),/untrusted-probe/);}
    finally {face.drawQm=actual;}
    assert(codes().includes('layoutFailed')&&codes().includes('renderFailed'));
    await app.loopFn();assert(codes().includes('frameRecovered'));
    app.ctx.log.error('unhandled',new Error('untrusted-probe'));
    assert(codes().includes('rejection'));
    app.ctx.log.warn('settings save: untrusted-probe');
    assert(codes().includes('settingsSave'));
    assert(!JSON.stringify(d.files()).includes('untrusted-probe'));
    const boundary=load('hz_support');
    const mock={spec:app.spec,dataDir,ui:{id8:true},log:{warn(){},error(){}},settings:{},session:{isolated:true}};
    const guard=()=>{};
    // The kit normally owns this handler. Simulate it without raising a process exception.
    process.on('uncaughtException',guard);
    const hook=boundary.attach(mock);
    try {
        const listener=process.listeners('uncaughtException')[0];
        assert.notStrictEqual(listener,guard);
        listener(new TypeError('untrusted-probe'));
        assert.equal(hook.info().session.status,'uncaught');
        assert.equal(hook.info().session.counts.CRITICAL,1);
        assert.equal(hook.info().session.platform,'ID8');
        assert(!JSON.stringify(hook.files()).includes('untrusted-probe'));
    }finally{hook.shutdown();process.removeListener('uncaughtException',guard);}
    app.shutdown();
    assert.equal(process.listenerCount('uncaughtException'),before);
    assert.equal(state().status,'closed');
    assert.equal(app.ctx.lifecycle.timers(),0);
    console.log('Developer menu passed: actual app navigation, mark, paging, local save, USB block, opt-out, confirmation, forced draw failure and recovery.');
}
test().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
