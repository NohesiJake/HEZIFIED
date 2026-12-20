'use strict';
// Test staged production code. No diagnostics, real telemetry or live renderer.
const path=require('path'),assert=require('assert'),fs=require('fs');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=k=>require(path.join(stage,'source/javascript',k));
const {Canvas}=load('kit/canvas'), Pro=load('hz_pro'), H=load('hezified_layout');
const sim=require('../tools/simulator/render').create(stage,path.resolve(__dirname,'telemetry-fixtures.json'));
const {approved,performance}=sim.schema.scenarios;
const fields=sim.schema.proFields;
const val=k=>fields.find(f=>f.key===k).options.map(q=>q[0]);
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
const sets=load('kit/app-spec.json').settings;
assert.equal(sets.length,261);
assert.equal(sets.reduce((n,k)=>n+(k.options||[]).length,0),1768-16*2+65); // legacy keys retained plus explicit actual/EGS choices
assert.equal(sim.schema.layouts.length,12);
assert.deepStrictEqual(sim.schema.layouts.slice(8,10),['twinpro','racepro']);
assert.deepStrictEqual([performance.rpm,performance.gear,performance.ethanol,performance.throttle],[6500,'4',70,100]);
close(performance.speed*0.621371192237334,120);close(performance.boostActual*14.503773773020923,42.5);close(performance.lpfp*14.503773773020923,76);
const s={playLayout:'racepro',rpm:4100,gear:'3',speed:62,vUnit:'mph',red:7200,boostActual:12.4,peak:25,boostMax:37,
    pUnit:'psi',lpfp:76/14.503773773020923,hpfp:200,oil:101.66667,coolant:90,iat:29.44444,T:v=>v*1.8+32,tUnit:'°F',
    lambda:.82,throttle:68,ethanol:72,timing:12,torque:410};
const c=Pro.config(s);
assert.deepStrictEqual(c.slots.map(k=>Pro.reading(s,c,k).text),['12.4','12.05','72','68','76','194','215','85']);
close(Pro.reading(s,c,'boostActual').ratio,12.4/50);
close(Pro.reading(s,c,'boostActual').peak,.5);
close(Pro.reading(s,c,'throttle').ratio,.68);
close(Pro.reading(s,c,'ethanol').ratio,.72);
close(Pro.reading(s,c,'lpfp').ratio,76/14.503773773020923/10);
assert.equal(Pro.reading(s,c,'hpfp').text,'2901');
assert.equal(Pro.reading(s,c,'timing').text,'12.0');
assert.equal(Pro.reading({...s,ethanol:null},c,'ethanol').text,'--');
assert.equal(Pro.reading({...s,lpfp:null},c,'lpfp').ratio,null);
assert.equal(Pro.reading({...s,boostActual:null},c,'boostActual').peak,null);
assert(Pro.reading(s,c,'unknown').retired);
for (const k of Pro.slots) assert.deepStrictEqual(val(k),val('dashGauge'));
for(const layout of ['racepro','twinpro']){
    const defaults=Pro.settings({get:k=>sets.find(f=>f.key===k).default},layout);
    assert.deepStrictEqual(Pro.config({...s,playLayout:layout,pro:defaults}).slots,c.slots);
}
for(const p of val('proBoost')){
    for(const u of ['bar','psi','kPa']){
        const boost=u==='bar'?1:u==='psi'?load('hz_units').PSI:100;
        const test={...s,pUnit:u,boostActual:boost,pro:{proBoost:p}};
        close(Pro.reading(test,Pro.config(test),'boostActual').ratio,load('hz_units').PSI/(+p));
    }
}
for(const k of ['proRpm','proSpeed'])for(const v of val(k))for(const vUnit of ['mph','km/h']){
    const p=Pro.config({...s,vUnit,pro:{[k]:v}});
    const speed=k==='proSpeed', max=speed?p.speed:p.rpm;
    assert.equal(max,speed&&vUnit==='km/h'?Math.round(v/0.621371192237334):Number(v));
    close(Pro.angle(0,max),187);close(Pro.angle(max,max),446);close(Pro.angle(max/2,max),316.5);
    assert.equal(Pro.angle(null,max),null);assert.equal(Pro.angle(NaN,max),null);
    close(Pro.angle(max+100,max),446);
    const ticks=Pro.ticks(max,speed);
    assert(ticks[0].label && ticks[ticks.length-1].label);
    ticks.forEach((t,i)=>{close(t.a,187+259*t.v/max);if(i)assert(t.v>ticks[i-1].v);});
}
const themes=['phantom','yellow','crimson','purple','green','white','orange','pink'];
assert.deepStrictEqual(val('dashAccent'),['phantom', 'yellow', 'crimson', 'purple', 'green', 'white', 'orange', 'pink', 'inherit', 'ice', 'midnight', 'gray', 'cobalt']);
assert.deepStrictEqual(themes.map(dashAccent=>Pro.config({...s,pro:{dashAccent}}).colors[0]),
    ['#0088ff','#ffd500','#ff2545','#963cff','#70ff00','#f2f7ff','#ff7900','#ff299d']);
const chosen=Pro.config({...s,pro:{dashAccent:'yellow',proNeedle:'cyan',proFace:'green',proBar:'orange',
    proValue:'white',proShift:'purple',proAccent:'crimson',proBackground:'black',proTheme:'day'}});
assert.deepStrictEqual([chosen.colors[0],chosen.needle,chosen.bar[0],chosen.value,chosen.shift[0],chosen.accent,chosen.bg,chosen.day],
    ['#70ff00','#37faff','#ff7900','#f2f7ff','#963cff','#ff7890','#000000',true]);
assert.deepStrictEqual([chosen.rpm,chosen.red,chosen.boost],[c.rpm,c.red,c.boost]);
const low=Pro.config({...s,pro:{custom:{face:'#000000',needle:'#000000',value:'#000000',accent:'#000000'}}});
for(const col of [low.colors[0],low.needle,low.value,low.accent])assert(parseInt(col.slice(1,3),16)>=127);
function inspect(data,w=1140,h=480) {
    const cv=new Canvas(w,h), labels=[],needles=[],bars=[];
    const text=cv.text,line=cv.line,rect=cv.fillRect;
    cv.text=function(v,x,y,size,color,opts){
        const width=this.textWidth(String(v),size,opts);
        const a=opts.align==='right'?x-width:opts.align==='left'?x:x-width/2;
        assert(a>=-1 && a+width<=w+1 && y<=h && y>=0,'bounds '+v);
        labels.push(String(v));return text.apply(this,arguments);
    };
    cv.line=function(x,y,u,v,thick,color){
        if(color==='#ff1616')needles.push((Math.atan2(u-x,y-v)*180/Math.PI+360)%360);
        return line.apply(this,arguments);
    };
    cv.fillRect=function(x,y,b,d,color){
        if(x===Math.round(.016*w) && y>50 && y<h*.32)bars.push([d,color]);
        return rect.apply(this,arguments);
    };
    H.drawWidget(cv,data);
    return {labels,needles,bars};
}
for(const playLayout of ['racepro','twinpro']){
    const frame=inspect({...s,playLayout});
    for(const t of ['4100','62','3','12.4','76','ETHANOL'])assert(frame.labels.includes(t),t);
    close(frame.needles[0],(187+259*4100/(playLayout==='racepro'?9000:8000))%360);
    if(playLayout==='twinpro')close(frame.needles[1],(187+259*62/160)%360);
    const no=inspect({...s,playLayout,rpm:null,speed:null,gear:'',intro:.5});
    assert(no.labels.includes('NO DATA') && !no.labels.includes('STARTUP SWEEP') && !no.needles.length);
    const hot=inspect({...s,playLayout,oil:133,rpm:8100,intro:.5,shiftCall:{word:'LATE',rpm:7500}});
    assert(hot.labels.includes('OIL HOT')&&!hot.labels.includes('LATE')&&!hot.labels.includes('STARTUP SWEEP'));
    const intro=inspect({...s,playLayout,intro:.42});
    assert(intro.labels.includes('STARTUP SWEEP'));assert.deepStrictEqual(intro.needles,frame.needles);
    assert(!inspect({...s,playLayout,rpm:6200,pro:{proRed:'5500'}}).labels.includes('SHIFT'));
    assert(inspect({...s,playLayout,rpm:7300,pro:{proRed:'9000'}}).labels.includes('SHIFT'));
    for(const surface of sim.schema.surfaces) {
        const render=(accent,opts,values)=>sim.render({preferences:{layout:playLayout,surface,accent,...opts},telemetry:values||approved});
        const blue=render('phantom'),yellow=render('yellow');
        assert(!Buffer.from(blue.d).equals(yellow.d),playLayout+' palette '+surface);
        assert(Buffer.from(blue.d).equals(render('phantom').d),'cache switch');
        const absent=render('phantom',{status:'stale'});
        assert(!Buffer.from(blue.d).equals(absent.d),'stale values');
        assert(Buffer.from(absent.d).equals(render('phantom',{status:'disconnected'},performance).d),'retained telemetry');
        if(surface!=='hud')assert(!Buffer.from(blue.d).equals(render('phantom',{proNeedle:'white'}).d));
        if(surface==='dashboard'){
            const out=process.argv[3]&&path.resolve(process.argv[3]);
            if(out)fs.mkdirSync(out,{recursive:true});
            const hashes=new Set();
            for(const name of themes.concat(['demo','sweep'])){
                const cv=name==='demo'?render('phantom',{},performance):name==='sweep'?render('phantom',{intro:.38}):render(name);
                const png=cv.png();
                hashes.add(require('crypto').createHash('sha256').update(png).digest('hex'));
                if(out)fs.writeFileSync(path.join(out,playLayout+'-'+name+'.png'),png);
            }
            assert.equal(hashes.size,10);
            for(const [key,value] of Object.entries({proFace:'purple',proValue:'green',proAccent:'crimson',proBar:'orange',
                    proShift:'pink',proTheme:'day',proBackground:'bright'})){
                assert(!Buffer.from(blue.d).equals(render('phantom',{[key]:value}).d),key+' '+playLayout);
            }
            for(const key of ['face','needle','value','bar','accent','shift']){
                assert(!Buffer.from(blue.d).equals(render('phantom',{custom:{[key]:'#cd33ff'}}).d),key);
                assert(Buffer.from(blue.d).equals(render('phantom',{custom:{[key]:'unsafe'}}).d),key);
            }
            for(const dashAccent of themes){
                const hot=inspect({...s,playLayout,oil:135,pro:{dashAccent,proValue:'crimson',proShift:'crimson'}});
                assert(hot.labels.includes('OIL HOT'));
            }
        }
    }
    for(const key of val('dashGauge'))inspect({...s,playLayout,pro:{dashGauge:key,proL2:key,dashAux:key,proR4:key}},600,470);
}
const partial=inspect({...s,boostActual:25});
const active=partial.bars.filter(x=>['#0041f3','#0088ff','#26cfff'].includes(x[1]));
assert.equal(active.length,6,'half scale lights six of twelve adjacent bars');
assert(load('kit/record').layerById.size<=8,'face cache grew beyond eight');
console.log('Pro faces passed for seven surfaces, eight themes, independent overrides, metric/US scales, live needle endpoints, bars, gaps, warning and sweep priority.');
