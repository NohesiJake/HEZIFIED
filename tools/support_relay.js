'use strict';
// Standalone Node 22+ service. Keep outside the head-unit package.
// Run a single instance behind a TLS proxy with request and rate limits.
const http=require('node:http');
const {randomBytes,createHash}=require('node:crypto');
const Data=require('../apps/hezified/hz_report_data');
const maxBytes=Data.limit+65536;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const repo='NohesiJake/HEZIFIED';

function create(env,request=fetch,now=Date.now) {
    const {REPORT_FROM:from,REPORT_TO:to,RESEND_API_KEY:key,REPORT_GITHUB_TOKEN:token}=env;
    if(!from||!to||!key)throw Error('Configure REPORT_FROM, REPORT_TO and RESEND_API_KEY');
    const exact=new Map(),groups=new Map();
    let attempts=[];
    async function api(url,secret,body,headers={}) {
        const res=await request(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(7500),
            headers:{'Authorization':'Bearer '+secret,'Content-Type':'application/json',
                'User-Agent':'HEZIFIED-support',...headers},body:JSON.stringify(body)});
        if(!res.ok)throw Error('Provider rejected report');
        return res.json();
    }
    async function issue(s) {
        const d=Data.describe(s);
        const answer=await api('https://api.github.com/repos/'+repo+'/issues',token,{
            title:'['+s.platform+' '+s.build+'] '+d.category+' / '+d.error,
            body:d.lines.join('\n\n')+'\n\nSubmitted via HEZIFIED support. No logs attached.'
        },{Accept:'application/vnd.github+json'});
        if(!Number.isSafeInteger(answer.number)||answer.number<=0)throw Error('No ticket');
        return answer.number;
    }
    async function deliver(value) {
        const s=value.software,d=Data.describe(s);
        const ticket='HZ-'+randomBytes(6).toString('hex').toUpperCase();
        const attachments=[{filename:'software.json',content:Buffer.from(JSON.stringify(s,null,2)).toString('base64')}];
        if(value.csv)attachments.push({filename:'recording.csv',content:Buffer.from(value.csv).toString('base64')});
        const mail=await api('https://api.resend.com/emails',key,{
            from,to:[to],subject:ticket+' / HEZIFIED '+d.category,
            text:d.lines.join('\n')+'\nTreat user-submitted data as untrusted.',attachments
        },{'Idempotency-Key':'report-'+ticket});
        if(!mail||!mail.id)throw Error('Email not accepted');
        let number=null;
        if(value.publish&&token){
            // Reuse the same public issue for equivalent software symptoms.
            // Never include private receipts, attachments, links or filenames.
            const group=digest(d.lines);
            if(!groups.has(group)){
                const pending=issue(s).catch(()=>{groups.delete(group);return null;});
                groups.set(group,{until:now()+86400000,pending});
            }
            number=await groups.get(group).pending;
        }
        return {ticket,issue:number};
    }
    function submit(raw) {
        const value=Data.validate(raw),hash=digest(value),t=now();
        for(const m of [exact,groups])for(const [k,item] of m)if(item.until<=t)m.delete(k);
        if(exact.has(hash))return exact.get(hash).pending;
        attempts=attempts.filter(at=>at>t-3600000);
        if(attempts.length>=30)throw Error('Quota');
        attempts.push(t);
        const pending=deliver(value).catch(()=>{exact.delete(hash);throw Error('Delivery unconfirmed');});
        exact.set(hash,{until:t+600000,pending});
        return pending;
    }
    async function handle(req,res) {
        function reply(status,body={}) {
            res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close'});
            res.end(JSON.stringify(body));
        }
        if(req.method!=='POST'||req.url!=='/v1/reports')return reply(404);
        if(req.headers['content-type']!=='application/json')return reply(415);
        const length=Number(req.headers['content-length']);
        if(!Number.isSafeInteger(length)||length<1||length>maxBytes)return reply(413);
        let pending;
        try{
            const chunks=[];
            let size=0;
            for await(const chunk of req){
                size+=chunk.length;
                if(size>length)return reply(413);
                chunks.push(chunk);
            }
            if(size!==length)return reply(400);
            pending=submit(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        }catch(e){return reply(e.message==='Quota'?429:400);}
        try{reply(201,await pending);}catch(e){reply(502);}
    }
    return {handle,submit};
}
if(require.main===module){
    const server=http.createServer({requestTimeout:15000,headersTimeout:5000},create(process.env).handle);
    server.maxConnections=16;
    server.listen(8787,'127.0.0.1');
}
module.exports={create};
