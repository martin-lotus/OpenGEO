import * as C from './core.mjs';
import {prepareCreation} from './creation.mjs';
import {activeTemplate,chooseQuestionGenre} from './writing-templates.mjs';
import {writingConflict} from './writing-dedup.mjs';

const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const defaults={enabled:true,weekday:'Mon',time:'10:00',timezone:'Asia/Taipei',account_ids:[]};
export function weeklyTime(timestamp,timezone){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(timestamp)).map(p=>[p.type,p.value]));
 return {date:parts.year+'-'+parts.month+'-'+parts.day,weekday:parts.weekday,time:parts.hour+':'+parts.minute};
}
function dueWeek(settings,at){
 if(!settings.enabled)return null;
 const local=weeklyTime(at,settings.timezone);
 if(local.weekday!==settings.weekday||local.time<settings.time)return null;
 const monday=new Date(local.date+'T00:00:00Z');
 monday.setUTCDate(monday.getUTCDate()-weekdays.indexOf(local.weekday));
 return monday.toISOString().slice(0,10);
}
export const chooseWeeklyGenre=chooseQuestionGenre;
export function weeklyTargets(s,accountIds){
 return accountIds.map(key=>{
  const account=C.row(s,'accounts',key),channel=C.row(s,'channels',account.channel_id),device=account.device_id?C.row(s,'devices',account.device_id):null;
  C.need(account.status==='available'&&channel.status==='available','每周发布账号或渠道不可用',409);
  return {account_id:account.id,account_alias:account.alias,channel_id:channel.id,channel:channel.name,editor_url:channel.editor_url,rules:channel.rules,device:device?{id:device.id,name:device.name,owner_note:device.owner_note,capabilities:device.capabilities}:null};
 });
}
const defaultSchedule='default';
export function createWeeklyWriting(s,{dispatch,enabled=true,clock=()=>Date.now()}={}){
 function scheduleIds(){return [defaultSchedule,...s.all('SELECT id FROM weekly_writing_schedules ORDER BY rowid').map(r=>r.id)];}
 function schedule(id){
  const row=id===defaultSchedule?s.get('SELECT config_json,updated_by FROM weekly_writing_config WHERE singleton=1'):
   s.get('SELECT config_json,updated_by FROM weekly_writing_schedules WHERE id=?',id);
  if(!row&&id!==defaultSchedule)return null;
  const config=C.dec(row?.config_json??'{}');
  // The built-in schedule is implicit until it is configured or explicitly removed.
  return config.deleted?null:{config:{...defaults,...config},updatedBy:row?.updated_by};
 }
 function requireSchedule(id){
  const plan=schedule(id);
  C.need(plan,'排期不存在',404);
  return plan;
 }
 function recentBatches(id){
  return s.all(`WITH recent AS (SELECT * FROM weekly_writing_batches WHERE schedule_id=? ORDER BY week_date DESC LIMIT 12)
   SELECT b.*,COUNT(u.question_id) AS total,COALESCE(SUM(u.state='dispatched'),0) AS dispatched,COALESCE(SUM(u.state='failed'),0) AS failed,COALESCE(SUM(u.state='skipped'),0) AS skipped,COALESCE(SUM(u.state='expired'),0) AS expired,COALESCE(SUM(u.state='deleted'),0) AS deleted
   FROM recent b LEFT JOIN weekly_writing_units u ON u.batch_id=b.id GROUP BY b.id ORDER BY b.week_date DESC`,id);
 }
 function status(){
  const schedules=scheduleIds().flatMap(id=>{
   const plan=schedule(id);
   return plan?[{id,config:plan.config,batches:recentBatches(id)}]:[];
  });
  const primary=schedules.find(plan=>plan.id===defaultSchedule);
  const config=primary?.config??null,batches=primary?.batches??recentBatches(defaultSchedule);
  return {config,batches,schedules,available:enabled,genre_rule:'按问题库设定的文章类型生成；未设置或该类型已删除时取首个保留类型'};
 }
 function persist(u,id,value){
  if(id===defaultSchedule)s.run('INSERT INTO weekly_writing_config VALUES(1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET config_json=excluded.config_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at',C.enc(value),u.id,C.now());
  else s.run('INSERT INTO weekly_writing_schedules VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET config_json=excluded.config_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at',id,C.enc(value),u.id,C.now());
  s.audit(u,'configure','weekly_writing',id===defaultSchedule?'1':id,value);
  return status();
 }
 function save(u,b,{id=defaultSchedule,scheduleOnly=false,create=false}={}){
  C.role(u,'admin');
  C.need(typeof b.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time),'请填写有效的执行时间');
  const timezone=C.txt(b.timezone,'时区',80);try{weeklyTime(clock(),timezone);}catch{throw new C.Problem(400,'时区无效');}
  C.need(Array.isArray(b.account_ids)&&b.account_ids.length<=100&&b.account_ids.every(x=>typeof x==='string'),'发布账号列表无效');
  return s.tx(()=>{
   const current=create?defaults:requireSchedule(id).config;
   const active=create?true:scheduleOnly?current.enabled:b.enabled;
   const weekday=b.weekday===undefined?current.weekday:b.weekday;
   C.need(typeof active==='boolean','启用状态无效');
   C.need(weekdays.includes(weekday),'请选择有效的执行星期');
   const name=b.name===undefined?current.name:C.txt(b.name,'排期名称',80,false);
   const value={enabled:active,weekday,time:b.time,timezone,account_ids:[...new Set(b.account_ids)],...(name?{name}:{})};
   weeklyTargets(s,value.account_ids);
   return persist(u,create?C.id():id,value);
  });
 }
 function setEnabled(u,active,id=defaultSchedule){
  C.role(u,'admin');
  C.need(typeof active==='boolean','启用状态无效');
  return s.tx(()=>{
   const current=requireSchedule(id).config;
   if(active)weeklyTargets(s,current.account_ids);
   return persist(u,id,{...current,enabled:active});
  });
 }
 function remove(u,id){
  C.role(u,'admin');
  return s.tx(()=>{
   const {config}=requireSchedule(id);
   if(id===defaultSchedule)s.run('INSERT OR REPLACE INTO weekly_writing_config VALUES(1,?,?,?)',C.enc({enabled:false,deleted:true}),u.id,C.now());
   else s.run('DELETE FROM weekly_writing_schedules WHERE id=?',id);
   s.audit(u,'delete','weekly_writing',id,config);
   return status();
  });
 }
 function runSchedule(id,at){
  const hasBatch=week=>s.get('SELECT 1 FROM weekly_writing_batches WHERE schedule_id=? AND week_date=?',id,week);
  const current=schedule(id);
  const due=current&&dueWeek(current.config,at);
  if(!due||hasBatch(due))return null;
  const plan=s.tx(()=>{
   const active=schedule(id);
   if(!active)return null;
   const {config:settings,updatedBy}=active;
   const weekDate=dueWeek(settings,at);
   if(!weekDate||hasBatch(weekDate))return null;
   const actor=updatedBy?s.get("SELECT id,role FROM users WHERE id=? AND active=1 AND role='admin'",updatedBy):s.get("SELECT id,role FROM users WHERE active=1 AND role='admin' ORDER BY created_at,id LIMIT 1");
   if(!actor)return null;
   const questions=s.all("SELECT q.id,q.brand_id,q.current_version,v.text,(SELECT g.genre FROM question_genres g WHERE g.question_id=q.id AND g.version=q.current_version) AS genre FROM questions q JOIN question_versions v ON q.id=v.question_id AND q.current_version=v.version WHERE q.status='active' AND NOT EXISTS(SELECT 1 FROM question_deletions d WHERE d.question_id=q.id) ORDER BY q.brand_id,q.id");
   const batch=C.id();
   s.run('INSERT INTO weekly_writing_batches(id,schedule_id,week_date,timezone,config_json,created_by,state,created_at) VALUES(?,?,?,?,?,?,?,?)',batch,id,weekDate,settings.timezone,C.enc(settings),actor.id,'preparing',C.now());
   for(const q of questions)s.run('INSERT INTO weekly_writing_units(batch_id,question_id,question_version,snapshot_json,state) VALUES(?,?,?,?,?)',batch,q.id,q.current_version,C.enc(q),'queued');
   s.audit(actor,'create','weekly_writing',batch,{schedule_id:id,week_date:weekDate,questions:questions.length});
   return {batch,weekDate,settings,actor};
  });
  if(!plan)return null;
  const {batch,weekDate,settings,actor}=plan;
  const prefix=id===defaultSchedule?'weekly:':'weekly:'+id+':';
  for(const unit of s.all('SELECT * FROM weekly_writing_units WHERE batch_id=? ORDER BY question_id',batch)){
   try{
    let brief;
    s.tx(()=>{
     const q=C.dec(unit.snapshot_json),genre=chooseWeeklyGenre(activeTemplate(s),q);
     if(writingConflict(s,q.id)){
      s.run("UPDATE weekly_writing_units SET state='skipped',error='已有待执行或正在写作的同题任务' WHERE batch_id=? AND question_id=?",batch,q.id);
      return;
     }
     brief=prepareCreation(s,actor,{question_id:q.id,question_version:q.current_version,genre,idem_key:prefix+weekDate+':'+q.id},{dedupe:false});
     const task=C.row(s,'tasks',brief.task_id),input=C.dec(task.input_json);
     input.workbuddy_workflow='review_then_publish';input.weekly_batch={id:batch,schedule_id:id,week_date:weekDate,timezone:settings.timezone};input.publish_targets=weeklyTargets(s,settings.account_ids);
     s.run('UPDATE tasks SET input_json=? WHERE id=?',C.enc(input),task.id);
     s.run('UPDATE weekly_writing_units SET brief_id=?,task_id=? WHERE batch_id=? AND question_id=?',brief.id,task.id,batch,q.id);
    });
    if(!brief)continue;
    const job=dispatch(actor,brief.task_id,{authorized:true});
    s.run("UPDATE weekly_writing_units SET state='dispatched',job_id=? WHERE batch_id=? AND question_id=?",job.id,batch,unit.question_id);
   }catch(e){s.run("UPDATE weekly_writing_units SET state='failed',error=? WHERE batch_id=? AND question_id=?",e instanceof C.Problem?e.message:'本地写作任务准备失败',batch,unit.question_id);}
  }
  s.run("UPDATE weekly_writing_batches SET state=? WHERE id=?",s.get("SELECT 1 FROM weekly_writing_units WHERE batch_id=? AND state='failed'",batch)?'partial_failure':'dispatched',batch);

  return recentBatches(id).find(b=>b.id===batch);
 }
 let ticking=false;
 function tick(){
  if(!enabled||ticking)return null;
  ticking=true;
  try{
   let first=null;
   const at=clock();
   for(const id of scheduleIds()){
    const batch=runSchedule(id,at);
    first??=batch;
   }
   return first;
  }finally{ticking=false;}
 }
 return {status,save,setEnabled,remove,tick};
}
