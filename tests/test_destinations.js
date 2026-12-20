'use strict';
// Exercise both header and target dispatch in a desktop-only session.
const assert=require('assert').strict,fs=require('fs'),path=require('path'),os=require('os');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified'),out=process.argv[3];
const platform=process.argv[4]||'ID7';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'hz-nav-'));
let last,attempts=0;
const errors=[];
const deny=()=>{attempts++;throw Error('Unexpected transport');};
require('net').Socket.prototype.connect=deny;
require('dgram').createSocket=deny;
for(const api of [require('http'),require('https')])api.request=api.get=deny;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function test(){
    const app=headUnit(stage,{dataDir:root,fresh:true,isolated:true,sets:{page:'thermal',dashMotion:'reduced',sideNav:false},
        image:(_,cv)=>{last=cv;},log:{info(){},debug(){},warn(){},error(...args){errors.push(args.join(' '));}}});
    app.ui.id8=platform==='ID8';
    const display=app.display;
    const find=key=>display.pageTargets.find(t=>t.key===key);
    const frame=async name=>{
        await app.loopFn();assert.deepEqual(errors,[]);
        if(out&&name){
            await sleep(250);await app.loopFn();
            fs.mkdirSync(out,{recursive:true});
            fs.writeFileSync(path.join(out,platform+'-'+name+'.png'),Buffer.isBuffer(last)?last:last.png());
        }
    };
    const tap=async(key,name)=>{
        const t=find(key);assert(t,key+' in '+display.pageTargets.map(v=>v.key));
        await t.run();await frame(name);
    };
    const controller=async key=>{
        const item=display._ring().find(p=>p.k===key);assert(item,key);
        display._focus(item);
        for(const pb of [0,1,0])display._ccu({frontRotaryEncoderOperation:0,frontRotaryEncoderPushButton:pb,frontRotaryEncoderDeflection:0});
        await frame();
    };
    try{
        app.start();
        for(let i=0;i<100&&!app.handlers.BTN_PAGE;i++)await sleep(40);
        await frame();assert(find('powertrain.open'),'saved start page');
        assert.deepEqual(display.tabRoutes,['Dash','Live','Record','Exhaust','Diagnostics','Settings']);
        // The software stub has no renderer to supply touch rectangles.
        display.tabInfo={tabs:display.tabRoutes,sel:1,badges:[]};
        display.tabs=[{x:800,y:0,w:200,h:40,i:4}];
        for(const phase of [1,3])display._touch(phase,900,20);
        await sleep(30);await frame('diagnostics');
        await tap('nav.7','faults');assert(!find('flt.clear')&&!find('flt.scan'));
        display.tabInfo={tabs:display.tabRoutes,sel:4,badges:[]};
        await controller('tab:4');await controller('tgt:nav.7');
        assert(!find('nav.7')&&!find('flt.clear'));
        display._openTab(4);await frame();await tap('nav.Report');
        await tap('support.bug');assert(find('support.consent'));
        display._openTab(1);await frame('live');assert(!find('support.consent'));
        await tap('nav.Channels','mhd');assert(find('powertrain.family.PI+'));
        await tap('powertrain.platform.BM3','bm3');assert(!find('powertrain.family.PI+'));
        await tap('powertrain.back');assert(find('powertrain.open'));
        display._openTab(2);await frame();await tap('nav.5');
        display._openTab(5);await frame('settings');assert(find('set.advanced'));
        const prefs=app.settings,prior=['playLayout','hud','clusterWidget','logChannels'].map(k=>prefs.get(k));
        await tap('set.slots','editor');await tap('slots.cluster');await tap('slots.temperatures','preset');
        await tap('slots.save');assert.equal(prefs.get('gaugeSlots_cluster'),'v1:oil,coolant,oilPressure,egs');
        await tap('set.slots');await tap('slots.hud');await tap('slots.pick.rpm');await tap('slots.cancel');
        assert(!prefs.get('gaugeSlots_hud'));
        await tap('set.slots');await tap('slots.hud');await tap('slots.pick.rpm');await tap('slots.pos1');
        await tap('slots.pick.boostActual');await tap('slots.move');await tap('slots.pos0');await tap('slots.save');
        assert.equal(prefs.get('gaugeSlots_hud'),'v1:boostActual,rpm');
        await tap('set.slots');await tap('slots.pick.rpm');await tap('slots.pos1');await tap('slots.pick.speed');
        await tap('slots.clear');await tap('slots.next');await tap('slots.pick.pedal');await tap('slots.save','custom');
        assert(find('slots.right'));await tap('slots.right');assert(find('slots.left'));await tap('slots.original');
        assert(!find('slots.left'));
        assert.deepEqual(['playLayout','hud','clusterWidget','logChannels'].map(k=>prefs.get(k)),prior);
        assert.equal(prefs.get('gaugeSlots_cluster'),'v1:oil,coolant,oilPressure,egs');
        assert.equal(prefs.get('gaugeSlots_hud'),'v1:boostActual,rpm');
        const restored=new prefs.constructor(app.spec.settings);
        for(const place of ['cluster','head','hud']){
            const key='gaugeSlots_'+place;
            assert.equal(restored.get(key),prefs.get(key),'persist '+place);
        }
        assert.equal(app.settings.get('page'),'thermal');
        assert.equal(attempts,0);
        console.log(platform+' destinations, controller, touch, settings, paused faults, catalog and consent cancellation passed.');
    }finally{app.shutdown();fs.rmSync(root,{recursive:true,force:true});}
}
test().then(()=>{
    if(!process.argv[4])require('child_process').execFileSync(process.execPath,[__filename,stage,out||'','ID8'],{stdio:'inherit'});
    process.exit(0);
},e=>{console.error(e);process.exit(1);});
