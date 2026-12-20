'use strict';
// Synthetic delayed replies through the production timer, expiry and CSV writer.
// This test never opens a vehicle transport. Real display arbitration is exercised
// separately by test_displays with the ID7 and ID8 renderer protocol fixtures.
const assert=require('assert').strict, fs=require('fs'), os=require('os'), path=require('path');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2] || 'dist/hezified');
const load=name=>require(path.join(stage,'source/javascript',name));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-rotation-'));
const clock=require('../tools/fixture_clock').createFixtureClock();
const timers=load('hz_timers'),{Diag}=load('kit/diag'),{DidReader}=load('kit/dids');
const freshness=load('qm_freshness'), log=load('qm_logger');
const {Freshness}=freshness;
freshness.Freshness=class extends Freshness {constructor(){super(Date.now);}};
const fixture={boost:120,baro:100,boostTarget:150,boostActual:145,iat:25,timing:4,hpfp:140,lpfp:5,egs:78,lambda:1.02};
let pending,feed,logger,source,delay=25,visible=true,shared=false,attempts=0,run=null,link;
const deny=()=>{attempts++;throw Error('unexpected transport');};
require('net').Socket.prototype.connect=deny;
require('dgram').createSocket=deny;
for(const api of [require('http'),require('https')])api.request=api.get=deny;
const dummy={unref(){}};
timers.create=()=>({
    later(fn,ms){
        if(fn.name!=='pollFuel')return dummy;
        assert(!pending);pending={fn,ms};return pending;
    },
    clear(h){if(h===pending)pending=null;},
    every(fn){if(fn.name==='feedLog')feed=fn;return dummy;},
    size:()=>0,close(){}
});
const draw=log.drawLogger;
log.drawLogger=function(cv,t,L,...args){logger=L;return draw(cv,t,L,...args);};
load('qm_cluster').start=(_,src)=>{
    source=src;
    return {needsLambda:()=>visible,stop(){},suspend(){}};
};
load('qm_share').state=()=>({shared});
Diag.prototype.init=async function(){this.available=true;link=this;return this;};
// A synthetic single-engine unit. Block any unexpected low-level call.
load('kit/twin_dme').prototype.on=()=>false;
Diag.prototype.physical=deny;
Diag.prototype.functional=async()=>[];
DidReader.prototype.monitor=async()=>null;
function advance(dt){
    if(!run)return clock.advance(dt);
    const end=Date.now()+dt;
    while(run.next<=end){
        clock.advance(run.next-Date.now());run.next+=100;
        const {lambda,freshness:f,mixturePaused}=source.data(false);
        if(lambda==null){
            run.blanks++;
            if(mixturePaused){
                assert.equal(f.lambda.status,'STALE');
                run.paused++;
            }
        }
        else{
            assert(!mixturePaused);
            assert.equal(lambda,fixture.lambda);
            assert.equal(f.lambda.status,'VALID');
            assert(f.lambda.ageMs>=0 && f.lambda.ageMs<3000);
        }
        const rows=logger.rec.rows;
        feed();
        if(logger.rec.rows>rows)run.meta.push(f);
    }
    clock.advance(end-Date.now());
}
const calls=[];
DidReader.prototype.value=async function(k){
    calls.push(k);advance(delay);
    if(fixture[k]!=null)this.pick[k]=0;
    return fixture[k] ?? null;
};
DidReader.prototype.read=async()=>{calls.push('ethanol');advance(delay);return 40;};
const app=headUnit(stage,{dataDir:dir,fresh:true,image(){},sets:{demo:'off',playLayout:'twinpro'}});
async function tab(i){await app.ctx.display.onTab(i);await app.loopFn();}
async function poll(){
    calls.length=0;
    const task=pending;pending=null;
    assert(task);advance(task.ms);await task.fn();assert(pending);
    assert.equal(calls.length,new Set(calls).size,'duplicate in '+calls);
    assert.equal(calls.includes('boostTarget'),calls.includes('boostActual'));
    await app.loopFn();
    source.data(true);
}
async function capture(page,ms,include,on){
    delay=25;visible=on;
    await tab(4);
    for(let i=0;i<3;i++)await poll();
    assert.equal(source.data(false).lambda,fixture.lambda);
    await tab(5);
    const selection=['boostActual','boostTarget','timing','hpfp','iat','egs'];
    if(include)selection.push('lambda');
    app.settings.set('logChannels',selection.join(','));
    if(!include){
        await app.loopFn();
        const offer=app.display.pageTargets.find(t=>t.key==='log.addLambda');
        assert(offer,'optional lambda before recording');
        if(ms===25 && !on && page===0){
            await offer.run();
            assert(logger.saved().includes('lambda'));
            logger.toggle('lambda');
            assert(!logger.saved().includes('lambda'));
        }
    }
    logger.start(false);
    assert(logger.rec);
    const {ch,file}=logger.rec;
    assert.deepEqual(new Set(ch),new Set(selection));
    await tab(page);
    delay=ms;
    run={start:Date.now(),next:Date.now()+100,meta:[],blanks:0,paused:0};
    let reads=0;
    while(Date.now()-run.start<25000){
        await poll();
        if(calls.includes('lambda'))reads++;
        const used=calls.filter(k=>!['baro','boost','egs'].includes(k)).length;
        assert(used<=(page===0?8:3),'over budget '+calls);
    }
    assert.equal(logger.rec.ch,ch);
    logger.stop();
    const {blanks,meta,paused}=run;run=null;
    const rows=fs.readFileSync(file,'utf8').trimEnd().split('\n').slice(1).map(line=>line.split(','));
    assert.equal(rows.length,meta.length);
    const demanded=include || on || page!==3;
    const saturated=!include && (page!==0 || ms===250);
    if(!demanded){
        assert(reads===0 && blanks>0 && paused===0,'hidden consumer');
    } else if(saturated){
        assert.equal(reads,0,'display borrowed a selected slot');
        assert(blanks>0 && blanks===paused,'capacity must be explicit');
    } else assert.equal(blanks,0,JSON.stringify({page,ms,include,on,blanks,reads}));
    // Match the acquisition clocks independently. A pair requires two fresh
    // cells on the same row, not a shared timestamp or a copied companion.
    const [actual,target,pair,count,maxGap]={
        25:[.45,.44,.39,14,3500],100:[.27,.23,.17,8,4800],250:[.21,.15,.08,6,6500]
    }[ms];
    const ai=ch.indexOf('boostActual')+2,ti=ch.indexOf('boostTarget')+2;
    const together=rows.filter(r=>r[ai]!==''&&r[ti]!=='').length/rows.length;
    assert(together>=pair,'fresh boost pair coverage '+together+' at '+ms);
    return ch.map((k,i)=>{
        let filled=0;
        const stamps=new Set();
        for(let n=0;n<rows.length;n++){
            if(rows[n][i+2]==='')continue;
            filled++;
            const entry=meta[n][k];
            assert.equal(entry.status,'VALID');
            assert(entry.ageMs>=0 && entry.ageMs<=(k==='iat'?2000:750));
            stamps.add(Number(rows[n][1])-entry.ageMs);
        }
        assert(stamps.size>=3,k+' starved');
        if(k==='boostActual'||k==='boostTarget'){
            const times=[0,...stamps,Number(rows[rows.length-1][1])];
            const gap=Math.max(...times.slice(1).map((t,i)=>t-times[i]));
            assert(stamps.size>=count && gap<=maxGap && filled/rows.length>=(k==='boostActual'?actual:target),
                JSON.stringify({k,page,ms,include,on,filled,unique:stamps.size,gap,together}));
        }
        if(k==='lambda'){
            assert(stamps.size<=reads+1,'at most one carry-in sample');
            if(ms===100 && (page===3 || page===4))assert(filled/rows.length>=.55,
                'lambda skipped after a 700 ms opportunity on '+page+' '+filled+'/'+rows.length);
            if(page===0)assert(filled/rows.length>=({25:.75,100:.53,250:.47})[ms],
                'lambda coverage at '+ms+' ms '+filled+'/'+rows.length);
        }
        return filled/rows.length;
    });
}
async function main(){
    try{
        app.start();
        for(let i=0;i<80&&!app.handlers.BTN_PAGE;i++)await new Promise(r=>setTimeout(r,50));
        assert(app.handlers.BTN_PAGE);
        await tab(0);
        for(let i=0;i<8;i++)await poll();
        assert.equal(source.data(false).egs,fixture.egs,'EGS first observed on a using page');
        await tab(4);
        for(let i=0;i<18;i++)await poll();
        for(const ms of [25,100,250]){
            for(const include of [false,true]){
                for(const on of [true,false])await capture(0,ms,include,on);
            }
            for(const page of [3,4,2]){
                await capture(page,ms,false,true);
                await capture(page,ms,false,false);
                await capture(page,ms,true,true);
            }
        }
        // A saturated first dashboard round can outlast its 1.5 s UI
        // heartbeat. Loss of that heartbeat does not undo a missed slot.
        delay=25;visible=false;await tab(4);
        for(let n=0;n<4;n++)await poll();
        assert.equal(source.data(false).lambda,fixture.lambda);
        await tab(5);
        app.settings.set('logChannels','boostActual,boostTarget,timing,hpfp,egs,iat');
        logger.start(false);assert(logger.rec);await tab(0);
        delay=400;
        await poll();
        assert(calls.length*delay>=1500 && !calls.includes('lambda'));
        clock.advance(3000);assert.equal(source.data(false).lambda,null);
        assert(source.data(false).mixturePaused,'missed center-only request must pause');
        logger.stop();assert(!source.data(false).mixturePaused);
        // A hidden/parked display and a shared link must not borrow recorder slots.
        delay=25;visible=true;await tab(5);
        app.settings.set('logChannels','boostActual,boostTarget,iat,timing,hpfp,egs');
        logger.start(false);assert(logger.rec);await tab(3);
        for(const hold of ['share','park']){
            shared=hold==='share';link.parkedSince=hold==='park'?Date.now():0;
            for(let i=0;i<9;i++){await poll();assert(!calls.includes('lambda'));}
            assert.equal(source.data(false).lambda,null);
            shared=false;link.parkedSince=0;
            for(let i=0;i<4;i++)await poll();
            // The recording still has no spare slot on Thermals.
            assert(source.data(false).mixturePaused);
            await tab(0);
            for(let i=0;i<6;i++)await poll();
            assert.equal(source.data(false).lambda,fixture.lambda);
            assert(!source.data(false).mixturePaused);
            await tab(3);
        }
        logger.stop();
        // The cluster report waits for an actual lift. Exercise the
        // production source even with a retained numeric but expired field.
        const pulls=load('qm_pull').PullCoach.prototype;
        const report=pulls.report, snapshot=Freshness.prototype.snapshot;
        const input={source:'Accelerator pedal',status:'VALID',ageMs:0};
        let travel=0;
        pulls.report=()=>({id:1,peak:1});
        Freshness.prototype.snapshot=function(...args){
            const v=snapshot.apply(this,args);
            v.throttle=travel;v.freshness.throttle={...input};
            return v;
        };
        try {
            const shown=()=>source.data(false).report!==null;
            assert(shown());
            travel=41;assert(!shown());
            travel=40;assert(shown());
            input.source='Throttle plate sensor';travel=0;assert(!shown());
            input.source='Engine pedal';assert(shown());
            input.status='STALE';assert(!shown());
            input.status='VALID';input.ageMs=751;assert(!shown());
            input.ageMs=0;assert(shown());
        }finally{
            pulls.report=report;Freshness.prototype.snapshot=snapshot;
        }
        assert.equal(attempts,0);
        console.log('Recording coverage, mixture demand, expiry and sharing across delayed replies passed.');
    }finally{
        app.shutdown();
        fs.rmSync(dir,{recursive:true,force:true});
    }
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
