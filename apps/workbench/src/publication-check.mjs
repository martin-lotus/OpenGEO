import {edit,need,txt,list} from './core.mjs';
import {mediaSource} from './publishing.mjs';

// Character trigrams work across unsegmented Chinese and Latin text. Keep frequency
// so repeated boilerplate does not count as many different matching passages.
function clean(body){
 return body.normalize('NFKC').replace(/^\s*#\s+[^\n]+\n/,'').replace(/!\[[^\]]*\]\([^)]*\)/g,'')
  .replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
}
function profile(body){
 const value=clean(body),grams=new Map();
 for(let i=0;i<value.length-2;i++){
  const gram=value.slice(i,i+3);
  grams.set(gram,(grams.get(gram)||0)+1);
 }
 return {value,grams};
}
function similarity(a,b){
 if(!a.value||!b.value)return 0;
 if(a.value===b.value)return 100;
 if(Math.min(a.value.length,b.value.length)<3)return 0;
 const total=a.value.length+b.value.length-4;
 if(200*(Math.min(a.value.length,b.value.length)-2)<85*total)return 0;
 let shared=0;
 for(const [k,n] of a.grams)shared+=Math.min(n,b.grams.get(k)||0);
 return Math.min(99,Math.floor(200*shared/total));
}
function history(s,brand,since){
 // Formal publication records always pin a version. For older manual links
 // resolve only the version that existed at registration, never a later edit.
 return s.all(`SELECT p.id,p.article_id,p.public_url,p.state,p.channel_id,c.name AS channel,
  ac.alias AS account,coalesce(p.submitted_at,p.created_at) AS date,v.title,v.body,NULL AS task_id
  FROM publications p JOIN articles a ON a.id=p.article_id JOIN article_versions v ON v.article_id=a.id AND v.version=p.version
  JOIN channels c ON c.id=p.channel_id JOIN accounts ac ON ac.id=p.account_id JOIN tasks t ON p.task_id=t.id
  WHERE a.brand_id=? AND coalesce(p.submitted_at,p.created_at)>=? AND p.state NOT IN ('failed','canceled') AND t.state NOT IN ('canceled','failed')
  UNION ALL
  SELECT r.id,r.article_id,r.public_url,'registered',NULL,r.channel,'',r.published_at,coalesce(nullif(r.title,''),v.title,''),v.body,r.task_id
  FROM published_urls r LEFT JOIN article_versions v ON v.article_id=r.article_id AND v.version=(
   SELECT max(h.version) FROM article_versions h WHERE h.article_id=r.article_id AND h.created_at<=r.published_at)
  WHERE r.brand_id=? AND r.published_at>=? ORDER BY date DESC`,brand,since,brand,since);
}
export function publicationCheck(s,user,b,workbuddy){
 edit(user);
 need(Array.isArray(b.sources)&&b.sources.length&&Array.isArray(b.channels)&&b.channels.length&&b.channels.length*b.sources.length<=500,'请选择稿件和渠道');
 const channels=b.channels.map(c=>({id:txt(c?.id,'渠道',120),name:txt(c.name,'渠道',100),domain:txt(c.domain??'','渠道域名',255,false).toLowerCase(),aliases:list(c.aliases||[],'渠道别名',30)}));
 const sources=b.sources.map(item=>{
  const id=txt(item?.id,'稿件',100),src=mediaSource(s,workbuddy,id);
  need(src.revision===String(item.revision),'稿件已变化，请刷新',409);
  return {id,brand:src.brand_id,title:src.article.title,body:src.article.markdown};
 });
 const matches=[],since=new Date(Date.now()-90*86400000).toISOString();
 const jobs=new Map();
 let unavailable=0;
 for(const brand of new Set(sources.map(x=>x.brand))){
  const records=history(s,brand,since);
  const current=sources.filter(x=>x.brand===brand).map(x=>({...x,profile:profile(x.body)}));
  for(const channel of channels){
   const names=new Set([channel.name,...channel.aliases].map(n=>n.trim().toLowerCase()));
   const candidates=records.filter(r=>{
    if(r.id===b.exclude_publication)return false;
    if(channel.id===r.channel_id||names.has(r.channel.trim().toLowerCase()))return true;
    if(r.channel||!channel.domain||!URL.canParse(r.public_url))return false;
    const host=new URL(r.public_url).hostname;
    return host===channel.domain||host.endsWith('.'+channel.domain);
   });
   function compare(source,prior,other){
    const score=other?similarity(source.profile,other):null;
    if(score!==null&&score<85)return;
    if(score===null&&source.id!==prior.article_id&&(!prior.title||clean(source.title)!==clean(prior.title)))return;
    matches.push({source:source.title,channel:channel.name,score,title:prior.title,account:prior.account,date:prior.date,url:prior.public_url,state:prior.state});
   }
   for(const prior of candidates){
    if(!prior.body&&prior.task_id){
     if(!jobs.has(prior.task_id)){
      const job=s.get("SELECT id FROM workbuddy_jobs WHERE task_id=? AND kind='draft' ORDER BY created_at DESC LIMIT 1",prior.task_id);
      let body=null;
      if(job)try{
       const source=mediaSource(s,workbuddy,job.id);
       if(source.brand_id===brand)body=source.article.markdown;
      }catch(e){if(e.status!==404)throw e;}
      jobs.set(prior.task_id,body);
     }
     prior.body=jobs.get(prior.task_id);
    }
    if(!prior.body)unavailable++;
    const other=prior.body?profile(prior.body):null;
    for(const source of current)compare(source,prior,other);
   }
   current.forEach((source,i)=>{
    for(const prior of current.slice(0,i))compare(source,{title:prior.title,state:'batch'},prior.profile);
   });
  }
 }
 return {matches,unavailable};
}
