'use strict';
// The one-row path always blends individual pixels. Compare after each
// operation so a later opaque rectangle cannot hide an earlier difference.
const path=require('path'),assert=require('assert').strict;
const {Canvas}=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/kit/canvas'));
const w=71,h=42,a=new Canvas(w,h),b=new Canvas(w,h);
let seed=598;
const rnd=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
for(let i=0;i<a.d.length;i++)a.d[i]=b.d[i]=rnd(256);
for(let i=0;i<3000;i++){
    const x=rnd(90)-22+(i%3?0:.25),y=rnd(55)-15+(i%7?0:.5);
    const dx=rnd(96)-4+(i%5?0:.75),dy=rnd(62)-3+(i%11?0:.5);
    const c=[rnd(256),rnd(256),rnd(256),i%4?255:rnd(256)];
    a.fillRect(x,y,dx,dy,c);
    for(let j=Math.max(0,Math.floor(y));j<Math.min(h,Math.ceil(y+dy));j++){
        const start=Math.max(j,y),end=Math.min(j+1,y+dy);
        if(end>start)b.fillRect(x,start,dx,end-start,c);
    }
    assert.deepStrictEqual(a.d,b.d,'fill '+i);
}
const original=Canvas.noFast;
try {
    for(let i=0;i<360;i++){
        const draw=c=>{
            c.arc(rndX,rndY,inner,outer,i%240,120+i%280,[222,87,145,i%3?255:171]);
            c.text('RPM '+i,randX,randY,10+i%32,'#aaffff',{font:'bold'});
        };
        const rndX=rnd(80)-4,rndY=rnd(50)-5,inner=rnd(15),outer=inner+1+rnd(24),randX=rnd(32)-8.5,randY=rnd(55)+.25;
        Canvas.noFast=null;draw(a);
        Canvas.noFast={arc:true,glyph:true};draw(b);
        assert.deepStrictEqual(a.d,b.d,'arc and glyph '+i);
    }
} finally { Canvas.noFast=original; }
console.log('3,000 rectangle sequences and 360 arc/text frames matched reference paths');
