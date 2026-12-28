import {schedulerFor} from './scheduler.mjs';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {judgeNext} from './answer-judge.mjs';
import * as C from './core.mjs';
import {createBatch,submitSample} from './monitor.mjs';
import {platforms,importPrepared} from './web-sampling/adapter.mjs';
import {browserCommand} from './web-sampling/dom-capture.mjs';
import {API_PLATFORMS,executeApiSample,YUANBAO_API_SOURCE,YUANBAO_SEARCH_VERSIONS,yuanbaoApiModel,yuanbaoSearchVersion} from './api-monitor.mjs';

const execute=promisify(execFile);
export function monitorPlatforms(locale){
 return /^zh(?:-|$)/i.test(locale)?chinesePlatforms:internationalPlatforms;
}
const chinesePlatforms=['doubao','chatgpt','deepseek','yuanbao','qwen','gemini','claude','grok','perplexity','copilot'];
const internationalPlatforms=['chatgpt','claude','google-ai-overview','gemini','perplexity','grok','qwen','deepseek','dola','copilot'];
const platformName=id=>platforms[id].label??platforms[id].name;
const schema=`
CREATE TABLE IF NOT EXISTS web_monitor_config(singleton INTEGER PRIMARY KEY CHECK(singleton=1),config_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS web_monitor_runs(id TEXT PRIMARY KEY,idem_key TEXT UNIQUE NOT NULL,plan_hash TEXT NOT NULL,config_json TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,canceled_at TEXT);
CREATE TABLE IF NOT EXISTS web_monitor_units(id TEXT PRIMARY KEY,run_id TEXT NOT NULL REFERENCES web_monitor_runs(id),task_id TEXT UNIQUE NOT NULL REFERENCES tasks(id),platform TEXT NOT NULL,state TEXT NOT NULL,output_dir TEXT NOT NULL,answer_id TEXT,error TEXT NOT NULL DEFAULT '',started_at TEXT,finished_at TEXT,owner_pid INTEGER);
CREATE INDEX IF NOT EXISTS web_monitor_pending ON web_monitor_units(state,run_id);
CREATE INDEX IF NOT EXISTS web_monitor_run_platform_state ON web_monitor_units(run_id,state,platform);
CREATE INDEX IF NOT EXISTS web_monitor_platform_started ON web_monitor_units(platform,started_at);
`;

export function createWebMonitor(s,{directory,enabled=false,executor=null,apiExecutor=null,judge=null,modelSettings=null,yuanbaoSearchKey='',fetchImpl=globalThis.fetch,minIntervalMs=15000,clock=()=>Date.now()}={}){
 const scheduler=schedulerFor(s,clock);
 const searchKey=()=>modelSettings?.resolveYuanbaoSearchKey?.()||yuanbaoSearchKey;
 const monitorConfig=platform=>modelSettings?.resolveMonitorProvider?.(API_PLATFORMS[platform]?.provider)??null;
 const yuanbaoSetupHint=resolved=>!searchKey()?'请在系统设置中配置元宝搜索 API Key。':!resolved?'元宝搜索 Key 已配置。采集回答还需要在系统设置中填写腾讯混元模型 API Key。':'';
 function modelFor(platform){
  const meta=API_PLATFORMS[platform];
  return {provider:meta.provider,model:meta.monitorModel||monitorConfig(platform)?.model||platform};
 }
 s.db.exec(schema);
 const root=resolve(directory??'.local/web-monitor'),cli=fileURLToPath(new URL('./web-sampling/cli.mjs',import.meta.url));
 const installed=existsSync(fileURLToPath(new URL('./web-sampling/node_modules/@jackwener/opencli/package.json',import.meta.url)));
 let closed=false,lastCheck=null,judgeBusy=null,judgeBackoffUntil=0;
 const runningUnits=new Map(),runningWebPlatforms=new Set();
 const config=()=>({...{profile:'',interval_ms:60000,web_concurrency:3,api_concurrency:5},...C.dec(s.get('SELECT config_json FROM web_monitor_config WHERE singleton=1')?.config_json??'{}')});
 const actor=id=>{const u=s.get('SELECT * FROM users WHERE id=? AND active=1',id);C.need(u,'执行用户已停用',403);C.edit(u);return u;};
 const taskPackage=id=>{const t=C.row(s,'tasks',id);return {schema_version:1,task_id:t.id,kind:t.kind,business_ref:t.business_ref,execution_mode:t.mode,input:C.dec(t.input_json),due_at:t.due_at};};
 const validChannel=v=>C.pick(v??'web',['web','api'],'采集方式');
 const validAnswerMode=v=>C.pick(v??'default',['default','fast','thinking'],'回答模式');

 function preview(b={},locale='zh-CN'){
  const allowed=monitorPlatforms(locale);
  const channel=validChannel(b.channel);
  const answerMode=validAnswerMode(b.answer_mode);
  const selected=b.platforms??[allowed[0]];C.need(Array.isArray(selected)&&selected.length>0&&selected.length<=allowed.length&&new Set(selected).size===selected.length&&selected.every(x=>allowed.includes(x)),'请选择有效且不重复的采样平台');
  const rounds=Number(b.rounds??1);C.need(Number.isInteger(rounds)&&rounds>=1&&rounds<=5,'采样轮次须为 1–5');
  let questions=C.currentQuestions(s).filter(q=>q.status==='active');
  if(b.question_ids?.length){C.need(Array.isArray(b.question_ids)&&new Set(b.question_ids).size===b.question_ids.length,'问题选择无效');const ids=new Set(b.question_ids);questions=questions.filter(q=>ids.has(q.id));C.need(questions.length===ids.size,'所选问题已停用或不在问题库',409);}
  const items=questions.map(q=>({id:q.id,version:q.current_version,brand_id:q.brand_id,question:q.text,kind:q.kind})).sort((a,b)=>a.id.localeCompare(b.id));
  const total=items.length*selected.length*rounds;C.need(total<=10000,'本地单批最多 10000 个单元，请缩小范围');
  const snapshot={items,locale,platforms:selected,rounds,channel,answer_mode:answerMode};
  if(channel==='api'&&selected.includes('yuanbao'))snapshot.yuanbao_search_version=yuanbaoSearchVersion(b.yuanbao_search_version);
  return {...snapshot,total,count:items.length,hash:C.hash(C.enc(snapshot))};
 }

 function unitFromRow(row){
  const {task_state,input_json,evidence_url,brand_name,...unit}=row;
  const input=C.dec(input_json);
  const channel=input.channel??(input.source_type==='api'?'api':'web');
  const checkDisk=channel!=='api'&&unit.state!=='queued';
  return {...unit,state:unit.answer_id&&task_state==='succeeded'?'succeeded':unit.state,question:input.question,question_version:input.question_version,brand_id:input.brand_id,brand_name:brand_name??undefined,round:input.round,channel,answer_mode:input.answer_mode??'default',conversation_url:evidence_url??'',has_screenshot:checkDisk&&existsSync(join(unit.output_dir,'capture','page.png')),has_raw:checkDisk&&existsSync(join(unit.output_dir,'capture','raw.json'))};
 }

 function summarizeRun(run,countRows,units=null){
  const counts={queued:0,running:0,review_required:0,succeeded:0,failed:0,canceled:0};
  let total=0;
  for(const x of countRows){const n=Number(x.n??1);counts[x.state]=(counts[x.state]??0)+n;total+=n;}
  const processed=total-counts.queued-counts.running;
  return {...run,config:C.dec(run.config_json),counts,total,processed,progress:total?Math.round(processed/total*100):0,state:run.canceled_at?'canceled':counts.running?'running':counts.queued?'queued':'completed',...(units?{units}:{})};
 }

 function readRun(id,detail=true){
  const run=C.row(s,'web_monitor_runs',id);
  if(detail){
   const units=s.all(`SELECT w.*,t.state AS task_state,t.input_json,a.evidence_url,b.name AS brand_name
    FROM web_monitor_units w
    JOIN tasks t ON t.id=w.task_id
    LEFT JOIN answers a ON a.id=w.answer_id
    LEFT JOIN brands b ON b.id=json_extract(t.input_json,'$.brand_id')
    WHERE w.run_id=? ORDER BY w.rowid`,id).map(unitFromRow);
   return summarizeRun(run,units,units);
  }
  const rows=s.all(`SELECT CASE WHEN w.answer_id IS NOT NULL AND t.state='succeeded' THEN 'succeeded' ELSE w.state END AS state,COUNT(*) AS n
   FROM web_monitor_units w JOIN tasks t ON t.id=w.task_id WHERE w.run_id=? GROUP BY 1`,id);
  return summarizeRun(run,rows);
 }

 function runs(){
  const runRows=s.all('SELECT * FROM web_monitor_runs ORDER BY created_at DESC,rowid DESC LIMIT 30');
  if(!runRows.length)return [];
  const placeholders=runRows.map(()=>'?').join(',');
  const byRun=new Map();
  for(const row of s.all(`SELECT w.run_id,CASE WHEN w.answer_id IS NOT NULL AND t.state='succeeded' THEN 'succeeded' ELSE w.state END AS state,COUNT(*) AS n
   FROM web_monitor_units w JOIN tasks t ON t.id=w.task_id WHERE w.run_id IN (${placeholders}) GROUP BY w.run_id,2`,...runRows.map(r=>r.id))){
   if(!byRun.has(row.run_id))byRun.set(row.run_id,[]);
   byRun.get(row.run_id).push(row);
  }
  return runRows.map(r=>summarizeRun(r,byRun.get(r.id)??[]));
 }

 function status(locale='zh-CN'){
  const allowed=monitorPlatforms(locale);
  const counts=s.all(`SELECT q.brand_id, COUNT(*) AS total FROM questions q
   WHERE q.status='active' AND NOT EXISTS (
    SELECT 1 FROM question_deletions d WHERE d.question_id=q.id
   ) GROUP BY q.brand_id`);
  const active_by_brand=Object.fromEntries(counts.map(row=>[row.brand_id,row.total]));
  const platformList=allowed.map(id=>{
   const apiMeta=API_PLATFORMS[id];
   if(!apiMeta)return {id,name:platformName(id),enabled:true,api_supported:false,api_configured:false,api_web_search:false};
   const resolved=monitorConfig(id);
   return {
    id,
    name:platforms[id].name+' 网页',
    enabled:true,
    verification:'answer_verified',
    api_supported:true,
    api_provider:apiMeta.provider,
    api_configured:Boolean(apiExecutor||(resolved&&(id!=='yuanbao'||searchKey()))),
    api_model:resolved?(apiMeta.monitorModel||resolved.model):'',
    api_web_search:apiMeta.webSearch,
    api_note:apiMeta.note,
    ...(id==='yuanbao'?{api_search_versions:YUANBAO_SEARCH_VERSIONS,api_search_default:yuanbaoSearchVersion(),api_setup_hint:yuanbaoSetupHint(resolved)}:{}),
   };
  });
  return {
   active_by_brand,
   enabled,
   installed:installed||Boolean(executor),
   config:config(),
   default_platforms:[allowed[0]],
   channels:['web','api'],
   answer_modes:['default','fast','thinking'],
   api_ready_platforms:platformList.filter(p=>p.api_configured).map(p=>p.id),
   platforms:platformList,
   last_check:lastCheck,
   running:runningUnits.size>0||Boolean(judgeBusy),
   runs:runs()
  };
 }

 async function connection(){
  C.need(enabled,'当前服务未启用网页采样执行器',503);C.need(installed||executor,'请按 README 安装网页采样依赖',503);
  if(executor)return {profiles:[{contextId:config().profile||'TEST-profile',connected:true}],profile:config().profile||'TEST-profile'};
  const result=await browserCommand('', ['profile','list']),profiles=(result.profiles??[]).filter(p=>p.connected);
  const wanted=config().profile,chosen=wanted?profiles.find(p=>[p.contextId,p.alias].includes(wanted)):profiles.length===1?profiles[0]:null;
  C.need(chosen,profiles.length?'检测到多个浏览器，请在采样设置中选择连接配置':'OpenCLI 扩展未连接，请打开 Chrome 并检查扩展面板',503);
  return {profiles,profile:chosen.contextId};
 }

 async function check(u){C.edit(u);try{const result=await connection();lastCheck={ok:true,...result,checked_at:C.now(),message:'浏览器已连接；平台登录在每条采样前检查'};}catch(e){lastCheck={ok:false,profiles:[],checked_at:C.now(),message:e.message};}return lastCheck;}

 function apiSourceConfig(plan,platform){
  const apiMeta=API_PLATFORMS[platform];
  const resolved=monitorConfig(platform);
  const suffix=plan.answer_mode==='default'?'':plan.answer_mode==='thinking'?' · 专家思考':' · 快速';
  const model=apiMeta.monitorModel||resolved?.model||platforms[platform].name+' API';
  const version=platform==='yuanbao'?plan.yuanbao_search_version:null;
  return {
   platform:version?YUANBAO_API_SOURCE:platforms[platform].name,
   source_type:'api',
   network_mode:apiMeta.webSearch?'web_enabled':'web_disabled',
   model:((version?yuanbaoApiModel(model,version):model)+suffix).slice(0,100),
   locale:plan.locale,
   session_mode:'new'
  };
 }

 function webSourceConfig(plan,platform){
  const suffix=plan.answer_mode==='default'?'':plan.answer_mode==='thinking'?' · 专家思考':' · 快速';
  return {
   platform:platforms[platform].name,
   source_type:'client',
   network_mode:'web_enabled',
   model:platforms[platform].name+' 网页'+suffix,
   locale:plan.locale,
   session_mode:'new'
  };
 }

 async function start(u,b,locale='zh-CN'){
  const allowed=monitorPlatforms(locale);
  C.edit(u);C.need(typeof b.idem_key==='string'&&b.idem_key.length>=8&&b.idem_key.length<=160,'缺少批次操作标识');
  const old=s.get('SELECT id,plan_hash FROM web_monitor_runs WHERE idem_key=?',b.idem_key);if(old){C.need(old.plan_hash===b.snapshot_hash,'操作标识已用于其他范围',409);return {id:old.id,reused:true};}
  const channel=validChannel(b.channel);
  let connected={profile:config().profile};
  if(channel==='web'){
   connected=await connection();
  }else{
   C.need(enabled,'当前服务未启用监测执行器',503);
   const selected=b.platforms??[allowed[0]];
   C.need(Array.isArray(selected)&&selected.length>0&&selected.length<=allowed.length&&new Set(selected).size===selected.length&&selected.every(x=>allowed.includes(x)),'请选择有效且不重复的采样平台');
   const webOnly=selected.filter(p=>!API_PLATFORMS[p]);
   C.need(!webOnly.length,'以下平台仅支持网页采集：'+webOnly.map(platformName).join('、'));
   if(!apiExecutor&&selected.includes('yuanbao')){
    const hint=yuanbaoSetupHint(monitorConfig('yuanbao'));
    C.need(!hint,hint,400);
   }
   const missing=selected.filter(p=>!apiExecutor&&!monitorConfig(p));
   C.need(!missing.length,'以下平台尚未配置官方 API 密钥：'+missing.map(p=>platforms[p].name).join('、')+'。请前往「工作区设置 → 系统设置」添加，或切回真实网页端。',400);
  }
  return s.tx(()=>{
   const plan=preview(b,locale);C.need(plan.count>0,'没有已启用问题');C.need(plan.hash===b.snapshot_hash,'问题范围或版本已改变，请重新选择',409);
   C.need(!s.get("SELECT 1 FROM web_monitor_units WHERE state IN ('queued','running') LIMIT 1"),'已有监测任务正在执行，请先等待或取消',409);
   const key=C.id(),cfg={...config(),locale,profile:connected.profile,platforms:plan.platforms,rounds:plan.rounds,channel:plan.channel,answer_mode:plan.answer_mode};
   if(plan.yuanbao_search_version)cfg.yuanbao_search_version=plan.yuanbao_search_version;
   s.run('INSERT INTO web_monitor_runs VALUES(?,?,?,?,?,?,NULL)',key,b.idem_key,plan.hash,C.enc(cfg),u.id,C.now());
   const brands=[...new Set(plan.items.map(q=>q.brand_id))],chunkSize=Math.min(50,Math.floor(200/(plan.platforms.length*plan.rounds)));
   const titlePrefix=plan.channel==='api'?'官方 API 监测 · ':'网页监测 · ';
   const sources=plan.platforms.map(p=>plan.channel==='api'?apiSourceConfig(plan,p):webSourceConfig(plan,p));
   for(const brand_id of brands){const qs=plan.items.filter(q=>q.brand_id===brand_id);for(let i=0;i<qs.length;i+=chunkSize){
    const batch=createBatch(s,u,{title:titlePrefix+plan.platforms.map(platformName).join(' / '),brand_id,questions:qs.slice(i,i+chunkSize).map(q=>q.id),sources,rounds:plan.rounds,mode:'ai_assisted'});
    for(const task of s.all('SELECT id,input_json FROM tasks WHERE business_ref=? ORDER BY rowid',batch.id)){
     const taskInput=C.dec(task.input_json);
     const p=taskInput.platform===YUANBAO_API_SOURCE?'yuanbao':plan.platforms.find(p=>platforms[p].name===taskInput.platform);
     taskInput.channel=plan.channel;
     taskInput.answer_mode=plan.answer_mode;
     s.run('UPDATE tasks SET input_json=? WHERE id=?',C.enc(taskInput),task.id);
     const unit=C.id();
     s.run('INSERT INTO web_monitor_units(id,run_id,task_id,platform,state,output_dir) VALUES(?,?,?,?,?,?)',unit,key,task.id,p,'queued',join(root,unit));
    }
   }}
   s.audit(u,'start','web_monitor_run',key,{total:plan.total,platforms:plan.platforms,channel:plan.channel,answer_mode:plan.answer_mode});return {id:key,reused:false,total:plan.total};
  });
 }

 function cancel(u,key){C.edit(u);const run=readRun(key);const out=s.tx(()=>{
  C.need(run.counts.queued+run.counts.running>0,'没有正在执行或排队的任务',409);
  for(const unit of run.units.filter(x=>['queued','running'].includes(x.state))){const t=C.row(s,'tasks',unit.task_id);if(t.state==='running')C.taskAction(s,u,t.id,{action:'wait',output:{reason:'网页监测已取消，正在处理的网页结果可能仍会返回'}});else if(['queued','planned','assigned','waiting_human'].includes(t.state))C.taskAction(s,u,t.id,{action:'cancel'});s.run("UPDATE web_monitor_units SET state='canceled',error=?,finished_at=? WHERE id=?",unit.state==='running'?'已停止回收；网页可能已收到问题，核对后再处理':'已取消，未发送',C.now(),unit.id);}
  s.run('UPDATE web_monitor_runs SET canceled_at=? WHERE id=?',C.now(),key);s.audit(u,'cancel','web_monitor_run',key);return readRun(key);
 });
 for(const entry of runningUnits.values())if(entry.runId===key)entry.controller?.abort?.();
 return out;}

 function retry(u,key,unitId=null){
  C.edit(u);C.need(enabled,'当前服务未启用监测执行器',503);
  return s.tx(()=>{
   const run=C.row(s,'web_monitor_runs',key),creator=actor(run.created_by);
   C.need(!s.get("SELECT 1 FROM web_monitor_units WHERE run_id<>? AND state IN ('queued','running') LIMIT 1",key),'已有监测任务正在执行，请先等待或取消',409);
   const units=s.all(`SELECT w.*,t.state AS task_state FROM web_monitor_units w JOIN tasks t ON t.id=w.task_id
    WHERE w.run_id=? AND w.state='failed' AND w.answer_id IS NULL
    AND t.state IN ('failed','waiting_human','queued')
    AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.task_id=t.id)
    AND (? IS NULL OR w.id=?)`,key,unitId,unitId);
   C.need(units.length,'没有可重试的失败监测任务',409);
   for(const unit of units){
    if(unit.task_state!=='queued')C.taskAction(s,creator,unit.task_id,{action:'retry',output:{previous_error:unit.error,requested_by:u.id}});
    s.run("UPDATE web_monitor_units SET state='queued',error='',finished_at=NULL,owner_pid=NULL,output_dir=? WHERE id=?",join(root,unit.id,C.id()),unit.id);
    s.audit(u,'retry','web_monitor_unit',unit.id,{previous_error:unit.error});
   }
   s.run('UPDATE web_monitor_runs SET canceled_at=NULL WHERE id=?',key);
   return {id:key,retried:units.length};
  });
 }

 async function defaultExecute({task,profile,answerMode='default'}){
  return withCaptureDirectory(async directory=>{
   const taskFile=join(directory,'task.json'),capture=join(directory,'capture');
   writeFileSync(taskFile,C.enc(task),{flag:'wx',mode:0o600});
   await execute(process.execPath,[cli,'collect','--temporary','--task-file',taskFile,'--out',capture,'--profile',profile,'--timeout','180',...(answerMode&&answerMode!=='default'?['--answer-mode',answerMode]:[])],{timeout:600000,maxBuffer:2_000_000});
   const rawPath=join(capture,'raw.json');
   return {prepared:JSON.parse(readFileSync(join(capture,'prepared.json'),'utf8')),rawBytes:readFileSync(rawPath),rawPath};
  });
 }

 async function work(unit,signal=null){
  const run=C.row(s,'web_monitor_runs',unit.run_id),cfg=C.dec(run.config_json);let u;
  const channel=cfg.channel??'web',answerMode=cfg.answer_mode??'default';
  try{
   u=actor(run.created_by);const task=taskPackage(unit.task_id),q=s.get('SELECT status,current_version FROM questions WHERE id=? AND NOT EXISTS (SELECT 1 FROM question_deletions d WHERE d.question_id=questions.id)',task.input.question_id);
   C.need(q?.status==='active'&&q.current_version===task.input.question_version,'问题已停用、删除或改版，本单元未发送',409);
   C.need(C.row(s,'tasks',unit.task_id).state==='queued','原采样任务已被处理或取消',409);
   C.taskAction(s,u,unit.task_id,{action:'start'});
   let answer;
   if(channel==='api'){
    const providerCfg=monitorConfig(unit.platform);
    const yuanbaoVersion=cfg.yuanbao_search_version??null;
    if(!apiExecutor&&unit.platform==='yuanbao'&&yuanbaoVersion){
     const hint=yuanbaoSetupHint(providerCfg);
     C.need(!hint,hint,400);
    }
    const receipt=await scheduler.execute(modelFor(unit.platform),()=>apiExecutor
     ? apiExecutor({task,platform:unit.platform,answerMode,config:providerCfg,signal,yuanbaoVersion})
     : executeApiSample({platform:unit.platform,config:providerCfg,question:task.input.question,answerMode,fetchImpl,signal,yuanbaoVersion,yuanbaoSearchKey:searchKey()}));
    if(closed||C.row(s,'web_monitor_units',unit.id).state==='canceled')return;
    u=actor(run.created_by);
    C.need(receipt?.search_requested==='yes'&&receipt.search_observed==='yes',
     platforms[unit.platform].name+' API 未确认联网搜索，本次回答未计入监测，请重试或检查模型配置',502);
    answer=submitSample(s,u,unit.task_id,receipt);
   }else{
    const result=await (executor??defaultExecute)({task,directory:unit.output_dir,profile:cfg.profile,platform:unit.platform,answerMode});
    if(closed||C.row(s,'web_monitor_units',unit.id).state==='canceled')return;
    u=actor(run.created_by);
    const api=async(path,method='GET',body)=>method==='GET'?taskPackage(unit.task_id):submitSample(s,u,unit.task_id,{
     ...body,
     // Only compact the receipt after importPrepared verifies the original bytes.
     citations:body.citations.map(({url})=>({url})),
     evidence_note:JSON.stringify({...JSON.parse(body.evidence_note),raw_path:'',screenshot:null})
    });
    answer=await importPrepared({api,task,prepared:result.prepared,rawBytes:result.rawBytes,rawPath:result.rawPath??''});
   }
   s.run("UPDATE web_monitor_units SET state='review_required',answer_id=?,finished_at=? WHERE id=?",answer.id,C.now(),unit.id);
   s.audit(u,'capture','web_monitor_unit',unit.id,{answer_id:answer.id,channel,answer_mode:answerMode});
  }catch(e){
   if(closed||C.row(s,'web_monitor_units',unit.id).state==='canceled')return;
   const message=(String(e.stderr||e.message||'采样失败')).slice(-5000),t=C.row(s,'tasks',unit.task_id);
   if(channel==='api'&&e.status===429&&t.state==='running'){
    s.tx(()=>{
     s.run("UPDATE web_monitor_units SET state='queued',error=?,owner_pid=NULL WHERE id=?",'模型限流，等待自动恢复',unit.id);
     s.run("UPDATE tasks SET state='queued',updated_at=? WHERE id=?",C.now(),unit.task_id);
     s.audit({id:run.created_by},'deferred','web_monitor_unit',unit.id,{channel,retry_after:e.retryAfter});
    });
    return;
   }
   s.tx(()=>{s.run("UPDATE web_monitor_units SET state='failed',error=?,finished_at=? WHERE id=?",message,C.now(),unit.id);if(['queued','running','assigned'].includes(t.state)){s.run("UPDATE tasks SET state='failed',updated_at=? WHERE id=?",C.now(),unit.task_id);s.run('INSERT INTO attempts VALUES(?,?,?,?,?,?)',C.id(),unit.task_id,run.created_by,'failed',C.enc({reason:message,auto_retry:false}),C.now());}s.audit({id:run.created_by},'failed','web_monitor_unit',unit.id,{reason:message,channel});});
  }
 }

 async function tick(){
  let judgePromise=null;
  if(!closed&&enabled&&judge&&!judgeBusy&&judge.status?.().enabled!==false&&clock()>=judgeBackoffUntil){
   judgeBusy=judgeNext(s,judge,{onDefer(err){judgeBackoffUntil=clock()+(err?.status===429?15000:60000);}}).catch(()=>false).finally(()=>{judgeBusy=null;});
   judgePromise=judgeBusy;
  }
  if(closed||!enabled)return judgePromise;
  const candidates=s.all(`SELECT u.*,r.config_json AS run_config
   FROM web_monitor_units u
   JOIN (
    SELECT u2.run_id,u2.platform,MIN(u2.rowid) AS first_rowid
    FROM web_monitor_units u2
    JOIN web_monitor_runs r2 ON r2.id=u2.run_id
    WHERE u2.state='queued' AND r2.canceled_at IS NULL
    GROUP BY u2.run_id,u2.platform
   ) picked ON u.rowid=picked.first_rowid
   JOIN web_monitor_runs r ON r.id=u.run_id
   LEFT JOIN (SELECT run_id,MAX(started_at) last_pick FROM web_monitor_units GROUP BY run_id) history ON history.run_id=r.id
   ORDER BY history.last_pick,r.created_at,u.rowid`);
  if(!candidates.length)return judgePromise;

  const currentConfig=config();
  let webRunning=0,apiRunning=0;
  for(const entry of runningUnits.values()){
   if(entry.channel==='api')apiRunning++;else webRunning++;
  }
  const dbRunningWeb=new Set(s.all("SELECT u.id,u.platform FROM web_monitor_units u JOIN web_monitor_runs r ON r.id=u.run_id WHERE u.state='running'").filter(row=>{
   const entry=runningUnits.get(row.id);
   return !entry||entry.channel==='web';
  }).map(r=>r.platform));
  const lastByPlatform=new Map(s.all(`SELECT u.platform,COALESCE(json_extract(r.config_json,'$.channel'),'web') AS channel,MAX(u.started_at) AS last_started
   FROM web_monitor_units u JOIN web_monitor_runs r ON r.id=u.run_id
   WHERE u.started_at IS NOT NULL GROUP BY u.platform,2`).map(r=>[r.platform+'\0'+r.channel,r.last_started]));
  const nowMs=clock();

  let picked=null;
  for(const candidate of candidates){
   const runCfg=C.dec(candidate.run_config);
   const ch=runCfg.channel??'web';
   const interval=Number(runCfg.interval_ms??currentConfig.interval_ms);
   if(ch==='api'){
    const limit=Number(runCfg.api_concurrency??currentConfig.api_concurrency??5);
    if(apiRunning>=limit)continue;
    const availability=scheduler.inspect(modelFor(candidate.platform));
    if(availability.state!=='ready'||availability.waiting)continue;
    const last=lastByPlatform.get(candidate.platform+'\0api');
    const cooldown=Math.min(interval,500);
    if(last&&nowMs-Date.parse(last)<cooldown)continue;
    picked={unit:candidate,channel:'api'};break;
   }else{
    const limit=Number(runCfg.web_concurrency??currentConfig.web_concurrency??3);
    if(webRunning>=limit)continue;
    if(runningWebPlatforms.has(candidate.platform)||dbRunningWeb.has(candidate.platform))continue;
    const last=lastByPlatform.get(candidate.platform+'\0web');
    if(last&&nowMs-Date.parse(last)<interval)continue;
    picked={unit:candidate,channel:'web'};break;
   }
  }
  if(!picked)return judgePromise;

  const claimed=s.tx(()=>{
   if(picked.channel==='web'&&s.get("SELECT 1 FROM web_monitor_units WHERE state='running' AND platform=? LIMIT 1",picked.unit.platform)){
    const runningOnPlatform=s.all("SELECT id FROM web_monitor_units WHERE state='running' AND platform=?",picked.unit.platform);
    if(runningOnPlatform.some(r=>(runningUnits.get(r.id)?.channel??'web')==='web'))return false;
   }
   return s.run("UPDATE web_monitor_units SET state='running',error='',started_at=?,owner_pid=? WHERE id=? AND state='queued'",new Date(clock()).toISOString(),process.pid,picked.unit.id).changes===1;
  });
  if(!claimed)return judgePromise;

  if(picked.channel==='web')runningWebPlatforms.add(picked.unit.platform);
  const controller=new AbortController();
  const promise=work(picked.unit,controller.signal).finally(()=>{
   runningUnits.delete(picked.unit.id);
   if(picked.channel==='web'){
    const stillRunning=[...runningUnits.values()].some(e=>e.channel==='web'&&e.platform===picked.unit.platform);
    if(!stillRunning)runningWebPlatforms.delete(picked.unit.platform);
   }
  });
  runningUnits.set(picked.unit.id,{runId:picked.unit.run_id,platform:picked.unit.platform,channel:picked.channel,controller,promise});
  return promise;
 }

 // A dead process may already have sent its question; preserve files and never resend it automatically.
 if(enabled)for(const unit of s.all("SELECT * FROM web_monitor_units WHERE state='running'")){
  let alive=false;try{if(unit.owner_pid){process.kill(unit.owner_pid,0);alive=true;}}catch{}
  if(!alive){s.run("UPDATE web_monitor_units SET state='failed',error='上次服务执行中断；网页结果未知，请核对，未自动重发',finished_at=? WHERE id=?",C.now(),unit.id);s.run("UPDATE tasks SET state='waiting_human',updated_at=? WHERE id=? AND state='running'",C.now(),unit.task_id);}
 }

 async function routes(u,path,method,b,locale='zh-CN'){
  if(path.startsWith('/api/web-monitor/'))C.need(/^[a-z]{2,3}(-[a-zA-Z]{2,8})*$/.test(locale)&&locale.length<=32,'语言代码无效');
  if(path==='/api/web-monitor/status'&&method==='GET')return status(locale);
  if(path==='/api/web-monitor/check'&&method==='POST')return check(u);
  if(path==='/api/web-monitor/settings'&&method==='POST'){
   C.role(u,'admin');
   const prev=config();
   const interval=Number(b.interval_ms),profile=C.txt(b.profile??'','浏览器配置',100,false);
   C.need(Number.isSafeInteger(interval)&&interval>=minIntervalMs&&interval<=3600000,'任务间隔须为 15 秒–60 分钟');
   C.need(!profile||/^[a-zA-Z0-9_-]+$/.test(profile),'浏览器配置标识无效');
   const webConcurrency=b.web_concurrency===undefined?prev.web_concurrency:Number(b.web_concurrency);
   const apiConcurrency=b.api_concurrency===undefined?prev.api_concurrency:Number(b.api_concurrency);
   C.need(Number.isInteger(webConcurrency)&&webConcurrency>=1&&webConcurrency<=5,'网页端并发数须为 1–5');
   C.need(Number.isInteger(apiConcurrency)&&apiConcurrency>=1&&apiConcurrency<=10,'API 并发数须为 1–10');
   s.run('INSERT INTO web_monitor_config VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET config_json=excluded.config_json',C.enc({profile,interval_ms:interval,web_concurrency:webConcurrency,api_concurrency:apiConcurrency}));
   s.audit(u,'settings','web_monitor_config','1');return status(locale);
  }
  if(path==='/api/web-monitor/preview'&&method==='POST'){C.edit(u);return preview(b,locale);}
  if(path==='/api/web-monitor/runs'){if(method==='GET')return runs();if(method==='POST')return start(u,b,locale);}
  let match=path.match(/^\/api\/web-monitor\/runs\/([a-f0-9-]{36})(?:\/(cancel|retry))?$/);
  if(match){if(method==='GET'&&!match[2])return readRun(match[1]);if(method==='POST'&&match[2]==='cancel')return cancel(u,match[1]);if(method==='POST'&&match[2]==='retry')return retry(u,match[1]);}
  match=path.match(/^\/api\/web-monitor\/units\/([a-f0-9-]{36})\/retry$/);
  if(match&&method==='POST'){C.edit(u);const unit=C.row(s,'web_monitor_units',match[1]);return retry(u,unit.run_id,unit.id);}
  match=path.match(/^\/api\/web-monitor\/units\/([a-f0-9-]{36})\/(raw|screenshot)$/);
  if(match&&method==='GET'){const unit=C.row(s,'web_monitor_units',match[1]),file=resolve(unit.output_dir,'capture',match[2]==='raw'?'raw.json':'page.png');C.need(file.startsWith(root+sep)&&existsSync(file),'证据文件不存在',404);return new Response(readFileSync(file),{headers:{'Content-Type':match[2]==='raw'?'application/json; charset=utf-8':'image/png','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});}
 }

 return {routes,tick,status,isBusy:()=>runningUnits.size>0||Boolean(judgeBusy),async close(){closed=true;for(const entry of runningUnits.values())entry.controller?.abort?.();await Promise.allSettled([judgeBusy,...[...runningUnits.values()].map(x=>x.promise)].filter(Boolean));}};
}

// Only delete the private scratch directory we created, never a path from a stored unit.
export async function withCaptureDirectory(collect){
 const directory=mkdtempSync(join(tmpdir(),'geo-capture-'));
 try{return await collect(directory);}
 finally{rmSync(directory,{recursive:true,force:true,maxRetries:2});}
}
