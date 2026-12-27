import {rateError} from './scheduler.mjs';
import * as C from './core.mjs';
import {canonicalUrl} from './monitor.mjs';

export const API_PLATFORMS={
 doubao:{provider:'doubao',webSearch:true,protocol:'ark_responses',note:'火山方舟 Responses API（豆包搜索 Custom 版）'},
 chatgpt:{provider:'openai',webSearch:true,protocol:'openai_responses',note:'OpenAI Responses API（内置 web_search）'},
 deepseek:{provider:'deepseek',webSearch:true,monitorModel:'deepseek-flash',protocol:'deepseek_chat',note:'DeepSeek Flash 联网搜索，未确认联网的回答不计入监测。'},
 qwen:{provider:'qwen',webSearch:true,protocol:'qwen_chat',note:'阿里云百炼联网搜索（enable_search）'},
 yuanbao:{provider:'hunyuan',webSearch:true,protocol:'hunyuan_chat',note:'腾讯混元联网搜索增强（enable_enhancement）'},
 perplexity:{provider:'perplexity',webSearch:true,protocol:'perplexity_chat',note:'Perplexity Sonar 联网搜索'},
 gemini:{provider:'gemini',webSearch:true,protocol:'gemini_generate',note:'Gemini Google Search Grounding'},
 claude:{provider:'anthropic',webSearch:true,protocol:'anthropic_messages',note:'Anthropic Messages API（web_search_20250305）'},
 grok:{provider:'grok',webSearch:true,protocol:'grok_chat',note:'xAI Grok 实时搜索（search_parameters）'}
};

const MAX_RESPONSE_BYTES=2_000_000;

function safePublicUrl(raw){
 if(typeof raw!=='string'||!raw.trim())return '';
 try{
  const parsed=new URL(raw.trim());
  if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)return '';
  return canonicalUrl(parsed.href)||parsed.href;
 }catch{return '';}
}

function collectCitations(items){
 const seen=new Set(),out=[];
 for(const item of items){
  const rawUrl=typeof item==='string'?item:(item?.url||item?.uri||item?.Url||'');
  const href=safePublicUrl(rawUrl);
  if(!href||seen.has(href))continue;
  seen.add(href);
  const title=typeof item==='object'&&item?String(item.title||item.document_title||item.Title||'').trim().slice(0,300):'';
  const excerpt=typeof item==='object'&&item?String(item.excerpt||item.summary||item.cited_text||'').trim().slice(0,4000):'';
  out.push({url:href,title,excerpt,kind:'body'});
  if(out.length>=100)break;
 }
 return out;
}

async function postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal=null){
 const reqSignal=signal?AbortSignal.any([AbortSignal.timeout(timeoutMs),signal]):AbortSignal.timeout(timeoutMs);
 let response;
 try{
  response=await fetchImpl(endpoint,{
   method:'POST',
   redirect:'error',
   signal:reqSignal,
   headers:{'Content-Type':'application/json',...headers},
   body:JSON.stringify(body)
  });
 }catch(e){
  throw new C.Problem(502,label+' API 请求失败或超时：'+(e?.name==='TimeoutError'?'请求超时':e?.cause?.code==='ENOTFOUND'||e?.cause?.code==='EAI_AGAIN'?'域名解析失败，请检查网络和 DNS':'网络连接异常'));
 }
 if(response.status===429){await response.body?.cancel?.();throw rateError(label+' API 额度或频率受限（HTTP 429）',response);}
 if(!response.body){
  await response.body?.cancel?.();
  throw new C.Problem(502,label+' API 返回空响应（HTTP '+response.status+'）');
 }
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let bytes=0,raw='';
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   bytes+=value.length;
   if(bytes>MAX_RESPONSE_BYTES){
    await reader.cancel();
    throw new C.Problem(502,label+' API 响应体积超出限制');
   }
   raw+=decoder.decode(value,{stream:true});
  }
  raw+=decoder.decode();
 }catch(e){
  if(e instanceof C.Problem)throw e;
  throw new C.Problem(502,label+' API 读取响应失败');
 }
 let data=null;
 try{data=raw?JSON.parse(raw):null;}catch{}
 if(!response.ok){
  let detail=String(data?.error?.message||data?.message||data?.error||'').trim();
  for(const key of [headers.Authorization?.replace(/^Bearer /i,''),headers['x-api-key'],headers['x-goog-api-key']])if(key)detail=detail.split(key).join('[REDACTED]');
  detail=detail.slice(0,200);
  const statusHint=response.status===401||response.status===403?'认证或权限未通过':'返回错误';
  throw new C.Problem(502,label+' API '+statusHint+'（HTTP '+response.status+'）'+(detail?'：'+detail:''));
 }
 if(!data||typeof data!=='object')throw new C.Problem(502,label+' API 返回无效 JSON');
 return data;
}

function parseResponsesPayload(data,{ark=false}={}){
 const texts=[],rawCites=[];
 let searchObserved=false,searchFailed=false,completedSearchCalls=0;
 for(const item of Array.isArray(data.output)?data.output:[]){
  if(item?.type==='web_search_call'){
   if((item.status==='completed'||(!ark&&!item.status))&&!item.error){searchObserved=true;completedSearchCalls++;}
   if(item.status==='failed'||item.status==='incomplete'||item.error)searchFailed=true;
  }
  if(item?.type==='message'&&Array.isArray(item.content)){
   for(const part of item.content){
    if((part?.type==='output_text'||part?.type==='text')&&typeof part.text==='string'){
     texts.push(part.text);
     for(const ann of Array.isArray(part.annotations)?part.annotations:[]){
      if(ann?.type==='url_citation'){
       rawCites.push({url:ann.url||ann.url_citation?.url,title:ann.title||ann.url_citation?.title});
      }
     }
    }
   }
  }
 }
 const answerText=(texts.join('\n').trim()||String(data.output_text||'').trim());
 const citations=collectCitations(rawCites);
 return {answerText,citations,searchObserved:searchObserved||(!ark&&citations.length>0),searchFailed,completedSearchCalls};
}

function parseChatPayload(data){
 const choice=data.choices?.[0];
 const msg=choice?.message;
 const answerText=typeof msg?.content==='string'?msg.content.trim():'';
 const rawCites=[];
 for(const item of data.search_info?.search_results||data.SearchInfo?.SearchResults||[])rawCites.push(item);
 for(const item of data.search_results||[])rawCites.push(item);
 for(const item of data.citations||[])rawCites.push(item);
 for(const ann of Array.isArray(msg?.annotations)?msg.annotations:[]){
  if(ann?.type==='url_citation')rawCites.push({url:ann.url||ann.url_citation?.url,title:ann.title||ann.url_citation?.title});
  else if(ann?.url)rawCites.push(ann);
 }
 const citations=collectCitations(rawCites);
 return {answerText,citations,searchObserved:citations.length>0};
}

function parseGeminiPayload(data){
 const candidate=data.candidates?.[0];
 const parts=Array.isArray(candidate?.content?.parts)?candidate.content.parts:[];
 const answerText=parts.filter(p=>!p?.thought&&typeof p?.text==='string').map(p=>p.text).join('').trim();
 const grounding=candidate?.groundingMetadata;
 const chunks=Array.isArray(grounding?.groundingChunks)?grounding.groundingChunks:[];
 const citations=collectCitations(chunks.map(c=>({url:c?.web?.uri,title:c?.web?.title})));
 const searchObserved=Boolean(grounding?.webSearchQueries?.length||citations.length);
 return {answerText,citations,searchObserved};
}

function parseAnthropicPayload(data){
 const texts=[],rawCites=[];
 let searchObserved=false;
 for(const block of Array.isArray(data.content)?data.content:[]){
  if(block?.type==='web_search_tool_result'&&Array.isArray(block.content)){
   searchObserved=true;
   for(const item of block.content)if(item?.url)rawCites.push({url:item.url,title:item.title});
  }
  if(block?.type==='text'&&typeof block.text==='string'){
   texts.push(block.text);
   for(const cite of Array.isArray(block.citations)?block.citations:[]){
    if(cite?.url)rawCites.push({url:cite.url,title:cite.document_title||cite.title,cited_text:cite.cited_text});
   }
  }
 }
 const citations=collectCitations(rawCites);
 return {answerText:texts.join('').trim(),citations,searchObserved:searchObserved||citations.length>0};
}

export async function executeApiSample({platform,config,question,answerMode='default',fetchImpl=globalThis.fetch,signal=null}){
 const meta=API_PLATFORMS[platform];
 C.need(meta,'不支持该官方 API 监测平台');
 C.need(config&&config.api_key&&config.base_url&&config.model,'平台 '+platform+' 尚未配置完整 API 信息',503);
 C.pick(answerMode,['default','fast','thinking'],'回答模式');
 const base=String(config.base_url).replace(/\/+$/,'');
 const timeoutMs=answerMode==='thinking'?180000:120000;
 const label=config.name||platform;
 let requestModel=meta.monitorModel||config.model,endpoint,headers={Authorization:'Bearer '+config.api_key},body,parsed;

 if(meta.protocol==='ark_responses'){
  endpoint=base+'/responses';
  // Ark's recommended Doubao Search Custom uses sources: ["doubao"].
  // Send the exact original user question in a fresh, non-stored response.
  body={model:requestModel,input:[{role:'user',content:[{type:'input_text',text:question}]}],tools:[{type:'web_search',sources:['doubao']}],stream:false,store:false,...(answerMode==='thinking'?{thinking:{type:'enabled'}}:answerMode==='fast'?{thinking:{type:'disabled'}}:{})};
  const data=await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal);
  C.need(data.status==='completed'&&!data.error,label+' API 未返回完整回答（'+String(data.status||'unknown')+'）',502);
  parsed=parseResponsesPayload(data,{ark:true});
  if(typeof data.model==='string'&&data.model.trim())requestModel=data.model;
 }else if(meta.protocol==='openai_responses'){
  endpoint=base+'/responses';
  const searchTool={type:'web_search',...(answerMode==='thinking'?{search_context_size:'high'}:answerMode==='fast'?{search_context_size:'low'}:{})};
  body={model:requestModel,input:question,tools:[searchTool],...(answerMode==='thinking'?{reasoning:{effort:'high'}}:answerMode==='fast'?{reasoning:{effort:'low'}}:{})};
  parsed=parseResponsesPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }else if(meta.protocol==='deepseek_chat'){
  endpoint=base+'/chat/completions';
  body={model:requestModel,messages:[{role:'system',content:'请先联网搜索，再根据搜索结果回答用户的问题。'},{role:'user',content:question}],stream:false,
   tools:[{type:'deepseek_web_search'}],
   ...(answerMode==='default'?{}:{thinking:{type:answerMode==='thinking'?'enabled':'disabled'}})};
  const data=await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal);
  const choice=data.choices?.[0];
  C.need(choice?.finish_reason!=='length','DeepSeek API 回答被截断，请重试',502);
  C.need(choice?.finish_reason!=='content_filter','DeepSeek API 内容审核未通过，请检查问题',502);
  parsed=parseChatPayload(data);
  // Search hits are not necessarily cited. Only annotations belong in the answer.
  const steps=choice?.message?.server_tool_calls;
  if(Array.isArray(steps)){
   const calls=steps.flatMap(step=>Array.isArray(step?.calls)?step.calls:[])
    .filter(call=>call?.type==='deepseek_web_search');
   parsed.searchObserved=calls.some(call=>call.status==='completed');
   parsed.searchFailed=calls.some(call=>call.status==='failed');
  }else if(data.usage?.server_tool_use?.tool_search>0){
   parsed.searchObserved=true;
  }
 }else if(meta.protocol==='qwen_chat'){
  endpoint=base+'/chat/completions';
  body={model:requestModel,messages:[{role:'user',content:question}],stream:false,enable_search:true,search_options:{enable_source:true,enable_citation:true,forced_search:true,search_strategy:answerMode==='thinking'?'max':'turbo'},...(answerMode==='thinking'?{enable_thinking:true}:answerMode==='fast'?{enable_thinking:false}:{})};
  parsed=parseChatPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }else if(meta.protocol==='hunyuan_chat'){
  endpoint=base+'/chat/completions';
  body={model:requestModel,messages:[{role:'user',content:question}],stream:false,enable_enhancement:true,search_info:true,citation:true,...(answerMode==='thinking'?{enable_thinking:true}:answerMode==='fast'?{enable_thinking:false}:{})};
  parsed=parseChatPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }else if(meta.protocol==='perplexity_chat'){
  endpoint=base+'/chat/completions';
  body={model:requestModel,messages:[{role:'user',content:question}],stream:false,disable_search:false,web_search_options:{search_context_size:answerMode==='thinking'?'high':answerMode==='fast'?'low':'medium'}};
  parsed=parseChatPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }else if(meta.protocol==='gemini_generate'){
  const geminiBase=base.replace(/\/openai$/,'');
  endpoint=geminiBase+'/models/'+encodeURIComponent(requestModel)+':generateContent';
  headers={'x-goog-api-key':config.api_key};
  body={contents:[{role:'user',parts:[{text:question}]}],tools:[{google_search:{}}],...(answerMode==='thinking'?{generationConfig:{thinkingConfig:{thinkingBudget:4096}}}:answerMode==='fast'?{generationConfig:{thinkingConfig:{thinkingBudget:0}}}:{})};
  parsed=parseGeminiPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }else if(meta.protocol==='anthropic_messages'){
  endpoint=base+'/messages';
  headers={'x-api-key':config.api_key,'anthropic-version':'2023-06-01'};
  body={model:requestModel,max_tokens:answerMode==='thinking'?8192:4096,messages:[{role:'user',content:question}],tools:[{type:'web_search_20250305',name:'web_search',max_uses:answerMode==='fast'?2:5}],...(answerMode==='thinking'?{thinking:{type:'enabled',budget_tokens:4096}}:{})};
  parsed=parseAnthropicPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }else if(meta.protocol==='grok_chat'){
  endpoint=base+'/chat/completions';
  body={model:requestModel,messages:[{role:'user',content:question}],stream:false,search_parameters:{mode:'on',return_citations:true},...(answerMode==='thinking'?{reasoning_effort:'high'}:answerMode==='fast'?{reasoning_effort:'low'}:{})};
  parsed=parseChatPayload(await postJson(fetchImpl,endpoint,headers,body,timeoutMs,label,signal));
 }

 C.need(Boolean(parsed?.answerText),label+' API 返回正文为空',502);
 const warnings=meta.webSearch?[]:[meta.note];
 if(parsed.searchFailed)warnings.push('搜索工具调用失败或未完成');
 const note=JSON.stringify({
  protocol:'geogzt-api-sampling/v1',
  api_protocol:meta.protocol,
  platform,
  provider:meta.provider,
  answer_mode:answerMode,
  web_search_supported:meta.webSearch,
  ...(meta.protocol==='ark_responses'?{search_source:'doubao',completed_search_calls:parsed.completedSearchCalls}:{}),
  warnings
 }).slice(0,4000);

 const modeSuffix=answerMode==='default'?'':answerMode==='thinking'?' · 专家思考':' · 快速';
 return {
  answer_text:parsed.answerText.slice(0,100000),
  observed_at:C.now(),
  model:(requestModel+modeSuffix).slice(0,100),
  search_requested:meta.webSearch?'yes':'no',
  search_observed:meta.webSearch?(parsed.searchObserved?'yes':'unknown'):'no',
  evidence_url:'',
  evidence_note:note,
  citations:parsed.citations
 };
}
