'use strict';
// Isolated synthetic logger fixture. Run with node test_auto_gap.js <stage>.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const get=name=>require(path.resolve(process.argv[2],'source/javascript',name));
const {Logger}=get('qm_logger'),{PullCoach}=get('qm_pull'),power=get('hz_powertrain');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dev06-test-gap-'));
const sources=['Accelerator pedal','Engine pedal'];
let runs=0;
for(const source of sources)for(const quality of ['on','off']){
    function input(ageMs=0,src=source,throttle=100,status='VALID'){
        return {throttle,rpm:5200,speed:80,freshness:{throttle:{ageMs,status,source:src},rpm:{ageMs:0,status:'VALID',source:'Vehicle signal'}}};
    }
    function session(){
        const catalog=power.create(),cfg={logAuto:true,logAutoRpm:4000,logChannels:'rpm,pedal',logQuality:quality};
        catalog.observe(input());
        const opts={dir:fs.mkdtempSync(path.join(dir,'case-')),powertrain:catalog,settings:{get:k=>cfg[k],set:(k,v)=>{cfg[k]=v}},log:{info(){},warn(){}},usbRoot:dir,mono:()=>0};
        const L=new Logger(opts),P=new PullCoach(opts),t=Date.now();
        function feed(n,d){L.feed(d,{num:3},t+100*n);P.feed(d,3,t+100*n)}
        runs++;
        return {L,P,cfg,feed};
    }
    {
        const {L,P,feed}=session();
        feed(0,input(800));assert(!L.rec&&!P.active());
        for(let n=1;n<=120;n++){
            feed(n,input(n===61?800:100));
            if(n===61)assert(L.rec&&L.rec.auto&&!P.active(),'keep file, end pull');
        }
        L.stop();
        const csv=fs.readdirSync(L.dir).filter(f=>f.endsWith('.csv'));
        assert.equal(csv.length,1);
        const [header,...rows]=fs.readFileSync(path.join(L.dir,csv[0]),'utf8').trimEnd().split('\n');
        const col=header.split(',').indexOf('pedal_pct');
        assert(col>=0);assert.equal(rows.length,120);
        assert.deepEqual(rows.map((row,i)=>row.split(',')[col]===''?i:-1).filter(i=>i>=0),[60]);
        if(quality==='on')assert(rows[60].includes('pedal=STALE')&&!rows[60].includes('pedalSource='));
    }
    for(const bad of [input(900,sources.find(v=>v!==source)),input(0,sources.find(v=>v!==source)),input(0,'Throttle plate sensor'),input(800,'unknown'),input(-1),input(800,source,150),input(NaN),input(900,source,null),input(800,source,100,'INVALID'),input(2000),{rpm:5200,throttle:100}]){
        const {L,feed}=session();feed(0,input());feed(1,input(800));feed(2,bad);
        assert(!L.rec,'hard stop on changed, invalid or expired input');
    }
    {
        const {L,feed}=session();feed(0,input());
        for(let n=1;n<20;n++){feed(n,input(800));assert(L.rec)}
        feed(20,input(800));assert(!L.rec,'frozen age must expire');
    }
    {
        const {L,feed}=session();feed(0,input(700));feed(12,input(1900));assert(L.rec);
        feed(13,input(0));assert(!L.rec,'measure the limit from acquisition, including after a delayed tick');
    }
    {
        const {L,feed,cfg}=session();feed(0,input());cfg.logAuto=false;feed(1,input(800));assert(!L.rec);
    }
    {
        const {L,feed}=session();feed(0,input());feed(1,input(800));feed(25,input());assert(!L.rec,'do not silently bridge an expired gap');
    }
    {
        const {L,feed}=session();feed(0,input());for(let n=1;n<=50;n++)feed(n,input(0,source,0));
        assert(L.rec);feed(51,input(0,source,0));assert(!L.rec,'normal tail still applies');
    }
}
fs.rmSync(dir,{recursive:true,force:true});
console.log(runs+' scenarios passed across two pedal sources and both CSV quality settings.');
