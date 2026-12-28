import {rateError} from './scheduler.mjs';
import {Problem} from './core.mjs';
const hasText=value=>typeof value==='string'&&value.trim().length>0;
const legacyHunyuanHost='api.hunyuan.cloud.tencent.com';
const tokenHubHosts=new Set(['tokenhub.tencentmaas.com','tokenhub-intl.tencentmaas.com']);

export function hunyuanTextOptions(host,model,mode){
 if(host===legacyHunyuanHost)return {
  enable_enhancement:false,...(mode==='default'?{}:{enable_thinking:mode==='thinking'})
 };
 if(mode!=='default'&&tokenHubHosts.has(host)&&['hy4-flash','hy4','hy4-preview','hy3'].includes(model)){
  return {thinking:{type:mode==='thinking'?'enabled':'disabled'}};
 }
 return {};
}

function hunyuanConnectionFailure(host,status){
 if(!tokenHubHosts.has(host)&&host!==legacyHunyuanHost)return null;
 if(status===401){
  return host===legacyHunyuanHost
   ?'原混元接口拒绝了此 API Key。TokenHub 密钥请搭配 TokenHub 地址和模型。'
   :'TokenHub 拒绝了此 API Key，请检查密钥状态和开通地域。';
 }
 if(status===403)return '腾讯云拒绝了模型调用，请检查此 API Key 的模型访问权限。';
 if(status===402)return '腾讯云暂未允许计费，请检查该模型的可用额度、后付费和服务状态。';
 return null;
}

function validProbe(choice,usage){
 const message=choice.message,reason=choice.finish_reason;
 if(!message||message.refusal||message.error||(message.role&&message.role!=='assistant'))return false;
 const content=message.content;
 const visible=hasText(content)||(Array.isArray(content)&&content.some(part=>
  ['text','output_text'].includes(part?.type)&&hasText(part.text)));
 if(reason==null||reason==='stop'||reason==='end_turn')return visible;
 if(reason!=='length'&&reason!=='max_tokens')return false;
 // Some APIs count reasoning tokens without returning their text.
 const tokens=usage?.completion_tokens_details?.reasoning_tokens;
 return visible||hasText(message.reasoning_content)||hasText(message.reasoning)||
  message.reasoning_details?.some?.(part=>hasText(part?.text))||
  (Number.isSafeInteger(tokens)&&tokens>0);
}

// Ordinary generation and its connection probe are deliberately tool-free.
// This is a provider-specific allowlist, not a shared monitoring request body.
function generationOptions({provider,model,endpoint,portable,deepseek,connectionTest}){
 const host=new URL(endpoint).hostname;
 const options={};
 if(portable&&provider==='qwen'){
  options.enable_search=false;
  if(/^(qwen-plus|qwen-turbo)(-|$)/.test(model))options.enable_thinking=false;
 }
 if(portable&&provider==='hunyuan')Object.assign(options,hunyuanTextOptions(host,model,host===legacyHunyuanHost?'default':'fast'));
 // Sonar searches by default, so omission of web_search_options is not enough.
 if(portable&&provider==='perplexity')options.disable_search=true;
 if(portable&&provider==='minimax')options.reasoning_split=true;
 if(portable&&provider==='doubao'&&host.endsWith('.volces.com')&&/^doubao-seed-(?:1-6|2-)/.test(model)){
  options.thinking={type:'disabled'};
 }
 if(portable&&provider==='deepseek'&&host==='api.deepseek.com'&&(connectionTest||/^deepseek-(?:flash|v4(?:-|$))/.test(model))){
  options.thinking={type:'disabled'};
 }
 if(deepseek)Object.assign(options,{response_format:{type:'json_object'},thinking:{type:'disabled'}});
 return options;
}

// Guard against a gateway applying search despite a tool-free request.
// No ordinary generated result may consume reported search results or citations.
function reportedSearch(result,choice){
 const msg=choice?.message;
 const nonempty=v=>Array.isArray(v)&&v.length>0;
 const searchCalls=Array.isArray(msg?.server_tool_calls)&&msg.server_tool_calls.some(step=>
  [step,...(Array.isArray(step?.calls)?step.calls:[])].some(call=>/web_search|search_web|web_fetch/i.test(String(call?.type||call?.name||''))));
 return nonempty(result?.search_results)||nonempty(result?.citations)||
  nonempty(result?.search_info?.search_results)||nonempty(result?.SearchInfo?.SearchResults)||
  nonempty(msg?.annotations?.filter?.(a=>a?.type==='url_citation'))||
  result?.usage?.server_tool_use?.tool_search>0||searchCalls;
}

export function createChatClient({scheduler,provider,label,model,endpoint,key,enabled,configured,fetchImpl,deepseek=false,portable=false}){
 let lastSuccess=null;
 const status=()=>({provider:label,provider_id:provider,model,protocol:'OpenAI compatible',state:!enabled?'disabled':!configured?'not_configured':'ready_for_authorized_request',enabled:enabled&&configured,connection_verified:lastSuccess!==null,last_success_at:lastSuccess});
 async function generate(messages,{connectionTest=false}={}){
  const tokenLimit=connectionTest?1024:6000;
  if(!enabled||!configured)throw new Problem(503,label+'未启用或未配置');
  // Search-only OpenAI models may search even without a tool parameter.
  if(provider==='openai'&&/(?:-search-preview|-search-api)(?:-|$)/i.test(model))throw new Problem(400,'此模型是专用联网搜索模型，请为普通生成选择非搜索模型');
  return scheduler&&!connectionTest?scheduler.interactive({provider,model},request):request();
  async function request(){
  try{
   const response=await fetchImpl(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({model,messages,stream:false,...(portable?(['openai','minimax','grok'].includes(provider)?{max_completion_tokens:tokenLimit}:{max_tokens:tokenLimit}):{max_tokens:tokenLimit,temperature:0.6}),...generationOptions({provider,model,endpoint,portable,deepseek,connectionTest})})});
   if(!response.ok){await response.body?.cancel();
    const hunyuanFailure=connectionTest&&provider==='hunyuan'&&hunyuanConnectionFailure(new URL(endpoint).hostname,response.status);
    if(connectionTest)throw new Problem(response.status===429?429:502,hunyuanFailure||(
     [401,403].includes(response.status)?'认证失败，请检查 API Key 和模型权限。':
     response.status===429?'额度或频率受限，请检查账户余额或稍后重试。':
     [400,404,422].includes(response.status)?'请求被拒绝，请检查 Base URL、模型 ID 和接口兼容性。':
     '模型服务暂时不可用，请稍后重试。'));
    if(response.status===429)throw rateError(label+'额度或频率受限',response);
    throw new Problem(502,label+(response.status===401||response.status===403?'认证或权限未通过':'服务返回错误'));}
   if(!response.body)throw Error('empty');
   const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,raw='';
   while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>512000){await reader.cancel();throw Error('too large')}raw+=decoder.decode(value,{stream:true});}
   raw+=decoder.decode();const result=JSON.parse(raw),choice=result.choices?.[0];
   if(result.error||!choice)throw Error('invalid');
   if(reportedSearch(result,choice))throw new Problem(502,label+' 普通生成意外返回联网搜索证据，已拒收；请检查模型或网关设置');
   if(connectionTest){
    if(!validProbe(choice,result.usage))throw Error('invalid probe');
    return;
   }
   if(choice.finish_reason!=='stop'||!hasText(choice.message?.content))throw Error('invalid');
   lastSuccess=new Date().toISOString();return {content:choice.message.content,model,provider};
  }catch(e){if(e instanceof Problem)throw e;throw new Problem(502,connectionTest?'连接失败或未返回完整回答，请检查网络、地址和模型 ID 后重试。':label+'连接超时、响应不完整或格式异常');}
  }
 }
 return {status,generate};
}
