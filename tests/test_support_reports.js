'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified'),out=process.argv[3];
const load=k=>require(path.join(stage,'source/javascript',k));
const Reports=load('hz_reports'),Data=load('hz_report_data');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-reports-'));
const raw={build:'0.5.4-DEV06',platform:'ID8',layout:'twinpro',vin:'untrusted',
    clusterDetails:{phase:'shown',hudPhase:'submitted',owner:'untrusted'},
    lastError:{code:'exception',error:{type:'TypeError',message:'untrusted',stack:['untrusted']}},
    timeline:[{code:'slowFrame',ms:4000},{code:'untrusted'}]};
const software=Data.software(raw),issue=Data.draft(software,false);
const u=new URL(issue.url);
assert.equal(u.origin+u.pathname,'https://github.com/NohesiJake/HEZIFIED/issues/new');
assert(u.searchParams.get('body').includes('Cluster shown / HUD submitted'));
assert(!JSON.stringify([software,issue,Data.draft(Data.software({build:'untrusted',layout:'untrusted'}))]).includes('untrusted'));
assert(!Data.draft(software,true).url.includes('submitted'));
for(const feature of [true,false]){
    const d=Data.draft(software,feature),params=new URL(d.url).searchParams;
    assert.equal(params.get('template'),feature?'feature_request.md':'bug_report.md');
    assert.equal(params.get('body'),d.lines.join('\n'));
    assert(Buffer.byteLength(d.url)<1000);
    assert(!Data.draft({...raw,layout:'untrusted&extra=true'},feature).url.includes('untrusted'));
}
const source='t_iso,t_ms,rpm,gear,mark,sample_quality,ethanol_source\nuntrusted,0,704,P,M1,untrusted,DME\nuntrusted,100,,2,,,\n';
const csv=Data.recording(source,true);
assert.equal(csv,'t_ms,rpm,gear\n0,704,P\n100,,2\n');
for(const value of ['=A1','+8','1e7','untrusted','\t123']){
    assert.throws(()=>Data.recording(source.replace('704',value),true));
}
assert.throws(()=>Data.recording(source.replace('rpm','vin'),true));
assert.throws(()=>Data.recording(source.slice(0,-1),true));
assert.throws(()=>Data.validate({publish:false,software,vin:'untrusted'}));
const file='20250101-111111.csv';
const logger={dir,rec:null,list:()=>[{name:file,size:source.length},{name:'../untrusted.csv'}]};
fs.writeFileSync(path.join(dir,file),source);
assert.throws(()=>Reports.readLog(logger,'../'+file));
const debug={checkpoint:()=>raw};
let parked=true,active=true,buttons={},labels=[],calls=0,finish,stops=0;
const cv={textWidth:(v,size)=>v.length*size*.56,
    text:(v,x,y,size)=>{labels.push(v);assert(x+cv.textWidth(v,size)<=1136&&y<384,v);},
    roundRect:(x,y,w,h)=>assert(x+w<=1136&&y+h<=384),fillRect:(x,y,w,h)=>assert(x+w<=1136&&y+h<=384),
    target:(x,y,w,h,run,key)=>{buttons[key.slice(8)]=run;}};
const opts={dir,logger,debug,allowed:()=>parked,active:()=>active};
let ui=Reports.create(opts);
function draw(){buttons={};labels=[];return ui.draw(cv,0,0,1136,384,0);}
function tap(key){assert(buttons[key],key+' missing '+labels);buttons[key]();draw();}
ui.open();draw();tap('bug');assert(buttons.consent&&!labels.includes('GITHUB DRAFT'));
const staleConsent=buttons.consent;
tap('back');staleConsent();draw();assert(buttons.bug);
tap('feature');tap('consent');assert(!buttons.consent);tap('back');tap('diagnostic');
assert(!buttons.send);tap('back');tap('recording');tap('file0');assert(!buttons.send);tap('save');
assert(!JSON.stringify(labels).includes('untrusted'));
assert.equal(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(n=>n.startsWith('support-'))),'utf8'),csv);
ui=Reports.create(Object.assign({},opts,{host:'support.example.org',post:(host,value,cb)=>{
    calls++;finish=cb;Data.validate(value);assert(!JSON.stringify(value).includes('untrusted'));
    if(calls===1){assert(value.publish);assert.equal(value.csv,csv);}
    else assert(!value.publish&&!value.csv);
    return ()=>{stops++;cb(null);};
}}));
ui.open();draw();tap('recording');tap('file0');tap('details');
assert(labels.join(' ').includes('704')&&!labels.join(' ').includes('untrusted'));
assert(labels.join(' ').includes('rpm   /   gear'));tap('back');tap('publish');
const send=buttons.send;
parked=false;send();assert(!calls);assert(!draw());
parked=true;send();assert(!calls);
ui.open();draw();tap('recording');tap('file0');tap('publish');
const click=buttons.send;
click();click();assert.equal(calls,1);
finish({ticket:'HZ-123456789ABC',issue:12});draw();tap('back');tap('history');
assert(labels.join(' ').includes('GitHub #12'));
assert(!fs.readFileSync(path.join(dir,'report-receipts.json'),'utf8').includes('704'));
tap('back');tap('diagnostic');tap('send');finish(null);draw();assert(labels.join(' ').includes('unconfirmed'));
tap('back');tap('diagnostic');tap('send');tap('cancel');assert.equal(stops,1);
const late=finish;
ui.open();draw();tap('diagnostic');tap('send');late(null);tap('cancel');assert.equal(stops,2);
ui=Reports.create({...opts,host:'support.example.org',post(){throw Error('offline');}});
ui.open();draw();tap('diagnostic');tap('send');assert(labels.join(' ').includes('unconfirmed'));
ui.close();
active=false;ui.open();draw();tap('diagnostic');assert(!buttons.send&&!buttons.save);
ui=Reports.create(opts);ui.open();draw();tap('history');assert(labels.join(' ').includes('GitHub #12'));

async function backend(){
    const mount=path.join(dir,'mount');fs.mkdirSync(mount);
    fs.writeFileSync(path.join(dir,'status'),JSON.stringify({mount,rw:true}));
    const device=load('hz_debug').create({dir,usbRoot:dir,isolated:false,active:()=>true});
    assert(!await device.exportRecording(csv,()=>false));
    assert(!await device.exportRecording(source,()=>true));
    assert.deepEqual(fs.readdirSync(mount),[]);
    assert(await device.exportRecording(csv,()=>true));
    assert.equal(fs.readFileSync(path.join(mount,'HEZIFIED_SUPPORT','recording.csv'),'utf8'),csv);
    device.shutdown();
    const relay=require('../tools/support_relay');
    const env={REPORT_FROM:'sender@example.org',REPORT_TO:'recipient@example.org',RESEND_API_KEY:'test',REPORT_GITHUB_TOKEN:'test'};
    let mails=0,issues=0;
    const service=relay.create(env,async(url,options)=>{
        const body=JSON.parse(options.body);
        if(url.includes('resend.com')){
            mails++;assert.deepEqual(body.to,[env.REPORT_TO]);
            if(body.attachments.length===2)assert.equal(Buffer.from(body.attachments[1].content,'base64').toString(),csv);
            return {ok:true,json:async()=>({id:'ok'})};
        }
        issues++;assert(!/704|csv|attachments|HZ-|untrusted/.test(options.body));
        return {ok:true,json:async()=>({number:42})};
    });
    const privateReport={publish:false,software,csv};
    const result=await service.submit(privateReport);
    assert(result.ticket&&!result.issue);assert.equal(issues,0);
    const shared={publish:true,software,csv};
    const [a,b]=await Promise.all([service.submit(shared),service.submit(shared)]);
    assert.deepEqual(a,b);assert.equal(a.issue,42);
    assert.equal((await service.submit({publish:true,software})).issue,42);
    assert.equal(issues,1);assert.equal(mails,3);
    assert.throws(()=>service.submit({publish:true,software,csv:source}));
    const failed=relay.create(env,async()=>({ok:false}));
    await assert.rejects(failed.submit(shared));
    const partial=relay.create(env,async url=>({ok:url.includes('resend.com'),json:async()=>({id:'ok'})}));
    assert.equal((await partial.submit(shared)).issue,null);
    // Exercise the real HTTPS client and server handlers in memory. No socket.
    const https=require('https'), {Readable}=require('stream'), {EventEmitter}=require('events');
    const original=https.request;
    try{
        https.request=(opts,receive)=>{
            assert.equal(opts.hostname,'support.example.org');
            const stream=new EventEmitter();
            stream.abort=()=>{};
            stream.end=text=>{
                const req=Object.assign(Readable.from([Buffer.from(text)]),{url:opts.path,method:opts.method,
                    headers:{'content-type':opts.headers['Content-Type'],'content-length':opts.headers['Content-Length']}});
                service.handle(req,{writeHead(status){this.status=status;},end(body){
                    receive(Object.assign(Readable.from([Buffer.from(body)]),{statusCode:this.status}));
                }});
            };
            return stream;
        };
        const got=await new Promise(resolve=>Reports.post('support.example.org',privateReport,resolve));
        assert.deepEqual(got,result);
    }finally{https.request=original;}
}

async function navigation(id8) {
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    let last;
    const app=headUnit(stage,{dataDir:fs.mkdtempSync(path.join(os.tmpdir(),'hz-report-nav-')),isolated:true,
        log:{info(){},debug(){},warn:console.warn,error:console.error},image:(_,cv)=>{last=cv;}});
    app.ui.id8=id8;
    app.start();
    try{
        for(let i=0;i<100&&!app.handlers.BTN_PAGE;i++)await sleep(40);
        await app.loopFn();
        const press=async key=>{
            const t=app.display.pageTargets.find(t=>t.key===key);
            assert(t,'Missing '+key+' '+app.display.pageTargets.map(t=>t.key));
            await t.run();await app.loopFn();
        };
        const shot=async name=>{
            if(!out)return;
            await sleep(300);await app.loopFn();await sleep(100);
            fs.mkdirSync(out,{recursive:true});
            fs.writeFileSync(path.join(out,(id8?'ID8':'ID7')+'-'+name+'.png'),Buffer.isBuffer(last)?last:last.png());
        };
        await press('dash.settings');await press('set.advanced');await press('set.developer');
        await press('debug.issue');await shot('support');
        await press('support.bug');await shot('consent');await press('support.consent');await shot('bug');
        await press('support.back');await press('support.feature');await press('support.consent');await shot('feature');await press('support.back');
        await press('support.diagnostic');assert(!app.display.pageTargets.some(t=>t.key==='support.send'));
        await app.ctx.display.onTab(app.settings.get('flexBlend')===true?10:9);await app.loopFn();
        await press('support.open');await press('support.history');await press('support.back');await press('support.back');
        assert.deepEqual(app.ctx.session.counters,{watch:0,proxy:0,set:0,call:0});
    }finally{app.shutdown();}
}
// A head-unit instance owns process-wide runtime hooks. Start the second
// platform in a fresh process so the first shutdown cannot mask failures.
backend().then(()=>navigation(process.argv[4]==='ID8')).then(()=>{
    if(!process.argv[4])require('child_process').execFileSync(process.execPath,
        [__filename,stage,out||'','ID8'],{stdio:'inherit'});
    console.log('Support reports passed on simulated '+(process.argv[4]||'ID7')+' with offline delivery fixtures.');
    process.exit(0);
},e=>{console.error(e.stack);process.exit(1);});
