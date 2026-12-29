import {appScript} from '../assets.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
import {seedLegacy} from '../local-start/bootstrap.mjs';
import {createBatch,previewBatch,submitSample,evaluate} from '../monitor.mjs';

test('recoverable question deletion is authorized, atomic, excluded from new work, and preserves history',async()=>{
 const s=C.openStore();try{
  const u=C.provisionUser(s,{username:'test-delete',password:'TEST-password-123'});seedLegacy(s,u);
  const app=createApp(s,{environment:'TEST'}),origin='http://127.0.0.1:8787';
  async function login(username){const r=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username,password:'TEST-password-123'})}));return r.headers.get('set-cookie').split(';')[0];}
  const cookie=await login(u.username);
  const request=(path,body,session=cookie)=>app(new Request(origin+'/api'+path,{method:body?'POST':'GET',headers:{origin,cookie:session},...(body?{body:JSON.stringify(body)}:{})}));
  const qs=C.currentQuestions(s),q=qs[0],other=qs[1],bulk=(action,ids,session)=>request('/questions/bulk',{action,question_ids:ids},session);
  C.questionStatus(s,u,q.id,'active');
  const config={brand_id:q.brand_id,title:'TEST history',questions:[q.id],sources:[{platform:'TEST'}]};
  const batch=createBatch(s,u,config),task=s.get('SELECT * FROM tasks WHERE business_ref=?',batch.id);
  const answer=submitSample(s,u,task.id,{answer_text:'TEST answer',observed_at:C.now(),citations:[{url:'https://example.org/test'}]});
  evaluate(s,u,answer.id,{classification:'positive',evidence:'TEST answer'});
  const get=async path=>{const response=await request(path);assert.equal(response.status,200,path);return response.json();};
  async function checkReports(n){
   const report=await get('/report?brand_id='+q.brand_id);
   assert.equal(report.counts.valid_answers,n);
   assert.equal(report.metrics.length,n);
   assert.equal(report.coverage.planned,n);
   assert.equal(report.batches[0].valid,n);
   const page=await get('/answers/page?search=TEST');
   assert.deepEqual([page.total,page.brand_total,page.items.length],[n,n,n]);
   assert.equal((await get('/answers?view=summary')).length,n);
   assert.equal((await get('/answers/capture-summary')).platforms.length,n);
   assert.equal((await get('/answers/source-analysis')).verified,n);
   assert.equal(Boolean((await get('/answers/trend')).latest_observed_at),Boolean(n));
   assert.equal((await get('/answers/'+answer.id)).answer_text,'TEST answer');
  }
  await checkReports(1);
  assert.equal((await request('/questions/'+q.id+'/status',{status:'disabled'})).status,200);
  await checkReports(0);
  await bulk('active',[q.id]);
  await checkReports(1);
  assert.equal((await bulk('delete',[q.id,'missing'])).status,404);
  assert.equal(s.get('SELECT COUNT(*) n FROM question_deletions').n,0);
  C.provisionUser(s,{username:'test-reviewer',password:'TEST-password-123',role:'reviewer'},u);
  assert.equal((await bulk('delete',[q.id],await login('test-reviewer'))).status,403);
  assert.equal((await bulk('delete',[])).status,400);
  assert.equal((await bulk('delete',[q.id,q.id])).status,200);
  await checkReports(0);
  assert.equal(C.currentQuestions(s).length,qs.length-1);
  assert.equal(s.get('SELECT status FROM questions WHERE id=?',q.id).status,'disabled');
  assert.equal((await (await request('/questions/page')).json()).total,qs.length-1);
  assert.equal((await (await request('/questions/export')).json()).questions.some(x=>x.id===q.id),false);
  const trash=await (await request('/questions/page?deleted=1')).json();assert.equal(trash.total,1);assert.equal(trash.items[0].id,q.id);
  assert.equal((await (await request('/questions/'+q.id+'/detail')).json()).versions.length,1);
  assert.equal(s.get('SELECT input_json FROM tasks WHERE id=?',task.id).input_json,task.input_json);
  assert.throws(()=>previewBatch(s,u,config),/必须启用/);
  assert.equal((await bulk('active',[other.id,q.id])).status,409);
  assert.equal(s.get('SELECT status FROM questions WHERE id=?',other.id).status,other.status);
  assert.equal((await request('/questions',{...q,text:'TEST edited'})).status,409);
  assert.equal((await request('/creation',{question_id:q.id})).status,409);
  assert.equal((await bulk('restore',[q.id])).status,200);
  await checkReports(0);
  assert.equal(C.currentQuestions(s).length,qs.length);
  assert.equal(s.get('SELECT status FROM questions WHERE id=?',q.id).status,'disabled');
  assert.equal((await bulk('active',[q.id,other.id])).status,200);
  await checkReports(1);
  assert.equal(previewBatch(s,u,config).questions[0].id,q.id);
  assert.equal((await (await request('/questions/page?page=99')).json()).page,1);
  assert.deepEqual(s.all('PRAGMA foreign_key_check'),[]);
 }finally{s.close();}
});

test('selection shows count and guarded actions; deletion confirms; filters clear hidden selection',async()=>{
 const nodes=new Map(),listeners={};const element=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){},close(){}});return nodes.get(key);};
 const context=vm.createContext({document:{querySelector:element,addEventListener:(type,fn)=>{listeners[type]=fn;}},fetch:async()=>({ok:true,json:async()=>({})}),location:{hash:''},console,setTimeout,clearTimeout,URLSearchParams});
 vm.runInContext(appScript,context);await new Promise(r=>setImmediate(r));
 vm.runInContext(`user={role:'operator'}; data={brands:[],questionPage:{items:[{id:'q1',text:'TEST question',kind:'natural',status:'candidate'}],total:1,page:1,page_size:20}}`,context);
 const html=vm.runInContext('questionLibrary()',context);assert.match(html,/question-selection-count">0/);assert.match(html,/data-id="delete" disabled/);assert.match(html,/data-act="question-delete"/);
 listeners.change({target:{dataset:{questionSelect:'q1'},checked:true}});
 assert.match(element('#question-selection-actions').innerHTML,/question-selection-count">1/);assert.doesNotMatch(element('#question-selection-actions').innerHTML,/data-id="delete" disabled/);
 vm.runInContext(`handlers['question-delete']('q1')`,context);assert.equal(element('#dialog-title').textContent,'确认删除 1 条客户问题');assert.match(element('#dialog-body').innerHTML,/回收站/);assert.equal(element('#submit').textContent,'确认删除');
 vm.runInContext(`handlers['question-filter']()`,context);await vm.runInContext(`formHandler({search:'TEST'})`,context);assert.equal(vm.runInContext('selectedQuestions.size',context),0);
 vm.runInContext(`questionQuery.deleted='1'`,context);const trash=vm.runInContext('questionLibrary()',context);assert.match(trash,/question-restore/);assert.doesNotMatch(trash,/data-act="question-create"|data-act="question-toggle"|data-act="question-delete"/);
 vm.runInContext(`user={role:'reviewer'}`,context);assert.doesNotMatch(vm.runInContext('questionLibrary()',context),/data-question-select|question-bulk|question-restore/);
});
