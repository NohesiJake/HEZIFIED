'use strict';
// Repeat entry and shutdown in ONE desktop process. Keep the Settings
// objects alive to catch callbacks that would otherwise disappear on exit.
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert').strict;
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const Module=require('module'),loader=Module._load;
const main=path.join(stage,'source/javascript/app.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-settings-close-'));
let transport=0;
function deny(){transport++;throw new Error('Unexpected desktop transport');}
require('net').Socket.prototype.connect=deny;
require('dgram').createSocket=deny;
for(const api of [require('http'),require('https')])api.get=api.request=deny;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function check(){
    const stores=[],errors=[];
    for(let i=0;i<16;i++){
        // Re-enter the program, retaining its loaded helper modules.
        delete require.cache[main];
        const live=i%4>=2;
        let ready=false;
        const log={info(s){if(s==='initialized')ready=true;},debug(){},warn(){},error(...args){errors.push(args.map(String).join(' '));}};
        const app=headUnit(stage,{live,dataDir:dir,isolated:true,fresh:true,log,image(){},
            sets:{renderer:'software',hezifiedActive:false,dashMotion:'reduced',dashIntro:'off'}});
        const {ctx,settings}=app;
        assert(ctx.session.isolated);
        app.ui.id8=!!(i%2);
        let early=0,late=0;
        const off=settings.onChange(()=>early++);
        try{
            app.start();
            for(let n=0;n<300 && !(live?ready:app.handlers.BTN_PAGE);n++)await delay(10);
            assert(ctx.lifecycle && (live?ready:app.handlers.BTN_PAGE),errors.join('\n')||'startup incomplete '+i);
            settings.memoryOnly=true;
            await app.loopFn();
            // One display observer, one engine observer, ten app observers.
            // The interactive stub also wires up the settings sheet.
            assert.equal(settings.listeners.length,12+Number(live)+1);
            const offLate=settings.onChange(()=>late++);
            const count=early;
            settings.set('playLayout','twinpro','user');
            assert(early>count && late>0);
            app.shutdown();
            app.shutdown();
            await delay(5);
            assert.equal(Module._load,loader);
            assert.equal(settings.listeners.length,2,'remove only owned observers');
            const before=[early,late];
            settings.set('playLayout','apex','user');
            assert.deepEqual([early,late],before.map(v=>v+1),'foreign observers must survive');
            off();off();offLate();
            assert.equal(settings.listeners.length,0);
            assert.equal(ctx.lifecycle.timers(),0);
            assert.equal(ctx.lifecycle.subscriptions(),0);
            assert.equal(app.display.layoutHandlers.length,0);
            assert.equal(app.display.tickHandlers.length,0);
            assert(Object.values(ctx.session.counters).every(n=>n===0));
            stores.push(settings);
        }finally{app.shutdown();}
    }
    for(const store of stores)assert.equal(store.listeners.length,0);
    assert.equal(transport,0);
    assert.deepEqual(errors,[]);
    console.log('16 app lifecycles passed on ID7 and ID8, including interactive settings, unrelated observers, duplicate shutdown and transport isolation');
}
check().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
