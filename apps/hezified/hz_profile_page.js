'use strict';
const SettingsAccess=require('./hz_settings_access');
// Presentation details live in the application. Saving never controls a display owner.
function draw(cv,state,profiles,ui,lay,render,back) {
    const slots=profiles.list(), selected=slots[state.index], w=lay.W||1600;
    const left=36, top=lay.top+14, bottom=lay.bottom-12;
    const can=()=>ui.presentationEdit()===true && !SettingsAccess.lock(ui.settings);
    if (!can()) state.confirm=null;
    const line=(text,x,y,size,color)=>cv.text(text,x,y,size,color,{font:'bold'});
    const run=(key,fn)=>{
        if(!can())return;
        if(state.confirm!==key || !(Date.now()<state.until)){
            state.note='';state.error=false;state.confirm=key;state.until=Date.now()+5000;return render();
        }
        state.confirm=null;
        const result=fn();
        state.note=result.message;state.error=!result.ok;state.mode=null;
        return render();
    };
    const button=(key,label,x,y,bw,h,fn,on,enabled)=>{
        cv.fillRect(x,y,bw,h,on?'#175cac':'#102748');
        if(on)cv.fillRect(x,y,5,h,'#64dcff');
        let size=18;
        while(size>13 && cv.textWidth(label,size,{font:'bold'})>bw-34)size--;
        line(label,x+17,y+h*.5+6,size,enabled===false?'#8798b3':'#f0f6ff');
        if(enabled!==false)cv.target(x+(lay.offX||0),y,bw,h,fn,'profile.'+key,5);
    };
    const change=mode=>{state.mode=mode;state.confirm=null;state.note='';return render();};
    cv.fillRect(14,top,w-28,bottom-top,'#051329');
    line('DRIVER PROFILES',left,top+35,24,'#63d4ff');
    line('Presentation only',left+280,top+34,17,'#a8bdd7');
    button('back',state.mode?'Cancel':'Back to settings',w-249,top+6,210,43,()=>state.mode?change(null):back());
    const y=top+62, area=bottom-y-60, row=area/6, sidebar=Math.floor(w*.26);
    slots.forEach((s,i)=>button('slot'+i,s.name+'    '+(s.saved?s.layout.toUpperCase():'EMPTY'),left,y+i*row,sidebar,row-6,()=>{
        state.index=i;return change(null);
    },state.index===i));
    const x=left+sidebar+24, right=w-left-x;
    const actions=[];
    function job(key,label,fn,enabled) {
        const confirm=state.confirm===key && Date.now()<state.until;
        actions.push({key,label:confirm?'Confirm '+label:label,fn:()=>run(key,fn),enabled:can()&&enabled!==false,confirm});
    }
    const submenu=(key,label,enabled)=>actions.push({key,label,fn:()=>change(key),enabled:can()&&enabled!==false});
    const i=state.index, id=ui.settings.get('playLayout');
    if(state.mode==='rename'){
        profiles.names.forEach((name,n)=>job('name'+n,name,()=>profiles.rename(i,name),!slots.some(s=>s.name===name)));
    }else if(state.mode==='duplicate'){
        slots.forEach((s,n)=>job('copy'+n,'Copy to '+s.name,()=>profiles.duplicate(i,n),n!==i));
    }else if(state.mode==='backup'){
        job('export','Export locally',profiles.exportLocal);
        job('import','Import backup',profiles.importLocal);
        job('undo','Undo import',profiles.restoreLast);
        job('restoreLayout','Restore layout',()=>profiles.restoreLayout(id));
        job('restoreProfile','Restore slot',()=>profiles.restoreProfile(i));
        job('defaults','Reset all layouts',profiles.resetDefaults);
    }else{
        job('save','Save current',()=>profiles.save(i));
        job('apply','Apply profile',()=>profiles.apply(i),selected.saved);
        submenu('duplicate','Duplicate',selected.saved);
        submenu('rename','Rename');
        job('reset','Reset profile',()=>profiles.reset(i));
        job('delete','Delete profile',()=>profiles.remove(i),selected.saved);
        job('resetLayout','Reset layout',()=>profiles.resetLayout(id));
        submenu('backup','Backup and restore');
        actions.push({key:'preview',label:'Preview current',enabled:can(),fn:()=>can() && ui.previewDashboard()});
    }
    const cols=actions.length>9?4:3,bw=right/cols,bh=area/Math.ceil(actions.length/cols);
    actions.forEach((a,j)=>button(a.key,a.label,x+(j%cols)*bw,y+Math.floor(j/cols)*bh,bw-8,bh-7,a.fn,a.confirm,a.enabled));
    const hint=state.confirm&&Date.now()<state.until?'Tap the highlighted choice again within five seconds.':
        state.mode==='backup'?'Local file   hezified-presentation.json     ·     An import saves the previous presentation.':
        'Select a slot, then choose an action. Current layout   '+id.toUpperCase();
    line(can()?state.note||hint:SettingsAccess.lock(ui.settings)||(ui.presentationHint && ui.presentationHint())||'Park before editing.',left,bottom-20,17,state.error||!can()?'#ffc76e':'#b8daef');
}
module.exports={draw};
