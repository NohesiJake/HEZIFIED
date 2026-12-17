'use strict';
// Deliberately allowlisted support data. No raw messages, signal values,
// identifiers, file paths, log contents or credentials enter an export.
const fs = require('fs');
const path = require('path');
const LAYOUTS = ['phantom','apex','velocity','stealth','circuit','drag','twin','trace'];
const PROFILES = ['custom','daily','performance','track','diagnostics'];
const STATES = ['VALID','SIMULATED','ESTIMATED','STALE','INVALID','UNAVAILABLE','UNSUPPORTED'];
const ERRORS = ['render','settings','display','diagnostics','recording','other'];
function create(spec, dir, clock) {
    clock = clock || Date.now;
    let frames = 0, total = 0, max = 0;
    const recent = [], counts = {};
    let exportResult = 'No support export yet';
    function error(category) {
        const k = ERRORS.includes(category) ? category : 'other';
        counts[k] = (counts[k] || 0) + 1;
        recent.push(k);
        if (recent.length > 12) recent.shift();
    }
    function frame(ms) {
        if (!Number.isFinite(ms) || ms < 0) return;
        frames++; total += ms; max = Math.max(max, ms);
    }
    function snapshot(input) {
        const states = {};
        STATES.forEach(k => { states[k] = 0; });
        Object.keys(input.freshness || {}).forEach(key => {
            const status = input.freshness[key] && input.freshness[key].status;
            if (STATES.includes(status)) states[status]++;
        });
        return {
            format: 1, product: 'HEZIFIED', version: spec.version,
            build: spec.buildRevision || 'unavailable',
            layout: LAYOUTS.includes(input.layout) ? input.layout : 'unknown',
            profile: PROFILES.includes(input.profile) ? input.profile : 'unknown',
            session: input.isolated ? 'isolated-demo' : 'vehicle',
            nextLaunchPending: !!input.pending, renderer: input.renderer === true ? 'available' : 'inactive-or-unavailable',
            cluster: input.cluster === true ? 'available' : 'inactive-or-unavailable',
            dependencies: { inputgate: 'required; installed version unverified', sdk: 'target runtime' },
            freshness: states,
            errors: Object.assign({},counts), recent: recent.slice(),
            performance: { frames, averageMs: frames ? +(total/frames).toFixed(2) : 0, maxMs: +max.toFixed(2) }
        };
    }
    function exportLocal(input) {
        const data = snapshot(input);
        // Constant filename in the application's own data directory.
        const target = path.join(dir,'hezified-beta-feedback.json');
        const temp = target + '.tmp';
        try {
            fs.writeFileSync(temp, JSON.stringify(data,null,2)+'\n', {encoding:'utf8',flag:'w'});
            fs.renameSync(temp,target);
            exportResult = 'Saved local beta feedback JSON';
        } catch (e) { error('settings'); exportResult = 'Local feedback export failed'; }
        return exportResult;
    }
    return {frame,error,snapshot,exportLocal,status:()=>exportResult,clock};
}
module.exports = { create };
