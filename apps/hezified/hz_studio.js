'use strict';
const Policy=require('./hz_channel_policy');
const {current}=require('./hz_powertrain');
const {inputLabel,chargeAir}=require('./hz_measurements');
const Units=require('./hz_units');

// Presentation only. A marker is a percentage of a drawing scale, never a control threshold.
const A=require('./hz_appearance');
const {TTL}=require('./qm_freshness');
function ready(s,key){
    const f=s.freshness&&s.freshness[key];
    if(s.freshness && ['boostActual','boostTarget','egs'].includes(key))return current(key,f);
    // Internal render calls may already supply filtered values without metadata.
    return !f||(f.status==='VALID' && finite(f.ageMs) && f.ageMs>=0 && f.ageMs<TTL[key]);
}
const layouts=['vector','halo'];
const has=id=>layouts.includes(id);
const positions=['A','B','C','D'];
const signals=['dashGauge','dashAux','studioC','studioD'];
const added=['studioTone','studioShift',...positions.map(p=>'range'+p)];
const fields=['dashAccent','studioScale',...added,...signals,...[].concat(...positions.map(p=>['ink'+p,'unit'+p,'mark'+p]))];
const defaults=['boostActual','oil','coolant','iat'];
const presets={
    Street:defaults,
    Track:['oil','egs','boostActual','throttle'],
    Engine:['lpfp','hpfp','lambda','ethanol'],
    Turbo:['boostActual','boostTarget','iat','throttle']
};
const labels={oil:'OIL',egs:'EGS OIL',coolant:'COOLANT',iat:'INTAKE',boostActual:'BOOST',boostTarget:'TARGET',
    lambda:'LAMBDA',ethanol:'ETHANOL',throttle:'INPUT',hpfp:'HPFP',lpfp:'LPFP'};
const pressure=['boostActual','boostTarget','lpfp','hpfp'];
const thermal=['oil','egs','coolant','iat'];
const suffix=id=>id[0].toUpperCase()+id.slice(1);
const cap=Object.assign({},require('./hz_telemetry').thermalMax,{lpfp:10,hpfp:400,lambda:1.6,ethanol:100,throttle:100});
// Native upper bounds. Boost choices are fixed physical limits in psi.
const scales={
    oil:[110,130,150,170,200],coolant:[90,100,120,140,160],egs:[90,110,130,150,180],
    iat:[40,60,80,100,120],boostActual:[20,35,50,65,80].map(n=>n/Units.PSI),
    hpfp:[150,200,300,400,500],lpfp:[5,7,9,12,15],lambda:[1,1.1,1.2,1.4,1.6],
    ethanol:[30,50,65,85,100],throttle:[20,40,60,80,100]
};
const marks=['50','60','70','75','80','85','90','95','100'];
const finite=Number.isFinite;
const clamp=n=>Math.max(0,Math.min(1,n));
const numeric=(v,d=0)=>finite(v)?v.toFixed(d):'--';
const pick=(arr,v,f)=>arr.includes(v)?v:f;
const ratio=u=>u==='kPa'?100:u==='bar'?1:Units.PSI;
function settings(st,id){
    const out={};
    for(const field of fields)out[field]=st.get(field+suffix(id));
    return out;
}
const signal=(q,i)=>q && q[signals[i]]!=null?q[signals[i]]:defaults[i];
function reading(s,q,i){
    const tag=positions[i], key=signal(q,i);
    if(!Policy.display(key) || !Object.prototype.hasOwnProperty.call(labels,key))
        return {key:null,label:'SELECT GAUGE',text:'SETTINGS',unit:'',level:null,trip:null,
            hot:false,marked:false,maximum:'--',limit:'--',retired:true};
    const mode=pick(['us','metric'],q['unit'+tag],'auto');
    const mark=pick(marks,q['mark'+tag],null);
    const v=ready(s,key)&&finite(s[key])?s[key]:null;
    const u=pick(['bar','psi','kPa'],s.pUnit,'psi');
    let n=finite(v)?v:null, hi=cap[key], hot=false, unit='',digits=0;
    if(thermal.includes(key)){
        const f=mode==='us'||(mode==='auto'&&s.tUnit==='°F');
        unit=f?'°F':'°C';
        const warning=s[key==='egs'?'gearboxWarn':key+'Warn'];
        hot=n!==null&&n>=(finite(warning)?warning:({oil:120,egs:115,coolant:110,iat:60})[key]);
        if(n!==null && (n< -100||n>400))n=null;
    }else if(pressure.includes(key)){
        const boost=key==='boostActual'||key==='boostTarget';
        if(boost){
            if(n!==null)n/=ratio(u);
            hi=finite(s.boostMax)&&s.boostMax>0?s.boostMax/ratio(u):2.55;
            hot=key==='boostActual' && n!==null && n>=hi*.97;
        }
        if(n!==null&&(n<(boost?-1.1:0)||n>hi*4))n=null;
        unit=mode==='us'?'psi':mode==='metric'?'bar':u;
        digits=unit==='bar'?(boost?2:1):unit==='psi'&&boost?1:0;
    }else if(key==='lambda'){
        if(n!==null&&(n<=0||n>10))n=null;
        digits=2;
    }else{
        if(n!==null&&(n<0||n>100))n=null;
        unit='%';
    }
    const display=x=>key==='lambda'?Units.mix(x):thermal.includes(key)?(unit==='°F'?x*1.8+32:x):pressure.includes(key)?x*ratio(unit):x;
    const range=q['range'+tag];
    if(['1','2','3','4','5'].includes(range))hi=scales[key==='boostTarget'?'boostActual':key][Number(range)-1];
    const maximum=Units.fixed(display(hi),digits)+unit;
    const level=n===null?null:n/hi;
    const trip=mark?Number(mark)/100:null;
    const shared=s.items && s.items[key];
    const text=shared && mode==='auto' ? shared.text :
        key==='lambda'?Units.ratio(n,s):n===null?'--':numeric(display(n),digits);
    return {key,maximum,label:shared?shared.label:key==='lambda'?Units.compactMixture():key==='throttle'?inputLabel(s):key==='iat'&&chargeAir(s)?'CHARGE':labels[key],text,unit,level,trip,
        limit:trip===null?'Off':Units.fixed(display(hi*trip),digits)+unit,
        hot:shared?shared.hot:n!==null&&hot,marked:level!==null&&trip!==null&&level>=trip-1e-10};
}
function text(cv,value,x,y,width,height,color,font='bold'){
    const t=String(value), opts={align:'center',font};
    let size=Math.floor(height);
    const measured=cv.textWidth(t,size,opts);
    if(measured>width)size=Math.max(8,Math.floor(size*width/measured));
    cv.text(t,x,y+size*.34,size,color,opts);
}
function draw(cv,s,box) {
    const W=box.w,H=box.h,x=box.x||-(box.offset||0),y=box.y||0;
    const q=s.studioFor?s.studioFor(s.playLayout):s.studio||{};
    const halo=s.playLayout==='halo', day=q.studioTone==='day'||(q.studioTone!=='night'&&s.contrast==='day');
    const accent=A.palette(q.dashAccent,A.palette(s.appearanceAccent,A.palette(halo?'orange':'ice')));
    const ink=day?'#101e31':'#f4f9ff',dim=day?'#344860':'#a6bfd8',base=day?'#e1eaf3':'#050e1a';
    const tile=day?'#f9fcff':'#0d1d31', track=day?'#c4d3e1':'#243750';
    const tint=day?'#005392':accent[2],warn=day?'#9b2515':'#ffac81',red=day?'#af112b':'#ff6477';
    const label=(t,cx,cy,w,h,c,font)=>{
        const px=x+W*cx;
        // Three ID7 surfaces have independent clipping regions. Keep each label on one surface.
        if(box.offset!==undefined){
            if(px<=0||px>=cv.w)return;
            w=Math.min(w,2*(Math.min(px,cv.w-px)-5)/W);
        }
        text(cv,t,px,y+H*cy,W*w,Math.min(H*h,W*h*.69),c,font);
    };
    const rect=(a,b,w,h,c)=>cv.fillRect(x+W*a,y+H*b,W*w,H*h,c);
    const rpm=ready(s,'rpm')&&finite(s.rpm)&&s.rpm>=0&&s.rpm<=12000?s.rpm:null;
    const speed=ready(s,'speed')&&finite(s.speed)&&s.speed>=0&&s.speed<1000?s.speed:null;
    const limit=s.redlineAvailable!==false&&finite(s.red)&&s.red>0&&s.red<=12000?s.red:null;
    const scale=Math.max(limit||0,Number(pick(['7000','8000','9000','10000','12000'],q.studioScale,'0'))||
        (finite(s.max)&&s.max>=6000&&s.max<=12000?s.max:8000));
    const level=clamp(rpm/scale);
    const gear=Policy.gear(s)||'--';
    const alarm=box.alarm||(limit&&rpm>=limit?'REDLINE':'');
    rect(0,0,1,1,base);
    label('HEZIFIED',.122,.059,.19,.045,tint,'mslant');
    label(box.detail||s.playLayout.toUpperCase(),.862,.059,.21,.04,dim);
    const noData=rpm===null&&speed===null;      // same wording the other ten faces show (hezified_layout.js headerInfo)
    const status=alarm||(finite(s.coldLimit)?'COLD LIMIT '+numeric(s.coldLimit):box.coach)||(noData?'NO DATA':'');
    if(status)label(status,.5,.06,.52,.05,alarm?red:noData&&status==='NO DATA'?tint:warn);
    else {
        const override=pick(['outside','center','progressive'],q.studioShift,null);
        const face=override?Object.assign({},s,{appearance:Object.assign({},s.appearance,{pattern:override})}):s;
        const n=16, strip=A.strip(face,n,accent,false);
        strip.forEach((c,i)=>rect(.276+.028*i,.046,.023,.028,c||track));
    }
    const numberColor=limit&&rpm>=limit?red:ink;
    const compact=W/H<2;
    // Keep all pod positions disjoint. ID7 renders the same composition through three clipped windows.
    if(halo){
        const cx=x+W*.5, cy=y+H*.443, r=Math.min(W*.212,H*.285);
        const arc=(f,t,inner,outer,c)=>{if(t>f)cv.arc(cx,cy,r*inner,r*outer,-126+f*252,-126+t*252,c);};
        arc(0,1,.87,1,track);
        arc(0,level,.87,1,limit&&rpm>=limit?red:accent[0]);
        if(limit)arc(Math.min(.985,limit/scale),1,1.015,1.055,red);
        for(let j=0;j<=40;j++)arc(j/40,j/40+.002,j%5?.93:.86,1,base);
        if(rpm!==null)arc(Math.max(0,level-.006),Math.min(1,level+.006),.827,1.008,numberColor);
        const t=(value,dy,size,c,font)=>{
            if(box.offset===undefined||(cx>0&&cx<cv.w))text(cv,value,cx,cy+dy*r,r*1.28,r*size,c,font);
        };
        t(numeric(speed),-.16,.51,ink,'num');t((s.vUnit||'km/h').toUpperCase(),.217,.145,dim);
        t(gear,.615,.35,tint,'gear');
        label(numeric(rpm)+' RPM',.50,.832,.365,.068,numberColor);
        label('MAX '+scale,.50,.929,.34,.036,dim);
    }else{
        for(let j=0;j<48;j++){
            const f=(j+1)/48,h=.052+.071*f;
            const c=limit&&f*scale>=limit?red:accent[0];
            rect(.039+j*.01925,.283-h,.0165,h,f<=level?c:track);
        }
        if(limit)rect(.039+.922*limit/scale-.002,.142,.004,.15,red);
        for(let j=0;j<5;j++)label(numeric(scale*j/4),.048+j*.226,.333,.089,.043,dim);
        label(numeric(speed),box.offset===undefined?.464:.454,.584,box.offset===undefined?.304:.215,compact?.165:.247,ink,'num');
        label((s.vUnit||'km/h').toUpperCase(),.457,.756,.23,.043,dim);
        label(gear,box.offset===undefined?.655:.61,.59,box.offset===undefined?.113:.096,compact?.105:.15,tint,'gear');
        label(numeric(rpm)+' RPM',.5,.884,.38,.07,numberColor);
    }
    for(let i=0;i<4;i++){
        const tag=positions[i],m=reading(s,q,i);
        if(s.widgetFields) s.widgetFields.add(m.key);
        if(s.visible && s.items && s.items[m.key] && s.items[m.key].unit===m.unit)s.visible.add(m.key);
        const a=i<2?.023:.739, b=(halo?.139:.39)+(i%2)*(halo?.424:.301);
        const width=.238,h=halo?.395:.272, mid=a+width/2;
        const hue=A.palette(q['ink'+tag],accent);
        const tone=m.hot?red:m.marked?warn:day?ink:hue[2];
        rect(a,b,width,h,tile);
        rect(a,b,.005,h,m.hot?red:hue[0]);
        label(m.label+(m.unit?'  '+m.unit:''),mid,b+h*.198,width*.91,compact?.042:.049,dim);
        label(m.text,mid,b+h*.529,width*.88,h*.394,tone,'num');
        const trackX=a+.022,trackW=width-.044;
        rect(trackX,b+h*.828,trackW,.011,track);
        if(m.level>0)rect(trackX,b+h*.828,trackW*clamp(m.level),.011,m.hot?red:m.marked?warn:hue[0]);
        if(m.trip!==null)rect(trackX+trackW*m.trip-.0015,b+h*.774,.003,h*.15,warn);
        if(m.marked||m.hot)rect(a,b,width,.009,m.hot?red:warn);
    }
}
module.exports={added,has,layouts,positions,signals,signal,fields,presets,settings,suffix,reading,ready,draw,thermal,pressure};
