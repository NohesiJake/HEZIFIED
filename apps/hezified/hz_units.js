'use strict';
// Presentation boundary. Only canonical values enter these functions.
// No raw samples, logger rows, limits or diagnostic request definitions are rewritten.
const finite=Number.isFinite;
const PSI=100000*0.0254*0.0254/(0.45359237*9.80665);
// Same dial endpoints as the live boost gauge, including legacy rounded scales.
const BOOST_MAX = { '2.55': [2.55, 37, 255], '2.0': [2, 30, 200], '2.5': [2.5, 36, 250], '3.0': [3, 44, 300], '3.5': [3.5, 50, 350] };
for (const psi of [60,70,80]) BOOST_MAX[String(psi/PSI)] = [psi/PSI,psi,100*psi/PSI];
const HP=550*0.3048*0.45359237*9.80665/1000;
const FT_LB=0.3048*0.45359237*9.80665;
const GAL=231*Math.pow(.0254,3)*1000;
const usa={speedUnit:'mph',tempUnit:'f',pressUnit:'psi',powerUnit:'hp',torqueUnit:'lbft',
    distanceUnit:'mi',shortUnit:'ft',volumeUnit:'gal',economyUnit:'mpg',massUnit:'lb',flowUnit:'gps',mixtureUnit:'afr'};
const metric=Object.assign({},usa,{speedUnit:'kmh',tempUnit:'c',pressUnit:'bar',powerUnit:'kw',torqueUnit:'nm',
    distanceUnit:'km',shortUnit:'m',volumeUnit:'l',economyUnit:'l100',massUnit:'kg'});
const keys=Object.keys(usa);
const corners=[];
for(const suffix of ['Vector','Halo'])for(const c of 'ABCD')corners.push('unit'+c+suffix);
// One settings source per application instance. The desktop renderer binds its own
// validated preferences before each synchronous render.
let source=null;
function bind(st){source=st;}
function unbind(st){if(source===st)source=null;}
function get(k,st=source){return st&&st.get(k)||usa[k];}
function preset(st){
    if(st.get('customUnits')==='on'||corners.some(k=>st.get(k)&&st.get(k)!=='auto'))return 'Custom';
    const same=p=>keys.every(k=>k==='powerUnit'||get(k,st)===p[k]);
    return same(usa)?'USA':same(metric)?'Metric':'Custom';
}
function changes(name){
    if(name==='custom')return {customUnits:'on'};
    if(name!=='usa'&&name!=='metric')return null;
    const values=Object.assign({customUnits:'off'},name==='usa'?usa:metric);
    delete values.powerUnit; // Historical preference, no longer an active display.
    corners.forEach(k=>{values[k]='auto';});
    return values;
}
const scale=(v,k)=>finite(v)?v*k:null;
const factors={psi:PSI,kpa:100,bar:1,lbft:1/FT_LB,nm:1,kgm:1/9.80665,hp:1/HP,ps:1000/(75*9.80665),kw:1,
    mph:1/1.609344,kmh:1,mi:1/1.609344,km:1,ft:1/.3048,m:1,gal:1/GAL,l:1,lb:1/.45359237,kg:1,
    gps:1,lbmin:60/453.59237};
const labels={psi:'psi',kpa:'kPa',bar:'bar',lbft:'lb-ft',nm:'Nm',kgm:'kgm',hp:'HP',ps:'PS',kw:'kW',
    mph:'mph',kmh:'km/h',mi:'mi',km:'km',ft:'ft',m:'m',gal:'US gal',l:'L',lb:'lb',kg:'kg',
    gps:'g/s',lbmin:'lb/min',mpg:'US MPG',l100:'L/100 km',f:'°F',c:'°C'};
function unit(key,st){return labels[get(key,st)]||'';}
function convert(v,key,st){
    if(!finite(v))return null;
    const id=get(key,st);
    if(key==='tempUnit')return id==='f'?v*1.8+32:v;
    if(key==='economyUnit')return v<0?null:id==='mpg'?v>0?100*GAL/(1.609344*v):null:v;
    return finite(factors[id])?scale(v,factors[id]):null;
}
// Gasoline-equivalent scale for every blend. Only convert known raw Lambda.
function mixture(value,mode=get('mixtureUnit'),kind='lambda'){
    if(!finite(value)||value<=0)return null;
    if(kind==='afr')return value;
    if(kind!=='lambda'||(mode!=='lambda'&&mode!=='afr'))return null;
    return mode==='lambda'?value:value*14.7;
}
function mix(v){return mixture(v);}
function compactMixture(){return name()==='AFR'?'AFR EQ':'LAMBDA';}
function name(){return get('mixtureUnit')==='lambda'?'LAMBDA':'AFR';}
function fixed(v,n=2){return finite(v)?(Math.round((v+Math.sign(v)*Number.EPSILON*Math.max(1,Math.abs(v)))*Math.pow(10,n))/Math.pow(10,n)).toFixed(n):'--';}
// A recording pause is presentation only. Never let it become a
// number in history, calculations, warnings or the CSV.
function ratio(v,state){return v==null && state && state.mixturePaused===true?'PAUSED':fixed(mix(v));}
function pressure(v,dec){return fixed(convert(v,'pressUnit'),dec===undefined?(get('pressUnit')==='bar'?2:1):dec)+' '+unit('pressUnit');}
function temperature(c,st){
    return finite(c)?fixed(convert(c,'tempUnit',st),0)+' '+unit('tempUnit',st):'--';
}
function lightNote(note,st){
    return typeof note==='string'?note.replace(/(-?\d+(?:\.\d+)?) °C/g, (_,v)=>temperature(Number(v),st)):note;
}
function text(key,v,fallback,st=source){
    const n=Number(v);
    const value=(x,k,d)=>fixed(convert(x,k,st),d)+' '+unit(k,st);
    if(['oilWarn','iatAlert','gearboxAlert','coolantAlert'].includes(key)&&finite(n)&&n>0)return temperature(n,st);
    if(key==='tankSize')return value(n,'volumeUnit',2);
    if(key==='maxPower')return value(n,'powerUnit',1);
    if(key==='maxTorqueKgm')return value(n*9.80665,'torqueUnit',1);
    if(key==='boostMax')return value(n,'pressUnit',2);
    if(/^proSpeed/.test(key))return value(n*1.609344,'speedUnit',0);
    if(/^proBoost/.test(key)&&n>0)return value(n/PSI,'pressUnit',2);
    if(key==='ambientFrom' && finite(n)){
        const top=BOOST_MAX[st && st.get('boostMax')]||BOOST_MAX['2.55'];
        const u=get('pressUnit',st);
        const limit=top[u==='psi'?1:u==='kpa'?2:0]*n/100;
        return n+'% (about '+fixed(limit,u==='bar'?2:1)+' '+unit('pressUnit',st)+')';
    }
    if(v==='lambda' && key!=='mixtureUnit')return get('mixtureUnit',st)==='lambda'?'LAMBDA':'AFR';
    return fallback;
}
function graph(g){
    if(!g||!g.range)return g;
    const title=g.range[0];
    const k=(title==='BOOST · BAR'||title==='ACTUAL · BAR')?'pressUnit':title==='INTAKE · °C'?'tempUnit':null;
    if(!k&&title!=='LAMBDA')return g;
    const fn=k?v=>convert(v,k):mix;
    const label=k?title.split(' · ')[0]+' · '+unit(k).toUpperCase():name();
    return Object.assign({},g,{range:[label,fn(g.range[1]),fn(g.range[2])],samples:g.samples.map(p=>[p[0],fn(p[1])])});
}
module.exports={BOOST_MAX,temperature,lightNote,bind,unbind,get,keys,usa,metric,preset,changes,unit,convert,mixture,mix,name,compactMixture,ratio,text,pressure,graph,fixed,PSI,HP,GAL};
