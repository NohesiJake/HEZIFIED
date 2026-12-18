'use strict';
// Local software events only. No generic message, object, argument, request,
// diagnostic state or log-file ingestion. Every stored session is decoded
// through the same finite schema before it can be shown or exported.
const fs=require('fs'), path=require('path');
const Cluster=require('./hz_cluster_diag');
const layouts=['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro'];
const pages=['dash','exhaust','live','thermal','fuel','logger','tune','faults','sensors','mix','support','settings','developer'];
const stages=['start','modules','settings','renderer','ready'];
const displays=['dashboard','panel','compact','wide','large','panorama','hud'];
const renderers=['software','gpu','unavailable'];
const states=['open','closed','uncaught','disabled','incomplete'];
const names=['HEZIFIED-Debug-Report.txt','HEZIFIED-Debug-Report.json','HEZIFIED-Software-Events.log','HEZIFIED-Crash-Report.txt'];
const filesAllowed=('app main mgu settings display canvas record gauges fonts theme themes engine panic vehicle auto diaglink gpu transport qm_art qm_live_art hz_cluster_diag hz_cost hz_pro hz_debug hz_support hz_timers hz_instruments hz_schedule hezified_layout hezified_session cluster_render_client hud_claim qm_safe qm_hold qm_motion qm_settings qm_cluster qm_dash qm_side qm_live qm_cabin qm_faults qm_exhaust qm_lights qm_logger qm_pull qm_tune qm_sensors qm_ambient qm_strip qm_mstyle qm_mglass qm_fontswap qm_secondary qm_theme7 qm_running qm_wheel qm_save qm_freshness').split(' ').map(s=>s+'.js');
const types=['TypeError','ReferenceError','RangeError','SyntaxError','URIError','Error','EvalError'];
const messages=['Message withheld','Missing file or directory','Permission denied','Storage full','Read-only storage','Missing module','Operation timed out','Invalid JSON','Invalid argument','Undefined property access','Value is not callable','Stack limit exceeded','Invalid array length',
    'Not defined','Invalid receiver','Index outside bounds','Allocation failed','Invalid buffer length','Resource busy',
    'Stream closed','Invalid setting','Operation cancelled','Missing callback','Invalid property assignment'];
const operations=['setInterval','setTimeout','setImmediate','tab','sheet','sheet draw','touch','scroll','layout',
    'target','tap','auto','hold','widget draw','unhandled','render','cluster','startup','display','callback'];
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
    INFO:['start','ready','layout','page','mark','generate','export','usb','clear','shutdown','enabled','disabled','connect','connected','recovery','clusterClosed','panelAcquired','panelReleased','widgetAcquired','widgetReleased','hudInit','hudAcquired','hudReleased','hudRestored','gpuReady'],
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
    return {operation:m[1],error:err};
}
function sanitize(err){
    // Some thrown objects have getters, cycles or hostile string coercion.
    const clean={type:'Error',message:messages[0],stack:[]};
    try{
        if(!err || !(err instanceof Error))return clean;
        const name=err.name,raw=err.message,key=err.code,stack=err.stack;
        clean.type=pick(name,types,'Error');
        const message=typeof raw==='string'?raw.slice(0,256):'';
        const codes={ENOENT:1,EACCES:2,EPERM:2,ENOSPC:3,EROFS:4,MODULE_NOT_FOUND:5,ETIMEDOUT:6,ERR_INVALID_ARG_TYPE:8,ERR_OUT_OF_RANGE:15,ERR_BUFFER_OUT_OF_BOUNDS:15,ENOMEM:16,EBUSY:18,ERR_STREAM_DESTROYED:19,ERR_INVALID_CALLBACK:22};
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
            else if(/timed out/i.test(message))index=6;
        }
        clean.message=messages[index];
        if(typeof stack==='string')clean.stack=stack.slice(0,8192).split('\n')
            .filter(s=>/^\s*at\s+/.test(s)).map(location).filter(Boolean).slice(0,5);
    }catch(e){ /* only the safe fields already assigned survive */ }
    return clean;
}
function decodeEvent(e){
    if(!e||!validCode(e.code))return null;
    const out={at:time(e.at),ms:number(e.ms,1e12),level:severity[e.code],code:e.code};
    if(e.code==='layout')out.value=pick(e.value,layouts);
    if(e.code==='page')out.value=pick(e.value,pages);
    if(e.page)out.page=pick(e.page,pages);
    if(e.operation)out.operation=pick(e.operation,operations);
    if(e.code==='slowFrame'&&e.cost){out.cost=timing(e.cost);out.duration=number(e.duration,1e8);}
    if(e.error){
        const f=e.error;
        out.error={type:pick(f.type,types,'Error'),message:pick(f.message,messages,messages[0]),
            stack:Array.isArray(f.stack)?f.stack.slice(0,5).map(location).filter(Boolean):[]};
    }
    return out;
}
const events=(a,limit)=>Array.isArray(a)?a.slice(-limit).map(decodeEvent).filter(Boolean):[];
function decode(raw) {
    const r=raw||{},counts={};
    Object.keys(levels).forEach(k=>{counts[k]=number(r.counts&&r.counts[k],1e9);});
    return {id:number(r.id,999999999),version:typeof r.version==='string'&&/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(r.version)?r.version:'unknown',
        build:typeof r.build==='string'&&/^\d{1,2}\.\d{1,2}\.\d{1,2}-beta\.\d{1,4}$/.test(r.build)?r.build:'unknown',
        started:time(r.started),ms:number(r.ms,1e12),status:pick(r.status,states),platform:pick(r.platform,['ID7','ID8']),
        display:pick(r.display,displays),layout:pick(r.layout,layouts),page:pick(r.page,pages),beforeMenu:pick(r.beforeMenu,pages),
        renderer:pick(r.renderer,renderers),width:number(r.width,8192),height:number(r.height,8192),
        timers:number(r.timers,4096),heap:number(r.heap,32768),frames:number(r.frames,1e9),total:number(r.total,1e12),
        max:number(r.max,1e8),lastRender:time(r.lastRender),stage:pick(r.stage,stages),
        clusterDetails:r.clusterDetails?Cluster.clean(r.clusterDetails):null,worst:timing(r.worst),
        cluster:pick(r.cluster,['offline','connecting','connected','disconnected','closed']),
        recovery:pick(r.recovery,['reconnected','disconnected','frameRecovered','focusRestored','hudRestored']),
        lastAction:decodeEvent(r.lastAction),lastError:decodeEvent(r.lastError),counts,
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
        (e.cost?' · '+e.duration+' ms · '+timingLine(e.cost):'')+
        (err?' · '+err.type+' · '+err.message+(err.stack[0]?' · '+err.stack[0]:''):'');
}
function summary(r){
    return ['Session S'+r.id+' · '+r.status,'Version '+r.version+'-beta · build '+r.build,
        'Platform '+r.platform+' · '+r.display+' · '+(r.width?r.width+' x '+r.height:'dimensions unknown'),
        'Layout '+layoutName(r.layout)+' · page '+r.page+' · before menu '+r.beforeMenu,
        'Duration '+r.ms+'ms · initialization '+r.stage,'Last UI action  '+line(r.lastAction),
        'Last successful render  '+(r.lastRender?iso(r.lastRender):'None recorded'),
        'Renderer '+r.renderer+' · cluster '+r.cluster+' · recovery '+r.recovery,
        'Frame count '+r.frames+' · average '+(r.frames?(r.total/r.frames).toFixed(1):'unknown')+' ms · max '+r.max+' ms',
        'Maximum frame   '+timingLine(r.worst),
        'App timers '+r.timers+' · heap '+(r.heap?r.heap+' MiB':'unavailable'),
        'Critical '+r.counts.CRITICAL+' · errors '+r.counts.ERROR+' · warnings '+r.counts.WARNING,
        'Last error  '+line(r.lastError)];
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
    let afterMark=0,lastWrite=0,lastErrorWrite=0,lastSample=-Infinity,lastSlow=-Infinity,failed=false;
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
    function init(id) {
        epoch=process.hrtime();
        current=decode({id,version:spec.version,build:spec.buildRevision,started:clock(),status:'open',
            stage:'start',platform:options.platform,cluster:'offline',display:'dashboard'});
        dirty=true;lastSample=lastSlow=-Infinity;lastErrorWrite=0;afterMark=0;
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
            try { current.clusterDetails=Cluster.clean(readCluster()); } catch(ignore) { current.clusterDetails=null; }
        }
    }
    function flush() {
        if(!enabled || ended || !dirty)return false;
        lastWrite=clock();
        try {
            advance();
            sampleCluster();
            const body=JSON.stringify(decode(current));
            if(Buffer.byteLength(body)>MAX_BYTES)throw new Error('Size limit');
            directory(root);atomic(file(current.id),body);
            if(!writable)note='Debug storage recovered';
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
                e.operation=pick(value,operations,code==='renderFailed'?'render':code==='rendererError'?'cluster':'callback');
            }
            if(code==='slowFrame'&&value){e.cost=timing(value);e.duration=number(value.duration,1e8);}
            if(error!=null)e.error=sanitize(error);
            if(stages.includes(code))current.stage=code;
            if(['layout','page','mark','clear','enabled','disabled'].includes(code))current.lastAction=e;
            if(code==='uncaught')current.status='uncaught';
            if(code==='disconnect'){current.cluster='disconnected';current.recovery='disconnected';}
            if(code==='connect')current.cluster='connecting';
            if(code==='connected')current.cluster='connected';
            if(code==='recovery'){current.cluster='connected';current.recovery='reconnected';}
            if(code==='clusterClosed')current.cluster='closed';
            if(code==='frameRecovered'||code==='focusRestored'||code==='hudRestored')current.recovery=code;
            if(important)current.lastError=e;
            if(level==='ERROR' && current.lastError && current.timeline.length) {
                const tail=current.timeline[current.timeline.length-1];
                if(tail.code===e.code && now>=tail.at && now-tail.at<1000 &&
                    JSON.stringify(tail.error)===JSON.stringify(e.error)){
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
            const l=pick(layout,layouts),p=pick(page,pages),next=pick(renderer,renderers);
            if(current.layout!==l){current.layout=l;event('layout',null,l);}
            if(current.page!==p){
                if(!['settings','developer'].includes(current.page))current.beforeMenu=current.page;
                current.page=p;event('page',null,p);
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
                    const repeated=new Set(listeners).size!==listeners.length;
                    if(repeated && !dup)event('duplicateCallback');
                    dup=repeated;
                }
                if(typeof process.memoryUsage==='function'){
                    current.heap=number(process.memoryUsage().heapUsed/1048576,32768);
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
                current.frames++;current.total+=number(ms,1e8);current.max=Math.max(current.max,number(ms,1e8));
                current.lastRender=time(clock());
                if(current.frames===1){event('firstFrame');flush();}
                if(failed){event('frameRecovered');failed=false;}
                if(ms>150 && current.ms-lastSlow>=5000){lastSlow=current.ms;event('slowFrame',null,Object.assign({duration:ms,page:current.page},cost));}
            }else failed=true;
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
    function files(){
        if(enabled&&!ended)advance();
        return report(decode(selected()),sessionOffset?old[sessionOffset]||null:previous);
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
    async function exportUsb(){
        if(isolated){note='Isolated demo · USB disabled';return false;}
        if(busy||ended)return false;
        busy=true;note='Waiting for writable USB';
        try {
            const initial=usbStatus();
            let ready=initial;
            for(let i=0;i<12&&!ready.rw;i++){
                if(ended)return false;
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
            if(ended)return false;
            if(!ready.rw){event('timeout');throw new Error('USB read only');}
            const confirm=usbStatus();
            if(confirm.mount!==initial.mount||!confirm.rw)throw new Error('USB mount changed');
            writeSet(path.join(initial.mount,'HEZIFIED_DEBUG'),true);
            const after=usbStatus();
            if(after.mount!==initial.mount||!after.rw)throw new Error('USB mount changed');
            event('usb');note='Verified four files in HEZIFIED_DEBUG';return true;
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
        return {session:selected(),enabled,busy,isolated,writable,note,offset:sessionOffset,count:old.length+1,
            previous:previous?(previous.status==='open'?'incomplete':previous.status):'unknown'};
    }
    function select(n){
        if(busy)return;
        sessionOffset=number(n,old.length);
    }
    return {event,view,frame,display,attachCluster,mark,flush,files,info,select,toggle,clear,exportLocal,exportUsb,shutdown};
}
module.exports={create,line,names,caught,clusterLines:Cluster.lines};
