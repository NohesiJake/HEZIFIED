'use strict';
// See docs/DME-CHANNELS.md. Only reviewed software-specific profiles belong
// here. Neither a family name, a successful reply nor an SGBD alone qualifies.
const {TTL,DME_FIELDS:fields}=require('./qm_freshness');
const Schedule=require('./hz_schedule');
const qualified=Object.freeze({B58:Object.freeze([]), S58:Object.freeze([])});
const specs={
    absolute:{did:'4436',bytes:2,min:1,max:32000},
    ambient:{did:'4201',bytes:2,factor:0.0390625,min:300,max:1200},
    knock:{did:'4A36',bytes:1,min:0,max:1},
    knockRetard:{did:'554C',bytes:1,signed:true,factor:0.375}
};
const PAIR_MS=250;
const source='DME measured';
function match(id,profiles=qualified) {
    if(!id || id.present!==true || id.address!==0x12 || id.twin) return null;
    if(!profiles.B58.length && !profiles.S58.length)return null;
    // The existing identification path cannot attest the calibration or
    // family. Missing evidence and tuned or ambiguous software stay closed.
    if(!['B58','S58'].includes(id.family) || id.tuneState!=='stock' ||
        (id.mhd && id.mhd.flashed!==false) || (id.bm3 && id.bm3.flashed!==false))return null;
    const keys=['sgbdIndex','hw','sw','calibration'];
    if(!keys.every(k=>typeof id[k]==='string' && id[k].trim()))return null;
    let found=null;
    for(const family of ['B58','S58']){
        for(const row of profiles[family]){
            if(!keys.every(k=>row[k]===id[k]))continue;
            if(found || id.family!==family || row.tuneState!=='stock')return null;
            found=row;
        }
    }
    return found;
}
function valid(key,v){
    if(!Number.isFinite(v))return false;
    if(key==='knock')return v===0||v===1;
    if(key==='knockRetard')return v>=-48 && v<=47.625 && Number.isInteger(v/0.375);
    return key==='oilPressure' && v>=0 && v<=30;
}
function flagText(v){return v===1?'SET':v===0?'CLR':'--';}

// One invocation consumes only unoccupied slots on the shared dashboard
// round. No probing, independent timer, retries or alternate addresses.
function create(reader,clock,record,identify,profiles=qualified){
    let generation=0, blocked, identity, profile, cursor=0, pending=false;
    const retry={};
    function clear(){
        generation++;
        if(profile)for(const key of fields)record(key,null,'UNAVAILABLE','Qualification disabled');
        profile=identity=null;
        cursor=0;
        for(const key of fields)delete retry[key];
    }
    function reset(){
        if(profiles.B58.length || profiles.S58.length)blocked=identify();
        clear();
    }
    function refresh(){
        if(!profiles.B58.length && !profiles.S58.length)return false;
        const id=identify();
        const next=id===blocked?null:match(id,profiles);
        if(identity!==id || next!==profile){
            clear();
            identity=id;
            profile=next;
        }
        return !!profile;
    }
    async function dashboard(base,ctx,actual,current){
        if(pending || !current() || !refresh())return;
        const needs=fields.filter(key=>profile[key]===true);
        const key=Schedule.dashboardSlot(base,ctx,needs,actual);
        if(key===null){
            for(const k of needs)record(k,null,'UNAVAILABLE','DME capacity');
            return;
        }
        if(key)await step(Schedule.spare(actual),current,key);
    }
    async function step(slots,current,selected){
        if(pending || !Number.isInteger(slots) || slots<1 || slots>3 || !current() || !refresh())return;
        const epoch=generation, start=clock(), row=profile;
        const active=()=>epoch===generation && current() && refresh() && epoch===generation;
        // The shared transport normally retries BUSY and extends pending
        // requests. These optional reads must never retry or hold that lane.
        const read=(k,timeoutMs=PAIR_MS)=>reader.read(Object.assign({},specs[k],{ecu:0x12,timeoutMs,
            diagOpts:{maxRetries:0,callTimeoutMs:timeoutMs,hardTimeoutMs:timeoutMs,pendingTimeoutMs:timeoutMs}}));
        for(let i=0;i<(selected?1:fields.length);i++){
            const key=selected || fields[cursor++%fields.length];
            if(row[key]!==true || (key==='oilPressure' && slots<2) || start<retry[key])continue;
            pending=true;
            try {
                let value=null;
                if(key==='oilPressure'){
                    const absolute=await read('absolute');
                    if(!active())return;
                    const age=clock()-start;
                    const remaining=Math.floor(PAIR_MS-age);
                    if(Number.isFinite(absolute) && age>=0 && remaining>0){
                        const ambient=await read('ambient',remaining);
                        if(Number.isFinite(ambient))value=(absolute-ambient)/1000;
                    }
                }else{
                    value=await read(key);
                    // The catalog labels zero "----". Only a separately
                    // verified clear condition may be shown as CLR.
                    if(key==='knock' && value===0 && row.zeroIsClear!==true){
                        // A syntactically valid, ambiguous zero is unknown.
                        // It must neither claim CLR nor suppress a subsequent
                        // SET for the transport error backoff period.
                        if(active())record(key,null,'UNAVAILABLE',source);
                        return;
                    }
                }
                if(!active())return;
                const age=clock()-start;
                if(age>=0 && age<Math.min(PAIR_MS,TTL[key]) && valid(key,value)){
                    record(key,value,'VALID',source,start);
                }else{
                    retry[key]=clock()+30000;
                    record(key,null,'UNAVAILABLE',source);
                }
            }catch(e){
                if(active()){
                    retry[key]=clock()+30000;
                    record(key,null,'UNAVAILABLE',source);
                }
            }finally{
                pending=false;
                if(epoch===generation && !current())clear();
            }
            return;
        }
    }
    return {step,dashboard,reset,refresh};
}
module.exports={create,match,valid,flagText,fields};
