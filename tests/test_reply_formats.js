'use strict';
// Independent fixed byte vectors, never constructed from app field widths.
// These define supported software shapes, not observations on a vehicle.
const assert=require('assert').strict, path=require('path');
const load=k=>require(path.resolve(process.argv[2]||'dist/hezified','source/javascript',k));
const {DidReader}=load('kit/dids'), cfg=load('kit/app-spec.json').config;
const vectors={
    '0F':['46',30], '77':['01461A1B1C',30],
    '23':['05DC',150], '59':['05DC',149], '58F3':['1388',5], '5463':['157C',5.5],
    '0A':['64',3], '22':['0FA0',3.16], '5C':['78',80],
    '70':['030C8010000000000000',128], '87':['0110000000',128], '0B':['64',100],
    '33':['64',100], '4AB0':['8000',128], '580B':['8000',128],
    '480C':['1000',96], '5813':['80',96], '0E':['80',0],
    '6000':['64',60], 'DA12':['64',52],
    '24':['80001234',1], '34':['80005678',1], '49':['FF',100], '11':['FF',100],
    '550D':['FF',100], '52':['FF',100], 'DB32':['FFFC123400089ABC',-1],
    '4436':['1388',5000], '4201':['6400',1000], '4A36':['01',1], '554C':['FC',-1.5],
    '00':['80000001',2147483649], '20':['80000001',2147483649], '40':['80000001',2147483649],
    '06':['80',128], '07':['80',128], '08':['80',128], '09':['80',128],
    '10':['1234',4660], '44':['8000',32768]
};
const supplemental=[{did:'4436',bytes:2},{did:'4201',bytes:2,factor:0.0390625},{did:'4A36'},
    {did:'554C',signed:true,factor:.375},cfg.xdrive.front[0],
    ...['00','20','40','06','07','08','09','10','44'].map(obd=>({obd,bytes:vectors[obd][0].length/2}))];
let reply, calls=0, exact=0, rejected=0;
const rd=new DidReader({physical:async()=>{calls++;return reply;}},{ecu:18});
async function check(key,c){
    const id=c.obd||c.did.replace(/^F4/,'');
    const [body,expected]=vectors[id], header=[c.obd?65:98,...Buffer.from(c.obd||c.did,'hex')];
    const data=[...header,...Buffer.from(body,'hex')];
    for(const container of [data,Uint8Array.from(data),Buffer.from(data)]){
        reply=container;
        const value=await rd.read(c);
        assert(Number.isFinite(value) && Math.abs(value-(key==='boostTarget'&&id==='70'?100:expected))<.0001,
            key+' '+id+' '+value);
        assert(rd.raws[rd.key(c)].ok);
        exact++;
    }
    if(['70','77','87'].includes(id)){
        const mask=id==='70' && key!=='boostTarget'?2:1;
        for(let flags=0;flags<=255;flags++){
            reply=data.slice();reply[header.length]=flags;
            const v=await rd.read(c);
            if(flags & mask)assert.equal(v,key==='boostTarget'?100:expected);
            else {
                assert.equal(v,null);
                assert.equal(rd.raws[rd.key(c)].why,'field not supported');
                assert.equal(rd.raws[rd.key(c)].value,null);
            }
        }
    }
    const sid=c.obd?1:34;
    const negatives=[[],null,{},new Uint16Array(data),data.concat(0),data.concat(data),data.concat(Array(8192).fill(0)),
        [127,sid,49],[127,sid,49,0],[127,sid^1,49],[127,sid],[127,sid,256],
        ...data.map((_,i)=>data.slice(0,i)),...header.map((_,i)=>data.map((x,j)=>j===i?x^1:x)),
        ...[-1,256,NaN,null,Infinity,undefined,1.25,'1'].map(x=>data.slice(0,-1).concat(x))];
    for(const bad of negatives){
        reply=bad;
        assert.equal(await rd.read(c),null,key+' '+id);
        const r=rd.raws[rd.key(c)];
        assert(!r.ok && r.value===null && r.why);
        if(bad!==negatives[7])assert.equal(r.bytes,'');
        rejected++;
    }
}
async function monitors(){
    for(const did of [false,true]){
        const mid=0xA2, h=did?[98,246,mid]:[70], tag=did?[]:[mid];
        const first=[...tag,11,1,0,7,0,0,1,2], second=[...tag,12,1,0,0,0,0,1,2];
        const full=[...h,...first,...second];
        reply=Buffer.from(full);
        assert.deepEqual((await rd.monitor(18,mid,did)).map(t=>[t.tid,t.value,t.max]),[[11,7,258],[12,0,258]]);
        assert.equal(DidReader.records06(h.concat(first),mid,did).length,1);
        const wrong=did?[98,247,mid,...first]:[70,...first,mid^1,...second.slice(1)];
        for(const bad of [wrong,full.slice(0,-1),full.concat(0),full.concat(first.slice(0,2)),
            [0,...full.slice(1)],full.slice(0,-1).concat(256),h.concat(Array(257).fill(first).flat())]){
            reply=bad;
            assert.equal(DidReader.records06(reply,mid,did),null);
            assert.equal(await rd.monitor(18,mid,did),null);
            assert.equal(rd.raws[rd.monitorKey(18,mid,did)].bytes,'');
        }
        const bits=[...(did?[98,246]:[70]),160,0x60,0,0,1];
        reply=bits;assert.deepEqual(await rd.supported(18,160,did),[162,163,192]);
        for(const bad of [bits.slice(0,-1),bits.concat(0),bits.slice(0,-1).concat(-1),[0,...bits.slice(1)]]){
            reply=bad;assert.equal(await rd.supported(18,160,did),null);
        }
        assert.equal(DidReader.bitmap06(bits,161,did),null);
    }
}
(async()=>{
    let legacy=0;
    for(const [k,items] of Object.entries(cfg.dme))if(Array.isArray(items))
        for(const c of items){await check(k,c);legacy++;}
    assert.equal(legacy,42);
    for(const c of supplemental)await check('additional',c);
    for(const c of cfg.dme.throttle){
        const header=[c.obd?65:98,...Buffer.from(c.obd||c.did,'hex')];
        reply=header.concat(254);assert.equal(await rd.read(c),254*c.factor);
        reply=header.concat(255);assert.equal(await rd.read(c),100);
        assert.equal(await rd.read({...c,max:99}),null);
        assert.equal(await rd.read({...c,factor:0.4}),null);
    }
    const before=calls;
    for(const bad of [null,{}, {did:'F40FZZ'},{did:'F40'},{did:0xF40F},{obd:'0F',did:'F40F'},{obd:'G0'},
        {obd:'0F1'},{obd:'0F',at:-1},{obd:'0F',bytes:0},{did:'4436',bytes:3},{did:'F470',at:9,bytes:2},
        {did:'F477',at:1.5},{did:'F477',bytes:NaN},{did:'F433',bit:8},{obd:'44',factor:Infinity}]){
        assert.equal(await rd.read(bad),null);
    }
    assert.equal(calls,before,'invalid definition must make no attempt');
    // The first bad candidate does not poison a validated existing fallback.
    const fallback=new DidReader({physical:async(_,sid,b)=>b[0]===0x58?[98,...b,0x80,0,0]:[98,...b,...Buffer.from(vectors['70'][0],'hex')]});
    assert.equal(await fallback.value('boostActual',cfg.dme.boostActual),128);
    assert.equal(fallback.pick.boostActual,1);
    // An absent actual field at the preferred DID must permit the
    // independently supported service 01 fallback. A valid zero on an
    // unrelated field does not confer support.
    const switcher=new DidReader({physical:async(_,sid,b)=>sid===1?
        [65,...b,2,12,128,16,0,0,0,0,0,0]:
        [98,...b,1,12,128,16,0,0,0,0,0,0]});
    assert.equal(await switcher.value('boostActual',cfg.dme.boostActual.slice(1)),128);
    assert.equal(switcher.pick.boostActual,1);
    assert.equal(await switcher.value('boostTarget',cfg.dme.boostTarget.slice(1)),100);
    assert.equal(switcher.pick.boostTarget,0);
    await monitors();
    console.log(legacy+' legacy candidates, '+supplemental.length+' other definitions, '+exact+' exact decodes and '+
        rejected+' negative replies passed. Both monitor formats, bounds, bitmaps and fallback passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
