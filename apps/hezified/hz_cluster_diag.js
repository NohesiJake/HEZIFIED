'use strict';
// Only protocol vocabulary crosses the report boundary. Never persist service
// text, app identifiers, pixel data, instrument readings or layer references.
const names = ('panel map hud widget popup guide hzifiedart hzifiedblack1 hzifiedblack4 hzifiedblack5 hzifiedblack6').split(' ');
const states = ('idle acquiring parked shown lingering waiting unavailable loading loaded suspended disabled refused error missing').split(' ');
const designs = ('car hezified qm ring dials classic gauge digital race hez_phantom hez_apex hez_velocity hez_stealth hez_circuit hez_drag hez_twin hez_trace hez_twinpro hez_racepro hez_vector hez_halo m').split(' ');
const phases = ('off stopped quarantine incompatible missing connecting disconnected discovering available unsupported invalid priority occupied blocked '+
    'registered waiting menu submitted shown suspended failed signals conflict unavailable recovery stalled').split(' ');
const owners = ['free','renderer','factory','competing','unknown'];
const reasons = ['off','disconnected','generation conflict','not ID7','panel absent','invalid dimensions',
    'awaiting target state','disabled','factory priority','competing owner','unknown owner','unavailable',
    'target blocked','missing core','awaiting layers','awaiting target shown','awaiting layer shown',
    'acknowledged','layer rejected','upload rejected','update rejected','ack timeout','renderer refused','layer suspended',
    'layer stalled','none','render failure','unknown design','stopped'];
const pick = (x,list) => list.indexOf(x)>=0 ? x : 'unknown';
const count = n => Number.isSafeInteger(n) && n>=0 && n<=1e9 ? n : 0;
const dimension = n => count(n)<=8192 ? count(n) : 0;
function parse(raw) {
    const sizes=Object.create(null);
    if(typeof raw!=='string')return sizes;
    const items=raw.slice(0,4096).split(/[,\s]+/);
    // A truncated advertisement must never turn a longer token into a valid size.
    if(raw.length>4096 && !/[,\s]/.test(raw[4096])) items[items.length-1]+='!';
    items.forEach(item=>{
        const name=item.split(':')[0];
        if(names.indexOf(name)<0)return;
        const m=/^[a-z0-9_]+:([1-9]\d{0,3})x([1-9]\d{0,3})$/.exec(item);
        // Keep malformed or duplicate advertisements visible, never usable.
        sizes[name]=m&&!sizes[name]?{w:dimension(+m[1]),h:dimension(+m[2])}:{w:0,h:0};
    });
    return sizes;
}
function generation(backend,sizes,ui) {
    const valid = d => d && dimension(d.w)>0 && dimension(d.h)>0;
    const seven=valid(sizes.panel), eight=[sizes.widget,sizes.popup,sizes.guide].some(valid);
    // map exists on BOTH generations. A map without a backend identifies
    // neither unless it matches a concrete 0.9.11 surface.
    const map=sizes.map;
    const mapGeneration=map&&map.w===1088&&map.h===480?'ID7':map&&map.w===874&&map.h===749?'ID8':'unknown';
    const actual=backend==='id7'?'ID7':backend==='id8'?'ID8':eight?'ID8':seven?'ID7':mapGeneration;
    if((mapGeneration!=='unknown' && mapGeneration!==actual)||
        (actual==='ID7' && eight)||(actual==='ID8' && seven)||
        (ui && typeof ui.id8==='boolean' && actual!=='unknown' && ui.id8!==(actual==='ID8')))return 'conflict';
    return actual;
}
// cluster-render 0.9.11 server.cpp sends rendering on each target event.
// Preserve the pinned client's decoder and all six positional arguments.
// No target subscription is evidence of an individual frame or physical visibility.
const renderingStates=['checking','verified','unobservable','none'];
function withSubscriptions(Client) {
    return class extends Client {
        _event(ev) {
            if (!ev || typeof ev!=='object') return;
            // Loss guard replaces hello. Do not retain the service reason or
            // accept a late hello from the same buffered packet.
            if (this.guardPaused) return;
            // Both supported native servers advertise numeric protocol 1
            // and a specific backend. Never guess from geometry on a bad hello.
            if (ev.ev==='hello' && (ev.proto!==1 || (ev.backend!=='id7' && ev.backend!=='id8'))) {
                this.guardPaused=true;
                this.emit('incompatible');
                return;
            }
            if (ev.ev==='quarantine') {
                this.guardPaused=true;
                this.emit('quarantine');
                return;
            }
            if (ev.ev!=='target') return super._event(ev);
            const previous=this.targetRendering;
            this.targetRendering=pick(ev.rendering,renderingStates);
            try { return super._event(ev); }
            finally { this.targetRendering=previous; }
        }
    };
}
function target(state,holder,disabled,reason,rendering) {
    // "us" denotes the renderer, never proof that a particular layer is shown.
    const owner=holder==='none'?'free':holder==='us'?'renderer':
        holder==='stock'?'factory':holder==='foreign'?'competing':'unknown';
    const restriction=reason==='slot locked'||reason==='a stock pop-up shows in its place'?'factory priority':
        reason==='scene id in use by another target'?'competing owner':
        typeof reason==='string'&&/^refused:/.test(reason)?'renderer refused':'';
    return {state:pick(state,states),owner,disabled:!!disabled,restriction,rendering:pick(rendering,renderingStates)};
}
function block(t) {
    if(!t)return 'awaiting target state';
    if(t.disabled)return 'disabled';
    if(t.restriction)return t.restriction;
    if(t.owner==='factory')return 'factory priority';
    if(t.owner==='competing')return 'competing owner';
    if(t.owner==='unknown')return 'unknown owner';
    if(t.state==='unavailable')return 'unavailable';
    if(!/^(idle|acquiring|parked|shown|lingering|waiting|loading|loaded)$/.test(t.state))return 'target blocked';
    return '';
}
// Work only from main's freshness-filtered snapshot. The numeric zero
// (N_OR_P) is ambiguous, and a speed of zero is never evidence of Park.
function selector(d,gr) {
    const direct = /^(P|R|N)$/.test(d.stage) ? d.stage :
        !d.stage && (d.gear == null || d.gear === 0) && /^(P|N)$/.test(d.gearMode) ? d.gearMode : '';
    if (direct) return {gear:direct,gearValid:true,gearEstimated:false,gearSource:d.stage?'stage':'gearMode'};
    const reported=Number.isFinite(d.gear) && d.gear!==0;
    const valid=!!(gr && !gr.est && (d.stage==='D' || reported));
    // Do not leak a default N into a compact fallback when N and P are ambiguous.
    return {gear:valid?gr.num || gr.letter:'',gearEstimated:!!(gr&&gr.est),gearValid:valid,
        gearSource:reported?'gear':'stage'};
}
function core(s) {
    const valid=k=>!s.freshness || !!(s.freshness[k] && s.freshness[k].status==='VALID');
    const selectorValid=s.gearSource?valid(s.gearSource):valid('gear')||valid('stage')||valid('gearMode');
    return {speed:Number.isFinite(s.speed)&&s.speed>=0&&valid('speed'),rpm:Number.isFinite(s.rpm)&&s.rpm>=0&&valid('rpm'),
        gear:!s.gearEstimated && typeof s.gear==='string' && /^(P|N|R|D|S|M|[1-9]|10)$/.test(s.gear) &&
            selectorValid && (s.gearValid===true || s.gearValid==null)};
}
// A client reference is not an acknowledgement. 'us' identifies the
// service, not this process. Exposure also requires our own shown layer.
function classify(reason) {
    return ({'missing core':'signals','factory priority':'priority','competing owner':'occupied',
        'generation conflict':'conflict','panel absent':'unsupported','not ID7':'unsupported',
        'invalid dimensions':'invalid','unknown design':'invalid','awaiting target state':'discovering',
        'layer suspended':'suspended','unknown owner':'blocked',disabled:'blocked',unavailable:'unavailable',
        'target blocked':'invalid',off:'off',stopped:'stopped'})[reason] || 'failed';
}
function clean(raw) {
    const d=raw||{}, targets={};
    names.forEach(n=>{
        const t=d.targets && d.targets[n];
        if(t)targets[n]={w:dimension(t.w),h:dimension(t.h),state:pick(t.state,states),
            owner:pick(t.owner,owners),rendering:pick(t.rendering,renderingStates),disabled:t.disabled===true,restriction:pick(t.restriction,reasons)};
    });
    const core=d.core||{}, widgetSizes={};
    ['compact','wide','big','panorama'].forEach(k=>{widgetSizes[k]=!!(d.widgetSizes && d.widgetSizes[k]===true);});
    return {connected:d.connected===true,backend:pick(d.backend,['id7','id8']),generation:pick(d.generation,['ID7','ID8','conflict']),
        widgetSizes,lastAckOutput:pick(d.lastAckOutput,names.concat(['none'])),client:d.client===true,requestedTarget:pick(d.requestedTarget,names.concat(['none'])),
        phase:pick(d.phase,phases),hudPhase:pick(d.hudPhase,phases),mode:pick(d.mode,['off','menu','popup','map','panel','custom']),
        lastDrawMs:count(d.lastDrawMs),lastHudMs:count(d.lastHudMs),
        lastRecovery:Number.isSafeInteger(d.lastRecovery)&&d.lastRecovery>0&&d.lastRecovery<=8640000000000000?d.lastRecovery:0,
        initialStalls:count(d.initialStalls),layerRetries:count(d.layerRetries),retries:count(d.retries),reconnects:count(d.reconnects),disconnects:count(d.disconnects),
        allocations:count(d.allocations),releases:count(d.releases),held:d.held===true,
        targets,design:pick(d.design,designs),widget:pick(d.widget,designs),output:pick(d.output,names.concat(['none'])),
        panelAvailable:d.panelAvailable===true,panelEligible:d.panelEligible===true,reason:pick(d.reason,reasons),
        core:{speed:core.speed===true,rpm:core.rpm===true,gear:core.gear===true},
        created:count(d.created),expected:count(d.expected),shown:count(d.shown),targetShown:d.targetShown===true,
        targetEvents:count(d.targetEvents),layerEvents:count(d.layerEvents),targetAcks:count(d.targetAcks),layerAcks:count(d.layerAcks),
        refusals:count(d.refusals),rejection:pick(d.rejection,reasons),
        lastFrame:Number.isSafeInteger(d.lastFrame)&&d.lastFrame>0&&d.lastFrame<=8640000000000000?d.lastFrame:0,
        lastAck:Number.isSafeInteger(d.lastAck)&&d.lastAck>0&&d.lastAck<=8640000000000000?d.lastAck:0,
        lastOutput:pick(d.lastOutput,names.concat(['none']))};
}
function lines(raw) {
    if(!raw)return ['No cluster snapshot recorded'];
    const d=clean(raw), c=d.core;
    const pretty=name=>name.replace(/^hez_/,'').toUpperCase().replace(/PRO$/,' PRO');
    const list=['Renderer connected '+d.connected+'   /   backend '+d.backend+'   /   generation '+d.generation,
        'Draw time   cluster '+d.lastDrawMs+' ms   HUD '+d.lastHudMs+' ms',
        'Widget sizes fitting target   '+(Object.keys(d.widgetSizes).filter(k=>d.widgetSizes[k]).join(', ') || 'none confirmed'),
        'Request '+d.requestedTarget+' / '+d.mode+' / '+d.phase+'   HUD '+d.hudPhase+'   hold '+d.held,
        'Manual retries '+d.retries+'   layer retries '+d.layerRetries+'   reconnects '+d.reconnects+'   allocations / releases '+d.allocations+' / '+d.releases,
        'Initial stalls '+d.initialStalls+'   target acks '+d.targetAcks+'   layer acks '+d.layerAcks,
        'Panel design '+pretty(d.design)+'   /   widget '+pretty(d.widget)+'   /   output '+d.output,
        'Panel available '+d.panelAvailable+'   /   eligible '+d.panelEligible+'   /   '+d.reason,
        'Core available   speed '+c.speed+'   RPM '+c.rpm+'   gear '+c.gear,
        'Layers created '+d.created+'/'+d.expected+'   shown '+d.shown+'   /   target shown '+d.targetShown];
    Object.keys(d.targets).forEach(n=>{
        const t=d.targets[n];
        list.push(n+'   '+(t.w&&t.h?t.w+' x '+t.h:'invalid size')+'   '+t.state+'   /   '+t.owner+'   /   subscription '+t.rendering+(t.disabled?'   disabled':t.restriction!=='unknown'?'   '+t.restriction:''));
    });
    return list.concat(['Last rejection   '+d.rejection+'   /   refusals '+d.refusals,
        'Shown / events   target '+d.targetAcks+'/'+d.targetEvents+'   layer '+d.layerAcks+'/'+d.layerEvents,
        'Last complete frame queued   '+(d.lastFrame?d.lastOutput+' '+new Date(d.lastFrame).toISOString():'none'),
        'Last fully acknowledged layer set   '+(d.lastAck?new Date(d.lastAck).toISOString():'none'),
        'Renderer acknowledgements cannot confirm physical visibility.']);
}
module.exports={withSubscriptions,parse,generation,target,block,classify,selector,core,clean,lines,designs};
