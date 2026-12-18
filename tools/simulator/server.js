'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),{spawn}=require('child_process');
const bundled=fs.existsSync(path.join(__dirname,'render-stage/source/javascript/kit/app-spec.json'));
const stage=bundled?path.join(__dirname,'render-stage'):path.resolve(__dirname,'../../dist/hezified');
const fixtures=bundled?path.join(__dirname,'telemetry-fixtures.json'):path.resolve(__dirname,'../../tests/telemetry-fixtures.json');
if(!fs.existsSync(path.join(stage,'source/javascript/kit/app-spec.json'))){
    console.error('Preview stage missing. Run python kit/tools/build.py --preview-only hezified in the repository.');process.exit(1);
}
const simulator=require('./render').create(stage,fixtures);
const page=fs.readFileSync(path.join(__dirname,'index.html'));
const schema=Buffer.from(JSON.stringify(simulator.schema));
let busy=false;
function send(res,code,type,body){
    res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(body);
}
const server=http.createServer((req,res)=>{
    if(req.method==='GET' && req.url==='/')return send(res,200,'text/html; charset=utf-8',page);
    if(req.method==='GET' && req.url==='/schema')return send(res,200,'application/json',schema);
    if(req.method==='POST' && req.url==='/render'){
        if(busy)return send(res,429,'text/plain','Renderer busy');
        if(req.headers.origin && req.headers.origin!=='http://127.0.0.1:'+server.address().port)
            return send(res,403,'text/plain','Local simulator requests only');
        let body='',tooLarge=false;
        req.setEncoding('utf8');
        req.on('data',chunk=>{if(tooLarge)return;body+=chunk;if(body.length>16000){tooLarge=true;send(res,413,'text/plain','Request too large');}});
        req.on('end',()=>{
            if(tooLarge)return;busy=true;
            try{
                const input=JSON.parse(body);
                const cv=simulator.render(input,summary=>res.setHeader('X-HEZIFIED-Simulation',JSON.stringify(summary)));
                // Keep the synthetic origin visible in standalone PNG exports.
                if(input.transport){
                    cv.fillRect(0,0,34,15,'#081322');
                    cv.text('SIM',4,12,12,'#ffc464',{literal:true});
                }
                send(res,200,'image/png',cv.png());
            }
            catch(e){send(res,400,'text/plain','Invalid simulation input');}
            finally{busy=false;}
        });return;
    }
    if(req.method==='POST' && req.url==='/quit' && req.headers.origin==='http://127.0.0.1:'+server.address().port){
        send(res,200,'text/plain','Simulator stopped');server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),1000).unref();return;
    }
    send(res,404,'text/plain','Not found');
});
server.listen(Number(process.env.HEZIFIED_SIM_PORT)||0,'127.0.0.1',()=>{
    const url='http://127.0.0.1:'+server.address().port;
    console.log('HEZIFIED desktop simulator: '+url+'\nOnly local synthetic data. Press Ctrl+C to stop.');
    if(process.argv.includes('--open') && process.platform==='win32'){
        const child=spawn('cmd.exe',['/d','/c','start','',url],{windowsHide:true,stdio:'ignore'});child.unref();
    }
});
