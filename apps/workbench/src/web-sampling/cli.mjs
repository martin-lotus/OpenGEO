#!/usr/bin/env node
import {readFileSync,writeFileSync,mkdirSync,existsSync,chmodSync} from 'node:fs';
import {dirname,resolve,join,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {platforms,platformKey,validateTask,normalizeResult,importPrepared,sha} from './adapter.mjs';
import {collectNativeChat} from './native-chat.mjs';
import {collectSiteChat} from './site-chat.mjs';
import {browserCommand,captureConversation,siteTabs} from './dom-capture.mjs';
const execute=promisify(execFile),root=dirname(fileURLToPath(import.meta.url));
const env={...process.env,PATH:join(root,'bin')+delimiter+join(root,'node_modules','.bin')+delimiter+process.env.PATH};
function parse(argv){const [command,...args]=argv,options={};for(let i=0;i<args.length;i++){const flag=args[i];if(['--dry-run','--analysis-only','--screenshot','--temporary'].includes(flag)){options[flag.slice(2)]=true;continue;}if(!/^--[a-z-]+$/.test(flag)||!args[i+1]||args[i+1].startsWith('--'))throw Error('参数无效：'+flag);const key=flag.slice(2);if(!['platform','profile','task-file','out','dir','task','base','timeout','conversation','answer-mode'].includes(key)||key in options)throw Error('未知或重复参数：'+flag);options[key]=args[++i];}return {command,options};}
const load=p=>JSON.parse(readFileSync(resolve(p),'utf8'));
function save(path,value){mkdirSync(dirname(path),{recursive:true,mode:0o700});writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});}
const scripts=key=>join(root,'vendor','skills',platforms[key].skill,'scripts');
async function run(command,args,timeout=45000,extraEnv={}){return execute(command,args,{env:{...env,...extraEnv},timeout,maxBuffer:20_000_000});}
function makeAPI(base){
 const u=new URL(base??'http://127.0.0.1:8787');
 if(u.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(u.hostname)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('仅向本机 HTTP GEO 服务发送会话凭据');
 const cookie=process.env.GEO_SAMPLING_COOKIE;if(!cookie)throw Error('请通过 GEO_SAMPLING_COOKIE 提供当前 GEO 登录会话；不会读取浏览器 Cookie');
 return async(path,method='GET',body)=>{const response=await fetch(u.origin+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{cookie,origin:u.origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const value=await response.json();if(!response.ok)throw Error('GEO HTTP '+response.status+'：'+JSON.stringify(value));return value;};
}
async function doctor(o){
 const keys=o.platform?[platformKey(o.platform)]:Object.keys(platforms),checks=[];
 for(const key of keys){try{if(platforms[key].siteChat){const ok=o['analysis-only']||Boolean((await browserCommand(o.profile,['profile','list'])).profiles?.some(p=>p.connected&&(!o.profile||[p.alias,p.contextId].includes(o.profile))));checks.push({platform:key,ok,scope:'browser_bridge'});continue;}const {stdout}=await run(process.execPath,[join(scripts(key),'preflight.mjs'),'--json','--timeout','20',...(o.profile?['--profile',o.profile]:[]),...(o['analysis-only']?['--analysis-only']:[])],120000);checks.push({platform:key,...JSON.parse(stdout)});}catch(e){try{checks.push({platform:key,...JSON.parse(e.stdout)});}catch{checks.push({platform:key,ok:false,error:e.message});}}}
 console.log(JSON.stringify({ready:checks.every(x=>x.ok),checks},null,2));if(checks.some(x=>!x.ok))process.exitCode=1;
}
async function main(){
 const {command,options:o}=parse(process.argv.slice(2));
 if(!command||command==='help'){console.log('GEO 网页采样：\n  doctor [--platform '+Object.keys(platforms).join('|')+'] [--profile NAME] [--analysis-only]\n  export --task ID --out TASK.json [--base http://127.0.0.1:8787]\n  collect --task-file TASK.json --out NEW_DIRECTORY [--profile NAME] [--timeout 300] [--dry-run]\n  import --dir DIRECTORY [--base http://127.0.0.1:8787]\nexport/import 需设置 GEO_SAMPLING_COOKIE。每条任务只执行一次；重复采样请在 GEO 中建立独立轮次。');return;}
 if(command==='doctor')return doctor(o);
 if(command==='export'){if(!/^[a-f0-9-]{36}$/.test(o.task??'')||!o.out)throw Error('需要任务 ID 和新的 --out 文件');const task=await makeAPI(o.base)('/api/tasks/'+o.task+'/package');validateTask(task);save(resolve(o.out),task);console.log('任务已导出：'+resolve(o.out));return;}
 if(command==='collect'){
  if(!o['task-file']||!o.out)throw Error('需要 --task-file 和 --out');
  const task=validateTask(load(o['task-file'])),key=platformKey(task.input.platform),timeout=Number(o.timeout??300);
  const answerMode=o['answer-mode']??task.input.answer_mode??'default';
  if(!['default','fast','thinking'].includes(answerMode))throw Error('answer-mode 须为 default、fast 或 thinking');
  if(!Number.isSafeInteger(timeout)||timeout<30||timeout>1200)throw Error('timeout 须为 30–1200 秒');
  const dir=resolve(o.out);
  const screenshot=o.screenshot?join(dir,'page.png'):'';
  if(existsSync(dir))throw Error('输出目录已存在；拒绝隐式重跑，请核对旧记录');
  mkdirSync(dir,{recursive:true,mode:0o700});save(join(dir,'task.json'),task);
  const siteChat=platforms[key].siteChat||(key==='doubao'&&answerMode!=='default');
  const args=siteChat?[]:[join(scripts(key),platforms[key].script),'--prompt',task.input.question,'--out',join(dir,'raw.json'),'--timeout',String(timeout),...(o.profile?['--profile',o.profile]:[])];
  const plan={schema_version:1,platform:key,task_id:task.task_id,task_hash:sha(task),session_mode:'new',answer_mode:answerMode,dry_run:Boolean(o['dry-run']),recovered_existing:Boolean(o.conversation),conversation:o.conversation??null,command:process.execPath,args};save(join(dir,'plan.json'),plan);
  if(o['dry-run']){console.log(JSON.stringify({state:'planned_only',directory:dir,platform:key},null,2));return;}
  try{
   // Preflight must pass before sending a new query. No automatic retry after uncertain sends.
   if(siteChat){
    const collect=platforms[key].nativeChat?collectNativeChat:collectSiteChat;
    const raw=await collect({platform:key,locale:task.input.locale,profile:o.profile,conversation:o.conversation,question:task.input.question,timeout,screenshot,answerMode});save(join(dir,'raw.json'),raw);
   }else{
   await run(process.execPath,[join(scripts(key),'preflight.mjs'),'--json','--timeout','20',...(o.profile?['--profile',o.profile]:[])],120000);
   if(o.conversation){
    const raw=await captureConversation({platform:key,url:o.conversation,question:task.input.question,profile:o.profile,timeout,recovered:true,screenshot});save(join(dir,'raw.json'),raw);
   }else{
    const before=key==='doubao'?await siteTabs(key,o.profile):[];
    const deepseekMode=key==='deepseek'&&answerMode!=='default'?answerMode:'';
    await run(process.execPath,args,(timeout+180)*1000,{GEO_DEEPSEEK_ANSWER_MODE:deepseekMode});
    if(deepseekMode){
     const raw=load(join(dir,'raw.json'));
     if(raw.opencli?.exit_code!==0)throw Error('DeepSeek 未完成已核验回答模式的采集');
     raw.extraction={...(raw.extraction??{}),answer_mode_requested:answerMode,answer_mode_applied:true,answer_mode_observed:answerMode==='thinking'?'深度思考':'快速'};
     writeFileSync(join(dir,'raw.json'),JSON.stringify(raw,null,2)+'\n',{mode:0o600});
    }
    if(['doubao','chatgpt'].includes(key)){
     const original=load(join(dir,'raw.json'));let conversation=original.page?.url;
     if(!conversation&&key==='doubao'){
      const old=new Set(before.map(t=>t.url)),candidates=(await siteTabs(key,o.profile)).filter(t=>!old.has(t.url)&&/^https:\/\/(www\.)?doubao.com\/chat\/\d+$/.test(t.url));
      if(candidates.length===1)conversation=candidates[0].url;
     }
     if(!conversation)throw Error('没有唯一的本轮会话 URL，停止回收；保留原始输出供核对');
     const raw=await captureConversation({platform:key,url:conversation,question:task.input.question,profile:o.profile,timeout,screenshot});
     save(join(dir,'upstream-raw.json'),original);writeFileSync(join(dir,'raw.json'),JSON.stringify({...raw,upstream_raw_sha256:sha(original)},null,2)+'\n',{mode:0o600});
    }
   }
   }
   if(answerMode!=='default'){
    const rawObj=load(join(dir,'raw.json'));
    if(!rawObj.extraction?.answer_mode_requested){
     rawObj.extraction={...(rawObj.extraction??{}),answer_mode_requested:answerMode,answer_mode_applied:false};
     writeFileSync(join(dir,'raw.json'),JSON.stringify(rawObj,null,2)+'\n',{mode:0o600});
    }
   }
   chmodSync(join(dir,'raw.json'),0o600);
   const bytes=readFileSync(join(dir,'raw.json')),prepared=normalizeResult(JSON.parse(bytes),task,{rawPath:join(dir,'raw.json'),rawHash:sha(bytes)});
   save(join(dir,'prepared.json'),prepared);console.log(JSON.stringify({state:'captured_pending_import',directory:dir,warnings:prepared.warnings},null,2));
  }catch(e){
   if(o.temporary)throw Error('采集未完成，请核对平台会话，系统不会自动重发。'+e.message);
   save(join(dir,'failure.json'),{state:'blocked_or_failed',at:new Date().toISOString(),message:e.message,has_raw:existsSync(join(dir,'raw.json')),retry:'先核对平台是否已生成回答，不自动重发'});throw Error('未完成采集；原因及原始结果保留于 '+dir+'，不会自动重发：'+e.message);}
  return;
 }
 if(command==='import'){
  if(!o.dir)throw Error('需要 --dir');const dir=resolve(o.dir),plan=load(join(dir,'plan.json'));if(plan.dry_run)throw Error('演练计划不能当成真实结果导入');
  const result=await importPrepared({api:makeAPI(o.base),task:load(join(dir,'task.json')),prepared:load(join(dir,'prepared.json')),rawBytes:readFileSync(join(dir,'raw.json')),rawPath:join(dir,'raw.json')});
  console.log(JSON.stringify({state:'imported_pending_evaluation',...result},null,2));return;
 }
 throw Error('未知命令：'+command);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
