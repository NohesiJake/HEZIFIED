'use strict';
// Repeated desktop redraws of shared fixture values; no runtime transport.
const fs=require('fs'),path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const output=path.resolve(process.argv[3]||'preview/stress-performance.json');
const frames=Number(process.argv[4]||600);
if(!Number.isInteger(frames)||frames<100||frames>10000)throw Error('Choose 100–10000 frames.');
const load=name=>require(path.join(stage,'source','javascript',name));
const {Canvas}=load('kit/canvas'),{Recorder,play}=load('kit/record'),G=load('kit/gauges');
const style=load('qm_mstyle'),fonts=load('qm_fontswap'),dash=load('qm_dash'),themes=load('kit/themes');
style.install(G);style.enable(true);fonts.install();fonts.enable(true);dash.registerTheme(themes);
try {load('qm_hold').setOn(true);} catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
const theme=themes.theme('qm_msport'), layouts=['phantom','apex','velocity','stealth','circuit'];
if(process.argv[5]==='all')layouts.push('drag','twin','trace');
const profiles=['custom','daily','performance','track','diagnostics'];
const rec=new Recorder(1600,520),cv=new Canvas(1600,520);
const elapsed=[];
const d={rpm:6500,speed:160.934,gear:4,gearMode:'M',boost:1.93,boostTarget:2,oil:102,
    coolant:90,iat:29,gearbox:80,lambda:.82,throttle:100,gLat:.27,gLong:.31,brakeOn:false,awd:'_4WD_ALTERNATIV'};
const o={G,P:n=>n==null?null:n*14.5037738,T:n=>n==null?null:n*1.8+32,V:n=>n==null?null:n/1.609344,
    pU:'psi',pDec:1,tU:'°F',vU:'mph',red:7200,max:8000,boostMax:37,gearText:x=>({letter:'M',num:String(x.gear),est:false}),
    peakBoost:2.07,xd:{rear:70,nm:204},demo:true,torque:487,torqueU:'lb-ft',torqueMax:665,peakTorque:514,
    power:493,powerU:'hp',powerMax:600,peakPower:520,peakG:.79,full:false,
    gaugeChoice:'gearbox',shiftIndicator:'segments',displayProfile:'custom'};
function draw(i) {
    d.rpm=1200+(i*53)%6700;d.speed=20+(i*.7)%180;
    d.boost=i%61===0?null:Math.max(0,(d.rpm-2000)/3000);
    const layout=layouts[Math.floor(i/12)%layouts.length], profile=profiles[Math.floor(i/60)%5];
    o.playLayout=layout;o.displayProfile=profile;
    o.tU=i%120<60?'°F':'°C';o.T=o.tU==='°F'?n=>n==null?null:n*1.8+32:n=>n;
    rec.reset();rec.clear(theme.bg);
    dash.drawQm(rec,theme,d,o);
    play(rec.words(),cv);
}
for(let i=0;i<40;i++)draw(i);
if(global.gc)global.gc();
const before=process.memoryUsage(), cpu=process.cpuUsage(), start=process.hrtime.bigint();
for(let i=0;i<frames;i++){
    const a=process.hrtime.bigint();draw(i);elapsed.push(Number(process.hrtime.bigint()-a)/1e6);
}
const wallMs=Number(process.hrtime.bigint()-start)/1e6;
const cpuUsed=process.cpuUsage(cpu);
if(global.gc)global.gc();
const after=process.memoryUsage();elapsed.sort((a,b)=>a-b);
const pct=p=>+elapsed[Math.ceil(elapsed.length*p)-1].toFixed(2);
const report={frames,warmupFrames:40,desktopNode:process.version,layoutSwitchEvery:12,profileSwitchEvery:60,
    medianMs:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99),maxMs:pct(1),
    wallMs:+wallMs.toFixed(2),cpuMs:(cpuUsed.user+cpuUsed.system)/1000,
    gcRequested:!!global.gc,memoryBefore:before,memoryAfter:after,heapDelta:after.heapUsed-before.heapUsed,
    rssDelta:after.rss-before.rss};
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
