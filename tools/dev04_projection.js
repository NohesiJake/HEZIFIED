'use strict';
// Isolate the gallery's drawing and smoothing setup from the application.
// Measure actual placement, text checks and software playback on the host.
const {parentPort,workerData}=require('worker_threads');
const assert=require('assert').strict;
assert(parentPort && workerData && global.gc);
const {id}=workerData;
let attempts=0;
const deny=()=>{attempts++;throw Error('Unexpected gallery transport');};
require('net').Socket.prototype.connect=deny;
require('dgram').createSocket=deny;
for(const api of [require('http'),require('https')])api.get=api.request=deny;
const {draw,load,d,o}=require('./telemetry_gallery');
const hold=load('qm_hold');
hold.setOn(true);
let frames=0;
function sample(layout){
    const start=performance.now();
    const {screen,labels}=draw(id,layout,d,o,true);
    const elapsedMs=performance.now()-start;
    assert(labels.includes('SET')&&labels.includes('KNOCK'));
    frames++;
    return {layout,elapsedMs,width:screen.w,height:screen.h,labels:labels.length};
}
parentPort.on('message',msg=>{
    const projection=msg.stop?{}:sample(msg.layout);
    global.gc();global.gc();
    assert.equal(attempts,0);
    const m=process.memoryUsage();
    parentPort.postMessage({...projection,frames,attempts,heapUsed:m.heapUsed,external:m.external});
    if(msg.stop)parentPort.close();
});
