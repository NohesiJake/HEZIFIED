'use strict';
// Supported measurements, not an ECU definition file. No reader or timers.
// Units here are native CSV units. The display uses the owner's unit choices.
const Policy=require('./hz_channel_policy');
const Pressure=require('./hz_pressure');
const {TTL}=require('./qm_freshness');
const Units=require('./hz_units');
const vehicle='Vehicle signal', engine='Engine unit', obd='OBD engine';
function row(id,label,unit,column,digits,min,max,source,key=id) {
    return Object.freeze({id,label,unit,column,digits,min,max,source,key});
}
const rows=Object.freeze([
    row('rpm','RPM','rpm','rpm',0,0,12000,vehicle),
    row('speed','Speed','km/h','speed_kmh',1,0,500,vehicle),
    row('gear','Gear','','gear',0,-1,10,vehicle),
    row('pedal','Accelerator pedal','%','pedal_pct',1,0,100,['Accelerator pedal','Engine pedal'],'throttle'),
    row('platePct','Throttle plate','%','throttle_plate_pct',1,0,100,'Throttle plate sensor','throttle'),
    row('boostActual','Boost actual','bar','boost_actual_bar',3,-1,4,engine),
    row('boostTarget','Boost target','bar','boost_target_bar',3,-1,4,engine),
    row('ambient','Ambient','°C','ambient_c',1,-50,60,vehicle),
    row('iat','Intake air','°C','iat_c',1,-40,150,'Intake air sensor'),
    row('chargeAir','Charge air','°C','charge_air_c',1,-40,150,'Charge air cooler','iat'),
    row('coolant','Coolant','°C','coolant_c',1,-40,160,vehicle),
    row('oil','Oil temp','°C','oil_c',1,-40,170,[vehicle,engine]),
    row('egs','TCU oil temp','°C','egs_oil_c',1,-40,160,'EGS oil sensor'),
    row('maf','Mass air flow','g/s','maf_g_s',2,0,655.35,obd),
    row('stft1','Short trim B1','%','stft1_pct',2,-100,99.21875,obd),
    row('ltft1','Long trim B1','%','ltft1_pct',2,-100,99.21875,obd),
    row('lambdaCmd','Target mixture','ratio','lambda_target',4,.5,1.6,obd),
    row('fuelLitres','Fuel level','L','fuel_l',1,0,254,vehicle),
    row('hpfp','Rail gauge pressure','bar','hpfp_bar',1,0,500,['Rail gauge sensor','Rail minus atmosphere']),
    row('timing','Cyl 1 advance','° BTDC','timing_deg',1,-64,63.5,'Cylinder 1 advance'),
    row('lambda','O2 sensor 1','ratio','lambda',3,.5,1.6,'Wideband sensor 1')
]);
const byId=new Map(rows.map(r=>[r.id,r]));
// Comparison groups describe reference quantities, never the origin of a
// vehicle sample. A tune, sensor brand or CAN preference grants no readings.
const references=Object.freeze({
    MHD:['rpm','speed','gear','pedal','boostTarget','atmosphere','ambient',
        'iat','chargeAir','coolant','oil','transOil','egs','maf','stft1','ltft1','lambdaCmd','fuelLitres'],
    BM3:['rpm','speed','gear','pedal','boostTarget','iat','coolant','transOil',
        'maf','hpfp','timing','lambda'],
    'MHD+':[], 'PI+':[], 'ReFlex legacy':[], 'ReFlex+':[], REV2:[]
});
function candidates(groups) {
    const ids=new Set();
    for(const name of groups){
        if(Object.prototype.hasOwnProperty.call(references,name))
            for(const id of references[name])ids.add(id);
    }
    return rows.filter(r=>ids.has(r.id));
}
// These are existing decoder selections, never instructions to request a
// channel. Keep the raw identifier out of reports and recorded data.
function decodedSource(key,candidate,measuredBaro) {
    if(!candidate)return null;
    const {did,obd}=candidate;
    switch(key){
    case 'boost': {
        // Internal estimate input, never the boostActual column.
        const reference=measuredBaro?' gauge':' / baro estimated';
        if(did==='F470')return 'DME F470 sensor A'+reference+' / site ?';
        if(did==='F487'||did==='F40B')return 'DME '+did+' manifold'+reference;
        if(obd==='0B')return 'OBD 0B manifold'+reference;
        break;
    }
    case 'throttle':
        if(did==='F449'||obd==='49')return 'Engine pedal';
        if(did==='F411'||obd==='11')return 'Throttle plate sensor';
        break;
    case 'timing':
        if(did==='F40E'||obd==='0E')return 'Cylinder 1 advance';
        break;
    case 'lambda':
        if(did==='F424'||did==='F434'||obd==='24'||obd==='34')return 'Wideband sensor 1';
        break;
    case 'hpfp':
        if(did==='F423'||obd==='23')return 'Rail gauge sensor';
        if(did==='F459' && measuredBaro)return 'Rail minus atmosphere';
        break;
    case 'iat':
        if(did==='F477')return 'Charge air cooler';
        if(did==='F40F'||obd==='0F')return 'Intake air sensor';
        break;
    case 'egs':
        if(did==='6000')return 'EGS oil sensor';
        break;
    }
    return null;
}
// Resolve provider keys only on the diagnostic page. This is not a saved-ID
// migration: the legacy throttle and gearbox slots each had mixed sources.
function diagnosticId(key,source){
    if(key==='throttle')return source==='Throttle plate sensor'?'platePct':
        source==='Accelerator pedal'||source==='Engine pedal'?'pedal':null;
    if(key==='iat' && source==='Charge air cooler')return 'chargeAir';
    return Policy.includes(key)?key:null;
}
const groups={
    Engine:['rpm','speed','pedal','platePct'],
    'Boost and air':['boostActual','boostTarget','maf'],
    'Fuel and ethanol':['fuelLitres','hpfp','lambda','lambdaCmd','stft1','ltft1'],
    'Ignition and knock':['timing'],
    Temperatures:['ambient','iat','chargeAir','coolant','oil'],
    Transmission:['gear','egs'],
    'Port injection':[],
    'Auxiliary sensors':[]
};
function group(id){return Object.keys(groups).find(k=>groups[k].includes(id))||'Other';}
function categories(ids){
    return ['All',...Object.keys(groups).filter(k=>ids.some(id=>groups[k].includes(id)))];
}
const observations=new Set(['maf','stft1','ltft1','lambdaCmd']);
function current(id,f) {
    const r=byId.get(id);
    if(!r || !f || f.status!=='VALID' || !Number.isFinite(f.ageMs) ||
        f.ageMs<0 || f.ageMs>=TTL[r.key])return false;
    if(id==='boostActual'||id==='boostTarget')return Pressure.trusted(id,f);
    return Array.isArray(r.source)?r.source.includes(f.source):r.source===f.source;
}
function value(id,d) {
    const r=byId.get(id);
    if(!r || !d || !d.freshness || !current(id,d.freshness[r.key]))return null;
    const v=d[r.key];
    if(!Number.isFinite(v) || v<r.min || v>r.max || (id==='gear' && !Number.isInteger(v)))return null;
    return v;
}
function display(r,d,u) {
    let n=value(r.id,d),unit=r.unit,precision=r.digits;
    if(unit==='ratio')return {text:Units.ratio(n,r.id==='lambda'?d:null),unit:Units.name()};
    if(unit==='g/s' || unit==='L'){
        const key=unit==='L'?'volumeUnit':'flowUnit';
        n=Units.convert(n,key);
        unit=Units.unit(key);
    }
    else if(unit==='bar' && u.P){unit=u.pU;precision=u.pDec;if(n!==null)n=u.P(n);}
    else if(unit==='°C' && u.T){unit=u.tU;if(n!==null)n=u.T(n);}
    else if(unit==='km/h' && u.V){unit=u.vU;if(n!==null)n=u.V(n);}
    return {text:Number.isFinite(n)?n.toFixed(precision):'--',unit};
}
// These three existing gauges have no new catalog row or CSV authority.
// The engine ethanol reader itself enforces same-reader confirmation of zero.
// Relative-to-manifold rail pressure cannot qualify an LPFP choice.
const instrumentOnly=[
    ['ethanol',0,100,['Engine-reported (DME)','Engine-reported (OBD)']],
    ['lpfp',.5,15,['Engine unit (58F3)','Engine unit (5463)','Engine unit (F40A)','Engine unit (OBD 0A)']],
    ['torque',0,Infinity,[vehicle]]
];
function acceptsIdentity(identity) {
    const family=identity && identity.present && identity.family;
    return !family || family==='B58' || family==='S58';
}
function create() {
    const seen=new Set();
    let family;
    function reset(){seen.clear();family=undefined;}
    function observe(d,identity) {
        // Standard readings can prove themselves without DME identification.
        // No inference from the screen generation, tune setting or model.
        const next=identity && identity.present && identity.family || '';
        if(next!==family){seen.clear();family=next;}
        if(!acceptsIdentity(identity))return;
        for(const r of rows){
            const f=d.freshness[r.key];
            if(f && f.status==='UNSUPPORTED')seen.delete(r.id);
            else if(value(r.id,d)!==null)seen.add(r.id);
        }
        for(const [key,min,max,sources] of instrumentOnly){
            const f=d.freshness[key], v=d[key];
            if(!f)continue;
            if(f.status==='UNSUPPORTED')seen.delete(key);
            else if(f.status==='VALID' && Number.isFinite(f.ageMs) && f.ageMs>=0 && f.ageMs<TTL[key] &&
                sources.includes(f.source) && Number.isFinite(v) && v>=min && v<=max)seen.add(key);
        }
    }
    const allows=id=>byId.has(id) && seen.has(id);
    const list=()=>rows.filter(r=>seen.has(r.id));
    function readiness(d,groups){
        const fields=groups?candidates(groups):rows;
        const observed=fields.filter(r=>seen.has(r.id));
        return {observed:observed.length,fresh:observed.filter(r=>value(r.id,d)!==null).length};
    }
    function options(key,ids){
        if(!Policy.gauge.test(key))return ids;
        return Policy.options(key,ids).filter(id=>id==='off' || seen.has(id) ||
            (id==='throttle' && (allows('pedal')||allows('platePct'))) ||
            (id==='iat' && allows('chargeAir')));
    }
    return {observe,reset,allows,list,options,readiness};
}
module.exports={rows,byId,create,acceptsIdentity,value,current,display,diagnosticId,decodedSource,observations,candidates,group,categories,groups};
