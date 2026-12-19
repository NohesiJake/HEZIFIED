'use strict';
// Independent offline renderer-fault trials. Production deadlines use the
// unmodified process.hrtime clock. The service, its events and targets are
// entirely in memory. This cannot measure transport or physical visibility.
const {parentPort,workerData}=require('worker_threads');
const {performance}=require('perf_hooks');
const assert=require('assert').strict;
assert(parentPort && workerData && workerData.offlineRecovery && global.gc);
const {id}=workerData;
assert(id==='ID7'||id==='ID8');
let attempts=0,cycles=0;
const deny=()=>{attempts++;throw Error('Unexpected transport in fault trial');};
require('net').Socket.prototype.connect=deny;
require('dgram').createSocket=deny;
for(const api of [require('http'),require('https')])api.get=api.request=deny;
const {harness,active}=require('../tests/test_displays');
const now=()=>performance.now(),round=n=>Number(n.toFixed(3));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const targets=require('../tests/id8-r02-stall.json').clusterDetails.targets;
const offers=Object.entries(targets).map(([k,t])=>k+':'+t.w+'x'+t.h).join(' ');
async function trial(){
    const panel=id==='ID7';
    const h=panel?harness({clusterTheme7:'hez_phantom'},'map:1088x480 panel:1920x720'):
        harness({clusterWidget:'on',clusterMode:'menu',clusterDesign:'hezified',hud:'on'},offers);
    const step=()=>{h.step();h.step();h.step();};
    const diag=()=>h.app.diagnostics(),size=()=>h.cr.layers.size;
    const late=refs=>{for(const ref of refs)h.cr.event({ev:'layer',ref,state:'shown'});};
    const stall=refs=>{for(const ref of refs)h.cr.event({ev:'layer',ref,state:'stalled'});};
    const start=now(),result={id};
    try{
        if(panel){
            step();h.cr.target('panel','shown','us',{rendering:'verified'});step();
            assert.equal(size(),3);assert.equal(diag().shown,3);
            const refs=[...h.cr.layers.keys()],lost=now();
            stall([refs[0]]);assert.equal(size(),0,'failed panel must be withdrawn synchronously');
            result.releaseMs=round(now()-lost);
            late(refs);
            // Panel ownership is never reacquired by an automatic layer retry.
            while(now()-lost<5000){
                await pause(200);h.step(200);
                assert.equal(size(),0);assert.equal(diag().layerRetries,0);
            }
            result.heldMs=round(now()-lost);
            h.cr.target('panel','waiting','stock');assert.match(h.app.retry(),/priority/);
            h.cr.target('panel');assert.match(h.app.retry(),/Reconnecting/);
            step();h.cr.target('panel','shown','us',{rendering:'verified'});step();
            assert.equal(size(),3);assert.equal(diag().shown,3);assert.equal(diag().retries,1);
        }else{
            h.acknowledge(false);
            h.step();
            assert.equal(size(),2);
            const refs=[...h.cr.layers.keys()];
            stall(refs);assert.equal(diag().layerAcks,0);assert(!h.app.health().ok);
            assert.equal(diag().initialStalls,2);
            // Allow the application to process every tick, including duplicate
            // stalls. Time from before the check bounds when the retry can run.
            let lastTick=now();
            while(size()){
                assert(now()-start<12000,'first pixels deadline not enforced');
                await pause(125);
                if(now()-start<2000)stall(refs);
                lastTick=now();h.step(125);
                assert.equal(diag().layerAcks,0);assert(!h.app.health().ok);
            }
            assert(now()-start>=2999);
            result.releaseMs=round(now()-start);
            assert.equal(diag().releases,2);
            late(refs);assert(!h.app.health().ok);
            while(size()!==2){
                assert(now()-lastTick<30000,'bounded retry missing');
                await pause(125);h.step(125);
                assert(!h.app.health().ok);
            }
            result.retryMs=round(now()-lastTick);
            assert(result.retryMs>=14999,'retried before the cooldown elapsed');
            assert.equal(diag().layerRetries,2);assert.equal(diag().retries,0);
            assert.equal(diag().reconnects,0);
            const current=[...h.cr.layers.keys()];
            assert(current.every(r=>!refs.includes(r)));
            late(refs);assert.equal(diag().layerAcks,0);
            late(current);assert(!h.app.health().ok,'layer status alone is insufficient');
            h.acknowledge(true);
            for(const t of ['widget','hud'])h.cr.target(t,'shown','us',{rendering:'verified'});
            step();assert(h.app.health().ok);
            h.cr.target('hud','suspended','stock');h.step();
            assert(![...h.cr.layers.values()].some(l=>l.target==='hud'));
        }
        result.elapsedMs=round(now()-start);
    }finally{h.stop();}
    const d=diag();
    assert.equal(active(),0);assert.equal(d.allocations,d.releases);assert.equal(attempts,0);
    cycles++;
    return {...result,cycles,timersRemaining:active(),attempts,allocated:d.allocations,released:d.releases,
        retries:d.retries,layerRetries:d.layerRetries,disconnects:d.disconnects,reconnects:d.reconnects};
}
parentPort.on('message',async msg=>{
    const result=msg.stop?{cycles,attempts}:await trial();
    global.gc();global.gc();
    parentPort.postMessage({...result,heapBytes:process.memoryUsage().heapUsed});
    if(msg.stop)parentPort.close();
});
