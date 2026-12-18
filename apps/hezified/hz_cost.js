'use strict';
// Time only cold asset decodes. The accumulator holds no asset names or payloads.
let ms = 0;
function measure(fn) {
    const start = process.hrtime();
    try { return fn(); }
    finally {
        const elapsed = process.hrtime(start);
        ms += elapsed[0] * 1000 + elapsed[1] / 1e6;
    }
}
module.exports = {measure, total: () => ms};
