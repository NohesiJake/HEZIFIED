'use strict';
const Units=require('./hz_units');

/**
 * qm_logger.js - the Queensland Motorsport Datalogger page (after the design's Datalogger screen) and its recorder.
 *
 * Recording: 10 rows a second of the channels picked on the page, to <dataDir>/logs/<YYYYMMDD-HHMMSS>.csv (time,
 * then one column per channel, then a "mark" column for MARK EVENT). Started and stopped on the page, or by itself
 * (setting logAuto) above logAutoRpm at full throttle, stopped 5 s after either drops. The newest KEEP logs are kept.
 *
 * Export to USB: the car mounts sticks read-only and an app can't remount them, so this needs the mdev-usb tool
 * (MIT, mfreitas84/id8_motorsportDash, a Store tool): it reports the stick in /dev/shm/mdev-usb/status and makes it
 * writable for a few seconds while /dev/shm/mdev-usb/request holds a fresh time. The logs go to <stick>/HEZIFIED_logs/.
 *
 *   const L = new Logger({ dir, settings, log });  L.feed(row, now); L.start(); L.stop(); L.mark(); L.exportUsb()
 *   drawLogger(cv, t, L, G, lay)   lay = { W, bottom, offX } as qm_exhaust
 */
const fs = require('fs');
const path = require('path');
const Quality = require('./qm_coverage');
const Policy = require('./hz_channel_policy');
const Powertrain = require('./hz_powertrain');

const GOLD = '#f5b814', CREAM = '#f4f0e6', RED = '#e5172f', DIM = '#9ea2a9', BLUE = '#5aa9ff', ORANGE = '#ff7a1a';
const ROW_MS = 100, KEEP = 30, AUTO_STOP_MS = 5000, GRAPH_S = 30;
const USB = '/dev/shm/mdev-usb';

/** key, name on the page, CSV column, decimals */
const CHANNELS = [
    ['rpm', 'RPM', 'rpm', 0], ['boost', 'BOOST', 'boost_bar', 3], ['lambda', 'LAMBDA', 'lambda', 3],
    ['iat', 'IAT', 'iat_c', 1], ['oil', 'OIL TEMP', 'oil_c', 1], ['coolant', 'COOLANT', 'coolant_c', 1],
    ['throttle', 'THROTTLE', 'throttle_pct', 1], ['timing', 'TIMING', 'timing_deg', 1], ['speed', 'SPEED', 'speed_kmh', 1],
    ['gear', 'GEAR', 'gear', 0], ['g', 'G-FORCE', 'g_lat,g_long', 2], ['hpfp', 'FUEL PRESS', 'hpfp_bar', 1],
    // more, for a log of your own (the page's second page of channels, or Settings, Datalogger)
    ['lpfp', 'LOW FUEL PRESS', 'lpfp_bar', 2], ['gearbox', 'GEARBOX TEMP', 'gearbox_c', 1], ['torque', 'TORQUE', 'torque_nm', 0],
    ['power', 'POWER', 'power_kw', 0], ['brake', 'BRAKE', 'brake_on', 0], ['ambient', 'OUTSIDE TEMP', 'ambient_c', 1],
    ['tyreP', 'TYRE PRESSURES', 'tyre_fl,tyre_fr,tyre_rl,tyre_rr', 2], ['tyreT', 'TYRE TEMPS', 'tyre_t_fl,tyre_t_fr,tyre_t_rl,tyre_t_rr', 0],
];
const PRESETS = {
    pull: ['rpm', 'lambda', 'iat', 'timing', 'gear'],
    track: ['rpm', 'lambda', 'oil', 'coolant', 'speed', 'gear'],
    temp: ['rpm', 'oil', 'coolant', 'iat', 'speed'],
};
// Optional, appended after the original logger channel contract. None of the
// original presets enable it automatically.
CHANNELS.push(['ethanol', 'ENGINE ETHANOL', 'ethanol_pct', 1]);
// The original column contract remains readable for saved profiles. A live
// session admits only observed equivalents. Historical definitions stay intact.
const definitions = new Map(CHANNELS.map(c=>[c[0],c]));
for (const r of Powertrain.rows) definitions.set(r.id,[r.id,r.label.toUpperCase(),r.column,r.digits]);
const observedPresets = {
    pull:['rpm','pedal','boostActual','boostTarget','iat','gear'],
    track:['rpm','speed','gear','oil','coolant','pedal'],
    temp:['rpm','oil','coolant','iat','chargeAir','egs','ambient']
};
const pad = (n) => (n < 10 ? '0' : '') + n;
const stamp = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());

// Keep both existing CSV header shapes. With quality enabled, identify the
// pinned pedal in sample_quality. For original-column logs, keep the same
// identity beside the CSV and copy it with the selected USB export.
const pedalNames={
    'Accelerator pedal':'VEHICLE_NORMALIZED',
    'Engine pedal':'ENGINE_ABSOLUTE'
};
const pedalFile=file=>file+'.pedal.txt';
const pedalNote=source=>'pedal_pct='+pedalNames[source]+'\n';
function readPedalNote(file) {
    const name=pedalFile(file);
    let st;
    try { st=fs.lstatSync(name); } catch(e) { if(e.code==='ENOENT')return null; throw e; }
    if(!st.isFile() || st.nlink!==1 || st.size>64)throw Error('Invalid pedal identity');
    const note=fs.readFileSync(name,'utf8');
    if(!Object.keys(pedalNames).some(k=>pedalNote(k)===note))throw Error('Invalid pedal identity');
    return note;
}
// Equal length alone cannot prove that a previous export is this recording.
// Compare in bounded asynchronous chunks so large logs do not block drawing.
async function sameLog(src,dst,size,available) {
    const read=(fd,buf,n,pos)=>new Promise((resolve,reject)=>
        fs.read(fd,buf,0,n,pos,(e,count)=>e?reject(e):resolve(count)));
    const a=Buffer.alloc(65536),b=Buffer.alloc(a.length);
    const flags=fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0);
    const first=fs.openSync(src,flags);
    try{
        const second=fs.openSync(dst,flags);
        try{
            for(let pos=0;pos<size;pos+=a.length){
                if(!available())throw Error('Export paused');
                const n=Math.min(a.length,size-pos);
                if(await read(first,a,n,pos)!==n || await read(second,b,n,pos)!==n)throw Error('Incomplete read');
                if(!a.slice(0,n).equals(b.slice(0,n)))return false;
            }
            return true;
        }finally{fs.closeSync(second);}
    }finally{fs.closeSync(first);}
}
function removeLog(file){
    try { fs.unlinkSync(file); } catch(e) { return; }
    try { if(readPedalNote(file))fs.unlinkSync(pedalFile(file)); } catch(e) {}
}

class Logger {
    constructor(o) {
        this.catalog=o.powertrain;
        this.presets=this.catalog?observedPresets:PRESETS;
        this.usbDisabled = !!o.usbDisabled; this.active = o.active || (()=>true); this.dir = path.join(o.dir, 'logs'); this.settings = o.settings; this.log = o.log;
        this.usbRoot = o.usbRoot || USB; // Production uses the original mdev-usb socket directory; fixture tests use a temporary directory.
        this.rec = null; this.hist = []; this.lastRow = 0; this.autoOn = false; this.overAt = 0; this.markNext = false;
        this.usb = { busy: false, note: '' }; this.files = null;
        try { fs.mkdirSync(this.dir); } catch (e) { /* there */ }
    }
    saved() {
        const s = this.settings.get('logChannels');
        return typeof s==='string' && s ? s.split(',').filter(Boolean) : this.presets.pull.slice();
    }
    channels() {
        if(this.rec)return this.rec.ch.slice();
        const on=this.saved();
        return this.allChannels().filter(c=>on.includes(c[0])).map(c=>c[0]);
    }
    toggle(k) {
        if (this.rec) return;      // not while recording: the file's columns are fixed
        const on = this.saved();
        if(!this.allChannels().some(c=>c[0]===k))return;
        // An explicit deselection also clears duplicate historical entries.
        const next=on.includes(k)?on.filter(id=>id!==k):on.concat(k);
        this.settings.set('logChannels',next.join(',') || ',');
    }
    allChannels() {
        if(!this.catalog)return CHANNELS.filter(c=>Policy.includes(c[0]));
        return this.catalog.list().filter(r=>Policy.includes(r.id)).map(r=>definitions.get(r.id));
    }
    pending() {
        const offered=new Set(this.allChannels().map(c=>c[0]));
        return this.saved().filter(k=>!offered.has(k));
    }
    // The CSV contract has a tighter maximum age than some gauges.
    measured(k,d) {
        if(!this.catalog.allows(k))return null;
        const key=Powertrain.byId.get(k).key;
        const v=Powertrain.value(k,d);
        if(Quality.readingStatus(key,v,d.freshness)!=='fresh')return null;
        // Qualify the first fresh sample independently for each frozen
        // column. Absolute pedal D and normalized vehicle input differ.
        if(this.rec && this.rec.ch.includes(k) && (k==='pedal'||k==='boostActual'||k==='boostTarget')){
            const meta=d.freshness[key];
            const provider=k==='pedal'?meta.source:meta.pressure.provider;
            if(k==='pedal' && this.rec.pedalBlocked)return null;
            if(!this.rec.providers[k]){
                if(k==='pedal' && !this.rec.quality){
                    try{fs.writeFileSync(pedalFile(this.rec.file),pedalNote(provider),{flag:'wx'});}
                    catch(e){
                        this.rec.pedalBlocked=true;
                        this.usb.note='Pedal source could not be saved. Pedal left blank.';
                        return null;
                    }
                }
                this.rec.providers[k]=provider;
            }
            if(this.rec.providers[k]!==provider)return null;
        }
        return v;
    }
    /** My logs: three saved channel sets of the user's own (setting logMine1..3, empty = none yet) */
    mine(i) { const v = this.settings.get('logMine' + i); return typeof v === 'string' && v ? v.split(',') : null; }
    saveMine() {
        let i = [1, 2, 3].find((n) => !this.mine(n));
        if (!i) { i = ((Number(this.settings.get('logMineNext')) || 0) % 3) + 1; }     // all three taken: the oldest
        this.settings.set('logMine' + i, this.saved().join(',') || ',');
        this.settings.set('logMineNext', i);
        return i;
    }
    loadMine(i) { const m = this.mine(i); if (m && !this.rec) this.settings.set('logChannels', m.join(',')); }
    mine_on(i) { const m = this.mine(i), a = this.saved(); return !!m && m.length === a.length && m.every((k) => a.indexOf(k) >= 0); }
    preset(name) { if (!this.rec && this.presets[name]) this.settings.set('logChannels', this.presets[name].join(',')); }
    preset_on(name) { const a = this.saved(), b = this.presets[name]; return a.length === b.length && b.every((k) => a.indexOf(k) >= 0); }

    available() {
        try { return this.active() === true; } catch (ignore) { return false; }
    }
    start(auto) {
        if (!this.available()) return;
        if (this.rec) return;
        const ch = this.channels(), at = new Date(), quality = this.settings.get('logQuality') === 'on';
        let file = path.join(this.dir, stamp(at) + '.csv'), fd;
        if(!ch.length){this.usb.note='Select an available channel';return;}
        const cols = ['t_iso', 't_ms'].concat(ch.map((k) => definitions.get(k)[2]), ['mark'], quality ? ['sample_quality','ethanol_source'] : []);
        try {
            for (let suffix = 0; suffix < 100; suffix++) {
                // An orphan identity must not attach to a new recording.
                if(fs.existsSync(pedalFile(file))){
                    file=path.join(this.dir,stamp(at)+'-'+(suffix+1)+'.csv');
                    continue;
                }
                try { fd = fs.openSync(file, 'wx'); break; }
                catch (e) {
                    if (e.code !== 'EEXIST') throw e;
                    file = path.join(this.dir, stamp(at) + '-' + (suffix+1) + '.csv');
                }
            }
            if (fd == null) throw new Error('Recording name unavailable');
            fs.writeSync(fd, cols.join(',') + '\n');
            this.markNext = false;
            this.rec = { fd, file, ch, quality, providers:{}, t0: Date.now(), rows: 0, buf: [], auto: !!auto, marks: 0 };
            this.log.info('logger: recording ' + path.basename(file) + (auto ? ' (auto)' : ''));
        } catch (e) { if (fd != null) { try { fs.closeSync(fd); } catch (_) {} } this.log.warn('logger: recording unavailable'); this.usb.note = 'Recording unavailable. Check storage.'; }
    }
    stop() {
        const r = this.rec;
        if (!r) return;
        this.rec = null;
        try { if (r.buf.length) fs.writeSync(r.fd, r.buf.join('')); } catch (e) { this.log.warn('logger: ' + e.message); this.usb.note='Recording write failed'; }
        finally { try { fs.closeSync(r.fd); } catch (e) { this.log.warn('logger: ' + e.message); } }
        if (r.rows < 10) removeLog(r.file);     // a tap by mistake: no file
        this.log.info('logger: stopped, ' + r.rows + ' rows');
        this.files = null; this.prune();
    }
    mark() { if (this.rec) { this.markNext = true; this.rec.marks++; } }
    elapsed() { return this.rec ? Date.now() - this.rec.t0 : 0; }

    /** d = the app's values now (data()), gear = gearText(d); called every frame or so. */
    feed(d, gear, now) {
        const value = (k) => Quality.loggerValue(k, d[k], d.freshness);
        // auto record: above the rpm at (nearly) full throttle; stops a while after either drops
        if (this.settings.get('logAuto') === true || (this.rec && this.rec.auto)) {
            const lim = Number(this.settings.get('logAutoRpm')) || 4000;
            const rpm = value('rpm'), throttle = Quality.driverPedal(d);
            // Only keep an existing file open for a brief timing gap. Never
            // reuse the last pedal value, extend its freshness or renew a trigger.
            const meta = d.freshness && d.freshness.throttle;
            const rec = this.rec;
            if (rec && rec.auto) {
                const expired = now < rec.lastPedalAt || now - rec.lastPedalAt >= 2000;
                const ageGap = meta && meta.status === 'VALID' &&
                    Number.isFinite(meta.ageMs) && meta.ageMs > Quality.FAST_SAMPLE_MS && meta.ageMs < 2000 &&
                    Quality.validValue('throttle', d.throttle);
                if (this.settings.get('logAuto') !== true || !meta || rec.autoSource !== meta.source ||
                    !Number.isFinite(rec.lastPedalAt) || expired ||
                    (throttle === null && !ageGap)) {
                    this.stop();
                    return;
                }
                if (throttle !== null) rec.lastPedalAt = now - meta.ageMs;
            }
            const over = typeof rpm === 'number' && rpm >= lim && typeof throttle === 'number' && throttle >= 90;
            if (over) {
                this.overAt = now;
                if (!this.rec) {
                    this.start(true);
                    if (this.rec) {
                        this.rec.autoSource = meta.source;
                        this.rec.lastPedalAt = now - meta.ageMs;
                    }
                }
            }
            else if (this.rec && this.rec.auto && now - this.overAt > AUTO_STOP_MS) this.stop();
        }
        if(now<this.lastRow){this.hist=[];this.lastRow=0;if(this.rec){this.stop();this.usb.note='Clock changed · recording stopped';return;}}
        if (now - this.lastRow < ROW_MS) return;
        this.lastRow = now;
        if(this.catalog){
            const pedal=this.measured('pedal',d);
            if(pedal!==null){
                const source=d.freshness.throttle.source;
                // Never join two different percentages in the live trace,
                // even while idle or when the pedal column is not selected.
                if(this.graphPedal && source!==this.graphPedal){
                    for(const row of this.hist)row[3]=null;
                }
                this.graphPedal=source;
            }
            this.hist.push([now,this.measured('rpm',d),this.measured('boostActual',d),pedal]);
        }else this.hist.push([now,value('rpm'),Powertrain.value('boostActual',d),value('lambda')]);
        while (this.hist.length>310) this.hist.shift();
        while (this.hist.length && this.hist[0][0] < now - GRAPH_S * 1000) this.hist.shift();
        const r = this.rec;
        if (!r) return;
        const num = (v, dec) => (typeof v === 'number' && isFinite(v) ? v.toFixed(dec) : '');
        const vals = r.ch.map((k) => {
            const c = definitions.get(k);
            if(this.catalog && Powertrain.byId.has(k))return num(this.measured(k,d),c[3]);
            if (k === 'gear') return Number.isInteger(value(k)) ? String(value(k)) : '';
            if (k === 'ethanol') {
                // Only an actual engine-reported reading. Calculated blends,
                // entered values and simulated readings do not fill this column.
                const entry = d.freshness && d.freshness.ethanol;
                const actual = entry && entry.status === 'VALID' && /^Engine-reported \((DME|OBD)\)$/i.test(entry.source || '');
                return actual && Quality.readingStatus(k, d[k], d.freshness) === 'fresh' ? num(value(k), c[3]) : '';
            }
            return num(value(k), c[3]);
        });
        let meta = '';
        if (r.quality) {
            const f = d.freshness || {};
            const states = r.ch.map(k => {
                if(this.catalog && Powertrain.byId.has(k)){
                    const key=Powertrain.byId.get(k).key, entry=f[key];
                    const state=this.measured(k,d)!==null?'VALID':
                        Quality.readingStatus(key,d[key],f)==='stale'?'STALE':
                        entry && ['STALE','INVALID','UNSUPPORTED'].includes(entry.status)?entry.status:'UNAVAILABLE';
                    const tag=k==='pedal' && state==='VALID' ? '|pedalSource='+pedalNames[r.providers[k]] : '';
                    return k+'='+state+tag;
                }
                const item=f[k]||{}, state=Quality.readingStatus(k,d[k],f);
                return k+'='+(state==='stale'?'STALE':state==='invalid'?'INVALID':item.status||'UNVERIFIED');
            });
            const match = r.ch.includes('ethanol') && /^Engine-reported \((DME|OBD)\)$/.exec((f.ethanol||{}).source||'');
            meta = ',' + states.join('|') + ',' + (match ? match[1] : '');
        }
        r.buf.push(new Date(now).toISOString() + ',' + (now - r.t0) + ',' + vals.join(',') + ',' + (this.markNext ? 'M' + r.marks : '') + meta + '\n');
        this.markNext = false; r.rows++;
        if (r.buf.length >= 20) { try { fs.writeSync(r.fd, r.buf.join('')); } catch (e) { this.log.warn('logger: ' + e.message); this.stop(); return; } r.buf = []; }
    }

    list() {
        if (this.files && Date.now() - this.files.t < 5000) return this.files.list;
        let list = [];
        try {
            list = fs.readdirSync(this.dir).filter((f) => /\.csv$/.test(f)).sort().reverse().map((f) => {
                const st = fs.statSync(path.join(this.dir, f));
                return { name: f, size: st.size, at: st.mtime };
            });
        } catch (e) {}
        this.files = { t: Date.now(), list };
        return list;
    }
    prune() { this.list().slice(KEEP).forEach(f=>removeLog(path.join(this.dir,f.name))); this.files = null; }

    usbStatus() { if (this.usbDisabled) return null; try { return JSON.parse(fs.readFileSync(path.join(this.usbRoot, 'status'), 'utf8')); } catch (e) { return null; } }
    /** Copy every finished log to <stick>/HEZIFIED_logs/ (never replace an existing pair), the stick writable only meanwhile. */
    async exportUsb() {
        if (!this.available()) { this.usb.note = 'Export paused'; return; }
        if (this.usbDisabled) { this.usb.note = 'USB unavailable'; return; }
        if (this.usb.busy) return;
        const st0 = this.usbStatus();
        if (!st0) { this.usb.note = 'Needs the mdev-usb tool from the MGU Store'; return; }
        if (!st0.mount) { this.usb.note = 'Plug in a USB stick (FAT32 / exFAT)'; return; }
        this.usb = { busy: true, note: 'Getting the stick ready...' };
        const ask = () => { if (!this.available()) return; try { fs.writeFileSync(path.join(this.usbRoot, 'request'), String(Math.floor(Date.now() / 1000))); } catch (e) {} };
        const keep = setInterval(ask, 1000); ask();
        try {
            let st = st0;
            for (let i = 0; i < 12 && !(st && st.rw); i++) { await new Promise((r) => setTimeout(r, 1000)); if (!this.available()) throw new Error('Export paused'); st = this.usbStatus(); }
            if (!this.available()) throw new Error('Export paused');
            if (!st || !st.rw) throw new Error('the stick stayed read-only');
            const out = path.join(st.mount, 'HEZIFIED_logs');
            try { fs.mkdirSync(out); } catch (e) {}
            if(!fs.lstatSync(out).isDirectory() || st.mount!==st0.mount)throw Error('Invalid destination');
            let n=0,conflicts=0,already=0;
            for (const f of this.list()) {
                if (!this.available()) throw new Error('Export paused');
                if (this.rec && f.name===path.basename(this.rec.file)) continue;
                const current=this.usbStatus();
                if(!current || !current.rw || current.mount!==st.mount)throw Error('USB changed');
                const src=path.join(this.dir,f.name),dst=path.join(out,f.name);
                const info=fs.lstatSync(src);
                if(!info.isFile() || info.nlink!==1){conflicts++;continue;}
                let prior,note,existing;
                try{note=readPedalNote(src);existing=readPedalNote(dst);}
                catch(e){if(e.message!=='Invalid pedal identity')throw e;conflicts++;continue;}
                try { prior=fs.lstatSync(dst); } catch(e) { if(e.code!=='ENOENT')throw e; }
                // Do not attach a new provider to an older same-name CSV.
                if(prior || existing){
                    if(prior && prior.isFile() && prior.nlink===1 && existing===note &&
                        prior.size===info.size && await sameLog(src,dst,info.size,()=>this.available()))already++;
                    else conflicts++;
                    continue;
                }
                let added=false;
                try {
                    if(note){fs.writeFileSync(pedalFile(dst),note,{flag:'wx'});added=true;}
                    // Keep large copies off the render thread.
                    await new Promise((res, rej) => fs.copyFile(path.join(this.dir, f.name), dst,
                        fs.constants.COPYFILE_EXCL,(e) => e ? rej(e) : res()));
                } catch(e) {
                    if(added)fs.unlinkSync(pedalFile(dst));
                    if(e.code==='EEXIST'){conflicts++;continue;}
                    throw e;
                }
                n++; this.usb.note = 'Copied ' + n + '...';
            }
            this.usb = { busy: false, note: n+' copied / '+already+' already saved / '+conflicts+' conflicts' };
        } catch (e) {
            this.usb = { busy: false, note: this.available() ? 'USB export failed. Check the stick.' : 'Export paused' };
        } finally { clearInterval(keep); }
    }
}

/* ---------------- the page ---------------- */
const UI = require('./qm_secondary_style'), U = UI.C;
let OFFX = 0;
const panel = UI.panel, label = UI.heading;
function button(cv, x, y, w, h, text, fill, tc, run, key, size, sel) {
    const s = h * 0.25;
    const active = sel || fill === GOLD, disabled = !run;
    UI.buttonFace(cv, x, y, w + s - 4, h, text, active ? U.blueDeep : fill === RED ? U.red : disabled ? U.inset : U.card,
        disabled ? U.quiet : U.text, size);
    if (run && typeof cv.target === 'function') cv.target(x + OFFX, y, w + s - 4, h, run, key, 6, 0, null, sel);
}
const fmtT = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return pad(m) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60).toFixed(1); };
const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
const CHANNEL_UNITS = {
    rpm: 'rpm', lambda: 'ratio', iat: '°C', oil: '°C', coolant: '°C',
    timing: '°', speed: 'km/h', gear: 'gear', hpfp: 'bar',
    lpfp: 'bar', torque: 'Nm', ambient: '°C',
    ethanol: '% · engine reported',
};

function drawLogger(cv, t, L, G, lay) {
    lay = lay || {};
    OFFX = lay.offX || 0;
    const W = lay.W || 1600, top = G.TOP + 18, bot = (lay.bottom || G.BOTTOM) - 8, now = Date.now();
    const on = L.channels(), rec = L.rec;
    const pending=L.pending?L.pending():[];
    const all=L.allChannels?L.allChannels():CHANNELS.filter(c=>Policy.includes(c[0]));
    const groups=Powertrain.categories(all.map(c=>c[0]));
    if(!groups.includes(L.group))L.group='All';
    const choices=all.filter(c=>L.group==='All'||Powertrain.group(c[0])===L.group);
    // Only convert the readout and labels. Graph samples, scales and CSV stay canonical.
    const units = lay.units || {}, pressure = units.pU || 'bar';
    const display = { bar: pressure, '°C': units.tU, 'km/h': units.vU, Nm: units.tqU };

    /* ---- left: channels ---- */
    const lx = 24, lw = Math.min(660, Math.round(W * 0.39));
    panel(cv, lx, top, lw, bot - top);
    if(L.catalog)button(cv,lx+14,top+9,184,38,L.group+'  >',U.inset,GOLD,()=>{
        L.group=groups[(groups.indexOf(L.group)+1)%groups.length];L.chPage=0;
    },'log.group',14);
    else label(cv, 'CHANNELS', lx + 20, top + 34);
    cv.text(on.length + '/' + all.length + (rec ? ' · LOCKED' : pending.length?' · '+pending.length+' held':' selected'), lx + (L.catalog?208:155), top + 34, L.catalog?13:16, rec ? U.red : U.dim, UI.FONT.label);
    // presets, then the user's own: MY 1-3 (a saved set) and SAVE (the channels now, into the next free one)
    const pb = [['PULL', 'pull'], ['TRACK', 'track'], ['TEMPS', 'temp']], bw0 = (lw - 48 - 6 * 8) / 7;
    pb.forEach((p, i) => {
        const sel = L.preset_on(p[1]);
        button(cv, lx + 24 + i * (bw0 + 8), top + 54, bw0 - 8, 40, p[0], sel ? GOLD : '#1e2126', sel ? '#111111' : CREAM, rec ? null : () => L.preset(p[1]), 'log.p.' + p[1], 14, sel);
    });
    [1, 2, 3].forEach((n, i) => {
        const has = !!L.mine(n), sel = L.mine_on(n), x = lx + 24 + (i + 3) * (bw0 + 8);
        button(cv, x, top + 54, bw0 - 8, 40, 'MY ' + n, sel ? GOLD : has ? '#2a2d33' : '#17191c', sel ? '#111111' : has ? CREAM : '#4a4e55', has && !rec ? () => L.loadMine(n) : null, 'log.m.' + n, 14, sel);
    });
    button(cv, lx + 24 + 6 * (bw0 + 8), top + 54, bw0 - 8, 40, '+ SAVE', '#1e2126', GOLD, rec ? null : () => { L.usb.note = 'Saved as MY ' + L.saveMine(); }, 'log.save', 14);
    // the channels, 12 at a time
    const per = 12, pages = Math.max(1,Math.ceil(choices.length / per));
    L.chPage = Math.max(0, Math.min(pages - 1, L.chPage || 0));
    const gx = lx + 24, gy = top + 110, cw = (lw - 48 - 16) / 3, chh = Math.min(50, (bot - 70 - gy - 24) / 4);
    if (pages > 1) {
        const px0 = lx + lw - 24 - 110;
        cv.text('MORE ' + (L.chPage + 1) + '/' + pages, px0 - 8, top + 34, 15, GOLD, { align: 'right', font: 'bold', spacing: 0.15 });
        [[-1, px0], [1, px0 + 56]].forEach((a) => {
            const ok = a[0] < 0 ? L.chPage > 0 : L.chPage < pages - 1;
            cv.roundRect(a[1], top + 14, 52, 30, 6, ok ? U.card : U.inset);
            const cx = a[1] + 26, cy = top + 29, c = ok ? CREAM : '#4a4e55';
            cv.polyline(a[0] < 0 ? [[cx + 4, cy - 8], [cx - 4, cy], [cx + 4, cy + 8]] : [[cx - 4, cy - 8], [cx + 4, cy], [cx - 4, cy + 8]], 3, c);
            if (ok && typeof cv.target === 'function') cv.target(a[1] + OFFX, top + 14, 52, 30, () => { L.chPage += a[0]; }, 'log.pg' + a[0], 6);
        });
    }
    choices.slice(L.chPage * per, L.chPage * per + per).forEach((c, i) => {
        const x = gx + (i % 3) * (cw + 8), y = gy + Math.floor(i / 3) * (chh + 8), sel = on.indexOf(c[0]) >= 0;
        cv.roundRect(x, y, cw, chh, 6, sel ? U.blueDeep : U.border);
        cv.roundRect(x + 1, y + 1, cw - 2, chh - 2, 5, sel ? '#10355a' : U.inset);
        // the tick box
        cv.roundRect(x + 12, y + chh / 2 - 10, 20, 20, 4, sel ? U.blueDeep : U.border);
        if (sel) cv.polyline([[x + 16, y + chh / 2], [x + 21, y + chh / 2 + 5], [x + 29, y + chh / 2 - 6]], 3, U.text);
        const title = L.catalog && Powertrain.byId.has(c[0])?c[1]:
            c[0]==='lambda'?Units.name():c[0]==='hpfp'?'HPFP ACTUAL':c[0]==='lpfp'?'LPFP':c[1].replace('LOW FUEL PRESS', 'LP FUEL').replace('OUTSIDE TEMP', 'OUTSIDE');
        cv.text(UI.trim(cv, title, 15, cw - 50, UI.FONT.label), x + 42, y + Math.min(18, chh * 0.42), 15, sel ? U.text : U.dim, UI.FONT.label);
        const entry=L.catalog && Powertrain.byId.get(c[0]);
        const live=entry && Powertrain.display(entry,lay.sample,units);
        const caption=live?live.text+' '+live.unit:
            c[0]==='lambda'?(Units.name()==='AFR'?'14.7 scale':'ratio'):display[CHANNEL_UNITS[c[0]]] || CHANNEL_UNITS[c[0]];
        cv.text(UI.trim(cv, caption, 11, cw - 50), x + 42, y + Math.min(33, chh - 4), 11, U.dim);
        if (!rec && typeof cv.target === 'function') cv.target(x + OFFX, y, cw, chh, () => L.toggle(c[0]), 'log.c.' + c[0], 4);
    });
    const auto = L.settings.get('logAuto') === true;
    cv.roundRect(lx + 24, bot - 62, lw - 48, 44, 6, U.inset);
    cv.circle(lx + 46, bot - 40, 7, auto ? U.blue : U.quiet);
    const offer=!rec && L.catalog && !on.includes('lambda') && all.some(c=>c[0]==='lambda');
    const message=lay.sample && lay.sample.mixturePaused ? Units.name()+' paused while logging' :
        auto && Quality.driverPedal(lay.sample||{})===null ? 'Auto waiting for a fresh driver pedal' :
        auto && lay.sample.freshness.throttle.source==='Engine pedal' ? 'Auto needs 90% absolute pedal and RPM limit' :
        auto ? 'Auto-record above ' + G.fmt(Number(L.settings.get('logAutoRpm')) || 4000, 0) + ' rpm at 90% pedal' : 'Auto-record off';
    cv.text(UI.trim(cv,message,16,lw-(offer?260:98)), lx + 66, bot - 34, 16, U.dim);
    if(offer)button(cv,lx+lw-178,bot-59,150,38,'+ LAMBDA',U.card,GOLD,()=>{
        if(!L.rec && !L.saved().includes('lambda'))L.toggle('lambda');
    },'log.addLambda',14);

    /* ---- right: recording ---- */
    const rx = lx + lw + 24, rw = W - 24 - rx, savH = 132, ry2 = bot - savH, rh = ry2 - 16 - top;
    panel(cv, rx, top, rw, rh);
    const enabled = !L.available || L.available();
    label(cv, 'RECORDING', rx + 20, top + 30);
    if (rec) {
        const blink = Math.floor(now / 500) % 2 === 0;
        cv.circle(rx + rw - 218, top + 24, 7, blink ? U.red : '#7a1d18');
        cv.text((rec.rows||0)+' samples · '+(rec.marks||0)+' marks',rx+rw*.47,top+30,15,U.dim,{align:'center',font:'bold'});
        const elapsed = fmtT(L.elapsed()) + (rec.auto ? ' AUTO' : '');
        cv.text(elapsed, rx + rw - 22, top + 31, 21, U.red, { font: 'bold', align: 'right' });
    } else cv.text(enabled ? 'READY' : 'PAUSED', rx + rw - 22, top + 31, 16, U.dim, { font: 'bold', align: 'right' });
    // Current logged values also identify graph traces and units.
    const H = L.hist, last = H[H.length - 1], recent = last && now - last[0] <= 1000 && now >= last[0];
    const scales = [['RPM', 'rpm', 0, 8000, U.red, 0], ['BOOST ACTUAL', pressure, -1, 2.5, '#e6f3ff', units.pDec == null ? 2 : units.pDec], [Units.name(), '', 0.6, 1.4, '#46caff', 2]];
    if(L.catalog){
        scales[2]=[L.graphPedal==='Engine pedal'?'ABS PED':'PEDAL','%',0,100,'#46caff',1];
    }
    const mw = (rw - 60) / 3;
    scales.forEach((s, i) => {
        const raw = recent ? last[i + 1] : null;
        const shown = Number.isFinite(raw) && i === 1 && units.P ? units.P(raw) : raw;
        const value = i===2 && !L.catalog?Units.ratio(raw):Number.isFinite(shown) ? shown.toFixed(s[5]) : '--';
        UI.metric(cv, rx + 20 + (mw + 10) * i, top + 42, mw, 52, s[0], value, s[1], s[4]);
    });
    const px = rx + 26, py = top + 105, pw = rw - 52, ph = Math.max(38, rh - 188);
    cv.roundRect(px, py, pw, ph, 5, U.inset);
    for (let i = 1; i < 4; i++) cv.fillRect(px, py + ph * i / 4, pw, 1, U.border);
    for (let i = 0; i <= 3; i++) {
        const x = px + pw * i / 3;
        cv.fillRect(x, py, 1, ph, U.border);
        cv.text(i === 3 ? 'NOW' : (i * 10 - 30) + ' s', x, py + ph + 13, 11, U.dim, { align: i === 0 ? 'left' : i === 3 ? 'right' : 'center' });
    }
    const xs = (tm) => px + pw * G.clamp(1 - (now - tm) / (GRAPH_S * 1000), 0, 1);
    let any = false;
    scales.forEach((s, n) => {
        let pts = [], prior = null;
        H.forEach((h) => {
            const inWindow = now - h[0] <= GRAPH_S * 1000 && now >= h[0];
            if (!Number.isFinite(h[n + 1]) || !inWindow || (prior != null && h[0] - prior > 500)) {
                if (pts.length > 1) cv.polyline(pts, n === 0 ? 3 : 2, s[4]);
                pts = [];
            }
            if (inWindow && Number.isFinite(h[n + 1])) {
                any = true;
                pts.push([xs(h[0]), py + ph * (1 - G.clamp((h[n + 1] - s[2]) / (s[3] - s[2]), 0, 1))]);
            }
            prior = h[0];
        });
        if (pts.length > 1) cv.polyline(pts, n === 0 ? 3 : 2, s[4]);
    });
    if (!any) cv.text('Waiting for data', px + pw / 2, py + ph / 2 + 6, 18, U.dim, { align: 'center' });
    // START / STOP, MARK EVENT
    const by = top + rh - 66, bw = (rw - 48 - 16 - 13) / 2;
    const action = rec ? () => { if (L.rec === rec) L.stop(); } : enabled ? () => L.start(false) : null;
    button(cv, rx + 24, by, bw, 52, rec ? 'STOP' : enabled ? 'START' : 'PAUSED', rec ? RED : enabled ? GOLD : U.inset, U.text, action, 'log.rec');
    button(cv, rx + 24 + bw + 16, by, bw, 52, 'MARK EVENT', U.card, U.text, rec ? () => { if (L.rec === rec) L.mark(); } : null, 'log.mark');

    /* ---- saved logs + export ---- */
    panel(cv, rx, ry2, rw, savH);
    label(cv, 'SAVED LOGS  ·  METRIC CSV', rx + 24, ry2 + 30);
    const files = L.list().filter((f) => !(rec && f.name === path.basename(rec.file))).slice(0, 2);
    const ew = 270;
    files.forEach((f, i) => {
        const y = ry2 + 46 + i * 40, d = f.at;
        cv.text(f.name.replace('.csv', '').replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)\d\d$/, '$3/$2/$1 $4:$5'), rx + 24, y + 20, 18, CREAM);
        cv.text(fmtSize(f.size), rx + rw - ew - 60, y + 20, 15, DIM, { align: 'right' });
        cv.fillRect(rx + 24, y + 32, rw - ew - 84, 1, U.border);
        void d;
    });
    if (!files.length) cv.text(enabled ? 'No logs yet · press START' : 'Recording paused · HEZIFIED inactive', rx + 24, ry2 + 72, 16, DIM);
    const ex = rx + rw - ew - 34;
    const canExport = enabled && !L.usbDisabled && !L.usb.busy;
    button(cv, ex, ry2 + 22, ew - 20, 66, L.usb.busy ? 'EXPORTING...' : canExport ? 'EXPORT TO USB' : !enabled ? 'EXPORT PAUSED' : 'USB UNAVAILABLE',
        canExport ? GOLD : U.inset, '#111111', canExport ? () => { L.exportUsb().catch(() => {}); } : null, 'log.usb', 18);
    const note = L.usb.note || 'CSV · opens in Datazap / Excel', nc = L.usb.note && /USB:|Needs|Plug/.test(L.usb.note) ? U.amber : U.dim;
    cv.text(UI.trim(cv, note, 13, ew - 4), ex + ew / 2, ry2 + 110, 13, nc, { align: 'center' });
}

module.exports = { Logger, drawLogger, CHANNELS, PRESETS };

