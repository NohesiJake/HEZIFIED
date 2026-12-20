'use strict';
const Units=require('./hz_units');
const Dme=require('./hz_dme_channels');
const Powertrain=require('./hz_powertrain');

/** The availability page is a read-only consumer of the runtime telemetry snapshot. */
const rows = [
    ['rpm', 'Engine RPM', 'rpm'], ['speed', 'Vehicle speed', 'speed'], ['gear', 'Reported gear', ''],
    ['throttle', 'Pedal / throttle', '%'], ['torque', 'Engine torque', 'Nm'], ['powerCalc', 'Calculated power', 'kW', 'power'],
    ['powerPct', 'Sport-display power', '%'], ['boost', 'Boost', 'pressure'], ['boostTarget', 'Target pressure (gauge)', 'pressure'],
    ['boostActual', 'Actual pressure (gauge)', 'pressure'], ['lambda', 'Lambda', ''], ['lpfp', 'LPFP', 'pressure'],
    ['hpfp', 'HPFP Actual', 'pressure'], ['ethanol', 'Ethanol Content', '%'], ['timing', 'Ignition Timing', '°'],
    ['loadTarget', 'Air charge requested', '%'], ['loadActual', 'Air charge actual', '%'], ['oil', 'Engine oil temperature', 'temp'],
    ['coolant', 'Coolant temperature', 'temp'], ['iat', 'Intake Air Temp (IAT)', 'temp'], ['gearbox', 'Transmission Temperature', 'temp'],
    ['egs', 'Transmission oil (EGS)', 'temp'], ['ambient', 'Outside temperature', 'temp'],
    ['gLat', 'Lateral acceleration', 'g', 'g'], ['gLong', 'Longitudinal acceleration', 'g', 'g'], ['splitRear', 'Torque split rear', '%'],
    ['pFL', 'Tyre pressure · FL', 'pressure'], ['pFR', 'Tyre pressure · FR', 'pressure'], ['pRL', 'Tyre pressure · RL', 'pressure'], ['pRR', 'Tyre pressure · RR', 'pressure'],
    ['tFL', 'Tyre temperature · FL', 'temp'], ['tFR', 'Tyre temperature · FR', 'temp'], ['tRL', 'Tyre temperature · RL', 'temp'], ['tRR', 'Tyre temperature · RR', 'temp'],
    ['ptFL', 'Tyre target · FL', 'pressure'], ['ptFR', 'Tyre target · FR', 'pressure'], ['ptRL', 'Tyre target · RL', 'pressure'], ['ptRR', 'Tyre target · RR', 'pressure'],
    ['oilPressure', 'Oil pressure', 'pressure'], ['batteryVoltage', 'Battery voltage', 'V'], ['portDuty', 'Port injection duty', '%'], ['cylinderCorrections', 'Cylinder timing corrections', '°'],
    ['maf','Mass air flow','flow'], ['mapAbs','Manifold absolute','pressure'],
    ['stft1','Short trim · bank 1','trim'], ['ltft1','Long trim · bank 1','trim'],
    ['stft2','Short trim · bank 2','trim'], ['ltft2','Long trim · bank 2','trim'],
    ['lambdaCmd','Target',''], ['boostDelta','Boost deviation','pressure'],
    ['atmosphere','Atmospheric absolute','pressure'],
    ['knock','Knock status',''], ['knockRetard','Mean knock retard','°'],
];
const PAGE_ROWS = 8;
const { TTL } = require('./qm_freshness');
const states = ['VALID','ESTIMATED','STALE','INVALID','UNAVAILABLE','UNSUPPORTED'];
// Rendering is a second boundary. A stale value alongside a new status must
// never reappear, even if a delayed callback supplied a partial snapshot.
function reading(data, key) {
    const meta = data && data.freshness && data.freshness[key] || {};
    const value = data && data[key];
    let status = states.includes(meta.status) ? meta.status : 'UNAVAILABLE';
    const age = Number.isFinite(meta.ageMs) && meta.ageMs >= 0 ? meta.ageMs : null;
    if (status === 'VALID' || status === 'ESTIMATED') {
        if (value == null) status = 'UNAVAILABLE';
        else if (!Number.isFinite(value) || (key === 'rpm' && value < 0) ||
            (meta.ageMs != null && age === null)) status = 'INVALID';
        else if (age !== null && TTL[key] && age >= TTL[key]) status = 'STALE';
    }
    if(Dme.fields.includes(key) && (status==='VALID'||status==='ESTIMATED') &&
        (status==='ESTIMATED'||age===null||!Dme.valid(key,value)))status='INVALID';
    const valid = status === 'VALID' || status === 'ESTIMATED';
    return { status, valid, value: valid ? value : null, ageMs: age,
        source: typeof meta.source === 'string' ? meta.source : null };
}
const Secondary = require('./qm_secondary');
const { C, fit } = Secondary;
function draw(cv, t, G, data, st, layout, o) {
    const W = layout ? layout.W : 1600, bottom = layout ? layout.bottom : G.BOTTOM;
    const x = 28, y = G.TOP + 14, w = W - 56, pages = Math.ceil(rows.length / PAGE_ROWS);
    st.page = Math.max(0, Math.min(pages - 1, st.page || 0));
    // Offer the existing card only on the passive pressure rows. Neither
    // pagination nor the set of diagnostic fields changes when it opens.
    const origin=st.page;
    const card=visibleKeys(origin).includes('pFL') && typeof o.drawTyres==='function';
    if(!card)st.tyres=false;
    const showing=!!st.tyres;
    function toggle(){
        if ((o.current && !o.current()) || st.page!==origin || !!st.tyres!==showing) return;
        st.tyres=!showing;
        return o.render();
    }
    if(showing){
        const wheels={};
        for(const k of ['FL','FR','RL','RR'])for(const key of ['p'+k,'pt'+k,'t'+k])
            wheels[key]=reading(data,key).value;
        o.drawTyres(cv,t,x,y,w,bottom-y-70,wheels);
        Secondary.button(cv,G,t,x+18,bottom-59,220,39,'Back to sensors',toggle,{key:'sensors.back'});
        return;
    }
    Secondary.panel(cv, x, y, w, bottom - y - 12);
    const actual=reading(data,'lambda');
    const title=visibleKeys(st.page).includes('lambdaCmd')?'Actual '+Units.name()+'   '+(Units.ratio(actual.value,data)):'Sensor availability';
    Secondary.heading(cv, title, x + 20, y + 36, w * .55);
    const allStates = rows.map(([key]) => reading(data, key)), valid = allStates.filter(s => s.valid).length;
    Secondary.fit(cv, valid + ' valid · ' + (rows.length - valid) + ' unavailable or expired', x + w - 20, y + 36, 20, C.muted, w * .47, { align: 'right' });
    const start = st.page * PAGE_ROWS, top = y + 84, h = (bottom - top - 70) / PAGE_ROWS;
    const columns = [0, 0.24, 0.40, 0.64, 0.78, 0.89].map((fraction) => x + 20 + fraction * (w - 40));
    const labels = ['SENSOR', 'VALUE', 'SOURCE', 'STATUS', 'AGE', 'LOG'];
    const widths = columns.map((v, i) => (i + 1 === columns.length ? x + w - 16 : columns[i + 1]) - v - 10);
    labels.forEach((label, i) => fit(cv, label, columns[i], top - 12, 18, t.dim, widths[i], { font: 'bold' }));
    rows.slice(start, start + PAGE_ROWS).forEach(([key, title, unit, logKey], i) => {
        const meta = allStates[start + i];
        const value = meta.value, yy = top + i * h;
        if (i % 2 === 0) cv.roundRect(x + 12, yy + 1, w - 24, h - 2, 4, C.raised);
        const mixture=key==='lambda'||key==='lambdaCmd';
        let v = mixture?Units.mix(value):value, u = unit;
        if(unit==='flow'){v=Units.convert(value,'flowUnit');u=Units.unit('flowUnit');}
        if(unit==='trim')u='%';
        if (unit === 'pressure') { v = o.P(v); u = o.pU; }
        else if (unit === 'temp') { v = o.T(v); u = o.tU; }
        else if (unit === 'Nm' && o.TQ) { v = o.TQ(v); u = o.tqU; }
        else if (unit === 'kW' && o.PW) { v = o.PW(v); u = o.pwU; }
        else if (unit === 'speed') { v = o.V(v); u = o.vU; }
        const text = key==='knock'?Dme.flagText(value):key==='knockRetard'&&meta.valid?value.toFixed(1)+'°':meta.valid && G.isNum(v) ? G.fmt(v, unit==='flow'?2:unit==='trim'?1:unit==='pressure'?(o.pU==='psi'?(key==='hpfp'?0:1):2):key==='ethanol'||key==='timing'?1:['g', ''].includes(unit) && !['gear', 'rpm'].includes(key) ? 2 : 0) + (u ? ' ' + u : '') : '--';
        const age = meta.ageMs == null ? '--' : meta.ageMs < 1000 ? meta.ageMs + ' ms' : (meta.ageMs / 1000).toFixed(1) + ' s';
        const channel = logKey || Powertrain.diagnosticId(key,meta.source);
        const log = Array.isArray(o.channels) && o.channels.includes(channel) ? 'Selected' : Array.isArray(o.loggingChannels) && o.loggingChannels.includes(channel) ? 'Not selected' : '--';
        const name=channel==='pedal'?(meta.source==='Engine pedal'?'Absolute pedal':'Accelerator pedal'):
            channel==='platePct'?'Throttle plate':channel==='chargeAir'?'Charge air temperature':title;
        const status=meta.source==='Qualification disabled'?'UNQUALIFIED':meta.source==='No reader'?'NO READER':
            key==='ethanol' && meta.status==='UNSUPPORTED' && meta.source==='DME / OBD candidates'?'REFUSED':meta.status;
        const values = [key==='lambda'?(Units.name()==='AFR'?'Lambda (AFR)':'Lambda'):key==='lambdaCmd'?'Commanded '+Units.name():name, mixture?Units.ratio(value,key==='lambda'?data:null):text, meta.source || '--', status, age, log];
        const col = meta.status === 'VALID' ? C.green : meta.status === 'ESTIMATED' ? C.sky : meta.status === 'INVALID' || meta.status === 'STALE' ? C.amber : C.muted;
        values.forEach((str, j) => {
            if (j === 3) { Secondary.badge(cv, str, columns[j], yy + (h - 24) / 2, widths[j] - 5, col); return; }
            fit(cv, str, columns[j], yy + h * .7, j === 1 ? 23 : 19, j === 1 ? (G.isNum(v) ? t.text : C.muted) : j === 0 ? t.text : C.muted, widths[j], j === 1 ? { font: 'bold' } : {});
        });
    });
    cv.text((st.page + 1) + ' / ' + pages, x + w / 2, bottom - 33, 20, C.muted, { align: 'center' });
    if(visibleKeys(origin).some(k=>Dme.fields.includes(k) && reading(data,k).status==='UNSUPPORTED'))
        fit(cv,'DME checks off. See Signal Health and Help.',x+204,bottom-33,17,C.muted,w*.5-260);
    if(card)Secondary.button(cv,G,t,x+202,bottom-59,198,39,'Tyre card',toggle,{key:'sensors.tyres'});
    function turn(delta) {
        if ((o.current && !o.current()) || st.page !== origin || st.tyres) return;
        st.page = origin + delta;
        return o.render();
    }
    if (st.page > 0) Secondary.button(cv, G, t, x + 18, bottom - 59, 158, 39, 'Previous', () => turn(-1), { key: 'sensors.prev' });
    if (st.page + 1 < pages) Secondary.button(cv, G, t, x + w - 176, bottom - 59, 158, 39, 'Next', () => turn(1), { key: 'sensors.next' });
}
const visibleKeys = page => rows.slice(page * PAGE_ROWS, (page + 1) * PAGE_ROWS).map(row => row[0]);
module.exports = { draw, rows, visibleKeys };
