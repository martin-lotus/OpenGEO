// Legacy QWEN_* variables describe an explicitly configured custom gateway.
import {createChatClient} from './chat-client.mjs';

export function gatewayBase(env){
 const endpoint=env.QWEN_CHAT_COMPLETIONS_URL?.trim();
 const base=endpoint||env.QWEN_BASE_URL?.trim();
 if(!base)return '';
 try{
  const url=new URL(base);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return '';
  const path=url.pathname.replace(/\/+$/,'');
  if(endpoint&&!path.endsWith('/chat/completions'))return '';
  return url.origin+(endpoint?path.slice(0,-'/chat/completions'.length):path);
 }catch{return '';}
}
export function createQwenClient({env=process.env,scheduler=null,fetchImpl=globalThis.fetch}={}){
 const base=gatewayBase(env),endpoint=base+'/chat/completions';
 const model=env.QWEN_MODEL?.trim()||'',key=env.QWEN_API_KEY?.trim()||'';
 return createChatClient({scheduler,provider:'custom',label:'企业自定义网关 · Qwen',model,endpoint,key,enabled:env.GEO_ENABLE_QWEN==='1',configured:!!(base&&model&&key),fetchImpl});
}
