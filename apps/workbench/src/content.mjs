import {articleImages,assertActiveImages} from './image-library.mjs';
import {saveChannel,saveAccount} from './publishing-resources.mjs';
import {queueApprovedDrafts} from './mediasync.mjs';
import {brandEditorialContext} from './editorial-data.mjs';
import {brandKnowledgeNames,activeTemplate,pinTemplate} from './writing-templates.mjs';
import {articleKnowledge} from './writing-knowledge.mjs';
import * as C from './core.mjs';
import {canonicalUrl} from './monitor.mjs';
import {researchContext} from './research-context.mjs';
import {evaluateArticle} from './writing/article-quality.mjs';
import {titleHistory,writingTitleHistory} from './writing/title-history.mjs';
const {need,txt,pick,now,id,enc,dec,row,edit,review,iso,url}=C;
function factRefs(s,refs,brandId){need(Array.isArray(refs)&&refs.length<=100,'事实列表无效');return refs.map(r=>{const f=row(s,'facts',r.id),v=s.get('SELECT * FROM fact_versions WHERE fact_id=? AND version=?',r.id,Number(r.version));need(f.brand_id===brandId||row(s,'brands',brandId).parent_id===f.brand_id,'品牌事实不匹配');need(v&&v.version===f.current_version&&v.verification==='verified'&&v.public_allowed,'事实未核实或版本已变化');return {id:r.id,version:v.version}});}
function materials(b){need(Array.isArray(b)&&b.length<=60,'研究材料无效');return b.map(x=>{const link=url(x.url),excerpt=txt(x.excerpt,'来源摘录',8000);need(link,'请提供来源链接');return {url:link,excerpt,title:txt(x.title??'','标题',300,false)};});}
function finishLinkedTask(s,u,kind,businessRef,resultId){const t=s.get("SELECT * FROM tasks WHERE kind=? AND business_ref=? AND state IN ('queued','assigned','running','waiting_human') ORDER BY created_at DESC LIMIT 1",kind,businessRef);if(!t)return;need(!t.assignee_id||t.assignee_id===u.id||u.role==='admin','非受派人',403);s.run("UPDATE tasks SET state='succeeded',updated_at=? WHERE id=?",now(),t.id);s.run('INSERT INTO attempts VALUES(?,?,?,?,?,?)',id(),t.id,u.id,'succeeded',enc({result_id:resultId}),now());s.audit(u,'return','task',t.id,{result_id:resultId});}
function handoff(s,u,kind,key,b){
 edit(u);let context,source;
 if(kind==='research'){source=row(s,'opportunities',key);const q=s.get('SELECT * FROM question_versions WHERE question_id=? AND version=?',source.question_id,source.question_version);context={brand_id:source.brand_id,title:source.title,gap:source.gap,question:q.text,answer_id:source.answer_id,question_id:source.question_id,question_version:source.question_version};}
 else{context=researchContext(s,key);source=context.research;}
 const previous=s.get('SELECT id,state FROM tasks WHERE idem_key=?',kind+':'+key);if(previous)return {...previous,duplicate:true};
 const br=row(s,'brands',context.brand_id),facts=C.currentFacts(s).filter(f=>[br.id,br.parent_id].includes(f.brand_id)&&f.verification==='verified'&&f.public_allowed).map(({id,current_version,statement,source_url,excerpt})=>({id,version:current_version,statement,source_url,excerpt}));
 const input={brand_editorial:brandEditorialContext(s,br.id),brand_id:br.id,question:context.question,question_id:context.question_id,question_version:context.question_version,opportunity_id:source.opportunity_id??null,opportunity_title:context.title,gap:context.gap,baseline:context.answer_id?'monitor':null,genre:context.genre??null,public_facts:facts,source_links:context.answer_id?s.all('SELECT canonical_url,title,excerpt FROM citations WHERE answer_id=?',context.answer_id):[],result_requirements:kind==='research'?['summary','outline','materials (URL and actual excerpt)','missing']:['title','body','fact_refs','source_refs','channel_note'],...(kind==='draft'?{writing_template:pinTemplate(activeTemplate(s),context.genre||activeTemplate(s).genres[0].id,brandKnowledgeNames(s,br)),brand_name:br.name,research_id:source.id,summary:source.summary,outline:source.outline,materials:dec(source.materials),missing:source.missing}:{})};
 if(input.writing_template?.quality_standard)input.title_history=writingTitleHistory(s,br.id,context.question);
 return C.createTask(s,u,{kind,title:(kind==='research'?'研究 · ':'撰稿 · ')+context.title,business_ref:key,mode:b.mode??'ai_assisted',idem_key:kind+':'+key,input});
}
function research(s,u,b){edit(u);const o=row(s,'opportunities',b.opportunity_id);const key=id(),source=materials(b.materials);need(source.length>0,'研究至少需要一个来源');s.tx(()=>{need(!s.get('SELECT id FROM research WHERE opportunity_id=?',o.id),'已存在研究包',409);s.run('INSERT INTO research VALUES(?,?,?,?,?,?,?,?)',key,o.id,txt(b.summary,'研究摘要',20000),txt(b.outline,'大纲',12000),enc(source),txt(b.missing??'','资料缺口',4000,false),u.id,now());s.run("UPDATE opportunities SET status='accepted' WHERE id=?",o.id);s.audit(u,'create','research',key);finishLinkedTask(s,u,'research',o.id,key);});return {id:key};}
function researchRevision(r){return C.hash(enc([r.summary,r.outline,r.materials,r.missing]));}
function startTopic(s,u,key){
 edit(u);const o=row(s,'opportunities',key);need(o.status!=='deferred','请先恢复待写选题',409);
 return s.tx(()=>{
  let r=s.get('SELECT * FROM research WHERE opportunity_id=?',key);
  if(!r){const researchId=id();s.run('INSERT INTO research VALUES(?,?,?,?,?,?,?,?)',researchId,key,o.gap,'',enc([]),'请补充真实来源与摘录后再提交审核',u.id,now());r=row(s,'research',researchId);s.audit(u,'prepare','research',r.id,{opportunity_id:key});}
  s.run("UPDATE opportunities SET status='accepted' WHERE id=?",key);
  const a=s.get('SELECT id FROM articles WHERE research_id=? AND parent_id IS NULL ORDER BY created_at LIMIT 1',r.id);
  return {research_id:r.id,article_id:a?.id??null};
 });
}
function updateResearch(s,u,key,b){
 edit(u);const r=row(s,'research',key);need(b.expected_revision===researchRevision(r),'资料已被修改，请刷新后再保存',409);
 const source=materials(b.materials??[]),summary=txt(b.summary??'','资料摘要',20000,false),outline=txt(b.outline??'','大纲',12000,false),missing=txt(b.missing??'','资料缺口',4000,false);
 s.tx(()=>{s.run('UPDATE research SET summary=?,outline=?,materials=?,missing=? WHERE id=?',summary,outline,enc(source),missing,key);s.audit(u,'update','research',key,{previous_revision:researchRevision(r)});});
 return {id:key};
}
function articles(s){return s.all('SELECT a.*,v.title,v.body,v.fact_refs,v.source_refs,v.channel_note,v.content_hash,v.status FROM articles a JOIN article_versions v ON a.id=v.article_id AND a.current_version=v.version ORDER BY a.created_at DESC').map(a=>({...a,fact_refs:dec(a.fact_refs),source_refs:dec(a.source_refs),approved_channel_ids:[...new Set(s.all("SELECT channel_ids FROM approvals WHERE article_id=? AND version=? AND content_hash=? AND decision='approved'",a.id,a.current_version,a.content_hash).flatMap(x=>dec(x.channel_ids)))],knowledge_refs:s.all('SELECT knowledge_id,name,file,hash FROM article_knowledge_sources WHERE article_id=? AND version=?',a.id,a.current_version),...((ctx)=>({brief_id:ctx.brief_id??null,question_id:ctx.question_id,question_version:ctx.question_version,genre:ctx.genre,baseline:ctx.baseline}))(researchContext(s,a.research_id))}));}
export function saveArticle(s,u,b){edit(u);const ctx=researchContext(s,b.research_id),r=ctx.research,o={brand_id:ctx.brand_id},key=b.id||id(),old=s.get('SELECT * FROM articles WHERE id=?',key);if(old){need(old.research_id===r.id,'研究包不允许变更');if(b.expected_version!==undefined)need(Number(b.expected_version)===old.current_version,'稿件已被修改，请刷新',409);}if(b.parent_id){const parent=row(s,'articles',b.parent_id);need(parent.brand_id===o.brand_id&&!parent.parent_id,'渠道版本须关联同品牌原创');}
 const version=old?old.current_version+1:1,title=txt(b.title,'标题',300),body=articleImages(s,o.brand_id,title,txt(b.body,'正文',100000),old),refs=factRefs(s,b.fact_refs??[],o.brand_id),source=materials(b.source_refs??dec(r.materials));
 const knowledge=b.knowledge_ids===undefined?(old?s.all('SELECT knowledge_id AS id,name,file,hash,content FROM article_knowledge_sources WHERE article_id=? AND version=?',key,old.current_version):[]):articleKnowledge(s,r.id,b.writing_task_id,b.knowledge_ids);
 const note=txt(b.channel_note??'','渠道要求',2000,false),digest=C.hash(enc({title,body,refs,source,note,...(knowledge.length?{knowledge}: {})}));
 const quality=articleQuality(s,{id:key,brand_id:o.brand_id,research_id:r.id},title,body);
 s.tx(()=>{if(old)s.run('UPDATE articles SET current_version=? WHERE id=?',version,key);else s.run('INSERT INTO articles VALUES(?,?,?,?,?,?)',key,o.brand_id,r.id,version,b.parent_id||null,now());s.run('INSERT INTO article_versions VALUES(?,?,?,?,?,?,?,?,?,?,?)',key,version,title,body,enc(refs),enc(source),note,digest,'draft',u.id,now());for(const doc of knowledge)s.run('INSERT INTO article_knowledge_sources VALUES(?,?,?,?,?,?,?)',key,version,doc.id,doc.name,doc.file,doc.hash,doc.content);s.audit(u,'save_version','article',key,{version});if(!old)finishLinkedTask(s,u,'draft',r.id,key);if(ctx.brief_id)s.run("UPDATE content_briefs SET article_id=?,status='draft',updated_at=? WHERE id=?",key,now(),ctx.brief_id);});return {id:key,version,quality};}
function articleQuality(s,article,title,body){
 const ctx=researchContext(s,article.research_id);
 return evaluateArticle({title,body,question:ctx.question_id?ctx.question:'',genre:ctx.genre,title_history:titleHistory(s,article.brand_id,{excludeArticleId:article.id})});
}
function submitArticle(s,u,key){edit(u);const a=row(s,'articles',key),v=s.get('SELECT * FROM article_versions WHERE article_id=? AND version=?',key,a.current_version);need(['draft','needs_changes'].includes(v.status),'稿件状态不允许提交',409);assertActiveImages(s,a.brand_id,v.body);factRefs(s,dec(v.fact_refs),a.brand_id);need(dec(v.source_refs).length>0||s.get('SELECT 1 FROM article_knowledge_sources WHERE article_id=? AND version=?',key,a.current_version),'请先补充可核验来源，不能将无来源初稿提交审核');s.tx(()=>{s.run("UPDATE article_versions SET status='review' WHERE article_id=? AND version=?",key,a.current_version);s.audit(u,'submit','article',key,{version:a.current_version});});return {id:key};}
function approveArticle(s,u,key,b){review(u);const a=row(s,'articles',key),v=s.get('SELECT * FROM article_versions WHERE article_id=? AND version=?',key,a.current_version);need(b.version===a.current_version&&v.status==='review','稿件版本或状态已变化',409);const allow=Boolean(b.approve),note=txt(b.note,'审核意见',5000),channels=Array.isArray(b.channel_ids)?[...new Set(b.channel_ids)]:[];if(allow){assertActiveImages(s,a.brand_id,v.body);need(b.check_facts&&b.check_sources&&b.check_privacy&&b.check_channel&&b.check_original,'必须完成全部人工质量门禁');need(channels.length>0,'需明确发布渠道');for(const c of channels)row(s,'channels',c);factRefs(s,dec(v.fact_refs),a.brand_id);need(!/待核实|待补充|\[占位\]|TODO|TBD/i.test(v.body),'正文存在待核实或占位内容');}
 const keyA=id();s.tx(()=>{s.run('INSERT INTO approvals VALUES(?,?,?,?,?,?,?,?,?)',keyA,key,a.current_version,v.content_hash,enc(channels),allow?'approved':'rejected',note,u.id,now());s.run('UPDATE article_versions SET status=? WHERE article_id=? AND version=?',allow?'approved':'needs_changes',key,a.current_version);if(allow)queueApprovedDrafts(s,a,v,channels);s.audit(u,'review','article',key,{version:a.current_version,approved:allow});});return {id:keyA,status:allow?'approved':'needs_changes'};}
function saveDevice(s,u,b){edit(u);const key=b.id||id(),args=[txt(b.name,'设备',100),pick(b.type??'manual',['physical','virtual','manual'],'类型'),txt(b.capabilities??'','能力',2000,false),pick(b.status??'unverified',['unverified','available','paused','offline'],'状态'),txt(b.owner_note??'','负责人',200,false)];if(s.get('SELECT id FROM devices WHERE id=?',key))s.run('UPDATE devices SET name=?,type=?,capabilities=?,status=?,owner_note=? WHERE id=?',...args,key);else s.run('INSERT INTO devices VALUES(?,?,?,?,?,?,?)',key,...args,now());s.audit(u,'save','device',key);return{id:key};}
function approvedVersion(s,articleId,channelId){
 const a=row(s,'articles',articleId),v=s.get('SELECT * FROM article_versions WHERE article_id=? AND version=?',a.id,a.current_version);need(v.status==='approved','稿件当前版本未批准',409);assertActiveImages(s,a.brand_id,v.body);
 const approvals=s.all("SELECT * FROM approvals WHERE article_id=? AND version=? AND decision='approved' ORDER BY created_at DESC",a.id,v.version);const approval=approvals.find(x=>x.content_hash===v.content_hash&&dec(x.channel_ids).includes(channelId));need(approval,'未批准此渠道',403);factRefs(s,dec(v.fact_refs),a.brand_id);return {a,v,approval};
}
function createPublication(s,u,b){edit(u);const c=row(s,'channels',b.channel_id),account=row(s,'accounts',b.account_id);need(c.status==='available'&&account.status==='available'&&account.channel_id===c.id,'渠道或账号未核验可发布');const {a,v,approval}=approvedVersion(s,b.article_id,c.id);if(b.version!==undefined)need(b.version===v.version,'稿件版本发生变化，请刷新后重新选择',409);const existing=s.get('SELECT id,task_id FROM publications WHERE article_id=? AND version=? AND channel_id=? AND account_id=?',a.id,v.version,c.id,account.id);if(existing)return {...existing,duplicate:true};need(b.authorized===true,'需要明确外发授权');
 const key=id();return s.tx(()=>{const t=C.createTask(s,u,{kind:'publish',title:'发布 · '+v.title,business_ref:key,due_at:b.due_at,mode:b.mode??'manual',idem_key:'publication:'+key,input:{brand_id:a.brand_id,article_id:a.id,article_version:v.version,title:v.title,body:v.body,channel_id:c.id,channel:c.name,account_id:account.id,account_alias:account.alias,content_hash:v.content_hash,approval_id:approval.id,source_refs:dec(v.source_refs),channel_note:v.channel_note,authorization_scope:'approved_channel'}});s.run('INSERT INTO publications(id,article_id,version,channel_id,account_id,task_id,approval_id,state,created_at) VALUES(?,?,?,?,?,?,?,?,?)',key,a.id,v.version,c.id,account.id,t.id,approval.id,'queued',now());s.audit(u,'create','publication',key);return{id:key,task_id:t.id};});
}
function createPublicationBatch(s,u,b){
 edit(u);
 need(b.authorized===true,'需要明确外发授权');
 need(Array.isArray(b.articles)&&b.articles.length>0&&b.articles.length<=100,'请选择稿件');
 need(new Set(b.articles.map(a=>a?.id)).size===b.articles.length,'稿件不能重复');
 const accounts=C.list(b.account_ids,'发布账号',100);
 need(accounts.length>0&&accounts.length*b.articles.length<=500,'请选择发布账号，单批最多500条发布任务');
 const mode=pick(b.mode??'manual',['manual','ai_assisted'],'执行方式');
 const dueAt=b.due_at?iso(b.due_at):undefined;
 return s.tx(()=>{
  const results=[];
  for(const article of b.articles){
   need(article&&typeof article.id==='string'&&Number.isInteger(article.version),'稿件版本无效');
   for(const accountId of accounts){
    const account=row(s,'accounts',accountId);
    results.push(createPublication(s,u,{article_id:article.id,version:article.version,channel_id:account.channel_id,account_id:accountId,authorized:true,due_at:dueAt,mode}));
   }
  }
  return {items:results};
 });
}
function publicationReceipt(s,u,key,b){edit(u);const p=row(s,'publications',key),t=row(s,'tasks',p.task_id);need(!t.assignee_id||t.assignee_id===u.id||u.role==='admin','非受派人',403);need(['queued','assigned','running','waiting_human','outcome_unknown','review_required'].includes(t.state),'不能提交',409);
 const a=row(s,'articles',p.article_id);need(a.current_version===p.version,'发布版本已变更，先核实旧任务是否执行',409);approvedVersion(s,p.article_id,p.channel_id);
 const status=pick(b.state,['platform_review','outcome_unknown','submitted','failed'],'发布回执状态'),link=url(b.public_url),receipt=txt(b.receipt,'真实回执或失败说明',10000);need(status!=='submitted'||link,'提交状态需公开链接或改为平台审核中');
 const next={platform_review:'waiting_human',outcome_unknown:'outcome_unknown',submitted:'review_required',failed:'failed'}[status];
 s.tx(()=>{s.run('UPDATE publications SET state=?,public_url=?,receipt=?,submitted_at=? WHERE id=?',status,link,receipt,now(),key);s.run('UPDATE tasks SET state=?,updated_at=? WHERE id=?',next,now(),t.id);s.run('INSERT INTO attempts VALUES(?,?,?,?,?,?)',id(),t.id,u.id,next,enc({publication_id:key,state:status,public_url:link}),now());s.audit(u,'receipt','publication',key,{state:status});});return{id:key,state:status};
}
function verifyPublication(s,u,key,b){review(u);const p=row(s,'publications',key);need(p.state==='submitted'&&p.public_url,'缺少已提交公开链接');need(b.public_accessible===true,'不能确认公开访问');const note=txt(b.note,'人工核验依据',5000);s.tx(()=>{s.run("UPDATE publications SET state='verified',verification_note=? WHERE id=?",note,key);s.run("UPDATE tasks SET state='succeeded',updated_at=? WHERE id=?",now(),p.task_id);s.audit(u,'verify','publication',key);});return{id:key,state:'verified'};}
function checkPublication(s,u,key,b){edit(u);row(s,'publications',key);const k=pick(b.kind,['access','consistency','search_visible','retrieval','citation'],'检查项'),state=pick(b.state,['observed','not_observed','unknown'],'观察状态'),keyC=id();s.run('INSERT INTO publication_checks VALUES(?,?,?,?,?,?,?,?,?)',keyC,key,k,state,txt(b.method,'方法',300),url(b.evidence_url),txt(b.note,'观察证据',8000),iso(b.checked_at),u.id);s.audit(u,'check','publication',key,{kind:k,state});return{id:keyC};}
function createRetest(s,u,b){edit(u);const p=row(s,'publications',b.publication_id),base=row(s,'batches',b.baseline_batch_id);need(p.state==='verified','需要已核验发布');const a=row(s,'articles',p.article_id);need(a.brand_id===base.brand_id,'基线品牌不匹配');const original=s.all("SELECT * FROM tasks WHERE business_ref=? AND kind='sample' ORDER BY id",base.id);need(original.length,'无可复测基线');const days=b.days??[7,14,28];need(Array.isArray(days)&&days.length>0&&days.length<=10&&days.every(x=>Number.isInteger(x)&&x>=0&&x<=90),'复测间隔无效');const results=[];
 return s.tx(()=>{for(const day of [...new Set(days)]){const date=new Date(new Date(p.submitted_at).getTime()+day*86400000).toISOString(),existing=s.get('SELECT retest_batch_id FROM campaigns WHERE publication_id=? AND baseline_batch_id=? AND scheduled_at=?',p.id,base.id,date);if(existing){results.push(existing.retest_batch_id);continue;}const batch=id();s.run('INSERT INTO batches VALUES(?,?,?,?,?,?)',batch,base.title+' · 复测 '+day+'天',base.brand_id,'retest',u.id,now());for(const t of original){const x=dec(t.input_json);C.createTask(s,u,{kind:'retest',title:t.title+' · 复测',business_ref:batch,due_at:date,mode:t.mode,idem_key:batch+':'+t.id,input:{...x,batch_id:batch,baseline_task_id:t.id}})}s.run('INSERT INTO campaigns VALUES(?,?,?,?,?,?)',id(),p.id,base.id,batch,date,now());results.push(batch);s.audit(u,'schedule','campaign',batch,{publication_id:p.id,baseline_batch_id:base.id});}return {batches:results};});
}
export function savePublishedUrl(s,u,b){
 edit(u);
 row(s,'brands',b.brand_id);
 if(b.question_id)need(row(s,'questions',b.question_id).brand_id===b.brand_id,'客户问题与品牌不匹配');
 if(b.task_id){const input=dec(row(s,'tasks',b.task_id).input_json);need(!input.brand_id||input.brand_id===b.brand_id,'任务与品牌不匹配');}
 if(b.article_id)need(row(s,'articles',b.article_id).brand_id===b.brand_id,'稿件与品牌不匹配');
 const rawUrl=url(b.public_url);
 need(rawUrl,'请提供有效的公开 HTTP(S) 链接');
 const canonical=canonicalUrl(rawUrl);
 const key=id(),ts=iso(b.published_at??now()),title=txt(b.title??'','文章标题',300,false),channel=txt(b.channel??'','发布渠道',100,false),source=txt(b.source??'manual','来源',60,false);
 return s.tx(()=>{
  const existing=s.get('SELECT * FROM published_urls WHERE canonical_url=?',canonical);
  if(existing){
   need(existing.brand_id===b.brand_id,'此公开链接已登记到其他品牌',409);
   s.run("UPDATE published_urls SET title=COALESCE(NULLIF(?,''),title),channel=COALESCE(NULLIF(?,''),channel),question_id=COALESCE(question_id,?),task_id=COALESCE(task_id,?),article_id=COALESCE(article_id,?) WHERE id=?",title,channel,b.question_id||null,b.task_id||null,b.article_id||null,existing.id);
   return {...existing,duplicate:true};
  }
  s.run('INSERT INTO published_urls(id,brand_id,question_id,task_id,article_id,title,channel,public_url,canonical_url,source,published_at,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',key,b.brand_id,b.question_id||null,b.task_id||null,b.article_id||null,title,channel,rawUrl,canonical,source,ts,u.id,now());
  s.audit(u,'register','published_url',key,{canonical_url:canonical,source});
  return {id:key,canonical_url:canonical,public_url:rawUrl};
 });
}
function inquiry(s,u,b){edit(u);row(s,'brands',b.brand_id);if(b.publication_id)row(s,'publications',b.publication_id);const validity=pick(b.validity??'unknown',['valid','invalid','unknown'],'有效性'),source=txt(b.source??'unknown','来源',300),evidence=txt(b.evidence??'','归因证据',4000,false);if(validity==='valid')need(evidence,'有效询盘须有核实说明');const key=id();s.run('INSERT INTO inquiries VALUES(?,?,?,?,?,?,?,?,?,?,?)',key,b.brand_id,b.publication_id||null,source,txt(b.need_text,'需求',4000),evidence,validity,txt(b.followup??'待跟进','跟进状态',100),txt(b.owner_note??'','负责人',100,false),iso(b.observed_at),now());s.audit(u,'create','inquiry',key);return{id:key};}
export function contentRoutes(s,u,p,m,b){
 const qualityRoute=p.match(/^\/api\/articles\/([^/]+)\/quality$/);if(qualityRoute&&m==='GET'){const article=row(s,'articles',qualityRoute[1]),version=s.get('SELECT title,body FROM article_versions WHERE article_id=? AND version=?',article.id,article.current_version);return {...articleQuality(s,article,version.title,version.body),article_version:article.current_version};}
 const knowledgeRoute=p.match(/^\/api\/articles\/([^/]+)\/knowledge(?:\/(\d+))?$/);if(knowledgeRoute&&m==='GET'){const article=row(s,'articles',knowledgeRoute[1]);return s.all('SELECT * FROM article_knowledge_sources WHERE article_id=? AND version=?',article.id,knowledgeRoute[2]?Number(knowledgeRoute[2]):article.current_version);}

 const start=p.match(/^\/api\/opportunities\/([^/]+)\/start$/);if(start&&m==='POST')return startTopic(s,u,start[1]);
 const researchEdit=p.match(/^\/api\/research\/([^/]+)$/);if(researchEdit&&m==='POST')return updateResearch(s,u,researchEdit[1],b);
 let hand=p.match(/^\/api\/(opportunities|research)\/([^/]+)\/task$/);if(hand&&m==='POST')return handoff(s,u,hand[1]==='opportunities'?'research':'draft',hand[2],b);
 if(p==='/api/research'){if(m==='GET')return s.all(`SELECT r.* FROM research r
   WHERE r.opportunity_id IS NOT NULL
      OR EXISTS (SELECT 1 FROM editorial_requests e WHERE e.research_id=r.id)
      OR EXISTS (SELECT 1 FROM research_briefs rb JOIN content_briefs b ON b.id=rb.brief_id WHERE rb.research_id=r.id)
   ORDER BY r.created_at DESC`).map(x=>({...x,revision:researchRevision(x),materials:dec(x.materials),...researchContext(s,x.id),research:undefined}));if(m==='POST')return research(s,u,b);}
 if(p==='/api/articles'){if(m==='GET')return articles(s);if(m==='POST')return saveArticle(s,u,b);}
 let x=p.match(/^\/api\/articles\/([^/]+)\/(submit|review|versions)$/);if(x){if(m==='POST'&&x[2]==='submit')return submitArticle(s,u,x[1]);if(m==='POST'&&x[2]==='review')return approveArticle(s,u,x[1],b);if(m==='GET'&&x[2]==='versions')return s.all('SELECT * FROM article_versions WHERE article_id=? ORDER BY version DESC',x[1]);}
 for(const [path,table,handler] of [['/api/channels','channels',saveChannel],['/api/devices','devices',saveDevice],['/api/accounts','accounts',saveAccount]])if(p===path){if(m==='GET')return s.all('SELECT * FROM '+table+' ORDER BY created_at DESC');if(m==='POST')return handler(s,u,b);}
 if(p==='/api/publications/batch'&&m==='POST')return createPublicationBatch(s,u,b);
 if(p==='/api/publications'){if(m==='GET'){C.releaseDue(s);return s.all('SELECT p.*,a.brand_id,v.title,c.name AS channel,ac.alias AS account,t.state AS task_state,t.mode,t.due_at FROM publications p JOIN articles a ON a.id=p.article_id JOIN article_versions v ON v.article_id=p.article_id AND v.version=p.version JOIN channels c ON c.id=p.channel_id JOIN accounts ac ON ac.id=p.account_id LEFT JOIN tasks t ON t.id=p.task_id ORDER BY p.created_at DESC').map(p=>({...p,canonical_url:p.public_url?canonicalUrl(p.public_url):''}));}if(m==='POST')return createPublication(s,u,b);}
 x=p.match(/^\/api\/publications\/([^/]+)\/(receipt|verify|checks)$/);if(x){if(x[2]==='receipt'&&m==='POST')return publicationReceipt(s,u,x[1],b);if(x[2]==='verify'&&m==='POST')return verifyPublication(s,u,x[1],b);if(x[2]==='checks'&&m==='POST')return checkPublication(s,u,x[1],b);if(x[2]==='checks'&&m==='GET')return s.all('SELECT * FROM publication_checks WHERE publication_id=? ORDER BY checked_at DESC',x[1]);}
 if(p==='/api/published-urls'){if(m==='GET')return s.all('SELECT * FROM published_urls ORDER BY published_at DESC');if(m==='POST')return savePublishedUrl(s,u,b);}
 if(p==='/api/campaigns'){if(m==='GET')return s.all('SELECT * FROM campaigns ORDER BY scheduled_at');if(m==='POST')return createRetest(s,u,b);}
 if(p==='/api/inquiries'){if(m==='GET')return s.all('SELECT * FROM inquiries ORDER BY observed_at DESC');if(m==='POST')return inquiry(s,u,b);}
}
