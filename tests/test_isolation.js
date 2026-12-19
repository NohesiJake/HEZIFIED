'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const os = require('os'), net = require('net'), https = require('https'), Module = require('module');
const {headUnit} = require('../kit/tools/hu-stub');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const root = fs.mkdtempSync(path.join(os.tmpdir(),'hezified-isolation-'));
const Sessions = require(path.join(stage,'source/javascript/kit/hezified_session'));
const active = Object.assign({}, Sessions.INACTIVE, {
    hezifiedActive:true, demo:'off', arm:'on', tuner:'mhd', wheelHold:'on', driveLink:'on',
    ambientBoost:true, ambientShift:true, cabinMode:'solid', cabinShift:true, cabinXmas:true,
    clusterWidget:'on', clusterTheme7:'hez_phantom', clusterGuide:'on', hud:'on',
    popups:true, popupStart:true, pullPopup:true, boostFx:true, obdStopOthers:'on',
    statsShare:'on', logAuto:true, lightsEnable:true, stopAll:true
});
function settings(values) {
    return {get:k=>values[k], set:(k,v)=>{values[k]=v;}};
}
const raw = Object.assign({},active,{vehicleSession:'vehicle'});
const st = settings(raw);
const vehicle = Sessions.choose(st,false);
assert(!vehicle.isolated);
Object.keys(Sessions.INACTIVE).forEach(k=>assert.strictEqual(st.get(k),Sessions.INACTIVE[k],k));
assert.equal(raw.arm,'on');
st.set('arm','on','app');assert.equal(st.get('arm'),'off');
st.set('arm','on','user');assert.equal(st.get('arm'),'on');
st.set('clusterWidget','on','user');
st.set('stopAll',true,'user');
st.memoryOnly=true;
assert.equal(st.get('clusterWidget'),'off');
assert(!vehicle.active());
assert.strictEqual(st.get('stopAll'),true);
st.memoryOnly=false;
assert(vehicle.active());
assert.equal(st.get('arm'),'off');
assert.equal(st.get('clusterWidget'),'off');
st.set('arm','on','user');assert.equal(st.get('arm'),'on');
st.set('hezifiedActive',false,'user');
assert(!vehicle.active()); assert.equal(st.get('arm'),'off');
st.set('arm','on','user');st.set('hezifiedActive',true,'user');
assert(vehicle.active()); assert.equal(st.get('arm'),'off');
st.set('statsShare','on','user');assert.equal(st.get('statsShare'),'off');
for (const name of ['demo.js','qm_checkin.js','kit/sim.js']) assert(!fs.existsSync(path.join(stage,'source/javascript',name)));

let forbidden = 0, frames = 0, latest = null;
const fail = () => { forbidden++; throw new Error('Unexpected real transport'); };
const originalConnect = net.Socket.prototype.connect, originalRequest = https.request, originalGet = https.get;
const originalLoad=Module._load;
net.Socket.prototype.connect=fail; https.request=fail; https.get=fail;
Module._load=function(name){
    if(name==='someip' || name==='oap-sdk')return fail();
    return originalLoad.apply(this,arguments);
};
const errors=[];
const app = headUnit(stage,{dataDir:root,fresh:true,live:true,isolated:true,
    sets:Object.assign({},active,{vehicleSession:'isolated',renderer:'auto',flexBlend:true}),
    image:(_name,cv)=>{frames++;latest=cv;},log:{info(){},warn(){},error(...args){errors.push(args.map(x=>x && x.stack || String(x)).join(' '));},debug(){}}});
(async()=>{
    try {
        app.start();
        for(let i=0;i<80 && (!app.ctx.lifecycle || typeof app.display.onTab!=="function");i++)await new Promise(r=>setTimeout(r,25));
        assert(app.ctx.lifecycle && typeof app.display.onTab==='function','app did not start: '+errors.join(';'));
        assert(app.ctx.session.isolated);
        assert(app.display.isolated && !app.display.gpu,'shared renderer opened');
        assert.strictEqual(app.ctx.panic.local,true);
        for(let n=0;n<3;n++){
            for(let page=0;page<11;page++)await app.ctx.display.onTab(page);
            await app.loopFn();
        }
        for (const layout of ['racepro','twinpro']){
            app.settings.set('playLayout',layout,'user');
            await app.ctx.display.onTab(0);
            await app.loopFn();
            assert.strictEqual(app.settings.get('playLayout'),layout);
        }
        // Exercise the persisted high-risk settings and explicit mode change.
        for(const [k,v] of Object.entries(active))app.settings.set(k,v,'user');
        app.settings.set('vehicleSession','vehicle','user');
        assert(!app.ctx.session.active() && app.ctx.session.isolated);
        app.settings.set('betaFeedback',true,'user');
        const feedback = JSON.parse(fs.readFileSync(path.join(app.ctx.dataDir,'hezified-beta-feedback.json'),'utf8'));
        assert.equal(feedback.session,'inactive');assert.equal(feedback.product,'HEZIFIED');
        assert.equal(feedback.version,'0.5.2');assert(!feedback.vin && !feedback.telemetry);
        await app.ctx.display.onTab(10);
        await new Promise(r=>setTimeout(r,300));
        if(process.argv[3] && latest){
            const output=path.resolve(process.argv[3]);fs.mkdirSync(output,{recursive:true});
            fs.writeFileSync(path.join(output,'support-page.png'),Buffer.isBuffer(latest)?latest:latest.png());
        }
        const counters=app.ctx.session.counters;
        assert.deepStrictEqual(counters,{watch:0,proxy:0,set:0,call:0},'simulated transport should not be needed');
        assert.equal(forbidden,0);
        assert.equal(app.ctx.lifecycle.subscriptions(),0);
        const timers=app.ctx.lifecycle.timers();
        app.shutdown();
        assert.equal(app.ctx.lifecycle.timers(),0);
        assert.equal(errors.length,0,errors.join(';'));
        console.log('Isolation: zero real transport calls, zero subscriptions, '+frames+' frames, '+timers+' bounded main timers released; feedback and activation gating passed');
    } finally {
        net.Socket.prototype.connect=originalConnect;https.request=originalRequest;https.get=originalGet;
        // A test process owns its temporary data and all remaining emulator timers.
        app.shutdown();
    }
})().then(()=>process.exit(0),error=>{console.error(error.stack);process.exit(1);});
