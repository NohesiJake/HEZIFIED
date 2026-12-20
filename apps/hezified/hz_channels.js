'use strict';
// A platform is a display filter. It never identifies the tune or grants a source.
const P = require('./hz_powertrain');
const S = require('./qm_secondary');
const labels = require('./hz_channel_labels');
const { C, fit } = S;
const platforms=[['MHD','MHD', '#ffad57'],['BM3','BM3','#51cdff']];
// Group reference text for browsing only. The original rows, units and
// manually reviewed associations remain intact, including platform overlap.
function topic(label){
    if(/knock|ignition|timing|misfir|cyl|spark/i.test(label))return 'Ignition';
    if(/ethan|fuel|lambda|afr|inject|trim|rail|hpfp|lpfp|mixt|stft|ltft/i.test(label))return 'Fuel';
    if(/temp|coolant|oil|egt/i.test(label))return 'Temperatures';
    if(/boost|turbo|waste|wgdc|air|maf|compressor|throttle|mani/i.test(label))return 'Boost & air';
    if(/gear|trans|clutch|shift/i.test(label))return 'Transmission';
    return 'Engine & other';
}
const references={};
for(const [id] of platforms){
    const rows=[];
    for(const family of Object.keys(labels[id]))for(const row of labels[id][family])rows.push(row);
    const groups={};
    for(const row of rows){
        const key=topic(row[0]);
        if(!groups[key])groups[key]=[];
        groups[key].push(row);
    }
    references[id]={count:rows.length,groups};
}
const fields = { All: P.rows };
for(const name of ['MHD','BM3'])fields[name]=P.candidates([name]);
// Reference names and units belong only to the reference lists. Live cards
// describe the application's actual source, including for tentative matches.
// Similar export names do not establish sensor position or calibration.
const related = new Set(['chargeAir','fuelLitres','maf','iat','timing','hpfp','lambda','boostTarget','pedal']);
function create() {
    let platform = 'All', section = 'Live', group = 'All', index = 0;
    let monitored=[],mixtureVisible=false;
    function choose(name, tab) {
        monitored=[];mixtureVisible=false;
        platform = name;
        section = tab;
        group = 'All';
        index = 0;
    }
    let last='MHD';
    const positions={};
    function remember(){
        if(platform!=='All'&&!live()){
            last=platform;positions[last]={section,index};
        }
    }
    function openReference(name=last){
        remember();
        if(name!=='MHD'&&name!=='BM3')name='MHD';
        last=name;
        choose(name,positions[name]?positions[name].section:'Standard');
        if(positions[name])index=positions[name].index;
    }
    function open(catalog,name){
        if(name==='All'||(!name&&platform==='All')){remember();choose('All','Live');}
        else if(name)openReference(name);
    }
    const live = () => section === 'Live' || section === 'Selected';
    function monitorKeys() {
        return monitored.slice();
    }
    function draw(cv, t, G, d, ui) {
        const { catalog, logger, units } = ui;
        const theme = platforms.find(p => p[0] === platform)||['','',C.sky];
        const accent = theme[2], top = G.TOP, body = top + 110;
        const on = logger.channels();
        const families = labels[platform] || {};
        const ref=references[platform];
        const topics=ref?Object.keys(ref.groups):[];
        const available = (fields[platform] || []).filter(r => catalog.allows(r.id));
        const fresh = available.filter(r => P.value(r.id, d) !== null).length;
        const filtered = available.filter(r => section !== 'Selected' || on.includes(r.id));
        const groups = P.categories(filtered.map(r => r.id));
        if (!groups.includes(group)) group = 'All';
        const rows = live() ? filtered.filter(r => group === 'All' || P.group(r.id) === group) : families[section] || ref.groups[section];
        const size = live() ? 6 : 10;
        const pages = Math.max(1, Math.ceil(rows.length / size));
        index = Math.min(index, pages - 1);
        const page = index;
        function target(x, y, w, h, key, fn) {
            if (!cv.target) return;
            cv.target(x, y, w, h, () => {
                if (!ui.current() || page !== index) return;
                fn();
                return ui.refresh();
            }, 'powertrain.' + key, 6);
        }
        function tab(x, y, w, key, label, active, fn, color = accent) {
            cv.roundRect(x, y, w, 46, 6, active ? '#223953' : C.raised);
            if (active) cv.roundRect(x + 10, y + 42, w - 20, 4, 2, color);
            fit(cv, label, x + w / 2, y + 30, y === top ? 23 : 20,
                active ? color : t.text, w - 14, {font:'bold', align:'center'});
            target(x, y, w, 46, key, fn);
        }
        tab(24, top, 176, 'back', '< Thermals', false, ui.back);
        tab(212,top,364,'native','HEZIFIED readings',platform==='All',()=>open(catalog,'All'),C.sky);
        platforms.forEach(([key,title,color],i)=>{
            tab(590+498*i,top,486,'platform.'+key,title+'   /   '+references[key].count+' channels',
                key===platform&&!live(),()=>openReference(key),color);
        });
        const y=top+54;
        {
            tab(24,y,143,'live',platform==='All'?'Live  '+fresh+'/'+available.length:'Related',section==='Live',
                ()=>{remember();choose(platform,'Live');});
            tab(175,y,145,'filter','Log picks',section==='Selected',()=>{
                remember();choose(platform,section==='Selected'?'Live':'Selected');
            });
            const names=Object.keys(families);
            names.forEach((name,i)=>tab(328+i*177,y,169,'family.'+name,
                name+'  '+families[name].length,section===name,()=>choose(platform,name)));
            if(!live())tab(1040,y,196,'topic',topics.includes(section)?section+'  >':'By function  >',
                topics.includes(section),()=>choose(platform,topics[(topics.indexOf(section)+1)%topics.length]));
            if (live()) {
                tab(1040, y, 196, 'group', group + '  >', group !== 'All', () => {
                    group = groups[(groups.indexOf(group) + 1) % groups.length];
                    index = 0;
                });
            }
        }
        if (index) tab(1250, y, 104, 'prev', 'Prev', false, () => index--);
        fit(cv, (index + 1) + ' / ' + pages, 1413, y + 30, 19, t.text, 98, {align:'center'});
        if (index + 1 < pages) tab(1472, y, 104, 'next', 'Next', false, () => index++);
        const visible = rows.slice(index * size, (index + 1) * size);
        mixtureVisible=live() && visible.some(r=>r.id==='lambda');
        // Discovery is possible only on unfiltered Live. Once observed,
        // refresh a channel only while its gauge is on this page.
        monitored=live() ? fields[platform].filter(r=>P.observations.has(r.id) &&
            (visible.includes(r) || (section==='Live' && group==='All' && !catalog.allows(r.id) &&
                (!d.freshness[r.key] || d.freshness[r.key].status!=='UNSUPPORTED')))).map(r=>r.id) : [];
        const space = G.BOTTOM - body - 32;
        let hint;
        if (live()) {
            const edit = ui.canEdit() && !logger.rec;
            hint = logger.rec ? 'Recording in progress   /   Log selection locked' :
                edit ? 'Tap a fresh gauge to add or remove it from your shared log selection.' :
                'Log selection is available when stationary in a vehicle session.';
            if(platform!=='All')hint='Vehicle readings only / vendor equivalence unverified.  '+hint;
            if (!rows.length) fit(cv, section === 'Selected' ? 'No matching log picks. Choose Live to see readings.' :
                'Waiting for matching vehicle readings', 800, body + space / 2, 26, C.muted, 1400, {align:'center'});
            visible.forEach((r, i) => {
                const value = P.value(r.id, d), reading = P.display(r, d, units), meta = d.freshness[r.key];
                const h = (space - 10) / 2, x = 24 + i % 3 * 522, yy = body + Math.floor(i / 3) * (h + 10);
                const picked = on.includes(r.id);
                S.stat(cv, t, G, {x, y:yy, w:508, h}, {
                    label: r.label, value,
                    text:reading.text, unit:reading.unit==='AFR'?'AFR (14.7)':reading.unit,
                    status:value !== null ? 'VALID' : meta && meta.status === 'STALE' ? 'STALE' : 'UNAVAILABLE',
                    sub:(picked ? 'Selected for log' : 'Not selected') + (value === null ? '' : '  ·  ' + meta.source+(meta.pressure?' / '+meta.ageMs+' ms':''))
                });
                if (picked) cv.roundRect(x + 1, yy + 14, 4, h - 28, 2, accent);
                if (edit && value !== null) target(x, yy, 508, h, 'log.' + r.id, () => {
                    if (!ui.canEdit() || logger.rec || P.value(r.id, ui.snapshot()) === null ||
                        !catalog.allows(r.id) || logger.channels().includes(r.id) !== picked) return;
                    logger.toggle(r.id);
                });
            });
        } else {
            hint = platform+' references only. Related shows HEZIFIED readings. A similar name does not verify a tuner connection.';
            visible.forEach(([label, id], i) => {
                const x = 24 + Math.floor(i / 5) * 782, h = space / 5 - 5, yy = body + i % 5 * (h + 5);
                // Keep the reference inventory intact without promising a
                // reading for a retired or hardware-only association.
                const referenceOnly=id && !P.byId.has(id);
                const seen = id && !referenceOnly && catalog.allows(id), valid = seen && P.value(id, d) !== null;
                const status = referenceOnly ? 'Reference only' : !id ? 'Unmapped' : valid ?
                    (related.has(id) ? 'Related only' : 'Vehicle only') : seen ? 'No fresh data' : 'Awaiting data';
                const color = valid && !related.has(id) ? C.green : id && !referenceOnly ? C.amber : C.muted;
                cv.roundRect(x, yy, 770, h, 6, i % 2 ? C.surface : C.raised);
                cv.roundRect(x + 10, yy + 13, 4, h - 26, 2, id ? color : C.edge);
                fit(cv, label, x + 28, yy + h / 2 + 7, 21, t.text, 548, {literal:true});
                fit(cv, status, x + 750, yy + h / 2 + 7, 18, color, 160, {align:'right', font:'bold'});
            });
        }
        fit(cv, hint, 28, G.BOTTOM - 6, 18, C.muted, 1540);
    }
    return {draw, open, openReference, monitorKeys, live, needsLambda:()=>mixtureVisible,
        reset:()=>{last='MHD';delete positions.MHD;delete positions.BM3;choose('All','Live');}};
}
module.exports = { create };
