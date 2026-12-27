import {embedImages,stripImages} from './image-library.mjs';
import {imageType,importedDrafts,importedFiles} from './markdown-import.mjs';
import {constants, closeSync, fstatSync, lstatSync, openSync, readFileSync, readdirSync, realpathSync} from 'node:fs';
import {join, sep} from 'node:path';
import * as C from './core.mjs';

function insights(s, brand){
 const where=brand?' AND a.brand_id=?':'',args=brand?[brand]:[];
 const verified=" FROM answers a JOIN tasks t ON t.id=a.task_id WHERE t.state='succeeded'"+where;
 const rows=s.all("SELECT c.domain,c.canonical_url,COUNT(DISTINCT a.id) AS count FROM citations c JOIN answers a ON a.id=c.answer_id JOIN tasks t ON t.id=a.task_id WHERE t.state='succeeded'"+where+' GROUP BY c.domain,c.canonical_url',...args);
 const domains=new Map(),urls=new Map();
 for(const r of rows){domains.set(r.domain,(domains.get(r.domain)||0)+r.count);urls.set(r.canonical_url,(urls.get(r.canonical_url)||0)+r.count);}
 return {sample_count:s.get('SELECT COUNT(*) AS n'+verified,...args).n,domains:Object.fromEntries(domains),urls:Object.fromEntries(urls)};
}

// Bound reads and reject symlinks even if a file changes between listing and opening.
function readArtifact(file,max){
 const fd=openSync(file.path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const stat=fstatSync(fd);C.need(stat.isFile()&&stat.size<=max,'文件无效',400);return readFileSync(fd);}finally{closeSync(fd);}
}
// Only read artifacts belonging to known jobs in the configured local queue.
function draftFiles(root,job){
 if(!root||!/^[a-f0-9-]{36}$/i.test(job.id))return null;
 const directory=join(root,'assets',job.id,'output');
 try{
  const realRoot=realpathSync(root),realDirectory=realpathSync(directory);
  if(realDirectory!==join(realRoot,'assets',job.id,'output')||!realDirectory.startsWith(realRoot+sep))return null;
  const files=readdirSync(directory).filter(name=>!name.startsWith('.')).flatMap(name=>{
   const path=join(directory,name);
   try{const stat=lstatSync(path);return stat.isFile()&&stat.size>0?[{name,path,size:stat.size,mtime:stat.mtimeMs}]:[];}catch{return [];}
  });
  const drafts=files.filter(f=>/\.md$/i.test(f.name)&&f.size<=200000).sort((a,b)=>b.mtime-a.mtime);
  const article=drafts.find(f=>f.name==='article.md')||drafts[0];
  if(!article)return null;
  const body=readArtifact(article,200000).toString('utf8').trim();
  if(!body)return null;
  const tags=files.find(f=>f.name==='tags.txt'&&f.size<=10000);
  const covers=['cover-3x4','cover-4x3'].flatMap(key=>{
   const file=files.find(f=>new RegExp('^'+key+'\\.(png|jpe?g)$','i').test(f.name)&&f.size<=10000000);
   return file?[{key,...file}]:[];
  });
  const images=files.filter(f=>/\.(png|jpe?g)$/i.test(f.name)&&f.size<=10000000);
  return {body,article,images,tags:tags?readArtifact(tags,10000).toString('utf8').trim():'',covers};
 }catch{return null;}
}
function localDrafts(s,root,brand='',key=''){
 const drafts=importedDrafts(s,brand,key);
 if(!root||(key&&drafts.length))return drafts;
 const jobs=s.all("SELECT j.id,j.task_id,j.state,j.result_json,t.input_json,t.title,t.business_ref FROM workbuddy_jobs j JOIN tasks t ON t.id=j.task_id WHERE j.directory=? AND j.kind='draft' AND j.state IN ('handed_off','completed')"+(key?' AND j.id=?':'')+' ORDER BY j.created_at DESC',...(key?[root,key]:[root]));
 for(const job of jobs){
  const input=C.dec(job.input_json);
  if(input.workbuddy_workflow!=='review_then_publish'||(brand&&input.brand_id!==brand))continue;
  if(s.get('SELECT id FROM articles WHERE research_id=? LIMIT 1',job.business_ref))continue;
  const files=draftFiles(root,job);
  if(!files)continue;
  const title=files.body.match(/^\s*#\s+(.+)$/m)?.[1]||job.title.replace(/^.*? · /,'');
  const result=job.result_json?C.dec(job.result_json):null,targets=input.publish_targets??[];
  const publishResults=Array.isArray(result?.output?.publish_results)?result.output.publish_results.filter(r=>r&&targets.some(t=>t.account_id===r.account_id)&&['platform_review','waiting_human','failed','outcome_unknown'].includes(r.state)).map(r=>({account_id:r.account_id,state:r.state,reason:typeof r.reason==='string'?r.reason.slice(0,2000):''})):[];
  const draft={revision:C.hash(files.body),id:job.id,task_id:job.task_id,brand_id:input.brand_id,question_id:input.question_id,question:input.question,title,updated_at:new Date(files.article.mtime).toISOString(),targets,publish_results:publishResults,result_state:result?.status||'',result_reason:typeof result?.output?.reason==='string'?result.output.reason.slice(0,2000):'',covers:files.covers.map(c=>c.key),tags:files.tags};
  drafts.push(key?{...draft,body:files.body,filename:files.article.name}:draft);
 }
 return drafts;
}
// Returned drafts live in the article library. Only show files matching the
// currently displayed title and body, so older assets cannot follow an edit.
function articleDraftFiles(s,root,key){
 if(!root)return null;
 const article=s.get('SELECT a.research_id,v.title,v.body FROM articles a JOIN article_versions v ON v.article_id=a.id AND v.version=a.current_version WHERE a.id=? AND a.parent_id IS NULL',key);
 if(!article)return null;
 article.body=stripImages(article.body);
 const jobs=s.all("SELECT j.id,j.result_json FROM workbuddy_jobs j JOIN tasks t ON t.id=j.task_id WHERE j.directory=? AND j.kind='draft' AND j.state='completed' AND t.business_ref=? ORDER BY j.created_at DESC",root,article.research_id);
 for(const job of jobs){
  const result=job.result_json?C.dec(job.result_json):null;
  if(result?.status!=='succeeded'||result.output?.title?.trim()!==article.title||result.output?.body?.trim()!==article.body)continue;
  const files=draftFiles(root,job);
  if(files&&(files.body===article.body||files.body==='# '+article.title+'\n\n'+article.body))return files;
 }
 return null;
}
function coverResponse(file,raw=false){
 C.need(file,'封面不存在',404);
 let data;try{data=file.data??readArtifact(file,10000000);}catch{throw new C.Problem(404,'封面不存在或文件已移动');}
 const type=imageType(data);
 if(raw)return 'data:'+type+';base64,'+data.toString('base64');
 return new Response(data,{headers:{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export function publishingRoutes(s,actor,path,method,requestUrl,workbuddy){
 if(method!=='GET')return;
 if(path==='/api/publishing/insights')return insights(s,requestUrl.searchParams.get('brand_id')||'');
 const articleMatch=path.match(/^\/api\/publishing\/article-assets\/([a-f0-9-]{36})(?:\/(cover-3x4|cover-4x3))?$/i);
 if(articleMatch){
  const files=articleDraftFiles(s,workbuddy?.status()?.directory,articleMatch[1]);
  if(articleMatch[2])return coverResponse(files?.covers.find(c=>c.key===articleMatch[2]));
  return {tags:files?.tags??'',covers:files?.covers.map(c=>c.key)??[]};
 }
 const match=path.match(/^\/api\/publishing\/local-drafts(?:\/([a-f0-9-]{36})(?:\/(cover-3x4|cover-4x3|cover))?)?$/i);
 if(!match)return;
 const root=workbuddy?.status()?.directory;
 if(!match[1])return localDrafts(s,root,requestUrl.searchParams.get('brand_id')||'');
 const draft=localDrafts(s,root,'',match[1])[0];
 C.need(draft,'本地稿件不存在或文件已移动',404);
 if(!match[2])return draft;
 const files=draft.imported?importedFiles(s,draft.id):draftFiles(root,{id:draft.id});
 return coverResponse(files?.covers.find(c=>c.key===match[2]));
}

export function mediaSource(s,workbuddy,key,platform){
 const a=s.get('SELECT a.brand_id,a.current_version,v.title,v.body FROM articles a JOIN article_versions v ON v.article_id=a.id AND v.version=a.current_version WHERE a.id=?',key);
 const root=workbuddy?.status()?.directory;
 const source=a||localDrafts(s,root,'',key)[0];
 C.need(source,'稿件不存在或已移动',404);
 const {brand_id,title,body}=source;
 const revision=a?String(a.current_version):source.revision;
 const article={title,markdown:body.replace(/^# +(.+?)\r?\n/, (line,h)=>h.trim()===title?'':line).trim()||body};
 if(platform){
  const files=source.imported?importedFiles(s,key):a?articleDraftFiles(s,root,key):draftFiles(root,{id:key});
  // Imported paths are keys in the saved snapshot, never filesystem paths.
  let bytes=0;
  if(files)article.markdown=article.markdown.replace(/(!\[[^\]]*\]\()(?:\.\/)?([^()\n]+?\.(?:png|jpe?g))\)/gi,(match,start,filename)=>{
   const image=files.images.find(f=>f.name===filename);
   if(!image)return match;
   bytes+=image.size;
   C.need(bytes<=50000000,'本地配图总量超过 50 MB，请压缩后重试');
   return start+coverResponse(image,true)+')';
  });
  if(a)article.markdown=embedImages(s,brand_id,article.markdown,bytes);
  const covers=files?.covers||[];
  const file=covers.find(c=>c.key===(platform==='xiaohongshu'?'cover-3x4':'cover-4x3'))||covers.find(c=>c.key==='cover')||covers[0];
  if(file){
   article.cover=coverResponse(file,true);
  }
 }
 return {brand_id,revision,article};
}
