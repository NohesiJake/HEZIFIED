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
const omitted = '[identity omitted]';
function safe(value) {
    try {
        const s = String(value);
        return fields.test(s) || reply.test(s) || identifier.test(s) ? omitted : s;
    } catch (_) { return '[message unavailable]'; }
}
function message(args) {
    try {
        const parts = args.map(x => (x && x.stack) ? x.stack : typeof x === 'object' ? JSON.stringify(x) : String(x));
        return safe(parts.join(' '));
    } catch (_) { return '[message unavailable]'; }
}
module.exports = {safe, message};
