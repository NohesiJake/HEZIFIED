'use strict';
const assert=require('assert').strict;
const {memoryTrend}=require('../tools/dev04_limits');
const m=1048576;
const sample=(idx,slope=0)=>({
    elapsedMs:idx*60000,
    memory:{heapUsed:m*(20+Math.min(idx,30)+slope*idx/60),external:m*3,arrayBuffers:m*2,rss:m*(190+idx%9)},
    renderer:{heapBytes:m*10},projection:{heapUsed:m*7}
});
const rows=Array.from({length:240},(_,i)=>sample(i+1));
assert(memoryTrend(rows).passed,'stable after warm-up');
assert.throws(()=>memoryTrend(rows.slice(1)));
for(const k of ['app','external','buffers','renderer','projection','processRss']){
    const leak=rows.map((_,i)=>{
        const row=sample(i+1),delta=m*25*i/60;
        if(k==='app')row.memory.heapUsed+=delta;
        if(k==='external')row.memory.external+=delta;
        if(k==='buffers')row.memory.arrayBuffers+=delta;
        if(k==='renderer')row.renderer.heapBytes+=delta;
        if(k==='projection')row.projection.heapUsed+=delta;
        if(k==='processRss')row.memory.rss+=delta;
        return row;
    });
    const trend=memoryTrend(leak);
    assert(!trend.passed&&!trend.metrics[k].passed);
}
const low=memoryTrend(rows.map((_,i)=>sample(i+1,1.1)));
assert(low.metrics.app.deltaMiB<4&&!low.passed,'steady drift inside the window limit');
const invalid=rows.slice();invalid[67]=sample(68,NaN);
assert.throws(()=>memoryTrend(invalid));
console.log('Desktop post-GC guard checks passed warmup, missing data, six growth series and slow drift');

const {nextSample}=require('../tools/dev04_limits');
const fractional=1200.000021;
let drift=fractional;
for(let k=0;k<24;k++)drift+=25000;
assert(drift<fractional+600000,'fixture must reproduce the extra final checkpoint');
for(const [period,total] of [[3000,12],[25000,24],[60000,240]]){
    for(const start of [0,fractional,92185.589201]){
        for(let i=0;i<total-1;i++)assert.equal(nextSample(start,period,total*period,i),start+(i+1)*period);
        assert.equal(nextSample(start,period,total*period,total-1),Infinity);
        assert.equal(nextSample(start,period,total*period,total),Infinity);
    }
}
