'use strict';
// The primary defence is to never request or serialize the vehicle identity.
// Also cover old log lines and unexpected error strings before truncation.
// Omit the whole message when identity fields appear, including nested JSON.
const fields = /\b(?:vin[0-9]*|vin[_ -]?number|vehicle[_ -]?(?:id|identification[_ -]?number)|sgbdIndex|DME ident)\b|(?:^|[^a-f\d])62[ :,-]*f1[ :,-]*90(?:[ :,-]+[a-f\d]{2}){2}/i;
const identifier = /(?:^|[^a-z\d])[a-hj-npr-z\d]{17}(?=$|[^a-z\d])/i;
const omitted = '[identity omitted]';
function safe(value) {
    try {
        const s = String(value);
        return fields.test(s) || identifier.test(s) ? omitted : s;
    } catch (_) { return '[message unavailable]'; }
}
function message(args) {
    try {
        const parts = args.map(x => (x && x.stack) ? x.stack : typeof x === 'object' ? JSON.stringify(x) : String(x));
        return safe(parts.join(' '));
    } catch (_) { return '[message unavailable]'; }
}
module.exports = {safe, message};
