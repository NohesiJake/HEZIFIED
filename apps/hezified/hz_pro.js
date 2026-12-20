'use strict';
const Policy=require('./hz_channel_policy');
const {current}=require('./hz_powertrain');
const {inputLabel,chargeAir}=require('./hz_measurements');
const Units=require('./hz_units');
const {thermalMax}=require('./hz_telemetry');

// Two read-only instrument faces. Inputs are freshness-filtered samples from
// the existing dashboard and cluster. No transport, timers or persisted state.
const Record = require('./kit/record');
const { Canvas } = require('./kit/canvas');
const isPro = id => id === 'racepro' || id === 'twinpro';
const suffix = id => id[0].toUpperCase() + id.slice(1);
const slots = ['dashGauge','proL2','proL3','proL4','dashAux','proR2','proR3','proR4'];
const fields = slots.concat(['dashAccent','proRpm','proRed','proSpeed','proBoost','proNeedle',
    'proFace','proValue','proBar','proAccent','proShift','proBackground','proTheme']);
const defaults = ['boostActual','lambda','ethanol','throttle','lpfp','coolant','oil','iat'];
const finite = Number.isFinite;
const clamp = n => Math.min(1, Math.max(0, n));
const num = (n, decimals) => finite(n) ? n.toFixed(decimals || 0) : '--';
const scale = (n, max) => finite(n) && max > 0 ? clamp(n / max) : null;
const PSI = Units.PSI;
const WHITE = '#f7faff', RED = '#ff172d';
const Appearance = require('./hz_appearance');
const {palette,color}=Appearance;
// Only the PC simulator can supply free-form colours. Keep black graduations
// and light foregrounds legible. Warning ink never uses these overrides.
function customPalette(hex,fallback) {
    if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return fallback;
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    function mix(t) {
        return '#'+rgb.map(v=>('0'+Math.round(t<0?v*(1+t):v+(255-v)*t).toString(16)).slice(-2)).join('');
    }
    const l=rgb.reduce((v,n,i)=>v+[.2126,.7152,.0722][i]*Math.pow((n/255+.055)/1.055,2.4),0);
    const base=l < .19 ? .5 : 0;
    return [mix(base),mix(Math.max(.36,base)),mix(Math.max(.48,base)),mix(base? .25 : -.22)];
}
const valid = (n, allowed, fallback) => allowed.indexOf(+n) >= 0 ? +n : fallback;
function settings(st, layout) {
    if (!isPro(layout)) return null;
    const result = {};
    fields.forEach(k => { result[k] = st.get(k + suffix(layout)); });
    return result;
}
const signal=(p,i)=>p && p[slots[i]]!=null?p[slots[i]]:defaults[i];
function config(s) {
    const p = (s.proFor ? s.proFor(s.playLayout) : s.pro) || {};
    const a=s.appearance || {};
    // A saved face choice wins. Inheriting follows the current global palette.
    const base=palette(p.dashAccent,palette(a.primary||s.appearanceAccent,palette('phantom')));
    const custom=p.custom||{};
    const pick=(name,key,global)=>customPalette(custom[name],palette(p[key],palette(global,base)));
    const colors=pick('face','proFace'), shift=pick('shift','proShift');
    const day=p.proTheme==='day'||(p.proTheme!=='night'&&(a.contrast||s.contrast)==='day');
    const ink=p.proNeedle==='white'?WHITE:p.proNeedle==='cyan'?'#37faff':color(p.proNeedle,color(a.needle,'#ff1616'));
    const bg=Appearance.background(p.proBackground,Appearance.background(a.background,day?'#10151c':'#010204'));
    const race = s.playLayout === 'racepro';
    const mph = valid(p.proSpeed,[160,180,200,220],160);
    const psi = valid(p.proBoost,[20,30,40,50,60,70,80],50);
    const rpm = valid(p.proRpm,[7000,7500,8000,8500,9000,10000],race ? 9000 : 8000);
    const red = valid(p.proRed,[5500,6000,6500,7000,7500,8000,8500,9000],s.red || 7200);
    return {
        race, colors, rpm, red, speed: s.vUnit === 'km/h' ? Math.round(mph / 0.621371192237334) : mph,
        boost: s.pUnit === 'bar' ? psi / PSI : s.pUnit === 'kPa' ? psi * 100 / PSI : psi,
        digitInk:parseInt(colors[0].slice(1,3),16)*.2126+parseInt(colors[0].slice(3,5),16)*.7152+parseInt(colors[0].slice(5),16)*.0722<117?WHITE:'#00040c',
        needle:customPalette(custom.needle,[ink])[0], bar:pick('bar','proBar'), value:pick('value','proValue',a.secondary)[2],
        outline:color(a.outline,'#aab1b6',1), band:color(a.bar,colors[1],1),
        accent:pick('accent','proAccent',a.highlight)[1], shift,
        showStrip:!!custom.shift||!!palette(p.proShift,null)||[a.low,a.mid,a.high].some(v=>palette(v,null))||
            !!(a.single||a.pattern && a.pattern!=='outside'||a.intensity && a.intensity!==100),
        slots: slots.map((_,i)=>signal(p,i)),
        bg, day
    };
}
function dashboard(d, o) {
    const g = Policy.reported(o.gearText(d));
    const convert = v => finite(v) ? o.P(v) : null;
    return Object.assign({},d,o,{
        gear: g ? g.num || g.letter : '',
        speed: finite(d.speed) ? o.V(d.speed) : null, vUnit:o.vU, pUnit:o.pU, tUnit:o.tU,
        boostActual:convert(d.boostActual), boostTarget:convert(d.boostTarget), peak:convert(o.peakBoost)
    });
}
// Values and limits use the same unit. Temperature bars use Celsius internally,
// so changing °C to °F cannot move a segment. Mixture scale does not affect raw warnings.
function reading(s, c, key) {
    const unit = s.pUnit || 'psi';
    const pressure = n => !finite(n) ? null : unit==='psi' ? n*PSI : unit==='kPa' ? n*100 : n;
    const temp = n => finite(n) ? s.T(n) : null;
    const dec = unit==='bar' ? 2 : unit==='psi' ? 1 : 0;
    if(!Policy.display(key))return {label:'SETTINGS',text:'PICK',unit:'',ratio:null,retired:true};
    const guarded=['boostActual','boostTarget','egs'].includes(key) && s.freshness;
    const v = guarded && !current(key,s.freshness[key]) ? null : s[key];
    function item(label,value,u,ratioKey,limit,digits,hot,peak) {
        const shared=s.items && s.items[key];
        if (shared) return Object.assign({},shared,{
            ratio:shared.valid?scale(ratioKey,limit):null,
            peak:shared.valid && finite(peak)?scale(peak,limit):null
        });
        return {label, text:num(value,digits), unit:finite(value) ? u : '',
            ratio:finite(value) ? scale(ratioKey,limit) : null, hot:!!hot,
            peak:finite(value) && finite(peak) ? scale(peak,limit) : null};
    }
    const thermal = (label,max,alarm) => item(label,temp(v),s.tUnit || '°C',v,max,0,finite(v) && v>=alarm);
    switch (key) {
    case 'boostActual': return item('BOOST',v,unit,v,c.boost,dec,finite(v)&&v>=s.boostMax*.97,s.peak);
    case 'boostTarget': return item('TARGET',v,unit,v,c.boost,dec);
    case 'lambda': {
        const mixture=item(Units.compactMixture(),Units.mix(v),'',v,1.6,2);
        if(!s.items || !s.items.lambda)mixture.text=Units.ratio(v,s);
        return mixture;
    }
    case 'ethanol': return item('ETHANOL',v,'%',v,100,0);
    case 'throttle': return item(inputLabel(s),v,'%',v,100,0);
    case 'lpfp': return item('LPFP',pressure(v),unit,v,10,unit==='bar'?1:0);
    case 'hpfp': return item('HPFP',pressure(v),unit,v,400,0);
    case 'oil': return thermal('OIL TEMP',thermalMax.oil,s.oilWarn||120);
    case 'coolant': return thermal('COOLANT',thermalMax.coolant,s.coolantWarn||110);
    case 'egs': return thermal('EGS OIL',thermalMax.egs,s.gearboxWarn||115);
    case 'iat': return thermal(chargeAir(s)?'CHARGE':'IAT',thermalMax.iat,s.iatWarn||60);
    case 'timing': return item('IGNITION',v,'°',Math.abs(v),64,1);
    case 'rpm': return item('RPM',v,'',v,c.rpm,0,finite(v)&&v>=s.red);
    case 'speed': return item('SPEED',v,s.vUnit,v,c.speed,0);
    case 'gear': return {label:'GEAR',text:s.gear || '--',unit:'',ratio:scale(parseFloat(s.gear),10)};
    case 'torque': return item('TORQUE',v,s.torqueU||'Nm',v,s.torqueMax||1000,0);
    default: return null;
    }
}
const pt = (x,y,r,a) => [x+Math.sin(a*Math.PI/180)*r,y-Math.cos(a*Math.PI/180)*r];
const start = 187, end = 446;
const angle = (v,m) => finite(v) && m>0 ? start+(end-start)*scale(v,m) : null;
function ticks(max, speed) {
    const step = speed ? (max<=220 ? 20 : 40) : 1000;
    const result = [];
    for(let i=0;i<max;i+=step/10) {
        const major = i%step===0;
        const label = major && max-i>=step*.7;
        result.push({v:i,a:angle(i,max),major,half:i%(step/2)===0,label});
    }
    result.push({v:max,a:end,major:true,label:true});
    return result;
}
function text(cv, str, x, y, size, w, color, font, align) {
    const opts = {font:font||'bold',align:align||'center',literal:true};
    str = String(str);
    const width = cv.textWidth(str,size,opts);
    size = Math.max(7,Math.floor(size*Math.min(1,w/Math.max(width,1))));
    const measured = cv.textWidth(str,size,opts);
    const l = x - (opts.align==='center' ? measured/2 : opts.align==='left' ? 0 : measured);
    if (l+measured<=0 || l>=cv.w) return;
    // A dial can straddle two ID7 panels. Rasterize only the crossing glyph run.
    if (!cv.recording && cv.w===480 && (l<0 || l+measured>cv.w)) {
        const run = new Canvas(Math.ceil(measured)+8,Math.ceil(size*1.6));
        run.text(str,4,size,size,color,{font:opts.font,align:'left',literal:true});
        cv.blit(run,l-4,y-size);
    } else cv.text(str,x,y,size,color,opts);
}
function line(cv,a,b,w,color) { cv.line(a[0],a[1],b[0],b[1],w,color); }
function radial(cv,x,y,r,a,from,to,w,color) {
    line(cv,pt(x,y,r*from,a),pt(x,y,r*to,a),w,color);
}
// Reuse a bounded set of native display lists and their software equivalents.
const faces = new Map();
function dial(cv, x, y, r, c, speed, unit) {
    const max = speed ? c.speed : c.rpm;
    const key = [r,max,speed,c.red,c.colors[0],c.colors[1],unit,c.outline,c.band].join('/');
    const pad = r+2;
    if (x+pad<=0 || x-pad>=cv.w) return;
    let face=faces.get(key);
    if (!face) {
        face=Record.makeLayer(pad*2,pad*2,b=>{
            const arc=(lo,hi,a,z,color)=>b.arc(pad,pad,lo*r,hi*r,a,z,color);
            b.circle(pad,pad,r,'#101116');
            for (const k of [.994,.981,.957,.925]) {
                arc(k-.008,k,0,360,'#3b3d40');
                for(const a of [-42,120])arc(k-.006,k,a,a+83,'#858b90');
            }
            b.circle(pad,pad,r*.948,'#030406');
            arc(.922,.932,0,360,c.outline);
            arc(.594,.921,180,454,c.colors[0]);
            arc(.584,.606,180,454,speed?c.colors[1]:c.band);
            arc(.55,.568,175,464,'#34414f');
            arc(.558,.564,-115,100,'#a4bdcc');
            if(!speed && c.red<max) {
                arc(.585,.921,angle(c.red,max),454,'#ef0019');
                radial(b,pad,pad,r,angle(c.red,max),.59,.92,Math.max(1,r*.01),'#160913');
            }
            for (const t of ticks(max,speed)) {
                const hot = !speed && t.v>=c.red && c.red<max;
                radial(b,pad,pad,r,t.a,t.major ? .83:t.half ? .864:.883,.919,Math.max(1,r*(t.major ? .019:t.half ? .011:.006)),'#000209');
                if (t.label) {
                    const p=pt(pad,pad,r*.718,t.a);
                    const value = speed ? t.v : t.v/1000;
                    text(b,value,p[0],p[1]+r*(speed ? .041:.051),r*(speed ? .152:.195),r*(speed ? .305:.293),hot?WHITE:c.digitInk);
                }
            }
            text(b,'HEZIFIED',pad,pad-r*.205,r*.091,r*.81,WHITE,'mslant');
            text(b,speed ? unit : 'RPM × 1000',pad,pad-r*.09,r*.068,r*.68,'#c3cbd3');
        });
        faces.set(key,face);
        if(faces.size>8) {
            const first=faces.keys().next().value;
            Record.dropLayer(faces.get(first)); faces.delete(first);
        }
    }
    cv.blit(cv.recording ? face : Record.softLayer(face),x-pad,y-pad);
}
function needle(cv,x,y,r,v,m,c) {
    const a=angle(v,m);
    if(a!=null) {
        radial(cv,x+1,y+2,r,a,-.04,.849,Math.max(3,r*.058),'#060609');
        radial(cv,x,y,r,a,-.04,.849,Math.max(2,r*.039),c.needle);
        radial(cv,x-1,y-1,r,a,.08,.84,Math.max(1,r*.007),'#fffcdf');
    }
    cv.circle(x,y,r*.092,'#08090b');
    cv.circle(x,y,r*.079,'#424347');
    cv.circle(x,y,r*.073,'#17191b');
    cv.arc(x,y,r*.072,r*.077,-78,20,'#777a80');
}
// A real value never chases the decorative sweep. The white bezel cursor
// uses the existing elapsed-time intro only while valid data has no warning.
function inset(cv,x,y,r,c,s,speed) {
    const race=c.race, unit=(s.vUnit||'mph').toUpperCase();
    const cx=x+r*.04, cy=y+r*.146;
    const large=!!s.items;
    const left=cx+r*(race ? .17:.29), right=cx+r*.545;
    const divider='#73777e';
    cv.line(cx,cy,x+r*.91,cy,2,divider);
    cv.line(cx,cy,cx,y+r*.91,2,divider);
    // Expand into the unused quadrant on full dashboards only. Read the
    // smoothed digits here. The dial and needle still use the current sample.
    if(large) {
        const label='#e2e8f0';
        if(race) {
            cv.line(x+r*.35,cy,x+r*.35,y+r*.511,1.5,divider);
            cv.line(cx,y+r*.511,x+r*.764,y+r*.511,1.5,divider);
            text(cv,s.gear||'--',x+r*.195,y+r*.365,r*.27,r*.293,WHITE);
            text(cv,'GEAR',x+r*.195,y+r*.475,r*.099,r*.28,label);
            text(cv,s.items.speed.text,x+r*.59,y+r*.365,r*.25,r*.427,WHITE);
            text(cv,unit,x+r*.563,y+r*.475,r*.105,r*.36,label);
            text(cv,s.items.rpm.text,x+r*.329,y+r*.696,r*.217,r*.558,WHITE);
            text(cv,'RPM',x+r*.276,y+r*.821,r*.11,r*.33,label);
        } else {
            const center=x+r*.399;
            text(cv,s.items[speed?'speed':'rpm'].text,center,y+r*.42,r*.277,r*.675,WHITE);
            text(cv,speed?unit:'RPM',center,y+r*.568,r*.13,r*.518,label);
            cv.line(cx,y+r*.61,x+r*.667,y+r*.61,1,divider);
        }
        return;
    }
    if(race) {
        cv.line(cx+r*.35,cy,cx+r*.35,y+r*.504,1.5,divider);
        cv.line(cx,y+r*.504,x+r*.776,y+r*.504,1.5,divider);
        text(cv,s.gear||'--',left,y+r*.366,r*.23,r*.316,WHITE);
        text(cv,'GEAR',left,y+r*.467,r*.094,r*.302,'#d2d7dc');
        text(cv,num(s.speed),right,y+r*.366,r*.211,r*.344,WHITE);
        text(cv,unit,right,y+r*.467,r*.093,r*.301,'#d2d7dc');
        text(cv,num(s.rpm),x+r*.318,y+r*.679,r*.18,r*.491,WHITE);
        text(cv,'RPM',x+r*.277,y+r*.785,r*.094,r*.308,'#d2d7dc');
    } else {
        text(cv,num(speed?s.speed:s.rpm),left,y+r*.404,r*.214,r*.525,WHITE);
        text(cv,speed?unit:'RPM',left,y+r*.565,r*.117,r*.404,'#d2d7dc');
        cv.line(cx,y+r*.615,x+r*.667,y+r*.615,1,divider);
    }
}
function bars(cv,x,y,w,h,item,c) {
    const n=12, gap=Math.max(1,h*.021), step=h/n;
    for(let i=0;i<n;i++) {
        const bottom=y+h-i*step;
        cv.fillRect(x,bottom-step,w,step-gap,'#151d25');
        const amount=clamp((item.ratio||0)*n-i);
        if (amount>0) {
            const hue=item.hot?RED:i<4?c.bar[3]:i<8?c.bar[0]:c.bar[1];
            cv.fillRect(x,bottom-gap-amount*(step-gap),w,amount*(step-gap),hue);
        }
    }
    if(finite(item.peak))cv.fillRect(x-2,y+(h-2)*(1-item.peak),w+4,2,WHITE);
}
function bank(cv,x,y,w,h,right,s,c,count) {
    if (x+w<=0 || x>=cv.w) return;
    const step=h/count,bw=Math.max(6,Math.min(step*.28,w*.098));
    const border = c.day ? '#8695a5' : '#526071';
    const edge = x+(right?w-bw:0);
    for(let i=0;i<=count;i++){
        const top=y+step*i;
        cv.fillRect(x,top,w,1.5,border);
        if(i===count) break;
        const item=reading(s,c,c.slots[i+(right?4:0)]);
        if(!item) continue;
        if(s.widgetFields) s.widgetFields.add(c.slots[i+(right?4:0)]);
        if(s.visible && item.key)s.visible.add(item.key);
        const center=x+w*.5+(right?-1:1)*(bw*.57);
        const valueColor=item.hot?'#ff5362':item.ratio===null?'#a8b6c0':c.value;
        const available=w-bw-14;
        const u=item.unit?String(item.unit).toUpperCase():'';
        const unitSize=Math.min(step*.264,available*.135);
        const unitW=Math.min(cv.textWidth(u,unitSize,{font:'bold'}),available*.38);
        const size=Math.min(step*.54,available*.5);
        const vw=Math.min(cv.textWidth(String(item.text),size,{font:'bold'}),available-unitW-4);
        const startX=center-(vw+unitW+4)*.5;
        bars(cv,edge,top+step*.113,bw,step*.78,item,c);
        text(cv,item.text,startX+vw,top+step*.548,size,vw,valueColor,'bold','right');
        if (unitW>0) text(cv,u,startX+vw+4,top+step*.548,unitSize,unitW,valueColor,'bold','left');
        text(cv,item.label,center,top+step*.846,step*.253,available,item.hot?'#ff99a2':'#e3eaf1');
    }
}
function lights(cv,x,y,w,h,s,c) {
    const n=32, pitch=w/n, gap=Math.max(1,pitch*.09);
    const colors=Appearance.strip(s,n,c.shift,true);
    for(let i=0;i<n;i++) {
        const hue=colors[i];
        const px=x+i*pitch;
        if(s.shiftIndicator==='dots')cv.circle(px+pitch/2,y+h/2,Math.min(h*.46,pitch*.45),hue||'#253040');
        else {
            cv.roundRect(px,y,pitch-gap,h,Math.max(1,h*.23),hue||'#1b2331');
            if(hue && (!s.appearance || s.appearance.intensity===100))
                cv.fillRect(px+1,y+h*.41,pitch-gap-2,Math.max(1,h*.15),'#fff4d9');
        }
    }
}
function draw(cv,s,options) {
    if(s.gear!==Policy.gear(s) || s.proTorque!==undefined) s=Object.assign({},s,{
        gear:Policy.gear(s),
        torque:s.proTorque===undefined?s.torque:s.proTorque
    });
    const c=config(s), W=options.w,H=options.h, top=options.y||0;
    const left=-(options.offset||0), mid=left+W/2;
    const compact=W<740, pad=Math.round(W*.016);
    const header=Math.round(Math.min(options.aux?33:41,H*.085));
    const alarm=options.alarm;
    const missing=!finite(s.rpm) || !finite(s.speed);
    const sweep=!missing&&!alarm&&Appearance.sweep(s);
    const message=alarm || (missing?'NO DATA':finite(s.coldLimit)?'COLD LIMIT '+num(s.coldLimit):
        options.coach || (sweep?'STARTUP SWEEP':''));
    const r=Math.floor(Math.min((H-header-8)*.5,W*(c.race?(compact ? .292:.242):(compact ? .235:W<900 ? .177:.170))));
    const cy=Math.round(top+header+(H-header)/2);
    const sep=Math.round(r*1.016);
    const rail=Math.floor(W/2-(c.race?r:sep+r)-pad-Math.max(7,W*.012));
    cv.fillRect(0,top,options.offset==null?W:cv.w,H,c.bg);
    if(message) {
        // A redline call carries the warning text and a fully lit strip.
        if((c.race||c.showStrip) && alarm==='SHIFT') {
            const wide=options.aux ? .547 : .68;
            lights(cv,left+W*(1-wide)/2,top+header*.26,W*wide,header*.44,s,c);
        }
        const width=alarm==='SHIFT'?Math.min(W*.24,170):Math.min(W*.5,396);
        if(alarm)cv.roundRect(mid-width/2,top+2,width,header-3,4,'#bb0920');
        text(cv,message,mid,top+header*.768,header*.648,width-12,alarm?WHITE:'#ffc755');
    } else if(c.race||c.showStrip) {
        const width=options.aux ? .547:.7;
        lights(cv,left+W*(1-width)/2,top+header*.26,W*width,header*.44,s,c);
    } else text(cv,'HEZIFIED',mid,top+header*.77,header*.695,W*.3,WHITE,'mslant');
    text(cv,c.race?'RACE PRO':'TWIN PRO',left+pad,top+header*.735,header*.46,W*.127,c.accent,'mslant','left');
    const instruments=c.race ? [mid] : [mid-sep,mid+sep];
    const unit=(s.vUnit || 'mph').toUpperCase();
    instruments.forEach((x,i)=>{
        if(x+r+2<0 || x-r-2>=cv.w)return;
        const speed=i===1, v=speed?s.speed:s.rpm, limit=speed?c.speed:c.rpm;
        dial(cv,x,cy,r,c,speed,unit);
        if(!speed && finite(s.coldLimit) && s.coldLimit>0 && s.coldLimit<limit)
            radial(cv,x,cy,r,angle(s.coldLimit,limit),.85,.967,4,'#ffae24');
        needle(cv,x,cy,r,v,limit,c);
        inset(cv,x,cy,r,c,s,speed);
        if(sweep) {
            const a=angle(Math.pow(Math.sin(Math.PI*s.intro),2),1);
            cv.arc(x,cy,r*.956,r*.989,Math.max(start,a-32),a,c.accent);
            radial(cv,x,cy,r,a,.865,.99,3,WHITE);
        }
    });
    if(!c.race) {
        // Leave the bezels clear even at the upper corners of the gear box.
        const gw=Math.round(r*(s.items ? .48 : .49)), gy=cy+r*(s.items ? .819 : .77);
        const height=r*(s.items ? .322 : .296);
        cv.strokeRoundRect(mid-gw*.5,gy-r*(s.items ? .161 : .152),gw,height,5,1.6,'#909aa7');
        text(cv,s.gear||'--',mid,gy+r*(s.items ? .094 : .077),r*(s.items ? .30 : .255),gw-4,WHITE);
    }
    if (rail>=90) {
        const h=Math.min(H-header-12,r*2.13);
        const count=rail<131?3:4;
        bank(cv,left+pad,cy-h/2,rail,h,false,s,c,count);
        bank(cv,left+W-pad-rail,cy-h/2,rail,h,true,s,c,count);
    } else {
        // Compact TWIN PRO puts the most important paired readings below the dials.
        const h=Math.min(93,(H-header-2*r)/2-7);
        if (h>38) for (let i=0;i<2;i++){
            const topY=cy+(i? r+4:-r-h-4);
            const selection=Object.assign({},c,{slots:[c.slots[i],null,null,null,c.slots[i+4]]});
            bank(cv,left+pad,topY,W*.45,h,false,s,selection,1);
            bank(cv,left+W-pad-W*.45,topY,W*.45,h,true,s,selection,1);
        }
    }
    if (options.aux) options.aux(rail,pad,header);
}
module.exports={isPro,fields,slots,signal,settings,suffix,config,dashboard,reading,angle,ticks,scale,draw};
