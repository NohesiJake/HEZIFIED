'use strict';

// A decoration in the dashboard title area. No startup barrier, telemetry
// subscription, renderer connection, input target or separate animation timer.
const DURATION = Object.freeze({phantom:1500, motorsport:1100, stealth:950, minimal:650, off:0});
const finite = Number.isFinite;
const known = value => typeof value === 'string' && Object.prototype.hasOwnProperty.call(DURATION,value);
const word = {font:'mslant',spacing:1.1};

function paint(cv, brand, style, top, fraction) {
    // The eight standard layouts reserve the left title before the notice at
    // 18.5% of the 1600 px page. The two Pro layouts use it for the layout
    // name. Stay clear of all data, the startup cursor, tabs and the rail.
    const size=style==='minimal'?20:24;
    const w=cv.textWidth('HEZIFIED',size,word);
    if (!finite(w) || w<=0 || w>158) return false;
    const y=top+1, t=fraction, crest=4*t*(1-t), ease=1-Math.pow(1-t,3);
    const x=66;
    const colors=brand.P || {};
    const blue=colors.blue || '#0088ff', ice=colors.ice || '#7dccff';
    const subdued=style==='stealth', small=style==='minimal';
    const bg=subdued?'#080c13':'#07111f';
    cv.fillRect(21,y,256,36,bg);
    if (small) {
        const left=Math.round((298-w-38)/2);
        brand.mark(cv,left,y+6,24,'#ebf3ff');
        cv.fillRect(left+30,y+17-9*ease,1,2+18*ease,ice);
        brand.wordmark(cv,left+38,y+25,size);
        return true;
    }
    brand.mark(cv,25,y+2,32,subdued?'#a7b5c6':ice);
    brand.wordmark(cv,x,y+26,size);
    if (subdued) {
        const span=Math.round(24+66*crest);
        cv.fillRect(21,y,span,1,'#627284');
        cv.fillRect(21,y,1,9,'#627284');
        cv.fillRect(277-span,y+35,span,1,'#627284');
        cv.fillRect(276,y+27,1,9,'#627284');
    } else if (style==='motorsport') {
        // Three swept stripes fan into position. No instrument ticks or
        // amber/red indicators that could be mistaken for an alert.
        for (let i=0;i<3;i++) {
            const a=240+i*10+Math.round((1-ease)*(7-i*2));
            cv.fill([[a,y+29],[a+6,y+29],[a+12,y+7],[a+6,y+7]],i===0?'#1553a9':i===1?blue:ice);
        }
        const reach=66+Math.max(6,Math.round(168*ease));
        cv.fill([[x,y+31],[reach,y+31],[reach-4,y+34],[x,y+34]],blue);
    } else {
        // Layered diagonal highlights trail the moving monogram.
        const anchor=230+Math.round(11*ease);
        brand.mark(cv,anchor-7,y+2,32,'#102645');
        brand.mark(cv,anchor,y+2,32,'#143d69');
        const pos=27+Math.round(222*ease);
        cv.fillRect(27,y+33,242,2,'#16375b');
        cv.fillRect(27,y+33,pos-26,2,blue);
        cv.fillRect(pos,y+32,20,3,ice);
        cv.fillRect(pos+7,y+32,6,3,'#effaff');
    }
    return true;
}

function create(settings,clock,started,branding) {
    const brand=branding || require('./hezified_layout');
    let last=started, finished=!finite(started), style=null;
    function stop() { finished=true; return 1; }
    function progress(speed) {
        if (finished) return 1;
        try {
            // Once left behind, a style cannot restart when settings change,
            // speed returns to zero or a process clock jumps backwards.
            const now=clock();
            if (!finite(now) || now<last || (speed!=null && speed!==0)) return stop();
            last=now;
            const choice=settings.get('startupStyle');
            if (!known(choice) || choice==='off' || (style && style!==choice) ||
                settings.get('dashMotion')!=='full' || settings.get('dashIntro')!=='on') return stop();
            style=choice;
            const elapsed=now-started;
            return elapsed<DURATION[style] ? elapsed/DURATION[style] : stop();
        } catch (_) { return stop(); }
    }
    function intro(speed) {
        const t=progress(speed);
        // Only the original Phantom style also uses the existing decorative
        // band or Pro bezel sweep. Do not infer standstill from absent data.
        return style==='phantom' && speed===0 ? t : 1;
    }
    function draw(cv,options) {
        if (finished) return false;
        const o=options || {}, frame=o.frame;
        if (o.dashboard!==true || o.active!==true || o.held!==false) { stop(); return false; }
        const t=progress(o.speed);
        if (t>=1) return false;
        // Only MAIN uses the 1600 x 520 dashboard coordinates. Never clear
        // the canvas, change its clipping state or route output to a layer.
        if (!cv || cv.w!==1600 || cv.h!==520 || !frame || !finite(frame.width) || frame.width<1600 ||
            !finite(o.top) || o.top<0 || o.top+37>cv.h) return false;
        let transformed=false;
        try {
            if (frame.full) {
                const p=cv.place, dy=o.dy==null?0:o.dy;
                if (!p || !p.full || !finite(p.scale) || p.scale<=0 || !finite(frame.left) || frame.left<0 ||
                    !finite(dy) || !finite(p.oy) || !finite(p.w) || !finite(p.h) ||
                    (frame.left+277)*p.scale>p.w || (o.top+dy)*p.scale+p.oy<0 ||
                    (o.top+dy+37)*p.scale+p.oy>p.h || typeof cv.xf!=='function') return false;
                cv.xf(p.scale,frame.left*p.scale,p.oy+dy*p.scale);
                transformed=true;
            }
            return paint(cv,brand,style,o.top,t);
        } catch (_) {
            stop();
            return false;
        } finally {
            if (transformed) cv.xf();
        }
    }
    return {draw,intro,done:()=>finished};
}
module.exports={create,DURATION};
