import {Problem} from './core.mjs';
import {createChatClient} from './chat-client.mjs';
import {createQwenClient} from './qwen.mjs';
export function createModelClient({env=process.env,scheduler=null,fetchImpl=globalThis.fetch}={}){
 const enabled=env.GEO_ENABLE_AI==='1',key=env.DEEPSEEK_API_KEY?.trim()||'';
 const model=env.DEEPSEEK_MODEL||'deepseek-flash';
 const base=(env.DEEPSEEK_BASE_URL||'https://api.deepseek.com').replace(/\/$/,'');
 const endpoint=env.DEEPSEEK_CHAT_COMPLETIONS_URL||base+'/chat/completions';
 const deepseek=createChatClient({scheduler,provider:'deepseek',label:'DeepSeek',model,endpoint,key,enabled,configured:['https://api.deepseek.com/chat/completions','https://api.deepseek.com/v1/chat/completions'].includes(endpoint)&&['deepseek-flash','deepseek-v4-pro'].includes(model)&&!!key,fetchImpl,deepseek:true});
 const qwen=createQwenClient({scheduler,env:{...env,GEO_ENABLE_QWEN:enabled&&env.GEO_ENABLE_QWEN!=='0'?'1':'0'},fetchImpl});
 const clients=[deepseek,qwen];let last=null;
 function status(){const providers=clients.map(c=>c.status());return {provider:'DeepSeek → 企业自定义网关（失败后回退）',model:providers[0].model,enabled:providers.some(p=>p.enabled),state:!enabled?'disabled':providers.some(p=>p.enabled)?'ready_for_authorized_request':'not_configured',connection_verified:last!==null,last_success_at:last?.at??null,last_provider:last?.provider??null,last_model:last?.model??null,providers};}
 async function generate(messages,{validate=()=>{}}={}){
  const failures=[];
  for(const client of clients){
   if(!client.status().enabled)continue;
   try{const reply=await client.generate(messages);validate(reply);last={provider:reply.provider,model:reply.model,at:new Date().toISOString()};return reply;}
   catch(e){failures.push(e instanceof Problem?e.message:'返回内容未通过业务格式校验');}
  }
  throw new Problem(failures.length?502:503,failures.length?'DeepSeek / 企业自定义网关均未返回有效结果：'+failures.join('；')+'。可手动补词或由人工接力。':'模型未启用或未配置，请检查config/.env.local 或由人工接力');
 }
 return {status,generate};
}
