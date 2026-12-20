'use strict';
// Presentation only. A saved ID never enables a renderer, a reader or a log.
const P=require('./hz_powertrain'), Policy=require('./hz_channel_policy');
const Units=require('./hz_units'), {TTL}=require('./qm_freshness');
const limits={head:42,cluster:4,hud:2};
const temperatures=['oil','coolant','oilPressure','egs'];
const titles={
    rpm:'Engine',speed:'Speed',gear:'Gear',pedal:'Pedal',platePct:'Throttle plate',
    boostActual:'Boost actual',boostTarget:'Boost target',ambient:'Outside',iat:'Intake air',chargeAir:'Charge air',
    coolant:'Coolant',oil:'Engine oil',egs:'Trans oil',maf:'Air flow',stft1:'Short trim B1',ltft1:'Long trim B1',
    lambdaCmd:'Target mix',fuelLitres:'Fuel level',hpfp:'Rail pressure',timing:'Cyl 1 advance',lambda:'O2 sensor 1',
    lpfp:'Low pressure',ethanol:'Engine ethanol',mapAbs:'Manifold ABS',boostDelta:'Boost delta',
    stft2:'Short trim B2',ltft2:'Long trim B2',misfire:'Misfires',torque:'Torque',stage:'Selector',gearMode:'Drive mode',
    oilPressure:'Oil pressure',knock:'Knock',batteryVoltage:'Battery',portDuty:'Port duty',
    cylinderCorrections:'Cyl corrections',turboSpeed:'Turbo CALC',wastegate:'Wastegate EST'
};
const reasons={
    oilPressure:'Needs approved DME and paired ambient pressure',
    knock:'Needs verified DME flag and zero definition',
    batteryVoltage:'No verified battery terminal reader',
    portDuty:'Needs a verified port controller feed',
    cylinderCorrections:'Needs verified cylinder order and retard units',
    boostDelta:'Pressure measurement sites not verified',
    ethanol:'Needs confirmed engine ethanol data',
    egs:'Needs an EGS oil sensor reply',gear:'Needs a reported gear',
    fuelLitres:'Needs tank data with Fuel mix enabled',
    lpfp:'Needs qualified low-side pressure',
    turboSpeed:'Needs running engine, boost and measured air',
    wastegate:'Needs running engine, boost and throttle',
    pedal:'Needs a fresh driver pedal, not throttle plate',
    lambda:'Needs a fresh wideband reading'
};
const observed=['maf','mapAbs','stft1','ltft1','stft2','ltft2','lambdaCmd'];
function compatible(place,id){
    return Policy.includes(id) && (place==='head' ||
        !['misfire','cylinderCorrections','gear','speed','stage','gearMode'].includes(id));
}
function key(place){return 'gaugeSlots_'+place;}
function decode(place,text){
    if(!limits[place]||typeof text!=='string'||text.length>1024||text.slice(0,3)!=='v1:')return null;
    const ids=text.slice(3).split(',');
    if(ids.length!==limits[place]||!ids.some(Boolean)||ids.some(id=>id&&!compatible(place,id)))return null;
    return ids;
}
function read(st,place){return decode(place,st.get(key(place)));}
function save(st,place,ids){
    const value=ids?'v1:'+ids.join(','):'';
    if(!limits[place]||st.readFailure||st.memoryOnly||(ids&&!decode(place,value)))return false;
    const old=st.get(key(place));
    st.set(key(place),value,'user');
    if(st.writeFailure){st.set(key(place),old,'rollback');return false;}
    return st.get(key(place))===value;
}
function pages(ids){
    let i=ids.length;
    while(i&&!ids[i-1])i--;
    return Math.max(1,Math.ceil(i/6));
}
function snapshot(ids,d,units,model){
    return ids.map(id=>id?reading(id,d,units,model):null);
}
function reading(id,d,units,model){
    const r=P.byId.get(id),k=r?r.key:id;
    const meta=(d.freshness||{})[k]||{};
    const fresh=meta.status==='VALID'&&Number.isFinite(meta.ageMs)&&meta.ageMs>=0&&meta.ageMs<TTL[k];
    const item={id,label:titles[id],text:'--',unit:'',detail:'',reason:reasons[id]||'Waiting for a verified sample'};
    if(meta.status==='STALE'||(meta.status==='VALID'&&meta.ageMs>=TTL[k]))item.reason='Reading expired';
    if(meta.status==='INVALID')item.reason='Invalid reading';
    if(r){
        if(id==='pedal'&&meta.source==='Engine pedal')item.label='Abs pedal';
        if(id==='lambda'||id==='lambdaCmd')item.label=(id==='lambdaCmd'?'Target ':'')+Units.compactMixture();
        if(id==='pedal' && require('./qm_coverage').driverPedal(d)===null)return item;
        if(P.value(id,d)===null || (id==='gear'&&d.gear===0)){
            if(id==='lambda'&&d.mixturePaused)item.reason='Paused during recording';
            return item;
        }
        const v=P.display(r,d,units);
        item.text=id==='gear'&&d.gear===-1?'R':v.text;
        item.unit=r.unit==='ratio'?'':v.unit;
        if(id==='boostActual'||id==='boostTarget'||id==='hpfp')item.text=Units.fixed(units.P(d[k]),id==='hpfp'?0:units.pDec);
    }else if(id==='turboSpeed'||id==='wastegate'){
        const v=model&&(id==='turboSpeed'?model.speed:model.position);
        if(!Number.isFinite(v)||v<0||(id==='wastegate'&&v>100))return item;
        item.text=v.toFixed(0);item.unit=id==='turboSpeed'?'rpm':'%';
        item.detail=model.basis;
    }else{
        if(!fresh)return item;
        const n=d[id],vehicle=meta.source==='Vehicle signal',obd=meta.source==='OBD engine';
        if(id==='misfire'&&meta.source==='Engine unit'){
            const sum=require('./hz_telemetry').misfires(n);
            if(sum===null||n.length>12)return item;
            item.text=String(sum);item.unit='total';
            item.detail=n.map(v=>v===0?'0':String(v)).join(' / ');
        }else if(vehicle && (id==='stage'||id==='gearMode')&&typeof n==='string'&&
            (id==='stage'?/^[PRND]$/:/^[DSM]$/).test(n))item.text=n;
        else if(!Number.isFinite(n))return item;
        else if(id==='torque'&&vehicle&&n>=0){
            item.text=Units.fixed(units.TQ(n),0);item.unit=units.tqU;
        }else if(id==='ethanol'&&['Engine-reported (DME)','Engine-reported (OBD)'].includes(meta.source)&&n>=0&&n<=100){
            item.text=n.toFixed(1);item.unit='%';
        }else if(id==='lpfp'&&/^Engine unit \((58F3|5463|F40A|OBD 0A)\)$/.test(meta.source)&&n>=.5&&n<=15){
            item.text=Units.fixed(units.P(n),units.pDec);item.unit=units.pU;
        }else if(obd&&id==='mapAbs'&&n>=.01&&n<=2.55){
            item.text=Units.fixed(units.P(n),units.pDec);item.unit=units.pU;
        }else if(obd&&(id==='stft2'||id==='ltft2')&&n>=-100&&n<=99.21875){
            item.text=n.toFixed(1);item.unit='%';
        }else return item; // Unqualified fields stay empty even in a populated fixture.
    }
    if(item.text!=='--')item.reason='';
    return item;
}
// Paint the compact surfaces inside the existing renderer-owned rectangles.
// Keep the bottom strip clear and preserve blank positions across dropouts.
function compact(cv,items,hud,fields){
    cv.clear([0,0,0,0]);
    fields.clear();
    const width=cv.w,height=cv.h;
    let count=items.length;
    while(count>1&&!items[count-1])count--;
    const cols=count>1?2:1,rows=count>2?2:1;
    const w=(width-(hud?12:40))/cols,h=(height-(hud?66:70))/rows;
    for(let i=0;i<count;i++){
        const v=items[i];if(!v)continue;
        fields.add(v.id);
        const x=(hud?6:20)+(i%cols+.5)*w,y=(hud?10:30)+Math.floor(i/cols)*h;
        const line=(text,offset,size,color,font)=>{
            if(!text)return;
            const o={font,align:'center',literal:true};
            while(size>14&&cv.textWidth(text,size,o)>w-10)size--;
            if(cv.textWidth(text,size,o)<=w-10)cv.text(text,x,y+offset*h,size,color,o);
        };
        line(v.label.toUpperCase(),.22,hud?17:23,'#bad7ec','bold');
        line(v.text,.64,hud?40:Math.min(66,Math.floor(h*.33)),v.reason?'#93a9bc':'#ffffff','num');
        line(v.unit,.84,hud?16:20,'#83caff','bold');
    }
}
// Reuse the existing serialized budget. Never infer a reader from a title.
function demand(ids){
    const keys=new Set();
    for(const id of ids){
        if(observed.includes(id))keys.add('monitor');
        else if(['boostActual','boostTarget','boostDelta'].includes(id))keys.add('boostCtl');
        else if(['iat','chargeAir'].includes(id))keys.add('iat');
        else if(['pedal','platePct','wastegate'].includes(id))keys.add('throttle');
        else if(['lambda','timing','oil','hpfp','lpfp','egs','ethanol','misfire'].includes(id))keys.add(id);
    }
    return keys;
}
module.exports={demand,titles,reasons,limits,temperatures,observed,compatible,decode,read,save,pages,snapshot,reading,compact};
