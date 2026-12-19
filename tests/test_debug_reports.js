'use strict';
// Host-only, no vehicle transport. Exercise the packaged phone views, their
// allowlist, page counts, performance metrics, QR and long report under load.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),crypto=require('crypto');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=k=>require(path.join(stage,'source/javascript',k));
const Debug=load('hz_debug'),Support=load('hz_support'),QR=load('hz_report_qr');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-quick-'));
const spec={version:'0.3.3',buildRevision:'0.3.3-beta.2'};
const bad='DO_NOT_EXPORT',leaks=[bad,'192.0.2.1','token=private','GPS_999','/private/','WBS'+'Z'.repeat(14)];
const check=o=>leaks.forEach(marker=>assert(!JSON.stringify(o).includes(marker),'untrusted field in report'));
const protectedText=leaks.join(' ');
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
function screen(d,width,height) {
    const ui={debug:d,state:{},presentationEdit:()=>true};
    const buttons={},texts=[];
    const cv={
        textWidth:(s,size)=>s.length*size*.57, text:(s,x,y,size)=>{texts.push(s);assert(y<height);},
        roundRect:(x,y,w,h)=>assert(y+h<=height&&x+w<=width),fillRect:(x,y,w,h)=>assert(y+h<=height&&x+w<=width),
        target:(x,y,w,h,run,key)=>{buttons[key]=run;}
    };
    const show=()=>{texts.length=0;Support.developer(cv,ui,0,0,width,height,0);};
    show();buttons['debug.health']();show();
    assert(texts.some(s=>/QUICK REPORT\s+1 \/ 1\s+CRC32 [A-F0-9]{8}/.test(s)));
    assert(ui.state.debugQr);check(texts);assert(!texts.some(s=>s.endsWith('...')),texts.join('  '));
    buttons['debug.back']();show();buttons['debug.cluster']();show();
    assert(texts.some(s=>/CLUSTER REPORT\s+1 \/ [12]/.test(s)));check(texts);
    buttons['debug.back']();show();buttons['debug.report']();show();
    assert(texts.some(s=>/FULL SOFTWARE REPORT\s+1 \/ \d+/.test(s)));check(texts);
}
try{
    assert.strictEqual(Debug.checksum('123456789'),'CBF43926');
    // Reference from a separate local implementation at V5-L, mask 0.
    assert.strictEqual(digest(QR.encode('HZ 0.3.3-beta.2 ID8 active\nE1 W5 PROPERTY_READ')),
        'fc6a69f842249581c8f859f9aae472499fb24bd2274bf8b56522044a50e058a6');
    assert(QR.encode('a'.repeat(106)));assert.strictEqual(QR.encode('a'.repeat(107)),null);
    assert.strictEqual(QR.encode('bad\u0000'),null);
    const r02=require('./id8-r02-stall.json');
    const corrected=Debug.quick(r02), lines=corrected.lines.join(' ').replace(/\s+/g,' ');
    assert(!JSON.stringify(corrected).includes('reconnected'));
    for(const value of ['Cluster failed','HUD failed','layerRetry','Manual retries 0','Layer retries 4',
        'Reconnects 0','Last warning slowFrame','Warnings 5','Frames 24940','P95 33 ms','Max 1511 ms','Dropped 0'])
        assert(lines.includes(value),value+' in '+lines);
    assert.equal(r02.recovery,'reconnected','leave the original report intact');
    const stalled=Debug.shortCluster(r02).join(' ').replace(/\s+/g,' ');
    assert(stalled.includes('Allocated 6 / Released 6') && stalled.includes('Last rejection layer stalled'));
    let now=Date.UTC(2026,11,18),reports=0;
    const times=[];
    for(const platform of ['ID7','ID8']){
        const d=Debug.create({clock:()=>now,dir,spec,platform,isolated:true,active:()=>true});
        const timing=Debug.create({clock:()=>now,dir,spec,platform,isolated:true,active:()=>true});
        const support=Support.create(spec,dir,()=>now);
        for(const ms of [150,900,800,...Array(256).fill(8)]) {
            now+=ms;timing.frame(ms,true);support.frame(ms);
        }
        const session=timing.checkpoint();
        assert.equal(session.timeline.filter(e=>e.code==='slowFrame').length,1);
        assert.equal(session.metrics.p95,8);
        assert.equal(session.max,900);
        assert.equal(support.snapshot({}).performance.averageMs,15.05);
        timing.shutdown();
        const target=platform==='ID7'?'panel':'widget';
        const snap={connected:true,generation:platform,requestedTarget:target,
            phase:'waiting',hudPhase:'priority',mode:platform==='ID7'?'panel':'menu',retries:2,reconnects:3,
            allocations:12,releases:11,reason:'awaiting layer shown',design:'hez_twinpro',widget:'hez_racepro',
            targets:{[target]:{owner:'free',state:'idle',w:1088,h:480},hud:{w:800,h:480,state:'suspended',owner:'factory'}},
            lastDrawMs:10,lastHudMs:6,secret:protectedText,extra:[protectedText]};
        d.attachCluster(()=>snap);
        d.view('racepro','sensors',1600,520,'software',3,false,[()=>{},()=>{}]);
        for(let i=0;i<512;i++){
            now+=10;d.frame(i%256,true,{page:'sensors',kind:i?'steady':'startup'});
        }
        d.frame(7,false);
        const current=d.checkpoint(),m=current.metrics;
        assert.deepStrictEqual([m.samples,m.median,m.p95,m.p99,current.max,m.dropped,m.listeners],[256,127,243,253,255,1,2]);
        assert.equal(m.times.startup.n,1);assert.equal(m.times.sensors.n,512);
        const err=new TypeError('Cannot read property '+protectedText);
        err.stack='TypeError: '+protectedText+'\n    at Object.draw (/private/qm_sensors.js:33:4)\n    at drawSensorPage (/private/app.js:201:3)';
        d.event('exception',err,'setInterval');
        d.mark();
        const q=Debug.quick(d.checkpoint());check(q);
        assert(q.text.includes('PROPERTY_READ'));assert(q.text.includes('qm_sensors.js:33:4'));
        assert(q.lines.join(' ').includes('draw'));assert(q.lines.join(' ').includes('priority'));
        assert(q.lines.join(' ').includes(platform));
        screen(d,1278,442);screen(d,1136,384);
        for(const [stack,expected] of [
            [undefined,'No stack supplied'],[bad,'No frame lines'],
            ['Error\n    at process.callback (node:internal/timers:12:3)\n    at native','Runtime frames in sample'],
            ['Error\n    at native\n    at '+bad+' (/private/unknown.js:9:2)','Unrecognized frames'],
            ['Error\n    at native\n    at qm_sensors.js:10:1','qm_sensors.js:10:1']
        ]) {
            const safe=Debug.sanitize(Object.assign(new Error(protectedText),{stack}));
            const sample=JSON.parse(JSON.stringify(current));
            sample.lastError.error=safe;
            const quick=Debug.quick(sample);
            check(safe);check(quick);assert(quick.lines[5].includes(expected),quick.lines[5]);
        }
        assert.equal(Debug.sanitize(Object.defineProperty(new Error(),'stack',{get(){throw Error(bad);}})).stackKind,'Stack unavailable');
        const polluted=JSON.parse(JSON.stringify(current));
        Object.assign(polluted,{build:bad,mode:bad,renderer:bad,platform:bad,version:bad,session:bad});
        Object.assign(polluted.lastError.error,{fn:bad,code:bad,stack:[bad],stackKind:bad});
        Object.assign(polluted.clusterDetails,{phase:bad,hudPhase:bad,requestedTarget:bad});
        check(Debug.quick(polluted));check(Debug.shortCluster(polluted));
        const trace='    at '+bad+' (/private/hz_report_qr.js:123456:123456)';
        err.stack='TypeError\n'+Array(5).fill(trace).join('\n');
        for(let i=0;i<75;i++){now+=1500;d.event('exception',err,'setImmediate');}
        assert(!d.info().session.lastError.error.fn);
        for(let i=0;i<50;i++){
            const start=process.hrtime();
            const files=d.files(),qr=Debug.quick(d.checkpoint()),short=Debug.shortCluster(d.checkpoint());
            const matrix=QR.encode(qr.text);
            const dt=process.hrtime(start);times.push(dt[0]*1000+dt[1]/1e6);
            assert(matrix&&matrix.length===37);
            const session=JSON.parse(files[Debug.names[1]]).session;
            assert.equal(session.clusterDetails.allocations,12);assert.equal(session.clusterDetails.releases,11);
            assert.equal(session.clusterDetails.reconnects,3);assert.equal(session.clusterDetails.lastDrawMs,10);
            assert(session.timeline.length<=72&&session.marked.length<=16);
            check([files,qr,short]);reports++;
        }
        d.shutdown();assert(d.info().writable);
    }
    assert.equal(reports,100);
    times.sort((a,b)=>a-b);
    console.log('100 offline full + cluster + quick QR report cycles, two platforms, privacy and timing checks passed. Host median/p95/p99/max ms',
        [49,94,98,99].map(i=>times[i].toFixed(2)).join('/'));
}finally{
    if(path.dirname(dir)===path.resolve(os.tmpdir())&&/^hezified-quick-[\w-]+$/.test(path.basename(dir)))
        fs.rmSync(dir,{recursive:true,force:true});
}
