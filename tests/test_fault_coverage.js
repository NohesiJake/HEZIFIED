'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert').strict;
const load=k=>require(path.resolve(process.argv[2]||'dist/hezified','source/javascript',k));
const {FaultScanner,drawFaults}=load('qm_faults'),{Canvas}=load('kit/canvas'),G=load('kit/gauges');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-replies-'));
const F=new FaultScanner({signals:{},log:{warn(){},info(){}},dataDir:dir,clearBlock:()=> 'Blocked'});
let replies=new Map();
F.link=async()=>({
    functional:async sid=>{assert.equal(sid,0x19);if(!replies)throw Error('busy');return replies;},
    physical:async(addr,sid)=>{assert.equal(sid,3);throw Error('timeout');}
});
F.quiet=async()=>{};
function labels(){
    const cv=new Canvas(1600,520),lines=[],text=cv.text.bind(cv);
    cv.text=(s,...args)=>{lines.push(s);text(s,...args);};
    drawFaults(cv,{},G,F,{},{});return lines.join(' ');
}
async function run(){
    await F.scan();assert(labels().includes('NO READABLE SCAN DATA'));
    replies.set(18,[0x7f,0x19,0x22]);await F.scan();
    assert(labels().includes('NO READABLE SCAN DATA'));
    replies.set(40,[0x59,2,12]);await F.scan();
    const partial=labels();assert(partial.includes('refused')&&partial.includes('OBD coverage unconfirmed'));
    assert(!/No faults stored|NO FAULTS REPORTED/.test(partial));
    replies.set(40,[0x59,2,12,1,2,3,1]);await F.scan();assert.equal(F.count(),1);
    const before=F.last;replies=null;await F.scan();
    assert.equal(F.last,before);assert(labels().includes('PREVIOUS SCAN'));
    console.log('Silent, refused, partial and failed rescans and engine OBD timeout passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
