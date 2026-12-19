'use strict';
// Desktop regression guard rails, not a head-unit budget. Allow 30 minutes
// for lazy loading, JIT and first visits. Compare robust windows and also
// check the slope over all remaining minute marks. Keep raw data available.
const assert=require('assert').strict;
const metrics={
    app:[r=>r.memory.heapUsed,4,1],
    external:[r=>r.memory.external,16,4],
    buffers:[r=>r.memory.arrayBuffers,16,4],
    renderer:[r=>r.renderer.heapBytes,2,.5],
    projection:[r=>r.projection.heapUsed,2,.5],
    processRss:[r=>r.memory.rss,64,16]
};
const round=x=>Number(x.toFixed(4));
function median(values){
    const a=values.slice().sort((x,y)=>x-y),mid=a.length/2;
    return (a[mid-1]+a[mid])/2;
}
function memoryTrend(rows){
    assert.equal(rows.length,240);
    const data=rows.slice(30),n=data.length;
    const t=data.map(row=>row.elapsedMs/3600000);
    const mean=t.reduce((s,v)=>s+v,0)/n;
    const ss=t.reduce((s,v)=>s+(v-mean)**2,0);
    assert(ss>0);
    const result={warmupMinutes:30,windowMinutes:30,metrics:{},passed:true};
    for(const [key,[get,deltaLimit,slopeLimit]] of Object.entries(metrics)){
        const values=data.map(row=>get(row)/1048576);
        assert(values.every(v=>Number.isFinite(v)&&v>=0),key);
        const first=median(values.slice(0,30)),last=median(values.slice(-30));
        const delta=last-first,slope=values.reduce((s,v,i)=>s+(t[i]-mean)*v,0)/ss;
        const passed=delta<=deltaLimit&&slope<=slopeLimit;
        result.metrics[key]={firstMiB:round(first),lastMiB:round(last),deltaMiB:round(delta),
            slopeMiBPerHour:round(slope),deltaLimit,slopeLimit,passed};
        if(!passed)result.passed=false;
    }
    return result;
}
// Reserve one final checkpoint. Cumulative additions to a fractional
// performance.now() can otherwise schedule the last observation twice.
function nextSample(start,period,duration,completed) {
    const index=completed+1;
    return index*period<duration ? start+index*period : Infinity;
}
module.exports={memoryTrend,nextSample};
