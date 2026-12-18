'use strict';
// Deliberately allowlisted support data. No raw messages, signal values,
// identifiers, file paths, log contents or credentials enter an export.
const fs = require('fs');
const path = require('path');
const LAYOUTS = ['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro'];
const PROFILES = ['custom','daily','performance','track','diagnostics'];
const STATES = ['VALID','SIMULATED','ESTIMATED','STALE','INVALID','UNAVAILABLE','UNSUPPORTED'];
const ERRORS = ['render','settings','display','diagnostics','recording','other'];
function create(spec, dir, clock) {
    clock = clock || Date.now;
    let frames = 0, total = 0, max = 0;
    const recent = [], counts = {};
    let exportResult = 'No support export yet';
    function error(category) {
        const k = ERRORS.includes(category) ? category : 'other';
        counts[k] = (counts[k] || 0) + 1;
        recent.push(k);
        if (recent.length > 12) recent.shift();
    }
    function frame(ms) {
        if (!Number.isFinite(ms) || ms < 0) return;
        frames++; total += ms; max = Math.max(max, ms);
    }
    function snapshot(input) {
        const states = {};
        STATES.forEach(k => { states[k] = 0; });
        Object.keys(input.freshness || {}).forEach(key => {
            const status = input.freshness[key] && input.freshness[key].status;
            if (STATES.includes(status)) states[status]++;
        });
        return {
            format: 1, product: 'HEZIFIED', version: spec.version,
            build: spec.buildRevision || 'unavailable',
            layout: LAYOUTS.includes(input.layout) ? input.layout : 'unknown',
            profile: PROFILES.includes(input.profile) ? input.profile : 'unknown',
            session: input.isolated ? 'isolated-demo' : 'vehicle',
            nextLaunchPending: !!input.pending, renderer: input.renderer === true ? 'available' : 'inactive-or-unavailable',
            cluster: input.cluster === true ? 'available' : 'inactive-or-unavailable',
            dependencies: { inputgate: 'required; installed version unverified', sdk: 'target runtime' },
            freshness: states,
            errors: Object.assign({},counts), recent: recent.slice(),
            performance: { frames, averageMs: frames ? +(total/frames).toFixed(2) : 0, maxMs: +max.toFixed(2) }
        };
    }
    function exportLocal(input) {
        const data = snapshot(input);
        // Constant filename in the application's own data directory.
        const target = path.join(dir,'hezified-beta-feedback.json');
        const temp = target + '.tmp';
        try {
            fs.writeFileSync(temp, JSON.stringify(data,null,2)+'\n', {encoding:'utf8',flag:'w'});
            fs.renameSync(temp,target);
            exportResult = 'Saved local beta feedback JSON';
        } catch (e) { error('settings'); exportResult = 'Local feedback export failed'; }
        return exportResult;
    }
    return {frame,error,snapshot,exportLocal,status:()=>exportResult,clock};
}
// Dedicated software-capable page. Values are the same allowlisted snapshot
// used by the feedback export, so no private log or telemetry enters the UI.
function draw(cv, info, options) {
    const W=options.width, top=options.top, bottom=options.bottom;
    const ink='#e8f3ff', dim='#9bb5ce', blue='#0088ff', line='#263d52';
    const cells=[
        ['BUILD',info.version+' / '+info.build],
        ['ACTIVE SESSION',(info.session==='isolated-demo'?'Isolated demo':'Vehicle session')+(info.nextLaunchPending?' · restart pending':'')],
        ['DISPLAY PROFILE',info.layout.toUpperCase()+' / '+info.profile],
        ['RENDERER',info.renderer==='available'?'Available':'Inactive / unverified'],
        ['CLUSTER / HUD',info.cluster==='available'?'Available':'Inactive / unverified'],
        ['DEPENDENCIES','Input gate / SDK · target unverified'],
        ['DATA FRESHNESS','Valid '+info.freshness.VALID+'  |  Sim '+info.freshness.SIMULATED+'  |  Stale '+info.freshness.STALE],
        ['UNAVAILABLE / INVALID',info.freshness.UNAVAILABLE+' / '+info.freshness.INVALID],
        ['RECENT ERRORS',info.recent.slice(-3).join(' / ')||'None recorded'],
        ['RENDERING',info.performance.frames+' frames · '+info.performance.averageMs+' ms avg']
    ];
    cv.text('HEZIFIED  /  SUPPORT',32,top+35,24,ink,{font:'bold'});
    cv.text(info.session==='isolated-demo'?'ISOLATED DEMO':'VEHICLE SESSION',W-32,top+35,19,blue,{font:'bold',align:'right'});
    const x0=32,gap=12,w=(W-64-gap)/2,h=Math.min(58,Math.floor((bottom-top-105-4*gap)/5));
    cells.forEach((cell,i)=>{
        const x=x0+(i%2)*(w+gap), y=top+50+Math.floor(i/2)*(h+gap);
        cv.roundRect(x,y,w,h,5,'#101f2e');cv.fillRect(x,y,3,h,line);
        cv.text(cell[0],x+14,y+19,13,dim,{font:'bold'});
        let text=String(cell[1]),size=18;
        while(size>12&&cv.textWidth(text,size)>w-30)size--;
        cv.text(text,x+14,y+h-8,size,ink,{font:'bold'});
    });
    const y=bottom-36;
    cv.text(options.status||'Save local beta feedback in Settings',32,y+20,14,dim);
    cv.roundRect(W-360,y,328,31,5,'#0b3963');
    cv.text('SAVE LOCAL BETA FEEDBACK',W-196,y+21,14,ink,{font:'bold',align:'center'});
    if(cv.target && options.save)cv.target(W-360+(options.targetOffset||0),y,328,31,options.save,'support.feedback',7);
}
module.exports = { create, draw };
