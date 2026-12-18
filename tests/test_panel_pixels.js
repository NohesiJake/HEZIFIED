'use strict';
// Independent scalar reference for the original software rasterization.
const assert=require('assert'),path=require('path');
const {Canvas}=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/kit/canvas'));
const clamp=v=>Math.max(0,Math.min(1,v));
let seed=42;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let n=0;n<320;n++){
    const got=new Canvas(127,72), ref=new Canvas(127,72);
    const bg=[34,21,196,n%3===0?0:n%3===1?124:255];
    got.clear(bg);ref.clear(bg);
    const x=rnd()*90-62,y=rnd()*58-34,w=rnd()*260,h=rnd()*138;
    const r=Math.min(n%3?rnd()*30:0,w/2,h/2),width=n%2?rnd()*8:null;
    const c=[230,128,49,n%5===0?143:255];
    if(width===null)got.roundRect(x,y,w,h,r,c);
    else got.strokeRoundRect(x,y,w,h,r,width,c);
    for(let j=0;j<ref.h;j++)for(let i=0;i<ref.w;i++){
        const a=Math.abs(i+.5-(x+w/2))-(w/2-r),b=Math.abs(j+.5-(y+h/2))-(h/2-r);
        const dx=Math.max(a,0),dy=Math.max(b,0);
        const d=Math.sqrt(dx*dx+dy*dy)+Math.min(Math.max(a,b),0)-r;
        const coverage=clamp(.5-d)*(width===null?1:clamp(d+width+.5));
        if(coverage>0)ref._blend(i,j,c,coverage);
    }
    assert(Buffer.from(got.d).equals(Buffer.from(ref.d)),'pixel mismatch '+n);
}
console.log('320 clipped, fractional and translucent panel pixel comparisons passed.');
