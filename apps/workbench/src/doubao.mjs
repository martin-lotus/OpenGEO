// Single, explicitly initiated human-assisted web sampling. No browser automation,
// upstream model/API requests, account access, or scheduled external actions.
import * as C from './core.mjs';
import {createBatch} from './monitor.mjs';
import * as E from './evidence/service.mjs';
const {need,row,edit,txt,pick,dec,enc,hash,now,iso,url}=C;
export const DOUBAO_WEB='https://www.doubao.com/chat/';
export const isDoubaoPilot=t=>dec(t.input_json).capture_protocol==='doubao_manual_v1';
export function startDoubao(s,u,b){
 edit(u);need(b.confirmed===true,'请确认由本人在普通豆包网页手动提问，不进行自动采集',403);
 const q=row(s,'questions',b.question_id);need(q.status==='active'&&q.current_version===Number(b.question_version),'请选择已启用的当前问题版本',409);const v=s.get('SELECT * FROM question_versions WHERE question_id=? AND version=?',q.id,q.current_version);need(v.kind==='natural','豆包试点只接受非品牌自然采购问题');
 const br=row(s,'brands',q.brand_id),norm=x=>String(x).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');const blocked=C.brandList(s).flatMap(x=>[x.name,...x.aliases,...(x.id===br.id?x.competitors:[])]).map(norm).filter(x=>x.length>=2);need(!blocked.some(x=>norm(v.text).includes(x)),'自然问法不能包含品牌、别名或已登记竞品');
 const network=pick(b.network_mode??'unknown',['unknown','web_enabled','web_disabled'],'联网模式'),mode=pick(b.mode??'manual',['manual','ai_assisted'],'执行方式');
 return s.tx(()=>{
  // An already-open pilot for this exact version is reused, not silently duplicated.
  const old=s.all("SELECT * FROM tasks WHERE kind='sample' AND state IN ('planned','queued','assigned','running','waiting_human','review_required')").find(t=>{const x=dec(t.input_json);return x.capture_protocol==='doubao_manual_v1'&&x.question_id===q.id&&x.question_version===q.current_version;});
  if(old){need(!old.assignee_id||old.assignee_id===u.id||u.role==='admin','此版本已有其他人员的试点任务',409);need(dec(old.input_json).network_mode===network&&old.mode===mode,'已有待处理试点且执行条件不同，请先处理该任务',409);return{task_id:old.id,batch_id:old.business_ref,reused:true};}
  const batch=createBatch(s,u,{title:'豆包网页单次试点',brand_id:q.brand_id,questions:[q.id],sources:[{platform:'豆包',source_type:'client',network_mode:network,locale:'zh-CN',model:'unknown',session_mode:'new_chat'}],rounds:1,mode});
  const t=s.get('SELECT * FROM tasks WHERE business_ref=?',batch.id),x=dec(t.input_json);
  s.run('UPDATE tasks SET input_json=?,assignee_id=?,updated_at=? WHERE id=?',enc({...x,capture_protocol:'doubao_manual_v1',client_surface:'desktop_browser',execution_instruction:'本人正常网页提问并自愿手工回传；AI 仅辅助表单，不自动采集'}),u.id,now(),t.id);
  s.audit(u,'start','doubao_pilot',t.id,{question_id:q.id,question_version:q.current_version,source_type:'client',mode,network_mode:network});return{task_id:t.id,batch_id:batch.id};
 });
}
export function doubaoReceipt(s,u,key,b){
 edit(u);const t=row(s,'tasks',key);need(isDoubaoPilot(t),'不是豆包单次试点任务');need(t.assignee_id===u.id||u.role==='admin','非受派人',403);
 need(b.confirmed===true,'请确认本人只回传本次实际观察',403);
 const x=dec(t.input_json);need(b.network_mode===x.network_mode,'实际模式与锁定条件不一致，请先取消并新建试点');
 need(typeof b.observed_at==='string'&&b.observed_at.trim(),'请记录实际回答观察时间');const observed=iso(b.observed_at);
 const outcome=pick(b.outcome,['success','failed','waiting_human'],'采样结果');
 const refs=b.evidence_refs??[];need(Array.isArray(refs)&&refs.length<=20,'附件 ID 无效');
 let output={};
 if(outcome==='success'){
  need(b.new_chat===true,'成功回执须确认新的普通会话',403);
  const answer=txt(b.answer_text,'完整回答原文',100000),link=url(b.evidence_url),note=txt(b.evidence_note??'','采集说明',4000);
  need(link||refs.length,'至少提供本次回答链接或在证据页上传的原文/截图附件 ID');
  need(Array.isArray(b.citations??[])&&(b.citations??[]).length<=100,'引用格式无效');
  output={answer_text:answer,observed_at:observed,model:txt(b.model??'unknown','实际模型',100),search_requested:pick(b.search_requested??'unknown',['yes','no','unknown'],'搜索请求'),search_observed:pick(b.search_observed??'unknown',['yes','no','unknown'],'观察搜索'),evidence_url:link,evidence_note:'豆包电脑网页 · 本人主动回传 · 新会话。'+note,citations:(b.citations??[])};
 }else need(txt(b.message??'','失败/等待原因',2000),'须说明失败原因');
 const start=iso(b.started_at||observed),finish=iso(b.finished_at||observed);
 const receipt={schema_version:1,task_id:t.id,attempt_id:'doubao-'+hash(enc({outcome,observed,output,refs,message:b.message??''})).slice(0,32),executor_ref:'人工回传 · '+u.username,started_at:start,finished_at:finish,status:outcome,error_code:outcome==='success'?'':'MANUAL_OBSERVATION',message:outcome==='success'?'':txt(b.message,'失败原因',2000),execution_mode:t.mode,input_hash:hash(t.input_json),output,evidence_refs:refs};
 const preview=E.preview(s,u,{schema_version:1,receipts:[receipt]});const one=preview.items[0];need(['ready','duplicate'].includes(one.status),one.message||'回执校验未通过',409);
 // The form itself is the manual confirmation; use existing validated receipt pipeline.
 const result=E.commit(s,u,preview.preview_id,{digest:preview.digest,confirmed:true});need(result.counts.imported+result.counts.duplicate===1,result.items[0]?.message||'确认时发生冲突',409);
 return {...result.items[0],task_id:key};
}
