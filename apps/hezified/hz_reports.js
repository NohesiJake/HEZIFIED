'use strict';
const fs=require('fs'), path=require('path');
const Data=require('./hz_report_data');
const QR=require('./kit/qr');

// Set only in a reviewed build after the owner's TLS relay is qualified.
// No runtime URL, token, recipient or credential comes from customer input.
const RELAY_HOST='';
const fileName=/^\d{8}-\d{6}(?:-\d{1,2})?\.csv$/;
const kinds=['Bug','Feature','Diagnostics','Recording'];
function receipt(r) {
    if(!r||typeof r.ticket!=='string'||!/^HZ-[A-F0-9]{12}$/.test(r.ticket))return null;
    if(r.issue!==null && !(Number.isSafeInteger(r.issue)&&r.issue>0&&r.issue<1e10))return null;
    return {ticket:r.ticket,issue:r.issue};
}
function post(host,value,done) {
    const body=JSON.stringify(Data.validate(value));
    let req,timer,finished=false;
    function finish(r) {
        if(finished)return;
        finished=true;clearTimeout(timer);
        if(req&&!r)req.abort();
        done(r);
    }
    req=require('https').request({hostname:host,path:'/v1/reports',method:'POST',agent:false,
        headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res=>{
        if(res.statusCode!==201)return finish(null);
        let text='';
        res.setEncoding('utf8');
        res.on('data',chunk=>{text+=chunk;if(text.length>512)finish(null);});
        res.on('error',()=>finish(null));
        res.on('aborted',()=>finish(null));
        res.on('end',()=>{
            let result;
            try{result=receipt(JSON.parse(text));}catch(e){}
            finish(result||null);
        });
    });
    req.on('error',()=>finish(null));
    timer=setTimeout(()=>finish(null),20000);
    req.end(body);
    return ()=>finish(null);
}

function readLog(logger,name) {
    if(!fileName.test(name)||logger.rec||!fs.lstatSync(logger.dir).isDirectory())throw Error('Unavailable');
    const file=path.join(logger.dir,name);
    const raw=readRegular(file,Data.limit);
    let note=null;
    if(raw.split('\n',1)[0].split(',').includes('pedal_pct')){
        try{note=readRegular(file+'.pedal.txt',64);}catch(e){if(e.code!=='ENOENT')note='';}
    }
    return Data.recording(raw,true,note);
}
function readRegular(file,max){
    const stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.size>max||stat.nlink!==1)throw Error('Unsupported file');
    const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
    try{
        const check=fs.fstatSync(fd);
        if(!check.isFile()||check.nlink!==1||check.ino!==stat.ino||check.dev!==stat.dev||check.size!==stat.size)throw Error('Changed');
        const buffer=Buffer.alloc(stat.size);
        if(fs.readSync(fd,buffer,0,stat.size,0)!==stat.size)throw Error('Incomplete');
        return buffer.toString('utf8');
    }finally{fs.closeSync(fd);}
}

function create(options) {
    const {dir,logger,allowed,active,debug}=options;
    const host=options.host===undefined?RELAY_HOST:options.host;
    const configured=typeof host==='string'&&host.length<=80&&/^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(host);
    const historyFile=path.join(dir,'report-receipts.json');
    let history=null,screen=null,cancel=null;
    function loadHistory(){
        if(history)return;
        history=[];
        try{
            const stat=fs.lstatSync(historyFile);
            if(!stat.isFile()||stat.size>4096)return;
            const rows=JSON.parse(fs.readFileSync(historyFile,'utf8'));
            if(Array.isArray(rows))for(const row of rows.slice(0,10)){
                const r=receipt(row);
                if(r&&kinds.slice(2).includes(row.kind))history.push({kind:row.kind,ticket:r.ticket,issue:r.issue});
            }
        }catch(e){}
    }
    function remember(kind,result) {
        loadHistory();
        history.unshift({kind,ticket:result.ticket,issue:result.issue});
        history=history.slice(0,10);
        try{require('./qm_save').write(historyFile,JSON.stringify(history));return true;}
        catch(e){return false;}
    }
    function close(){
        screen=null;
        if(cancel)cancel();
        cancel=null;
    }
    function menu(){screen={page:'menu'};}
    function message(text){screen={page:'message',text};}
    function snapshot(){
        return Data.software(debug.checkpoint(true));
    }
    function draft(feature) {
        const d=Data.draft(snapshot(),feature);
        screen={page:'consent',d};
    }
    function review(name) {
        const value={publish:false,software:snapshot()};
        const details=[];
        if(name)value.csv=readLog(logger,name);
        const rows=value.csv?value.csv.split('\n'):[];
        if(name){
            const keys=rows[0].split(',');
            const sample=rows[1].split(',');
            while(keys.length){
                details.push(keys.splice(0,4).join('   /   '));
                details.push('First sample   '+sample.splice(0,4).map(v=>v||'--').join('   /   '));
            }
        }
        const s=value.software;
        details.push('Renderer '+s.renderer+'   /   '+s.frames+' frames   /   p95 '+s.metrics.p95+' ms   /   max '+s.max+' ms');
        for(const e of s.timeline){
            details.push('+'+e.ms+' ms   /   '+e.code+(e.page?'   /   '+e.page:'')+(e.error?'   /   '+e.error.code:''));
        }
        screen={page:'review',value,name,details,samples:rows.length-2};
    }
    function recordings(){
        if(!active()||logger.rec)return message('Stop recording before choosing a saved log.');
        const files=logger.list().filter(f=>fileName.test(f.name)).slice(0,30);
        if(!files.length)return message('No saved recordings. Use Datalogger to make a recording.');
        screen={page:'files',files,index:0};
    }
    function send(s){
        if(screen!==s||!configured||!active()||!allowed()||cancel||logger.rec)return;
        const pending={page:'sending'};
        screen=pending;
        const kind=s.name?'Recording':'Diagnostics';
        const done=r=>{
            if(screen!==pending)return;
            cancel=null;
            const result=receipt(r);
            if(!result)return message('Delivery unconfirmed. Check with support before resending.');
            const saved=remember(kind,result);
            message('Email accepted  /  '+result.ticket+
                (result.issue?'  /  GitHub #'+result.issue:s.value.publish?'  /  GitHub unconfirmed':'')+
                (saved?'':'  /  History unavailable'));
        };
        try{
            const abort=(options.post||post)(host,s.value,done);
            if(screen===pending)cancel=abort;
        }catch(e){done(null);}
    }
    function draw(cv,x,y,w,h,off){
        if(!screen)return false;
        if(!allowed()){close();return false;}
        const s=screen,ink='#eef6ff',blue='#65bdff',dim='#b3c7da',amber='#ffbf69';
        const foot=h-63, gap=12, full=w-48, half=(full-gap)/2;
        function text(value,l,t,size,color,width) {
            while(size>13&&cv.textWidth(value,size,{font:'bold'})>width)size--;
            cv.text(value,x+l,y+t,size,color,{font:'bold',literal:true});
        }
        function line(value,i,color){text(value,24,96+i*34,19,color||ink,full);}
        function button(id,title,l,t,b,fn,highlight){
            cv.roundRect(x+l,y+t,b,46,6,highlight?'#0060b8':'#123958');
            text(title,l+16,t+30,18,ink,b-32);
            if(cv.target)cv.target(x+l+off,y+t,b,46,()=>{
                if(screen!==s||!allowed())return;
                try{fn();}catch(e){message('Report unavailable. Check the file format and storage.');}
            },'support.'+id,6);
        }
        function page(items,count,render) {
            const last=Math.max(0,Math.ceil(items.length/count)-1);
            items.slice(s.index*count,(s.index+1)*count).forEach(render);
            if(s.index)button('previous','Previous',240,foot,170,()=>s.index--);
            if(s.index<last)button('next','Next',424,foot,160,()=>s.index++);
        }
        text('HEZIFIED  /  '+({menu:'REPORT A PROBLEM',consent:'REVIEW PUBLIC DRAFT',draft:'GITHUB DRAFT',files:'SELECT A RECORDING',
            history:'REPORT HISTORY',review:'REVIEW REPORT',details:'REPORT CONTENTS',sending:'SENDING',message:'REPORT STATUS'})[s.page],
            24,40,25,ink,full);
        cv.fillRect(x+24,y+54,full,2,'#234a70');
        if(s.page==='sending'){
            line('Waiting for a receipt. Leaving this screen cancels the request.',0,amber);
            line('The service may already have received the report.',1,dim);
            button('cancel','Cancel',24,foot,196,close);
            return true;
        }
        button('back','Back',24,foot,196,s.page==='menu'?close:s.page==='details'?()=>{screen=s.review;}:menu);
        if(s.page==='menu'){
            line('Scan with your phone to review a public GitHub draft.',0,blue);
            button('bug','Report a bug',24,112,half,()=>draft(false),true);
            button('feature','Request a feature',36+half,112,half,()=>draft(true));
            line(!active()?'Preview only. Vehicle session required for datalogs and sending.':
                configured?'Review before sharing with HEZIFIED support.':'Private email is offline. Review or save a local copy.',3,amber);
            button('diagnostic','Diagnostic log',24,219,half,()=>review(null));
            button('recording','Saved datalog',36+half,219,half,recordings);
            button('history','Report history',240,foot,260,()=>{loadHistory();screen={page:'history',index:0};});
        }else if(s.page==='consent'){
            text('GitHub  /  NohesiJake/HEZIFIED  /  Public if you submit by phone. No recording attached.',24,82,18,amber,full);
            [s.d.title].concat(s.d.lines).forEach((v,i)=>text(v,24,110+i*26,18,i?ink:blue,full));
            button('consent','I understand this will be public  /  Show QR',240,foot,Math.min(540,full-216),()=>{
                const d=s.d;
                screen={page:'draft',d,qr:QR.encode(Buffer.from(d.url),{ecl:'M'})};
            },true);
        }else if(s.page==='draft'){
            const q=s.qr, k=Math.floor(Math.min(400,h-76,full*.42)/(q.size+8)), side=k*(q.size+8);
            const left=Math.floor(x+w-24-side),top=Math.floor(y+65);
            cv.fillRect(left,top,side,side,'#ffffff');
            for(let j=0;j<q.size;j++)for(let i=0;i<q.size;){
                if(!q.get(i,j)){i++;continue;}
                const start=i++;
                while(i<q.size&&q.get(i,j))i++;
                cv.fillRect(left+(start+4)*k,top+(j+4)*k,(i-start)*k,k,'#000000');
            }
            const room=full-side-22;
            [s.d.title].concat(s.d.lines.slice(0,3),['Scan, sign in and edit on your phone.','Public after submission. Leave out VINs and logs.'])
                .forEach((v,i)=>text(v,24,95+i*34,20,i===0?blue:i===5?amber:ink,room));
        }else if(s.page==='files'){
            line('Choose one completed CSV up to 512 KiB.',0,dim);
            page(s.files,3,(f,i)=>button('file'+i,f.name+'   /   '+Math.ceil(f.size/1024)+' KiB',24,115+i*56,full,()=>review(f.name)));
        }else if(s.page==='details'){
            line(s.review.name?'CSV columns, first sample and software events':'Software events and rendering',0,blue);
            page(s.review.details,5,(v,i)=>line(v,i+1));
        }else if(s.page==='review'){
            const v=s.value,a=Data.describe(v.software);
            line(a.lines.join('   /   '),0,blue);
            line(v.software.timeline.length+' software events and frame timing. No identifiers or raw messages.',1);
            line(v.csv?s.name+'   /   '+s.samples+' samples including selected driving values.':'No driving data attached.',2);
            const pedal=v.csv&&v.csv.split('\n',1)[0].endsWith(',pedal_source');
            line(v.csv?'Relative time only. '+(pedal?'Pedal source '+v.csv.split('\n',2)[1].split(',').pop():'No filename or clock time shared.'):'Only the current session is included.',3,dim);
            button('details',v.csv?'Channels and events':'View events',638,foot,260,()=>{screen={page:'details',review:s,index:0};});
            if(configured&&active()&&!logger.rec){
                line(v.publish?'GitHub gets the blue summary only. Logs go to support by email.':'Private email to HEZIFIED via '+host,4,dim);
                button('publish',v.publish?'Public GitHub summary ON  /  Turn off':'Public GitHub summary OFF  /  Turn on',
                    24,254,full,()=>{v.publish=!v.publish;screen=Object.assign({},s);},v.publish);
                button('send',v.publish?'Send email + public summary':'Send private email',240,foot,380,()=>send(s),true);
            }else{
                line(configured?'Sending requires an active, stationary session and a stopped logger.':'Private sending unavailable. No data will leave the car.',4,amber);
                if(v.csv&&active()&&!logger.rec&&debug.exportRecording){
                    button('usb','Save reviewed CSV to USB',24,254,half,()=>{
                        const valid=()=>screen===s&&active()&&allowed()&&!logger.rec;
                        if(!valid()||s.busy)return;
                        s.busy=true;
                        debug.exportRecording(v.csv,valid).then(ok=>{
                            if(screen===s)message(ok?'Reviewed CSV saved in HEZIFIED_SUPPORT':'USB copy unavailable or cancelled.');
                        });
                    });
                    text('Contains driving values. Keep your copy private.',36+half,284,18,amber,half);
                }
                if(active())button('save','Save latest local copy',240,foot,280,()=>{
                    if(!active()||logger.rec||s.busy)return;
                    const name='support-latest'+(v.csv?'.csv':'.json');
                    const target=path.join(dir,name),tmp=target+'.new';
                    const fd=fs.openSync(tmp,'wx',384);
                    try{
                        try{fs.writeFileSync(fd,v.csv||JSON.stringify(v.software));fs.fsyncSync(fd);}
                        finally{fs.closeSync(fd);}
                        fs.renameSync(tmp,target);
                    }catch(e){fs.unlinkSync(tmp);throw e;}
                    message('Saved in app data  /  '+name+'  /  Nothing sent');
                });
            }
        }else if(s.page==='history'){
            line('Last ten email receipts. GitHub drafts submitted by phone stay on GitHub.',0,dim);
            if(!history.length)line('No email receipts on this device.',2);
            page(history,5,(r,i)=>line(r.kind+'  /  '+r.ticket+(r.issue?'  /  GitHub #'+r.issue:''),i+1));
        }else line(s.text,0,blue);
        return true;
    }
    return {open:()=>{if(allowed()&&!screen)menu();},draw,close,allowed};
}
module.exports={create,post,readLog};
