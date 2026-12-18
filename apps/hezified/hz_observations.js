'use strict';
// Standard current-data fields only. Each step uses the caller's guarded
// DidReader once, including for the three supported-PID bitmaps. No retries
// through another transport, service, bank, identifier or engine address.
const {coherent,TTL}=require('./qm_freshness');
const specs={
    maf:['10',2,.01,0,0,655.35],
    mapAbs:['0B',1,.01,0,.01,2.55],
    stft1:['06',1,100/128,-100,-100,99.21875],
    ltft1:['07',1,100/128,-100,-100,99.21875],
    stft2:['08',1,100/128,-100,-100,99.21875],
    ltft2:['09',1,100/128,-100,-100,99.21875],
    lambdaCmd:['44',2,1/32768,0,.5,1.6]
};
function candidate(key){
    const [obd,bytes,factor,offset,min,max]=specs[key];
    return {obd,bytes,factor,offset,min,max,timeoutMs:600};
}
function contains(bitmap,id){
    return !!(bitmap & (0x80000000 >>> ((id-1)%32)));
}
const group=id=>Math.floor((id-1)/32)*32;
function create(){
    let epoch, masks, failures, turn, retry;
    async function step(reader,keys,visit,active,record,clock){
        if(!active())return;
        const choices=Object.keys(specs).filter(k=>keys.includes(k));
        if(!choices.length)return;
        if(epoch!==visit){
            epoch=visit;masks={};failures={};turn=0;retry={};
        }
        const now=clock();
        // Do not probe an upper bitmap unless the preceding one advertises it.
        const end=choices.includes('lambdaCmd')?64:0;
        for(let base=0;base<=end;base+=32){
            if(base&& !contains(masks[base-32],base)){
                choices.filter(k=>parseInt(specs[k][0],16)>base).forEach(k=>record(k,null,'UNSUPPORTED'));
                break;
            }
            if(masks[base]!==undefined)continue;
            if(now<retry[base])return;
            const bitmap=await reader.read({obd:('0'+base.toString(16)).slice(-2),bytes:4,timeoutMs:600});
            if(epoch!==visit||!active())return;
            if(Number.isInteger(bitmap)&&bitmap>=0&&bitmap<=4294967295)masks[base]=bitmap;
            else retry[base]=now+30000;
            return;
        }
        for(let i=0;i<choices.length;i++){
            const k=choices[turn++%choices.length],c=candidate(k),id=parseInt(c.obd,16);
            if(!contains(masks[group(id)],id)){record(k,null,'UNSUPPORTED');continue;}
            if(now<retry[k])continue;
            const value=await reader.read(c);
            if(epoch!==visit||!active())return;
            if(!Number.isFinite(value)||value<c.min||value>c.max){
                failures[k]=(failures[k]||0)+1;
                if(failures[k]>=3)retry[k]=now+30000;
                record(k,null,value===null?'UNAVAILABLE':'INVALID');
            }else{
                failures[k]=0;record(k,value,'VALID',now);
            }
            return;
        }
    }
    return {step};
}
function deviation(d){
    const keys=['boostActual','boostTarget'];
    const fresh=d.freshness&&keys.every(k=>{
        const f=d.freshness[k];
        return f && f.status==='VALID' && f.ageMs<TTL[k];
    }) && coherent(d,keys,500);
    d.boostDelta=fresh?d.boostActual-d.boostTarget:null;
    d.freshness.boostDelta={status:fresh?'VALID':'UNAVAILABLE',source:'Actual minus target',
        ageMs:fresh?Math.max(d.freshness.boostActual.ageMs,d.freshness.boostTarget.ageMs):null};
}
module.exports={create,deviation,candidate};
