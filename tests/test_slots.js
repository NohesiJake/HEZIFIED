'use strict';
const assert=require('assert').strict,path=require('path'),fs=require('fs');
const get=k=>require(path.resolve(process.argv[2]||'dist/hezified','source/javascript',k));
const Slots=get('hz_slots'),Policy=get('hz_channel_policy'),Power=get('hz_powertrain');
const {TTL}=get('qm_freshness'),Units=get('hz_units'),{Canvas}=get('kit/canvas');
const out=process.argv[3];
if(out)fs.mkdirSync(out,{recursive:true});
assert.deepEqual(Object.keys(Slots.titles),Policy.retained);
for(const value of [null,{},'v1:gear,oil','v1:boost,oil','v1:oil,','v1:oil,oil,oil','v2:oil,egs','v1:,']){
    if(value==='v1:oil,')assert.deepEqual(Slots.decode('hud',value),['oil','']);
    else assert.equal(Slots.decode('hud',value),null);
}
assert(!Slots.compatible('hud','misfire'));
assert.deepEqual([...Slots.demand(['iat','chargeAir','boostTarget','boostActual','maf','stft2','oilPressure'])],['iat','boostCtl','monitor']);
const defs={
    rpm:6800,speed:0,gear:4,pedal:0,platePct:15.2,boostActual:1.13,boostTarget:1.15,
    ambient:-12,iat:34,chargeAir:40,coolant:92,oil:101,egs:78,maf:112.44,stft1:-2,ltft1:1.1,
    lambdaCmd:1,fuelLitres:37.6,hpfp:215,timing:-3.5,lambda:1.01,lpfp:5.3,ethanol:0,
    mapAbs:1.22,stft2:4,ltft2:-3,misfire:[0,1,0,0,0,0],torque:430,stage:'P',gearMode:'D'
};
const sources={lpfp:'Engine unit (58F3)',ethanol:'Engine-reported (OBD)',stage:'Vehicle signal',
    gearMode:'Vehicle signal',torque:'Vehicle signal',misfire:'Engine unit'};
function input(id){
    const r=Power.byId.get(id),key=r?r.key:id;
    const src=r?r.source:sources[id]||'OBD engine';
    const meta={source:Array.isArray(src)?src[0]:src,status:'VALID',ageMs:0};
    if(id==='boostActual'||id==='boostTarget'){
        meta.pressure=get('hz_pressure').describe(id,{did:id==='boostActual'?'580B':'4AB0'},0,true);
        meta.source=meta.pressure.source;
    }
    return {[key]:defs[id]===undefined?0:defs[id],freshness:{[key]:meta}};
}
function save(name,cv){
    if(out)fs.writeFileSync(path.join(out,name+'.png'),cv.png());
}
for(const mode of ['metric','usa']){
    Units.bind({get:k=>Units[mode][k]});
    const unit={};
    for(const [name,key] of [['P','pressUnit'],['T','tempUnit'],['TQ','torqueUnit'],['V','speedUnit']]){
        unit[name]=v=>Units.convert(v,key);unit[name.toLowerCase()+'U']=Units.unit(key);
    }
    unit.pDec=mode==='metric'?2:1;
    const model={speed:137500,position:68,basis:'Sport display'};
    const values=Policy.retained.map(id=>{
        const d=input(id),f=Object.values(d.freshness)[0],key=Object.keys(d.freshness)[0];
        const v=Slots.reading(id,d,unit,model);
        if(id==='turboSpeed'||id==='wastegate'){
            assert(/CALC|EST/.test(v.label));assert.equal(Slots.reading(id,d,unit,null).text,'--');
        }else if(defs[id]===undefined)assert(v.reason&&v.text==='--',id);
        else{
            assert.notEqual(v.text,'--',id);
            f.ageMs=TTL[key];assert.equal(Slots.reading(id,d,unit).text,'--',id);
            f.ageMs=0;f.source='unknown';assert.equal(Slots.reading(id,d,unit).text,'--',id);
            assert.equal(Slots.reading(id,input(id),unit).text,v.text);
        }
        return v;
    });
    const byId=id=>values.find(v=>v.id===id);
    assert.equal(byId('ethanol').text,'0.0');assert.equal(byId('oil').unit,mode==='metric'?'°C':'°F');
    assert.equal(byId('oilPressure').text,'--');
    const head=new Canvas(1600,520);head.clear('#08111e');head.target=()=>{};
    get('hz_slot_editor').dashboard(head,['oil','coolant','egs','lambda','boostActual','oilPressure'].map(byId),
        {top:44,width:1600,bottom:512,off:0,valid:()=>false,refresh(){},page:0,pages:1,warning:'',original(){}});
    save('head-'+mode,head);
    for(const [name,w,h] of [['ID8-widget',600,470],['ID7-map',600,470],['ID8-hud',352,203],['ID8-hud-wide',353,203],['ID7-hud-source',352,203]]){
        const hud=name.includes('hud'),cv=new Canvas(w,h),fields=new Set();
        const original=cv.text.bind(cv);
        cv.text=(value,x,y,size,color,options)=>{
            assert(x-cv.textWidth(value,size,options)/2>=0&&x+cv.textWidth(value,size,options)/2<=w,value);
            assert(y-size>=0&&y<=h-(hud?45:22),value);
            original(value,x,y,size,color,options);
        };
        for(const id of Policy.retained.filter(k=>Slots.compatible(hud?'hud':'cluster',k))){
            Slots.compact(cv,[byId(id),null],hud,fields);
            assert.deepEqual([...fields],[id]);
        }
        const ids=hud?['oil','egs']:Slots.temperatures;
        Slots.compact(cv,ids.map(byId),hud,fields);
        assert.deepEqual([...fields],ids);
        save(name+'-'+mode,cv);
    }
}
console.log('38 retained display identities, stale and missing data, units and compact geometry passed.');
