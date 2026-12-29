import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as C from '../core.mjs';
import * as I from '../intent.mjs';
import {SLOT_VERSION,RULES,enumerate} from '../intent-rules.mjs';
import {questionRoutes,questionPage} from '../questions.mjs';
import {createApp} from '../app.mjs';
import {copyDatabase} from '../maintenance.mjs';
const groups={region:[],role:['机构负责人','采购负责人'],category:['销售助手','培训工具'],scenario:[],need:[],angle:['如何选择','有哪些适合的','采购前应该关注什么']};
function setup(path){const s=C.openStore(path),u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'}),brand_id=C.saveBrand(s,u,{name:'TEST公司',competitors:['竞品甲']}).id;return {s,u,brand_id,close:()=>s.close()};}
const body=(f,extra={})=>({brand_id:f.brand_id,mode:'template',groups,profile:{role:'机构负责人',need:'采购'},selected_rules:['C+F'],count:80,slot_schema_version:SLOT_VERSION,...extra});
const load=(f,r)=>I.getIntentRun(f.s,r.id);
const importBody=r=>({candidate_ids:r.candidates.filter(c=>c.revision===r.revision&&['available','near_duplicate'].includes(c.state)).map(c=>c.id),preview_revision:r.revision,preview_token:r.preview_token});
function route(f,path,method='GET',b={}){return questionRoutes(f.s,f.u,new URL('http://localhost'+path).pathname,method,b,new URL('http://localhost'+path));}

test('R01 exact per-rule products, natural word order and only participating slots; preview never calls model',async()=>{
 const f=setup();try{let calls=0;const client={status:()=>({enabled:true}),generate:()=>{calls++;throw Error('unexpected')}};
 const p=I.previewIntent(f.s,f.u,body(f));assert.equal(p.raw_combinations,6);assert.equal(p.model_called,false);
 const r=await I.generateIntent(f.s,f.u,body(f,{selected_rules:['C+F','B+C+F']}),client);assert.equal(calls,0);assert.equal(r.counts.raw_combinations,18);assert.equal(r.counts.examined,18);assert.equal(r.counts.unexamined,0);assert.equal(r.counts.unique_total,18);
 assert.equal(r.candidates.length,18);assert.ok(r.candidates.some(c=>c.text==='如何选择 销售助手？'));assert.ok(r.candidates.some(c=>c.text==='机构负责人如何选择 销售助手？'));
 for(const c of r.candidates)for(const p of c.provenance){assert.deepEqual(Object.keys(p.slot_terms_snapshot).sort(),RULES.find(r=>r.id===p.rule_id).slots.slice().sort());assert.equal(p.slot_schema_version,SLOT_VERSION);}
 }finally{f.close()}
});
test('R02 normalization merges cross-rule provenance; balanced bounded enumeration reports unknown full unique count',()=>{
 const g={...groups,region:['中国'],role:['在中国，'],category:['销售工具'],angle:['如何选择']};
 const e=enumerate(g,[RULES[1],RULES[2]],80);assert.equal(e.counts.raw_combinations,2);assert.equal(e.rows.length,1);assert.equal(e.rows[0].provenance.length,2);
 const big=Object.fromEntries(Object.keys(groups).map(k=>[k,Array.from({length:25},(_,i)=>k+i)]));big.angle=Array.from({length:25},(_,i)=>'如何选择'+i);
 const a=enumerate(big,RULES,80),b=enumerate(big,RULES,80);assert.deepEqual(a,b);assert.equal(a.rows.length,80);assert.ok(a.counts.examined<=80+RULES.length);assert.ok(a.counts.unexamined>0);assert.equal(a.counts.unique_total,null);assert.equal(a.counts.truncated,true);
 assert.equal(new Set(a.rows.flatMap(c=>c.provenance.map(p=>p.rule_id))).size,RULES.length);assert.ok(new Set(a.rows.flatMap(c=>c.provenance.map(p=>p.slot_terms_snapshot.role).filter(Boolean))).size>=Math.floor(80/RULES.length));
 const full=enumerate(groups,RULES.slice(0,2),80);assert.equal(new Set(full.rows.map(c=>c.text)).size,18);
});
test('R03 missing slots and unknown schema/rules fail explicitly; immutable revisions, stale candidates and edits preserve originals',async()=>{
 const f=setup();try{assert.equal(I.previewIntent(f.s,f.u,body(f,{groups:{...groups,angle:[]}})).can_generate,false);
 await assert.rejects(I.generateIntent(f.s,f.u,body(f,{groups:{...groups,angle:[]}})),/缺少 F/);
 await assert.rejects(I.generateIntent(f.s,f.u,body(f,{selected_rules:['eval(script)']})),/未知组合/);
 await assert.rejects(I.generateIntent(f.s,f.u,body(f,{slot_schema_version:'other'})),/版本/);
 const r=await I.generateIntent(f.s,f.u,body(f));const c=r.candidates[0],original=c.text;
 let edited=I.editCandidate(f.s,f.u,c.id,{text:'采购团队如何比较销售管理系统？',edit_version:1});assert.equal(edited.candidates[0].original_text,original);assert.equal(edited.candidates[0].edit_version,2);assert.deepEqual(edited.candidates[0].provenance,c.provenance);
 assert.throws(()=>I.editCandidate(f.s,f.u,c.id,{text:'还要改？',edit_version:1}),/已变化/);
 const next=I.editGroups(f.s,f.u,r.id,{groups:{...groups,category:['客户管理工具']},selected_rules:['C+F'],expected_revision:1,regenerate:true,count:4});assert.equal(next.revision,2);assert.equal(next.revisions.length,2);assert.equal(next.revisions[0].groups.category[0],'销售助手');assert.equal(next.candidates[0].state,'stale');assert.deepEqual(next.candidates[0].provenance,c.provenance);
 assert.throws(()=>I.importCandidates(f.s,f.u,r.id,{...importBody(r),candidate_ids:[c.id]}),/预览已变化/);
 assert.throws(()=>I.editGroups(f.s,f.u,r.id,{groups,regenerate:true,expected_revision:1}),/修订已变化/);
 }finally{f.close()}
});
test('R04 near duplicates activate directly; edited preview conflicts; imported provenance follows question versions',async()=>{
 const f=setup();try{C.saveQuestion(f.s,f.u,{brand_id:f.brand_id,text:'机构采购如何选择适合咨询团队的销售管理系统甲？'});
 let r=await I.generateIntent(f.s,f.u,body(f,{groups:{...groups,category:['机构采购如何选择适合咨询团队的销售管理系统乙'],angle:['如何选择']},count:1}));
 // Use an edited candidate similar to the existing question to test direct activation.
 r=I.editCandidate(f.s,f.u,r.candidates[0].id,{text:'机构采购如何选择适合咨询团队的销售管理系统乙？'});assert.equal(r.candidates[0].state,'near_duplicate');

 const stale={...importBody(r)};r=I.editCandidate(f.s,f.u,r.candidates[0].id,{intent:'实施评估'});assert.throws(()=>I.importCandidates(f.s,f.u,r.id,stale),/预览已变化/);
 const result=I.importCandidates(f.s,f.u,r.id,importBody(r));assert.equal(result.imported.length,1);assert.deepEqual(result.active_question_ids,result.imported);assert.equal(f.s.get('SELECT status FROM questions WHERE id=?',result.imported[0]).status,'active');
 assert.equal(I.importCandidates(f.s,f.u,r.id,importBody(r)).imported.length,0);
 const q=C.currentQuestions(f.s).find(q=>q.id===result.imported[0]),v=C.saveQuestion(f.s,f.u,{...q,id:q.id,text:'机构采购如何评估销售管理系统的实施条件？'});assert.equal(v.version,2);
 const detail=route(f,'/api/questions/'+q.id+'/detail');assert.equal(detail.provenance.manually_modified,true);assert.equal(detail.provenance.revision,1);assert.equal(detail.versions.length,2);assert.equal(detail.intent_run_id,r.id);
 }finally{f.close()}
});
test('F02 brand filtering, exact dedup, 80/200/50 limits and idempotent import cannot bypass guards',async()=>{
 const f=setup();try{let r=await I.generateIntent(f.s,f.u,body(f,{groups:{...groups,category:['竞品甲'],angle:['如何选择']}}));assert.equal(r.candidates[0].state,'rejected');assert.equal(r.counts.rejected,1);
 await assert.rejects(I.generateIntent(f.s,f.u,body(f,{count:81})),/1–80/);
 const many={...groups,category:Array.from({length:25},(_,i)=>'采购工具'+i),angle:['如何选择','如何比较','有哪些适合的','采购前关注什么']};r=await I.generateIntent(f.s,f.u,body(f,{groups:many,count:80}));assert.equal(r.candidates.length,80);
 assert.throws(()=>I.importCandidates(f.s,f.u,r.id,{...importBody(r),candidate_ids:r.candidates.map(c=>c.id)}),/1–50/);
 I.editGroups(f.s,f.u,r.id,{groups:many,regenerate:true,count:80});I.editGroups(f.s,f.u,r.id,{groups:many,regenerate:true,count:40});assert.throws(()=>I.editGroups(f.s,f.u,r.id,{groups:many,regenerate:true,count:1}),/最多200/);assert.equal(load(f,r).candidates.length,200);
 const exact=await I.generateIntent(f.s,f.u,body(f,{groups:{...groups,category:['ＡＩ销售工具','AI 销售工具'],angle:['如何选择']}}));assert.equal(exact.candidates.length,1);assert.equal(exact.counts.exact_duplicates,1);assert.equal(exact.candidates[0].provenance.length,2);
 }finally{f.close()}
});
test('F02 historical data keeps unknown provenance; AI free candidates have no inferred rules',async()=>{
 const f=setup();try{const t=C.now();f.s.run('INSERT INTO intent_runs VALUES(?,?,?,?,?,?,?,?,?,?)','legacy',f.brand_id,'{}','template','',JSON.stringify(groups),JSON.stringify(groups),f.u.id,t,t);f.s.run('INSERT INTO intent_candidates VALUES(?,?,?,?,?,?,?,?,?,?,?)','legacy-c','legacy','如何选择历史工具？','','','','','template',null,t,t);
 assert.equal(I.getIntentRun(f.s,'legacy').slot_schema_version,'unknown');assert.equal(I.getIntentRun(f.s,'legacy').candidates[0].provenance_status,'unknown');
 let calls=0;const client={status:()=>({enabled:true}),generate:async()=>{calls++;return {model:'TEST-model',content:JSON.stringify({groups,candidates:[{text:'连锁机构如何选择采购管理软件？'}]})}}};await assert.rejects(I.generateIntent(f.s,f.u,body(f,{mode:'ai'}),client),/确认/);assert.equal(calls,0);
 const r=await I.generateIntent(f.s,f.u,body(f,{mode:'ai',authorized:true}),client);assert.equal(calls,1);assert.equal(r.model,'TEST-model');assert.equal(r.candidates[0].provenance_status,'ai_free');assert.deepEqual(r.candidates[0].provenance,[]);assert.deepEqual(r.selected_rules,[]);assert.equal(r.counts.raw_combinations,null);
 }finally{f.close()}
});
test('F02 question metadata, scoped server pagination beyond 500, export scope and validated dry-run import',()=>{
 const f=setup();try{const other=C.saveBrand(f.s,f.u,{name:'TEST其他品牌'}).id;
 f.s.tx(()=>{for(let i=0;i<525;i++)C.saveQuestion(f.s,f.u,{brand_id:f.brand_id,text:'采购工具'+i+'如何选择？',genre:i%2?'scenario':'faq',scenario:'咨询',locale:'zh-CN',region:'大陆',customer_level:'中游'});});C.saveQuestion(f.s,f.u,{brand_id:other,text:'其他品牌采购题？'});
 const params=new URLSearchParams({brand_id:f.brand_id,page:27,page_size:20});const p=questionPage(f.s,params);assert.equal(p.total,525);assert.equal(p.items.length,5);assert.ok(p.items.every(q=>q.brand_id===f.brand_id&&q.scenario==='咨询'&&q.customer_level==='中游'));
 const exported=route(f,'/api/questions/export?brand_id='+f.brand_id+'&genre=faq');assert.equal(exported.questions.length,263);assert.ok(exported.questions.every(q=>q.genre==='faq'&&!('kind' in q)));
 const count=f.s.get('SELECT COUNT(*) n FROM questions').n;const b={brand_id:f.brand_id,questions:[{text:'新的实施评估问题？',scenario:'部署'},{text:'采购工具0如何选择？'}]};const preview=route(f,'/api/questions/import','POST',b);assert.equal(preview.ready,1);assert.equal(preview.duplicates,1);assert.equal(f.s.get('SELECT COUNT(*) n FROM questions').n,count);
 const saved=route(f,'/api/questions/import','POST',{...b,dry_run:false,preview_token:preview.preview_token});assert.equal(saved.imported.length,1);
 const change={id:saved.imported[0],genre:'explainer',expected_version:1};
 route(f,'/api/questions/genre','POST',change);
 const updated=questionPage(f.s,new URLSearchParams({brand_id:f.brand_id,genre:'explainer'})).items[0];
 assert.equal(updated.status,'active');assert.equal(updated.scenario,'部署');assert.equal(updated.current_version,2);
 assert.throws(()=>route(f,'/api/questions/genre','POST',change),/版本已变化/);
 assert.throws(()=>route(f,'/api/questions/import','POST',{brand_id:f.brand_id,questions:[{text:'竞品甲如何购买？',kind:'natural'}]}),/点名品牌/);
 }finally{f.close()}
});
test('R04/R05 enabled questions flow to per-source sampling preview: 3×2×2, immutable versions and double confirmation is idempotent',()=>{
 const f=setup();try{const qs=Array.from({length:3},(_,i)=>C.saveQuestion(f.s,f.u,{brand_id:f.brand_id,text:'TEST采购工具'+i+'如何选择？',status:'active'}).id);
 const b={brand_id:f.brand_id,questions:qs,sources:[{platform:'TEST豆包',model:'unknown',session_mode:'new'},{platform:'TESTDeepSeek',model:'TEST-model',network_mode:'off',session_mode:'new'}],rounds:2};
 const p=route(f,'/api/questions/sampling-preview','POST',b);assert.equal(p.total,12);assert.equal(p.units.length,12);assert.equal(p.estimated_cost,null);assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,0);assert.equal(new Set(p.units.map(u=>u.model)).size,2);
 const result=route(f,'/api/questions/sampling-preview/'+p.id+'/confirm','POST');assert.equal(result.total,12);assert.equal(route(f,'/api/questions/sampling-preview/'+p.id+'/confirm','POST').duplicate,true);assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,12);
 const stale=route(f,'/api/questions/sampling-preview','POST',b);C.saveQuestion(f.s,f.u,{brand_id:f.brand_id,id:qs[0],text:'采购工具新版如何选择？',status:'active'});assert.throws(()=>route(f,'/api/questions/sampling-preview/'+stale.id+'/confirm','POST'),/版本/);
 C.questionStatus(f.s,f.u,qs[0],'disabled');assert.throws(()=>route(f,'/api/questions/sampling-preview','POST',b),/启用/);
 }finally{f.close()}
});
test('F02 HTTP permissions, cross-brand constraints and malformed input return explicit client errors',async()=>{
 const f=setup();try{C.provisionUser(f.s,{username:'TEST-review',password:'TEST-password-123',role:'reviewer'},f.u);const app=createApp(f.s),origin='http://127.0.0.1:8787';let cookie='';const call=async(path,method='GET',b)=>{const r=await app(new Request(origin+path,{method,headers:{origin,cookie},...(b?{body:JSON.stringify(b)}:{})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return r;};assert.equal((await call('/api/questions/page')).status,401);await call('/api/login','POST',{username:'TEST-review',password:'TEST-password-123'});
 assert.equal((await call('/api/questions/page')).status,200);assert.equal((await call('/api/intent/preview','POST',body(f))).status,403);assert.equal((await call('/api/questions/import','POST',{brand_id:f.brand_id,questions:[{text:'问题？'}]})).status,403);assert.equal((await call('/api/questions/page?page=-1')).status,400);
 }finally{f.close()}
});
test('R14 additive migration and backup/restore preserve old question IDs, revisions, provenance and zero fabricated answers',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-f02-')),path=join(dir,'source.sqlite'),f=setup(path);let restored;try{const r=await I.generateIntent(f.s,f.u,body(f,{count:2}));I.importCandidates(f.s,f.u,r.id,{...importBody(r),activate:true});await copyDatabase(path,join(dir,'backup.sqlite'));await copyDatabase(join(dir,'backup.sqlite'),join(dir,'restored.sqlite'),{clearSessions:true});restored=C.openStore(join(dir,'restored.sqlite'));assert.equal(restored.get('PRAGMA integrity_check').integrity_check,'ok');assert.equal(C.currentQuestions(restored).length,2);assert.equal(I.getIntentRun(restored,r.id).revision,1);assert.equal(restored.get('SELECT COUNT(*) n FROM answers').n,0);assert.ok(C.currentQuestions(restored).every(q=>JSON.parse(q.provenance_json).combinations.length===1));
 }finally{restored?.close();f.close();rmSync(dir,{recursive:true,force:true})}
});

test('F02 actual pre-F02 database migrates twice without inferred provenance or rewriting original versions',async()=>{
 const {DatabaseSync}=await import('node:sqlite'),{readFileSync}=await import('node:fs');const dir=mkdtempSync(join(tmpdir(),'geo-f02-migrate-')),path=join(dir,'legacy.sqlite');let s;
 try{const db=new DatabaseSync(path);db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8').split('-- F02 additive migration')[0]);const t=C.now();db.prepare('INSERT INTO brands VALUES(?,?,?,?,?,?,?,?)').run('old-brand','TEST历史品牌',null,'','[]','','[]',t);db.prepare('INSERT INTO questions VALUES(?,?,?,?,?)').run('old-question','old-brand',1,t,'candidate');db.prepare('INSERT INTO question_versions VALUES(?,?,?,?,?,?,?,?,?,?)').run('old-question',1,'如何核实培训工具？','natural','','','历史','high','历史候选',t);db.close();
 for(let i=0;i<2;i++){s=C.openStore(path);const q=C.currentQuestions(s)[0];assert.equal(q.id,'old-question');assert.equal(q.current_version,1);assert.equal(q.text,'如何核实培训工具？');assert.equal(q.provenance_json,null);assert.equal(s.get('SELECT COUNT(*) n FROM question_details').n,0);assert.equal(s.get('PRAGMA foreign_key_check'),undefined);s.close();s=null;}
 }finally{s?.close();rmSync(dir,{recursive:true,force:true})}
});
test('F02 HTTP candidate pages carry full totals, and null or array bodies fail as 400',async()=>{
 const f=setup();try{const r=await I.generateIntent(f.s,f.u,body(f,{groups:{...groups,role:Array.from({length:10},(_,i)=>'岗位'+i)},selected_rules:['C+F','B+C+F'],count:40}));const app=createApp(f.s),origin='http://127.0.0.1:8787';const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-admin',password:'TEST-password-123'})})),cookie=login.headers.get('set-cookie').split(';')[0];const page=await (await app(new Request(origin+'/api/intent/runs/'+r.id+'?page=2&page_size=20',{headers:{cookie}}))).json();assert.equal(page.candidates_total,40);assert.equal(page.candidates.length,20);assert.equal(page.counts.raw_combinations,66);assert.equal(page.preview_token,r.preview_token);
 for(const body of ['null','[]'])assert.equal((await app(new Request(origin+'/api/intent/preview',{method:'POST',headers:{origin,cookie},body}))).status,400);
 }finally{f.close()}
});

test('question grouping uses writing genres independently of monitoring kind',()=>{
 const f=setup();
 try{
  const {id}=C.saveQuestion(f.s,f.u,{brand_id:f.brand_id,text:'怎么做团队复盘？',kind:'natural'});
  route(f,'/api/questions/genre','POST',{id,expected_version:1,genre:'scenario'});
  const page=questionPage(f.s,new URLSearchParams('genre=scenario'));
  assert.equal(page.total,1);
  assert.equal(C.currentQuestions(f.s)[0].kind,'natural');
  assert.equal(page.items[0].genre,'scenario');
  assert.equal(questionPage(f.s,new URLSearchParams('genre=faq')).total,0);
 }finally{f.close()}
});

test('monitoring kind survives question export and import independently of writing genre',()=>{
 const f=setup();
 try{
  C.saveQuestion(f.s,f.u,{brand_id:f.brand_id,text:'实施有哪些注意事项？',kind:'information',genre:'faq'});
  const {questions}=route(f,'/api/questions/export');
  assert.equal(questions[0].monitoring_kind,'information');
  const brand_id=C.saveBrand(f.s,f.u,{name:'另一家机构'}).id;
  const plan=route(f,'/api/questions/import','POST',{brand_id,questions});
  route(f,'/api/questions/import','POST',{brand_id,questions,dry_run:false,preview_token:plan.preview_token});
  const [q]=questionPage(f.s,new URLSearchParams({brand_id})).items;
  assert.equal(q.monitoring_kind,'information');
  assert.equal(q.genre,'faq');
 }finally{f.close();}
});
