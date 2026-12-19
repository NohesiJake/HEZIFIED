'use strict';
// Side-by-side visual comparison of two preview_layouts.js outputs, for example
// DEV03 (left) and DEV04 (right). Offline only: decodes the PNGs the preview
// tools wrote and writes comparison sheets with the repository's own Canvas.
//   node tools/compare_sheets.js STAGE LEFT_DIR RIGHT_DIR OUT_DIR LEFT_LABEL RIGHT_LABEL [SCENARIO]
// STAGE supplies the Canvas implementation only. It does not have to be either build.
const fs=require('fs'), path=require('path'), zlib=require('zlib');
const [stage,leftDir,rightDir,out,leftName='LEFT',rightName='RIGHT',scenario='']=process.argv.slice(2);
if(!stage||!leftDir||!rightDir||!out){console.error('usage: compare_sheets.js STAGE LEFT_DIR RIGHT_DIR OUT_DIR [LEFT_LABEL RIGHT_LABEL SCENARIO]');process.exit(2);}
const {Canvas}=require(path.join(path.resolve(stage),'source','javascript','kit','canvas'));
const LAYOUTS=['phantom','apex','velocity','stealth','circuit','drag','twin','trace','twinpro','racepro','vector','halo'];

function decode(file) {
    const b=fs.readFileSync(file);
    if(b.readUInt32BE(0)!==0x89504e47)throw new Error('not a PNG: '+file);
    let o=8,w=0,h=0,depth=0,type=0,interlace=0;const parts=[];
    while(o<b.length){
        const n=b.readUInt32BE(o),kind=b.toString('latin1',o+4,o+8),body=b.subarray(o+8,o+8+n);
        if(kind==='IHDR'){w=body.readUInt32BE(0);h=body.readUInt32BE(4);depth=body[8];type=body[9];interlace=body[12];}
        else if(kind==='IDAT')parts.push(body);
        o+=12+n;
    }
    if(depth!==8||interlace||(type!==6&&type!==2))throw new Error('unsupported PNG layout in '+file);
    const bpp=type===6?4:3, raw=zlib.inflateSync(Buffer.concat(parts)), stride=w*bpp;
    const px=new Uint8Array(w*h*4), prev=Buffer.alloc(stride), row=Buffer.alloc(stride);
    let p=0;
    for(let y=0;y<h;y++){
        const f=raw[p++];
        for(let x=0;x<stride;x++){
            const v=raw[p++], a=x>=bpp?row[x-bpp]:0, up=prev[x], c=x>=bpp?prev[x-bpp]:0;
            let r;
            if(f===0)r=v;else if(f===1)r=v+a;else if(f===2)r=v+up;else if(f===3)r=v+((a+up)>>1);
            else{const pa=Math.abs(up-c),pb=Math.abs(a-c),pc=Math.abs(a+up-2*c);r=v+(pa<=pb&&pa<=pc?a:pb<=pc?up:c);}
            row[x]=r&255;
        }
        for(let x=0;x<w;x++){
            const s=x*bpp,d=(y*w+x)*4;
            px[d]=row[s];px[d+1]=row[s+1];px[d+2]=row[s+2];px[d+3]=bpp===4?row[s+3]:255;
        }
        row.copy(prev);
    }
    return {w,h,d:px};
}
// Mean absolute channel difference, 0 to 255, of two equally scaled images.
function difference(a,b) {
    if(a.w!==b.w||a.h!==b.h)return null;
    let sum=0;
    for(let i=0;i<a.d.length;i+=4)sum+=Math.abs(a.d[i]-b.d[i])+Math.abs(a.d[i+1]-b.d[i+1])+Math.abs(a.d[i+2]-b.d[i+2]);
    return sum/(a.w*a.h*3);
}
fs.mkdirSync(out,{recursive:true});
const SCALE=.6, GAP=24, LABEL=34;
const report=[];
for(let sheetNo=0;sheetNo<2;sheetNo++){
    const names=LAYOUTS.slice(sheetNo*6,sheetNo*6+6), pairs=[];
    for(const name of names){
        const l=decode(path.join(leftDir,name+'.png')), r=decode(path.join(rightDir,name+'.png'));
        pairs.push({name,l,r});
        report.push({layout:name,meanDifference:+(difference(l,r)||0).toFixed(2)});
    }
    const iw=Math.round(pairs[0].l.w*SCALE), ih=Math.round(pairs[0].l.h*SCALE);
    const sheet=new Canvas(iw*2+GAP*3,(ih+LABEL)*pairs.length+LABEL+GAP);
    sheet.clear('#080e16');
    sheet.text(leftName,GAP,LABEL-8,24,'#a6b7cc',{font:'bold'});
    sheet.text(rightName,iw+GAP*2,LABEL-8,24,'#69c4ff',{font:'bold'});
    if(scenario)sheet.text(scenario.toUpperCase(),iw*2+GAP*2,LABEL-8,20,'#a6b7cc',{font:'bold',align:'right'});
    pairs.forEach((p,i)=>{
        const y=LABEL+i*(ih+LABEL);
        sheet.text(p.name.toUpperCase(),GAP,y+LABEL-8,20,'#e7f2ff',{font:'bold'});
        sheet.drawImage(p.l.d,p.l.w,p.l.h,GAP,y+LABEL,iw,ih);
        sheet.drawImage(p.r.d,p.r.w,p.r.h,iw+GAP*2,y+LABEL,iw,ih);
    });
    fs.writeFileSync(path.join(out,'sheet-'+(sheetNo+1)+'.png'),sheet.png());
}
// Pairwise distance inside each build: how different the twelve faces are from one another.
function distances(dir) {
    const images=LAYOUTS.map(name=>decode(path.join(dir,name+'.png'))), pairs=[];
    for(let i=0;i<images.length;i++)for(let j=i+1;j<images.length;j++)
        pairs.push({a:LAYOUTS[i],b:LAYOUTS[j],mean:+difference(images[i],images[j]).toFixed(2)});
    pairs.sort((x,y)=>x.mean-y.mean);
    return {closest:pairs.slice(0,5),minimum:pairs[0].mean,median:pairs[pairs.length>>1].mean};
}
fs.writeFileSync(path.join(out,'differences.json'),JSON.stringify({sameLayout:report,
    distinctness:{left:distances(leftDir),right:distances(rightDir)}},null,2));
console.log('Wrote 2 comparison sheets and differences.json for '+LAYOUTS.length+' layouts');
