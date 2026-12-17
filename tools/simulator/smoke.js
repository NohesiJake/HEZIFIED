'use strict';
const {spawn}=require('child_process'),assert=require('assert'),path=require('path'),fs=require('fs'),crypto=require('crypto');
function launch(){
    const child=spawn(process.execPath,[path.join(__dirname,'server.js')],{stdio:['ignore','pipe','pipe'],windowsHide:true});
    return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{child.kill();reject(Error('Simulator server did not start'));},10000);
        let text='';
        child.stdout.on('data',b=>{text+=b;const m=text.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve({child,url:m[0]});}});
        child.on('error',e=>{clearTimeout(timer);reject(e);});child.on('exit',code=>{clearTimeout(timer);reject(Error('Simulator exited '+code));});
    });
}
async function smoke(){
    const {child,url}=await launch();
    try{
        const schema=await(await fetch(url+'/schema')).json();assert.equal(schema.layouts.length,8);
        const html=await(await fetch(url)).text();assert(html.includes('Interactive simulator'));
        const dims={dashboard:[1600,520],id7:[1920,720],compact:[600,470],wide:[780,480],big:[840,480],panorama:[1140,480],hud:[352,203]};
        const unique=new Set();
        async function frame(prefs,telemetry){
            const res=await fetch(url+'/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({preferences:prefs,telemetry})});
            assert.equal(res.status,200);const b=Buffer.from(await res.arrayBuffer());assert(b.length>1000);
            assert.deepStrictEqual([b.readUInt32BE(16),b.readUInt32BE(20)],dims[prefs.surface]);
            return b;
        }
        for(const layout of schema.layouts)for(const surface of schema.surfaces){
            const b=await frame({layout,surface,theme:'night',units:'imperial'},schema.scenarios.reference);
            unique.add(crypto.createHash('sha256').update(b).digest('hex'));
        }
        assert.equal(unique.size,56,'all eight layouts must be distinct on seven surfaces');
        const p={layout:'trace',surface:'dashboard',theme:'day',units:'metric',accent:'ice',gauge:'ethanol',aux:'hpfp'};
        const one=await frame(p,schema.scenarios.reference);
        for(const status of ['missing','stale','disconnected'])assert(!(await frame({...p,status},schema.scenarios.reference)).equals(one));
        for(const k of ['cold','idle','normal','high','warning','recovered'])await frame(p,schema.scenarios[k]);
        const pathOut=path.resolve('preview/simulator-reference.png');fs.mkdirSync(path.dirname(pathOut),{recursive:true});fs.writeFileSync(pathOut,one);
        console.log('Simulator: 56 distinct native surfaces, metric/day/accent/slot and all static scenario routes passed');
    }finally{child.kill();}
}
module.exports={launch,smoke};
if(require.main===module)smoke().catch(e=>{console.error(e.stack);process.exitCode=1});
