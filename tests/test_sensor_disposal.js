'use strict';
// Delayed work on the previous page is separate from a new page's lifetime.
const assert=require('assert').strict,path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=k=>require(path.join(stage,'source/javascript',k));
const sensors=load('qm_sensors'),{Recorder}=load('kit/record'),G=load('kit/gauges');
const units={P:v=>v,T:v=>v,V:v=>v,pU:'psi',tU:'C',vU:'mph',render(){}};
function capture(data,page=0) {
    const cv=new Recorder(1600,520), labels=[],text=cv.text.bind(cv);
    cv.text=function(label,...a){labels.push(String(label));return text(label,...a);};
    sensors.draw(cv,{text:'#ffffff',dim:'#aaaaaa'},G,data,{page},null,units);
    return labels;
}
const values={rpm:6789,speed:0,boost:34,gear:2,freshness:{
    rpm:{status:'STALE',ageMs:5000},speed:{status:'VALID',ageMs:0},gear:{status:'INVALID'},
    boost:{status:'UNAVAILABLE'},powerCalc:{status:'VALID',ageMs:-1}}};
const labels=capture(values);
assert(!labels.some(v=>v.includes('6789')||v.includes('34.00')||v.includes('-1 ms')),'expired or untrusted values shown');
assert(labels.includes('0 mph') && labels.includes('STALE'));
assert(labels.some(v=>v.startsWith('1 valid ')));
for(const d of [undefined,null,{rpm:-1,freshness:{rpm:{status:'VALID'}}},
    {speed:Infinity,freshness:{speed:{status:'VALID',ageMs:Infinity}}},
    {boost:NaN,freshness:{boost:{status:'VALID',ageMs:'old'}}},
    {gear:5,freshness:{gear:{status:'VALID',ageMs:-4}}},
    {rpm:2345,freshness:{rpm:{status:'VALID',ageMs:2100}}},
    {rpm:2345,freshness:{rpm:{status:'VALID',ageMs:{}}}},
    {rpm:2345,freshness:{rpm:{status:'PRIVATE',source:{},ageMs:Symbol()}}}]) {
    for(let page=0;page<6;page++){
        const lines=capture(d,page);
        assert(!lines.some(v=>/NaN|Infinity|PRIVATE|2345|\[object|^-1 rpm/.test(v)));
        assert(lines.some(v=>v.startsWith('0 valid ')));
    }
}
console.log('Sensor absence, inconsistent age/status, zero preservation and malformed metadata across all six pages passed');
