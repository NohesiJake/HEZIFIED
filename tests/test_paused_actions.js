'use strict';
// Offline production UI. Never invoke a diagnostic link or hardware export.
const path=require('path'),assert=require('assert/strict'),fs=require('fs'),os=require('os');
const {boot}=require('../tools/profile033');
(async()=>{
    const h=await boot(path.resolve(process.argv[2]||'dist/hezified'));
    const a=h.app,keys=()=>a.display.pageTargets.map(t=>t.key);
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-paused-'));
    try {
        let enabled=false,reads=0;
        const L=new (h.load('qm_logger').Logger)({dir,usbRoot:dir,settings:a.settings,log:{info(){},warn(){}},active:()=>enabled});
        L.usbStatus=()=>{reads++;return null;};
        L.start(false);
        assert.equal(!!L.rec,false,'inactive start must not create a header-only recording');
        assert.deepEqual(fs.readdirSync(L.dir),[]);
        await L.exportUsb();assert.equal(reads,0,'do not check USB while inactive');
        enabled=true;
        L.start(false);assert(L.rec);
        enabled=false;L.stop();assert(!L.rec,'stop remains available even when paused');
        enabled=true;
        L.usbStatus=()=>{reads++;return {mount:dir,rw:false};};
        const pending=L.exportUsb();
        assert(L.usb.busy);assert.equal(reads,1);
        enabled=false;await pending;
        assert.equal(L.usb.note,'Export paused');assert(!L.usb.busy);
        assert.equal(reads,1);assert(!fs.existsSync(path.join(dir,'HEZIFIED_logs')));
        assert.equal(a.settings.get('hezifiedActive'),false);
        const text=[],make=a.ctx.canvas.bind(a.ctx);
        a.ctx.canvas=(...args)=>{
            const cv=make(...args),draw=cv.text;
            text.length=0;
            cv.text=function(v,...rest){text.push(String(v));return draw.call(this,v,...rest);};
            return cv;
        };
        await a.display.onTab(1);await a.loopFn();
        assert(!keys().some(k=>/^(flap|cool|map)\./.test(k)));
        assert(keys().includes('ex.tab.lights'));
        await a.display.onTab(5);await a.loopFn();
        assert(!keys().includes('log.rec'));assert(!keys().includes('log.usb'));
        assert(!text.includes('READY') && text.includes('PAUSED'));
        await a.display.onTab(6);await a.loopFn();
        assert(text.includes('ANALYSIS PAUSED') && !text.some(t=>/full throttle|waiting for a pull/i.test(t)));
        await a.display.onTab(8);await a.loopFn();
        assert(text.includes('Not selected') && !text.includes('Available'));
        await a.display.onTab(7);await a.loopFn();
        assert(!keys().includes('flt.scan'));assert(!keys().includes('flt.clear'));
        assert.equal(h.counters().attempts+h.counters().errors,0);
        console.log('Inactive recording, export, scan and clear guarded. Recording stop remains available.');
    }finally{
        h.cleanup();
        if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('hz-paused-'))fs.rmSync(dir,{recursive:true,force:true});
    }
})().then(()=>process.exit(0),err=>{console.error(err);process.exit(1)});
