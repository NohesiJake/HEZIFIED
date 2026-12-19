'use strict';
// Optional local browser check. Use only an installed Chrome, a generated
// gallery and an isolated browser profile. No server or SDK is required.
const fs=require('fs'),path=require('path'),assert=require('assert').strict;
const {pathToFileURL}=require('url'),{spawn}=require('child_process');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){
    for(let i=0;i<200;i++){
        const r=await fn();
        if(r)return r;
        await sleep(50);
    }
    throw Error('Timed out waiting for local gallery');
}
(async()=>{
    const [chrome,entry,artifacts]=process.argv.slice(2);
    const dir=path.resolve(artifacts),url=pathToFileURL(path.resolve(entry)).href;
    assert(fs.existsSync(chrome)&&fs.existsSync(entry));
    fs.mkdirSync(dir,{recursive:true});
    fs.mkdirSync('preview',{recursive:true});
    const profile=fs.mkdtempSync(path.resolve('preview','gallery-check-'));
    const browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
        '--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        '--disable-component-update','--disable-sync','--disable-extensions','--disable-default-apps',
        '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,url],
        {stdio:'ignore',windowsHide:true});
    let ws;
    try {
        const port=await until(()=>{
            const p=path.join(profile,'DevToolsActivePort');
            return fs.existsSync(p) && Number(fs.readFileSync(p,'utf8').split('\n')[0]);
        });
        const target=await until(async()=>{
            const list=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
            return list.find(t=>t.type==='page' && t.url===url);
        });
        ws=new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve,reject)=>{
            ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});
        });
        let serial=0;
        const jobs=new Map(),errors=[];
        ws.addEventListener('message',e=>{
            const m=JSON.parse(e.data);
            if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);
            const pair=jobs.get(m.id);
            if(!pair)return;
            jobs.delete(m.id);if(m.error)pair.reject(Error(m.error.message));else pair.resolve(m.result);
        });
        const call=(method,params={})=>new Promise((resolve,reject)=>{
            const id=++serial;
            jobs.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
        });
        const js=async expression=>{
            const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
            if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);
            return r.result.value;
        };
        await call('Runtime.enable');
        await until(()=>js("document.querySelectorAll('#tabs button').length===12"));
        const save=async name=>{
            const {data}=await call('Page.captureScreenshot',{format:'png'});
            fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(data,'base64'));
        };
        const set=async (id,value)=>js("(()=>{const s=$('"+id+"');s.value="+JSON.stringify(value)+";s.onchange();return s.value})()");
        const ready=async n=>{
            assert.equal(await js('document.images.length'),n);
            await js('Promise.all(Array.from(document.images,i=>{i.loading="eager";return i.decode()})).then(()=>true)');
            assert(await js('Array.from(document.images).every(i=>i.naturalWidth>0 && i.complete)'));
            assert(await js('document.documentElement.scrollWidth<=innerWidth+1'),'page exceeds phone width');
        };
        const scenes=await js('db.scenes'),surfaces=await js('db.surfaces');
        assert(await js('db.linked && !db.compare'));
        for(const width of [320,390,1536]){
            await call('Emulation.setDeviceMetricsOverride',{width,height:width===1536?900:844,deviceScaleFactor:1,mobile:width<700});
            assert.equal(await set('surface','pair'),'pair');await ready(2);
            assert.deepEqual(await js('Array.from(document.images,i=>[i.naturalWidth,i.naturalHeight])'),[[1920,720],[2880,764]]);
            if(scenes.includes('dme-set'))await set('scene','dme-set');
            await ready(2);await save('paired-'+width);
            assert(await js('document.images[0].click();!!document.querySelector("section.native")'));
            assert(await js('document.images[0].click();!document.querySelector("section.native")'));
            for(const surface of surfaces){
                assert.equal(await set('surface',surface),surface);
                const pulse=surface.startsWith('pulse-');
                await ready(pulse?3:surface==='pair'?2:1);
                if(pulse){
                    assert.deepEqual(await js("Array.from(document.images,i=>i.alt.split(' · ').pop())"),['CLR','SET','CLR']);
                    assert(await js("$('scene').disabled"));
                    if(width===390)await save(surface);
                }
            }
            console.log('Passed',width,'px,',surfaces.length,'views, zoom, immediate flags and both device dimensions');
        }
        await set('surface','center-id8');
        for(const scene of scenes){assert.equal(await set('scene',scene),scene);await ready(1);}
        await js("$('all').click()");await ready(12);
        assert.deepEqual(errors,[]);
        console.log('All',scenes.length,'scenarios loaded and twelve layout comparison passed.');
        await call('Browser.close').catch(()=>{});
    } finally {if(ws)ws.close();browser.kill();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
