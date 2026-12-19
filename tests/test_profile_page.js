'use strict';
const assert=require('assert'),path=require('path');
const page=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/hz_profile_page'));
let count=0;
for (const width of [1600,1920,2120])for (const height of [448,540,680]) {
    const slots=['PERFORMANCE','STREET','TRACK','DRAG','CUSTOM 1','CUSTOM 2'];
    let parked=true,targets,changes=0,backs=0;
    const profiles={list:()=>slots.map(name=>({name,saved:true,layout:'velocity'})),names:slots.concat(['SPORT']),
        save:()=>{changes++;return {message:'Saved',ok:true};}};
    const state={index:0}, ui={settings:{get:()=> 'velocity'},presentationEdit:()=>parked};
    function draw(){
        count++;targets={};
        const cv={textWidth:(s,z)=>s.length*z*.72,fillRect(){},text(s,x,y){assert(x<width&&y<height);},
            target(x,y,w,h,fn,key){assert(!targets[key]);assert(x>=77&&x+w<=width+77&&y>=0&&y+h<=height&&h>28);
                targets[key]=fn;}};
        page.draw(cv,state,profiles,ui,{top:40,bottom:height,W:width,offX:77},draw,()=>{backs++;});
    }
    draw();targets['profile.slot1']();assert.equal(state.index,1);
    targets['profile.save']();assert.equal(changes,0);
    const stale=targets['profile.save'];parked=false;stale();assert.equal(changes,0);draw();
    assert(!targets['profile.save']);parked=true;state.confirm=null;draw();
    targets['profile.save']();targets['profile.save']();assert.equal(changes,1);
    for(const locked of ['readFailure','memoryOnly']){
        const oldSave=targets['profile.save'];
        oldSave();ui.settings[locked]=true;oldSave();draw();
        assert(!targets['profile.save']&&!state.confirm);assert.equal(changes,1);
        ui.settings[locked]=false;draw();
    }
    for(const id of ['duplicate','rename','backup']){
        targets['profile.'+id]();assert.equal(state.mode,id);targets['profile.back']();assert(!state.mode);
    }
    targets['profile.back']();assert.equal(backs,1);
}
console.log(count+' profile frames, stationary confirmation, navigation and target bounds passed');
