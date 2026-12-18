'use strict';
// Desktop-only regression. No link creation, real adapter calls or vehicle traffic.
const path=require('path'),assert=require('assert');
const load=name=>require(path.resolve(process.argv[2]||'dist/hezified','source/javascript',name));
const adapters=load('adapters'),{Controller}=load('hz_flap');
const forbidden=()=>{throw Error('bench adapter reached in production');};
for(const key of ['open','closed','read','oem']) adapters.Simulated[key]=forbidden;
(async()=>{
    const c=new Controller({settings:{get:()=> 'off'},log:{warn:forbidden,info:forbidden}});
    assert.strictEqual(c.adapter,adapters.Unavailable);
    for(let n=0;n<3;n++){
        await c.refresh();
        assert.strictEqual(c.adapter,adapters.Unavailable);
        assert.strictEqual(c.link,null);
        assert.strictEqual(c.state.confirmed,'UNKNOWN');
        assert.strictEqual(c.state.accepted,null);
        assert.strictEqual(c.state.error,null);
        assert.strictEqual(c.view().confirmed,'UNKNOWN');
        assert.strictEqual(c.tune.mapAccepted,null);
    }
    console.log('Disarmed controller remains unavailable at construction and three refreshes without a link or simulated state.');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
