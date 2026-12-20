'use strict';
// Run each build/platform in a separate desktop process with --expose-gc.
// The recorder and the real software app loop measure different workloads.
// No SDK, diagnostic service, renderer socket, recording or vehicle is used.
const fs=require('fs'),path=require('path'),assert=require('assert').strict;
const {performance}=require('perf_hooks');
const stage=path.resolve(process.argv[2]||'dist/hezified'), out=process.argv[3];
const [mode='record',id='ID7',samples]=process.argv.splice(4);
assert(['record','desktop','fuel','attribute'].includes(mode));
assert(['ID7','ID8'].includes(id));
const count=Number(samples||(mode==='record'?2000:mode==='fuel'?240:100));
assert(Number.isInteger(count) && count>=5 && count<=10000);
const report={mode,id,node:process.version,samples:count,started:new Date().toISOString(),runs:[]};
const pooled=[];
const time=()=>performance.now(), fixed=n=>Number(n.toFixed(4));
function stats(values) {
    const sorted=values.slice().sort((a,b)=>a-b);
    const q=p=>fixed(sorted[Math.ceil(p*sorted.length)-1]);
    return {n:values.length,medianMs:q(.50),p95Ms:q(.95),p99Ms:q(.99),maxMs:q(1),
        meanMs:fixed(sorted.reduce((a,b)=>a+b,0)/sorted.length)};
}
function add(name,times,extra){
    report.runs.push({name,...stats(times),...extra});
    for(const ms of times)pooled.push(ms);
    if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
}
function record(){
    const {layouts,load,d,o,placement}=require('./telemetry_gallery');
    const H=load('hezified_layout'), hold=load('qm_hold');
    const {Recorder}=load('kit/record');
    hold.setOn(true);
    const pl=placement(id),left=id==='ID8'?Math.min(132,Math.floor(pl.ox/pl.scale)):0;
    const bounds=H.dashboardFrame(pl,true,left);
    report.logical=[bounds.width,o.G.BOTTOM+(pl.extra||0)];
    report.output=[pl.w,pl.h];
    report.scope='Create Recorder, record the populated center dashboard and finish the command buffer. No software playback or pixel transfer.';
    for(const name of layouts){
        hold.reset();
        const options={...o,playLayout:name,full:true,left};
        let words=0;
        function sample(){
            const rec=new Recorder(...report.logical);
            rec.place=pl;rec.extra=pl.extra||0;
            H.drawQm(rec,{},d,options);
            words=rec.words().length;
        }
        for(let i=0;i<100;i++)sample(i);
        if(global.gc)global.gc();
        const times=[];
        for(let i=0;i<count;i++){const start=time();sample(i);times.push(time()-start);}
        assert(words>100);
        add(name,times,{words});
    }
}
async function desktop(){
    const {boot}=require('./profile033');
    const {app,load,resources,counters,cleanup}=await boot(stage,id);
    const {Freshness,TTL}=load('qm_freshness'),fresh=Freshness.prototype.snapshot;
    const {qualify}=require('./synthetic_sources');
    const secondary=load('qm_secondary'),stat=secondary.stat;
    const seen=new Set(),restore=[];
    let active=false,values={},calls={},cost={};
    const input={iat:30,hpfp:160,lpfp:5.6,boostTarget:1.1,boostActual:1.08,lambda:.85,timing:12,
        rpm:2100,ambient:18};
    if(TTL.gearbox)Object.assign(input,{loadTarget:100,loadActual:97});
    const dashboard={...input,boostFes:1.08,boostDme:1.08,ethanol:35,coolant:88,oil:96,throttle:58,
        torque:500,speed:95,gear:4,misfire:[0,0,0,0,0,0]};
    if(TTL.gearbox)Object.assign(dashboard,{gearbox:80,powerPct:62});
    else dashboard.egs=80;
    report.scope='One complete desktop software display loop with a local image sink. Includes the app, snapshot processing and CPU drawing. Excludes PNG, network and head-unit costs.';
    report.startup=counters();report.before=resources();
    try{
        Freshness.prototype.snapshot=function(){
            const data=fresh.call(this,{});
            for(const k of Object.keys(values)){
                data[k]=values[k];data.freshness[k]={status:'VALID',ageMs:0,value:values[k],source:'Synthetic'};
            }
            return TTL.gearbox?data:qualify(load,data);
        };
        secondary.stat=function(cv,t,g,b,r){seen.add(r.label+' '+r.text);return stat.apply(this,arguments);};
        if(mode==='attribute'){
            for(const [prefix,proto] of [['protocol',load('kit/record').Recorder.prototype],['raster',load('kit/canvas').Canvas.prototype]]){
                for(const k of ['roundRect','strokeRoundRect','text','line','textWidth','fillRect','clear','blit','drawImage','poly','arc','gradientRect','card','_blit','fillPolys']){
                    const fn=proto[k],name=prefix+'.'+k;
                    if(typeof fn!=='function')continue;
                    proto[k]=function(){
                        if(!active)return fn.apply(this,arguments);
                        const t=time(),result=fn.apply(this,arguments);
                        cost[name]=(cost[name]||0)+(time()-t);calls[name]=(calls[name]||0)+1;
                        return result;
                    };
                    restore.push(()=>{proto[k]=fn;});
                }
            }
        }
        const sample=async(name,page)=>{
            seen.clear();
            await app.display.onTab(page);
            // Verify the current face and populated readings outside the timed
            // loop. Model both transport sources for boost across revisions.
            const rec=load('kit/record').Recorder.prototype,text=rec.text,labels=[];
            rec.text=function(v){labels.push(String(v));return text.apply(this,arguments);};
            try {await app.loopFn();} finally {rec.text=text;}
            assert(labels.length>0,'No visible display text');
            if(page===0)assert(labels.some(v=>/2100|2,100/.test(v)),name+' populated RPM');
            for(let i=0;i<20;i++)await app.loopFn();
            if(global.gc)global.gc();
            calls={};cost={};active=true;
            const times=[],cpu=[],before=counters().submissions;
            for(let i=0;i<count;i++){
                const initial=process.cpuUsage(),start=time();await app.loopFn();times.push(time()-start);
                const used=process.cpuUsage(initial);cpu.push((used.user+used.system)/1000);
            }
            active=false;
            const submissions=counters().submissions-before;
            assert.equal(submissions,count,'software frame output');
            const extra={submissions,cpu:stats(cpu),labelCount:labels.length,example:labels};
            if(mode==='attribute'){
                extra.inclusive=Object.fromEntries(Object.keys(cost).map(k=>[k,{callsPerFrame:calls[k]/count,msPerFrame:fixed(cost[k]/count)}]));
            }
            if(page===4)extra.tiles=Array.from(seen);
            add(name,times,extra);
        };
        if(mode==='desktop'){
            values=dashboard;
            for(const name of require('./profile033').layouts){
                app.settings.set('playLayout',name,'user');
                assert.equal(app.settings.get('playLayout'),name);
                await sample(name,0);
            }
        }else{
            await sample('Fuel · automatic without signals',4);
            for(const k of ['showIat','showHpfp','showLpfp','showTiming','showBoostCtl','showLoad'])
                app.settings.set(k,'on','user');
            await sample('Fuel · same tiles without signals',4);
            values=input;
            await sample('Fuel · populated',4);
            assert([...seen].some(t=>/HPFP/.test(t) && /\d/.test(t)),'populated HPFP missing');
            values={...input};delete values.lambda;
            await sample('Fuel · populated except mixture',4);
        }
        report.after=resources();report.counters=counters();
        assert.equal(report.counters.errors+report.counters.attempts,0);
    } finally {
        for(const reset of restore)reset();
        Freshness.prototype.snapshot=fresh;secondary.stat=stat;cleanup();
    }
    report.closed=resources();
}
(async()=>{
    if(mode==='record')record();else await desktop();
    report.pooled=stats(pooled);
    report.finished=new Date().toISOString();
    if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
    console.log(id,mode,report.runs.map(r=>r.name+' '+r.medianMs+'/'+r.p95Ms+'/'+r.p99Ms).join(', '));
})().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
