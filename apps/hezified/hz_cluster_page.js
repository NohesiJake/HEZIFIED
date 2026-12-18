'use strict';
// In-car status uses only redacted snapshots. Opening this view does not
// initialize the renderer or request telemetry.
const CD=require('./hz_cluster_diag');
const title='#f4f8ff', dim='#a9bfd9', blue='#7dccff', amber='#ffbd71';
const labels={
    off:'Display output off', stopped:'Output stopped', missing:'Renderer client unavailable',
    connecting:'Connecting to renderer', disconnected:'Renderer disconnected', discovering:'Waiting for target details',
    available:'Target available', unsupported:'Target not advertised', invalid:'Invalid target response or size',
    priority:'Factory display has priority', occupied:'Another display owner has priority', blocked:'Target disabled or ownership unknown',
    registered:'Layer requested', waiting:'Waiting for renderer', menu:'Select the widget in the BMW cluster widget menu',
    submitted:'Frame sent to client, waiting for renderer', shown:'Renderer reports shown',
    suspended:'Layer suspended', failed:'Renderer error', signals:'Waiting for valid data',
    conflict:'Display platform mismatch', unavailable:'Target temporarily unavailable', recovery:'Waiting for reconnection'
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
function draw(cv,ui,x,y,w,h,target,fit) {
    const s=ui.state, raw=ui.clusterDiagnostics && ui.clusterDiagnostics(),d=CD.clean(raw);
    const support=ui.support && ui.support(), t=d.targets[d.requestedTarget];
    const info=ui.debug && ui.debug.info && ui.debug.info();
    const err=info && !info.offset && info.session && info.session.lastError;
    const code=err && (err.error && err.error.code || err.code);
    const held=ui.stopAll?!!ui.stopAll():d.held;
    const inactive=ui.settings.get('hezifiedActive')===false;
    const l=x+22, col=(w-56)/2, r=l+col+12, bottom=y+h-58;
    function text(v,X,Y,size,c,width,bold) {
        const opts=bold?{font:'bold'}:{};
        cv.text(fit(cv,String(v),size,width,opts),X,Y,size,c,opts);
    }
    text('CLUSTER DIAGNOSTICS',l,y+31,22,title,col,true);
    text('HEZIFIED '+(support?support.version:'')+'    /    '+platform(ui),r,y+30,17,blue,col,true);
    text(s.clusterAction || (inactive?'HEZIFIED inactive':label(d.phase)),l,y+60,19,s.clusterAction || d.phase!=='shown'?amber:blue,w-44,true);
    const names=Object.keys(d.targets), rows=Math.max(9,names.length+3);
    const step=Math.min(37,(bottom-y-79)/rows), size=Math.max(12,Math.min(17,Math.floor(step*0.74)));
    const line=(v,X,i,c)=>text(v,X,y+69+(i+0.8)*step,size,c||title,col-2);
    const missing=['speed','rpm','gear'].filter(k=>!d.core[k]).join(', ');
    const fields=[
        'Renderer   '+(d.connected?'connected':!raw?'unknown':d.client?'no connection':'no client')+'    /    version not reported',
        'Request   '+d.requestedTarget+'    /    '+d.mode+'    /    '+design(d.mode==='panel'?d.design:d.widget),
        'Target   '+(t?t.state+'    /    '+t.owner:'unknown')+'    /    Output   '+d.output,
        'Layers   '+d.created+'/'+d.expected+' requested    /    '+d.shown+' shown',
        'Queued '+(d.lastFrame?d.lastOutput+' ':'')+clock(d.lastFrame)+'   /   shown '+(d.lastAck?d.lastAckOutput+' ':'')+clock(d.lastAck)+' UTC',
        'Missing inputs   '+(d.connected?missing || 'none':'not checked'),
        'HUD    '+label(d.hudPhase),
        'Stop All '+(held?'ON':'off')+'   /   retries '+d.retries+'/3   /   layer retries '+d.layerRetries+'   /   reconnects '+d.reconnects,
        'Last error   '+(code || 'none recorded')+'    /    last rejection   '+d.rejection
    ];
    fields.forEach((v,i)=>line(v,l,i,i===7 && held?amber:title));
    line('OFFERED TARGETS   /   SIZE   /   STATE   /   HOLDER',r,0,blue);
    if (!names.length) line('No targets reported',r,1,dim);
    names.forEach((n,i)=>{
        const q=d.targets[n];
        line(n+'   '+q.w+' x '+q.h+'   '+q.state+'   '+q.owner+(q.disabled?'   disabled':''),r,i+1,
            q.disabled || q.owner==='factory'||q.owner==='competing'?amber:title);
    });
    const fitting=Object.keys(d.widgetSizes).filter(k=>d.widgetSizes[k]).join(', ');
    line('Widget sizes that fit   '+(fitting || 'none confirmed'),r,rows-2,dim);
    line('Check the physical display to confirm visibility.',r,rows-1,dim);
    const bw=(w-68)/3;
    function button(i,key,name,action) {
        const bx=l+i*(bw+12);
        cv.roundRect(bx,bottom,bw,44,5,'#183456');
        text(name,bx+14,bottom+28,16,title,bw-26,true);
        target(cv,bx,bottom,bw,44,action,'set.cluster.'+key);
    }
    button(0,'back','Back',()=>{s.clusterDetails=false; s.clusterAction='';});
    button(1,'retry','Retry',()=>{
        s.clusterAction=ui.presentationEdit && ui.presentationEdit() && ui.retryCluster ?
            ui.retryCluster():'Park before retrying';
        s.clusterActionUntil=Date.now()+5000;
    });
    button(2,'restore','Restore factory display',()=>{
        s.clusterAction=ui.restoreCluster && ui.restoreCluster();
        s.clusterActionUntil=Date.now()+5000;
    });
    if (s.clusterAction && !(s.clusterActionUntil>Date.now())) s.clusterAction='';
}
module.exports={platform,draw};
