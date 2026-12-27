import {createHash} from 'node:crypto';
import {matchesGoogleSearch} from './google-overview.mjs';
import {copilotConversationURL} from './copilot-chat.mjs';

export const platforms={
  copilot:{name:'Microsoft Copilot',label:'Copilot',host:'copilot.cloud.microsoft',siteChat:true,nativeChat:true},
  'google-ai-overview':{name:'Google AI Overview',host:'www.google.com',siteChat:true,nativeChat:true},
  perplexity:{name:'Perplexity',host:'www.perplexity.ai',siteChat:true,nativeChat:true},
  grok:{name:'Grok',host:'grok.com',siteChat:true,nativeChat:true},
  gemini:{name:'Gemini',host:'gemini.google.com',siteChat:true,nativeChat:true},
  claude:{name:'Claude',host:'claude.ai',siteChat:true,nativeChat:true},
  yuanbao:{name:'腾讯元宝',host:'yuanbao.tencent.com',siteChat:true},
  dola:{name:'Dola',host:'www.dola.com',siteChat:true},
  qwen:{name:'千问',host:'chat.qwen.ai',siteChat:true},
  deepseek:{name:'DeepSeek',skill:'yao-deepseek-crawler',script:'geo-deepseek-browser-direct.mjs',host:'chat.deepseek.com'},
  doubao:{name:'豆包',skill:'yao-doubao-crawler',script:'doubao_browser_crawl.mjs',host:'www.doubao.com'},
  chatgpt:{name:'ChatGPT',skill:'yao-chatgpt-crawler',script:'chatgpt_browser_crawl.mjs',host:'chatgpt.com'}
};
export const sha=value=>createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value)).digest('hex');
const check=(condition,message)=>{if(!condition)throw Error(message);};
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();
export function platformKey(value){
  const key=Object.keys(platforms).find(k=>[k,platforms[k].name.toLowerCase()].includes(String(value).toLowerCase()));
  check(key,'不支持此网页采样平台');return key;
}
export function validateTask(task){
  check(task?.schema_version===1&&['sample','retest'].includes(task.kind),'请从 GEO 导出采样或复测任务包');
  check(typeof task.task_id==='string'&&/^[a-f0-9-]{36}$/.test(task.task_id),'任务 ID 无效');
  const input=task.input;
  check(input&&input.source_type==='client','网页采样只接受 client 来源任务');
  check(['new','fresh','新会话'].includes(input.session_mode),'请把任务会话条件明确设为 new（新会话）');
  check(input.question_id&&Number.isSafeInteger(input.question_version)&&input.question_version>0,'任务未锁定问题版本');
  check(typeof input.question==='string'&&input.question.trim()&&input.question.length<=500,'任务问题无效');
  check(input.brand_id&&input.batch_id&&Number.isSafeInteger(input.round)&&input.round>0,'任务批次信息不完整');
  check(!input.capture_protocol,'专用采样协议不能改用普通网页回执入口');
  platformKey(input.platform);return task;
}
function publicURL(value){try{const u=new URL(value);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;}catch{}return '';}
export function normalizeResult(raw,task,{rawPath='',rawHash=sha(raw)}={}){
  validateTask(task);const key=platformKey(task.input.platform),p=siteFor(key,task.input.locale);
  check(raw?.ok===true&&typeof raw.answer?.text==='string'&&raw.answer.text.trim(),'采集失败或答案为空，不能回收为有效回答');
  check(!/^(正在工作中|正在工作|正在思考|思考中|正在生成|生成中|搜索中|正在搜索)[。.!！…\s]*$/.test(raw.answer.text.trim()),'采到生成状态文字，尚无最终回答');
  check(norm(raw.question)===norm(task.input.question),'采样问题与锁定任务不一致');
  if(raw.engine)check(raw.engine===key,'采样平台与任务不一致');
  check(String(raw.transport??'').includes('opencli'),'只接受已声明 OpenCLI 网页来源的数据');
  check(!/appium|mobile|api/i.test(raw.transport),'移动端/API 回答不能标为 Web 采样');
  const time=raw.collected_at;check(typeof time==='string'&&/T/.test(time)&&Number.isFinite(Date.parse(time)),'缺少实际采样时间');
  check(!raw.options?.capture_current&&raw.options?.new_conversation!==false,'现有会话捕获不能作为独立新会话采样');
  const page=publicURL(raw.page?.url||raw.references?.page_url||'');
  if(page)check([p.host,p.host.replace(/^www\./,''),'www.'+p.host.replace(/^www\./,'')].includes(new URL(page).hostname),'证据页不属于目标平台');
  if(key==='google-ai-overview'){
    check(matchesGoogleSearch(page,task.input.question),'Google Search URL 与采样问题不匹配');
    check(raw.extraction?.source_surface===key&&raw.extraction?.overview_observed===true&&raw.extraction?.question_matched===true,'未核验 Google AI Overview，不能导入普通搜索结果');
  }
  if(key==='copilot'){
    check(copilotConversationURL(page),'Copilot 会话地址无效');
    check(raw.extraction?.source_surface===key&&raw.extraction?.question_matched===true&&raw.extraction?.complete_marker_verified===true,'未核验 Copilot 的单轮回答');
  }
  const warnings=[];
  if(!page)warnings.push('未取得可核对的会话 URL，需核对原始文件');
  if(key==='doubao')warnings.push('仅采集正文可见链接，不保证包含引用面板全部来源');
  if(raw.raw?.web_search_fallback)warnings.push('显式 Web Search 失败后发生回退，实际联网状态待核对');
  if(raw.references?.requested&&!(raw.references?.items?.length))warnings.push('未捕获引用链接，不能认定为完整信源采样');
  const refs=raw.references??{},items=Array.isArray(refs.items)?refs.items:[];
  const verified=key!=='deepseek'||refs.verified===true;
  if(!verified)warnings.push('DeepSeek 引用与本次问题/回答未核对成功，未导入这些引用');
  const seen=new Set(),citations=[];
  for(const ref of verified?items:[]){
    const url=publicURL(ref.url);if(!url){warnings.push('跳过非 HTTP(S) 引用');continue;}
    if(seen.has(url))continue;seen.add(url);
    citations.push({url,title:String(ref.title??'').slice(0,300),excerpt:String(ref.summary??'').slice(0,4000),kind:'body'});
  }
  check(citations.length<=100,'引用超过当前工作台单条回执上限');
  const requested=key==='google-ai-overview'?true:key==='deepseek'?raw.search===true:key==='chatgpt'?raw.options?.search===true:null;
  const modeReq=raw.extraction?.answer_mode_requested;
  const modeApplied=raw.extraction?.answer_mode_applied===true;
  if(modeReq&&modeReq!=='default'&&!modeApplied)warnings.push('所选平台网页暂不支持自动切换回答模式，已按平台默认模式采集');
  // Extracting URLs alone does not prove a web search occurred.
  const observedMode=raw.extraction?.answer_mode_observed;
  const modeEvidence=modeApplied&&['doubao','deepseek','yuanbao','qwen'].includes(key)&&typeof observedMode==='string'&&observedMode.length<=30?{answer_mode_observed:observedMode}:{};
  const note=JSON.stringify({protocol:'geogzt-web-sampling/v1',platform:key,raw_path:rawPath,raw_sha256:rawHash,session_mode:'new',source_surface:raw.extraction?.source_surface??key,...(key==='google-ai-overview'?{overview_observed:true,live_search_url:true}:{}),recovered_existing:Boolean(raw.options?.recovered_existing),complete_marker_verified:raw.extraction?.complete_marker_verified??null,screenshot:raw.extraction?.screenshot??null,...(modeReq&&modeReq!=='default'?{answer_mode_requested:modeReq,answer_mode_applied:modeApplied}:{}),...modeEvidence,warnings});
  check(note.length<=4000,'证据说明超出长度限制');
  return {schema_version:1,task_id:task.task_id,task_hash:sha(task),platform:key,raw_sha256:rawHash,warnings,
    receipt:{answer_text:raw.answer.text,observed_at:new Date(time).toISOString(),model:'unknown',search_requested:requested===null?'unknown':requested?'yes':'no',search_observed:key==='google-ai-overview'?'yes':'unknown',evidence_url:page,evidence_note:note,citations}};
}
export async function importPrepared({api,task,prepared,rawBytes,rawPath=''}){
  validateTask(task);check(prepared.task_id===task.task_id&&prepared.task_hash===sha(task),'回执与任务快照不一致');
  check(prepared.raw_sha256===sha(rawBytes),'原始文件已改变');
  const regenerated=normalizeResult(JSON.parse(rawBytes),task,{rawPath,rawHash:sha(rawBytes)});
  check(JSON.stringify(prepared)===JSON.stringify(regenerated),'回执被修改，请重新转换原始文件');
  const current=await api('/api/tasks/'+task.task_id+'/package');
  check(sha(current)===sha(task),'工作台任务快照已变化，停止导入');
  return api('/api/tasks/'+task.task_id+'/sample','POST',prepared.receipt);
}

export function siteFor(key,locale){
 if(key==='qwen'&&/^zh(?:-|$)/i.test(locale))return {...platforms.qwen,host:'www.qianwen.com',layout:'qianwen'};
 return platforms[key];
}
