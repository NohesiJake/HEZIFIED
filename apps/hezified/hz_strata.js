'use strict';
const {inputLabel}=require('./hz_measurements');
const Units=require('./hz_units');

// ID7 only, using the existing panel thirds and the same renderer release rules.
const A=require('./hz_appearance');
const valid=Number.isFinite;
const value=(n,d=0)=>valid(n)?n.toFixed(d):'--';
function draw(cv,s,part,alarm,call){
    const day=s.contrast==='day', W=cv.w, H=cv.h;
    const ink=day?'#0c2537':'#edf9ff',blue=day?'#005abc':'#71daff',dim=day?'#385267':'#a2bad2';
    const hot=day?'#af1623':'#ff7979',track=day?'#c4d7ea':'#203349',edge=day?'#006165':'#48f4d2';
    cv.clear(day?'#f1f7ff':'#06111e');
    const text=(t,x,y,size,color=ink,w=.91,font='bold')=>{
        const str=String(t),opts={font,align:'center'};
        const fit=Math.min(size,Math.floor(size*W*w/Math.max(1,cv.textWidth(str,size,opts))));
        cv.text(str,W*x,H*y+fit*.34,fit,color,opts);
    };
    function ladder(x,y,w,h,v,max,tint,n){
        for(let i=0;i<n;i++)cv.fillRect(W*(x+w*i/n),H*y,W*w/n-2,H*h,
            valid(v)&&valid(max)&&max>0&&v/max>i/n?tint:track);
    }
    const red=valid(s.red)&&s.redlineAvailable!==false?s.red:null;
    const shift=red!==null && valid(s.rpm)&&s.rpm>=red;
    if(part==='centre'){
        text(alarm||(valid(s.coldLimit)?'COLD LIMIT '+value(s.coldLimit):call||'STRATA'),.5,.085,25,alarm?hot:blue);
        const strip=A.strip(s,16,['#55fadb','#ffd850'],false);
        strip.forEach((c,i)=>cv.fillRect(W*(.046+i*.057),H*.15,W*.05,H*.043,c||track));
        text(value(s.speed),.5,.392,150,ink,.8,'num');
        text((s.vUnit||'km/h').toUpperCase(),.5,.555,25,dim);
        text((s.gearEstimated&&s.gear&&!String(s.gear).startsWith('~')?'~':'')+(s.gear||'--'),.5,.729,103,shift?hot:edge,.82,'gear');
        text(value(s.rpm)+' RPM',.5,.902,41,shift?hot:ink);
        return;
    }
    const left=part==='left';
    const pu=s.pUnit||'psi';
    text(left?'HEZIFIED':'ENGINE LOAD',.5,.09,25,blue,.86,left?'mslant':'bold');
    const max=valid(s.boostMax)&&s.boostMax>0?s.boostMax:0;
    const boostTone=max&&valid(s.boost)&&s.boost>=.89*max?hot:blue;
    text(left?'BOOST   '+pu:inputLabel(s)+'   %',.5,.194,24,dim);
    text(left?value(s.boost,pu==='kPa'?0:1):value(s.throttle),.5,.314,78,left?boostTone:edge,.85,'num');
    ladder(.066,.416,.868,.046,left?s.boost:s.throttle,left?max:100,left?boostTone:edge,24);
    text(left?'PEAK   '+value(s.peak,1)+' '+pu:Units.compactMixture()+'   '+Units.ratio(s.lambda,s),.5,.536,26,
        !left&&valid(s.lambda)&&(s.lambda<.75||s.lambda>1.15)?hot:dim);
    const pairs=left?[['OIL','oil',160,120],['COOLANT','coolant',140,110]]:[['GEARBOX','gearbox',150,115],['INTAKE','iat',100,60]];
    pairs.forEach(([name,key,high,base],i)=>{
        const y=.67+i*.185,v=key==='gearbox'&&!valid(s[key])?s.egs:s[key],color=valid(v)&&v>=(s[key+'Warn']||base)?hot:blue;
        text(name,.25,y,24,dim,.41);text((valid(v)?value(s.T(v)):'--')+' '+(s.tUnit||'°C'),.733,y,32,color,.42);
        ladder(.066,y+.059,.868,.02,v,high,color,28);
    });
}
module.exports={draw};
