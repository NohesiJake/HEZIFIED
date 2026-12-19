'use strict';
// Presentation-only fixture. No controls are activated and no renderer is started.
const assert = require('assert').strict, path = require('path');
const screen = require(path.resolve(process.argv[2] || 'dist/hezified', 'source/javascript/hz_cluster_page'));
const shown = { state:'shown', owner:'renderer', w:1920, h:720 };
function fixture(platform, changes, state={}, options={}) {
    const target=platform==='ID7'?'panel':'widget';
    const d=Object.assign({generation:platform, connected:true, client:true, phase:'shown',
        requestedTarget:target, output:target, targetShown:true, shown:1, created:1, expected:1,
        targets:{[target]:shown}, hudPhase:'off'}, changes);
    let reads=0;
    const lines=[];
    screen.draw({text:s=>lines.push(s),roundRect(){}},{
        state,platform:()=>platform,clusterDiagnostics:()=>{ reads++;return d; },
        settings:{get:()=>!options.inactive},stopAll:()=>!!options.held
    },0,0,1300,450,()=>{},(_,v)=>v);
    assert.equal(reads,1,'read two different snapshots');
    return {lines,banner:lines[2]};
}
for(const p of ['ID7','ID8']){
    const target=p==='ID7'?'panel':'widget';
    const active=fixture(p,{});
    assert.equal(active.banner,'Renderer reports shown');
    assert.equal(fixture(p,{}, {clusterAction:'Old action',clusterActionUntil:1}).banner,active.banner,'expired action masked the current phase');
    assert.equal(fixture(p,{}, {clusterAction:'Retry requested',clusterActionUntil:Date.now()+5000}).banner,'Retry requested');
    assert(active.lines.some(v=>v.includes('Visibility unconfirmed')));
    assert(active.lines.some(v=>v.includes('Ownership granted')));
    assert(fixture(p,{phase:'occupied'}).lines.some(v=>v.includes('Ownership denied')));
    const pending=fixture(p,{targets:{[target]:{...shown,rendering:'checking'}}});
    assert(pending.banner.includes('Waiting for the cluster'));
    assert(!pending.lines.some(v=>v.includes('Ownership granted')));
    assert(!fixture(p,{phase:'submitted'}).lines.some(v=>p==='ID7' && v.includes('widget menu')));
    const denied=fixture(p,{phase:'priority'},{clusterAction:'Retry requested',clusterActionUntil:Date.now()+5000});
    assert.equal(denied.banner,'Factory display has priority');
    assert(denied.lines[3].includes('Wait for BMW'));
    const stalled=fixture(p,{phase:'stalled',hudPhase:'stalled',shown:0,targetShown:false},
        {clusterAction:'Retry requested',clusterActionUntil:Date.now()+5000});
    assert.equal(stalled.banner,'Renderer link delayed');
    assert(stalled.lines[3].includes('Frames pending'));
    assert(!stalled.lines.some(v=>v.includes('Renderer reports shown')));
    const opposite=p==='ID7'?'ID8':'ID7';
    for(const generation of ['conflict',opposite]){
        const mismatch=fixture(p,{generation},{clusterAction:'Retry requested',clusterActionUntil:Date.now()+5000});
        assert.equal(mismatch.banner,'Display platform mismatch');
        assert(mismatch.lines[1].includes('conflict'));
    }
    for(const changes of [{connected:false},{output:'none'},{output:'unknown'},{output:'hud'},{targetShown:false},{targets:{}},{shown:0},{expected:2},
        {targets:{[target]:{...shown,owner:'factory'}}},{targets:{[target]:{...shown,disabled:true}}}]){
        assert.notEqual(fixture(p,changes).banner,active.banner);
    }
    const stale=fixture(p,{connected:false,lastAck:1700000000000,lastAckOutput:target,hudPhase:'shown'});
    assert(!stale.lines.some(v=>v.includes('Renderer reports shown')));
    assert(stale.lines.some(v=>v.includes('Last ack '+target)));
    const safe=fixture(p,{lastFrame:Infinity,lastAck:8640000000000001});
    assert(safe.lines.some(v=>v.includes('Last ack none')));
    assert.equal(fixture(p,{held:true}).banner,'Output stopped');
    assert.equal(fixture(p,{},{},{held:true}).banner,'Output stopped');
    assert.equal(fixture(p,{},{},{inactive:true}).banner,'HEZIFIED inactive');
    const secondary=fixture(p,{hudPhase:'shown',targets:{[target]:shown,hud:shown}});
    assert(secondary.lines.some(v=>v.includes('HUD')&&v.includes('Renderer reports shown')));
}
console.log('ID7 and ID8 diagnostic evidence, conflicts, stale actions, holds and historical acknowledgements passed.');
