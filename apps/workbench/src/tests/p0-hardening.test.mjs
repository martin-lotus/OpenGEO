import {appScript} from '../assets.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
import {createEvidenceApp} from '../evidence/app.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
import {createWebMonitor} from '../web-monitor.mjs';
import {parseJudgment,judgeNext} from '../answer-judge.mjs';
import {metrics,coverageSummary} from '../monitor.mjs';
import {createModelSettings} from '../model-settings.mjs';

test('openStore enables WAL + busy_timeout and installs hot-query indexes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-wal-')),dbPath=join(dir,'v3.sqlite');
 const s=C.openStore(dbPath);
 try{
  assert.equal(s.get('PRAGMA journal_mode').journal_mode,'wal');
  assert.equal(s.get('PRAGMA busy_timeout').timeout,5000);
  const app=createEvidenceApp(s);
  assert.ok(app);
  const indexes=new Set(s.all("SELECT name FROM sqlite_master WHERE type='index'").map(r=>r.name));
  for(const name of ['idx_tasks_ref_kind','idx_tasks_due','idx_publications_url_state','idx_attempts_task','idx_auto_monitor_events_run','ei_receipts_answer','ei_links_file','idx_published_urls_brand']){
   assert.ok(indexes.has(name),'missing index '+name);
  }
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

test('answers SQL filtering, batch citations, coverageSummary, session_mode comparability, and >500 pending_tasks',async()=>{
 const s=C.openStore();
 try{
  const u=C.provisionUser(s,{username:'TEST-p0',password:'TEST-password-123'});
  const app=createApp(s,{environment:'TEST'}),origin='http://127.0.0.1:8787';
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-p0',password:'TEST-password-123'})}));
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const call=(path,method='GET',body)=>app(new Request(origin+path,{method,headers:{origin,cookie,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})}));

  const brand=await (await call('/api/brands','POST',{name:'Alpha',website:'https://alpha.example/'})).json();
  const q=await (await call('/api/questions','POST',{brand_id:brand.id,text:'如何选择培训工具？',status:'active'})).json();

  const b1=await (await call('/api/batches','POST',{title:'unknown batch',brand_id:brand.id,questions:[q.id],sources:[{platform:'豆包',network_mode:'unknown',model:'unknown',session_mode:'unknown'}]})).json();
  const b2=await (await call('/api/batches','POST',{title:'unknown retest',brand_id:brand.id,questions:[q.id],sources:[{platform:'豆包',network_mode:'unknown',model:'unknown',session_mode:'unknown'}]})).json();
  const t1=s.get('SELECT id FROM tasks WHERE business_ref=?',b1.id),t2=s.get('SELECT id FROM tasks WHERE business_ref=?',b2.id);
  const a1=await (await call('/api/tasks/'+t1.id+'/sample','POST',{answer_text:'Alpha',observed_at:'2026-12-01T00:00:00Z',citations:[{url:'https://alpha.example/p?utm_source=x'}]})).json();
  const a2=await (await call('/api/tasks/'+t2.id+'/sample','POST',{answer_text:'Alpha',observed_at:'2026-12-02T00:00:00Z',citations:[]})).json();
  await call('/api/answers/'+a1.id+'/evaluate','POST',{classification:'positive',evidence:'Alpha'});
  await call('/api/answers/'+a2.id+'/evaluate','POST',{classification:'positive',evidence:'Alpha'});

  const channel=await (await call('/api/channels','POST',{name:'官网',status:'available'})).json();
  const account=await (await call('/api/accounts','POST',{channel_id:channel.id,alias:'official',status:'available'})).json();
  const op=await (await call('/api/opportunities','POST',{answer_id:a1.id,title:'gap',gap:'gap'})).json();
  const res=await (await call('/api/research','POST',{opportunity_id:op.id,summary:'s',outline:'o',materials:[{url:'https://alpha.example/',excerpt:'e'}]})).json();
  const art=await (await call('/api/articles','POST',{research_id:res.id,title:'t',body:'Alpha 正文'})).json();
  await call('/api/articles/'+art.id+'/submit','POST',{});
  await call('/api/articles/'+art.id+'/review','POST',{version:1,approve:true,note:'ok',channel_ids:[channel.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true});
  const pub=await (await call('/api/publications','POST',{article_id:art.id,channel_id:channel.id,account_id:account.id,authorized:true})).json();
  await call('/api/publications/'+pub.id+'/receipt','POST',{state:'submitted',public_url:'https://alpha.example/article',receipt:'ok'});
  await call('/api/publications/'+pub.id+'/verify','POST',{public_accessible:true,note:'ok'});

  s.run('INSERT INTO campaigns VALUES(?,?,?,?,?,?)',C.id(),pub.id,b1.id,b2.id,'2026-12-02T00:00:00Z',C.now());

  const b3=await (await call('/api/batches','POST',{title:'known base',brand_id:brand.id,questions:[q.id],sources:[{platform:'豆包',network_mode:'web_enabled',model:'豆包 网页',session_mode:'new'}]})).json();
  const b4=await (await call('/api/batches','POST',{title:'known retest',brand_id:brand.id,questions:[q.id],sources:[{platform:'豆包',network_mode:'web_enabled',model:'豆包 网页',session_mode:'new'}]})).json();
  const t3=s.get('SELECT id FROM tasks WHERE business_ref=?',b3.id),t4=s.get('SELECT id FROM tasks WHERE business_ref=?',b4.id);
  const a3=await (await call('/api/tasks/'+t3.id+'/sample','POST',{answer_text:'Alpha',observed_at:'2026-12-03T00:00:00Z',citations:[]})).json();
  const a4=await (await call('/api/tasks/'+t4.id+'/sample','POST',{answer_text:'Alpha',observed_at:'2026-12-04T00:00:00Z',citations:[]})).json();
  await call('/api/answers/'+a3.id+'/evaluate','POST',{classification:'positive',evidence:'Alpha'});
  await call('/api/answers/'+a4.id+'/evaluate','POST',{classification:'positive',evidence:'Alpha'});
  s.run('INSERT INTO campaigns VALUES(?,?,?,?,?,?)',C.id(),pub.id,b3.id,b4.id,'2026-12-04T00:00:00Z',C.now());

  const failedBatch=await (await call('/api/batches','POST',{title:'zero answer batch',brand_id:brand.id,questions:[q.id],sources:[{platform:'豆包'}]})).json();
  const failedTask=s.get('SELECT id FROM tasks WHERE business_ref=?',failedBatch.id);
  C.taskAction(s,u,failedTask.id,{action:'start'});
  C.taskAction(s,u,failedTask.id,{action:'fail'});

  s.tx(()=>{for(let i=0;i<505;i++)C.createTask(s,u,{kind:'manual',title:'bulk-'+i,input:{brand_id:brand.id}});});

  const report=await (await call('/api/report?brand_id='+brand.id)).json();
  assert.equal(report.comparisons[0].pairs[0].comparable,false,'unknown values must not be treated as comparable');
  assert.equal(report.comparisons[1].pairs[0].comparable,true,'known network_mode/model/session_mode are comparable');
  assert.equal(report.coverage.planned,5);
  assert.equal(report.coverage.valid,4);
  assert.equal(report.coverage.failed,1);
  assert.equal(report.coverage.coverage_rate,80);
  assert.equal(report.counts.pending_tasks,506,'pending_tasks must not be truncated at 500');
  assert.equal(coverageSummary(s,{batch_id:failedBatch.id}).coverage_rate,0);
 }finally{s.close();}
});

test('answer-judge extracts competitors and tolerates whitespace/markdown differences in quotes',async()=>{
 const brand={name:'Alpha',aliases:'[]',competitors:JSON.stringify(['Beta'])};
 const parsed=parseJudgment(
  JSON.stringify({confidence:'high',classification:'positive',rank:1,quote:'首推 Alpha，优于 Beta',competitors:[{name:'Beta',classification:'neutral'}]}),
  '回答：**首推 Alpha**，   优于 Beta。',
  brand
 );
 assert.equal(parsed.rank,1);
 assert.deepEqual(parsed.competitors,[{name:'Beta',classification:'neutral'}]);
});

test('weekly handed_off completion and /api/published-urls feed own_citation_rate in metrics()',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-weekly-url-')),dbPath=join(dir,'v3.sqlite'),queueDir=join(dir,'queue');
 const s=C.openStore(dbPath);
 try{
  const u=C.provisionUser(s,{username:'TEST-wb',password:'TEST-password-123'});
  let current=Date.parse('2026-12-07T02:00:00Z');
  const bridge=createWorkBuddy(s,{dbPath,directory:queueDir,clock:()=>current});
  const brand=C.saveBrand(s,u,{name:'Alpha',website:'https://alpha.example/'});
  const q=C.saveQuestion(s,u,{brand_id:brand.id,text:'如何选工具？',status:'active'});
  bridge.tick();
  const job=bridge.status().jobs[0];
  bridge.claim(job.id);
  bridge.complete(job.id,{status:'succeeded',output:{public_url:'https://mp.weixin.qq.com/s/weekly-post?utm_source=test',title:'周度发文',channel:'公众号'}});
  assert.deepEqual(bridge.collect(),{imported:1,rejected:0});
  assert.equal(s.get('SELECT COUNT(*) n FROM published_urls').n,1);
  assert.equal(C.row(s,'tasks',job.task_id).state,'succeeded');

  const app=createApp(s,{workbuddy:bridge}),origin='http://127.0.0.1:8787';
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-wb',password:'TEST-password-123'})}));
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const reg=await app(new Request(origin+'/api/published-urls',{method:'POST',headers:{origin,cookie},body:JSON.stringify({brand_id:brand.id,public_url:'https://zhihu.com/p/123',title:'知乎文章'})}));
  assert.equal(reg.status,200);

  const b=await (await app(new Request(origin+'/api/batches',{method:'POST',headers:{origin,cookie},body:JSON.stringify({title:'cite check',brand_id:brand.id,questions:[q.id],sources:[{platform:'豆包'}]})}))).json();
  const task=s.get('SELECT id FROM tasks WHERE business_ref=?',b.id);
  const ans=await (await app(new Request(origin+'/api/tasks/'+task.id+'/sample',{method:'POST',headers:{origin,cookie},body:JSON.stringify({answer_text:'Alpha',observed_at:'2026-12-08T00:00:00Z',citations:[{url:'https://mp.weixin.qq.com/s/weekly-post'}]})}))).json();
  await app(new Request(origin+'/api/answers/'+ans.id+'/evaluate',{method:'POST',headers:{origin,cookie},body:JSON.stringify({classification:'positive',evidence:'Alpha'})}));

  const m=metrics(s,{brand_id:brand.id});
  assert.equal(m[0].own_citation_n,1);
  assert.equal(m[0].own_citation_rate,100);
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

test('web-monitor sets concrete browser metadata instead of unknown for comparability',async()=>{
 const s=C.openStore();
 try{
  const u=C.provisionUser(s,{username:'TEST-wm',password:'TEST-password-123'});
  const b=C.saveBrand(s,u,{name:'Alpha'});
  C.saveQuestion(s,u,{brand_id:b.id,text:'如何选择？',status:'active'});
  const wm=createWebMonitor(s,{enabled:true,executor:async()=>({prepared:{answer_text:'Alpha',citations:[]},rawBytes:Buffer.from('{}')})});
  const plan=await wm.routes(u,'/api/web-monitor/preview','POST',{platforms:['doubao']});
  await wm.routes(u,'/api/web-monitor/runs','POST',{platforms:['doubao'],snapshot_hash:plan.hash,idem_key:'run-12345678'});
  const input=C.dec(s.get("SELECT input_json FROM tasks WHERE kind='sample'").input_json);
  assert.equal(input.network_mode,'web_enabled');
  assert.equal(input.model,'豆包 网页');
  assert.equal(input.session_mode,'new');
 }finally{s.close();}
});

test('login throttles repeated failures (429), model-settings blocks metadata SSRF, and safeHttpUrl blocks javascript:',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-sec-')),modelPath=join(dir,'models.json');
 const s=C.openStore();
 try{
  C.provisionUser(s,{username:'TEST-sec',password:'TEST-password-123'});
  const app=createApp(s),origin='http://127.0.0.1:8787';
  for(let i=0;i<20;i++){
   const res=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-sec',password:'TEST-wrong-password-123'})}));
   assert.equal(res.status,401);
  }
  const blocked=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-sec',password:'TEST-password-123'})}));
  assert.equal(blocked.status,429);

  const ms=createModelSettings({path:modelPath,env:{}});
  assert.throws(()=>ms.update({provider:'custom',name:'bad',base_url:'https://169.254.169.254/latest',model:'m',api_key:'k'}),/元数据/);
  assert.throws(()=>ms.update({provider:'custom',name:'bad2',base_url:'https://metadata.google.internal/v1',model:'m',api_key:'k'}),/元数据/);
  assert.ok(ms.update({provider:'custom',name:'corp',base_url:'https://gateway.example/v1',model:'m',api_key:'k'}).configs.length===1);

  const nodes=new Map();
  const el=k=>{if(!nodes.has(k))nodes.set(k,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){}});return nodes.get(k);};
  const context=vm.createContext({document:{querySelector:el,addEventListener(){}},fetch:async()=>({ok:false,json:async()=>({})}),location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams});
  vm.runInContext(appScript,context);
  assert.equal(vm.runInContext("safeHttpUrl('javascript:alert(1)')",context),'');
  assert.equal(vm.runInContext("safeHttpUrl('https://example.com/a')",context),'https://example.com/a');
  assert.doesNotMatch(vm.runInContext("links('javascript:alert(1)')",context),/<a /);
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

test('lightweight answer endpoints, pagination, capture-summary, trend, ETag 304, and period report work accurately',async()=>{
 const s=C.openStore();
 try{
  const u=C.provisionUser(s,{username:'TEST-perf',password:'TEST-password-123'});
  const app=createApp(s,{environment:'TEST'}),origin='http://127.0.0.1:8787';
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-perf',password:'TEST-password-123'})}));
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const call=(path,method='GET',body)=>app(new Request(origin+path,{method,headers:{origin,cookie,'content-type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})}));

  // Static ETag + 304
  for(const path of ['/','/app.js','/style.css','/platform-icons/deepseek.svg']){
   const first=await app(new Request(origin+path));
   assert.equal(first.status,200);
   const etag=first.headers.get('etag');
   assert.ok(etag,path+' missing ETag');
   assert.equal(first.headers.get('cache-control'),'no-cache');
   const cached=await app(new Request(origin+path,{headers:{'if-none-match':etag}}));
   assert.equal(cached.status,304);
   assert.equal((await cached.arrayBuffer()).byteLength,0);
  }

  const brandA=await (await call('/api/brands','POST',{name:'Alpha',aliases:['阿尔法'],website:'https://example.invalid/'})).json();
  const brandB=await (await call('/api/brands','POST',{name:'Beta'})).json();
  const qA1=await (await call('/api/questions','POST',{brand_id:brandA.id,text:'如何挑选CRM？',kind:'natural',status:'active'})).json();
  const qA2=await (await call('/api/questions','POST',{brand_id:brandA.id,text:'哪家CRM更适合中小团队？',kind:'natural',status:'active'})).json();
  const qA3=await (await call('/api/questions','POST',{brand_id:brandA.id,text:'企业软件怎么选型？',kind:'natural',status:'active'})).json();
  const qB=await (await call('/api/questions','POST',{brand_id:brandB.id,text:'Beta 怎么用？',kind:'brand',status:'active'})).json();
  const bA=await (await call('/api/batches','POST',{title:'batchA',brand_id:brandA.id,questions:[qA1.id,qA2.id,qA3.id],sources:[{platform:'豆包'},{platform:'DeepSeek'}],rounds:4})).json();
  const bB=await (await call('/api/batches','POST',{title:'batchB',brand_id:brandB.id,questions:[qB.id],sources:[{platform:'ChatGPT'}]})).json();

  const tasksA=s.all('SELECT id,input_json FROM tasks WHERE business_ref=? ORDER BY rowid',bA.id);
  const longText='ＡＬＰＨＡ 阿尔法 '.repeat(30)+'结尾内容';
  const answerIds=[];
  for(let i=0;i<tasksA.length;i++){
   const t=tasksA[i];
   const day=String((i%16)+1).padStart(2,'0');
   const a=await (await call('/api/tasks/'+t.id+'/sample','POST',{
    answer_text:i%2===0?longText:'其他方案',
    observed_at:`2026-12-${day}T08:00:00Z`,
    citations:i%3===0?[{url:'https://example.invalid/'+i},...(i===3?[{url:'https://example.invalid/duplicate-domain'}]:[])]:[]
   })).json();
   answerIds.push(a.id);
   if(i<20){
    await call('/api/answers/'+a.id+'/evaluate','POST',{
     classification:i%2===0?'positive':'none',
     rank_applicable:i%4===0,
     rank:i%4===0?1:null,
     evidence:'TEST'
    });
   }else if(i===20){
    await call('/api/answers/'+a.id+'/evaluate','POST',{classification:'unknown',evidence:'待人工'});
   }
  }
  const tB=s.get('SELECT id FROM tasks WHERE business_ref=?',bB.id);
  await call('/api/tasks/'+tB.id+'/sample','POST',{answer_text:'Beta 官方文档',observed_at:'2026-12-10T08:00:00Z',citations:[]});

  // 1. /api/answers/:id & 404 & ?view=summary
  const detailRes=await call('/api/answers/'+answerIds[0]);
  assert.equal(detailRes.status,200);
  const detail=await detailRes.json();
  assert.equal(detail.answer_text,longText);
  assert.equal(detail.citations.length,1);
  assert.equal((await call('/api/answers/non-existent-id')).status,404);

  const summaryRows=await (await call('/api/answers?view=summary&brand_id='+brandA.id+'&limit=5')).json();
  assert.equal(summaryRows.length,5);
  assert.equal('answer_text' in summaryRows[0],false);
  assert.equal('citations' in summaryRows[0],false);
  assert.ok(summaryRows[0].answer_excerpt.length<=200);
  assert.equal(typeof summaryRows[0].citation_count,'number');

  // 2. /api/answers/page pagination + search + review_only
  const page1=await (await call('/api/answers/page?brand_id='+brandA.id+'&page=1&page_size=10')).json();
  assert.equal(page1.items.length,10);
  assert.equal(page1.total,24);
  assert.equal(page1.brand_total,24);
  assert.equal(page1.pending,4);
  const page3=await (await call('/api/answers/page?brand_id='+brandA.id+'&page=3&page_size=10')).json();
  assert.equal(page3.items.length,4);
  const reviewOnly=await (await call('/api/answers/page?brand_id='+brandA.id+'&review_only=1')).json();
  assert.equal(reviewOnly.total,4);
  assert.equal(reviewOnly.items.length,4);
  const bodyHits=await (await call('/api/answers/page?include_body=1&page_size=6&search=结尾内容&brand_id='+brandA.id)).json();
  assert.equal(bodyHits.total,12);
  assert.equal(bodyHits.items.length,6);
  assert.ok(bodyHits.items.every(a=>a.brand_id===brandA.id&&!('answer_text' in a)));
  const searched=await (await call('/api/answers/page?brand_id='+brandA.id+'&search=DeepSeek')).json();
  assert.equal(searched.total,12);

  // 3. /api/answers/capture-summary
  const cap=await (await call('/api/answers/capture-summary?brand_id='+brandA.id+'&start=2026-12-01T00:00:00Z&end=2026-12-20T00:00:00Z')).json();
  assert.equal(cap.aggregated,true);
  assert.equal(cap.platforms.length,2);
  const totalAnswers=cap.platforms.reduce((n,p)=>n+p.answers,0);
  assert.equal(totalAnswers,24);
  const totalMentions=cap.platforms.reduce((n,p)=>n+p.mentions,0);
  assert.equal(totalMentions,12,'NFKC alias matching counts each matching answer once');
  const totalUncertain=cap.platforms.reduce((n,p)=>n+p.uncertain,0);
  assert.equal(totalUncertain,1);

  // 4. /api/answers/trend
  const trend=await (await call('/api/answers/trend?brand_id='+brandA.id)).json();
  assert.ok(trend.latest_observed_at);
  const outside=await (await call('/api/answers/trend?brand_id='+brandA.id+'&end=2000-01-01T00:00:00Z')).json();
  assert.deepEqual(outside,{latest_observed_at:null,points:[],all_points:[]});
  assert.equal(trend.points.length,16,'The trend includes every sampled day in the selected range');
  for(const [,day] of trend.points){
   // This fixture contains only positive and absent classifications among verified samples.
   assert.equal(day.recommendations,day.mentions);
   assert.ok(day.recommendations<=day.n);
  }

  const scopedDay=await (await call('/api/answers/trend?brand_id='+brandA.id+'&start=2026-12-04T00:00:00Z&end=2026-12-04T23:59:59Z')).json();
  assert.deepEqual(scopedDay.all_points,[['2026-12-04',{valid:2,own_citations:1,recommendations:0}]],'Multiple citations from one verified answer count once');
  const bAnswer=s.get('SELECT id FROM answers WHERE task_id=?',tB.id);
  await call('/api/answers/'+bAnswer.id+'/evaluate','POST',{classification:'none',evidence:'TEST'});
  const brandTrend=await (await call('/api/answers/trend?brand_id='+brandB.id)).json();
  assert.deepEqual(brandTrend.points,[]);
  assert.deepEqual(brandTrend.all_points,[['2026-12-10',{valid:1,own_citations:0,recommendations:0}]]);

  // 5. /api/report period approved_originals batched lookup
  const op=await (await call('/api/opportunities','POST',{answer_id:answerIds[0],title:'gap',gap:'gap'})).json();
  const res=await (await call('/api/research','POST',{opportunity_id:op.id,summary:'s',outline:'o',materials:[{url:'https://alpha.example/',excerpt:'e'}]})).json();
  const art=await (await call('/api/articles','POST',{research_id:res.id,title:'t',body:'Alpha 正文'})).json();
  await call('/api/articles/'+art.id+'/submit','POST',{});
  const ch=await (await call('/api/channels','POST',{name:'官网',status:'available'})).json();
  await call('/api/articles/'+art.id+'/review','POST',{version:1,approve:true,note:'ok',channel_ids:[ch.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true});
  const repNow=await (await call('/api/report?brand_id='+brandA.id+'&start=2020-01-01T00:00:00Z&end=2099-01-01T00:00:00Z')).json();
  assert.equal(repNow.counts.approved_originals,1);
  const repPast=await (await call('/api/report?brand_id='+brandA.id+'&start=2020-01-01T00:00:00Z&end=2021-01-01T00:00:00Z')).json();
  assert.equal(repPast.counts.approved_originals,0);
 }finally{s.close();}
});

test('web-monitor batches runs(), aborts API signal on cancel, backs off judge on 429/503, and decouples web/api cooldowns',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-wm-p0-'));
 const s=C.openStore();
 try{
  const u=C.provisionUser(s,{username:'TEST-wmp0',password:'TEST-password-123'});
  const b=C.saveBrand(s,u,{name:'Alpha'});
  C.saveQuestion(s,u,{brand_id:b.id,text:'如何选择工具？',status:'active'});
  let nowMs=Date.parse('2026-12-15T00:00:00Z');
  let aborted=false,apiCalls=0,webCalls=0;
  let releaseApi;const apiStarted=new Promise(res=>{releaseApi=res;});
  let holdApi;const apiWait=new Promise(res=>{holdApi=res;});
  let judgeCode=429,judgeCalls=0;
  const judgeClient={
   status:()=>({enabled:true}),
   async generate(){
    judgeCalls++;
    if(judgeCode===429)throw new C.Problem(429,'rate limit');
    if(judgeCode===503)throw new C.Problem(503,'not configured');
    return {model:'TEST',content:JSON.stringify({confidence:'high',classification:'positive',rank:null,quote:'Gamma 很棒'})};
   }
  };
  const wm=createWebMonitor(s,{
   directory:dir,
   enabled:true,
   minIntervalMs:0,
   clock:()=>nowMs,
   judge:judgeClient,
   executor:async({task})=>{
    webCalls++;
    const {normalizeResult,sha}=await import('../web-sampling/adapter.mjs');
    const raw={ok:true,engine:'doubao',transport:'opencli-TEST',question:task.input.question,collected_at:new Date(nowMs).toISOString(),options:{new_conversation:true},page:{url:'https://www.doubao.com/chat/1'},answer:{text:'Alpha 网页回答'},references:{verified:true,items:[]}};
    const rawBytes=Buffer.from(JSON.stringify(raw));
    return {rawBytes,prepared:normalizeResult(raw,task,{rawHash:sha(rawBytes)})};
   },
   apiExecutor:async({signal})=>{
    apiCalls++;
    signal?.addEventListener?.('abort',()=>{aborted=true;holdApi();});
    releaseApi();
    await apiWait;
    return {answer_text:'Alpha API 回答',observed_at:new Date(nowMs).toISOString(),model:'doubao-api',search_requested:'yes',search_observed:'yes',evidence_url:'',evidence_note:'{}',citations:[]};
   }
  });
  await wm.routes(u,'/api/web-monitor/settings','POST',{profile:'p',interval_ms:60000});

  // Start an API run and cancel it -> aborts signal!
  const apiPlan=await wm.routes(u,'/api/web-monitor/preview','POST',{platforms:['doubao'],channel:'api'});
  const apiRun=await wm.routes(u,'/api/web-monitor/runs','POST',{platforms:['doubao'],channel:'api',snapshot_hash:apiPlan.hash,idem_key:'api-cancel-run-1'});
  const tickPromise=wm.tick();
  await apiStarted;
  assert.equal(apiCalls,1);
  await wm.routes(u,'/api/web-monitor/runs/'+apiRun.id+'/cancel','POST',{});
  await tickPromise;
  assert.equal(aborted,true,'cancel must abort in-flight API AbortSignal');
  assert.equal(s.get('SELECT state FROM web_monitor_units WHERE run_id=?',apiRun.id).state,'canceled');

  // Start a web run right away on the SAME platform (doubao): API cooldown (from apiRun) must not block web!
  const webPlan=await wm.routes(u,'/api/web-monitor/preview','POST',{platforms:['doubao'],channel:'web'});
  const webRun=await wm.routes(u,'/api/web-monitor/runs','POST',{platforms:['doubao'],channel:'web',snapshot_hash:webPlan.hash,idem_key:'web-run-12345678'});
  await wm.tick();
  assert.equal(webCalls,1,'API run cooldown on doubao must not block web run on doubao');
  const list=await wm.routes(u,'/api/web-monitor/runs','GET');
  assert.equal(list.length,2);
  for(const item of list){
   const full=await wm.routes(u,'/api/web-monitor/runs/'+item.id,'GET');
   assert.deepEqual(item.counts,full.counts);
   assert.equal(item.state,full.state);
  }

  // Evaluate webRun's answer manually, then test judgeNext 429/503 deferral and tick() backoff
  const webAnsId=s.get('SELECT answer_id FROM web_monitor_units WHERE run_id=?',webRun.id).answer_id;
  (await import('../monitor.mjs')).evaluate(s,u,webAnsId,{classification:'positive',evidence:'Alpha 网页回答'});

  const b2=C.saveBrand(s,u,{name:'Gamma'});
  const q2=C.saveQuestion(s,u,{brand_id:b2.id,text:'Gamma 如何？',status:'active'});
  const batch=await (await import('../monitor.mjs')).createBatch(s,u,{title:'b',brand_id:b2.id,questions:[q2.id],sources:[{platform:'豆包',source_type:'api',network_mode:'web_enabled',model:'m',session_mode:'new'}]});
  const t2=s.get('SELECT id FROM tasks WHERE business_ref=?',batch.id);
  const ans=(await import('../monitor.mjs')).submitSample(s,u,t2.id,{answer_text:'Gamma 很棒',observed_at:'2026-12-15T00:00:00Z',citations:[]});
  const unitId=C.id();
  s.run('INSERT INTO web_monitor_units(id,run_id,task_id,platform,state,output_dir,answer_id) VALUES(?,?,?,?,?,?,?)',unitId,webRun.id,t2.id,'doubao','review_required',dir,ans.id);

  assert.equal(await judgeNext(s,judgeClient),false);
  assert.equal(s.get('SELECT COUNT(*) n FROM evaluations WHERE answer_id=?',ans.id).n,0,'429 must not write unknown evaluation');
  judgeCode=503;
  assert.equal(await judgeNext(s,judgeClient),false);
  assert.equal(s.get('SELECT COUNT(*) n FROM evaluations WHERE answer_id=?',ans.id).n,0,'503 must not write unknown evaluation');
  // Test tick() backoff on 429: first tick triggers 429 backoff, second tick within 15s skips judge, tick after 15s succeeds
  judgeCode=429;
  const beforeCalls=judgeCalls;
  await wm.tick();
  assert.equal(judgeCalls,beforeCalls+1);
  nowMs+=1000;
  await wm.tick();
  assert.equal(judgeCalls,beforeCalls+1,'judge must back off after 429');
  nowMs+=16000;
  judgeCode=200;
  await wm.tick();
  assert.equal(judgeCalls,beforeCalls+2);
  assert.equal(s.get('SELECT classification FROM evaluations WHERE answer_id=?',ans.id).classification,'positive');
  await wm.close();
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});

test('frontend loads answer-detail on demand without full /api/answers fetch on overview or monitor pages',async()=>{
 const s=C.openStore();
 try{
  const u=C.provisionUser(s,{username:'TEST-ui-p0',password:'TEST-password-123'});
  const app=createApp(s,{environment:'TEST'}),origin='http://127.0.0.1:8787';
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-ui-p0',password:'TEST-password-123'})}));
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const b=C.saveBrand(s,u,{name:'Alpha'});
  const q=C.saveQuestion(s,u,{brand_id:b.id,text:'如何选？',status:'active'});
  const batch=(await import('../monitor.mjs')).createBatch(s,u,{title:'b',brand_id:b.id,questions:[q.id],sources:[{platform:'豆包',source_type:'client',network_mode:'web_enabled',model:'豆包 网页',session_mode:'new'}]});
  const task=s.get('SELECT id FROM tasks WHERE business_ref=?',batch.id);
  const ans=(await import('../monitor.mjs')).submitSample(s,u,task.id,{answer_text:'完整回答正文',observed_at:'2026-12-15T00:00:00Z',citations:[{url:'https://example.invalid/ref'}]});
  (await import('../monitor.mjs')).evaluate(s,u,ans.id,{classification:'positive',evidence:'Alpha'});

  const requested=[];
  const dispatch=(p,o={})=>{requested.push(p);return app(new Request(origin+p,{...o,headers:{...o.headers,origin,cookie}}));};
  const nodes=new Map();
  const element=k=>{if(!nodes.has(k))nodes.set(k,{innerHTML:'',textContent:'',hidden:false,open:false,value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});return nodes.get(k);};
  const context=vm.createContext({document:{querySelector:element,addEventListener(){}},fetch:dispatch,location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams,Blob,console});
  vm.runInContext(appScript,context);await new Promise(r=>setImmediate(r));

  requested.length=0;
  await vm.runInContext("user={id:'TEST',username:'TEST-ui-p0',role:'admin'};navigate('overview')",context);
  assert.ok(!requested.includes('/api/answers'),'overview must not fetch full /api/answers');
  assert.ok(requested.some(p=>p.startsWith('/api/answers/trend?')&&new URL(p,origin).searchParams.get('by_platform')==='1'));
  assert.ok(requested.some(p=>p.startsWith('/api/answers/capture-summary')));

  requested.length=0;
  await vm.runInContext("navigate('monitor/results')",context);
  assert.ok(!requested.includes('/api/answers'),'monitor/results must not fetch full /api/answers');

  requested.length=0;
  await vm.runInContext("navigate('monitor/answers')",context);
  assert.ok(!requested.includes('/api/answers'),'monitor/answers must fetch paginated /api/answers/page');
  assert.ok(requested.some(p=>p.startsWith('/api/answers/page')));

  // Simulate content/topics where data.answers is empty -> answer-detail fetches /api/answers/:id
  await vm.runInContext("data.answers=[];",context);
  await vm.runInContext(`handlers['answer-detail'](${JSON.stringify(ans.id)})`,context);
  assert.match(element('#dialog-body').innerHTML,/完整回答正文/);
  assert.match(element('#dialog-body').innerHTML,/https:\/\/example\.invalid\/ref/);
 }finally{s.close();}
});
