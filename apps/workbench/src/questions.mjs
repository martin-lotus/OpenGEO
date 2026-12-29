import {activeTemplate} from './writing-templates.mjs';
import * as C from './core.mjs';
import {previewBatch,createBatch,answers} from './monitor.mjs';
const {need,txt,enc,dec}=C;
const base=` FROM questions q JOIN question_versions v ON v.question_id=q.id AND v.version=q.current_version LEFT JOIN question_details d ON d.question_id=q.id AND d.version=q.current_version LEFT JOIN question_intent_metadata m ON m.question_id=q.id AND m.version=q.current_version`;
const columns='q.id,q.brand_id,q.status,q.current_version,v.question_id,v.version,v.text,v.kind AS monitoring_kind,v.audience,v.stage,v.theme,v.priority,v.origin,v.created_at,(SELECT g.genre FROM question_genres g WHERE g.question_id=q.id AND g.version=q.current_version) AS genre,v.created_at AS updated_at,d.scenario,d.locale,d.region,d.customer_level,d.provenance_json,m.source AS intent_source,m.persona AS intent_persona,m.intent AS intent_description,m.run_id AS intent_run_id';
function scope(params){const where=[(params.get('deleted')==='1'?'EXISTS':'NOT EXISTS')+' (SELECT 1 FROM question_deletions z WHERE z.question_id=q.id)'],args=[];for(const [key,col,values] of [['brand_id','q.brand_id'],['status','q.status',['candidate','active','disabled']],['genre','(SELECT g.genre FROM question_genres g WHERE g.question_id=q.id AND g.version=q.current_version)'],['priority','v.priority',['high','medium','low']]]){const v=params.get(key);if(v){if(values)C.pick(v,values,key);where.push(col+'=?');args.push(v);}}
 // Binary operational view includes legacy candidates as not enabled. Storage and provenance stay intact.
 if(params.has('enabled')){const enabled=C.pick(params.get('enabled'),['0','1'],'enabled');where.push(enabled==='1'?"q.status='active'":"q.status IN ('candidate','disabled')");}
 const search=params.get('search');if(search){txt(search,'搜索',200);where.push("(instr(lower(v.text),lower(?))>0 OR instr(lower(v.audience),lower(?))>0 OR instr(lower(v.theme),lower(?))>0 OR instr(lower(v.origin),lower(?))>0)");args.push(search,search,search,search);}
 for(const [key,op] of [['start','>='],['end','<=']])if(params.get(key)){where.push('v.created_at'+op+'?');args.push(C.iso(params.get(key)));}
 return {where:where.length?' WHERE '+where.join(' AND '):'',args};
}
export function questionPage(s,params){let page=Number(params.get('page')||1);const size=Number(params.get('page_size')||20);need(Number.isSafeInteger(page)&&page>0&&Number.isSafeInteger(size)&&size>=1&&size<=100,'分页无效');const {where,args}=scope(params),total=s.get('SELECT COUNT(*) n'+base+where,...args).n;page=Math.min(page,Math.max(1,Math.ceil(total/size)));return {genres:activeTemplate(s).genres.map(({id,name})=>({id,name})),items:s.all('SELECT '+columns+base+where+' ORDER BY v.created_at DESC,q.id LIMIT ? OFFSET ?',...args,size,(page-1)*size),total,page,page_size:size};}
function exportQuestions(s,params){const {where,args}=scope(params);return {schema_version:'geo-questions/1',exported_at:C.now(),filters:Object.fromEntries(params),questions:s.all('SELECT '+columns+base+where+' ORDER BY v.created_at,q.id',...args).map(q=>({...q,provenance:q.provenance_json?dec(q.provenance_json):{status:'unknown'},versions:s.all('SELECT v.question_id,v.version,v.text,v.kind AS monitoring_kind,v.audience,v.stage,v.theme,v.priority,v.origin,v.created_at,g.genre,d.scenario,d.locale,d.region,d.customer_level,d.provenance_json FROM question_versions v LEFT JOIN question_genres g ON g.question_id=v.question_id AND g.version=v.version LEFT JOIN question_details d ON d.question_id=v.question_id AND d.version=v.version WHERE v.question_id=? ORDER BY v.version',q.id)}))};}
function importPlan(s,u,b){C.edit(u);C.row(s,'brands',b.brand_id);need(Array.isArray(b.questions)&&b.questions.length>0&&b.questions.length<=50,'每次导入 1–50 个问题');const known=C.currentQuestions(s).filter(q=>q.brand_id===b.brand_id),seen=new Set(known.map(q=>normalize(q.text)));
 const items=b.questions.map((q,i)=>{need(q&&typeof q==='object','问题格式无效');const text=txt(q.text,'问法',2000),key=normalize(text);if(seen.has(key))return {index:i,state:'duplicate',text};seen.add(key);return {index:i,state:'ready',text,kind:q.kind??q.monitoring_kind,genre:q.genre,theme:q.theme??'',audience:q.audience??'',stage:q.stage??'',priority:q.priority??'medium',origin:q.origin||'人工导入 · 待确认来源',scenario:q.scenario??'',locale:q.locale??'unknown',region:q.region??'unknown',customer_level:q.customer_level??''};});
 // Execute validation against a savepoint and always roll back. The exact same
 // server validators apply to dry-run and commit, including brand-word guards.
 s.db.exec('SAVEPOINT question_import_validation');try{for(const q of items.filter(q=>q.state==='ready'))C.saveQuestion(s,u,{...q,brand_id:b.brand_id,status:'active'});}finally{s.db.exec('ROLLBACK TO question_import_validation');s.db.exec('RELEASE question_import_validation');}
 return {items,ready:items.filter(q=>q.state==='ready').length,duplicates:items.filter(q=>q.state==='duplicate').length,preview_token:C.hash(enc([b.brand_id,items]))};
}
const normalize=x=>String(x).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');
export function questionRoutes(s,u,path,method,b,url){
 if(path==='/api/questions/genre'&&method==='POST')return s.tx(()=>{
  C.edit(u);
  const q=s.get('SELECT '+columns+base+' WHERE q.id=?',txt(b.id,'问题 ID',160));
  need(q,'找不到问题',404);
  need(b.genre,'请选择分组');
  need(q.current_version===b.expected_version,'问题版本已变化，请刷新',409);
  return C.saveQuestion(s,u,{...q,genre:C.pick(b.genre,activeTemplate(s).genres.map(g=>g.id),'文章种类'),expected_version:b.expected_version});
 });
 if(path==='/api/questions/bulk'&&method==='POST'){
  C.edit(u);need(Array.isArray(b.question_ids)&&b.question_ids.length>0&&b.question_ids.length<=500,'请选择 1–500 个问题');
  need(b.question_ids.every(id=>typeof id==='string'&&id.length<=160),'问题 ID 无效');
  C.pick(b.action,['delete','restore','active','disabled'],'批量操作');
  return s.tx(()=>{const ids=[...new Set(b.question_ids)];for(const id of ids){C.row(s,'questions',id);const deleted=s.get('SELECT 1 FROM question_deletions WHERE question_id=?',id);
   if(b.action==='delete'){if(!deleted){s.run('INSERT INTO question_deletions VALUES(?,?,?)',id,C.now(),u.id);s.run("UPDATE questions SET status='disabled' WHERE id=?",id);s.audit(u,'delete','question',id,{recoverable:true});}}
   else if(b.action==='restore'){if(deleted){s.run('DELETE FROM question_deletions WHERE question_id=?',id);s.audit(u,'restore','question',id,{status:'disabled'});}}
   else C.questionStatus(s,u,id,b.action);
  }return {action:b.action,question_ids:ids,count:ids.length};});
 }
 if(path==='/api/questions/page'&&method==='GET')return questionPage(s,url.searchParams);
 if(path==='/api/questions/export'&&method==='GET')return exportQuestions(s,url.searchParams);
 if(path==='/api/questions/import'&&method==='POST')return s.tx(()=>{const plan=importPlan(s,u,b);if(b.dry_run!==false)return {...plan,dry_run:true};need(b.preview_token===plan.preview_token,'导入预览已变化，请重新预览',409);const imported=plan.items.filter(q=>q.state==='ready').map(q=>C.saveQuestion(s,u,{...q,brand_id:b.brand_id,status:'active'}).id);return {...plan,imported};});
 if(path==='/api/questions/sampling-preview'&&method==='POST'){
  const plan=previewBatch(s,u,b),key=C.id(),config={...b,title:txt(b.title||'采购问题采样','批次名称',200)};
  C.pick(b.mode??'manual',['manual','ai_assisted'],'执行方式');if(b.due_at)C.iso(b.due_at);
  s.run('INSERT INTO sampling_previews VALUES(?,?,?,?,?,?,?)',key,b.brand_id,enc(config),enc(plan.questions.map(q=>[q.id,q.version])),u.id,C.now(),null);
  return {...plan,id:key,units:plan.questions.flatMap(q=>plan.sources.flatMap(source=>Array.from({length:plan.rounds},(_,i)=>({question_id:q.id,question_version:q.version,question:q.text,...source,round:i+1})))),note:'预览不创建任务、不请求模型。费用未知；各来源能力需执行人员核验。'};
 }
 const confirm=path.match(/^\/api\/questions\/sampling-preview\/([^/]+)\/confirm$/);
 if(confirm&&method==='POST'){C.edit(u);return s.tx(()=>{const p=C.row(s,'sampling_previews',confirm[1]);need(p.created_by===u.id||u.role==='admin','只能确认自己创建的预览',403);if(p.batch_id)return {id:p.batch_id,total:s.get('SELECT COUNT(*) n FROM tasks WHERE business_ref=?',p.batch_id).n,duplicate:true};const config=dec(p.config_json),plan=previewBatch(s,u,config);need(enc(plan.questions.map(q=>[q.id,q.version]))===p.versions_json,'问题版本或状态已变化，请重新预览',409);const result=createBatch(s,u,config);s.run('UPDATE sampling_previews SET batch_id=? WHERE id=?',result.id,p.id);return result;});}
 const detail=path.match(/^\/api\/questions\/([^/]+)\/detail$/);
 if(detail&&method==='GET'){const q=C.currentQuestions(s,true).find(q=>q.id===detail[1]);need(q,'记录不存在',404);return {...q,content_briefs:s.all('SELECT b.*,v.title AS article_title FROM content_briefs b LEFT JOIN articles a ON a.id=b.article_id LEFT JOIN article_versions v ON v.article_id=a.id AND v.version=a.current_version WHERE b.question_id=? ORDER BY b.created_at DESC',q.id),provenance:q.provenance_json?dec(q.provenance_json):{status:'unknown'},versions:s.all('SELECT v.question_id,v.version,v.text,v.kind AS monitoring_kind,v.audience,v.stage,v.theme,v.priority,v.origin,v.created_at,g.genre,d.scenario,d.locale,d.region,d.customer_level,d.provenance_json FROM question_versions v LEFT JOIN question_genres g ON g.question_id=v.question_id AND g.version=v.version LEFT JOIN question_details d ON d.question_id=v.question_id AND d.version=v.version WHERE v.question_id=? ORDER BY v.version DESC',q.id),answers:answers(s,{brand_id:q.brand_id,question_id:q.id})};}
}
