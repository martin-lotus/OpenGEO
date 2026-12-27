import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import * as C from '../core.mjs';
import {skillCatalog,pinSkills,skillText,archivedSkillText,verifySkills,skillRoutes,intentSkillClient} from '../geo-skills.mjs';
import {builtinTemplate,pinTemplate,writingMessages} from '../writing-templates.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
import {createApp} from '../app.mjs';
const base='http://127.0.0.1:8787',password='TEST-password-123';
function fixture(){const dir=mkdtempSync(join(tmpdir(),'geo-skills-')),dbPath=join(dir,'test.sqlite'),s=C.openStore(dbPath),u=C.provisionUser(s,{username:'TEST-admin',password}),brand=C.saveBrand(s,u,{name:'TEST独立品牌'}).id,bridge=createWorkBuddy(s,{dbPath,directory:join(dir,'queue')});return {dir,s,u,brand,bridge,close(){s.close();rmSync(dir,{recursive:true,force:true});}};}
const brief=(f,id='yao-geo-article-friendly',extra={})=>({brand_id:f.brand,skill_id:id,brief:'TEST 按可用资料交付，不假设新事实',original:'TEST 原文：先明确采购需求，再核对证据。',...extra});
test('all 206 vendored files match recorded bytes; seven full skills and references remain complete',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../geo-skills/manifest.json',import.meta.url),'utf8'));assert.equal(skillCatalog().length,7);assert.equal(Object.keys(manifest.files).length,206);
 for(const [path,digest] of Object.entries(manifest.files))assert.equal(C.hash(readFileSync(new URL('../geo-skills/upstream/'+path,import.meta.url))),digest,path);
 for(const id of manifest.skills){const pack=pinSkills([id]),text=archivedSkillText(pack);for(const path of Object.keys(pack.files).filter(p=>p.endsWith('/SKILL.md')||p.includes('/references/')&&p.endsWith('.md')))assert.ok(text.includes(readFileSync(new URL('../geo-skills/upstream/'+path,import.meta.url),'utf8')),path);}
 const corrupt=pinSkills([manifest.skills[0]]);corrupt.files.LICENSE='tampered';assert.throws(()=>verifySkills(corrupt),/改版/);
});
test('new drafts carry complete title and genre methods while legacy snapshots remain executable',()=>{
 for(const [genre,id] of [['explainer','yao-geo-explainer-builder'],['comparison','yao-geo-comparison-builder'],['faq','yao-geo-title-optimizer']]){
  const t=pinTemplate(builtinTemplate(),genre,[]),messages=writingMessages({writing_template:t});assert.ok(t.geo_skills.ids.includes(id));assert.match(messages[0].content,/工作台内容方法/);assert.match(messages[0].content,/fact_ids只能/);assert.match(messages[0].content,/标题写作逻辑/);
  const {geo_skills,hash,...old}=t;const legacy={...old,hash:C.hash(C.enc(old))};assert.doesNotMatch(writingMessages({writing_template:legacy})[0].content,/工作台内容方法/);
 }
});
test('AI intent retains exact output contract after full method without an extra model call',async()=>{
 let calls=0;const c=intentSkillClient({generate:async(m,o)=>{calls++;assert.match(m[0].content,/root_question_id/);assert.ok(m[0].content.endsWith('TEST仅返回当前结构'));assert.equal(o.validate,'TEST');return {content:'TEST'};}});
 await c.generate([{role:'system',content:'TEST仅返回当前结构'},{role:'user',content:'TEST数据'}],{validate:'TEST'});assert.equal(calls,1);
});
test('seven standalone flows dispatch full pinned assets, collect proposals, and never auto-insert facts/questions/articles',()=>{
 const f=fixture();try{
  for(const skill of skillCatalog()){
   const task=skillRoutes(f.s,f.u,'/api/geo-skills/tasks','POST',brief(f,skill.id)),job=f.bridge.dispatch(f.u,task.id,{authorized:true}),e=f.bridge.claim(job.id);
   assert.match(readFileSync(e.local_files.instructions.path,'utf8'),/工作台内容方法/);assert.ok(e.local_files.skills.some(x=>x.source==='methods/'+skill.id+'.md'));for(const file of e.local_files.skills)assert.equal(C.hash(readFileSync(file.path)),file.hash);
   const outdir=join(f.dir,'queue','assets',job.id,'output');mkdirSync(outdir);const file=join(outdir,'report.md');writeFileSync(file,'# TEST完整报告');
   f.bridge.complete(job.id,{status:'succeeded',output:{title:'TEST成果',body:'# TEST完整成果\nTEST待核验建议',artifacts:[{path:file,format:'md'}],missing:'TEST尚未真实采样'}});assert.deepEqual(f.bridge.collect(),{imported:1,rejected:0});assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',task.id).state,'review_required');
   const output=JSON.parse(f.s.get('SELECT output_json FROM attempts WHERE task_id=?',task.id).output_json);assert.equal(output.artifacts[0].hash,C.hash(readFileSync(file)));
  }
  for(const table of ['facts','questions','articles'])assert.equal(f.s.get('SELECT COUNT(*) n FROM '+table).n,0);assert.deepEqual(f.s.all('PRAGMA foreign_key_check'),[]);
 }finally{f.close();}
});
test('reject absent originals, unsupported skills, changed idempotent inputs, reviewer writes and tampered assets',()=>{
 const f=fixture();try{
  const create=b=>skillRoutes(f.s,f.u,'/api/geo-skills/tasks','POST',b);assert.throws(()=>create(brief(f,undefined,{original:''})),/必须提供原文/);assert.throws(()=>create(brief(f,'unknown')),/技能不存在/);
  const b=brief(f,undefined,{idem_key:'TEST-once'}),t=create(b);assert.equal(create(b).duplicate,true);assert.throws(()=>create({...b,brief:'changed'}),/幂等键/);
  const reviewer=C.provisionUser(f.s,{username:'TEST-reviewer',password,role:'reviewer'});assert.throws(()=>skillRoutes(f.s,reviewer,'/api/geo-skills/tasks','POST',b),/权限/);
  const job=f.bridge.dispatch(f.u,t.id,{authorized:true}),env=JSON.parse(readFileSync(join(f.dir,'queue','inbox',job.id+'.json'),'utf8'));writeFileSync(env.local_files.skills[0].path,'tampered');assert.throws(()=>f.bridge.claim(job.id),/校验失败/);assert.equal(f.s.get('SELECT state FROM tasks WHERE id=?',t.id).state,'queued');
 }finally{f.close();}
});
test('fake attachments and late canceled results do not become reviewable proposals',()=>{
 const f=fixture();try{for(const canceled of [false,true]){const t=skillRoutes(f.s,f.u,'/api/geo-skills/tasks','POST',brief(f)),j=f.bridge.dispatch(f.u,t.id,{authorized:true});f.bridge.claim(j.id);if(canceled)f.s.run("UPDATE tasks SET state='canceled' WHERE id=?",t.id);f.bridge.complete(j.id,{status:'succeeded',output:{title:'TEST',body:'TEST',artifacts:[{path:'/tmp/absent-report.pdf',format:'pdf'}],missing:''}});assert.deepEqual(f.bridge.collect(),{imported:0,rejected:1});assert.equal(f.s.get('SELECT COUNT(*) n FROM attempts WHERE task_id=?',t.id).n,0);}}finally{f.close();}
});
test('legacy APIs remain authenticated while the standalone skill center is absent from the product',async()=>{
 const f=fixture();try{const app=createApp(f.s,{workbuddy:f.bridge});assert.equal((await app(new Request(base+'/api/geo-skills'))).status,401);const script=await (await app(new Request(base+'/app.js'))).text();assert.doesNotMatch(script,/GEO 专项技能|查看技能与创建任务|handlers\['geo-skills'\]/);assert.match(script,/优化正文/);assert.match(script,/整理资料/);assert.match(script,/研究客户问题/);}finally{f.close();}
});
