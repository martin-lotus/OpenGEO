#!/usr/bin/env node
// Actual website query + isolated GEO SQLite/API receipt round-trip. Never opens the production DB.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {openStore,provisionUser} from '../core.mjs';
import {createApp} from '../app.mjs';
import {platforms} from './adapter.mjs';
const execute=promisify(execFile),options={};
for(let i=2;i<process.argv.length;i+=2){if(!['--platform','--profile','--conversation','--question'].includes(process.argv[i])||!process.argv[i+1])throw Error('使用：node live-smoke.mjs --platform '+Object.keys(platforms).join('|')+' --profile PROFILE [--conversation URL]');options[process.argv[i].slice(2)]=process.argv[i+1];}
const key=options.platform;
if(!Object.hasOwn(platforms,key))throw Error('请选择已接入的网页采样平台');
const stamp=new Date().toISOString().replace(/[:.]/g,'-'),directory=fileURLToPath(new URL('../../.local/web-sampling/live-'+key+'-'+stamp+'/',import.meta.url));
mkdirSync(directory,{recursive:true,mode:0o700});
const save=(name,value)=>writeFileSync(join(directory,name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
const store=openStore(join(directory,'isolated.sqlite')),app=createApp(store,{environment:'LIVE_SAMPLING_ISOLATED'});
let origin,cookie='';
const server=createServer(async(req,res)=>{
 try{const chunks=[];for await(const chunk of req)chunks.push(chunk);const r=await app(new Request(origin+req.url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})}));res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end('{}');}
});
const api=async(path,method='GET',body)=>{const r=await fetch(origin+path,{method,headers:{origin,cookie,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const value=await r.json();if(!r.ok)throw Error('GEO HTTP '+r.status+': '+JSON.stringify(value));return value;};
async function cli(args){const {stdout}=await execute(process.execPath,[fileURLToPath(new URL('./cli.mjs',import.meta.url)),...args],{env:{...process.env,GEO_SAMPLING_COOKIE:cookie},timeout:600000,maxBuffer:10_000_000});return stdout;}
try{
 await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done);});origin='http://127.0.0.1:'+server.address().port;
 const password=randomBytes(24).toString('hex');provisionUser(store,{username:'TEST-live-sampling',password});await api('/api/login','POST',{username:'TEST-live-sampling',password});
 const brand=await api('/api/brands','POST',{name:'TEST 公开文档工具采样',website:'https://example.invalid/'});
 const question=options.question||(key==='google-ai-overview'?'What are the differences between Notion and Google Docs for team collaboration?':'请联网查找并比较 Notion 与飞书文档的公开功能差异，附上各自官方网站链接。请用中文简要回答。');
 const q=await api('/api/questions','POST',{brand_id:brand.id,text:question,kind:'information',status:'active'});
 const batch=await api('/api/batches','POST',{title:'TEST 真实网页联调 '+platforms[key].name,brand_id:brand.id,questions:[q.id],sources:[{platform:platforms[key].name,source_type:'client',session_mode:'new',model:'unknown',network_mode:'unknown',locale:key==='google-ai-overview'?'en':'zh-CN'}],rounds:1});
 const task=(await api('/api/tasks')).find(t=>t.business_ref===batch.id);if(!task)throw Error('隔离采样任务未生成');
 await cli(['export','--task',task.id,'--out',join(directory,'task.json'),'--base',origin]);
 console.log(JSON.stringify({state:'query_starting',platform:key,directory,question}));
 await cli(['collect','--task-file',join(directory,'task.json'),'--out',join(directory,'capture'),...(options.profile?['--profile',options.profile]:[]),...(options.conversation?['--conversation',options.conversation]:[]),'--timeout','180']);
 const imported=JSON.parse(await cli(['import','--dir',join(directory,'capture'),'--base',origin]));
 const duplicate=JSON.parse(await cli(['import','--dir',join(directory,'capture'),'--base',origin]));
 const answers=await api('/api/answers'),raw=JSON.parse(readFileSync(join(directory,'capture','raw.json'))),prepared=JSON.parse(readFileSync(join(directory,'capture','prepared.json')));
 if(answers.length!==1||answers[0].answer_text!==raw.answer.text||answers[0].task_state!=='review_required'||duplicate.duplicate!==true)throw Error('真实回收或重复导入验证失败');
 save('answers.json',answers);
 const summary={state:'live_answer_imported_pending_evaluation',platform:key,question,isolated:true,production_db_touched:false,recovered_existing:Boolean(options.conversation),source_surface:raw.extraction?.source_surface??key,answer_chars:raw.answer.text.length,citations:prepared.receipt.citations.length,conversation_url:prepared.receipt.evidence_url,warnings:prepared.warnings,imported,duplicate_import_skipped:duplicate.duplicate,completed_at:new Date().toISOString()};
 save('summary.json',summary);console.log(JSON.stringify({...summary,directory},null,2));
}catch(error){save('smoke-failure.json',{platform:key,state:'not_completed',error:error.message,at:new Date().toISOString()});console.error('真实联调未完成：'+directory+'\n'+error.message);process.exitCode=1;}
finally{await new Promise(done=>server.close(done));store.close();}
