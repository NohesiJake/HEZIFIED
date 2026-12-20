'use strict';
// Synthetic responses through the real read loop, page navigation and logger.
// Actual BMW renderer ownership is exercised in test_displays.
const assert=require('assert').strict, fs=require('fs'), path=require('path'), os=require('os');
const {headUnit}=require('../kit/tools/hu-stub');
const stage=path.resolve(process.argv[2]||'dist/hezified');

async function check(platform){
    const load=id=>require(path.join(stage,'source/javascript',id));
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hezified-demand-'));
    const clock=require('../tools/fixture_clock').createFixtureClock();
    const {Diag}=load('kit/diag'), {DidReader}=load('kit/dids'), Fresh=load('qm_freshness');
    const {Freshness}=Fresh;
    Fresh.Freshness=class extends Freshness {constructor(){super(Date.now);}};
    const dummy={unref(){}}, handlers={}, stopped=[], visible=new Set(), errors=[];
    const calls=[], retired=['load','loadActual','loadTarget','lmv','lmvFront','boost2','gearbox','knockRetard'];
    let attempts=0,link,pending,source,shared=false,pulling=false,allowed,logger,delay=25,intercept;
    const deny=()=>{attempts++;throw Error('Unexpected transport');};
    require('net').Socket.prototype.connect=deny;
    require('dgram').createSocket=deny;
    for(const api of [require('http'),require('https')])api.request=api.get=deny;
    Diag.prototype.init=async function(){link=this;this.available=true;return this;};
    const realValue=DidReader.prototype.value, realRead=DidReader.prototype.read;
    let wire=false, packets=0;
    Diag.prototype.physical=async (ecu,sid,bytes)=>{
        if(!wire)return deny();
        assert.equal(ecu,18);assert.equal(sid,0x22);assert.deepEqual(bytes,[0xF4,0x70]);
        packets++;clock.advance(delay);
        if(intercept)intercept('packet');
        return [0x62,0xF4,0x70,3,0x14,0xA0,0x13,0x60,0,0,0,0,0];
    };
    Diag.prototype.functional=async()=>[];
    DidReader.prototype.monitor=async()=>null;
    load('kit/twin_dme').prototype.on=()=>true;
    const values={boost:130,baro:100,boostTarget:165,boostActual:155,iat:24,timing:5,
        hpfp:160,lpfp:5,egs:81,lambda:1.02,oil:92,throttle:14};
    const pick={};
    DidReader.prototype.value=async function(k,list,pair){
        calls.push(k);
        if(wire && (k==='boostTarget' || k==='boostActual')){
            this.pick[k]=1;
            return realValue.call(this,k,list,pair);
        }
        if(k==='egs')assert(list.length && list.every(c=>c.did==='6000' && c.ecu===24 && c.bytes===1));
        assert(Object.hasOwn(values,k),k);
        clock.advance(delay);
        if(intercept)intercept(k);
        this.pick[k]=pick[k]||0;
        return values[k];
    };
    DidReader.prototype.read=async function(c,pair){
        if(wire && c.did==='F470')return realRead.call(this,c,pair);
        calls.push('ethanol');clock.advance(delay);return 40;
    };
    load('hz_timers').create=()=>({
        later(fn,ms){
            if(fn.name!=='pollFuel')return dummy;
            assert(!pending,'timer already scheduled');
            pending={fn,ms};return pending;
        },
        every(){return dummy;},clear(h){if(h===pending)pending=null;},size:()=>0,close(){}
    });
    const activity=load('hz_activity'), create=activity.create;
    activity.create=function(...args){
        const a=create(...args), register=a.register;
        a.register=(iface,h,...rest)=>{
            Object.assign(handlers,h);
            return register(iface,h,...rest);
        };
        return a;
    };
    const flap=load('hz_flap'), Controller=flap.Controller;
    let identity;
    flap.Controller=class extends Controller {
        constructor(ctx){super(ctx);identity=this;}
    };
    const reports=load('hz_reports'), newReports=reports.create;
    reports.create=opt=>{allowed=opt.allowed;logger=opt.logger;return newReports(opt);};
    load('qm_cluster').start=(_,src)=>{
        source=src;
        return {needs:k=>visible.has(k),needsLambda:()=>visible.has('lambda'),stop(){},suspend(){}};
    };
    load('qm_share').state=()=>({shared});
    load('qm_pull').PullCoach.prototype.active=()=>pulling;
    const app=headUnit(stage,{dataDir:dir,fresh:true,image(){},
        log:{info(){},warn(){},debug(){},error(...a){errors.push(a.join(' '));}},
        sets:{demo:'off',playLayout:'twinpro',popups:false,ambientBoost:false,boostSource:'auto',
            portInjection:'none',pressUnit:'bar',cabinMode:'off',logAuto:false}});
    app.ctx.panic={on:false};app.ctx.onPanic=fn=>stopped.push(fn);
    app.ui.id8=platform==='ID8';
    const stop=on=>{app.ctx.panic.on=on;for(const fn of stopped)fn(on,'fixture');};
    const speed=x=>handlers.statusCarSpeed2({speedVehicleCentreOfGravity:x});
    const sport=x=>handlers.statusSwitchDriveDynamicSport2({displayBoostPressure:x});
    const state=()=>source.data(false);
    async function view(){await app.loopFn();if(visible.size)source.data(true);}
    async function tab(n){await app.ctx.display.onTab(n);await view();}
    async function click(key){
        const t=app.display.pageTargets.find(t=>t.key===key);
        assert(t,key);await t.run();await view();
    }
    async function round(){
        calls.length=0;
        while(pending.ms>400){clock.advance(400);pending.ms-=400;await view();}
        const job=pending;pending=null;clock.advance(job.ms);
        await job.fn();await view();
        assert(pending);
        assert.equal(new Set(calls).size,calls.length,'duplicate '+calls);
        assert(!calls.some(k=>retired.includes(k)),calls.join());
        return calls.slice();
    }
    async function many(n){
        const requests=[];
        for(let i=0;i<n;i++)requests.push(...await round());
        return requests;
    }
    try{
        app.start();
        for(let i=0;i<80 && !app.handlers.BTN_PAGE;i++)await new Promise(r=>setTimeout(r,50));
        assert(app.handlers.BTN_PAGE && source && logger && stopped.length);
        // Dwell must be continuous. A pause, stale speed or a malformed
        // packet cannot authorize stationary-only channel or report actions.
        assert(!allowed());
        const dwell=()=>{
            speed(0);assert(!allowed());
            clock.advance(1000);speed(0);clock.advance(1000);speed(0);assert(!allowed());
            clock.advance(1);assert(allowed());
        };
        dwell();clock.advance(2100);assert(!allowed());dwell();
        speed(50);assert(!allowed());dwell();speed(null);assert(!allowed());dwell();
        stop(true);assert(!allowed());stop(false);assert(!allowed());dwell();

        // Only an explicitly saved, visible page spends layout slots. No
        // pressure, fuel or mixture read belongs to an empty position.
        {
            const custom=Array(42).fill('');
            custom[0]='lambda';custom[6]='hpfp';custom[7]='timing';
            app.settings.set('gaugeSlots_head','v1:'+custom.join(','));
            await tab(0);
            const first=await many(4);
            assert(first.includes('lambda')&&!first.includes('hpfp')&&!first.includes('timing'),first.join());
            await click('slots.right');
            const second=await many(6);
            assert(second.includes('hpfp')&&second.includes('timing')&&!second.includes('lambda'),second.join());
            assert(!second.includes('boostTarget')&&!second.includes('ethanol'));
            app.settings.set('gaugeSlots_head','');await view();
        }
        // No reactivation of the retired transmission signal. Only EGS
        // responses can drive temperature, even when an old payload exists.
        assert(!handlers.basicDataSet);
        await tab(0);assert((await many(8)).includes('egs'));
        assert.equal(state().egs,81);assert.equal(state().freshness.egs.source,'EGS oil sensor');
        assert(!('gearbox' in state()));
        handlers.statusGearboxDrive({statusActualGearDrive:'G3',statusActualStageDrive:'D'});
        assert.equal(state().gear,'3');
        clock.advance(2050);assert.equal(state().gear,'');
        handlers.statusGearboxDrive({statusActualGearDrive:'N_OR_P',statusActualStageDrive:'D'});
        assert.equal(state().gear,'D');
        app.settings.set('showEgs','off');clock.advance(15500);
        assert(!(await many(8)).includes('egs'));assert.equal(state().egs,null);
        app.settings.set('showEgs','auto');await tab(3);
        assert((await many(6)).includes('egs'));assert.equal(state().egs,81);

        // Turbo has no independent rail consumer. Port, a visible external
        // field, a pull or a frozen recording are separate, additive demands.
        await tab(2);await click('live.tab.turbo');
        const turbo=await many(4);
        assert(turbo.includes('boost') && turbo.includes('boostActual'));
        assert(!turbo.includes('hpfp') && !turbo.includes('lpfp'));
        visible.add('hpfp');await view();
        assert((await round()).includes('hpfp') && !calls.includes('lpfp'));
        visible.add('lpfp');await view();
        assert((await round()).includes('hpfp') && calls.includes('lpfp'));
        visible.clear();await click('live.tab.port');
        for(let i=0;i<4;i++){
            const keys=await round();
            assert(keys.includes('lpfp') && keys.includes('hpfp') && !keys.includes('boost'));
        }
        await click('live.tab.turbo');
        pulling=true;
        const pull=await round();
        for(const k of ['boostTarget','boostActual','lpfp','hpfp','lambda','timing'])assert(pull.includes(k),k);
        pulling=false;
        app.settings.set('logChannels','boost,gearbox,hpfp,egs,lambda');
        logger.start(false);assert(logger.rec);assert.deepEqual(new Set(logger.rec.ch),new Set(['hpfp','egs','lambda']));
        for(let i=0;i<6;i++){
            const keys=await round();
            for(const k of ['hpfp','egs','lambda'])assert(keys.includes(k),k);
            assert(!keys.includes('lpfp'));
        }
        logger.stop();

        // A full six-slot logger preview used to starve an acknowledged
        // mixture readout indefinitely. The preview may rotate its own
        // work, but must not add a column, steal a recording or bypass
        // link sharing. Include the private warning input in the stress.
        const preview='boostActual,boostTarget,iat,timing,hpfp,egs';
        app.settings.set('logChannels',preview);
        await tab(4);await many(3);await tab(5);
        assert.deepEqual(new Set(logger.channels()),new Set(preview.split(',')));
        visible.add('lambda');visible.add('boostActual');visible.add('egs');await view();
        for(const ms of [25,100,250]){
            delay=ms;const used=new Set();
            for(let n=0;n<14;n++){
                const keys=await round();
                assert(keys.filter(k=>!['boost','baro'].includes(k)).length<=3,'preview budget '+keys);
                for(const k of keys)used.add(k);
                if(n>1){
                    assert.equal(state().lambda,values.lambda,'missing preview AFR at '+ms);
                    assert.equal(state().boostActual,.55);
                    assert(!state().mixturePaused);
                }
            }
            for(const k of preview.split(',').concat('lambda'))assert(used.has(k),'starved preview '+k);
            assert.equal(app.settings.get('logChannels'),preview);
            assert(!logger.rec);
        }
        // The external fields are still visible when their logger picks
        // are off. Keep the preview bounded and refuse this extra work
        // after a switch to a recording, sharing or a withdrawn layer.
        app.settings.set('logChannels','iat,timing');
        visible.add('hpfp');visible.add('lpfp');
        await view();
        const seen=[];
        for(let i=0;i<18;i++){
            const group=await round();
            assert(group.filter(k=>!['boost','baro'].includes(k)).length<=3);
            seen.push(...group);
            if(i>6){
                assert.equal(state().egs,values.egs);
                assert.equal(state().lambda,values.lambda);
                assert.equal(state().boostActual,.55);
            }
        }
        for(const k of ['boostActual','boostTarget','egs','lambda','iat','timing','hpfp','lpfp'])
            assert(seen.includes(k),'missing preview field '+k);
        assert.equal(app.settings.get('logChannels'),'iat,timing');
        visible.delete('hpfp');visible.delete('lpfp');
        delay=25;shared=true;
        const limited=await many(5);
        for(const k of ['lambda','boostActual','boostTarget','egs','hpfp','lpfp'])
            assert(!limited.includes(k),'shared '+k);
        shared=false;
        let withdrawn=false;
        intercept=k=>{
            if(k==='boostTarget'){withdrawn=true;visible.clear();}
        };
        for(let n=0;n<4 && !withdrawn;n++)await round();
        assert(withdrawn && !calls.includes('boostActual'),'preview must recheck after grant loss');
        intercept=null;
        for(const k of ['boostActual','lambda','egs','lpfp'])visible.add(k);
        app.settings.set('logChannels','iat,timing,hpfp');
        await view();logger.start(false);assert(logger.rec);
        const frozen=await many(10);
        for(const k of ['lambda','boostActual','boostTarget','lpfp','egs'])
            assert(!frozen.includes(k),'preview leaked into recording '+k);
        assert.deepEqual(new Set(logger.rec.ch),new Set(['iat','timing','hpfp']));
        logger.stop();
        app.settings.set('logChannels',preview);
        visible.clear();assert(!(await many(5)).includes('lambda'));
        // Fuel has independent pressure alerts. A hidden or shared
        // renderer must not reserve the private input.
        await tab(4);assert(!(await round()).includes('boost'));
        visible.add('boostActual');await view();
        assert((await round()).includes('boost'),'Fuel lost its active external warning input');
        shared=true;assert(!(await round()).includes('boost'));shared=false;
        visible.clear();await tab(2);await click('live.tab.turbo');

        // Independent pair slots. A refused or invalid field backs off
        // without muting its sibling. Sport input stays private to alerts.
        await tab(4);await many(2);
        handlers.statusNewCurrentUnitsStatusExt({unitOfMeasurementAirPressure:1});
        sport(55);sport(85);
        assert.equal(state().boostActual,.55);assert.equal(state().boostTarget,.65);
        assert(state().boostAlert.liveLoad);assert.equal(state().boostAlert.source,'Sport display');
        assert.equal(state().boostOverlay,null);assert(!('boost' in state()));
        // Exercise the actual parser. Simultaneous fields still have
        // separate identities and an unknown physical comparison site.
        wire=true;
        await round();
        const joint=state(), stamp=joint.freshness.boostTarget.pressure.at;
        assert.equal(packets,1);
        assert.equal(stamp,joint.freshness.boostActual.pressure.at);
        assert.equal(joint.boostTarget,.65);assert.equal(joint.boostActual,.55);
        assert.equal(joint.boostOverlay,null);
        shared=true;await round();assert.equal(packets,3);
        assert(state().freshness.boostActual.pressure.at>state().freshness.boostTarget.pressure.at);
        shared=false;intercept=k=>{if(k==='packet'){stop(true);stop(false);}};
        await round();assert.equal(packets,4);
        assert.equal(state().boostTarget,null);assert.equal(state().boostActual,null);
        intercept=null;await round();assert.equal(packets,5);
        assert(state().freshness.boostActual.pressure.at>stamp);
        // A faster reply must not strand a selected refresh just before
        // it becomes due. Count actual attempts, never duplicate a read.
        delay=100;await tab(0);await many(8);
        app.settings.set('logChannels',preview+',lambda');
        logger.start(false);assert(logger.rec && logger.rec.ch.includes('lambda'));
        let deferred=0;
        intercept=k=>{
            if(k!=='lambda' || !calls.includes('boostActual'))return;
            const f=state().freshness.lambda;
            if(f.status==='VALID')assert(f.ageMs-delay>=750);
            deferred++;
        };
        for(let i=0;i<32;i++)await round();
        assert(deferred>0,'selected mixture opportunity after combined pressure reply');
        intercept=null;logger.stop();delay=25;await tab(4);
        wire=false;
        values.boostTarget=null;
        const first=await many(6);
        assert.equal(first.filter(k=>k==='boostTarget').length,3);
        assert.equal(first.filter(k=>k==='boostActual').length,6);
        assert.equal(state().boostTarget,null);assert.equal(state().boostActual,.55);
        shared=true;assert(!(await round()).includes('boostActual'));
        shared=false;clock.advance(30100);values.boostTarget=165;values.boostActual=null;
        const second=await many(6);
        assert.equal(second.filter(k=>k==='boostActual').length,3);
        assert.equal(second.filter(k=>k==='boostTarget').length,6);
        assert.equal(state().boostTarget,.65);assert.equal(state().boostActual,null);
        values.boostActual=155;clock.advance(30100);pick.boostActual=99;
        await round();assert.equal(state().boostActual,null);
        pick.boostActual=0;assert(!(await round()).includes('boostActual'));
        clock.advance(30100);await round();assert.equal(state().boostActual,.55);
        app.settings.set('showBoostCtl','off');clock.advance(3010);
        assert(!(await many(3)).includes('boostActual'));assert.equal(state().boostActual,null);
        app.settings.set('showBoostCtl','on');await round();
        assert.equal(state().boostActual,.55);

        // No F459, target or actual reading may outlive its measured
        // reference. Refreshing the reference does not renew old samples.
        pick.hpfp=1;values.hpfp=139;
        stop(true);stop(false);assert.equal(state().boostActual,null);
        let ref;
        intercept=k=>{if(k==='baro')ref=Date.now();};
        await round();assert(ref);assert.equal(state().hpfp,139);
        assert.equal(state().freshness.hpfp.source,'Rail minus atmosphere');
        values.baro=null;clock.advance(ref+118800-Date.now());
        await round();assert.equal(state().boostActual,.55);assert.equal(state().hpfp,139);
        clock.advance(ref+120000-Date.now());
        assert.equal(state().boostActual,null);assert.equal(state().boostTarget,null);
        assert.equal(state().hpfp,null);
        // A paused poll cannot publish the target or proceed to the next slot.
        stop(true);stop(false);values.baro=95;
        intercept=k=>{if(k==='boostTarget'){stop(true);stop(false);}};
        assert(!(await round()).includes('boostActual'));
        assert.equal(state().boostTarget,null);assert.equal(state().hpfp,null);
        intercept=null;await round();
        assert.equal(state().boostActual,.60);assert.equal(state().boostTarget,.70);
        assert.equal(state().hpfp,139.05);
        link.parkedSince=Date.now();assert(!(await round()).includes('boostActual'));
        link.parkedSince=0;stop(true);assert.equal((await round()).length,0);
        assert.equal(state().boostActual,null);stop(false);

        // A persistent renderer must not suppress background reads. On a
        // shared link it must not create these independent rounds at all.
        await tab(3);for(const k of ['lambda','boostActual','egs'])visible.add(k);
        await view();await many(4);
        for(const ms of [25,100,250]){
            delay=ms;
            const used=[];
            for(let n=0;n<32;n++){
                const keys=await round();
                assert(keys.filter(k=>!['boost','baro'].includes(k)).length<=3,'idle budget '+keys);
                assert.equal(keys.includes('boostActual'),keys.includes('boostTarget'));
                used.push(...keys);
                assert.equal(state().lambda,values.lambda);
            }
            for(const k of ['egs','iat','timing','lambda','hpfp','lpfp','oil','boostActual'])
                assert(used.includes(k),ms+' ms '+k);
        }
        shared=true;delay=25;
        assert(!(await many(5)).includes('lambda'));
        shared=false;visible.clear();app.settings.set('hezifiedActive',false,'user');
        assert.equal(state().egs,null);assert.equal(state().boostActual,null);
        assert.equal(state().gear,'');

        // A saved choice needs a real first observation in this session.
        // Do not warm every reader on the dashboard before opening the logger.
        async function cold(page,selection,external){
            app.settings.set('hezifiedActive',false,'user');
            visible.clear();
            app.settings.set('logChannels',selection);
            app.settings.set('hezifiedActive',true,'user');
            if(page!==null){
                await tab(page);
                if(page===2)await click('live.tab.turbo');
                await many(9);
            }
            if(external)visible.add('lambda');
            await tab(5);
            assert(!logger.rec);
        }
        async function qualify(page,selection,external,held){
            await cold(page,selection,external);
            for(const id of held)assert(logger.pending().includes(id),'expected a cold '+id);
            for(let i=0;i<10;i++){
                const keys=await round();
                assert(keys.filter(k=>!['boost','baro'].includes(k)).length<=3,'cold preview '+keys);
                assert.equal(keys.includes('boostActual'),keys.includes('boostTarget'));
                if(!logger.pending().length)break;
            }
            assert.deepEqual(logger.pending(),[],'still waiting after '+page+' with display '+external);
            assert.equal(app.settings.get('logChannels'),selection);
            logger.start(false);assert(logger.rec);
            assert.deepEqual(new Set(logger.rec.ch),new Set(selection.split(',')));
            logger.stop();
        }
        delay=100;
        await qualify(4,preview,true,['egs']);
        await qualify(0,preview,false,['timing']);
        await qualify(2,preview,true,['hpfp','timing']);
        await qualify(null,preview+',lambda',false,['lambda','egs','boostActual']);

        // No discovery for a hidden reader or while another client
        // shares the link. A pending key cannot enter an open recording.
        await cold(0,preview,false);
        app.settings.set('showTiming','off');
        assert(!(await many(5)).includes('timing'));
        app.settings.set('showTiming','auto');
        shared=true;assert(!(await many(5)).includes('timing'));shared=false;
        assert(logger.pending().includes('timing'));
        logger.start(false);assert(logger.rec);
        const columns=logger.rec.ch.slice();
        assert(!columns.includes('timing'));
        assert(!(await many(6)).includes('timing'));
        assert.deepEqual(logger.rec.ch,columns);logger.stop();
        assert((await many(6)).includes('timing'));
        assert(logger.channels().includes('timing'));

        // A saved EGS pick cannot grant discovery by itself. This also
        // covers the slow path when there are no other preview keys.
        for(const choice of ['egs',preview]){
            await cold(null,choice,false);
            for(const gate of ['shared','parked','off']){
                shared=gate==='shared';
                link.parkedSince=gate==='parked'?Date.now():0;
                link.offSince=gate==='off'?Date.now():0;
                assert(!(await many(5)).includes('egs'),'held EGS on '+gate+' for '+choice);
                assert(logger.pending().includes('egs'));
            }
            shared=false;link.offSince=link.parkedSince=0;
            delay=250;
            assert((await many(4)).includes('egs'),'EGS did not recover after sharing');
            assert(logger.channels().includes('egs'));
            shared=true;
            assert(!(await many(4)).includes('egs'),'optional EGS preview while shared');
            // An actual file keeps its own authorized selection on the
            // slower shared timer. Surface withdrawal cannot change it.
            logger.start(false);assert(logger.rec && logger.rec.ch.includes('egs'));
            assert((await many(5)).includes('egs'));
            logger.stop();shared=false;delay=100;
        }

        // Do not qualify a preview from a response that arrived after
        // withdrawal, even when no other field kept the fast loop awake.
        for(const gate of ['off','deselect','identity']){
            await cold(null,'egs',false);
            intercept=k=>{
                if(k!=='egs')return;
                if(gate==='off')link.offSince=Date.now();
                if(gate==='deselect')app.settings.set('logChannels',',');
                if(gate==='identity')identity.ident={present:true,family:'other'};
            };
            assert((await round()).includes('egs'));
            intercept=null;
            assert.equal(state().egs,null,'accepted late preview '+gate);
            link.offSince=0;identity.ident={present:false};
            app.settings.set('logChannels','egs');
            assert(logger.pending().includes('egs'));
            assert((await round()).includes('egs'));
            assert.equal(state().egs,values.egs);
        }

        // Give EGS its normal fourth turn, including refusal and
        // cooldown. Do not sacrifice display demand on every round.
        await cold(4,preview,true);
        values.egs=null;
        const refused=await many(12);
        assert.equal(refused.filter(k=>k==='egs').length,3);
        assert(refused.includes('lambda'));
        assert(logger.pending().includes('egs'));
        values.egs=81;assert(!(await many(6)).includes('egs'));
        clock.advance(30100);await view();
        assert((await many(4)).includes('egs'));
        assert.equal(state().egs,81);

        // Changing saved fields in the first callback must invalidate
        // the rest of a provisional pair. No retired key is a request.
        await cold(null,'boostActual,boostTarget,iat,timing,gearbox,boost,lpfp',false);
        let cancelled=false;
        intercept=k=>{
            if(k==='boostTarget'){
                cancelled=true;
                app.settings.set('logChannels','iat,timing,gearbox,boost,lpfp');
            }
        };
        for(let i=0;i<6 && !cancelled;i++)await round();
        assert(cancelled && !calls.includes('boostActual'));
        intercept=null;
        for(const k of await many(5))
            assert(!['boostTarget','boostActual','boost','egs','lpfp'].includes(k),k);
        assert.deepEqual(new Set(logger.channels()),new Set(['iat','timing']));

        // An excluded family must not use a held setting as permission
        // to probe for a new measurement in the logger.
        await cold(null,'lambda,timing',false);
        identity.ident={present:true,family:'other'};
        await view();
        assert(!(await many(6)).includes('lambda'));
        assert.deepEqual(logger.channels(),[]);
        logger.start(false);assert(!logger.rec);
        identity.ident={present:false};
        assert((await many(5)).includes('lambda'));
        assert(logger.channels().includes('lambda'));
        app.settings.set('hezifiedActive',false,'user');
        assert.equal(attempts,0);assert.deepEqual(errors,[]);
    }finally{
        app.shutdown();fs.rmSync(dir,{recursive:true,force:true});
    }
}
(async()=>{
    if(['ID7','ID8'].includes(process.argv[3]))return check(process.argv[3]);
    for(const id of ['ID7','ID8'])
        require('child_process').execFileSync(process.execPath,[__filename,stage,id],{stdio:'inherit'});
    console.log('ID7/ID8 demand, pressure, gear, EGS, dwell, isolation, shared budgets and retirement passed.');
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
