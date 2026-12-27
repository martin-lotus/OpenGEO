const mediaPost=(action,values)=>api('/mediasync/'+action,'POST',values);
const mediaScope=items=>items.filter(item=>!brand||item.brand_id===brand);
const mediaLabel=(m,t)=>m.platforms[t.platform]+' · '+t.username;
const mediaState={queued:'等待分发',sending:'正在同步',saved:'已存草稿',failed:'失败',unknown:'结果待核对',canceled:'已取消'};
const mediaStatus=m=>m.problem||(m.connected?'插件已连接':m.configured?'等待插件连接':'尚未连接插件');
const mediaLoginLabels={online:'已登录',unidentified:'未识别账号',manual:'待检测',offline:'未登录',timeout:'检测超时',error:'检测失败',unsupported:'插件暂不支持'};
let mediaScan,mediaScanError,mediaScanTime=0,mediaLogins=[];
function scanAccounts(refresh=false){
 if(mediaScan&&refresh)return mediaScan.catch(()=>{}).then(()=>scanAccounts(true));
 if(!mediaScan&&(refresh||!mediaScanTime||Date.now()-mediaScanTime>120000)){
  mediaScanTime=Date.now();mediaScanError=null;
  mediaScan=mediaPost('discover',{refresh}).then(items=>{mediaLogins=items;return items;})
   .catch(error=>{mediaLogins=[];mediaScanError=error;throw error;}).finally(()=>{mediaScan=null;});
 }
 if(mediaScanError)return Promise.reject(mediaScanError);
 return mediaScan||Promise.resolve(mediaLogins);
}
function mediaHealth(t){
 const info=mediaLogins.find(x=>x.platform===t.platform);
 if(!info)return '待检测';
 if(info.state!=='online')return mediaLoginLabels[info.state];
 return mediaMatches(t,info)?'已登录':'账号不符';
}
function mediaMatches(t,info){
 return t.platform===info.platform&&(info.identity?info.identity===t.identity:info.username===t.username);
}
async function mediaDiscover(preferred=brand,focusPlatform=''){
 const dialog=$('#dialog'),revision=dialogRevision,wasOpen=dialog.open;
 const m=await api('/mediasync');
 if(revision!==dialogRevision||(wasOpen&&!dialog.open))return;
 if(!m.connected)return mediaSettings();
 if(!data.brands.length)throw Error('请先在品牌资料中新增品牌');
 const choices=data.brands.map(b=>[b.id,b.name]);
 if(choices.length>1)choices.unshift(['','请选择品牌']);
 modal('同步浏览器账号',[
  S('brand_id','绑定到品牌',choices,preferred),
  F('','','display',acts(btn('刷新登录状态','media-rescan').replace('<button ','<button data-keep-dialog '),btn('手动绑定','media-bind'))+
   '<p class="muted">只列出支持草稿的渠道。绑定时自动创建或复用工作台账号，不会分发稿件。</p><p id="media-discovery-status" role="status"></p><div id="media-discovery"></div>')
 ],null,'monitor-setup');
 const el=$('#media-discovery'),picker=$('#dialog-body [name="brand_id"]');
 const status=$('#media-discovery-status'),refreshButton=$('[data-act="media-rescan"]');
 function draw(){
  if(!el.isConnected)return;
  const rows=[...mediaLogins].sort((a,b)=>Number(b.state==='online')-Number(a.state==='online')).map(info=>{
   const bound=m.targets.some(t=>t.brand_id===picker.value&&mediaMatches(t,info));
   const login=info.state==='online',usable=info.state!=='unsupported';
   const link=!login&&usable&&'<a href="'+esc(safeHttpUrl(info.editor))+'" target="_blank" rel="noopener noreferrer">去登录</a>';
   const bind=login&&!bound&&btn('一键绑定','media-import',info.platform);
   const actions=rowActions(info.name,bind,usable&&btn('检测','media-check',info.platform),link);
   return ['<strong>'+text(info.name)+'</strong>'+(info.username?'<small>'+text(info.username)+'</small>':''),
    text(login&&bound?'已绑定':mediaLoginLabels[info.state])+(info.reason?'<small>'+text(info.reason)+'</small>':''),actions];
  });
  el.innerHTML=rows.length?table(['平台账号','状态','操作'],rows):'';
  for(const button of el.querySelectorAll('[data-act]')){
   button.setAttribute('data-keep-dialog','');
   if(button.dataset.act==='media-import')button.disabled=!picker.value;
  }
 }
 async function loadAccounts(refresh){
  if(refreshButton.hasAttribute('aria-busy'))return;
  refreshButton.setAttribute('aria-busy','true');
  refreshButton.setAttribute('aria-disabled','true');
  status.textContent=uiText('正在读取同步派账号…');
  el.replaceChildren();
  try{
   const items=await scanAccounts(refresh);
   if(!el.isConnected||!dialog.open)return;
   status.textContent=uiText(items.length?(refresh?'已刷新登录状态':''):'未能获取账号，请刷新登录状态。');
   draw();
  }catch(error){
   status.textContent=uiText('未能获取账号，请刷新登录状态。')+' '+error.message;
  }finally{
   refreshButton.removeAttribute('aria-busy');
   refreshButton.removeAttribute('aria-disabled');
  }
 }
 refreshButton.onclick=()=>loadAccounts(true);
 picker.onchange=()=>{if(!refreshButton.hasAttribute('aria-busy')&&!mediaScanError)draw();};
 await loadAccounts(false);
 if(focusPlatform&&el.isConnected&&dialog.open){
  (el.querySelector('[data-act="media-check"][data-id="'+CSS.escape(focusPlatform)+'"]')||refreshButton).focus({preventScroll:true});
 }
}
function restoreMediaTriggerFocus(){
 if(route==='publishing'&&!$('#dialog').open){
  $('[data-act="media-discover"]')?.focus({preventScroll:true});
 }
}
async function mediaAccountAction(platform,bind){
 const picker=$('#dialog-body [name="brand_id"]'),key=picker.value;
 const item=mediaLogins.find(x=>x.platform===platform);
 const button=$('#media-discovery [data-id="'+platform+'"][data-act="'+(bind?'media-import':'media-check')+'"]');
 if(!button||button.disabled)return;
 button.disabled=true;button.textContent=bind?'绑定中…':'检测中…';
 try{
  if(bind){
   await mediaPost('import',{brand_id:key,platform,username:item.username,identity:item.identity});
   if(!picker.isConnected||!$('#dialog').open)return;
   $('#dialog').addEventListener('close',restoreMediaTriggerFocus,{once:true});
   await render();
   toast('已绑定 '+item.name+' · '+item.username);
  }else{
   const auth=await mediaPost('detect',{platform});
   Object.assign(item,auth,{state:'online',reason:''});
  }
 }catch(error){
  if(bind){button.disabled=false;button.textContent='一键绑定';toast(error.message);return;}
  Object.assign(item,{state:/超时|timeout/i.test(error.message)?'timeout':'error',reason:error.message,username:'',identity:null});
 }
 if(picker.isConnected&&$('#dialog').open)await mediaDiscover(picker.value,platform);
}
function mediaStrip(){
 return '<div class="list-toolbar">'+acts('<strong>草稿分发</strong>','<span class="muted" id="media-status" role="status">检测连接中…</span>',btn('导入 Markdown 文件夹','markdown-import'),btn('同步浏览器账号','media-discover'),btn('分发记录','media-jobs'),btn('分发设置','media-settings'))+'</div>';
}
async function watchMedia(el){
 if(!el?.isConnected)return;
 try{
  const m=await api('/mediasync/summary'+(brand?'?brand_id='+encodeURIComponent(brand):''));
  const count=state=>m.counts[state]||0;
  el.textContent=[mediaStatus(m),'待分发 '+(count('queued')+count('sending')),'已存 '+count('saved'),'需处理 '+(count('failed')+count('unknown'))].join(' · ');
  if(!m.connected){mediaLogins=[];mediaScanTime=0;}
  else if(!mediaScanTime){
   scanAccounts().then(items=>{if(el.isConnected)el.textContent+=' · 已登录 '+items.filter(i=>i.state==='online').length;}).catch(()=>{});
  }else if(mediaLogins.length)el.textContent+=' · 已登录 '+mediaLogins.filter(i=>i.state==='online').length;
  if(m.problem||!m.configured)return;
  setTimeout(()=>watchMedia(el),count('sending')||m.due?2500:15000);
 }catch(error){el.textContent=error.message;}
}
async function mediaSettings(){
 const m=await api('/mediasync');
 const rows=mediaScope(m.targets).map(t=>[
  text(name(t.brand_id)),text(mediaLabel(m,t)),text(by('accounts',t.account_id)?.alias),text(m.connected?mediaHealth(t):'插件离线'),t.automatic?'审核后自动':'手动选择',
  rowActions(t.username,btn(t.automatic?'关闭自动':'开启自动','media-toggle',t.id),btn('解除绑定','media-unbind',t.id))
 ]);
 const help='<p>'+text(mediaStatus(m))+'。在同步派插件设置中启用 MCP，复制 Token 到工作台。请保持浏览器打开。解除绑定会取消该账号尚未开始的排期。</p>';
 const controls=acts(user.role==='admin'&&btn('连接插件','media-connect'),m.connected&&btn('同步浏览器账号','media-discover','',true),m.connected&&btn('手动绑定','media-bind'),btn('刷新','media-settings'));
 modal('草稿分发设置',[F('','','display',help+controls+table(['品牌','平台登录账号','工作台账号','登录状态','分发方式','操作'],rows,false,{empty:'<p class="muted">连接后点击「同步浏览器账号」，选择品牌即可绑定。</p>'}))],null,'monitor-setup');
}
function mediaConnect(){
 modal('连接同步派',[F('token','插件 MCP Token','password','',[],'仅保存在本机。已配置时留空可重新启动连接。')],async v=>{await mediaPost('connect',v);return mediaSettings;});
 $('#submit').textContent='连接';
}
async function mediaBind(){
 const m=await api('/mediasync');
 const accounts=data.accounts.filter(a=>a.status==='available'&&by('channels',a.channel_id)?.status==='available');
 if(!accounts.length)throw Error('请先在工作区设置中添加可用渠道与账号');
 const options=accounts.map(a=>[a.id,by('channels',a.channel_id).name+' · '+a.alias]);
 const platformFor=id=>{
  const channel=by('channels',by('accounts',id)?.channel_id)?.name||'';
  return Object.entries(m.platforms).find(([,label])=>channel.includes(label))?.[0]||'';
 };
 let detected;
 modal('绑定浏览器账号',[
  S('brand_id','品牌',data.brands.map(b=>[b.id,b.name]),brand),
  S('account_id','工作台账号',options),
  S('platform','同步派平台',[['','请选择平台'],...Object.entries(m.platforms)],platformFor(accounts[0].id)),
  F('','','display','<div role="status" id="media-login"></div>'),
  K('automatic','稿件审核通过后，自动分发到该渠道草稿箱')
 ],async v=>{
  if(!detected)throw Error('请先选择已登录的平台');
  await mediaPost('bind',{...v,identity:detected.identity});
  return mediaSettings;
 });
 const el=$('#media-login'),platform=$('#dialog-body [name="platform"]'),submit=$('#submit');
 async function detect(){
  const key=platform.value;
  detected=null;submit.disabled=true;el.textContent=key?'正在检测登录账号…':'';
  if(!key)return;
  try{
   const auth=await mediaPost('detect',{platform:key});
   if(!el.isConnected||platform.value!==key)return;
   detected=auth;el.textContent='当前登录 · '+auth.username;submit.disabled=false;
  }catch(error){if(platform.value===key)el.textContent=error.message;}
 }
 $('#dialog-body [name="account_id"]').onchange=e=>{platform.value=platformFor(e.target.value);detect();};
 platform.onchange=detect;submit.textContent='绑定账号';await detect();
}
async function mediaDistribute(ids){
 const sources=ids.map(id=>by('articles',id)||by('localDrafts',id));
 if(!sources.length||sources.some(a=>!a))throw Error('请选择稿件');
 const key=sources[0].brand_id;
 if(sources.some(a=>a.brand_id!==key))throw Error('请按品牌分别分发');
 const m=await api('/mediasync');
 const bound=m.targets.filter(t=>t.brand_id===key);
 const attempted=new Set(m.jobs.map(j=>JSON.stringify([j.source_id,j.revision,j.target_id])));
 const targets=bound.filter(t=>sources.some(a=>!attempted.has(JSON.stringify([a.id,String(a.current_version||a.revision),t.id]))));
 if(!targets.length&&bound.length){await mediaJobs();toast('已安排过，请在分发记录查看');return;}
 if(!targets.length){await mediaDiscover(key);toast('请先绑定 '+name(key)+' 的分发账号');return;}
 modal('分发到草稿箱',[
  F('','','display','<p>'+text(name(key))+' · '+text(sources.length===1?sources[0].title:sources.length+' 篇稿件')+'</p><p class="muted">'+text(mediaStatus(m))+'。仅存草稿，离线时等待重连。</p>'),
  F('targets','目标账号','checks',targets.map(t=>t.id),targets.map(t=>[t.id,mediaLabel(m,t)+(m.connected?' · '+mediaHealth(t):'')])),
  F('due','分发时间（本机时间，留空立即执行）','datetime-local')
 ],async v=>{
  const result=await mediaPost('queue',{sources:sources.map(a=>({id:a.id,revision:a.current_version||a.revision})),targets:v.targets,due_at:v.due?new Date(v.due).toISOString():null});
  selectedPublishingArticles.clear();
  return ()=>toast(result.count?'已安排 '+result.count+' 次草稿分发':'已安排过，请在分发记录查看');
 });
 $('#submit').textContent='分发到草稿箱';
}
function mediaGroups(m){
 const groups=new Map();
 for(const job of mediaScope(m.jobs)){
  const key=JSON.stringify([job.brand_id,job.source_id,job.revision]);
  if(!groups.has(key))groups.set(key,{first:job,items:[]});
  groups.get(key).items.push(job);
 }
 for(const group of groups.values()){
  const attempted=new Set(group.items.map(j=>j.target_id));
  group.missing=m.targets.filter(t=>t.brand_id===group.first.brand_id&&!attempted.has(t.id));
 }
 return [...groups.values()];
}
function mediaJobActions(m,j){
 const retry=['failed','canceled','unknown'].includes(j.state)&&m.targets.some(t=>t.id===j.target_id);
 return rowActions(mediaLabel(m,j),
  j.edit_url&&'<a href="'+esc(safeHttpUrl(j.edit_url))+'" target="_blank" rel="noopener noreferrer">查看草稿</a>',
  j.state==='queued'&&btn('取消排期','media-cancel',j.id),
  retry&&(j.state==='unknown'?btn('确认未存后重试','media-verify',j.id):btn('重新分发','media-retry',j.id)));
}
function mediaRevision(j){return /^\d+$/.test(j.revision)?'v'+j.revision:'本地稿件 · '+j.revision.slice(0,6);}
async function mediaJobs(){
 const m=await api('/mediasync');
 const rows=mediaGroups(m).map(({first:j,items,missing})=>{
  const saved=items.filter(job=>job.state==='saved').length;
  const stage=items.map(job=>'<div>'+text(mediaLabel(m,job))+' · '+text(mediaState[job.state])+'</div>').join('');
  const append=missing.length&&btn('追加分发','media-append',j.id);
  return ['<strong>'+text(j.title)+'</strong><small>'+text(name(j.brand_id))+' · '+mediaRevision(j)+'</small>',
   '<strong>'+saved+' / '+items.length+' 已存</strong>'+ (missing.length?'<small>可追加 '+missing.length+' 个账号</small>':''),
   stage,rowActions(j.title,btn('查看明细','media-detail',j.id),append)];
 });
 modal('草稿分发记录',[F('','','display',acts(text(mediaStatus(m)),btn('刷新','media-jobs'))+table(['稿件','分发进度','平台账号与状态','操作'],rows,false,{search:'搜索稿件或账号',empty:'<p>在发布队列选择稿件，点击「分发到草稿箱」。</p>'}))],null,'monitor-setup');
}
async function mediaDetail(id,append=false){
 const m=await api('/mediasync');
 const group=mediaGroups(m).find(g=>g.items.some(j=>j.id===id));
 if(!group)throw Error('分发记录不存在');
 const {first:j,items,missing}=group;
 const info='<strong>'+text(j.title)+'</strong><p>'+text(name(j.brand_id))+' · '+mediaRevision(j)+'</p>';
 if(append&&missing.length){
  modal('追加分发',[F('','','display',info+'<p>仅显示本版本尚未安排的账号。立即存草稿，不会公开发布。</p>'),
   F('targets','目标账号','checks',missing.map(t=>t.id),missing.map(t=>[t.id,mediaLabel(m,t)]))
  ],async v=>{
   const result=await mediaPost('append',{job_id:id,targets:v.targets});
   return async()=>{await mediaDetail(id);toast('已追加 '+result.count+' 次草稿分发');};
  });
  $('#submit').textContent='追加分发';
  return;
 }
 const rows=items.map(job=>[text(mediaLabel(m,job)),text(dt(job.due_at)),
  text(mediaState[job.state])+(job.reason?'<small>'+text(job.reason)+'</small>':''),mediaJobActions(m,job)]);
 const controls=acts(btn('返回记录','media-jobs'),btn('刷新','media-detail',id),...missing.map(t=>btn(uiText('追加草稿到')+' '+mediaLabel(m,t),'media-append-one',id+':'+t.id)));
 modal('分发明细',[F('','','display',info+controls+table(['平台账号','安排时间','状态','操作'],rows))],null,'monitor-setup');
}
Object.assign(handlers,{
 'media-discover':()=>mediaDiscover(),
 'media-import':key=>mediaAccountAction(key,true),'media-check':key=>mediaAccountAction(key,false),
 'media-append-one':async key=>{
  const [job_id,target]=key.split(':');
  const result=await mediaPost('append',{job_id,targets:[target]});
  await mediaDetail(job_id);
  toast(result.count?'已追加 1 次草稿分发':'已安排过，请在分发记录查看');
 },
 'media-detail':id=>mediaDetail(id),'media-append':id=>mediaDetail(id,true),
 'media-settings':mediaSettings,'media-jobs':mediaJobs,'media-connect':mediaConnect,'media-bind':mediaBind,
 'media-send':id=>mediaDistribute([id]),'media-batch':()=>mediaDistribute([...selectedPublishingArticles]),
 'media-toggle':async id=>{await mediaPost('toggle',{id});await mediaSettings();},
 'media-unbind':async id=>{await mediaPost('unbind',{id});await render();await mediaSettings();},
 'media-verify':async id=>{
  const m=await api('/mediasync'),job=m.jobs.find(x=>x.id===id);
  if(job?.state!=='unknown')return mediaDetail(id);
  modal('核对草稿箱',[
   F('','','display','<strong>'+text(job.title)+'</strong><p>'+text(mediaLabel(m,job))+' · '+text(mediaRevision(job))+'</p><p>'+text(job.reason)+'</p>'),
   K('confirmed_missing','我已核对该账号的草稿箱，确认此稿未保存')
  ],async values=>{
   await mediaPost('retry',{id,...values});return ()=>mediaDetail(id);
  },'compact');
  $('#submit').textContent=uiText('确认未存后重试');
 },
 'media-retry':async id=>{await mediaPost('retry',{id});await render();await mediaDetail(id);},
 'media-cancel':async id=>{await mediaPost('cancel',{id});await render();await mediaDetail(id);}
});
