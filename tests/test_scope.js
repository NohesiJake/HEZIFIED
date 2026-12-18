'use strict';
const assert = require('assert'), path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const scope = require(path.join(stage,'source/javascript/hz_scope'));
const condition = require(path.join(stage,'source/javascript/kit/condition'));

async function test() {
    const open = [], released = [], events = [];
    let resolveLate;
    const source = Object.freeze({
        watch(iface, instance, handlers, log, options) {
            assert.strictEqual(this, source);
            const sub = {iface, available:false, shutdown() {
                released.push(iface);
                if (iface === 'failure') throw Error('shutdown failure');
                if (iface === 'rejected') return Promise.reject(Error('rejected cleanup'));
            }};
            open.push({iface,instance,handlers,log,options,sub});
            if (iface === 'late') return new Promise(resolve => { resolveLate=()=>resolve(sub); });
            if (iface === 'failed setup') return Promise.reject(Error('setup failure'));
            return sub;
        }
    });
    const kit = source.watch('kit clock');
    const app = scope.create(source), signals = app.signals;
    const handler = {sample:value=>events.push(value)};
    const sub = await signals.watch('rpm','1',handler,null,{pollMs:1500});
    assert.strictEqual(open[1].options.pollMs,1500);
    open[1].sub.available = true;
    assert.strictEqual(sub.available,true);
    open[1].handlers.sample(42);
    sub.shutdown(); sub.shutdown();
    open[1].handlers.sample(43);
    assert.deepStrictEqual(events,[42]);
    assert.deepStrictEqual(released,['rpm']);

    await assert.rejects(signals.watch('failed setup','1',handler),/setup failure/);
    open[2].handlers.sample(44);
    await signals.watch('failure');
    await signals.watch('rejected');
    // A diagnostic client can discard both of these returned handles.
    await condition.watchCondition(signals,null,()=>{}, {strict:true});
    await condition.watchPower(signals,null,value=>events.push(value));
    const power = open[open.length-1];
    power.handlers.powerStateDetailed(99);
    const late = signals.watch('late','1',handler);
    app.close(); app.close();
    power.handlers.powerStateDetailed(0);
    resolveLate();
    assert((await late).error);
    assert((await signals.watch('after close')).error);
    assert.deepStrictEqual(events,[42,true]);
    assert.deepStrictEqual(released,['rpm','failure','rejected',condition.IFACE,power.iface,'late']);
    assert(!open.find(row=>row.iface==='after close'));
    kit.shutdown();
    assert.strictEqual(released[released.length-1],'kit clock');
    const isolated = scope.create({});
    assert.strictEqual(isolated.signals.watch,undefined);
    isolated.close();
    console.log('App watch ownership, guard cleanup, callback suppression, late setup and kit isolation passed');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
