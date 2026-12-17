'use strict';
// HEZIFIED brand graphics for the kit's existing bitmap consumers.
const { Canvas } = require('./kit/canvas');
const { P, mark } = require('./hezified_layout');
const sizes = { badge40: 40, badge44: 44, badge100: 100, badge160: 160 };
const cache = {};
function get(name) {
    const size = sizes[name];
    if (!size) return null;
    if (!cache[name]) {
        const cv = new Canvas(size, size);
        cv.clear([0, 0, 0, 0]);
        mark(cv, 0, 0, size, P.ice);
        cache[name] = { w: size, h: size, d: cv.d };
    }
    return cache[name];
}
function icon(size) {
    const cv = new Canvas(size, size);
    cv.clear([0, 0, 0, 0]);
    cv.roundRect(4, 4, size - 8, size - 8, size * .2, P.bg);
    cv.strokeRoundRect(4, 4, size - 8, size - 8, size * .2, 2, P.line);
    mark(cv, size * .12, size * .12, size * .76, P.ice);
    return cv;
}
module.exports = { get, icon };
