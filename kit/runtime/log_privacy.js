'use strict';
// The primary defence is to never request or serialize the vehicle identity.
// Also cover old log lines and unexpected error strings before truncation.
// Omit the whole message when identity fields appear, including nested JSON.
const fields = /\b(?:vin[0-9]*|vin[_ -]?(?:number|last[_ -]?7|short)|short[_ -]?vin|vehicle[_ -]?(?:id|identification[_ -]?number)|sgbdIndex|DME ident)\b/i;
// Older SDK errors may serialize a positive identity reply as a Buffer,
// an array of decimal bytes, compact hex or a sequence of prefixed bytes.
// Drop the message from its header alone, even for a partial payload.
const reply = /(?:^|[^a-f\d])(?:0x)?62[ :,-]*(?:0x)?f1[ :,-]*(?:0x)?90|(?:^|[\s[,])98\s*,\s*241\s*,\s*144(?:[\s,\]]|$)/i;
const identifier = /(?:^|[^a-z\d])[a-hj-npr-z\d]{17}(?=$|[^a-z\d])/i;
// Some SDK errors omit both label and service header. Match only fixed
// shapes. Never try to decode an arbitrary dump, or truncate before checking.
// A false positive on a 17-digit token is preferable to emitting an identity.
const joined = /[a-hj-npr-z\d]{16}\d/i;
const grouped = /(?:^|[^a-z\d])(?:[a-hj-npr-z\d][\r\n._-]*){16}\d(?=$|[^a-z\d])/i;
const spaced = /(?:^|[^a-z\d])(?:[a-hj-npr-z\d]\s+){16}\d(?=$|[^a-z\d])/i;
const hexBytes = /(?:^|[^a-f\d])(?:[34567][a-f\d][\s,:-]*){16}[34567][a-f\d](?=$|[^a-f\d])/i;
const decimalBytes = /(?:^|\D)(?:(?:4[89]|5[0-7]|6[5-9]|[78]\d|90|9[7-9]|1[01]\d|12[0-2])[\s,]+){16}(?:4[89]|5[0-7])(?=$|\D)/;
// Legacy text can prefix every byte separately, or group the marker
// into blocks of four. Keep both checks bounded to a single field.
const prefixedHex = /(?:^|[^a-z\d])(?:0x[34567][a-f\d][\s,:-]+){16}0x[34567][a-f\d](?=$|[^a-z\d])/i;
const spacedGroups = /(?:^|[^a-z\d])(?:[a-hj-npr-z\d]{4}[ \t]+){3}[a-hj-npr-z\d]{4}[ \t]*\d(?=$|[^a-z\d])/i;
function encoded(s) {
    if (s.length < 17) return false;
    if (prefixedHex.test(s) || spacedGroups.test(s) || joined.test(s) || grouped.test(s) || spaced.test(s) || hexBytes.test(s) || decimalBytes.test(s)) return true;
    // A 17-byte ASCII identifier has 23 base64 characters. Padding
    // may be omitted. No URL alphabet substitution is needed for this ASCII range.
    if (s.length < 23) return false;
    const token = /(?:^|[^a-z\d+/])([a-z\d+/]{23})(?:=|(?=$|[^a-z\d+/]))/ig;
    let match;
    while ((match = token.exec(s))) {
        if (identifier.test(Buffer.from(match[1], 'base64').toString('latin1'))) return true;
    }
    return false;
}
const omitted = '[identity omitted]';
function flagged(s) {
    // Normalize only in the detection copy. Keep output text unchanged.
    if (/[\uff01-\uff5e\u200b-\u200f\u2060\ufeff]|&#/.test(s)) {
        s = s.replace(/[\uff01-\uff5e]/g, c => String.fromCharCode(c.charCodeAt(0)-0xfee0))
            .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
            .replace(/&#(x[\da-f]{1,2}|\d{1,3});/gi, (m,n) => String.fromCharCode(/^x/i.test(n)?parseInt(n.slice(1),16):Number(n)));
    }
    return fields.test(s) || reply.test(s) || identifier.test(s) || encoded(s);
}
// URL-encoded text (%5A%5A...) is checked again after one decoding pass; a malformed escape falls back to a manual pass.
function decoded(s) {
    if (!/%[0-9a-f]{2}/i.test(s)) return null;
    try { return decodeURIComponent(s); } catch (_) { return s.replace(/%([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))); }
}
function safe(value) {
    try {
        const s = String(value), d = decoded(s);
        return flagged(s) || (d !== null && flagged(d)) ? omitted : s;
    } catch (_) { return '[message unavailable]'; }
}
function message(args) {
    try {
        const parts = args.map(x => (x && x.stack) ? x.stack : typeof x === 'object' ? JSON.stringify(x) : String(x));
        if (parts.length > 1 && identifier.test(parts.join(''))) return omitted;
        return safe(parts.join(' '));
    } catch (_) { return '[message unavailable]'; }
}
module.exports = {safe, message};
