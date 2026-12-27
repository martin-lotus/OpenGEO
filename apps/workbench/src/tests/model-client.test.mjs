import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createModelClient} from '../model-client.mjs';
import {loadModelEnvironment,MODEL_ENV_PATH} from '../model-config.mjs';
import {openStore,provisionUser,currentQuestions} from '../core.mjs';
import {createApp} from '../app.mjs';
const env={GEO_ENABLE_AI:'1',DEEPSEEK_API_KEY:'TEST-deepseek',QWEN_BASE_URL:'https://gateway.example/v1',QWEN_MODEL:'qwen3.8-max-0902',QWEN_API_KEY:'TEST-qwen'};
const response=content=>Response.json({choices:[{finish_reason:'stop',message:{content}}]});
test('DeepSeek succeeds without calling Qwen; status is sanitized; switch off prevents all calls',async()=>{
 const calls=[];
 const c=createModelClient({env,fetchImpl:async(url,o)=>{
  calls.push(url);assert.equal(url,'https://api.deepseek.com/chat/completions');assert.equal(o.headers.Authorization,'Bearer TEST-deepseek');
  const b=JSON.parse(o.body);assert.equal(b.model,'deepseek-flash');assert.deepEqual(b.response_format,{type:'json_object'});assert.deepEqual(b.thinking,{type:'disabled'});return response('{"ok":true}');
 }});
 assert.equal(c.status().connection_verified,false);assert.equal(calls.length,0);
 assert.equal((await c.generate([{role:'user',content:'JSON TEST'}])).model,'deepseek-flash');assert.equal(calls.length,1);assert.equal(c.status().last_provider,'deepseek');assert.ok(!JSON.stringify(c.status()).includes('TEST-'));
 const off=createModelClient({env:{...env,GEO_ENABLE_AI:'0'},fetchImpl:()=>assert.fail('disabled network')});assert.equal(off.status().enabled,false);await assert.rejects(off.generate([]),{status:503});
});
for(const failure of ['network',401,429,500,'empty','json','length','oversize','business'])test('DeepSeek failure falls back once: '+failure,async()=>{
 const calls=[];
 const c=createModelClient({env,fetchImpl:async(url,o)=>{
  calls.push(url);
  if(url.includes('deepseek')){
   if(failure==='network')throw Error('TEST secret upstream error');
   if(typeof failure==='number')return new Response('TEST',{status:failure});
   if(failure==='empty')return response(' ');
   if(failure==='json')return new Response('not JSON');
   if(failure==='length')return Response.json({choices:[{finish_reason:'length',message:{content:'{}'}}]});
   if(failure==='oversize')return response('x'.repeat(512001));
   return response('{"invalid":true}');
  }
  assert.equal(o.headers.Authorization,'Bearer TEST-qwen');assert.equal(JSON.parse(o.body).model,'qwen3.8-max-0902');return response('{"ok":true}');
 }});
 const reply=await c.generate([],{validate:r=>assert.equal(JSON.parse(r.content).ok,true)});
 assert.equal(reply.provider,'custom');assert.equal(c.status().last_model,'qwen3.8-max-0902');assert.equal(calls.length,2);
});
test('both fail without retry or leaking upstream errors; missing primary and disabled fallback',async()=>{
 let calls=0;const transport=async()=>{calls++;throw Error('SECRET upstream text')};
 const c=createModelClient({env,fetchImpl:transport});await assert.rejects(c.generate([]),e=>e.status===502&&!e.message.includes('SECRET'));assert.equal(calls,2);assert.equal(c.status().connection_verified,false);
 calls=0;const noFallback=createModelClient({env:{...env,GEO_ENABLE_QWEN:'0'},fetchImpl:transport});await assert.rejects(noFallback.generate([]));assert.equal(calls,1);
 calls=0;const onlyQwen=createModelClient({env:{...env,DEEPSEEK_API_KEY:''},fetchImpl:async url=>{calls++;assert.equal(url,'https://gateway.example/v1/chat/completions');return response('{}')}});assert.equal((await onlyQwen.generate([])).provider,'custom');assert.equal(calls,1);
 calls=0;const badEndpoint=createModelClient({env:{...env,DEEPSEEK_CHAT_COMPLETIONS_URL:'https://example.invalid',GEO_ENABLE_QWEN:'0'},fetchImpl:transport});assert.equal(badEndpoint.status().enabled,false);await assert.rejects(badEndpoint.generate([]));assert.equal(calls,0);
});
test('config uses canonical path, explicit environment wins, missing config works, no shell execution or unrelated file settings',()=>{
 assert.equal(fileURLToPath(MODEL_ENV_PATH),fileURLToPath(new URL('../../../../config/.env.local',import.meta.url)));
 const dir=mkdtempSync(join(tmpdir(),'geo-config-TEST-'));try{
  const path=join(dir,'.env.local');writeFileSync(path,'DEEPSEEK_API_KEY="TEST-file"\nDEEPSEEK_MODEL=deepseek-v4-pro\nNODE_OPTIONS=unsafe\nGEO_ENABLE_AI=1\nARK_API_KEY=TEST-ark\nARK_MODEL=TEST-ark-model\n');
  const loaded=loadModelEnvironment({path,env:{DEEPSEEK_API_KEY:'TEST-env'}});assert.equal(loaded.DEEPSEEK_API_KEY,'TEST-env');assert.equal(loaded.DEEPSEEK_MODEL,'deepseek-v4-pro');assert.equal(loaded.NODE_OPTIONS,undefined);assert.equal(loaded.ARK_API_KEY,'TEST-ark');assert.equal(loaded.ARK_MODEL,'TEST-ark-model');
  assert.deepEqual(loadModelEnvironment({path:join(dir,'missing'),env:{}}),{});
 }finally{rmSync(dir,{recursive:true,force:true})}
});
test('real intent handler validates primary structure before fallback and records actual model; unauthorized requests never call providers',async()=>{
 const s=openStore();let calls=0;const payload={groups:{region:[],role:[],category:['销售工具'],scenario:[],need:[],angle:['如何选择']},candidates:[{text:'机构如何选择销售工具？'}]};
 const client=createModelClient({env,fetchImpl:async url=>{calls++;return response(JSON.stringify(url.includes('deepseek')?{wrong:true}:payload))}});
 try{
  provisionUser(s,{username:'TEST-admin',password:'TEST-only-password'});const app=createApp(s,{modelClient:client});let cookie='';
  const call=async(path,body)=>{const r=await app(new Request('http://127.0.0.1:8787'+path,{method:'POST',headers:{origin:'http://127.0.0.1:8787','content-type':'application/json',cookie},body:JSON.stringify(body)}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()}};
  await call('/api/login',{username:'TEST-admin',password:'TEST-only-password'});const {data:{id:brand_id}}=await call('/api/brands',{name:'TEST company'});
  const body={brand_id,mode:'ai',count:1,profile:{category:'销售工具',role:'机构负责人',industry:'服务业',region:'中国',scenario:'团队管理',stage:'选型',need:'流程管理'}};
  assert.equal((await call('/api/intent/runs',body)).status,403);assert.equal(calls,0);
  const result=await call('/api/intent/runs',{...body,authorized:true});assert.equal(result.status,200,JSON.stringify(result));assert.equal(calls,2);assert.equal(result.data.model,'qwen3.8-max-0902');
  const imported=await call('/api/intent/runs/'+result.data.id+'/import',{candidate_ids:[result.data.candidates[0].id],preview_revision:result.data.revision,preview_token:result.data.preview_token});assert.equal(imported.status,200);assert.match(currentQuestions(s)[0].origin,/qwen3.8-max-0902/);
 }finally{s.close()}
});

test('legacy gateway requires an explicit HTTPS destination and model before using a key',async()=>{
 for(const overrides of [{QWEN_BASE_URL:''},{QWEN_MODEL:''},{QWEN_BASE_URL:'http://gateway.example/v1'},{QWEN_CHAT_COMPLETIONS_URL:'https://gateway.example/v1?key=bad'}]){
  const client=createModelClient({env:{...env,DEEPSEEK_API_KEY:'',...overrides},fetchImpl:()=>assert.fail('unexpected request')});
  assert.equal(client.status().enabled,false);
  await assert.rejects(client.generate([]),{status:503});
 }
});
