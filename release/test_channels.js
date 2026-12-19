'use strict';
// Invoke only the reviewed Store's pure source/catalog helpers. No transport or install.
const assert=require('assert/strict'),fs=require('fs'),path=require('path');
const [store,fixtures,manifest]=process.argv.slice(2);
const {checkStored,repoCatalog}=require(path.resolve(store,'native/mgu-updater/js/sources'));
const {plan,compat,compareVersions}=require(path.resolve(store,'native/mgu-updater/js/catalog'));
const rows=JSON.parse(fs.readFileSync(fixtures,'utf8'));
const {targets,sha,version}=JSON.parse(fs.readFileSync(manifest,'utf8'));
const root=process.cwd();
function file(p){
    const full=path.resolve(root,p);
    assert(full.startsWith(root+path.sep));
    return full;
}
async function main(){
    const catalog=await repoCatalog(async p=>{
        if(!fs.existsSync(file(p)))throw Object.assign(Error('missing'),{missing:true});
        return fs.readFileSync(file(p));
    },sha,sha.slice(0,7),async p=>fs.readdirSync(file(p),{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name));
    const apps=catalog.components.filter(c=>c.kind==='app');
    assert.equal(catalog.skipped.length,0);assert.equal(apps.length,1);
    const [app]=apps;assert.equal(app.id,'hezified');assert.equal(app.version,version);
    assert.equal(app.build,'unit');assert.equal(app.requires['mgu-inputgate'],'1.1.0');
    const tests=[];
    // Exercise direct inputgate dependencies via the pinned planner. Native
    // provider selection and actual activation still need a head unit.
    const dep='mgu-inputgate',minimum=app.requires[dep];
    const dependencies=[];
    for(const [installed,want] of [[null,'available'],['1.0.9','update'],[minimum,'installed'],['1.2.0','newer']]){
        const tool={id:dep,version:minimum,kind:'tool',artifact:{}};
        const rows=plan([{entry:app,source:'hz'},{entry:tool,source:'tools'}],
            installed?[{...tool,version:installed}]:[]);
        assert.equal(rows.find(r=>r.id===dep).status,want);
        assert.equal(rows.filter(r=>r.id===app.id).length,1);
        dependencies.push({installed,minimum,status:want});
    }
    const parts=version.split('.').map(Number);parts[2]++;
    const next={...app,version:parts.join('.')}; // synthetic subsequent update only
    for(const branch of [...Object.keys(targets),null]){
        const source={type:'github',id:'hz',repo:'NohesiJake/HEZIFIED',channel:branch?'branch:'+branch:'branch'};
        checkStored(source);
        for(const platform of ['ID7','ID8']){
            assert.equal(compat(app.mguHmi,platform),'yes');
            const verify=(name,installed,want,peer=false)=>{
                const entries=[{source:source.id,entry:app}];
                if(peer){
                    const qm={id:'qm_motorsport',kind:'app',version:'1.1.11',artifact:{}};
                    entries.push({source:'qm',entry:qm});installed.push(qm);
                }
                const result=plan(entries,installed);
                const mine=result.filter(r=>r.id==='hezified');
                assert.equal(mine.length,1);assert.equal(mine[0].status,want);
                if(peer)assert.equal(result.find(r=>r.id==='qm_motorsport').status,'installed');
                tests.push({branch:branch||'default branch',platform,name,status:want});
            };
            verify('fresh',[],'available');
            verify('repeat',[{id:app.id,kind:'app',version}],'installed');
            const again=plan([{source:source.id,entry:next}],[{id:app.id,kind:'app',version}]);
            assert.equal(again.length,1);assert.equal(again[0].id,app.id);
            assert.equal(again[0].status,'update');
            tests.push({branch:branch||'default branch',platform,name:'synthetic second update',status:'update'});
            verify('newer numeric fixture',[{id:app.id,kind:'app',version:'999.0.0'}],'newer');
            for(const old of rows){
                if(old.id==='hezified_play'){
                    verify('PLAY is a separate app',[{id:old.id,kind:'app',version:old.numeric}],'available');
                    continue;
                }
                const cmp=compareVersions(old.numeric,version);
                if(old.channels.length)assert(cmp<0);
                verify(old.version,[{id:old.id,kind:'app',version:old.numeric}],cmp<0?'update':cmp===0?'installed':'newer',true);
            }
        }
    }
    console.log(JSON.stringify({sha,version,dependencies,tests},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
