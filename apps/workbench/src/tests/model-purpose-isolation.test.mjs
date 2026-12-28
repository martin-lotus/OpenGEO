import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createModelSettings,providers} from '../model-settings.mjs';
import {executeApiSample,API_PLATFORMS} from '../api-monitor.mjs';

const ordinary={choices:[{finish_reason:'stop',message:{content:'{"ok":true}'}}]};
const url='https://example.invalid/source';
const output={status:'completed',output:[
 {type:'web_search_call',status:'completed'},
 {type:'message',content:[{type:'output_text',text:'TEST 答案',annotations:[{type:'url_citation',url}]}]}
]};
const chatSearch={choices:[{finish_reason:'stop',message:{content:'TEST 答案'}}],citations:[url]};
const cases=[
 ['doubao',output,b=>assert.deepEqual(b.tools,[{type:'web_search',sources:['doubao']}])],
 ['chatgpt',output,b=>assert.equal(b.tools[0].type,'web_search')],
 ['deepseek',{choices:[{finish_reason:'stop',message:{content:'TEST 答案',server_tool_calls:[{calls:[{type:'deepseek_web_search',status:'completed'}]}]}}]},b=>assert.equal(b.tools[0].type,'deepseek_web_search')],
 ['qwen',{output:{choices:chatSearch.choices,search_info:{search_results:[{url}]}}},b=>{
  assert.equal(b.parameters.enable_search,true);
  assert.equal(b.parameters.enable_thinking,true);
 }],
 ['yuanbao',chatSearch,b=>{
  assert.equal(b.enable_enhancement,undefined);
  assert.deepEqual(b.thinking,{type:'enabled'});
 }],
 ['gemini',{candidates:[{content:{parts:[{text:'TEST 答案'}]},groundingMetadata:{webSearchQueries:['TEST']}}]},b=>assert.deepEqual(b.tools,[{google_search:{}}])],
 ['claude',{content:[{type:'text',text:'TEST 答案',citations:[{url}]}]},b=>assert.equal(b.tools[0].type,'web_search_20250305')],
 ['grok',chatSearch,b=>assert.equal(b.search_parameters.mode,'on')],
 ['perplexity',chatSearch,b=>{assert.equal(b.disable_search,false);assert.ok(b.web_search_options);}]
];

function assertOrdinary(body,provider){
 for(const key of ['tools','tool_choice','search_options','search_parameters','web_search_options','google_search','web_search','search_info','citation','reasoning_effort'])assert.equal(body[key],undefined,key);
 assert.notEqual(body.enable_search,true);
 assert.notEqual(body.enable_enhancement,true);
 assert.notEqual(body.thinking?.type,'enabled');
 assert.notEqual(body.enable_thinking,true);
 if(provider==='qwen')assert.equal(body.enable_search,false);
 if(provider==='hunyuan')assert.deepEqual(body.thinking,{type:'disabled'});
 if(provider==='perplexity')assert.equal(body.disable_search,true);
 if(['doubao','deepseek'].includes(provider))assert.deepEqual(body.thinking,{type:'disabled'});
}

for(const [platform,fixture,verifySearch] of cases)test(platform+' same saved key: normal generation, expert monitoring, then normal generation remain isolated',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-purpose-'));
 try{
  const provider=API_PLATFORMS[platform].provider,preset=providers.find(p=>p.id===provider);
  const key='TEST-'+provider;
  const messages=[{role:'system',content:'仅生成 JSON 词槽'},{role:'user',content:'生成候选问句'}];
  const calls=[];
  const ms=createModelSettings({path:join(dir,'models.json'),env:{},fetchImpl:async(endpoint,options)=>{
   const body=JSON.parse(options.body);calls.push({endpoint,body,auth:options.headers.Authorization});
   assert.equal(endpoint,preset.base_url+'/chat/completions');
   assert.equal(options.headers.Authorization,'Bearer '+key);
   assertOrdinary(body,provider);
   return Response.json(ordinary);
  }});
  const saved=ms.update({provider,base_url:preset.base_url,model:preset.model||'TEST-model',api_key:key}).configs[0];
  await ms.testConnection(saved);
  assert.deepEqual((await ms.generate(messages,{answerMode:'thinking',tools:[{type:'web_search'}]})).content,ordinary.choices[0].message.content);
  const config=ms.resolveMonitorProvider(provider);
  assert.equal(config.api_key,key);
  const receipt=await executeApiSample({platform,config,question:'TEST 自然问题？',answerMode:'thinking',yuanbaoSearchKey:'TEST-wsa',fetchImpl:async(endpoint,options)=>{
   const body=JSON.parse(options.body);
   if(platform==='yuanbao'&&endpoint==='https://api.wsa.cloud.tencent.com/SearchPro'){
    assert.equal(options.headers.Authorization,'Bearer TEST-wsa');
    assert.equal(body.VersionID,'flagship');
    return Response.json({Response:{Pages:[JSON.stringify({url,passage:'摘要'})]}});
   }
   assert.equal(options.headers.Authorization||options.headers['x-api-key']&&'Bearer '+options.headers['x-api-key']||options.headers['x-goog-api-key']&&'Bearer '+options.headers['x-goog-api-key'],'Bearer '+key);
   verifySearch(body);
   return Response.json(fixture);
  }});
  assert.equal(receipt.search_requested,'yes');
  assert.equal(receipt.search_observed,'yes');
  await ms.generate(messages);
  assert.equal(calls.length,3);
  assert.deepEqual(calls[1].body,calls[2].body);
  assert.deepEqual(calls[1].body.messages,messages);
  assert.equal(ms.list().default_id,saved.id);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('writing default changes and edits do not select another credential for monitoring',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-purpose-routing-'));
 try{
  const ms=createModelSettings({path:join(dir,'models.json'),env:{}});
  const base_url='https://ark.cn-beijing.volces.com/api/v3';
  const a=ms.update({provider:'doubao',name:'A',base_url,model:'doubao-seed-2-2-turbo-261215',api_key:'TEST-A'}).configs[0];
  const b=ms.update({provider:'doubao',name:'B',base_url,model:'doubao-seed-2-1-pro-260915',api_key:'TEST-B'}).configs[1];
  ms.update({action:'default',id:b.id});
  assert.equal(ms.list().default_id,b.id);
  assert.equal(ms.resolveMonitorProvider('doubao').id,a.id);
  ms.update({...a,api_key:'',name:'Edited A'});
  assert.equal(ms.resolveMonitorProvider('doubao').id,a.id);
  assert.equal(createModelSettings({path:join(dir,'models.json'),env:{GEO_NO_EXTERNAL_MODELS:'1'}}).resolveMonitorProvider('doubao'),null);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('ordinary generation refuses unexpectedly returned search evidence, with no retry or fallback to monitored search',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-purpose-guard-'));
 try{
  let called=0,fixture={...ordinary,search_results:[{url}]};
  const ms=createModelSettings({path:join(dir,'models.json'),env:{},fetchImpl:async()=>{called++;return Response.json(fixture);}});
  const config=ms.update({provider:'custom',name:'TEST gateway',base_url:'https://gateway.example/v1',model:'TEST-model',api_key:'TEST-secret'}).configs[0];
  await assert.rejects(ms.generate([{role:'user',content:'生成问句'}]),/普通生成意外返回联网搜索证据/);
  fixture={...ordinary,citations:[url]};
  await assert.rejects(ms.testConnection(config),/普通生成意外返回联网搜索证据/);
  assert.equal(called,2);
  const special=ms.update({provider:'openai',base_url:'https://api.openai.com/v1',model:'gpt-5-search-api',api_key:'TEST-key'}).configs.at(-1);
  ms.update({action:'default',id:special.id});
  await assert.rejects(ms.generate([{role:'user',content:'生成问句'}]),/专用联网搜索模型/);
  assert.equal(called,2);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
