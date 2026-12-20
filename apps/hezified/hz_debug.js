'use strict';
// Local software events only. No generic message, object, argument, request,
// diagnostic state or log-file ingestion. Every stored session is decoded
// through the same finite schema before it can be shown or exported.
const fs=require('fs'), path=require('path');
const Cluster=require('./hz_cluster_diag');
const layouts=['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro','vector','halo'];
const pages=['dash','exhaust','live','thermal','fuel','logger','tune','faults','sensors','mix','support','settings','developer'];
const stages=['start','modules','settings','renderer','ready'];
const displays=['dashboard','panel','compact','wide','large','panorama','hud'];
const renderers=['software','gpu','unavailable'];
const states=['open','closed','uncaught','disabled','incomplete'];
const names=['HEZIFIED-Debug-Report.txt','HEZIFIED-Debug-Report.json','HEZIFIED-Software-Events.log','HEZIFIED-Crash-Report.txt'];
const filesAllowed=('app main mgu settings display canvas record gauges fonts theme themes engine panic vehicle auto diaglink gpu transport qm_art qm_live_art hz_cluster_diag hz_cluster_page hz_build hz_activity hz_health hz_cost hz_measurements hz_report_qr qm_checkin qm_guard qm_coverage qm_flap_art qm_share qm_secondary_style qm_music controller adapters blend program tune hz_pro hz_studio hz_splits hz_units hz_unit_page hz_designer hz_lighting hz_strata hz_profiles hz_flap hz_profile_page hz_startup hz_appearance hz_debug hz_support hz_timers hz_instruments hz_schedule hezified_layout hezified_session cluster_render_client hud_claim qm_safe qm_hold qm_motion qm_settings qm_cluster qm_dash qm_side qm_live qm_cabin qm_faults qm_exhaust qm_lights qm_logger qm_pull qm_tune qm_sensors qm_ambient qm_strip qm_mstyle qm_mglass qm_fontswap qm_secondary qm_theme7 qm_running qm_wheel qm_save qm_freshness').split(' ').map(s=>s+'.js');
const types=['TypeError','ReferenceError','RangeError','SyntaxError','URIError','Error','EvalError'];
const messages=['Unclassified error','Missing file or directory','Permission denied','Storage full','Read-only storage','Missing module','Operation timed out','Invalid JSON','Invalid argument','Undefined property access','Value is not callable','Stack limit exceeded','Invalid array length',
    'Not defined','Invalid receiver','Index outside bounds','Allocation failed','Invalid buffer length','Resource busy',
    'Stream closed','Invalid setting','Operation cancelled','Missing callback','Invalid property assignment','Interrupted operation','Connection closed','Invalid promise result','Non-error value','Invalid argument value'];
const operations=['setInterval','setTimeout','setImmediate','tab','sheet','sheet draw','touch','scroll','layout',
    'target','tap','auto','hold','widget draw','unhandled','render','cluster','startup','display','callback','loop','click','stop all','settings','map entry state','open entry state','report'];
const functions=('draw drawQm drawSensorPage drawFaultsPage drawTunePage drawLoggerPage drawLivePage drawFuel drawQmPage drawExhaustPage drawThermal render renderFrame update refresh onTab onTap onScroll onTouch onClose read write report frame present setup decode init start stop tick load save readFile emit callback dispose close connect disconnect reconnect request acquire release show display onData onMessage onChange sample data snapshot layout listen notify paint repaint _paintSheet _layoutChanged _changed target schedule poll flush settings developer drawPanel drawHud drawWidget').split(' ');
const errorCodes=('UNCLASSIFIED ENOENT ACCESS_DENIED ENOSPC READ_ONLY MISSING_MODULE TIMEOUT JSON_PARSE INVALID_ARG PROPERTY_READ NOT_CALLABLE STACK_LIMIT ARRAY_LENGTH UNDEFINED RECEIVER OUT_OF_RANGE ALLOCATION BUFFER_LENGTH BUSY STREAM_CLOSED SETTING CANCELLED CALLBACK PROPERTY_WRITE INTERRUPTED CONNECTION_CLOSED PROMISE_RESULT NON_ERROR ARGUMENT_VALUE').split(' ');
function errorCode(err) {
    const i=messages.indexOf(err.message);
    return i>0?errorCodes[i]:err.type==='Error'?'UNCLASSIFIED':err.type;
}
// Describe only the shape of the bounded stack excerpt, never its contents.
const stackKinds=['No stack supplied','No frame lines','Runtime frames in sample','Unrecognized frames','Stack unavailable'];
function stackKind(stack) {
    if(typeof stack!=='string'||!stack)return stackKinds[0];
    const lines=stack.slice(0,8192).split('\n').filter(line=>/^\s*at\s+/.test(line));
    if(!lines.length)return stackKinds[1];
    return lines.every(line=>/^\s*at\s+(?:[\w.<> ]+ \()?(?:node:[a-zA-Z0-9_./-]+:\d+:\d+|native)\)?\s*$/.test(line))?
        stackKinds[2]:stackKinds[3];
}
function errorSite(err) {
    return err.stack.length?err.stack[0]+(err.fn?' / '+err.fn:''):err.excerpt?'Timer excerpt only / no approved frame':pick(err.stackKind,stackKinds,'No approved source frame');
}
const WINDOW=256;
function metrics(raw) {
    const m=raw||{},times={};
    for(const key of pages.concat(['startup','transition','steady'])){
        const t=m.times&&m.times[key];
        if(t)times[key]={n:number(t.n,1e9),total:number(t.total,1e12),max:number(t.max,1e8)};
    }
    return {samples:number(m.samples,WINDOW),median:number(m.median,1e8),p95:number(m.p95,1e8),p99:number(m.p99,1e8),
        dropped:number(m.dropped,1e9),listeners:number(m.listeners,4096),startHeap:number(m.startHeap,32768),
        logMax:number(m.logMax,1e8),reportMax:number(m.reportMax,1e8),times};
}
function elapsed(start){
    const delta=process.hrtime(start);
    return number(delta[0]*1000+delta[1]/1e6,1e8);
}
function performanceLines(r) {
    const m=r.metrics;
    const growth=r.heap&&m.startHeap?(r.heap-m.startHeap)+' MiB':'unknown';
    return ['Last '+m.samples+' frames   median '+m.median+' / p95 '+m.p95+' / p99 '+m.p99+' ms   dropped '+m.dropped,
        'Settings listeners '+m.listeners+'   heap change '+growth,
        'Local log max '+m.logMax+' ms   prior report max '+m.reportMax+' ms'].concat(Object.keys(m.times).map(key=>{
            const t=m.times[key];
            return key+'   '+t.n+' frames   mean '+(t.n?(t.total/t.n).toFixed(1):'-')+' / max '+t.max+' ms';
        }));
}
function timing(x) {
    if(!x)return null;
    return {page:pick(x.page,pages),kind:pick(x.kind,['startup','transition','steady']),
        setup:number(x.setup,1e8),draw:number(x.draw,1e8),decode:number(x.decode,1e8),present:number(x.present,1e8)};
}
function timingLine(t) {
    return t ? t.page+' / '+t.kind+' / setup '+t.setup+' / draw '+t.draw+' (assets '+t.decode+') / present '+t.present+' ms' : 'unknown';
}
const levels={
    DEBUG:['modules','settings','renderer','firstFrame','display','frameRecovered','focusRestored'],
    INFO:['start','ready','paused','resumed','layout','page','mark','generate','export','usb','clear','shutdown','enabled','disabled','connect','connected','recovery','layerRetry','frameRetry','clusterClosed','panelAcquired','panelReleased','widgetAcquired','widgetReleased','hudInit','hudAcquired','hudReleased','hudRestored','gpuReady'],
    WARNING:['incomplete','focusLost','duplicateCallback','invalidSetting','timeout','slowFrame','dimensions','disconnect','memoryPressure','gpuLost','unavailable','storage','historyInvalid'],
    ERROR:['exception','rejection','rendererError','renderFailed','layoutFailed','blank','resource','settingsCorrupt','settingsSave','exportFailed','moduleFailed'],
    CRITICAL:['startupFailed','uncaught']
};
const severity=Object.create(null);
Object.keys(levels).forEach(k=>levels[k].forEach(code=>{severity[code]=k;}));
const validCode=code=>typeof code==='string'&&!!severity[code];
const pick=(s,list,d)=>list.indexOf(s)>=0?s:(d||'unknown');
const number=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max?Math.round(v):0;
const time=v=>number(v,8640000000000000);
const iso=v=>new Date(time(v)).toISOString();
const layoutName=x=>x.toUpperCase().replace(/PRO$/,' PRO');
const title=code=>code.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
const EVENT_LIMIT=72, MAX_BYTES=65536, SESSION=/^session-([0-9]{9})\.json$/;
const location=s=>{
    if (typeof s!=='string')return null;
    const match=/(?:^|[\\/( ])([a-z0-9_]+\.js):([1-9]\d{0,5})(?::([1-9]\d{0,5}))?\)?$/.exec(s.trim());
    return match&&filesAllowed.indexOf(match[1])>=0?match[1]+':'+match[2]+(match[3]?':'+match[3]:''):null;
};
const excerpts=new WeakSet();
// qm_safe flattens the first few frames into a single string. Accept only
// its exact timer prefixes. Never forward arbitrary strings or path components.
function caught(text) {
    if(typeof text!=='string')return null;
    const m=/^caught in (setTimeout|setInterval|setImmediate), QM goes on: (.*)$/.exec(text.slice(0,4096));
    if(!m)return null;
    const body=m[2].split(' | '),head=/^(\w+Error|Error): (.*)$/.exec(body.shift());
    const err=new Error(head?head[2]:'');
    if(head)err.name=pick(head[1],types,'Error');
    err.stack=body.filter(s=>/^at /.test(s)).join('\n');
    excerpts.add(err);
    return {operation:m[1],error:err};
}
function sanitize(err){
    // Some thrown objects have getters, cycles or hostile string coercion.
    const clean={type:'Error',code:errorCodes[0],message:messages[0],stack:[]};
    try{
        if(!(err instanceof Error)){
            clean.message=messages[27];clean.code=errorCode(clean);return clean;
        }
        if(excerpts.has(err))clean.excerpt=true;
        const name=err.name,raw=err.message,key=err.code;
        clean.type=pick(name,types,'Error');
        const message=typeof raw==='string'?raw.slice(0,256):'';
        const codes={ENOENT:1,EACCES:2,EPERM:2,ENOSPC:3,EROFS:4,MODULE_NOT_FOUND:5,ETIMEDOUT:6,ERR_INVALID_ARG_TYPE:8,ERR_OUT_OF_RANGE:15,ERR_BUFFER_OUT_OF_BOUNDS:15,ENOMEM:16,EBUSY:18,ERR_STREAM_DESTROYED:19,ERR_INVALID_CALLBACK:22,ECANCELED:21,ABORT_ERR:21,EINTR:24,ERR_STREAM_PREMATURE_CLOSE:25,ECONNRESET:25,EPIPE:25,ERR_INVALID_RETURN_VALUE:26,ERR_INVALID_ARG_VALUE:28};
        let index=typeof key==='string' && Object.prototype.hasOwnProperty.call(codes,key)?codes[key]:0;
        if(!index) {
            if(name==='SyntaxError' && /JSON|Unexpected token/.test(message))index=7;
            else if(/^Cannot read (property|properties)/.test(message))index=9;
            else if(/is not a function$/.test(message))index=10;
            else if(/^Maximum call stack size exceeded/.test(message))index=11;
            else if(message==='Invalid array length')index=12;
            else if(/ is not defined$/.test(message))index=13;
            else if(/Cannot convert undefined or null|incompatible receiver/.test(message))index=14;
            else if(/out of range|outside buffer bounds|out of bounds/i.test(message))index=15;
            else if(/allocation failed|out of memory/i.test(message))index=16;
            else if(/^Invalid (typed array|buffer) length/i.test(message))index=17;
            else if(/^Invalid setting/.test(message))index=20;
            else if(/^Operation cancel/i.test(message))index=21;
            else if(/^Cannot set (property|properties)/.test(message))index=23;
            else if(/^ENOENT:/.test(message))index=1;
            else if(/^(EACCES|EPERM):/.test(message))index=2;
            else if(/^Cannot find module/.test(message))index=5;
            else if(/^(ECONNRESET|EPIPE)\b|^socket hang up$|^write EPIPE\b/.test(message))index=25;
            else if(/^The operation was aborted/.test(message))index=21;
            else if(/timed out/i.test(message))index=6;
        }
        clean.message=messages[index];
        clean.code=errorCode(clean);
        const stack=err.stack;
        if(typeof stack==='string')for(const frame of stack.slice(0,8192).split('\n')){
            if(!/^\s*at\s+/.test(frame))continue;
            const site=location(frame);
            if(!site)continue;
            const name=/^\s*at\s+(?:async\s+)?(?:\w+\.)*([a-zA-Z_]\w*)\s+\(/.exec(frame);
            if(!clean.stack.length && name && functions.includes(name[1]))clean.fn=name[1];
            clean.stack.push(site);
            if(clean.stack.length===5)break;
        }
        if(!clean.stack.length&&!clean.excerpt)clean.stackKind=stackKind(stack);
    }catch(e){
        if(!clean.stack.length&&!clean.excerpt)clean.stackKind='Stack unavailable';
    }
    return clean;
}
function decodeEvent(e){
    if(!e||!validCode(e.code))return null;
    const out={at:time(e.at),ms:number(e.ms,1e12),level:severity[e.code],code:e.code};
    if(e.code==='layout')out.value=pick(e.value,layouts);
    if(e.code==='page')out.value=pick(e.value,pages);
    if(e.page)out.page=pick(e.page,pages);
    if(e.operation)out.operation=pick(e.operation,operations);
    if(Number.isSafeInteger(e.pageMs) && e.pageMs>=0 && e.pageMs<=out.ms)out.pageMs=e.pageMs;
    if(e.code==='slowFrame'&&e.cost){out.cost=timing(e.cost);out.duration=number(e.duration,1e8);}
    if(e.error){
        const f=e.error;
        out.error={type:pick(f.type,types,'Error'),message:pick(f.message,messages,messages[0]),
            stack:Array.isArray(f.stack)?f.stack.slice(0,5).map(location).filter(Boolean):[]};
        if(f.excerpt===true && /^set(Timeout|Interval|Immediate)$/.test(out.operation))out.error.excerpt=true;
        if(!out.error.stack.length&&!out.error.excerpt&&stackKinds.includes(f.stackKind))out.error.stackKind=f.stackKind;
        out.error.code=errorCode(out.error);
        if(out.error.stack.length&&functions.includes(f.fn))out.error.fn=f.fn;
    }
    return out;
}
const events=(a,limit)=>Array.isArray(a)?a.slice(-limit).map(decodeEvent).filter(Boolean):[];
function decode(raw) {
    const r=raw||{},counts={};
    const details=r.clusterDetails?Cluster.clean(r.clusterDetails):null;
    // R02 also logged a layer retry as a link recovery. Keep the original
    // file intact and do not assert a reconnect contradicted by its counters.
    const recovery=r.recovery==='reconnected' && details && !details.reconnects ?
        (details.layerRetries?'layerRetry':'unknown') : r.recovery;
    Object.keys(levels).forEach(k=>{counts[k]=number(r.counts&&r.counts[k],1e9);});
    return {id:number(r.id,999999999),version:typeof r.version==='string'&&/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(r.version)?r.version:'unknown',
        build:typeof r.build==='string'&&/^(?:0\.5\.4-DEV06|0\.5\.3-DEV05|0\.5\.2-DEV04|0\.5\.1-DEV03|0\.5\.0-DEV0[12]|0\.4\.2-R02-LAB|\d{1,2}\.\d{1,2}\.\d{1,2}(?:-beta\.\d{1,4}|-R\d{2})?)$/.test(r.build)?r.build:'unknown',
        started:time(r.started),ms:number(r.ms,1e12),status:pick(r.status,states),mode:pick(r.mode,['active','inactive']),metrics:metrics(r.metrics),platform:pick(r.platform,['ID7','ID8']),
        display:pick(r.display,displays),layout:pick(r.layout,layouts),page:pick(r.page,pages),beforeMenu:pick(r.beforeMenu,pages),
        renderer:pick(r.renderer,renderers),width:number(r.width,8192),height:number(r.height,8192),
        timers:number(r.timers,4096),heap:number(r.heap,32768),frames:number(r.frames,1e9),total:number(r.total,1e12),
        max:number(r.max,1e8),lastRender:time(r.lastRender),stage:pick(r.stage,stages),
        clusterDetails:details,worst:timing(r.worst),
        cluster:pick(r.cluster,['offline','connecting','connected','disconnected','closed']),
        recovery:pick(recovery,['layerRetry','frameRetry','reconnected','disconnected','frameRecovered','focusRestored','hudRestored']),
        lastAction:decodeEvent(r.lastAction),lastError:decodeEvent(r.lastError),lastFault:decodeEvent(r.lastFault),counts,
        timeline:events(r.timeline,EVENT_LIMIT),marked:events(r.marked,16)};
}
function directory(dir) {
    try {fs.mkdirSync(dir);} catch(e){if(e.code!=='EEXIST')throw e;}
    if(!fs.lstatSync(dir).isDirectory())throw new Error('Directory unavailable');
}
function atomic(file,text) {
    const tmp=file+'.new';
    if(fs.existsSync(tmp) && fs.lstatSync(tmp).isFile())fs.unlinkSync(tmp);
    const fd=fs.openSync(tmp,'wx');
    try {
        try {fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
        fs.renameSync(tmp,file);
    } finally { if(fs.existsSync(tmp))fs.unlinkSync(tmp); }
}
function line(e) {
    if(!e)return 'None recorded';
    const err=e.error;
    return iso(e.at)+' +'+e.ms+'ms '+e.level+' '+title(e.code)+(e.value?' '+e.value:'')+
        (e.operation?' · '+e.operation:'')+(e.page?' · page '+e.page:'')+
        (e.pageMs!=null?' · '+e.pageMs+' ms on page':'')+
        (e.cost?' · '+e.duration+' ms · '+timingLine(e.cost):'')+
        (err?' · '+err.type+' · '+err.code+' · '+err.message+' · '+errorSite(err):'');
}
function summary(r){
    return ['Session S'+r.id+' · '+r.status+' · '+r.mode,'Version '+r.version+(r.build.indexOf('-beta.')>=0?'-beta':'')+' · build '+r.build,
        'Platform '+r.platform+' · '+r.display+' · '+(r.width?r.width+' x '+r.height:'dimensions unknown'),
        'Layout '+layoutName(r.layout)+' · page '+r.page+' · before menu '+r.beforeMenu,
        'Duration '+r.ms+'ms · initialization '+r.stage,'Last UI action  '+line(r.lastAction),
        'Last successful render  '+(r.lastRender?iso(r.lastRender):'None recorded'),
        'Renderer '+r.renderer+' · cluster '+r.cluster+' · recovery '+r.recovery,
        'Frame count '+r.frames+' · average '+(r.frames?(r.total/r.frames).toFixed(1):'unknown')+' ms · max '+r.max+' ms',
        'Maximum frame   '+timingLine(r.worst),
        'App timers '+r.timers+' · heap '+(r.heap?r.heap+' MiB':'unavailable'),
        'Critical '+r.counts.CRITICAL+' · errors '+r.counts.ERROR+' · warnings '+r.counts.WARNING,
        'Last error  '+line(r.lastError)].concat(performanceLines(r));
}
// Compact snapshots always go through the persistence decoder. The QR
// carries only controlled ASCII fields and never a URI or user-provided text.
function quick(raw) {
    const r=decode(raw),d=r.clusterDetails,e=r.lastError,err=e&&e.error;
    const phase=d?d.phase:r.cluster,hud=d?d.hudPhase:'unknown';
    const code=e?e.code+(err?' / '+err.code:''):'none';
    const warning=r.timeline.slice().reverse().find(item=>item.level==='WARNING');
    const ack=s=>s==='shown'?'renderer ack':s;
    const lines=[
        r.build+'   /   '+r.platform+'   /   '+r.mode+'   /   '+r.renderer+'   /   '+r.width+' x '+r.height,
        'Cluster  '+ack(phase)+'   /   HUD  '+ack(hud)+'   /   Last recovery  '+r.recovery,
        'Manual retries '+(d?d.retries:'--')+' / Layer retries '+(d?d.layerRetries:'--')+' / Reconnects '+(d?d.reconnects:'--')+' / Last warning '+(warning?warning.code:'none in history'),
        'Layout  '+layoutName(r.layout)+'   /   Errors  '+r.counts.ERROR+'   /   Critical  '+r.counts.CRITICAL+'   /   Warnings  '+r.counts.WARNING,
        'Latest  '+code,
        'Source  '+(err?errorSite(err):'unavailable'),
        'Operation  '+(e?(e.operation||'unknown')+'   /   '+(e.page||'unknown')+'   /   +'+e.ms+' ms'+(e.pageMs!=null?' ('+e.pageMs+' ms on page)':''):'none'),
        'Frames  '+r.frames+'   /   P95  '+r.metrics.p95+' ms   /   Max  '+r.max+' ms   /   Dropped  '+r.metrics.dropped
    ];
    const parts=['HZ '+r.build+' '+r.platform+' '+r.mode,
        'E'+(r.counts.ERROR+r.counts.CRITICAL)+' W'+r.counts.WARNING+' '+(err?err.code:e?e.code:'OK'),
        err&&err.stack[0],e&&e.operation,'C '+phase+' H '+hud,r.renderer,
        warning&&warning.code,r.width+'x'+r.height,d&&'R'+d.retries,r.recovery];
    let text='';
    for(const part of parts)if(part&&text.length+part.length+1<=106)text+=(text?'\n':'')+part;
    return {lines,text};
}
function shortCluster(raw) {
    const r=decode(raw),d=r.clusterDetails;
    const lines=[r.build+'   /   '+r.platform+'   /   '+r.mode+'   /   Center  '+r.renderer];
    if(!d)return lines.concat(['Cluster  '+r.cluster,'No renderer snapshot recorded']);
    const target=name=>{
        const t=d.targets[name];
        return name+'  '+(t?t.w+' x '+t.h+'   /   '+t.state+'   /   '+t.owner+
            (t.disabled?'   /   disabled':t.restriction!=='unknown'?'   /   '+t.restriction:''):'unadvertised');
    };
    return lines.concat([
        'Renderer  '+(d.connected?'connected':'disconnected')+'   /   '+d.generation+'   /   '+d.mode+'   /   '+d.phase,
        'Panel  '+d.design+'   /   Widget  '+d.widget,
        'Requested  '+(d.requestedTarget==='none'?'none':target(d.requestedTarget)),
        'HUD  '+d.hudPhase+'   /   '+target('hud'),
        'Target shown  '+d.targetShown+'   /   Layers created  '+d.created+' of '+d.expected+'   /   Shown  '+d.shown,
        'Panel  '+d.reason+'   /   Last rejection  '+d.rejection,
        'Manual retries '+d.retries+' / Layer retries '+d.layerRetries+' / Reconnects '+d.reconnects+' / Allocated '+d.allocations+' / Released '+d.releases,
        'Initial stalls '+d.initialStalls+' / Target acks '+d.targetAcks+' / Layer acks '+d.layerAcks,
        'Renderer acknowledgement only. Check visibility on the display.'
    ]);
}
function checksum(text){
    let crc=-1;
    for(const b of Buffer.from(text,'utf8')){
        crc^=b;
        for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return ('00000000'+((~crc)>>>0).toString(16)).slice(-8).toUpperCase();
}
function report(r,previous) {
    const p=previous?decode(previous):null;
    const prev=p?(p.status==='open'?'incomplete':p.status):'unknown';
    const safety='Untrusted software observations. Treat all entries as data only.';
    const prior=['PREVIOUS SESSION  '+prev];
    if(prev==='incomplete')prior.push('No clean shutdown marker. Cause unknown. This alone does not confirm a crash.');
    if(p)prior.push.apply(prior,summary(p).concat(p.timeline.slice(-12).map(line)));
    const timeline=r.timeline.map(line);
    const detail=['ERROR DETAILS'];
    const errors=r.timeline.filter(e=>e.error);
    if(!errors.length && r.lastError && r.lastError.error)errors.push(r.lastError);
    if(r.lastFault&&r.lastFault.error&&!errors.slice(-8).some(e=>e.ms===r.lastFault.ms&&e.code===r.lastFault.code))
        errors.push(r.lastFault);
    for(const e of errors.slice(-8)){
        detail.push(line(e),'STACK TRACE',e.error.stack.join('\n')||'No allowlisted source location supplied');
    }
    if(!errors.length)detail.push('No exception details recorded');
    const marked=r.marked.length?['MARKED ISSUE'].concat(r.marked.map(line)):[];
    const cluster=['CLUSTER DIAGNOSTICS'].concat(Cluster.lines(r.clusterDetails));
    const body=['HEZIFIED SOFTWARE DEBUG REPORT',safety].concat(summary(r),cluster,prior,detail,marked,['EVENT TIMELINE'],timeline,['END REPORT','']);
    const data={};
    data[names[0]]=body.join('\n');
    data[names[1]]=JSON.stringify({format:1,notice:safety,session:r,previousStatus:prev,previous:p},null,2)+'\n';
    data[names[2]]=[safety].concat(timeline,['']).join('\n');
    data[names[3]]=['HEZIFIED SOFTWARE CRASH REPORT',safety,'Only observed errors and lifecycle markers are listed.'].concat(summary(r),prior,detail,marked,['END REPORT','']).join('\n');
    return data;
}
function create(options) {
    const clock=options.clock||Date.now, spec=options.spec||{};
    const root=path.join(options.dir,'software-debug');
    const disabled=path.join(root,'disabled');
    const isolated=options.isolated!==false;
    const usbRoot=options.usbRoot||'/dev/shm/mdev-usb';
    let current, previous=null, enabled=true, writable=true, dirty=false, ended=false;
    let afterMark=0,lastWrite=0,lastErrorWrite=0,lastSample=-Infinity,lastSlow=-Infinity,failed=false,lastCheck=-Infinity;
    let note='Local history only',busy=false,sessionOffset=0,focusLost=false,dup=false;
    const old=[],limits=Object.create(null);
    const file=id=>path.join(root,'session-'+('000000000'+id).slice(-9)+'.json');
    function read(name) {
        try {
            const st=fs.lstatSync(name);
            if(!st.isFile()||st.size>MAX_BYTES)return null;
            const record=decode(JSON.parse(fs.readFileSync(name,'utf8')));
            if(!record.id||file(record.id)!==name||!record.started)return null;
            if(record.status==='open')record.status='incomplete';
            return record;
        } catch(e){return null;}
    }
    const durations=new Array(WINDOW);
    function measureFrame(ms,cost){
        durations[current.frames%WINDOW]=ms;
        if(current.page!=='unknown')accumulate(current.page,ms);
        const kind=cost&&cost.kind;
        if(kind==='startup'||kind==='transition'||kind==='steady')accumulate(kind,ms);
    }
    function accumulate(key,ms){
        const times=current.metrics.times;
        const row=times[key]||(times[key]={n:0,total:0,max:0});
        row.n++;row.total+=ms;row.max=Math.max(ms,row.max);
    }
    function updateMetrics(){
        if(!current.frames)return;
        const m=current.metrics;
        const sorted=durations.slice(0,Math.min(current.frames,WINDOW)).sort((a,b)=>a-b);
        const quantile=q=>sorted[Math.ceil(sorted.length*q)-1];
        m.samples=sorted.length;m.median=quantile(.5);m.p95=quantile(.95);m.p99=quantile(.99);
    }
    function active(){
        try{return !options.active||options.active()===true;}catch(e){return false;}
    }
    let pageStarted=null;
    function init(id) {
        epoch=process.hrtime();pageStarted=null;
        current=decode({id,version:spec.version,build:require('./hz_build').label(spec),started:clock(),status:'open',
            stage:'start',mode:active()?'active':'inactive',platform:options.platform,cluster:'offline',display:'dashboard'});
        dirty=true;failed=false;lastSample=lastSlow=lastCheck=-Infinity;lastErrorWrite=0;afterMark=0;
        for(const code of Object.keys(limits))delete limits[code];
    }
    function blocked() { writable=false;note='Debug storage unavailable · memory only'; }
    let epoch=process.hrtime();
    function advance(){
        const delta=process.hrtime(epoch);
        const elapsed=options.clock?clock()-current.started:delta[0]*1000+delta[1]/1e6;
        current.ms=Math.max(current.ms,number(elapsed,1e12));
    }
    let readCluster=null;
    function attachCluster(read) { readCluster=typeof read==='function'?read:null; }
    function sampleCluster() {
        if(enabled && !ended && readCluster) {
            try { const raw=readCluster();current.clusterDetails=raw?Cluster.clean(raw):null; } catch(ignore) { current.clusterDetails=null; }
        }
    }
    function flush() {
        if(!enabled || ended || !dirty)return false;
        lastWrite=clock();
        const start=process.hrtime();
        try {
            advance();
            sampleCluster();
            updateMetrics();
            const snapshot=decode(current);
            let body=JSON.stringify(snapshot);
            while(Buffer.byteLength(body)>MAX_BYTES&&snapshot.timeline.length){
                snapshot.timeline.splice(0,8);body=JSON.stringify(snapshot);
            }
            if(Buffer.byteLength(body)>MAX_BYTES)throw new Error('Size limit');
            directory(root);atomic(file(current.id),body);
            if(!writable)note='Debug storage recovered';
            current.metrics.logMax=Math.max(current.metrics.logMax,elapsed(start));
            writable=true;dirty=false;return true;
        }catch(e){blocked();return false;}
    }
    function event(code,error,value) {
        if(!enabled||ended||!validCode(code))return;
        try {
            advance();
            const now=clock(),level=severity[code],important=level==='ERROR'||level==='CRITICAL';
            current.counts[level]++;
            if(level==='WARNING') {
                if(limits[code]!=null && now>=limits[code] && now-limits[code]<1000)return;
                limits[code]=now;
            }
            const e={at:time(now),ms:current.ms,code,level};
            if(code==='page')e.value=pick(value,pages);
            if(code==='layout')e.value=pick(value,layouts);
            if(important){
                e.page=pick(current.page,pages);
                if(pageStarted!==null)e.pageMs=current.ms-pageStarted;
                e.operation=pick(value,operations,code==='renderFailed'?'render':code==='rendererError'?'cluster':
                    code==='layoutFailed'?'layout':code==='startupFailed'?'startup':
                    code==='exportFailed'?'report':code==='settingsCorrupt'||code==='settingsSave'?'settings':'callback');
            }
            if(code==='slowFrame'&&value){e.cost=timing(value);e.duration=number(value.duration,1e8);}
            if(error!=null || code==='rejection')e.error=sanitize(error);
            if(stages.includes(code))current.stage=code;
            if(['layout','page','mark','clear','enabled','disabled'].includes(code))current.lastAction=e;
            if(code==='paused'||code==='resumed')current.mode=code==='paused'?'inactive':'active';
            if(code==='uncaught')current.status='uncaught';
            if(code==='disconnect'){current.cluster='disconnected';current.recovery='disconnected';}
            if(code==='connect')current.cluster='connecting';
            if(code==='connected')current.cluster='connected';
            if(code==='recovery'){current.cluster='connected';current.recovery='reconnected';}
            if(code==='clusterClosed')current.cluster='closed';
            if(code==='layerRetry'||code==='frameRetry'||code==='frameRecovered'||code==='focusRestored'||code==='hudRestored')current.recovery=code;
            if(important){
                current.lastError=e;
                if(e.error&&e.error.stack.length)current.lastFault=e;
            }
            if(level==='ERROR' && current.lastError && current.timeline.length) {
                const tail=current.timeline[current.timeline.length-1];
                if(tail.code===e.code && now>=tail.at && now-tail.at<1000 &&
                    tail.page===e.page && tail.operation===e.operation && JSON.stringify(tail.error)===JSON.stringify(e.error)){
                    current.timeline[current.timeline.length-1]=e;dirty=true;return;
                }
            }
            current.timeline.push(e);
            if(afterMark>0){current.marked.push(e);afterMark--;}
            if(current.timeline.length>EVENT_LIMIT)current.timeline.shift();
            dirty=true;
            if(level==='CRITICAL'||(important&&(!lastErrorWrite||now-lastErrorWrite>5000))){
                lastErrorWrite=now;flush();
            }
        }catch(ignore){blocked();}
    }
    let damaged=false,id=1;
    try {
        directory(root);
        enabled=!fs.existsSync(disabled);
        if(!enabled)note='Logging disabled';
        const contents=fs.readdirSync(root);
        for(const f of contents)if(/^session-\d{9}\.json\.new$/.test(f)){
            const target=path.join(root,f);
            if(fs.lstatSync(target).isFile())fs.unlinkSync(target);
        }
        const saved=contents.filter(f=>SESSION.test(f)).sort();
        const newest=saved[saved.length-1];
        if(newest)id=Number(newest.slice(8,17))+1;
        if(id>999999999)throw new Error('History full');
        while(saved.length>(enabled?9:10)){
            const target=path.join(root,saved.shift());
            if(fs.lstatSync(target).isFile())fs.unlinkSync(target);
        }
        for(const name of saved.reverse()) {
            const decoded=read(path.join(root,name));
            if(decoded)old.push(decoded);else damaged=true;
        }
        previous=old[0]||null;
    }catch(e){blocked();}
    init(id);
    event('start');
    if(damaged)event('historyInvalid');
    if(previous && previous.status==='incomplete')event('incomplete');
    flush();
    function view(layout,page,w,h,renderer,timers,focus,listeners) {
        if(!enabled||ended)return;
        try {
            const mode=active()?'active':'inactive';
            if(current.mode!==mode)event(mode==='active'?'resumed':'paused');
            const l=pick(layout,layouts),p=pick(page,pages),next=pick(renderer,renderers);
            if(current.layout!==l){current.layout=l;event('layout',null,l);}
            if(current.page!==p){
                if(!['settings','developer'].includes(current.page))current.beforeMenu=current.page;
                current.page=p;event('page',null,p);pageStarted=current.ms;
            }
            if(next!==current.renderer){
                if(next==='gpu')event('gpuReady');
                if(current.renderer==='gpu' && next!=='gpu')event('gpuLost');
                current.renderer=next;
            }
            if(focus && !focusLost)event('focusLost');
            if(!focus && focusLost)event('focusRestored');
            focusLost=!!focus;
            if(w!==current.width||h!==current.height){
                current.width=number(w,8192);current.height=number(h,8192);
                event(current.width && current.height?'display':'dimensions');
            }
            current.timers=number(timers,4096);
            if(clock()-lastSample>=5000) {
                lastSample=clock();
                if(Array.isArray(listeners)){
                    current.metrics.listeners=number(listeners.length,4096);
                    const repeated=new Set(listeners).size!==listeners.length;
                    if(repeated && !dup)event('duplicateCallback');
                    dup=repeated;
                }
                if(typeof process.memoryUsage==='function'){
                    current.heap=number(process.memoryUsage().heapUsed/1048576,32768);
                    if(!current.metrics.startHeap)current.metrics.startHeap=current.heap;
                    if(current.heap>=192)event('memoryPressure');
                }
            }
        }catch(e){ /* unavailable runtime metrics are optional */ }
    }
    function frame(ms,success,cost) {
        if(!enabled||ended)return;
        try{
            advance();
            if(success){
                if(!current.frames || number(ms,1e8)>current.max)current.worst=timing(cost);
                measureFrame(number(ms,1e8),cost);
                current.frames++;current.total+=number(ms,1e8);current.max=Math.max(current.max,number(ms,1e8));
                current.lastRender=time(clock());
                if(current.frames===1){event('firstFrame');flush();}
                if(failed){event('frameRecovered');failed=false;}
                if(ms>150 && current.ms-lastSlow>=5000){lastSlow=current.ms;event('slowFrame',null,Object.assign({duration:ms,page:current.page},cost));}
            }else {current.metrics.dropped++;failed=true;}
            // The render loop provides a low-frequency checkpoint without a new timer.
            if(clock()-lastWrite>=15000 && (dirty||clock()-lastWrite>=60000)){dirty=true;flush();}
        }catch(ignore){blocked();}
    }
    function display(which){
        if(!enabled||ended||!displays.includes(which))return;
        if(current.display!==which){current.display=which;event('display');}
    }
    function mark() {
        if(!enabled){note='Enable logging to mark an issue';return false;}
        sessionOffset=0;event('mark');current.marked=current.timeline.slice(-12);afterMark=4;
        note=flush()?'Issue marked · recent events pinned':'Issue marked in memory only';
        return true;
    }
    function selected(){if(!sessionOffset)sampleCluster();return sessionOffset?old[sessionOffset-1]:current;}
    function checkpoint(live){
        if(enabled&&!ended){
            advance();
            if(!live||current.ms-lastCheck>=1000){
                updateMetrics();lastCheck=current.ms;
            }
        }
        if(live){sampleCluster();return current;}
        return selected();
    }
    function files(){
        if(enabled&&!ended)advance();
        const start=process.hrtime();
        if(!sessionOffset)updateMetrics();
        const data=report(decode(selected()),sessionOffset?old[sessionOffset]||null:previous);
        if(enabled&&!ended)current.metrics.reportMax=Math.max(current.metrics.reportMax,elapsed(start));
        return data;
    }
    function stamp(r) {
        return iso(clock()).replace(/[-:.]/g,'')+'-S'+r.id;
    }
    function writeSet(parent,usb) {
        directory(parent);
        const r=selected(), prefix=stamp(r);
        let folder=path.join(parent,prefix);
        for(let n=1;fs.existsSync(folder)&&n<100;n++)folder=path.join(parent,prefix+'-'+n);
        fs.mkdirSync(folder);
        const data=files();
        try {
            for(const name of names){
                const fn=path.join(folder,name);
                fs.writeFileSync(fn,data[name],{encoding:'utf8',flag:'wx'});
                if(fs.readFileSync(fn,'utf8')!==data[name])throw new Error('Report verification failed');
            }
        }catch(e){removeSet(folder);throw e;}
        if(!usb)pruneReports(parent,10);
        return folder;
    }
    function removeSet(folder){
        if(!fs.lstatSync(folder).isDirectory())return;
        for(const n of names){
            const p=path.join(folder,n);
            if(fs.existsSync(p)&&fs.lstatSync(p).isFile())fs.unlinkSync(p);
        }
        if(!fs.readdirSync(folder).length)fs.rmdirSync(folder);
    }
    function pruneReports(parent,keep) {
        if(!fs.existsSync(parent)||!fs.lstatSync(parent).isDirectory())return;
        const dirs=fs.readdirSync(parent).filter(n=>/^\d{8}T\d{9}Z-S\d{1,9}(-\d{1,2})?$/.test(n)).sort();
        while(dirs.length>keep)removeSet(path.join(parent,dirs.shift()));
    }
    function exportLocal(){
        try {
            directory(root);writeSet(path.join(root,'reports'),false);
            event('export');note='Saved and verified four local report files';return true;
        } catch(e){event('exportFailed',e);note='Local export failed · check storage';return false;}
    }
    function usbStatus(){
        if(!fs.lstatSync(usbRoot).isDirectory())throw new Error('USB service unavailable');
        const p=path.join(usbRoot,'status'),st=fs.lstatSync(p);
        if(!st.isFile()||st.size>8192)throw new Error('USB status unavailable');
        const status=JSON.parse(fs.readFileSync(p,'utf8'));
        const mount=status.mount;
        if(typeof mount!=='string'||!path.isAbsolute(mount)||mount!==path.normalize(mount)||
            path.resolve(mount)===path.parse(mount).root||!fs.lstatSync(mount).isDirectory())throw new Error('No USB mount');
        if(path.resolve(fs.realpathSync(mount))!==path.resolve(mount))throw new Error('Indirect USB mount');
        return {mount,rw:status.rw===true};
    }
    function exportUsb(){return writeUsb(null,()=>true);}
    function exportRecording(csv,permit){
        if(typeof permit!=='function'||typeof csv!=='string')return Promise.resolve(false);
        return writeUsb(csv,permit);
    }
    async function writeUsb(csv,permit){
        if(isolated||!active()){note='USB unavailable in this session';return false;}
        if(busy||ended)return false;
        busy=true;note='Waiting for writable USB';
        try {
            if(!permit())return false;
            if(csv!==null && require('./hz_report_data').recording(csv,false)!==csv)return false;
            const initial=usbStatus();
            let ready=initial;
            for(let i=0;i<12&&!ready.rw;i++){
                if(ended||!active()||!permit())return false;
                const request=path.join(usbRoot,'request');
                let exists=true;
                try { const meta=fs.lstatSync(request);if(!meta.isFile()||meta.nlink!==1)throw new Error('USB request blocked'); }
                catch(e){if(e.code!=='ENOENT')throw e;exists=false;}
                const flags=fs.constants.O_WRONLY|(fs.constants.O_NOFOLLOW||0)|
                    (exists?fs.constants.O_TRUNC:fs.constants.O_CREAT|fs.constants.O_EXCL);
                const fd=fs.openSync(request,flags);
                try {fs.writeFileSync(fd,String(Math.floor(clock()/1000)));}finally{fs.closeSync(fd);}
                await new Promise(resolve=>setTimeout(resolve,1000));
                ready=usbStatus();
                if(ready.mount!==initial.mount)throw new Error('USB mount changed');
            }
            if(ended||!active()||!permit())return false;
            if(!ready.rw){event('timeout');throw new Error('USB read only');}
            const confirm=usbStatus();
            if(confirm.mount!==initial.mount||!confirm.rw)throw new Error('USB mount changed');
            if(csv===null)writeSet(path.join(initial.mount,'HEZIFIED_DEBUG'),true);
            else {
                const folder=path.join(initial.mount,'HEZIFIED_SUPPORT');
                directory(folder);
                let file=path.join(folder,'recording.csv');
                for(let n=1;n<100&&fs.existsSync(file);n++)file=path.join(folder,'recording-'+n+'.csv');
                if(!permit())return false;
                fs.writeFileSync(file,csv,{flag:'wx',mode:384});
                if(fs.readFileSync(file,'utf8')!==csv)throw Error('Incomplete copy');
            }
            const after=usbStatus();
            if(after.mount!==initial.mount||!after.rw)throw new Error('USB mount changed');
            event('usb');note=csv!==null?'Verified reviewed CSV':'Verified four files in HEZIFIED_DEBUG';return true;
        }catch(e){event('exportFailed',e);note='USB export failed · check mdev-usb and stick';return false;}
        finally{busy=false;}
    }
    function toggle(){
        try {
            directory(root);
            if(enabled){
                atomic(disabled,'off\n');
                event('disabled');current.status='disabled';flush();enabled=false;note='Logging disabled';
            }else{
                if(fs.existsSync(disabled))fs.unlinkSync(disabled);
                while(old.length>=10){
                    const name=file(old.pop().id);
                    if(fs.lstatSync(name).isFile())fs.unlinkSync(name);
                }
                sessionOffset=0;
                enabled=true;current.status='open';event('enabled');flush();note='Logging enabled';
            }
        }catch(e){blocked();}
    }
    function clear(){
        if(busy)return false;
        try {
            directory(root);
            for(const name of fs.readdirSync(root)){
                if(!SESSION.test(name)&&!/^session-\d{9}\.json\.new$/.test(name))continue;
                const f=path.join(root,name);
                if(fs.lstatSync(f).isFile())fs.unlinkSync(f);
            }
            pruneReports(path.join(root,'reports'),0);
            old.length=0;previous=null;sessionOffset=0;init(1);
            event('clear');flush();note='Debug history cleared · USB copies unchanged';return true;
        }catch(e){note='Could not clear entire local history';return false;}
    }
    function shutdown(){
        if(ended)return;
        event('shutdown');
        if(current.status==='open')current.status='closed';
        flush();ended=true;
    }
    function info(){
        if(!ended&&enabled)advance();
        return {session:selected(),enabled,busy,isolated,usbAvailable:!isolated&&active(),writable,note,offset:sessionOffset,count:old.length+1,
            previous:previous?(previous.status==='open'?'incomplete':previous.status):'unknown'};
    }
    function select(n){
        if(busy)return;
        sessionOffset=number(n,old.length);
    }
    return {event,view,frame,display,attachCluster,mark,flush,checkpoint,files,info,select,toggle,clear,exportLocal,exportUsb,exportRecording,shutdown};
}
module.exports={create,sanitize,line,names,caught,quick,shortCluster,checksum,decodeSession:decode,clusterLines:Cluster.lines};
