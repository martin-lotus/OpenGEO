import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import * as C from '../core.mjs';
import {createEvidenceApp} from '../evidence/app.mjs';
import {createModelSettings,providers} from '../model-settings.mjs';
import {createWebMonitor} from '../web-monitor.mjs';
import {executeApiSample} from '../api-monitor.mjs';
import {platforms} from '../web-sampling/adapter.mjs';

const base='http://127.0.0.1:8787',password='TEST-api-monitor-pass-123';

function deferred(){
 let resolve,reject;
 const promise=new Promise((res,rej)=>{resolve=res;reject=rej;});
 return {promise,resolve,reject};
}

function setup({executor=null,apiExecutor=null,judge=null,fetchImpl=null,minIntervalMs=0,env={}}={}){
 const dir=mkdtempSync(join(tmpdir(),'geo-api-monitor-'));
 const modelPath=join(dir,'models.json');
 const s=C.openStore();
 const ms=createModelSettings({path:modelPath,env,fetchImpl:fetchImpl??globalThis.fetch});
 const web=createWebMonitor(s,{
  directory:join(dir,'web'),
  enabled:true,
  executor,
  apiExecutor,
  judge,
  modelSettings:ms,
  fetchImpl:fetchImpl??globalThis.fetch,
  minIntervalMs
 });
 const app=createEvidenceApp(s,{webMonitor:web,modelClient:ms,environment:'TEST'});
 const admin=C.provisionUser(s,{username:'TEST-admin',password});
 const state={cookie:''};
 const call=async(path,method='GET',body)=>{
  const r=await app(new Request(base+'/api'+path,{
   method,
   headers:{origin:base,cookie:state.cookie,'content-type':'application/json'},
   ...(body?{body:JSON.stringify(body)}:{})
  }));
  const data=await r.json();
  return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 const init=async()=>{
  state.cookie=(await call('/login','POST',{username:'TEST-admin',password})).cookie;
  await call('/web-monitor/settings','POST',{profile:'TEST-profile',interval_ms:0});
  const brand=(await call('/brands','POST',{name:'TEST Brand'})).data;
  const q=(await call('/questions','POST',{brand_id:brand.id,text:'如何挑选客户管理工具？',status:'active'})).data;
  return {brand,q};
 };
 return {
  s,ms,web,app,admin,call,init,
  async close(){await web.close();s.close();rmSync(dir,{recursive:true,force:true});}
 };
}

test('executeApiSample covers all 9 official platform protocols, thinking/fast modes, and citation extraction',async()=>{
 const cases=[
  {
   platform:'doubao',provider:'doubao',model:'doubao-seed',answerMode:'thinking',
   assertReq:(url,body)=>{
    assert.match(url,/\/responses$/);
    assert.equal(body.tools[0].type,'web_search');
    assert.deepEqual(body.tools,[{type:'web_search',sources:['doubao']}]);
    assert.deepEqual(body.input,[{role:'user',content:[{type:'input_text',text:'测试问题？'}]}]);
    assert.equal(body.store,false);
    assert.equal(body.stream,false);
    assert.deepEqual(body.thinking,{type:'enabled'});
   },
   reply:{status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{type:'output_text',text:'豆包回答',annotations:[{type:'url_citation',url:'https://example.invalid/doubao?utm_source=x',title:'豆包来源'}]}]}]},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/doubao'
  },
  {
   platform:'chatgpt',provider:'openai',model:'gpt-5',answerMode:'fast',
   assertReq:(url,body)=>{
    assert.match(url,/\/responses$/);
    assert.equal(body.tools[0].search_context_size,'low');
    assert.deepEqual(body.reasoning,{effort:'low'});
   },
   reply:{output:[{type:'web_search_call'},{type:'message',content:[{type:'output_text',text:'GPT回答',annotations:[{type:'url_citation',url:'https://example.invalid/gpt',title:'GPT来源'}]}]}]},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/gpt'
  },
  {
   platform:'deepseek',provider:'deepseek',model:'deepseek-reasoner',answerMode:'fast',
   assertReq:(url,body)=>{
    assert.match(url,/\/chat\/completions$/);
    assert.equal(body.model,'deepseek-flash');
    assert.deepEqual(body.tools,[{type:'deepseek_web_search'}]);
    assert.deepEqual(body.thinking,{type:'disabled'});
   },
   reply:{choices:[{finish_reason:'stop',message:{content:'DeepSeek快速回答'}}]},
   searchRequested:'yes',searchObserved:'unknown',citeUrl:null
  },
  {
   platform:'qwen',provider:'qwen',model:'qwen-plus',answerMode:'thinking',
   assertReq:(url,body)=>{
    assert.match(url,/\/chat\/completions$/);
    assert.equal(body.enable_search,true);
    assert.equal(body.search_options.search_strategy,'max');
    assert.equal(body.enable_thinking,true);
   },
   reply:{choices:[{finish_reason:'stop',message:{content:'千问回答'}}],search_info:{search_results:[{url:'https://example.invalid/qwen',title:'千问来源'}]}},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/qwen'
  },
  {
   platform:'yuanbao',provider:'hunyuan',model:'hunyuan-turbos-latest',answerMode:'thinking',
   assertReq:(url,body)=>{
    assert.match(url,/\/chat\/completions$/);
    assert.equal(body.enable_enhancement,true);
    assert.equal(body.citation,true);
    assert.equal(body.enable_thinking,true);
   },
   reply:{choices:[{finish_reason:'stop',message:{content:'混元回答'}}],search_info:{search_results:[{url:'https://example.invalid/yuanbao',title:'混元来源'}]}},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/yuanbao'
  },
  {
   platform:'perplexity',provider:'perplexity',model:'sonar-pro',answerMode:'thinking',
   assertReq:(url,body)=>{
    assert.match(url,/\/chat\/completions$/);
    assert.equal(body.web_search_options.search_context_size,'high');
   },
   reply:{choices:[{finish_reason:'stop',message:{content:'Perplexity回答'}}],citations:['https://example.invalid/pplx','javascript:alert(1)']},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/pplx'
  },
  {
   platform:'gemini',provider:'gemini',model:'gemini-2.5-pro',answerMode:'thinking',
   assertReq:(url,body,headers)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent');
    assert.equal(headers['x-goog-api-key'],'TEST-key');
    assert.deepEqual(body.tools,[{google_search:{}}]);
    assert.equal(body.generationConfig.thinkingConfig.thinkingBudget,4096);
   },
   reply:{candidates:[{content:{parts:[{thought:true,text:'内部思考'},{text:'Gemini回答'}]},groundingMetadata:{webSearchQueries:['q'],groundingChunks:[{web:{uri:'https://example.invalid/gemini',title:'Gemini来源'}}]}}]},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/gemini'
  },
  {
   platform:'claude',provider:'anthropic',model:'claude-sonnet-5-5',answerMode:'thinking',
   assertReq:(url,body,headers)=>{
    assert.match(url,/\/messages$/);
    assert.equal(headers['x-api-key'],'TEST-key');
    assert.equal(headers['anthropic-version'],'2023-06-01');
    assert.equal(body.tools[0].type,'web_search_20250305');
    assert.equal(body.thinking.type,'enabled');
   },
   reply:{content:[{type:'server_tool_use',name:'web_search'},{type:'text',text:'Claude回答',citations:[{url:'https://example.invalid/claude',document_title:'Claude来源'}]}]},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/claude'
  },
  {
   platform:'grok',provider:'grok',model:'grok-4.7',answerMode:'fast',
   assertReq:(url,body)=>{
    assert.match(url,/\/chat\/completions$/);
    assert.equal(body.search_parameters.mode,'on');
    assert.equal(body.reasoning_effort,'low');
   },
   reply:{choices:[{finish_reason:'stop',message:{content:'Grok回答'}}],citations:['https://example.invalid/grok']},
   searchRequested:'yes',searchObserved:'yes',citeUrl:'https://example.invalid/grok'
  }
 ];

 for(const c of cases){
  const preset=providers.find(p=>p.id===c.provider);
  let called=0;
  const receipt=await executeApiSample({
   platform:c.platform,
   config:{provider:c.provider,name:preset.name,base_url:preset.base_url,model:c.model,api_key:'TEST-key'},
   question:'测试问题？',
   answerMode:c.answerMode,
   fetchImpl:async(url,opts)=>{
    called++;
    c.assertReq(url,JSON.parse(opts.body),opts.headers);
    return Response.json(c.reply);
   }
  });
  assert.equal(called,1);
  assert.equal(receipt.search_requested,c.searchRequested);
  assert.equal(receipt.search_observed,c.searchObserved);
  if(c.citeUrl){
   assert.equal(receipt.citations.length,1);
   assert.equal(receipt.citations[0].url,c.citeUrl);
  }else{
   assert.equal(receipt.citations.length,0);
   assert.equal(JSON.parse(receipt.evidence_note).web_search_supported,true);
  }
 }
});

test('web monitor runs concurrently across different platforms while staying serial per platform, and decouples judging from capture',async()=>{
 const gates=new Map();
 let active=0,maxActive=0;
 const started=[];
 const judgeGate=deferred();
 const judgeClient={
  async generate(){
   await judgeGate.promise;
   return {model:'TEST-judge',content:JSON.stringify({confidence:'high',classification:'none',quote:'',rank:null})};
  }
 };

 const f=setup({
  judge:judgeClient,
  executor:async({task,platform})=>{
   const round=task.input.round;
   started.push(platform+'#'+round);
   active++;
   maxActive=Math.max(maxActive,active);
   const gate=deferred();
   gates.set(platform+'#'+round,gate);
   try{
    await gate.promise;
    const raw={ok:true,engine:platform,transport:'opencli-TEST-fixture',question:task.input.question,collected_at:new Date().toISOString(),options:{new_conversation:true},page:{url:'https://'+platforms[platform].host+'/c/1111'},answer:{text:'TEST 回答 '+platform+'#'+round},references:{verified:true,items:[]}};
    const rawBytes=Buffer.from(JSON.stringify(raw));
    const {normalizeResult,sha}=await import('../web-sampling/adapter.mjs');
    return {rawBytes,prepared:normalizeResult(raw,task,{rawHash:sha(rawBytes)})};
   }finally{
    active--;
   }
  }
 });

 try{
  await f.init();
  const plan=(await f.call('/web-monitor/preview','POST',{platforms:['doubao','chatgpt'],rounds:2,channel:'web',answer_mode:'default'})).data;
  const run=(await f.call('/web-monitor/runs','POST',{platforms:['doubao','chatgpt'],rounds:2,channel:'web',answer_mode:'default',snapshot_hash:plan.hash,idem_key:C.id()})).data;

  // Tick 1: starts doubao#1. Tick 2: starts chatgpt#1 concurrently! Tick 3: both platforms busy -> cannot start round 2!
  const p1=f.web.tick();
  await new Promise(r=>setImmediate(r));
  const p2=f.web.tick();
  await new Promise(r=>setImmediate(r));
  const p3=f.web.tick();
  await new Promise(r=>setImmediate(r));

  assert.equal(maxActive,2,'two different platforms should run concurrently');
  assert.deepEqual(started,['doubao#1','chatgpt#1'],'same platform round 2 must stay queued while round 1 is running');

  gates.get('doubao#1').resolve();
  await p1;
  // Now doubao#1 finished -> its answer is review_required, and judgeNext starts in background (blocked on judgeGate).
  // Even while judgeNext is blocked, tick() must still claim doubao#2!
  const p4=f.web.tick();
  await new Promise(r=>setImmediate(r));
  assert.ok(started.includes('doubao#2'),'capture must not be blocked while AI judge is running');

  gates.get('chatgpt#1').resolve();
  gates.get('doubao#2').resolve();
  await Promise.all([p2,p3,p4]);

  const p5=f.web.tick();
  await new Promise(r=>setImmediate(r));
  gates.get('chatgpt#2').resolve();
  await p5;

  const summary=(await f.call('/web-monitor/runs/'+run.id)).data;
  assert.equal(summary.counts.review_required+summary.counts.succeeded,4);

  judgeGate.resolve();
  await new Promise(r=>setTimeout(r,0));
  for(let i=0;i<5;i++)await f.web.tick();
  const answers=(await f.call('/answers')).data;
  assert.equal(answers.filter(a=>a.task_state==='succeeded').length,4);
 }finally{
  judgeGate.resolve();
  for(const g of gates.values())g.resolve();
  await f.close();
 }
});

test('official API channel works without OpenCLI/Chrome, enforces missing keys, and tracks source_type=api & answer_mode',async()=>{
 // Note: executor is null (no Chrome/OpenCLI available in test), only fetchImpl is mocked.
 const calls=[];
 const f=setup({
  fetchImpl:async(url,opts)=>{
   const body=JSON.parse(opts.body);
   calls.push({url,body});
   return Response.json({choices:[{finish_reason:'stop',message:{content:'API 回答：推荐 TEST Brand',server_tool_calls:[{calls:[{type:'deepseek_web_search',status:'completed'}]}]}}]});
  }
 });

 try{
  await f.init();
  const unconfigured=(await f.call('/web-monitor/preview','POST',{platforms:['doubao'],channel:'api',answer_mode:'thinking'})).data;
  const blocked=await f.call('/web-monitor/runs','POST',{platforms:['doubao'],channel:'api',answer_mode:'thinking',snapshot_hash:unconfigured.hash,idem_key:C.id()});
  assert.equal(blocked.status,400);
  assert.match(blocked.data.error,/尚未配置官方 API 密钥.*豆包/);

  // Configure DeepSeek API key via model-settings
  const ds=providers.find(p=>p.id==='deepseek');
  f.ms.update({provider:'deepseek',name:'DeepSeek',base_url:ds.base_url,model:'deepseek-chat',api_key:'TEST-ds-key'});

  const status=(await f.call('/web-monitor/status')).data;
  assert.deepEqual(status.api_ready_platforms,['deepseek']);
  assert.equal(status.platforms.find(p=>p.id==='deepseek').api_configured,true);
  assert.equal(status.platforms.find(p=>p.id==='doubao').api_configured,false);

  const plan=(await f.call('/web-monitor/preview','POST',{platforms:['deepseek'],channel:'api',answer_mode:'thinking'})).data;
  const run=(await f.call('/web-monitor/runs','POST',{platforms:['deepseek'],channel:'api',answer_mode:'thinking',snapshot_hash:plan.hash,idem_key:C.id()})).data;
  assert.equal(run.total,1);

  await f.web.tick();
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0].body.thinking,{type:'enabled'});

  const answers=(await f.call('/answers')).data;
  assert.equal(answers.length,1);
  assert.equal(answers[0].source_type,'api');
  assert.equal(answers[0].network_mode,'web_enabled');
  assert.equal(answers[0].answer_mode,'thinking');
  assert.match(answers[0].model,/deepseek-flash · 专家思考/);
 }finally{
  await f.close();
 }
});

test('UI monitor drawer supports switching channel (web/api) and answer_mode (default/fast/thinking)',async()=>{
 const f=setup({
  executor:async()=>({prepared:{answer_text:'ok',citations:[]},rawBytes:Buffer.from('{}')})
 });
 try{
  await f.init();
  const ds=providers.find(p=>p.id==='deepseek');
  f.ms.update({provider:'deepseek',name:'DeepSeek',base_url:ds.base_url,model:'deepseek-chat',api_key:'TEST-ds-key'});

  const nodes=new Map();
  const element=key=>{
   if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',hidden:false,open:false,value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});
   return nodes.get(key);
  };
  const dispatch=(p,o={})=>f.app(new Request(base+p,{...o,headers:{...o.headers,origin:base,cookie:f.state?.cookie||''}}));
  // Use f.call cookie via custom fetch wrapper
  const loginRes=await f.app(new Request(base+'/api/login',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({username:'TEST-admin',password})}));
  const cookie=loginRes.headers.get('set-cookie').split(';')[0];
  const authed=(p,o={})=>f.app(new Request(base+p,{...o,headers:{...o.headers,origin:base,cookie}}));

  const context=vm.createContext({document:{querySelector:element,addEventListener(){}},fetch:authed,location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams,Blob,console});
  vm.runInContext(await (await authed('/app.js')).text(),context);
  await new Promise(r=>setImmediate(r));
  await vm.runInContext("user={role:'admin',username:'TEST-admin'};route='monitor';section='answers';render()",context);

  assert.match(element('#root').innerHTML,/官方 API 已就绪：DeepSeek/);
  await vm.runInContext("handlers['web-start']()",context);
  const dialogHtml=element('#dialog-body').innerHTML;
  assert.match(dialogHtml,/<select name="channel"/);
  assert.match(dialogHtml,/<select name="answer_mode"/);
  assert.match(dialogHtml,/官方联网 API/);
  assert.match(dialogHtml,/专家思考模式/);

  await vm.runInContext("(async()=>{const next=await formHandler({all_questions:true,platforms:['deepseek'],question_ids:[],rounds:1,channel:'api',answer_mode:'thinking'});await next()})()",context);
  assert.match(element('#root').innerHTML,/官方联网 API · 专家思考模式/);
 }finally{
  await f.close();
 }
});

test('DeepSeek distinguishes successful searches from failed calls and keeps only cited URLs',async()=>{
 const sample=message=>executeApiSample({platform:'deepseek',question:'推荐哪些品牌？',
  config:{api_key:'test',base_url:'https://api.deepseek.com',model:'deepseek-chat'},
  fetchImpl:async(_,opts)=>{
   const body=JSON.parse(opts.body);
   assert.equal(body.thinking,undefined);
   assert.deepEqual(body.tools,[{type:'deepseek_web_search'}]);
   return Response.json({choices:[{message:{content:'回答',...message}}]});
  }});
 const step=status=>({calls:[{type:'deepseek_web_search',status,sources:[{url:'https://example.org/unused'}]}]});
 const success=await sample({server_tool_calls:[step('completed')]});
 assert.equal(success.search_observed,'yes');
 assert.deepEqual(success.citations,[]);
 const cited=await sample({server_tool_calls:[step('failed'),step('completed')],
  annotations:[{type:'url_citation',url_citation:{url:'https://example.org/news',title:'报道'}}]});
 assert.equal(cited.search_observed,'yes');
 assert.deepEqual(cited.citations.map(c=>c.url),['https://example.org/news']);
 const failed=await sample({server_tool_calls:[step('failed')]});
 assert.equal(failed.search_observed,'unknown');
 assert.match(failed.evidence_note,/搜索工具调用失败/);
});

test('shared DeepSeek settings keep generation offline and reject unverified API monitoring samples',async()=>{
 const calls=[];
 const f=setup({fetchImpl:async(_,opts)=>{
  calls.push(JSON.parse(opts.body));
  return Response.json({choices:[{finish_reason:'stop',message:{content:'没有搜索的回答'}}]});
 }});
 try{
  await f.init();
  f.ms.update({provider:'deepseek',name:'DeepSeek',base_url:'https://api.deepseek.com',model:'deepseek-chat',api_key:'TEST-key'});
  const input={platforms:['deepseek'],channel:'api',answer_mode:'fast'};
  const plan=(await f.call('/web-monitor/preview','POST',input)).data;
  await f.call('/web-monitor/runs','POST',{...input,snapshot_hash:plan.hash,idem_key:C.id()});
  await f.web.tick();
  assert.deepEqual(calls[0].tools,[{type:'deepseek_web_search'}]);
  assert.match(calls[0].messages[0].content,/联网搜索/);
  assert.equal(calls[0].messages.at(-1).content,'如何挑选客户管理工具？');
  assert.equal(f.s.get("SELECT count(*) AS n FROM web_monitor_units WHERE state='failed' AND error LIKE '%未确认联网%'").n,1);
  assert.deepEqual((await f.call('/answers')).data,[]);
  await f.ms.generate([{role:'user',content:'补充关键词'}]);
  assert.equal(calls[1].model,'deepseek-chat');
  assert.equal(calls[1].tools,undefined);
  assert.equal(calls[1].enable_search,undefined);
 }finally{await f.close();}
});

test('Ark monitors original questions with official Doubao Search and requires completed tool evidence',async()=>{
 const requests=[];
 const payload={status:'completed',model:'TEST-actual-model',output:[
  {type:'web_search_call',status:'completed',action:{type:'search',queries:['TEST query']}},
  {type:'message',status:'completed',content:[{type:'output_text',text:'TEST 回答',annotations:[{type:'url_citation',url:'https://example.invalid/source',title:'TEST 来源'}]}]}
 ]};
 const f=setup({env:{ARK_API_KEY:'TEST-ark-secret',ARK_MODEL:'TEST-ark-model'},fetchImpl:async(url,opts)=>{
  requests.push({url,body:JSON.parse(opts.body),auth:opts.headers.Authorization});
  return Response.json(payload);
 }});
 try{
  await f.init();
  const status=(await f.call('/web-monitor/status')).data;
  assert.ok(status.api_ready_platforms.includes('doubao'));
  assert.equal(status.platforms.find(p=>p.id==='doubao').api_model,'TEST-ark-model');
  assert.ok(!JSON.stringify(status).includes('TEST-ark-secret'));
  const input={platforms:['doubao'],channel:'api',answer_mode:'fast'};
  const run=async()=>{
   const plan=(await f.call('/web-monitor/preview','POST',input)).data;
   const r=await f.call('/web-monitor/runs','POST',{...input,snapshot_hash:plan.hash,idem_key:C.id()});
   assert.equal(r.status,200);
   await f.web.tick();
  };
  await run();
  assert.equal(requests[0].url,'https://ark.cn-beijing.volces.com/api/v3/responses');
  assert.equal(requests[0].auth,'Bearer TEST-ark-secret');
  assert.equal(requests[0].body.model,'TEST-ark-model');
  assert.deepEqual(requests[0].body.input,[{role:'user',content:[{type:'input_text',text:'如何挑选客户管理工具？'}]}]);
  assert.deepEqual(requests[0].body.tools,[{type:'web_search',sources:['doubao']}]);
  assert.deepEqual(requests[0].body.thinking,{type:'disabled'});
  let answers=(await f.call('/answers')).data;
  assert.equal(answers.length,1);
  assert.equal(answers[0].source_type,'api');
  assert.match(answers[0].model,/TEST-actual-model/);
  assert.equal(answers[0].citations[0].original_url,'https://example.invalid/source');
  // Citation annotations alone must not turn failed or missing searches into valid samples.
  for(const state of ['failed','incomplete',undefined]){
   payload.output[0].status=state;
   await run();
  }
  payload.status='incomplete';
  await run();
  answers=(await f.call('/answers')).data;
  assert.equal(answers.length,1);
  assert.equal(f.s.get("SELECT count(*) n FROM web_monitor_units WHERE state='failed'").n,4);
  const failed=f.s.get("SELECT id,task_id FROM web_monitor_units WHERE state='failed' LIMIT 1");
  payload.status='completed';payload.output[0].status='completed';
  assert.equal((await f.call('/web-monitor/units/'+failed.id+'/retry','POST',{})).data.retried,1);
  await f.web.tick();
  assert.equal(f.s.get('SELECT state FROM web_monitor_units WHERE id=?',failed.id).state,'review_required');
  assert.equal(f.s.get('SELECT source_type FROM answers WHERE task_id=?',failed.task_id).source_type,'api');
  assert.equal((await f.call('/answers')).data.length,2);
 }finally{await f.close();}
});

test('a rate-limited API unit requeues, permits other models, and stops on ambiguous errors',async()=>{
 const calls=[];
 const f=setup({apiExecutor:async({platform})=>{
  calls.push(platform);
  if(calls.length===1)throw Object.assign(new C.Problem(429,'limited'),{retryAfter:90});
  throw new C.Problem(502,'timeout');
 }});
 try{
  await f.init();
  const input={platforms:['deepseek','doubao'],channel:'api',answer_mode:'fast'};
  const plan=(await f.call('/web-monitor/preview','POST',input)).data;
  const run=(await f.call('/web-monitor/runs','POST',{...input,snapshot_hash:plan.hash,idem_key:C.id()})).data;
  assert.equal(run.total,2);
  await f.web.tick();
  const state=()=>f.s.get('SELECT u.state,t.state task FROM web_monitor_units u JOIN tasks t ON t.id=u.task_id WHERE u.platform=?',calls[0]);
  assert.equal(state().state,'queued');assert.equal(state().task,'queued');
  assert.equal((await f.call('/scheduler')).data.models[0].state,'cooldown');
  await f.web.tick();await f.web.tick();
  assert.equal(calls.length,2);assert.notEqual(calls[0],calls[1]);
  f.s.run('UPDATE scheduler_models SET until_ms=0');
  await f.web.tick();await f.web.tick();
  assert.equal(calls.length,3);assert.equal(calls[2],calls[0]);
  assert.equal(state().state,'failed');
 }finally{await f.close();}
});
