'use strict';
// Deliberately allowlisted support data. No raw messages, signal values,
// identifiers, file paths, log contents or credentials enter an export.
const fs = require('fs');
const path = require('path');
const LAYOUTS = ['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro','vector','halo'];
const PROFILES = ['custom','daily','performance','track','diagnostics'];
const STATES = ['VALID','ESTIMATED','STALE','INVALID','UNAVAILABLE','UNSUPPORTED'];
const CLUSTER = {
    inactive: 'Inactive', off: 'Off · enable in Cluster settings',
    incompatible: 'Unsupported renderer protocol',
    quarantine: 'Renderer protection active',
    missing: 'Cluster-render client unavailable', connecting: 'Waiting for cluster-render',
    waiting: 'Waiting for display acknowledgement', acknowledged: 'Renderer acknowledged · verify visually',
    menu: 'Waiting · check the cluster widget menu', blocked: 'Output blocked · see Cluster Diagnostics',
    absent: 'Display target unavailable', signals: 'Waiting for speed, RPM or gear',
    failed: 'Output error · see Cluster Diagnostics', id8: 'ID8 uses the cluster widget',
    stopped: 'Stopped', conflict: 'Display generation mismatch'
};
const ERRORS = ['render','settings','display','diagnostics','recording','other'];
function create(spec, dir, clock) {
    clock = clock || Date.now;
    let frames = 0, total = 0, max = 0;
    const recent = [], counts = {};
    let exportResult = 'No support export yet';
    function error(category) {
        const k = ERRORS.includes(category) ? category : 'other';
        counts[k] = (counts[k] || 0) + 1;
        recent.push(k);
        if (recent.length > 12) recent.shift();
    }
    function frame(ms) {
        if (!Number.isFinite(ms) || ms < 0) return;
        frames++; total += ms; max = Math.max(max, ms);
    }
    function snapshot(input) {
        const states = {};
        STATES.forEach(k => { states[k] = 0; });
        Object.keys(input.freshness || {}).forEach(key => {
            const status = input.freshness[key] && input.freshness[key].status;
            if (STATES.includes(status)) states[status]++;
        });
        return {
            format: 1, product: 'HEZIFIED', version: spec.version,
            build: require('./hz_build').label(spec) || 'unavailable',
            layout: LAYOUTS.includes(input.layout) ? input.layout : 'unknown',
            profile: PROFILES.includes(input.profile) ? input.profile : 'unknown',
            session: input.active === false ? 'inactive' : 'vehicle',
            renderer: input.renderer === true ? 'available' : 'inactive-or-unavailable',
            cluster: typeof input.cluster === 'string' && Object.prototype.hasOwnProperty.call(CLUSTER, input.cluster)
                ? input.cluster : 'inactive-or-unavailable',
            dependencies: { inputgate: 'required; installed version unverified', sdk: 'target runtime' },
            freshness: states,
            errors: Object.assign({},counts), recent: recent.slice(),
            performance: { frames, averageMs: frames ? +(total/frames).toFixed(2) : 0, maxMs: +max.toFixed(2) }
        };
    }
    function exportLocal(input) {
        const data = snapshot(input);
        // Constant filename in the application's own data directory.
        const target = path.join(dir,'hezified-beta-feedback.json');
        const temp = target + '.tmp';
        try {
            fs.writeFileSync(temp, JSON.stringify(data,null,2)+'\n', {encoding:'utf8',flag:'w'});
            fs.renameSync(temp,target);
            exportResult = 'Saved local beta feedback JSON';
        } catch (e) { error('settings'); exportResult = 'Local feedback export failed'; }
        return exportResult;
    }
    return {frame,error,snapshot,exportLocal,status:()=>exportResult,clock};
}
// Dedicated software-capable page. Values are the same allowlisted snapshot
// used by the feedback export, so no private log or telemetry enters the UI.
function draw(cv, info, options) {
    const W=options.width, top=options.top, bottom=options.bottom;
    const reports=options.reports;
    if(reports&&reports.draw(cv,0,top,W,bottom-top,options.targetOffset||0))return;
    const ink='#e8f3ff', dim='#9bb5ce', blue='#0088ff', line='#263d52';
    const cells=[
        ['BUILD',info.version+' / '+info.build],
        ['ACTIVE SESSION',info.session==='inactive'?'Inactive':'Active'],
        ['DISPLAY PROFILE',info.layout.toUpperCase()+' / '+info.profile],
        ['CENTER DISPLAY GPU',info.renderer==='available'?'Available':'Inactive / unverified'],
        ['CLUSTER / HUD',CLUSTER[info.cluster] || 'Inactive / unverified'],
        ['DEPENDENCIES','Input gate / SDK · target unverified'],
        ['DATA FRESHNESS','Valid '+info.freshness.VALID+'  |  Estimated '+info.freshness.ESTIMATED+'  |  Stale '+info.freshness.STALE],
        ['UNAVAILABLE / INVALID',info.freshness.UNAVAILABLE+' / '+info.freshness.INVALID],
        ['RECENT ERRORS',info.recent.slice(-3).join(' / ')||'None recorded'],
        ['RENDERING',info.performance.frames+' frames · '+info.performance.averageMs+' ms avg']
    ];
    cv.text('HEZIFIED  /  SUPPORT',32,top+35,24,ink,{font:'bold'});
    cv.text(info.session==='inactive'?'INACTIVE':'VEHICLE SESSION',W-32,top+35,19,blue,{font:'bold',align:'right'});
    const x0=32,gap=12,w=(W-64-gap)/2,h=Math.min(58,Math.floor((bottom-top-105-4*gap)/5));
    cells.forEach((cell,i)=>{
        const x=x0+(i%2)*(w+gap), y=top+50+Math.floor(i/2)*(h+gap);
        cv.roundRect(x,y,w,h,5,'#101f2e');cv.fillRect(x,y,3,h,line);
        cv.text(cell[0],x+14,y+19,13,dim,{font:'bold'});
        let text=String(cell[1]),size=18;
        while(size>12&&cv.textWidth(text,size)>w-30)size--;
        cv.text(text,x+14,y+h-8,size,ink,{font:'bold'});
    });
    const y=bottom-36;
    if(reports){
        const enabled=reports.allowed();
        cv.roundRect(W-684,y-8,306,40,5,enabled?'#0060b8':'#152333');
        cv.text(enabled?'REPORT AN ISSUE':'PARK TO REPORT',W-531,y+18,16,ink,{font:'bold',align:'center'});
        if(enabled&&cv.target)cv.target(W-684+(options.targetOffset||0),y-8,306,40,reports.open,'support.open',7);
    }
    cv.text(options.status||'Save local beta feedback in Settings',32,y+20,14,dim);
    cv.roundRect(W-360,y,328,31,5,'#0b3963');
    cv.text('SAVE LOCAL BETA FEEDBACK',W-196,y+21,14,ink,{font:'bold',align:'center'});
    if(cv.target && options.save)cv.target(W-360+(options.targetOffset||0),y,328,31,options.save,'support.feedback',7);
}

// Software-only event sink. Never copy the kit's general log or UI objects.
// A fatal observation runs ahead of the existing kit exit handler. It never
// replaces the handler or changes startup, safe boot or shutdown policy.
let Debug;
try { Debug=require('./hz_debug'); } catch(e) { /* core screens remain available */ }
function safeAttach(ctx) {
    try {return attach(ctx);}
    catch(e) {
        try {ctx.log.warn('Software debug history unavailable');}catch(ignore){}
        const noop=()=>{};
        return {event:noop,frame:noop,view:noop,shutdown:noop,display:noop,flush:noop};
    }
}
function attach(ctx){
    const ui=ctx.ui || {}, log=ctx.log;
    const active=()=>ctx.session&&typeof ctx.session.active==='function'?ctx.session.active():
        !!(ctx.settings&&typeof ctx.settings.get==='function'&&ctx.settings.get('hezifiedActive')===true);
    // Production sessions expose active() and the desktop fixture adds isolated:true.
    // USB still requires an active session at both presentation and export.
    const isolated=!(ctx.session && typeof ctx.session.active==='function' && !ctx.session.isolated);
    const d=Debug.create({spec:ctx.spec,dir:ctx.dataDir,isolated,
        active,platform:typeof ui.platform==='function'?ui.platform():typeof ui.id8==='boolean'?(ui.id8?'ID8':'ID7'):'unknown'});
    const fatal=e=>d.event('uncaught',e);
    const originalWarn=log.warn,originalError=log.error;
    const fatalHook=process.listenerCount('uncaughtException')>0;
    if(fatalHook)process.prependListener('uncaughtException',fatal);
    log.warn=function(message){
        // Only known runtime event prefixes become fixed categories.
        if(typeof message==='string'){
            if(/^settings (save|history):/.test(message))d.event('settingsSave');
            else if(/^image MAIN_GFX:|^no RHMI component/.test(message))d.event('resource');
            else if(/^display: repaint/.test(message))d.event('rendererError');
            else if(/still pending after \d+ ms|timed out/i.test(message.slice(0,128)))d.event('timeout');
        }
        return originalWarn.apply(this,arguments);
    };
    log.error=function(message,error){
        const timer=Debug.caught(message);
        if(timer){
            d.event('exception',timer.error,timer.operation);
            // Do not forward the flattened raw stack to the general log.
            return originalError.call(this,'HEZIFIED timer '+timer.operation+' '+Debug.sanitize(timer.error).code);
        }
        if(typeof message==='string' && message.indexOf('caught in ')===0)
            return originalError.call(this,'HEZIFIED callback error');
        else if(message==='unhandled')d.event('rejection',error,'unhandled');
        else if(message!=='app start'){
            const op=typeof message==='string'&&/^loop /.test(message)?'loop':
                typeof message==='string'&&/^click /.test(message)?'click':message;
            d.event('exception',error instanceof Error?error:message instanceof Error?message:null,op);
        }
        return originalError.apply(this,arguments);
    };
    const close=d.shutdown;
    d.shutdown=()=>{
        if(fatalHook)process.removeListener('uncaughtException',fatal);
        log.warn=originalWarn;log.error=originalError;
        close();
    };
    d.event('modules');
    if(ctx.settings.readFailure)d.event('settingsCorrupt',null,'settings');
    d.event('settings');
    return d;
}
// Best effort if a required module fails before the kit supplies a context.
// Only use the application's existing data directory, with USB disabled.
function earlyFailure(e,code) {
    try {
        const root=path.resolve(__dirname,'..','..','data');
        if(!fs.lstatSync(root).isDirectory())return;
        const d=Debug.create({spec:require('./kit/app-spec.json'),dir:root,isolated:true,active:()=>false});
        d.event(code,e);d.flush();
    }catch(ignore){ /* no writable app context yet */ }
}
function developer(cv,ui,x,y,w,h,off){
    if(ui.reports&&ui.reports.draw(cv,x,y,w,h,off))return;
    const d=ui.debug, state=ui.state;
    const info=d.info(),s=info.session,now=Date.now(),cw=w-48;
    const white='#eef6ff',dim='#adbed1',blue='#5cb8ff',warn='#ffb64f',red='#ff6980';
    const canEdit=()=>typeof ui.presentationEdit==='function'&&ui.presentationEdit();
    function label(str,l,t,size,color,max) {
        let value=String(str);
        while(size>13&&cv.textWidth(value,size,{font:'bold'})>max)size--;
        if(cv.textWidth(value,size,{font:'bold'})>max){
            while(value.length>1&&cv.textWidth(value+'...',size,{font:'bold'})>max)value=value.slice(0,-1);
            value+='...';
        }
        cv.text(value,x+l,y+t,size,color,{font:'bold',literal:true});
    }
    function button(key,name,l,t,b,action,locked,danger) {
        cv.roundRect(x+l,y+t,b,43,6,locked?'#152333':danger?'#6c2333':'#0a3961');
        label(name,l+13,t+28,16,locked?'#889aaa':white,b-26);
        if(!locked && cv.target)cv.target(x+l+off,y+t,b,43,()=>{
            try {if(key!=='clear')state.clearUntil=0;return action();}
            catch(e){d.event('exception',e);}
        },'debug.'+key,6);
    }
    label('DEVELOPER & SUPPORT',24,37,26,white,cw*.40);
    label('S'+s.id+'  /  '+(info.offset?'HISTORY':'CURRENT')+'  /  '+s.status.toUpperCase(),w*.43,35,17,blue,w*.30);
    if(ui.reports&&!state.debugLines)button('issue','REPORT AN ISSUE',w*.75,7,w*.25-24,
        ui.reports.open,!ui.reports.allowed()||info.busy);
    const foot=h-60;
    if(state.debugLines){
        const quick=state.debugTitle==='QUICK REPORT';
        const row=quick?Math.max(1,Math.min(34,Math.floor((foot-75)/state.debugLines.length))):27;
        const per=Math.max(1,Math.floor((foot-75)/row)), count=Math.max(1,Math.ceil(state.debugLines.length/per));
        const p=Math.min(count-1,Math.max(0,state.debugPage||0));
        const lines=state.debugLines.slice(p*per,(p+1)*per);
        const side=state.debugQr?Math.floor(Math.min(270,cw*.31,foot-84)/45)*45:0;
        const room=cw-(side?side+20:0);
        label(state.debugTitle+'   '+(p+1)+' / '+count+'   CRC32 '+Debug.checksum(lines.join('\n')),24,68,16,blue,cw);
        lines.forEach((line,i)=>label(line,24,69+(i+1)*row,quick?20:17,white,room));
        if(side)require('./hz_report_qr').draw(cv,state.debugQr,x+w-24-side,y+77,side);
        button('back','BACK',24,foot,166,()=>{state.debugLines=null;state.debugQr=null;});
        if(count>1){
            button('previous','PREVIOUS',204,foot,170,()=>{state.debugPage=p-1;},p===0);
            button('next','NEXT',388,foot,170,()=>{state.debugPage=p+1;},p===count-1);
        }else if(quick&&side)label('OFFLINE QR  /  SOFTWARE ONLY',204,foot+28,16,dim,cw-190);
        return;
    }
    function show(title,lines){
        state.debugTitle=title;state.debugPage=0;state.debugLines=[];state.debugQr=null;
        for(const text of lines){
            let rest=text;
            while(rest.length>98){state.debugLines.push(rest.slice(0,98));rest=rest.slice(98);}
            state.debugLines.push(rest);
        }
        if(!state.debugLines.length)state.debugLines.push('No software events recorded');
    }
    const stats=[
        ['BUILD  '+s.version+'  /  '+s.build,'SESSION  '+Math.floor(s.ms/1000)+' s  /  '+s.platform+'  /  '+s.layout.toUpperCase().replace(/PRO$/,' PRO')],
        ['DISPLAY  '+s.width+' × '+s.height+'  /  '+s.renderer+'  /  '+s.display,'CLUSTER  '+s.cluster+'  /  PREVIOUS  '+info.previous],
        ['FRAMES  '+s.frames+'  /  '+(s.frames?(s.total/s.frames).toFixed(1):'--')+' ms avg  /  '+s.max+' ms max',
            'HEAP  '+(s.heap?s.heap+' MiB':'--')+'  /  APP TIMERS  '+s.timers],
        ['WARNINGS  '+s.counts.WARNING+'  /  ERRORS  '+s.counts.ERROR+'  /  CRITICAL  '+s.counts.CRITICAL,
            'LATEST  '+(s.lastError?Debug.line(s.lastError).split('ms ').slice(1).join('ms '):'No software errors')]
    ];
    stats.forEach((row,i)=>row.forEach((v,j)=>label(v,24+j*(cw/2+5),79+i*30,17,
        i===3 && (s.counts.CRITICAL||s.counts.ERROR)?red:j?dim:white,cw/2-10)));
    label(info.note,24,203,17,info.writable?blue:warn,cw*.48);
    const live=canEdit(), lock=!live||info.busy;
    label(live?'Software events only. Newest events first.':(ui.presentationHint && ui.presentationHint())||'Park to manage reports.',24,230,15,live?dim:warn,cw*.48);
    const b=(cw-30)/4, xx=i=>24+(b+10)*i,first=foot-56;
    button('health','QUICK REPORT',xx(2),188,b,()=>{
        if(!canEdit())return;
        const snap=Debug.quick(d.checkpoint());
        show('QUICK REPORT',snap.lines);
        try {state.debugQr=require('./hz_report_qr').encode(snap.text);}
        catch(e){d.event('resource',e,'report');}
    },lock);
    button('cluster','CLUSTER REPORT',xx(3),188,b,()=>{
        if(canEdit())show('CLUSTER REPORT',Debug.shortCluster(d.checkpoint()));
    },lock||!info.enabled);
    button('toggle',info.enabled?'DISABLE DEBUG LOGGING':'ENABLE DEBUG LOGGING',xx(0),first,b,()=>{if(canEdit())d.toggle();},lock);
    button('log','VIEW SOFTWARE LOG',xx(1),first,b,()=>show('SOFTWARE LOG',s.timeline.slice().reverse().map(Debug.line)),lock);
    button('mark','MARK SOFTWARE ISSUE',xx(2),first,b,()=>d.mark(),!info.enabled||info.busy);
    button('report','FULL SOFTWARE REPORT',xx(3),first,b,()=>{
        d.event('generate');show('FULL SOFTWARE REPORT',d.files()[Debug.names[0]].split('\n'));
    },lock);
    button('local','EXPORT DEBUG REPORT',xx(0),foot,b,()=>{if(canEdit())d.exportLocal();},lock);
    button('usb',info.usbAvailable?'EXPORT TO USB':'USB UNAVAILABLE',xx(1),foot,b,()=>{if(canEdit())return d.exportUsb();},lock||!info.usbAvailable);
    button('session','SESSION  '+(info.offset+1)+' / '+info.count+'  ·  NEXT',xx(2),foot,b,()=>d.select((info.offset+1)%info.count),lock||info.count<2);
    const armed=state.clearUntil>now;
    button('clear',armed?'CONFIRM CLEAR IN 5 S':'CLEAR DEBUG HISTORY',xx(3),foot,b,()=>{
        if(!canEdit())return;
        if(armed&&state.clearUntil>Date.now()){state.clearUntil=0;d.clear();}
        else state.clearUntil=Date.now()+5000;
    },lock,true);
}
module.exports={create,draw,attach:safeAttach,earlyFailure,developer};
