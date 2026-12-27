import {test} from 'node:test';import assert from 'node:assert/strict';
import {openStore,provisionUser} from '../core.mjs';import {createEvidenceApp} from '../evidence/app.mjs';
const base='http://127.0.0.1:8797',pw='TEST-only-2026-password';
function client(app){let cookie;return async(path,method='GET',body)=>{const response=await app(new Request(base+'/api'+path,{method,headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return{status:response.status,data:await response.json()};};}
test('Doubao manual single pilot: locked source, question, no API; evidence and human review gate metrics',async()=>{
 const s=openStore();try{
 const admin=provisionUser(s,{username:'TEST-admin',password:pw});provisionUser(s,{username:'TEST-reviewer',password:pw,role:'reviewer'},admin);
 const app=createEvidenceApp(s,{environment:'TEST',allowLegacyPilot:true,modelClient:{status:()=>({enabled:false}),generate:()=>{throw Error('Never call model')}}}),c=client(app),r=client(app);
 const post=async(path,b)=>{const v=await c(path,'POST',b);assert.ok(v.status<300,path+' '+JSON.stringify(v));return v.data};
 await post('/login',{username:'TEST-admin',password:pw});await r('/login','POST',{username:'TEST-reviewer',password:pw});
 const brand=await post('/brands',{name:'TEST品牌'}),q=await post('/questions',{brand_id:brand.id,text:'TEST 医美机构如何选择销售工具？',status:'active',kind:'natural'});
 assert.equal((await c('/doubao/pilot','POST',{question_id:q.id,question_version:1})).status,403);
 assert.equal((await c('/doubao/pilot','POST',{question_id:q.id,question_version:99,confirmed:true})).status,409);
 const config={question_id:q.id,question_version:1,confirmed:true,mode:'manual',network_mode:'unknown'};
 const p=await post('/doubao/pilot',config),again=await post('/doubao/pilot',config);assert.equal(again.task_id,p.task_id);assert.equal(s.get('SELECT COUNT(*) n FROM tasks').n,1);
 const task=(await c('/tasks')).data[0];assert.equal(task.input.platform,'豆包');assert.equal(task.input.source_type,'client');assert.equal(task.input.session_mode,'new_chat');assert.equal(task.input.round,1);
 const common={confirmed:true,new_chat:true,network_mode:'unknown',observed_at:'2026-12-02T00:00:00Z',outcome:'success',answer_text:'TEST 合成原文，不是豆包真实结果',model:'unknown',search_requested:'unknown',search_observed:'yes',evidence_note:'TEST 本次合成测试',citations:[{url:'https://example.invalid/source'}]};
 assert.equal((await c('/tasks/'+p.task_id+'/sample','POST',common)).status,409);assert.equal((await c('/doubao/tasks/'+p.task_id+'/receipt','POST',common)).status,400);
 const file=await post('/evidence',{task_id:p.task_id,name:'test.txt',mime:'text/plain',base64:Buffer.from(common.answer_text).toString('base64'),source:'TEST synthetic',observed_at:common.observed_at});
 const receipt={...common,evidence_refs:[file.id]};const saved=await post('/doubao/tasks/'+p.task_id+'/receipt',receipt),aid=saved.answer_id;assert.ok(aid);assert.equal(saved.verification,'review_required');
 assert.equal((await post('/doubao/tasks/'+p.task_id+'/receipt',receipt)).status,'duplicate');assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,1);
 let m=(await c('/metrics')).data[0];assert.equal(m.valid,0);assert.equal(m.recommend_rate,null);
 assert.equal((await r('/answers/'+aid+'/evaluate','POST',{classification:'none',rank_applicable:false,evidence:'TEST judgment'})).status,409);
 assert.equal((await r('/evidence/'+file.id+'/review','POST',{state:'accepted',note:'TEST compared file'})).status,200);
 assert.equal((await r('/answers/'+aid+'/evaluate','POST',{classification:'none',rank_applicable:false,evidence:'TEST original brand absent; accuracy unknown'})).status,200);
 m=(await c('/metrics')).data[0];assert.equal(m.valid,1);assert.equal(m.mention_rate,0);assert.equal(m.recommend_rate,0);assert.equal(m.first_rate,null);
 const a=(await c('/answers')).data[0];assert.equal(a.capture_protocol,'doubao_manual_v1');assert.equal(a.execution_mode,'manual');assert.equal(a.session_mode,'new_chat');assert.equal(a.citations.length,1);assert.equal(a.citations[0].original_url,'https://example.invalid/source');
 const p2=await post('/doubao/pilot',config);await post('/doubao/tasks/'+p2.task_id+'/receipt',{confirmed:true,new_chat:false,network_mode:'unknown',observed_at:common.observed_at,outcome:'waiting_human',message:'TEST 登录阻塞'});
 assert.equal(s.get('SELECT state FROM tasks WHERE id=?',p2.task_id).state,'waiting_human');assert.equal(s.get('SELECT COUNT(*) n FROM answers').n,1);
 }finally{s.close()}
});
