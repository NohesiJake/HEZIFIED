'use strict';
// Runs only in the endurance test's worker. The synthetic renderer clock
// never changes the app runner's wall clock or deadline.
const assert=require('assert').strict;
const {parentPort,workerData}=require('worker_threads');
assert(parentPort && workerData && workerData.offlineRecovery);
const id=workerData.id, id7=id==='ID7';
assert(id7 || id==='ID8');
assert(global.gc,'Endurance requires --expose-gc');
let attempts=0;
const deny=()=>{attempts++;throw Error('Unexpected renderer transport');};
require('net').Socket.prototype.connect=deny;
require('dgram').createSocket=deny;
for(const api of [require('http'),require('https')])api.get=api.request=deny;
const {harness,active}=require('../tests/test_displays');
const target=id7?'panel':'widget',count=id7?3:1;
const h=id7?harness({clusterTheme7:'hez_phantom'},'map:1088x480 panel:1920x720'):
    harness({clusterMode:'menu',clusterWidget:'on',clusterDesign:'hez_phantom'},'widget:2240x896');
const steps=()=>{for(let i=0;i<5;i++)h.step();};
const layers=()=>Array.from(h.cr.layers.values()).filter(l=>l.target===target).length;
function confirm(){
    h.cr.target(target,'shown','us',{rendering:'verified'});
    steps();
    const d=h.app.diagnostics();
    assert.equal(layers(),count);assert.equal(d.phase,'shown');assert.equal(d.shown,count);
    assert.equal(active(),1);
}
let cycles=0, released=0;
function collect(){
    if(global.gc){global.gc();global.gc();}
    const d=h.app.diagnostics(),m=process.memoryUsage();
    return {cycles,priorityYields:released,allocated:d.allocations,released:d.releases,
        disconnects:d.disconnects,reconnects:d.reconnects,retries:d.retries,layerRetries:d.layerRetries,
        phase:d.phase,layers:layers(),timers:active(),attempts,heapBytes:m.heapUsed,externalBytes:m.external};
}
parentPort.on('message',msg=>{
    if(msg.stop){
        h.stop();
        assert.equal(active(),0);assert.equal(layers(),0);
        const result=collect();
        assert.equal(result.allocated,result.released);assert.equal(result.attempts,0);
        parentPort.postMessage(result);parentPort.close();return;
    }
    const start=performance.now();
    h.prefs[id7?'clusterTheme7':'clusterDesign']='hez_'+msg.layout;
    h.data.playLayout=msg.layout;
    steps();confirm();
    h.cr.target(target,'suspended','stock');steps();
    assert.equal(layers(),0,'must yield to the factory display');released++;
    confirm();
    h.cr.disconnectNative();
    assert(!h.app.diagnostics().connected);
    h.cr.readyNative();steps();confirm();
    cycles++;
    const elapsedMs=performance.now()-start;
    const d=h.app.diagnostics();
    assert.equal(d.reconnects,cycles);assert.equal(d.disconnects,cycles);
    assert.equal(attempts,0);
    assert.equal(d.retries,0);
    assert(!h.logs.some(m=>/cluster: frame: .*(Error|TypeError|ReferenceError)/.test(m)));
    // Retain counters only, not test instrumentation from earlier cycles.
    h.logs.length=h.calls.length=h.cr.frames.length=h.cr.created.length=0;
    parentPort.postMessage({...collect(),elapsedMs,layout:msg.layout});
});
