'use strict';
// In-car status uses only redacted snapshots. Opening this view does not
// initialize the renderer or request telemetry.
const CD=require('./hz_cluster_diag');
const title='#f4f8ff', dim='#a9bfd9', blue='#7dccff', amber='#ffbd71';
const labels={
    incompatible:'Unsupported renderer protocol',
    quarantine:'Renderer protection active', off:'Display output off', stopped:'Output stopped', missing:'Renderer client unavailable',
    connecting:'Connecting to renderer', disconnected:'Renderer disconnected', discovering:'Waiting for target details',
    available:'Target available', unsupported:'Target not advertised', invalid:'Invalid target response or size',
    priority:'Factory display has priority', occupied:'Another display owner has priority', blocked:'Target disabled or ownership unknown',
    registered:'Layer requested', waiting:'Waiting for renderer', menu:'Select the widget in the BMW cluster widget menu',
    submitted:'Frame sent to client, waiting for renderer', shown:'Renderer reports shown',
    suspended:'Layer suspended', failed:'Renderer error', signals:'Waiting for valid data',
    conflict:'Display platform mismatch', unavailable:'Target temporarily unavailable', recovery:'Waiting for reconnection', stalled:'Renderer link delayed'
};
const label=p=>labels[p] || 'Unknown';
const clock=stamp=>stamp?new Date(stamp).toISOString().slice(11,19):'none';
const design=v=>v.replace(/^hez_/,'').toUpperCase().replace(/PRO$/,' PRO');
function platform(ui) {
    const name=ui.platform && ui.platform();
    if (name==='ID7'||name==='ID8') return name;
    const d=ui.clusterDiagnostics && ui.clusterDiagnostics();
    return d && /^(ID7|ID8|conflict)$/.test(d.generation)?d.generation:'unknown';
}
// Current acknowledgement and historical events are separate. Layer totals
// apply to d.output only. A parallel HUD has its own phase and target.
function current(d,name,phase,held,inactive,conflict) {
    if (phase!=='shown') return phase;
    if (held) return 'stopped';
    if (inactive) return 'off';
    if (conflict) return 'conflict';
    if (!d.connected) return 'disconnected';
    const t=d.targets[name];
    if (!t || t.state!=='shown' || t.owner!=='renderer' || t.disabled || t.rendering==='checking') return 'waiting';
    if (name!=='hud' && name!==d.output) return 'waiting';
    if (name===d.output && (!d.targetShown || !d.expected || d.shown!==d.expected || d.created!==d.expected)) return 'waiting';
    return 'shown';
}
// Explain the current request only. A rejection or frame timestamp can
// belong to an older target, so neither is used as a current diagnosis.
function explain(d,phase,held,inactive,conflict,available) {
    const t=d.targets[d.requestedTarget];
    const retry='While parked, check Diagnostics and try Retry once.';
    const menu='Select HEZIFIED in the BMW cluster widget menu.';
    const map='Try the compact map widget with the panel off.';
    if (held) return ['Display stopped','Check Stop All before changing display settings.'];
    if (inactive) return ['HEZIFIED is off','Turn on HEZIFIED in Quick settings.'];
    if (!available) return ['Display status unavailable','Check Cluster settings and reopen Diagnostics.'];
    if (conflict) return ['iDrive versions disagree','Check the renderer for your iDrive version.'];
    if (phase==='stopped') return ['Display stopped','Check Cluster settings before retrying.'];
    if (phase==='incompatible') return [label(phase),'Check the renderer version in Store. Output is paused.'];
    if (phase==='quarantine') return [label(phase),'Wait for the next normal ignition cycle. Retry is paused.'];
    if (d.mode==='off' || phase==='off') return ['Widget is off','In Settings > Cluster, enable the widget and choose a design.'];
    if (phase==='missing') return ['Renderer client missing','Check the HEZIFIED package and Store dependencies.'];
    if (phase==='connecting') return ['Waiting for cluster-render','Check cluster-render in Store if this continues.'];
    if (!d.connected) return [label(phase==='recovery'||phase==='failed'?phase:'disconnected'),'Check cluster-render in Store, then retry while parked.'];
    if (phase==='discovering') return ['Waiting for display details','Wait for the renderer to list supported displays.'];
    if (phase==='unsupported') return ['Display not offered',d.mode==='panel'?map:'Choose a display listed in Diagnostics.'];
    if (phase==='priority' || (t && t.owner==='factory')) return ['BMW has display priority','Wait for BMW to release the display.'];
    if (phase==='occupied' || (t && t.owner==='competing')) return ['Another display is using this space','Wait or pause the other display while parked.'];
    if (t && t.disabled) return ['Display disabled','Check the display options in cluster-render.'];
    if (phase==='invalid' || (t && (!t.w || !t.h))) return ['Display size or position is invalid','Check the offered sizes in Diagnostics.'];
    if (phase==='failed' || phase==='recovery' || phase==='suspended' || phase==='unavailable') return [label(phase),retry];
    if (phase==='signals') {
        const missing=['speed','rpm','gear'].filter(k=>!d.core[k]).join(', ');
        return ['Waiting for valid data'+(missing?' / '+missing:''),d.mode==='panel'?map:'Check Signal Health for missing readings.'];
    }
    if (phase==='blocked' || !t || t.owner==='unknown') return ['Display access unconfirmed',retry];
    if (phase==='stalled') return [label(phase),'Frames pending. Check cluster-render while parked.'];
    if (phase==='menu') return ['Waiting for BMW widget selection',menu];
    if (t.rendering==='checking') return ['Waiting for display subscription','The renderer is checking whether BMW accepts this display.'];
    if (phase==='shown') return ['Renderer reports shown','Check the instruments. Software cannot verify visible pixels.'];
    if (phase==='registered' || phase==='available') return ['Waiting for the first complete frame',retry];
    if (phase==='submitted') return ['Frame sent, display unconfirmed',d.requestedTarget==='widget'?menu:retry];
    return ['Waiting for display confirmation',d.requestedTarget==='widget'?menu:retry];
}
function draw(cv,ui,x,y,w,h,target,fit) {
    const s=ui.state, raw=ui.clusterDiagnostics && ui.clusterDiagnostics(),d=CD.clean(raw);
    const support=ui.support && ui.support(), t=d.targets[d.requestedTarget];
    const info=ui.debug && ui.debug.info && ui.debug.info();
    const err=info && !info.offset && info.session && info.session.lastError;
    const code=err && (err.error && err.error.code || err.code);
    const held=d.held || !!(ui.stopAll && ui.stopAll());
    const selected=ui.platform && ui.platform();
    const known=selected==='ID7'||selected==='ID8';
    const conflict=d.generation==='conflict'||d.phase==='conflict'||
        (known && d.generation!=='unknown' && selected!==d.generation);
    const generation=conflict?'conflict':known?selected:d.generation;
    const inactive=ui.settings.get('hezifiedActive')===false;
    const l=x+22, col=(w-56)/2, r=l+col+12, bottom=y+h-58;
    function text(v,X,Y,size,c,width,bold) {
        const opts=bold?{font:'bold'}:{};
        cv.text(fit(cv,String(v),size,width,opts),X,Y,size,c,opts);
    }
    if (s.clusterAction && !(s.clusterActionUntil>Date.now())) s.clusterAction='';
    const phase=current(d,d.requestedTarget,d.phase,held,inactive,conflict);
    const hud=current(d,'hud',d.hudPhase,held,inactive,conflict);
    const blocked=['incompatible','quarantine','priority','occupied','blocked','disconnected','failed','suspended','recovery','stalled'].indexOf(phase)>=0;
    const checking=phase==='waiting' && t && t.rendering==='checking';
    const banner=conflict?labels.conflict:held?labels.stopped:inactive?'HEZIFIED inactive':
        checking?'Waiting for the cluster to accept the display':blocked?label(phase):s.clusterAction || label(phase);
    const bw=(w-80)/4;
    function button(i,key,name,action) {
        const bx=l+i*(bw+12);
        cv.roundRect(bx,bottom,bw,44,5,'#183456');
        text(name,bx+14,bottom+28,16,title,bw-26,true);
        target(cv,bx,bottom,bw,44,action,'set.cluster.'+key);
    }
    const answer=explain(d,phase,held,inactive,conflict,!!raw);
    if (s.clusterHelp) {
        const owner=t && t.owner==='free'?'no owner reported':t?t.owner:'unknown';
        const link=d.connected?'connected':!raw?'unknown':!d.client?'client unavailable':'no link confirmed';
        const rows=[
            ['WHY NO WIDGET?',answer[0],answer[1]],
            ['RENDERER','cluster-render 0.9.11 or 0.9.12 / '+link,'Check the version in Store. The connection does not report it.'],
            ['DISPLAY',generation+' / '+d.requestedTarget+' / '+owner,
                'Visibility unconfirmed. While parked, photograph this page and Quick Report.']
        ];
        const step=(bottom-y-12)/3;
        rows.forEach((row,i)=>{
            const top=y+i*step;
            text(row[0],l,top+step*.23,16,blue,col,true);
            if (!i) text('HEZIFIED '+(support?(support.build || support.version):''),r,top+step*.23,16,blue,col,true);
            text(row[1],l,top+step*.54,Math.min(24,Math.floor(step*.24)),i?title:amber,w-44,true);
            text(row[2],l,top+step*.83,Math.min(19,Math.floor(step*.20)),dim,w-44);
        });
        button(0,'details','Diagnostics',()=>{s.clusterHelp=false;});
        return;
    }
    text('CLUSTER DIAGNOSTICS',l,y+31,22,title,col,true);
    text('HEZIFIED '+(support?(support.build || support.version):'')+'    /    '+generation,r,y+30,17,conflict?amber:blue,col,true);
    // Preserve priority, pause, subscription and guard notices even while
    // the parked user is waiting for feedback from an earlier action.
    const message=conflict || held || inactive || checking || blocked ? banner :
        (t && (t.disabled || t.owner==='factory' || t.owner==='competing')) ? answer[0] :
        s.clusterAction || answer[0];
    text(message,l,y+60,19,phase==='shown'?blue:amber,col,true);
    text(answer[1],r,y+60,15,dim,col);
    const names=Object.keys(d.targets), rows=Math.max(9,names.length+5);
    const step=Math.min(37,(bottom-y-79)/rows), size=Math.max(12,Math.min(17,Math.floor(step*0.74)));
    const line=(v,X,i,c)=>text(v,X,y+69+(i+0.8)*step,size,c||title,col-2);
    const missing=['speed','rpm','gear'].filter(k=>!d.core[k]).join(', ');
    const fields=[
        'Renderer   '+(d.connected?'connected':!raw?'unknown':d.client?'no connection':'no client')+'    /    version not reported',
        'Request   '+d.requestedTarget+'    /    '+d.mode+'    /    '+design(d.mode==='panel'?d.design:d.widget),
        'Target   '+(t?t.state+'    /    '+t.owner:'unknown')+'    /    Output   '+d.output,
        'Layers   '+d.created+'/'+d.expected+' requested    /    '+(d.connected && !held && !inactive && !conflict?d.shown:'--')+' shown',
        'Queued '+(d.lastFrame?d.lastOutput+' ':'')+clock(d.lastFrame)+'   /   Last ack '+(d.lastAck?d.lastAckOutput+' ':'')+clock(d.lastAck)+' UTC',
        'Missing inputs   '+(d.connected?missing || 'none':'not checked'),
        'HUD    '+label(hud),
        'Stop All '+(held?'ON':'off')+'   /   retries '+d.retries+'/3   /   layer retries '+d.layerRetries+'   /   reconnects '+d.reconnects,
        'Last error   '+(code || 'none recorded')+'    /    last rejection   '+d.rejection
    ];
    fields.forEach((v,i)=>line(v,l,i,i===7 && held?amber:title));
    line('OFFERED TARGETS   /   SIZE   /   STATE   /   HOLDER',r,0,blue);
    if (!names.length) line('No targets reported',r,1,dim);
    names.forEach((n,i)=>{
        const q=d.targets[n];
        line(n+'   '+q.w+' x '+q.h+'   '+q.state+'   '+q.owner+(q.disabled?'   disabled':q.rendering==='verified'?'   subscribed':q.rendering==='checking'?'   checking':''),r,i+1,
            q.disabled || q.owner==='factory'||q.owner==='competing'?amber:title);
    });
    const fitting=Object.keys(d.widgetSizes).filter(k=>d.widgetSizes[k]).join(', ');
    line('Widget sizes that fit   '+(fitting || 'none confirmed'),r,rows-2,dim);
    const denied=phase==='occupied'||phase==='priority';
    const ownership=denied?'Ownership denied':phase==='shown'?'Ownership granted':'Ownership unconfirmed';
    const hint=phase==='incompatible'?'Check the renderer version in Store.':
        phase==='quarantine'?'Wait for the next normal ignition cycle.':
        phase==='occupied'?'Pause the other app’s display while parked, then retry.':
        phase==='priority'?'Wait for BMW to release the display.':
        phase==='failed'||phase==='recovery'?'Recovery required. Retry while parked.':
        phase==='unsupported'?'Unsupported display target. Check renderer capabilities.':
        phase==='menu'||(phase==='submitted' && d.requestedTarget==='widget')?'Select HEZIFIED in the BMW widget menu.':
        phase==='signals'?'Wait for valid speed, engine speed and gear.':
        phase==='submitted'||checking?'Still waiting for the display. Check again while parked.':
        inactive?'Enable HEZIFIED while parked to use the cluster.':
        'While parked, check the display for HEZIFIED.';
    line(ownership+'   /   Visibility unconfirmed',r,rows-4,denied?amber:title);
    line((d.lastFrame?'Frame queued':'No queued frame')+'   /   Initial stalls '+d.initialStalls+'   /   Layer acks '+d.layerAcks,r,rows-3,dim);
    line(hint,r,rows-1,dim);
    button(0,'back','Back',()=>{s.clusterDetails=false; s.clusterAction='';});
    button(1,'help','Why no widget?',()=>{s.clusterHelp=true;});
    if (phase!=='quarantine' && phase!=='incompatible') button(2,'retry','Retry',()=>{
        s.clusterAction=ui.presentationEdit && ui.presentationEdit() && ui.retryCluster ?
            ui.retryCluster():'Park before retrying';
        s.clusterActionUntil=Date.now()+5000;
    });
    button(3,'restore','Restore factory',()=>{
        s.clusterAction=ui.restoreCluster && ui.restoreCluster();
        s.clusterActionUntil=Date.now()+5000;
    });
}
module.exports={platform,draw,explain};
