import * as C from './core.mjs';
const {need,txt,pick,now,id,enc,dec,row,edit,review,iso,url}=C;
const maxSources=10;
const tri=v=>pick(v??'unknown',['yes','no','unknown'],'搜索状态');
const yuanbaoPlatform='腾讯元宝',legacyYuanbaoPlatform='元宝搜索 + 混元';
const reportPlatform=value=>value===legacyYuanbaoPlatform?yuanbaoPlatform:value;
export function previewBatch(s,u,b){
 edit(u);const brand=row(s,'brands',b.brand_id);need(Array.isArray(b.questions)&&b.questions.length&&b.questions.length<=50,'请选择 1–50 个问题');need(Array.isArray(b.sources)&&b.sources.length&&b.sources.length<=maxSources,'请选择 1–'+maxSources+' 个采集来源');const rounds=Number(b.rounds??1);need(Number.isSafeInteger(rounds)&&rounds>=1&&rounds<=5,'轮次 1–5');need(b.questions.length*b.sources.length*rounds<=200,'单次最多 200 单元');
 need(b.questions.every(k=>typeof k==='string'&&k.length<=160),'问题 ID 无效');
 const qs=[...new Set(b.questions)].map(k=>{const q=row(s,'questions',k);need(q.brand_id===brand.id&&q.status==='active','问题必须启用且属于该品牌');const v=s.get('SELECT * FROM question_versions WHERE question_id=? AND version=?',k,q.current_version);return {...q,...v};});
 need(b.sources.every(x=>x&&typeof x==='object'&&!Array.isArray(x)),'采集来源格式无效');
 const sources=b.sources.map(x=>({platform:txt(x.platform,'平台',100),source_type:pick(x.source_type??'client',['client','api','import'],'来源'),network_mode:txt(x.network_mode??'unknown','联网模式',100),locale:txt(x.locale??'zh-CN','地区语言',100),model:txt(x.model??'unknown','模型',100),session_mode:txt(x.session_mode??'unknown','会话模式',100)}));
 need(new Set(sources.map(enc)).size===sources.length,'重复采集来源');
 return {brand_id:brand.id,questions:qs.map(q=>({id:q.id,version:q.version,text:q.text,kind:q.kind})),sources,rounds,total:qs.length*sources.length*rounds,estimated_cost:null,source_status:'人工辅助 / 来源能力未验证'};
}
export function createBatch(s,u,b){
 const plan=previewBatch(s,u,b),brand={id:plan.brand_id},qs=plan.questions,sources=plan.sources,rounds=plan.rounds;
 const key=id(),due=iso(b.due_at??now());let total=0;
 s.tx(()=>{s.run('INSERT INTO batches(id,title,brand_id,kind,created_by,created_at) VALUES(?,?,?,?,?,?)',key,txt(b.title,'批次名',200),brand.id,'baseline',u.id,now());
  for(const q of qs)for(let i=0;i<sources.length;i++)for(let round=1;round<=rounds;round++){C.createTask(s,u,{kind:'sample',title:q.text+' · '+sources[i].platform+' #'+round,business_ref:key,due_at:due,mode:b.mode??'manual',idem_key:key+':'+q.id+':'+i+':'+round,input:{batch_id:key,question_id:q.id,question_version:q.version,question:q.text,kind:q.kind,brand_id:brand.id,...sources[i],round}});total++}
  s.audit(u,'create','batch',key,{total});});return {id:key,total};
}
// Scope live reporting by question ID, keeping every sampled version and its original evidence.
const activeQuestionIds="SELECT id FROM questions WHERE status='active' AND NOT EXISTS (SELECT 1 FROM question_deletions d WHERE d.question_id=questions.id)";
const activeAnswer=`a.question_id IN (${activeQuestionIds})`;
const activeSampleTask=`json_extract(t.input_json,'$.question_id') IN (${activeQuestionIds})`;
export function batchList(s){C.releaseDue(s);return s.all(`SELECT b.*,COUNT(t.id) AS planned,SUM(CASE WHEN t.state='succeeded' THEN 1 ELSE 0 END) AS valid,SUM(CASE WHEN t.state='review_required' THEN 1 ELSE 0 END) AS pending,SUM(CASE WHEN t.state='failed' THEN 1 ELSE 0 END) AS failed FROM batches b LEFT JOIN tasks t ON t.business_ref=b.id AND t.kind IN ('sample','retest') AND ${activeSampleTask} GROUP BY b.id ORDER BY b.created_at DESC`);}
export function canonicalUrl(raw){
 const href=url(raw);
 if(!href)return '';
 return normalizedHref(href);
}
function normalizedHref(href){
 const canonical=new URL(href);
 canonical.hash='';
 for(const k of [...canonical.searchParams.keys()])if(/^utm_/i.test(k))canonical.searchParams.delete(k);
 return canonical.href;
}
export function submitSample(s,u,key,b){edit(u);const t=row(s,'tasks',key);need(['sample','retest'].includes(t.kind),'非采样任务');need(!t.assignee_id||t.assignee_id===u.id||u.role==='admin','非受派人',403);const digest=C.hash(enc(b)),old=s.get('SELECT id,receipt_hash FROM answers WHERE task_id=?',key);if(old){need(old.receipt_hash===digest,'已有不同的回执，原文不可覆盖',409);return {id:old.id,duplicate:true};}
 need(['queued','assigned','running','waiting_human'].includes(t.state),'不可提交回执',409);
 const x=dec(t.input_json);const answer=txt(b.answer_text,'原始回答',100000),observed=iso(b.observed_at),model=txt(b.model??x.model,'实际模型',100),evidence=url(b.evidence_url),note=txt(b.evidence_note??'','证据说明',4000,false);
 const citations=b.citations??[];need(Array.isArray(citations)&&citations.length<=100,'引用数过多');const cleaned=citations.map(c=>{const raw=url(c.url);need(raw,'引用 URL 不能为空');const canonical=canonicalUrl(raw);return {raw,canonical,domain:new URL(canonical).hostname.toLowerCase(),title:txt(c.title??'','标题',300,false),excerpt:txt(c.excerpt??'','摘录',4000,false),kind:pick(c.kind??'body',['structured','body'],'引用类型')}});
 const keyA=id();
 s.tx(()=>{s.run('INSERT INTO answers VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',keyA,key,x.batch_id,x.question_id,x.question_version,x.brand_id,x.platform,x.source_type,x.network_mode,x.locale,model,x.round,observed,answer,tri(b.search_requested),tri(b.search_observed),evidence,note,digest,u.id,now());
  for(const c of cleaned)s.run('INSERT OR IGNORE INTO citations VALUES(?,?,?,?,?,?,?,?)',id(),keyA,c.raw,c.canonical,c.domain,c.title,c.excerpt,c.kind);
  C.taskAction(s,u,key,{action:'submit',output:{answer_id:keyA}});s.audit(u,'submit','answer',keyA,{task_id:key});});return {id:keyA};
}
export function evaluate(s,u,key,b){
 review(u);return recordEvaluation(s,u,key,b);
}
export function recordEvaluation(s,u,key,b,action='evaluate'){
 const a=row(s,'answers',key),t=row(s,'tasks',a.task_id);need(['review_required','succeeded'].includes(t.state),'采样状态不可审核',409);
 const classification=pick(b.classification,['none','neutral','positive','negative','unknown'],'推荐评价'),rankApplicable=Boolean(b.rank_applicable),rank=b.rank==null||b.rank===''?null:Number(b.rank);
 need(rank==null||(rankApplicable&&classification==='positive'&&Number.isSafeInteger(rank)&&rank>=1),'顺位必须有明确正向推荐排序');if(classification==='positive'&&rankApplicable)need(rank!==null,'明确顺位须记录');const evidence=txt(b.evidence,'判定依据',8000),accuracy=pick(b.accuracy??'unknown',['accurate','inaccurate','unknown'],'事实准确性');
 const comps=b.competitors??[];need(Array.isArray(comps)&&comps.length<=30,'竞品评价无效');const competitors=comps.map(c=>{
  const result={name:txt(c?.name,'竞品',100),classification:pick(c.classification,['none','neutral','positive','negative','unknown'],'分类')};
  if(c.rank!=null){
   need(result.classification==='positive'&&Number.isSafeInteger(c.rank)&&c.rank>0,'竞品顺位无效');
   result.rank=c.rank;
   if(c.quote)result.quote=txt(c.quote,'顺位依据',600);
  }
  return result;
 });
 const version=(s.get('SELECT MAX(version) n FROM evaluations WHERE answer_id=?',key).n??0)+1;
 const state=classification==='unknown'?'review_required':'succeeded';
 s.tx(()=>{s.run('INSERT INTO evaluations VALUES(?,?,?,?,?,?,?,?,?,?)',key,version,classification,Number(rankApplicable),rank,accuracy,evidence,enc(competitors),u.id,now());s.run('UPDATE tasks SET state=?,updated_at=? WHERE id=?',state,now(),a.task_id);s.audit(u,action,'answer',key,{version,state});});return {id:key,version,state};
}
const answerSummaryColumns=`a.id,a.task_id,a.batch_id,a.question_id,a.question_version,a.brand_id,a.platform,a.source_type,a.network_mode,a.locale,a.model,a.round,a.observed_at,substr(a.answer_text,1,200) AS answer_excerpt,a.search_requested,a.search_observed,a.evidence_url,a.created_by,a.created_at,v.text AS question,v.kind AS question_kind,e.version AS evaluation_version,e.classification,e.rank_applicable,e.rank,e.accuracy,e.evidence AS judgment_evidence,e.competitors,t.state AS task_state,t.input_json AS task_input_json,t.mode AS execution_mode,(SELECT COUNT(*) FROM citations c WHERE c.answer_id=a.id) AS citation_count`;
const answerBaseJoin=` FROM answers a JOIN question_versions v ON a.question_id=v.question_id AND a.question_version=v.version JOIN tasks t ON t.id=a.task_id JOIN brands b ON b.id=a.brand_id LEFT JOIN evaluations e ON e.answer_id=a.id AND e.version=(SELECT MAX(version) FROM evaluations WHERE answer_id=a.id)`;
function mapAnswerSummary(x){
 const ti=dec(x.task_input_json);
 const {task_input_json,...rest}=x;
 return {...rest,platform:reportPlatform(x.platform),session_mode:ti.session_mode??'unknown',answer_mode:ti.answer_mode??'default',capture_protocol:ti.capture_protocol??null,competitors:dec(x.competitors||'[]')};
}
function answerFilterSql(filter={}){
 const clauses=[activeAnswer],args=[];
 if(filter.brand_id){clauses.push('a.brand_id=?');args.push(filter.brand_id);}
 if(filter.batch_id){clauses.push('a.batch_id=?');args.push(filter.batch_id);}
 if(reportPlatform(filter.platform)===yuanbaoPlatform){
  clauses.push('a.platform IN (?,?)');args.push(yuanbaoPlatform,legacyYuanbaoPlatform);
 }else if(filter.platform){clauses.push('a.platform=?');args.push(filter.platform);}
 if(filter.source_type){clauses.push('a.source_type=?');args.push(filter.source_type);}
 if(filter.question_id){clauses.push('a.question_id=?');args.push(filter.question_id);}
 if(filter.question_version!==undefined&&filter.question_version!==''){const qv=Number(filter.question_version);need(Number.isSafeInteger(qv)&&qv>0,'问题版本无效');clauses.push('a.question_version=?');args.push(qv);}
 if(filter.start){clauses.push('a.observed_at>=?');args.push(filter.start);}
 if(filter.end){clauses.push('a.observed_at<=?');args.push(filter.end);}
 return {clauses,args};
}
export function answerById(s,key){
 const r=s.get(`SELECT a.*,v.text AS question,v.kind AS question_kind,e.version AS evaluation_version,e.classification,e.rank_applicable,e.rank,e.accuracy,e.evidence AS judgment_evidence,e.competitors,t.state AS task_state,t.input_json AS task_input_json,t.mode AS execution_mode FROM answers a JOIN question_versions v ON a.question_id=v.question_id AND a.question_version=v.version JOIN tasks t ON t.id=a.task_id LEFT JOIN evaluations e ON e.answer_id=a.id AND e.version=(SELECT MAX(version) FROM evaluations WHERE answer_id=a.id) WHERE a.id=?`,key);
 need(r,'回答不存在',404);
 const ti=dec(r.task_input_json);
 const citations=s.all('SELECT * FROM citations WHERE answer_id=?',r.id);
 return {...r,platform:reportPlatform(r.platform),session_mode:ti.session_mode??'unknown',answer_mode:ti.answer_mode??'default',capture_protocol:ti.capture_protocol??null,competitors:dec(r.competitors||'[]'),citations};
}
export function answersSummary(s,filter={}){
 const {clauses,args}=answerFilterSql(filter);
 const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
 let limitSql='';
 if(filter.limit!==undefined&&filter.limit!==''){
  const lim=Number(filter.limit);need(Number.isSafeInteger(lim)&&lim>=1&&lim<=1000,'数量限制无效');
  limitSql=' LIMIT '+lim;
 }
 return s.all('SELECT '+answerSummaryColumns+answerBaseJoin+where+' ORDER BY a.observed_at DESC,a.created_at DESC,a.id DESC'+limitSql,...args).map(mapAnswerSummary);
}
export function answersPage(s,filter={}){
 let page=Number(filter.page||1);
 const size=Number(filter.page_size||20);
 need(Number.isSafeInteger(page)&&page>0&&Number.isSafeInteger(size)&&size>=1&&size<=100,'分页无效');
 const brandId=filter.brand_id||'';
 const baseClauses=[activeAnswer],baseArgs=[];
 if(brandId){baseClauses.push('a.brand_id=?');baseArgs.push(brandId);}
 const baseWhere=baseClauses.length?' WHERE '+baseClauses.join(' AND '):'';
 const countsRow=s.get(`SELECT COUNT(*) AS brand_total, COALESCE(SUM(t.state='review_required'),0) AS pending FROM answers a JOIN tasks t ON t.id=a.task_id`+baseWhere,...baseArgs);
 const clauses=[...baseClauses],args=[...baseArgs];
 const search=txt(filter.search??'','搜索',200,false);
 if(search){
  const columns=['v.text','a.platform','b.name'];
  if(filter.include_body==='1')columns.push('a.answer_text');
  const matches=columns.map(col=>'instr(lower('+col+'),lower(?))>0');
  args.push(...columns.map(()=>search));
  if(yuanbaoPlatform.includes(search)){matches.push('a.platform=?');args.push(legacyYuanbaoPlatform);}
  clauses.push('('+matches.join(' OR ')+')');
 }
 if(filter.review_only==='1'||filter.review_only==='true')clauses.push("t.state='review_required'");
 const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
 const total=s.get('SELECT COUNT(*) AS n'+answerBaseJoin+where,...args).n;
 page=Math.min(page,Math.max(1,Math.ceil(total/size)));
 const items=s.all('SELECT '+answerSummaryColumns+answerBaseJoin+where+' ORDER BY a.observed_at DESC,a.created_at DESC,a.id DESC LIMIT ? OFFSET ?',...args,size,(page-1)*size).map(mapAnswerSummary);
 return {items,total,brand_total:countsRow.brand_total,pending:countsRow.pending,page,page_size:size};
}
export function captureSummaryData(s,filter={}){
 const norm=value=>String(value??'').normalize('NFKC').toLowerCase().trim();
 const names=new Map(s.all('SELECT id,name,aliases FROM brands').map(b=>[b.id,[b.name,...dec(b.aliases||'[]')].map(norm).filter(Boolean)]));
 const clauses=[activeAnswer],args=[];
 if(filter.brand_id){clauses.push('a.brand_id=?');args.push(filter.brand_id);}
 if(filter.start){clauses.push('a.observed_at>=?');args.push(filter.start);}
 if(filter.end){clauses.push('a.observed_at<=?');args.push(filter.end);}
 const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
 const platforms=new Map();
 const stmt=s.db.prepare(`SELECT a.brand_id,a.platform,a.answer_text,t.state AS task_state,e.classification,e.rank_applicable,e.rank,EXISTS(SELECT 1 FROM citations c WHERE c.answer_id=a.id) AS has_citations FROM answers a JOIN tasks t ON t.id=a.task_id LEFT JOIN evaluations e ON e.answer_id=a.id AND e.version=(SELECT MAX(version) FROM evaluations WHERE answer_id=a.id)${where}`);
 for(const row of stmt.iterate(...args)){
  const platform=reportPlatform(row.platform);
  let counts=platforms.get(platform);
  if(!counts){counts={platform,answers:0,mentions:0,cited:0,positive:0,judged:0,rank_sum:0,rank_count:0,uncertain:0};platforms.set(platform,counts);}
  counts.answers++;
  if(row.task_state==='succeeded'){counts.judged++;if(row.classification==='positive')counts.positive++;if(row.rank_applicable&&row.rank){counts.rank_sum+=row.rank;counts.rank_count++;}}
  if(row.task_state==='review_required'&&row.classification==='unknown')counts.uncertain++;
  const brandNames=names.get(row.brand_id);
  if(brandNames?.length){const body=norm(row.answer_text);if(brandNames.some(n=>body.includes(n)))counts.mentions++;}
  if(row.has_citations)counts.cited++;
 }
 return {aggregated:true,platforms:[...platforms.values()].sort((a,b)=>String(a.platform||'').localeCompare(String(b.platform||'')))};
}
function citationOwnership(s){
 const brandRows=new Map(s.all('SELECT id,parent_id,website FROM brands').map(b=>[b.id,b]));
 const hosts=new Map();
 const hostsFor=brandId=>{
  if(hosts.has(brandId))return hosts.get(brandId);
  const b=brandRows.get(brandId),parent=b?.parent_id?brandRows.get(b.parent_id):null;
  const values=[b?.website,parent?.website].filter(Boolean).flatMap(x=>{try{return [new URL(x).hostname];}catch{return [];}});
  hosts.set(brandId,values);
  return values;
 };
 // A publication belongs to its article's brand. Only website hosts inherit from a parent.
 const links=new Map();
 const remember=(brandId,href)=>{
  if(!links.has(brandId))links.set(brandId,new Set());
  links.get(brandId).add(href);
 };
 for(const r of s.all(`SELECT DISTINCT a.brand_id,p.public_url FROM publications p
  JOIN articles a ON a.id=p.article_id WHERE p.state='verified' AND p.public_url!=''`)){
  remember(r.brand_id,normalizedHref(r.public_url));
 }
 for(const r of s.all('SELECT brand_id,canonical_url FROM published_urls'))remember(r.brand_id,r.canonical_url);
 return (brandId,citation)=>hostsFor(brandId).includes(citation.domain)||links.get(brandId)?.has(citation.canonical_url)===true;
}
const taipeiDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
// Aggregate the same verified answer population as metrics(), without loading answer bodies.
// Order by answer so a domain can occur on several pages but cover each answer only once.
export function sourceAnalysis(s,filter={}){
 const {dimension='domain',target='',search='',focus='all'}=filter;
 pick(dimension,['domain','page'],'信源维度');
 pick(focus,['all','gap','owned','negative','competitor'],'信源筛选');
 const requested=Number(filter.page||1),size=Number(filter.page_size||20);
 need(Number.isSafeInteger(requested)&&requested>0&&[10,20].includes(size),'分页无效');
 const paginate=rows=>{
  const page=Math.min(requested,Math.max(1,Math.ceil(rows.length/size)));
  return {items:rows.slice((page-1)*size,page*size),total:rows.length,page,page_size:size};
 };
 const {clauses,args}=answerFilterSql({...filter,start:filter.start&&iso(filter.start),end:filter.end&&iso(filter.end)});
 const valid=["t.state='succeeded'","e.classification<>'unknown'",...clauses].join(' AND ');
 const owns=citationOwnership(s);
 if(target){
  const column=dimension==='page'?'c.canonical_url':'c.domain';
  const from=answerBaseJoin+' WHERE '+valid+' AND EXISTS (SELECT 1 FROM citations c WHERE c.answer_id=a.id AND '+column+'=?)';
  const total=s.get('SELECT COUNT(*) n'+from,...args,target).n;
  const page=Math.min(requested,Math.max(1,Math.ceil(total/size)));
  const items=s.all(`SELECT a.id,a.brand_id,a.platform,a.source_type,a.observed_at,a.question_version,v.text AS question,
   v.kind AS question_kind,e.classification,e.competitors`+from+' ORDER BY a.observed_at DESC,a.id DESC LIMIT ? OFFSET ?',...args,target,size,(page-1)*size);
  const byId=new Map();
  for(const item of items){
   item.platform=reportPlatform(item.platform);
   item.competitors=dec(item.competitors);
   item.citations=[];
   byId.set(item.id,item);
  }
  if(items.length){
   const refs=s.all(`SELECT c.answer_id,c.domain,c.canonical_url,c.original_url,c.title FROM citations c
    WHERE ${column}=? AND c.answer_id IN (${items.map(()=>'?').join(',')}) ORDER BY c.rowid`,target,...byId.keys());
   for(const ref of refs){
    const item=byId.get(ref.answer_id);
    item.citations.push({title:ref.title,url:ref.original_url,owned:owns(item.brand_id,ref)});
   }
  }
  return {items,total,page,page_size:size};
 }
 const rows=s.db.prepare(`SELECT a.id,a.brand_id,a.observed_at,v.kind,e.classification,e.competitors,c.domain,c.canonical_url,c.title
  ${answerBaseJoin} LEFT JOIN citations c ON c.answer_id=a.id WHERE ${valid}
  ORDER BY a.observed_at DESC,a.id DESC`).iterate(...args);
 const groups=new Map(),domains=new Set(),pages=new Set();
 let previous,verified=0,cited=0,owned=0,ownedAnswer,competitorRecommended=false;
 for(const row of rows){
  if(previous!==row.id){
   previous=row.id;verified++;
   if(row.domain){
    cited++;
    competitorRecommended=row.kind==='natural'&&dec(row.competitors).some(c=>c.classification==='positive');
   }
  }
  if(!row.domain)continue;
  domains.add(row.domain);pages.add(row.canonical_url);
  const key=dimension==='page'?row.canonical_url:row.domain;
  let group=groups.get(key);
  if(!group){
   group={key,domain:row.domain,title:'',latest:row.observed_at,answers:0,natural:0,mentions:0,recommendations:0,negative:0,owned:0,competitor_hits:0,
    urls:dimension==='domain'?new Set():null};
   groups.set(key,group);
  }
  if(!group.title&&row.title)group.title=row.title;
  group.urls?.add(row.canonical_url);
  if(group.last!==row.id){
   group.last=row.id;group.answers++;
   if(row.kind==='natural'){
    group.natural++;
    if(row.classification!=='none')group.mentions++;
    if(row.classification==='positive')group.recommendations++;
    if(row.classification==='negative')group.negative++;
    if(competitorRecommended)group.competitor_hits++;
   }
  }
  if(owns(row.brand_id,row)){
   if(ownedAnswer!==row.id){ownedAnswer=row.id;owned++;}
   if(group.lastOwned!==row.id){group.lastOwned=row.id;group.owned++;}
  }
 }
 const query=search.trim().toLowerCase();
 const ranked=[];
 for(const {urls,last,lastOwned,...g} of groups.values()){
  if(focus==='gap'&&(!g.natural||g.mentions))continue;
  if(focus==='competitor'&&!g.competitor_hits)continue;
  if(focus==='owned'&&!g.owned)continue;
  if(focus==='negative'&&!g.negative)continue;
  if(query&&!g.key.toLowerCase().includes(query)&&!(dimension==='page'&&g.title.toLowerCase().includes(query)))continue;
  ranked.push({...g,page_count:urls?.size??1});
 }
 ranked.sort((a,b)=>b.answers-a.answers||b.latest.localeCompare(a.latest)||a.key.localeCompare(b.key));
 return {...paginate(ranked),verified,cited,owned,domains:domains.size,pages:pages.size};
}
export function answersTrend(s,filter={}){
 const {clauses,args}=answerFilterSql(filter);
 const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
 const latestRow=s.get('SELECT MAX(a.observed_at) AS latest FROM answers a'+where,...args);
 const series=()=>({days:new Map(),allDays:new Map()});
 const total=series(),platforms=new Map(),byPlatform=filter.by_platform==='1',isOwnCitation=citationOwnership(s);
 const rows=s.db.prepare(`SELECT a.id,a.brand_id,a.platform,a.observed_at,v.kind,e.classification,c.domain,c.canonical_url,c.original_url FROM answers a JOIN question_versions v ON a.question_id=v.question_id AND a.question_version=v.version JOIN tasks t ON t.id=a.task_id JOIN evaluations e ON e.answer_id=a.id AND e.version=(SELECT MAX(version) FROM evaluations WHERE answer_id=a.id) LEFT JOIN citations c ON c.answer_id=a.id WHERE t.state='succeeded' AND e.classification IS NOT NULL AND e.classification!='unknown'${clauses.length?' AND '+clauses.join(' AND '):''} ORDER BY a.id`).iterate(...args);
 function countAnswer({days,allDays},date,a){
  const day=allDays.get(date)||{valid:0,own_citations:0,recommendations:0};
  day.valid++;
  if(a.classification==='positive')day.recommendations++;
  allDays.set(date,day);
  if(a.kind==='natural'){
   const natural=days.get(date)||{n:0,mentions:0,recommendations:0};
   natural.n++;
   if(a.classification!=='none')natural.mentions++;
   if(a.classification==='positive')natural.recommendations++;
   days.set(date,natural);
  }
  return day;
 }
 let previousId,owned=false,day,platformDay;
 for(const a of rows){
  if(a.id!==previousId){
   previousId=a.id;owned=false;day=null;platformDay=null;
   const ts=Date.parse(a.observed_at);if(Number.isNaN(ts))continue;
   const date=taipeiDay.format(new Date(ts));
   day=countAnswer(total,date,a);
   if(byPlatform){
    const platform=reportPlatform(a.platform);
    if(!platforms.has(platform))platforms.set(platform,series());
    platformDay=countAnswer(platforms.get(platform),date,a);
   }
  }
  if(day&&!owned&&a.domain&&isOwnCitation(a.brand_id,a)){
   day.own_citations++;
   if(platformDay)platformDay.own_citations++;
   owned=true;
  }
 }
 const chronological=values=>[...values].sort(([a],[b])=>a.localeCompare(b));
 const serialize=({days,allDays})=>({points:chronological(days),all_points:chronological(allDays)});
 return {latest_observed_at:latestRow?.latest??null,...serialize(total),...(byPlatform?{
  platforms:Object.fromEntries([...platforms].map(([platform,values])=>[platform,serialize(values)]))
 }:{})};
}
export function answers(s,filter={}){
 const {clauses,args}=answerFilterSql(filter);
 const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
 const out=s.all(`SELECT a.*,v.text AS question,v.kind AS question_kind,e.version AS evaluation_version,e.classification,e.rank_applicable,e.rank,e.accuracy,e.evidence AS judgment_evidence,e.competitors,t.state AS task_state,t.input_json AS task_input_json,t.mode AS execution_mode FROM answers a JOIN question_versions v ON a.question_id=v.question_id AND a.question_version=v.version JOIN tasks t ON t.id=a.task_id LEFT JOIN evaluations e ON e.answer_id=a.id AND e.version=(SELECT MAX(version) FROM evaluations WHERE answer_id=a.id)${where} ORDER BY a.observed_at DESC`,...args);
 const citMap=new Map();
 for(let i=0;i<out.length;i+=400){
  const ids=out.slice(i,i+400).map(x=>x.id);
  const placeholders=ids.map(()=>'?').join(',');
  for(const c of s.all('SELECT * FROM citations WHERE answer_id IN ('+placeholders+')', ...ids)){
   if(!citMap.has(c.answer_id))citMap.set(c.answer_id,[]);
   citMap.get(c.answer_id).push(c);
  }
 }
 return out.map(x=>{
  const ti=dec(x.task_input_json);
  return {...x,platform:reportPlatform(x.platform),session_mode:ti.session_mode??'unknown',answer_mode:ti.answer_mode??'default',capture_protocol:ti.capture_protocol??null,competitors:dec(x.competitors||'[]'),citations:citMap.get(x.id)??[]};
 });
}
const rate=(n,d)=>d?Math.round(n/d*1000)/10:null;
// Count a peer once per answer. Conflicting observations need a fresh judgment.
function peerJudgments(items){
 const map=new Map();
 for(const c of items){
  if(!c?.name)continue;
  const old=map.get(c.name);
  map.set(c.name,{status:old&&old.status!==c.classification?'unknown':c.classification,
   rank:old&&old.rank!==c.rank?null:c.rank});
 }
 return map;
}
export function competitorSamples(s,f){
 const peer=txt(f.peer,'竞品',100);
 const {clauses,args}=answerFilterSql({...f,brand_id:txt(f.brand_id,'品牌',100),start:f.start&&iso(f.start),end:f.end&&iso(f.end)});
 const records=s.all(`SELECT a.id,a.platform,a.observed_at,a.source_type,a.question_version,v.text AS question,e.competitors,e.classification,e.rank
  ${answerBaseJoin} WHERE v.kind='natural' AND t.state='succeeded' AND e.classification<>'unknown' AND ${clauses.join(' AND ')}
  ORDER BY a.observed_at DESC,a.id DESC`,...args);
 const samples=[];
 for(const {competitors,...a} of records){
  const {status,rank}=peerJudgments(dec(competitors)).get(peer)||{};
  if(status&&status!=='unknown')samples.push({...a,platform:reportPlatform(a.platform),peer:status,peer_rank:rank});
 }
 const domains=new Map(),ids=samples.filter(a=>a.peer==='positive').map(a=>a.id);
 for(let i=0;i<ids.length;i+=400){
  const chunk=ids.slice(i,i+400);
  for(const r of s.all(`SELECT domain,count(DISTINCT answer_id) AS n FROM citations WHERE answer_id IN (${chunk.map(()=>'?')}) GROUP BY domain`,...chunk)){
   domains.set(r.domain,(domains.get(r.domain)||0)+r.n);
  }
 }
 return {samples,domains:[...domains].sort((a,b)=>b[1]-a[1]).slice(0,5)};
}
export function metrics(s,f={},preloadedAnswers=null){
 const rows=preloadedAnswers??answers(s,f),groups=new Map();
 const groupKey=x=>enc([x.brand_id,x.batch_id,x.question_id,x.question_version,x.platform,x.source_type,x.network_mode,x.locale,x.model,x.session_mode??'unknown']);
 for(const a of rows){const k=groupKey(a);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(a);}
 const isOwnCitation=citationOwnership(s);
 const plannedMap=new Map();
 const batchIds=[...new Set(rows.map(r=>r.batch_id).filter(Boolean))];
 for(let i=0;i<batchIds.length;i+=400){
  const chunk=batchIds.slice(i,i+400);
  const placeholders=chunk.map(()=>'?').join(',');
  for(const t of s.all("SELECT business_ref,input_json FROM tasks WHERE kind IN ('sample','retest') AND business_ref IN ("+placeholders+')', ...chunk)){
   const inp=dec(t.input_json);
   const tk=enc([inp.brand_id,inp.batch_id||t.business_ref,inp.question_id,inp.question_version,reportPlatform(inp.platform),inp.source_type,inp.network_mode,inp.locale,inp.model,inp.session_mode??'unknown']);
   plannedMap.set(tk,(plannedMap.get(tk)??0)+1);
  }
 }
 return [...groups.entries()].map(([k,g])=>{
  const a=g[0],valid=g.filter(x=>x.task_state==='succeeded'&&x.classification&&x.classification!=='unknown'),natural=a.question_kind==='natural'?valid:[],sorted=natural.filter(x=>x.rank_applicable),brand=a.question_kind==='brand'?valid.filter(x=>x.accuracy!=='unknown'):[];
  const allRecommends=valid.filter(x=>x.classification==='positive').length;
  const mentions=natural.filter(x=>x.classification!=='none').length,recommends=natural.filter(x=>x.classification==='positive').length,first=sorted.filter(x=>x.rank===1&&x.classification==='positive').length,accurate=brand.filter(x=>x.accuracy==='accurate').length;
  const compMap=Object.create(null);
  for(const x of natural)for(const [name,{status}] of peerJudgments(x.competitors)){
   const c=compMap[name]??={mentioned:0,recommended:0,known:0,brand_mentions:0,brand_picks:0,gaps:0};
   if(status==='unknown')continue;
   c.known++;
   if(status!=='none')c.mentioned++;
   if(x.classification!=='none')c.brand_mentions++;
   if(x.classification==='positive')c.brand_picks++;
   if(status==='positive'){
    c.recommended++;
    if(x.classification!=='positive')c.gaps++;
   }
  }
  const own=valid.filter(x=>x.citations.some(c=>isOwnCitation(a.brand_id,c))).length;
  const planned=Math.max(g.length,plannedMap.get(k)??0);
  return {brand_id:a.brand_id,batch_id:a.batch_id,question_id:a.question_id,question_version:a.question_version,question:a.question,question_kind:a.question_kind,platform:a.platform,source_type:a.source_type,network_mode:a.network_mode,locale:a.locale,model:a.model,session_mode:a.session_mode,planned_n:planned,valid:valid.length,pending:g.length-valid.length,coverage_rate:rate(valid.length,planned),all_recommend_n:allRecommends,all_recommend_rate:rate(allRecommends,valid.length),natural_n:natural.length,mention_n:mentions,mention_rate:rate(mentions,natural.length),recommend_n:recommends,recommend_rate:rate(recommends,natural.length),rank_n:sorted.length,first_n:first,first_rate:rate(first,sorted.length),accuracy_n:brand.length,accuracy_rate:rate(accurate,brand.length),own_citation_n:own,own_citation_rate:rate(own,valid.length),competitors:compMap};
 });
}
export function coverageSummary(s,f={}){
 const clauses=["t.kind IN ('sample','retest')",activeSampleTask],args=[];
 if(f.brand_id){clauses.push("json_extract(t.input_json,'$.brand_id')=?");args.push(f.brand_id);}
 if(f.batch_id){clauses.push('t.business_ref=?');args.push(f.batch_id);}
 if(f.start){clauses.push('COALESCE(a.observed_at,t.due_at)>=?');args.push(f.start);}
 if(f.end){clauses.push('COALESCE(a.observed_at,t.due_at)<=?');args.push(f.end);}
 const row=s.get(`SELECT COUNT(*) AS planned,
  COALESCE(SUM(t.state='succeeded'),0) AS valid,
  COALESCE(SUM(t.state='review_required'),0) AS pending,
  COALESCE(SUM(t.state='failed'),0) AS failed,
  COALESCE(SUM(t.state='canceled'),0) AS canceled,
  COALESCE(SUM(t.state IN ('planned','queued','assigned')),0) AS queued,
  COALESCE(SUM(t.state='running'),0) AS running
  FROM tasks t LEFT JOIN answers a ON a.task_id=t.id WHERE `+clauses.join(' AND '),...args);
 return {...row,coverage_rate:rate(row.valid,row.planned)};
}
export function opportunity(s,u,b){edit(u);const a=row(s,'answers',b.answer_id),t=row(s,'tasks',a.task_id);need(t.state==='succeeded','机会必须关联已核验回答');const score=Number(b.score??0);need(Number.isInteger(score)&&score>=0&&score<=10,'评分 0–10');const key=id();s.run('INSERT INTO opportunities VALUES(?,?,?,?,?,?,?,?,?,?,?)',key,a.brand_id,a.question_id,a.question_version,a.id,txt(b.title,'机会标题',300),txt(b.gap,'缺口及依据',8000),score,'candidate',u.id,now());s.audit(u,'create','opportunity',key);return{id:key};}
export function monitorRoutes(s,u,p,m,b,q,reviewGuard=null){
 const f=Object.fromEntries(q.searchParams);
 if(p==='/api/schedules'){if(m==='GET')return scheduleList(s);if(m==='POST')return createSchedule(s,u,b);}
 let schedule=p.match(/^\/api\/schedules\/([^/]+)\/state$/);if(schedule&&m==='POST'){edit(u);row(s,'schedules',schedule[1]);const state=pick(b.state,['active','paused','canceled'],'计划状态');s.tx(()=>{s.run('UPDATE schedules SET state=? WHERE id=?',state,schedule[1]);s.audit(u,'state','schedule',schedule[1],{state});});return {state};}
 if(p==='/api/batches'){if(m==='GET')return batchList(s);if(m==='POST')return createBatch(s,u,b);}
 if(p==='/api/answers/page'&&m==='GET')return answersPage(s,f);
 if(p==='/api/answers/capture-summary'&&m==='GET')return captureSummaryData(s,f);
 if(p==='/api/answers/competitors'&&m==='GET')return competitorSamples(s,f);
 if(p==='/api/answers/source-analysis'&&m==='GET')return sourceAnalysis(s,f);
 if(p==='/api/answers/trend'&&m==='GET')return answersTrend(s,f);
 if(p==='/api/answers'&&m==='GET')return f.view==='summary'?answersSummary(s,f):answers(s,f);
 let x=p.match(/^\/api\/answers\/([^/]+)$/);if(x&&m==='GET')return answerById(s,x[1]);
 x=p.match(/^\/api\/tasks\/([^/]+)\/sample$/);if(x&&m==='POST'){const t=row(s,'tasks',x[1]);need(dec(t.input_json).capture_protocol!=='doubao_manual_v1','豆包试点请使用人工辅助专用回执入口，保留证据',409);return submitSample(s,u,x[1],b);}
 x=p.match(/^\/api\/answers\/([^/]+)\/evaluate$/);if(x&&m==='POST')return s.tx(()=>{if(reviewGuard)reviewGuard(s,u,x[1]);return evaluate(s,u,x[1],b);});
 if(p==='/api/metrics'&&m==='GET')return metrics(s,f);
 if(p==='/api/opportunities'){if(m==='GET')return s.all('SELECT o.*,d.reason AS decision_reason FROM opportunities o LEFT JOIN topic_decisions d ON d.opportunity_id=o.id ORDER BY o.created_at DESC');if(m==='POST')return opportunity(s,u,b);}
 x=p.match(/^\/api\/opportunities\/([^/]+)\/status$/);if(x&&m==='POST'){
  edit(u);const o=row(s,'opportunities',x[1]),status=pick(b.status,['candidate','deferred'],'选题状态'),reason=txt(b.reason,'处理理由',2000);
  need(!s.get('SELECT a.id FROM articles a JOIN research r ON r.id=a.research_id WHERE r.opportunity_id=?',o.id),'已有稿件，请在内容工作室处理',409);
  return s.tx(()=>{s.run('UPDATE opportunities SET status=? WHERE id=?',status,o.id);s.run('INSERT INTO topic_decisions VALUES(?,?,?,?) ON CONFLICT(opportunity_id) DO UPDATE SET reason=excluded.reason,actor_id=excluded.actor_id,updated_at=excluded.updated_at',o.id,reason,u.id,now());s.audit(u,'state','opportunity',o.id,{status,reason});return {id:o.id,status};});
 }
}
export function createSchedule(s,u,b){
 edit(u);const days=Number(b.interval_days);need(Number.isInteger(days)&&days>=1&&days<=90,'周期 1–90 天');const config={title:txt(b.title,'计划名称',200),brand_id:b.brand_id,questions:b.questions,sources:b.sources,rounds:b.rounds??1,mode:b.mode??'manual'};row(s,'brands',config.brand_id);
 need(Array.isArray(config.questions)&&config.questions.length&&config.questions.length<=50&&Array.isArray(config.sources)&&config.sources.length&&config.sources.length<=maxSources,'请选择问题和来源');
 const versions=[...new Set(config.questions)].map(k=>{const q=row(s,'questions',k);need(q.status==='active'&&q.brand_id===config.brand_id,'问题必须启用且归属一致');return {id:k,version:q.current_version}});
 const key=id();s.run('INSERT INTO schedules VALUES(?,?,?,?,?,?,?,?,?,?)',key,config.title,enc(config),enc(versions),days,iso(b.next_at), 'active','',u.id,now());s.audit(u,'create','schedule',key);return{id:key};
}
export function scheduleList(s){return s.all('SELECT * FROM schedules ORDER BY next_at').map(x=>({...x,config:dec(x.config),question_versions:dec(x.question_versions)}))}
export function runSchedules(s){
 const due=s.all("SELECT * FROM schedules WHERE state='active' AND next_at<=?",now());
 for(const x of due){
  try{s.tx(()=>{const actor=row(s,'users',x.created_by);need(actor.active,'计划创建者已停用');for(const v of dec(x.question_versions)){const q=row(s,'questions',v.id);need(q.current_version===v.version&&q.status==='active','问题版本或状态已变化，请重新建立计划');}createBatch(s,actor,{...dec(x.config),due_at:x.next_at,title:x.title+' · '+x.next_at.slice(0,10)});let next=+new Date(x.next_at)+x.interval_days*86400000;while(next<=Date.now())next+=x.interval_days*86400000;s.run('UPDATE schedules SET next_at=?,last_error=? WHERE id=?',new Date(next).toISOString(),'',x.id);s.audit(actor,'generate','schedule',x.id,{scheduled_at:x.next_at});});}
  catch(e){s.run("UPDATE schedules SET state='paused',last_error=? WHERE id=?",e instanceof C.Problem?e.message:'任务创建失败',x.id);s.audit({id:'scheduler'},'pause','schedule',x.id,{reason:e instanceof C.Problem?e.message:'internal'});}
 }
}
