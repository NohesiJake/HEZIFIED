'use strict';
// Exercise delayed discovery and stop without opening any real transport.
const path=require('path'),assert=require('assert').strict;
const {Cabin}=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/qm_cabin'));
const timers=new Map(),saved={setTimeout,clearTimeout,setInterval,clearInterval};
try {
    global.setTimeout=global.setInterval=(fn,ms)=>{timers.set(fn,ms);return fn;};
    global.clearTimeout=global.clearInterval=fn=>timers.delete(fn);
    for(const known of [[],[{bus:1,nad:2,loc:3,name:'fixture',part:'p',x:0,y:0}]]){
        const prefs={cabinMode:'off',cabinXmas:true,cabinKnown:known};
        const settings={get:k=>prefs[k],set(){throw Error('late save');},onChange(){}};
        const cabin=new Cabin({settings,signals:{},log:{info(){},warn(){}},data:()=>({})});
        cabin.ensure=()=>assert.fail('prewarm after stop');
        assert([...timers.values()].includes(30000));
        if(known.length){
            cabin._lightsOn({});
            cabin.lights.find=()=>assert.fail('discovery after stop');
            assert([...timers.values()].includes(15000));
        }
        const pending=[...timers.keys()];
        cabin.stop();cabin.stop();
        assert.equal(timers.size,0);
        pending.forEach(fn=>fn());
        const old=cabin.lights;
        cabin._lightsOn({});
        assert.strictEqual(cabin.lights,old);
    }
} finally {Object.assign(global,saved);}
console.log('Cabin discovery timers and delayed link callbacks stayed stopped');
