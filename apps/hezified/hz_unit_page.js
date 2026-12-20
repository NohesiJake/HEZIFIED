'use strict';
const SettingsAccess=require('./hz_settings_access');
const U=require('./hz_units');
const labels=['Speed','Temperature','Pressure','Power','Torque','Distance','Short distance','Fuel volume','Consumption','Mass','Airflow','Mixture'];
function draw(cv,state,ui,lay,render,close,alive){
    const st=ui.settings,W=lay.W||1600,y=lay.top+14,H=lay.bottom-y-12;
    const white='#f0f6ff',muted='#afc7df',blue='#75ceff',off='#152842';
    const ok=()=>alive()&&ui.presentationEdit()===true&&!SettingsAccess.lock(st);
    const step=++state.step;
    function label(s,x,cy,w,n,color){
        const opt={align:'center',font:'bold'};
        const size=Math.min(n,Math.floor(n*w/Math.max(1,cv.textWidth(s,n,opt))));
        cv.text(s,x,cy+size*.34,size,color,opt);
    }
    function button(id,x,top,w,h,name,value,on,run){
        const enabled=run&&(id==='back'||id==='times'||ok());
        cv.roundRect(x,top,w,h,6,on?'#005b98':off);
        if(on)cv.fillRect(x,top+h-3,w,3,blue);
        label(name,x+w/2,top+h*(value?.32:.5),w-24,value?16:19,enabled||!run?white:muted);
        if(value)label(value,x+w/2,top+h*.72,w-18,22,on?white:blue);
        if(enabled)cv.target(x+(lay.offX||0),top,w,h,()=>{
            if(!alive()||step!==state.step||(id!=='back'&&id!=='times'&&!ok()))return;
            state.note='';return run();
        },'units.'+id,5);
    }
    function save(key,v){
        const r=ui.setUnits(key,v);
        state.note=r.ok?(key==='preset'?'Saved. Driver profiles keep separate unit preferences.':'Saved as Custom.'):r.message;
        return render();
    }
    cv.fillRect(12,y,W-24,H,'#071426');
    label(state.times?'PERFORMANCE':'MEASUREMENTS',165,y+33,258,23,blue);
    button('times',W-476,y+10,286,46,state.times?'Measurement settings':'Performance splits','',state.times,()=>{state.times=!state.times;return render();});
    button('back',W-176,y+10,146,46,'Back','',false,close);
    let foot;
    if(state.times){
        button('reset',340,y+10,216,46,'Clear times','',false,()=>{ui.splits.clear();return render();});
        const w=(W-48)/5,h=(H-148)/2;
        ui.splits.list().forEach(([name,value],i)=>button('split'+i,30+i%5*w,y+80+Math.floor(i/5)*h,w-10,h-10,name,value,false,null));
        foot='Closed course only. Latest completed estimates this session. Standing starts need a recorded zero. Gaps cancel incomplete runs.';
    }else{
        const current=U.preset(st),bw=(W-800)/3;
        ['USA','Metric','Custom'].forEach((key,i)=>button(key.toLowerCase(),300+i*bw,y+10,bw-10,46,i===0?'Apply USA Units':key,'',current===key,()=>save('preset',key.toLowerCase())));
        const w=(W-48)/4,h=(H-140)/3;
        const choices=U.keys.filter(k=>require('./hz_channel_policy').activeSetting(k));
        choices.forEach((k,i)=>{
            const f=st.item(k),v=st.get(k),opts=f.options;
            const pair=opts.find(o=>o[0]===v);
            const text=k==='mixtureUnit'?(v==='afr'?'AFR (14.7)':'Lambda'):U.unit(k,st);
            const cell=i<8?w:(W-48)/(choices.length-8);
            button(k,30+i%4*cell,y+80+Math.floor(i/4)*h,cell-10,h-10,labels[U.keys.indexOf(k)],text,false,()=>{
                const next=opts[(opts.indexOf(pair)+1)%opts.length][0];
                return save(k,next);
            });
        });
        foot='Tap a unit to change it. USA and Metric reset gauge overrides. AFR shows Lambda × 14.7 for every blend.';
    }
    label(!ok()&&!state.times?SettingsAccess.lock(st)||(ui.presentationHint && ui.presentationHint())||'Park to edit.':state.note||foot,W/2,y+H-26,W-74,17,muted);
}
module.exports={draw};
