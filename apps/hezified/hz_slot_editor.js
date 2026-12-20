'use strict';
const Slots=require('./hz_slots');
const {retained}=require('./hz_channel_policy');
const surfaces=['head','cluster','hud'],titles=['Head unit','Cluster','HUD'];
const ink='#f7fbff',blue='#81caff',muted='#aec3d8',amber='#ffd08a';
function open(settings,place='head'){
    const ids=Slots.read(settings,place);
    return {place,ids:ids||Array(Slots.limits[place]).fill(''),legacy:!ids,
        at:0,page:0,list:0,move:null,generation:0,note:''};
}
function painter(cv,off,valid,refresh){
    function text(v,x,y,size,max,color=ink,align='left',font='bold'){
        const o={font,align,literal:true};
        while(size>14&&cv.textWidth(v,size,o)>max)size--;
        if(cv.textWidth(v,size,o)>max){
            while(v.length&&cv.textWidth(v+'...',size,o)>max)v=v.slice(0,-1);
            v+='...';
        }
        cv.text(v,x,y,size,color,o);
    }
    function button(key,title,x,y,w,h,run,selected){
        cv.roundRect(x,y,w,h,8,selected?'#005ea8':run?'#193853':'#101f32');
        text(title,x+w/2,y+h/2+7,20,w-16,run?ink:muted,'center');
        if(run)cv.target(x+off,y,w,h,()=>{
            if(!valid())return;
            run();
            return refresh();
        },'slots.'+key,7);
    }
    return {button,text};
}
function draw(cv,s,ui){
    const {settings,top,bottom,width,off,current,edit,refresh,close,read}=ui;
    const generation=s.generation;
    const valid=()=>current()&&generation===s.generation&&edit();
    const {text,button}=painter(cv,off,valid,()=>{s.generation++;return refresh();});
    const head=s.place==='head',hud=s.place==='hud';
    const y=top+8,foot=bottom-58,mid=Math.floor(width*.51),panelTop=y+65;
    function replace(place){Object.assign(s,open(settings,place));s.generation=generation;}
    surfaces.forEach((k,i)=>button(k,titles[i],24+i*192,y,180,48,()=>replace(k),s.place===k));
    text('Switching displays discards unsaved edits',628,y+31,17,width-832,muted);
    // Exit remains available even when motion or a session change locks edits.
    const back=painter(cv,off,current,refresh);
    back.button('cancel','Cancel',width-186,y,162,48,()=>close(false));
    if(!edit()){
        text('Park to edit. Check session and storage status.',40,panelTop+54,25,width-80,amber);
        return;
    }
    const count=head?6:s.ids.length,cols=head?3:2,rows=hud?1:2;
    const cellW=(mid-40)/cols,cellH=(foot-panelTop-96)/rows;
    const visible=s.ids.slice(s.page*count,(s.page+1)*count);
    const values=read(visible);
    for(let i=0;i<count;i++){
        const pos=s.page*count+i,x=24+(i%cols)*cellW,yy=panelTop+Math.floor(i/cols)*cellH;
        const selected=pos===s.at,v=values[i];
        cv.roundRect(x,yy,cellW-10,cellH-9,8,selected?'#124977':'#12273e');
        if(selected)cv.fillRect(x+8,yy+10,4,cellH-29,'#61c4ff');
        text(v?v.label:'Empty',x+22,yy+cellH*.34,20,cellW-42,selected?ink:muted);
        text(v?v.text+' '+v.unit:'+  '+(pos+1),x+22,yy+cellH*.72,26,cellW-42,v&&v.reason?amber:blue);
        cv.target(x+off,yy,cellW-10,cellH-9,()=>{
            if(!valid())return;
            if(s.move!==null){
                const id=s.ids[s.move];s.ids[s.move]=s.ids[pos];s.ids[pos]=id;s.move=null;s.legacy=false;
            }
            s.at=pos;s.generation++;s.note='';return refresh();
        },'slots.pos'+pos,8);
    }
    const actions=foot-95;
    button('clear','Clear',24,actions,120,44,()=>{s.ids[s.at]='';s.legacy=false;s.move=null;});
    button('move',s.move===null?'Move / swap':'Pick a slot',154,actions,156,44,()=>{s.move=s.move===null?s.at:null;},s.move!==null);
    if(head){
        const turn=step=>{s.page+=step;s.at=s.page*6;};
        button('prev','Previous',330,actions,146,44,s.page?()=>turn(-1):null);
        text((s.page+1)+' / 7',520,actions+29,18,85,muted,'center');
        button('next','Next',570,actions,132,44,s.page<6?()=>turn(1):null);
    }else if(!hud)button('temperatures','Temperature preset',330,actions,268,44,()=>{
        s.ids=Slots.temperatures.slice();s.at=2;s.legacy=false;s.move=null;
    });
    const focus=values[s.at%count];
    text(focus&&focus.reason||'Select a position, then choose a reading.',24,foot-21,18,mid-52,focus&&focus.reason?amber:muted);
    const choices=retained.filter(id=>Slots.compatible(s.place,id));
    const right=mid+12,w=(width-right-24)/2,h=(foot-panelTop-60)/4;
    const total=Math.ceil(choices.length/8);
    choices.slice(s.list*8,s.list*8+8).forEach((id,i)=>{
        button('pick.'+id,Slots.titles[id],right+(i%2)*w,panelTop+Math.floor(i/2)*h,w-10,h-8,()=>{
            s.ids[s.at]=id;s.legacy=false;s.move=null;s.note='';
        },s.ids[s.at]===id);
    });
    button('prior','Previous',right,foot-54,152,43,s.list?()=>s.list--:null);
    text('Readings  '+(s.list+1)+' / '+total,right+w,foot-25,19,270,muted,'center');
    button('more','Next',width-182,foot-54,148,43,s.list+1<total?()=>s.list++:null);
    button('reset','Use original design',24,foot,240,48,()=>{
        s.ids.fill('');s.legacy=true;s.move=null;s.at=0;s.page=0;s.note='';
    },s.legacy);
    const msg=head?'Original dashboards stay saved.':hud?'Enable or turn off separately in HUD settings.':'Select the BMW map or widget. Full panel takes priority.';
    text(s.note||(s.legacy?'Original design selected. Choose a reading to customize.':msg),290,foot+31,18,width-620,s.note?amber:muted);
    button('save','Save '+titles[surfaces.indexOf(s.place)],width-290,foot,256,48,()=>{
        if(!s.legacy&&!s.ids.some(Boolean)){s.note='Choose a reading or use the original design.';return;}
        if(!Slots.save(settings,s.place,s.legacy?null:s.ids)){s.note='Could not save layout';return;}
        close(true,s.place);
    },true);
}
function dashboard(cv,values,ui){
    const {top,width,bottom,off,valid,refresh,page,pages,warning}=ui;
    const {button,text}=painter(cv,off,valid,refresh);
    text('MY GAUGES     '+(page+1)+' / '+pages,28,top+36,23,270);
    text(warning||'',330,top+36,24,width-980,'#ffb472');
    button('original','Original dashboard',width-654,top+4,236,44,ui.original);
    button('left','Previous',width-405,top+4,178,44,page?()=>ui.turn(-1):null);
    button('right','Next',width-214,top+4,178,44,page+1<pages?()=>ui.turn(1):null);
    const w=(width-40)/3,h=(bottom-top-70)/2;
    values.forEach((v,i)=>{
        const x=24+i%3*w,y=top+60+Math.floor(i/3)*h;
        if(!v)return;
        cv.roundRect(x,y,w-14,h-12,10,'#10263d');
        text(v.label.toUpperCase(),x+24,y+h*.23,22,w-56,muted);
        text(v.text,x+22,y+h*.66,Math.floor(h*.37),w*.67,v.reason?muted:ink,'left','num');
        text(v.unit,x+w-38,y+h*.66,23,w*.24,blue,'right');
        text(v.reason||v.detail,x+24,y+h*.85,17,w-58,v.reason?amber:blue);
    });
}
module.exports={open,draw,dashboard};
