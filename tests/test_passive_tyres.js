'use strict';
// The pressure rows, visual card and temperature switch share passive data.
const assert=require('assert').strict, path=require('path');
const {boot}=require('../tools/profile033');
const stage=path.resolve(process.argv[2]||'dist/hezified');
(async()=>{
    const {app,load,counters,cleanup}=await boot(stage);
    const sensors=load('qm_sensors'), schedule=load('hz_schedule');
    const original=sensors.draw;
    let card,labels;
    const sample={}, freshness={}, inactive={status:'UNSUPPORTED',ageMs:null};
    for(const wheel of ['FL','FR','RL','RR'])for(const [prefix,value] of [['p',2.4],['t',40],['pt',2.6]]){
        const key=prefix+wheel;
        sample[key]=value;freshness[key]={status:'VALID',ageMs:11};
    }
    freshness.tFL=inactive;
    freshness.pFR={status:'STALE',ageMs:26000};
    freshness.ptRL={status:'INVALID',ageMs:100};
    sensors.draw=function(cv,t,G,d,st,L,o){
        const saved=cv.text;
        const drawTyres=o.drawTyres;
        labels=[];
        cv.text=function(v){ labels.push(String(v));return saved.apply(this,arguments); };
        try{
            return original(cv,t,G,{...d,...sample,freshness:{...d.freshness,...freshness}},st,L,{
                ...o,drawTyres:drawTyres && function(...args){
                    card=args[6];
                    return drawTyres(...args);
                }
            });
        }finally{cv.text=saved;}
    };
    try{
        app.settings.set('showTyres','on','user');
        app.settings.set('showTyreTemp','on','user');
        await app.display.onTab(8);
        const button=k=>app.display.pageTargets.find(t=>t.key==='sensors.'+k);
        const page=Math.floor(sensors.rows.findIndex(([key])=>key==='pFL')/8);
        for(let i=0;i<page;i++){assert(!button('tyres'));await button('next').run();}
        const keys=sensors.visibleKeys(page);
        assert(keys.includes('pFL')&&keys.includes('pRR'));
        for(let i=0;i<10;i++)assert.deepEqual(schedule.sensors(keys,i,()=>true),[]);
        const old=button('next');
        await button('tyres').run();
        assert(card);assert.equal(card.pFL,2.4);
        assert.equal(card.pFR,null);assert.equal(card.tFL,null);assert.equal(card.ptRL,null);
        assert(labels.includes('104°F')&&labels.includes('--°F'),labels.join(' '));
        assert(labels.includes('--') && labels.includes('no target'));
        await old.run();
        assert(button('back'));assert(!button('next'));
        await button('back').run();
        app.settings.set('tempUnit','c','user');
        app.settings.set('pressUnit','bar','user');
        await button('tyres').run();
        assert(labels.includes('40°C')&&labels.some(s=>s.includes('bar')),labels.join(' '));
        app.settings.set('showTyreTemp','off','user');
        await app.loopFn();assert(!labels.some(s=>s.includes('°')));
        await button('back').run();
        app.settings.set('showTyres','off','user');
        await app.loopFn();assert(!button('tyres')&&button('next'));
        assert.equal(counters().attempts,0);assert.equal(counters().errors,0);
    }finally{ sensors.draw=original;cleanup(); }
    console.log('Passive tyre card passed stale/invalid filtering, pressure, target, temperature settings, navigation and zero diagnostic slots');
})().then(()=>process.exit(0),e=>{console.error(e.stack);process.exit(1);});
