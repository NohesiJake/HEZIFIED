'use strict';
// Optional visual/interaction smoke test against an already-installed Chrome.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),{spawn}=require('child_process');
const {launch}=require('./smoke');
const {customColors}=require('./render');
assert.deepStrictEqual(customColors({face:'#aBC789',needle:'#123',value:'red',bar:'#ffaa0033',accent:' #ab56ef',shift:5,unknown:'#abcdef'}),{face:'#abc789'});
assert.deepStrictEqual(customColors(Object.create({face:'#123456'})),{});
assert.deepStrictEqual(customColors(null),{});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,limit=200){
    for(let i=0;i<limit;i++){try{const x=await fn();if(x)return x;}catch(e){}await delay(100);}
    throw Error('Timed out waiting for simulator interaction');
}
(async()=>{
    const chrome=process.argv[2];assert(chrome&&fs.existsSync(chrome),'Provide installed Chrome executable');
    const {child,url}=await launch();
    fs.mkdirSync('preview',{recursive:true});
    const profile=fs.mkdtempSync(path.resolve('preview','hezified-browser-'));
    const download=fs.mkdtempSync(path.resolve('preview','simulator-download-'));
    const browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-component-update','--disable-sync','--disable-extensions','--disable-default-apps',
        '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+profile,
        '--window-size=1440,1080',url],{stdio:['ignore','ignore','pipe'],windowsHide:true});
    let browserError='';browser.stderr.on('data',b=>{browserError=(browserError+b.toString()).slice(-1600)});
    let ws;
    try{
        const port=await until(()=>{const p=path.join(profile,'DevToolsActivePort');return fs.existsSync(p)&&Number(fs.readFileSync(p,'utf8').split('\n')[0]);});
        const target=await until(async()=>{const rows=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();return rows.find(x=>x.type==='page'&&x.url.startsWith(url))});
        ws=new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((ok,bad)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',bad,{once:true});});
        let serial=0;const jobs=new Map();
        ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(jobs.has(m.id)){const [ok,bad]=jobs.get(m.id);jobs.delete(m.id);m.error?bad(Error(m.error.message)):ok(m.result);}});
        const call=(method,params={})=>new Promise((ok,bad)=>{const id=++serial;jobs.set(id,[ok,bad]);ws.send(JSON.stringify({id,method,params}));});
        const js=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
        await until(()=>js("document.querySelector('#frame').naturalWidth===1600 && document.querySelectorAll('#layouts button').length===12"));
        assert(await js("prefs.layout==='racepro'&&state.rpm===4100&&state.gear==='3'"));
        const select=async (id,value)=>js("(()=>{const el=document.getElementById('"+id+"');el.value='"+value+"';el.dispatchEvent(new Event('change'));return true})()");
        assert(await js("prefs.dmeFixture==='dme-unqualified' && prefs.boostScale==='37'"));
        await select('boostScale','80');
        await select('dmeFixture','dme-set');
        await until(()=>js("!pending&&!rendering&&prefs.boostScale==='80'&&prefs.dmeFixture==='dme-set'"));
        await select('units','metric');
        assert(await js("document.querySelector('#boostScale option:checked').textContent.includes('bar') && prefs.boostScale==='80'"));
        await select('dmeFixture','dme-clr');await select('units','imperial');
        await js("scenario('highBoost');true");
        assert(await js("prefs.dmeFixture==='dme-clr'&&Math.abs(state.boostActual*14.5038-54.9)<.01"));
        await select('dmeFixture','dme-unqualified');await select('boostScale','37');
        await js("scenario('performance');true");
        await until(()=>js("!pending&&!rendering&&Math.abs(state.boostActual*14.5038-42.5)<.01&&state.rpm===6500"));
        for(const [key,value] of [['accent','yellow'],['proRpm','10000'],['proNeedle','white'],['proL3','hpfp']]){
            await js("(()=>{const x=document.getElementById('"+key+"');x.value='"+value+"';x.dispatchEvent(new Event('change'));return true})()");
            assert.equal(await js("prefs."+key),value);
        }
        const setColor=async (id,value)=>js("(()=>{const x=document.getElementById('"+id+"');x.value='"+value+"';x.dispatchEvent(new Event('input'));return true})()");
        await js("document.getElementById('proCustom').open=true;true");
        for(const key of ['face','needle','value','bar','accent','shift']){
            await setColor('hex-'+key,'#AA44EE');
            assert.equal(await js("prefs.custom."+key),'#aa44ee');
        }
        await setColor('color-needle','#09ff06');
        assert.equal(await js("document.getElementById('hex-needle').value"),'#09ff06');
        await setColor('hex-bar','#22');
        assert(await js("prefs.custom.bar==='#aa44ee'&&document.getElementById('hex-bar').getAttribute('aria-invalid')==='true'"));
        await until(()=>js("!pending&&!rendering&&!document.querySelector('#message').textContent"));
        await js("selectLayout('vector');document.querySelectorAll('#designSets button')[1].click();true");
        assert(await js("!document.querySelector('#studioControls').hidden && prefs.gauge==='oil' && prefs.studioC==='boostActual'"));
        assert(await js("document.querySelector('#rangeC').options.length===6 && document.querySelector('#rangeC').options[5].text.includes('80.0 psi')"));
        await js("for(const key of ['rangeC','studioTone','studioShift']){let e=document.getElementById(key); e.selectedIndex=e.options.length-1; e.dispatchEvent(new Event('change'))} true");
        assert(await js("prefs.rangeC==='5' && ['studioTone','studioShift'].every(k=>prefs[k]===document.getElementById(k).value)"));
        await js("const el=document.querySelector('#inkD');el.value='purple';el.dispatchEvent(new Event('change'));selectLayout('halo');true");
        assert(await js("prefs.inkD==='inherit'"));
        await js("selectLayout('vector');true");
        assert(await js("prefs.inkD==='purple' && prefs.rangeC==='5'"));
        await js("document.querySelector('#designSets button:last-child').click();true");
        assert(await js("prefs.inkD==='inherit' && prefs.gauge==='boostActual' && prefs.rangeC==='auto'"));
        await js("document.querySelectorAll('#layouts button')[8].click();true");
        assert(await js("prefs.layout==='twinpro' && prefs.accent==='phantom'"));
        assert(await js("!Object.keys(prefs.custom).length&&!document.getElementById('hex-needle').value"));
        await setColor('hex-face','#ff0077');
        await js("document.querySelectorAll('#layouts button')[9].click();true");
        assert(await js("prefs.custom.face==='#aa44ee'&&document.getElementById('hex-needle').value==='#09ff06'"));
        await js("document.getElementById('proNeedle').dispatchEvent(new Event('change'));true");
        assert(await js("!prefs.custom.needle&&prefs.custom.face==='#aa44ee'"));
        await js("document.getElementById('proFace').dispatchEvent(new Event('change'));true");
        assert(await js("!prefs.custom.face&&prefs.custom.bar==='#aa44ee'"));
        await js("document.getElementById('clearColors').click();document.getElementById('proCustom').open=false;true");
        assert(await js("!Object.keys(prefs.custom).length&&slots.twinpro.custom.face==='#ff0077'"));
        assert(await js("prefs.layout==='racepro'&&prefs.accent==='yellow'&&prefs.proRpm==='10000'&&prefs.proL3==='hpfp'"));
        await until(()=>js("!pending&&!rendering&&!document.querySelector('#message').textContent"));
        await js("document.querySelectorAll('#layouts button')[6].click();document.querySelector('#surface').value='id7';document.querySelector('#surface').dispatchEvent(new Event('change'));true");
        await until(()=>js("document.querySelector('#frame').naturalWidth===1920 && document.querySelector('#surface-title').textContent.includes('TWIN')"));
        await js("document.querySelector('#units').value='metric';document.querySelector('#units').dispatchEvent(new Event('change'));document.querySelector('#theme').value='day';document.querySelector('#theme').dispatchEvent(new Event('change'));true");
        await until(()=>js("document.querySelector('#telemetry').textContent.includes('km/h')"));
        await js("Array.from(document.querySelectorAll('#scenarios button')).find(x=>x.textContent==='Stale telemetry').click();true");
        await until(()=>js("document.querySelector('#mode').textContent.includes('STALE')"));
        await js("Array.from(document.querySelectorAll('#scenarios button')).find(x=>x.textContent==='Acceleration').click();true");
        await until(()=>js("animation!==null && phase>1"));
        await js("document.querySelector('#pause').click();true");
        assert(await js("animation===null"));
        await js("Array.from(document.querySelectorAll('#scenarios button')).find(x=>x.textContent==='Gear changes').click();true");
        await until(()=>js("animation!==null && phase>8"));
        await js("document.querySelector('#pause').click();const x=document.querySelector('[aria-label=\"Engine RPM value\"]');x.value=3450;x.dispatchEvent(new Event('change'));true");
        assert(await js("state.rpm===3450 && prefs.status==='normal'"));

        await js("Array.from(document.querySelectorAll('#scenarios button')).find(x=>x.textContent==='Recovery').click();document.querySelector('#surface').value='dashboard';document.querySelector('#surface').dispatchEvent(new Event('change'));true");
        await until(()=>js("document.querySelector('#frame').naturalWidth===1600 && document.querySelector('#mode').textContent.includes('Synthetic')"));
        await call('Page.setDownloadBehavior',{behavior:'allow',downloadPath:download});
        await js("document.querySelector('#capture').click();true");
        await until(()=>fs.readdirSync(download).some(n=>n.endsWith('.png')));
        for(const n of fs.readdirSync(download).filter(n=>n.endsWith('.png'))){const data=fs.readFileSync(path.join(download,n));assert.equal(data.readUInt32BE(16),1600);}
        const outcome=async message=>until(()=>js("!pending&&!rendering&&document.getElementById('outcome').textContent.includes('"+message+"')"));
        await js("document.getElementById('g80').click();true");
        await outcome('Selection unknown');
        assert(await js("prefs.layout==='twinpro'&&prefs.surface==='compact'&&state.rpm===0&&document.getElementById('events').textContent.includes('no holder')"));
        await select('selection','unselected');await outcome('Waiting for widget selection');
        await select('selection','selected');await outcome('No holder');
        await select('slot','ack');await outcome('Renderer reports shown');
        await select('peer','claim');await outcome('Layer suspended');
        await select('peer','idle');await outcome('Renderer reports shown');
        await select('hold','on');await outcome('Shared safety hold');
        await js("document.getElementById('reconnect').click();true");
        await outcome('Renderer disconnected');await outcome('Discovering targets');await outcome('Shared safety hold');
        await select('hold','off');await outcome('Renderer reports shown');
        await select('surface','hud');await select('hud','disabled');await outcome('HUD disabled');
        await js("document.getElementById('x3').click();true");
        await outcome('Awaiting target event');
        assert(await js("prefs.surface==='id7'&&state.rpm===700&&document.getElementById('selection').disabled"));
        await select('slot','ack');await outcome('Renderer reports shown');
        await js("scenario('missing');true");await outcome('Missing core signals');
        await js("scenario('recovered');true");await outcome('Renderer reports shown');
        await select('generation','id8');await outcome('ID8 widget');
        assert(await js("prefs.surface==='compact'&&!document.getElementById('selection').disabled"));
        console.log('Browser: generation, G80 and X3 presets, missing signals, HUD, peer, hold, renderer reconnection and selection passed');
        await js("document.querySelector('#reset').click();true");
        await until(()=>js("document.querySelector('#surface-title').textContent.includes('PHANTOM') && document.querySelector('#frame').naturalWidth===1600"));
        assert(await js("prefs.dmeFixture==='dme-unqualified' && prefs.boostScale==='37' && prefs.mixture==='afr'"));
        assert(await js("!prefs.custom&&!Object.keys(slots.twinpro.custom).length&&!Object.keys(slots.racepro.custom).length"));
        await delay(700);
        const pt=await js("(()=>{const r=document.querySelector('#full').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
        await call('Input.dispatchMouseEvent',{type:'mousePressed',x:pt.x,y:pt.y,button:'left',clickCount:1});
        await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:pt.x,y:pt.y,button:'left',clickCount:1});
        await until(()=>js("!!document.fullscreenElement"));
        await js("document.exitFullscreen().then(()=>true)");
        const image=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
        fs.writeFileSync(path.resolve('preview/simulator-ui.png'),Buffer.from(image.data,'base64'));
        console.log('Browser: Pro RGB color validation and reset, layout/display, unit and theme switching, stale/recovery, acceleration, gear animation, manual input, screenshot download, fullscreen and reset passed');
        await call('Browser.close').catch(()=>{});
    }catch(e){console.error(browserError.replace(/(?:[A-Z]:\\Users\\[^\\]+\\)/gi,'[local path]'));throw e;}finally{
        if(ws)ws.close();browser.kill();child.kill();
        // The test's temporary Chrome profile is independent of the user's browser.
    }
})().catch(e=>{console.error(e.stack);process.exitCode=1});
