import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import * as C from '../core.mjs';
import {createEvidenceApp} from '../evidence/app.mjs';
import {judgeNext,parseJudgment} from '../answer-judge.mjs';
import {createWebMonitor,withCaptureDirectory} from '../web-monitor.mjs';
import {googleOverviewURL} from '../web-sampling/google-overview.mjs';
import {platforms,platformKey,normalizeResult,sha} from '../web-sampling/adapter.mjs';
const base='http://127.0.0.1:8787',password='TEST-monitor-password-123';
const copilotURL='https://copilot.cloud.microsoft/chat/conversation/12345678-abcd-1234-abcd-abcdef123456';
function result(task){
 const key=platformKey(task.input.platform),host=key==='qwen'&&task.input.locale==='zh-CN'?'www.qianwen.com':platforms[key].host;
 const urls={
  doubao:'https://www.doubao.com/chat/12345',
  deepseek:'https://chat.deepseek.com/a/chat/1111-abcd',
  perplexity:'https://www.perplexity.ai/session/12345678-abcd-1234-abcd-abcdef123456',
  copilot:copilotURL
 };
 const extraction={
  'google-ai-overview':{source_surface:key,overview_observed:true,question_matched:true},
  copilot:{source_surface:key,question_matched:true,complete_marker_verified:true}
 };
 const url=key==='google-ai-overview'?googleOverviewURL(task.input.question,task.input.locale):urls[key]??'https://'+host+'/c/1111-abcd';
 const raw={ok:true,engine:key,transport:'opencli-TEST-fixture',question:task.input.question,collected_at:new Date().toISOString(),
  search:true,options:{new_conversation:true,search:true},page:{url},extraction:extraction[key],
  answer:{text:'TEST 完整回答，只用于隔离测试，不是真实平台采样。'},
  references:{verified:true,items:[{url:'https://example.invalid/source',title:'TEST source',summary:'TEST long excerpt'}]}};
 const rawBytes=Buffer.from(JSON.stringify(raw));
 return {rawBytes,prepared:normalizeResult(raw,task,{rawHash:sha(rawBytes)})};
}
async function setup(executor=async({task})=>result(task),locale='zh-CN'){
 const directory=mkdtempSync(join(tmpdir(),'geo-web-monitor-')),s=C.openStore(),web=createWebMonitor(s,{directory,enabled:true,executor,minIntervalMs:0}),app=createEvidenceApp(s,{webMonitor:web,environment:'TEST'});
 C.provisionUser(s,{username:'TEST-admin',password});const call=async(path,method='GET',body,cookie=state.cookie)=>{const r=await app(new Request(base+'/api'+path,{method,headers:{'X-GEO-Language':locale,origin:base,cookie:cookie??'','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}));const data=await r.json();return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 const state={cookie:''};state.cookie=(await call('/login','POST',{username:'TEST-admin',password})).cookie;
 const post=async(path,body)=>{const r=await call(path,'POST',body);assert.ok(r.status<300,JSON.stringify(r));return r.data;};
 await post('/web-monitor/settings',{profile:'TEST-profile',interval_ms:0});
 const brand=await post('/brands',{name:'TEST brand'}),q=await post('/questions',{brand_id:brand.id,text:'TEST 采购问题？',status:'active'});
 const start=async(platforms=['doubao','chatgpt'],extra={})=>{const input={platforms,...extra},plan=await post('/web-monitor/preview',input);return post('/web-monitor/runs',{...input,snapshot_hash:plan.hash,idem_key:C.id()});};
 return {s,web,app,call,post,brand,q,start,cookie:state.cookie,async close(){await web.close();s.close();rmSync(directory,{recursive:true,force:true});}};
}
test('web monitor: selected platforms create real business tasks, queue is serial and receipts await evaluation',async()=>{
 let invoked=0;const f=await setup(async({task})=>{invoked++;return result(task);});try{
  const start=await f.start(),run=(await f.call('/web-monitor/runs/'+start.id)).data;assert.equal(run.total,2);assert.equal(invoked,0);
  await f.web.tick();let progress=(await f.call('/web-monitor/runs/'+run.id)).data;assert.equal(progress.counts.review_required,1);assert.equal(progress.counts.queued,1);
  await f.web.tick();progress=(await f.call('/web-monitor/runs/'+run.id)).data;assert.equal(invoked,2);assert.equal(progress.counts.review_required,2);assert.equal(progress.progress,100);
  const answers=(await f.call('/answers')).data;assert.equal(answers.length,2);assert.ok(answers.every(a=>a.task_state==='review_required'));assert.ok(answers.every(a=>a.citations.length===1));
  for(const a of answers){
   assert.equal(a.citations[0].original_url,'https://example.invalid/source');
   assert.ok(!a.citations[0].excerpt&&!a.citations[0].title);
   assert.ok(!JSON.parse(a.evidence_note).raw_path);
   assert.match(a.answer_text,/TEST 完整回答/);
  }
  assert.ok(progress.units.every(unit=>!('answer_text' in unit)&&!('citations' in unit)));
  assert.equal((await f.call('/metrics')).data.reduce((n,r)=>n+r.valid,0),0);
  const stale=await f.call('/web-monitor/runs','POST',{platforms:['kimi'],snapshot_hash:'bad',idem_key:C.id()});assert.equal(stale.status,400);
 }finally{await f.close();}
});
test('web monitor: defaults to Doubao; one or all three platforms including DeepSeek use offline executor only',async()=>{
 const seen=[],f=await setup(async({task,platform})=>{seen.push(platform);return result(task);});try{
  assert.deepEqual((await f.post('/web-monitor/preview',{})).platforms,['doubao']);
  const status=(await f.call('/web-monitor/status')).data;assert.deepEqual(status.default_platforms,['doubao']);assert.ok(!status.platforms.some(p=>['dola','google-ai-overview'].includes(p.id)));assert.ok(status.platforms.some(p=>p.id==='yuanbao'));assert.equal(status.platforms.find(p=>p.id==='deepseek').enabled,true);assert.equal(status.platforms.find(p=>p.id==='deepseek').verification,'answer_verified');
  const single=await f.start(['deepseek']);assert.equal((await f.call('/web-monitor/runs/'+single.id)).data.total,1);await f.web.tick();assert.equal((await f.call('/answers')).data[0].platform,'DeepSeek');
  const all=await f.start(['doubao','chatgpt','deepseek']);assert.equal((await f.call('/web-monitor/runs/'+all.id)).data.total,3);
  await f.web.tick();await f.web.tick();await f.web.tick();assert.deepEqual(seen,['deepseek','doubao','chatgpt','deepseek']);
  for(const platforms of [[],['doubao','doubao'],['doubao','chatgpt','deepseek','kimi']])assert.equal((await f.call('/web-monitor/preview','POST',{platforms})).status,400);
 }finally{await f.close();}
});
test('web monitor: snapshot version changes, duplicate operation and inactive creator do not send questions',async()=>{
 let invoked=0;const f=await setup(async({task})=>{invoked++;return result(task);});try{
  const plan=await f.post('/web-monitor/preview',{platforms:['doubao']});
  await f.post('/questions',{id:f.q.id,brand_id:f.brand.id,text:'TEST 新版采购问题？',status:'active',expected_version:1});
  assert.equal((await f.call('/web-monitor/runs','POST',{platforms:['doubao'],snapshot_hash:plan.hash,idem_key:C.id()})).status,409);
  const fresh=await f.post('/web-monitor/preview',{platforms:['doubao']}),body={platforms:['doubao'],snapshot_hash:fresh.hash,idem_key:C.id()},run=await f.post('/web-monitor/runs',body);
  assert.equal((await f.post('/web-monitor/runs',body)).id,run.id);
  f.s.run('UPDATE users SET active=0');await f.web.tick();assert.equal(invoked,0);assert.equal(f.s.get('SELECT state FROM web_monitor_units').state,'failed');
 }finally{await f.close();}
});
test('web monitor: cancel in-flight work blocks late receipt and remaining questions; errors are not auto-retried',async()=>{
 let release,calls=0;const f=await setup(async({task})=>{calls++;await new Promise(done=>{release=done});return result(task);});try{
  const run=await f.start(['doubao'],{rounds:2});const tick=f.web.tick();await new Promise(done=>setImmediate(done));assert.equal(calls,1);
  await f.web.tick();assert.equal(calls,1);
  await f.post('/web-monitor/runs/'+run.id+'/cancel',{});release();await tick;await f.web.tick();assert.equal(calls,1);
  assert.equal(f.s.get('SELECT COUNT(*) n FROM answers').n,0);assert.equal((await f.call('/web-monitor/runs/'+run.id)).data.counts.canceled,2);
 }finally{await f.close();}
 const e=await setup(async()=>{throw Error('TEST page failed before final answer')});try{await e.start(['doubao']);await e.web.tick();await e.web.tick();assert.equal(e.s.get('SELECT state FROM web_monitor_units').state,'failed');assert.equal(e.s.get('SELECT COUNT(*) n FROM answers').n,0);}finally{await e.close();}
});
test('web monitor: authorization, question subset, and safe environment check are enforced',async()=>{
 const f=await setup();try{
  const admin=f.s.get("SELECT * FROM users WHERE username='TEST-admin'");C.provisionUser(f.s,{username:'TEST-reviewer',password,role:'reviewer'},admin);
  const reviewer=(await f.call('/login','POST',{username:'TEST-reviewer',password},'')).cookie;
  assert.equal((await f.call('/web-monitor/preview','POST',{platforms:['doubao']},reviewer)).status,403);
  assert.equal((await f.call('/web-monitor/settings','POST',{profile:'x',interval_ms:60000},reviewer)).status,403);
  const check=await f.post('/web-monitor/check',{});assert.equal(check.ok,true);assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,0);
  assert.equal((await f.post('/web-monitor/preview',{platforms:['doubao'],question_ids:[f.q.id]})).count,1);
  assert.equal((await f.call('/web-monitor/preview','POST',{platforms:['doubao'],question_ids:['missing']})).status,409);
 }finally{await f.close();}
});
test('web monitor: retry one or all failed units in the same run without resending successful units',async()=>{
 const sent=[],f=await setup(async({task,platform})=>{
  sent.push(task.task_id);
  if(platform==='doubao'&&sent.filter(id=>id===task.task_id).length===1)throw Error('TEST temporary failure');
  return result(task);
 });
 try{
  const run=await f.start(['doubao','chatgpt'],{rounds:2,answer_mode:'thinking'}),path='/web-monitor/runs/'+run.id;
  for(let i=0;i<4;i++)await f.web.tick();
  const before=(await f.call(path)).data,failed=before.units.filter(u=>u.state==='failed'),success=before.units.filter(u=>u.answer_id);
  assert.equal(failed.length,2);assert.equal(success.length,2);
  const single='/web-monitor/units/'+failed[0].id+'/retry';
  const admin=f.s.get("SELECT * FROM users WHERE username='TEST-admin'");C.provisionUser(f.s,{username:'TEST-reviewer',password,role:'reviewer'},admin);
  const reviewer=(await f.call('/login','POST',{username:'TEST-reviewer',password},'')).cookie;
  assert.equal((await f.call(single,'POST',{},reviewer)).status,403);
  assert.equal((await f.post(single,{})).retried,1);
  assert.equal((await f.call(single,'POST',{})).status,409);
  assert.equal((await f.post(path+'/retry',{})).retried,1);
  assert.equal((await f.call(path+'/retry','POST',{})).status,409);
  const queued=(await f.call(path)).data;
  assert.equal(queued.counts.queued,2);assert.equal(queued.counts.review_required,2);
  assert.ok(queued.units.filter(u=>u.state==='queued').every(u=>!u.error&&!u.finished_at&&u.answer_mode==='thinking'));
  await f.web.tick();await f.web.tick();
  const after=(await f.call(path)).data;
  assert.equal(after.counts.review_required,4);assert.equal(after.total,4);
  assert.deepEqual(after.units.map(u=>u.task_id),before.units.map(u=>u.task_id));
  for(const unit of success){assert.equal(after.units.find(u=>u.id===unit.id).answer_id,unit.answer_id);assert.equal(sent.filter(id=>id===unit.task_id).length,1);}
  for(const unit of failed)assert.equal(sent.filter(id=>id===unit.task_id).length,2);
  assert.equal(f.s.get('SELECT COUNT(*) n FROM answers').n,4);
 }finally{await f.close();}
});
test('web monitor: AI monitoring UI creates executable jobs and shows original answer and citations through real routes',async()=>{
 const f=await setup();try{
  const nodes=new Map();const element=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',hidden:false,open:false,value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});return nodes.get(key);};
  const dispatch=(p,o={})=>f.app(new Request(base+p,{...o,headers:{...o.headers,origin:base,cookie:f.cookie}}));
  const context=vm.createContext({document:{querySelector:element,addEventListener(){}},fetch:dispatch,location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams,Blob,console});
  vm.runInContext(await (await dispatch('/app.js')).text(),context);await new Promise(done=>setImmediate(done));
  await vm.runInContext("user={role:'admin',username:'TEST-admin'};route='monitor';section='answers';render()",context);
  assert.match(element('#root').innerHTML,/开始监测/);assert.match(element('#root').innerHTML,/还没有监测记录/);assert.match(element('#root').innerHTML,/检查浏览器/);
  await vm.runInContext("handlers['web-start']()",context);assert.equal(element('#dialog').open,true);assert.match(element('#dialog-body').innerHTML,/选择要监测的问题/);
  assert.match(element('#dialog-body').innerHTML,/value="deepseek"[^>]*><span class="platform-label"><img[^>]+src="\/platform-icons\/deepseek.svg"[^>]*><span>DeepSeek<\/span>/);
  assert.match(element('#dialog-body').innerHTML,/value="copilot"[^>]*><span class="platform-label"><img[^>]+src="\/platform-icons\/copilot-color\.svg"[^>]*><span>Copilot<\/span>/);
  const copilotIcon=await dispatch('/platform-icons/copilot-color.svg');
  assert.equal(copilotIcon.headers.get('content-type'),'image/svg+xml');
  assert.match(await copilotIcon.text(),/<title>Copilot<\/title>/);
  assert.match(element('#dialog-body').innerHTML,/value="grok"[^>]*>.*grok-light\.svg.*>Grok<\/span>/);
  assert.match(element('#dialog-body').innerHTML,/value="perplexity"[^>]*><span class="platform-label"><img[^>]+src="\/platform-icons\/perplexity-color\.svg"[^>]*><span>Perplexity<\/span>/);
  assert.match(element('#dialog-body').innerHTML,/>DeepSeek<\/span>/);assert.match(element('#dialog-body').innerHTML,/<span class="select-field"><select name="rounds"/);assert.match(element('#dialog-body').innerHTML,/type="checkbox" value="doubao" checked/);assert.doesNotMatch(element('#dialog-body').innerHTML,/value="(?:chatgpt|deepseek)" checked/);
  await assert.rejects(vm.runInContext("formHandler({platforms:[],question_ids:[],rounds:1})",context),/至少勾选一个/);
  await assert.rejects(vm.runInContext("formHandler({platforms:['doubao'],question_ids:[],rounds:1})",context),/请选择至少一个问题/);
  await vm.runInContext("(async()=>{const next=await formHandler({all_questions:true,platforms:['copilot','perplexity','chatgpt'],question_ids:[],rounds:1});await next()})()",context);
  assert.match(element('#root').innerHTML,/monitor-run-platforms[^>]*>.*copilot-color\.svg.*perplexity-color\.svg.*openai-chatgpt\.svg/);
  assert.equal(f.s.get('SELECT COUNT(*) n FROM web_monitor_units').n,3);await f.web.tick();
  const stored=(await f.call('/answers')).data[0];
  assert.equal(stored.platform,'Microsoft Copilot');
  context.stored=stored;
  assert.match(vm.runInContext("monitorAnswerRows([stored])[0][1]",context),/<span>Copilot<\/span>/);
  await vm.runInContext("handlers['answer-detail'](stored.id)",context);
  assert.match(element('#dialog-body').innerHTML,/ · Copilot · /);
  assert.doesNotMatch(element('#dialog-body').innerHTML,/Microsoft Copilot/);
  const id=f.s.get('SELECT id FROM web_monitor_runs').id;context.runId=id;await vm.runInContext("handlers['web-run-detail'](runId)",context);
  assert.match(element('#dialog-body').innerHTML,/perplexity-color\.svg/);
  assert.match(element('#dialog-body').innerHTML,/<span>Copilot<\/span>/);
  assert.match(element('#dialog-body').innerHTML,/openai-chatgpt\.svg/);
  assert.doesNotMatch(element('#dialog-body').innerHTML,/TEST 完整回答|截图|原始记录/);assert.match(element('#dialog-body').innerHTML,/平台会话/);assert.match(element('#dialog-body').innerHTML,/待复核/);
 }finally{await f.close();}
});

test('AI judges web answers once and sends only uncertain results to review',async()=>{
 const f=await setup();
 try{
  await f.start();await f.web.tick();await f.web.tick();
  let count=0;
  const client={async generate(){count++;return {model:'TEST',content:JSON.stringify({confidence:count===1?'high':'unsure',classification:'none',quote:'',rank:null})};}};
  assert.equal(await judgeNext(f.s,client),true);
  assert.equal(await judgeNext(f.s,client),true);
  assert.equal(await judgeNext(f.s,client),false);
  const rows=(await f.call('/answers')).data;
  assert.equal(rows.filter(a=>a.task_state==='succeeded').length,1);
  assert.equal(rows.filter(a=>a.classification==='unknown').length,1);
  assert.ok(rows.every(a=>a.accuracy==='unknown'&&a.judgment_evidence.includes('AI 自动评价')));
  const result={confidence:'high',classification:'positive',rank:1,quote:'首推 A'};
  assert.equal(parseJudgment(JSON.stringify(result),'首推 A',{name:'A',aliases:'[]'}).rank,1);
  assert.throws(()=>parseJudgment(JSON.stringify(result),'A 排第二',{name:'A',aliases:'[]'}));
 }finally{await f.close();}
});

test('web monitor: Perplexity alone and all ten platforms retain platform identity and receipts',async()=>{
 const seen=[],f=await setup(async({task,platform})=>{seen.push(platform);return result(task);});try{
  const status=(await f.call('/web-monitor/status')).data;
  assert.equal(status.platforms.find(p=>p.id==='perplexity').name,'Perplexity 网页');
  const single=await f.start(['perplexity']);assert.equal((await f.call('/web-monitor/runs/'+single.id)).data.total,1);
  await f.web.tick();assert.equal((await f.call('/answers')).data[0].platform,'Perplexity');
  const keys=status.platforms.map(p=>p.id),all=await f.start(keys);
  assert.equal(keys.length,10);assert.equal((await f.call('/web-monitor/runs/'+all.id)).data.total,10);
  for(const key of keys)await f.web.tick();
  assert.deepEqual(seen,['perplexity',...keys]);assert.equal((await f.call('/answers')).data.length,11);
 }finally{await f.close();}
});

test('temporary capture files disappear on success and failure',async()=>{
 for(const fail of [false,true]){
  let path;
  const capture=withCaptureDirectory(async dir=>{
   path=dir;
   writeFileSync(join(dir,'raw.json'),'private');
   if(fail)throw Error('TEST failed capture');
   return Buffer.from('verified later');
  });
  if(fail)await assert.rejects(capture,/TEST failed capture/);
  else assert.equal((await capture).toString(),'verified later');
  assert.ok(path&&!existsSync(path));
 }
});

for(const locale of ['en','ru','es'])test('international monitoring '+locale,async()=>{
 const f=await setup(undefined,locale);
 try{
  const status=(await f.call('/web-monitor/status')).data;
  assert.deepEqual(status.default_platforms,['chatgpt']);
  assert.deepEqual(status.platforms.map(p=>p.id),['chatgpt','claude','google-ai-overview','gemini','perplexity','grok','qwen','deepseek','dola','copilot']);
  assert.equal(status.platforms.find(p=>p.id==='google-ai-overview').api_supported,false);
  assert.equal(status.platforms.find(p=>p.id==='copilot').name,'Copilot');
  assert.equal(status.platforms.find(p=>p.id==='copilot').api_supported,false);
  assert.ok(!status.platforms.some(p=>['doubao','yuanbao'].includes(p.id)));
  assert.equal((await f.call('/web-monitor/preview','POST',{platforms:['doubao']})).status,400);
  assert.deepEqual((await f.post('/web-monitor/preview',{})).platforms,['chatgpt']);
  for(const platforms of [['yuanbao'],['google-ai-overview','yuanbao']])assert.equal((await f.call('/web-monitor/preview','POST',{platforms})).status,400);
  const webOnly=['google-ai-overview','copilot'];
  const apiPlan=await f.post('/web-monitor/preview',{platforms:webOnly,channel:'api'});
  const blocked=await f.call('/web-monitor/runs','POST',{platforms:webOnly,channel:'api',snapshot_hash:apiPlan.hash,idem_key:C.id()});
  assert.equal(blocked.status,400);assert.match(blocked.data.error,/Google AI Overview、Copilot/);
  await f.start(['dola','qwen','google-ai-overview','copilot']);
  for(let i=0;i<4;i++)await f.web.tick();
  const answers=(await f.call('/answers')).data;
  assert.equal(answers.length,4);
  assert.equal(answers.find(a=>a.platform==='Microsoft Copilot').evidence_url,copilotURL);
  const overview=answers.find(a=>a.platform==='Google AI Overview');
  assert.equal(overview.evidence_url,googleOverviewURL(overview.question,locale));
  assert.equal(overview.search_observed,'yes');
  assert.ok(answers.every(a=>a.locale===locale));
 }finally{await f.close();}
});

for(const [locale,translated] of [['en','Start monitoring'],['ru','Начать мониторинг'],['es','Iniciar monitoreo']])test(locale+' persists and the monitoring picker only checks ChatGPT',async()=>{
 const f=await setup();
 try{
  const nodes=new Map();
  const element=id=>{
   if(!nodes.has(id))nodes.set(id,{classList:{add(){},remove(){}},addEventListener(){},showModal(){},close(){}});
   return nodes.get(id);
  };
  const select=element('#language');
  let saved,reloads=0,observe;
  const localStorage={getItem:key=>key==='geo-language'?saved:null,setItem:(key,value)=>{if(key==='geo-language')saved=value;}};
  const document={documentElement:{},querySelector:element,querySelectorAll:()=>[select],addEventListener(){}};
  const fetch=(p,o={})=>f.app(new Request(base+p,{...o,headers:{...o.headers,origin:base,cookie:f.cookie}}));
  const source=await (await fetch('/app.js')).text();
  const open=async()=>{
   const context=vm.createContext({document,localStorage,fetch,location:{hash:'',reload(){reloads++;}},MutationObserver:class{constructor(callback){observe=callback;}observe(){}},setTimeout,clearTimeout,URL,URLSearchParams,Blob,console});
   vm.runInContext(source,context);
   await new Promise(done=>setImmediate(done));
   return context;
  };
  await open();
  assert.equal(select.value,'zh-CN');
  assert.deepEqual([...select.innerHTML.matchAll(/value="([^"]+)" lang="[^"]+">([^<]+)/g)].map(match=>match.slice(1)),[
   ['zh-CN','简体中文'],['en','English'],['ru','Русский'],['es','Español']
  ]);
  select.value=locale;select.onchange();
  assert.equal(reloads,1);
  const context=await open();
  assert.equal(document.documentElement.lang,locale);
  const label={nodeType:3,data:'开始监测'};
  observe([{target:{},type:'childList',addedNodes:[label]}]);
  assert.equal(label.data,translated);
  await vm.runInContext("user={role:'admin',username:'TEST-admin'};route='monitor';section='answers';render()",context);
  await vm.runInContext("handlers['web-start']()",context);
  const html=element('#dialog-body').innerHTML;
  assert.deepEqual([...html.matchAll(/name="platforms" type="checkbox" value="([^"]+)"/g)].map(m=>m[1]),['chatgpt','claude','google-ai-overview','gemini','perplexity','grok','qwen','deepseek','dola','copilot']);
  assert.match(html,/value="google-ai-overview"[^>]*><span class="platform-label"><img[^>]+src="\/platform-icons\/google.svg"[^>]*><span>Google AI Overview<\/span>/);
  assert.match(html,/value="copilot"[^>]*><span class="platform-label"><img[^>]+src="\/platform-icons\/copilot-color.svg"[^>]*><span>Copilot<\/span>/);
  assert.doesNotMatch(html,/value="(?:doubao|yuanbao)"/);
  assert.deepEqual([...html.matchAll(/name="platforms" type="checkbox" value="([^"]+)" checked/g)].map(m=>m[1]),['chatgpt']);
  select.value='zh-CN';select.onchange();
  assert.equal(saved,'zh-CN');
 }finally{await f.close();}
});
