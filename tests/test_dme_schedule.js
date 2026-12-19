'use strict';
// Only the transport, software identity and clock are synthetic. Run the
// production selection, admission, channel, byte decoder and expiry code.
const assert=require('assert').strict, path=require('path');
const load=k=>require(path.resolve(process.argv[2]||'dist/hezified','source/javascript',k));
const S=load('hz_schedule'), D=load('hz_dme_channels'), {DidReader}=load('kit/dids');
const {Freshness,TTL}=load('qm_freshness'), {Diag}=load('kit/diag');
const fixture={sgbdIndex:'fixture',hw:'test',sw:'test',calibration:'test',tuneState:'stock'};
const payload={'4436':[19,136],'4201':[100,0],'4A36':[1],'554C':[252]};
const groups=[['oilPressure'],['knock'],['knockRetard'],['oilPressure','knock'],
    ['oilPressure','knockRetard'],['knock','knockRetard'],D.fields];
let rounds=0,admitted=0,denied=0;
function harness(needs,latency=10){
    const row={...fixture}, id={...fixture,present:true,family:'B58',address:18};
    const state={t:0,calls:[],seen:{},values:{},id,active:true};
    for(const key of needs){row[key]=true;state.seen[key]=[];}
    const clock=()=>state.t, f=state.f=new Freshness(clock);
    const reader=new DidReader({physical:async(ecu,sid,body,timeout,accept,opts)=>{
        assert.equal(ecu,18);assert.equal(sid,0x22);
        assert.equal(timeout,body[0]===0x42?250-latency:250);
        assert.deepEqual(opts,{maxRetries:0,callTimeoutMs:timeout,hardTimeoutMs:timeout,pendingTimeoutMs:timeout});
        const k=Buffer.from(body).toString('hex').toUpperCase();
        state.calls.push(k); state.t+=latency;
        if(state.onRead)state.onRead(k);
        const reply=[0x62,...body,...payload[k]];
        assert(accept(reply));
        return reply;
    }});
    const channels=D.create(reader,clock,(k,v,status,src,at)=>{
        state.values[k]=v;
        if(v===null)f.fail(k,status,src);
        else{
            assert.equal(status,'VALID');
            f.update(k,v,src,{at});
            state.seen[k].push(at);
        }
    },()=>id,{B58:[row],S58:[]});
    state.sample=()=>f.snapshot(state.values);
    state.tick=async(base,ctx,extra=[])=>{
        const original=base.slice(), keys=S.select(base,ctx);
        const actual=keys.concat(ctx.egs && ctx.fuelRound%4===0?['egs']:[],extra);
        const spare=S.spare(actual), count=state.calls.length;
        const before=actual.slice();
        // One response per selected slot, two for pairs. Existing requests
        // are always first, including any gearbox fallback.
        const used=actual.reduce((n,k)=>n+(['load','boostCtl'].includes(k)?2:1),0);
        state.t+=latency*used;
        await channels.dashboard(base,ctx,actual,()=>state.active);
        const reads=state.calls.slice(count);
        assert.deepEqual(base,original);
        assert.deepEqual(S.select(base,ctx),keys);
        assert.deepEqual(actual,before);
        assert(reads.length<=spare);
        if(reads.length===2)assert.deepEqual(reads,['4436','4201']);
        if(reads.length===1 && state.active && id.tuneState==='stock')assert(['4A36','554C'].includes(reads[0]));
        state.t+=S.DASH_WAIT_MS;
        rounds++;
        return spare;
    };
    return state;
}
const context=(round,allowed=()=>false,egs=false,phase=1)=>({
    dashboard:true,available:true,ethanol:true,pressure:true,round,fuelRound:round+phase,allowed,egs
});
async function exercise(bank,pedal,ethanol,missing,needs,egs=false,phase=1){
    const allowed=k=>k==='throttle'?!pedal:k==='ethanol'?ethanol:!missing.includes(k);
    const base=bank.concat(['iat','lambda','throttle'].filter(allowed)), h=harness(needs);
    let one=0,two=0;
    for(let n=0;n<64;n++){
        const slots=await h.tick(base,context(n,allowed,egs,phase));
        one+=slots>=1;two+=slots>=2;
    }
    if(!missing.length && !egs){
        assert.equal(one,pedal?(ethanol?8:16):0);
        assert.equal(two,0);
        assert.equal(h.calls.length,0);
    }
    if(needs.length===3)assert.equal(h.calls.length,0);
    if(!h.calls.length){
        denied++;
        for(const k of needs){
            assert.equal(h.sample()[k],null);
            assert.equal(h.f.state(k).source,'DME capacity');
        }
        return false;
    }
    admitted++;
    for(const k of needs){
        const times=h.seen[k];
        assert([32,64].includes(times.length));
        if(needs.length===2)assert.equal(times.length,32);
        for(let i=1;i<times.length;i++)assert(times[i]-times[i-1]<TTL[k]);
        assert.notEqual(h.sample()[k],null);
    }
    return true;
}
(async()=>{
    assert.equal(S.DASH_WAIT_MS,400);
    // Exercise the shared transport's BUSY and pending behavior with an
    // isolated in-memory signal object. Never initialize a vehicle provider.
    for(const mode of ['busy','pending','sleep']){
        let sends=0,accepted=0;
        const link=new Diag({call:async(_p,_m,_data,ms)=>{
            assert.equal(ms,250);sends++;
            if(mode==='busy')return 'BUSY';
            link.emit('frame',{ecu:18,uds:[0x7F,0x22,0x78]});
            return 'REQUEST_PENDING';
        }},{info(){}});
        link.p={};link.quiet=true;link.busyMs=1;
        if(mode==='sleep')link.parkedSince=Date.now()-3600000;
        const id={...fixture,present:true,address:18,family:'B58'};
        const ch=D.create(new DidReader(link),()=>0,(k,v)=>{if(v!==null)accepted++;},
            ()=>id,{B58:[{...fixture,knock:true}],S58:[]});
        await ch.dashboard([],context(0),[],()=>true);
        await ch.dashboard([],context(1),[],()=>true);
        assert.equal(sends,mode==='sleep'?0:1,mode);
        assert.equal(link.listenerCount('frame'),0);
        assert.equal(link.busy,0);assert.equal(accepted,0);
    }
    for(const key of D.fields)assert.equal(TTL[key],1000);
    // All 32 original pressure/ethanol/pedal cases, all seven group choices.
    // Repeat with the gearbox occupying either phase of the four-round timer.
    for(const bank of [[],['boost']])for(const pedal of [false,true])for(const ethanol of [false,true])
    for(const missing of [[],['iat'],['lambda'],['iat','lambda']])
    for(const needs of groups)for(const phase of [0,1,2])
        await exercise(bank,pedal,ethanol,missing,needs,phase!==0,phase);
    // A sparse rotation with the boost pair disabled can safely use both
    // phases. Force the pressure pair onto the non-EGS phase in both orders.
    for(const needs of groups)for(const phase of [1,2]){
        const accepted=await exercise(['boost'],true,false,['iat','boostCtl','hpfp','lpfp'],needs,true,phase);
        assert.equal(accepted,needs.length<=2);
    }
    assert(admitted>0 && denied>0);
    const h=harness(['oilPressure']);
    await h.tick(['lambda'],context(0));
    assert.equal(h.sample().oilPressure,4);
    await h.tick(['lambda'],context(1),['egs']);
    assert.equal(h.sample().oilPressure,null,'lost capacity clears the previous pair immediately');
    assert.equal(h.calls.length,2);
    await h.tick(['lambda'],context(2));
    assert.equal(h.sample().oilPressure,4);
    for(const patch of [{stopped:true},{shared:true},{pulling:true},{recording:true},{available:false},
        {dashboard:false},{round:NaN},{fuelRound:-1},{allowed:null,dashboard:false}]){
        const before=h.calls.length;
        await h.tick([], {...context(3),...patch});
        assert.equal(h.calls.length,before);
    }
    h.active=false;await h.tick([],context(4));assert.equal(h.calls.length,4);
    h.active=true;h.onRead=()=>{h.id.tuneState='modified';};
    await h.tick([],context(5));assert.equal(h.calls.length,5,'no second read after tune change');
    assert.equal(h.sample().oilPressure,null);
    // The slot plan cannot guarantee wire timing. Slow replies must age out
    // on the original clock, even if the elapsed time falls between rounds.
    const slow=harness(['knock','knockRetard'],80);
    await slow.tick(['boost','lambda'],context(0));assert.equal(slow.sample().knock,1);
    await slow.tick(['boost','lambda'],context(1));assert.equal(slow.sample().knock,null);
    assert.equal(slow.f.state('knock').status,'STALE');
    assert.equal(slow.sample().knockRetard,-1.5);
    const late=harness(['oilPressure'],125);
    await late.tick([],context(0));assert.equal(late.sample().oilPressure,null);
    assert.equal(late.calls.length,2);
    await late.tick([],context(1));assert.equal(late.calls.length,2,'failed pair backs off');
    console.log('Production rotation:',admitted+denied,'configurations,',admitted,'admitted,',denied,
        'capacity refusals,',rounds,'rounds. Original limits, fairness, latency, guards and expiry passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
