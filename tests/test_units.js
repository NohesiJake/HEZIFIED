'use strict';
process.env.MGU_RENDERER='software';
const assert=require('assert/strict'), path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=k=>require(path.join(stage,'source/javascript',k));
const U=load('hz_units'),splits=load('hz_splits'),spec=load('kit/app-spec.json');
const fields=new Map(spec.settings.map(s=>[s.key,s]));
const st={get:k=>fields.get(k)?.default};
const near=(a,b)=>assert(Number.isFinite(a)&&Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),a+' != '+b);
for(const k of U.keys)assert.equal(st.get(k),U.usa[k],k);
assert.equal(U.preset(st),'USA');
for(const id of ['usa','metric','custom']){
 const patch=U.changes(id);
 for(const [k,v] of Object.entries(patch))assert(fields.get(k).options.some(o=>o[0]===v),k+' '+v);
 assert.equal(U.preset({get:k=>patch[k]||st.get(k)}),{usa:'USA',metric:'Metric',custom:'Custom'}[id]);
}
assert.deepEqual(fields.get('mixtureUnit').options.map(p=>p[0]),['afr','lambda']);
U.bind(st);
for(const [k,v,target] of [
 ['tempUnit',-40,-40],['tempUnit',-20,-4],['tempUnit',170,338],
 ['pressUnit',-.8,-11.6030190184],['pressUnit',4,58.0150950921],['pressUnit',400,5801.50950921],
 ['powerUnit',100,134.10220896],['torqueUnit',100,73.75621493],['speedUnit',160.9344,100],
 ['distanceUnit',.402336,.25],['shortUnit',18.288,60],['volumeUnit',3.785411784,1],
 ['economyUnit',10,23.52145833],['massUnit',.45359237,1],['flowUnit',457,457]
])near(U.convert(v,k),target);
near(U.convert(453.59237,'flowUnit',{get:()=>'lbmin'}),60);
near(U.convert(100,'powerUnit',{get:()=>'ps'}),135.96216173);
assert.equal(U.convert(0,'economyUnit'),null);
assert.equal(U.text('oilWarn',120,''),'248 °F');
assert.equal(U.text('boostMax',2.5,''),'36.26 psi');
for(const blank of [null,undefined,NaN,Infinity,'1.00',false]) {
 assert.equal(U.ratio(blank),'--');for(const k of U.keys)assert.equal(U.convert(blank,k),null);
}
for(const v of [0,-1])assert.equal(U.ratio(v),'--');
assert.equal(U.mixture(14.7,'afr','afr'),14.7);
assert.equal(U.mixture(1,'afr','unknown'),null);
assert.equal(U.mixture(.85,'lambda'),.85);
for(const [l,t] of [[1,'14.70'],[.85,'12.50'],[.82,'12.05'],[.7,'10.29'],[1.6,'23.52']])assert.equal(U.ratio(l),t);
const series={range:['LAMBDA',.5,1.6],samples:[[0,1],[1,null],[2,.81]]};
assert.deepEqual(U.graph(series).samples.slice(0,2),[[0,14.7],[1,null]]);
assert.equal(U.graph(series).range[0],'AFR');assert.equal(series.samples[0][1],1);
assert.equal(U.graph(U.graph(series)).samples[0][1],14.7);
assert.equal(U.text('ambientFrom','50','',{get:k=>k==='boostMax'?'2.0':'bar'}),'50% (about 1.00 bar)');
assert.equal(U.text('ambientFrom','25','',{get:k=>k==='boostMax'?'2.0':'kpa'}),'25% (about 50.0 kPa)');
assert.equal(U.lightNote('Stopped (90 °C)',st),'Stopped (194 °F)');
assert.equal(U.lightNote('Stopped (90 °C)',{get:k=>U.metric[k]}),'Stopped (90 °C)');
assert.equal(U.lightNote(null,st),null);
const session=splits.create(st);
const defs=splits.definitions(st);
assert.deepEqual(defs.map(x=>x.label),['0–30 MPH','0–60 MPH','0–100 MPH','30–70 MPH','60–130 MPH','100–150 MPH','60 ft','1/8 mile','1/4 mile','1/2 mile']);
for(let t=0;t<=20000;t+=100)session.sample(t*.01609344,t);
for(const [i,r] of defs.entries()){
 const secs=r.m?Math.sqrt(2*r.m/4.4704):(r.hi-r.lo)/16.09344;
 assert.equal(session.list()[i][1],secs.toFixed(2)+' s',r.label);
}
session.clear();
for(const v of [null,NaN,-2,451]){ session.sample(0,100);session.sample(v,200);session.sample(240,300); }
session.sample(0,800);session.sample(5,900);session.sample(260,3000);
assert(session.list().every(r=>r[1]==='--'));
assert.equal(splits.definitions({get:k=>U.metric[k]})[1].label,'0–100 km/h');
U.unbind(st);
const menu=load('qm_settings'), pro=load('hz_pro'), instruments=load('hz_instruments');
let picks=0;
for(const [platform,W,H] of [['ID7',1300,450],['ID8',1600,600]]){
 const prefs=Object.fromEntries(spec.settings.map(q=>[q.key,q.default]));
 Object.assign(prefs,{advanced:true,hezifiedActive:true,ambientBoost:true});
 const writes=[],settings={schema:spec.settings,get:k=>prefs[k],
  display(k){const q=fields.get(k);return q.options?.find(([v])=>v===prefs[k])?.[1]||String(prefs[k])+' '+(q.unit||'');},
  set(k,v,who){assert.equal(who,'user');writes.push([k,v]);prefs[k]=v;}};
 const state={},ui={settings,state,platform:()=>platform,presentationEdit:()=>true};
 const cv=new (load('kit/canvas').Canvas)(W,H);
 let taps,labels;
 cv.text=(text,x,y,size)=>labels.push([String(text),size]);
 cv.target=(x,y,w,h,run,key)=>{taps[key]=run;};
 const draw=()=>{labels=[];taps={};menu.drawSettings(cv,null,{TOP:0,BOTTOM:H},ui,{W,bottom:H});};
 const seek=k=>{
  state.group=menu.groupOf(fields.get(k));state.page=0;draw();
  for(let i=0;i<30&&!taps['set.'+k]&&taps['set.next'];i++){taps['set.next']();draw();}
  assert(taps['set.'+k],platform+' '+k+' missing from '+state.group);
 };
 for(const tempUnit of ['f','c','f']){
  prefs.tempUnit=tempUnit;
  const f=tempUnit==='f', u=f?'°F':'°C';
  const label=v=>(f?Number(v)*9/5+32:Number(v))+' '+u;
  const graph={range:['INTAKE · °C',-40,120],samples:[[0,110],[1,null]]};
  U.bind(settings);
  assert.deepEqual(U.graph(graph).samples,[[0,f?230:110],[1,null]]);
  assert.equal(graph.samples[0][1],110);
  for(const [k,sensor] of Object.entries({coolantAlert:'coolant',gearboxAlert:'gearbox',iatAlert:'iat',oilWarn:'oil'})){
   const q=fields.get(k), choices=q.steps||q.options.map(o=>o[0]);
   const before=writes.length;
   seek(k);
   assert(labels.some(([v,n])=>n===20&&v===label(prefs[k])),platform+' '+k+' '+label(prefs[k]));
   assert.equal(writes.length,before);
   for(const [i,raw] of choices.entries()){
    taps['set.'+k]();draw();
    assert.deepEqual(labels.filter(([v,n])=>n===18&&/°[FC]/.test(v)).map(([v])=>v),choices.map(label));
    taps['set.v.'+i]();draw();
    assert.deepEqual(writes.at(-1),[k,raw]);assert.equal(prefs[k],raw);
    assert(labels.some(([v,n])=>n===20&&v===label(raw)));
    const alarms=instruments.presentation(settings,'twinpro');
    assert.equal(alarms[sensor+'Warn'],Number(raw));
    for(const offset of [-.01,0,.01]){
     const key=sensor==='gearbox'?'egs':sensor;
                    const reading=pro.reading({...alarms,[key]:Number(raw)+offset,T:c=>U.convert(c,'tempUnit'),tUnit:u},{},key);
     assert.equal(reading.hot,offset>=0);assert.equal(reading.unit,u);
    }
    picks++;
   }
  }
  assert.equal(U.text('ambientFrom','50','',settings),'50% (about 18.5 psi)');
  assert.equal(U.text('mixtureUnit','lambda','Lambda',settings),'Lambda');
  U.unbind(settings);
 }
}
console.log(picks+' ID7/ID8 alert picker selections, saved values and exact warning boundaries passed');
const sim=require('../tools/simulator/render').create(stage,path.resolve(__dirname,'telemetry-fixtures.json'));
let words=[];
for(const c of [load('kit/canvas').Canvas,load('kit/record').Recorder]){
 const draw=c.prototype.text;c.prototype.text=function(s,...args){words.push(String(s));return draw.call(this,s,...args);};
}
function frame(surface,layout,telemetry,p={}){
 words=[];sim.render({preferences:{surface,layout,...p},telemetry,reset:true});
 return words.join(' ');
}
assert.equal(U.compactMixture(),'AFR EQ');
const report={gear:3,rpm0:2000,rpm1:5000,secs:3,iatRise:13.4,lamMin:.85,lamMax:.95,notes:['LEAN 0.95','IAT +13°']};
for(const [tUnit,mixtureUnit,delta,flag] of [['°F','afr',24,'AFR EQ 13.97'],['°C','lambda',13,'LAMBDA 0.95']]){
 const source={get:k=>k==='mixtureUnit'?mixtureUnit:undefined};
 U.bind(source);assert.equal(U.compactMixture(),mixtureUnit==='afr'?'AFR EQ':'LAMBDA');words=[];
 load('qm_cluster').drawPopup(new (load('kit/canvas').Canvas)(600,470),{kind:'pull',r:{...report,tUnit}});
 assert(words.includes('LEAN '+flag+' · IAT +'+delta+' '+tUnit),words.join(' '));
 U.unbind(source);
}
for(const surface of sim.schema.surfaces){
 for(const layout of sim.schema.layouts){
  const text=frame(surface,layout,{lambda:1,ethanol:60});
  assert(!/LAMBDA|km\/h|°C|\b(?:bar|kgm|Nm|kPa|kW)\b/i.test(text),layout+'/'+surface+' '+text);
  assert(!/NaN|undefined|Infinity/.test(text));
  const metric=frame(surface,layout,{lambda:1,ethanol:60},{units:'metric'});
  assert(!/°F|\b(?:MPH|PSI|mph|psi|lb-ft|HP(?! FUEL| [0-9.]+ bar)|MPG|miles)\b|US gal|NaN|undefined|Infinity/.test(metric),layout+'/'+surface+' '+metric);
 }
 const opts=surface==='hud'?{gauge:'lambda'}:{};
 const layout=surface==='hud'?'vector':'twinpro';
 for(const ethanol of [0,40,60,85]){
  const text=frame(surface,layout,{lambda:1,ethanol},opts);
  assert(text.includes('AFR')&&text.includes('14.70'),surface+' '+text);
 }
 const raw=frame(surface,layout,{lambda:.85},{...opts,mixture:'lambda'});
 assert(raw.includes('LAMBDA')&&raw.includes('0.85')&&!raw.includes('12.50'),surface+' '+raw);
 for(const status of ['stale','missing','invalid']){
  const text=frame(surface,layout,{lambda:1},{...opts,status});
  assert(text.includes('AFR')&&!text.includes('14.70')&&text.includes('--'),surface+' '+text);
 }
}
console.log('US conversions, thresholds, ten interpolated splits, raw graph gaps, 84 US and 84 metric layouts, seven AFR / Lambda surfaces, E0–E85 and absence cases passed.');
