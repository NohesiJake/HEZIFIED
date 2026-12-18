'use strict';
// Exercise the staged title artwork with a manual clock. Never start the app,
// schedule animation callbacks, access vehicle transports or submit a frame.
const assert=require('assert'),path=require('path');
const js=path.resolve(process.argv[2] || 'dist/hezified','source/javascript');
const load=name=>require(path.join(js,name));
const Startup=load('hz_startup'), brand=load('hezified_layout');
const {Recorder,OP,play}=load('kit/record'), {Canvas}=load('kit/canvas');
const spec=load('kit/app-spec.json'),choices=key=>spec.settings.find(s=>s.key===key);
assert.deepStrictEqual(choices('startupStyle').options.map(o=>o[0]),Object.keys(Startup.DURATION));
assert.deepStrictEqual(choices('dashMotion').options.map(o=>o[0]),['full','reduced']);
assert.deepStrictEqual(choices('dashIntro').options.map(o=>o[0]),['on','off']);
const main=Object.freeze({dashboard:true,active:true,held:false,top:44,speed:0,frame:brand.dashboardFrame(null,false,0)});
function fixture(overrides,custom) {
    let now=2000;
    const settings=Object.assign({startupStyle:'phantom',dashMotion:'full',dashIntro:'on'},overrides);
    const instance=Startup.create({get:k=>settings[k]},()=>now,now,custom);
    return {instance,settings,at:ms=>{now=2000+ms;}};
}
const r=new Recorder(1600,520);
const image=new Canvas(1600,520);
const paintedTitles=new Set();
let frames=0,maxWords=0;
for(const startupStyle of ['phantom','motorsport','stealth','minimal']) {
    const {instance,at}=fixture({startupStyle});
    const duration=Startup.DURATION[startupStyle], keys=new Set();
    const seen=new Set();
    const text=r.text.bind(r);
    r.text=(s,...args)=>{seen.add(s);return text(s,...args);};
    for(let i=0;i<60;i++) {
        const elapsed=duration*i/60;
        at(elapsed);
        const phase=instance.intro(0);
        assert(Math.abs(phase-(startupStyle==='phantom'?i/60:1))<1e-6);
        r.reset();
        assert(instance.draw(r,main),startupStyle+' frame '+i);
        assert.equal(r.targets.length,0);
        maxWords=Math.max(maxWords,r.n);
        keys.add(Buffer.from(r.words().buffer,0,r.n*4).toString('base64'));
        if(i===20) {
            // Transparent outside the title must remain byte-for-byte intact,
            // including the shift and warning areas immediately to the right.
            image.clear([0,0,0,0]);play(r.words(),image);
            let painted=0;
            for(let y=0;y<520;y++)for(let x=0;x<1600;x++) {
                if(!image.d[(y*1600+x)*4+3])continue;
                assert(x>=21 && x<277 && y>=45 && y<81,'decoration escaped title area');
                painted++;
            }
            assert(painted>8000);
            paintedTitles.add(Buffer.from(image.d.buffer,45*1600*4,36*1600*4).toString('base64'));
        }
        frames++;
    }
    r.text=text;
    assert.deepStrictEqual(Array.from(seen),['HEZIFIED']);
    assert(keys.size>20,'expected changing artwork for '+startupStyle);
    at(duration);r.reset();
    assert(!instance.draw(r,main) && instance.done() && instance.intro(0)===1 && !r.n);
    at(10);assert(!instance.draw(r,main),'expired animation restarted');
}
assert.equal(paintedTitles.size,4);
assert(maxWords<1024,'title artwork too large');
for(const overrides of [{startupStyle:'off'},{startupStyle:'unknown'},{startupStyle:'constructor'},
    {dashMotion:'reduced'},{dashMotion:null},{dashIntro:'off'},{dashIntro:1}]) {
    const {instance}=fixture(overrides);
    r.reset();assert.equal(instance.intro(0),1);
    assert(!instance.draw(r,main) && instance.done() && !r.n);
}
for(const change of [{held:true},{active:false},{dashboard:false},{speed:0.1},{speed:-1},{speed:'0'},{speed:NaN}]) {
    const {instance}=fixture();
    r.reset();assert(!instance.draw(r,Object.assign({},main,change)));
    assert(!instance.draw(r,main) && instance.done() && !r.n);
}
for(const missing of [null,undefined]){
    const {instance}=fixture();
    assert.equal(instance.intro(missing),1,'do not infer stationary speed for dial sweep');
    assert(instance.draw(r,Object.assign({},main,{speed:missing})));
}
for(const skew of [NaN,Infinity,-1,1501]) {
    const {instance,at}=fixture();
    at(50);assert(instance.draw(r,main));
    at(skew);assert(!instance.draw(r,main) && instance.done());
}
for(const change of [{dashMotion:'reduced'},{dashIntro:'off'},{startupStyle:'minimal'}]) {
    const {instance,settings}=fixture();
    assert(instance.draw(r,main));
    Object.assign(settings,change);
    assert(!instance.draw(r,main) && instance.done());
}
for(const pair of [[1920,720],[600,470],[352,203],[2240,896]]) {
    const {instance}=fixture(), other=new Recorder(...pair);
    assert(!instance.draw(other,main) && other.n===0);
}
// Exercise the main page's existing transforms on full ID7 and ID8 surfaces.
for(const p of [{w:1920,h:720,scale:1.1,ox:153,oy:8,x:0,y:0,full:true},
    {w:2880,h:764,scale:1.2,ox:480,oy:-28,x:0,y:0,full:true}]) {
    const full=new Recorder(1600,520,{textScale:p.scale});
    full.place=p;
    const frame=brand.dashboardFrame(p,true,p.w===1920?0:132);
    const {instance}=fixture();
    const options=Object.assign({},main,{frame,dy:0});
    assert(instance.draw(full,options));
    assert.equal(full.u[0],OP.XF);
    assert(Math.abs(full.f[2]-frame.left*p.scale)<.001);
    assert.equal(full.u[full.n-4],OP.XF);
    assert.equal(full.f[full.n-3],0);
    const fault=fixture({},Object.assign({},brand,{mark(){throw Error('fixture');}})).instance;
    full.reset();assert(!fault.draw(full,options) && fault.done());
    assert.equal(full.u[full.n-4],OP.XF);
    assert.equal(full.f[full.n-3],0);
    full.reset();
    assert(!instance.draw(full,Object.assign({},options,{dy:-400})) && !full.n);
}
console.log(frames+' title frames passed, all five startup styles, max '+maxWords+
    ' recorder words, dashboard bounds, motion preferences, warning isolation and transform restoration');
