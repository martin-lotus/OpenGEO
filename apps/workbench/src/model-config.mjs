import {readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
export const MODEL_ENV_PATH=new URL('../../../config/.env.local',import.meta.url);
export const YUANBAO_MODEL_KEY_ERROR='当前填写的是元宝搜索 API Key，请填写对应模型平台签发的模型 API Key。';
const allowed=new Set(['GEO_ENABLE_AI','GEO_ENABLE_QWEN','ARK_API_KEY','ARK_MODEL','DEEPSEEK_API_KEY','DEEPSEEK_MODEL','DEEPSEEK_BASE_URL','DEEPSEEK_CHAT_COMPLETIONS_URL','QWEN_API_KEY','QWEN_MODEL','QWEN_BASE_URL','QWEN_CHAT_COMPLETIONS_URL','GEO_ENABLE_WORKBUDDY','GEO_WORKBUDDY_DIR','GEO_WORKBUDDY_TIMEOUT_MINUTES','GEO_ENABLE_LOCAL_EXECUTOR','GEO_EXECUTOR_CLIENT','GEO_EXECUTOR_DIR','GEO_EXECUTOR_TIMEOUT_MINUTES','GEO_ENABLE_WEB_MONITOR']);
allowed.add('TENCENTCLOUD_WSA_APIKEY');
// Resolve from the module, never the caller's working directory. Do not execute shell text.
export function loadModelEnvironment({env=process.env,path=MODEL_ENV_PATH}={}){
 let values={};
 try{values=parseEnv(readFileSync(path,'utf8'));}
 catch(e){if(e.code!=='ENOENT')throw Error('无法读取config/.env.local，请检查文件权限和环境变量格式');}
 return {...Object.fromEntries(Object.entries(values).filter(([k])=>allowed.has(k))),...env};
}
