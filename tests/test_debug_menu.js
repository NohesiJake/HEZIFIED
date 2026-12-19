'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const out=process.argv[3]&&path.resolve(process.argv[3]);
const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-support-'));
const load=k=>require(path.join(stage,'source/javascript',k));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let last,errors=0;
const logged=[];
fs.writeFileSync(path.join(dataDir,'settings.json'),'{invalid');
const app=headUnit(stage,{dataDir,fresh:false,isolated:true,
    log:{info(){},debug(){},warn(){},error(message){errors++;logged.push(message);}},image:(_,cv)=>{last=cv;}});
async function test(){
    const before=process.listenerCount('uncaughtException');
    app.ui.id8=false;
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
    await tap('dash.settings');await tap('set.advanced');await tap('set.developer');
    const shots=async name=>{
        if(!out)return;
        await sleep(250);await app.loopFn();await sleep(100);
        fs.mkdirSync(out,{recursive:true});
        fs.writeFileSync(path.join(out,name+'.png'),Buffer.isBuffer(last)?last:last.png());
    };
    await shots('developer-support');
    assert(!has('debug.usb'),'isolated USB control must be disabled');
    assert.equal(state().beforeMenu,'dash');
    d.attachCluster(()=>({connected:true,generation:'ID7',backend:'id7',design:'hez_twinpro',widget:'hez_twinpro',
        requestedTarget:'panel',phase:'shown',hudPhase:'off',mode:'panel',output:'panel',targets:{map:{w:1088,h:480,state:'idle',owner:'free'},panel:{w:1920,h:720,state:'shown',owner:'renderer'},
            hud:{w:800,h:480,state:'idle',owner:'free'}},panelEligible:true,panelAvailable:true,created:3,expected:3,shown:3,
        core:{gear:true,speed:true,rpm:true},targetShown:true,lastFrame:Date.now(),lastOutput:'panel',
        reason:'acknowledged',rejection:'none',layerAcks:3,layerEvents:3,targetAcks:1,targetEvents:4}));
    await tap('debug.health');await shots('quick-report');
    assert(!has('debug.next'),'quick report must fit one screen');
    await tap('debug.back');
    await tap('debug.cluster');await shots('cluster-diagnostics');
    assert.equal(state().clusterDetails.shown,3);
    assert(d.files()['HEZIFIED-Debug-Report.txt'].includes('panel   1920 x 720'));
    await tap('debug.back');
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
    await app.ctx.display.onTab(8);await app.loopFn();
    assert.equal(state().page,'sensors');
    const fail=load('qm_safe').guard('setTimeout',()=>{
        const error=new TypeError('Cannot read property untrusted-probe');
        error.stack='TypeError: '+error.message+'\n    at draw (/untrusted-probe/qm_sensors.js:25:11)';
        throw error;
    });
    fail();
    assert(logged.includes('HEZIFIED timer setTimeout PROPERTY_READ'));
    assert(!logged.some(message=>String(message).includes('untrusted-probe')));
    assert.equal(state().build,'0.5.2-DEV04');
    assert(JSON.stringify(d.files()).includes('0.5.2-DEV04'));
    const event=state().lastError;
    assert.equal(event.operation,'setTimeout');assert.equal(event.page,'sensors');
    assert.equal(event.error.stack[0],'qm_sensors.js:25:11');
    assert.equal(event.error.message,'Undefined property access');
    assert.equal(event.error.code,'PROPERTY_READ');
    assert.equal(event.error.fn,'draw');
    assert(!JSON.stringify(d.files()).includes('untrusted-probe'));
    await app.ctx.display.onTab(0);
    // An unreadable file shows recovery guidance instead of a live dashboard.
    assert(app.settings.readFailure && app.settings.backupSaved);
    assert(!app.ctx.session.active());
    assert.equal(fs.readFileSync(path.join(dataDir,'settings.json'),'utf8'),'{invalid');
    await shots('settings-recovery');
    fs.writeFileSync(path.join(dataDir,'settings.json'),JSON.stringify({hezifiedActive:false,playLayout:'racepro'}));
    app.settings.load();
    assert(!app.settings.readFailure && !app.ctx.session.active());
    const face=load('qm_dash'),actual=face.drawQm;
    face.drawQm=()=>{throw new TypeError('untrusted-probe');};
    try {
        await app.loopFn();
        assert(has('recovery.settings'),'page should offer settings without throwing');
        const attempts=state().frames;
        await app.loopFn();
        assert.equal(state().frames,attempts,'retry cooldown');
    }
    finally {face.drawQm=actual;}
    assert(codes().includes('layoutFailed')&&codes().includes('renderFailed'));
    await app.ctx.display.onTab(8);assert(codes().includes('frameRecovered'));
    await app.ctx.display.onTab(0);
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
