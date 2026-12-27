import {appScript} from '../assets.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import * as C from '../core.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
import {weeklyTime,chooseWeeklyGenre} from '../weekly-writing.mjs';
import {activeTemplate} from '../writing-templates.mjs';
import {contentRoutes} from '../content.mjs';
import {createApp} from '../app.mjs';
import vm from 'node:vm';

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'geo-weekly-')),dbPath=join(dir,'test.sqlite'),directory=join(dir,'queue'),s=C.openStore(dbPath),u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST品牌'}).id;
 let current=Date.parse('2026-12-07T01:59:00Z'),calls=0;
 const bridge=createWorkBuddy(s,{dbPath,directory,clock:()=>current,client:{status:()=>{calls++;throw Error('no model permitted')},generate:()=>{calls++;throw Error('no model permitted')}}});
 const question=(text,kind='natural',status='active',brand_id=brand,genre)=>C.saveQuestion(s,u,{brand_id,text,kind,status,genre});
 return {dir,directory,dbPath,s,u,brand,bridge,question,calls:()=>calls,time:t=>current=Date.parse(t),close:()=>{s.close();rmSync(dir,{recursive:true,force:true});}};
}
test('Monday 10:00 Taipei writes one task for each active question across brands, same week is idempotent and next week regenerates',()=>{
 const f=fixture();try{
  const other=C.saveBrand(f.s,f.u,{name:'TEST另一品牌'}).id,a=f.question('如何选培训工具？'),b=f.question('什么是咨询复盘？','natural','active',f.brand,'explainer'),c=f.question('TEST另一品牌有哪些功能？','brand','active',other,'product');
  f.question('候选问题是什么？','information','candidate');f.question('停用问题是什么？','information','disabled');const removed=f.question('已删除问题是什么？','information');f.s.run('INSERT INTO question_deletions VALUES(?,?,?)',removed.id,C.now(),f.u.id);
  assert.equal(f.bridge.status().weekly.config.time,'10:00');assert.equal(f.bridge.tick(),null);assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,0);
  f.time('2026-12-07T02:00:00Z');const batch=f.bridge.tick();assert.equal(batch.total,3);assert.equal(batch.dispatched,3);assert.equal(batch.failed,0);assert.equal(f.calls(),0);assert.equal(readdirSync(join(f.directory,'inbox')).length,3);
  const units=f.s.all('SELECT * FROM weekly_writing_units');assert.deepEqual(new Set(units.map(x=>x.question_id)),new Set([a.id,b.id,c.id]));
  const inputs=f.s.all('SELECT input_json FROM tasks').map(x=>C.dec(x.input_json));assert.deepEqual(new Set(inputs.map(x=>x.genre)),new Set(['comparison','explainer','product']));assert.ok(inputs.every(x=>x.workbuddy_workflow==='review_then_publish'));assert.ok(inputs.every(x=>x.publish_targets.length===0));
  assert.equal(f.bridge.tick(),null);C.saveQuestion(f.s,f.u,{id:a.id,brand_id:f.brand,text:'选型时先看什么？',status:'active'});f.question('方案如何比较？');assert.equal(f.bridge.tick(),null);assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,3);
  f.time('2026-12-14T02:00:00Z');const next=f.bridge.tick();assert.equal(next.total,4);assert.equal(next.dispatched,2);assert.equal(next.skipped,2);f.bridge.collect();assert.equal(readdirSync(join(f.directory,'inbox')).length,4);assert.equal(f.s.get("SELECT COUNT(*) n FROM weekly_writing_units WHERE state='expired'").n,0);assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,5);assert.equal(f.s.get('SELECT COUNT(*) n FROM weekly_writing_batches').n,2);assert.deepEqual(f.s.all('PRAGMA foreign_key_check'),[]);
 }finally{f.close();}
});
test('time zones, Monday boundary, inactive plans and deleted genre fallback are deterministic',()=>{
 assert.deepEqual(weeklyTime(Date.parse('2026-12-06T16:00:00Z'),'Asia/Taipei'),{date:'2026-12-07',weekday:'Mon',time:'00:00'});
 const f=fixture();try{const template=activeTemplate(f.s);assert.equal(chooseWeeklyGenre(template,{kind:'comparison'}),'comparison');assert.equal(chooseWeeklyGenre({...template,genres:template.genres.filter(g=>g.id!=='product')},{kind:'brand'}),'comparison');
  f.question('如何选工具？');f.time('2026-12-06T02:00:00Z');assert.equal(f.bridge.tick(),null);f.time('2026-12-08T02:00:00Z');assert.equal(f.bridge.tick(),null);
  f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',{enabled:false,time:'10:00',timezone:'Asia/Taipei',account_ids:[]});f.time('2026-12-07T02:00:00Z');assert.equal(f.bridge.tick(),null);
 }finally{f.close();}
});
test('all weekdays use local time, persist across restarts and deduplicate after schedule changes',()=>{
 for(const [weekday,date] of [['Mon','07'],['Tue','08'],['Wed','09'],['Thu','10'],['Fri','11'],['Sat','12'],['Sun','13']]){
  const f=fixture();try{
   f.question('如何选工具？');
   const settings={enabled:true,weekday,time:'10:00',timezone:'Asia/Taipei',account_ids:[]};
   f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',settings);
   const reopened=createWorkBuddy(f.s,{dbPath:f.dbPath,directory:f.directory});assert.equal(reopened.status().weekly.config.weekday,weekday);
   f.time('2026-12-'+date+'T01:59:00Z');assert.equal(f.bridge.tick(),null);
   f.time('2026-12-'+date+'T02:00:00Z');const batch=f.bridge.tick();assert.equal(batch.total,1);assert.equal(batch.week_date,'2026-12-07');assert.equal(f.bridge.tick(),null);
   f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',{...settings,weekday:'Sun'});f.time('2026-12-13T02:00:00Z');assert.equal(f.bridge.tick(),null);
   f.time('2026-12-20T02:00:00Z');assert.equal(f.bridge.tick().total,1);
  }finally{f.close();}
 }
});
test('legacy configurations retain Monday and omitted weekday preserves the current choice',()=>{
 const f=fixture();try{
  const legacy={enabled:true,time:'10:00',timezone:'Asia/Taipei',account_ids:[]};
  f.s.run('INSERT INTO weekly_writing_config VALUES(1,?,?,?)',C.enc(legacy),f.u.id,C.now());assert.equal(f.bridge.status().weekly.config.weekday,'Mon');
  f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',{...legacy,weekday:'Wed'});
  f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',legacy);assert.equal(f.bridge.status().weekly.config.weekday,'Wed');
  f.question('如何选工具？');f.time('2026-12-07T02:00:00Z');assert.equal(f.bridge.tick(),null);
  f.time('2026-12-08T16:00:00Z');assert.equal(f.bridge.tick(),null);f.time('2026-12-09T02:00:00Z');assert.equal(f.bridge.tick().total,1);
 }finally{f.close();}
});
test('several schedules skip the same pending question and edits preserve schedule identity',()=>{
 const f=fixture();
 try{
  const q=f.question('企业如何选择培训平台？');
  const route=(suffix,method,body)=>f.bridge.routes(f.u,'/api/workbuddy/weekly'+suffix,method,body);
  const input={name:'第二个排期',weekday:'Mon',time:'10:00',timezone:'Asia/Taipei',account_ids:[]};
  const {schedules}=route('/schedules','POST',input),id=schedules[1].id;
  assert.equal(schedules.length,2);
  f.time('2026-12-07T02:00:00Z');
  f.bridge.tick();
  const batches=f.s.all("SELECT schedule_id,id FROM weekly_writing_batches WHERE week_date='2026-12-07'");
  assert.deepEqual(new Set(batches.map(b=>b.schedule_id)),new Set(['default',id]));
  const units=f.s.all('SELECT batch_id,question_id,task_id,job_id,state FROM weekly_writing_units');
  assert.equal(units.length,2);
  assert.ok(units.every(unit=>unit.question_id===q.id));
  assert.equal(units.filter(unit=>unit.state==='dispatched'&&unit.task_id&&unit.job_id).length,1);
  assert.equal(units.filter(unit=>unit.state==='skipped'&&!unit.task_id&&!unit.job_id).length,1);
  assert.equal(f.bridge.tick(),null);

  const path='/schedules/'+id;
  route(path+'/enabled','POST',{enabled:false});
  route(path,'PATCH',{...input,name:'改到周三',weekday:'Wed'});
  assert.deepEqual(f.bridge.status().weekly.schedules[1].config,{...input,enabled:false,name:'改到周三',weekday:'Wed'});
  route(path+'/enabled','POST',{enabled:true});
  f.time('2026-12-09T02:00:00Z');
  assert.equal(f.bridge.tick(),null);
  f.time('2026-12-16T02:00:00Z');
  assert.equal(f.bridge.tick().schedule_id,id);
  const current=f.bridge.status().weekly.schedules;
  assert.equal(current[0].batches.length,1);
  assert.equal(current[1].batches.length,2);
  assert.equal(current[1].batches[1].id,batches.find(b=>b.schedule_id===id).id);
 }finally{f.close();}
});
test('opening a legacy database preserves the default batch and its units',()=>{
 const f=fixture();
 try{
  f.question('如何建立内部培训平台？');
  f.time('2026-12-07T02:00:00Z');
  const batch=f.bridge.tick();
  const legacy=new DatabaseSync(f.dbPath);
  try{
   legacy.exec(`PRAGMA foreign_keys=OFF;
    CREATE TABLE weekly_batches_old(id TEXT PRIMARY KEY,week_date TEXT UNIQUE NOT NULL,timezone TEXT NOT NULL,config_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),state TEXT NOT NULL,created_at TEXT NOT NULL);
    INSERT INTO weekly_batches_old SELECT id,week_date,timezone,config_json,created_by,state,created_at FROM weekly_writing_batches;
    DROP TABLE weekly_writing_batches;
    ALTER TABLE weekly_batches_old RENAME TO weekly_writing_batches;`);
  }finally{legacy.close();}
  const reopened=C.openStore(f.dbPath);
  try{
   assert.equal(C.row(reopened,'weekly_writing_batches',batch.id).schedule_id,'default');
   assert.ok(reopened.get('SELECT task_id FROM weekly_writing_units WHERE batch_id=?',batch.id).task_id);
   assert.deepEqual(reopened.all('PRAGMA foreign_key_check'),[]);
   const bridge=createWorkBuddy(reopened,{dbPath:f.dbPath,directory:f.directory,clock:()=>Date.parse('2026-12-07T02:00:00Z')});
   assert.equal(bridge.tick(),null);
   assert.equal(bridge.status().weekly.schedules[0].batches[0].id,batch.id);
   const added=bridge.routes(f.u,'/api/workbuddy/weekly/schedules','POST',{weekday:'Mon',time:'10:00',timezone:'Asia/Taipei',account_ids:[]});
   assert.equal(bridge.tick().schedule_id,added.schedules[1].id);
  }finally{reopened.close();}
 }finally{f.close();}
});
test('deleting weekly schedules stops future dispatch, preserves existing jobs, and survives reopening the database',()=>{
 const f=fixture();
 try{
  f.question('怎样做采购核验？');
  const path='/api/workbuddy/weekly/schedules';
  const input={name:'周期写稿',weekday:'Wed',time:'10:00',timezone:'Asia/Taipei',account_ids:[]};
  const other=f.bridge.routes(f.u,path,'POST',input).schedules[1].id;
  f.time('2026-12-07T02:00:00Z');
  const batch=f.bridge.tick();
  const job=f.bridge.status().jobs[0];
  const afterDefault=f.bridge.routes(f.u,path+'/default','DELETE',{});
  assert.deepEqual(afterDefault.schedules.map(plan=>plan.id),[other]);
  assert.equal(afterDefault.config,null);
  assert.equal(afterDefault.batches[0].id,batch.id);
  assert.deepEqual(f.bridge.routes(f.u,path+'/'+other,'DELETE',{}).schedules,[]);
  assert.throws(()=>f.bridge.routes(f.u,path+'/'+other,'PATCH',input),{status:404});
  assert.throws(()=>f.bridge.routes(f.u,'/api/workbuddy/weekly/enabled','POST',{enabled:true}),{status:404});
  assert.throws(()=>f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',{...input,enabled:true}),{status:404});

  const reopened=C.openStore(f.dbPath);
  try{
   let at=Date.parse('2026-12-14T02:00:00Z');
   const bridge=createWorkBuddy(reopened,{dbPath:f.dbPath,directory:f.directory,clock:()=>at});
   assert.deepEqual(bridge.status().weekly.schedules,[]);
   assert.equal(bridge.tick(),null);
   at=Date.parse('2026-12-16T02:00:00Z');
   assert.equal(bridge.tick(),null);
   assert.equal(reopened.get('SELECT COUNT(*) n FROM weekly_writing_batches').n,1);
   assert.deepEqual(reopened.all("SELECT entity_id FROM audit WHERE action='delete' AND entity='weekly_writing' ORDER BY id").map(row=>row.entity_id),['default',other]);
   assert.equal(bridge.status().jobs[0].state,'ready');
   assert.equal(bridge.claim(job.id).task_id,job.task_id);
   const created=bridge.routes(f.u,path,'POST',input).schedules;
   assert.equal(created.length,1);
   assert.notEqual(created[0].id,other);
   assert.equal(bridge.tick().schedule_id,created[0].id);
  }finally{reopened.close();}
 }finally{f.close();}
});
test('weekly task pins allowed publishing targets and hands off without GEO approval or review callback, never times out waiting for human review',()=>{
 const f=fixture();try{f.question('怎样做采购核验？');const channel=contentRoutes(f.s,f.u,'/api/channels','POST',{name:'TEST网站',editor_url:'https://example.invalid/editor',status:'available'}),account=contentRoutes(f.s,f.u,'/api/accounts','POST',{channel_id:channel.id,alias:'TEST账户',status:'available'});
  f.bridge.routes(f.u,'/api/workbuddy/weekly','POST',{enabled:true,time:'10:00',timezone:'Asia/Taipei',account_ids:[account.id]});f.time('2026-12-07T02:00:00Z');f.bridge.tick();const j=f.bridge.status().jobs[0],claimed=f.bridge.claim(j.id),data=JSON.parse(readFileSync(claimed.local_files.data.path,'utf8')),prompt=readFileSync(claimed.local_files.instructions.path,'utf8');
  assert.equal(claimed.workflow,'review_then_publish');assert.equal(data.publish_targets[0].account_id,account.id);assert.equal(data.publish_targets[0].editor_url,'https://example.invalid/editor');assert.match(prompt,/等待人的明确审核/);assert.match(prompt,/无需回 GEO 审批/);assert.match(prompt,/模板中的只输出 JSON/);assert.equal(f.s.get('SELECT COUNT(*) n FROM approvals').n,0);assert.equal(f.s.get('SELECT COUNT(*) n FROM publications').n,0);assert.equal(C.row(f.s,'tasks',j.task_id).state,'handed_off');assert.equal(f.bridge.status().jobs[0].state,'handed_off');
  assert.match(prompt,/提交人工审核前.*3 个.*标签.*tags\.txt/);assert.match(prompt,/实际生成 2 张大字爆款风格.*3:4（竖版）和 4:3（横版）/);assert.match(prompt,/cover-3x4 和 cover-4x3/);assert.match(prompt,/人工审核通过后.*优先选用这 3 个标签/);
  assert.ok(claimed.constraints.includes(prompt.slice(prompt.indexOf('【文章标签与封面】'))));
  f.time('2027-01-01T00:00:00Z');f.bridge.collect();assert.equal(f.bridge.status().jobs[0].state,'handed_off');assert.equal(existsSync(join(f.directory,'inbox',j.id+'.json')),false);assert.throws(()=>f.bridge.claim(j.id),/已被领取/);
  const reopened=createWorkBuddy(f.s,{dbPath:f.dbPath,directory:f.directory});assert.equal(reopened.status().weekly.config.account_ids[0],account.id);assert.equal(reopened.status().jobs[0].state,'handed_off');
 }finally{f.close();}
});
test('local template snapshots are immutable and copied without model rewriting',()=>{
 const f=fixture();try{f.question('怎样选服务？');f.time('2026-12-07T02:00:00Z');f.bridge.tick();const j=f.bridge.status().jobs[0],e=JSON.parse(readFileSync(join(f.directory,'inbox',j.id+'.json'),'utf8')),input=C.dec(C.row(f.s,'tasks',j.task_id).input_json);
  assert.match(readFileSync(e.local_files.instructions.path,'utf8'),/【Role -/);assert.equal(e.local_files.instructions.hash,C.hash(readFileSync(e.local_files.instructions.path,'utf8')));assert.ok(!readFileSync(e.local_files.data.path,'utf8').includes(input.writing_template.genre.prompt));assert.equal(f.calls(),0);
  writeFileSync(e.local_files.data.path,'{"question":"tampered"}');assert.throws(()=>f.bridge.claim(j.id),/校验失败/);assert.equal(f.bridge.status().jobs[0].state,'ready');
 }finally{f.close();}
});
test('previously queued weekly tasks receive publishing asset instructions without rewriting their pinned prompt',()=>{
 const f=fixture();try{
  f.question('怎样选服务？');f.time('2026-12-07T02:00:00Z');f.bridge.tick();const j=f.bridge.status().jobs[0],e=C.dec(C.row(f.s,'workbuddy_jobs',j.id).envelope_json);
  const marker='【文章标签与封面】',prompt=readFileSync(e.local_files.instructions.path,'utf8').split(marker)[0].trimEnd(),path=join(f.directory,'assets',j.id,'legacy-instructions.md');
  writeFileSync(path,prompt);e.local_files.instructions={path,hash:C.hash(prompt)};e.constraints=e.constraints.split(marker)[0].trimEnd();
  f.s.run('UPDATE workbuddy_jobs SET envelope_json=? WHERE id=?',C.enc(e),j.id);
  const claimed=f.bridge.claim(j.id);assert.equal(readFileSync(claimed.local_files.instructions.path,'utf8'),prompt);assert.match(claimed.constraints,/【文章标签与封面】.*3 个.*3:4（竖版）和 4:3（横版）/);
 }finally{f.close();}
});
test('weekly totals include more than 500 active questions without pagination truncation',()=>{
 const f=fixture();try{f.s.tx(()=>{for(let i=0;i<503;i++)f.question('第'+i+'个团队如何选择工具？');});f.time('2026-12-07T02:00:00Z');const batch=f.bridge.tick();assert.equal(batch.total,503);assert.equal(batch.dispatched,503);assert.equal(f.s.get('SELECT COUNT(*) n FROM workbuddy_jobs').n,503);assert.equal(f.calls(),0);
 }finally{f.close();}
});
test('one oversized question input fails independently while other brands continue; invalid targets block claim',()=>{
 const f=fixture();try{
  f.question('如何选工具？');const other=C.saveBrand(f.s,f.u,{name:'TEST其他品牌'}).id;f.question('如何做方案核验？','natural','active',other);
  for(let i=0;i<15;i++){const fact=C.saveFact(f.s,f.u,{brand_id:f.brand,statement:'TEST'+i+'资料'.repeat(3900),excerpt:'TEST真实来源'});C.reviewFact(f.s,f.u,fact.id,{version:1,verification:'verified',public_allowed:true});}
  f.time('2026-12-07T02:00:00Z');const batch=f.bridge.tick();assert.equal(batch.total,2);assert.equal(batch.dispatched,1);assert.equal(batch.failed,1);assert.equal(batch.state,'partial_failure');assert.equal(f.s.get('SELECT COUNT(*) n FROM workbuddy_jobs').n,1);
 }finally{f.close();}
 const g=fixture();try{
  g.question('如何选软件？');const c=contentRoutes(g.s,g.u,'/api/channels','POST',{name:'TEST',status:'available'}),a=contentRoutes(g.s,g.u,'/api/accounts','POST',{channel_id:c.id,alias:'TEST',status:'available'});
  g.bridge.routes(g.u,'/api/workbuddy/weekly','POST',{enabled:true,time:'10:00',timezone:'Asia/Taipei',account_ids:[a.id]});g.time('2026-12-07T02:00:00Z');g.bridge.tick();g.s.run("UPDATE accounts SET status='paused' WHERE id=?",a.id);assert.throws(()=>g.bridge.claim(g.bridge.status().jobs[0].id),/不可用/);
 }finally{g.close();}
});
test('weekly configuration API is admin-only, validates time/zone/accounts and works without model keys',async()=>{
 const f=fixture();try{const app=createApp(f.s,{workbuddy:f.bridge}),origin='http://127.0.0.1:8787',call=async(path,body,cookie,method=body?'POST':'GET')=>app(new Request(origin+path,{method,headers:{origin,...cookie?{cookie}:{}},...body?{body:JSON.stringify(body)}:{}}));
  let r=await call('/api/login',{username:'TEST-admin',password:'TEST-password-123'}),cookie=r.headers.get('set-cookie').split(';')[0];
  const config={enabled:true,time:'10:00',timezone:'Asia/Taipei',account_ids:[]};assert.equal((await call('/api/workbuddy/weekly',config,cookie)).status,200);assert.equal((await call('/api/workbuddy/weekly',{...config,time:'25:00'},cookie)).status,400);assert.equal((await call('/api/workbuddy/weekly',{...config,timezone:'invalid-zone'},cookie)).status,400);assert.equal((await call('/api/workbuddy/weekly',{...config,account_ids:['missing']},cookie)).status,404);
  assert.equal((await call('/api/workbuddy/weekly/enabled',{enabled:false},cookie)).status,200);
  assert.equal((await call('/api/workbuddy/weekly',{...config,weekday:'Thu'},cookie,'PATCH')).status,200);
  assert.deepEqual(f.bridge.status().weekly.config,{...config,enabled:false,weekday:'Thu'});
  assert.equal((await call('/api/workbuddy/weekly/enabled',{enabled:true},cookie)).status,200);
  assert.deepEqual(f.bridge.status().weekly.config,{...config,weekday:'Thu'});
  for(const weekday of ['',null,0,'Monday','mon','Holiday'])assert.equal((await call('/api/workbuddy/weekly',{...config,weekday},cookie)).status,400);
  const adminCookie=cookie;
  const deletePath='/api/workbuddy/weekly/schedules/default';
  C.provisionUser(f.s,{username:'TEST-operator',password:'TEST-password-123',role:'operator'},f.u);r=await call('/api/login',{username:'TEST-operator',password:'TEST-password-123'});cookie=r.headers.get('set-cookie').split(';')[0];assert.equal((await call('/api/workbuddy/weekly',config,cookie)).status,403);assert.equal((await call('/api/workbuddy/weekly/enabled',{enabled:false},cookie)).status,403);assert.equal((await call('/api/workbuddy/weekly',undefined,cookie)).status,200);assert.equal(f.calls(),0);
  assert.equal((await call(deletePath,undefined,cookie,'DELETE')).status,403);
  r=await call(deletePath,undefined,adminCookie,'DELETE');
  assert.equal(r.status,200);
  assert.deepEqual((await r.json()).schedules,[]);
  assert.equal((await call(deletePath,undefined,adminCookie,'DELETE')).status,404);
 }finally{f.close();}
});
test('real UI offers local WorkBuddy writing with models disabled and saves and deletes weekly plans through their handlers',async()=>{
 const f=fixture();try{
  const q=f.question('如何选工具？'),origin='http://127.0.0.1:8787',app=createApp(f.s,{workbuddy:f.bridge});
  const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-admin',password:'TEST-password-123'})})),cookie=login.headers.get('set-cookie').split(';')[0];
  const fetch=(path,options={})=>app(new Request(origin+path,{...options,headers:{...options.headers,origin,cookie}}));
  const nodes=new Map(),el=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true;}});return nodes.get(key);};
  const context=vm.createContext({fetch,document:{querySelector:el,addEventListener(){}},location:{hash:''},setTimeout,clearTimeout,console,URL,URLSearchParams,Blob,crypto:{randomUUID:C.id}});
  vm.runInContext(appScript,context);await new Promise(resolve=>setImmediate(resolve));await vm.runInContext("route='tasks';render()",context);assert.match(el('#root').innerHTML,/每周自动写稿/);assert.match(el('#root').innerHTML,/10:00/);assert.match(el('#root').innerHTML,/编辑排期/);
  vm.runInContext("handlers['workbuddy-weekly-settings']()",context);assert.equal(vm.runInContext("fields.find(f=>f[0]==='weekday')[4].length",context),7);assert.match(el('#dialog-body').innerHTML,/执行星期/);assert.match(el('#dialog-body').innerHTML,/<select name="timezone"/);assert.equal(vm.runInContext("fields.find(f=>f[0]==='timezone')[3]",context),'Asia/Taipei');assert.ok(vm.runInContext("weeklyTimezoneOptions('Pacific/Chatham').some(([zone])=>zone==='Pacific/Chatham')",context));await vm.runInContext("formHandler({enabled:true,weekday:'Wed',time:'10:00',timezone:'Europe/London',account_ids:[]})",context);assert.equal(C.dec(f.s.get('SELECT config_json FROM weekly_writing_config').config_json).time,'10:00');assert.equal(f.bridge.status().weekly.config.weekday,'Wed');await vm.runInContext('render()',context);assert.match(el('#root').innerHTML,/每周三/);vm.runInContext("handlers['workbuddy-weekly-settings']()",context);assert.equal(vm.runInContext("fields.find(f=>f[0]==='weekday')[3]",context),'Wed');assert.equal(f.bridge.status().weekly.config.timezone,'Europe/London');assert.equal(vm.runInContext("fields.find(f=>f[0]==='timezone')[3]",context),'Europe/London');
  await vm.runInContext('createFromQuestion('+JSON.stringify(q.id)+')',context);assert.equal(vm.runInContext("fields.find(f=>f[0]==='execution')[3]",context),'workbuddy');assert.equal(vm.runInContext('data.intentStatus.enabled',context),false);
  vm.runInContext("handlers['workbuddy-weekly-delete']('default')",context);
  assert.equal(el('#dialog-title').textContent,'删除排期');
  assert.match(el('#dialog-body').innerHTML,/每周三 10:00.*已生成的任务会保留/);
  assert.equal(f.bridge.status().weekly.schedules.length,1);
  await vm.runInContext('formHandler({})',context);
  await vm.runInContext('render()',context);
  assert.match(el('#root').innerHTML,/新增排期.*暂无每周排期/);
  assert.doesNotMatch(el('#root').innerHTML,/workbuddy-weekly-delete/);
 }finally{f.close();}
});
