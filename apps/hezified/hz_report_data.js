'use strict';
// The head unit and optional relay use the same projection. Never serialize
// a session, filesystem entry, stack, UI object or raw CSV into a request.
const Debug=require('./hz_debug');
// Closed historical import contract. Removing a live choice must not
// invalidate a saved recording or allow arbitrary fields into a report.
const columns=new Set([
    'rpm','boost_bar','lambda','iat_c','oil_c','coolant_c',
    'throttle_pct','timing_deg','speed_kmh','gear','g_lat','g_long',
    'hpfp_bar','lpfp_bar','gearbox_c','torque_nm','power_kw','brake_on',
    'ambient_c','tyre_fl','tyre_fr','tyre_rl','tyre_rr','tyre_t_fl',
    'tyre_t_fr','tyre_t_rl','tyre_t_rr','ethanol_pct','pedal_pct','throttle_plate_pct',
    'boost_actual_bar','boost_target_bar','ambient_bar','charge_air_c','transmission_oil_c','egs_oil_c',
    'maf_g_s','stft1_pct','ltft1_pct','lambda_target','fuel_l'
]);
const limit=512*1024;

function software(raw) {
    const r=Debug.decodeSession(raw), d=r.clusterDetails||{};
    function event(e) {
        if(!e)return null;
        const out={ms:e.ms,code:e.code};
        if(e.page)out.page=e.page;
        if(e.error)out.error={type:e.error.type,message:e.error.message,code:e.error.code};
        return out;
    }
    return {build:r.build,platform:r.platform,layout:r.layout,renderer:r.renderer,
        clusterDetails:{phase:d.phase||'unknown',hudPhase:d.hudPhase||'unknown'},
        lastError:event(r.lastError),timeline:r.timeline.slice(-32).map(event),
        frames:r.frames,metrics:{p95:r.metrics.p95},max:r.max};
}

function describe(s) {
    const d=s.clusterDetails, e=s.lastError, warning=s.timeline.slice().reverse().find(t=>
        ['slowFrame','gpuLost','memoryPressure','disconnect','timeout','storage'].includes(t.code));
    const category=e?e.code:['failed','stalled'].includes(d.phase)?'Cluster':
        ['failed','stalled'].includes(d.hudPhase)?'HUD':warning?warning.code:'General';
    const error=e&&e.error?e.error.code:category;
    return {category,error,lines:[s.platform+' / '+s.build+' / '+s.layout,
        'Cluster '+d.phase+' / HUD '+d.hudPhase,category+(error!==category?' / '+error:'')]};
}

function draft(s,feature) {
    const info=describe(software(s));
    const title=info.lines[0]+' / '+(feature?'Feature request':info.category);
    const lines=feature?['## Requested functionality','## Verified data source or dependency','## Offline and vehicle test requirements']:
        ['## Version and HMI',info.lines[0],info.lines[1],info.lines[2],
            '## Expected / actual behavior','## Synthetic reproduction steps','## Evidence'];
    const template=feature?'feature_request.md':'bug_report.md';
    return {title,lines,url:'https://github.com/NohesiJake/HEZIFIED/issues/new?template='+template+'&title='+
        encodeURIComponent(title)+'&body='+encodeURIComponent(lines.join('\n'))};
}

const pedalTags=['VEHICLE_NORMALIZED','ENGINE_ABSOLUTE','UNKNOWN'];
// Carry only one verifiable identity for the complete file. Never copy free
// text, nor infer a source from the numeric range of a legacy recording.
function pedalIdentity(text,note){
    const lines=text.trimEnd().split('\n'),head=lines.shift().split(',');
    const pedal=head.indexOf('pedal_pct'),quality=head.indexOf('sample_quality');
    if(pedal<0)return null;
    const known=pedalTags.slice(0,2);
    const side=known.find(tag=>note==='pedal_pct='+tag+'\n');
    if(note!==null&&!side)return 'UNKNOWN';
    if(quality<0)return side||'UNKNOWN';
    let result=null;
    for(const line of lines){
        const row=line.split(','),parts=(row[quality]||'').split('|');
        const tags=parts.filter(v=>v.indexOf('pedalSource=')===0);
        if(!row[pedal]&&!tags.length)continue;
        if(!row[pedal]||tags.length!==1||!parts.includes('pedal=VALID'))return 'UNKNOWN';
        const tag=tags[0].slice(12);
        if(!known.includes(tag)||(side&&side!==tag)||(result&&result!==tag))return 'UNKNOWN';
        result=tag;
    }
    return result||'UNKNOWN';
}

// Rebuild rows with relative time only. Drop absolute timestamps, marks,
// quality metadata and filenames. Reject unknown columns and spreadsheet text.
function recording(text,source,note) {
    if(typeof text!=='string'||text.length>limit||!text.endsWith('\n'))throw Error('Size or incomplete file');
    const lines=text.slice(0,-1).split('\n'), header=lines.shift().split(',');
    if(source && header.shift()!=='t_iso')throw Error('Format');
    if(header.shift()!=='t_ms'||!lines.length||lines.length>20000)throw Error('Format');
    let tail=0;
    if(source){
        if(header.slice(-2).join(',')==='sample_quality,ethanol_source'){header.splice(-2);tail=2;}
        if(header.pop()!=='mark')throw Error('Format');
        tail++;
    }
    if(!header.length||new Set(header).size!==header.length||header.some(k=>!columns.has(k)&&
        !(k==='pedal_source'&&!source&&header[header.length-1]===k&&header.includes('pedal_pct'))))throw Error('Channels');
    const annotated=!source&&header[header.length-1]==='pedal_source';
    let identity=source?pedalIdentity(text,note===undefined?null:note):null;
    let previous=-1;
    const out=['t_ms,'+header.join(',')+(identity?',pedal_source':'')];
    for(const line of lines){
        const row=line.split(',');
        if(source){row.shift();row.splice(-tail);}
        if(row.length!==header.length+1||!/^\d{1,10}$/.test(row[0])||Number(row[0])<previous)throw Error('Time');
        previous=Number(row.shift());
        row.forEach((v,i)=>{
            if(annotated&&i===header.length-1){
                if(!pedalTags.includes(v)||(identity&&identity!==v))throw Error('Ambiguous pedal');
                identity=v;return;
            }
            if(v===''||/^-?\d{1,7}(\.\d{1,5})?$/.test(v))return;
            if(header[i]==='gear'&&/^[PRNDS]$/.test(v))return;
            throw Error('Invalid measurement');
        });
        out.push(previous+','+row.join(',')+(source&&identity?','+identity:''));
    }
    const result=out.join('\n')+'\n';
    if(result.length>limit)throw Error('Export too large');
    return result;
}

function validate(value) {
    if(!value||typeof value.publish!=='boolean')throw Error('Missing choice');
    const clean={publish:value.publish,software:software(value.software)};
    if(value.csv!==undefined)clean.csv=recording(value.csv,false);
    if(JSON.stringify(clean)!==JSON.stringify(value))throw Error('Unexpected fields');
    return clean;
}
module.exports={software,describe,draft,recording,validate,limit};
