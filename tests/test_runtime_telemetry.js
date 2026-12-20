'use strict';
const assert = require('assert');
const { create } = require('../apps/hezified/qm_hold');
const { Freshness, TTL, failureStatus, ethanolValue, readReportedEthanol, coherent } = require('../apps/hezified/qm_freshness');
const motion = require('../apps/hezified/qm_motion');
const { DidReader } = require('../kit/runtime/dids');
const cfg = require('../apps/hezified/app.json').config.dme;

// Two eligible fields may be in one positive response. Only the caller's
// local pair token can authorize reuse, and each field must pass validation.
async function pressureReplies() {
    let calls, mask, actual, truncate;
    const link = {physical:async (ecu,sid,id)=>{
        calls.push([ecu,sid,id]);
        assert(id.join() === (sid===1?'112':'244,112'));
        const raw=v=>[v*32>>8,v*32&255];
        const response=[sid===1?0x41:0x62,...id,mask,...raw(165),...raw(actual),0,0,0,0,0];
        return truncate?response.slice(0,-1):response;
    }};
    const reader=()=>new DidReader(link,{ecu:18});
    const rd=reader(), other=reader();
    function begin(){calls=[];mask=3;actual=155;truncate=false;return {};}
    for(const i of [1,2]){
        const target=cfg.boostTarget[i], measured=cfg.boostActual[i];
        const first=scope=>rd.value('boostTarget',[target],scope);
        const second=(scope,c=measured,r=rd)=>r.value('boostActual',[c],scope);
        let scope=begin();
        assert.equal(await first(scope),165);
        const initial=rd.raws[rd.key(target)].t;
        actual=156;
        assert.equal(await second(scope),155);
        assert.equal(calls.length,1);assert(scope.sameReply);
        assert.equal(rd.raws[rd.key(measured)].t,initial);
        assert.equal(await second(scope),156);
        assert.equal(calls.length,2);assert(!scope.sameReply);
        // Missing bits are independent. Never decode command as observation.
        scope=begin();mask=1;assert.equal(await first(scope),165);
        assert.strictEqual(await second(scope),null);
        assert.equal(rd.raws[rd.key(measured)].why,'field not supported');
        assert.equal(calls.length,1);assert(!scope.sameReply);
        scope=begin();mask=2;assert.strictEqual(await first(scope),null);
        assert.equal(await second(scope),155);assert.equal(calls.length,2);
        scope=begin();truncate=true;assert.strictEqual(await first(scope),null);
        truncate=false;assert.equal(await second(scope),155);assert.equal(calls.length,2);
        scope=begin();actual=610;assert.equal(await first(scope),165);
        assert.strictEqual(await second(scope),null);
        assert.equal(rd.raws[rd.key(measured)].why,'out of range');assert(!scope.sameReply);
        // If a sibling is invalid, the ordinary candidate order remains.
        scope=begin();mask=1;assert.equal(await first(scope),165);
        rd.pick.boostActual=0;mask=3;actual=160;
        assert.equal(await rd.value('boostActual',[measured,cfg.boostActual[3-i]],scope),160);
        assert.equal(rd.pick.boostActual,1);assert.equal(calls.length,2);assert(!scope.sameReply);
        // Different service, ECU, reader, options or poll requires a new reply.
        for(const op of [
            s=>second(s,cfg.boostActual[3-i]),s=>second(s,{...measured,ecu:19}),
            s=>second(s,measured,other),s=>second(s,{...measured,diagOpts:{}}),
            s=>second(s,{...measured,timeoutMs:400}),()=>second({})
        ]){
            scope=begin();assert.equal(await first(scope),165);actual=160;
            assert.equal(await op(scope),160);assert.equal(calls.length,2);
        }
        begin();assert.equal(await first(),165);actual=161;
        assert.equal(await second(),161);assert.equal(calls.length,2);
    }
}
(async () => {
    await pressureReplies();
    let now = 10;
    const hold = create(() => now);
    assert.equal(hold.txt('dash.rpm', '1000'), '1000');
    now = 11; assert.equal(hold.txt('dash.rpm', '2000'), '1000'); assert(hold.pending('dash.'));
    now = 210; assert.equal(hold.txt('dash.rpm', '2000'), '2000'); assert(!hold.pending('dash.'));
    assert.equal(hold.txt('hud.rpm', '3000'), '3000');
    assert.equal(hold.txt('dash.rpm', '--'), '--');
    assert.equal(hold.txt('dash.rpm', '1200'), '1200');
    assert.equal(hold.txt('dash.pressure', '10', 200, 'psi'), '10');
    now++; assert.equal(hold.txt('dash.pressure', '1', 200, 'bar'), '1');
    hold.scope('dash.', 'phantom'); assert.equal(hold.txt('dash.rpm', '4000'), '4000');
    hold.scope('dash.', 'apex'); assert.equal(hold.txt('dash.rpm', '5000'), '5000');
    now = 1300; assert.equal(hold.txt('dash.rpm', '5001'), '5001');
    now = 1200; assert.equal(hold.txt('dash.rpm', '5002'), '5002');
    hold.setOn(false); assert.equal(hold.txt('dash.rpm', '6000'), '6000'); assert.equal(hold.txt('dash.rpm', '7000'), '7000');
    for (let n = 0; n < 100; n++) { assert.deepEqual(motion.pageIn('page' + n, n), { a: 1, dy: 0 }); assert(!motion.moving()); assert.equal(motion.dy(), 0); }
    hold.setOn(true);
    const secondary=require('../apps/hezified/qm_secondary');
    const tile=(value,status='VALID')=>hold.txt('thermal.oil',String(value),200,
        secondary.digitBand({value,unit:'°C',status,zones:[{from:120,to:170,color:'crit'}]}));
    assert.equal(tile(117),'117');now+=10;assert.equal(tile(118),'117');
    now+=10;assert.equal(tile(120),'120');now+=10;assert.equal(tile(119),'119');
    assert.equal(tile(0),'0');assert.equal(tile(1),'1');
    for(const state of ['100','CLR','SET','CLR','--','101'])assert.equal(hold.txt('mixed',state),state);
    let clockCalls=0;
    const batch=create(()=>{clockCalls++;return 200;}), stamp=batch.frameTime();
    for(let n=0;n<20;n++)batch.txt('gauge'+n,'123',200,null,stamp);
    assert.equal(clockCalls,1);
    now = 0;
    const f = new Freshness(() => now), sample = { rpm: 0, boostTarget: 2, boostActual: -0.4, ethanol: 42, lpfp: 4.2, timing: -5, rpmUnknown: 99 };
    f.update('rpm', 0); f.update('boostTarget', 2, 'Engine unit'); f.update('boostActual', -.4); f.update('ethanol', 42, 'Engine-reported (DME)');
    f.update('lpfp', 4.2); f.update('timing', -5);
    assert.equal(f.snapshot(sample).rpm, 0); assert.equal(f.snapshot(sample).timing, -5);
    assert(coherent(f.snapshot(sample), ['boostTarget', 'boostActual']));
    now = TTL.rpm; assert.equal(f.snapshot(sample).rpm, null); assert.equal(f.snapshot(sample).freshness.rpm.status, 'STALE');
    f.update('boostActual', .4); assert(!coherent(f.snapshot(sample), ['boostTarget', 'boostActual']));
    now = TTL.boostTarget; assert.equal(f.snapshot(sample).boostTarget, null); assert.equal(f.snapshot(sample).freshness.boostTarget.status, 'STALE');
    f.fail('lpfp', 'INVALID'); assert.equal(f.snapshot(sample).lpfp, null); assert.equal(f.snapshot(sample).freshness.lpfp.status, 'INVALID');
    f.update('lpfp', 4.2); assert.equal(f.snapshot(sample).lpfp, 4.2);
    f.fail('ethanol', 'UNSUPPORTED'); assert.equal(f.snapshot(sample).ethanol, null);
    assert.deepStrictEqual(f.snapshot(sample, true), f.snapshot(sample, false), 'legacy switch cannot generate data');
    for(const k of ['oilPressure','knock','batteryVoltage','portDuty','cylinderCorrections']){
        const meta=f.snapshot(sample).freshness[k];
        assert(!('knockRetard' in f.snapshot(sample).freshness));
        assert.equal(meta.status,'UNAVAILABLE');
        assert.equal(meta.source,['oilPressure','knock'].includes(k)?'Qualification disabled':'No reader');
    }
    now = 0; assert.equal(f.snapshot(sample).freshness.lpfp.status, 'STALE');
    const confirmed = new Set(); assert.equal(ethanolValue(0, 'UDS', confirmed), null); assert.equal(ethanolValue(55, 'UDS', confirmed), 55);
    assert.equal(ethanolValue(0, 'UDS', confirmed), 0); assert.equal(ethanolValue(0, 'OBD', confirmed), null); assert.equal(ethanolValue(101, 'OBD', confirmed), null);
    assert.deepEqual(cfg.lpfp.map(c => c.did || c.obd).slice(0, 3), ['58F3','5463','F40A']);
    assert.equal(cfg.lpfp[1].signed, true); assert.deepEqual(cfg.ethanol.map(c => c.did || c.obd), ['550D','52']);
    const requests = [], replies = new Map();
    const mock = { physical: async (ecu,sid,bytes) => { requests.push([sid,bytes]); const k = bytes.map(x => x.toString(16).padStart(2,'0')).join(''); return replies.get(k) || [0x7f,sid,0x31]; } };
    const rd = new DidReader(mock, { ecu: cfg.ecu });
    replies.set('58f3',[0x62,0x58,0xf3,0x13,0x88]); assert.equal(await rd.value('lpfp',cfg.lpfp),5);
    assert.equal(requests.length,1); replies.delete('58f3'); replies.set('5463',[0x62,0x54,0x63,0x15,0x7c]);
    assert.equal(await rd.value('lpfp',cfg.lpfp),5.5); assert.equal(rd.pick.lpfp,1);
    replies.set('5463',[0x62,0x54,0x63,0xff,0xff]); replies.set('f40a',[0x62,0xf4,0x0a,100]);
    assert.equal(await rd.value('lpfp',cfg.lpfp),3); assert.equal(rd.raws['18:5463'].why,'out of range');
    replies.set('550d',[0x62,0x55,0x0d,255]); assert(Math.abs(await rd.value('ethanol',cfg.ethanol)-100)<0.00001);
    replies.delete('550d'); replies.set('52',[0x41,0x52,128]); assert(Math.abs(await rd.value('ethanol',cfg.ethanol)-50.196078)<0.0001);
    const known = new Set(); rd.pick.ethanol = 0; replies.set('550d',[0x62,0x55,0x0d,0]);
    assert(Math.abs(await readReportedEthanol(rd,cfg.ethanol,known)-50.196078)<0.0001); assert.equal(rd.pick.ethanol,1);
    replies.set('52',[0x41,0x52,0]); assert.equal(await readReportedEthanol(rd,cfg.ethanol,known),0);
    const attempt={};
    known.clear();
    assert.equal(await readReportedEthanol(rd,cfg.ethanol,known,attempt),null);
    assert.equal(attempt.zero,true);
    replies.clear();
    assert.equal(await readReportedEthanol(rd,cfg.ethanol,known,attempt),null);
    assert.equal(attempt.zero,false);
    assert.equal(failureStatus(attempt.replies),'UNSUPPORTED');
    // The last refused reply may still exist when this attempt receives no answer.
    const read=rd.read.bind(rd);
    rd.read=c=>c.obd?null:read(c);
    assert.equal(await readReportedEthanol(rd,cfg.ethanol,known,attempt),null);
    assert.equal(failureStatus(attempt.replies),'UNAVAILABLE');
    assert.equal(failureStatus([{why:'NRC 31 request out of range'},null]),'UNAVAILABLE');
    assert.equal(failureStatus([{why:'NRC 31 request out of range'},{why:'reply too short'}]),'INVALID');
    assert(requests.every(([sid]) => sid === 0x22 || sid === 0x01));
    console.log('Hold, instant navigation, metadata expiry/recovery, independent pressure fields on one reply, and mock fuel/ethanol source selection passed.');
})().catch(e => { console.error(e); process.exitCode = 1; });
