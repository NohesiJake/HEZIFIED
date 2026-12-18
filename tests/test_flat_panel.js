'use strict';
// Compare full-size compositing against the same pixels split into narrow
// strips that exercise only the scalar renderer. Include partial alpha,
// clipping, offset rounding, run boundaries and consecutive redraws.
const path=require('path'),assert=require('assert');
const {Canvas}=require(path.resolve(process.argv[2]||'dist/hezified','source/javascript/kit/canvas'));
let calls=0;
for(const [x,y,alpha] of [[0,0,255],[-13.6,15.1,147],[29,-30,0]]) {
    const layer=new Canvas(1552,468),out=new Canvas(1580,472),reference=new Canvas(out.w,out.h);
    layer.clear([180,188,204,18]);
    out.clear([21,23,27,alpha]);
    for(let i=0;i<layer.d.length;i+=4) {
        if(i%6208<252 || i<6208*5) {
            layer.d[i]=i%251;layer.d[i+3]=(i/4)%256;
            out.d[i+2]=i%127;
        }
    }
    reference.d.set(out.d);
    const fast=out._flatBlit;
    out._flatBlit=function(...args){calls++;return fast.apply(this,args);};
    for(let pass=0;pass<2;pass++){
        out.blit(layer,x,y);
        for(const dx of [0,776]) {
            const half=new Canvas(776,468);
            half.copyRows(layer,-dx,0);
            reference.blit(half,x+dx,y);
        }
        assert(out.d.every((v,i)=>v===reference.d[i]),'changed panel pixels');
    }
}
assert.strictEqual(calls,6);
console.log('Six full-size software panel renders match scalar RGBA bytes.');
