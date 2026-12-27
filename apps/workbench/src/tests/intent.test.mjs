import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,provisionUser} from '../core.mjs';
import {createApp} from '../app.mjs';
import {createQwenClient} from '../qwen.mjs';
const base='http://127.0.0.1:8787',pw='TEST-ONLY-PASSWORD';
const profile={category:'医美 AI 销售助手',role:'医美机构负责人',industry:'医美 B2B',region:'中国大陆',scenario:'咨询团队管理',stage:'选型',need:'销售流程管理'};
const groups={region:['中国大陆'],role:['医美机构负责人'],category:['AI 销售助手'],scenario:['咨询团队'],need:['采购选型'],angle:['如何选择','有哪些适合的']};
function session(app){let cookie;return async(p,method='GET',body)=>{const r=await app(new Request(base+p,{method,headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return{status:r.status,data:await r.json()};};}
test('F02 AI intent adapter: no authorization no calls; validated classified simulation, brand rejection, dedup, edit, selected active import and sampling',async()=>{
 const s=openStore();let calls=0;
 const client=createQwenClient({env:{GEO_ENABLE_QWEN:'1',QWEN_BASE_URL:'https://gateway.example/v1',QWEN_MODEL:'qwen3.8-max-0902',QWEN_API_KEY:'TEST-fixture-not-real'},fetchImpl:async(url,opts)=>{
  calls++;assert.equal(url,'https://gateway.example/v1/chat/completions');assert.equal(opts.headers.Authorization,'Bearer TEST-fixture-not-real');
  const request=JSON.parse(opts.body);assert.equal(request.model,'qwen3.8-max-0902');assert.ok(request.messages[1].content.includes('咨询团队管理'));assert.match(request.messages[0].content,/不.*搜索量/);
  const payload={groups:{...groups,role:[...groups.role,'TEST 品牌']},candidates:[
   {text:'医美机构如何选择 AI 销售助手？',persona:'机构负责人',intent:'选型采购',stage:'选型',theme:'销售助手'},
   {text:'医美机构如何选择AI销售助手?',persona:'机构负责人',intent:'选型采购',stage:'选型',theme:'销售助手'},
   {text:'TEST 品牌值得购买吗？',persona:'负责人',intent:'品牌',stage:'选型',theme:'销售助手'},
   {text:'连锁机构采购团队销售管理工具需要比较哪些维度？',persona:'连锁负责人',intent:'采购比较',stage:'研究',theme:'工具'}
  ]};return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(payload)}}]});
 }});
 try{
  provisionUser(s,{username:'TEST-admin',password:pw});const c=session(createApp(s,{environment:'TEST',qwenClient:client}));await c('/api/login','POST',{username:'TEST-admin',password:pw});
  const {id:brand_id}=(await c('/api/brands','POST',{name:'TEST 品牌',aliases:['TEST别名']})).data;
  let denied=await c('/api/intent/runs','POST',{brand_id,profile,mode:'ai',count:4});assert.equal(denied.status,403);assert.equal(calls,0);
  const status=(await c('/api/intent/status')).data;assert.equal(status.enabled,true);assert.ok(!JSON.stringify(status).includes('TEST-fixture-not-real'));
  const r=await c('/api/intent/runs','POST',{brand_id,profile,mode:'ai',authorized:true,count:4});assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(calls,1);
  let run=r.data;assert.equal(run.candidates.length,4);assert.equal(run.method,'ai');assert.equal(run.groups.role.length,1);assert.deepEqual(run.candidates.map(x=>x.state),['available','duplicate','rejected','available']);
  assert.match(run.source_disclaimer,/不代表真实客户搜索/);
  const edited=await c('/api/intent/candidates/'+run.candidates[3].id,'POST',{text:'连锁机构采购销售工具时应比较哪些维度？',persona:'连锁运营负责人',intent:'采购比较',stage:'选型',theme:'工具'});assert.equal(edited.status,200);
  run=edited.data;
  const imported=await c('/api/intent/runs/'+run.id+'/import','POST',{candidate_ids:run.candidates.map(x=>x.id),activate:true,preview_revision:run.revision,preview_token:run.preview_token});assert.equal(imported.status,200,JSON.stringify(imported));assert.equal(imported.data.imported.length,2);assert.equal(imported.data.skipped.length,2);
  const qs=(await c('/api/questions')).data;assert.equal(qs.length,2);assert.ok(qs.every(q=>q.intent_source==='ai'&&q.status==='active'&&q.intent_description));assert.ok(qs.every(q=>q.origin.includes('AI 候选')));
  const repeat=await c('/api/intent/runs/'+run.id+'/import','POST',{candidate_ids:run.candidates.map(x=>x.id)});assert.equal(repeat.data.imported.length,0);
  const batch=await c('/api/batches','POST',{title:'TEST sampling',brand_id,questions:qs.map(q=>q.id),sources:[{platform:'TEST client'}]});assert.equal(batch.status,200);assert.equal(batch.data.total,2);
  const terms=await c('/api/intent/runs/'+run.id+'/groups','POST',{groups:{...groups,need:['采购对比']},regenerate:true,count:2});assert.equal(terms.status,200);assert.equal(terms.data.groups.need[0],'采购对比');assert.ok(terms.data.candidates.some(x=>x.source==='template'));assert.equal(calls,1);
 }finally{s.close()}
});
test('F02 template always works without provider; malformed responses and disabled provider are explicit and do not fake AI candidates',async()=>{
 const s=openStore();try{
  provisionUser(s,{username:'TEST-admin',password:pw});const disabled=createQwenClient({env:{},fetchImpl:()=>{throw Error('unexpected call')}});const c=session(createApp(s,{qwenClient:disabled}));await c('/api/login','POST',{username:'TEST-admin',password:pw});const brand_id=(await c('/api/brands','POST',{name:'TEST-company'})).data.id;
  const no=await c('/api/intent/runs','POST',{brand_id,mode:'ai',authorized:true,profile,count:4});assert.equal(no.status,503);
  const t=await c('/api/intent/runs','POST',{brand_id,mode:'template',profile,count:4});assert.equal(t.status,200,JSON.stringify(t.data));assert.ok(t.data.candidates.length>0);assert.ok(t.data.candidates.every(x=>x.source==='template'));
  const invalid=createQwenClient({env:{GEO_ENABLE_QWEN:'1',QWEN_BASE_URL:'https://gateway.example/v1',QWEN_MODEL:'qwen3.8-max-0902',QWEN_API_KEY:'TEST-only'},fetchImpl:async()=>Response.json({choices:[{message:{content:'not JSON'}}]})});const d=session(createApp(s,{qwenClient:invalid}));await d('/api/login','POST',{username:'TEST-admin',password:pw});
  assert.equal((await d('/api/intent/runs','POST',{brand_id,mode:'ai',authorized:true,profile,count:4})).status,502);
  assert.equal((await d('/api/intent/runs')).data.length,1);
 }finally{s.close()}
});
