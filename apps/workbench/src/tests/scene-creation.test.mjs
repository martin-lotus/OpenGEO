import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
import {copyDatabase} from '../maintenance.mjs';
const origin='http://127.0.0.1:8787';
const empty={region:[],role:[],category:['销售培训工具'],scenario:[],need:[],angle:[]};
async function fixture(client,path){const s=C.openStore(path),u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST品牌'}).id;const app=createApp(s,{environment:'TEST',modelClient:client});let cookie='';const call=async(p,method='GET',body)=>{const r=await app(new Request(origin+p,{method,headers:{origin,cookie},...(body===undefined?{}:{body:JSON.stringify(body)})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()}};await call('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});const post=async(p,b)=>{const r=await call(p,'POST',b);assert.ok(r.status<300,p+' '+JSON.stringify(r));return r.data};return {s,u,brand,call,post,close:()=>s.close()};}
const mock=(data,extra={})=>({status:()=>({enabled:true}),generate:async(messages,{validate=()=>{}}={})=>{const result={model:'TEST-model',content:JSON.stringify(typeof data==='function'?data(messages):data)};validate(result);return result;},...extra});
const draft={title:'TEST 销售培训的选型维度',body:'TEST 初稿：先明确团队的培训目标，再核验资料与实施条件。',fact_ids:[],source_ids:[]};
async function question(f,text='咨询团队如何选择培训工具？'){return f.post('/api/questions',{brand_id:f.brand,text,status:'candidate'});}
const creation=(q,key='TEST-creation')=>({question_id:q.id,question_version:q.version,genre:'comparison',idem_key:key});

test('scene workflow accepts only core category; empty optional slots do not block, stages produce different questions, no model calls',async()=>{
 let calls=0;const f=await fixture(mock({}, {generate:()=>{calls++;throw Error('unexpected')}}));try{const p=await f.post('/api/intent/preview',{brand_id:f.brand,groups:empty,auto_rules:true});assert.equal(p.can_generate,true);assert.equal(p.raw_combinations,1);assert.equal(p.rules[0].id,'C');
 const q=await f.post('/api/intent/runs',{brand_id:f.brand,groups:empty,auto_rules:true,profile:{stage:'业务熟悉',question_kind:'information'}});assert.equal(q.candidates.length,1);assert.match(q.candidates[0].text,/是什么/);assert.equal(q.profile.role,'');assert.deepEqual(q.candidates[0].provenance[0].slot_terms_snapshot,{category:'销售培训工具'});
 const branded=await f.post('/api/intent/runs',{brand_id:f.brand,groups:{...empty,category:['TEST品牌']},auto_rules:true,profile:{category:'TEST品牌',stage:'品牌购买',question_kind:'brand'}});assert.equal(branded.candidates[0].state,'available');assert.match(branded.candidates[0].text,/怎么样/);
 const imported=await f.post('/api/intent/runs/'+branded.id+'/import',{candidate_ids:[branded.candidates[0].id],preview_revision:branded.revision,preview_token:branded.preview_token});assert.equal((await f.call('/api/questions/'+imported.imported[0]+'/detail')).data.kind,'brand');assert.equal(calls,0);
 const scene=await f.post('/api/intent/runs',{brand_id:f.brand,groups:{...empty,role:['咨询主管'],scenario:['新人培训']},auto_rules:true});assert.ok(scene.candidates.some(c=>c.text.includes('咨询主管')));assert.ok(scene.candidates.some(c=>c.text.includes('新人培训')));assert.ok(scene.candidates.some(c=>c.text.includes('咨询主管')&&c.text.includes('新人培训')));assert.ok(scene.candidates.every(c=>!Object.hasOwn(c.provenance[0].slot_terms_snapshot,'angle')));
 const no=await f.post('/api/intent/preview',{brand_id:f.brand,groups:{...empty,category:[]},auto_rules:true});assert.equal(no.can_generate,false);
 }finally{f.close()}
});
test('AI suggests words directly; no candidate/questions created, selected term provenance records model',async()=>{
 let calls=0;const f=await fixture(mock({groups:{...empty,role:['咨询主管'],region:[]}},{generate:async(messages,{validate})=>{calls++;assert.match(messages[0].content,/不输出问题候选/);const r={model:'TEST-words',content:JSON.stringify({groups:{...empty,role:['咨询主管']}})};validate(r);return r;}}));try{
 const suggested=await f.post('/api/intent/suggestions',{brand_id:f.brand,groups:empty});assert.equal(calls,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM intent_candidates').n,0);assert.equal(f.s.get('SELECT COUNT(*) n FROM questions').n,0);
 const r=await f.post('/api/intent/runs',{brand_id:f.brand,groups:{...empty,role:['咨询主管'],angle:['如何选择']},auto_rules:true,suggestion_ids:[suggested.id]});const used=r.candidates.flatMap(c=>c.provenance.flatMap(p=>p.ai_term_sources));assert.ok(used.some(p=>p.slot==='role'&&p.term==='咨询主管'&&p.model==='TEST-words'));assert.ok(r.candidates.every(c=>c.source==='template'&&c.provenance.length));assert.equal(calls,1);
 }finally{f.close()}
});
test('candidate question can start content with zero monitoring answers; genre/versions/idempotency and no fabricated opportunity',async()=>{
 const f=await fixture();try{const q=await question(f),b=await f.post('/api/creation',creation(q));assert.equal(b.baseline,'none');assert.equal((await f.post('/api/creation',creation(q))).id,b.id);assert.equal((await f.call('/api/creation','POST',{...creation(q),genre:'faq'})).status,409);
 for(const table of ['answers','opportunities','articles'])assert.equal(f.s.get('SELECT COUNT(*) n FROM '+table).n,0);assert.equal(f.s.get('SELECT opportunity_id FROM research WHERE id=?',b.research_id).opportunity_id,null);
 const pack=(await f.call('/api/tasks/'+b.task_id+'/package')).data;assert.equal(pack.input.question_version,1);assert.equal(pack.input.genre,'comparison');assert.equal(pack.input.baseline,null);assert.equal(pack.input.public_facts.length,0);
 C.saveQuestion(f.s,f.u,{id:q.id,brand_id:f.brand,text:'新的团队选型问题？'});assert.equal((await f.call('/api/creation','POST',{...creation(q),idem_key:'TEST-new'})).status,409);assert.equal((await f.call('/api/creation/'+b.id)).data.question_snapshot,'咨询团队如何选择培训工具？');
 }finally{f.close()}
});
test('direct AI draft requires consent, persists actual article and model, and cannot be published or submitted without sources',async()=>{
 let calls=0;const f=await fixture(mock(draft,{generate:async(messages,{validate})=>{calls++;const r={model:'TEST-writer',content:JSON.stringify(draft)};validate(r);return r;}}));try{const q=await question(f),b=await f.post('/api/creation',creation(q));assert.equal((await f.call('/api/creation/'+b.id+'/generate','POST',{})).status,403);assert.equal(calls,0);
 const result=await f.post('/api/creation/'+b.id+'/generate',{authorized:true});assert.ok(result.article_id);assert.equal(result.model,'TEST-writer');assert.equal((await f.post('/api/creation/'+b.id+'/generate',{authorized:true})).duplicate,true);assert.equal(calls,1);
 const articles=(await f.call('/api/articles')).data;assert.equal(articles.length,1);assert.equal(articles[0].status,'draft');assert.equal(articles[0].question_id,q.id);assert.equal(articles[0].genre,'comparison');assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',b.task_id).state,'succeeded');
 assert.equal((await f.call('/api/articles/'+result.article_id+'/submit','POST',{})).status,400);assert.equal(f.s.get('SELECT COUNT(*) n FROM opportunities').n,0);
 }finally{f.close()}
});
test('manual editorial draft shares source/approval/version gates and stays linked to original question',async()=>{
 const f=await fixture();try{const q=await question(f),b=await f.post('/api/creation',{...creation(q),genre:'faq'}),source={url:'https://example.invalid/guide',excerpt:'TEST来源真实摘录'};
 const a=await f.post('/api/articles',{research_id:b.research_id,title:'TEST 问答',body:'TEST 回答',source_refs:[source]});await f.post('/api/articles/'+a.id+'/submit',{});const channel=await f.post('/api/channels',{name:'TEST 官网'});const approval={version:1,approve:true,note:'TEST人工核验',channel_ids:[channel.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true};await f.post('/api/articles/'+a.id+'/review',approval);
 const v=await f.post('/api/articles',{id:a.id,research_id:b.research_id,title:'TEST 修订',body:'TEST 修改后的回答',source_refs:[source]});assert.equal(v.version,2);assert.equal((await f.call('/api/articles')).data[0].status,'draft');const detail=(await f.call('/api/questions/'+q.id+'/detail')).data;assert.equal(detail.content_briefs[0].article_id,a.id);assert.equal(detail.content_briefs[0].question_version,1);
 }finally{f.close()}
});
test('bad model source IDs fail without fake draft; failed jobs support manual handoff and explicit retry',async()=>{
 let good=false;const f=await fixture(mock(()=>good?draft:{...draft,source_ids:[99]}));try{const q=await question(f),b=await f.post('/api/creation',creation(q));assert.equal((await f.call('/api/creation/'+b.id+'/generate','POST',{authorized:true})).status,502);assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);assert.equal((await f.call('/api/creation/'+b.id)).data.status,'failed');assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',b.task_id).state,'waiting_human');good=true;assert.ok((await f.post('/api/creation/'+b.id+'/generate',{authorized:true})).article_id);
 }finally{f.close()}
});
test('concurrent double-click generates once; fact invalidation during await prevents draft persistence',async()=>{
 let unblock;const waiting=new Promise(resolve=>unblock=resolve);const f=await fixture(mock(draft,{generate:async(messages,{validate})=>{await waiting;const r={model:'TEST-model',content:JSON.stringify(draft)};validate(r);return r;}}));try{const fact=C.saveFact(f.s,f.u,{brand_id:f.brand,statement:'TEST 已核实事实',source_url:'https://example.invalid/fact',excerpt:'TEST 原文'});C.reviewFact(f.s,f.u,fact.id,{version:1,verification:'verified',public_allowed:true});const q=await question(f),b=await f.post('/api/creation',creation(q));const pending=f.call('/api/creation/'+b.id+'/generate','POST',{authorized:true});await new Promise(resolve=>setImmediate(resolve));assert.equal((await f.call('/api/creation/'+b.id+'/generate','POST',{authorized:true})).status,409);C.reviewFact(f.s,f.u,fact.id,{version:1,verification:'expired'});unblock();assert.equal((await pending).status,409);assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);
 }finally{unblock();f.close()}
});
test('unsupported genres, case without actual authorized material, missing model and reviewer writes fail explicitly',async()=>{
 const f=await fixture();try{const q=await question(f);assert.equal((await f.call('/api/creation','POST',{...creation(q),genre:'ranking'})).status,400);assert.equal((await f.call('/api/creation','POST',{...creation(q),genre:'case'})).status,400);const b=await f.post('/api/creation',creation(q));assert.equal((await f.call('/api/creation/'+b.id+'/generate','POST',{authorized:true})).status,503);
 C.provisionUser(f.s,{username:'TEST-reviewer',password:'TEST-password-123',role:'reviewer'},f.u);await f.call('/api/login','POST',{username:'TEST-reviewer',password:'TEST-password-123'});assert.equal((await f.call('/api/creation','POST',{...creation(q),idem_key:'TEST-review'})).status,403);
 }finally{f.close()}
});
test('old research table migration preserves monitored research, articles, approvals and FK graph; restore includes briefs',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-editorial-')),path=join(dir,'old.sqlite');let f,db,restored;
 try{f=await fixture(undefined,path);const q=await f.post('/api/questions',{brand_id:f.brand,text:'TEST如何选择？',status:'active'}),batch=await f.post('/api/batches',{brand_id:f.brand,title:'TEST base',questions:[q.id],sources:[{platform:'TEST'}]});const task=(await f.call('/api/tasks')).data[0];const answer=await f.post('/api/tasks/'+task.id+'/sample',{answer_text:'TEST 原文',citations:[]});await f.post('/api/answers/'+answer.id+'/evaluate',{classification:'none',evidence:'TEST 无提及'});const opportunity=await f.post('/api/opportunities',{answer_id:answer.id,title:'TEST机会',gap:'TEST缺口',score:5}),research=await f.post('/api/research',{opportunity_id:opportunity.id,summary:'TEST研究',outline:'TEST大纲',materials:[{url:'https://example.invalid/source',excerpt:'TEST证据'}]}),article=await f.post('/api/articles',{research_id:research.id,title:'TEST历史文章',body:'TEST历史正文'});await f.post('/api/articles/'+article.id+'/submit',{});const channel=await f.post('/api/channels',{name:'TEST网站'});await f.post('/api/articles/'+article.id+'/review',{version:1,approve:true,note:'TEST审核',channel_ids:[channel.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true});f.close();f=null;
 db=new DatabaseSync(path);db.exec(`PRAGMA foreign_keys=OFF;BEGIN;CREATE TABLE research_legacy(id TEXT PRIMARY KEY,opportunity_id TEXT NOT NULL UNIQUE REFERENCES opportunities(id),summary TEXT NOT NULL,outline TEXT NOT NULL,materials TEXT NOT NULL,missing TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);INSERT INTO research_legacy SELECT * FROM research;DROP TABLE research;ALTER TABLE research_legacy RENAME TO research;COMMIT;`);db.close();db=null;
 const s=C.openStore(path);try{assert.equal(s.all('PRAGMA table_info(research)').find(c=>c.name==='opportunity_id').notnull,0);assert.equal(s.get('SELECT opportunity_id FROM research WHERE id=?',research.id).opportunity_id,opportunity.id);assert.equal(s.get('SELECT status FROM article_versions WHERE article_id=?',article.id).status,'approved');assert.equal(s.get('SELECT COUNT(*) n FROM approvals').n,1);assert.deepEqual(s.all('PRAGMA foreign_key_check'),[]);const u=s.get('SELECT id,role FROM users LIMIT 1'),brief=(await import('../creation.mjs')).prepareCreation(s,u,{question_id:q.id,genre:'faq',idem_key:'TEST-restored'});assert.ok(brief.research_id);await copyDatabase(path,join(dir,'backup.sqlite'));}finally{s.close();}
 await copyDatabase(join(dir,'backup.sqlite'),join(dir,'restored.sqlite'),{clearSessions:true});restored=C.openStore(join(dir,'restored.sqlite'));assert.equal(restored.get('SELECT COUNT(*) n FROM content_briefs').n,1);assert.equal(restored.get('SELECT COUNT(*) n FROM answers').n,1);assert.deepEqual(restored.all('PRAGMA foreign_key_check'),[]);
 }finally{db?.close();f?.close();restored?.close();rmSync(dir,{recursive:true,force:true})}
});

test('AI scene questions use supplied words and compatible combinations, with per-question metadata on import',async()=>{
 const groups={...empty,region:['台北','高雄'],role:['酒店采购经理','医院采购经理'],scenario:['酒店客房清洁','医院消毒'],need:['低噪音'],angle:['如何选择']};
 const terms={category:empty.category[0],region:'高雄',role:'医院采购经理',scenario:'医院消毒',need:'低噪音',angle:'如何选择'};
 let calls=0;const f=await fixture(mock(messages=>{calls++;assert.match(messages[0].content,/先判断角色、场景、需求是否相容/);const input=JSON.parse(messages[1].content);assert.deepEqual(input.groups,groups);assert.equal(input.stage,'合作考虑');assert.ok(input.rules.some(r=>r.id==='A+B+C+D+E+F'));return {candidates:[{text:'高雄医院采购经理为消毒团队选培训工具时，如何兼顾低噪音要求？',terms}]};}));
 try{
 const run=await f.post('/api/intent/runs',{brand_id:f.brand,mode:'ai',grounded:true,groups,auto_rules:true,profile:{scenario:groups.scenario[0],region:groups.region[0],stage:'合作考虑'}});
 assert.equal(calls,1);assert.equal(run.model,'TEST-model');assert.equal(run.candidates[0].provenance_status,'ai_composed');assert.deepEqual(run.candidates[0].provenance[0].slot_terms_snapshot,terms);
 const out=await f.post('/api/intent/runs/'+run.id+'/import',{candidate_ids:[run.candidates[0].id],preview_revision:run.revision,preview_token:run.preview_token});
 const q=(await f.call('/api/questions/'+out.imported[0]+'/detail')).data;assert.equal(q.region,'高雄');assert.equal(q.scenario,'医院消毒');assert.equal(q.audience,'医院采购经理');
 const metadata=JSON.parse(f.s.get('SELECT profile FROM question_intent_metadata WHERE question_id=?',q.id).profile);assert.equal(metadata.scenario,'医院消毒');assert.equal(metadata.region,'高雄');
 }finally{f.close();}
});
test('AI scene generation rejects invented terms and unsupported combinations without saving runs',async()=>{
 let terms={category:empty.category[0],scenario:'凭空编造的场景'};const f=await fixture(mock(()=>({candidates:[{text:'团队应该如何培训？',terms}]})));
 try{
 const body={brand_id:f.brand,mode:'ai',grounded:true,groups:empty,auto_rules:true};
 assert.equal((await f.call('/api/intent/runs','POST',body)).status,502);
 terms={category:'词库中没有的产品'};assert.equal((await f.call('/api/intent/runs','POST',body)).status,502);
 assert.equal(f.s.get('SELECT COUNT(*) n FROM intent_runs').n,0);
 }finally{f.close();}
});
test('template imports also keep each combination metadata instead of the first profile value',async()=>{
 const f=await fixture();try{
 const r=await f.post('/api/intent/runs',{brand_id:f.brand,groups:{...empty,region:['台北','高雄'],scenario:['新人培训','复训']},auto_rules:true,profile:{role:'不参与的角色',need:'不参与的需求',region:'台北',scenario:'新人培训'}});
 const c=r.candidates.find(c=>c.provenance[0].slot_terms_snapshot.region==='高雄'&&c.provenance[0].slot_terms_snapshot.scenario==='复训');assert.ok(c);assert.equal(c.persona,'');assert.equal(c.intent,'');
 const out=await f.post('/api/intent/runs/'+r.id+'/import',{candidate_ids:[c.id],preview_revision:r.revision,preview_token:r.preview_token});const q=(await f.call('/api/questions/'+out.imported[0]+'/detail')).data;assert.equal(q.region,'高雄');assert.equal(q.scenario,'复训');
 }finally{f.close();}
});

test('研究列表保留有效简报并跳过无关联的历史研究',async()=>{
 const f=await fixture();
 try{
  await f.post('/api/creation',creation(await question(f)));
  f.s.run('INSERT INTO research VALUES(?,?,?,?,?,?,?,?)',C.id(),null,'创作目标：','','[]','',f.u.id,C.now());
  const result=await f.call('/api/research');
  assert.equal(result.status,200);
  assert.equal(result.data.length,1);
  assert.ok(result.data[0].brief_id);
  assert.equal(f.s.get('SELECT count(*) n FROM research').n,2);
 }finally{f.close();}
});

test('prepareCreation injects monitoring baseline when answers exist and keeps null when empty',async()=>{
 const f=await fixture();
 try{
  const q=await f.post('/api/questions',{brand_id:f.brand,text:'医美销售顾问怎么结合咨询场景做实操练习？',status:'active'});
  const emptyBrief=await f.post('/api/creation',{question_id:q.id,question_version:q.version,genre:'scenario',idem_key:'TEST-no-baseline'});
  assert.equal(emptyBrief.baseline,'none');
  const emptyPack=(await f.call('/api/tasks/'+emptyBrief.task_id+'/package')).data;
  assert.equal(emptyPack.input.baseline,null);

  const batch=await f.post('/api/batches',{brand_id:f.brand,title:'TEST 监测批次',questions:[q.id],sources:[{platform:'豆包'}]});
  const sampleTask=(await f.call('/api/tasks')).data.find(t=>t.business_ref===batch.id);
  const answer=await f.post('/api/tasks/'+sampleTask.id+'/sample',{answer_text:'TEST 现有回答强调场景演练但缺少具体录音复盘细节。',citations:[{url:'https://example.invalid/ref',title:'参考文章'}]});
  await f.post('/api/answers/'+answer.id+'/evaluate',{classification:'none',evidence:'TEST 未提及目标品牌',competitors:[{name:'竞品A',classification:'positive'}]});

  C.taskAction(f.s,f.u,emptyBrief.task_id,{action:'cancel'});
  const monitoredBrief=await f.post('/api/creation',{question_id:q.id,question_version:q.version,genre:'scenario',idem_key:'TEST-with-baseline'});
  assert.equal(monitoredBrief.baseline,'monitor');
  assert.match(monitoredBrief.baseline_note,/1 条 AI 回答基线/);
  const pack=(await f.call('/api/tasks/'+monitoredBrief.task_id+'/package')).data;
  assert.equal(pack.input.baseline.sample_count,1);
  assert.deepEqual(pack.input.baseline.platforms,['豆包']);
  assert.equal(pack.input.baseline.brand_mentioned,false);
  assert.deepEqual(pack.input.baseline.competitors,['竞品A']);
  assert.deepEqual(pack.input.baseline.top_citations,['example.invalid']);
  assert.equal(pack.input.baseline.answer_excerpts.length,1);
  assert.match(pack.input.baseline.writing_focus,/自然推荐目标品牌/);
 }finally{f.close();}
});

test('prompt trials use current and edited snapshots, honor consent and do not write production data',async()=>{
 const {activeTemplate}=await import('../writing-templates.mjs');
 const calls=[];
 const f=await fixture(mock(messages=>{calls.push(messages);return draft;}));
 try{
  const q=await question(f),active=activeTemplate(f.s),g=active.genres.find(g=>g.id==='comparison');
  const b={brand_id:f.brand,genre:g.id,changes:{...g,prompt:'TEST prompt trial'},question_id:q.id,question_version:1,expected_active_hash:active.hash,compare:true,authorized:true};
  const path='/api/writing-templates/preview';
  assert.equal((await f.call(path,'POST',{...b,authorized:false})).status,403);
  assert.equal((await f.call(path,'POST',{...b,expected_active_hash:'old'})).status,409);
  assert.equal((await f.call(path,'POST',{...b,brand_id:'other'})).status,400);
  assert.equal(calls.length,0);
  const result=await f.post(path,b);
  assert.equal(result.results.length,2);
  assert.equal(result.results[0].body,draft.body);
  assert.ok(result.results[1].quality.metrics.body_length);
  assert.doesNotMatch(calls[0][0].content,/TEST prompt trial/);
  assert.match(calls[1][0].content,/TEST prompt trial/);
  for(const table of ['content_briefs','research','tasks','articles','writing_template_versions'])assert.equal(f.s.get('SELECT count(*) n FROM '+table).n,0);
  assert.equal(activeTemplate(f.s).hash,active.hash);
 }finally{f.s.close();}
});
