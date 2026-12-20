'use strict';
// Synthetic protocol events and a manual clock. No client, network, vehicle or storage.
const assert = require('assert').strict;
const path = require('path');
const load = name => require(process.argv[2] ? path.resolve(process.argv[2], 'source/javascript', name)
    : path.resolve(__dirname, '..', name.startsWith('kit/') ? 'kit/runtime' : 'apps/hezified', path.basename(name)));
const CD = load('hz_cluster_diag'), Activity = load('hz_activity');

function renderer() {
    // The UI may veto the service, but cannot identify hardware by itself.
    const cases = [
        ['map:1088x480', '', null, 'ID7'],
        ['map:874x749', '', null, 'ID8'],
        ['map:1088x480', '', true, 'conflict'],
        ['map:1000x500', '', null, 'unknown'],
        ['panel:0x0', '', null, 'unknown'],
        ['panel:800x400 panel:800x400', '', null, 'unknown'],
        ['panel:800x400 widget:300x200', '', null, 'conflict'],
        ['map:874x749', 'id7', null, 'conflict'],
        ['widget:300x200', 'id7', null, 'conflict'],
        ['map:1088x480', 'id8', true, 'conflict'],
        ['guide:bad popup:10x9999 widget:0x10', '', true, 'unknown'],
        ['panel:bad,panel:1920x720', '', false, 'unknown'],
        ['panel:1920x720,map:874x749', '', null, 'conflict'],
        ['map:1088x480,guide:702x213', '', null, 'conflict'],
        ['hud:353x203', '', true, 'unknown']
    ];
    for (const [raw, backend, id8, expected] of cases) {
        assert.equal(CD.generation(backend, CD.parse(raw), {id8}), expected, raw + ' / ' + backend);
    }
    const full = 'map:1088x480'.padStart(4096);
    assert.equal(CD.generation('',CD.parse(full)), 'ID7');
    // Cutting off the trailing digit would change 4800 to a valid-looking 480.
    assert.equal(CD.generation('',CD.parse(full+'0')), 'unknown');
    assert.equal(CD.block(null), 'awaiting target state');
    for (const holder of [undefined,null,'','US',' none ','unrecognized']) {
        assert.equal(CD.block(CD.target('shown',holder,false,'')), 'unknown owner');
    }
    for (const [holder,disabled,reason,expected] of [
        ['stock',true,'slot locked','disabled'],
        ['none',false,'slot locked','factory priority'],
        ['us',false,'a stock pop-up shows in its place','factory priority'],
        ['none',false,'scene id in use by another target','competing owner'],
        ['us',false,'refused: synthetic private context','renderer refused'],
        ['stock',false,'','factory priority'], ['foreign',false,'','competing owner']
    ]) {
        const t = CD.target('waiting',holder,disabled,reason);
        assert.equal(CD.block(t),expected);
        assert(!JSON.stringify(CD.clean({targets:{map:t}})).includes('private'));
    }
    for (const gearMode of ['P','N']) {
        const selected = CD.selector({gear:0,gearMode});
        for (const status of ['VALID','STALE','UNAVAILABLE',undefined]) {
            const freshness = {gear:{status:'VALID'},gearMode:{status}};
            assert.equal(CD.core({...selected,freshness}).gear,status==='VALID');
        }
    }
}

async function failedSetup() {
    let now = 0;
    const alarms = new Map(), attempts = [], warnings = [];
    const timers = {later(fn,ms){alarms.set(fn,now+ms);return fn;},clear:fn=>alarms.delete(fn)};
    async function advance(to) {
        now = to;
        for (const [fn,due] of [...alarms]) if (due<=now) {
            alarms.delete(fn);
            await fn();
        }
    }
    const manager = Activity.create({watch(){
        attempts.push(now);
        return attempts.length<=5 ? {error:'unavailable'} : {shutdown(){}};
    }},timers,{warn:s=>warnings.push(s)});
    manager.register('fixture', {});
    manager.set(true);
    await Promise.resolve();
    for (const delay of [1000,4000,15000,60000]) {
        const before = attempts.length;
        assert.equal(alarms.size,1);
        await advance(now+delay-1);
        assert.equal(attempts.length,before);
        await advance(now+1);
        assert.equal(attempts.length,before+1);
    }
    assert.equal(manager.snapshot()[0].state,'failed');
    assert.equal(alarms.size,0);
    assert.equal(warnings.length,1);
    manager.set(false);
    manager.set(true);
    await Promise.resolve();
    assert.equal(manager.snapshot()[0].state,'subscribed');
    manager.set(false);
    assert.equal(manager.count(),0);
}

function sport() {
    const d = {speed:0,throttle:4.9,torque:-39.9,powerPct:15,
        freshness:{throttle:{status:'VALID',source:'Accelerator pedal',ageMs:0}}};
    const guard = Activity.sportGuard();
    for (const t of [0,1000,2000,2999]) assert(guard(d,t));
    assert(!guard(d,3000));
    assert(!guard({},3001));
    for (const change of [{speed:1},{throttle:5},{torque:-40},{torque:40},{powerPct:14.99},{speed:null}]) {
        const check = Activity.sportGuard();
        assert(check(d,0) && check(d,1000) && check({...d,...change},2000) && check(d,3000));
    }
    for (const restart of [999,3001]) {
        const check = Activity.sportGuard();
        for (const t of [0,1000,2000,restart,restart+1000,restart+2000]) assert(check(d,t));
        assert(!check(d,restart+3000));
    }
}

function sessionAndHealth() {
    let values = {hezifiedActive:true,hud:'on'};
    const settings = {get:k=>values[k], set:(k,v)=>{values[k]=v;},
        _replace:next=>{values=next;},load:()=>{}};
    const session = load('kit/hezified_session').choose(settings);
    assert(session.active() && session.locked('hud'));
    for (const reset of [()=>settings.load(),()=>settings._replace({...values})]) {
        settings.set('hud','on','user');
        assert.equal(settings.get('hud'),'on');
        reset();
        assert.equal(settings.get('hud'),'off');
    }
    const recovery = Date.UTC(2026,0,1,12,34,56);
    const rows = load('hz_health').system({cluster:{},recovery});
    const row = rows.find(([name])=>name.includes('recovery'));
    assert(row[1].includes('12:34:56'));
    assert(!JSON.stringify(rows).includes('undefined'));
}

// Read a pristine V5-L mask-0 symbol from its cells, independently of the
// encoder's packing code. This checks byte payloads, not camera performance.
function readQr(cells) {
    const bits = [];
    const reserved = (x,y) => x===6 || y===6 || (x<9 && y<9) ||
        (x>=29 && y<9) || (x<9 && y>=29) || (Math.abs(x-30)<=2 && Math.abs(y-30)<=2);
    let upwards = true;
    for (let col=36;col>0;col-=2) {
        if (col===6) col--;
        for (let line=0;line<37;line++) {
            const y = upwards ? 36-line : line;
            for (const x of [col,col-1]) if (!reserved(x,y)) {
                bits.push(Number(cells[y][x] !== ((x+y)%2===0)));
            }
        }
        upwards = !upwards;
    }
    assert.equal(bits.length,134*8+7);
    const word = n => parseInt(bits.splice(0,n).join(''),2);
    assert.equal(word(4),4);
    const text = Array.from({length:word(8)},()=>String.fromCharCode(word(8))).join('');
    assert.equal(word(4),0);
    return text;
}

function reportAndTrace() {
    const qr = load('hz_report_qr');
    for (const text of ['HZ\nID8','0123456789'.repeat(10)+'ABCDEF']) {
        assert.equal(readQr(qr.encode(text)),text);
    }
    assert.equal(qr.encode('0'.repeat(107)),null);
    const grid=qr.encode('offline'), canvas={fillRect(){assert.fail('malformed QR draw');}};
    for(const size of [undefined,NaN,Infinity,-1,'225',8200])qr.draw(canvas,grid,0,0,size);
    qr.draw(canvas,grid,Infinity,0,225);
    qr.draw(canvas,grid,0,NaN,225);
    for(const broken of [grid.slice(1),new Array(37),...[[null],[grid[0].slice(1)],[Array(37).fill(1)]].map(x=>x.concat(grid.slice(1)))])
        qr.draw(canvas,broken,0,0,225);
    const sample = load('hz_instruments').history();
    const read = (time, key='rpm', seconds=12) => sample({rpm:0,boostActual:1},time,key,seconds,false);
    read(0);
    assert.deepEqual(read(300).samples,[[0,0],[300,0]]);
    assert.deepEqual(read(601).samples.slice(-2),[[600,null],[601,0]]);
    assert.equal(read(1351).samples.length,6);
    assert.deepEqual(read(2102).samples,[[2102,0]]);
    const fallback = read(2227,'__proto__',6);
    assert.equal(fallback.window,0);
    assert(fallback.retired);
    assert.deepEqual(fallback.samples,[]);
    assert.deepEqual(read(2227,'boostActual',6).samples,[[2227,1]]);
    assert.deepEqual(read(2227,'boost',6).samples,[]);
    for (const seconds of [4,8,12]) {
        let out;
        for (let t=0;t<=13000;t+=125) out=read(t,'rpm',seconds);
        assert.equal(out.samples.length,8*seconds+1);
        assert.equal(out.samples[0][0],13000-1000*seconds);
    }
}

async function test() {
    await failedSetup();
    sport();
    sessionAndHealth();
    reportAndTrace();
    renderer();
    console.log('Offline boundaries passed for renderer, retries, sport data, grants, status, QR and trace history');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
