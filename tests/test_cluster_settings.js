'use strict';
// Actual Settings canvas and callbacks, isolated from BMW, the renderer,
// files, telemetry and the active settings store.
const assert=require('assert'),path=require('path'),fs=require('fs');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const output=process.argv[3] && path.resolve(process.argv[3]);
const load=name=>require(path.join(stage,'source/javascript',name));
const {Canvas}=load('kit/canvas');
const settingsPage=load('qm_settings'),spec=require('../apps/hezified/app.json');
let frames=0;
function check(platform,W,H) {
    const prefs={},schema=spec.settings;
    for(const s of schema)prefs[s.key]=s.default;
    Object.assign(prefs,{clusterWidget:'on',clusterTheme7:'hez_twinpro',clusterDesign:'hez_twinpro',hud:'on',advanced:false});
    const target=(w,h,state='idle',owner='free')=>({w,h,state,owner});
    const diag={generation:platform,connected:true,client:true,phase:platform==='ID7'?'signals':'menu',hudPhase:'priority',
        design:prefs.clusterTheme7,widget:prefs.clusterDesign,requestedTarget:platform==='ID7'?'panel':'widget',
        targets:platform==='ID7'?{panel:target(1920,720),map:target(1088,480),hud:target(800,480,'waiting','factory')}:
            {widget:target(2240,896,'parked'),popup:target(2240,896),guide:target(702,213),map:target(874,749),hud:target(353,203,'waiting','factory')},
        mode:platform==='ID7'?'panel':'menu',output:'none',rejection:'none',core:{rpm:true,speed:true,gear:false}};
    let taps={},strings=[],edit=false,retries=0,restores=0,opened='';
    const ui={settings:{schema,get:k=>prefs[k],set:(k,v,by)=>{assert.equal(by,'user');prefs[k]=v;},
        shown:s=>!s.when || Object.keys(s.when).every(k=>[].concat(s.when[k]).includes(prefs[k]))},
        state:{group:'Cluster'},platform:()=>platform,cluster:()=>({text:'Waiting',warn:true}),
        clusterDiagnostics:()=>diag,deviceStatus:()=>platform+' / connected',retryCluster:()=>{retries++;return 'Retrying';},
        restoreCluster:()=>{restores++;return 'Factory requested';},presentationEdit:()=>edit,
        support:()=>({version:spec.version,build:load('hz_build').label(spec),freshness:{},performance:{},recent:[]}),openHealth:k=>{opened=k;},
        running:()=>{throw new Error('Do not scan processes to enumerate settings groups');}};
    const draw=(imageName)=>{
        frames++;taps={};strings=[];
        const cv=new Canvas(W,H),drawText=cv.text;
        cv.clear('#050a12');
        cv.text=function(v,x,y,size,c,opt={}) {
            v=String(v);strings.push(v);
            const width=cv.textWidth(v,size,opt);
            const left=x-(opt.align==='center'?width/2:opt.align==='right'?width:0);
            assert(left>=0 && left+width<=W+1 && y>=0 && y<=H,v+' clipped on '+platform+' '+W+'x'+H);
            return drawText.call(cv,v,x,y,size,c,opt);
        };
        cv.target=(x,y,w,h,run,key)=>{
            assert(x>=0 && y>=0 && x+w<=W+1 && y+h<=H+1,key+' out of bounds');
            taps[key]=run;
        };
        settingsPage.drawSettings(cv,null,{TOP:0,BOTTOM:H},ui,{W,bottom:H});
        if (output && imageName) {
            fs.mkdirSync(output,{recursive:true});
            fs.writeFileSync(path.join(output,imageName+'-'+platform+'-'+W+'.png'),cv.png());
        }
        assert(!strings.some(t=>/demo|simulat|taken by none/i.test(t)));
    };
    const has=s=>strings.some(t=>t.includes(s));
    ui.state.group='Quick settings';
    prefs.hezifiedActive=false;draw();taps['set.advanced']();draw();
    assert.strictEqual(ui.state.localMenu,true);
    assert.strictEqual(prefs.advanced,false);
    prefs.hezifiedActive=true;draw();
    assert.strictEqual(ui.state.localMenu,undefined);
    ui.settings.writeFailure=true;draw();assert(has('Changes not saved'));
    ui.settings.writeFailure=false;draw('shortcuts');
    assert(!taps['set.clusterTheme7'] && taps['set.playLayout']);
    ui.state.group='Cluster';
    const originalSort=Array.prototype.sort;
    prefs.advanced=true;
    draw();const ordered=Object.keys(taps);
    let exercised=false;
    try {
        Array.prototype.sort=function(cmp){
            const card=x=>Array.isArray(x)?x[0]:x;
            if(this.length>10 && cmp && this.every(x=>card(x)&&card(x).kind)){
                exercised=true;
                const copy=this.slice();
                return originalSort.call(this,(a,b)=>cmp(a,b)||copy.indexOf(b)-copy.indexOf(a));
            }
            return originalSort.call(this,cmp);
        };
        draw();assert.deepStrictEqual(Object.keys(taps),ordered);
    } finally {Array.prototype.sort=originalSort;}
    if(platform==='ID8')assert(exercised,'Must exercise a long Cluster list');
    prefs.advanced=false;
    draw('cluster-menu'); assert(taps['set.clusterDetails'] && taps['set.factory']);
    assert(has('enable output again'));
    assert(taps['set.clusterWidget']);assert.equal(!!taps['set.clusterMode'],platform==='ID8');
    assert.equal(!!taps['set.clusterTheme7'],platform==='ID7');
    assert(!taps['set.statsShare']);
    assert(has('TWIN PRO') && !has('hez_twinpro'),'customer sees a design name, never a setting key');
    taps['set.clusterDetails']();draw('cluster-details');
    assert(has('CLUSTER DIAGNOSTICS'));assert(has(platform==='ID8'?'widget menu':'Waiting for valid data'));
    assert(has(platform==='ID7'?'1920 x 720':'2240 x 896'));assert(has('Factory display has priority'));
    taps['set.cluster.help']();draw('widget-help');
    assert(has('0.5.4-DEV06'));assert(has('WHY NO WIDGET?') && has('no owner reported') && has('Visibility unconfirmed'));
    assert(has(platform==='ID7'?'gear':'widget menu'));
    assert(!taps['set.cluster.retry'] && !taps['set.cluster.restore']);
    taps['set.cluster.details']();draw();
    const beforeGuard=Object.assign({},diag);
    Object.assign(diag,{phase:'quarantine',hudPhase:'quarantine',connected:false,targets:{}});
    draw('guard');assert(!taps['set.cluster.retry'] && has('ignition cycle'));
    taps['set.cluster.help']();draw('guard-help');assert(has('Renderer protection active') && has('ignition cycle'));
    taps['set.cluster.details']();
    Object.assign(diag,{phase:'incompatible',hudPhase:'incompatible'});draw();
    assert(!taps['set.cluster.retry'] && has('Unsupported renderer protocol'));
    taps['set.cluster.help']();draw();assert(has('Check the renderer version'));
    taps['set.cluster.details']();Object.assign(diag,beforeGuard);draw();
    taps['set.cluster.retry']();assert.equal(retries,0);edit=true;taps['set.cluster.retry']();assert.equal(retries,1);
    taps['set.cluster.restore']();assert.equal(restores,1);
    taps['set.cluster.back']();draw();assert(taps['set.clusterDetails']);
    taps['set.health']();assert.equal(opened,'system');
    taps['set.clusterWidget']();draw();assert(taps['set.v.1']);
    prefs.clusterWidget='off';prefs.hezifiedActive=false;taps['set.v.1']();
    assert.equal(prefs.clusterWidget,'off','stale callback enabled widget');
    ui.state.group='System'; draw();assert(taps['set.hezifiedActive']);
    taps['set.hezifiedActive']();assert.strictEqual(prefs.hezifiedActive,true);
    taps['set.signal']();assert.equal(opened,'signal');taps['set.help']();assert.equal(opened,'help');
    ui.state.group='Quick settings';draw();assert(has('DEVICE STATUS'));
    ui.state.group='About HEZIFIED';draw('about');assert(has('0.5.4-DEV06'));
    assert.equal(prefs.clusterTheme7,'hez_twinpro','filtering must preserve saved ID7 design');
    let studio=0;
    ui.openStudio=()=>{studio++;};
    ui.state.group='Appearance';ui.state.page=0;draw();
    const oldDesigner=taps['set.studio'];assert(oldDesigner);
    edit=false;ui.presentationHint=()=> 'Waiting for vehicle speed';draw();
    assert(has('Waiting for vehicle speed') && !has('Park to edit'));
    delete ui.presentationHint;edit=true;draw();
    ui.settings.readFailure=true;oldDesigner();draw('unreadable');
    assert.equal(studio,0,'old controls must recheck storage');
    assert(!taps['set.studio']&&has('Saved settings unreadable'));
    ui.state.group='System';draw('locked');
    assert(!taps['set.hezifiedActive']&&has('Saved settings unreadable'));
    ui.state.group='Appearance';ui.settings.readFailure=false;ui.settings.memoryOnly=true;
    oldDesigner();draw();assert(!taps['set.studio']&&has('Temporary settings'));
    ui.settings.memoryOnly=false;edit=false;oldDesigner();draw();
    assert(!taps['set.studio']&&has('Park before editing'));assert.equal(studio,0);
    edit=true;draw();taps['set.studio']();assert.equal(studio,1);

    // Traverse the owner's menu through the canvas targets, including a
    // restart with the saved menu choice and temporary read-only navigation.
    Object.assign(ui,{openUnits:()=>{opened='units';},openProfiles:()=>{opened='profiles';},
        previewDashboard:()=>{opened='preview';},debug:{info:()=>({})}});
    Object.assign(prefs,{clusterWidget:'on',hud:'on',playLayout:'twinpro',hudLogo:false});
    const original=Object.assign({},prefs);
    ui.state={};draw('simple');
    const tap=k=>{assert(taps[k],k+' missing in '+ui.state.group);taps[k]();};
    assert(has('Advanced') && has('STEERING WHEEL') && has('CLUSTER & HUD') && has('LIGHTING') && has('RECORDING') && !taps['set.arm']);
    assert(!taps['set.next'] && !taps['set.developer'] && taps['set.health']);
    tap('set.units');assert.equal(opened,'units');
    tap('set.g.1');draw('simple-appearance');
    assert(!taps['set.presentationReset'] && !taps['set.next']);
    tap('set.profiles');assert.equal(opened,'profiles');
    tap('set.layoutPreview');assert.equal(opened,'preview');
    tap('set.g.8');draw('simple-cluster');
    assert(taps['set.factory'] && taps['set.clusterDetails'] && taps['set.g.9']);
    tap('set.g.9');draw('simple-hud');
    assert(taps['set.hud'] && taps['set.hudShift'] && !taps['set.hudLogo']);
    tap('set.hud');draw();assert(taps['set.v.0']);
    tap('set.advanced');draw('advanced');
    tap('set.g.1');draw('styles');tap('set.g.9');draw();
    assert(!ui.state.pick && has('Simple settings') && taps['set.developer'] && taps['set.hudLogo']);
    assert.deepStrictEqual(prefs,Object.assign({},original,{advanced:true}));
    ui.state={};draw();assert(taps['set.developer'],'saved Advanced mode lost');
    ui.feedbackStatus=()=>'';ui.state={group:'Diagnostics'};
    diag.phase='shown';diag.hudPhase='waiting';
    draw();
    assert(has('CENTER GPU') && has('CLUSTER / HUD') && has('shown / waiting'));
    tap('set.advanced');draw();assert.deepStrictEqual(prefs,original);
    tap('set.g.15');draw('simple-safety');assert(taps['set.stopAll'] && taps['set.hezifiedActive']);
    prefs.hud='off';prefs.clusterWidget='off';
    tap('set.g.8');draw();tap('set.g.9');draw('hud-off');assert(taps['set.hud']&&!taps['set.hudShift']);
    tap('set.g.8');draw('cluster-off');assert(taps['set.factory']&&!taps['set.clusterDesign']);
    tap('set.g.0');draw('widget-off');assert(taps['set.units']&&!taps['set.next']);
    ui.settings.readFailure=true;prefs.hezifiedActive=false;
    const locked=Object.assign({},prefs);
    draw();assert(!taps['set.hezifiedActive']);
    tap('set.advanced');draw();assert(taps['set.developer']);
    tap('set.advanced');draw();assert(!taps['set.developer']);
    assert.deepStrictEqual(prefs,locked,'read-only navigation wrote settings');
}
for(const platform of ['ID7','ID8']) for(const [w,h] of [[1600,600],[1300,450]]) check(platform,w,h);
console.log(frames+' Cluster settings frames passed on ID7/ID8, including hit targets, health links and stale callback checks');
