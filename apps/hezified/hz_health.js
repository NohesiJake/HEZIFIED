'use strict';
// Presentation only. Consume existing application snapshots without opening
// providers, adding timers, reading vehicle measurements or persisting data.
const Cluster = require('./hz_cluster_diag');
const Dme = require('./hz_dme_channels');
const colour = {normal:'#4ade9d', limited:'#ffbd71', error:'#ff7078', unknown:'#a0afc3'};
const blue='#71c9ff', white='#f4f8ff', dim='#bed1e6', card='#102341';
const tabs = [['system','System Health'],['signal','Signal Health'],['help','Help']];
const quantity = (n,one,many) => n+' '+(n===1?one:many || one+'s');
const duration = ms => {
    if (!Number.isFinite(ms) || ms<0) return 'Unknown';
    if (ms<1000) return Math.floor(ms)+' ms';
    if (ms<60000) return (ms/1000).toFixed(1)+' s';
    return Math.floor(ms/60000)+' min '+Math.floor(ms/1000%60)+' s';
};
function time(ms) {
    return Number.isSafeInteger(ms) && ms>0 && ms<=8640000000000000 ?
        new Date(ms).toISOString().slice(11,19)+' UTC':'Not recorded';
}
const dimensions=s=>s && Number.isInteger(s.w) && Number.isInteger(s.h) && s.w>0 && s.h>0 && s.w<=8192 && s.h<=8192 ?
    s.w+' × '+s.h:'Unknown';
const phases={
    stalled:['Renderer link delayed','Frames pending. Check cluster-render','limited'],
    shown:['Renderer reports shown','Verify on the physical display','normal'],
    menu:['Waiting for selection','Pick the widget in the BMW cluster menu','limited'],
    off:['Off','Choose a display in Settings'],
    stopped:['Stopped','Check active status and Stop All','limited'],
    priority:['BMW has priority','Wait for factory content to clear','limited'],
    occupied:['Display in use','Check other display apps while parked','limited'],
    signals:['Missing data','Check speed, RPM and gear in Signal Health','limited'],
    submitted:['Awaiting display','Frame queued. Check Cluster Diagnostics.','limited'],
    suspended:['Suspended','Wait for display priority to clear','limited'],
    incompatible:['Unsupported renderer protocol','Check the renderer version in Store','error'],
    quarantine:['Renderer protection active','Wait for the next normal ignition cycle','limited'],
    missing:['Client unavailable','Check the application package','error'],
    unsupported:['Not offered','Check targets in Cluster Diagnostics'],
    unavailable:['Temporarily unavailable','Wait for a new target state','limited'],
    failed:['Renderer error','Check Cluster Diagnostics before retrying','error'],
    invalid:['Invalid target','Check size and state in Diagnostics','error'],
    conflict:['Platform mismatch','Use Restore factory display','error'],
    blocked:['Output blocked','Check target ownership in Diagnostics','limited'],
    recovery:['Reconnecting','Wait for the renderer','limited'],
    discovering:['Checking targets','Waiting for the renderer','limited'],
    available:['Available','Waiting for a layer request','limited'],
    registered:['Layer requested','Waiting for a frame','limited'],
    connecting:['Connecting','Waiting for the renderer','limited'],
    waiting:['Waiting','Check Cluster Diagnostics','limited']
};
const unknown=['Unknown','No current status'];
const fieldMap=[
    ['rpm','Engine RPM','statusEngineSpeed2'],['speed','Road speed','statusCarSpeed2'],
    ['gear','Gear','statusGearboxDrive'],['stage','Selector position','statusGearboxDrive'],
    ['gearMode','Drive program','statusGearboxDrive'],['throttle','Throttle','AngleAcceleratorPedal'],
    ['brakeOn','Brake pedal','StabilizationManagement'],['oil','Oil temperature','statusEngineTemperature'],
    ['coolant','Coolant','statusEngineTemperature'],['gearbox','Transmission oil','basicDataSet'],
    ['iat','Intake air'],['ambient','Outside air','ExteriorTemperature'],
    ['boost','Selected boost'],['boostFes','Sport display boost','statusSwitchDriveDynamicSport2'],
    ['boostDme','Engine boost'],['boostTarget','Target pressure (gauge)'],['boostActual','Actual pressure (gauge)'],
    ['boost2','Second boost sensor'],['lambda','Lambda / AFR'],['ethanol','Ethanol'],
    ['mapAbs','Manifold absolute'],['atmosphere','Barometric pressure'],['boostDelta','Boost deviation'],
    ['maf','Mass air flow'],['stft1','Short trim bank 1'],['stft2','Short trim bank 2'],
    ['ltft1','Long trim bank 1'],['ltft2','Long trim bank 2'],['lambdaCmd','Commanded mixture'],
    ['lpfp','LPFP'],['hpfp','HPFP Actual'],['timing','Ignition timing'],
    ['powerPct','Power share','statusVehicleDynamicEngine'],['torquePct','Torque share','statusVehicleDynamicEngine'],
    ['torque','Engine torque','statusActualValueTorque2'],['powerCalc','Calculated power'],
    ['gLat','Lateral force','statusLateralAccelerationMassCenter'],
    ['gLong','Longitudinal force','statusLongitudinalAccelerationMassCenter'],
    ['loadActual','Engine load'],['loadTarget','Target load'],['misfire','Misfires'],
    ['splitRear','Rear torque share','basicDataSet'],['awd','Drive system','statusMSystem'],
    ['awdQual','Drive qualifier','statusMSystem'],['lmvFront','Front torque'],
    ['egs','Gearbox diagnostic'],['gearGuess','Calculated gear'],['program','Gear program','dataDisplayGearbox'],
    ['batteryVoltage','Battery voltage'],['oilPressure','Oil pressure'],['portDuty','Port injector duty'],
    ['cylinderCorrections','Cylinder corrections'],['knock','Knock status'],['knockRetard','Mean knock retard']
];
for (const wheel of ['FL','FR','RL','RR']) {
    fieldMap.push(['t'+wheel,wheel+' tire temperature','statusTyreTemperature'],
        ['p'+wheel,wheel+' tire pressure','statusTyrePressure'],['pt'+wheel,wheel+' pressure target','statusTargetTyrePressure']);
}
const stateNames={VALID:'Fresh',STALE:'Stale',UNAVAILABLE:'Unavailable',INVALID:'Invalid',
    UNSUPPORTED:'Unsupported',ESTIMATED:'Estimated'};
const subscriptionNames={subscribed:'Subscribed',inactive:'Inactive',starting:'Starting',retrying:'Retrying',
    cooldown:'Waiting to retry',failed:'Setup failed'};
const lookup=(table,key)=>typeof key==='string' && Object.prototype.hasOwnProperty.call(table,key)?table[key]:'Unknown';
function signals(m) {
    const byField=Object.create(null),fresh=m.freshness || {};
    for(const sub of Array.isArray(m.signals)?m.signals:[]) {
        if(sub && Array.isArray(sub.fields)) for(const name of sub.fields) byField[name]=sub;
    }
    return fieldMap.map(([key,label,field])=>{
        const meta=fresh[key] || {};
        const engineInput=key==='throttle' && ['Engine pedal','Throttle plate sensor'].includes(meta.source);
        const row=engineInput?null:byField[field];
        if(key==='throttle' && (engineInput || meta.source==='Accelerator pedal'))label=meta.source;
        if(key==='iat' && meta.source==='Charge air cooler')label=meta.source;
        const age=meta.ageMs, seen=Number.isFinite(age) && age>=0;
        const status=m.status==='Inactive'?'Inactive':lookup(stateNames,meta.status);
        // A missing approval is not a renderer fault or a slow provider.
        if(key==='ethanol' && status==='Unsupported' && meta.source==='DME / OBD candidates')
            return {label,support:'Engine only',status:'Refused',age:'--',subscription:'Tuner unknown',poll:'--',tone:'limited'};
        if(meta.source==='No reader' && status==='Unavailable')
            return {label,support:'No reader',status:'Unavailable',age:'--',subscription:'Not implemented',poll:'Off',tone:'limited'};
        if(Dme.fields.includes(key) && (status==='Unsupported' || (status==='Unavailable' && meta.source==='Qualification disabled')))
            return {label,support:'Unqualified',status,age:'--',subscription:'DME checks off',poll:'Off',tone:'limited',gated:true};
        if(Dme.fields.includes(key) && status==='Unavailable' && meta.source==='DME capacity')
            return {label,support:'Limited',status,age:'--',subscription:'No spare time',poll:'Off',tone:'limited',capacity:true};
        // A provider can be online without supplying this specific field.
        const support=status==='Unsupported'?'Unsupported':status==='Estimated'?'Calculated':
            (seen && (status==='Fresh'||status==='Stale'))?'Observed':'Unknown';
        const subscription=m.status==='Inactive'?'Inactive':row?row.state==='subscribed' && row.available===false?'Provider offline':
            lookup(subscriptionNames,row.state):'Unknown';
        const poll=m.status==='Inactive'?'Unknown':row && Number.isFinite(row.pollMs) && row.pollMs>0 ? duration(row.pollMs):
            row && row.state==='subscribed'?'Event driven':'Unknown';
        const tone=status==='Invalid'||subscription==='Setup failed'?'error':
            status==='Stale'||status==='Estimated'||subscription==='Provider offline'||subscription==='Waiting to retry'?'limited':
            status==='Fresh' && seen?'normal':'unknown';
        return {label,support,status,age:status==='Inactive'?'Unknown':duration(age),subscription,poll,tone};
    });
}
function system(m) {
    const d=Cluster.clean(m.cluster), dbg=m.debug||{}, metrics=dbg.metrics||{}, counts=dbg.counts||{};
    const states=Object.keys(m.freshness||{}).map(k=>m.freshness[k]).filter(Boolean);
    const good=states.filter(s=>s.status==='VALID' && Number.isFinite(s.ageMs) && s.ageMs>=0).length;
    const status=['Live','Inactive','Partially available','Reconnecting','Disconnected','Initializing',
        'Waiting for vehicle data'].includes(m.status)?m.status:'Unknown';
    const live=status==='Live' && good>0;
    const last=Math.max(m.recovery||0,d.lastRecovery);
    const errors=counts.ERROR+counts.CRITICAL;
    const known=Number.isSafeInteger(errors) && Number.isSafeInteger(counts.WARNING);
    const samples=metrics.samples>0 && Number.isFinite(metrics.median) && Number.isFinite(metrics.p95);
    const phasesFor=p=>status==='Inactive'?['Inactive','Turn on HEZIFIED in Quick settings']:
        p==='shown' && !d.connected?unknown:phases[p]||unknown;
    const targets=Object.keys(d.targets);
    const conflict=d.phase==='occupied' || d.hudPhase==='occupied' || targets.some(k=>d.targets[k].owner==='competing');
    const blocked=d.phase==='priority'||d.hudPhase==='priority'||targets.some(k=>d.targets[k].owner==='factory');
    const screen=dimensions(m.screen);
    const platform=['ID7','ID8'].includes(m.platform)?m.platform:'Unknown';
    return [
        ['Vehicle data',status,quantity(good,'fresh field')+'  /  Open Signal Health',live?'normal':status==='Inactive'||status==='Unknown'?'unknown':'limited'],
        ['Platform and screen',platform+'   '+screen,'App surface   '+dimensions(m.surface)],
        ['App uptime',duration(m.uptime),'Initialized   '+time(m.initializedAt)],
        ['Last recovery attempt',time(last),d.retries+' manual / '+d.layerRetries+' layer / '+quantity(d.reconnects,'reconnect')],
        ['Frame time',samples?metrics.median+' ms median':'No samples',
            samples?'p95   '+metrics.p95+' ms   /   '+metrics.samples+' frames':'Check debug logging'],
        ['App resources',dbg.heap>0?dbg.heap+' MiB heap':'Heap unknown',
            Number.isSafeInteger(m.timers)?quantity(m.timers,'tracked app timer'):'Timer count unavailable'],
        ['Software events',known?quantity(errors,'error')+'   /   '+quantity(counts.WARNING,'warning'):'Unknown',
            errors||counts.WARNING?'Advanced > Developer & Support':'Current session',errors>0?'error':counts.WARNING>0?'limited':'unknown'],
        m.readFailure?['Settings','Settings locked','Unreadable file. Keep it for recovery.','error']:
            m.memoryOnly?['Settings','Temporary settings','Changes will not be saved.','limited']:
            m.writeFailure?['Settings','Changes not saved','Check storage before restarting.','error']:
            m.historyFailure?['Settings','History not saved','Check available storage.','error']:
            m.invalidCurrentKey?['Settings','Current value corrected','Setting: '+m.invalidCurrentKey,'limited']:
            m.invalidHistoryKey?['Settings','History value corrected','Snapshot: '+m.invalidHistoryKey,'limited']:
        ['Settings',m.settingsIssue?'Review settings':m.settingsIssue===false?'No issue reported':'Unknown',
            m.settingsIssue?'Check Advanced > System > Kit settings':'See Help for restoration',m.settingsIssue?'limited':'unknown'],
        ['Cluster renderer',status==='Inactive'?'Inactive':d.connected?'Connected':d.phase==='incompatible'?'Incompatible':d.phase==='quarantine'?'Protection active':d.phase==='missing'?'Client missing':d.phase==='failed'?'Unavailable':
            d.phase==='off'?'Off':d.client?'No connection':'Unknown',
            d.phase==='quarantine'?'Wait for the next normal ignition cycle':!d.connected && status!=='Inactive' && d.phase!=='off'?'Check cluster-render 0.9.11 or 0.9.12 in Store':
                targets.length?quantity(targets.length,'target')+'   /   Cluster Diagnostics':'See Settings > Cluster > Diagnostics',
            status==='Inactive'?'unknown':d.connected?'normal':(d.phase==='failed'||d.phase==='missing'||d.phase==='incompatible')?'error':'unknown'],
        ['Cluster',...(d.requestedTarget==='hud'?['Off','Only the HUD was requested']:phasesFor(d.phase))],
        ['Head-up display',...phasesFor(d.hudPhase)],
        ['Display priority',conflict?'Other owner detected':blocked?'Factory priority':targets.length?'No conflict reported':'Unknown',
            conflict?'Check other display apps':blocked?'Wait for BMW content to clear':'Shared renderer clients may be hidden',
            conflict||blocked?'limited':'unknown']
    ];
}
// Static guidance avoids reading the settings store or inspecting other apps.
function setup(model) {
    const d=Cluster.clean(model.cluster);
    if (!model.cluster || model.status==='Inactive' || d.phase==='off' || d.held)
        return 'Cluster and HUD need cluster-render 0.9.11 or 0.9.12 in Store.';
    if (d.phase==='quarantine') return 'Renderer paused until the next normal ignition cycle.';
    if (d.connected) return 'Connected. Verify cluster-render 0.9.11 or 0.9.12 in Store.';
    if (d.phase==='missing') return 'Renderer client missing. Check the HEZIFIED package.';
    return 'No renderer link yet. Check cluster-render 0.9.11 or 0.9.12 in Store.';
}
const help=[
    ['Getting started','While parked, check Quick settings > HEZIFIED active.',
        'Dashes mean no reading. See Signal Health for details.'],
    ['Dashboard customization','Choose a layout in Settings > Appearance.',
        'Use Driver profiles to save your layout and colors.'],
    ['Selecting a cluster design',setup,
        'In Settings > Cluster, enable the widget and pick a design.'],
    ['iDrive 7','Try the compact map widget first. The panel is experimental.',
        'The 1920 × 720 panel needs speed, RPM and a known gear.'],
    ['iDrive 8','Pick the widget in the BMW instrument cluster widget menu.',
        'Start with Compact. BMW controls when it appears.'],
    ['Head-up display','Enable the HUD in Settings > HUD. Check Cluster > Diagnostics.',
        'BMW content has priority. Wait for calls and navigation to clear.'],
    ['Missing measurements','Open Signal Health. Look for stale or unavailable fields.',
        'A connected service can still be waiting for data.'],
    ['Widget missing?','Settings > Cluster > Diagnostics > Why no widget?',
        'Check Stop All and display priority before choosing Retry.'],
    ['Other display apps','Turn off HEZIFIED active in Quick settings to pause only this app.',
        'If another app is using the display, wait for it to finish.'],
    ['Software reports','Advanced > Developer & Support > Quick Report shows a QR code.',
        'Choose Cluster Report for display issues or Full Software Report for history.'],
    ['Restore settings','Open Advanced > Appearance for layout and presentation resets.',
        'Advanced > System > Kit settings provides history and reset options.'],
    ['Return to the factory display','Select Settings > Cluster > Restore factory display.',
        'While parked, verify that the original instruments and HUD return.'],
    ['Dashboard designer','Choose Vector or Halo and a corner. Set the reading, units and color.',
        'Save & use changes your dash. Save a copy in Driver profiles.'],
    ['Display markers','The upper marker is a percentage of the gauge scale.',
        'It only highlights the reading. Factory warnings still have priority.'],
    ['Dependencies','In Store check MGU Inputgate 1.1.0 or later for controls.',
        'Only a renderer response confirms a link. Check the display separately.'],
    ['Signal Health','Stale means a reading expired. Invalid means it failed a check.',
        'Unavailable means there is no current sample. Never read -- as zero.'],
    ['Oil pressure and knock','These need verified engine computer (DME) software.',
        'Unqualified means checks are off. No setting enables them.'],
    ['Oil pressure','Needs paired oil and air pressure less than a second old.',
        'No low-pressure alarm here. Follow factory warnings.'],
    ['Knock status','SET is a sampled flag. It does not rate severity.',
        'CLR can miss brief events. -- means unavailable.'],
    ['Mean knock retard','KR AVG is the signed mean across cylinders in degrees.',
        '0.0° cannot rule out retard on one cylinder.'],
    ['Units and alerts','Choose USA, Metric or custom units in Quick settings > Measurements.',
        'Unit changes keep the same physical warning thresholds.'],
    ['Air and fuel','AFR EQ is gasoline-equivalent AFR, lambda × 14.7.',
        'ETHANOL is the engine reading. External sensors are separate.'],
];
function draw(cv,state,lay,model,render,close) {
    const W=lay.W||1600, top=(lay.top==null?44:lay.top)+10, end=(lay.bottom||512)-8;
    const left=24, right=W-left, width=right-left, Y=top+58, foot=end-42, h=foot-Y-10;
    const tab=tabs.some(t=>t[0]===state.tab)?state.tab:'system';
    const resize=(s,n,w,o)=>Math.max(11,Math.min(n,Math.floor(n*w/Math.max(1,cv.textWidth(s,n,o)))));
    function text(s,x,y,size,c,w,bold) {
        const o=bold?{font:'bold'}:{};
        s=String(s);
        const n=resize(s,size,w,o);
        if(cv.textWidth(s,n,o)>w) {
            while(s.length>1 && cv.textWidth(s+'...',n,o)>w)s=s.slice(0,-1);
            s+='...';
        }
        cv.text(s,x,y,n,c,o);
    }
    function button(key,label,x,y,w,fn,selected) {
        cv.roundRect(x,y,w,41,5,selected?'#075b9e':card);
        if(selected)cv.fillRect(x+9,y+38,w-18,3,blue);
        text(label,x+16,y+27,18,white,w-32,true);
        cv.target(x+(lay.offX||0),y,w,41,fn,'health.'+key,5,0,null,!!selected);
    }
    const bw=Math.min(185,(width-470)/4),titleWidth=width-bw*4-42;
    const version=/^\d+\.\d+\.\d+$/.test(model.version)?model.version:'';
    const build=/^(?:0\.5\.4-DEV06|0\.5\.3-DEV05|0\.5\.2-DEV04|0\.5\.1-DEV03|0\.5\.0-DEV0[12]|0\.4\.2-R02-LAB|\d{1,2}\.\d{1,2}\.\d{1,2}(?:-beta\.\d{1,4}|-R\d{2})?)$/.test(model.build)?model.build:'unknown';
    text('HEZIFIED  '+version+'   /   BUILD  '+build,left,top+28,19,blue,titleWidth,true);
    tabs.forEach(([key,name],i)=>button(key,name,right-(4-i)*(bw+10)+10,top,bw,()=>{
        state.tab=key;state.offset=0;return render();
    },tab===key));
    button('back','Back',right-bw,top,bw,close,false);
    if(tab==='system') {
        const gap=10,w=(width-gap*3)/4,ch=(h-2*gap)/3;
        system(model).forEach(([name,value,hint,tone],i)=>{
            const x=left+(i%4)*(w+gap), y=Y+Math.floor(i/4)*(ch+gap), c=colour[tone]||colour.unknown;
            cv.roundRect(x,y,w,ch,6,card);cv.fillRect(x,y+6,3,ch-12,c);
            cv.circle(x+w-19,y+ch*.22,4,c);
            text(name.toUpperCase(),x+16,y+ch*.25,Math.min(15,ch*.18),dim,w-51,true);
            text(value,x+16,y+ch*.56,Math.min(24,ch*.27),tone==='limited'||tone==='error'?c:white,w-32,true);
            text(hint,x+16,y+ch*.84,Math.min(16,ch*.18),dim,w-32);
        });
        ['Normal','Limited','Problem','Unknown or informational'].forEach((name,i)=>{
            const x=left+[0,135,270,410][i];
            cv.circle(x+5,foot+21,5,colour[['normal','limited','error','unknown'][i]]);
            text(name,x+18,foot+27,16,dim,250);
        });
        text('See Help for setup and recovery steps.',right-380,foot+27,16,dim,380);
        return;
    }
    const isHelp=tab==='help', list=isHelp?help.map(item=>item[1]===setup?[item[0],setup(model),item[2]]:item):signals(model);
    const per=isHelp?4:Math.max(4,Math.min(10,Math.floor((h-32)/33)));
    const pages=Math.ceil(list.length/per);
    const page=Number.isInteger(state.offset)?Math.max(0,Math.min(pages-1,state.offset)):0;
    const slice=list.slice(page*per,(page+1)*per);
    if (isHelp) {
        const w=(width-12)/2,ch=(h-12)/2;
        slice.forEach(([name,a,b],i)=>{
            const x=left+(i%2)*(w+12),y=Y+Math.floor(i/2)*(ch+12);
            cv.roundRect(x,y,w,ch,6,card);
            text(name,x+20,y+ch*.29,23,blue,w-40,true);
            text(a,x+20,y+ch*.57,19,white,w-40);
            text(b,x+20,y+ch*.79,18,dim,w-40);
        });
    } else {
        const fields=[0,.235,.375,.53,.65,.86,1],rh=(h-32)/per;
        const cell=(s,j,y,size,c,b)=>text(s,left+width*fields[j]+(j===0?18:8),y,size,c,
            width*(fields[j+1]-fields[j])-26,b);
        ['SIGNAL','SUPPORT','DATA','AGE','SUBSCRIPTION','POLL INTERVAL'].forEach((v,j)=>cell(v,j,Y+20,15,blue,true));
        slice.forEach((row,i)=>{
            const y=Y+32+i*rh,c=colour[row.tone];
            cv.fillRect(left,y,width,rh-2,i%2?'#0c1e35':card);
            cv.fillRect(left,y+4,3,rh-10,c);
            [row.label,row.support,row.status,row.age,row.subscription,row.poll].forEach((s,j)=>
                cell(s,j,y+rh*.65,18,j===2?c:j===0?white:dim,j===0 || j===2));
        });
    }
    const hint=slice.some(row=>row.capacity)?'Other readings take priority. No time for a fresh DME sample.':
        slice.some(row=>row.gated)?'Unqualified engine software keeps these checks off. See Help for oil pressure and knock.':
        'Poll intervals are configured checks. Event delivery and actual sample rates vary.';
    text(isHelp?'Read while parked.':hint,
        left,foot+27,16,dim,width-450);
    text((page+1)+' / '+pages,right-393,foot+27,17,white,80,true);
    const move=n=>()=>{state.offset=page+n;return render();};
    if(page>0)button('prev','Previous',right-300,foot,145,move(-1));
    if(page+1<pages)button('next','Next',right-145,foot,145,move(1));
}
module.exports={draw,signals,system};
