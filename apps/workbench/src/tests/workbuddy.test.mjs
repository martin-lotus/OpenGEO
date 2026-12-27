import {appScript} from '../assets.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync,unlinkSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync,fork} from 'node:child_process';
import {once} from 'node:events';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import * as C from '../core.mjs';
import {prepareCreation,generateCreation} from '../creation.mjs';
import {contentRoutes} from '../content.mjs';
import {createWorkBuddy,atomicJSON} from '../workbuddy.mjs';
import {createApp} from '../app.mjs';
import {createBatch,submitSample,evaluate,opportunity} from '../monitor.mjs';
const origin='http://127.0.0.1:8787';
const draft={status:'succeeded',output:{title:'TEST WorkBuddy 文章',body:'TEST 正文由 WorkBuddy 对话产生，预制模板直接交接。',fact_ids:[],source_ids:[0]}};
function fixture(options={}){
 const dir=mkdtempSync(join(tmpdir(),'geo-workbuddy-')),dbPath=join(dir,'test.sqlite'),directory=join(dir,'queue 空格'),s=C.openStore(dbPath),u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});
 const brand=C.saveBrand(s,u,{name:'TEST品牌'}).id,q=C.saveQuestion(s,u,{brand_id:brand,text:'如何选择培训工具？'});let calls=0,time=Date.now();
 const client=options.client??{status:()=>({enabled:true}),generate:async(messages,{validate})=>{calls++;assert.match(messages[0].content,/不生成文章/);const r={model:'TEST-prompt-model',content:JSON.stringify({prompt:'TEST 用你自己的模型按资料生成 GEO 文章并返回结构化结果。'})};validate(r);return r;}};
 const bridge=createWorkBuddy(s,{dbPath,directory,client,clock:()=>time,timeoutMinutes:1,...options});
 const brief=()=>prepareCreation(s,u,{question_id:q.id,question_version:1,genre:'comparison',idem_key:C.id(),materials:[{url:'https://example.invalid/source',excerpt:'TEST 真实材料'}]});
 const app=createApp(s,{environment:'TEST',modelClient:client,workbuddy:bridge});let cookie='';
 const call=async(path,method='GET',body)=>{const r=await app(new Request(origin+path,{method,headers:{origin,cookie},...(body===undefined?{}:{body:JSON.stringify(body)})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};};
 return {dir,dbPath,directory,s,u,brand,q,client,bridge,brief,call,app,calls:()=>calls,advance:()=>time+=120000,close:()=>{s.close();rmSync(dir,{recursive:true,force:true});}};
}
const dispatch=async(f,t)=>f.bridge.dispatch(f.u,t,{authorized:true});
const path=(f,folder,key)=>join(f.directory,folder,key+'.json');
const parsed=p=>JSON.parse(readFileSync(p,'utf8'));
function publication(f,{due_at}={}){
 const b=f.brief(),a=contentRoutes(f.s,f.u,'/api/articles','POST',{research_id:b.research_id,title:'TEST 批准稿',body:'TEST 已批准正文',source_refs:[{url:'https://example.invalid/source',excerpt:'TEST真实摘录'}]}),c=contentRoutes(f.s,f.u,'/api/channels','POST',{name:'TEST 渠道',status:'available',editor_url:'https://example.invalid/editor'}),account=contentRoutes(f.s,f.u,'/api/accounts','POST',{channel_id:c.id,alias:'TEST账号',status:'available'});
 contentRoutes(f.s,f.u,'/api/articles/'+a.id+'/submit','POST',{});contentRoutes(f.s,f.u,'/api/articles/'+a.id+'/review','POST',{version:1,approve:true,channel_ids:[c.id],note:'TEST人工审核',check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true});
 const p=contentRoutes(f.s,f.u,'/api/publications','POST',{article_id:a.id,channel_id:c.id,account_id:account.id,authorized:true,due_at});return {...p,a,c,account};
}
test('API consent, local templates with zero model calls, idempotent dispatch, CLI claim/complete, background draft import and duplicate result',async()=>{
 const f=fixture();try{
  await f.call('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});const b=f.brief();assert.equal((await f.call('/api/tasks/'+b.task_id+'/workbuddy','POST',{})).status,403);assert.equal(f.calls(),0);
  const response=await f.call('/api/tasks/'+b.task_id+'/workbuddy','POST',{authorized:true});assert.equal(response.status,200);const job=response.data;assert.equal(job.state,'ready');assert.equal((await dispatch(f,b.task_id)).duplicate,true);assert.equal(f.calls(),0);assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);
  const envelope=parsed(path(f,'inbox',job.id));assert.match(envelope.prompt,/local_files.instructions/);assert.match(readFileSync(envelope.local_files.instructions.path,'utf8'),/GEO内容作者/);assert.equal(parsed(envelope.local_files.data.path).question,'如何选择培训工具？');assert.equal(envelope.input.question,'如何选择培训工具？');assert.equal(envelope.kind,'draft');assert.match(envelope.constraints,/只回传草稿/);
  const cli=fileURLToPath(new URL('../workbuddy-cli.mjs',import.meta.url));const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',env:{...process.env,GEO_ENABLE_WORKBUDDY:'1'}});
  const claim=run('claim',f.directory,job.id);assert.equal(claim.status,0,claim.stderr);assert.equal(JSON.parse(claim.stdout).claimed,true);assert.equal(run('claim',f.directory,job.id).status,1);assert.equal(existsSync(path(f,'inbox',job.id)),false);
  assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',b.task_id).state,'running');
  const payload=join(f.dir,'output.json');writeFileSync(payload,JSON.stringify(draft));const complete=run('complete',f.directory,job.id,payload);assert.equal(complete.status,0,complete.stderr);assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);
  assert.deepEqual(f.bridge.collect(),{imported:1,rejected:0});const a=f.s.get('SELECT * FROM articles');assert.ok(a.id);assert.equal(f.s.get('SELECT status FROM article_versions').status,'draft');assert.equal(f.s.get('SELECT article_id FROM content_briefs').article_id,a.id);assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',b.task_id).state,'succeeded');assert.equal(f.bridge.status().jobs[0].state,'completed');assert.ok(!JSON.stringify(f.bridge.status()).includes('claim_token'));
  atomicJSON(path(f,'results',job.id),parsed(path(f,'archive',job.id)));assert.deepEqual(f.bridge.collect(),{imported:0,rejected:0});assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,1);assert.deepEqual(f.s.all('PRAGMA foreign_key_check'),[]);
 }finally{f.close();}
});
test('publish uses pinned approved text, stores actual receipt and still requires public verification',async()=>{
 const f=fixture();try{const p=publication(f),j=await dispatch(f,p.task_id),claimed=f.bridge.claim(j.id);assert.equal(claimed.input.body,'TEST 已批准正文');assert.equal(claimed.execution_context.channel.editor_url,'https://example.invalid/editor');
  f.bridge.complete(j.id,{status:'succeeded',output:{state:'submitted',public_url:'https://example.invalid/article',receipt:'TEST实际平台回执'}});assert.equal(f.bridge.collect().imported,1);assert.equal(C.row(f.s,'publications',p.id).state,'submitted');assert.equal(C.row(f.s,'tasks',p.task_id).state,'review_required');assert.equal(f.s.get('SELECT COUNT(*) n FROM publication_checks').n,0);
 }finally{f.close();}
});
test('scheduled publication cannot be claimed before due time',async()=>{
 const f=fixture();try{const p=publication(f,{due_at:new Date(Date.now()+3600000).toISOString()}),j=await dispatch(f,p.task_id);assert.equal(j.state,'ready');f.bridge.collect();assert.equal(f.bridge.status().jobs[0].state,'ready');assert.throws(()=>f.bridge.claim(j.id),/取消、结束|接管/);assert.equal(C.row(f.s,'tasks',p.task_id).state,'planned');}finally{f.close();}
});
test('browser login blockage stays waiting_human, while uncertain failures never become retryable publication jobs',async()=>{
 for(const state of ['waiting_human','failed','outcome_unknown']){const f=fixture();try{const p=publication(f),j=await dispatch(f,p.task_id);f.bridge.claim(j.id);f.bridge.complete(j.id,{status:state,output:{reason:'TEST真实受阻说明'}});assert.equal(f.bridge.collect().imported,1);assert.equal(C.row(f.s,'tasks',p.task_id).state,state==='waiting_human'?'waiting_human':'outcome_unknown');assert.equal(f.bridge.status().jobs[0].error,'TEST真实受阻说明');assert.equal((await dispatch(f,p.task_id)).duplicate,true);assert.throws(()=>f.bridge.claim(j.id));}finally{f.close();}}
});
test('canceled, modified question, invalidated fact and changed account all block claim',async()=>{
 for(const change of ['cancel','question','fact','account']){const f=fixture();try{
  let taskId,fact;
  if(change==='account')taskId=publication(f).task_id;
  else{if(change==='fact'){fact=C.saveFact(f.s,f.u,{brand_id:f.brand,statement:'TEST事实',excerpt:'TEST证据'});C.reviewFact(f.s,f.u,fact.id,{version:1,verification:'verified',public_allowed:true});}taskId=f.brief().task_id;}
  const j=await dispatch(f,taskId);
  if(change==='cancel')C.taskAction(f.s,f.u,taskId,{action:'cancel'});
  if(change==='question')C.saveQuestion(f.s,f.u,{id:f.q.id,brand_id:f.brand,text:'如何验证选型资料？'});
  if(change==='fact')C.reviewFact(f.s,f.u,fact.id,{version:1,verification:'expired'});
  if(change==='account')f.s.run("UPDATE accounts SET status='paused'");
  assert.throws(()=>f.bridge.claim(j.id));f.bridge.collect();assert.equal(f.bridge.status().jobs[0].state,'rejected');assert.equal(existsSync(path(f,'inbox',j.id)),false);
 }finally{f.close();}}
});
test('bad JSON, forged token and unprovided source are quarantined without creating articles',async()=>{
 for(const failure of ['json','token','source']){const f=fixture();try{const b=f.brief(),j=await dispatch(f,b.task_id);f.bridge.claim(j.id);
  if(failure==='json')writeFileSync(path(f,'results',j.id),'{half-written');
  else{f.bridge.complete(j.id,failure==='source'?{...draft,output:{...draft.output,source_ids:[999]}}:draft);if(failure==='token'){const r=parsed(path(f,'results',j.id));r.claim_token='forged';atomicJSON(path(f,'results',j.id),r);}}
  assert.equal(f.bridge.collect().rejected,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);assert.equal(f.bridge.status().jobs[0].state,'rejected');assert.equal(C.row(f.s,'tasks',b.task_id).state,'waiting_human');assert.ok(readdirSync(join(f.directory,'rejected')).length>=2);
 }finally{f.close();}}
});
test('timeout never requeues, but a valid late publication receipt can still be imported',async()=>{
 const f=fixture();try{const p=publication(f),j=await dispatch(f,p.task_id);f.bridge.claim(j.id);f.advance();f.bridge.collect();assert.equal(f.bridge.status().jobs[0].state,'timed_out');assert.equal(C.row(f.s,'publications',p.id).state,'outcome_unknown');assert.throws(()=>f.bridge.claim(j.id));assert.equal((await dispatch(f,p.task_id)).duplicate,true);
  f.bridge.complete(j.id,{status:'succeeded',output:{state:'submitted',public_url:'https://example.invalid/late',receipt:'TEST迟到但真实回执'}});assert.deepEqual(f.bridge.collect(),{imported:1,rejected:0});assert.equal(C.row(f.s,'publications',p.id).state,'submitted');
 }finally{f.close();}
});
test('changed approved version after claim preserves old receipt for human inspection',async()=>{
 const f=fixture();try{const p=publication(f),j=await dispatch(f,p.task_id);f.bridge.claim(j.id);contentRoutes(f.s,f.u,'/api/articles','POST',{id:p.a.id,research_id:C.row(f.s,'articles',p.a.id).research_id,title:'TEST新版本',body:'TEST不同正文'});
  f.bridge.complete(j.id,{status:'succeeded',output:{state:'submitted',public_url:'https://example.invalid/old',receipt:'TEST旧版已提交'}});assert.equal(f.bridge.collect().rejected,1);assert.equal(C.row(f.s,'publications',p.id).state,'outcome_unknown');assert.equal(C.row(f.s,'articles',p.a.id).current_version,2);assert.ok(readdirSync(join(f.directory,'rejected')).length);
 }finally{f.close();}
});
test('restart regenerates missing ready files without calling model and does not reclaim running jobs',async()=>{
 const f=fixture();try{const b=f.brief(),j=await dispatch(f,b.task_id);unlinkSync(path(f,'inbox',j.id));const reopened=createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath,client:f.client});reopened.collect();assert.ok(existsSync(path(f,'inbox',j.id)));assert.equal(f.calls(),0);reopened.claim(j.id);assert.throws(()=>f.bridge.claim(j.id));reopened.collect();assert.equal(existsSync(path(f,'inbox',j.id)),false);
 }finally{f.close();}
});
test('dispatch works with disabled or unavailable models and pins executable local files',async()=>{
 const f=fixture({client:{status:()=>{throw Error('must not inspect model')},generate:()=>{throw Error('must not call model')}}});try{const b=f.brief(),j=await dispatch(f,b.task_id),e=parsed(path(f,'inbox',j.id));assert.equal(j.state,'ready');assert.match(j.model,/local-template/);assert.ok(existsSync(e.local_files.instructions.path));assert.ok(existsSync(e.local_files.data.path));writeFileSync(e.local_files.instructions.path,'TEST corrupted snapshot');assert.throws(()=>f.bridge.claim(j.id),/快照/);assert.equal(C.row(f.s,'tasks',b.task_id).state,'queued');}finally{f.close();}
});
test('direct generation cannot race a dispatched WorkBuddy writer, and task cancellation rejects late draft',async()=>{
 const f=fixture();try{const b=f.brief(),j=await dispatch(f,b.task_id);await assert.rejects(generateCreation(f.s,f.u,b.id,{authorized:true},f.client),/WorkBuddy/);f.bridge.claim(j.id);f.s.run("UPDATE tasks SET state='canceled' WHERE id=?",b.task_id);f.bridge.complete(j.id,draft);assert.equal(f.bridge.collect().rejected,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);assert.equal(C.row(f.s,'tasks',b.task_id).state,'canceled');}finally{f.close();}
});
test('reviewer cannot dispatch; disabled bridge creates no files; queue cannot bind to a different DB',async()=>{
 const f=fixture();try{const b=f.brief();await assert.throws(()=>f.bridge.dispatch({id:f.u.id,role:'reviewer'},b.task_id,{authorized:true}),/权限/);const other=join(f.dir,'disabled');const disabled=createWorkBuddy(f.s,{directory:other,dbPath:f.dbPath,enabled:false});assert.equal(existsSync(other),false);assert.deepEqual(disabled.collect(),{imported:0,rejected:0});await assert.throws(()=>disabled.dispatch(f.u,b.task_id,{authorized:true}),/未启用/);assert.throws(()=>createWorkBuddy(f.s,{directory:f.directory,dbPath:join(f.dir,'another.sqlite')}),/绑定/);}finally{f.close();}
});
test('research result uses the existing source and task completion contracts',async()=>{
 const f=fixture();try{C.questionStatus(f.s,f.u,f.q.id,'active');const batch=createBatch(f.s,f.u,{brand_id:f.brand,title:'TEST',questions:[f.q.id],sources:[{platform:'TEST'}]}),sample=f.s.get('SELECT id FROM tasks WHERE business_ref=?',batch.id),answer=submitSample(f.s,f.u,sample.id,{answer_text:'TEST 原始回答',citations:[]});evaluate(f.s,f.u,answer.id,{classification:'none',evidence:'TEST 无推荐'});const op=opportunity(f.s,f.u,{answer_id:answer.id,title:'TEST 研究选题',gap:'TEST 缺口'}),task=contentRoutes(f.s,f.u,'/api/opportunities/'+op.id+'/task','POST',{}),j=await dispatch(f,task.id);f.bridge.claim(j.id);f.bridge.complete(j.id,{status:'succeeded',output:{summary:'TEST 研究结论',outline:'TEST 大纲',materials:[{url:'https://example.invalid/research',excerpt:'TEST 真实摘录'}],missing:'TEST 待核实'}});assert.equal(f.bridge.collect().imported,1);assert.equal(f.s.get('SELECT summary FROM research WHERE opportunity_id=?',op.id).summary,'TEST 研究结论');assert.equal(C.row(f.s,'tasks',task.id).state,'succeeded');assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);
 }finally{f.close();}
});
test('concurrent local dispatch delivers one job without model calls and canceled tasks cannot be claimed',async()=>{
 const f=fixture();try{const b=f.brief(),jobs=await Promise.all([dispatch(f,b.task_id),dispatch(f,b.task_id)]);assert.equal(jobs[0].id,jobs[1].id);assert.equal(jobs[1].duplicate,true);assert.equal(f.calls(),0);assert.equal(readdirSync(join(f.directory,'inbox')).length,1);C.taskAction(f.s,f.u,b.task_id,{action:'cancel'});assert.throws(()=>f.bridge.claim(jobs[0].id),/取消/);}finally{f.close();}
});
test('task page exposes client settings, portable instructions and local writing through real handlers',async()=>{
 const f=fixture();try{await f.call('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});const b=f.brief();await dispatch(f,b.task_id);const nodes=new Map(),el=k=>{if(!nodes.has(k))nodes.set(k,{innerHTML:'',textContent:'',hidden:false,value:'',showModal(){this.open=true},close(){this.open=false},classList:{add(){},remove(){}},addEventListener(){}});return nodes.get(k);};
  const fetch=async(url,options={})=>{const result=await f.call(url,options.method??'GET',options.body?JSON.parse(options.body):undefined);return Response.json(result.data,{status:result.status});};
  const clipboard=[];const context=vm.createContext({fetch,navigator:{clipboard:{writeText:async value=>clipboard.push(value)}},document:{querySelector:el,addEventListener(){}},location:{hash:''},setTimeout,clearTimeout,console,URL,URLSearchParams,Blob});const script=appScript;vm.runInContext(script,context);await new Promise(resolve=>setImmediate(resolve));await vm.runInContext("user={id:'TEST',username:'TEST-admin',role:'admin'};route='tasks';render()",context);const html=el('#root').innerHTML;assert.match(html,/本地写作助手/);assert.match(html,/每篇交稿素材 · 3 个标签、2 张封面/);assert.match(html,/更换客户端/);assert.match(html,/下载完整扫描指令/);assert.match(html,/本地助手 · 待领取/);assert.ok(html.includes(f.directory));for(const file of ['workbuddy-color.svg','trae.svg','kimi.svg','claude.svg','antigravity.svg','opencode.svg'])assert.ok(html.includes('/executor-icons/'+file));assert.equal((vm.runInContext('workbuddyPanel()',context).match(/class="primary"/g)||[]).length,1);assert.match(script,/本地写作助手生成初稿（定时扫描）/);assert.match(script,/v.execution==='workbuddy'/);
  vm.runInContext("handlers['executor-settings']()",context);assert.equal(vm.runInContext("fields.find(f=>f[0]==='executor')[4].length",context),7);
  assert.match(el('#dialog-body').innerHTML,/aria-describedby/);
  assert.ok(el('#dialog-body').innerHTML.includes('/executor-icons/workbuddy-color.svg'));
  await vm.runInContext("formHandler({executor:'kimi'})",context);await vm.runInContext('render()',context);assert.match(el('#root').innerHTML,/Kimi Code/);assert.equal(f.bridge.status().executor,'kimi');assert.match(readFileSync(join(f.directory,'EXECUTOR-SCAN.txt'),'utf8'),/Kimi Code/);
  vm.runInContext("handlers['executor-guide']()",context);assert.match(el('#dialog-body').innerHTML,/EXECUTOR-SCAN.txt/);assert.match(el('#dialog-body').innerHTML,/不会自动启动客户端/);
  await vm.runInContext("handlers['executor-copy-directory']()",context);assert.equal(clipboard.at(-1),f.directory);await vm.runInContext("handlers['executor-copy-prompt']()",context);assert.equal(clipboard.at(-1),f.bridge.status().client_prompt);
  await vm.runInContext("handlers['executor-select']('antigravity')",context);assert.equal(f.bridge.status().executor,'antigravity');assert.match(vm.runInContext('executorIdentity()',context),/Antigravity/);
  await vm.runInContext("handlers['executor-select']('opencode')",context);assert.equal(f.bridge.status().executor,'opencode');assert.match(vm.runInContext('executorIdentity()',context),/OpenCode/);assert.match(readFileSync(join(f.directory,'EXECUTOR-SCAN.txt'),'utf8'),/OpenCode/);
  for(const file of ['workbuddy-color.svg','opencode.svg']){
   const icon=await f.app(new Request(origin+'/executor-icons/'+file));
   assert.equal(icon.status,200);
   assert.equal(icon.headers.get('content-type'),'image/svg+xml');
   assert.equal(await icon.text(),readFileSync(new URL('../public/executor-icons/'+file,import.meta.url),'utf8'));
  }
  vm.runInContext("user={role:'operator'}",context);assert.doesNotMatch(vm.runInContext('workbuddyPanel()',context),/data-act="executor-settings"/);
 }finally{f.close();}
});
test('server startup and its background timer import a result without calling collection API',async t=>{
 const f=fixture();let child,log='';try{const b=f.brief(),j=await dispatch(f,b.task_id);f.bridge.claim(j.id);
  child=fork(fileURLToPath(new URL('../server.mjs',import.meta.url)),[],{env:{...process.env,GEO_DB_PATH:f.dbPath,GEO_WORKBUDDY_DIR:f.directory,GEO_ENABLE_AI:'0',GEO_ENABLE_WORKBUDDY:'1',GEO_WORKBUDDY_TIMEOUT_MINUTES:'60',GEO_PORT:'0'},stdio:['ignore','pipe','pipe','ipc']});child.stderr.on('data',x=>log+=x);child.stdout.on('data',x=>log+=x);
  const ready=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{if(/Local listener failed: (EPERM|EACCES)/.test(log)){t.skip('执行环境禁止本地监听；需在允许 loopback 的环境运行此集成测试');return [{type:'restricted'}];}throw Error('server exited: '+log)}),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('startup timeout: '+log)),5000);timer.unref();})]);if(ready[0].type==='restricted')return;assert.equal(ready[0].type,'ready');f.bridge.complete(j.id,draft);
  const end=Date.now()+5000;while(Date.now()<end&&f.s.get('SELECT COUNT(*) n FROM articles').n===0)await new Promise(r=>setTimeout(r,100));assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,1,log);assert.equal(f.bridge.status().jobs[0].state,'completed');
 }finally{if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit');}f.close();}
});

test('client settings are admin-only, persist across restarts and do not alter existing jobs or the weekly plan',async()=>{
 const f=fixture();try{
  assert.equal((await f.call('/api/workbuddy/settings','POST',{executor:'kimi'})).status,401);
  await f.call('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});
  const job=await dispatch(f,f.brief().task_id),before=C.row(f.s,'workbuddy_jobs',job.id),weekly=JSON.stringify(f.bridge.status().weekly.config);
  for(const executor of ['workbuddy','trae','kimi','claude','antigravity','generic','opencode']){
   const saved=await f.call('/api/workbuddy/settings','POST',{executor});assert.equal(saved.status,200);assert.equal(saved.data.executor,executor);assert.equal(saved.data.client_options.length,7);
   assert.equal(readFileSync(join(f.directory,'EXECUTOR-SCAN.txt'),'utf8'),saved.data.scan_prompt);
   assert.equal(readFileSync(join(f.directory,'WORKBUDDY-SCAN.txt'),'utf8'),saved.data.scan_prompt);
  }
  assert.equal((await f.call('/api/workbuddy/settings','POST',{executor:'unsupported'})).status,400);
  const after=C.row(f.s,'workbuddy_jobs',job.id);assert.equal(after.envelope_json,before.envelope_json);assert.equal(after.state,before.state);assert.equal(after.input_hash,before.input_hash);
  assert.equal(JSON.stringify(f.bridge.status().weekly.config),weekly);
  assert.equal(createWorkBuddy(f.s,{directory:f.directory,dbPath:f.dbPath,executor:'claude'}).status().executor,'opencode');
  for(const role of ['operator','reviewer']){
   C.provisionUser(f.s,{username:'TEST-'+role,password:'TEST-password-123',role},f.u);
   await f.call('/api/login','POST',{username:'TEST-'+role,password:'TEST-password-123'});
   assert.equal((await f.call('/api/workbuddy/settings','POST',{executor:'kimi'})).status,403);
  }
 }finally{f.close();}
});

test('draft jobs share identical instruction snapshots and keep separate task data',async()=>{
 const f=fixture();
 try{
  const q2=C.saveQuestion(f.s,f.u,{brand_id:f.brand,text:'如何核验培训服务？'});
  const other=prepareCreation(f.s,f.u,{question_id:q2.id,genre:'comparison',idem_key:C.id(),materials:[{url:'https://example.invalid/source',excerpt:'TEST 真实材料'}]});
  const files=async brief=>parsed(path(f,"inbox",(await dispatch(f,brief.task_id)).id)).local_files;
  const a=await files(f.brief()),b=await files(other);
  assert.deepEqual(a.instructions,b.instructions);
  assert.notEqual(a.data.path,b.data.path);
 }finally{f.close();}
});
