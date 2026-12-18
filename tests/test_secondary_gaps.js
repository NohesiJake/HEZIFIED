'use strict';
// Directly exercise malformed and contradictory tile inputs independently
// of the upstream freshness filter. No telemetry, timers or vehicle services.
const assert=require('assert').strict,path=require('path');
const S=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/qm_secondary'));
const traces=[],labels=[];
const cv={polyline:p=>traces.push(p),textWidth:s=>s.length*8,
    text(s){labels.push(s);return s.length*8;},roundRect(){},strokeRoundRect(){},fillRect(){},line(){}};
const rect={x:0,y:0,w:500,h:200},t={text:'#fff',dim:'#999'};
function tile(fields){
    labels.length=0;
    S.stat(cv,t,{zoneColor:()=>t.text},rect,{label:'Fuel pressure',unit:'bar',...fields});
    assert(!labels.includes('undefined')&&!labels.includes('null'));
    return labels;
}
for(const series of [[1,2,,4,5],[1,2,null,4,5],[1,2,NaN,4,5],[1,2,Infinity,4,5]]){
    traces.length=0;
    S.trace(cv,series,'#fff',0,0,100,100);
    assert.deepEqual(traces.map(row=>row.map(p=>p[0])),[[0,25],[75,100]],'history gap bridged');
}
for(const status of ['STALE','INVALID','UNAVAILABLE','UNSUPPORTED']){
    const out=tile({value:85,text:'85',status});
    assert(out.includes('--')&&out.includes(status)&&!out.includes('85'),status);
}
assert(tile({value:null,text:'82'}).includes('--'));
assert(tile({value:0,text:'0',status:'VALID'}).includes('0'));
assert(tile({value:0,text:'0',zones:[{from:0,to:3,color:'crit'}]}).includes('CHECK'));
assert(tile({value:null}).includes('--'));
assert(tile({value:85,status:'VALID'}).includes('85'));
assert(tile({value:4,text:'4.0',status:'VALID'}).includes('4.0'));
console.log('Secondary tiles passed four gap types, blocked statuses, absent text, valid zero and warning priority.');