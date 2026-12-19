'use strict';
// Every identity and every file in this test is synthetic. Never open the
// machine's data folder or connect an SDK, transport, or vehicle.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert').strict;
const root=path.resolve(process.argv[2]||'dist/hezified','source/javascript');
const load=name=>require(path.join(root,name));
const {DiagLink}=load('diaglink'),{Controller}=load('controller');
const Privacy=load('kit/log_privacy'),{SafeBoot}=load('kit/safeboot');
const Debug=load('hz_debug'),spec=load('kit/app-spec.json');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hz-privacy-'));
const marker='Z'.repeat(16)+'8',privateTag='SYNTHETIC-ONLY-MARKER';
const secret={vin:marker,sgbdIndex:privateTag,hw:privateTag,sw:privateTag};
const reject=value=>{
    const text=typeof value==='string'?value:JSON.stringify(value);
    assert(!text.toUpperCase().includes(marker)&&!text.includes(privateTag),'identity marker escaped');
};
async function check(){
    const sent=[],lines=[],capture=(...args)=>lines.push(args.join(' '));
    const log={info:capture,error:capture,warn:capture};
    const link=new DiagLink({},log);
    link.available=true;
    link.readDid=async did=>{
        sent.push(did.join(':'));
        return {ok:true,data:[0xFA,0xCE,0xAD]};
    };
    const ident=await link.identifyDme();
    assert(!sent.includes([0xf1,0x90].join(':')),'no vehicle identity query');
    assert(!('vin' in ident));
    assert.equal(ident.sgbdIndex,'FA CE AD');
    assert.equal(lines.length,1);
    assert(lines[0].startsWith('DME status '));
    assert.deepEqual(JSON.parse(lines[0].slice('DME status '.length)),{
        present:true,twin:false,hardwareRead:true,softwareRead:true,flapSupported:true
    });
    assert(!lines.join('').includes('FA CE AD'));
    const controller=new Controller({log,settings:{get(){return false;}}});
    controller.ident={...secret,present:true};
    assert.equal(controller.view().dme,'detected');
    const fault=new Error('Read failed '+marker);
    const failing=new DiagLink({},log);failing.available=true;
    failing.diag={physical:async()=>{throw fault;}};
    const error=await failing.readDid([0,1]);assert(!error.ok);reject(error);
    for(const value of [marker,marker.toLowerCase(),secret,JSON.stringify(secret),fault,
        'DME ident: '+privateTag,'vehicleIdentificationNumber='+privateTag,'62 F1 90 30 31 '+privateTag]){
        reject(Privacy.message([value]));
    }
    // Legacy SDK reports may use hex strings, buffers, decimal arrays,
    // short identity keys or prefixed hex. Check encoded payloads as well.
    const encoded=Buffer.concat([Buffer.from([0x62,0xf1,0x90]),Buffer.from(marker)]);
    for(const item of [encoded,Array.from(encoded),encoded.toString('hex'),
        'DID 0x62 0xf1 0x90 0x30 0x31',{vinLast7:marker.slice(-7)},{shortVin:marker.slice(-7)}]){
        assert.equal(Privacy.message([item]),'[identity omitted]');
    }
    const circular={};circular.c=circular;
    assert.equal(Privacy.message([circular]),'[message unavailable]');
    assert.equal(Privacy.message(['Renderer waiting',4]),'Renderer waiting 4');

    // Run the exact staged logging block with local stand-ins for both sinks.
    const source=fs.readFileSync(path.join(root,'kit/mgu.js'),'utf8');
    const block=source.slice(source.indexOf('function fileLog('),source.indexOf('// crashes otherwise'));
    const sdk={warn:capture,info:capture,debug:capture,error:capture};
    const file=path.join(dir,'synthetic.log');
    const sinks=new Function('fs','LOG_FILE','SPEC','sdkLog','LogPrivacy',block+'\nreturn {log,fileLog};')(fs,file,spec,sdk,Privacy);
    sinks.log.info('harmless message');
    sinks.log.warn(secret);sinks.log.error(fault);sinks.fileLog('FATAL',marker);
    sdk.warn(fault);sdk.error(JSON.stringify(secret));sdk.info('conditionalLoading '+marker);sdk.debug(fault);
    reject(lines);const body=fs.readFileSync(file,'utf8');reject(body);assert(body.includes('harmless message'));
    const boot=new SafeBoot(dir);
    boot.begin();boot.fail(fault);reject(fs.readFileSync(boot.file,'utf8'));
    fs.writeFileSync(boot.file,JSON.stringify({starting:{step:'main',error:marker}}));
    reject(boot.begin());reject(fs.readFileSync(boot.file,'utf8'));
    const support=load('hz_support').create(spec,dir);
    support.error(marker);reject(support.snapshot(secret));support.exportLocal(secret);
    const debug=Debug.create({dir,isolated:true,spec,platform:'ID8',active:()=>true});
    debug.event('startupFailed',fault);debug.mark();debug.flush();
    const session=debug.info().session;
    reject(session);reject(Debug.quick(session));reject(Debug.shortCluster(session));debug.shutdown();
    for(const name of fs.readdirSync(dir,{recursive:true})){
        const p=path.join(dir,name);
        if(fs.statSync(p).isFile())reject(fs.readFileSync(p,'utf8'));
    }
    // Even the legacy kit QR-log viewer must filter old entries before the
    // per-line length cutoff could leave an identifying partial token.
    const prefix='2026-01-01T01:02:03.000Z ';
    fs.writeFileSync(file,[prefix+'INFO normal',prefix+'INFO DME ident: '+JSON.stringify(secret),
        prefix+'SDK_ERROR '+'.'.repeat(150)+marker].join('\n'));
    const qr=load('kit/qrlog').logText(file);
    assert(qr.includes('normal')&&!qr.includes(marker.slice(0,4)));reject(qr);
    console.log('Synthetic DME privacy passed identity omission, diagnostic exceptions, SDK/file sinks, crash history, feedback, support and legacy QR logs');
}
check().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{console.error(e.stack);process.exitCode=1;});
