'use strict';
/**
 * dids.js - read numbers with UDS ReadDataByIdentifier (0x22) over kit/diag.js.
 *
 * DIDs differ between models, so each value has a list of candidates; the first
 * one that answers with a plausible number wins and is tried first next time.
 *
 *   candidate = { ecu, did: 'F40F', bytes: 1, at: 0, factor: 1, offset: -40, min, max }
 *     raw = 'bytes' big-endian bytes from 'at' (0 = first data byte after the DID),
 *     value = raw * factor + offset, outside min..max = not plausible; signed: true = raw is
 *     two's complement (e.g. a torque that can be negative)
 *     bit: k = only bit k of raw (0 or 1), before factor / offset (a status flag)
 *   or { ecu, obd: '0F', ... }: the same PID with OBD service 01 instead of 0x22 F4xx
 *     (for engine units that refuse the F4xx identifiers with NRC 31); 'at' counts from the
 *     first data byte after the PID
 *   const rd = new DidReader(diag, { ecu: 0x12 });
 *   const v = await rd.value('iat', cfg.iat);      // number or null
 *   rd.raws['18:F40F'] -> { t, ok, value, bytes, why }   (for a diagnostics view)
 *   rd.pick.iat        -> index of the candidate that answered last
 *   await rd.monitor(0x12, 0xA2) -> OBD service 06 test results (misfire counts of cylinder 1)
 *   await rd.supported(0x12, 0xA0) -> the monitor ids A1..C0 the unit has, e.g. [0xA1, 0xA2, ...]
 */
const { hex, NRC } = require('./diag');

// Validate a complete wire record independently of the selected field.
// See docs/REPLY-FORMATS.md for evidence and unqualified BMW lengths.
const PID_BYTES = Object.freeze({
    0x00:4, 0x20:4, 0x40:4,  // supported PIDs
    0x06:1, 0x07:1, 0x08:1, 0x09:1, 0x0A:1, 0x0B:1, 0x0E:1, 0x0F:1, 0x10:2, 0x11:1,
    0x22:2, 0x23:2, 0x24:4, 0x33:1, 0x34:4, 0x44:2, 0x49:1, 0x52:1, 0x59:2, 0x5C:1,
    0x70:10, 0x77:5, 0x87:5
});
const DID_BYTES = Object.freeze({
    0xDB32:8, // transfer case, actual and target with qualifiers
    0x58F3:2, 0x5463:2, 0x4AB0:2, 0x5813:1, 0x550D:1,
    0x580B:2, 0x480C:2, 0x6000:1, 0xDA12:1, // unconfirmed full size, no extension assumed
    0x4436:2, 0x4201:2, 0x4A36:1, 0x554C:1 // separate, disabled profiles
});
function payloadSize(did, obd, width) {
    const pid = obd !== null ? obd : (did >> 8) === 0xF4 ? did & 255 : null;
    // An unlisted scalar must still consume its entire declared field.
    return (pid === null ? DID_BYTES[did] : PID_BYTES[pid]) || width;
}

function bytesOnly(u) {
    if (!Array.isArray(u) && !(u instanceof Uint8Array)) return false;
    for (let i = 0; i < u.length; i++) {
        if (!Number.isInteger(u[i]) || u[i] < 0 || u[i] > 255) return false;
    }
    return true;
}
function monitorHeader(u, mid, did) {
    return !!u && (did ? u[0] === 0x62 && u[1] === 0xF6 && u[2] === mid : u[0] === 0x46 && u[1] === mid);
}
function validMid(mid) { return Number.isInteger(mid) && mid >= 0 && mid <= 255; }
// Local memory ceiling for a single monitor's list of one-byte test IDs.
const MAX_TESTS = 256;

// Optional, single-pair handoff. No response is looked up by address
// alone or kept on the reader between polls. Only the next candidate
// of this specific pair may consume a validated PID 70 response.
const pressureFrames = new WeakMap();

class DidReader {
    constructor(diag, defaults) {
        this.diag = diag;
        this.ecu = defaults && defaults.ecu;
        this.raws = {};
        this.pick = {};
    }

    key(c) { return (c.ecu == null ? this.ecu : c.ecu) + ':' + DidReader.label(c); }

    /** What a candidate reads, for keys and the diagnostics views: 'F40F' or 'OBD 0F'. */
    static label(c) { return c.obd ? 'OBD ' + String(c.obd).toUpperCase() : c.did; }

    /** Read one candidate; returns the value or null (reason in raws). */
    async read(c, pair = null) {
        const prior = pair && pressureFrames.get(pair);
        if (prior) pressureFrames.delete(pair);
        if (!c || typeof c !== 'object') return null;
        const isObd = c.obd != null;
        if (isObd === (c.did != null) || (isObd
            ? typeof c.obd !== 'string' || !/^[0-9a-f]{2}$/i.test(c.obd)
            : typeof c.did !== 'string' || !/^[0-9a-f]{4}$/i.test(c.did))) return null;
        const ecu = c.ecu == null ? this.ecu : c.ecu;
        const obd = isObd ? parseInt(c.obd, 16) : null, did = isObd ? null : parseInt(c.did, 16);
        const r = { t: Date.now(), ok: false, value: null, bytes: '', why: '' };
        this.raws[this.key(c)] = r;
        const offset = c.at == null ? 0 : c.at, n = c.bytes == null ? 1 : c.bytes;
        if (!Number.isInteger(offset) || offset < 0 || offset > 255 ||
            !Number.isInteger(n) || n < 1 || n > 6 ||
            (c.bit != null && (!Number.isInteger(c.bit) || c.bit < 0 || c.bit >= Math.min(32, n * 8))) ||
            [c.factor, c.offset, c.min, c.max].some(x => x != null && !Number.isFinite(x))) {
            r.why = 'invalid field'; return null;
        }
        const width = payloadSize(did, obd, offset + n);
        if (offset + n > width) { r.why = 'invalid field'; return null; }
        const header = isObd ? 2 : 3, at = header + offset;
        const sid = isObd ? 0x01 : 0x22;
        const accept = u => !!u && ((isObd ? u[0] === 0x41 && u[1] === obd :
            u[0] === 0x62 && u[1] === (did >> 8) && u[2] === (did & 255)) ||
            (u[0] === 0x7F && u[1] === sid));
        const grouped = pair && typeof pair === 'object' && (did === 0xF470 || obd === 0x70) && n === 2 &&
            c.timeoutMs == null && c.diagOpts == null;
        const same = grouped && offset === 3 && prior && prior.reader === this &&
            prior.ecu === ecu && prior.sid === sid;
        let uds;
        if (same) {
            uds = prior.data;
            r.t = prior.t;
        } else {
            try { uds = await this.diag.physical(ecu, sid, obd === null ? [did >> 8, did & 0xFF] : [obd], c.timeoutMs || 4000, accept, c.diagOpts); } catch (e) { r.why = 'transport error'; return null; }
        }
        if (!uds) { r.why = 'no reply'; return null; }
        if (!Array.isArray(uds) && !(uds instanceof Uint8Array)) { r.why = 'invalid reply'; return null; }
        const negative = uds[0] === 0x7F;
        const expected = negative ? 3 : header + width;
        if (uds.length !== expected) {
            r.why = uds.length < expected ? 'reply too short' : 'unexpected reply length';
            return null;
        }
        if (!bytesOnly(uds)) { r.why = 'invalid byte'; return null; }
        if (!accept(uds)) { r.why = 'wrong reply'; return null; }
        r.bytes = Array.from(uds, x => hex(x)).join(' ');
        if (negative) { r.why = 'NRC ' + hex(uds[2]) + (NRC[uds[2]] ? ' ' + NRC[uds[2]] : ''); return null; }
        // The first payload byte advertises individual fields. Check the
        // requested field, not just support for this multi-field PID.
        const pid = isObd ? obd : (did >> 8) === 0xF4 ? did & 255 : null;
        if (pid === 0x70 || pid === 0x77 || pid === 0x87) {
            // 70 B-C commanded A, D-E actual A. 77 B cooler B1S1.
            // 87 B-C manifold A. Only configured fields are eligible.
            const mask = offset === 1 && n === (pid === 0x77 ? 1 : 2) ? 1 :
                pid === 0x70 && offset === 3 && n === 2 ? 2 : 0;
            if (!mask || c.bit != null) { r.why = 'invalid field'; return null; }
            if (!(uds[header] & mask)) { r.why = 'field not supported'; return null; }
        }
        let raw = 0;
        for (let i = 0; i < n; i++) raw = raw * 256 + uds[at + i];
        if (c.signed && raw >= Math.pow(2, 8 * n - 1)) raw -= Math.pow(2, 8 * n);      // two's complement
        if (c.bit != null) raw = (raw >> c.bit) & 1;                                    // one flag of the value
        let v = raw * (c.factor == null ? 1 : c.factor) + (c.offset || 0);
        // The frozen throttle config rounds 100/255 to six decimals, so
        // its full-scale byte otherwise becomes 100.000035 and disappears.
        // Repair this exact endpoint only. Never clamp a bad sensor value.
        if ((obd === 0x49 || obd === 0x11 || did === 0xF449 || did === 0xF411) &&
            raw === 255 && n === 1 && c.factor === 0.392157 && c.offset === 0 &&
            c.min === 0 && c.max === 100) v = 100;
        if (!Number.isFinite(v)) { r.why = 'out of range'; return null; }
        r.value = v;
        if ((c.min != null && v < c.min) || (c.max != null && v > c.max)) { r.why = 'out of range'; return null; }
        r.ok = true;
        // Decode the second field through all the same support, length and
        // range checks. A failed field cannot set the shared timestamp flag.
        if (grouped && offset === 1)
            pressureFrames.set(pair, {reader:this, ecu, sid, t:r.t, data:Array.from(uds)});
        if (same) pair.sameReply = true;
        return v;
    }

    /** Try a value's candidates, starting with the one that worked last. */
    async value(name, list, pair = null) {
        if (typeof pair !== 'object' || (name !== 'boostTarget' && name !== 'boostActual')) pair = null;
        if (pair) pair.sameReply = false;
        list = list || [];
        const start = this.pick[name] || 0;
        for (let k = 0; k < list.length; k++) {
            const i = (start + k) % list.length;
            const v = await this.read(list[i], pair);
            if (v !== null) { this.pick[name] = i; return v; }
        }
        return null;
    }

    /**
     * On-board monitor results (OBD service 06, e.g. misfire counts): the test results of one
     * monitor id (mid, e.g. 0xA2 = cylinder 1 misfire) as [{ tid, unit, value, min, max }], or
     * null (reason in raws[key]). Each record in the 0x46 reply is MID TID UaSID value(2) min(2) max(2).
     * With did: true it asks UDS 0x22 F6<mid> instead (engines that only speak UDS); its records
     * have no MID byte.
     */
    async monitor(ecu, mid, did) {
        const uds = await this.ask06(ecu, mid, did), r = this.raws[this.monitorKey(ecu, mid, did)];
        if (!uds) return null;
        const out = DidReader.records06(uds, mid, did);
        if (!out) { r.why = 'invalid monitor reply'; return null; }
        r.bytes = Array.from(uds, x => hex(x)).join(' ');
        r.ok = true;
        return out;
    }

    /** The test results in a positive service 06 (or 22 F6xx) reply, as monitor() returns them, or null. */
    static records06(uds, mid, did) {
        const out = [], size = did ? 8 : 9, start = did ? 3 : 1;
        if (!validMid(mid) || !monitorHeader(uds, mid, did) || uds.length <= start ||
            uds.length > start + size * MAX_TESTS || (uds.length - start) % size || !bytesOnly(uds)) return null;
        for (let i = start; i < uds.length; i += size) {
            const o = did ? i : i + 1;                      // skip the repeated MID in service 06 records
            if (!did && uds[i] !== mid) return null;
            out.push({ tid: uds[o], unit: uds[o + 1], value: (uds[o + 2] << 8) | uds[o + 3], min: (uds[o + 4] << 8) | uds[o + 5], max: (uds[o + 6] << 8) | uds[o + 7] });
        }
        return out.length ? out : null;
    }

    /**
     * Which monitor ids the unit supports: mid 0xA0 answers with a bit map of A1..C0 (first byte,
     * top bit = A1). Returns the ids, or null.
     */
    async supported(ecu, mid, did) {
        const uds = await this.ask06(ecu, mid, did), r = this.raws[this.monitorKey(ecu, mid, did)];
        if (!uds) return null;
        const out = DidReader.bitmap06(uds, mid, did);
        if (!out) { r.why = 'invalid monitor reply'; return null; }
        r.bytes = Array.from(uds, x => hex(x)).join(' ');
        r.ok = true;
        return out;
    }

    static bitmap06(uds, mid, did) {
        const at = did ? 3 : 2;
        if (!validMid(mid) || !monitorHeader(uds, mid, did) || uds.length !== at + 4 || !bytesOnly(uds)) return null;
        const out = [];
        for (let i = 0; i < 32; i++) if (uds[at + (i >> 3)] & (0x80 >> (i & 7))) out.push(mid + 1 + i);
        return out;
    }

    /** raws key of a monitor id: '18:MID A2', or '18:F6A2' for the UDS form. */
    monitorKey(ecu, mid, did) { return (ecu == null ? this.ecu : ecu) + ':' + (did ? 'F6' : 'MID ') + (validMid(mid) ? hex(mid) : '?'); }

    /** Ask for one monitor id (service 06, or UDS 22 F6xx): the positive reply, or null (reason in raws). */
    async ask06(ecu, mid, did) {
        ecu = ecu == null ? this.ecu : ecu;
        const r = { t: Date.now(), ok: false, value: null, bytes: '', why: '' };
        this.raws[this.monitorKey(ecu, mid, did)] = r;
        if (!validMid(mid)) { r.why = 'invalid field'; return null; }
        const sid = did ? 0x22 : 0x06;
        const accept = u => monitorHeader(u, mid, did) || (!!u && u[0] === 0x7F && u[1] === sid);
        let uds;
        try { uds = await this.diag.physical(ecu, sid, did ? [0xF6, mid] : [mid], 4000, accept); } catch (e) { r.why = 'transport error'; return null; }
        if (!uds) { r.why = 'no reply'; return null; }
        if (!accept(uds) || uds.length > 1 + 9 * MAX_TESTS || !bytesOnly(uds)) {
            r.why = 'invalid monitor reply'; return null;
        }
        if (uds[0] === 0x7F) {
            if (uds.length !== 3) { r.why = 'invalid monitor reply'; return null; }
            r.bytes = Array.from(uds, x => hex(x)).join(' ');
            r.why = 'NRC ' + hex(uds[2]) + (NRC[uds[2]] ? ' ' + NRC[uds[2]] : '');
            return null;
        }
        return uds;
    }
}

module.exports = { DidReader };
