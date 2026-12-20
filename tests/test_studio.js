'use strict';
// The designer edits presentation keys only. Exercise the staged app and a disposable settings directory.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert/strict');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const load=name=>require(path.join(stage,'source/javascript',name));
const S=load('hz_studio'), L=load('hz_lighting'), Profiles=load('hz_profiles');
process.env.MGU_RENDERER='software';
const {headUnit}=require('../kit/tools/hu-stub');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hz-studio-'));
try{
    const hu=headUnit(stage,{dataDir:tmp,production:true});
    const st=hu.settings,Fields=st.constructor;
    let parked=true;
    const p=Profiles.create(st,tmp,()=>parked);
    const ok=result=>assert(result.ok,result.message);
    const reject=result=>assert.equal(result.ok,false);
    const design=(name,q)=>Object.fromEntries(S.fields.map(k=>[k+S.suffix(name),q[k]]));
    const marker='TEST_ONLY_HIDDEN';
    assert.match(L.summary(null,[]).count,/No results/);
    assert.match(L.summary(null,[{part:'lower'}]).count,/Saved.*1 lower/);
    const scan={found:true,lights:{lights:[{part:'lower',value:marker}]}};
    assert.match(L.summary(scan).count,/Session.*1 modules/);
    assert(!JSON.stringify(L.summary(scan)).includes(marker));
    for(const [key,pattern] of [['readFail',/unavailable/],['error',/Incomplete/],['held',/Paused/]]){
        scan.lights[key]=true;assert.match(L.summary(scan).state,pattern);delete scan.lights[key];
    }
    const data={oil:100,boostActual:load('hz_units').PSI,boostMax:2*load('hz_units').PSI,pUnit:'psi',tUnit:'°C',hpfp:200};
    const q={dashGauge:'oil',unitA:'us',markA:'60'};
    const a=S.reading(data,q,0);
    assert.equal(a.text,'212');assert.equal(a.unit,'°F');assert(a.marked);assert(!a.hot);
    assert.equal(S.reading(data,{dashGauge:'hpfp',unitA:'us'},0).text,'2901');
    const bar=S.reading(data,{dashGauge:'boostActual',unitA:'metric',markA:'50'},0);
    assert.equal(bar.text,'1.00');assert.equal(bar.level,.5);assert(bar.marked);
    for(const value of [NaN,Infinity,-Infinity,null,undefined,{},'100',401,-101]){
        const r=S.reading({oil:value},q,0);assert.equal(r.text,'--');assert(!r.hot&&!r.marked);
    }
    for(const f of [{status:'STALE'},{status:'UNSUPPORTED'},{status:'VALID',ageMs:Infinity},{status:'VALID',ageMs:-1}]){
        assert.equal(S.reading({...data,freshness:{oil:f}},q,0).text,'--');
    }
    for(const [index,id] of S.layouts.entries()){
        const draft=S.settings(st,id);
        const suffix=S.suffix(id);
        for(const preset of Object.values(S.presets))S.signals.forEach((key,i)=>{
            assert(st.item(key+suffix).options.some(o=>o[0]===preset[i]));
            draft[key]=preset[i];assert.equal(S.reading(data,draft,i).key,preset[i]);
        });
        Object.assign(draft,{inkC:'crimson',unitD:'metric',markD:'85',studioScale:'10000'});
        const values=design(id,draft);
        parked=false;reject(p.saveDesign(id,values));parked=true;
        const before=JSON.stringify(st.values);
        reject(p.saveDesign('phantom',values));reject(p.saveDesign(id,{...values,arm:'on'}));
        for(const field of Object.keys(values)){
            const short={...values};delete short[field];reject(p.saveDesign(id,short));
            reject(p.saveDesign(id,{...values,[field]:'not-allowed'}));
        }
        assert.equal(JSON.stringify(st.values),before);
        ok(p.saveDesign(id,values));ok(p.save(index));ok(p.resetLayout(id));
        assert.equal(st.get('markD'+suffix),'off');ok(p.apply(index));
        const disk=new Fields(hu.spec.settings);
        assert.deepEqual(S.settings(disk,id),draft);assert.equal(disk.get('playLayout'),id);
        assert.notEqual(disk.get('arm'),'on');
    }
    ok(p.exportLocal());ok(p.resetDefaults());ok(p.importLocal());
    assert.equal(st.get('inkCVector'),'crimson');assert.equal(st.get('markDHalo'),'85');
    console.log('Designer passed. Four presets, all positions, 48 fields, invalid drafts, stationary guard, two profiles, reset, backup, restart, units, thresholds, stale data and passive light summary.');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
