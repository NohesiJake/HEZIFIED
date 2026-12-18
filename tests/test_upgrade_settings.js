'use strict';
// No application start, renderer, SDK or vehicle. Exercise settings on disk.
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os');
process.env.MGU_RENDERER='software';
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');
const fixtures=process.env.HEZIFIED_UPGRADE_FIXTURES;
const previous=fixtures?JSON.parse(fs.readFileSync(fixtures,'utf8')):[
    {version:'0.3.2',settings:[]},{version:'0.3.3',settings:[]},{version:'0.3.3-beta.3',settings:[]}
];
for (const old of previous) {
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-upgrade-'));
    try {
        const saved={};
        for(const s of old.settings)saved[s.key]=s.default;
        Object.assign(saved,{playLayout:'twinpro',traceChannel:'iat',clusterDesign:'hez_twinpro',
            arm:'on',clusterWidget:'on',demo:'on',vehicleSession:'demo',stopAll:true});
        const file=path.join(dir,'settings.json');
        fs.writeFileSync(file,JSON.stringify(saved));
        const hu=headUnit(stage,{dataDir:dir,production:true});
        const Settings=hu.settings.constructor;
        assert.equal(hu.spec.id,'hezified');
        assert.equal(require('../apps/hezified/app.json').loggingId,'HZ01');
        assert.equal(hu.settings.get('arm'),'off');
        assert.equal(hu.settings.get('clusterWidget'),'off');
        const st=new Settings(hu.spec.settings);
        const check=current=>{
            for(const [key,val] of Object.entries(saved)) {
                if(key==='demo'||key==='vehicleSession')assert(!Object.prototype.hasOwnProperty.call(current.values,key));
                else assert.deepStrictEqual(current.values[key],val,old.version+' '+key);
            }
        };
        check(st);
        st.set('playLayout','racepro','user');
        saved.playLayout='racepro';
        check(new Settings(hu.spec.settings));
        const disk=JSON.parse(fs.readFileSync(file));
        assert(!Object.prototype.hasOwnProperty.call(disk,'demo')&&!Object.prototype.hasOwnProperty.call(disk,'vehicleSession'));
        console.log(old.version,old.settings.length,'prior definitions, custom values, disarmed controls and restart passed');
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
}
