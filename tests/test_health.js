'use strict';
// Test status mapping, pagination, text bounds and tap offsets with the
// staged runtime canvas. No app, vehicle or renderer connection is opened.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(process.argv[2]||'dist/hezified','source/javascript');
const output=process.argv[3]&&path.resolve(process.argv[3]);
const Health=require(path.join(root,'hz_health'));
const {Canvas}=require(path.join(root,'kit/canvas'));
const freshness=require(path.join(root,'qm_freshness'));
const spec=require('../apps/hezified/app.json');
const base={
    version:spec.version,build:require(path.join(root,'hz_build')).label(spec),platform:'ID8',screen:{w:2880,h:764},surface:{w:2220,h:610},
    initializedAt:1685201000000,uptime:452310,recovery:1685201400000,timers:6,status:'Partially available',
    cluster:{connected:true,requestedTarget:'widget',targets:{widget:{w:2240,h:896,state:'parked',owner:'free'},
        hud:{w:353,h:203,state:'waiting',owner:'factory'}},phase:'menu',hudPhase:'priority',retries:1},
    debug:{heap:17,metrics:{samples:80,median:22,p95:35},counts:{WARNING:1,ERROR:0,CRITICAL:0}},
    signals:[{fields:['statusEngineSpeed2'],state:'subscribed',available:true,pollMs:150},
        {fields:['statusCarSpeed2'],state:'subscribed',available:false,pollMs:250},
        {fields:['statusGearboxDrive'],state:'subscribed',available:true},
        {fields:['AngleAcceleratorPedal'],state:'failed'}],
    freshness:{rpm:{status:'VALID',ageMs:110},speed:{status:'STALE',ageMs:2210},stage:{status:'INVALID',ageMs:22},
        gear:{status:'VALID',ageMs:180},ethanol:{status:'UNSUPPORTED'},powerCalc:{status:'ESTIMATED',ageMs:21},
        privateField:{status:'private payload',value:'secret'}},settingsIssue:false
};
const rows=Health.signals(base);
assert(rows.length>=Object.keys(freshness.TTL).length,'missing measurement coverage');
const row=k=>rows.find(r=>r.label===k);
assert.equal(row('Engine RPM').status,'Fresh');
assert.equal(row('Engine RPM').poll,'150 ms');
assert.equal(row('Engine RPM').tone,'normal');
assert.equal(row('Road speed').subscription,'Provider offline');
assert.equal(row('Road speed').status,'Stale');
assert.equal(row('Road speed').tone,'limited');
assert.equal(row('Selector position').tone,'error');
assert.equal(row('Gear').poll,'Event driven');
assert.equal(row('Throttle').subscription,'Setup failed');
assert.equal(row('Throttle').tone,'error');
assert.equal(row('Ethanol').support,'Unsupported');
assert.equal(row('Calculated power').support,'Calculated');
assert.equal(row('Oil pressure').support,'Unknown');
const defaults=new freshness.Freshness().snapshot({});
const gated=Health.signals(defaults).filter(r=>r.gated);
assert.deepEqual(gated.map(r=>r.label),['Oil pressure','Knock status','Mean knock retard']);
assert(gated.every(r=>r.support==='Unqualified'&&r.status==='Unavailable'&&r.poll==='Off'&&r.subscription==='DME checks off'));
assert(!Health.signals({...defaults,status:'Inactive'}).some(r=>r.gated));
assert.equal(Health.signals(defaults).filter(r=>r.support==='No reader' && r.status==='Unavailable').length,3);
const fresh=Health.signals({freshness:{knock:{status:'VALID',ageMs:30}}}).find(r=>r.label==='Knock status');
assert.equal(fresh.support,'Observed');
const busy=Health.signals({freshness:{knock:{status:'UNAVAILABLE',source:'DME capacity'}}}).find(r=>r.label==='Knock status');
assert(busy.capacity && busy.support==='Limited' && busy.poll==='Off' && !busy.gated);
assert.equal(fresh.status,'Fresh');
assert(!JSON.stringify(rows).includes('private'));
assert(!Health.system({}).some(r=>r[3]==='normal'));
for(const [field,label] of [['historyFailure','History not saved'],
    ['invalidCurrentKey','Current value corrected'],['invalidHistoryKey','History value corrected'],
    ['readFailure','Settings locked'],['memoryOnly','Temporary settings'],['writeFailure','Changes not saved']]){
    const row=Health.system({...base,[field]:true}).find(r=>r[0]==='Settings');
    assert.equal(row[1],label);assert(['limited','error'].includes(row[3]));
}
assert(!Health.signals({}).some(r=>r.tone==='normal'));
assert(!Health.system({...base,status:'Inactive'}).some(r=>r[3]==='normal'));
const bad=Health.system({...base,debug:{counts:{ERROR:1,WARNING:0,CRITICAL:1}},cluster:{phase:'failed'}});
assert(bad.some(r=>r[0]==='Software events'&&r[3]==='error'));
assert(bad.some(r=>r[0]==='Cluster'&&r[3]==='error'));
const claimed=Health.system({...base,cluster:{connected:true,phase:'occupied',hudPhase:'shown'}});
assert(claimed.some(r=>r[0]==='Head-up display'&&r[3]==='normal'));
assert(claimed.some(r=>r[0]==='Display priority'&&r[3]==='limited'));
let renders=0;
function exercise(W,bottom,offX,model) {
    const cv=new Canvas(W,bottom), native=cv.text;
    const state={tab:'system',offset:0};
    let hits={},strings=[],boxes=[],called=0,closed=0;
    cv.text=function(s,x,y,size,c,opt) {
        assert(!/secret|private payload|undefined|NaN/.test(s));
        assert(x>=0 && x+cv.textWidth(s,size,opt)<=W+1 && y>=44 && y<bottom,'clipped '+s);
        assert(!s.endsWith('...'),'truncated '+s);
        strings.push(s);
        return native.call(cv,s,x,y,size,c,opt);
    };
    cv.target=(x,y,w,h,run,key)=>{
        assert(x>=offX && x+w<=W+offX && y>=44 && y+h<=bottom,key+' bounds');
        assert(!boxes.some(b=>x<b.x+b.w && x+w>b.x && y<b.y+b.h && y+h>b.y),key+' overlaps');
        boxes.push({x,y,w,h});hits[key]=run;
    };
    const draw=()=>{
        cv.clear([3,11,28,255]);hits={};strings=[];boxes=[];renders++;
        Health.draw(cv,state,{W,bottom,offX},model,()=>called++,()=>closed++);
        if(output && W===1600 && model===base) {
            fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'health-'+state.tab+(state.offset?'-'+state.offset:'')+'.png'),cv.png());
        }
    };
    draw();assert(strings.includes('CLUSTER RENDERER'));
    if(model===base)assert(strings.some(line=>line.includes('0.5.4-DEV06')));
    const tap=k=>{const fn=hits['health.'+k];assert(fn,k);fn();draw();};
    tap('signal'); const signalLabels=new Set();
    for(let i=0;i<20;i++) {
        strings.forEach(v=>signalLabels.add(v));
        if(!hits['health.next'])break;
        tap('next');
    }
    for(const r of rows)assert(signalLabels.has(r.label),'unreachable '+r.label);
    tap('prev');tap('help');assert.equal(state.offset,0);
    assert(strings.includes('Getting started'));assert(strings.some(v=>v.includes('cluster-render 0.9.11')));tap('next');assert(strings.includes('iDrive 8'));
    tap('next');assert(strings.includes('Restore settings'));tap('next');
    assert(strings.includes('Dashboard designer')&&strings.includes('Dependencies'));
    const guide=new Set(strings);
    while(hits['health.next']){tap('next');strings.forEach(s=>guide.add(s));assert(state.offset<10);}
    for(const name of ['Oil pressure and knock','Oil pressure','Knock status','Mean knock retard','Units and alerts','Air and fuel'])
        assert(guide.has(name),name);
    for(const copy of ['does not rate severity','CLR can miss','0.0° cannot rule out','Follow factory warnings'])
        assert([...guide].some(s=>s.includes(copy)),copy);
    assert(!hits['health.next']);
    if(model===defaults)assert([...signalLabels].some(s=>s.includes('Unqualified engine software')));
    tap('system');assert.equal(state.offset,0);assert(called>6);
    hits['health.back']();assert.equal(closed,1);
}
exercise(1600,512,0,base);
exercise(1690,455,136,{...base,platform:'ID7',screen:null});
exercise(1260,410,72,{});
exercise(1400,460,0,defaults);
exercise(1260,410,72,{...base,readFailure:true});
exercise(1260,410,72,{...base,memoryOnly:true});
exercise(1260,410,72,{...base,writeFailure:true});
console.log(rows.length+' signal categories and '+renders+' health/help screens passed, including navigation, bounds and evidence checks');
