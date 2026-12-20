'use strict';
const ChannelPolicy=require('./hz_channel_policy');
const SettingsAccess=require('./hz_settings_access');
const Units=require('./hz_units');
const Powertrain=require('./hz_powertrain');

/**
 * qm_settings.js - the Queensland Motorsport settings page: the app's settings (app.json, through the kit's
 * Settings: schema, shown, display, set) in the app's own look, opened from the page menu's SETTINGS.
 *
 *   Groups down the left; the open group's settings as cards on the right, a page of them at a time (‹ ›).
 *   A card: tap the left part for the previous value, the rest for the next (a switch just flips).
 *   Ambient light: the colours as swatches, a tap picks one and shows it in the cabin for a few seconds.
 *   Datalogger: the channels to record as switches (the logger's own list), with the logger's settings.
 *   System: "Kit settings" opens the kit's own list (settings history, QR log, reset).
 *
 *   drawSettings(cv, t, G, ui, lay)
 *     ui = { settings, state: { group, page }, logger, ambient, openKit() }, lay = { W, bottom, offX }
 */
const GOLD = '#7dccff', CREAM = '#f4f8ff', DIM = '#aec3da', CARD = '#101d30';

/** Which group each setting is in (app.json's own "group", else this), in the order shown. */
const ORDER = ['Display', 'Units', 'Engine & gauges', 'Exhaust & Tune', 'Steering wheel', 'Running on the car', 'Datalogger', 'Pull Report', 'Cluster & HUD', 'Ambient light', 'Cabin light', 'Tiles', 'Fuel mix', 'System'];
const GROUP_OF = {
    page: 'Display', theme: 'Display', Screen: 'Display',
    tempUnit: 'Units', pressUnit: 'Units', speedUnit: 'Units', powerUnit: 'Units', torqueUnit: 'Units',
    engine: 'Engine & gauges', redline: 'Engine & gauges', rpmScale: 'Engine & gauges', boostMax: 'Engine & gauges', boostSource: 'Engine & gauges',
    maxPower: 'Engine & gauges', powerSource: 'Engine & gauges', maxTorqueKgm: 'Engine & gauges', coldZone: 'Engine & gauges', oilWarn: 'Engine & gauges',
    peaks: 'Engine & gauges', peakHold: 'Engine & gauges', programSteady: 'Engine & gauges', xdrive: 'Engine & gauges',
    flexBlend: 'Fuel mix', tankSize: 'Fuel mix', e85Share: 'Fuel mix', pumpShare: 'Fuel mix',
    layout: 'System', renderer: 'System', hezifiedActive: 'System', advanced: 'System', speedRate: 'System',
};
/**
 * The ambient menu's numbered colours as swatches: a typical BMW order, only a guide (which colour a number is
 * depends on the car), so a tap also shows the real one in the cabin.
 */
const SWATCH = ['#ff8a1e', '#ffd21e', '#8ee03c', '#28d7a0', '#2ec9ff', '#2f6bff', '#8a52ff', '#d24bff', '#ff4fa3', '#ff2a2a', '#c8874a', '#f4f4f4'];
// Choose high-contrast ink once, outside the drawing loop.
const SWATCH_INK = SWATCH.map(colour => {
    const lin = colour.slice(1, 7).match(/../g).map((c) => { const v = parseInt(c, 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return lum > 0.179 ? '#000000' : '#ffffff';
});

// The short menu is a view of the same settings. Never reset a hidden preference.
const SIMPLE = {
    'Quick settings': ['hezifiedActive','playLayout','units','portInjection','flexBlend','help'],
    'Appearance': ['playLayout','appearanceAccent','profiles','studio','layoutPreview','help'],
    'Cluster': ['cluster','clusterWidget','clusterTheme7','clusterDesign','clusterMode','clusterSize','clusterDetails','factory'],
    'HUD': ['cluster','hud','hudShift','hudBoost','hudTemps','help'],
    'Lighting':['ambientBoost','cabinMode','lightsEnable'],
    'Steering wheel':['wheelHold','wheelAction','wheelHoldMs','wheelMapA','wheelMapB'],
    'Recording':['logAuto','pullCoach','pullPopup','logQuality'],
    'Car & safety': ['hezifiedActive','stopAll','signal','help']
};
const SHORT_LABEL = {
    clusterWidget:'Cluster widget', clusterMode:'When to show', clusterDesign:'Widget design',
    clusterTheme7:'Cluster theme', clusterSize:'Widget size', hud:'Head-up display (experimental)',
    hudShift:'Shift light', hudBoost:'Boost', hudTemps:'Temperatures'
};
const SIMPLE_DESC = {
    'Quick settings':'Dashboard, units and fitted equipment',
    'Steering wheel':'Choose a shortcut for the Cancel key',
    'Lighting':'Light show is for private property only',
    'Recording':'Capture settings and observed channels',
    'Appearance':'Customize your dashboard or load a driver profile',
    'Cluster':'Choose what appears behind the steering wheel',
    'HUD':'Choose what appears on the windshield',
    'Car & safety':'Pause HEZIFIED or stop all supported apps'
};
const SHOWN = ['Quick settings', 'Appearance', 'Screen & units', 'Exhaust & tune', 'Steering wheel', 'Live view', 'Gauges', 'Page tiles', 'Cluster', 'HUD', 'Boost light', 'Cabin light', 'Light show', 'Recording', 'Fuel mix', 'Car & safety', 'System', 'Diagnostics', 'About HEZIFIED', 'Developer & Support'];
/** one line under each group's title: what is in it, in plain words */
const DESC = {
    'Quick settings': 'Everyday switches in one place',
    'Appearance': 'Cockpit, gauge selection, profile and shift lights',
    'About HEZIFIED': 'Application identity and source attribution',
    'Diagnostics': 'Session, display, freshness, performance and feedback',
    'Screen & units': 'Look, start page, units, screen',
    'Exhaust & tune': 'Exhaust flap, MHD maps, Max Cooling',
    'Steering wheel': 'Hold cruise Cancel for a shortcut',
    'Live view': 'Your car\'s turbo and port set-up',
    'Gauges': 'Redline, scales, power, torque, peaks',
    'Page tiles': 'Tiles on Thermals and Fuel & ignition',
    'Cluster': 'Choose the display, check delivery or return to BMW',
    'HUD': 'Head-up display (experimental)',
    'Boost light': 'Ambient light follows boost and revs',
    'Cabin light': 'Ambient colour, zones, modes',
    'Light show': 'Light shows · private property only',
    'Recording': 'Logger, auto-record, Pull Report',
    'Fuel mix': 'E85 blend calculator',
    'Car & safety': 'Stop all, OBD sharing, running apps',
    'System': 'HEZIFIED activity, health and kit settings',
};
const NEW_OF = {
    'Display': 'Screen & units', 'Screen': 'Screen & units', 'Units': 'Screen & units',
    'Engine & gauges': 'Gauges', 'Tiles': 'Page tiles', 'Live view': 'Live view',
    'Exhaust & Tune': 'Exhaust & tune', 'Steering wheel': 'Steering wheel',
    'Datalogger': 'Recording', 'Pull Report': 'Recording',
    'Ambient light': 'Boost light', 'Cabin light': 'Cabin light', 'Fuel mix': 'Fuel mix',
    'Running on the car': 'Car & safety', 'System': 'System',
};
const NEW_OF_KEY = {
    playLayout: 'Appearance', appearanceAccent: 'Appearance', displayProfile: 'Appearance',
    dashGaugePhantom: 'Appearance', dashGaugeApex: 'Appearance', dashGaugeVelocity: 'Appearance', dashGaugeStealth: 'Appearance', dashGaugeCircuit: 'Appearance',
    shiftIndicator: 'Appearance',
    hud: 'HUD', hudShift: 'HUD', hudBoost: 'HUD', hudTemps: 'HUD', hudLogo: 'HUD', hudGrow: 'HUD',
    obdShare: 'Car & safety', obdStopOthers: 'Car & safety', statsShare: 'Car & safety',
    lightsEnable: 'Light show', lightsRest: 'Light show', lightsBudget: 'Light show',
};
/** the everyday switches, in this order */
const QUICK = ['hezifiedActive','playLayout', 'clusterWidget','clusterTheme7', 'hud', 'arm', 'tuner', 'wheelHold', 'wheelAction', 'portInjection', 'ambientBoost', 'cabinMode', 'logAuto', 'pullCoach', 'speedUnit'];
/** shown only with "Show all settings" on */
const EXPERT = ['renderer', 'speedRate', 'layout', 'logoSweep', 'programSteady', 'peakHold', 'boostSource', 'powerSource', 'maxTorqueKgm', 'rpmScale',
    'platform', 'closeLimit', 'flapHandback', 'lightsRest', 'lightsBudget', 'clusterLayout', 'clusterBg', 'hudGrow', 'cabinOrder', 'cabinSpeed',
    'logAutoRpm', 'obdStopOthers', 'ambientFrom'];

let OFFX = 0;
const oldGroupOf = (s) => GROUP_OF[s.key] || GROUP_OF[s.group] || s.group || 'System';
const PRESENTATION = new Set(['displayProfile', 'dashGaugePhantom', 'dashGaugeApex', 'dashGaugeVelocity', 'dashGaugeStealth', 'dashGaugeCircuit', 'shiftIndicator']);
const PRO = require('./hz_pro');
for (const id of ['twinpro','racepro']) for (const prefix of PRO.fields) PRESENTATION.add(prefix+PRO.suffix(id));
const Studio=require('./hz_studio');
for(const id of Studio.layouts)for(const prefix of Studio.fields)PRESENTATION.add(prefix+Studio.suffix(id));
const layoutKeys = ['Phantom','Apex','Velocity','Stealth','Circuit','Drag','Twin','Trace'];
for (const suffix of layoutKeys) for (const prefix of ['dashAux','dashAccent','dashGauge']) PRESENTATION.add(prefix+suffix);
for (const k of ['appearanceAccent','dashTheme','dashIntro','dashMotion','traceChannel','traceWindow','coolantAlert','gearboxAlert','iatAlert']) PRESENTATION.add(k);
for (const k of ["secondaryAccent", "gaugeNeedle", "gaugeOutline", "rpmBarColor", "dashboardHighlight", "clusterHighlight", "shiftLow", "shiftMid", "shiftHigh", "startupStyle", "appearanceBackground", "clusterTheme", "shiftPattern", "shiftColorMode", "shiftIntensity"]) PRESENTATION.add(k);
for (const k of PRESENTATION) NEW_OF_KEY[k]='Appearance';
NEW_OF_KEY.logQuality='Recording';
const ClusterPage = require('./hz_cluster_page');
const parkNote = (ui,text) => SettingsAccess.lock(ui.settings) || (active(ui) && ui.presentationHint && ui.presentationHint()) || text;
const canEditPresentation = (ui) => active(ui) && typeof ui.presentationEdit === 'function' && ui.presentationEdit() === true;
const groupOf = (s) => (s.key === 'clusterWidget' || /^cluster|^popup|^boostFx$/.test(s.key) ? (NEW_OF_KEY[s.key] || 'Cluster') : NEW_OF_KEY[s.key] || NEW_OF[oldGroupOf(s)] || 'System');
const active = ui => ui.settings.get('hezifiedActive')!==false;
function setUser(ui,key,v) {
    if (key==='hezifiedActive' || active(ui)) return ui.settings.set(key,v,'user');
}
const expertHidden = (ui, s) => EXPERT.indexOf(s.key) >= 0 && !advancedView(ui);
function fit(cv, s, size, w, opt) {
    if (cv.textWidth(s, size, opt) <= w) return s;
    while (s.length > 3 && cv.textWidth(s + '...', size, opt) > w) s = s.slice(0, -1);
    return s + '...';
}
function target(cv, x, y, w, h, run, key, r, sl, mark, sel) { if (typeof cv.target === 'function') cv.target(x + OFFX, y, w, h, run, key, r == null ? 6 : r, sl, mark, sel); }
function panel(cv, x, y, w, h) {
    const k = 22;
    if (require('./qm_mglass').glass(cv, x, y, w, h, k)) return;     // M Sport: deep-blue glass
    cv.fill([[x, y], [x + w - k, y], [x + w, y + k], [x + w, y + h], [x + k, y + h], [x, y + h - k]], '#15171b');
    cv.fillRect(x, y, 96, 3, GOLD);
}
function arrowBtn(cv, x, y, s, dir, on, run, key) {
    cv.quad([[x + 8, y], [x + s + 8, y], [x + s, y + s], [x, y + s]], on ? '#2a2d33' : '#191b1f');
    const cx = x + s / 2 + 4, cy = y + s / 2, c = on ? CREAM : '#4a4e55';
    cv.polyline(dir < 0 ? [[cx + 5, cy - 9], [cx - 5, cy], [cx + 5, cy + 9]] : [[cx - 5, cy - 9], [cx + 5, cy], [cx - 5, cy + 9]], 3, c);
    if (on) target(cv, x, y, s + 8, s, run, key, 6, 8);
}
/** what a locked card waits on, e.g. "Needs Cluster widget: On" */
function needText(c) {
    const want = [].concat(c.s.when[c.pre.key])[0], o = (c.pre.options || []).find((q) => q[0] === want);
    return 'Needs ' + c.pre.label + ': ' + (o ? o[1] : want === true ? 'On' : String(want));
}
/** The cards of a group: settings, plus the logger's channels (Datalogger) and the kit's own list (System). */
function cards(ui, groupShown, probe, simple) {
    const st = ui.settings, out = [], quick = groupShown === 'Quick settings';
    let hidden = 0;
    const platform=groupShown==='Cluster'||quick?ClusterPage.platform(ui):'unknown';
    const keys = simple ? SIMPLE[groupShown] : quick ? QUICK : null;
    const schema = keys ? keys.map(k => (st.schema || []).find(x => x.key === k)).filter(Boolean) : (st.schema || []);
    schema.forEach((s) => {
        if (!ChannelPolicy.activeSetting(s.key) || s.key==='advanced') return; // available from the rail in every group
        if (simple) {
            if (quick && s.key==='clusterDesign' && platform==='ID7') return;
            if (s.key==='clusterTheme7' && platform!=='ID7') return;
            if (s.when && !Object.keys(s.when).every(k=>[].concat(s.when[k]).includes(st.get(k)))) {
                if (quick && s.key==='clusterDesign') out.push({kind:'diag',key:s.key,
                    label:'Widget design',value:'Turn on the cluster widget to choose a design'});
                return;
            }
            if (SHORT_LABEL[s.key]) s=Object.assign({},s,{label:SHORT_LABEL[s.key]});
        }
        if (/^(dash(Gauge|Accent|Aux)|pro[A-Z])/.test(s.key) && !s.key.toLowerCase().endsWith(st.get('playLayout'))) return;
        if ((s.hidden && !s.cockpitOnly) || (!keys && groupOf(s) !== groupShown)) return;
        if (s.key==='clusterTheme7' && (platform==='ID8'||(quick&&platform!=='ID7')))return;
        if (platform==='ID7' && /^(clusterMode|clusterLayout|clusterBg)$/.test(s.key)) return;
        if (s.key === 'statsShare') return;
        if (st.readFailure && s.key==='hezifiedActive') {
            out.push({kind:'diag',key:s.key,label:s.label,value:SettingsAccess.lock(st)});
            return;
        }
        if (!active(ui) && s.key!=='hezifiedActive' && s.key!=='stopAll') {
            if (!expertHidden(ui,s)) out.push({kind:'inactive',s});
            return;
        }
        // a setting that waits on another (app.json "when"): shown locked, saying which one to set first, so every
        // function can be found; a tap opens that one
        if (typeof st.shown === 'function' && !st.shown(s.cockpitOnly ? Object.assign({},s,{hidden:false}) : s)) {
            if (!s.when) return;
            const k = Object.keys(s.when)[0], pre = (st.schema || []).find((x) => x.key === k);
            if (pre && !expertHidden(ui, s)) out.push({ kind: 'locked', s, pre });
            else if (pre) hidden++;
            return;
        }
        if (!quick && expertHidden(ui, s)) { hidden++; return; }
        const group = quick ? '' : oldGroupOf(s);
        if (PRESENTATION.has(s.key) && !canEditPresentation(ui)) out.push({ kind: 'presentationLocked', s });
        else if (/Colour$/.test(s.key) && group === 'Ambient light') out.push({ kind: 'colour', s });
        else if (group === 'Cabin light' && /^cabin(Colour|Colour2|Dash|Doors|Floor|Console)$/.test(s.key)) {
            // only the colours the mode uses (colour 1, colour 2 for the fade, the four zones for zones)
            const m = ui.settings.get('cabinMode') || 'off';
            const use = s.key === 'cabinColour' ? /^(solid|breathing|fade|wave|flash|boost)$/.test(m) : s.key === 'cabinColour2' ? m === 'fade' : m === 'zones';
            if (use) out.push({ kind: 'colour', s, cabin: true });
        } else if (group === 'Cabin light' && s.key !== 'cabinMode' && s.key !== 'cabinXmas' && s.key !== 'cabinOrder' && (ui.settings.get('cabinMode') || 'off') === 'off') { /* off: only the mode (and the easter egg's switch) */ }
        else if (group === 'Cabin light' && s.key === 'cabinShift' && ui.settings.get('cabinMode') !== 'boost') { /* boost mode only */ }
        else if (group === 'Cabin light' && s.key === 'cabinSpeed' && /^(off|solid|zones|boost)$/.test(ui.settings.get('cabinMode') || 'off')) { /* moving modes only */ }
        else out.push({ kind: 'set', s });
    });
    const group = groupShown;
    if (probe) {
        if ((group==='Diagnostics' && (ui.support || ui.openHealth)) || group==='About HEZIFIED' || group==='System' || (group==='Recording' && ui.logger) || (group==='Car & safety' && ui.running)) return [true];
        if (hidden) out.push(true);
        return out;
    }
    if((group==='Screen & units'||quick)&&ui.openUnits)
        out.unshift({kind:'link',key:'units',label:'Measurements · '+Units.preset(st),value:'USA, Metric, Custom and performance splits'});
    if(group==='Appearance' && ui.openStudio){
        if(ui.presentationEdit()&&!SettingsAccess.lock(st))out.unshift({kind:'link',label:'Dashboard designer',value:'Vector and Halo · preview before saving',key:'studio'});
        else out.unshift({kind:'diag',key:'studio',label:'Dashboard designer',value:parkNote(ui,'Park before editing a dashboard')});
    }
    if (group==='Appearance' && ui.openProfiles)
        out.unshift({kind:'link',label:'Driver profiles',value:canEditPresentation(ui)?'Save, switch or restore your layout':parkNote(ui,'Park to edit profiles'),key:'profiles'});
    if ((group==='Appearance' || quick) && ui.openHealth)
        out.unshift({kind:'link',label:'Getting started',value:'Dashboard, cluster and missing data',key:'help'});
    if (group==='System' || group==='Diagnostics') {
        if (ui.openHealth) out.unshift(
            {kind:'link', label:'System Health', value:'Software and display status', key:'system'},
            {kind:'link', label:'Signal Health', value:'Data availability and freshness', key:'signal'},
            {kind:'link', label:'Help', value:'Setup and troubleshooting', key:'help'});
        const i=out.findIndex(c=>c.s && c.s.key==='hezifiedActive');
        if (i>0) out.unshift(out.splice(i,1)[0]);
    }
    if (quick && !simple && ui.deviceStatus) out.unshift({kind:'diag', label:'DEVICE STATUS', value:ui.deviceStatus()});
    if (group==='Cluster') {
        const order=['clusterWidget','clusterMode','clusterDesign','clusterSize','clusterTheme7','clusterGuide','boostFx'];
        const rank=c=>{const n=c.s?order.indexOf(c.s.key):-1; return n<0?order.length:n;};
        {   // Node 8 / V8 6.2 sorts more than 10 entries unstably: tie-break on the original index
            const dec=out.map((c,i)=>[c,i]).sort((p,q)=>rank(p[0])-rank(q[0])||p[1]-q[1]);
            dec.forEach((p,i)=>{out[i]=p[0];});
        }
        out.unshift({kind:'link',label:'Diagnostics',value:'Check the display and try again',key:'clusterDetails'},
            {kind:'link',label:'Restore factory display',value:'Return the cluster and HUD to BMW',key:'factory'});
    }
    if (group === 'Boost light' && active(ui) && ui.ambient && ui.ambient.state) out.unshift({ kind: 'status' });
    if (group === 'Cabin light') {
        const info=require('./hz_lighting').summary(active(ui)&&ui.cabin&&ui.cabin.snapshot?ui.cabin.snapshot():null,st.get('cabinKnown'));
        out.unshift({kind:'diag',label:'LIGHTS FOUND',value:info.count},{kind:'diag',label:'BODY MODULE',value:info.state});
        if(active(ui)&&ui.cabin)out.unshift({kind:'cabin'});
    }
    if ((group === 'Cluster' || group === 'HUD') && ui.cluster) out.unshift({ kind: 'cluster' });

    if (simple && group==='HUD' && st.get('hud')!=='on' && ui.openHealth)
        out.push({kind:'link',key:'help',label:'Display help',value:'Setup and troubleshooting'});
    // the steering-wheel shortcut's line just before its settings, once it is on
    if (group === 'Steering wheel' && ui.wheel && ui.settings.get('wheelHold') && ui.settings.get('wheelHold') !== 'off') {
        const i = out.findIndex((c) => c.s && c.s.key === 'wheelHold');
        out.splice(i < 0 ? out.length : i + 1, 0, { kind: 'wheel' });
    }
    // Running on the car (qm_running.js): Stop all's state first, then every app and tool, running ones first
    if (simple && group==='Car & safety' && ui.openHealth) {
        out.push({kind:'link',label:'Signal Health',value:'Check missing readings',key:'signal'},
            {kind:'link',label:'Help',value:'Setup and troubleshooting',key:'help'});
    }
    if (!simple && group === 'Car & safety' && active(ui) && ui.running) {
        out.unshift({ kind: 'runhead' });
        const r = ui.running();
        r.apps.forEach((it) => out.push({ kind: 'run', it, tool: false }));
        r.tools.forEach((it) => out.push({ kind: 'run', it, tool: true }));
    }
    if (group === 'Recording' && active(ui) && ui.logger) {
        ui.logger.allChannels().forEach((c) => out.push({ kind: 'chan', key: c[0], label: (ui.powertrain?Powertrain.group(c[0])+' / ':'Record ') +
            (c[0]==='lambda'?'O2 sensor 1 (raw ratio in CSV)':c[1]) }));
    }
    if (group === 'System' && active(ui) && ui.openKit) out.push({ kind: 'kit' });
    if (group === 'Appearance' && active(ui)) {
        if (!simple) out.splice(2, 0, { kind: 'layoutReset' }, { kind: 'currentReset' }, { kind: 'presentationReset' });
        if (ui.previewDashboard) out.push(simple
            ? {kind:'link',key:'layoutPreview',label:'Preview dashboard',value:'Open the selected layout'}
            : {kind:'layoutPreview'});
    }
    if (group === 'About HEZIFIED') out.push({ kind: 'about' });
    if (group === 'Diagnostics' && ui.support) {
        const d = ui.support();
        const outputs = ui.clusterDiagnostics && ui.clusterDiagnostics();
        const cluster = outputs && outputs.requestedTarget==='hud' ? 'off' : outputs && outputs.phase;
        out.push(
            {kind:'diag', label:'BUILD', value:d.version + ' / ' + d.build},
            {kind:'diag', label:'SESSION', value:d.session},
            {kind:'diag', label:'LAYOUT / PROFILE', value:d.layout + ' / ' + d.profile},
            {kind:'diag', label:'CENTER GPU', value:d.renderer},
            {kind:'diag', label:'CLUSTER / HUD', value:(cluster || 'unknown') + ' / ' + (outputs && outputs.hudPhase || 'unknown')},
            {kind:'diag', label:'FRESHNESS', value:'Valid '+d.freshness.VALID+' · Stale '+d.freshness.STALE},
            {kind:'diag', label:'UNAVAILABLE / INVALID', value:String(d.freshness.UNAVAILABLE)+' / '+d.freshness.INVALID},
            {kind:'diag', label:'PERFORMANCE', value:d.performance.frames+' frames · '+d.performance.averageMs+' ms avg'},
            {kind:'diag', label:'RECENT ERROR CATEGORIES', value:d.recent.slice(-3).join(' / ') || 'None'},
            {kind:'diag', label:'INPUT GATE / SDK', value:'Required · actual dependencies unverified'},
            {kind:'feedback', label:'SAVE LOCAL BETA FEEDBACK',value:ui.feedbackStatus()});
    }
    if (group==='Diagnostics' && advancedView(ui) && ui.powertrain) {
        for(const r of Powertrain.rows)if(!ui.powertrain.allows(r.id))
            out.push({kind:'diag',label:r.label,value:'No supported sample this session'});
        const slots=require('./hz_slots');
        for(const id of ['ethanol','oilPressure','knock','batteryVoltage','portDuty','cylinderCorrections','boostDelta']){
            if(id==='ethanol'&&ui.powertrain.options('dashGauge',['ethanol']).includes(id))continue;
            out.push({kind:'diag',label:slots.titles[id],value:slots.reasons[id]});
        }
        out.push({kind:'diag',label:'Pull report',value:'Needs fresh driver pedal at or below 40%. Plate excluded.'});
    }
    if (simple) {
        const rank=c=>keys.indexOf(c.s ? c.s.key : c.key || c.kind);
        out.sort((a,b)=>rank(a)-rank(b));
    }
    return out;
}

function drawSwitch(cv, x, y, on) {
    cv.roundRect(x, y, 56, 28, 14, on ? GOLD : '#30343b');
    cv.circle(on ? x + 42 : x + 14, y + 14, 10, on ? '#111111' : '#9ea2a9');
}

function selectGroup(S, group) {
    S.group=group; S.page=0; S.pick=null; S.pickPage=0; S.tryMode=false;
    S.clusterHelp=false; S.clusterDetails=false; S.clusterAction='';
    S.debugLines=null; S.clearUntil=0; S.confirmResetUntil=0;
}

// A locked or inactive app still needs navigation to support and recovery.
// In that case change only the menu, never write to the settings store.
function advancedView(ui) {
    const saved=ui.settings.get('advanced')===true;
    if (typeof ui.state.localMenu==='boolean' && active(ui) && !SettingsAccess.lock(ui.settings)) {
        delete ui.state.localMenu;
        if (!saved && !SIMPLE[ui.state.group]) selectGroup(ui.state,'Quick settings');
    }
    return typeof ui.state.localMenu==='boolean' ? ui.state.localMenu : saved;
}

function drawSettings(cv, t, G, ui, lay) {
    lay = lay || {};
    OFFX = lay.offX || 0;
    const st = ui.settings, S = ui.state, W = lay.W || 1600, top = G.TOP + 18, bot = (lay.bottom || G.BOTTOM) - 8;
    if (SHOWN.indexOf(S.group) < 0 && !(S.group==='Lighting'&&!advancedView(ui))) S.group = SHOWN[0];
    // Recovery can open System directly, even when the saved menu is simple.
    const simple = !advancedView(ui) && !!SIMPLE[S.group];
    const groups = simple ? Object.keys(SIMPLE).filter(g=>g!=='HUD') :
        SHOWN.filter((g) => g==='Developer & Support' ? !!(ui.debug && ui.debug.info) : cards(ui, g, true).length > 0);
    if (ui.openHealth&&!simple) groups.push('System Health');

    /* ---- groups ---- */
    // Keep the original controller order. Split long lists into two columns
    // so every section stays directly reachable with a larger touch target.
    const cols=groups.length>12?2:1, rows=Math.ceil(groups.length/cols);
    const startX=24, rail=cols===2?376:250, gw=rail/cols;
    const modeY=bot-57;
    const gh=Math.min(simple?90:50,(modeY-top-17)/rows);
    panel(cv,startX,top,rail,bot-top);
    groups.forEach((g, i) => {
        const gx=startX+Math.floor(i/rows)*gw;
        const y=top+10+(i%rows)*gh, on=g===S.group||(simple&&g==='Cluster'&&S.group==='HUD');
        const title=simple&&g==='Cluster'?'CLUSTER & HUD':g.toUpperCase();
        if (on) { cv.fillRect(gx, y + 4, 4, gh - 8, '#2f74ff'); cv.fillRect(gx + 4, y + 4, gw - 22, gh - 8, [47, 116, 255, 46]); }
        let labelSize=simple?20:16;
        while(labelSize>12&&cv.textWidth(title,labelSize,{font:'bold',spacing:.2})>gw-26)--labelSize;
        cv.text(fit(cv,title,labelSize,gw-26,{font:'bold',spacing:0.2}), gx + 14, y + gh / 2 + labelSize*0.36, labelSize, on ? '#ffffff' : '#9fb0cc', { font: 'bold', spacing: 0.2 });
        target(cv, gx + 4, y, gw - 16, gh, () => {
            if (simple !== (!advancedView(ui) && !!SIMPLE[S.group])) return;
            if (g==='System Health') return ui.openHealth('system');
            selectGroup(S,g);
        }, g==='System Health'?'set.health':g==='Developer & Support'?'set.developer':'set.g.' + SHOWN.indexOf(g), 6, 0, null, on);
    });
    const switchLabel=simple?'Advanced':'Simple settings';
    const toggleWidth=simple&&ui.openHealth?126:rail-20;
    cv.roundRect(startX+10,modeY,toggleWidth,46,7,'#193654');
    cv.text(switchLabel,startX+22,modeY+30,19,GOLD,{font:'bold'});
    if(simple&&ui.openHealth){
        cv.roundRect(startX+144,modeY,96,46,7,'#193654');
        cv.text('Health',startX+192,modeY+30,18,CREAM,{align:'center',font:'bold'});
        target(cv,startX+144,modeY,96,46,()=>ui.openHealth('system'),'set.health');
    }
    target(cv,startX+10,modeY,toggleWidth,46,()=>{
        if (active(ui) && !SettingsAccess.lock(st)) {
            st.set('advanced',simple,'user');
            delete S.localMenu;
        } else S.localMenu=simple;
        selectGroup(S,SIMPLE[S.group]?S.group:'Quick settings');
    },'set.advanced');

    /* ---- the group's cards ---- */
    const rx = startX + rail + 20, rw = W - 24 - rx;
    panel(cv, rx, top, rw, bot - top);
    if (S.group==='Cluster' && S.clusterDetails) {
        ClusterPage.draw(cv,ui,rx,top,rw,bot-top,target,fit);
        return;
    }
    if (S.group==='Developer & Support' && ui.debug && ui.debug.info) {
        try {require('./hz_support').developer(cv,ui,rx,top,rw,bot-top,OFFX);}
        catch(e){ui.debug.event('renderFailed',e);cv.text('Developer tools unavailable',rx+28,top+42,20,CREAM);}
        return;
    }
    cv.text(S.group.toUpperCase(), rx + 26, top + 42, 28, CREAM, { font: 'bold', spacing: 0.1 });
    if(ui.openSlots&&!S.pick&&['Quick settings','Appearance','Cluster','HUD'].includes(S.group)){
        const x=rx+rw-596;
        cv.roundRect(x,top+8,218,42,7,'#005da9');
        cv.text('Gauge layouts',x+109,top+36,19,'#ffffff',{align:'center',font:'bold'});
        target(cv,x,top+8,218,42,()=>ui.openSlots(S.group==='Cluster'?'cluster':S.group==='HUD'?'hud':'head'),'set.slots');
    }
    const desc=st.writeFailure?'Changes not saved. Check storage before restarting.':
        st.historyFailure?'History not saved. Check storage before restarting.':
        S.group==='Cluster'||S.group==='HUD'?'For safety, enable output again after each restart.':
        simple?SIMPLE_DESC[S.group]:DESC[S.group];
    if (desc) cv.text(fit(cv,desc,16,rw-260,{}),rx+26,top+66,16,st.writeFailure?'#ffbe54':DIM);
    if (simple && S.group==='Quick settings' && ui.deviceStatus) {
        cv.text('DEVICE STATUS',rx+rw-26,top+29,14,DIM,{align:'right',font:'bold'});
        cv.text(fit(cv,ui.deviceStatus(),18,rw/3,{}),rx+rw-26,top+54,18,CREAM,{align:'right'});
    }
    if(simple && (S.group==='Cluster'||S.group==='HUD')){
        const x=rx+rw-364, next=S.group==='Cluster'?'HUD':'Cluster';
        cv.roundRect(x,top+8,176,42,7,'#193654');
        cv.text(next+'  >',x+20,top+36,18,GOLD,{font:'bold'});
        target(cv,x,top+8,176,42,()=>selectGroup(S,next),'set.'+(next==='HUD'?'g.9':'toCluster'));
    }
    const list = cards(ui, S.group, false, simple);
    const cx0 = rx + 24, cy0 = top + (simple?84:80), cw = (rw - 48 - 14) / 2, gap = simple?14:10;
    const rowCount = S.group==='Cluster'?4:S.group==='Car & safety'?2:3;
    const ch = simple ? Math.max(62,Math.min(124,Math.floor((bot-16-cy0+gap)/rowCount)-gap)) : 62;
    const rowsFit = Math.max(1, Math.floor((bot - 14 - cy0 + gap) / (ch + gap)));
    // lay the cards out in pages: a colour card takes a whole row and two rows' height
    const pages = [[]];
    let row = 0, col = 0;
    list.forEach((c) => {
        const big = c.kind === 'colour' || c.kind === 'status' || c.kind === 'cluster' || c.kind === 'cabin' || c.kind === 'runhead' || c.kind === 'run' || c.kind === 'wheel', need = c.kind === 'colour' ? 2 : 1;
        if (big && col) { row++; col = 0; }
        if (row + need > rowsFit) { pages.push([]); row = 0; col = 0; }
        pages[pages.length - 1].push({ c, row, col, big });
        if (big) { row += need; col = 0; } else if (++col > 1) { col = 0; row++; }
    });
    S.page = Math.max(0, Math.min(pages.length - 1, S.page || 0));
    if (pages.length > 1 && !S.pick) {
        cv.text((S.page + 1) + ' / ' + pages.length, rx + rw - 140, top + 40, 16, DIM, { align: 'right', font: 'bold' });
        arrowBtn(cv, rx + rw - 126, top + 16, 40, -1, S.page > 0, () => { S.page--; }, 'set.prev');
        arrowBtn(cv, rx + rw - 74, top + 16, 40, 1, S.page < pages.length - 1, () => { S.page++; }, 'set.next');
    }
    const amb = S.group==='Boost light' && active(ui) && ui.ambient && ui.ambient.state ? ui.ambient.state() : null;
    if (!S.pick) pages[S.page].forEach((p, i) => {
        const c = p.c, x = cx0 + p.col * (cw + 14), y = cy0 + p.row * (ch + gap), w = p.big ? rw - 48 : cw, h = c.kind === 'colour' ? ch * 2 + gap : ch;
        const mid=simple?(h-62)/2:0;
        cv.roundRect(x, y, w, h, simple?10:5, simple?'#162a42':CARD);
        if (c.kind === 'status') {      // the boost light's state: does the car's light answer, do colours go through
            const st2 = amb ? amb.status : '', ok = /^Connected/.test(st2);
            cv.fillRect(x, y, 3, h, ok ? '#3ddc84' : /refuses|doesn/.test(st2) ? '#ff7a1a' : DIM);
            cv.text('BOOST LIGHT STATUS', x + 18, y + 22, 13, DIM, { font: 'bold', spacing: 0.25 });
            cv.text(fit(cv, st2 || '', 16, w - 36, {}), x + 18, y + 47, 16, ok ? CREAM : '#ffb27a');
            return;
        }
        if (c.kind === 'cabin') {       // the cabin light's state, and Look again
            const st4 = ui.cabin.status(), ok = /light (modules|groups)/.test(st4), bad = /No light/.test(st4);
            cv.fillRect(x, y, 3, h, ok ? '#3ddc84' : bad ? '#ff7a1a' : DIM);
            cv.text('CABIN LIGHT', x + 18, y + 22, 13, DIM, { font: 'bold', spacing: 0.25 });
            cv.text(fit(cv, st4, 16, w - 220, {}), x + 18, y + 47, 16, CREAM);
            if (bad || ok) {
                const bw = 150, bh = 36, bx = x + w - bw - 26, by = y + (h - bh) / 2;
                cv.quad([[bx + 9, by], [bx + bw + 9, by], [bx + bw, by + bh], [bx, by + bh]], '#2a2d33');
                cv.text('LOOK AGAIN', bx + bw / 2 + 4, by + 24, 14, CREAM, { align: 'center', font: 'bold', spacing: 0.15 });
                target(cv, bx, by, bw + 9, bh, () => { if (active(ui)) ui.cabin.lookAgain(); }, 'set.cabin.again', 6, 9);
            }
            return;
        }
        if (c.kind === 'wheel') {       // the steering-wheel shortcut: what it does now
            const v = ui.wheel() || { text: 'Starting...' };
            cv.fillRect(x, y, 3, h, v.ok ? '#3ddc84' : v.warn ? '#ff7a1a' : DIM);
            cv.text('STEERING-WHEEL SHORTCUT', x + 18, y + 22, 13, DIM, { font: 'bold', spacing: 0.25 });
            cv.text(fit(cv, v.text || '', 16, w - 36, {}), x + 18, y + 47, 16, v.warn ? '#ffb27a' : CREAM);
            return;
        }
        if (c.kind === 'runhead') {     // Stop all, the OBD tool, the cluster: one line each side
            const r = ui.running(), sa = ui.stopAll ? ui.stopAll() : '', ob = ui.obd ? ui.obd() : '';
            cv.fillRect(x, y, 3, h, sa ? '#e5172f' : '#3ddc84');
            cv.text('STOP ALL', x + 18, y + 22, 13, DIM, { font: 'bold', spacing: 0.25 });
            cv.text(fit(cv, sa ? sa.replace(/: press again to resume$/, '') : 'Off', 16, w / 2 - 40, {}), x + 18, y + 47, 16, sa ? '#ff6b6b' : CREAM);
            const right = [ob, r.cluster ? 'Cluster: ' + r.cluster : '', r.procs ? '' : 'Running state not readable here'].filter(Boolean).join(' · ') || 'No OBD tool seen';
            cv.text(fit(cv, right, 15, w / 2 - 30, {}), x + w - 18, y + 40, 15, ob ? '#ffb27a' : DIM, { align: 'right' });
            return;
        }
        if (c.kind === 'run') {         // one app or tool: running or not, and how it is stopped
            const it = c.it, on = it.running === true, unk = it.running == null;
            cv.fillRect(x, y, 3, h, on ? '#3ddc84' : unk ? DIM : '#30343b');
            const tag = c.tool ? 'TOOL' : 'APP';
            cv.roundRect(x + 18, y + 19, 50, 24, 5, c.tool ? '#24303a' : '#2a230b');
            cv.text(tag, x + 43, y + 36, 12, c.tool ? '#7fb8ff' : GOLD, { align: 'center', font: 'bold', spacing: 0.2 });
            cv.text(fit(cv, it.title + (it.self ? '  (this app)' : ''), 18, w * 0.42, { font: 'bold' }), x + 84, y + 38, 18, CREAM, { font: 'bold' });
            const st = on ? 'RUNNING' : unk ? 'NOT KNOWN' : 'NOT RUNNING';
            cv.text(st, x + w * 0.58, y + 38, 14, on ? '#3ddc84' : DIM, { align: 'center', font: 'bold', spacing: 0.2 });
            const how = c.tool ? (it.store ? 'Part of the Store' : on ? 'Runs all the time · Remove in the Store' : 'Remove in the Store') : it.kit ? 'Follows STOP ALL' : 'Own settings · Remove in the Store';
            cv.text(fit(cv, how, 14, w * 0.34, { font: 'bold' }), x + w - 18, y + 38, 14, !c.tool && it.kit ? GOLD : DIM, { align: 'right', font: 'bold', spacing: 0.1 });
            return;
        }
        if (c.kind==='link') {
            cv.fillRect(x,y,3,h,GOLD);
            const labelSize=simple?21:18, detailSize=simple?17:15;
            cv.text(fit(cv,c.label,labelSize,w-52,{font:'bold'}),x+18,y+mid+25,labelSize,CREAM,{font:'bold'});
            cv.text(fit(cv,c.value,detailSize,w-52,{}),x+18,y+mid+49,detailSize,DIM);
            cv.polyline([[x+w-26,y+mid+23],[x+w-19,y+mid+30],[x+w-26,y+mid+37]],2,GOLD);
            target(cv,x,y,w,h,()=>{
                if (c.key==='clusterDetails') { S.clusterHelp=false; S.clusterDetails=true; S.clusterAction=''; }
                else if (c.key==='factory') { S.clusterAction=ui.restoreCluster && ui.restoreCluster(); S.clusterActionUntil=Date.now()+5000; S.clusterHelp=false; S.clusterDetails=true; }
                else if(c.key==='units')ui.openUnits();
                else if(c.key==='layoutPreview') { if(active(ui))ui.previewDashboard(); }
                else if (c.key==='studio') { if(ui.presentationEdit()&&!SettingsAccess.lock(st))ui.openStudio(); }
                else if (c.key==='profiles') ui.openProfiles();
                else ui.openHealth(c.key);
            },'set.'+c.key);
            return;
        }
        if (c.kind === 'cluster') {     // where the cluster widget and the HUD stand, and who has them if not QM
            const hs = ui.cluster() || { ok: false, text: 'Cluster widget and HUD are off' };
            cv.fillRect(x, y, 3, h, hs.ok ? '#3ddc84' : hs.warn ? '#ff7a1a' : DIM);
            const platform=ClusterPage.platform(ui);
            const hint=platform==='ID7'?'Map widget · full panel experimental':
                platform==='ID8'?(st.get('clusterMode')==='always'?'Popup requests focus · BMW decides':'Select the widget in the BMW cluster widget menu'):'Waiting for display capabilities';
            const caption=S.group==='HUD'?'BMW calls and navigation take priority':hint;
            cv.text(fit(cv,platform+'   /   '+caption,15,w-36,{font:'bold',spacing:0.25}), x + 18, y + mid + 22, 15, DIM, { font: 'bold', spacing: 0.25 });
            cv.text(fit(cv, hs.text || '', 17, w - 36, {}), x + 18, y + mid + 47, 17, hs.warn ? '#ffb27a' : CREAM);
            return;
        }
        if (c.kind === 'locked') {      // waits on another setting: dim, with which one to set first
            const s3 = c.s, pre = c.pre;
            cv.text(fit(cv, s3.label, 15, w - 60, { font: 'bold' }), x + 18, y + 24, 15, '#a5b5c8', { font: 'bold' });
            cv.text(fit(cv, needText(c), 14, w - 60, {}), x + 18, y + 48, 14, '#d8bc80');
            // a padlock
            const lx = x + w - 34, ly = y + h / 2 - 2;
            cv.arc(lx, ly - 4, 5, 7.5, 270, 450, '#6b6f76');
            cv.roundRect(lx - 9, ly - 3, 18, 14, 3, '#6b6f76');
            if (pre.type === 'choice' || pre.type === 'number') target(cv, x, y, w, h, () => { S.pick = pre.key; S.pickPage = 0; }, 'set.lock.' + s3.key);
            return;
        }
        if (c.kind === 'kit') {
            cv.fillRect(x, y, 3, h, GOLD);
            cv.text('Kit settings', x + 18, y + 27, 18, CREAM, { font: 'bold' });
            cv.text('History, reset, QR log', x + 18, y + 49, 14, DIM);
            cv.polyline([[x + w - 30, y + h / 2 - 9], [x + w - 20, y + h / 2], [x + w - 30, y + h / 2 + 9]], 3, GOLD);
            target(cv, x, y, w, h, () => { if (active(ui)) ui.openKit(); }, 'set.kit');
            return;
        }
        if (c.kind === 'inactive') {
            cv.text(fit(cv,c.s.label,16,w-36,{font:'bold'}),x+18,y+mid+27,16,DIM,{font:'bold'});
            cv.text(SettingsAccess.lock(st) || (S.group==='Quick settings'?'Turn on HEZIFIED active above':'Turn on HEZIFIED in Quick settings'),x+18,y+mid+49,14,DIM);
            return;
        }
        if (c.kind === 'presentationLocked') {
            cv.text(fit(cv, c.s.label, 16, w - 36, { font: 'bold' }), x + 18, y + mid + 27, 16, DIM, { font: 'bold' });
            cv.text(parkNote(ui,'Park to edit'), x + 18, y + mid + 48, 14, DIM);
            return;
        }
        if (c.kind === 'currentReset') {
            cv.text('Reset current layout',x+18,y+27,18,CREAM,{font:'bold'});
            cv.text(canEditPresentation(ui)?'Layout gauges, scales and colors':parkNote(ui,'Park to edit'),x+18,y+49,14,DIM);
            if (canEditPresentation(ui)) target(cv,x,y,w,h,()=>{
                if (!canEditPresentation(ui)) return;
                const suffix=st.get('playLayout');
                st.schema.filter(q=>PRESENTATION.has(q.key)&&q.key.toLowerCase().endsWith(suffix)).forEach(q=>st.set(q.key,q.default,'user'));
            },'set.currentReset');
            return;
        }
        if (c.kind === 'presentationReset') {
            const confirm = ui.state.confirmResetUntil > Date.now();
            cv.text(confirm?'Confirm reset of all layouts':'Restore presentation defaults', x + 18, y + 27, 18, CREAM, { font: 'bold' });
            cv.text(canEditPresentation(ui) ? confirm?'Press again within 5 seconds':'Both slots, colors, alerts and profiles' : parkNote(ui,'Park to edit'), x + 18, y + 49, 14, DIM);
            if (canEditPresentation(ui)) target(cv, x, y, w, h, () => {
                if (!canEditPresentation(ui)) return;
                if (!confirm || !(ui.state.confirmResetUntil>Date.now())) { ui.state.confirmResetUntil=Date.now()+5000; return; }
                ui.state.confirmResetUntil=0;
                st.set('playLayout','phantom','user');
                (st.schema || []).filter((setting) => PRESENTATION.has(setting.key)).forEach((setting) => st.set(setting.key, setting.default, 'user'));
            }, 'set.presentationReset');
            return;
        }
        if (c.kind === 'layoutReset' || c.kind === 'layoutPreview' || c.kind === 'about') {
            const about = c.kind === 'about', reset = c.kind === 'layoutReset';
            cv.text(about ? 'HEZIFIED '+(ui.support?(ui.support().build || ui.support().version):'') : reset ? 'Restore PHANTOM layout' : 'Preview dashboard', x + 18, y + 27, 18, CREAM, { font: 'bold' });
            cv.text(about ? 'Based on Queensland Motorsport and MGU App Kit' : reset ? 'Your vehicle and logging settings are preserved' : 'Open the selected cockpit', x + 18, y + 49, 14, DIM);
            if (!about) target(cv, x, y, w, h, () => reset ? st.set('playLayout', 'phantom', 'user') : ui.previewDashboard(), 'set.' + c.kind);
            return;
        }
        if (c.kind === 'diag' || c.kind === 'feedback') {
            cv.text(fit(cv,c.label,14,w-36,{font:'bold'}),x+18,y+mid+24,14,DIM,{font:'bold'});
            cv.text(fit(cv,c.value,17,w-36,{}),x+18,y+mid+48,17,CREAM);
            if(c.kind==='feedback')target(cv,x,y,w,h,()=>ui.feedback(),'set.feedback');
            return;
        }
        if (c.kind === 'chan') {
            const on = ui.logger.channels().indexOf(c.key) >= 0, busy = !!ui.logger.rec;
            cv.text(fit(cv, c.label, 17, w - 110, { font: 'bold' }), x + 18, y + h / 2 + 6, 17, on ? CREAM : '#cfcbc2', { font: 'bold' });
            drawSwitch(cv, x + w - 74, y + h / 2 - 14, on);
            if (!busy) target(cv, x, y, w, h, () => { if(active(ui)) ui.logger.toggle(c.key); }, 'set.c.' + c.key);
            return;
        }
        const s = c.s;
        if (c.kind === 'colour') {
            const v = Number(st.get(s.key));
            if (c.cabin) {              // the cabin light's colours: twelve swatches, and a slider for any hue
                const QC = require('./qm_cabin'), P = QC.SWATCH, raw = String(st.get(s.key)), hm = /^h(\d{1,3})$/.exec(raw);
                const opt = (s.options || [])[v - 1], now = QC.hexOf(QC.colourOf(raw, 1));
                cv.text(fit(cv, s.label, 15, 250, {}), x + 18, y + 24, 15, '#cfcbc2');
                cv.roundRect(x + 18, y + 38, 26, 26, 6, now);
                cv.text(hm ? 'Custom' : opt ? opt[1] : '', x + 54, y + 59, 19, GOLD, { font: 'bold' });
                // the swatches, top row
                const n = P.length, sg = 8, x0 = x + 290, sw = Math.min(80, (w - 290 - 18 - sg * (n - 1)) / n), sy = y + 10, sh = (h - 30) / 2 - 4;
                for (let k = 0; k < n; k++) {
                    const sx = x0 + k * (sw + sg), sel = !hm && v === k + 1;
                    if (sel) cv.roundRect(sx - 3, sy - 3, sw + 6, sh + 6, 9, '#ffffff');
                    cv.roundRect(sx, sy, sw, sh, 6, P[k]);
                    target(cv, sx - 3, sy - 3, sw + 6, sh + 6, () => { if (!active(ui)) return; st.set(s.key, String(k + 1), 'user'); }, 'set.col.' + s.key + '.' + k, 8, 0, null, sel);
                }
                // the hue slider, bottom row: 36 steps of 10 degrees round the colour wheel, a tap picks one
                const by = sy + sh + 14, bw = n * (sw + sg) - sg, N = 36, segw = bw / N, bh = sh;
                for (let k = 0; k < N; k++) {
                    cv.fillRect(x0 + k * segw, by, Math.ceil(segw) + 1, bh, QC.hexOf(QC.hueRGB(k * 10)));
                    target(cv, x0 + k * segw, by - 4, segw, bh + 8, () => { if (!active(ui)) return; st.set(s.key, 'h' + (k * 10), 'user'); }, 'set.hue.' + s.key + '.' + k, 2, 0, 'touch');      // (touch: 36 stops would swamp the controller)
                }
                cv.strokeRoundRect(x0 - 1, by - 1, bw + 2, bh + 2, 4, 1.5, [255, 255, 255, 60]);
                if (hm) { const mx = x0 + (Number(hm[1]) / 10 + 0.5) * segw; cv.roundRect(mx - 4, by - 6, 8, bh + 12, 3, '#ffffff'); }
                cv.text('ANY COLOUR', x + 18, by + bh / 2 + 5, 12, DIM, { font: 'bold', spacing: 0.25 });
                return;
            }
            cv.text(fit(cv, s.label.replace(/ \(number in the car's ambient menu\)/, ''), 17, w - 300, { font: 'bold' }), x + 18, y + 28, 17, CREAM, { font: 'bold' });
            cv.text(amb && amb.preview ? 'Showing colour ' + amb.preview + ' in the cabin...' : 'Tap a colour to see it in the cabin', x + w - 18, y + 28, 14, amb && amb.preview ? GOLD : DIM, { align: 'right' });
            const n = SWATCH.length, sg = 10, sw = Math.min(90, (w - 36 - sg * (n - 1)) / n), sy = y + 46, sh = h - 60;
            for (let k = 0; k < n; k++) {
                const sx = x + 18 + k * (sw + sg), sel = v === k + 1;
                if (sel) cv.roundRect(sx - 4, sy - 4, sw + 8, sh + 8, 10, '#ffffff');
                cv.roundRect(sx, sy, sw, sh, 7, SWATCH[k]);
                cv.text(String(k + 1), sx + sw / 2, sy + sh / 2 + 7, 18, SWATCH_INK[k], { align: 'center', font: 'bold' });
                target(cv, sx - 4, sy - 4, sw + 8, sh + 8, () => { if (!active(ui)) return; st.set(s.key, String(k + 1), 'user'); if (ui.ambient && ui.ambient.preview) ui.ambient.preview(k + 1); }, 'set.col.' + s.key + '.' + k, 8, 0, null, sel);
            }
            return;
        }
        if (s.action) {                 // an action, not a switch : a button, and what came of the last press below
            const note = s.key === 'stopAll' && ui.stopAll ? ui.stopAll() : '', ok = false, bad = !!note;
            cv.fillRect(x, y, 3, h, ok ? '#3ddc84' : bad ? '#ff7a1a' : GOLD);
            cv.text(fit(cv, s.label, 16, w - 190, { font: 'bold' }), x + 18, y + mid + 26, 16, CREAM, { font: 'bold' });
            cv.text(fit(cv, note, 13, w - 190, {}), x + 18, y + mid + 48, 13, ok ? '#3ddc84' : bad ? '#ffb27a' : DIM);
            const bw = 130, bh = 40, bx = x + w - bw - 26, by = y + (h - bh) / 2;
            cv.quad([[bx + 10, by], [bx + bw + 10, by], [bx + bw, by + bh], [bx, by + bh]], GOLD);
            cv.text(s.button || 'GO', bx + bw / 2 + 5, by + 27, 16, '#111111', { align: 'center', font: 'bold', spacing: 0.15 });
            target(cv, bx, by, bw + 10, bh, () => { if (active(ui)||s.key==='stopAll') st.set(s.key,true,'user'); }, 'set.' + s.key, 6, 10);
            return;
        }
        if (s.type === 'bool') {
            const on = st.get(s.key) === true;
            const size=simple?21:16;
            cv.text(fit(cv, s.label, size, w - 110, { font: 'bold' }), x + 18, y + h / 2 + 6, size, on ? CREAM : '#cfcbc2', { font: 'bold' });
            drawSwitch(cv, x + w - 74, y + h / 2 - 14, on);
            target(cv, x, y, w, h, () => { if (st.get(s.key)===on) setUser(ui,s.key,!on); }, 'set.' + s.key);
            return;
        }
        // a choice / number: label above, value below; one tap (or controller press) opens its values to pick from
        const rawValue = st.get(s.key);
        let val = settingText(st,s,rawValue,true);
        if (((/^dashGauge/.test(s.key) && !PRO.isPro(st.get('playLayout'))) || s.key === 'shiftIndicator') && st.get('displayProfile') && st.get('displayProfile') !== 'custom') val += ' · Custom';
        if (s.key === 'displayProfile') {
            const summaries = { daily: 'EGS oil / dots', performance: 'Boost target / split', track: 'Intake / segments', diagnostics: Units.name()+' / segments' };
            const profile = st.get(s.key);
            if (Object.prototype.hasOwnProperty.call(summaries, profile)) val += ' · ' + summaries[profile];
        }
        const labelSize=simple?17:14, valueSize=simple?23:20;
        cv.text(fit(cv, s.label, labelSize, w - 60, { font: 'bold', spacing: 0.1 }), x + 18, y + mid + 22, labelSize, DIM, { font: 'bold', spacing: 0.1 });
        cv.text(fit(cv, val, valueSize, w - 60, { font: 'bold' }), x + 18, y + mid + 50, valueSize, GOLD, { font: 'bold' });
        const ay = y + h / 2;
        cv.polyline([[x + w - 32, ay - 9], [x + w - 22, ay], [x + w - 32, ay + 9]], 3, CREAM);
        target(cv, x, y, w, h, () => { if (!PRESENTATION.has(s.key) || canEditPresentation(ui)) { S.pick = s.key; S.pickPage = 0; } }, 'set.' + s.key);
    });
    if (S.pick && (!active(ui) || !list.some(c=>c.s && c.s.key===S.pick || c.pre && c.pre.key===S.pick))) S.pick=null;
    if (S.pick) drawPicker(cv, ui, rx, top, rw, bot);
}

/** The values of one choice / number setting over the right panel, to pick one (BACK or a pick closes it). */
// Cards and picker rows share one conversion. Keep the schema key and
// value (including string choices) untouched when the user taps a row.
function settingText(st,s,v,current) {
    if(!ChannelPolicy.choice(s.key,v))return 'Retired · choose a reading';
    const option=s.type==='choice' && s.options.find(o=>o[0]===v);
    const fallback=current && typeof st.display==='function' ? String(st.display(s.key)) :
        option ? option[1] : s.type==='number' && typeof st.numberText==='function' ?
            st.numberText(s,v) : String(v)+(s.unit?' '+s.unit:'');
    return Units.text(s.key,v,fallback,st);
}
function valuesOf(st, s, catalog) {
    const raw=s.type==='choice'?s.options.map(o=>o[0]):s.steps||[];
    const ids=catalog?catalog.options(s.key,raw):ChannelPolicy.options(s.key,raw);
    return ids.map(v=>[v,settingText(st,s,v,false)]);
}
function layoutThumbnail(cv, name, x, y) {
    const w = 90, h = 36, blue = '#0088ff', track = '#26394d';
    cv.roundRect(x, y, w, h, 3, '#080d16');
    if (Studio.has(name)) {
        for(const i of [5,65])for(const j of [5,20])cv.fillRect(x+i,y+j,20,11,track);
        if(name==='halo')cv.arc(x+45,y+18,10,13,-126,126,'#ffad41');
        else for(let j=0;j<9;j++)cv.fillRect(x+28+j*4,y+7,3,6,blue);
        cv.fillRect(x+37,y+17,16,6,'#d4efff');
    } else if (name === 'apex') {
        cv.arc(x + 45, y + 19, 10, 14, -135, 135, blue);
        cv.fillRect(x + 5, y + 7, 16, 23, track); cv.fillRect(x + 69, y + 7, 16, 23, track);
    } else if (name === 'velocity') {
        cv.fillRect(x + 5, y + 5, 80, 9, blue);
        [5, 33, 61].forEach((i) => cv.fillRect(x + i, y + 19, 23, 12, track));
    } else if (name === 'stealth') {
        cv.fillRect(x + 27, y + 12, 37, 1, blue); cv.fillRect(x + 35, y + 19, 22, 8, '#e8eef5');
        cv.fillRect(x + 7, y + 8, 1, 20, track); cv.fillRect(x + 82, y + 8, 1, 20, track);
    } else if (name === 'circuit') {
        cv.fillRect(x + 5, y + 7, 20, 23, track);
        [31, 42, 53].forEach((i, n) => cv.fillRect(x + i, y + 30 - 6 * (n + 1), 8, 6 * (n + 1), blue));
        cv.fillRect(x + 68, y + 7, 17, 23, track);
    } else if (name === 'drag') {
        for(let i=0;i<3;i++) cv.fillRect(x+8+i*28,y+4,19,28,i===1?blue:track);
    } else if (name === 'twin') {
        [23,67].forEach(n=>cv.arc(x+n,y+18,11,15,-130,130,blue));
    } else if (name === 'twinpro' || name === 'racepro') {
        (name==='racepro'?[45]:[26,64]).forEach(n=>{
            cv.arc(x+n,y+19,10,16,185,395,blue);
            cv.arc(x+n,y+19,10,16,395,445,'#f32238');
            cv.line(x+n,y+19,x+n-6,y+8,2,'#ff3030');
        });
    } else if (name === 'trace') {
        cv.polyline([[x+4,y+28],[x+23,y+21],[x+41,y+25],[x+56,y+8],[x+86,y+10]],3,blue);
    } else {
        cv.fillRect(x + 5, y + 5, 80, 4, blue);
        cv.fillRect(x + 5, y + 13, 19, 18, track); cv.fillRect(x + 28, y + 13, 34, 18, '#37516a'); cv.fillRect(x + 66, y + 13, 19, 18, track);
    }
}

function drawPicker(cv, ui, rx, top, rw, bot) {
    const st = ui.settings, S = ui.state, s = (st.schema || []).find((q) => q.key === S.pick);
    if (!s || !ChannelPolicy.activeSetting(s.key) || PRESENTATION.has(s.key) && !canEditPresentation(ui)) { S.pick = null; return; }
    // cover the cards (their targets were added under it: the picker's come last and the page is redrawn each frame,
    // so the picker is all that shows; taps on the cards below are kept off by drawing nothing else after)
    if (!require('./qm_mglass').glass(cv, rx, top, rw, bot - top, 22)) {
        cv.fill([[rx, top], [rx + rw - 22, top], [rx + rw, top + 22], [rx + rw, bot], [rx + 22, bot], [rx, bot - 22]], '#15171b');
        cv.fillRect(rx, top, 96, 3, GOLD);
    }
    cv.text(fit(cv, s.label.toUpperCase(), 22, rw - 220, { font: 'bold', spacing: 0.1 }), rx + 26, top + 40, 22, CREAM, { font: 'bold', spacing: 0.1 });
    // BACK
    const bx = rx + rw - 150, by = top + 16;
    cv.quad([[bx + 8, by], [bx + 128, by], [bx + 120, by + 36], [bx, by + 36]], '#2a2d33');
    cv.text('BACK', bx + 64, by + 25, 16, CREAM, { align: 'center', font: 'bold', spacing: 0.2 });
    target(cv, bx, by, 128, 36, () => { S.pick = null; }, 'set.back', 6, 8);
    if(s.key==='playLayout' && ui.trial && canEditPresentation(ui)){
        cv.roundRect(bx-255,by,220,36,6,S.tryMode?'#005eac':'#24394f');
        cv.text(S.tryMode?'PREVIEW ON':'TRY BEFORE APPLY',bx-145,by+25,16,CREAM,{align:'center',font:'bold'});
        target(cv,bx-255,by,220,36,()=>{ S.tryMode=!S.tryMode; },'set.tryMode');
    }
    const vals = valuesOf(st, s, ui.powertrain), cur = st.get(s.key);
    if (!vals.length) {
        cv.text('Waiting for supported readings',rx+24,top+100,19,DIM);
        return;
    }
    const cols = vals.length > 8 ? 3 : 2, bw = (rw - 48 - (cols - 1) * 12) / cols, bh = 54, y0 = top + 70;
    const rows = Math.max(1, Math.floor((bot - 16 - y0 + 10) / (bh + 10))), per = rows * cols, pages = Math.ceil(vals.length / per);
    S.pickPage = Math.max(0, Math.min(pages - 1, S.pickPage || 0));
    vals.slice(S.pickPage * per, S.pickPage * per + per).forEach((v, i) => {
        const x = rx + 24 + (i % cols) * (bw + 12), y = y0 + Math.floor(i / cols) * (bh + 10), on = v[0] === cur;
        cv.roundRect(x, y, bw, bh, 5, on ? '#0c2947' : CARD);
        cv.fillRect(x, y, 4, bh, on ? GOLD : '#30343b');
        cv.text(fit(cv, String(v[1]), 18, bw - 60, { font: 'bold' }), x + 20, y + bh / 2 + 7, 18, on ? GOLD : CREAM, { font: 'bold' });
        if (s.key === 'playLayout') layoutThumbnail(cv, v[0], x + bw - 140, y + 9);
        if (on) cv.polyline([[x + bw - 34, y + bh / 2], [x + bw - 26, y + bh / 2 + 8], [x + bw - 14, y + bh / 2 - 8]], 3, GOLD);
        target(cv, x, y, bw, bh, () => {
            if (!active(ui) || S.pick!==s.key) {S.pick=null;return;}
            if (!ChannelPolicy.choice(s.key,v[0]) || (ui.powertrain && !ui.powertrain.options(s.key,[v[0]]).length)) return;
            if (s.key==='playLayout' && ui.trial && S.tryMode && canEditPresentation(ui)) {ui.trial(v[0]); return;}
            if (!PRESENTATION.has(s.key) || canEditPresentation(ui)) st.set(s.key, v[0], 'user');
            S.pick = null;
        }, 'set.v.' + i, null, 0, null, on);
    });
    if (pages > 1) {
        cv.text((S.pickPage + 1) + ' / ' + pages, bx - 120, top + 40, 16, DIM, { align: 'right', font: 'bold' });
        arrowBtn(cv, bx - 108, by - 2, 40, -1, S.pickPage > 0, () => { S.pickPage--; }, 'set.vp');
        arrowBtn(cv, bx - 56, by - 2, 40, 1, S.pickPage < pages - 1, () => { S.pickPage++; }, 'set.vn');
    }
}

module.exports = { drawSettings, ORDER, SWATCH, groupOf };
