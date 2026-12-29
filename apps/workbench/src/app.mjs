import {schedulerFor} from './scheduler.mjs';
import {library,libraryStatus,changeLibrary} from './brand-library.mjs';
import {editorialRoutes} from './editorial.mjs';
import {skillRoutes} from './geo-skills.mjs';
import {readFileSync} from 'node:fs';
import * as C from './core.mjs';
import {monitorRoutes,metrics,answers,batchList,coverageSummary} from './monitor.mjs';
import {imageRoute,uploadImage} from './image-library.mjs';
import {contentRoutes,saveArticle} from './content.mjs';
import {publicationCheck} from './publication-check.mjs';
import {importMarkdown} from './markdown-import.mjs';
import {publishingRoutes} from './publishing.mjs';
import {intentRoutes} from './intent.mjs';
import {questionRoutes} from './questions.mjs';
import {templateRoutes} from './writing-templates.mjs';
import {creationRoutes} from './creation.mjs';
import {appScript,appStyles} from './assets.mjs';
import {createWebMonitor} from './web-monitor.mjs';
import {createWebsiteDiagnostics} from './website-diagnostics/service.mjs';
const json=(x,status=200,headers={})=>Response.json(x,{status,headers:{'Cache-Control':'no-store',...headers}});
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
for(const name of ['claude.svg','copilot-color.svg','custom-api.svg','deepseek.svg','doubao-huoshan.svg','doubao-icon-scarf-web.png','gemini.svg','google.svg','glm.svg','grok-light.svg','hunyuan-color.svg','kimi.svg','meta.svg','minimax.svg','openai-chatgpt.svg','perplexity-color.svg','qwen.svg','yuanbao-color.svg']){
 const file='platform-icons/'+name;
 staticFiles['/'+file]=[file,name.endsWith('.png')?'image/png':'image/svg+xml'];
}
for(const name of ['workbuddy-color.svg','trae.svg','kimi.svg','claude.svg','antigravity.svg','opencode.svg']){
 const file='executor-icons/'+name;
 staticFiles['/'+file]=[file,name.endsWith('.png')?'image/png':'image/svg+xml'];
}
export function createApp(store,{mediaSync=null,secureCookies=false,environment='local',extraRoutes=null,modelClient=null,qwenClient=null,sessionCookie='geo_session',reviewGuard=null,autoMonitor=null,workbuddy=null,webMonitor=null,websiteFetcher=null}={}){
 const staticAssets=new Map();
 for(const [routePath,[file,type]] of Object.entries(staticFiles)){
  const body=routePath==='/app.js'?Buffer.from(appScript,'utf8'):routePath==='/style.css'?Buffer.from(appStyles,'utf8'):readFileSync(new URL('./public/'+file,import.meta.url));
  staticAssets.set(routePath,{body,type,etag:'"'+C.hash(body).slice(0,16)+'"'});
 }
 const web=webMonitor??createWebMonitor(store);
 const website=createWebsiteDiagnostics(store,{client:modelClient??qwenClient,...(websiteFetcher?{fetcher:websiteFetcher}:{})});
 const loginFailures=new Map();
 return async function dispatch(req){
  try{
   const u=new URL(req.url),p=u.pathname,m=req.method;
   if(!p.startsWith('/api/')){
    const asset=staticAssets.get(p);if(!asset||m!=='GET')return new Response('Not found',{status:404});
    const headers={'Content-Type':asset.type,'ETag':asset.etag,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"};
    if(req.headers.get('if-none-match')===asset.etag)return new Response(null,{status:304,headers});
    return new Response(asset.body,{headers});
   }
   let body={};if(!['GET','HEAD'].includes(m)){
    C.need(req.headers.get('origin')===u.origin,'来源无效',403);
    if(p==='/api/images'&&m==='POST'){
     const user=C.auth(store,req,sessionCookie);
     C.need(user,'请先登录',401);
     return json(await uploadImage(store,user,req));
    }
    if(p==='/api/publishing/import-markdown'&&m==='POST'){
     const user=C.auth(store,req,sessionCookie);
     C.need(user,'请先登录',401);
     return json(await importMarkdown(store,user,req));
    }
    const raw=await req.text();C.need(raw.length<2_000_000,'请求过大',413);try{body=raw?JSON.parse(raw):{};C.need(body&&typeof body==='object'&&!Array.isArray(body),'JSON 对象无效')}catch{throw new C.Problem(400,'JSON 无效')}
   }
   if(p==='/api/login'&&m==='POST'){
    const key=String(body.username||'').trim().toLowerCase(),nowMs=Date.now(),rec=loginFailures.get(key);
    if(rec&&nowMs<rec.resetAt)C.need(rec.count<20,'登录失败次数过多，请一分钟后重试',429);
    try{
     const v=await C.loginAsync(store,body.username,body.password);
     loginFailures.delete(key);
     return json({user:v.user,environment},200,{'Set-Cookie':sessionCookie+'='+v.token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200'+(secureCookies?'; Secure':'')});
    }catch(err){
     if(err instanceof C.Problem&&err.status===401){
      const cur=rec&&nowMs<rec.resetAt?rec:{count:0,resetAt:nowMs+60000};
      cur.count++;loginFailures.set(key,cur);
     }
     throw err;
    }
   }
   const actor=C.auth(store,req,sessionCookie);C.need(actor,'请先登录',401);
   if(p==='/api/scheduler'&&['GET','POST'].includes(m)){
    const scheduler=schedulerFor(store);
    const configured=modelClient?.configuredProviders?.()||[];
    if(m==='GET')return json(scheduler.status(configured));
    return json('limit' in body?scheduler.modelLimit(actor,body,configured):scheduler.configure(actor,body));
   }
   if(p==='/api/images'||p.startsWith('/api/images/')||/^\/api\/articles\/[^/]+\/illustrations$/.test(p)){
    const result=imageRoute(store,actor,p,m,body,u.searchParams,saveArticle);
    return result instanceof Response?result:json(result);
   }
   if(p==='/api/model-settings/test'&&m==='POST'){C.role(actor,'admin');C.need(modelClient?.testConnection,'当前环境不支持模型配置',503);return json(await modelClient.testConnection(body));}
   if(p==='/api/model-settings/yuanbao-search/test'&&m==='POST'){C.role(actor,'admin');C.need(modelClient?.testYuanbaoSearch,'当前环境不支持模型配置',503);return json(await modelClient.testYuanbaoSearch(body));}
   if(mediaSync&&/^\/api\/mediasync(?:\/\w+)?$/.test(p))return json(await mediaSync.route(actor,p.split('/')[3],m,body,u.searchParams.get('brand_id')||''));
   if(p==='/api/model-settings'){C.role(actor,'admin');if(m==='GET')return json(modelClient?.list?.()??null);C.need(modelClient?.list,'当前环境不支持模型配置',503);if(m==='POST')return json(modelClient.update(body));}
   if(p==='/api/me'&&m==='GET')return json({user:actor,environment});
   if(p==='/api/logout'&&m==='POST'){const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1);store.run('DELETE FROM sessions WHERE token_hash=?',C.hash(token));return json({ok:true},200,{'Set-Cookie':sessionCookie+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'});}
   if(workbuddy){const result=await workbuddy.routes(actor,p,m,body);if(result!==undefined)return json(result);}
   else if(p==='/api/workbuddy/status'&&m==='GET')return json({enabled:false,directory:null,scan_prompt:'',jobs:[]});
   if(p==='/api/users'){C.role(actor,'admin');if(m==='GET')return json(store.all('SELECT id,username,role,active,created_at FROM users'));if(m==='POST')return json(C.provisionUser(store,body,actor),201);}
   let userToggle=p.match(/^\/api\/users\/([^/]+)\/active$/);if(userToggle&&m==='POST'){C.role(actor,'admin');const target=C.row(store,'users',userToggle[1]);C.need(target.id!==actor.id,'不能停用自己的账号');C.need(typeof body.active==='boolean','状态无效');store.tx(()=>{store.run('UPDATE users SET active=? WHERE id=?',Number(body.active),target.id);if(!body.active)store.run('DELETE FROM sessions WHERE user_id=?',target.id);store.audit(actor,'active','user',target.id,{active:body.active});});return json({id:target.id,active:body.active});}
   if(p==='/api/audit'&&m==='GET'){C.role(actor,'admin');return json(store.all('SELECT * FROM audit ORDER BY id DESC LIMIT 500'));}
   const source=p.match(/^\/api\/brands\/([^/]+)\/library$/);
   if(source){
    const id=decodeURIComponent(source[1]);
    if(m==='GET')return json(library(store,C.row(store,'brands',id)));
    if(m==='POST'){C.role(actor,'admin');await changeLibrary(store,id,body);return json({ok:true});}
   }
   if(p==='/api/brands'){if(m==='GET')return json(C.brandList(store).map(b=>({...b,library:libraryStatus(store,b)})));if(m==='POST')return json(C.saveBrand(store,actor,body),201);}
   const diagnostic=await website.routes(actor,p,m,body,u);if(diagnostic!==undefined)return json(diagnostic,m==='POST'?201:200);
   const brandDelete=p.match(/^\/api\/brands\/([^/]+)$/);
   if(brandDelete&&m==='DELETE')return json(C.deleteBrand(store,actor,decodeURIComponent(brandDelete[1])));
   if(p==='/api/facts'){if(m==='GET')return json(C.currentFacts(store));if(m==='POST')return json(C.saveFact(store,actor,body),201);}
   let match=p.match(/^\/api\/facts\/([^/]+)\/(versions|review)$/);
   if(match){if(m==='GET'&&match[2]==='versions')return json(store.all('SELECT * FROM fact_versions WHERE fact_id=? ORDER BY version DESC',match[1]));if(m==='POST'&&match[2]==='review')return json(C.reviewFact(store,actor,match[1],body));}
   const questionResult=questionRoutes(store,actor,p,m,body,u);if(questionResult!==undefined)return json(questionResult);
   if(p==='/api/questions'){if(m==='GET')return json(C.currentQuestions(store));if(m==='POST')return json(C.saveQuestion(store,actor,body),201);}
   match=p.match(/^\/api\/questions\/([^/]+)\/(versions|status)$/);
   if(match){if(m==='GET'&&match[2]==='versions')return json(store.all('SELECT * FROM question_versions WHERE question_id=? ORDER BY version DESC',match[1]));if(m==='POST'&&match[2]==='status')return json(C.questionStatus(store,actor,match[1],body.status));}
   if(p==='/api/legacy/default'&&m==='POST'){C.role(actor,'admin');const backup=JSON.parse(readFileSync(new URL('../../../data/workspace-backup-2026-12-01.json',import.meta.url),'utf8')),initial=JSON.parse(readFileSync(new URL('../../../data/initial-config.json',import.meta.url),'utf8'));return json(C.importLegacy(store,actor,backup,initial,body.dry_run));}
   if(p==='/api/report'&&m==='GET'){
    const brand=u.searchParams.get('brand_id')||'',start=u.searchParams.get('start'),end=u.searchParams.get('end'),f={...(brand?{brand_id:brand}:{}),...(start?{start:C.iso(start)}:{}),...(end?{end:C.iso(end)}:{})};
    const inPeriod=t=>Boolean(t&&(!f.start||t>=f.start)&&(!f.end||t<=f.end));
    const periodActive=Boolean(start||end);
    const filter=brand?' WHERE brand_id=?':'',args=brand?[brand]:[];
    const campaigns=store.all('SELECT c.*,b.brand_id FROM campaigns c JOIN batches b ON b.id=c.baseline_batch_id').filter(x=>!brand||x.brand_id===brand);
    const publications=store.all('SELECT p.*,a.brand_id,a.parent_id FROM publications p JOIN articles a ON a.id=p.article_id').filter(x=>(!brand||x.brand_id===brand)&&(!periodActive||inPeriod(x.submitted_at||x.created_at)));
    const publishedUrls=store.all('SELECT * FROM published_urls'+filter+' ORDER BY published_at DESC',...args).filter(x=>!periodActive||inPeriod(x.published_at));
    const articles=store.all('SELECT a.*,v.status FROM articles a JOIN article_versions v ON a.id=v.article_id AND a.current_version=v.version'+(brand?' WHERE a.brand_id=?':''),...args);
    const scopedAnswers=answers(store,f);
    const groups=metrics(store,f,scopedAnswers),comparisonGroups=periodActive?metrics(store,brand?{brand_id:brand}:{}):groups;
    const fingerprint=x=>C.enc([x.brand_id,x.question_id,x.question_version,x.platform,x.source_type,x.network_mode,x.locale,x.model,x.session_mode??'unknown']);
    const known=v=>Boolean(v&&v!=='unknown');
    const comparisons=campaigns.map(c=>{const before=comparisonGroups.filter(x=>x.batch_id===c.baseline_batch_id),after=comparisonGroups.filter(x=>x.batch_id===c.retest_batch_id);return {...c,pairs:before.map(x=>{const y=after.find(v=>fingerprint(v)===fingerprint(x));return {question:x.question,platform:x.platform,source_type:x.source_type,baseline_n:x.valid,retest_n:y?.valid??0,baseline_recommend:x.recommend_rate,retest_recommend:y?.recommend_rate??null,delta:y&&x.recommend_rate!=null&&y.recommend_rate!=null?Math.round((y.recommend_rate-x.recommend_rate)*10)/10:null,comparable:Boolean(y&&x.valid&&y.valid&&known(x.network_mode)&&known(x.model)&&known(x.session_mode))};})};});
    const approvedOriginals=articles.filter(x=>!x.parent_id&&x.status==='approved');
    let approvedOriginalCount=approvedOriginals.length;
    if(periodActive){
     const approvedSet=new Set();
     const ids=approvedOriginals.map(x=>x.id);
     for(let i=0;i<ids.length;i+=400){
      const chunk=ids.slice(i,i+400);
      for(const r of store.all("SELECT article_id,version,created_at FROM approvals WHERE decision='approved' AND article_id IN ("+chunk.map(()=>'?').join(',')+')',...chunk)){
       if(inPeriod(r.created_at))approvedSet.add(r.article_id+':'+r.version);
      }
     }
     approvedOriginalCount=approvedOriginals.filter(x=>approvedSet.has(x.id+':'+x.current_version)).length;
    }
    // Onboarding follows the brand's lifetime activity, independent of report dates.
    const questions=C.currentQuestions(store).filter(q=>!brand||q.brand_id===brand);
    const activeQuestions=questions.filter(q=>q.status==='active');
    const onboarding={
     activeBrands:[...new Set(activeQuestions.map(q=>q.brand_id))],
     monitoredBrands:[...new Set(comparisonGroups.map(g=>g.brand_id))]
    };
    return json({generated_at:C.now(),brand_id:brand,onboarding,period:{start:f.start??null,end:f.end??null},coverage:coverageSummary(store,f),metrics:groups,comparisons,batches:batchList(store).filter(x=>!brand||x.brand_id===brand),campaigns,publications,published_urls:publishedUrls,inquiries:store.all('SELECT * FROM inquiries'+filter,...args).filter(x=>!periodActive||inPeriod(x.observed_at)),counts:{questions:questions.length,active_questions:activeQuestions.length,answers:scopedAnswers.length,valid_answers:scopedAnswers.filter(x=>x.task_state==='succeeded').length,approved_originals:approvedOriginalCount,published_originals:new Set(publications.filter(x=>x.state==='verified').map(x=>x.parent_id||x.article_id)).size,verified_publications:publications.filter(x=>x.state==='verified').length,published_urls:publishedUrls.length,pending_tasks:C.pendingTaskCount(store,brand)}});
   }
   if(p==='/api/legacy'&&m==='POST')return json(C.importLegacy(store,actor,body.backup,body.initial,body.dry_run));
   if(p==='/api/tasks'){if(m==='GET')return json(C.taskList(store));if(m==='POST'){C.need(body.kind==='manual','专用业务任务需通过对应业务入口');return json(C.createTask(store,actor,body),201);}}
   if(p==='/api/tasks/queue'){if(m==='GET')return json(C.taskQueue(store));if(m==='DELETE')return json(C.deleteQueueTasks(store,actor,body));}
   match=p.match(/^\/api\/tasks\/([^/]+)\/(action|attempts|package|review)$/);
   if(match){const t=C.row(store,'tasks',match[1]);if(m==='GET'&&match[2]==='attempts')return json(store.all('SELECT * FROM attempts WHERE task_id=? ORDER BY created_at',t.id));if(m==='GET'&&match[2]==='package'){if(t.kind==='publish'){C.edit(actor);C.need(!t.assignee_id||t.assignee_id===actor.id||actor.role==='admin','非受派人',403);const p=C.row(store,'publications',t.business_ref),a=C.row(store,'articles',p.article_id),v=store.get('SELECT * FROM article_versions WHERE article_id=? AND version=?',a.id,p.version);C.need(a.current_version===p.version&&v?.status==='approved'&&['queued','assigned','running'].includes(t.state),'发布包已失效或已处理',409);for(const f of C.dec(v.fact_refs)){const r=store.get('SELECT f.current_version,v.verification,v.public_allowed FROM facts f JOIN fact_versions v ON v.fact_id=f.id AND v.version=f.current_version WHERE f.id=?',f.id);C.need(r&&r.current_version===f.version&&r.verification==='verified'&&r.public_allowed,'事实已失效，不能导出',409);}}return json({schema_version:1,task_id:t.id,kind:t.kind,business_ref:t.business_ref,execution_mode:t.mode,input:C.dec(t.input_json),due_at:t.due_at});}if(m==='POST'&&match[2]==='action'){C.need(t.kind==='manual'||body.action!=='submit','使用该类任务专用回执入口');C.need(t.kind!=='publish'||body.action!=='retry','发布失败需人工核验后重新安排，不能直接重试',409);return json(C.taskAction(store,actor,t.id,body));}if(m==='POST'&&match[2]==='review'){C.review(actor);C.need(t.kind==='manual'&&t.state==='review_required','状态不适用',409);const state=body.approve?'succeeded':'waiting_human';store.tx(()=>{store.run('UPDATE tasks SET state=?,updated_at=? WHERE id=?',state,C.now(),t.id);store.audit(actor,'review','task',t.id,{state});});return json({state});}}
   const automaticResult=autoMonitor?.routes(actor,p,m,body);if(automaticResult!==undefined)return json(automaticResult);
   const webResult=await web.routes(actor,p,m,body,req.headers.get('X-GEO-Language')||'zh-CN');if(webResult!==undefined)return webResult instanceof Response?webResult:json(webResult);
   const editorial=await editorialRoutes(store,actor,p,m,body,u,{workbuddy,client:modelClient??qwenClient});if(editorial!==undefined)return json(editorial);
   const skill=skillRoutes(store,actor,p,m,body);if(skill!==undefined)return json(skill);
   const intent=await intentRoutes(store,actor,p,m,body,modelClient??qwenClient,u);if(intent!==undefined)return json(intent);
   const monitor=monitorRoutes(store,actor,p,m,body,u,reviewGuard);if(monitor!==undefined)return json(monitor);
   const template=templateRoutes(store,actor,p,m,body);if(template!==undefined)return json(template);
   const creation=await creationRoutes(store,actor,p,m,body,modelClient??qwenClient,u);if(creation!==undefined)return json(creation);
   if(p==='/api/publishing/duplicates'&&m==='POST')return json(publicationCheck(store,actor,body,workbuddy));
   const publishing=publishingRoutes(store,actor,p,m,u,workbuddy);if(publishing!==undefined)return publishing instanceof Response?publishing:json(publishing);
   const content=contentRoutes(store,actor,p,m,body);if(content!==undefined)return json(content);
   if(extraRoutes){const result=await extraRoutes(store,actor,p,m,body,u);if(result!==undefined)return json(result);}
   return json({error:'操作不存在'},404);
  }catch(e){if(e instanceof C.Problem)return json({error:e.message,...(e.code?{code:e.code}:{})},e.status);console.error('V3 internal request error',e.code??e.name);return json({error:'服务暂时无法完成请求'},500);}
 };
}
