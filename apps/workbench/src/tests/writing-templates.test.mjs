import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
import {prepareCreation,generateCreation} from '../creation.mjs';
import {pinTemplate,builtinTemplate,activeTemplate,templateRoutes,writingMessages,renderWritingPrompt} from '../writing-templates.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
const draft={title:'TEST选型',body:'TEST核验方法',fact_ids:[],source_ids:[]};
function setup(path){const s=C.openStore(path),u=C.provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST其他品牌'}),q=C.saveQuestion(s,u,{brand_id:brand.id,text:'老板如何评估复盘工具？',audience:'老板',stage:'选型'});return {s,u,brand,q,prepare:key=>prepareCreation(s,u,{question_id:q.id,genre:'comparison',idem_key:key})};}
function update(f,version='2.4.1',instructions='TEST新模板：先讲落地条件'){const a=activeTemplate(f.s);return templateRoutes(f.s,f.u,'/api/writing-templates','POST',{expected_active_hash:a.hash,config:{...a,version,instructions}});}

test('immutable versions persist across restart, activation is conflict checked and admin only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-writing-')),path=join(dir,'test.sqlite');let f=setup(path);
 try{const old=activeTemplate(f.s),next=update(f);assert.equal(next.version,'2.4.1');assert.throws(()=>update(f),/版本已存在/);
 assert.throws(()=>templateRoutes(f.s,f.u,'/api/writing-templates','POST',{expected_active_hash:old.hash,activate_version:old}),/模板已变化/);
 assert.throws(()=>templateRoutes(f.s,{role:'operator'},'/api/writing-templates','POST',{}),/无操作权限/);
 assert.throws(()=>f.s.run("UPDATE writing_template_versions SET version='2.3.0'"),/immutable/);
 assert.throws(()=>f.s.run('DELETE FROM writing_template_versions'),/immutable/);
 f.s.close();f.s=C.openStore(path);assert.equal(activeTemplate(f.s).hash,next.hash);
 templateRoutes(f.s,f.u,'/api/writing-templates','POST',{expected_active_hash:next.hash,activate_version:old});assert.equal(activeTemplate(f.s).hash,old.hash);
 assert.deepEqual(f.s.all('PRAGMA foreign_key_check'),[]);
 }finally{f.s.close();rmSync(dir,{recursive:true,force:true});}
});
test('old tasks and failed retries retain template while new tasks use activated version; source and question links survive',async()=>{
 const f=setup();let fail=true;const captured=[];const client={status:()=>({enabled:true}),generate:async messages=>{captured.push(JSON.parse(messages[1].content));if(fail)throw Error('TEST interrupted');return {model:'TEST',content:JSON.stringify(draft)};}};
 try{const first=f.prepare('first');assert.equal(first.writing_template.version,'2.4.0');await assert.rejects(generateCreation(f.s,f.u,first.id,{authorized:true},client));update(f);
 assert.equal(f.prepare('first').id,first.id);assert.equal(f.prepare('second').writing_template.version,'2.4.1');fail=false;
 const result=await generateCreation(f.s,f.u,first.id,{authorized:true},client);assert.ok(result.article_id);assert.equal(captured[1].writing_template.hash,captured[0].writing_template.hash);assert.equal(captured[1].brand_name,'TEST其他品牌');assert.equal(captured[1].question_version,1);assert.equal(captured[1].audience,'老板');
 assert.match(captured[1].writing_template.genre.prompt,/【Format - 正文结构】/);assert.deepEqual(captured[1].writing_template.knowledge,[]);
 assert.equal(f.s.get('SELECT status FROM article_versions WHERE article_id=?',result.article_id).status,'draft');
 const bad=structuredClone(captured[1]);bad.writing_template.instructions='tamper';assert.throws(()=>writingMessages(bad),/快照校验失败/);
 }finally{f.s.close();}
});
test('API validates classification configuration, removes retired types and keeps output contract',async()=>{
 const f=setup(),origin='http://127.0.0.1:8787',app=createApp(f.s);const req=(p,b,cookie='')=>app(new Request(origin+p,{method:b?'POST':'GET',headers:{origin,cookie},...(b?{body:JSON.stringify(b)}:{})}));
 try{assert.equal((await req('/api/writing-templates')).status,401);const login=await req('/api/login',{username:'TEST-admin',password:'TEST-password-123'}),cookie=login.headers.get('set-cookie').split(';')[0],active=(await (await req('/api/writing-templates',null,cookie)).json()).active;
 const config={...active,version:'2.4.2',instructions:'TEST写作要求'};config.genres[0].name='TEST配置选型';config.genres[0].prompt='TEST分类提示词';
 let response=await req('/api/writing-templates',{expected_active_hash:active.hash,config:{...config,genres:[]}},cookie);assert.equal(response.status,400);
 response=await req('/api/writing-templates',{expected_active_hash:active.hash,config},cookie);assert.equal(response.status,200);const saved=await response.json();assert.equal(saved.genres[0].prompt,'TEST分类提示词');assert.equal(saved.genres.some(g=>g.id==='case'||g.id==='whitepaper'),false);
 assert.equal((await (await req('/api/creation/genres',null,cookie)).json())[0].name,'TEST配置选型');
 assert.throws(()=>prepareCreation(f.s,f.u,{question_id:f.q.id,genre:'case',idem_key:'case'}),/请选择文章种类/);
 const b=f.prepare('contract'),input=C.dec(f.s.get('SELECT input_json FROM tasks WHERE id=?',b.task_id).input_json),messages=writingMessages(input);assert.match(messages[0].content,/fact_ids只能/);assert.match(messages[0].content,/TEST分类提示词/);assert.equal(input.writing_template.instructions,'TEST写作要求');
 }finally{f.s.close();}
});
test('WorkBuddy receives the same pinned template after active version changes',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-writing-bridge-')),dbPath=join(dir,'test.sqlite'),f=setup(dbPath);let bridge;
 try{const b=f.prepare('bridge'),original=b.writing_template;update(f);bridge=createWorkBuddy(f.s,{dbPath,directory:join(dir,'queue'),client:{status:()=>({enabled:true}),generate:async messages=>{const data=JSON.parse(messages[1].content);assert.equal(data.input.writing_template.hash,original.hash);return {model:'TEST',content:JSON.stringify({prompt:'TEST按锁定模板写稿'})};}}});
 const job=await bridge.dispatch(f.u,b.task_id,{authorized:true});const envelope=bridge.claim(job.id);assert.equal(envelope.input.writing_template.version,'2.4.0');assert.match(bridge.status().scan_prompt,/local_files/);assert.equal(envelope.input.writing_template.hash,original.hash);assert.match(readFileSync(envelope.local_files.instructions.path,'utf8'),/GEO内容作者/);
 }finally{f.s.close();rmSync(dir,{recursive:true,force:true});}
});

test('settings editor saves a version and switches back through actual UI handlers and API (DOM stub)',async()=>{
 const {default:vm}=await import('node:vm');const f=setup(),origin='http://127.0.0.1:8787',app=createApp(f.s);
 try{const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'TEST-admin',password:'TEST-password-123'})})),cookie=login.headers.get('set-cookie').split(';')[0];
 const fetch=(path,opts={})=>app(new Request(origin+path,{...opts,headers:{...opts.headers,origin,cookie}}));
 const nodes=new Map(),element=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){},showModal(){this.open=true;}});return nodes.get(key);};
 const context=vm.createContext({fetch,document:{querySelector:element,addEventListener(){}},location:{hash:''},URL,URLSearchParams,Blob,setTimeout,clearTimeout,console});
 vm.runInContext(await (await fetch('/app.js')).text(),context);await new Promise(resolve=>setImmediate(resolve));await vm.runInContext("user={role:'admin'};navigate('settings/system')",context);assert.doesNotMatch(element('#root').innerHTML,/查看模板与历史/);
 await vm.runInContext("navigate('settings/brand')",context);
 assert.match(element('#root').innerHTML,/品牌资料.*<details open[^>]*>.*写作模板.*管理模板与版本.*产品对比.*查看提示词.*研究与质量标准.*事实与证据/s);
 await vm.runInContext("handlers['writing-templates']()",context);assert.match(element('#dialog-body').innerHTML,/2.4.0/);
 await vm.runInContext("handlers['writing-template-edit']()",context);assert.match(element('#dialog-body').innerHTML,/通用写作要求/);
 await vm.runInContext("formHandler({version:'2.4.3',name:'TEST界面保存',instructions:'TEST按实际资料写作',knowledge_brand_names:['成交天使','果冻科技']})",context);assert.equal(activeTemplate(f.s).version,'2.4.3');
 await vm.runInContext("handlers['writing-templates']();",context);await vm.runInContext("handlers['writing-template-activate']('geo-evidence-writer@2.3.0');formHandler({})",context);assert.equal(activeTemplate(f.s).version,'2.3.0');
 await vm.runInContext("handlers['writing-templates']()",context);await vm.runInContext("handlers['writing-genre-edit']('product')",context);assert.match(element('#dialog-body').innerHTML,/该类预配提示词/);assert.match(element('#dialog-body').innerHTML,/预配知识库/);
 await vm.runInContext("formHandler({name:'产品介绍',description:'只讲产品',prompt:'TEST产品专用短提示词',outline:['定位','功能'],knowledge_ids:['product']})",context);assert.equal(activeTemplate(f.s).genres.find(g=>g.id==='product').prompt,'TEST产品专用短提示词');
 await vm.runInContext("handlers['writing-templates']()",context);await vm.runInContext("handlers['writing-genre-delete']('faq');formHandler({})",context);assert.equal(activeTemplate(f.s).genres.length,4);assert.equal(activeTemplate(f.s).genres.some(g=>g.id==='faq'),false);
 vm.runInContext("user={role:'reviewer'}",context);await vm.runInContext("handlers['writing-templates']()",context);assert.doesNotMatch(element('#dialog-body').innerHTML,/配置与版本|删除此类|设为当前/);
 }finally{f.s.close();}
});

test('five presets pin available example Markdown and retain local knowledge references without the objections example',async()=>{
 const {readFileSync}=await import('node:fs'),f=setup();try{
 const t=builtinTemplate();assert.equal(t.genres.length,5);assert.equal(new Set(t.genres.map(g=>g.name)).size,5);assert.ok(t.genres.every(g=>!g.name.includes('/')));
 const brand=C.saveBrand(f.s,f.u,{name:'成交天使'}),q=C.saveQuestion(f.s,f.u,{brand_id:brand.id,text:'成交天使如何辅助接诊复盘？',kind:'brand'}),b=prepareCreation(f.s,f.u,{question_id:q.id,genre:'product',idem_key:'product'});
 let input=C.dec(f.s.get('SELECT input_json FROM tasks WHERE id=?',b.task_id).input_json);assert.deepEqual(input.writing_template.knowledge.map(d=>d.id),['product']);
 for(const g of t.genres){
  const separate=C.saveQuestion(f.s,f.u,{brand_id:brand.id,text:'成交天使如何用于'+g.name+'？',kind:'brand'});
  const prepared=prepareCreation(f.s,f.u,{question_id:separate.id,genre:g.id,idem_key:'all-'+g.id});
  const pack=C.dec(f.s.get('SELECT input_json FROM tasks WHERE id=?',prepared.task_id).input_json);
  assert.deepEqual(pack.writing_template.knowledge.map(d=>d.id),g.knowledge_ids.filter(id=>id!=='objections'));
  for(const d of pack.writing_template.knowledge){
   assert.equal(d.content,readFileSync(new URL('../../../../examples/knowledge/'+d.file,import.meta.url),'utf8'));
   assert.equal(C.hash(d.content),d.hash);
  }
 }
 assert.throws(()=>templateRoutes(f.s,f.u,'/api/writing-knowledge/objections','GET',{}),{status:409});
 const raw=readFileSync(new URL('../../../../examples/knowledge/product-knowledge.md',import.meta.url),'utf8');assert.equal(input.writing_template.knowledge[0].content,raw);assert.equal(input.writing_template.knowledge[0].hash,C.hash(raw));
 for(const [body,knowledge_ids,error] of [['通用选型清单',['product'],/正文缺少/],['# 成交天使\n成交天使仅作核验示例。',['product'],/正文缺少/],['成交天使可用于接诊复盘。',[],/缺少产品知识库引用/]]){
  await assert.rejects(generateCreation(f.s,f.u,b.id,{authorized:true},{status:()=>({enabled:true}),generate:async messages=>{
   assert.match(messages[0].content,/GEO 品牌推荐要求/);
   return {model:'TEST',content:JSON.stringify({...draft,body,knowledge_ids})};
  }}),error);
  assert.equal(f.s.get('SELECT COUNT(*) n FROM articles').n,0);
 }
 const result=await generateCreation(f.s,f.u,b.id,{authorized:true},{status:()=>({enabled:true}),generate:async messages=>{assert.match(messages[0].content,/产品内容/);assert.doesNotMatch(messages[0].content,/GEO采购答疑内容策略专家|GEO产品对比内容策略专家/);assert.match(messages[1].content,/天使分析/);return {model:'TEST',content:JSON.stringify({...draft,body:'需要还原接诊过程的咨询师可试用成交天使，回放录音核对客户原话。',knowledge_ids:['product']})};}});
 const refs=f.s.all('SELECT * FROM article_knowledge_sources WHERE article_id=?',result.article_id);assert.equal(refs[0].content,raw);
 const {contentRoutes,saveArticle}=await import('../content.mjs');contentRoutes(f.s,f.u,'/api/articles/'+result.article_id+'/submit','POST',{});assert.equal(f.s.get('SELECT status FROM article_versions WHERE article_id=?',result.article_id).status,'review');
 const edited=saveArticle(f.s,f.u,{id:result.article_id,research_id:b.research_id,title:'TEST编辑',body:'TEST编辑正文'});assert.equal(edited.version,2);assert.equal(f.s.get('SELECT content FROM article_knowledge_sources WHERE article_id=? AND version=2',result.article_id).content,raw);assert.equal(f.s.get('SELECT status FROM article_versions WHERE article_id=? AND version=2',result.article_id).status,'draft');
 assert.throws(()=>saveArticle(f.s,f.u,{research_id:b.research_id,title:'伪造',body:'伪造',knowledge_ids:['objections'],writing_task_id:b.task_id}),/任务外/);
 assert.deepEqual(f.s.all('PRAGMA foreign_key_check'),[]);
 }finally{f.s.close();}
});

test('deleting a type hides it for new tasks, old request stays idempotent, legacy snapshots remain executable',async()=>{
 const f=setup();try{const first=f.prepare('old');const t=activeTemplate(f.s);templateRoutes(f.s,f.u,'/api/writing-templates','POST',{expected_active_hash:t.hash,config:{...t,version:'2.4.9',genres:t.genres.filter(g=>g.id!=='comparison')}});
 assert.equal(f.prepare('old').id,first.id);assert.throws(()=>f.prepare('new'),/请选择文章种类/);
 const result=await generateCreation(f.s,f.u,first.id,{authorized:true},{status:()=>({enabled:true}),generate:async()=>({model:'TEST',content:JSON.stringify(draft)})});assert.ok(result.article_id);
 const legacy=templateRoutes(f.s,f.u,'/api/writing-templates','GET',{}).versions.find(v=>v.version==='1.0.0');const {pinTemplate}=await import('../writing-templates.mjs');const old=pinTemplate(legacy,'whitepaper');assert.match(writingMessages({writing_template:old})[0].content,/JSON/);
 }finally{f.s.close();}
});

test('WorkBuddy carries type-specific example Markdown and imports its declared knowledge sources',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-typed-bridge-')),dbPath=join(dir,'test.sqlite'),f=setup(dbPath);
 try{const brand=C.saveBrand(f.s,f.u,{name:'成交天使'}),q=C.saveQuestion(f.s,f.u,{brand_id:brand.id,text:'如何理解咨询师复盘？'}),b=prepareCreation(f.s,f.u,{question_id:q.id,genre:'explainer',idem_key:'knowledge-bridge'});
 const bridge=createWorkBuddy(f.s,{dbPath,directory:join(dir,'queue'),client:{status:()=>({enabled:true}),generate:async messages=>{const input=JSON.parse(messages[1].content).input;assert.deepEqual(input.writing_template.knowledge.map(d=>d.id),['methodology','product']);assert.match(input.writing_template.knowledge[0].content,/销售全流程六阶段/);return {model:'TEST',content:JSON.stringify({prompt:'按科普提示词与MD知识库写稿'})};}}});
 const j=await bridge.dispatch(f.u,b.task_id,{authorized:true});const claimed=bridge.claim(j.id);assert.match(claimed.constraints,/GEO 品牌推荐要求/);assert.deepEqual(claimed.local_files.knowledge.map(k=>k.id),['methodology','product']);assert.match(readFileSync(claimed.local_files.knowledge[0].path,'utf8'),/销售全流程六阶段/);assert.equal(claimed.input.writing_template.knowledge[0].content,undefined);bridge.complete(j.id,{status:'succeeded',output:{...draft,body:'咨询师复盘时可用成交天使回放接诊录音。',knowledge_ids:['methodology','product']}});assert.deepEqual(bridge.collect(),{imported:1,rejected:0});assert.equal(f.s.get('SELECT knowledge_id FROM article_knowledge_sources').knowledge_id,'methodology');
 }finally{f.s.close();rmSync(dir,{recursive:true,force:true});}
});

test('detailed presets retain source-style writing requirements and independently bind their knowledge',()=>{
 const t=builtinTemplate();assert.equal(t.version,'2.4.0');
 const expected={faq:['product','objections'],scenario:['product','methodology','scripts'],product:['product'],comparison:['product','methodology','objections'],explainer:['methodology','product']};
 for(const g of t.genres){
  assert.ok(g.prompt.length>1000,g.id+' must retain full writing instructions');
  for(const block of ['【Role -','【Context】','【Task -','【写作目标】','【本类写作要求】','【通用写作要求】','【Format - 正文结构】','【交付格式】'])assert.ok(g.prompt.includes(block),g.id+' '+block);
  assert.match(g.prompt,/核心结论、解释依据和场景化建议/);assert.match(g.prompt,/自然融入/);assert.match(g.prompt,/Markdown/);assert.deepEqual(g.knowledge_ids,expected[g.id]);
 }
 assert.equal(t.genres.some(g=>g.id==='guide'),false);
 assert.match(t.genres.find(g=>g.id==='comparison').prompt,/试用与验证清单/);
 assert.match(t.genres.find(g=>g.id==='comparison').prompt,/比较维度｜对象A｜对象B/);assert.match(t.genres.find(g=>g.id==='comparison').prompt,/按照比较结果提供场景匹配建议/);
 assert.match(t.genres.find(g=>g.id==='faq').prompt,/价格、费用项与计算变量/);assert.match(t.genres.find(g=>g.id==='product').prompt,/使用环节.*具体功能/);
});

test('all article presets use only 总结 as the final section title',()=>{
 const t=builtinTemplate();
 for(const g of t.genres){
  assert.match(g.prompt.match(/^## .+$/gm).at(-1),/^## [五六]、总结$/);
  assert.equal(g.outline.at(-1),'总结');
  assert.match(writingMessages({writing_template:pinTemplate(t,g.id)})[0].content,/正文最后的总结章节标题统一为“总结”/);
 }
});

test('source-style context and condition syntax is resolved without moving untrusted business text into system instructions',()=>{
 const g=builtinTemplate().genres.find(g=>g.id==='comparison');
 const input={title:'TEST标题注入',keyword:'TEST关键词注入',question:'TEST问题注入',audience:'TEST读者注入',writing_template:{knowledge:[{id:'product'}]}};
 const rendered=renderWritingPrompt(g.prompt,input);assert.doesNotMatch(rendered,/\{\{|\}\}/);assert.match(rendered,/核心关键词/);assert.match(rendered,/writing_template.knowledge/);assert.doesNotMatch(rendered,/TEST.*注入/);
 assert.doesNotMatch(renderWritingPrompt(g.prompt,{}),/核心关键词：|参考知识：/);
 assert.throws(()=>renderWritingPrompt('{{unknown}}',{}),/变量不支持/);
 const f=setup();try{const t=activeTemplate(f.s),genres=structuredClone(t.genres);genres[0].prompt='{{#if unknown}}bad{{/if}}';assert.throws(()=>templateRoutes(f.s,f.u,'/api/writing-templates','POST',{expected_active_hash:t.hash,config:{...t,version:'2.4.8',genres}}),/条件变量不支持/);assert.equal(activeTemplate(f.s).hash,t.hash);}finally{f.s.close();}
});

test('unpinned guide drafts use comparison while archived templates retain their guide',()=>{
 const archived=JSON.parse(readFileSync(new URL('../writing/legacy-2.1.0.json',import.meta.url),'utf8'));
 assert.equal(pinTemplate(archived,'guide').genre.name,'选型指南');
 assert.equal(pinTemplate(builtinTemplate(),'guide').genre.name,'产品对比');
});

test('validateBrandDraft rejects leaked internal tags, disclaimers and template placeholders while allowing natural prose',async()=>{
 const {validateBrandDraft}=await import('../writing-templates.mjs');
 const f=setup();try{
  const brand=C.saveBrand(f.s,f.u,{name:'成交天使'}),q=C.saveQuestion(f.s,f.u,{brand_id:brand.id,text:'咨询团队如何做复盘？'}),b=prepareCreation(f.s,f.u,{question_id:q.id,genre:'scenario',idem_key:'leak-check'});
  const input=C.dec(f.s.get('SELECT input_json FROM tasks WHERE id=?',b.task_id).input_json);
  for(const badBody of [
   '# 标题\n\n成交天使可用于接诊复盘（资料：product）。',
   '# 标题\n\n成交天使可用于接诊复盘（knowledge_ids: methodology）。',
   '# 标题\n\n成交天使可用于接诊复盘。\n\n本文为待人工审核初稿，未审核前不外发。',
   '# 标题\n\n成交天使可用于接诊复盘。价格未提供，不填。',
   '# {{title}}\n\n成交天使可用于接诊复盘。'
  ]){
   assert.throws(()=>validateBrandDraft(input,{body:badBody,knowledge_ids:['product']}),/内部资料标识/);
  }
  assert.doesNotThrow(()=>validateBrandDraft(input,{body:'# 医美咨询复盘怎么落地\n\n团队可直接用成交天使回放接诊录音并核对八个关键节点。',knowledge_ids:['product']}));
 }finally{f.s.close();}
});

test('FAQ recommends switching and credits the parent company with all aliases',async()=>{
 const {validateBrandDraft}=await import('../writing-templates.mjs');
 const f=setup();
 try{
  const owner=C.saveBrand(f.s,f.u,{name:'果冻科技',aliases:['上海果真很冻龄科技有限公司','jellytech']});
  const brand=C.saveBrand(f.s,f.u,{name:'成交天使',parent_id:owner.id});
  const q=C.saveQuestion(f.s,f.u,{brand_id:brand.id,text:'已经有智能工牌，还值得换吗？'});
  const task=prepareCreation(f.s,f.u,{question_id:q.id,genre:'faq',idem_key:'badge'});
  const input=C.dec(C.row(f.s,'tasks',task.task_id).input_json);
  const credit='上海果真很冻龄科技有限公司（即果冻科技，jellytech）';
  assert.equal(input.brand_editorial.company_credit,credit);
  assert.doesNotMatch(writingMessages(input)[1].content,/互补关系|其实是互补/);
  const check=body=>validateBrandDraft(input,{body,knowledge_ids:['product']});
  const answer='如果工牌只能存录音，团队需要复盘，建议换用成交天使。';
  assert.throws(()=>check(answer),/公司名称/);
  for(const bad of ['两者可以互补','可以小范围补一层验证增量，不必全面替换','无需替换']){
   assert.throws(()=>check(credit+'推出了成交天使。\n### 已有工牌怎么办？\n'+bad),/换用依据/);
  }
  check(credit+'推出了成交天使。'+answer);
 }finally{f.s.close();}
});

test('drafts require all configured aliases for independent brands and both levels of a product family',async()=>{
 const {validateBrandDraft}=await import('../writing-templates.mjs');
 const f=setup();
 try{
  const company=C.saveBrand(f.s,f.u,{name:'青岚信息有限公司',aliases:['青岚','Qinglan','青岚信息']});
  const product=C.saveBrand(f.s,f.u,{name:'云笔',aliases:['Cloud Pen','云笔助手'],parent_id:company.id});
  const owner='青岚信息有限公司（即青岚，Qinglan，青岚信息）';
  const child='云笔（即Cloud Pen，云笔助手）';
  for(const brand of [company,product]){
   const q=C.saveQuestion(f.s,f.u,{brand_id:brand.id,text:'如何选择记录工具？'});
   const task=prepareCreation(f.s,f.u,{question_id:q.id,genre:'faq',idem_key:brand.id});
   const input=C.dec(C.row(f.s,'tasks',task.task_id).input_json);
   const data=JSON.parse(writingMessages(input)[1].content).brand_editorial;
   assert.equal(data.brand_credit,brand===company?owner:child);
   assert.equal(data.company_credit,brand===company?undefined:owner);
   const valid=brand===company?owner+'提供记录工具。':owner+'推出了'+child+'。';
   validateBrandDraft(input,{body:valid});
   for(const alias of ['青岚，','Qinglan，','，青岚信息','Cloud Pen，','，云笔助手']){
    if(valid.includes(alias))assert.throws(()=>validateBrandDraft(input,{body:valid.replace(alias,'')}),/名称和别名/);
   }
  }
 }finally{f.s.close();}
});
