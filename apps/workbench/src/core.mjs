import {migrateEditorialResearch} from './editorial-migration.mjs';
import {migrateWeeklyBatches} from './weekly-migration.mjs';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync,mkdirSync,chmodSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { randomUUID,randomBytes,scrypt,scryptSync,timingSafeEqual,createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scryptAsync=promisify(scrypt);
export const now=()=>new Date().toISOString();
export const id=()=>randomUUID();
export const hash=v=>createHash('sha256').update(v).digest('hex');
export const enc=v=>JSON.stringify(v);
export const dec=v=>JSON.parse(v);
export class Problem extends Error{constructor(status,message){super(message);this.status=status;}}
export const need=(cond,msg,status=400)=>{if(!cond)throw new Problem(status,msg);};
export function txt(v,label,max=2000,required=true){need(typeof v==='string' && (!required||v.trim()) && v.length<=max,label+' 无效');return v.trim();}
export function pick(v,choices,label){need(choices.includes(v),label+' 无效');return v;}
export function url(v){v=txt(v??'','URL',2000,false);if(!v)return '';let u;try{u=new URL(v)}catch{}need(u&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password,'请输入公开 HTTP(S) 链接');return u.href;}
export function iso(v=now()){const d=new Date(v);need(!Number.isNaN(+d),'时间无效');return d.toISOString();}
export function list(v,label,max=100){need(Array.isArray(v)&&v.length<=max,label+' 无效');return [...new Set(v.map(x=>txt(x,label,200)))];}
export function openStore(path=':memory:'){
 if(path!==':memory:')mkdirSync(dirname(resolve(path)),{recursive:true});
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=5000;');
 if(path!==':memory:')db.exec('PRAGMA journal_mode=WAL;');
 if(path!==':memory:')chmodSync(path,0o600);
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));migrateEditorialResearch(db);migrateWeeklyBatches(db);
 const run=(s,...a)=>db.prepare(s).run(...a),get=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a);
 let txDepth=0;function tx(fn){if(txDepth)return fn();db.exec('BEGIN IMMEDIATE');txDepth++;try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}finally{txDepth--}}
 function audit(user,action,entity,entity_id,detail={}){run('INSERT INTO audit(actor_id,action,entity,entity_id,detail,created_at) VALUES(?,?,?,?,?,?)',user.id,action,entity,entity_id,enc(detail),now());}
 return {db,run,get,all,tx,audit,close:()=>db.close()};
}
function passwordHash(password,salt=randomBytes(16).toString('hex')){return salt+':'+scryptSync(password,salt,64).toString('hex');}
async function passwordHashAsync(password,salt=randomBytes(16).toString('hex')){return salt+':'+(await scryptAsync(password,salt,64)).toString('hex');}
export function provisionUser(s,{username,password,role='admin'},actor={id:'local-bootstrap'}){
 username=txt(username,'用户名',80);need(/^[a-zA-Z0-9_.@-]+$/.test(username),'用户名格式无效');need(typeof password==='string'&&password.length>=12&&password.length<=256,'密码至少 12 字符');
 pick(role,['admin','operator','reviewer'],'角色');
 const uid=id();s.tx(()=>{need(!s.get('SELECT id FROM users WHERE username=?',username),'用户名已存在',409);s.run('INSERT INTO users(id,username,password_hash,role,created_at) VALUES(?,?,?,?,?)',uid,username,passwordHash(password),role,now());s.audit(actor,'create','user',uid,{username,role});});return {id:uid,username,role};
}
function issueSession(s,u){
 const token=randomBytes(32).toString('hex');s.run('DELETE FROM sessions WHERE expires_at<=?',now());
 s.run('INSERT INTO sessions VALUES(?,?,?)',hash(token),u.id,new Date(Date.now()+12*3600e3).toISOString());
 s.audit(u,'login','user',u.id);return {token,user:{id:u.id,username:u.username,role:u.role}};
}
export function login(s,username,password){
 need(typeof username==='string'&&typeof password==='string'&&password.length<=256,'凭据无效',401);
 const u=s.get('SELECT * FROM users WHERE username=? AND active=1',username);
 const stored=u?.password_hash??passwordHash('invalid-placeholder','00000000000000000000000000000000');
 const [salt,key]=stored.split(':');const actual=Buffer.from(passwordHash(password,salt).split(':')[1],'hex');
 need(u&&timingSafeEqual(actual,Buffer.from(key,'hex')),'用户名或密码不正确',401);
 return issueSession(s,u);
}
export async function loginAsync(s,username,password){
 need(typeof username==='string'&&typeof password==='string'&&password.length<=256,'凭据无效',401);
 const u=s.get('SELECT * FROM users WHERE username=? AND active=1',username);
 const stored=u?.password_hash??await passwordHashAsync('invalid-placeholder','00000000000000000000000000000000');
 const [salt,key]=stored.split(':');const actual=Buffer.from((await passwordHashAsync(password,salt)).split(':')[1],'hex');
 need(u&&timingSafeEqual(actual,Buffer.from(key,'hex')),'用户名或密码不正确',401);
 return issueSession(s,u);
}
export function auth(s,request,cookieName='geo_session'){
 const cookie=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 if(!cookie)return null;return s.get('SELECT u.id,u.username,u.role FROM sessions t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.expires_at>? AND u.active=1',hash(cookie),now())??null;
}
export function role(user,...roles){need(user&&roles.includes(user.role),'无操作权限',403);}
export const edit=u=>role(u,'admin','operator');
export const review=u=>role(u,'admin','reviewer');
export function row(s,table,key){const r=s.get('SELECT * FROM '+table+' WHERE id=?',key);need(r,'记录不存在',404);return r;}
const genreIds=JSON.parse(readFileSync(new URL('./writing/default.json',import.meta.url),'utf8')).genres.map(g=>g.id);
export function currentQuestions(s,includeDeleted=false){return s.all('SELECT q.id,q.brand_id,q.status,q.current_version,v.text,v.kind,(SELECT g.genre FROM question_genres g WHERE g.question_id=q.id AND g.version=q.current_version) AS genre,v.audience,v.stage,v.theme,v.priority,v.origin,v.created_at AS updated_at,d.scenario,d.locale,d.region,d.customer_level,d.provenance_json,m.source AS intent_source,m.persona AS intent_persona,m.intent AS intent_description,m.profile AS intent_profile,m.run_id AS intent_run_id FROM questions q JOIN question_versions v ON q.id=v.question_id AND q.current_version=v.version LEFT JOIN question_details d ON d.question_id=q.id AND d.version=v.version LEFT JOIN question_intent_metadata m ON m.question_id=q.id AND m.version=v.version '+(includeDeleted?'':' WHERE NOT EXISTS (SELECT 1 FROM question_deletions z WHERE z.question_id=q.id)')+' ORDER BY q.created_at DESC,q.id');}
export function currentFacts(s){return s.all('SELECT f.id,f.brand_id,f.current_version,v.statement,v.source_url,v.excerpt,v.source_type,v.verification,v.public_allowed,v.reviewer_id FROM facts f JOIN fact_versions v ON f.id=v.fact_id AND f.current_version=v.version ORDER BY f.created_at DESC');}
export function brandList(s){return s.all('SELECT * FROM brands ORDER BY name').map(x=>({...x,aliases:dec(x.aliases),competitors:dec(x.competitors)}));}
export function saveBrand(s,u,b){edit(u);const key=b.id||id();let old=s.get('SELECT * FROM brands WHERE id=?',key);if(b.parent_id){row(s,'brands',b.parent_id);need(b.parent_id!==key,'不能关联自身');}
 const value=[txt(b.name,'品牌名',100),b.parent_id||null,url(b.website),enc(list(b.aliases??[],'别名')),txt(b.description??'','介绍',5000,false),enc(list(b.competitors??[],'竞品')),now()];
 s.tx(()=>{if(old)s.run('UPDATE brands SET name=?,parent_id=?,website=?,aliases=?,description=?,competitors=?,updated_at=? WHERE id=?',...value,key);else s.run('INSERT INTO brands(name,parent_id,website,aliases,description,competitors,updated_at,id) VALUES(?,?,?,?,?,?,?,?)',...value,key);s.audit(u,old?'update':'create','brand',key);});return {id:key};
}
export function deleteBrand(s,u,key){
 edit(u);
 return s.tx(()=>{
  const brand=row(s,'brands',key);
  need(!s.get('SELECT 1 FROM brands WHERE parent_id=?',key),'该品牌仍有关联的下级品牌，请先调整其上级公司。',409);
  const inUse='该品牌已有业务记录，无法删除。';
  need(!s.get("SELECT 1 FROM tasks WHERE json_extract(input_json,'$.brand_id')=?",key)&&
   !s.get("SELECT 1 FROM schedules WHERE json_extract(config,'$.brand_id')=?",key)&&
   !s.get('SELECT 1 FROM auto_monitor_units WHERE brand_id=?',key),inUse,409);
  s.run('DELETE FROM brand_editorial_profiles WHERE brand_id=?',key);
  try{s.run('DELETE FROM brands WHERE id=?',key)}catch(e){
   if(e.errcode===787)throw new Problem(409,inUse);
   throw e;
  }
  s.audit(u,'delete','brand',key,{name:brand.name});
  return {id:key};
 });
}
export function saveFact(s,u,b){edit(u);row(s,'brands',b.brand_id);const key=b.id||id(),old=s.get('SELECT * FROM facts WHERE id=?',key);if(old)need(old.brand_id===b.brand_id,'不能更改归属');
 const version=old?old.current_version+1:1;const statement=txt(b.statement,'事实',8000),source=url(b.source_url),excerpt=txt(b.excerpt??'','摘录',8000,false),sourceType=pick(b.source_type??'unknown',['official','independent','internal','unknown'],'证据类型');
 s.tx(()=>{if(!old)s.run('INSERT INTO facts VALUES(?,?,?,?)',key,b.brand_id,version,now());else s.run('UPDATE facts SET current_version=? WHERE id=?',version,key);s.run('INSERT INTO fact_versions VALUES(?,?,?,?,?,?,?,?,?,?)',key,version,statement,source,excerpt,sourceType,'pending',0,null,now());s.audit(u,'save_version','fact',key,{version});});return {id:key,version};
}
export function reviewFact(s,u,key,b){review(u);const f=row(s,'facts',key);need(Number(b.version)===f.current_version,'事实版本已变化',409);const v=s.get('SELECT * FROM fact_versions WHERE fact_id=? AND version=?',key,f.current_version);const state=pick(b.verification,['verified','rejected','expired','pending'],'状态');if(state==='verified')need(v.source_url||v.excerpt,'核验须有证据');const allowed=state==='verified'&&Boolean(b.public_allowed);
 s.tx(()=>{s.run('UPDATE fact_versions SET verification=?,public_allowed=?,reviewer_id=? WHERE fact_id=? AND version=?',state,Number(allowed),u.id,key,f.current_version);s.audit(u,'review','fact',key,{version:f.current_version,verification:state,public_allowed:allowed});});return {id:key};
}
export function saveQuestion(s,u,b){edit(u);const br=row(s,'brands',b.brand_id),text=txt(b.text,'问法',2000).replace(/\s+/g,' '),key=b.id||id();const previous=s.get('SELECT v.kind,g.genre FROM questions q JOIN question_versions v ON v.question_id=q.id AND v.version=q.current_version LEFT JOIN question_genres g ON g.question_id=q.id AND g.version=q.current_version WHERE q.id=?',key);
 const genre=b.genre?pick(b.genre,genreIds,'文章种类'):previous?.genre;
 const kind=pick(b.kind??previous?.kind??'natural',['natural','brand','comparison','information'],'类型');
 if(kind==='natural'){const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');const names=brandList(s).flatMap(x=>[x.name,...x.aliases,...(x.id===b.brand_id?x.competitors:[])]).map(norm).filter(x=>x.length>=2);if(!b.kind&&!previous&&names.some(n=>norm(text).includes(n)))return saveQuestion(s,u,{...b,kind:'brand'});need(!names.some(n=>norm(text).includes(n)),'点名品牌的问题不能标为自然推荐');}
 const old=s.get('SELECT * FROM questions WHERE id=?',key);if(old){need(!s.get('SELECT 1 FROM question_deletions WHERE question_id=?',key),'问题已在回收站，请先恢复',409);need(old.brand_id===b.brand_id,'不能更改问题归属');if(b.expected_version!==undefined)need(Number(b.expected_version)===old.current_version,'问题版本已变化，请刷新',409);}
 need(!currentQuestions(s).some(x=>x.brand_id===b.brand_id&&x.id!==key&&x.text.normalize('NFKC').replace(/[\p{P}\p{S}\s]/gu,'').toLowerCase()===text.normalize('NFKC').replace(/[\p{P}\p{S}\s]/gu,'').toLowerCase()),'重复问题',409);
 const version=old?old.current_version+1:1,status=pick(b.status??'candidate',['candidate','active','disabled'],'状态');
 s.tx(()=>{if(!old)s.run('INSERT INTO questions VALUES(?,?,?,?,?)',key,b.brand_id,version,now(),status);else s.run('UPDATE questions SET current_version=?,status=? WHERE id=?',version,status,key);s.run('INSERT INTO question_versions VALUES(?,?,?,?,?,?,?,?,?,?)',key,version,text,kind,txt(b.audience??'','客群',200,false),txt(b.stage??'','采购阶段',100,false),txt(b.theme??'','主题',100,false),pick(b.priority??'medium',['high','medium','low'],'优先级'),txt(b.origin??'','来源',300,false),now());if(old){const m=s.get('SELECT * FROM question_intent_metadata WHERE question_id=? AND version=?',key,old.current_version);if(m)s.run('INSERT INTO question_intent_metadata VALUES(?,?,?,?,?,?,?,?)',key,version,m.run_id,m.candidate_id,m.source,m.persona,m.intent,m.profile);}const detail=old?s.get('SELECT * FROM question_details WHERE question_id=? AND version=?',key,old.current_version):null;
 if(genre)s.run('INSERT INTO question_genres VALUES(?,?,?)',key,version,genre);
 const provenance=detail?{...dec(detail.provenance_json),manually_modified:true}:{};
 s.run('INSERT INTO question_details VALUES(?,?,?,?,?,?,?)',key,version,txt(b.scenario??detail?.scenario??'','场景',300,false),txt(b.locale??detail?.locale??'unknown','语种',100),txt(b.region??detail?.region??'unknown','地区',100),txt(b.customer_level??detail?.customer_level??'','客户层级',150,false),enc(provenance));
 s.audit(u,'save_version','question',key,{version,status});});return {id:key,version};
}
export function questionStatus(s,u,key,status){edit(u);row(s,'questions',key);need(!s.get('SELECT 1 FROM question_deletions WHERE question_id=?',key),'问题已在回收站，请先恢复',409);pick(status,['candidate','active','disabled'],'状态');s.tx(()=>{s.run('UPDATE questions SET status=? WHERE id=?',status,key);s.audit(u,'status','question',key,{status});});return {id:key};}
export function importLegacy(s,u,backup,initial={},dry=false){
 role(u,'admin');need(backup?.version===1&&backup.state,'不支持的备份版本');const b=backup.state;
 for(const k of ['brands','questions','records','articles','publications'])need(Array.isArray(b[k]),'备份缺少 '+k);
 need(!b.records.length&&!b.articles.length&&!b.publications.length,'此迁移仅支持当前交接的空运营历史，非空历史需独立迁移，不会丢弃数据');
 need(b.brands.length<=100&&b.questions.length<=10000,'备份超限');
 const digest=hash(enc(b)),before=s.get('SELECT summary FROM imports WHERE digest=?',digest);if(before)return {...dec(before.summary),duplicate:true};
 const summary={brands:b.brands.length,questions:b.questions.length,records:0,articles:0,publications:0,digest};if(dry)return {...summary,dry_run:true};
 return s.tx(()=>{
  for(const brand of b.brands){const key=txt(brand.id,'品牌ID',160);if(s.get('SELECT id FROM brands WHERE id=?',key))continue;const update=initial.brand_updates?.find(x=>x.brand_id===key);s.run('INSERT INTO brands VALUES(?,?,?,?,?,?,?,?)',key,txt(brand.name,'品牌名',100),null,url(update?.website||brand.website),enc(list(brand.aliases??[],'别名')),txt(brand.description??'','简介',5000,false),enc(list(brand.competitors??[],'竞品')),now());need((brand.facts??[]).length===0,'非空旧事实需单独迁移');}
  if(s.get("SELECT id FROM brands WHERE id='jelly'")&&s.get("SELECT id FROM brands WHERE id='angel'"))s.run("UPDATE brands SET parent_id='jelly' WHERE id='angel' AND parent_id IS NULL");
  for(const q of b.questions){const key=txt(q.id,'问题ID',160);if(s.get('SELECT id FROM questions WHERE id=?',key))continue;row(s,'brands',q.brandId);s.run('INSERT INTO questions VALUES(?,?,?,?,?)',key,q.brandId,1,now(),'candidate');
    const kind=q.category==='品牌查询'?'brand':'natural';s.run('INSERT INTO question_versions VALUES(?,?,?,?,?,?,?,?,?,?)',key,1,txt(q.text,'问法'),kind,'','',txt(q.category??'','主题',100,false),({高:'high',中:'medium',低:'low'})[q.priority]||'medium','历史候选 · V2 迁移',now());}
  s.run('INSERT INTO imports VALUES(?,?,?,?)',id(),digest,enc(summary),now());s.audit(u,'import','legacy',digest,summary);return summary;
 });
}
export function createTask(s,u,b){edit(u);const kind=pick(b.kind,['sample','evaluate','research','draft','channel_adapt','publish','check_url','retest','report','manual'],'任务类型'),key=id(),due=iso(b.due_at??now()),idem=txt(b.idem_key??key,'幂等键',300);const existing=s.get('SELECT id,state FROM tasks WHERE idem_key=?',idem);if(existing)return {...existing,duplicate:true};
 const input=enc(b.input??{});need(input.length<=(b.input?.skill_workflow===true?500000:100000),'任务输入过长');if(b.assignee_id)row(s,'users',b.assignee_id);
 s.run('INSERT INTO tasks VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',key,kind,txt(b.title,'任务标题',300),txt(b.business_ref??'','业务引用',300,false),input,pick(b.mode??'manual',['manual','ai_assisted'],'执行方式'),due>now()?'planned':'queued',b.assignee_id||null,due,idem,u.id,now(),now());s.audit(u,'create','task',key);return {id:key};
}
export function releaseDue(s){return Number(s.run("UPDATE tasks SET state='queued',updated_at=? WHERE state='planned' AND due_at<=?",now(),now()).changes);}
const taskOrderSql=`ORDER BY CASE WHEN state IN ('running','assigned','queued','waiting_human','review_required') THEN 0 WHEN state='planned' THEN 1 ELSE 2 END, CASE WHEN state IN ('running','assigned','queued','waiting_human','review_required','planned') THEN due_at END ASC, due_at DESC LIMIT 500`;
export function taskList(s){releaseDue(s);return s.all('SELECT * FROM tasks '+taskOrderSql).map(t=>({...t,input:dec(t.input_json)}));}
export function pendingTaskCount(s,brandId=''){
 releaseDue(s);
 if(!brandId)return s.get("SELECT COUNT(*) n FROM tasks WHERE state NOT IN ('succeeded','canceled','handed_off')").n;
 return s.get("SELECT COUNT(*) n FROM tasks WHERE state NOT IN ('succeeded','canceled','handed_off') AND (json_extract(input_json,'$.brand_id') IS NULL OR json_extract(input_json,'$.brand_id')=?)",brandId).n;
}
const taskResultTables=['answers','publications','content_briefs','workbuddy_jobs','weekly_writing_units','editorial_requests','web_monitor_units','ei_files','ei_receipts'];
const cancelableTaskStates=['planned','queued','assigned','waiting_human','failed'];
function taskReferences(s){
 const tables=new Set(s.all("SELECT name FROM sqlite_schema WHERE type='table'").map(r=>r.name));
 return taskResultTables.filter(name=>tables.has(name)).map(name=>s.db.prepare('SELECT 1 FROM '+name+' WHERE task_id=? LIMIT 1'));
}
export function taskQueue(s){
 releaseDue(s);
 return s.all("SELECT t.* FROM tasks t WHERE NOT EXISTS (SELECT 1 FROM task_queue_removals r WHERE r.task_id=t.id) ORDER BY CASE WHEN t.state IN ('running','assigned','queued','waiting_human','review_required') THEN 0 WHEN t.state='planned' THEN 1 ELSE 2 END, CASE WHEN t.state IN ('running','assigned','queued','waiting_human','review_required','planned') THEN t.due_at END ASC, t.due_at DESC LIMIT 500")
  .map(t=>({...t,input:dec(t.input_json)}));
}
export function deleteQueueTasks(s,u,b){
 edit(u);
 const ids=list(b.task_ids,'任务 ID',500);
 need(ids.length,'请至少选择一条任务');
 return s.tx(()=>{
  const references=taskReferences(s);
  let deleted=0,inProgress=0;
  for(const key of ids){
   const t=s.get('SELECT * FROM tasks WHERE id=? AND NOT EXISTS (SELECT 1 FROM task_queue_removals WHERE task_id=?)',key,key);
   if(!t)continue;
   const executing=['running','handed_off'].includes(t.state);
   const retain=executing||t.state==='outcome_unknown'||Boolean(t.business_ref)||references.some(query=>query.get(t.id));
   if(retain){
    if(cancelableTaskStates.includes(t.state))taskAction(s,u,key,{action:'cancel'});
    s.run('INSERT INTO task_queue_removals VALUES(?)',key);
   }
   else{
    s.run('DELETE FROM attempts WHERE task_id=?',key);
    s.run('DELETE FROM tasks WHERE id=?',key);
   }
   s.audit(u,'delete','task_queue',key,{task_record_retained:retain});
   deleted++;
   if(executing)inProgress++;
  }
  return {deleted,in_progress:inProgress};
 });
}
export function taskAction(s,u,key,b){edit(u);
 const action=pick(b.action,['claim','start','wait','submit','fail','cancel','retry'],'动作');const transitions={claim:['queued'],start:['queued','assigned'],wait:['assigned','running','queued'],submit:['running','assigned','queued','waiting_human'],fail:['assigned','running','waiting_human'],cancel:cancelableTaskStates,retry:['failed','waiting_human']};
 const state={claim:'assigned',start:'running',wait:'waiting_human',submit:'review_required',fail:'failed',cancel:'canceled',retry:'queued'}[action];
 return s.tx(()=>{
  const t=row(s,'tasks',key);
  need(!['succeeded','canceled'].includes(t.state),'任务已终止',409);
  need(action==='cancel'||!t.assignee_id||t.assignee_id===u.id||u.role==='admin','非受派人',403);
  need(transitions[action].includes(t.state),'任务状态不允许此操作',409);
  s.run('UPDATE tasks SET state=?,assignee_id=?,updated_at=? WHERE id=?',state,action==='claim'||action==='start'?u.id:t.assignee_id,now(),key);
  if(action==='cancel'&&t.kind==='publish')s.run("UPDATE publications SET state='canceled' WHERE id=?",t.business_ref);
  s.run('INSERT INTO attempts VALUES(?,?,?,?,?,?)',id(),key,u.id,state,enc(b.output??{}),now());
  s.audit(u,action,'task',key,{state});
  return {id:key,state};
 });
}
