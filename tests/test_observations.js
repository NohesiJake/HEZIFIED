'use strict';
const assert=require('assert/strict'),path=require('path');
const stage=path.resolve(process.argv[2]||'dist/hezified','source/javascript');
const load=k=>require(path.join(stage,k));
const O=load('hz_observations'),{DidReader}=load('kit/dids'),U=load('hz_units'),D=load('hz_studio');
const sensor=load('qm_sensors'),Pro=load('hz_pro'),spec=load('kit/app-spec.json');
async function test(){
    let time=0,enabled=true,epoch=1;
    const replies=new Map(), calls=[], records={},provider=O.create();
    const mock=new DidReader({physical:async (addr,service,request,timeout,accept)=>{
        assert.equal(addr,spec.config.dme.ecu);assert.equal(service,1);assert.equal(timeout,600);
        const id=request[0];calls.push(id);
        const bytes=replies.get(id);if(!bytes)return null;
        const result=[65,id,...bytes];assert(accept(result));assert(!accept([65,id+1,1]));
        return result;
    }},{ecu:spec.config.dme.ecu});
    const step=async page=>{
        const before=calls.length;
        await provider.step(mock,sensor.visibleKeys(page),epoch,()=>enabled,(k,v,s)=>{records[k]=[v,s];},()=>time);
        time+=400;assert(calls.length-before<=1);
    };
    assert(['maf','stft1','ltft1','mapAbs','lambdaCmd','stft2','ltft2'].every(k=>sensor.visibleKeys(3).includes(k)));
    enabled=false;await step(3);assert.equal(calls.length,0);
    enabled=true;await step(1);assert.equal(calls.length,0);
    await step(3);await step(3);assert.deepEqual(calls,[0]);
    replies.set(0,[6,33,0,0]);epoch++;
    replies.set(6,[160]);replies.set(7,[64]);replies.set(11,[100]);replies.set(16,[0x30,0x39]);
    for(let i=0;i<11;i++)await step(3);
    assert.equal(records.maf[0],123.45);assert.equal(records.mapAbs[0],1);
    assert.equal(records.stft1[0],25);assert.equal(records.ltft1[0],-50);
    assert.deepEqual(records.stft2,[null,'UNSUPPORTED']);assert.deepEqual(records.ltft2,[null,'UNSUPPORTED']);
    assert(!calls.includes(8)&&!calls.includes(9));
    replies.set(16,[1]);for(let i=0;i<5;i++)await step(3);
    assert.equal(records.maf[0],null);
    epoch++;await step(3);await step(3);assert.equal(records.lambdaCmd[1],'UNSUPPORTED');
    assert(!calls.includes(32));
    epoch++;replies.set(0,[0,0,0,1]);replies.set(32,[0,0,0,1]);replies.set(64,[16,0,0,0]);
    replies.set(68,[128,0]);
    for(let i=0;i<4;i++)await step(3);
    assert.deepEqual(calls.slice(-4),[0,32,64,68]);
    assert.equal(U.ratio(records.lambdaCmd[0]),'14.70');
    replies.set(68,[0,0]);await step(3);assert.equal(records.lambdaCmd[0],null);
    mock.read=async()=>{enabled=false;return 1;};
    await step(3);assert.equal(records.lambdaCmd[0],null);
    const pressureView=load('hz_pressure');
    assert.equal(pressureView.overlay({boost:1,boostTarget:2}),null,'missing metadata');
    const simulated={status:'SIMULATED'};
    assert.equal(pressureView.overlay({boostActual:1,boostTarget:2,freshness:{boostActual:simulated,boostTarget:simulated}}),2);
    const d={boostTarget:1.6,boostActual:1.5,freshness:{boostTarget:{status:'VALID',ageMs:12},boostActual:{status:'VALID',ageMs:42}}};
    O.deviation(d);assert.equal(d.boostDelta,null,'unknown pressure locations');
    for(const [key,id] of [['boostActual','580B'],['boostTarget','4AB0']]){
        const pressure=load('hz_pressure').describe(key,{did:id},1000-d.freshness[key].ageMs,true);
        Object.assign(d.freshness[key],{pressure,source:pressure.source});
    }
    O.deviation(d);assert.equal(d.boostDelta,null);
    for(const f of Object.values(d.freshness))if(f.pressure)f.pressure.location='synthetic';
    O.deviation(d);assert(Math.abs(d.boostDelta+.1)<1e-6);
    for(const latency of [550,3000,-1,NaN]){
        d.freshness.boostActual.ageMs=latency;O.deviation(d);assert.equal(d.boostDelta,null);
    }
    for(const tag of D.positions){
        for(const layout of D.layouts){
            const field=spec.settings.find(f=>f.key==='range'+tag+D.suffix(layout));
            for(const [option] of field.options){
                const q={['range'+tag]:option,[D.signals[D.positions.indexOf(tag)]]:'boostActual',['mark'+tag]:'50'};
                const read=D.reading({pUnit:'psi',boostActual:41,boostMax:50},q,D.positions.indexOf(tag));
                if(option==='5'){assert.equal(read.maximum,'80.0psi');assert.equal(read.limit,'40.0psi');assert(read.marked);assert.equal(read.text,'41.0');}
                assert(Number.isFinite(read.level));
            }
        }
    }
    for(const name of ['twinpro','racepro'])assert.equal(Pro.config({playLayout:name,pUnit:'psi',pro:{proBoost:'80'}}).boost,80);
    console.log('DEV02 supported bitmap chain, gating, malformed replies, independent trim banks, MAF, MAP, commanded AFR, deviation, ranges and 80 psi passed.');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
