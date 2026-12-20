'use strict';
// Public measurement identities. A retained feature still needs its own
// qualified source. Never turn a saved, retired key into a different signal.
const retained=Object.freeze([
    'rpm','speed','gear','pedal','platePct','boostActual','boostTarget',
    'ambient','iat','chargeAir','coolant','oil','egs','maf','stft1','ltft1',
    'lambdaCmd','fuelLitres','hpfp','timing','lambda','lpfp','ethanol',
    'mapAbs','boostDelta','stft2','ltft2','misfire','torque','stage','gearMode',
    'oilPressure','knock','batteryVoltage','portDuty','cylinderCorrections',
    'turboSpeed','wastegate'
]);
const publicIds=new Set(retained);
const gauge=/^(dashGauge|dashAux|pro[LR][234]|studio[CD]|traceChannel)/;
// Throttle is a legacy adaptive *display* slot. It must identify the
// current sensor. Logging uses the two independent source-qualified keys.
const display=id=>publicIds.has(id) || id==='throttle' || id==='off';
const choice=(key,id)=>!gauge.test(key) || display(id);
const obsolete=new Set(['xdrive','programSteady','powerSource','maxPower',
    'powerUnit','flipLong','showBoost','showLoad','showTyres','showTyreTemp','showGearbox']);
const activeSetting=key=>!obsolete.has(key);
const options=(key,ids)=>gauge.test(key)?ids.filter(display):ids;
const includes=id=>publicIds.has(id);
// Reject old estimated gear snapshots even if a renderer receives one
// through a saved display fixture. Zero alone does not prove P or N.
const validGear=v=>/^(?:[1-9]|10|[DNRPSM])$/.test(String(v));
const gear=s=>!s.gearEstimated && s.gearValid!==false && validGear(s.gear)?String(s.gear):'';
const reported=gr=>gr && !gr.est && validGear(gr.num||gr.letter)?gr:null;
module.exports={retained,includes,display,gauge,choice,options,activeSetting,gear,reported};
