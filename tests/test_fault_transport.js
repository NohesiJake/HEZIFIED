'use strict';
// Offline only. Drives the real FaultScanner.link() send wrapper and the real kit Diag over a synthetic transport.
// test_fault_motion.js replaces link() with recording stubs, so it cannot see the wrapper that really sits between
// the scanner and the car: the per-request motion check, "no transport-internal retry for a clear" and the
// allowlist. Nothing here opens a socket, a vehicle link or a renderer. All replies are synthetic.
const assert = require('assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified', 'source/javascript');
const { FaultScanner } = require(path.join(stage, 'qm_faults'));

const BUSY = 'APP_REQUEST_TEMPORARILY_NOT_ACCEPTED';
const quietLog = { info() {}, warn() {}, error() {} };

/** The smallest signals provider Diag.init() needs; every transmitted request is recorded. */
function transport() {
    const t = { calls: [], verdicts: [], onCall: () => {}, diag: null };
    t.signals = {
        async proxy() { return {}; },
        async on() {},
        async onAvailable(p, cb) { cb(true); },
        async call(p, name, req) {
            assert.equal(name, 'sendTasuRequest');
            t.calls.push({ target: req.targetAddress, sid: req.serviceID, data: Array.from(req.udsData) });
            t.onCall(t.calls.length, req);
            return t.verdicts.length ? t.verdicts.shift() : 'NO_ERROR';
        },
    };
    return t;
}

async function run() {
    let d;
    // The scanner's wrapper may throw synchronously (the kit callers await inside try); observe both forms alike.
    const send = async (...args) => d.send(...args);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hezified-faulttx-'));
    try {
        let block = '';
        const make = (t) => {
            const f = new FaultScanner({ signals: t.signals, log: quietLog, dataDir: dir, clearBlock: () => block });
            f.scan_ = { ecus: [{ addr: 1, dtcs: [{}] }, { addr: 2, dtcs: [{}] }], pcodes: ['P0171'] };
            f.quiet = async () => {};
            return f;
        };
        const CLEAR = [0xFF, 0xFF, 0xFF];

        // ---- outside a clear: no write can reach the transport, reads keep their normal busy retries
        let t = transport(), f = make(t);
        d = await f.link();
        d.busyMs = 1;
        for (const [target, sid, data] of [[0x12, 0x14, CLEAR], [0x12, 0x04, []], [0x12, 0x10, [0x03]], [0x12, 0x10, [0x01]]]) {
            await assert.rejects(send(target, sid, data), /Vehicle state changed/, 'an allowed write is still refused when no clear is running');
        }
        for (const [target, sid, data] of [[0x12, 0x14, [0xFF, 0xFF, 0x00]], [0x12, 0x14, [0xFF, 0xFF]], [0x30, 0x04, []],
            [0x12, 0x10, [0x02]], [0x12, 0x2E, [0xF1, 0x90, 1]], [0x12, 0x31, [1, 0xFF, 0]], [0x12, 0x11, [1]], [0x12, 0x27, [1]]]) {
            await assert.rejects(send(target, sid, data), /qm_guard: refused/, 'sid ' + sid.toString(16) + ' must stay off the allowlist');
        }
        assert.equal(t.calls.length, 0, 'nothing may reach the transport');
        t.verdicts = [BUSY, BUSY, BUSY];
        assert.equal(await send(0x12, 0x22, [0xF1, 0x90]), 'NO_ERROR');
        assert.equal(t.calls.length, 4, 'a read still retries a busy transport');

        // ---- during a clear: one transmission per request, no hidden delayed retry that could outlive a motion check
        t = transport(); f = make(t); d = await f.link(); d.busyMs = 1;
        f.clearing = true; f.cancelled = false;
        t.verdicts = [BUSY, 'NO_ERROR'];
        assert.equal(await send(0x12, 0x14, CLEAR), BUSY);
        assert.equal(t.calls.length, 1, 'a busy verdict must come back to the caller, not be retried inside the transport');
        t.verdicts = [BUSY];
        assert.equal(await send(ALL(), 0x19, [0x02, 0x0C]), BUSY, 'the rescan after a clear is also single-shot');
        assert.equal(t.calls.length, 2);
        assert.equal(await send(0x12, 0x10, [0x03]), 'NO_ERROR');
        await assert.rejects(send(0x12, 0x10, [0x02]), /qm_guard: refused/);
        assert.equal(t.calls.length, 3);

        // motion appears: the very next request is refused before the transport and the clear stays cancelled
        block = 'Stop the vehicle first';
        await assert.rejects(send(0x12, 0x14, CLEAR), /Stop the vehicle first/);
        await assert.rejects(send(0x12, 0x04, []), /Stop the vehicle first/);
        await assert.rejects(send(0x12, 0x22, [0xF1, 0x90]), /Stop the vehicle first/, 'reads inside a clear fail closed too');
        assert.equal(t.calls.length, 3);
        assert(f.cancelled && !f.armed);
        block = '';
        await assert.rejects(send(0x12, 0x14, CLEAR), /Vehicle state changed/, 'a cancelled clear cannot resume when speed returns to zero');
        assert.equal(t.calls.length, 3);

        // ---- whole clearAll() over the real wrapper
        // (a) every clear is refused as busy: no unit or request is repeated
        block = '';
        t = transport(); f = make(t);
        const previous=f.last;
        t.verdicts = Array(20).fill(BUSY);
        await f.clearAll(); await f.clearAll();
        const keys = t.calls.map((c) => c.target + ':' + c.sid.toString(16) + ':' + c.data.join(','));
        assert.equal(new Set(keys).size, keys.length, 'no request may be sent twice: ' + keys.join(' '));
        assert(keys.includes(ALL()+':14:255,255,255'),'the group clear was attempted');
        assert.equal(f.phase,'error');
        assert.equal(f.last,previous,'a busy rescan retains the previous result');
        assert.match(f.msg,/busy.*SCAN again/i);
        assert(!f.clearing && !f.busy && !f.armed);

        // (b) motion starts after the first unit answers: nothing else is sent, no OBD clear, no rescan
        t = transport(); f = make(t);
        t.verdicts = [BUSY];                                     // the functional clear is refused
        t.onCall = (n, req) => {
            if (req.targetAddress === 1) {                       // the first unit is cleared, the car starts to roll
                setImmediate(() => { f.diag.emit('frame', { ecu: 1, uds: [0x54] }); });
                block = 'Stop the vehicle first';
            }
        };
        const link = f.link.bind(f);
        f.link = async () => { const x = await link(); f.diag = x; return x; };
        await f.clearAll(); await f.clearAll();
        assert.deepEqual(t.calls.map((c) => c.sid), [0x14, 0x14], 'functional clear, then the first unit only');
        assert(!t.calls.some((c) => c.sid === 0x04 || c.sid === 0x19), 'no OBD clear and no rescan after motion');
        assert.match(f.msg, /Clear stopped\. Stop the vehicle first/);
        assert(!f.clearing && !f.busy && f.phase !== 'clearing');
        block = '';
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    console.log('Fault clear transport wrapper passed: allowlist, single-shot clears, per-request motion checks and cancellation latch.');
}
// the functional (all units) address the kit Diag uses
function ALL() { return 0xDF; }
run().catch((e) => { console.error(e); process.exitCode = 1; });
