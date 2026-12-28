import {gatewayBase} from './qwen.mjs';
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Problem} from './core.mjs';
import {createChatClient} from './chat-client.mjs';
import {createModelClient} from './model-client.mjs';
import {YUANBAO_MODEL_KEY_ERROR} from './model-config.mjs';
import {queryYuanbaoSearch,yuanbaoSearchVersion} from './api-monitor.mjs';
function writePrivate(path,contents){
 mkdirSync(dirname(path),{recursive:true});
 const tmp=path+'.tmp';
 writeFileSync(tmp,contents,{mode:0o600});
 renameSync(tmp,path);
}
export const providers=[
 {id:'deepseek',name:'DeepSeek',base_url:'https://api.deepseek.com',model:'deepseek-flash'},
 {id:'doubao',name:'豆包 · 火山方舟',base_url:'https://ark.cn-beijing.volces.com/api/v3',model:'doubao-seed-2-2-turbo-261215',hint:'模型 ID 可填写火山方舟提供的模型 ID 或推理接入点 ID。'},
 {id:'kimi',name:'Kimi',base_url:'https://api.moonshot.cn/v1',model:''},
 {id:'openai',name:'OpenAI',base_url:'https://api.openai.com/v1',model:''},
 {id:'anthropic',name:'Claude · Anthropic',base_url:'https://api.anthropic.com/v1',model:'claude-sonnet-5-5',hint:'使用 Anthropic 工作空间 API Key 与已开通的 Claude 模型 ID。通过 OpenAI 兼容接口调用；Base URL 不含 /chat/completions。'},
 {id:'grok',name:'Grok · xAI',base_url:'https://api.x.ai/v1',model:'grok-4.7',hint:'使用 xAI 控制台创建的 API Key，模型 ID 可按账号已开通的模型修改。'},
 {id:'gemini',name:'Gemini',base_url:'https://generativelanguage.googleapis.com/v1beta/openai',model:''},
 {id:'qwen',name:'千问',base_url:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'qwen-plus',hint:'使用阿里云百炼 API Key，密钥与地址地域须一致。也可填写控制台提供的工作空间专属 Base URL。'},
 {id:'glm',name:'智谱 GLM',base_url:'https://open.bigmodel.cn/api/paas/v4',model:'glm-5.4',hint:'使用智谱开放平台 API Key；此处为通用 API，Coding Plan 的地址和额度独立。'},
 {id:'hunyuan',name:'腾讯混元',base_url:'https://tokenhub.tencentmaas.com/v1',model:'hy4-flash',hint:'使用 TokenHub 模型 API Key，并匹配开通地域。元宝搜索 API Key 在 AI 监测中使用。'},
 {id:'minimax',name:'MiniMax',base_url:'https://api.minimax.cn/v1',model:'MiniMax-M4',hint:'使用 MiniMax 开放平台 API Key；海外账户请填写对应区域地址。'},
 {id:'perplexity',name:'Perplexity',base_url:'https://api.perplexity.ai',model:'sonar',hint:'使用 Perplexity API Key；sonar 为快速联网，sonar-pro / sonar-reasoning-pro 适合深度检索。'},
 {id:'custom',name:'自定义 API',base_url:'',model:'',hint:'填写企业或代理网关提供的地址、密钥和模型 ID。'}
];
export function isOfficialQwen(base){try{const h=new URL(base).hostname;return ['dashscope.aliyuncs.com','dashscope-intl.aliyuncs.com','dashscope-us.aliyuncs.com'].includes(h)||/^[a-zA-Z0-9-]+\.(cn-beijing|us-east-1|ap-southeast-1|ap-northeast-1|cn-hongkong)\.maas\.aliyuncs\.com$/.test(h);}catch{return false;}}
export function createModelSettings({path,env=process.env,scheduler=null,fetchImpl=globalThis.fetch}={}){
 let state,managed=true;try{state=JSON.parse(readFileSync(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;managed=false;state={default_id:null,configs:[]};
 for(const [provider,prefix] of [['deepseek','DEEPSEEK'],['custom','QWEN']]){
 const preset=providers.find(p=>p.id===provider);
 const base=provider==='custom'?gatewayBase(env):env[prefix+'_CHAT_COMPLETIONS_URL']?.replace(/\/chat\/completions\/?$/,'')||env[prefix+'_BASE_URL']||preset.base_url;
 if(provider==='custom'&&(!base||!env.QWEN_MODEL?.trim()))continue;
 if(env[prefix+'_API_KEY']?.trim())state.configs.push({id:provider==='custom'?'qwen':provider,provider,name:provider==='custom'?'企业自定义网关 · Qwen':preset.name,base_url:base.replace(/\/+$/,''),model:env[prefix+'_MODEL']?.trim()||preset.model,api_key:env[prefix+'_API_KEY'].trim()});
 }
 state.default_id=state.configs[0]?.id??null;
 }
 let migrated=false;
 for(const c of state.configs){if(c.provider==='qwen'&&!isOfficialQwen(c.base_url)){c.provider='custom';if(['千问','千问 · 自定义网关','千问 · 阿里云官方'].includes(c.name))c.name='企业自定义网关 · Qwen';migrated=true;}}
 const legacyNames={qwen:'千问 · 阿里云官方',glm:'GLM · 智谱官方',hunyuan:'腾讯混元 · 官方',minimax:'MiniMax · 官方'};
 for(const c of state.configs){if(legacyNames[c.provider]&&c.name===legacyNames[c.provider]){c.name=providers.find(p=>p.id===c.provider).name;migrated=true;}}
 // Import the Ark environment credential at most once. From then on it is a normal
 // configuration, including edits and deletion; the original env value cannot resurrect it.
 const arkPreset=providers.find(p=>p.id==='doubao');
 if(!state.ark_env_imported&&env.ARK_API_KEY?.trim()){
  if(!state.configs.some(c=>c.id==='doubao-env')&&(!state.configs.some(c=>c.provider==='doubao')||state.default_id==='doubao-env')){
   state.configs.push({id:'doubao-env',provider:'doubao',name:arkPreset.name,base_url:arkPreset.base_url,model:env.ARK_MODEL?.trim()||arkPreset.model,api_key:env.ARK_API_KEY.trim()});
  }
  state.ark_env_imported=true;migrated=true;
 }
 if(state.default_id==='doubao-env'&&!state.configs.some(c=>c.id===state.default_id)){
  state.default_id=state.configs[0]?.id??null;migrated=true;
 }
 const writeState=next=>writePrivate(path,JSON.stringify(next,null,2));
 if(migrated&&managed)writeState(state);
 const legacy=createModelClient({scheduler,env,fetchImpl});let active=null,last=null;
 const envSearchKey=env.TENCENTCLOUD_WSA_APIKEY?.trim();
 const searchKeyPath=path+'.yuanbao-search';
 let savedSearchKey='';
 try{savedSearchKey=readFileSync(searchKeyPath,'utf8').trim();}catch(e){if(e.code!=='ENOENT')throw e;}
 const resolveYuanbaoSearchKey=()=>savedSearchKey||envSearchKey||'';
 const isSearchKey=key=>Boolean(key&&(key.trim()===resolveYuanbaoSearchKey()||key.trim()===envSearchKey));
 function client(c,label=c.name){return createChatClient({scheduler,provider:c.provider,label,model:c.model,endpoint:c.base_url+'/chat/completions',key:c.api_key,enabled:env.GEO_NO_EXTERNAL_MODELS!=='1',configured:!isSearchKey(c.api_key),portable:true,fetchImpl});}
 function rebuild(){active=state.configs.find(c=>c.id===state.default_id);last=null;}rebuild();
 function list(){return {default_id:active?.id??null,providers,yuanbao_search:{has_key:Boolean(resolveYuanbaoSearchKey())},configs:state.configs.map(({api_key,...c})=>({...c,has_key:!!api_key}))};}
 function persist(next){writeState(next);state=next;managed=true;rebuild();return list();}
 function validateConfig(b){
 const old=state.configs.find(c=>c.id===b.id),preset=providers.find(p=>p.id===b.provider);if(!preset)throw new Problem(400,'厂商无效');
 const str=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
 const base_url=str(b.base_url,1000).replace(/\/+$/,'');let url;try{url=new URL(base_url)}catch{throw new Problem(400,'请输入有效的 HTTPS 接口地址')}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||/\/(chat\/completions)$/.test(url.pathname))throw new Problem(400,'请填写 HTTPS Base URL，不包含密钥、参数或 /chat/completions');
 const host=url.hostname.toLowerCase().replace(/^\[|\]$/g,'');
 if(host==='0.0.0.0'||host==='metadata.google.internal'||host.endsWith('.metadata.goog')||host==='metadata.goog'||host==='fd00:ec2::254'||/^169\.254\./.test(host))throw new Problem(400,'禁止使用云元数据或保留地址');
 if(preset.id==='qwen'&&!isOfficialQwen(base_url))throw new Problem(400,'千问配置请使用百炼地址；企业网关请选择自定义 API');
 if(typeof b.api_key==='string'&&b.api_key.trim()&&!str(b.api_key,2000))throw new Problem(400,'API Key 格式无效');
 const model=str(b.model,200),name=str(b.name,100)||preset.name,api_key=str(b.api_key,2000)||old?.api_key;
 if(preset.id==='custom'&&!str(b.name,100))throw new Problem(400,'请填写自定义 API 的配置名称');
 if(!model||!api_key||/[\r\n]/.test(api_key))throw new Problem(400,'请填写模型 ID 和 API Key');
 if(isSearchKey(api_key))throw new Problem(400,YUANBAO_MODEL_KEY_ERROR);
 if(old&&(old.base_url!==base_url||old.provider!==preset.id)&&!str(b.api_key,2000))throw new Problem(400,'修改厂商或接口地址时请重新填写 API Key');
 return {id:old?.id||randomUUID(),provider:preset.id,name,base_url,model,api_key};
 }
 async function testConnection(b){
  const c=validateConfig(b);
  if(env.GEO_NO_EXTERNAL_MODELS==='1')throw new Problem(503,'当前环境已禁用外部模型请求。');
  const start=Date.now();
  await client(c,'模型').generate([{role:'user',content:'Reply with OK.'}],{connectionTest:true});
  return {ok:true,latency_ms:Date.now()-start};
 }
 function yuanbaoKey(value){
  const key=typeof value==='string'?value.trim():'';
  if((value!=null&&typeof value!=='string')||key.length>2000||/\s/.test(key))throw new Problem(400,'API Key 格式无效');
  const current=resolveYuanbaoSearchKey();
  if(key&&key!==current&&state.configs.some(c=>c.api_key===key))throw new Problem(400,'此密钥已用于模型配置，请填写元宝搜索 API Key。');
  if(!key&&!current)throw new Problem(400,'请填写元宝搜索 API Key。');
  return key||current;
 }
 async function testYuanbaoSearch(b){
  const key=yuanbaoKey(b.api_key),version=yuanbaoSearchVersion(b.version);
  if(env.GEO_NO_EXTERNAL_MODELS==='1')throw new Problem(503,'当前环境已禁用外部模型请求。');
  const result=await queryYuanbaoSearch({fetchImpl,key,version,question:'深圳市图书馆',timeoutMs:15000});
  return {ok:true,result_count:result.Pages.length};
 }
 function update(b){
 if(b.action==='yuanbao-search'){
  const key=yuanbaoKey(b.api_key);
  if(key!==resolveYuanbaoSearchKey()){
   writePrivate(searchKeyPath,key);
   savedSearchKey=key;
  }
  return list();
 }
 const next=structuredClone(state);
 if(b.action==='default'){if(!next.configs.some(c=>c.id===b.id))throw new Problem(400,'请选择已配置的模型');next.default_id=b.id;}
 else if(b.action==='delete'){if(b.id===active?.id)throw new Problem(400,'请先将其他模型设为默认');next.configs=next.configs.filter(c=>c.id!==b.id);}
 else{
 const c=validateConfig(b),index=next.configs.findIndex(x=>x.id===c.id);
 if(index<0)next.configs.push(c);else next.configs[index]=c;
 if(!next.default_id)next.default_id=c.id;
 }
 return persist(next);
 }
 function resolveProvider(providerId){
  if(env.GEO_NO_EXTERNAL_MODELS==='1')return null;
  const matches=state.configs.filter(c=>c.provider===providerId&&c.api_key&&!isSearchKey(c.api_key));
  if(!matches.length)return null;
  const chosen=matches.find(c=>c.id===state.default_id)||matches[0];
  return {id:chosen.id,provider:chosen.provider,name:chosen.name,base_url:chosen.base_url,model:chosen.model,api_key:chosen.api_key};
 }
 // Monitoring selects the first configured credential for its own provider,
 // independently of which model is the default for question generation/judging.
 function resolveMonitorProvider(providerId){
  if(env.GEO_NO_EXTERNAL_MODELS==='1')return null;
  const chosen=state.configs.find(c=>c.provider===providerId&&c.api_key&&!isSearchKey(c.api_key));
  return chosen?{...chosen}:null;
 }
 function configuredProviders(){
  if(env.GEO_NO_EXTERNAL_MODELS==='1')return [];
  const available=state.configs.filter(c=>c.api_key&&!isSearchKey(c.api_key));
  return available.map(({id,provider,name,model,base_url})=>({id,provider,name,model,base_url}));
 }
 function previewClient(id){
  const config=state.configs.find(c=>c.id===id&&c.api_key&&!isSearchKey(c.api_key));
  return config&&env.GEO_NO_EXTERNAL_MODELS!=='1'?client(config):null;
 }
 return {list,update,testConnection,testYuanbaoSearch,resolveYuanbaoSearchKey,previewClient,resolveProvider,resolveMonitorProvider,configuredProviders,status(){return active&&managed?{...client(active).status(),...last,default_id:active.id,providers:state.configs.map(c=>client(c).status())}:legacy.status()},async generate(messages,options={}){if(!active||!managed)return legacy.generate(messages,options);const reply=await client(active).generate(messages);(options.validate??(()=>{}))(reply);last={connection_verified:true,last_success_at:new Date().toISOString(),last_provider:reply.provider,last_model:reply.model};return reply;}};
}
