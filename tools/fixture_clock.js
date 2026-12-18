'use strict';
// Offline screenshot/QA helper. Production wall and monotonic clocks are
// untouched. The application's 1 Hz trace sampler is driven at deterministic
// fixture times, while other timers and async scheduling stay real.
function createFixtureClock(start=Date.UTC(2026,0,2,12)) {
    let now=start;
    const histories=[], originalInterval=global.setInterval;
    process.env.TZ='UTC';
    const NativeDate=Date;
    global.Date=class FixtureDate extends NativeDate {
        constructor(...args){super(...(args.length ? args : [now]));}
        static now(){return now;}
    };
    function captureHistory(){
        global.setInterval=(fn,ms,...args)=>{
            if(ms!==1000)return originalInterval(fn,ms,...args);
            const timer={fn,args,next:now+1000,unref(){return this;},ref(){return this;}};
            histories.push(timer);
            return timer;
        };
    }
    function advance(ms){
        const end=now+ms;
        while(histories.some(timer=>timer.next<=end)){
            now=Math.min(...histories.map(timer=>timer.next));
            for(const timer of histories){
                if(timer.next!==now)continue;
                timer.next+=1000;
                timer.fn(...timer.args);
            }
        }
        now=end;
    }
    return {captureHistory,advance,historyCount:()=>histories.length};
}
module.exports={createFixtureClock};
