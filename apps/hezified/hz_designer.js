'use strict';
const ChannelPolicy=require('./hz_channel_policy');
const SettingsAccess=require('./hz_settings_access');
// Draft settings live only while this page is open. Save rechecks both the current
// session and the full schema before the existing presentation transaction runs.
const D=require('./hz_studio');
const Units=require('./hz_units');
const palette=['#081425','#112744','#064979','#53dcff','#f4f9ff','#aec4d9','#ffbe81'];
function open(st) {
    const id=st.get('playLayout');
    return {id:D.has(id)?id:'vector',slot:0,drafts:{},note:'',confirm:'',revision:0};
}
function draw(cv,state,ui,lay,render,close,alive) {
    const [bg,tile,on,accent,ink,soft,amber]=palette;
    const st=ui.settings, id=state.id, suffix=D.suffix(id);
    const can=()=>alive() && ui.presentationEdit()===true && !SettingsAccess.lock(st);
    const revision=++state.revision;
    const W=lay.W||1600, top=lay.top+8, H=lay.bottom-top-9;
    const part=state.slot, pos=D.positions[part];
    const q=state.drafts[id]||(state.drafts[id]=D.settings(st,id));
    const field=k=>st.item(k+suffix);
    const title=k=>{if(!ChannelPolicy.choice(k+suffix,q[k]))return 'Retired · choose a reading';if(k==='range'+pos)return (q[k]==='auto'?'Auto  ':'')+measure.maximum;if(q[k]==='lambda')return Units.name();if(k==='dashAccent'&&q[k]==='inherit')return 'Dashboard';const pair=field(k).options.find(o=>o[0]===q[k]);return pair?pair[1]:'Reset required';};
    const label=(s,x,y,w,size,color,align='left')=>{
        const o={font:'bold',align};
        const n=cv.textWidth(s,size,o);
        cv.text(s,x,y,Math.min(size,Math.floor(size*w/Math.max(1,n))),color,o);
    };
    const enabled=can();
    function button(key,name,x,y,w,h,run,selected=false,available=true){
        const allow=key==='cancel'||(enabled&&available);
        cv.roundRect(x,y,w,h,5,selected?on:tile);
        if(selected)cv.fillRect(x,y+h-3,w,3,accent);
        label(name,x+w/2,y+h/2+6,w-16,18,allow?ink:soft,'center');
        if(allow)cv.target(x+(lay.offX||0),y,w,h,()=>{
            if(!alive() || revision!==state.revision || (key!=='cancel'&&!can()))return;
            state.note='';
            if(key!=='save'&&key!=='reset')state.confirm='';
            return run();
        },'design.'+key,5);
    }
    const next=(k,dir)=>{
        const ids=field(k).options.map(o=>o[0]);
        const values=ui.powertrain?ui.powertrain.options(k+suffix,ids):ChannelPolicy.options(k+suffix,ids);
        if(!values.length){state.note='Waiting for supported readings';return render();}
        const index=values.indexOf(q[k]);
        q[k]=values[index<0?(dir<0?values.length-1:0):(index+dir+values.length)%values.length];
        if(k===D.signals[part]){
            q['range'+pos]='auto';q['mark'+pos]='off';
            state.note='Reading changed. Set an upper marker for the new gauge if needed.';
        }
        if(k==='range'+pos && q['mark'+pos]!=='off'){
            q['mark'+pos]='off';
            state.note='Scale changed. Choose a new visual warning for this range.';
        }
        state.confirm='';return render();
    };
    const confirm=(key,fn)=>{
        if(state.confirm!==key||Date.now()>=state.until){
            state.confirm=key;state.until=Date.now()+5000;return render();
        }
        state.confirm='';return fn();
    };
    const ask=key=>state.confirm===key && Date.now()<state.until;
    cv.fillRect(12,top,W-24,H,bg);
    label('DASHBOARD DESIGNER',34,top+33,286,22,accent);
    const gap=10, left=30, right=W*.527, width=W-right-30;
    for(const [i,name] of D.layouts.entries())button(name,name.toUpperCase(),338+i*144,top+6,135,42,()=>{
        state.id=name;return render();
    },name===id);
    button('reset',ask('reset')?'Confirm reset':'Reset draft',W-570,top+6,168,42,()=>confirm('reset',()=>{
        for(const k of D.fields)q[k]=field(k).default;
        state.note='Default preview. Save to apply.';return render();
    }));
    button('cancel','Cancel',W-392,top+6,153,42,()=>close(false));
    button('save',ask('save')?'Confirm save':'Save & use',W-229,top+6,197,42,()=>confirm('save',()=>{
        const values={};
        for(const k of D.fields)values[k+suffix]=q[k];
        const result=ui.saveDesign(id,values);
        if(result.ok)return close(true);
        state.note=result.message;return render();
    }),true);
    const start=top+62, col=right-left-23, region=H-120;
    const row=region/7, btnH=row-6;
    const data=ui.studioPreview(id,q);
    const previewH=Math.min(col*.355,region-row-10),previewW=Math.min(col,previewH*3.2);
    D.draw(cv,data,{x:left+(col-previewW)/2,y:start,w:previewW,h:previewH,alarm:data.alarm});
    const presets=ui.powertrain?{
        Temperatures:['oil','egs','coolant','iat'],
        'Boost target':['boostTarget','iat','oil','coolant']
    }:D.presets;
    const availablePreset=name=>!ui.powertrain ||
        presets[name].every(id=>ui.powertrain.options('dashGauge',[id]).length);
    const options=Object.keys(presets).filter(availablePreset);
    options.forEach((name,i)=>button('preset'+i,name,left+i*col/4,start+region-row,col/4-8,btnH,()=>{
        if(!availablePreset(name))return;
        D.signals.forEach((k,j)=>{ q[k]=presets[name][j];q['mark'+D.positions[j]]='off';q['range'+D.positions[j]]='auto'; });
        state.note='Gauge set changed. Custom upper markers cleared.';return render();
    }));
    const positions=['A  Top left','B  Bottom left','C  Top right','D  Bottom right'];
    positions.forEach((name,i)=>button('pos'+i,name,right+i*width/4,start,width/4-gap,btnH,()=>{
        state.slot=i;return render();
    },part===i));
    const measure=D.reading(data,q,part);
    function setting(j,key,name,x=right,w=width,available=true) {
        const yy=start+j*row, bw=Math.min(64,w*.15);
        button(key+'prev','<',x,yy,bw,btnH,()=>next(key,-1),false,available);
        button(key,available?name+'    '+title(key):name+'    Fixed',x+bw+5,yy,w-2*bw-20,btnH,()=>next(key,1),false,available);
        button(key+'next','>',x+w-bw-10,yy,bw,btnH,()=>next(key,1),false,available);
    }
    setting(1,D.signals[part],'Reading');
    setting(2,'ink'+pos,'Color',right,width/2);
    setting(2,'unit'+pos,'Units',right+width/2,width/2,D.thermal.includes(measure.key)||D.pressure.includes(measure.key));
    setting(3,'range'+pos,'Gauge maximum',right,width,!!measure.key);
    setting(4,'mark'+pos,measure.trip===null?'Visual warning':'Visual warning   '+measure.limit,right,width,!!measure.key);
    setting(5,'studioScale','RPM scale',right,width/2);
    setting(5,'dashAccent','Accent',right+width/2,width/2);
    setting(6,'studioShift','Lights',right,width/2);
    setting(6,'studioTone','Theme',right+width/2,width/2);
    const msg=!enabled?SettingsAccess.lock(st)||(ui.presentationHint && ui.presentationHint())||'Park to edit.':state.note||
        (ask('save')?'Save switches the active dashboard. Save a driver profile separately to keep a copy.':
        'Preview uses available readings. Markers use % of gauge range and never change vehicle warnings.');
    label(msg,left,top+H-16,W-60,17,state.note||!enabled?amber:soft);
}
module.exports={open,draw};
