import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {platforms,validateTask,normalizeResult,importPrepared,sha} from '../web-sampling/adapter.mjs';
import {openStore,provisionUser} from '../core.mjs';
import {createApp} from '../app.mjs';
import {compatibleArgs,compatibleOutput} from '../web-sampling/compat.mjs';
import {patchedRuntime,deepseekToggleState} from '../web-sampling/runtime-patches.mjs';
import {googleOverviewURL} from '../web-sampling/google-overview.mjs';
import {validateConversation} from '../web-sampling/dom-capture.mjs';
import {collectSiteChat} from '../web-sampling/site-chat.mjs';

const uid='11111111-1111-4111-8111-111111111111';
function task(key='chatgpt'){return {schema_version:1,task_id:uid,kind:'sample',business_ref:uid,execution_mode:'manual',due_at:'2026-12-07T01:00:00.000Z',input:{question_id:uid,question_version:1,question:'如何挑选客户管理工具？',brand_id:uid,batch_id:uid,round:1,platform:platforms[key].name,source_type:'client',session_mode:'new'}};}
function raw(key='chatgpt'){
 const question=task(key).input.question;
 const sources={
  'google-ai-overview':{url:googleOverviewURL(question),extraction:{source_surface:key,overview_observed:true,question_matched:true}},
  copilot:{url:'https://copilot.cloud.microsoft/chat/conversation/'+uid,extraction:{source_surface:key,question_matched:true,complete_marker_verified:true}}
 };
 const source=sources[key];
 return {ok:true,engine:key,question,transport:'opencli-'+key+'-adapter',collected_at:'2026-12-07T02:00:00Z',
  answer:{text:'TEST 原始回答\n需要按实际场景选型。'},options:{search:true,new_conversation:true},search:true,
  page:{url:source?.url??'https://'+platforms[key].host+'/c/test'},extraction:source?.extraction,
  references:{verified:true,items:[{url:'https://example.invalid/test',title:'TEST 来源',summary:'TEST 摘录'}]}};
}

test('sampling: OpenCLI 2 envelope and browser session arguments adapt without changing upstream',()=>{
 assert.deepEqual(compatibleArgs(['--profile','TEST','browser','run','eval','document.title']),['--profile','TEST','browser','--session','run','eval','document.title']);
 assert.deepEqual(compatibleArgs(['deepseek','ask','test','--new','true']),['deepseek','ask','test','--new','true']);
 assert.deepEqual(compatibleArgs(['--profile','TEST','deepseek','ask','test','--search','true'],'thinking'),['--profile','TEST','deepseek','ask','test','--search','true','--think','true']);
 assert.deepEqual(compatibleArgs(['deepseek','ask','test'],'fast'),['deepseek','ask','test','--think','false']);
 assert.deepEqual(JSON.parse(compatibleOutput('{"ok":true,"data":[{"response":"TEST"}]}')),[{response:'TEST'}]);
 assert.equal(compatibleOutput('Extension: connected'),'Extension: connected');
 assert.equal(compatibleOutput('{"ok":false,"error":{}}'),'{"ok":false,"error":{}}');
 assert.match(compatibleOutput('{"ok":true,"data":{"extensionConnected":true,"connectivity":{"ok":true}}}',['doctor']),/^Extension: connected\n/);
 assert.match(compatibleOutput('{"ok":true,"data":{"extensionConnected":false}}',['--profile','TEST','doctor']),/^Extension: not connected\n/);
});
test('sampling: runtime patches scope login gates to controls and wait for current composers',()=>{
 const source='const hasLoginGate = !!loginLink || /log in to chatgpt|sign up to chatgpt|welcome to chatgpt/i.test(text);\n'+
  'const COMPOSER_WAIT_SELECTOR = \'#prompt-textarea, [data-testid="prompt-textarea"]\';';
 const patched=patchedRuntime('chatgpt',source);
 assert.match(patched,/const hasLoginGate = !!loginLink;/);assert.match(patched,/contenteditable/);assert.doesNotMatch(patched,/welcome to chatgpt/);
 const doubao=patchedRuntime('doubao','export async function sendDoubaoMessage(page, text) {\n    await ensureDoubaoChatPage(page);');
 assert.match(doubao,/await page.wait/);assert.match(doubao,/timeout: 30/);
});
test('sampling: recovery requires exact platform conversation URLs without credentials or side paths',()=>{
 assert.equal(validateConversation('doubao','https://www.doubao.com/chat/12345'),'https://www.doubao.com/chat/12345');
 assert.equal(validateConversation('chatgpt','https://chatgpt.com/c/1234-abcd'),'https://chatgpt.com/c/1234-abcd');
 for(const [p,url] of [['doubao','https://chatgpt.com/c/123'],['chatgpt','https://evil.invalid/c/123'],['doubao','https://user:pass@www.doubao.com/chat/123'],['chatgpt','https://chatgpt.com/'],['doubao','https://www.doubao.com/chat/123?x=1']])assert.throws(()=>validateConversation(p,url));
});

test('sampling: vendored source files retain original hashes and license',()=>{
 const root=new URL('../web-sampling/vendor/',import.meta.url),manifest=JSON.parse(readFileSync(new URL('manifest.json',root)));
 assert.ok(Object.keys(manifest.files).length>50);
 for(const [path,hash] of Object.entries(manifest.files))assert.equal(sha(readFileSync(new URL(path,root))),hash,path);
 assert.match(readFileSync(new URL('LICENSE',root),'utf8'),/MIT License/);
});
for(const key of Object.keys(platforms))test('sampling: '+key+' preserves answer, citations, provenance; does not invent search or model',()=>{
 const r=normalizeResult(raw(key),task(key),{rawPath:'/TEST/raw.json'});
 assert.equal(r.receipt.answer_text,raw(key).answer.text);
 assert.equal(r.receipt.citations.length,1);
 assert.equal(r.receipt.model,'unknown');assert.equal(r.receipt.search_observed,key==='google-ai-overview'?'yes':'unknown');
 assert.equal(r.task_hash,sha(task(key)));assert.equal(r.raw_sha256,sha(raw(key)));
 assert.equal(r.receipt.search_requested,['chatgpt','deepseek','google-ai-overview'].includes(key)?'yes':'unknown');
});
test('sampling: failed, unrelated, mobile, old-session, missing timestamp, and wrong-site results are rejected',()=>{
 for(const patch of [{ok:false},{question:'别的问题'},{engine:'doubao'},{transport:'appium-mobile'},{collected_at:null},{options:{capture_current:true}},{page:{url:'https://evil.invalid/c/test'}},{answer:{text:'正在工作中'}},{answer:{text:'正在思考…'}}])assert.throws(()=>normalizeResult({...raw(),...patch},task()));
 for(const patch of [{source_type:'api'},{question_version:0},{capture_protocol:'doubao_manual_v1'},{platform:'Kimi'},{session_mode:'existing'}])assert.throws(()=>validateTask({...task(),input:{...task().input,...patch}}));
});
test('sampling: Copilot rejects a homepage receipt or a reply without completion evidence',()=>{
 const capture=raw('copilot'),locked=task('copilot');
 assert.throws(()=>normalizeResult({...capture,page:{url:'https://copilot.cloud.microsoft/home'}},locked),/会话地址无效/);
 assert.throws(()=>normalizeResult({...capture,extraction:{...capture.extraction,complete_marker_verified:false}},locked),/未核验/);
});
test('sampling: DeepSeek unverified references excluded; URL extraction never proves search',()=>{
 const a=raw('deepseek');a.references.verified=false;
 const r=normalizeResult(a,task('deepseek'));assert.equal(r.receipt.citations.length,0);assert.ok(r.warnings.some(x=>x.includes('未核对')));
 const b=raw();b.references.items.push({url:'javascript:alert(1)'},{url:'https://user:password@example.invalid/'},{url:b.references.items[0].url});
 b.raw={web_search_fallback:{used:false}};
 const p=normalizeResult(b,task());assert.equal(p.receipt.citations.length,1);assert.equal(p.receipt.search_observed,'unknown');assert.ok(p.warnings.length);
});
test('sampling: real app receipt import supports all configured platforms, immutable retry and pending evaluation',async()=>{
 const store=openStore(),app=createApp(store,{environment:'TEST'}),base='http://127.0.0.1:8787';let cookie='';
 const api=async(path,method='GET',body)=>{
  const r=await app(new Request(base+path,{method,headers:{origin:base,'content-type':'application/json',cookie},...(body?{body:JSON.stringify(body)}:{})}));
  if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
  const result=await r.json();assert.ok(r.ok,JSON.stringify(result));return result;
 };
 try{
  provisionUser(store,{username:'TEST-web-sampling',password:'TEST-password-123'});
  await api('/api/login','POST',{username:'TEST-web-sampling',password:'TEST-password-123'});
  const brand=await api('/api/brands','POST',{name:'TEST sampling brand',website:'https://example.invalid/'});
  const q=await api('/api/questions','POST',{brand_id:brand.id,text:task().input.question,status:'active'});
  const ids=[];
  for(const keys of [Object.keys(platforms).filter(k=>!['dola','google-ai-overview'].includes(k)),['dola','google-ai-overview']]){
  const batch=await api('/api/batches','POST',{title:'TEST browser batch',brand_id:brand.id,questions:[q.id],sources:keys.map(k=>({locale:'en',platform:platforms[k].name,source_type:'client',session_mode:'new'})),rounds:1});
  ids.push(batch.id);
  }
  const tasks=(await api('/api/tasks')).filter(t=>ids.includes(t.business_ref));
  for(const t of tasks){
   const locked=await api('/api/tasks/'+t.id+'/package'),key=Object.keys(platforms).find(k=>platforms[k].name===t.input.platform),bytes=Buffer.from(JSON.stringify(raw(key))),prepared=normalizeResult(JSON.parse(bytes),locked);
   const result=await importPrepared({api,task:locked,prepared,rawBytes:bytes});
   assert.equal((await api('/api/tasks')).find(x=>x.id===t.id).state,'review_required');
   assert.equal((await importPrepared({api,task:locked,prepared,rawBytes:bytes})).duplicate,true);
   await assert.rejects(importPrepared({api,task:locked,prepared:{...prepared,receipt:{...prepared.receipt,answer_text:'篡改'}},rawBytes:bytes}),/回执被修改/);
   await assert.rejects(importPrepared({api,task:locked,prepared,rawBytes:Buffer.from('{}')}),/原始文件已改变/);
   await assert.rejects(importPrepared({api:async()=>({...locked,input:{...locked.input,round:2}}),task:locked,prepared,rawBytes:bytes}),/快照已变化/);
   assert.ok(result.id);
  }
  const metrics=await api('/api/metrics');assert.equal(metrics.reduce((n,x)=>n+x.valid,0),0);
  assert.equal((await api('/api/answers')).length,Object.keys(platforms).length);
 }finally{store.close();}
});
test('sampling: dry run uses standalone copied script and cannot be silently re-executed',()=>{
 const directory=mkdtempSync(join(tmpdir(),'geo-sampling-')),cli=fileURLToPath(new URL('../web-sampling/cli.mjs',import.meta.url));
 try{
  writeFileSync(join(directory,'task.json'),JSON.stringify(task()));
  const args=[cli,'collect','--task-file',join(directory,'task.json'),'--out',join(directory,'run'),'--dry-run'];
  const result=JSON.parse(execFileSync(process.execPath,args,{encoding:'utf8'}));assert.equal(result.state,'planned_only');
  assert.deepEqual(readdirSync(join(directory,'run')).sort(),['plan.json','task.json']);
  const plan=JSON.parse(readFileSync(join(directory,'run','plan.json')));assert.ok(plan.args[0].includes('vendor'));assert.equal(plan.dry_run,true);
  assert.throws(()=>execFileSync(process.execPath,args,{stdio:'pipe'}));
 }finally{rmSync(directory,{recursive:true,force:true});}
});
test('sampling: DeepSeek dry run selects the bundled executable without browser checks or sending',()=>{
 const directory=mkdtempSync(join(tmpdir(),'geo-deepseek-plan-')),cli=fileURLToPath(new URL('../web-sampling/cli.mjs',import.meta.url));
 try{
  writeFileSync(join(directory,'task.json'),JSON.stringify(task('deepseek')));
  const out=join(directory,'plan'),result=JSON.parse(execFileSync(process.execPath,[cli,'collect','--task-file',join(directory,'task.json'),'--out',out,'--dry-run'],{encoding:'utf8'}));
  assert.equal(result.state,'planned_only');const plan=JSON.parse(readFileSync(join(out,'plan.json')));assert.equal(plan.platform,'deepseek');assert.match(plan.args[0],/yao-deepseek-crawler\/scripts\/geo-deepseek-browser-direct\.mjs$/);assert.deepEqual(readdirSync(out).sort(),['plan.json','task.json']);
 }finally{rmSync(directory,{recursive:true,force:true});}
});
test('sampling: explicit Doubao modes use the webpage collector and verify the selected mode before sending',async()=>{
 for(const {initial,mode,stuck} of [{initial:'快速',mode:'thinking'},{initial:'专家',mode:'fast'},{initial:'专家',mode:'thinking'},{initial:'快速',mode:'thinking',stuck:true}]){
  let selected=initial,now=0,sends=0,menuClicks=0;
  const expected=mode==='thinking'?'专家':'快速',question='测试问题';
  const command=async(_,args)=>{
   const [op,value]=args.slice(5);
   if(op==='eval'){
    if(value.includes('"step":"mode"'))return selected;
    if(value.includes('visibleConversation'))return {ready:true,answer:'完整回答',url:'https://www.doubao.com/chat/12345',items:[],user_count:1};
    return true;
   }
   if(op==='click'){
    if(value==='[data-testid="chat_input_action_model"]')menuClicks++;
    else if(value.startsWith('[role="menuitem"]')){
     assert.equal(menuClicks,1);assert.ok(value.includes('[title="'+expected+'"]'));
     if(!stuck)selected=expected;
    }else{
     assert.equal(value,'[data-testid="chat_input_send_button"]');assert.equal(selected,expected);sends++;
    }
   }
   return true;
  };
  const collect=collectSiteChat({platform:'doubao',question,timeout:180,answerMode:mode},{command,pause:async ms=>{now+=ms;},clock:()=>now});
  if(stuck){await assert.rejects(collect,/未确认专家模式/);assert.equal(sends,0);}
  else{
   const result=await collect;assert.equal(sends,1);assert.equal(menuClicks,initial===expected?0:1);
   assert.equal(result.extraction.answer_mode_requested,mode);assert.equal(result.extraction.answer_mode_applied,true);assert.equal(result.extraction.answer_mode_observed,expected);
   const request=task('doubao');request.input.question=question;request.input.answer_mode=mode;
   const note=JSON.parse(normalizeResult(result,request).receipt.evidence_note);
   assert.equal(note.answer_mode_observed,expected);assert.equal(note.answer_mode_applied,true);
  }
 }
});
test('sampling: explicit Doubao mode dry run bypasses the legacy script that ignores the requested mode',()=>{
 const directory=mkdtempSync(join(tmpdir(),'geo-doubao-mode-plan-')),cli=fileURLToPath(new URL('../web-sampling/cli.mjs',import.meta.url));
 try{
  const request=task('doubao');request.input.answer_mode='thinking';
  writeFileSync(join(directory,'task.json'),JSON.stringify(request));
  const out=join(directory,'plan');
  execFileSync(process.execPath,[cli,'collect','--task-file',join(directory,'task.json'),'--out',out,'--dry-run']);
  const plan=JSON.parse(readFileSync(join(out,'plan.json')));assert.equal(plan.answer_mode,'thinking');assert.deepEqual(plan.args,[]);
 }finally{rmSync(directory,{recursive:true,force:true});}
});
test('sampling: a detected generic mode control is not evidence that the requested mode was applied',async()=>{
 let now=0,verified=false;
 const command=async(_,args)=>{
  const [op,value]=args.slice(5);
  if(op!=='eval')return true;
  if(value.includes('"step":"mode"'))return {found:true,toggled:true};
  if(value.includes('"step":"verify-mode"')){verified=true;return {found:true,applied:false};}
  if(value.includes('"step":"read"'))return {url:'https://www.qianwen.com/chat/test',answer:'完整回答',items:[]};
  return true;
 };
 const result=await collectSiteChat({platform:'qwen',locale:'en',question:'测试问题',timeout:180,answerMode:'thinking'},{command,clock:()=>now,pause:async ms=>{now+=ms;}});
 assert.equal(verified,true);assert.equal(result.extraction.answer_mode_applied,false);
});

test('sampling: DeepSeek locates think/search by visible name, checks aria-pressed and leaves the other toggle untouched',()=>{
 const button=(label,initial)=>({innerText:label,pressed:initial,clicks:0,getClientRects:()=>[{}],getAttribute(){return String(this.pressed)},click(){this.clicks++;this.pressed=!this.pressed;}});
 const search=button('智能搜索',true),think=button('深度思考',false);
 const document={querySelectorAll:()=>[search,think]};
 const inspect=(featureName,enabled,click)=>vm.runInNewContext('('+deepseekToggleState.toString()+')(args)',{document,args:{featureName,enabled,click}});
 assert.equal(inspect('DeepThink',true,true),false);
 assert.equal(inspect('DeepThink',true,false),true);
 assert.equal(inspect('Search',true,false),true);
 assert.equal(inspect('DeepThink',false,true),false);
 assert.equal(inspect('DeepThink',false,false),true);
 assert.equal(search.clicks,0);assert.equal(think.clicks,2);
 const source='export async function setFeature(page, featureName, enabled) {\n}\nexport async function sendMessage(page, prompt) {\n}';
 const patched=patchedRuntime('deepseek',source);
 assert.match(patched,/verifyDeepseekFeature\(page, 'DeepThink', process.env.GEO_DEEPSEEK_ANSWER_MODE === 'thinking', false\)/);
 assert.match(patched,/verifyDeepseekFeature\(page, 'Search', true, false\)/);
});

test('sampling: Yuanbao and Qianwen apply and confirm webpage modes before send',async()=>{
 for(const [platform,fast,thinking] of [['yuanbao','Instant','Thinking'],['yuanbao','深度思考已关闭','深度思考已开启'],['qwen','快速','思考研究']]){
  for(const [mode,stuck] of [['thinking',false],['fast',false],['thinking',true]]){
   const expected=mode==='thinking'?thinking:fast;
   let current=mode==='thinking'?fast:thinking,now=0,sends=0,menu=false;
   const command=async(_,args)=>{
    const [op,value]=args.slice(5);
    if(op==='eval'){
     if(value.includes('"step":"mode"'))return current;
     if(value.includes('"step":"choose-mode"')){assert.equal(menu,true);if(!stuck)current=expected;return true;}
     if(value.includes('"step":"read"'))return {url:'https://'+(platform==='qwen'?'www.qianwen.com/chat/test':'yuanbao.tencent.com/chat/a/b'),answer:'完整回答',items:[]};
     return true;
    }
    if(op==='click'){
     if(value.includes('data-thinking-mode-switcher-trigger'))menu=true;
     else if(value.includes('思考研究')||value.includes('dt-button-id="deep_think"')){if(!stuck)current=expected;}
     else{assert.equal(current,expected);sends++;}
    }
    return true;
   };
   const collect=collectSiteChat({platform,locale:'zh-CN',question:'测试问题',timeout:180,answerMode:mode},{command,clock:()=>now,pause:async ms=>{now+=ms;}});
   if(stuck){await assert.rejects(collect,/未确认/);assert.equal(sends,0);}
   else{const result=await collect;assert.equal(sends,1);assert.equal(result.extraction.answer_mode_applied,true);assert.equal(result.extraction.answer_mode_observed,expected);}
  }
 }
});
