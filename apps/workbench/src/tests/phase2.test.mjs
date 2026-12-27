import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,provisionUser} from '../core.mjs';
import {createApp} from '../app.mjs';
const base='http://127.0.0.1:8787';
async function client(app){let cookie;return async(path,method='GET',body)=>{const r=await app(new Request(base+path,{method,headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}));if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};}}
test('phase 2: independent rounds, immutable receipt, evaluation, correct rate and sources',async()=>{
 const s=openStore();try{provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});const c=await client(createApp(s,{environment:'TEST'}));
 await c('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});
 const b=(await c('/api/brands','POST',{name:'TEST brand',website:'https://example.invalid/'})).data;
 const q=(await c('/api/questions','POST',{brand_id:b.id,text:'TEST how to choose?',status:'active'})).data;
 const batch=(await c('/api/batches','POST',{title:'TEST batch',brand_id:b.id,questions:[q.id],sources:[{platform:'TEST platform',source_type:'client'}],rounds:4})).data;
 assert.equal(batch.total,4);
 const tasks=(await c('/api/tasks')).data.filter(t=>t.business_ref===batch.id);
 assert.equal(tasks.length,4);
 for(let i=0;i<4;i++){const t=tasks[i],payload={answer_text:'TEST original '+i,observed_at:'2026-12-02T00:00:00Z',citations:i===0?[{url:'https://example.invalid/a'},{url:'https://example.invalid/b'},{url:'https://example.invalid/a?utm_source=test'}]:[]};
  const rr=await c('/api/tasks/'+t.id+'/sample','POST',payload);assert.equal(rr.status,200,JSON.stringify(rr.data));
  assert.equal((await c('/api/tasks/'+t.id+'/sample','POST',payload)).data.duplicate,true);
  assert.equal((await c('/api/tasks/'+t.id+'/sample','POST',{...payload,answer_text:'different'})).status,409);
  const ev=await c('/api/answers/'+rr.data.id+'/evaluate','POST',{classification:['positive','positive','neutral','none'][i],rank_applicable:i<2,rank:i<2?i+1:null,evidence:'TEST judgment'});
  assert.equal(ev.status,200);
 }
 const g=(await c('/api/metrics')).data[0];assert.equal(g.mention_rate,75);assert.equal(g.recommend_rate,50);assert.equal(g.first_rate,50);assert.equal(g.rank_n,2);
 assert.equal((await c('/api/sources')).status,404);
 const answers=(await c('/api/answers')).data;assert.equal(answers.length,4);
 assert.equal((await c('/api/opportunities','POST',{answer_id:answers[0].id,title:'TEST gap',gap:'TEST evidence',score:7})).status,200);
 assert.equal((await c('/api/batches')).data[0].valid,4);
 }finally{s.close()}
});

test('periodic scheduler persists due batches and pauses when locked question version changes',async()=>{
 const {runSchedules}=await import('../monitor.mjs');const s=openStore();try{
 provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});const c=await client(createApp(s,{environment:'TEST'}));await c('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});
 const b=(await c('/api/brands','POST',{name:'TEST brand'})).data;
 const q=(await c('/api/questions','POST',{brand_id:b.id,text:'TEST plan question',status:'active'})).data;
 const plan=(await c('/api/schedules','POST',{title:'TEST schedule',brand_id:b.id,questions:[q.id],sources:[{platform:'TEST'}],rounds:2,interval_days:7,next_at:'2026-01-01T00:00:00Z'})).data;
 runSchedules(s);runSchedules(s);assert.equal((await c('/api/batches')).data.length,1);
 assert.equal((await c('/api/tasks')).data.length,2);
 await c('/api/questions','POST',{id:q.id,brand_id:b.id,text:'TEST new version',status:'active'});
 s.run('UPDATE schedules SET next_at=? WHERE id=?','2026-01-01T00:00:00Z',plan.id);runSchedules(s);
 assert.equal((await c('/api/schedules')).data[0].state,'paused');assert.equal((await c('/api/batches')).data.length,1);
 }finally{s.close()}
});
