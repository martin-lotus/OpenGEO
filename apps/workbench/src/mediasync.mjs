import {id,now,need,edit,role,row,iso,list,url,Problem} from './core.mjs';
import {mediaSource} from './publishing.mjs';

import {platforms,draftPlatform,discoveredAccounts,importAccount} from './mediasync-platforms.mjs';

function enqueue(s,key,revision,title,t,due){
 return Number(s.run(`INSERT INTO media_drafts(id,brand_id,source_id,revision,title,target_id,platform,username,state,due_at)
 VALUES(?,?,?,?,?,?,?,?,'queued',?) ON CONFLICT(source_id,revision,target_id) DO NOTHING`,id(),t.brand_id,key,String(revision),title,t.id,t.platform,t.username,due).changes);
}
export function queueApprovedDrafts(s,a,v,channels){
 for(const t of s.all('SELECT * FROM media_targets WHERE brand_id=? AND automatic=1',a.brand_id)){
  if(channels.includes(t.channel_id))enqueue(s,a.id,v.version,v.title,t,now());
 }
}
function available(s,account){
 const a=row(s,'accounts',account);
 need(a.status==='available'&&row(s,'channels',a.channel_id).status==='available','渠道或账号已暂停，请在设置中检查');
 return a;
}
export function createMediaSync(s,bridge,workbuddy){
 let busy=false,closed=false,discovery,unavailable=new Set();
 async function discover(forceRefresh){
  if(!discovery){
   discovery=bridge.request('listPlatforms',{forceRefresh}).then(items=>{
     const accounts=discoveredAccounts(items);
     unavailable=new Set(accounts.filter(a=>a.state==='unsupported').map(a=>a.platform));
     return accounts;
    })
    .catch(error=>{throw new Problem(409,error.message);})
    .finally(()=>{discovery=null;});
  }
  return discovery;
 }
 s.run("UPDATE media_drafts SET state='unknown',reason='上次分发中断，请到平台查看草稿' WHERE state='sending'");
 async function detect(platform){
  draftPlatform(platform);
  need(!unavailable.has(platform),'当前插件不支持该平台草稿，请刷新登录状态',409);
  let auth;
  try{auth=await bridge.request('checkAuth',{platform});}catch(error){throw new Problem(409,error.message);}
  need(auth?.isAuthenticated&&(auth.userId||auth.username),auth?.error||'请先在浏览器登录'+platforms[platform],409);
  return {identity:auth.userId?'id:'+auth.userId:'name:'+auth.username,username:String(auth.username||auth.userId)};
 }
 async function tick(){
  if(busy||closed||!bridge.status().connected)return;
  busy=true;
  try{
   while(!closed&&bridge.status().connected){
    const job=s.get("SELECT * FROM media_drafts WHERE state='queued' AND due_at<=? ORDER BY due_at,rowid LIMIT 1",now());
    if(!job)break;
    let state='failed',reason='',link='';
    try{
     const t=row(s,'media_targets',job.target_id);
     const auth=await detect(t.platform);
     if(closed)return;
     need(auth.identity===t.identity,'当前登录为 '+auth.username+'，请切换到 '+t.username);
     need(available(s,t.account_id).channel_id===t.channel_id,'账号渠道已变更，请重新绑定');
     const source=mediaSource(s,workbuddy,job.source_id,t.platform);
     need(source.brand_id===t.brand_id&&source.revision===job.revision,'稿件已变化，请重新选择');
     if(!s.run("UPDATE media_drafts SET state='sending' WHERE id=? AND state='queued'",job.id).changes)continue;
     state='unknown';
     const reply=await bridge.request('syncArticle',{platforms:[t.platform],article:source.article});
     const result=(reply?.results??reply)?.find(r=>r.platform===t.platform);
     if(result?.success===false&&!/超时|timeout/i.test(result.error))state='failed';
     need(result?.success&&result.draftOnly===true,result?.error||'未收到草稿回执，请在平台核对');
     link=url(result.postUrl);
     state='saved';
    }catch(error){reason=error.message;}
    if(!closed)s.run("UPDATE media_drafts SET state=?,reason=?,edit_url=? WHERE id=? AND state IN ('queued','sending')",state,reason,link,job.id);
   }
  }finally{busy=false;}
 }
 async function route(u,action,method,b,brand=''){
  edit(u);
  if(method==='GET'&&action==='summary'){
   const rows=s.all("SELECT state,count(*) AS n,min(due_at) AS first_due FROM media_drafts WHERE (?='' OR brand_id=?) GROUP BY state",brand,brand);
   return {...bridge.status(),counts:Object.fromEntries(rows.map(r=>[r.state,r.n])),due:rows.some(r=>r.state==='queued'&&r.first_due<=now())};
  }
  if(method==='GET'&&!action)return {...bridge.status(),platforms,targets:s.all('SELECT * FROM media_targets'),jobs:s.all('SELECT * FROM media_drafts ORDER BY rowid DESC')};
  need(method==='POST','请求无效',405);
  if(action==='connect'){
   role(u,'admin');bridge.configure(b.token);return bridge.status();
  }
  if(action==='discover')return discover(b.refresh===true);
  if(action==='import'){
   row(s,'brands',b.brand_id);
   const auth=await detect(b.platform);
   need(b.identity?b.identity===auth.identity:b.username===auth.username,'登录账号已变化，请重新检测',409);
   return s.tx(()=>importAccount(s,u,b.brand_id,b.platform,auth));
  }
  if(action==='detect')return detect(b.platform);
  if(action==='bind'){
   row(s,'brands',b.brand_id);
   const auth=await detect(b.platform);
   need(auth.identity===b.identity,'登录账号已切换，请重新检测');
   const a=available(s,b.account_id);
   const channel=row(s,'channels',a.channel_id).name.toLowerCase();
   const known=Object.keys(platforms).find(k=>channel.includes(platforms[k].toLowerCase()));
   need(!known||known===b.platform,'所选平台与账号渠道不一致');
   const existing=s.get('SELECT * FROM media_targets WHERE brand_id=? AND account_id=?',b.brand_id,a.id);
   need(!existing||existing.identity===auth.identity&&existing.platform===b.platform&&existing.channel_id===a.channel_id,'请先解除原账号绑定');
   need(!s.get('SELECT id FROM media_targets WHERE brand_id=? AND platform=? AND identity=? AND account_id<>?',b.brand_id,b.platform,auth.identity,a.id),'此平台账号已绑定');
   s.run('INSERT INTO media_targets VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(brand_id,account_id) DO UPDATE SET automatic=excluded.automatic,username=excluded.username',id(),b.brand_id,a.id,a.channel_id,b.platform,auth.identity,auth.username,Number(!!b.automatic));
   return {ok:true};
  }
  if(action==='toggle'){
   s.run('UPDATE media_targets SET automatic=1-automatic WHERE id=?',b.id);
   return {ok:true};
  }
  if(action==='unbind'){
   return s.tx(()=>{
    s.run("UPDATE media_drafts SET state='canceled' WHERE target_id=? AND state='queued'",b.id);
    s.run('DELETE FROM media_targets WHERE id=?',b.id);
    return {ok:true};
   });
  }
  if(action==='append'){
   const job=row(s,'media_drafts',b.job_id);
   const targets=list(b.targets,'追加账号').map(key=>row(s,'media_targets',key));
   need(targets.length,'请选择追加账号');
   const source=mediaSource(s,workbuddy,job.source_id);
   need(source.revision===job.revision&&source.brand_id===job.brand_id,'稿件已更新，请在发布队列选择新版',409);
   return s.tx(()=>{
    let count=0;
    for(const target of targets){
     need(target.brand_id===job.brand_id,'请选择该品牌的账号');
     count+=enqueue(s,job.source_id,job.revision,source.article.title,target,now());
    }
    return {count};
   });
  }
  if(action==='queue'){
   const targets=list(b.targets,'目标账号').map(key=>row(s,'media_targets',key));
   need(targets.length&&Array.isArray(b.sources)&&b.sources.length&&b.sources.length*targets.length<=500,'请选择稿件和账号，单批最多 500 次分发');
   const due=b.due_at?iso(b.due_at):now();
   return s.tx(()=>{
    let count=0;
    for(const item of b.sources){
     const source=mediaSource(s,workbuddy,item.id);
     need(source.revision===String(item.revision),'稿件已变化，请刷新');
     for(const t of targets){
      need(source.brand_id===t.brand_id,'请按品牌分别选择稿件和账号');
      count+=enqueue(s,item.id,source.revision,source.article.title,t,due);
     }
    }
    return {count};
   });
  }
  if(action==='cancel'||action==='retry'){
   const job=row(s,'media_drafts',b.id);
   if(action==='cancel'){
    need(job.state==='queued','任务已经开始');
    s.run("UPDATE media_drafts SET state='canceled' WHERE id=?",job.id);
   }else{
    need(['failed','canceled','unknown'].includes(job.state),'该任务无需重试');
    row(s,'media_targets',job.target_id);
    if(job.state==='unknown')need(b.confirmed_missing===true,'请先在目标账号核对草稿箱，确认未保存后再重试',409);
    s.tx(()=>{
     s.run("UPDATE media_drafts SET state='queued',reason='',due_at=? WHERE id=?",now(),job.id);
     if(job.state==='unknown')s.audit(u,'confirmed_missing','media_draft',job.id,{target_id:job.target_id,revision:job.revision,reason:job.reason});
    });
   }
   return {ok:true};
  }
  throw new Problem(404,'分发操作不存在');
 }
 return {tick,route,close(){closed=true;bridge.close();}};
}
