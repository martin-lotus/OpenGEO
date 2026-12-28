import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,statSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createModelSettings,providers} from '../model-settings.mjs';
test('a stored Yuanbao Search credential cannot be saved, tested or reused as a model credential',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-search-key-'));
 const path=join(dir,'models.json'),searchKey='TEST-wsa';
 const preset=providers.find(p=>p.id==='hunyuan');
 const saved={id:'legacy-entry',provider:preset.id,name:preset.name,base_url:preset.base_url,model:preset.model,api_key:searchKey};
 try{
  writeFileSync(path,JSON.stringify({default_id:saved.id,configs:[saved]}));
  const settings=createModelSettings({path,env:{TENCENTCLOUD_WSA_APIKEY:searchKey},fetchImpl:()=>assert.fail('Do not send a search key to the model')});
  const draft={...saved,api_key:''};
  await assert.rejects(settings.testConnection(draft),/当前填写的是元宝搜索 API Key/);
  assert.throws(()=>settings.update(draft),/当前填写的是元宝搜索 API Key/);
  assert.equal(settings.resolveMonitorProvider('hunyuan'),null);
  assert.equal(settings.previewClient(saved.id),null);
  await assert.rejects(settings.generate([]),/未启用或未配置/);
  settings.update({...saved,api_key:'TEST-model'});
  assert.equal(settings.resolveMonitorProvider('hunyuan').api_key,'TEST-model');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('model configuration persists, redacts keys, edits and routes only to the default',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-models-'));const path=join(dir,'models.json'),calls=[];
 try{
 const options={path,env:{},fetchImpl:async(url,o)=>{calls.push({url,body:JSON.parse(o.body),key:o.headers.Authorization});return Response.json({choices:[{finish_reason:'stop',message:{content:'{}'}}]})}};
 const c=createModelSettings(options);assert.equal(c.list().configs.length,0);
 for(const p of providers.filter(x=>x.id!=='custom'))c.update({provider:p.id,name:p.name,base_url:p.base_url,model:'test-model',api_key:'TEST-secret'});
 assert.equal(c.list().configs.length,providers.filter(x=>x.id!=='custom').length);assert.ok(!JSON.stringify(c.list()).includes('TEST-secret'));assert.equal(statSync(path).mode&0o777,0o600);
 const openai=c.list().configs.find(x=>x.provider==='openai');c.update({action:'default',id:openai.id});
 await c.generate([]);assert.equal(calls.length,1);assert.equal(calls[0].url,'https://api.openai.com/v1/chat/completions');assert.equal(calls[0].body.max_completion_tokens,6000);
 assert.throws(()=>c.update({action:'delete',id:openai.id}));
 c.update({...openai,model:'edited',api_key:''});assert.equal(createModelSettings(options).status().model,'edited');
 assert.throws(()=>c.update({...openai,base_url:'https://other.example/v1',api_key:''}));
 assert.throws(()=>c.update({...openai,base_url:'http://example.com',api_key:'key'}));
 const kimi=c.list().configs.find(x=>x.provider==='kimi');c.update({action:'default',id:kimi.id});c.update({action:'delete',id:openai.id});await c.generate([]);assert.match(calls[1].url,/moonshot/);assert.equal(calls[1].key,'Bearer TEST-secret');
 const trial=c.list().configs.find(x=>x.provider==='deepseek');
 await c.previewClient(trial.id).generate([]);
 assert.match(calls[2].url,/deepseek/);
 assert.equal(c.list().default_id,kimi.id);
 assert.equal(c.previewClient('missing'),null);
 assert.equal(createModelSettings({...options,env:{GEO_NO_EXTERNAL_MODELS:'1'}}).previewClient(trial.id),null);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('enterprise env and saved Qwen gateways migrate to custom without changing routing or secrets',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-migrate-')),path=join(dir,'models.json');
 try{
 const env={QWEN_API_KEY:'TEST-enterprise',QWEN_MODEL:'enterprise-model',QWEN_CHAT_COMPLETIONS_URL:'https://enterprise.example/v1/chat/completions'};
 assert.deepEqual(createModelSettings({path,env:{QWEN_API_KEY:'TEST-only'}}).list().configs,[]);
 const imported=createModelSettings({path,env});const entry=imported.list().configs[0];assert.equal(entry.provider,'custom');assert.equal(entry.base_url,'https://enterprise.example/v1');
 writeFileSync(path,JSON.stringify({default_id:'keep-id',configs:[{id:'keep-id',provider:'qwen',name:'千问',base_url:'https://enterprise.example/v1',model:'enterprise-model',api_key:'TEST-enterprise'}]}));
 let calls=0;const migrated=createModelSettings({path,env:{},fetchImpl:async(url,o)=>{calls++;assert.equal(url,'https://enterprise.example/v1/chat/completions');assert.equal(o.headers.Authorization,'Bearer TEST-enterprise');return Response.json({choices:[{finish_reason:'stop',message:{content:'{}'}}]})}});
 assert.equal(migrated.list().default_id,'keep-id');assert.equal(migrated.list().configs[0].provider,'custom');assert.equal(JSON.parse(readFileSync(path)).configs[0].provider,'custom');await migrated.generate([]);assert.equal(calls,1);
 assert.equal(createModelSettings({path,env:{}}).list().configs[0].id,'keep-id');
 }finally{rmSync(dir,{recursive:true,force:true})}
});
for(const id of ['deepseek','doubao','kimi','openai','gemini','qwen','glm','hunyuan','minimax','grok','anthropic','perplexity'])test('official '+id+' sends documented endpoint, Bearer auth and returns answer content',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-official-'));try{
 const preset=providers.find(p=>p.id===id),model=preset.model||'TEST-model',messages=[{role:'system',content:'TEST return JSON'},{role:'user',content:'TEST JSON'}];let calls=0;
 const c=createModelSettings({path:join(dir,'models.json'),env:{},fetchImpl:async(url,o)=>{
 calls++;assert.equal(url,preset.base_url+'/chat/completions');assert.deepEqual(o.headers,{'Content-Type':'application/json',Authorization:'Bearer TEST-'+id});assert.equal(o.method,'POST');assert.equal(o.redirect,'error');const body=JSON.parse(o.body);assert.equal(body.model,model);assert.deepEqual(body.messages,messages);assert.equal(body.stream,false);assert.equal(body.temperature,undefined);assert.deepEqual(body.thinking,['deepseek','doubao','hunyuan'].includes(id)?{type:'disabled'}:undefined);
 if(id==='qwen')assert.equal(body.enable_thinking,false);if(['openai','minimax','grok'].includes(id)){assert.equal(body.max_completion_tokens,6000);assert.equal(body.max_tokens,undefined);}else{assert.equal(body.max_tokens,6000);assert.equal(body.max_completion_tokens,undefined);}if(id==='minimax')assert.equal(body.reasoning_split,true);
 return Response.json({choices:[{finish_reason:'stop',message:{reasoning_content:'private reasoning',content:'{"ok":true}'}}]});
 }});
 c.update({...preset,provider:id,model,api_key:'TEST-'+id});const reply=await c.generate(messages,{validate:r=>assert.equal(JSON.parse(r.content).ok,true)});assert.equal(reply.provider,id);assert.equal(reply.model,model);assert.equal(calls,1);
 if(id==='qwen')assert.throws(()=>c.update({...preset,provider:id,base_url:'https://enterprise.example/v1',api_key:'TEST'}));
 }finally{rmSync(dir,{recursive:true,force:true})}
});

for(const id of ['deepseek','gemini'])test('adding, editing and removing Claude preserves existing '+id+' configuration and default routing',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-existing-')),path=join(dir,'models.json');let calls=0;
 try{
  const preset=providers.find(p=>p.id===id),original={id:'keep-'+id,provider:id,name:'TEST existing '+id,base_url:preset.base_url,model:preset.model||'TEST-gemini-model',api_key:'TEST-old-key'};
  writeFileSync(path,JSON.stringify({default_id:original.id,configs:[original]}));
  const config={path,env:{},fetchImpl:async(url,o)=>{calls++;assert.equal(url,original.base_url+'/chat/completions');assert.equal(o.headers.Authorization,'Bearer '+original.api_key);assert.equal(JSON.parse(o.body).model,original.model);return Response.json({choices:[{finish_reason:'stop',message:{content:'{"ok":true}'}}]});}};
  const c=createModelSettings(config),claude=providers.find(p=>p.id==='anthropic');
  c.update({...claude,provider:claude.id,api_key:'TEST-Claude'});
  const entry=c.list().configs.find(p=>p.provider==='anthropic');
  c.update({...entry,model:'TEST-other-Claude',api_key:''});
  assert.equal(c.list().default_id,original.id);assert.equal(calls,0);
  assert.deepEqual(JSON.parse(readFileSync(path,'utf8')).configs.find(p=>p.id===original.id),original);
  assert.equal((await c.generate([{role:'user',content:'TEST'}])).provider,id);
  c.update({action:'delete',id:entry.id});
  assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),{default_id:original.id,configs:[original]});
  const restarted=createModelSettings(config);assert.equal((await restarted.generate([{role:'user',content:'TEST'}])).provider,id);assert.equal(calls,2);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('resolveProvider and configuredProviders respect default_id, redact keys in summaries, and obey GEO_NO_EXTERNAL_MODELS',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-resolve-')),path=join(dir,'models.json');
 try{
  const c=createModelSettings({path,env:{}});
  const d=providers.find(p=>p.id==='deepseek');
  c.update({provider:d.id,base_url:d.base_url,name:'DS-1',model:'deepseek-chat',api_key:'TEST-ds-1'});
  const second=c.update({provider:d.id,base_url:d.base_url,name:'DS-2',model:'deepseek-reasoner',api_key:'TEST-ds-2'}).configs.find(x=>x.name==='DS-2');
  c.update({action:'default',id:second.id});
  const resolved=c.resolveProvider('deepseek');
  assert.equal(resolved.name,'DS-2');assert.equal(resolved.api_key,'TEST-ds-2');
  assert.equal(c.resolveProvider('openai'),null);
  const summary=c.configuredProviders();
  assert.equal(summary.length,2);
  assert.ok(!JSON.stringify(summary).includes('TEST-ds-'));
  const disabled=createModelSettings({path,env:{GEO_NO_EXTERNAL_MODELS:'1'}});
  assert.equal(disabled.resolveProvider('deepseek'),null);
  assert.deepEqual(disabled.configuredProviders(),[]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('connection test uses draft configuration without saving, changing default or exposing credentials',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-model-test-')),path=join(dir,'models.json'),calls=[];
 try{
  let status=200;
  const c=createModelSettings({path,env:{},fetchImpl:async(url,o)=>{
   calls.push({url,body:JSON.parse(o.body),auth:o.headers.Authorization,redirect:o.redirect});
   return status===200?Response.json({choices:[{finish_reason:'stop',message:{content:'OK'}}]}):new Response('TEST-secret returned by upstream',{status});
  }});
  const draft={provider:'openai',base_url:'https://api.openai.com/v1',model:'test-model',api_key:'TEST-secret'};
  const tested=await c.testConnection(draft);
  assert.equal(tested.ok,true);assert.equal(typeof tested.latency_ms,'number');
  assert.equal(c.list().configs.length,0);assert.equal(c.list().default_id,null);
  assert.throws(()=>statSync(path),{code:'ENOENT'});
  assert.equal(calls[0].url,draft.base_url+'/chat/completions');
  assert.equal(calls[0].auth,'Bearer TEST-secret');assert.equal(calls[0].body.model,'test-model');
  assert.equal(calls[0].body.max_completion_tokens,1024);assert.equal(calls[0].body.tools,undefined);assert.equal(calls[0].redirect,'error');
  const saved=c.update(draft).configs[0],before=readFileSync(path,'utf8');
  await c.testConnection({...saved,model:'draft-model',api_key:''});
  assert.equal(calls[1].body.model,'draft-model');assert.equal(calls[1].auth,'Bearer TEST-secret');
  assert.equal(readFileSync(path,'utf8'),before);
  assert.equal(c.status().connection_verified,false);
  await assert.rejects(c.testConnection({...saved,base_url:'https://other.example/v1',api_key:''}),/重新填写/);
  await assert.rejects(c.testConnection({...saved,provider:'custom',api_key:''}),/重新填写/);
  await assert.rejects(c.testConnection({...draft,base_url:'https://169.254.169.254'}),/禁止/);
  for(const [code,message] of [[401,/认证失败/],[404,/模型 ID/],[429,/额度/],[503,/暂时不可用/]]){
   status=code;await assert.rejects(c.testConnection(draft),e=>message.test(e.message)&&!e.message.includes('TEST-secret'));
  }
  const hunyuan={provider:'hunyuan',base_url:'https://tokenhub.tencentmaas.com/v1',model:'hy4-flash',api_key:'TEST-secret'};
  assert.equal(providers.find(p=>p.id==='hunyuan').base_url,hunyuan.base_url);
  assert.equal(providers.find(p=>p.id==='hunyuan').model,hunyuan.model);
  for(const [code,message] of [[401,/密钥状态和开通地域/],[402,/可用额度、后付费/],[403,/模型访问权限/]]){
   status=code;await assert.rejects(c.testConnection(hunyuan),e=>message.test(e.message)&&!e.message.includes('TEST-secret'));
  }
  status=401;
  await assert.rejects(c.testConnection({...hunyuan,base_url:'https://api.hunyuan.cloud.tencent.com/v1',model:'hunyuan-turbos-latest'}),/原混元接口/);
  assert.equal(readFileSync(path,'utf8'),before);
  const disabled=createModelSettings({path,env:{GEO_NO_EXTERNAL_MODELS:'1'},fetchImpl:()=>assert.fail('must not fetch')});
  await assert.rejects(disabled.testConnection(draft),/禁用外部模型/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('connection test route requires administrator session and same-origin POST',async()=>{
 const {openStore,provisionUser}=await import('../core.mjs');
 const {createApp}=await import('../app.mjs');
 const store=openStore();
 try{
  provisionUser(store,{username:'TEST-conn-admin',password:'TEST-password-123',role:'admin'});
  provisionUser(store,{username:'TEST-conn-operator',password:'TEST-password-123',role:'operator'});
  let calls=0;
  const app=createApp(store,{modelClient:{testConnection:async b=>{calls++;assert.equal(b.model,'test');return {ok:true,latency_ms:1};}}});
  const origin='http://localhost:8787';
  const login=async username=>{
   const response=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username,password:'TEST-password-123'})}));
   assert.equal(response.status,200);
   return response.headers.get('set-cookie').split(';')[0];
  };
  const admin=await login('TEST-conn-admin'),operator=await login('TEST-conn-operator');
  const request=(cookie,source=origin)=>app(new Request(origin+'/api/model-settings/test',{method:'POST',headers:{origin:source,...cookie?{cookie}:{}},body:'{"model":"test"}'}));
  assert.equal((await request(null)).status,401);
  assert.equal((await request(operator)).status,403);
  assert.equal((await request(admin,'https://other.example')).status,403);
  assert.equal(calls,0);
  const success=await request(admin);assert.equal(success.status,200);assert.deepEqual(await success.json(),{ok:true,latency_ms:1});assert.equal(calls,1);
 }finally{store.close()}
});

test('DeepSeek probe accepts capped reasoning but generation still requires a complete answer',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-ds-probe-'));
 try{
  const calls=[];
  const choice={finish_reason:'length',message:{content:null,reasoning_content:'Thinking'}};
  const c=createModelSettings({path:join(dir,'models.json'),env:{},fetchImpl:async(_,options)=>{
   calls.push(JSON.parse(options.body));
   return Response.json({choices:[choice]});
  }});
  const draft={provider:'deepseek',base_url:'https://api.deepseek.com/v1',model:'deepseek-flash',api_key:'TEST-key'};
  const saved=c.update(draft).configs[0];
  assert.equal((await c.testConnection(saved)).ok,true);
  assert.deepEqual(calls[0].thinking,{type:'disabled'});
  assert.equal(calls[0].tools,undefined);
  await assert.rejects(c.generate([{role:'user',content:'TEST'}]));
  assert.deepEqual(calls[1].thinking,{type:'disabled'});
  choice.message={content:' '};
  await assert.rejects(c.testConnection(saved),/连接失败/);
  choice.message={content:'O'};
  assert.equal((await c.testConnection({...draft,base_url:'https://gateway.example/v1'})).ok,true);
  assert.equal(calls.at(-1).thinking,undefined);
  choice.finish_reason='content_filter';
  await assert.rejects(c.testConnection(saved),/连接失败/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

for(const preset of providers)test(preset.id+' connection probe handles compatible responses and rejects failures',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-probe-'));
 try{
  const draft={...preset,provider:preset.id,model:preset.model||'TEST-model',base_url:preset.base_url||'https://gateway.example/v1',api_key:'TEST-key'};
  let payload,status=200;
  const c=createModelSettings({path:join(dir,'models.json'),env:{},fetchImpl:async()=>Response.json(payload,{status})});
  const probe=(finish_reason,message,usage)=>{
   payload={choices:[{finish_reason,message}],usage};
   return c.testConnection(draft);
  };
  for(const [reason,message,usage] of [
   ['stop',{content:'OK'}],
   [undefined,{content:'OK'}],
   ['end_turn',{content:[{type:'text',text:'OK'}]}],
   ['length',{reasoning:'thinking'}],
   ['max_tokens',{reasoning_details:[{text:'thinking'}]}],
   ['length',{content:''},{completion_tokens_details:{reasoning_tokens:12}}]
  ])assert.equal((await probe(reason,message,usage)).ok,true);
  for(const [reason,message] of [
   ['stop',{content:' '}],['length',{content:null}],['stop',{content:[{type:'refusal',text:'blocked'}]}],
   ['content_filter',{content:'blocked'}],['stop',{role:'user',content:'echo'}],['stop',{refusal:'blocked',content:'no'}]
  ])await assert.rejects(probe(reason,message),/连接失败/);
  payload={error:{message:'TEST-key'},choices:[{finish_reason:'stop',message:{content:'OK'}}]};
  await assert.rejects(c.testConnection(draft),/连接失败/);
  status=401;
  await assert.rejects(c.testConnection(draft),preset.id==='hunyuan'?/密钥状态和开通地域/:/认证失败/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
