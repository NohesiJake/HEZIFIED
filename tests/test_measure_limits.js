'use strict';
// Exact equality is neutral even if a future caller supplies zero tolerance.
const path=require('path'),assert=require('assert');
const measures=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/hz_measurements'));

var m=measures,eq=assert.strictEqual,n=0/0,inf=1/0;
function mk(o){var g={rpm:1000,target:50,actual:55,comparable:true,idle:10,tol:5,unit:'%',decimals:1,why:'No target'};for(var k in o)g[k]=o[k];return g;}
function t(o){return m.comparison(mk(o));}
eq(m.temperatureDelta(10,'°F'),18);
eq(m.temperatureDelta(10,'°C'),10);
eq(m.temperatureDelta(n,'°C'),null);
eq(m.temperatureDelta(inf,'°F'),null);
eq(m.temperatureDelta('5','°C'),null);
eq(m.temperatureDelta(void 0,'°F'),null);
eq(m.intakeCaption(30,20,'°C'),'+10°C over outside');
eq(m.intakeCaption(20,30,'°C'),'10°C below outside');
eq(m.intakeCaption(20.4,20,'°C'),'Same as outside');
eq(m.intakeCaption(20.5,20,'°C'),'+1°C over outside');
eq(m.intakeCaption(25,20,'°F'),'+9°F over outside');
eq(m.intakeCaption(n,20,'°C'),'');
eq(m.intakeCaption(20,inf,'°C'),'');
eq(m.intakeCaption(null,20,'°C'),'');
eq(m.enginePause(n),'RPM unavailable');
eq(m.enginePause('800'),'RPM unavailable');
eq(m.enginePause(0),'Engine off');
eq(m.enginePause(1),'Low RPM');
eq(m.enginePause(500),'Low RPM');
eq(m.enginePause(501),'');
eq(t({rpm:n,target:n}).text,'RPM unavailable');
eq(t({rpm:500}).text,'Low RPM');
eq(t({target:n}).text,'No target');
eq(t({target:inf}).text,'No target');
eq(t({actual:n}).text,'Actual unavailable');
eq(t({comparable:false}).text,'Different sample times');
eq(t({target:10}).text,'Low request');
eq(t({actual:54.9}).text,'Within tolerance');
eq(t({actual:54.9}).gap,void 0);
eq(t({actual:55}).text,'5.0 pp above request');
eq(t({actual:55}).gap,5);
eq(t({actual:45}).text,'5.0 pp below request');
eq(t({unit:'kPa',actual:60,decimals:0}).text,'10 kPa above target');
eq(t({tol:0,actual:50}).text,'Within tolerance');
console.log('Measurement deltas, freshness labels and exact tolerance boundaries passed.');
