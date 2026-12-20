'use strict';
const {inputLabel}=require('./hz_measurements');
// Bounded, monotonic history of the chosen reading. A gap breaks the line.
// Nothing in this module opens a connection or alters the car.
const channels = {
    rpm:['RPM',0,9000], boostActual:['ACTUAL · BAR',-1,4], iat:['INTAKE · °C',-40,120],
    lambda:['LAMBDA',.5,1.6], throttle:['INPUT · %',0,100],ethanol:['ETHANOL · %',0,100]
};
function history() {
    let last = null, stream = '', samples = [], revision = 0;
    return (d, time, channel, seconds, demo) => {
        if (!Object.prototype.hasOwnProperty.call(channels,channel)) {
            if(stream || samples.length){stream='';samples=[];last=null;revision++;}
            return {samples,revision,last:null,window:0,range:['SELECT TRACE IN SETTINGS',0,1],retired:true};
        }
        // Never connect two providers with a line, even at identical values.
        const input=channel==='throttle'?inputLabel(d):'';
        const f=d.freshness && d.freshness[channel];
        const key = channel + '/' + demo + '/' + input + '/' + (f && f.source || '');
        const window = [4,8,12].includes(+seconds) ? +seconds*1000 : 8000;
        if (stream!==key || time<last || time-last>750) { samples=[]; stream=key; last=null; }
        if (last===null || time-last>=125) {
            if (last!==null && time-last>300) samples.push([time-1,null]);
            samples.push([time,Number.isFinite(d[channel])?d[channel]:null]);
            while (samples.length>98 || time-samples[0][0]>window) samples.shift();
            revision++; last=time;
        }
        return { samples, revision, last, window, range:input?[input+' \u00b7 %',0,100]:channels[channel] };
    };
}
function presentation(st, layout) {
    const suffix=layout.charAt(0).toUpperCase()+layout.slice(1);
    const override=st.get('dashAccent'+suffix);
    return {
        appearanceAccent:override && override!=='inherit'?override:st.get('appearanceAccent'),
        contrast:st.get('dashTheme'), auxChoice:st.get('dashAux'+suffix),
        oilWarn:st.get('oilWarn'), coolantWarn:Number(st.get('coolantAlert'))||110,
        gearboxWarn:Number(st.get('gearboxAlert'))||115, iatWarn:Number(st.get('iatAlert'))||60
    };
}
module.exports={history,presentation};
