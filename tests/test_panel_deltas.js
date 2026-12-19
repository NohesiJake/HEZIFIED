'use strict';
// Offline only. Property test of the ID7 panel delta search (panelBoxes) that decides which pixels reach the
// renderer: for any pair of frames, patching the previous frame with the returned rectangles must reproduce the
// new frame exactly, the rectangles must stay inside the layer and within the client's dirty-rect limit, and the
// result must never cost more than the per-band boxes it replaces. test_displays.js pins one deterministic
// 50-frame hash; this covers arbitrary change patterns. The module under test does not export its helpers, so
// the staged file is compiled with a test-only export appended. No renderer, socket or vehicle.
const assert = require('assert'), fs = require('fs'), path = require('path'), Module = require('module');
const stage = path.resolve(process.argv[2] || 'dist/hezified', 'source/javascript');
const file = path.join(stage, 'qm_cluster.js');
const mod = new Module(file, module);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(fs.readFileSync(file, 'utf8') + '\nmodule.exports.__panel = { panelBoxes, changedBoxes, packRects };', file);
const { panelBoxes, changedBoxes, packRects } = mod.exports.__panel;

const MAX_DIRTY = 16;                      // cluster_render_client.js: a 17th dirty rect becomes a whole bitmap
const cost = (rects) => rects.reduce((n, r) => n + r.w * r.h * 4 + 8, 0);
// small deterministic generator, so a failure reproduces from its seed
let seed = 0x9E3779B9;
const rand = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const int = (n) => Math.floor(rand() * n);

function apply(prev, w, rects, packed) {
    const out = Uint8Array.from(prev);
    let off = 0;
    for (const r of rects) {
        for (let y = 0; y < r.h; y++) {
            const row = r.w * 4;
            out.set(packed.subarray(off, off + row), ((r.y + y) * w + r.x) * 4);
            off += row;
        }
    }
    assert.equal(off, packed.length, 'packed bytes must be exactly the rectangles');
    return out;
}
function check(w, h, bands, prev, cur, label) {
    const before = Uint8Array.from(prev), after = Uint8Array.from(cur);
    const rects = panelBoxes(cur, prev, w, bands);
    assert.deepStrictEqual(prev, before, label + ': the previous frame must not be modified');
    assert.deepStrictEqual(cur, after, label + ': the new frame must not be modified');
    for (const r of rects) {
        assert(Number.isInteger(r.x) && Number.isInteger(r.y) && r.w > 0 && r.h > 0, label + ': degenerate rectangle');
        assert(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, label + ': rectangle outside the layer');
    }
    if (bands.length <= MAX_DIRTY) assert(rects.length <= MAX_DIRTY, label + ': ' + rects.length + ' dirty rectangles');
    const same = Buffer.compare(Buffer.from(prev), Buffer.from(cur)) === 0;
    assert.equal(rects.length === 0, same, label + ': identical frames must send nothing, any change must send something');
    const packed = packRects(cur, w, rects);
    assert.deepStrictEqual(apply(prev, w, rects, packed), after, label + ': patched frame differs from the new frame');
    assert(cost(rects) <= cost(changedBoxes(cur, prev, w, h, bands)) || rects.length === 0,
        label + ': costs more than the per-band boxes it replaces');
    return rects;
}
const paint = (d, w, x, y, pw, ph) => {
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
        const p = ((y + j) * w + x + i) * 4;
        d[p] = int(256); d[p + 1] = int(256); d[p + 2] = int(256); d[p + 3] = 1 + int(255);
    }
};
const shapes = [
    { w:480,h:540,bands:Array.from({length:9},(_,i)=>[60*i,60*(i+1)]) }, // production sections
    { w: 480, h: 540, bands: [[0, 540]] },                                            // layer with one band
    { w: 480, h: 540, bands: [[0, 176], [176, 214], [214, 380], [380, 500], [500, 540]] },     // the centre instrument's bands
    { w: 500, h: 97, bands: [[0, 31], [31, 97]] },                                     // width not a multiple of the 120 px tile
    { w: 7, h: 5, bands: [[0, 2], [2, 5]] },                                           // narrower than one tile
    { w: 1920, h: 360, bands: [[0, 360]] },                                            // the background layer
];
let cases = 0, tileWins = 0;
for (const { w, h, bands } of shapes) {
    const size = w * h * 4;
    const prev = new Uint8Array(size);
    for (let i = 0; i < size; i++) prev[i] = int(256);
    // identical, one corner pixel, the opposite corner, all four corners, everything
    check(w, h, bands, prev, Uint8Array.from(prev), 'identical ' + w + 'x' + h); cases++;
    const flip = (d, x, y) => { d[(y * w + x) * 4] ^= 0xFF; };
    for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, h >> 1]]) {
        const cur = Uint8Array.from(prev); flip(cur, x, y); check(w, h, bands, prev, cur, 'pixel ' + x + ',' + y); cases++;
    }
    const corners = Uint8Array.from(prev); [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].forEach(([x, y]) => flip(corners, x, y));
    check(w, h, bands, prev, corners, 'four corners ' + w + 'x' + h); cases++;
    const everything = Uint8Array.from(prev); for (let i = 0; i < size; i += 4) everything[i] ^= 0x55;
    assert.equal(check(w, h, bands, prev, everything, 'everything ' + w + 'x' + h).length > 0, true); cases++;
    // random patches, including many separate patches in one band (the case the 36-tile bound exists for)
    for (let n = 0; n < 120; n++) {
        const cur = Uint8Array.from(prev);
        const patches = 1 + int(n % 3 === 0 ? 60 : 6);
        for (let k = 0; k < patches; k++) {
            const pw = 1 + int(Math.min(w, 40)), ph = 1 + int(Math.min(h, 30));
            paint(cur, w, int(w - pw + 1), int(h - ph + 1), pw, ph);
        }
        const rects = check(w, h, bands, prev, cur, 'random ' + w + 'x' + h + '#' + n); cases++;
        if (rects.length > bands.length) tileWins++;
    }
}
assert(tileWins > 0, 'the tile search never beat the per-band boxes: the fixture no longer exercises it');
console.log(cases + ' panel delta frames passed: patched pixels identical, bounds, dirty-rect limit and cost never above per-band boxes (' + tileWins + ' tile wins).');
