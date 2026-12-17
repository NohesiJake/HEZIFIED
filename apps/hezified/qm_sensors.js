'use strict';
/** The availability page is a read-only consumer of the runtime telemetry snapshot. */
const rows = [
    ['rpm', 'Engine RPM', 'rpm'], ['speed', 'Vehicle speed', 'speed'], ['gear', 'Reported gear', ''],
    ['throttle', 'Throttle', '%'], ['torque', 'Engine torque', 'Nm'], ['powerCalc', 'Calculated power', 'kW', 'power'],
    ['powerPct', 'Sport-display power', '%'], ['boost', 'Boost', 'pressure'], ['boostTarget', 'Boost target', 'pressure'],
    ['boostActual', 'Boost actual', 'pressure'], ['lambda', 'Lambda', ''], ['lpfp', 'Low fuel pressure', 'pressure'],
    ['hpfp', 'High fuel pressure', 'pressure'], ['ethanol', 'Engine-reported ethanol', '%'], ['timing', 'Ignition timing', '°'],
    ['loadTarget', 'Air charge requested', '%'], ['loadActual', 'Air charge actual', '%'], ['oil', 'Engine oil temperature', 'temp'],
    ['coolant', 'Coolant temperature', 'temp'], ['iat', 'Intake air temperature', 'temp'], ['gearbox', 'Transmission oil', 'temp'],
    ['egs', 'Transmission oil (EGS)', 'temp', 'gearbox'], ['ambient', 'Outside temperature', 'temp'],
    ['gLat', 'Lateral acceleration', 'g', 'g'], ['gLong', 'Longitudinal acceleration', 'g', 'g'], ['splitRear', 'Torque split rear', '%'],
    ['pFL', 'Tyre pressure · FL', 'pressure'], ['pFR', 'Tyre pressure · FR', 'pressure'], ['pRL', 'Tyre pressure · RL', 'pressure'], ['pRR', 'Tyre pressure · RR', 'pressure'],
    ['tFL', 'Tyre temperature · FL', 'temp'], ['tFR', 'Tyre temperature · FR', 'temp'], ['tRL', 'Tyre temperature · RL', 'temp'], ['tRR', 'Tyre temperature · RR', 'temp'],
    ['ptFL', 'Tyre target · FL', 'pressure'], ['ptFR', 'Tyre target · FR', 'pressure'], ['ptRL', 'Tyre target · RL', 'pressure'], ['ptRR', 'Tyre target · RR', 'pressure'],
    ['oilPressure', 'Oil pressure', 'pressure'], ['batteryVoltage', 'Battery voltage', 'V'], ['portDuty', 'Port injection duty', '%'], ['cylinderCorrections', 'Cylinder timing corrections', '°'],
];
const PAGE_ROWS = 8;
function fit(cv, text, x, y, size, color, width, opts = {}) {
    const scale = Math.max(10, Math.min(size, Math.floor(size * width / Math.max(1, cv.textWidth(text, size, opts)))));
    cv.text(text, x, y, scale, color, opts);
}
function draw(cv, t, G, data, st, layout, o) {
    const W = layout ? layout.W : 1600, bottom = layout ? layout.bottom : G.BOTTOM;
    const x = 28, y = G.TOP + 14, w = W - 56, pages = Math.ceil(rows.length / PAGE_ROWS);
    st.page = Math.max(0, Math.min(pages - 1, st.page || 0));
    G.panel(cv, t, x, y, w, bottom - y - 12, 'Sensor availability');
    cv.text('Current data and existing sources', x + 20, y + 67, 23, t.dim);
    const start = st.page * PAGE_ROWS, top = y + 112, h = (bottom - top - 64) / PAGE_ROWS;
    const columns = [0, 0.27, 0.44, 0.64, 0.78, 0.89].map((fraction) => x + 20 + fraction * (w - 40));
    const labels = ['SENSOR', 'VALUE', 'SOURCE', 'STATUS', 'AGE', 'LOG'];
    const widths = columns.map((v, i) => (i + 1 === columns.length ? x + w - 16 : columns[i + 1]) - v - 10);
    labels.forEach((label, i) => fit(cv, label, columns[i], top - 12, 18, t.dim, widths[i], { font: 'bold' }));
    rows.slice(start, start + PAGE_ROWS).forEach(([key, title, unit, logKey], i) => {
        const meta = (data.freshness || {})[key] || { status: 'UNAVAILABLE', ageMs: null, source: null };
        const value = data[key], yy = top + i * h;
        if (i % 2 === 0) cv.fillRect(x + 12, yy, w - 24, h - 1, t.track || t.bg);
        let v = value, u = unit;
        if (unit === 'pressure') { v = o.P(v); u = o.pU; }
        else if (unit === 'temp') { v = o.T(v); u = o.tU; }
        else if (unit === 'speed') { v = o.V(v); u = o.vU; }
        const text = G.isNum(v) ? G.fmt(v, ['pressure', 'g', ''].includes(unit) && !['gear', 'rpm'].includes(key) ? 2 : 0) + (u ? ' ' + u : '') : '--';
        const age = meta.ageMs == null ? '--' : meta.ageMs < 1000 ? meta.ageMs + ' ms' : (meta.ageMs / 1000).toFixed(1) + ' s';
        const channel = logKey || key;
        const log = Array.isArray(o.channels) && o.channels.includes(channel) ? 'Selected' : Array.isArray(o.loggingChannels) && o.loggingChannels.includes(channel) ? 'Available' : '--';
        const values = [title, text, meta.source || '--', meta.status, age, log];
        const col = meta.status === 'VALID' ? t.text : meta.status === 'SIMULATED' ? t.accent : meta.status === 'INVALID' || meta.status === 'STALE' ? t.warn : t.dim;
        values.forEach((str, j) => fit(cv, str, columns[j], yy + h * 0.68, 19, j === 1 || j === 3 ? col : j === 0 ? t.text : t.dim, widths[j]));
    });
    cv.text((st.page + 1) + ' / ' + pages, x + w / 2, bottom - 26, 20, t.dim, { align: 'center' });
    if (st.page > 0) G.button(cv, t, x + 18, bottom - 54, 158, 32, 'Previous', () => { st.page--; return o.render(); }, { key: 'sensors.prev' });
    if (st.page + 1 < pages) G.button(cv, t, x + w - 176, bottom - 54, 158, 32, 'Next', () => { st.page++; return o.render(); }, { key: 'sensors.next' });
}
module.exports = { draw, rows };
