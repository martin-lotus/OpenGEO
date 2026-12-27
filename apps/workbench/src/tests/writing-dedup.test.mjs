import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as C from '../core.mjs';
import {prepareCreation} from '../creation.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'geo-writing-dedup-')),dbPath=join(dir,'test.sqlite'),directory=join(dir,'queue'),s=C.openStore(dbPath),u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});
 const brand=C.saveBrand(s,u,{name:'TEST品牌'}).id,q=C.saveQuestion(s,u,{brand_id:brand,text:'同一问题如何选工具？',status:'active'});
 let time=Date.parse('2026-12-07T02:00:00Z');
 const bridge=createWorkBuddy(s,{dbPath,directory,clock:()=>time});
 const brief=(extra={},dedupe=true)=>prepareCreation(s,u,{question_id:q.id,genre:'comparison',idem_key:C.id(),...extra},{at:time,dedupe});
 return {s,u,q,brand,bridge,brief,time:value=>time=Date.parse(value),dispatch:b=>bridge.dispatch(u,b.task_id,{authorized:true}),file:id=>join(directory,'inbox',id+'.json'),inbox:()=>readdirSync(join(directory,'inbox')),close:()=>{s.close();rmSync(dir,{recursive:true,force:true});}};
}
test('manual double creation reuses task; manual and weekly share the same question gate',()=>{
 const f=fixture();try{
  const a=f.brief(),b=f.brief();assert.equal(b.task_id,a.task_id);assert.equal(b.reused,true);
  const j=f.dispatch(a);assert.equal(f.dispatch(b).id,j.id);assert.equal(f.bridge.tick().skipped,1);assert.equal(f.inbox().length,1);
  assert.equal(f.s.get('SELECT COUNT(*) n FROM tasks').n,1);
 }finally{f.close()}
});
test('handoff or completed draft never blocks new manual creation or a scheduled write in the same week',()=>{
 const f=fixture();try{
  const manual=f.brief(),first=f.dispatch(manual);f.bridge.claim(first.id);
  assert.equal(f.brief().task_id,manual.task_id); // only while writing is still running
  f.bridge.complete(first.id,{status:'succeeded',output:{title:'测试文章',body:'已完成测试文章。',fact_ids:[],source_ids:[]}});
  assert.equal(f.bridge.collect().imported,1);
  const scheduled=f.bridge.tick();assert.equal(scheduled.dispatched,1);
  const weekly=f.bridge.status().jobs.find(j=>j.id!==first.id);
  f.bridge.claim(weekly.id); // no callback is required for weekly handoff
  const next=f.brief();assert.notEqual(next.task_id,weekly.task_id);assert.notEqual(next.task_id,manual.task_id);
  assert.equal(f.dispatch(next).state,'ready');
 }finally{f.close()}
});
test('cross-week pending tasks are kept, different questions are also queued, and only the same pending question is skipped',()=>{
 const f=fixture();try{
  f.bridge.tick();const j=f.bridge.status().jobs[0];
  const other=C.saveQuestion(f.s,f.u,{brand_id:f.brand,text:'另一道不同的客户问题？',status:'active',genre:'faq'});
  f.time('2026-12-14T02:00:00Z');
  const batch=f.bridge.tick();assert.equal(batch.total,2);assert.equal(batch.dispatched,1);assert.equal(batch.skipped,1);
  assert.equal(f.inbox().length,2);assert.equal(existsSync(f.file(j.id)),true);
  assert.equal(C.row(f.s,'tasks',j.task_id).state,'queued');
  assert.equal(f.brief().task_id,j.task_id);
  assert.equal(f.bridge.claim(j.id).claimed,true);
  assert.ok(f.bridge.status().jobs.some(job=>job.state==='ready'&&C.dec(C.row(f.s,'tasks',job.task_id).input_json).question_id===other.id));
 }finally{f.close()}
});
test('two unrelated manually created tasks remain in the inbox together',()=>{
 const f=fixture();try{
  const a=f.brief(),first=f.dispatch(a);
  const other=C.saveQuestion(f.s,f.u,{brand_id:f.brand,text:'另一道新问题？',genre:'scenario'});
  const b=f.brief({question_id:other.id,genre:'scenario'}),second=f.dispatch(b);
  assert.notEqual(first.id,second.id);assert.equal(f.inbox().length,2);
  assert.equal(f.brief().task_id,a.task_id);
  assert.equal(f.inbox().length,2);
  f.bridge.collect();assert.equal(f.inbox().length,2);
 }finally{f.close()}
});
test('legacy duplicate jobs with distinct IDs are blocked at dispatch and claim',()=>{
 const f=fixture();try{
  const first=f.brief(),second=f.brief({},false),a=f.dispatch(first);
  assert.throws(()=>f.dispatch(second),/已有待执行/);
  // Simulate legacy data created before the question-level invariant existed.
  f.s.run("UPDATE workbuddy_jobs SET state='rejected' WHERE id=?",a.id);
  const b=f.dispatch(second);
  f.s.run("UPDATE workbuddy_jobs SET state='ready' WHERE id=?",a.id);
  f.bridge.claim(a.id);
  assert.throws(()=>f.bridge.claim(b.id),/阻止重复领取/);
  assert.equal(C.row(f.s,'tasks',second.task_id).state,'canceled');
  assert.equal(existsSync(f.file(b.id)),false);
 }finally{f.close()}
});

test('a later weekly schedule still writes if the same question was handed off earlier this week',()=>{
 const f=fixture();try{
  f.bridge.tick();const first=f.bridge.status().jobs[0];f.bridge.claim(first.id);
  const settings={weekday:'Wed',time:'10:00',timezone:'Asia/Taipei',account_ids:[]};
  f.bridge.routes(f.u,'/api/workbuddy/weekly/schedules','POST',settings);
  f.time('2026-12-09T02:00:00Z');assert.equal(f.bridge.tick().dispatched,1);
  assert.equal(f.inbox().length,1);assert.equal(f.bridge.status().jobs.length,2);
 }finally{f.close()}
});
