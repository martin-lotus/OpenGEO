import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const upstreamHashes={chatgpt:'bd7dc451959c27ac6a500dab1379a6c031ddbc9c51dfc98109b57bd56d170777',doubao:'a936b03ec7956b2eef4c86ae098f1d29a0a7896c45e6781416d9bb1cc2142037',deepseek:'ce33db694f7c7cd7ec994423c89792e46632edee2e4b09468bcfd46954a8edc7'};

// Executed inside the browser by the pinned DeepSeek adapter.
export function deepseekToggleState({featureName,enabled,click}){
 const labels=featureName==='DeepThink'?['深度思考','DeepThink','Deep Think']:['智能搜索','联网搜索','Search','Web Search'];
 const matches=[...document.querySelectorAll('.ds-toggle-button[aria-pressed]')].filter(button=>button.getClientRects().length&&labels.includes(button.innerText.trim()));
 if(matches.length!==1)return null;
 const button=matches[0],state=button.getAttribute('aria-pressed');
 if(!['true','false'].includes(state))return null;
 const active=state==='true';
 if(click&&active!==enabled)button.click();
 return active===enabled;
}

async function verifyDeepseekFeature(page,featureName,enabled,click){
 const inspect=allowClick=>page.evaluate('('+deepseekToggleState.toString()+')('+JSON.stringify({featureName,enabled,click:allowClick})+')');
 const initial=await inspect(click);
 if(initial===true)return {ok:true,toggled:false};
 for(let i=0;i<10;i++){
  await page.wait(0.3);
  if(await inspect(false)===true)return {ok:true,toggled:click&&initial===false};
 }
 throw Error('DeepSeek 未确认'+featureName+(enabled?'已开启':'已关闭')+'，本次未发送');
}
export function patchedRuntime(site,source){
 if(site==='chatgpt'){
  // A user's recent chat titled "Welcome to ChatGPT" is not a login gate.
  source=source.replace("const hasLoginGate = !!loginLink || /log in to chatgpt|sign up to chatgpt|welcome to chatgpt/i.test(text);","const hasLoginGate = !!loginLink;");
  source=source.replace("const COMPOSER_WAIT_SELECTOR = '#prompt-textarea, [data-testid=\"prompt-textarea\"]';","const COMPOSER_WAIT_SELECTOR = '#prompt-textarea, [data-testid=\"prompt-textarea\"], [contenteditable=\"true\"][role=\"textbox\"]';");
  source=source.replaceAll('selector: COMPOSER_WAIT_SELECTOR, timeout: 8','selector: COMPOSER_WAIT_SELECTOR, timeout: 30');
  source=source.replace('await page.goto(`${CHATGPT_URL}/new`, { settleMs: 2000 });','await page.goto(`${CHATGPT_URL}/`, { settleMs: 2000 });');
 }else if(site==='doubao'){
  source=source.replace('export async function sendDoubaoMessage(page, text) {\n    await ensureDoubaoChatPage(page);','export async function sendDoubaoMessage(page, text) {\n    await ensureDoubaoChatPage(page);\n    await page.wait({ selector: \'textarea, [contenteditable="true"]\', timeout: 30 });');
 }else if(site==='deepseek'){
  const strict="['fast','thinking'].includes(process.env.GEO_DEEPSEEK_ANSWER_MODE)";
  const entry='export async function setFeature(page, featureName, enabled) {';
  source=source.replace(entry,deepseekToggleState.toString()+'\n'+verifyDeepseekFeature.toString()+'\n'+entry+'\n    if ('+strict+') return verifyDeepseekFeature(page, featureName, enabled, true);');
  const send='export async function sendMessage(page, prompt) {';
  source=source.replace(send,send+'\n    if ('+strict+") {\n        await verifyDeepseekFeature(page, 'DeepThink', process.env.GEO_DEEPSEEK_ANSWER_MODE === 'thinking', false);\n        await verifyDeepseekFeature(page, 'Search', true, false);\n    }");
 }else throw Error('Unknown runtime patch target');
 return source;
}
export function ensureRuntimePatches(){
 const root=new URL('./node_modules/@jackwener/opencli/',import.meta.url);
 if(JSON.parse(readFileSync(new URL('package.json',root))).version!=='2.0.3')throw Error('OpenCLI runtime patch only supports pinned 2.0.3');
 for(const site of Object.keys(upstreamHashes)){
  const file=new URL('clis/'+site+'/utils.js',root),backup=new URL('clis/'+site+'/utils.geogzt-upstream-2.0.3',root);
  const current=readFileSync(file,'utf8'),source=existsSync(backup)?readFileSync(backup,'utf8'):current;
  if(hash(source)!==upstreamHashes[site])throw Error('Unexpected OpenCLI '+site+' source; refusing to overwrite');
  const patched=patchedRuntime(site,source);
  if(current!==source&&current!==patched)throw Error('OpenCLI '+site+' runtime has other edits; refusing to overwrite');
  if(!existsSync(backup))writeFileSync(backup,source,{flag:'wx'});
  if(current!==patched)writeFileSync(file,patched);
 }
}
