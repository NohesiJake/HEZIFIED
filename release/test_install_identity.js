'use strict';
// Only disposable directories. No application startup, live SDK or transport.
const assert=require('assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
process.env.MGU_RENDERER='software';
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve('dist/hezified'), fixtures=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const load=k=>require(path.join(stage,'source/javascript',k));
const session=load('kit/hezified_session'),fresh=load('qm_freshness');
const results=[];
const emit=console.log;console.log=(...args)=>console.error(...args);
for(const prior of fixtures)for(const platform of ['ID7','ID8']){
    if(prior.id!=='hezified')continue;
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hz-preserve-'));
    try{
        const file=path.join(tmp,'settings.json');
        // Run each version's own defaults first. Then change every available
        // choice and preserve the customer's explicit non-default selections.
        const values=Object.fromEntries(prior.settings.map(s=>[s.key,s.default]));
        const seed=(custom)=>{
            const saved={...values};
            if(custom){
                for(const s of prior.settings){
                    if(s.type==='choice')saved[s.key]=s.options[s.options.length-1][0];
                    else if(s.type==='bool')saved[s.key]=!s.default;
                    else if(s.type==='number'&&s.steps)saved[s.key]=s.steps[s.steps.length-1];
                }
                saved.demo=true;saved.vehicleSession='demo';
            }
            fs.writeFileSync(file,JSON.stringify(saved));
            const hu=headUnit(stage,{production:true,dataDir:tmp});
            hu.ui.id8=platform==='ID8';
            assert.equal(hu.spec.id,prior.id);
            assert.equal(hu.ctx.dataDir,tmp);
            assert.equal(hu.settings.file,file);
            assert(!fs.existsSync(path.join(tmp,'isolated-demo')));
            assert(!fs.existsSync(path.join(stage,'source/javascript/demo.js')));
            for(const [k,v] of Object.entries(session.INACTIVE))assert.deepEqual(hu.settings.get(k),v,k);
            const Settings=hu.settings.constructor;
            const restored=new Settings(hu.spec.settings);
            for(const [k,v] of Object.entries(saved)){
                if(k==='demo'||k==='vehicleSession')assert(!Object.hasOwn(restored.values,k));
                else {
                    const alias=restored.item(k).aliases;
                    const expected=alias&&Object.hasOwn(alias,v)?alias[v]:v;
                    assert.deepEqual(restored.get(k),expected,prior.version+' '+k);
                }
            }
            // A second load after a real preference change must reuse the
            // same namespace and never inherit the first session's grants.
            const layout=restored.get('playLayout')==='halo'?'vector':'halo';
            restored.set('playLayout',layout,'user');
            const twice=new Settings(hu.spec.settings);
            assert.equal(twice.file,file);
            assert.deepEqual(twice.values,restored.values);
            assert.equal(twice.get('playLayout'),layout);
            session.choose(twice);
            for(const [k,v] of Object.entries(session.INACTIVE))assert.deepEqual(twice.get(k),v,k);
            const data=new fresh.Freshness().snapshot({},true);
            for(const key of ['speed','rpm','boost','lambda','coolant','oil','lpfp'])assert.equal(data[key],null);
            assert(!Object.hasOwn(JSON.parse(fs.readFileSync(file,'utf8')),'demo'));
            results.push({manifest:prior.manifest,platform,custom,fields:prior.settings.length});
        };
        seed(false);seed(true);
    }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
emit(JSON.stringify({results},null,2));
