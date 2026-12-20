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
        const schema=await(await fetch(url+'/schema')).json();assert.equal(schema.layouts.length,12);
        const html=await(await fetch(url)).text();assert(html.includes('Interactive simulator'));
        const dims={dashboard:[1600,520],id7:[1920,720],compact:[600,470],wide:[780,480],big:[840,480],panorama:[1140,480],hud:[352,203]};
        const unique=new Set();
        async function frame(prefs,telemetry,transport,expected,reset=false){
            const res=await fetch(url+'/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({preferences:prefs,telemetry,transport,reset})});
            assert.equal(res.status,200);
            if(transport){
                const result=JSON.parse(res.headers.get('X-HEZIFIED-Simulation'));
                for(const [key,value] of Object.entries(expected))assert.strictEqual(result[key],value,JSON.stringify(result));
            }
            const b=Buffer.from(await res.arrayBuffer());assert(b.length>1000);
            assert.deepStrictEqual([b.readUInt32BE(16),b.readUInt32BE(20)],dims[prefs.surface]);
            return b;
        }
        for(const layout of schema.layouts)for(const surface of schema.surfaces){
            const b=await frame({layout,surface,theme:'night',units:'imperial'},schema.scenarios.reference);
            unique.add(crypto.createHash('sha256').update(b).digest('hex'));
        }
        assert.equal(unique.size,84,'all twelve layouts must be distinct on seven surfaces');
        assert.equal(Object.keys(schema.dmeFixtures).length,6);
        assert(schema.boostScales.some(v=>v[1]===80));
        // Keep high-boost values while avoiding wall-clock redline flashing
        // during the pixel comparisons. The redline scenario is tested below.
        const dmeTelemetry={...schema.scenarios.highBoost,rpm:6500};
        for(const layout of schema.layouts){
            const images={};
            for(const dmeFixture of Object.keys(schema.dmeFixtures))
                images[dmeFixture]=await frame({layout,surface:'dashboard',dmeFixture,boostScale:'80'},dmeTelemetry,null,null,true);
            assert(!images['dme-set'].equals(images['dme-clr']),layout);
            // Mean knock retard was retired in DEV06. A fixture changing only
            // that value must leave the retained dashboard readings unchanged.
            assert(images['dme-set'].equals(images['dme-positive']),layout+' retired mean knock retard');
            // The simulator selects measurement units through preferences.
            const metricSet=await frame({layout,surface:'dashboard',dmeFixture:'dme-set',boostScale:'80',units:'metric'},dmeTelemetry,null,null,true);
            const metricPositive=await frame({layout,surface:'dashboard',dmeFixture:'dme-positive',boostScale:'80',units:'metric'},dmeTelemetry,null,null,true);
            assert(metricSet.equals(metricPositive),layout+' retired mean knock retard in metric');
            assert(!images['dme-set'].equals(metricSet),layout+' metric unit rendering');
            for(const missing of ['dme-missing','dme-stale','dme-unqualified'])
                assert(!images['dme-set'].equals(images[missing]),layout+' '+missing);
        }
        console.log('96 synthetic DME dashboard exports passed on the 80 psi setting, including retired-signal invariance and metric rendering.');
        const p={layout:'trace',surface:'dashboard',theme:'day',units:'metric',accent:'ice',gauge:'ethanol',aux:'hpfp'};
        const one=await frame(p,schema.scenarios.reference);
        for(const status of ['missing','stale','disconnected'])assert(!(await frame({...p,status},schema.scenarios.reference)).equals(one));
        for(const k of ['cold','idle','normal','high','warning','recovered'])await frame(p,schema.scenarios[k]);
        const ready={generation:'id8',link:'connected',slot:'ack',hold:'off',selection:'selected',hud:'enabled',peer:'solo'};
        const widget={layout:'twinpro',surface:'compact'},panel={...widget,surface:'id7'},hud={...widget,surface:'hud'};
        const id7={...ready,generation:'id7'};
        const online=await frame(widget,schema.scenarios.g80,ready,{shown:1,expected:1,holder:'renderer',output:'widget'});
        for(const [change,reason] of [
            [{link:'disconnected'},'Renderer disconnected'],[{link:'discovering'},'Discovering targets'],
            [{hold:'on'},'Shared safety hold'],[{slot:'free'},'No holder, awaiting target'],
            [{slot:'occupied'},'competing owner'],[{slot:'stock'},'factory priority'],[{slot:'unknown'},'unknown owner'],
            [{slot:'waiting'},'Awaiting target event'],[{slot:'unsupported'},'Target unsupported'],
            [{slot:'partial'},'Awaiting layer acknowledgement'],[{slot:'invalid'},'Invalid target size'],
            [{slot:'refused'},'Layer refused'],[{slot:'suspended'},'Layer suspended'],
            [{selection:'unselected'},'Waiting for widget selection'],[{peer:'claim'},'Layer suspended'],
            [{generation:'id7'},'Incompatible display']
        ]){
            const blocked=await frame(widget,schema.scenarios.g80,{...ready,...change},{reason,shown:0});
            assert(!online.equals(blocked),reason);
        }
        await frame(widget,schema.scenarios.g80,{...ready,selection:'unknown',slot:'free'},{holder:'free',reason:'Selection unknown',shown:0});
        const idle=await frame(widget,schema.scenarios.g80,{...ready,peer:'idle'},{shown:1,peer:'Queensland Motorsport idle'});
        assert(online.equals(idle),'A passive peer must not prevent recovery');
        await frame(panel,schema.scenarios.x3,{...id7,slot:'waiting'},{shown:0,expected:3,reason:'Awaiting target event'});
        await frame(panel,schema.scenarios.x3,{...id7,slot:'partial'},{shown:2,expected:3});
        for(const status of ['missing','invalid','stale','disconnected'])
            await frame({...panel,status},schema.scenarios.x3,id7,{shown:0,reason:'Missing core signals'});
        await frame(panel,schema.scenarios.x3,id7,{shown:3,expected:3,output:'panel'});
        for(const platform of [ready,id7]){
            await frame(hud,schema.scenarios.reference,{...platform,hud:'disabled'},{shown:0,reason:'HUD disabled'});
            await frame(hud,schema.scenarios.reference,platform,{shown:1,output:'hud'});
        }
        // TRACE can take a new history sample between requests (125 ms).
        // Start each comparison with identical history so only the link changes.
        const offline={...ready,link:'disconnected'};
        const dashActive=await frame(p,schema.scenarios.g80,ready,{shown:1},true);
        const dashOffline=await frame(p,schema.scenarios.g80,offline,{shown:0},true);
        assert(dashActive.equals(dashOffline),'Renderer loss must not hide the dashboard');
        const changed=await frame(p,{...schema.scenarios.g80,rpm:2400},offline,{shown:0},true);
        assert(!dashOffline.equals(changed),'Dashboard must still respond to telemetry during renderer loss');
        console.log('Simulator: G80 and X3 symptoms, renderer gates and recovery, both HUD profiles and synthetic coexistence passed');
        const pathOut=path.resolve('preview/simulator-reference.png');fs.mkdirSync(path.dirname(pathOut),{recursive:true});fs.writeFileSync(pathOut,one);
        console.log('Simulator: 84 distinct native surfaces, metric/day/accent/slot and all static scenario routes passed');
    }finally{child.kill();}
}
module.exports={launch,smoke};
if(require.main===module)smoke().catch(e=>{console.error(e.stack);process.exitCode=1});
