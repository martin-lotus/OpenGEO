import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import * as C from '../core.mjs';
import {evidencePrelude} from '../assets.mjs';
import {createApp} from '../app.mjs';
import * as E from './service.mjs';
import {startDoubao,doubaoReceipt,isDoubaoPilot,DOUBAO_WEB} from '../doubao.mjs';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(body,status=200)=>Response.json(body,{status,headers});
export function createEvidenceApp(s,{environment='TEST integration',allowLegacyPilot=false,...options}={}){
 E.install(s);const legacy=createApp(s,{...options,environment,reviewGuard:E.assertReviewable});
 return async req=>{
  const requestId=randomUUID();try{
   const url=new URL(req.url),p=url.pathname,m=req.method;
   const staticFiles={'/evidence':['index.html','text/html; charset=utf-8'],'/evidence.js':['app.js','text/javascript; charset=utf-8']};
   if(staticFiles[p]&&m==='GET'){const [name,type]=staticFiles[p];return new Response(p==='/evidence.js'?evidencePrelude+'\n;\n'+readFileSync(new URL('./public/'+name,import.meta.url),'utf8'):readFileSync(new URL('./public/'+name,import.meta.url)),{headers:{...headers,'Content-Type':type,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}});}
   const pilot=p==='/api/doubao/pilot'||/^\/api\/doubao\/tasks\/[^/]+\/receipt$/.test(p);
   const integration=pilot||p.startsWith('/api/evidence')||p.startsWith('/api/receipt-imports')||/^\/api\/tasks\/[^/]+\/evidence-package$/.test(p);
   const evaluate=p.match(/^\/api\/answers\/([^/]+)\/evaluate$/);
   if(!integration&&!evaluate)return legacy(req);
   const u=C.auth(s,req,options.sessionCookie??'geo_session');C.need(u,'请先登录',401);
   if(evaluate)return legacy(req);
   let b={};if(!['GET','HEAD'].includes(m)){
    C.need(req.headers.get('origin')===url.origin,'来源无效',403);C.need(req.headers.get('content-type')?.split(';')[0]==='application/json','需要 JSON 请求',415);
    // Bound streamed bodies as well as the HTTP server's transport limit.
    const reader=req.body?.getReader();let size=0;const chunks=[];if(reader)while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>7500000){await reader.cancel();throw new E.IntegrationError(413,'BODY_LIMIT','请求超过 7.5 MB')}chunks.push(Buffer.from(value));}
    try{b=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}')}catch{throw new E.IntegrationError(400,'INVALID_JSON','JSON 格式无效')}
   }
   if(p==='/api/doubao/pilot'&&m==='POST')return allowLegacyPilot?json(startDoubao(s,u,b),201):json({error:'豆包人工试点已结束，请使用网页监测'},410);
   const manualPilot=p.match(/^\/api\/doubao\/tasks\/([^/]+)\/receipt$/);if(manualPilot&&m==='POST')return json(doubaoReceipt(s,u,manualPilot[1],b));
   if(p==='/api/evidence'&&m==='POST')return json(E.upload(s,u,b),201);
   if(p==='/api/evidence'&&m==='GET')return json(E.files(s,u,url.searchParams.get('task_id'),{page:url.searchParams.get('page')??1,search:url.searchParams.get('search')??''}));
   let x=p.match(/^\/api\/evidence\/([^/]+)\/(download|review|withdraw|purge)$/);
   if(x){if(x[2]==='download'&&m==='GET'){const f=E.download(s,u,x[1]);return new Response(f.bytes,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename=\"evidence\"; filename*=UTF-8''"+encodeURIComponent(f.name),'Content-Security-Policy':"sandbox; default-src 'none'"}});}
    if(m==='POST'){if(x[2]==='review')return json(E.reviewFile(s,u,x[1],b));if(x[2]==='withdraw')return json(E.withdraw(s,u,x[1],b));if(x[2]==='purge')return json(E.purgeUnlinked(s,u,x[1],b));}}
   if(p==='/api/receipt-imports/preview'&&m==='POST')return json(E.preview(s,u,b));
   x=p.match(/^\/api\/receipt-imports\/([^/]+)\/commit$/);if(x&&m==='POST')return json(E.commit(s,u,x[1],b));
   x=p.match(/^\/api\/tasks\/([^/]+)\/evidence-package$/);if(x&&m==='GET')return json(E.taskInputHash(s,u,x[1]));
   return json({code:'NOT_FOUND',message:'操作不存在',request_id:requestId},404);
  }catch(e){return json({code:e.code??(e.status===403?'FORBIDDEN':'VALIDATION'),message:e instanceof C.Problem?e.message:'服务暂时无法完成请求',request_id:requestId},e.status??500);}
 };
}
