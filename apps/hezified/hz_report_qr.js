'use strict';
// Offline software summary only. QR version 5, level L, byte mode, one
// Reed-Solomon block, mask 0. Reject overflow instead of losing data.
const N=37, DATA=108, ECC=26;
function multiply(a,b) {
    let out=0;
    while(b){
        if(b&1)out^=a;
        a=(a<<1)^((a&128)?0x11d:0);
        b>>>=1;
    }
    return out;
}
function generator() {
    const p=[1];
    let root=1;
    for(let i=0;i<ECC;i++) {
        p.push(0);
        for(let j=i+1;j>0;j--)p[j]^=multiply(root,p[j-1]);
        root=multiply(root,2);
    }
    return p;
}
const divisor=generator();
function codewords(text) {
    // Four mode bits, eight length bits, ASCII bytes, four terminator bits.
    const bytes=[64|(text.length>>4)];
    let tail=text.length<<4;
    for(let i=0;i<text.length;i++) {
        const c=text.charCodeAt(i);
        bytes.push((tail&255)|(c>>4));
        tail=c<<4;
    }
    bytes.push(tail&255);
    for(let i=0;bytes.length<DATA;i++)bytes.push(i%2?17:236);
    const remainder=new Array(ECC).fill(0);
    for(const b of bytes) {
        const v=b^remainder.shift();
        remainder.push(0);
        for(let i=0;i<ECC;i++)remainder[i]^=multiply(v,divisor[i+1]);
    }
    return bytes.concat(remainder);
}
function encode(text) {
    if(typeof text!=='string'||!text.length||text.length>106||/[^\x20-\x7e\n]/.test(text))return null;
    const words=codewords(text), cells=[];
    for(let i=0;i<N;i++)cells.push(new Array(N).fill(null));
    function square(cx,cy,r,white) {
        for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
            const x=cx+dx,y=cy+dy,d=Math.max(Math.abs(dx),Math.abs(dy));
            if(x>=0 && y>=0 && x<N && y<N)cells[y][x]=d!==white && d!==4;
        }
    }
    square(3,3,4,2);square(N-4,3,4,2);square(3,N-4,4,2);square(N-7,N-7,2,1);
    for(let i=8;i<N-8;i++)cells[6][i]=cells[i][6]=!(i%2);
    // Format word 0x77c4 includes BCH check bits and the standard XOR mask.
    for(let i=0;i<15;i++){
        const bit=!!((0x77c4>>i)&1);
        if(i<8)cells[i+(i>=6?1:0)][8]=cells[8][N-1-i]=bit;
        else cells[8][i===8?7:14-i]=cells[N-15+i][8]=bit;
    }
    cells[N-8][8]=true;
    let pos=0,up=true;
    for(let right=N-1;right>0;right-=2){
        if(right===6)right--;
        for(let dy=0;dy<N;dy++){
            const y=up?N-1-dy:dy;
            for(let x=right;x>=right-1;x--){
                if(cells[y][x]!==null)continue;
                const bit=((words[pos>>3]||0)>>(7-(pos&7)))&1;
                cells[y][x]=!!(bit^((x+y)%2===0?1:0));pos++;
            }
        }
        up=!up;
    }
    return cells;
}
function draw(cv,cells,left,top,available) {
    if(![left,top,available].every(Number.isFinite) || available>8192 ||
        !Array.isArray(cells) || cells.length!==N)return;
    const k=Math.floor(available/(N+8));
    if(k<3)return;
    // Validate every cell, including sparse entries, before the first drawing call.
    for(let y=0;y<N;y++){
        const row=cells[y];
        if(!Array.isArray(row) || row.length!==N)return;
        for(let x=0;x<N;x++)if(typeof row[x]!=='boolean')return;
    }
    // Four-module quiet zone. Draw contiguous dark runs to reduce calls.
    cv.fillRect(left,top,k*(N+8),k*(N+8),'#ffffff');
    cells.forEach((row,y)=>{
        let x=0;
        while(x<N){
            if(!row[x]){x++;continue;}
            const start=x;
            while(x<N&&row[x])x++;
            cv.fillRect(left+(4+start)*k,top+(4+y)*k,(x-start)*k,k,'#000000');
        }
    });
}
module.exports={encode,draw};
