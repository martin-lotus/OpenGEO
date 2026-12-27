import {publishImages,assertActiveImages} from './image-library.mjs';
import {cleanWritingContext} from './geo-skills/methodology.mjs';
import {editorialContract,normalizeProposal} from './editorial.mjs';
import {brandEditorialContext} from './editorial-data.mjs';
import {skillText,adapter,snapshotSkillFiles,verifySkills} from './geo-skills.mjs';
import {mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync,existsSync,readdirSync,lstatSync,chmodSync,linkSync,realpathSync} from 'node:fs';
import {resolve,join,dirname,basename,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateBrandDraft,brandBrief,brandKnowledgeNames,activeTemplate,pinTemplate,writingMessages} from './writing-templates.mjs';
import {titleHistory,writingTitleHistory} from './writing/title-history.mjs';
import * as C from './core.mjs';
import {createWeeklyWriting,weeklyTargets} from './weekly-writing.mjs';
import {writingConflict} from './writing-dedup.mjs';
import {contentRoutes,saveArticle,savePublishedUrl} from './content.mjs';
import {executorPrompt,executorLauncher,queueRelative,relocateEnvelope,executorClientOptions,executorBootstrap,draftAssetsInstruction,returnDraftInstruction,reviewAssetsInstruction,publishReceiptInstruction} from './local-executor.mjs';
const {need,txt,enc,dec,row,now,id,hash}=C;
const constraints='只执行本任务，不读取密钥、密码、Cookie。研究返回URL和摘录；写稿只回传草稿，不外发。发布使用已批准的原文、指定渠道和账号；登录或权限受阻返回waiting_human；点击提交后结果不明返回outcome_unknown，停止提交。';
const schemas={research:{summary:'研究结论',outline:'文章大纲',materials:[{url:'真实来源URL',title:'标题',excerpt:'实际摘录'}],missing:'资料缺口'},draft:{title:'文章标题',body:'文章正文',fact_ids:[],source_ids:[],knowledge_ids:[]},publish:{state:'submitted | platform_review | failed | outcome_unknown',public_url:'实际链接或空串',receipt:'实际平台回执/证据'}};
const reviewConstraints='这是当前客户端内审稿后发布流程。读取本地模板和资料，用自己的模型写出可直接公开发布的高质量正文，在当前客户端对话展示可读正文及待审文件，等待人的明确审核意见。保存给用户审阅的待审 Markdown 文件应为干净的可发布正文，不要把内部资料标识、免责备注或草稿提示写进文章正文。需修改时继续修改并供人审阅；只有人明确通过后，才按 input.publish_targets 中预设账号和渠道发布。没有发布配置或浏览器执行能力不得提交。无需回 GEO 审批，不回传审核结果，不创建 GEO 发布单。公开发布成功后，可通过 complete 回传 {public_url, title, channel}（或 published_urls 数组），系统会自动登记公开链接用于自有引用追踪。模板中的只输出 JSON 和不自行发布限定初稿生成阶段，不禁止人明确通过后的发布。不读取凭证、不更换账号、不得伪造人的审核。提交结果不明停止，不重复点击。'+'\n\n'+reviewAssetsInstruction+'\n\n'+publishReceiptInstruction;
const returnDraftConstraints=constraints+'\n\n'+draftAssetsInstruction+'\n'+returnDraftInstruction;
function taskConstraints(kind,workflow){
 return workflow==='review_then_publish'?reviewConstraints:kind==='draft'?returnDraftConstraints:constraints;
}
export function atomicJSON(path,value,{exclusive=false}={}){
 atomicText(path,enc(value),{exclusive});
}
function atomicText(path,value,{exclusive=false}={}){
 const temp=path+'.'+id()+'.tmp';
 try{writeFileSync(temp,value,{mode:0o600,flag:'wx'});if(exclusive)linkSync(temp,path);else renameSync(temp,path);}finally{if(existsSync(temp))unlinkSync(temp);}
}
function readJSON(path,max=1_000_000){need(lstatSync(path).isFile()&&lstatSync(path).size<=max,'文件类型或大小无效');return dec(readFileSync(path,'utf8'));}
function remove(path){try{unlinkSync(path)}catch(e){if(e.code!=='ENOENT')throw e}}
function safeKey(key){need(typeof key==='string'&&/^[a-f0-9-]{36}$/.test(key),'任务文件标识无效');return key;}
function operator(s,uid){const u=s.get('SELECT id,role,active FROM users WHERE id=?',uid);need(u?.active,'派发人已停用',403);C.edit(u);return u;}

// Include every source of mutable execution authority in the pinned snapshot.
function snapshot(s,t){
 const input=dec(t.input_json),out={kind:t.kind,business_ref:t.business_ref,due_at:t.due_at,input};
 need((['research','draft','publish'].includes(t.kind)||(t.kind==='manual'&&input.skill_workflow===true)),'此任务不支持 WorkBuddy');
 if(input.skill_workflow)verifySkills(input.geo_skills);
 if(input.editorial_kind&&input.article_id)need(row(s,'articles',input.article_id).current_version===input.article_version,'原稿已改版，请重新优化',409);
 if(input.question_id){const q=row(s,'questions',input.question_id);need(!s.get('SELECT 1 FROM question_deletions WHERE question_id=?',q.id)&&q.current_version===input.question_version,'原问题已删除或改版',409);out.question_version=q.current_version;}
 for(const f of input.public_facts??[]){const v=s.get('SELECT f.current_version,v.verification,v.public_allowed,v.statement FROM facts f JOIN fact_versions v ON v.fact_id=f.id AND v.version=f.current_version WHERE f.id=?',f.id);need(v&&v.current_version===f.version&&v.verification==='verified'&&v.public_allowed,'事实已失效或改版',409);}
 if(t.kind==='research'){const o=row(s,'opportunities',t.business_ref);need(o.status!=='deferred','选题已暂缓',409);need(!s.get('SELECT id FROM research WHERE opportunity_id=?',o.id),'研究结果已存在',409);out.opportunity=o;}
 if(input.workbuddy_workflow==='review_then_publish'){const current=weeklyTargets(s,(input.publish_targets??[]).map(t=>t.account_id));need(enc(current)===enc(input.publish_targets),'预设发布账号或渠道已变化',409);}
 if(t.kind==='draft'){
  const r=row(s,'research',t.business_ref);need(!s.get('SELECT id FROM articles WHERE research_id=? AND parent_id IS NULL',r.id),'稿件已存在，请勿重复生成',409);out.research=r;
  const brief=s.get('SELECT b.* FROM content_briefs b JOIN research_briefs rb ON rb.brief_id=b.id WHERE rb.research_id=?',r.id);if(brief)need(!brief.article_id&&brief.status!=='running','已有文章或直接模型正在生成',409);
 }
 if(t.kind==='publish'){
  const p=row(s,'publications',t.business_ref),a=row(s,'articles',p.article_id),v=s.get('SELECT * FROM article_versions WHERE article_id=? AND version=?',a.id,p.version),approval=row(s,'approvals',p.approval_id),channel=row(s,'channels',p.channel_id),account=row(s,'accounts',p.account_id);
  need(['queued','outcome_unknown'].includes(p.state)&&a.current_version===p.version&&v?.status==='approved','发布状态或批准版本已变化',409);
  assertActiveImages(s,a.brand_id,v.body);
  need(approval.decision==='approved'&&approval.content_hash===v.content_hash&&dec(approval.channel_ids).includes(channel.id)&&input.content_hash===v.content_hash,'发布批准已失效',409);
  need(account.channel_id===channel.id&&channel.status==='available'&&account.status==='available','渠道或账号不可用',409);
  for(const f of dec(v.fact_refs)){const fact=s.get('SELECT f.current_version,v.verification,v.public_allowed FROM facts f JOIN fact_versions v ON v.fact_id=f.id AND v.version=f.current_version WHERE f.id=?',f.id);need(fact&&fact.current_version===f.version&&fact.verification==='verified'&&fact.public_allowed,'发布引用事实失效',409);}
  out.publication={article_id:p.article_id,version:p.version,approval_id:p.approval_id};out.version=v;out.approval=approval;out.channel=channel;out.account=account;out.device=account.device_id?row(s,'devices',account.device_id):null;
 }
 return out;
}
export function createWorkBuddy(s,{directory,dbPath,client=null,executor='generic',enabled=true,timeoutMinutes=60,clock=()=>Date.now(),initialize=true}={}){
 const root=resolve(directory??join(dirname(resolve(dbPath??'.local/v3.sqlite')),basename(dbPath??'v3.sqlite')==='v3.sqlite'?'workbuddy':basename(dbPath)+'.workbuddy'));
 const timeout=Number(timeoutMinutes);need(Number.isFinite(timeout)&&timeout>=1&&timeout<=10080,'WorkBuddy 超时分钟数无效');
 const file=(folder,key)=>join(root,folder,safeKey(key)+'.json');
 const cli=fileURLToPath(new URL('./workbuddy-cli.mjs',import.meta.url));
 let scanPrompt=executorPrompt(executor),queueId;
 function writeScan(prompt){for(const name of ['EXECUTOR-SCAN.txt','WORKBUDDY-SCAN.txt'])atomicText(join(root,name),prompt);}
 function prepareFiles(key,input,prompt,kind){
  const directory=join(root,'assets',safeKey(key));mkdirSync(directory,{recursive:true,mode:0o700});
  const put=(name,content)=>{
   const digest=hash(content);
   const path=name==='data.json'?join(directory,name):join(root,'shared',digest,name);
   mkdirSync(dirname(path),{recursive:true,mode:0o700});
   if(!existsSync(path)){
    try{atomicText(path,content,{exclusive:true});}catch(error){if(error.code!=='EEXIST')throw error;}
   }
   need(lstatSync(path).isFile()&&hash(readFileSync(path))===digest,'本地任务快照内容冲突',409);
   return {path,hash:digest};
  };
  const data=cleanWritingContext(input),template=data.writing_template;
  const knowledge=(template?.knowledge??[]).map(doc=>({...put(doc.id+'.md',doc.content),id:doc.id,name:doc.name,source_file:doc.file}));
  if(template){template.knowledge=knowledge.map(({id,name,path,hash})=>({id,name,path:queueRelative(root,path),hash}));template.genre={...template.genre,prompt:undefined,methodology:undefined};template.instructions=undefined;}
  const pack=input.geo_skills??input.writing_template?.geo_skills;
  const skills=pack?snapshotSkillFiles(pack,put):[];
  const images=kind==='publish'?publishImages(s,input.brand_id,input.body,put):[];
  if(images.length)prompt+='\n按正文中 /api/images/ 后的编号查找 local_files.images 中相同 id 的文件，原位上传并保留图片说明。无法上传时停止并交人工核查，禁止发布本机地址。';
  return {instructions:put('instructions.md',prompt),data:put('data.json',enc(data)),knowledge,skills,...(images.length?{images}:{})};
 }
 function localPrompt(t,input){
  const checker=(input.geo_skills??input.writing_template?.geo_skills)?.checker_hash?'\n【交稿质量检测】生成稿后，使用 local_files.skills 中 source 为 methods/article-quality.mjs 的脚本。以单独参数运行 node <脚本路径> <local_files.data.path> <本篇稿件JSON或Markdown路径>，若列表中有 methods/title-history.json，将其路径作为第四个参数以核对领取时最新历史标题。读取报告，对照原问题和资料修正明显问题。结果用于编辑自检，随正文向人展示检查摘要，保持发布正文干净。修改稿件后重新检测。':'';
  if(input.editorial_kind)return skillText(input.geo_skills)+'\n'+adapter+'\n'+editorialContract(input.editorial_kind)+'\n'+constraints+checker;
  if(input.skill_workflow)return skillText(input.geo_skills)+'\n'+adapter+'\n按本任务目标处理资料。返回JSON {title,body,missing}，body为完整Markdown内容与必要的修改说明，missing说明证据缺口。\n'+constraints;
  if(t.kind==='draft')return writingMessages(input)[0].content+checker+'\n\n'+taskConstraints(t.kind,input.workbuddy_workflow);
  return (t.kind==='research'?'根据任务数据研究问题，返回来源、摘录、结论、大纲和缺口。':'按任务中已批准的标题正文和指定账号渠道执行发布，保留原文并提供实际平台回执。')+'\n'+constraints;
 }
 function checkFiles(envelope){
  if(!envelope.local_files)return;
  for(const f of [envelope.local_files.instructions,envelope.local_files.data,...envelope.local_files.knowledge,...(envelope.local_files.skills??[]),...(envelope.local_files.images??[])])need(lstatSync(f.path).isFile()&&hash(readFileSync(f.path))===f.hash,'本地模板或知识库快照缺失/校验失败',409);
 }

 function init(){
  if(!enabled||!initialize)return;
  need(dbPath&&dbPath!==':memory:','本地桥接需要持久化数据库');
  for(const dir of [root,...['inbox','processing','results','archive','rejected'].map(x=>join(root,x))]){mkdirSync(dir,{recursive:true,mode:0o700});chmodSync(dir,0o700);}
  const config=join(root,'bridge.json'),previous=existsSync(config)?readJSON(config):null;
  let queue;
  if(previous?.schema_version===2){
   need(resolve(root,previous.db_relative)===resolve(dbPath),'队列已绑定其他数据库，请更换本地协作目录',409);
   queue=s.get('SELECT * FROM local_executor_queues WHERE id=?',previous.queue_id);
   need(queue,'队列与数据库身份不匹配，请复制配套数据库和队列',409);
  }else{
   if(previous)need(previous.schema_version===1&&previous.db_path===resolve(dbPath)&&previous.directory===root,'旧队列路径已变化，请先在原位置启动新版工作台再迁移',409);
   queue=s.get('SELECT * FROM local_executor_queues WHERE directory=?',root)??{id:id(),directory:root};
  }
  queueId=queue.id;
  executor=s.get('SELECT executor FROM local_executor_settings WHERE queue_id=?',queueId)?.executor??executor;
  scanPrompt=executorPrompt(executor);
  // Validate all references before changing the database. States and claim tokens never reset.
  const jobs=queue.directory===root?[]:s.all('SELECT * FROM workbuddy_jobs WHERE directory=?',queue.directory).map(j=>({...j,envelope:relocateEnvelope(dec(j.envelope_json),queue.directory,root)}));
  const binding={schema_version:2,queue_id:queue.id,db_relative:relative(root,resolve(dbPath)).split(sep).join('/'),directory:root,cli,node:process.execPath};
  need(!isAbsolute(binding.db_relative),'数据库与队列必须位于同一文件系统',409);
  const launcher=executorLauncher(root,cli);
  s.tx(()=>{
   for(const j of jobs)s.run('UPDATE workbuddy_jobs SET directory=?,envelope_json=? WHERE id=?',root,enc(j.envelope),j.id);
   s.run('INSERT INTO local_executor_queues(id,directory) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET directory=excluded.directory',queue.id,root);
  });
  atomicJSON(config,binding);
  atomicText(join(root,'geo-executor.cjs'),launcher);
  writeScan(scanPrompt);
  // Files can lag a committed relocation after interruption. Repair delivery from durable records.
  for(const j of s.all("SELECT * FROM workbuddy_jobs WHERE directory=? AND state IN ('ready','running','handed_off','timed_out')",root)){
   if(j.state==='ready')publishFile(j,{refresh:true});
   else if(j.claim_token)atomicJSON(file('processing',j.id),{...dec(j.envelope_json),claim_token:j.claim_token,claimed_at:j.claimed_at});
  }
 }
 init();
 const getJob=key=>{const j=row(s,'workbuddy_jobs',safeKey(key));need(j.directory===root,'任务属于其他队列',409);return j;};
 function view(j){return {id:j.id,task_id:j.task_id,kind:j.kind,state:j.state,model:j.model,error:j.error,created_at:j.created_at,claimed_at:j.claimed_at,completed_at:j.completed_at};}
 function status(){return {enabled,executor,client_options:executorClientOptions,client_prompt:executorBootstrap,draft_assets_instruction:enabled?draftAssetsInstruction:'',directory:enabled?root:null,scan_prompt:enabled?scanPrompt:'',weekly:weekly.status(),jobs:s.all('SELECT * FROM workbuddy_jobs WHERE directory=? ORDER BY created_at DESC LIMIT 500',root).map(view)};}
 function saveSettings(u,b){
  C.role(u,'admin');need(enabled&&queueId,'本地协作未启用，请先启用后重启服务',409);
  const nextPrompt=executorPrompt(b.executor);
  try{s.tx(()=>{
   s.run('INSERT INTO local_executor_settings(queue_id,executor) VALUES(?,?) ON CONFLICT(queue_id) DO UPDATE SET executor=excluded.executor',queueId,b.executor);
   writeScan(nextPrompt);s.audit(u,'local_executor_settings','local_queue',queueId,{executor:b.executor});
  });}catch(e){try{writeScan(scanPrompt);}catch{}throw e;}
  executor=b.executor;scanPrompt=nextPrompt;return status();
 }
 function assertPinned(j,allowed){
  const t=row(s,'tasks',j.task_id);need(allowed.includes(t.state),'任务已取消、结束或由人工接管',409);need(!t.assignee_id||t.assignee_id===j.actor_id||operator(s,j.actor_id).role==='admin','执行人已变化',409);
  operator(s,j.actor_id);need(hash(enc(snapshot(s,t)))===j.input_hash,'任务资料或发布权限已变化',409);return t;
 }
 function publishFile(j,{refresh=false}={}){s.tx(()=>{const current=s.get('SELECT * FROM workbuddy_jobs WHERE id=?',j.id);if(current?.state==='ready'&&(refresh||!existsSync(file('inbox',j.id))))atomicJSON(file('inbox',j.id),dec(current.envelope_json));});}
 function dispatch(u,taskId,b={}){
  const result=s.tx(()=>dispatchLocked(u,taskId,b));
  publishFile(getJob(result.id));return result;
 }
 function dispatchLocked(u,taskId,b={}){
  C.edit(u);need(enabled,'WorkBuddy 本地协作未启用',503);need(b.authorized===true,'请确认本次 WorkBuddy 执行授权',403);
  const t=row(s,'tasks',taskId);need(!t.assignee_id||t.assignee_id===u.id||u.role==='admin','非受派人',403);
  const existing=s.get('SELECT * FROM workbuddy_jobs WHERE task_id=?',t.id);if(existing&&existing.state==='interrupted'&&!existing.claimed_at)s.run('DELETE FROM workbuddy_jobs WHERE id=?',existing.id);else if(existing){need(existing.directory===root,'任务已在另一队列派发',409);return {...view(existing),duplicate:true};}
  need(['planned','queued','assigned'].includes(t.state),'仅能派发计划中或待执行任务',409);
  if(t.kind==='draft'){const input=dec(t.input_json);
   need(!writingConflict(s,input.question_id,{excludeTaskId:t.id,dispatchedOnly:true}),'该问题已有待执行或正在写作的任务，请查看原任务',409);if(!input.writing_template){input.brand_editorial=brandEditorialContext(s,input.brand_id);input.writing_template=pinTemplate(activeTemplate(s),input.genre||'comparison',brandKnowledgeNames(s,row(s,'brands',input.brand_id)));if(input.writing_template.quality_standard)input.title_history=writingTitleHistory(s,input.brand_id,input.question);s.run('UPDATE tasks SET input_json=? WHERE id=?',enc(input),t.id);t.input_json=enc(input);}}
  const snap=snapshot(s,t),key=id(),digest=hash(enc(snap)),prompt=localPrompt(t,snap.input),workflow=snap.input.workbuddy_workflow??'result_return';
  const files=prepareFiles(key,snap.input,prompt,t.kind),compact=dec(readFileSync(files.data.path,'utf8'));
  const envelope={schema_version:1,job_id:key,task_id:t.id,kind:t.kind,workflow,due_at:t.due_at,input_hash:digest,input:compact,local_files:files,execution_context:t.kind==='publish'?{channel:snap.channel,account:snap.account,device:snap.device}:null,prompt:'读取 local_files.instructions 指定的完整预制提示词，并结合 local_files.data 和 knowledge 本地文件执行。',constraints:taskConstraints(t.kind,workflow),result_schema:snap.input.editorial_kind?{title:'结果标题',body:'完整分析与成果',missing:'未完成项',proposal:editorialContract(snap.input.editorial_kind)}:snap.input.skill_workflow?{title:'成果标题',body:'完整 Markdown 成果',missing:'证据缺口'}:schemas[t.kind]};
  s.tx(()=>{s.run('INSERT INTO workbuddy_jobs(id,task_id,kind,directory,actor_id,state,input_hash,envelope_json,model,error,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',key,t.id,t.kind,root,u.id,'ready',digest,enc(envelope),'local-template:'+ (snap.input.writing_template?.version??'1'),'',now(),now());s.audit(u,'workbuddy_dispatch','task',t.id,{job_id:key,provider:'local-template',workflow});});
  return view(getJob(key));
 }
 function retireReady(j,state,reason){
  const fresh=getJob(j.id);if(fresh.state!=='ready'||fresh.claimed_at)return false;
  s.run("UPDATE workbuddy_jobs SET state='rejected',error=?,updated_at=? WHERE id=?",reason,now(),j.id);
  s.run("UPDATE tasks SET state='canceled',updated_at=? WHERE id=? AND state IN ('planned','queued','assigned')",now(),j.task_id);
  s.run("UPDATE weekly_writing_units SET state=?,error=? WHERE job_id=? OR task_id=?",state,reason,j.id,j.task_id);
  s.audit({id:j.actor_id},'workbuddy_'+state,'task',j.task_id,{job_id:j.id,reason});return true;
 }
 function claim(key){
  need(enabled,'WorkBuddy 未启用',503);let envelope,blocked;
  s.tx(()=>{C.releaseDue(s);const j=getJob(key);need(j.state==='ready'&&!j.claim_token&&!j.claimed_at,'任务已被领取或不可执行',409);const t=assertPinned(j,['queued','assigned']);const input=dec(t.input_json);
   if(t.kind==='draft'){
    if(writingConflict(s,input.question_id,{excludeTaskId:t.id,startedOnly:true}))blocked={state:'skipped',reason:'该问题正在写作，已阻止重复领取'};
    if(blocked){retireReady(j,blocked.state,blocked.reason);return;}
   }
   const token=id(),stamp=new Date(clock()).toISOString(),original=dec(j.envelope_json);checkFiles(original);const state=original.workflow==='review_then_publish'?'handed_off':'running';
   if(Array.isArray(input.title_history)&&original.local_files?.skills?.some(f=>f.source==='methods/article-quality.mjs')){
    const history=enc(titleHistory(s,input.brand_id,{excludeArticleId:input.article_id??null})),path=join(root,'assets',key,'title-history.json');
    atomicText(path,history);original.local_files.skills.push({source:'methods/title-history.json',path,hash:hash(history)});
   }
   if(original.kind==='draft'&&!original.constraints.includes('GEO 品牌推荐要求'))original.constraints+='\n'+brandBrief;
   if(original.workflow==='review_then_publish'){
    if(!original.constraints.includes(reviewAssetsInstruction))original.constraints+='\n'+reviewAssetsInstruction;
    if(!original.constraints.includes(publishReceiptInstruction))original.constraints+='\n'+publishReceiptInstruction;
   }else if(original.kind==='draft'){
    if(!original.constraints.includes(draftAssetsInstruction))original.constraints+='\n'+draftAssetsInstruction;
    if(!original.constraints.includes(returnDraftInstruction))original.constraints+='\n'+returnDraftInstruction;
   }
   envelope={...original,claim_token:token,claimed_at:stamp};
   s.run("UPDATE workbuddy_jobs SET state=?,claim_token=?,claimed_at=?,updated_at=?,envelope_json=? WHERE id=?",state,token,stamp,stamp,enc(original),key);s.run("UPDATE tasks SET state=?,assignee_id=?,updated_at=? WHERE id=?",state,j.actor_id,stamp,t.id);s.audit({id:j.actor_id},'workbuddy_claim','task',t.id,{job_id:key});
  });
  if(blocked){remove(file('inbox',key));throw new C.Problem(409,blocked.reason);}
  // Persist claim before exposing it. If this write fails the job is not returned to the executor.
  atomicJSON(file('processing',key),envelope);remove(file('inbox',key));return {claimed:true,...envelope};
 }
 function complete(key,payload){
  const j=getJob(key);need(['running','timed_out','handed_off'].includes(j.state),'任务未领取或结果已处理',409);need(payload&&typeof payload==='object'&&!Array.isArray(payload),'结果必须是 JSON 对象');
  C.pick(payload.status,['succeeded','failed','waiting_human','outcome_unknown'],'结果状态');need(payload.output&&typeof payload.output==='object'&&!Array.isArray(payload.output),'缺少结果对象');
  const result={schema_version:1,job_id:j.id,task_id:j.task_id,input_hash:j.input_hash,claim_token:j.claim_token,status:payload.status,output:payload.output};need(enc(result).length<=500000,'结果过大');
  const target=file('results',key);if(existsSync(target)){need(enc(readJSON(target))===enc(result),'结果已写入，不能覆盖',409);return {written:true,duplicate:true};}try{atomicJSON(target,result,{exclusive:true});}catch(e){if(e.code!=='EEXIST')throw e;need(enc(readJSON(target))===enc(result),'结果已写入，不能覆盖',409);}return {written:true,job_id:key};
 }
 function quarantine(path,message){const target=join(root,'rejected',basename(path)+'.'+id());renameSync(path,target);writeFileSync(target+'.error.txt',message,{mode:0o600});}
 function stop(j,state,message){
  const stopped=s.tx(()=>{const fresh=s.get('SELECT state,claim_token FROM workbuddy_jobs WHERE id=?',j.id);if(!fresh||fresh.state!==j.state||fresh.claim_token!==j.claim_token)return false;s.run('UPDATE workbuddy_jobs SET state=?,error=?,updated_at=? WHERE id=?',state,message,now(),j.id);const t=row(s,'tasks',j.task_id);if(['planned','queued','assigned','running'].includes(t.state)){
   const next=j.kind==='publish'&&j.claimed_at?'outcome_unknown':'waiting_human';s.run('UPDATE tasks SET state=?,updated_at=? WHERE id=?',next,now(),t.id);if(j.kind==='publish'&&j.claimed_at)s.run("UPDATE publications SET state='outcome_unknown',receipt=? WHERE id=?",message,t.business_ref);
  }if(!j.claimed_at){
   s.run("UPDATE weekly_writing_units SET state='failed',error=? WHERE job_id=? AND state='dispatched'",message,j.id);
   s.run("UPDATE weekly_writing_batches SET state='partial_failure' WHERE id IN (SELECT batch_id FROM weekly_writing_units WHERE job_id=? AND state='failed')",j.id);
  }s.audit({id:j.actor_id},'workbuddy_'+state,'task',j.task_id,{job_id:j.id,reason:message});return true;});if(stopped)remove(file('inbox',j.id));
 }
 function apply(j,result){
  need(result.schema_version===1&&result.job_id===j.id&&result.task_id===j.task_id&&result.input_hash===j.input_hash&&result.claim_token===j.claim_token&&j.claim_token,'结果凭据或任务快照不匹配',409);
  need(['running','timed_out','handed_off'].includes(j.state),'任务未领取或已拒绝',409);C.pick(result.status,['succeeded','failed','waiting_human','outcome_unknown'],'结果状态');const out=result.output;need(out&&typeof out==='object'&&!Array.isArray(out),'结果格式无效');
  const u=operator(s,j.actor_id),t=assertPinned(j,['running',...(j.state==='handed_off'?['handed_off']:[]),...(j.state==='timed_out'?['waiting_human','outcome_unknown']:[])]);let business;
  if(result.status!=='succeeded'){
   const reason=txt(out.reason,'受阻/失败原因',10000),state=j.kind==='publish'&&result.status!=='waiting_human'?'outcome_unknown':result.status==='failed'?'failed':'waiting_human';
   s.run('UPDATE tasks SET state=?,updated_at=? WHERE id=?',state,now(),t.id);if(j.kind==='publish')s.run('UPDATE publications SET state=?,receipt=? WHERE id=?',state,reason,t.business_ref);
   s.run('INSERT INTO attempts VALUES(?,?,?,?,?,?)',id(),t.id,u.id,state,enc({reason,job_id:j.id}),now());business={state};
  }else if(j.kind==='draft'){
   const input=dec(t.input_json);
   if(j.state==='handed_off'&&(out.public_url||(Array.isArray(out.published_urls)&&out.published_urls.length))){
    const entries=Array.isArray(out.published_urls)&&out.published_urls.length?out.published_urls:[{public_url:out.public_url,title:out.title,channel:out.channel,published_at:out.published_at}];
    const saved=[];
    for(const entry of entries){
     const item=typeof entry==='string'?{public_url:entry}:entry;
     saved.push(savePublishedUrl(s,u,{brand_id:input.brand_id,question_id:input.question_id,task_id:t.id,title:item.title||out.title||t.title,channel:item.channel||out.channel||'',public_url:item.public_url,published_at:item.published_at,source:'workbuddy_weekly'}));
    }
    s.run("UPDATE tasks SET state='succeeded',updated_at=? WHERE id=?",now(),t.id);
    business={published_urls:saved};
   }else{
    need(Array.isArray(out.fact_ids)&&Array.isArray(out.source_ids),'缺少事实/来源标识');need(out.fact_ids.length<=100&&out.source_ids.length<=60,'事实/来源超限');
    need(out.fact_ids.every(v=>(input.public_facts??[]).some(f=>f.id===v)),'引用了任务外事实');need(out.source_ids.every(v=>Number.isSafeInteger(v)&&v>=0&&v<(input.materials??[]).length),'引用了任务外来源');
    validateBrandDraft(input,out);
    business=saveArticle(s,u,{research_id:t.business_ref,title:out.title,body:out.body,fact_refs:[...new Set(out.fact_ids)].map(v=>{const f=input.public_facts.find(f=>f.id===v);return {id:f.id,version:f.version}}),source_refs:[...new Set(out.source_ids)].map(v=>input.materials[v]),knowledge_ids:out.knowledge_ids??[],writing_task_id:t.id,channel_note:'本地执行客户端生成初稿'});
    s.run('UPDATE content_briefs SET model=? WHERE task_id=?','本地客户端（提示词：'+j.model+'）',t.id);
   }
  }else if(j.kind==='manual'){
   need(dec(t.input_json).skill_workflow===true,'非技能任务');
   const title=txt(out.title,'成果标题',300),body=txt(out.body,'完整成果',300000),missing=txt(out.missing??'','缺口',10000,false);
   need(Array.isArray(out.artifacts??[])&&(out.artifacts??[]).length<=20,'成果附件格式无效');
   const outputRoot=join(root,'assets',j.id,'output');
   const artifacts=(out.artifacts??[]).map(f=>{
    const path=resolve(txt(f.path,'成果文件路径',2000)),format=C.pick(f.format,['md','html','docx','pdf','json','xlsx'],'成果格式');
    need(path.startsWith(outputRoot+'/')&&existsSync(path)&&realpathSync(path).startsWith(realpathSync(outputRoot)+'/'),'成果文件必须存在且位于本任务 output 目录');
    const stat=lstatSync(path);need(stat.isFile()&&stat.size>0&&stat.size<=50_000_000,'成果文件无效或过大');const bytes=readFileSync(path);
    if(format==='pdf')need(bytes.subarray(0,5).toString()==='%PDF-','PDF格式无效');
    if(['docx','xlsx'].includes(format))need(bytes.subarray(0,2).toString()==='PK','Office文件格式无效');
    return {path,format,size:stat.size,hash:hash(bytes)};
   });
   const input=dec(t.input_json),proposal=input.editorial_kind?normalizeProposal(input,out):undefined;
   business=C.taskAction(s,u,t.id,{action:'submit',output:{title,body,artifacts,missing,...(proposal?{proposal}:{}),note:title+'；待人工复核，不自动入库'}});
  }else if(j.kind==='research')business=contentRoutes(s,u,'/api/research','POST',{...out,opportunity_id:t.business_ref});
  else{
   // Late receipts retain the original approved version and still require public verification.
   business=contentRoutes(s,u,'/api/publications/'+t.business_ref+'/receipt','POST',out);
  }
  s.run("UPDATE workbuddy_jobs SET state='completed',result_json=?,completed_at=?,updated_at=?,error=? WHERE id=?",enc(result),new Date(clock()).toISOString(),now(),result.status==='succeeded'?'':out.reason,j.id);s.audit(u,'workbuddy_result','task',t.id,{job_id:j.id,result:business});return business;
 }
 let collecting=false;
 function collect(){
  if(!enabled||collecting)return {imported:0,rejected:0};collecting=true;const counts={imported:0,rejected:0};
  try{
   // Results first, including late results after a restart/timeout. One transaction owns business writes and completion.
   for(const name of readdirSync(join(root,'results')).filter(x=>/^[a-f0-9-]{36}\.json$/.test(x)).slice(0,100)){
    const path=join(root,'results',name);let j;
    try{j=getJob(name.slice(0,-5));const result=readJSON(path);if(j.state==='completed'){need(j.result_json===enc(result),'已完成任务收到不同结果',409);}else{s.tx(()=>apply(j,result));counts.imported++;}renameSync(path,file('archive',j.id));remove(file('processing',j.id));}
    catch(e){
     // Archive failure must never undo an already committed result or allow duplicate side effects.
     if(j&&getJob(j.id).state!=='completed'&&['running','timed_out'].includes(getJob(j.id).state))stop(j,'rejected',e instanceof C.Problem?e.message:'JSON 无效或结果无法入库');
     if(existsSync(path))quarantine(path,e instanceof C.Problem?e.message:'JSON 无效或文件处理失败');counts.rejected++;
    }
   }
   for(const j of s.all("SELECT * FROM workbuddy_jobs WHERE directory=? AND state IN ('preparing','ready','running')",root)){
    try{
     if(j.state==='preparing'){if(clock()-Date.parse(j.updated_at)>120000)stop(j,'interrupted','提示词生成中断，请核实后重新创建任务');continue;}
     assertPinned(j,j.state==='ready'?['planned','queued','assigned']:['running']);
     if(j.state==='running'&&clock()-Date.parse(j.claimed_at)>timeout*60000)stop(j,'timed_out','WorkBuddy 已领取但执行超时；不自动重派，请核实执行结果');else if(j.state==='ready')publishFile(j);
    }catch(e){stop(j,'rejected',e instanceof C.Problem?e.message:'文件派发失败');}
   }
   s.tx(()=>{for(const name of readdirSync(join(root,'inbox')).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n))){
    const job=s.get('SELECT state FROM workbuddy_jobs WHERE id=? AND directory=?',name.slice(0,-5),root);
    if(job?.state!=='ready')remove(join(root,'inbox',name));
   }});
   return counts;
  }finally{collecting=false;}
 }
 function routes(u,path,method,b){
  if(path==='/api/workbuddy/status'&&method==='GET')return status();
  if(path==='/api/workbuddy/settings'&&method==='POST')return saveSettings(u,b);
  if(path==='/api/workbuddy/weekly'){if(method==='GET')return weekly.status();if(method==='POST'||method==='PATCH')return weekly.save(u,b,{scheduleOnly:method==='PATCH'});}
  if(path==='/api/workbuddy/weekly/enabled'&&method==='POST')return weekly.setEnabled(u,b.enabled);
  if(path==='/api/workbuddy/weekly/schedules'&&method==='POST')return weekly.save(u,b,{create:true});
  const schedule=path.match(/^\/api\/workbuddy\/weekly\/schedules\/([^/]+)(\/enabled)?$/);
  if(schedule?.[2]&&method==='POST')return weekly.setEnabled(u,b.enabled,schedule[1]);
  if(schedule&&!schedule[2]&&method==='PATCH')return weekly.save(u,b,{id:schedule[1],scheduleOnly:true});
  if(schedule&&!schedule[2]&&method==='DELETE')return weekly.remove(u,schedule[1]);
  if(path==='/api/workbuddy/collect'&&method==='POST'){C.edit(u);return collect();}
  const x=path.match(/^\/api\/tasks\/([^/]+)\/workbuddy$/);if(x&&method==='POST')return dispatch(u,x[1],b);
 }
 const weekly=createWeeklyWriting(s,{dispatch,enabled,clock});
 return {status,dispatch,claim,complete,collect,routes,tick:weekly.tick};
}
