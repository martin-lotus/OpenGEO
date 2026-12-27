// Internal queue only. No application/browser automation, network transport, or
// external source adapters exist in this module. Simulation is isolated in memory.
import * as C from '../core.mjs';
const {id,now,enc,dec,hash,need,edit,review}=C;
const pending=['blocked_authorization','queued','running','review_required'];
const provider={name:'豆包',source_type:'client',surface:'desktop_browser',state:'blocked_authorization',reason:'平台商业自动采集许可及受支持执行能力尚未验证；没有自动执行器，不会发送问题'};
const placeholders=['DeepSeek','腾讯元宝','千问','Kimi','百度 AI'].map(name=>({name,state:'placeholder'}));
export function snapshot(s){
 const items=s.all("SELECT q.id AS question_id,q.current_version AS question_version,v.text AS question_text,q.brand_id,b.name AS brand_name,v.kind AS question_kind FROM questions q JOIN question_versions v ON v.question_id=q.id AND v.version=q.current_version JOIN brands b ON b.id=q.brand_id WHERE q.status='active' ORDER BY q.brand_id,q.id");
 return {items,count:items.length,hash:hash(enc(items)),platforms:[provider,...placeholders],estimated_units:items.length,estimated_external_cost:null,estimated_duration:null,rounds:1,note:'全部已启用问题（跨品牌；忽略页面筛选），每题一单元；自然、品牌、其他类型统计后续分开。授权未验证，实际耗时/费用未知，不发送问题。'};
}
function event(s,r,u,actor,event,detail={}){s.run('INSERT INTO auto_monitor_events VALUES(?,?,?,?,?,?,?)',id(),r,u,actor,event,enc(detail),now());}
function queue(s,actor,plan,environment='real_queue'){
 const run=id();s.run('INSERT INTO auto_monitor_runs VALUES(?,?,?,?,?,?,?)',run,plan.hash,environment==='TEST'?'TEST · 本地模拟':'豆包',environment,actor,now(),null);
 let i=0;for(const item of plan.items){const unit=id();s.run('INSERT INTO auto_monitor_units VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',unit,run,item.question_id,item.question_version,item.question_text,item.brand_id,item.brand_name,item.question_kind,i++,environment==='TEST'?'queued':'blocked_authorization',null,null,environment==='TEST'?'':provider.reason,now());}
 event(s,run,null,actor,'created',{units:plan.items.length,environment});return run;
}
export function createRealRun(s,u,b){edit(u);return s.tx(()=>{
 const plan=snapshot(s);need(plan.count>0,'没有已启用问题，请先到客户问题库启用');need(plan.count<=10000,'启用问题超过本地队列容量，请调整后再试；不会部分创建');
 need(b.snapshot_hash===plan.hash,'启用范围或问题版本已发生变化，请重新预览',409);
 const exists=s.get("SELECT r.id FROM auto_monitor_runs r WHERE r.environment='real_queue' AND r.snapshot_hash=? AND r.canceled_at IS NULL AND EXISTS(SELECT 1 FROM auto_monitor_units a WHERE a.run_id=r.id AND a.state='blocked_authorization') ORDER BY r.created_at DESC LIMIT 1",plan.hash);
 if(exists)return {id:exists.id,reused:true};
 const run=queue(s,u.id,plan);s.audit(u,'create','auto_monitor_run',run,{count:plan.count,platform:'豆包',state:'blocked_authorization',external_requests:0});return{id:run,reused:false};
 });}
const rate=(n,d)=>d?Math.round(n/d*1000)/10:null;
function stats(units){const counts={blocked_authorization:0,queued:0,running:0,review_required:0,succeeded:0,failed:0,canceled:0};for(const u of units)counts[u.state]++;
 return {counts,total:units.length,executed:counts.review_required+counts.succeeded+counts.failed,completed:counts.succeeded+counts.failed+counts.canceled,progress:units.length?Math.round((counts.review_required+counts.succeeded+counts.failed+counts.canceled)/units.length*100):0};}
function readRun(s,key,env){const r=s.get('SELECT * FROM auto_monitor_runs WHERE id=? AND environment=?',key,env);need(r,'监测批次不存在',404);const units=s.all('SELECT * FROM auto_monitor_units WHERE run_id=? ORDER BY unit_index',key).map(x=>({...x,receipt:x.receipt_json?dec(x.receipt_json):null,evaluation:x.evaluation_json?dec(x.evaluation_json):null})),summary=stats(units),valid=units.filter(x=>x.state==='succeeded'&&x.question_kind==='natural'&&x.evaluation?.classification&&x.evaluation.classification!=='unknown'),ordered=valid.filter(x=>x.evaluation.rank_applicable);
 const mention=valid.filter(x=>x.evaluation.classification!=='none').length,recommend=valid.filter(x=>x.evaluation.classification==='positive').length,first=ordered.filter(x=>x.evaluation.classification==='positive'&&x.evaluation.rank===1).length;
 return {...r,...summary,units,events:s.all('SELECT * FROM auto_monitor_events WHERE run_id=? ORDER BY created_at,rowid',key).map(e=>({...e,detail:dec(e.detail)})),metrics:{valid_n:valid.length,mention_rate:rate(mention,valid.length),recommend_rate:rate(recommend,valid.length),rank_n:ordered.length,first_rate:rate(first,ordered.length)},external_requests:0};
}
function listRuns(s,env){return s.all('SELECT * FROM auto_monitor_runs WHERE environment=? ORDER BY created_at DESC LIMIT 50',env).map(r=>{
 if(env==='TEST'){const {units,events,...summary}=readRun(s,r.id,env);return summary;}
 const counts={blocked_authorization:0,queued:0,running:0,review_required:0,succeeded:0,failed:0,canceled:0};for(const x of s.all('SELECT state,COUNT(*) AS n FROM auto_monitor_units WHERE run_id=? GROUP BY state',r.id))counts[x.state]=x.n;
 const total=Object.values(counts).reduce((a,b)=>a+b,0),executed=counts.review_required+counts.succeeded+counts.failed,completed=counts.succeeded+counts.failed+counts.canceled;return {...r,counts,total,executed,completed,progress:total?Math.round((executed+counts.canceled)/total*100):0,metrics:{valid_n:0,mention_rate:null,recommend_rate:null,rank_n:0,first_rate:null},external_requests:0};
 });}
function cancel(s,u,key,env){edit(u);return s.tx(()=>{const r=readRun(s,key,env);need(r.units.some(x=>pending.includes(x.state)),'没有可取消的单元',409);s.run("UPDATE auto_monitor_units SET state='canceled',updated_at=? WHERE run_id=? AND state IN ('blocked_authorization','queued','running','review_required')",now(),key);s.run('UPDATE auto_monitor_runs SET canceled_at=? WHERE id=?',now(),key);event(s,key,null,u.id,'canceled');if(env==='real_queue')s.audit(u,'cancel','auto_monitor_run',key);return readRun(s,key,env);});}
export function createAutoMonitor(s){
 let demo=null;
 // The TEST adapter produces only fixed synthetic records. It cannot access a
 // live site or use the real workspace/question data. No injectable upstream URL.
 const testAdapter={execute(unit){const ix=unit.unit_index;if(ix===4)return {error:'TEST · 模拟页面超时（没有回答）'};return {answer_text:['TEST 合成回答：TEST品牌列在第一。','TEST 合成回答：其他方案第一，TEST品牌第二。','TEST 合成回答：中性提及 TEST品牌，无明确推荐。','TEST 合成回答：未出现目标品牌。'][ix],citations:[],source:'TEST 本地模拟页面',observed_at:now(),simulated:true};}};
 function demoStart(u,b){edit(u);if(demo){const old=listRuns(demo,'TEST')[0];if(old&&old.completed<old.total)return old;}
  if(demo)demo.close();demo=C.openStore(':memory:');
  const items=['如何选择 TEST 培训工具？','TEST 机构采购前比较什么？','TEST 团队有哪些管理方案？','TEST 机构如何评估工具？','TEST 模拟超时的采购问题？'].map((question_text,i)=>({question_id:'TEST-Q'+(i+1),question_version:1,question_text,brand_id:'TEST-brand',brand_name:'TEST品牌',question_kind:'natural'}));
  const key=demo.tx(()=>queue(demo,u.id,{items,hash:hash(enc(items))},'TEST'));return readRun(demo,key,'TEST');
 }
 // One state transition at a time: queued -> running -> receipt or failure.
 // This tick does not operate on the real store at all.
 function tick(){if(!demo)return;demo.tx(()=>{
  const running=demo.get("SELECT * FROM auto_monitor_units WHERE state='running' ORDER BY unit_index LIMIT 1");if(running){
   const result=testAdapter.execute(running);const state=result.error?'failed':'review_required';demo.run('UPDATE auto_monitor_units SET state=?,receipt_json=?,error_message=?,updated_at=? WHERE id=? AND state=?',state,result.error?null:enc(result),result.error||'',now(),running.id,'running');event(demo,running.run_id,running.id,'TEST-executor',state,{simulated:true});return;
  }
  const next=demo.get("SELECT * FROM auto_monitor_units WHERE state='queued' ORDER BY unit_index LIMIT 1");if(next){demo.run("UPDATE auto_monitor_units SET state='running',updated_at=? WHERE id=? AND state='queued'",now(),next.id);event(demo,next.run_id,next.id,'TEST-executor','running',{simulated:true});return;}
  const waiting=demo.get("SELECT run_id FROM auto_monitor_units WHERE state='review_required' LIMIT 1");if(waiting)demoReview({id:'TEST-simulated-reviewer',role:'reviewer'},waiting.run_id,{});
 });}
 function demoReview(u,key,b){review(u);need(demo,'没有 TEST 批次',404);return demo.tx(()=>{const r=readRun(demo,key,'TEST');need(r.units.some(x=>x.state==='review_required'),'暂无待复核 TEST 回答');for(const x of r.units.filter(x=>x.state==='review_required')){const ix=x.unit_index,ev={classification:['positive','positive','neutral','none'][ix],rank_applicable:ix<2,rank:ix<2?ix+1:null,accuracy:'unknown',evidence:'TEST 固定模拟评价；不是平台或真实品牌结果'};demo.run("UPDATE auto_monitor_units SET state='succeeded',evaluation_json=?,updated_at=? WHERE id=? AND state='review_required'",enc(ev),now(),x.id);event(demo,key,x.id,u.id,'review',{simulated:true});}return readRun(demo,key,'TEST');});}
 function routes(u,p,m,b){
  if(p==='/api/auto-monitor/preview'&&m==='GET')return snapshot(s);
  if(p==='/api/auto-monitor/runs'){if(m==='GET')return listRuns(s,'real_queue');if(m==='POST')return createRealRun(s,u,b);}
  let x=p.match(/^\/api\/auto-monitor\/runs\/([^/]+)(?:\/(cancel))?$/);if(x){if(m==='GET'&&!x[2])return readRun(s,x[1],'real_queue');if(m==='POST'&&x[2])return cancel(s,u,x[1],'real_queue');}
  if(p==='/api/auto-monitor/demo'){if(m==='GET')return demo?(listRuns(demo,'TEST')[0]??null):null;if(m==='POST')return demoStart(u,b);}
  x=p.match(/^\/api\/auto-monitor\/demo\/([^/]+)(?:\/(cancel|review))?$/);if(x){need(demo,'没有 TEST 批次',404);if(m==='GET'&&!x[2])return readRun(demo,x[1],'TEST');if(m==='POST'&&x[2]==='review')return demoReview(u,x[1],b);if(m==='POST'&&x[2]==='cancel')return cancel(demo,u,x[1],'TEST');}
 }
 return {routes,tick,close(){demo?.close();demo=null;}};
}
