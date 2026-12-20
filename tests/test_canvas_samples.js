'use strict';
// Slow reference for cropped polygons, fill and alpha. Recompute horizontal
// coverage per pixel instead of sharing the scanline or the blend fast path.
const assert=require('assert').strict, path=require('path');
const {Canvas}=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/kit/canvas'));
let seed=27;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const byte=()=>Math.floor(random()*256);
const color=a=>[byte(),byte(),byte(),a];
function composite(buf,i,c,coverage){
    const alpha=c[3]/255*coverage;
    if(alpha<=0)return;
    const dest=buf[i+3]/255, out=alpha+dest*(1-alpha);
    for(let j=0;j<3;j++)buf[i+j]=(c[j]*alpha+buf[i+j]*(dest*(1-alpha)))/out;
    buf[i+3]=out*255;
}
function coverage(shapes,x,y){
    let amount=0;
    for(let row=0;row<4;row++){
        const line=y+(row+.5)/4,cross=[];
        for(const points of shapes) for(let i=0;i<points.length;i++){
            const a=points[i],b=points[(i+1)%points.length];
            if((a[1]<=line)!==(b[1]<=line))cross.push(a[0]+(line-a[1])*(b[0]-a[0])/(b[1]-a[1]));
        }
        cross.sort((a,b)=>a-b);
        for(let j=1;j<cross.length;j+=2){
            const width=Math.min(x+1,cross[j])-Math.max(x,cross[j-1]);
            if(width>0)amount=Math.fround(amount+width);
        }
    }
    return amount/4;
}
for(let n=0;n<240;n++){
    const w=19,h=13,canvas=new Canvas(w,h);
    const bg=color([255,0,byte()][n%3]), c=color([255,0,248,70,130,byte()][n%6]);
    const expected=new Uint8Array(canvas.d.length);
    if(n%7===0)canvas.d=new Uint8Array(new ArrayBuffer(expected.length+1),1);
    canvas.clear(bg);
    for(let i=0;i<expected.length;i+=4)expected.set(bg,i);
    assert.deepEqual(canvas.d,expected);
    const x0=random()*20-10,y0=random()*15-8,rw=random()*35,rh=random()*30;
    canvas.fillRect(x0,y0,rw,rh,c);
    const shapes=Array.from({length:n%4+1},()=>Array.from({length:n%5+3},()=>[random()*31-6,random()*23-5]));
    const shade=color([255,150,0,byte()][Math.floor(n/3)%4]);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=(y*w+x)*4;
        const overlap=Math.max(0,Math.min(x+1,x0+rw)-Math.max(x,x0))*Math.max(0,Math.min(y+1,y0+rh)-Math.max(y,y0));
        composite(expected,i,c,overlap);
        const a=coverage(shapes,x,y);
        if(a>.002)composite(expected,i,shade,Math.min(1,a));
    }
    canvas.fillPolys(shapes,shade);
    assert.deepEqual(canvas.d,expected,'different RGBA sample on iteration '+n);
}
console.log('240 independent clipped polygon, alpha, clear and fractional rectangle comparisons passed.');

// Integer panel colours don't need a background mask. Compare the
// original per-channel formula including both cutoffs and source alpha.
const {rekey}=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/qm_mglass'));
const panel=[21,23,27],src=new Uint8Array(256*4);
for(let i=0;i<256;i++)src.set([i,23+Math.floor(i/16),Math.abs(27-(i%39)),i],i*4);
const untouched=src.slice();
for(const rgb of [[0,0,0],[255,255,255],[16,27,41],[6,10,15],[255,0,131]]){
    const expected=src.slice();
    for(let i=0;i<src.length;i+=4){
        const d=Math.max(...panel.map((v,j)=>Math.abs(src[i+j]-v)));
        const k=d<=4 ? 1 : d>=26 ? 0 : 1-(d-4)/22;
        for(let j=0;j<3;j++)expected[i+j]=Math.min(255,Math.max(0,Math.round(src[i+j]+(rgb[j]-panel[j])*k)));
    }
    assert.deepEqual(rekey(src,16,16,0,16,{rgb,x:0,y:0,w:16,h:16}),expected);
    assert.deepEqual(src,untouched);
}
