import {evaluateArticle} from './writing/article-quality.mjs';
import {writingConflict} from './writing-dedup.mjs';
import {brandEditorialContext} from './editorial-data.mjs';
import * as C from './core.mjs';
import {validateTemplate,validateBrandDraft,brandKnowledgeNames,builtinTemplate,activeTemplate,pinTemplate,writingMessages,chooseQuestionGenre} from './writing-templates.mjs';
import {saveArticle} from './content.mjs';
import {writingTitleHistory} from './writing/title-history.mjs';
const {need,txt,enc,dec,row}=C;
const activeGenerations=new Set();
export const GENRES=builtinTemplate().genres;
function publicFacts(s,brand){return C.currentFacts(s).filter(f=>[brand.id,brand.parent_id].includes(f.brand_id)&&f.verification==='verified'&&f.public_allowed);}
export function questionBaseline(s,questionId,brandId){
 const rows=s.all('SELECT a.id,a.platform,a.observed_at,a.answer_text,e.classification,e.competitors FROM answers a LEFT JOIN evaluations e ON e.answer_id=a.id AND e.version=(SELECT MAX(e2.version) FROM evaluations e2 WHERE e2.answer_id=a.id) WHERE a.question_id=? AND a.brand_id=? ORDER BY a.observed_at DESC,a.created_at DESC,a.id DESC LIMIT 6',questionId,brandId);
 if(!rows.length)return null;
 const platforms=[...new Set(rows.map(r=>r.platform).filter(Boolean))];
 const brand_mentioned=rows.some(r=>r.classification&&!['none','unknown'].includes(r.classification));
 const competitors=[...new Set(rows.flatMap(r=>{try{const v=C.dec(r.competitors||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'?x.trim():x&&typeof x.name==='string'&&x.name.trim()&&x.classification!=='none').map(x=>typeof x==='string'?x.trim():x.name.trim()):[];}catch{return [];}}))].slice(0,10);
 const placeholders=rows.map(()=>'?').join(',');
 const top_citations=s.all('SELECT DISTINCT domain FROM citations WHERE answer_id IN ('+placeholders+') ORDER BY domain LIMIT 8',...rows.map(r=>r.id)).map(x=>x.domain).filter(Boolean);
 const answer_excerpts=rows.slice(0,4).map(r=>({platform:r.platform,classification:r.classification??'unknown',summary:String(r.answer_text??'').replace(/\s+/g,' ').trim().slice(0,320)}));
 return {sample_count:rows.length,platforms,brand_mentioned,competitors,top_citations,answer_excerpts,writing_focus:brand_mentioned?'强化差异化场景步骤与可核验细节':'补足现有回答缺失的实操细节与场景方案，并在关键痛点处自然推荐目标品牌'};
}
function creationInfo(s,key){const b=row(s,'content_briefs',key),r=s.get('SELECT research_id FROM research_briefs WHERE brief_id=?',key),t=b.task_id?row(s,'tasks',b.task_id):null;const input=t?dec(t.input_json):null,template=input?.writing_template??null,base=input?.baseline??null;return {...b,writing_template:template?{id:template.id,version:template.version,hash:template.hash}:null,research_id:r?.research_id,task_state:t?.state??null,baseline:base?'monitor':'none',baseline_note:base?'已附带 '+base.sample_count+' 条 AI 回答基线参考':'暂无监测基线，按问题与资料直接创作'};}
function writingQuestion(s,u,b){
 C.edit(u);need(!s.get('SELECT 1 FROM question_deletions WHERE question_id=?',b.question_id),'问题已在回收站，请先恢复',409);const q=row(s,'questions',b.question_id),version=Number(b.question_version??q.current_version);need(version===q.current_version,'问题已改版，请刷新后创作',409);return {q,version};
}
function writingContext(s,u,b,template,{q,version}=writingQuestion(s,u,b)){
 const v=s.get('SELECT * FROM question_versions WHERE question_id=? AND version=?',q.id,version),brand=row(s,'brands',q.brand_id),genre=template.genres.find(g=>g.id===b.genre);
 need(genre,'请选择文章种类');const facts=publicFacts(s,brand),materials=b.materials??[];need(Array.isArray(materials)&&materials.length<=20,'创作资料格式无效');const sources=materials.map(x=>{need(x&&typeof x==='object','来源格式无效');const url=C.url(x.url);need(url,'来源链接不能为空');return {url,title:txt(x.title??'','来源标题',300,false),excerpt:txt(x.excerpt,'真实来源摘录',8000)};});
 if(genre.requires_evidence)need(b.case_authorized===true&&sources.length>0,'真实案例须提供来源摘录并确认公开授权');
 for(const f of facts)if(f.source_url&&f.excerpt&&!sources.some(x=>x.url===f.source_url))sources.push({url:f.source_url,title:'已核实品牌事实',excerpt:f.excerpt});
 const detail=s.get('SELECT * FROM question_details WHERE question_id=? AND version=?',q.id,version),intent=txt(b.intent??v.stage??'','内容目标',1000,false),outline=genre.outline.join('\n'),baseline=questionBaseline(s,q.id,q.brand_id);
 const input={brand_editorial:brandEditorialContext(s,brand.id),writing_template:pinTemplate(template,genre.id,brandKnowledgeNames(s,brand)),...(template.quality_standard?{title_history:writingTitleHistory(s,brand.id,v.text)}:{}),brand_name:brand.name,audience:v.audience,scenario:detail?.scenario??'',intent,stage:v.stage,question_kind:v.kind,brand_id:q.brand_id,question_id:q.id,question_version:version,question:v.text,genre:genre.id,genre_name:genre.name,outline,baseline,public_facts:facts.map(f=>({id:f.id,version:f.current_version,statement:f.statement,source_url:f.source_url,excerpt:f.excerpt})),materials:sources,result_requirements:['title','body','fact_ids','source_ids','knowledge_ids'],instruction:'按问题场景与目标体裁写一篇可直接发布的中文 GEO 文章，开头直答核心问题，语言自然实用，正文不输出内部资料标识或待审声明。'};
 return {q,v,version,genre,detail,intent,outline,sources,input};
}
export function prepareCreation(s,u,b,{dedupe=true}={}){
 const {q,version}=writingQuestion(s,u,b);
 const idem=txt(b.idem_key,'本次创作标识',160),key=C.id(),research=C.id();
 const existing=s.get('SELECT * FROM content_briefs WHERE idem_key=?',idem);if(existing){need(existing.question_id===q.id&&existing.question_version===version&&existing.genre===b.genre,'创作标识已被其他请求使用',409);return {...creationInfo(s,existing.id),duplicate:true};}
 const {v,genre,detail,intent,outline,sources,input}=writingContext(s,u,b,activeTemplate(s),{q,version});
 return s.tx(()=>{
  if(dedupe){
   const conflict=writingConflict(s,q.id);
   if(conflict){
    need(conflict.brief_id,'该问题已有写作任务，请在任务中心处理',409);
    const reused=creationInfo(s,conflict.brief_id);
    return {...reused,duplicate:true,reused:true,reused_job_id:conflict.job_id};
   }
  }
  s.run('INSERT INTO content_briefs(id,brand_id,question_id,question_version,question_snapshot,genre,audience,scenario,intent,idem_key,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',key,q.brand_id,q.id,version,v.text,genre.id,v.audience,detail?.scenario??'',intent,idem,u.id,C.now(),C.now());
  s.run('INSERT INTO research VALUES(?,?,?,?,?,?,?,?)',research,null,'创作目标：'+v.text,outline,enc(sources),sources.length?'尚需人工核实资料适用范围':'尚无研究来源，请补充可核验公开资料；不代表研究已完成',u.id,C.now());
  s.run('INSERT INTO research_briefs VALUES(?,?)',research,key);
  const t=C.createTask(s,u,{kind:'draft',title:'撰稿 · '+v.text,business_ref:research,mode:'ai_assisted',idem_key:'brief:'+key,input:{...input,brief_id:key}});
  s.run('UPDATE content_briefs SET task_id=? WHERE id=?',t.id,key);s.audit(u,'prepare','content_brief',key,{question_id:q.id,version,genre:genre.id});return creationInfo(s,key);
 });
}
function prepareCreationBatch(s,u,b){
 C.edit(u);
 const questions=b.questions,idem=txt(b.idem_key,'本次创作标识',120);
 need(Array.isArray(questions)&&questions.length>0&&questions.length<=500,'请选择 1 至 500 条客户问题');
 need(questions.every(q=>q&&typeof q.question_id==='string'&&q.question_id.length>0&&Number.isSafeInteger(q.question_version)&&q.question_version>0),'问题或版本格式无效');
 need(new Set(questions.map(q=>q.question_id)).size===questions.length,'所选问题重复');
 return s.tx(()=>{
  const template=activeTemplate(s);
  return questions.map(q=>{
   const group=s.get('SELECT genre FROM question_genres WHERE question_id=? AND version=?',q.question_id,q.question_version);
   return prepareCreation(s,u,{
    ...q,genre:chooseQuestionGenre(template,group??{}),materials:b.materials,case_authorized:b.case_authorized,
    idem_key:'batch:'+C.hash(enc([u.id,idem,q.question_id]))
   });
  });
 });
}
function parseDraft(input,reply){
 let draft;
 try{draft=JSON.parse(reply.content.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));txt(draft.title,'标题',300);txt(draft.body,'正文',100000);need(Array.isArray(draft.fact_ids)&&Array.isArray(draft.source_ids),'缺少使用的事实/来源标识');need(draft.fact_ids.every(id=>input.public_facts.some(f=>f.id===id)),'引用了未提供的事实');need(draft.source_ids.every(i=>Number.isSafeInteger(i)&&i>=0&&i<input.materials.length),'引用了未提供的来源');need(Array.isArray(draft.knowledge_ids??[])&&(draft.knowledge_ids??[]).length<=4&&(draft.knowledge_ids??[]).every(id=>input.writing_template.knowledge?.some(d=>d.id===id)),'引用了未提供的知识库');}catch{throw new C.Problem(502,'写作结果格式或来源标识无效；未保存文章，可重试或人工接力');}
 return draft;
}
const previewUsers=new Set();
export async function previewWriting(s,u,b,client){
 C.role(u,'admin');
 need(b.authorized===true,'须确认试写可能计费并仅使用可授权资料',403);
 const active=activeTemplate(s);
 need(b.expected_active_hash===active.hash,'模板已变化，请重新打开后编辑',409);
 const current=active.genres.find(g=>g.id===b.genre);
 need(current&&b.changes,'请选择文章种类');
 const {name,description,prompt,outline,knowledge_ids}=b.changes;
 const candidate=validateTemplate({...active,genres:active.genres.map(g=>g===current?{...g,name,description,prompt,outline,knowledge_ids}:g)});
 const request={question_id:b.question_id,question_version:b.question_version,genre:b.genre};
 const input=writingContext(s,u,request,candidate).input;
 need(input.brand_id===b.brand_id,'客户问题与品牌不匹配');
 const variants=b.compare===true?[writingContext(s,u,request,active).input,input]:[input];
 const model=b.model_id?client?.previewClient?.(b.model_id):client;
 need(model?.status().enabled,'写作模型未配置，请在模型设置中启用可用模型',503);
 need(!previewUsers.has(u.id),'试写正在进行，请稍后再试',409);
 previewUsers.add(u.id);
 try{
  const results=[];
  for(const item of variants){
   need(activeTemplate(s).hash===active.hash&&row(s,'questions',item.question_id).current_version===item.question_version,'模板或问题已变化，请重新试写',409);
   const reply=await model.generate(writingMessages(item));
   const draft=parseDraft(item,reply);
   const quality=evaluateArticle({...draft,question:item.question,genre:item.genre,title_history:item.title_history});
   try{validateBrandDraft(item,draft);}catch(e){if(!(e instanceof C.Problem))throw e;quality.issues.push({code:'brand',message:e.message});}
   results.push({title:draft.title,body:draft.body,model:reply.model,quality,knowledge:item.writing_template.knowledge.map(k=>k.name)});
  }
  return {results};
 }finally{previewUsers.delete(u.id);}
}
export async function generateCreation(s,u,key,b,client){
 need(!s.get("SELECT 1 FROM workbuddy_jobs j JOIN content_briefs b ON b.task_id=j.task_id WHERE b.id=? AND j.state IN ('preparing','ready','running','timed_out','handed_off')",key),'该写作任务已交给 WorkBuddy，请等待回传或人工核实',409);
 C.edit(u);const info=creationInfo(s,key);need(info.created_by===u.id||u.role==='admin','只能执行自己创建的写作任务',403);if(info.article_id)return {...info,duplicate:true};need(!activeGenerations.has(key),'正在生成，请稍后查看同一任务',409);if(info.status==='running')need(b.recover===true,'上次生成未完成，请确认中断后恢复',409);need(b.authorized===true,'须确认本次写作可能计费并仅使用公开资料',403);need(client?.status().enabled,'写作模型未配置，可导出写作包由人工或已有AI工具完成',503);
 const q=row(s,'questions',info.question_id);need(q.current_version===info.question_version,'问题已改版，请重新准备创作',409);const task=row(s,'tasks',info.task_id),input=dec(task.input_json),brand=row(s,'brands',info.brand_id),current=publicFacts(s,brand);
 for(const fact of input.public_facts)need(current.some(f=>f.id===fact.id&&f.current_version===fact.version),'引用事实已变化，请重新准备创作',409);
 if(!input.writing_template){input.writing_template=pinTemplate(activeTemplate(s),input.genre||'comparison',brandKnowledgeNames(s,brand));if(input.writing_template.quality_standard)input.title_history=writingTitleHistory(s,brand.id,input.question);s.run('UPDATE tasks SET input_json=? WHERE id=?',enc(input),task.id);s.audit(u,'pin_writing_template','task',task.id,{version:input.writing_template.version,hash:input.writing_template.hash});}
 need(!['canceled','succeeded'].includes(task.state),'写作任务已结束',409);
 s.tx(()=>{need(!writingConflict(s,info.question_id,{excludeTaskId:task.id,dispatchedOnly:true}),'该问题已有待执行或正在写作的任务，请查看原任务',409);s.run("UPDATE content_briefs SET status='running',updated_at=? WHERE id=?",C.now(),key);s.run("UPDATE tasks SET state='running',assignee_id=?,updated_at=? WHERE id=?",u.id,C.now(),task.id);});
 let draft;activeGenerations.add(key);
 try{
  const validate=reply=>{draft=parseDraft(input,reply);validateBrandDraft(input,draft);};
  const executionInput=input.writing_template.quality_standard?{...input,title_history:writingTitleHistory(s,brand.id,input.question)}:input;
  const reply=await client.generate(writingMessages(executionInput),{validate});validate(reply);
  return s.tx(()=>{const fresh=creationInfo(s,key);need(row(s,'tasks',info.task_id).state==='running','任务状态已变化，请人工核实',409);const currentFacts=publicFacts(s,brand);for(const f of input.public_facts)need(currentFacts.some(v=>v.id===f.id&&v.current_version===f.version),'生成期间事实已变化，请重新准备创作',409);need(fresh.status==='running','写作状态已变化',409);need(row(s,'questions',info.question_id).current_version===info.question_version,'生成期间问题已改版，请核实后重新创作',409);const fact_refs=[...new Set(draft.fact_ids)].map(id=>{const f=input.public_facts.find(f=>f.id===id);return {id:f.id,version:f.version}}),source_refs=[...new Set(draft.source_ids)].map(i=>input.materials[i]);const article=saveArticle(s,u,{research_id:info.research_id,title:draft.title,body:draft.body,fact_refs,source_refs,knowledge_ids:draft.knowledge_ids??[],writing_task_id:task.id,channel_note:'问题选题 · '+input.writing_template.genre.name+' · 模板 '+input.writing_template.version});
   s.run("UPDATE content_briefs SET status='draft',article_id=?,model=?,updated_at=? WHERE id=?",article.id,reply.model,C.now(),key);s.audit(u,'generate','content_brief',key,{article_id:article.id,model:reply.model});return {...creationInfo(s,key),quality:article.quality};
  });
 }catch(e){s.tx(()=>{s.run("UPDATE content_briefs SET status='failed',updated_at=? WHERE id=?",C.now(),key);s.run("UPDATE tasks SET state='waiting_human',updated_at=? WHERE id=?",C.now(),task.id);s.audit(u,'generate_failed','content_brief',key,{status:e.status??502});});throw e;}finally{activeGenerations.delete(key);}
}
export async function creationRoutes(s,u,path,method,b,client,url){
 if(path==='/api/writing-templates/preview'&&method==='POST')return previewWriting(s,u,b,client);
 if(path==='/api/creation/genres'&&method==='GET')return activeTemplate(s).genres;
 if(path==='/api/creation/batch'&&method==='POST')return prepareCreationBatch(s,u,b);
 if(path==='/api/creation'){if(method==='POST')return prepareCreation(s,u,b);if(method==='GET')return s.all('SELECT b.*,r.research_id FROM content_briefs b JOIN research_briefs r ON r.brief_id=b.id'+(url.searchParams.get('brand_id')?' WHERE b.brand_id=?':'')+' ORDER BY b.created_at DESC',...(url.searchParams.get('brand_id')?[url.searchParams.get('brand_id')]:[]));}
 const x=path.match(/^\/api\/creation\/([^/]+)(?:\/(generate))?$/);if(x){if(method==='GET'&&!x[2])return creationInfo(s,x[1]);if(method==='POST'&&x[2]==='generate')return generateCreation(s,u,x[1],b,client);}
}
