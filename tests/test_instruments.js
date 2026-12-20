'use strict';
const assert = require('assert');
const path = require('path');
const {history,presentation} = require(path.resolve(process.argv[2], 'source/javascript/hz_instruments'));
const sample = history();
const read = (t, rpm, demo=false, window=12) => sample({rpm},t,'rpm',window,demo);
assert.equal(read(0,2000).revision,read(124,3300).revision);
assert.deepStrictEqual(read(125,NaN).samples,[[0,2000],[125,null]]);
assert.deepStrictEqual(read(500,0).samples.slice(-2),[[499,null],[500,0]]);
assert.deepStrictEqual(read(1500,1200).samples,[[1500,1200]]);
assert.deepStrictEqual(read(1625,3400,true).samples,[[1625,3400]]);
assert.deepStrictEqual(read(20,1200,true).samples,[[20,1200]]);
for(let t=125;t<120000;t+=125)assert(read(t,t).samples.length<=98);
assert.equal(read(120000,1250,false,4).samples.length,33);
assert.deepStrictEqual(sample({boostActual:1.6},120050,'boostActual',4,false).samples,[[120050,1.6]]);
const opts={appearanceAccent:'blue',dashAccentTwin:'inherit',dashAuxTwin:'iat',dashTheme:'day',
    coolantAlert:'98',gearboxAlert:'117',iatAlert:'42',oilWarn:129};
const st={get:k=>opts[k]};
assert.deepStrictEqual(presentation(st,'twin'),{appearanceAccent:'blue',contrast:'day',auxChoice:'iat',
    oilWarn:129,coolantWarn:98,gearboxWarn:117,iatWarn:42});
opts.dashAccentTwin='ice'; opts.dashTheme='night';
assert.equal(presentation(st,'twin').appearanceAccent,'ice');
assert.equal(presentation(st,'trace').appearanceAccent,'blue');
assert.equal(presentation(st,'twin').contrast,'night');
console.log('Bounded traces, sample gaps, mode changes, per-layout preferences and independent alerts passed');
