'use strict';
// Presentation documents never contain a full settings object, arbitrary
// labels, vehicle state, warning thresholds or permission-bearing switches.
const fs = require('fs'), path = require('path');
const Studio=require('./hz_studio');
const PRODUCT = 'HEZIFIED', VERSION = 5, MAX_BYTES = 32768;
const SLOTS = ['STREET', 'PERFORMANCE', 'TRACK', 'DRAG', 'CUSTOM 1', 'CUSTOM 2'];
const NAMES = Object.freeze(SLOTS.concat(['DAILY', 'SPORT', 'TOURING', 'SPRINT', 'DAY', 'NIGHT', 'RAIN', 'COMFORT']));
const LAYOUTS = ['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro','vector','halo'];
const Units=require('./hz_units');
const unitKeys=['distanceUnit','shortUnit','volumeUnit','economyUnit','massUnit','flowUnit','mixtureUnit','customUnits'];
const GLOBAL = [...unitKeys,
    'playLayout','displayProfile','appearanceAccent','dashTheme','dashIntro','dashMotion','startupStyle',
    'tempUnit','speedUnit','pressUnit','powerUnit','torqueUnit','shiftIndicator',
    'clusterSize','clusterDesign','clusterLayout','clusterBg','hudShift','hudBoost','hudTemps','hudLogo','hudGrow',
    'secondaryAccent','gaugeNeedle','gaugeOutline','rpmBarColor','dashboardHighlight','clusterHighlight',
    'shiftLow','shiftMid','shiftHigh','appearanceBackground','clusterTheme','shiftPattern','shiftColorMode','shiftIntensity'
];
const PER_LAYOUT = ['dashGauge','dashAux','dashAccent'];
const PRO = ['proL2','proL3','proL4','proR2','proR3','proR4','proRpm','proRed','proSpeed','proBoost',
    'proNeedle','proFace','proValue','proBar','proAccent','proShift','proBackground','proTheme'];
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const record = o => !!o && typeof o === 'object' && !Array.isArray(o);
function check(condition) { if (!condition) throw new Error('Invalid presentation'); }
function exact(o,keys) {
    check(record(o) && Object.keys(o).length === keys.length && keys.every(k => own(o,k)));
}
function layoutKeys(id) {
    check(LAYOUTS.includes(id));
    const suffix = id[0].toUpperCase()+id.slice(1);
    const keys = Studio.has(id)?Studio.fields:id==='twinpro' || id==='racepro' ? PER_LAYOUT.concat(PRO) : PER_LAYOUT;
    return keys.map(k => k+suffix).concat(id==='trace' ? ['traceChannel','traceWindow'] : []);
}
function emptySlots() { return SLOTS.map(name => ({name,values:null})); }

// The format needs only flat ASCII identifiers, booleans and numbers. Reject
// escapes, duplicate keys, deeply nested data and unknown fields explicitly.
function parse(text) {
    check(typeof text === 'string' && text.length<=MAX_BYTES && !/[^\x20-\x7e\r\n\t]|\\/.test(text));
    let keys = 0, depth = 0;
    for (const c of text) {
        if (c==='[' || c==='{') check(++depth<=5);
        if (c===']' || c==='}') depth--;
        if (c===':') keys++;
    }
    const doc = JSON.parse(text,function(k,v) {
        if (k && !Array.isArray(this)) keys--;
        return v;
    });
    check(keys===0 && record(doc));
    return doc;
}
function read(file) {
    const info = fs.lstatSync(file);
    check(info.isFile() && info.size>0 && info.size<=MAX_BYTES);
    const fd = fs.openSync(file,'r');
    try {
        const bytes = Buffer.alloc(info.size+1);
        let used=0;
        while (used<bytes.length) {
            const n=fs.readSync(fd,bytes,used,bytes.length-used,null);
            if (!n) break;
            used+=n;
        }
        check(used===info.size);
        return parse(bytes.toString('utf8',0,used));
    } finally { fs.closeSync(fd); }
}
function create(st,dir,canEdit) {
    const file = name => path.join(dir,'hezified-'+name+'.json');
    const bank=file('profiles'), backup=file('presentation'), previous=file('before-import');
    const fields = new Map();
    for (const key of GLOBAL.concat(...LAYOUTS.map(layoutKeys))) {
        const field=st.item(key);
        if (field) fields.set(key,field);
    }
    const defaults = {};
    fields.forEach((f,k) => { defaults[k]=f.default; });
    function valid(k,v) {
        const f=fields.get(k);
        return !!f && ((f.type==='bool' && typeof v==='boolean') ||
            (f.type==='choice' && typeof v==='string' && f.options.some(o=>o[0]===v)));
    }
    function capture() {
        const out={};
        fields.forEach((_,k)=>{ const v=st.get(k); check(valid(k,v)); out[k]=v; });
        return out;
    }
    const v5=new Set([].concat(...Studio.layouts.map(id=>Studio.added.map(k=>k+Studio.suffix(id)))));
    const added = new Set([].concat(...Studio.layouts.map(layoutKeys)));
    function values(input,version) {
        const legacy=version===1;
        check(record(input) && own(input,'playLayout'));
        const result={};
        for (const k of Object.keys(input)) {
            let v=input[k];
            const aliases=fields.get(k) && fields.get(k).aliases;
            if ((v==='gLat'||v==='gLong') && aliases && own(aliases,v)) v=aliases[v];
            // V1 permitted partial presentation records and uppercase temperature units.
            if (legacy && k==='tempUnit' && (v==='C' || v==='F')) v=v.toLowerCase();
            check(valid(k,v) && (version>=3 || !added.has(k)) && (version>=4 || !unitKeys.includes(k)) && (version>=5 || !v5.has(k)));
            result[k]=v;
        }
        if (!legacy) for(const key of fields.keys())check(own(result,key)||(version===2&&added.has(key))||(version<4&&unitKeys.includes(key))||(version<5&&v5.has(key)));
        return Object.assign({},defaults,result);
    }
    function decode(doc,library) {
        check(doc.product===PRODUCT && [1,2,3,4,VERSION].includes(doc.version));
        const keys=['product','version','profiles'];
        if (!library) keys.push('current');
        exact(doc,keys);
        check(Array.isArray(doc.profiles) && doc.profiles.length===SLOTS.length);
        const used=new Set();
        const slots=doc.profiles.map(p=>{
            exact(p,['name','values']);
            check(NAMES.includes(p.name) && !used.has(p.name)); used.add(p.name);
            return {name:p.name, values:p.values===null ? null : values(p.values,doc.version)};
        });
        return {profiles:slots, current:library ? null : values(doc.current,doc.version)};
    }
    function write(target,profiles,current) {
        const doc={product:PRODUCT,version:VERSION,profiles};
        if (current) doc.current=current;
        const text=JSON.stringify(doc);
        // Validate before replacing the user's only stored copy.
        decode(parse(text),!current);
        st.constructor.writeWhole(target,text);
    }
    let slots=null, last='', busy=false, damaged=false;
    function load() {
        if (slots || damaged) return;
        try { slots=decode(read(bank),true).profiles; }
        catch (e) {
            if (e.code==='ENOENT') slots=emptySlots();
            else { damaged=true; last='Could not read profiles'; }
        }
    }
    function list() {
        if (!st.memoryOnly) load();
        return (slots||emptySlots()).map(p=>({name:p.name,saved:!!p.values,layout:p.values && p.values.playLayout}));
    }
    function result(ok,message) { last=message; return {ok,message}; }
    function run(message,fn,recover) {
        if (busy) return result(false,'Please wait');
        busy=true;
        try {
            if (st.memoryOnly || st.readFailure || typeof canEdit!=='function' || canEdit()!==true)
                return result(false,'Presentation changes unavailable');
            load();
            if (damaged && !recover) return result(false,'Restore a backup first');
            fn();
            return result(true,message);
        } catch (_) { return result(false,'Check file, selection or storage'); }
        finally { busy=false; }
    }
    function at(i) {
        check(Number.isInteger(i) && i>=0 && i<SLOTS.length);
        return slots[i];
    }
    function replace(i,values,name) {
        const next=slots.slice();
        const old=at(i);
        next[i]={name:name===undefined ? old.name : name,values};
        write(bank,next);
        slots=next;
    }
    // The runtime's _replace clears all session permissions, and repeated set()
    // can persist half an import. Commit the validated presentation keys once
    // to the kit's own settings file. Never copy the rest into a profile file.
    function apply(current,layout) {
        const keys=layout===undefined ? Array.from(fields.keys()) : layoutKeys(layout);
        const changed=keys.filter(k=>{ check(valid(k,current[k])); return st.get(k)!==current[k]; });
        if (!changed.length) return;
        check(path.resolve(st.file)===path.resolve(dir,'settings.json'));
        const listeners=st.listeners.slice();
        const next=Object.assign(Object.create(null),st.values);
        for (const k of changed) next[k]=current[k];
        st.constructor.writeWhole(st.file,JSON.stringify(next,null,1));
        for (const k of changed) st.values[k]=current[k];
        for (const k of changed) for (const notify of listeners) {
            try { notify(k,current[k]); } catch (_) { /* an observer cannot undo a durable write */ }
        }
    }
    function restore(source,scope,index) {
        const doc=decode(read(source),false);
        if (scope==='layout') layoutKeys(index);
        if (scope==='profile') {
            at(index);
            const p=doc.profiles[index];
            check(p.values && !slots.some((q,i)=>i!==index && q.name===p.name));
        }
        if (source!==previous) {
            // If the library is unreadable, preserve a usable undo document.
            // Recover the current display with empty slots only when there is
            // no prior snapshot. Never serialize the damaged file itself.
            check(!damaged || !fs.existsSync(previous));
            write(previous,slots||emptySlots(),capture());
        }
        if (scope==='layout') return apply(doc.current,index);
        if (scope==='profile') {
            const p=doc.profiles[index];
            return replace(index,p.values,p.name);
        }
        const old=slots;
        write(bank,doc.profiles);
        try { apply(doc.current); }
        catch (e) {
            // Keep the undo file intact even if the filesystem will not accept
            // the compensating write. A fresh restore can recover both files.
            slots=null; damaged=true;
            if (old) { write(bank,old); slots=old; damaged=false; }
            throw e;
        }
        slots=doc.profiles; damaged=false;
    }
    return {
        names:NAMES, list, status:()=>last,
        setUnits:(key,value)=>run('Units saved',()=>{
            const next=capture();
            if(key==='preset'){
                const changes=Units.changes(value);
                check(!!changes);Object.assign(next,changes);
            }else{
                check(Units.keys.includes(key)&&valid(key,value));
                next[key]=value;next.customUnits='on';
            }
            apply(next);
        }),
        saveDesign:(id,draft)=>run('Dashboard saved',()=>{
            check(Studio.has(id));
            const keys=layoutKeys(id);
            exact(draft,keys);
            for(const k of keys)check(valid(k,draft[k]));
            apply(Object.assign(capture(),draft,{playLayout:id}));
        }),
        save:i=>run('Profile saved',()=>replace(i,capture())),
        apply:i=>run('Profile applied',()=>{ const p=at(i); check(p.values); apply(p.values); }),
        duplicate:(from,to)=>run('Profile copied',()=>{
            const p=at(from); check(p.values && from!==to); replace(to,Object.assign({},p.values));
        }),
        rename:(i,name)=>run('Profile renamed',()=>{ check(NAMES.includes(name)); replace(i,at(i).values,name); }),
        reset:i=>run('Profile reset',()=>replace(i,Object.assign({},defaults))),
        remove:i=>run('Profile cleared',()=>replace(i,null)),
        resetLayout:id=>run('Layout reset',()=>{ layoutKeys(id); apply(defaults,id); }),
        resetDefaults:()=>run('Presentation reset',()=>apply(defaults)),
        exportLocal:()=>run('Backup saved locally',()=>write(backup,slots,capture())),
        importLocal:()=>run('Presentation imported',()=>restore(backup),true),
        restoreLayout:id=>run('Layout restored',()=>restore(backup,'layout',id)),
        restoreProfile:i=>run('Profile restored',()=>restore(backup,'profile',i)),
        restoreLast:()=>run('Pre-import settings restored',()=>restore(previous),true)
    };
}
module.exports={create};
