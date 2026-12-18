'use strict';
// Offline navigation replay. Timestamps are labels and virtual wall-clock
// offsets. Real timers keep their native clock. Do not infer field causation.
const assert=require('assert'),path=require('path');
const {boot,pages}=require('../tools/profile033');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const route=[
    [179,0],[43163,1],[46420,2],[62974,3],[86026,4],[95066,5],[98249,6],[99666,8],
    [249993,0],[255515,8],[256529,7],[258029,1],[259222,0],[268819,2],[270535,8],
    [273942,0],[274983,1],[277867,2],[279119,3],[280301,4],[283414,5],[284293,6],[284957,7],[285806,8]
];
async function run(){
    const h=await boot(stage),{app,load,resources,counters}=h;
    const sensors=load('qm_sensors'),guard=load('qm_safe').guard,d=app.ctx.debug;
    const originalDraw=sensors.draw,originalNow=Date.now;
    const start=originalNow(),before=resources();
    let offset=0,fixture=null;
    const nav=async(index,when)=>{
        offset=when;
        await app.display.onTab(index);
        assert.strictEqual(d.info().session.page,pages[index]);
    };
    try{
        Date.now=()=>start+offset;
        for(const [when,index] of route)await nav(index,when);
        offset=290606;
        await app.loopFn();
        assert.strictEqual(d.info().session.page,'sensors');
        assert.strictEqual(d.info().session.lastError,null,'unexpected exception in clean replay');
        assert.strictEqual(counters().errors,0,'unexpected logged exception in clean replay');
        const fixtures=[
            {},{speed:0,freshness:{speed:{status:'VALID',ageMs:0}}},
            {rpm:null,freshness:{rpm:{status:'STALE',ageMs:6000}}},
            {rpm:NaN,speed:Infinity,throttle:false,freshness:{rpm:{status:'INVALID',ageMs:null},speed:null}},
            {rpm:undefined,gear:null,freshness:null}
        ];
        sensors.draw=function(cv,t,G,data,state,layout,options){
            return originalDraw(cv,t,G,fixture||data,state,layout,options);
        };
        for(const values of fixtures){
            fixture=values;
            for(const index of [5,6,7,8])await nav(index,offset+25);
            const next=app.display.pageTargets.find(t=>t.key==='sensors.next');
            assert(next);await next.run();
            const prev=app.display.pageTargets.find(t=>t.key==='sensors.prev');
            assert(prev);await prev.run();
        }
        fixture=null;
        // A queued interaction must not redraw the next page or mutate the next visit.
        const oldNext=app.display.pageTargets.find(t=>t.key==='sensors.next');
        assert(oldNext);
        await nav(7,offset+10);
        const prior=counters().submissions;
        await oldNext.run();
        assert.strictEqual(counters().submissions,prior,'stale Sensors callback repainted Faults');
        await nav(8,offset+10);
        const fresh=counters().submissions;
        await oldNext.run();
        assert.strictEqual(counters().submissions,fresh,'old action crossed a Sensors visit');
        assert(!app.display.pageTargets.some(t=>t.key==='sensors.prev'));
        for(const layout of ['vector','halo']){
            app.settings.set('playLayout',layout,'user');
            await nav(0,offset+20);await nav(8,offset+20);
            const reads=counters().submissions;
            await oldNext.run();
            assert.equal(counters().submissions,reads,'stale event after design switch');
        }
        const initial=counters();
        assert.strictEqual(initial.errors,0);assert.strictEqual(initial.attempts,0);
        assert.strictEqual(d.info().session.lastError,null,'unexpected exception with partial data');
        const phase=resources();
        assert.strictEqual(before.settingsListeners,phase.settingsListeners);
        assert.strictEqual(before.tickListeners,phase.tickListeners);
        assert.strictEqual(before.layoutListeners,phase.layoutListeners);
        assert.strictEqual(before.mainTimers,phase.mainTimers);
        // After successful replay, deliberately fail a delayed promise originally
        // started on Faults. The active page is context, not proof of origin.
        await nav(7,offset+20);
        let reject;
        const late=new Promise((resolve,no)=>{reject=no;});
        guard('setTimeout',()=>late)();
        await nav(8,offset+25);
        const err=new TypeError('Cannot read properties of undefined PRIVATE_REPLAY_VALUE');
        err.stack='TypeError: '+err.message+'\n    at onData (/tmp/PRIVATE_REPLAY_VALUE/qm_faults.js:77:4)';
        reject(err);
        await new Promise(resolve=>setImmediate(resolve));
        const e=d.info().session.lastError;
        assert.strictEqual(e.page,'sensors');assert.strictEqual(e.operation,'setTimeout');
        assert.strictEqual(e.error.fn,'onData');assert.strictEqual(e.error.stack[0],'qm_faults.js:77:4');
        assert.strictEqual(e.error.code,'PROPERTY_READ');
        assert(!JSON.stringify(d.files()).includes('PRIVATE_REPLAY_VALUE'));
        // A plausible loss of evidence in the historical timer bridge.
        // Put the first approved site below three native frames and use
        // an error whose classification depends on its structured code.
        const deep=new Error('PRIVATE_REPLAY_VALUE');
        deep.code='ERR_OUT_OF_RANGE';
        deep.stack='Error: PRIVATE_REPLAY_VALUE'+
            '\n    at internal (node:internal/timers:1:2)'.repeat(6)+
            '\n    at onData (/PRIVATE_REPLAY_VALUE/qm_sensors.js:121:7)';
        guard('setImmediate',()=>{throw deep;})();
        const later=d.info().session.lastError;
        assert.equal(later.operation,'setImmediate');
        assert.equal(later.error.code,'UNCLASSIFIED');
        assert.equal(later.error.excerpt,true);
        assert.deepEqual(later.error.stack,[]);
        assert(load('hz_debug').quick(d.info().session).lines.some(l=>l.includes('Timer excerpt only')));
        d.event('rejection',deep,'unhandled');
        const full=d.info().session.lastError;
        assert.equal(full.error.code,'OUT_OF_RANGE');
        assert.deepEqual(full.error.stack,['qm_sensors.js:121:7']);
        assert(!full.error.excerpt);
        assert(!JSON.stringify(d.files()).includes('PRIVATE_REPLAY_VALUE'));
        assert(!app.display.gpu);
        d.event('connect');d.event('connected');d.event('disconnect');d.event('recovery');
        assert.strictEqual(d.info().session.recovery,'reconnected');
        for(const [when,n] of [[326580,1],[326947,0],[392573,7],[448119,1],[448402,0]])await nav(n,when);
        assert.strictEqual(counters().errors,2,'only the two injected errors were expected');
        assert.strictEqual(counters().attempts,0);
        app.shutdown();assert.strictEqual(app.ctx.lifecycle.timers(),0);
        const stopped=counters().submissions;
        await oldNext.run();
        assert.equal(counters().submissions,stopped);
        assert.equal(counters().attempts,0);
        console.log('ID7 virtual-wall-clock replay at +290606 ms passed. '+route.length+
            ' original pages, five extra data fixtures and 20 rapid transitions. No spontaneous exception. Timer excerpt loss reproduced and distinguished from an intact deep stack. Zero transport attempts and zero main timers after shutdown.');
    }finally{Date.now=originalNow;sensors.draw=originalDraw;h.cleanup();}
}
run().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
