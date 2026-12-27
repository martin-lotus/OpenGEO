// Sends exactly one public question via the production monitor adapter. May incur API charges.
// No production database access, saved answers, or credential output.
import {fileURLToPath} from 'node:url';
import {loadModelEnvironment} from '../apps/workbench/src/model-config.mjs';
import {createModelSettings} from '../apps/workbench/src/model-settings.mjs';
import {executeApiSample} from '../apps/workbench/src/api-monitor.mjs';

const env=loadModelEnvironment();
const settings=createModelSettings({path:fileURLToPath(new URL('../config/.models.local.json',import.meta.url)),env});
const config=settings.resolveMonitorProvider('doubao');
try{
 if(!config)throw Error('未配置火山方舟；请检查 config/.env.local 中的 ARK_API_KEY 或已保存的豆包配置');
 const receipt=await executeApiSample({platform:'doubao',config,question:'今天有哪些人工智能领域的热点新闻？',answerMode:'fast'});
 const evidence=JSON.parse(receipt.evidence_note);
 console.log(JSON.stringify({model:receipt.model,search_requested:receipt.search_requested,search_observed:receipt.search_observed,completed_search_calls:evidence.completed_search_calls,citations:receipt.citations.length,answer_characters:receipt.answer_text.length},null,2));
 if(receipt.search_observed!=='yes')throw Error('未发现已完成的联网搜索调用，此回答不能用于监测');
 console.log('豆包官方联网搜索验证通过');
}catch(e){
 const message=String(e.message||'验证失败');
 console.error(config?.api_key?message.split(config.api_key).join('[REDACTED]'):message);
 process.exitCode=1;
}
