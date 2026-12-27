import {readFileSync} from 'node:fs';
import {TextDecoder} from 'node:util';
import * as C from '../core.mjs';
import {submitSample} from '../monitor.mjs';
const {need,txt,id,now,hash,enc,dec}=C;
export const LIMITS={file_bytes:5*1024*1024,total_bytes:100*1024*1024,files_per_task:20,rows:100,import_bytes:1500000,retention_days:365,withdrawn_unlinked_days:30,preview_minutes:30};
export class IntegrationError extends C.Problem{constructor(status,code,message){super(status,message);this.code=code;}}
const fail=(condition,code,message,status=400)=>{if(!condition)throw new IntegrationError(status,code,message)};
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const digest=v=>hash(enc(canonical(v)));
const keys=(o,allowed)=>fail(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k)),'UNKNOWN_FIELDS','含不支持的字段');
function date(v,label){fail(typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v)),'INVALID_TIME',label+'须为带时区的 ISO 时间');return new Date(v).toISOString();}
function user(s,u,roles=['admin','operator','reviewer']){const actual=s.get('SELECT id,role,active FROM users WHERE id=?',u?.id??'');fail(actual?.active&&roles.includes(actual.role),'FORBIDDEN','无操作权限',403);return actual;}
function task(s,u,key,write=false){u=user(s,u,write?['admin','operator']:undefined);key=txt(key,'任务 ID',160);const t=C.row(s,'tasks',key);fail(['sample','retest'].includes(t.kind),'TASK_KIND','仅支持采样或复测任务');fail(u.role!=='operator'||!t.assignee_id||t.assignee_id===u.id,'TASK_SCOPE','只能访问自己的受派任务',403);return t;}
function file(s,u,key){key=txt(key,'附件 ID',160);const f=s.get('SELECT id,task_id,name,mime,size,sha256,source,observed_at,uploaded_by,created_at,state,review_note,reviewed_by FROM ei_files WHERE id=?',key);fail(f,'NOT_FOUND','附件不存在',404);task(s,u,f.task_id);return f;}
export function validBytes(mime,bytes){
 fail(bytes.length>0&&bytes.length<=LIMITS.file_bytes,'FILE_SIZE','附件须为 1 字节至 5 MiB',413);
 if(mime==='image/png'){
  fail(bytes.length>=45&&bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),'FILE_FORMAT','PNG 签名无效');
  let pos=8,ihdr=false,idat=false,end=false;while(pos+12<=bytes.length){const n=bytes.readUInt32BE(pos),kind=bytes.toString('ascii',pos+4,pos+8);fail(n<=bytes.length-pos-12,'FILE_FORMAT','PNG 块截断');const data=bytes.subarray(pos+8,pos+8+n);
   let crc=0xffffffff;for(const b of bytes.subarray(pos+4,pos+8+n)){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}fail(((crc^0xffffffff)>>>0)===bytes.readUInt32BE(pos+8+n),'FILE_FORMAT','PNG 校验失败');
   if(!ihdr){fail(kind==='IHDR'&&n===13,'FILE_FORMAT','PNG 缺少图像头');const w=data.readUInt32BE(0),h=data.readUInt32BE(4);fail(w>0&&h>0&&w*h<=20000000,'FILE_FORMAT','图片超过 2000 万像素');ihdr=true;}
   if(kind==='IDAT')idat=true;if(kind==='IEND'){fail(n===0&&pos+12===bytes.length,'FILE_FORMAT','PNG 尾部无效');end=true;break;}pos+=n+12;
  }fail(ihdr&&idat&&end,'FILE_FORMAT','PNG 结构不完整');
 }else if(mime==='image/jpeg'){
  fail(bytes.length>=20&&bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217,'FILE_FORMAT','JPEG 签名无效');
  let pos=2,frame=false,scan=false;while(pos+4<=bytes.length){fail(bytes[pos++]===255,'FILE_FORMAT','JPEG 标记无效');while(bytes[pos]===255)pos++;const mark=bytes[pos++];if(mark===0xda){scan=true;break;}const n=bytes.readUInt16BE(pos);fail(n>=2&&pos+n<=bytes.length,'FILE_FORMAT','JPEG 段截断');if([0xc0,0xc1,0xc2].includes(mark)){fail(n>=8,'FILE_FORMAT','JPEG 帧无效');const h=bytes.readUInt16BE(pos+3),w=bytes.readUInt16BE(pos+5);fail(w>0&&h>0&&w*h<=20000000,'FILE_FORMAT','图片超过 2000 万像素');frame=true;}pos+=n;}fail(frame&&scan,'FILE_FORMAT','JPEG 缺少帧或扫描段');
 }else if(mime==='text/plain'){
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{fail(false,'FILE_FORMAT','原文须为 UTF-8 文本')}
  fail(text.trim().length>0&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text),'FILE_FORMAT','原文为空或含二进制控制符');
 }else fail(false,'FILE_TYPE','仅接受 PNG、JPEG 或 UTF-8 TXT；不接受 SVG/HTML/可执行文件');
}
export function install(s){s.db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));}
export function upload(s,u,b){
 keys(b,['task_id','name','mime','base64','source','observed_at']);task(s,u,b.task_id,true);
 const name=txt(b.name,'文件名',120);fail(!/[\\/\x00-\x1f\x7f]/.test(name)&&!name.startsWith('.'),'FILE_NAME','文件名不能包含路径或控制符');
 const ext={ 'image/png':/\.png$/i,'image/jpeg':/\.jpe?g$/i,'text/plain':/\.txt$/i};fail(ext[b.mime]?.test(name),'FILE_TYPE','文件扩展名须与格式一致');
 fail(typeof b.base64==='string'&&b.base64.length<=Math.ceil(LIMITS.file_bytes/3)*4&&b.base64.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(b.base64),'FILE_ENCODING','附件编码或大小无效',413);
 const bytes=Buffer.from(b.base64,'base64');fail(bytes.toString('base64')===b.base64,'FILE_ENCODING','附件编码不规范');validBytes(b.mime,bytes);const sha=hash(bytes),source=txt(b.source,'采集来源说明',1000),observed=date(b.observed_at,'观察时间');fail(Date.parse(observed)<=Date.now()+300000,'INVALID_TIME','观察时间不能在未来');
 return s.tx(()=>{
  const old=s.get('SELECT id FROM ei_files WHERE task_id=? AND sha256=?',b.task_id,sha);if(old)return {...file(s,u,old.id),duplicate:true};
  fail(s.get('SELECT COUNT(*) n FROM ei_files WHERE task_id=?',b.task_id).n<LIMITS.files_per_task,'FILE_COUNT','每任务最多 20 个附件',413);
  fail(s.get('SELECT COALESCE(SUM(size),0) n FROM ei_files').n+bytes.length<=LIMITS.total_bytes,'TOTAL_SIZE','证据总量达到 100 MiB，请备份后由管理员处理',413);
  const key=id();s.run('INSERT INTO ei_files(id,task_id,name,mime,size,sha256,bytes,source,observed_at,uploaded_by,created_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',key,b.task_id,name,b.mime,bytes.length,sha,bytes,source,observed,u.id,now(),'pending');s.audit(u,'upload','evidence',key,{task_id:b.task_id,sha256:sha,size:bytes.length});return file(s,u,key);
 });
}
export function files(s,u,taskId,{page=1,search=''}={}){task(s,u,taskId);page=Number(page);fail(Number.isSafeInteger(page)&&page>0,'PAGE','页码无效');search=txt(search,'搜索',120,false);const rows=s.all('SELECT id FROM ei_files WHERE task_id=? AND name LIKE ? ORDER BY created_at,id LIMIT 20 OFFSET ?',taskId,'%'+search+'%',(page-1)*20).map(f=>file(s,u,f.id));return {items:rows,page,page_size:20,total:s.get('SELECT COUNT(*) n FROM ei_files WHERE task_id=? AND name LIKE ?',taskId,'%'+search+'%').n,limits:LIMITS};}
export function download(s,u,key){const f=file(s,u,key),r=s.get('SELECT bytes FROM ei_files WHERE id=?',key);fail(hash(r.bytes)===f.sha256,'INTEGRITY','附件完整性检查失败',409);return {...f,bytes:Buffer.from(r.bytes)};}
export function reviewFile(s,u,key,b){
 u=user(s,u,['admin','reviewer']);keys(b,['state','note']);const f=file(s,u,key);fail(f.state!=='withdrawn','WITHDRAWN','已撤回附件不能重新核验',409);fail(u.id!==f.uploaded_by,'SELF_REVIEW','附件上传者不能核验自己的证据',403);fail(['accepted','rejected'].includes(b.state),'STATE','核验状态无效');const note=txt(b.note,'核验依据',2000);download(s,u,key);
 return s.tx(()=>{s.run('UPDATE ei_files SET state=?,review_note=?,reviewed_by=? WHERE id=?',b.state,note,u.id,key);invalidate(s,f.task_id,key);s.audit(u,'review','evidence',key,{state:b.state});return file(s,u,key);});
}
function invalidate(s,taskId,fileId){const linked=s.get('SELECT 1 FROM ei_links l JOIN ei_receipts r ON r.id=l.receipt_id WHERE l.file_id=? AND r.task_id=? AND r.answer_id IS NOT NULL',fileId,taskId);if(linked)s.run("UPDATE tasks SET state='review_required',updated_at=? WHERE id=? AND state='succeeded'",now(),taskId);}
export function withdraw(s,u,key,b){
 u=user(s,u,['admin','operator']);keys(b,['note']);const f=file(s,u,key);fail(u.role==='admin'||f.uploaded_by===u.id,'FORBIDDEN','只能撤回自己上传的证据',403);const note=txt(b.note,'撤回原因',2000);
 return s.tx(()=>{s.run("UPDATE ei_files SET state='withdrawn',review_note=? WHERE id=?",note,key);invalidate(s,f.task_id,key);s.audit(u,'withdraw','evidence',key,{task_id:f.task_id});return file(s,u,key);});
}
export function purgeUnlinked(s,u,key,b){user(s,u,['admin']);const f=file(s,u,key);fail(f.state==='withdrawn'&&Date.now()-Date.parse(f.created_at)>=LIMITS.withdrawn_unlinked_days*86400000,'RETENTION','仅允许清理超过 30 天且已撤回的未引用附件',409);fail(!s.get('SELECT 1 FROM ei_links WHERE file_id=?',key),'LINKED','已关联原始回执的附件必须保留',409);const note=txt(b.note,'备份位置及清理原因',2000);s.tx(()=>{s.run('DELETE FROM ei_files WHERE id=?',key);s.audit(u,'purge','evidence',key,{sha256:f.sha256,note});});return {id:key,purged:true};}
function refs(s,u,t,ar){fail(Array.isArray(ar)&&ar.length<=20&&new Set(ar).size===ar.length,'EVIDENCE_REFS','附件引用须为最多 20 个不重复 ID');return ar.map(key=>{const f=file(s,u,key);fail(f.task_id===t.id,'EVIDENCE_TASK','证据不属于该任务');fail(!['rejected','withdrawn'].includes(f.state),'EVIDENCE_REJECTED','证据已退回或撤回',409);download(s,u,key);return f;});}
function parseReceipt(s,u,r){
 keys(r,['schema_version','task_id','attempt_id','executor_ref','started_at','finished_at','status','error_code','message','execution_mode','input_hash','output','evidence_refs']);
 fail(r.schema_version===1,'SCHEMA_VERSION','只支持 schema_version 1');const t=task(s,u,r.task_id,true);const attempt=txt(r.attempt_id,'尝试 ID',160),executor=txt(r.executor_ref,'执行者说明',160);
 const started=date(r.started_at,'开始时间'),finished=date(r.finished_at,'结束时间');fail(started<=finished&&Date.parse(finished)<=Date.now()+300000,'INVALID_TIME','时间顺序无效或结束时间在未来');
 fail(['manual','ai_assisted'].includes(r.execution_mode)&&r.execution_mode===t.mode,'EXECUTION_MODE','执行方式与任务不符，不能冒充 API/runner');
 fail(typeof r.input_hash==='string'&&r.input_hash===hash(t.input_json),'INPUT_CHANGED','任务输入快照或问题版本已变化',409);
 fail(['success','failed','waiting_human'].includes(r.status),'STATUS','回执状态无效');txt(r.error_code,'错误代码',100,false);txt(r.message,'错误说明',2000,false);fail(r.status==='success'||!!r.error_code||!!r.message,'ERROR_REQUIRED','失败回执须说明原因');
 const fs=refs(s,u,t,r.evidence_refs),d=digest(r),old=s.get('SELECT * FROM ei_receipts WHERE task_id=? AND attempt_id=?',t.id,attempt);
 if(old){fail(old.digest===d,'RECEIPT_CONFLICT','已有不同回执；禁止覆盖原文',409);return {task:t,files:fs,digest:d,duplicate:true,answer_id:old.answer_id};}
 // Includes all three raw output limits and legacy validation without altering caller data.
 if(r.status==='success'){
  keys(r.output,['answer_text','observed_at','model','search_requested','search_observed','evidence_url','evidence_note','citations']);
  fail(typeof r.output.answer_text==='string'&&r.output.answer_text.trim().length>0,'OUTPUT_REQUIRED','需要完整回答原文');date(r.output.observed_at,'采样时间');
  fail(Date.parse(r.output.observed_at)>=Date.parse(started)&&Date.parse(r.output.observed_at)<=Date.parse(finished),'INVALID_TIME','采样时间须在执行时间内');
  fail(['yes','no','unknown'].includes(r.output.search_requested)&&['yes','no','unknown'].includes(r.output.search_observed),'SEARCH_STATE','必须明确记录搜索状态，未知填 unknown');txt(r.output.model,'实际模型（未知填 unknown）',100);
  fail(fs.length>0||!!C.url(r.output.evidence_url),'NEEDS_EVIDENCE','待补证据：上传受控附件或提供可核对回答链接',422);
  const oldAnswer=s.get('SELECT id,receipt_hash FROM answers WHERE task_id=?',t.id);
  if(oldAnswer){fail(oldAnswer.receipt_hash===hash(enc(r.output)),'ORIGINAL_CONFLICT','已有不同原始采样记录，禁止覆盖',409);return {task:t,files:fs,digest:d,duplicate:true,answer_id:oldAnswer.id,legacy:true};}
 }else{keys(r.output,[]);fail(!s.get('SELECT 1 FROM answers WHERE task_id=?',t.id),'ORIGINAL_CONFLICT','已有原始回答，不能覆盖为失败',409);}
 fail(['queued','assigned','running','waiting_human'].includes(t.state),'TASK_STATE','任务已处理、取消或未到期',409);
 return {task:t,files:fs,digest:d,attempt,executor};
}
function apply(s,u,r,parsed){
 const p=parsed??parseReceipt(s,u,r);if(p.duplicate)return {status:'duplicate',task_id:r.task_id,answer_id:p.answer_id??null};
 let answer_id=null;if(r.status==='success'){answer_id=submitSample(s,u,r.task_id,r.output).id;}
 else{s.run('UPDATE tasks SET state=?,updated_at=? WHERE id=?',r.status==='failed'?'failed':'waiting_human',now(),r.task_id);s.run('INSERT INTO attempts VALUES(?,?,?,?,?,?)',id(),r.task_id,u.id,r.status==='failed'?'failed':'waiting_human',enc({error_code:r.error_code,message:r.message}),now());}
 const key=id();s.run('INSERT INTO ei_receipts VALUES(?,?,?,?,?,?,?,?)',key,r.task_id,r.attempt_id,p.digest,enc(r),answer_id,u.id,now());for(const f of p.files)s.run('INSERT INTO ei_links VALUES(?,?)',key,f.id);s.audit(u,'import','receipt',key,{task_id:r.task_id,status:r.status,file_count:p.files.length});
 return {status:'imported',task_id:r.task_id,answer_id,verification:r.status==='success'?'review_required':r.status};
}
const errorRow=(e,i,r)=>({index:i,task_id:typeof r?.task_id==='string'&&r.task_id.length<=160?r.task_id:null,status:e.code==='NEEDS_EVIDENCE'?'needs_evidence':'invalid',code:e.code??'VALIDATION',message:e instanceof C.Problem?e.message:'本条校验失败，未写入'});
function dryRun(s,fn){s.db.exec('SAVEPOINT ei_probe');try{return fn()}finally{s.db.exec('ROLLBACK TO ei_probe');s.db.exec('RELEASE ei_probe');}}
export function preview(s,u,b){
 u=user(s,u,['admin','operator']);keys(b,['schema_version','receipts']);fail(b.schema_version===1,'SCHEMA_VERSION','导入格式版本无效');fail(Array.isArray(b.receipts)&&b.receipts.length>0&&b.receipts.length<=LIMITS.rows,'ROW_LIMIT','每批 1–100 条回执');fail(Buffer.byteLength(enc(b))<=LIMITS.import_bytes,'IMPORT_SIZE','导入 JSON 超过 1.5 MB',413);
 return s.tx(()=>{
 const results=dryRun(s,()=>b.receipts.map((r,i)=>{s.db.exec('SAVEPOINT ei_item');try{const result=apply(s,u,r);s.db.exec('RELEASE ei_item');return {index:i,...result,status:result.status==='imported'?'ready':result.status};}catch(e){s.db.exec('ROLLBACK TO ei_item');s.db.exec('RELEASE ei_item');return errorRow(e,i,r)}}));
 const key=id(),expires=new Date(Date.now()+LIMITS.preview_minutes*60000).toISOString();s.run('INSERT INTO ei_previews(id,actor_id,digest,payload,result,created_at,expires_at) VALUES(?,?,?,?,?,?,?)',key,u.id,digest(b),enc(b),enc(results),now(),expires);s.audit(u,'preview','receipt_import',key,{rows:b.receipts.length});return {preview_id:key,digest:digest(b),expires_at:expires,items:results};
 });
}
export function commit(s,u,key,b){
 u=user(s,u,['admin','operator']);keys(b,['digest','confirmed']);fail(b.confirmed===true,'CONFIRM_REQUIRED','请在查看预览后确认提交');
 return s.tx(()=>{
 const p=s.get('SELECT * FROM ei_previews WHERE id=?',key);fail(p,'NOT_FOUND','导入预览不存在',404);fail(p.actor_id===u.id,'PREVIEW_OWNER','预览仅创建者可确认',403);fail(p.digest===b.digest,'PREVIEW_CHANGED','确认摘要与预览不一致',409);if(p.committed_at)return {...dec(p.commit_result),replayed:true};fail(p.expires_at>now(),'PREVIEW_EXPIRED','预览已过期，请重新预览',409);
 const rows=dec(p.payload).receipts,previewed=dec(p.result);
 const items=rows.map((r,i)=>{
  if(!['ready','duplicate'].includes(previewed[i].status))return {...previewed[i],status:'skipped'};
  s.db.exec('SAVEPOINT ei_commit_item');try{const v=apply(s,u,r);s.db.exec('RELEASE ei_commit_item');return {index:i,...v};}catch(e){s.db.exec('ROLLBACK TO ei_commit_item');s.db.exec('RELEASE ei_commit_item');return {...errorRow(e,i,r),status:'conflict'};}
 });
 const result={preview_id:key,items,counts:Object.fromEntries(['imported','duplicate','skipped','conflict'].map(status=>[status,items.filter(x=>x.status===status).length]))};s.run('UPDATE ei_previews SET committed_at=?,commit_result=? WHERE id=?',now(),enc(result),key);s.audit(u,'commit','receipt_import',key,result.counts);return result;
 });
}
export function assertReviewable(s,u,answerId){
 user(s,u,['admin','reviewer']);const answer=C.row(s,'answers',answerId),r=s.get('SELECT id FROM ei_receipts WHERE answer_id=?',answerId);if(!r)return;
 const linked=s.all('SELECT f.id FROM ei_files f JOIN ei_links l ON l.file_id=f.id WHERE l.receipt_id=?',r.id);for(const x of linked){const f=download(s,u,x.id);fail(f.state==='accepted','EVIDENCE_UNREVIEWED','附件尚未由其他审核者核验，不能计入有效样本',409);}
}
export function taskInputHash(s,u,key){const t=task(s,u,key);return {task_id:t.id,input_hash:hash(t.input_json),input:dec(t.input_json),execution_mode:t.mode};}
