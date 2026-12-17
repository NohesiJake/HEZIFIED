'use strict';
// Renders the actual cluster and HUD drawing modules from an offline build.
const fs = require('fs');
const path = require('path');
const stage = path.resolve(process.argv[2] || 'dist/hezified');
const out = path.resolve(process.argv[3] || 'preview/cluster');
const load = (name) => require(path.join(stage, 'source', 'javascript', name));
const { Canvas } = load('kit/canvas');
const style = load('qm_mstyle');
style.install(load('kit/gauges'));
style.enable(true);
const fonts = load('qm_fontswap');
fonts.install();
fonts.enable(true);
const cluster = load('qm_cluster');
const f = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'telemetry-fixtures.json'), 'utf8')).comparison;
const C = (n) => (n - 32) * 5 / 9;
const s = {
    design: 'hezified', demo: true, rpm: f.rpm, red: 7200, speed: f.speedMph, vUnit: 'mph',
    gear: String(f.gear), boost: f.boostPsi, peak: f.peakPsi, boostMax: 37, pUnit: 'psi',
    oil: C(f.oilF), coolant: C(f.coolantF), gearbox: C(f.gearboxF), iat: C(f.intakeF), T: (n) => n * 9 / 5 + 32, tUnit: '°F',
    throttle: f.throttle, lambda: f.lambda,
};
const fx = { rush: 0, psst: false, t: 0 };
const hud = { shift: true, boost: true, temps: true, logo: true, logoSize: 15 };
fs.mkdirSync(out, { recursive: true });
function render(name, w, h, draw) {
    const cv = new Canvas(w, h);
    draw(cv);
    fs.writeFileSync(path.join(out, name + '.png'), cv.png());
}
render('cluster', cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, s, fx));
render('cluster-wide', cluster.WIDE.w, cluster.WIDE.h, (cv) => cluster.drawWidget(cv, s, fx));
render('cluster-no-data', cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, { design: 'hezified', red: 7200, pUnit: 'psi', tUnit: '°C', T: (n) => n }, fx));
render('hud', 352, 203, (cv) => cluster.drawHud(cv, s, hud, false));
const { drawPanel7 } = load('hezified_layout');
for (const layout of ['phantom', 'apex', 'velocity', 'stealth', 'circuit']) {
    const data = Object.assign({}, s, { playLayout: layout });
    render('id7-' + layout, 1440, 540, (cv) => {
        ['left', 'centre', 'right'].forEach((part, i) => {
            const layer = new Canvas(480, 540);
            drawPanel7(layer, data, part);
            cv.blit(layer, i * 480, 0);
        });
    });
    render('id8-' + layout, cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, data, fx));
    render('id8-wide-' + layout, cluster.WIDE.w, cluster.WIDE.h, (cv) => cluster.drawWidget(cv, data, fx));
    render('id8-big-' + layout, 840, 480, (cv) => cluster.drawWidget(cv, data, fx));
    render('hud-' + layout, 352, 203, (cv) => cluster.drawHud(cv, data, hud, false));
}
for (const design of ['classic', 'gauge', 'digital', 'race']) {
    render('legacy-id8-' + design, cluster.WIDGET.w, cluster.WIDGET.h, (cv) => cluster.drawWidget(cv, Object.assign({}, s, { design }), fx));
}
render('hud-test', 352, 203, cluster.drawHudTest);
