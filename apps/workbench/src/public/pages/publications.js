const publishingTabs=[['queue','发布队列'],['publications','发布记录'],['channels','发布渠道']];
const publishingState={queue:{search:'',status:'',channel:'',page:1},publications:{search:'',status:'',channel:'',page:1},channels:{search:'',status:'',channel:'',page:1}};
const selectedPublishingArticles=new Set();
let publishingBrand=null;
const publishingLabels={ready:'待发布',draft:'待提交审核',needs_changes:'需修改',review:'待审核',running:'发布中',planned:'已排期',attention:'需处理',verified:'已发布',submitted:'待核验',platform_review:'平台审核中',local:'本地稿件',registered:'已登记',failed:'失败',canceled:'已取消',available:'可用',candidate:'待配置',paused:'暂停',unverified:'待确认'};
const publishingTone={ready:'',draft:'waiting',needs_changes:'failed',review:'waiting',running:'running',planned:'waiting',attention:'failed',verified:'success',submitted:'waiting',platform_review:'waiting',local:'running',registered:'waiting',failed:'failed',available:'success',candidate:'',paused:'',unverified:'waiting'};
function publishingTag(state){return '<span class="tag '+(publishingTone[state]||'')+'">'+text(publishingLabels[state]||labels[state]||state)+'</span>';}
const scopedPublications=()=> (data.publications||[]).filter(p=>!brand||(p.brand_id||by('articles',p.article_id)?.brand_id)===brand);
const scopedUrls=()=>filter('publishedUrls');
function publicationState(p){
 if(p.state==='verified'||p.state==='submitted'||p.state==='platform_review'||p.state==='canceled'||p.state==='failed')return p.state;
 const task=p.task_state||by('tasks',p.task_id)?.state;
 if(['outcome_unknown','waiting_human','review_required','failed'].includes(p.state)||['outcome_unknown','waiting_human','review_required','failed'].includes(task))return 'attention';
 if(['assigned','running'].includes(task))return 'running';
 if(task==='planned')return 'planned';
 if(task==='canceled')return 'canceled';
 return 'ready';
}
function publishableAccounts(article,records=scopedPublications().filter(p=>p.article_id===article.id&&p.version===article.current_version)){
 const approved=new Set(article.approved_channel_ids||[]),existing=new Set(records.map(p=>p.account_id));
 return (data.accounts||[]).filter(a=>a.status==='available'&&by('channels',a.channel_id)?.status==='available'&&approved.has(a.channel_id)&&!existing.has(a.id));
}
function publishingQueueRows(){
 const publications=scopedPublications(),urls=scopedUrls(),byVersion=new Map();
 for(const p of publications){const key=p.article_id+':'+p.version;const records=byVersion.get(key)||[];records.push(p);byVersion.set(key,records);}
 const rows=[];
 for(const article of filter('articles')){
  const records=byVersion.get(article.id+':'+article.current_version)||[],accounts=article.status==='approved'?publishableAccounts(article,records):[];
  const done=records.filter(p=>publicationState(p)==='verified').length;
  const active=records.filter(p=>!['verified','canceled'].includes(publicationState(p)));
  if(article.status==='approved'&&records.length&&!active.length&&!accounts.length)continue;
  const states=active.map(publicationState);
  const state=article.status!=='approved'?article.status:states.some(s=>['attention','failed'].includes(s))?'attention':states.some(s=>['running','platform_review','submitted'].includes(s))?'running':states.includes('planned')?'planned':'ready';
  const channels=[...new Set(records.map(p=>p.channel).filter(Boolean))];
  rows.push({id:article.id,article,title:article.title,brand_id:article.brand_id,channels,records,accounts,state,done,total:records.length,updated_at:article.created_at});
 }
 for(const draft of filter('localDrafts')){
  const registered=draft.imported?[]:urls.filter(u=>u.task_id===draft.task_id),channels=[...new Set((draft.targets||[]).map(t=>t.channel))];
  const completed=new Set(registered.map(u=>u.channel));
  if(channels.length?channels.every(c=>completed.has(c)):registered.length>0)continue;
  rows.push({id:draft.id,draft,title:draft.title,brand_id:draft.brand_id,channels,state:draft.result_reason||draft.publish_results?.some(r=>r.state!=='platform_review')?'attention':draft.publish_results?.length?'running':'local',done:channels.filter(c=>completed.has(c)).length,total:channels.length,updated_at:draft.updated_at});
 }
 const order={attention:0,local:1,ready:2,needs_changes:3,draft:4,review:5,running:6,planned:7};
 return rows.sort((a,b)=>(order[a.state]-order[b.state])||String(b.updated_at).localeCompare(String(a.updated_at)));
}
function publishingRecordRows(){
 const rows=scopedPublications().map(p=>({...p,record:p,state:publicationState(p),channels:[p.channel],date:p.submitted_at||p.due_at||p.created_at}));
 const known=new Set(rows.filter(r=>r.canonical_url).map(r=>(r.brand_id||by('articles',r.article_id)?.brand_id)+'|'+r.canonical_url));
 for(const r of scopedUrls()){
  if(known.has(r.brand_id+'|'+r.canonical_url))continue;
  rows.push({...r,registry:r,title:r.title||r.public_url,state:'registered',channels:r.channel?[r.channel]:[],date:r.published_at});
 }
 return rows.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
const publishChannelTypes={website:'官网',community:'问答社区',media:'资讯媒体',social:'社交媒体',industry:'垂直媒体',other:'其他'};
function publishingHost(url){try{return new URL(url).hostname.toLowerCase().replace(/^www\./,'');}catch{return '';}}
function publishingPresetRank(channel){
 const presets=publishingPresetsForLanguage(),index=presets.indexOf(channel.preset);
 return index<0?presets.length:index;
}
function publishingChannelCatalog(){
 const defaults=publishingPresetsForLanguage();
 const configured=(data.channels||[]).map(c=>{
  const editorHost=publishingHost(c.editor_url);
  const preset=defaults.find(p=>c.id==='preset:'+p.id)||defaults.find(p=>p.name===c.name||p.alternateNames?.includes(c.name))||defaults.find(p=>editorHost&&publishingHost(p.url)===editorHost);
  const domain=preset?.domain||editorHost;
  const accounts=(data.accounts||[]).filter(a=>a.channel_id===c.id);
  return {id:c.id,title:c.name,channels:[c.name],type:publishChannelTypes[c.type]||c.type,editor:c.editor_url||preset?.url,domain,accounts:accounts.length,available:c.status==='available'?accounts.filter(a=>a.status==='available').length:0,state:c.status,configured:c,preset};
 });
 const unconfigured=defaults.filter(p=>!configured.some(c=>c.preset?.id===p.id)).map(p=>({id:p.id,title:p.name,channels:[p.name],type:p.category,editor:p.url,domain:p.domain,accounts:0,available:0,state:'candidate',preset:p}));
 const catalog=[...configured,...unconfigured];
 return uiLanguage==='zh-CN'?catalog.sort((a,b)=>publishingPresetRank(a)-publishingPresetRank(b)):catalog;
}
function publishingChannelRows(){
 const records=publishingRecordRows(),domains=data.publishingInsights?.domains||{};
 return publishingChannelCatalog().map(c=>{
  const hosts=[c.domain,...(c.preset?.citationDomains||[])];
  const citations=c.domain&&data.publishingInsights?.sample_count?Object.entries(domains).filter(([host])=>hosts.some(domain=>host===domain||host.endsWith('.'+domain))).reduce((n,[,count])=>n+count,0):null;
  return {...c,citations,published:records.filter(r=>r.channel_id===c.id||(!r.channel_id&&r.channel===c.title)).length};
 }).sort((a,b)=>{
  const configured=Number(Boolean(b.configured))-Number(Boolean(a.configured));
  const citations=(b.citations??-1)-(a.citations??-1),priority=publishingPresetRank(a)-publishingPresetRank(b);
  if(uiLanguage==='zh-CN'){
   const pinned=Number(b.preset?.id==='douyin')-Number(a.preset?.id==='douyin');
   return pinned||citations||priority||configured||a.title.localeCompare(b.title,uiLanguage);
  }
  return configured||citations||priority||a.title.localeCompare(b.title,uiLanguage);
 });
}
function publishingRows(){return section==='publications'?publishingRecordRows():section==='channels'?publishingChannelRows():publishingQueueRows();}
const queueGroups=[
 ['pendingGroup','待发布',['ready','planned']],['local','本地稿件',['local']],
 ['running','发布中',['running']],['attentionGroup','需处理',['attention','draft','needs_changes','review']]
];
function publishingFiltered(rows,tab=section){
 const q=publishingState[tab]||publishingState.queue,query=q.search.trim().toLowerCase();
 const states=tab==='queue'?queueGroups.find(([key])=>key===q.status)?.[2]:null;
 return rows.filter(r=>(!q.status||(states?states.includes(r.state):r.state===q.status))&&(!q.channel||r.channels.includes(q.channel))&&(!query||[r.title,r.channel,r.account,r.public_url,r.type,r.domain,r.editor,r.preset&&publishingPlatformSearchText(r.preset),name(r.brand_id),...r.channels].join(' ').toLowerCase().includes(query)));
}
function publishingTable(headers,rows){
 return '<div class="table-wrap publishing-table-wrap"><table class="publishing-table"><thead><tr>'+headers.map((h,i)=>'<th scope="col"'+(!i&&h==='选择'?' class="publishing-check-col"':'')+'>'+(!i&&h==='选择'&&isEdit()?pageCheckbox('publishing'):text(h))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+esc(uiText(headers[i]))+'"'+(!i&&headers[i]==='选择'?' class="publishing-check-col"':'')+'>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function publishingRowsMarkup(rows,tab=section){
 if(tab==='channels')return publishingTable(['渠道','类型','可用账号','AI 引用次数','发布记录','状态','操作'],rows.map(c=>[
  '<strong>'+text(c.title)+'</strong>',text(c.type),c.available+' / '+c.accounts,c.citations===null?'—':String(c.citations),text(c.published),publishingTag(c.state),rowActions(c.title,c.editor&&'<a class="publishing-link" href="'+esc(safeHttpUrl(c.editor))+'" target="_blank" rel="noopener noreferrer">打开后台 '+manualPublishExternalIcon+'</a>',isEdit()&&btn('编辑',c.configured?'channel-edit':'publishing-channel-edit',c.id))
 ]));
 if(tab==='publications')return publishingTable(['文章','渠道 / 账号','状态','时间','公开链接','AI 引用','操作'],rows.map(r=>{
  const count=data.publishingInsights?.urls?.[r.canonical_url]||0;
  const citation=r.public_url?(count?count+' 次':data.publishingInsights?.sample_count?'尚未观察到':'待监测'):'—';
  return ['<strong>'+text(r.title)+'</strong>'+(r.brand_id?'<small>'+text(name(r.brand_id))+'</small>':''),text(r.channel||'—')+(r.account?'<small>'+text(r.account)+'</small>':''),publishingTag(r.state),text(dt(r.date)),r.public_url?'<a href="'+esc(safeHttpUrl(r.public_url))+'" target="_blank" rel="noopener noreferrer">查看原文 '+manualPublishExternalIcon+'</a>':'—',text(citation),r.record?btn('查看记录','publication-detail',r.id):btn('查看记录','publishing-url-detail',r.id)];
 }));
 const editable=isEdit();
 return publishingTable([...(editable?['选择']:[]),'文章','目标渠道','发布进度','状态','操作'],rows.map(r=>{
  const checkbox=editable?[rowCheckbox('publishing',r.id,r.title,selectedPublishingArticles.has(r.id))]:[];
  const viewAction=r.draft?btn('查看稿件','publishing-local-detail',r.id):r.records.length?btn('查看进度','publishing-article-progress',r.id):btn('查看稿件','publishing-open-article',r.id);
  const action=editable&&r.draft?.imported?btn('分发到草稿箱','media-send',r.id,true):editable?btn('发布文章','publishing-create',r.id,true):r.article?.status==='review'&&isReview()?btn('审核','article-review',r.id,true):viewAction;
  const extra=editable?viewAction:r.article?.status==='review'&&isReview()?viewAction:'';
  return [...checkbox,'<strong>'+text(r.title)+'</strong><small>'+text(name(r.brand_id))+(r.draft?.imported?' · Markdown'+(r.draft.covers.length?' · 已匹配封面':' · 无封面'):r.draft?' · 本地助手':' · v'+r.article.current_version)+'</small>',r.channels.length?text(r.channels.join('、')):editable?'待选择':'—',r.total?'<span class="publishing-progress"><span>'+r.done+' / '+r.total+'</span><progress max="'+r.total+'" value="'+r.done+'" aria-label="发布进度"></progress></span>':'—',publishingTag(r.state),rowActions(r.title,action,extra,editable&&!r.draft?.imported&&btn('分发到草稿箱','media-send',r.id))];
 }));
}
function publishingListContent(rows,tab=section){
 const q=publishingState[tab]||publishingState.queue,filtered=publishingFiltered(rows,tab),last=Math.max(1,Math.ceil(filtered.length/20));
 q.page=Math.min(last,Math.max(1,q.page));
 let empty;
 if(rows.length)empty=monitorEmpty('没有符合条件的记录','试试其他关键词，或清空筛选。');
 else if(tab==='queue')empty=monitorEmpty('暂无待发布稿件','内容工作室中的稿件及本地助手已写好的文章会显示在这里。');
 else if(tab==='publications')empty=monitorEmpty('当前范围暂无发布记录','稿件安排发布或登记公开链接后，记录会出现在这里。');
 else empty=monitorEmpty('暂无发布渠道','在渠道与账号中添加可用渠道。');
 return (filtered.length?publishingRowsMarkup(filtered.slice((q.page-1)*20,q.page*20),tab):empty)+listPagination(filtered.length,q.page,last,'data-act="publishing-prev"','data-act="publishing-next"','','publishing-pagination');
}
function publishingFilterSelect(key,label,options,value){return selectField('<select data-publishing-filter="'+key+'" aria-label="'+esc(label)+'">'+options.map(([k,n])=>'<option value="'+esc(k)+'" '+(k===value?'selected':'')+'>'+text(n)+'</option>').join('')+'</select>');}
function publishingPage(){
 if(publishingBrand!==brand){selectedPublishingArticles.clear();publishingBrand=brand;for(const q of Object.values(publishingState))q.page=1;}
 const q=publishingState[section]||publishingState.queue,rows=publishingRows();
 const statusOptions=[...new Set(rows.map(r=>r.state))].map(s=>[s,publishingLabels[s]||labels[s]||s]);
 if(section==='queue')for(const [key,label,states] of queueGroups){
  if(states.length>1)statusOptions.push([key,label+'（汇总）']);
  else if(!statusOptions.some(([s])=>s===key))statusOptions.push([key,label]);
 }
 const channels=[...new Set(rows.flatMap(r=>r.channels))].sort();
 if(q.status&&!statusOptions.some(([s])=>s===q.status))q.status='';
 if(q.channel&&!channels.includes(q.channel))q.channel='';
 const searchLabel=section==='channels'?'搜索渠道名称':'搜索文章、渠道或链接';
 const tool='<div class="publishing-toolbar list-toolbar">'+searchField(searchLabel,'data-publishing-search value="'+esc(q.search)+'"')+publishingFilterSelect('status','状态',[['','全部状态'],...statusOptions],q.status)+(section==='channels'?'':publishingFilterSelect('channel','渠道',[['','全部渠道'],...channels.map(c=>[c,c])],q.channel))+'</div>';
 const bulk=section==='queue'&&isEdit()?selectionBar('publishing',selectionButton('publish','批量发布','publishing-batch','',false,true)+selectionButton('publish','分发到草稿箱','media-batch')):'';
 const summary=section==='queue'?'<div class="publishing-summary">'+queueGroups.map(([key,label,states])=>
  '<button type="button" data-queue-group="'+key+'" aria-pressed="'+(q.status===key)+'"><span>'+text(uiText(label))+'</span><strong>'+rows.filter(r=>states.includes(r.state)).length+'</strong></button>').join('')+'</div>':'';
 return '<div class="publishing-page">'+pageTabs(publishingTabs)+summary+(section==='queue'&&isEdit()?mediaStrip():'')+tool+bulk+'<div id="publishing-list">'+(section==='publications'?publicationPanel(rows):publishingListContent(rows))+'</div></div>';
}
function publicationPanel(rows=publishingRecordRows()){return publishingListContent(rows,'publications');}
function updatePublishingSelection(){
 const bar=$('[data-selection="publishing"]');
 if(!bar||section!=='queue')return;
 const inputs=[...(document.querySelectorAll?.('[data-publishing-select]')||[])];
 const current=inputs.filter(input=>input.checked).length,count=selectedPublishingArticles.size;
 syncPageCheckbox('publishing',current,inputs.length);
 bar.hidden=!count;
 $('[data-publishing-selected]').textContent=selectionSummary(count,current);
 const batch=$('[data-act="publishing-batch"]');
 batch.disabled=!count;
 batch.hidden=(data.localDrafts||[]).some(d=>d.imported&&selectedPublishingArticles.has(d.id));
}
function syncPublishingChecks(){
 for(const input of document.querySelectorAll?.('[data-publishing-select]')||[])input.checked=selectedPublishingArticles.has(input.dataset.publishingSelect);
 updatePublishingSelection();
}
function refreshPublishingList(){const list=$('#publishing-list');if(list)list.innerHTML=publishingListContent(publishingRows());updatePublishingSelection();}
function bindPublishing(){
 if(section==='queue'&&isEdit())watchMedia($('#media-status'));
 const root=$('.publishing-page');if(!root?.querySelector)return;
 root.addEventListener('click',e=>{
  const group=e.target.closest('[data-queue-group]')?.dataset.queueGroup;
  if(!group)return;
  const select=root.querySelector('[data-publishing-filter="status"]');
  select.value=select.value===group?'':group;
  select.dispatchEvent(new Event('change',{bubbles:true}));
 });
 root.addEventListener('input',e=>{if(e.target.matches('[data-publishing-search]')){if(section==='queue')selectedPublishingArticles.clear();publishingState[section].search=e.target.value;publishingState[section].page=1;refreshPublishingList();}});
 root.addEventListener('change',e=>{
  if(e.target.matches('[data-publishing-filter]')){
   if(section==='queue')selectedPublishingArticles.clear();
   publishingState[section][e.target.dataset.publishingFilter]=e.target.value;
   root.querySelectorAll('[data-queue-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.queueGroup===publishingState.queue.status)));
   publishingState[section].page=1;refreshPublishingList();}
  if(e.target.matches('[data-publishing-pick-page]'))handlers['publishing-select-all']();
  if(e.target.matches('[data-publishing-select]')){const id=e.target.dataset.publishingSelect;e.target.checked?selectedPublishingArticles.add(id):selectedPublishingArticles.delete(id);updatePublishingSelection();}
 });
 const valid=new Set(publishingQueueRows().map(r=>r.id));
 for(const id of selectedPublishingArticles)if(!valid.has(id))selectedPublishingArticles.delete(id);
 updatePublishingSelection();
}
function publicationActions(p){
 const state=publicationState(p),task=by('tasks',p.task_id),actions=[];
 if(isReview()&&state==='submitted')actions.push(btn('核验','publication-verify',p.id,true));
 if(isEdit()&&state==='verified')actions.push(btn('安排复测','retest-new',p.id,true));
 if(isEdit()&&['ready','running','platform_review','attention','submitted'].includes(state)){
  if(state==='ready'&&(p.mode||task?.mode)==='manual')actions.push(btn('手动发布','publication-manual',p.id,true));
  if(state!=='submitted')actions.push(btn('登记回执','publication-receipt',p.id));
 }
 if(task&&isEdit())actions.push(workbuddyButton(task));
 if(task)actions.push(btn('任务详情','task-detail',p.task_id));
 if(isEdit()&&p.public_url)actions.push(btn('检查','publication-check',p.id));
 if(p.public_url)actions.push(btn('检查历史','publication-checks',p.id));
 return actions.filter(Boolean);
}
function publicationDetail(p){return '<div class="publishing-detail"><h3>'+text(p.title)+'</h3><dl><dt>文章版本</dt><dd>v'+text(p.version)+'</dd><dt>发布账号</dt><dd>'+text(p.channel)+' / '+text(p.account)+'</dd><dt>状态</dt><dd>'+publishingTag(publicationState(p))+'</dd><dt>计划时间</dt><dd>'+text(dt(p.due_at))+'</dd><dt>公开链接</dt><dd>'+links(p.public_url)+'</dd>'+(p.receipt?'<dt>平台回执</dt><dd>'+text(p.receipt)+'</dd>':'')+'</dl>'+acts(...publicationActions(p))+'</div>';}
function publishingArticleProgress(id){
 const a=by('articles',id),records=scopedPublications().filter(p=>p.article_id===id&&p.version===a?.current_version);
 modal('发布进度',[['','','display','<h3>'+text(a?.title)+'</h3>'+records.map(p=>'<section class="publishing-progress-row"><div><strong>'+text(p.channel)+' · '+text(p.account)+'</strong>'+publishingTag(publicationState(p))+'</div>'+acts(...publicationActions(p),btn('查看记录','publication-detail',p.id))+'</section>').join('')]],null,'monitor-setup');
}
function publishingCreate(ids){
 if(!isEdit()||!ids.length)throw Error('请选择稿件');
 if(ids.some(id=>by('localDrafts',id)?.imported))return mediaDistribute(ids);
 const articles=ids.map(id=>by('articles',id)).filter(a=>a?.status==='approved');
 // Selection is independent of scheduling eligibility. Manual publishing can use any readable draft.
 if(articles.length!==ids.length)return publishingManualBatch(ids);
 const common=publishableAccounts(articles[0]).filter(account=>articles.every(a=>publishableAccounts(a).some(x=>x.id===account.id)));
 if(!common.length)return publishingManualBatch(ids);
 const accountOptions=common.map(a=>[a.id,by('channels',a.channel_id)?.name+' · '+a.alias]);
 const preview=articles.length===1?'<details class="article-materials"><summary>预览正文</summary>'+markdownPreview(articles[0].body)+'</details>':'';
 const summary='<div class="publishing-compose-articles">'+articles.map(a=>'<div><strong>'+text(a.title)+'</strong><span>v'+a.current_version+'</span></div>').join('')+preview+'</div>';
 modal('安排发布',[['','','display',summary],F('account_ids','发布渠道与账号','checks',[],accountOptions),F('','','display',duplicateSlot),S('mode','发布方式',[['manual','人工发布'],...(data.workbuddy?.enabled?[['ai_assisted','本地助手代发布']]:[])],'manual'),F('due_at','发布时间（留空立即安排）','datetime-local'),K('authorized','确认所选账号和文章版本已获发布授权')],async v=>{
  if(!v.account_ids.length)throw Error('请选择发布账号');if(!v.authorized)throw Error('请确认发布授权');
  const result=await post('/publications/batch',{articles:articles.map(a=>({id:a.id,version:a.current_version})),account_ids:v.account_ids,mode:v.mode,due_at:formatDate(v.due_at),authorized:true});
  let failed=0;
  if(v.mode==='ai_assisted')for(const item of result.items.filter(item=>!item.duplicate)){try{await post('/tasks/'+item.task_id+'/workbuddy',{authorized:true});}catch{failed++;}}
  selectedPublishingArticles.clear();
  const created=result.items.filter(item=>!item.duplicate).length;
  return ()=>{toast(failed?'已安排 '+created+' 条任务，'+failed+' 条待手动派发':'已安排 '+created+' 条发布任务');if(articles.length===1)publishingArticleProgress(articles[0].id);};
 },'monitor-setup');
 const submit=$('#submit'),dialogBody=$('#dialog-body');
 function update(){const n=dialogBody.querySelectorAll('[name="account_ids"]:checked').length*articles.length;submit.textContent=uiText(n?'安排 '+n+' 次发布':'安排发布');submit.disabled=!n;}
 bindBatchCheck(articles,'[name="account_ids"]:checked',id=>by('accounts',id).channel_id,update);
}
function publicationCopyPanel(article){return illustrationDownloads(article.body)+'<div class="publishing-copy">'+acts('<button type="button" data-publishing-copy="title">复制标题</button>','<button type="button" data-publishing-copy="body">复制正文</button>')+'<div role="status" data-publishing-copy-status></div><textarea readonly hidden aria-label="手动复制内容" data-publishing-copy-fallback></textarea></div>'+markdownPreview(article.body);}
async function articlePublishingAssets(id){
 const path='/publishing/article-assets/'+encodeURIComponent(id);
 try{return {...await api(path),base:'/api'+path+'/'};}catch{return {error:true};}
}
function publicationAssetsPanel(assets,base=assets.base){
 if(assets.error)return '<p role="alert">交稿素材加载失败，请刷新后查看。</p>';
 const keys=['cover-3x4','cover-4x3','cover'],covered=keys.filter(key=>assets.covers?.includes(key));
 const label=key=>key==='cover'?'封面':key==='cover-3x4'?'竖版封面（3:4）':'横版封面（4:3）';
 const covers=covered.length?'<div class="publishing-covers">'+covered.map(key=>'<a target="_blank" rel="noopener noreferrer" href="'+base+key+'"><img src="'+base+key+'" alt="'+label(key)+'"></a>').join('')+'</div>':'';
 if(assets.imported)return '<h3>封面</h3>'+(covers||'<p class="muted">未匹配到封面</p>');
 const missing=keys.filter(key=>key!=='cover'&&!covered.includes(key)).map(key=>'<p class="muted">'+text(uiText(label(key)))+' · '+text(uiText('缺少素材'))+'</p>').join('');
 return '<h3>文章标签与封面</h3>'+(assets.tags?'<p class="publishing-tags" translate="no">'+text(assets.tags)+'</p>':'<p class="muted">未找到本稿的 3 个文章标签</p>')+covers+missing;
}
function bindPublicationCopy(article){
 const body=$('#dialog-body');for(const button of body.querySelectorAll('[data-publishing-copy]'))button.onclick=async()=>{
  const value=String(article[button.dataset.publishingCopy]||'').replace(libraryRefs,''),status=body.querySelector('[data-publishing-copy-status]'),fallback=body.querySelector('[data-publishing-copy-fallback]');
  fallback.hidden=true;try{await navigator.clipboard.writeText(value);status.textContent='已复制';}catch{fallback.hidden=false;fallback.value=value;fallback.focus();fallback.select();status.textContent='请手动复制内容';}
 };
}
function manualBatchItems(ids){
 return ids.map(id=>{
  const article=by('articles',id),draft=by('localDrafts',id);
  return article?{id,title:article.title,article}:draft?{id,title:draft.title,draft}:null;
 }).filter(Boolean);
}
async function publishingManualBatch(ids,activeId=ids[0],channelId=''){
 const items=manualBatchItems(ids);
 if(!isEdit()||!items.length)throw Error('稿件不存在，请刷新');
 const item=items.find(a=>a.id===activeId)||items[0];
 const article=item.article||await api('/publishing/local-drafts/'+encodeURIComponent(item.id));
 const channels=publishingChannelRows().filter(c=>c.state!=='paused'&&safeHttpUrl(c.editor));
 const selected=channels.find(c=>c.id===channelId);
 const articleSelect=items.length>1?'<label class="form-field"><span>稿件（'+items.length+' 篇）</span>'+selectField('<select data-manual-article aria-label="切换稿件">'+items.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===item.id?'selected':'')+'>'+text(a.title)+'</option>').join('')+'</select>')+'</label>':'';
 const channelSelect='<label class="form-field"><span>发布渠道</span>'+selectField('<select data-manual-channel aria-label="发布渠道"><option value="">选择渠道</option>'+channels.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===selected?.id?'selected':'')+'>'+text(c.title)+'</option>').join('')+'</select>')+'</label>';
 const assets=item.draft?publicationAssetsPanel(article,'/api/publishing/local-drafts/'+esc(item.id)+'/'):publicationAssetsPanel(await articlePublishingAssets(item.id));
 const controls=channels.length?channelSelect+duplicateSlot+'<label class="check"><input type="checkbox" data-manual-authorized>确认当前稿件已审核，拥有所选渠道发布权限</label><div class="actions publishing-manual-actions"><a class="button-link primary" data-manual-open target="_blank" rel="noopener noreferrer" hidden>打开发布后台 '+manualPublishExternalIcon+'</a><button type="button" data-manual-register disabled>登记公开链接</button></div><div data-manual-existing></div>':acts(btn('添加渠道','channel-edit','',true));
 modal('手动发布',[['','','display',articleSelect+'<h3 class="publishing-manual-title">'+text(article.title)+'</h3>'+controls+assets+publicationCopyPanel(article)]],null,'monitor-setup');
 bindPublicationCopy(article);
 const body=$('#dialog-body'),chooser=body.querySelector('[data-manual-article]'),channel=body.querySelector('[data-manual-channel]'),confirm=body.querySelector('[data-manual-authorized]'),open=body.querySelector('[data-manual-open]'),register=body.querySelector('[data-manual-register]'),existing=body.querySelector('[data-manual-existing]');
 if(chooser)chooser.onchange=async()=>{
  chooser.disabled=true;
  try{await publishingManualBatch(ids,chooser.value,channel?.value||'');}catch(e){toast(e.message);chooser.disabled=false;}
 };
 if(!channel)return;
 function update(){
  const target=channels.find(c=>c.id===channel.value);
  open.hidden=!(target&&confirm.checked);
  if(target)open.href=safeHttpUrl(target.editor);else open.removeAttribute('href');
  register.disabled=!target;
  const urls=scopedUrls().filter(r=>r.channel===target?.title&&(item.draft?r.task_id===item.draft.task_id:r.article_id===item.id));
  existing.innerHTML=urls.length?'<div class="publishing-manual-existing"><strong>已登记链接</strong>'+urls.map(r=>'<div>'+links(r.public_url)+'</div>').join('')+'</div>':'';
 }
 const check=duplicateChecker([article]);
 let channelRequest=0;
 async function checkChannel(){
  const current=++channelRequest;
  const target=channels.find(c=>c.id===channel.value);
  confirm.checked=false;confirm.disabled=true;update();
  await check(target?[target]:[]);
  if(current===channelRequest)confirm.disabled=!target;
 }
 channel.onchange=checkChannel;confirm.onchange=update;checkChannel();
 register.onclick=()=>{
  const target=channels.find(c=>c.id===channel.value);if(!target)return;
  $('#dialog').close();
  const context=item.draft?{task_id:item.draft.task_id}:{article_id:item.id};
  modal('登记公开链接',[['','','display','<div class="publishing-compose-articles"><strong>'+text(article.title)+'</strong><p>'+text(target.title)+'</p></div>'],F('public_url','公开文章链接','url')],async values=>{
   await post('/published-urls',{...context,brand_id:article.brand_id,question_id:article.question_id,title:article.title,channel:target.title,public_url:values.public_url,source:'manual'});
   return ()=>publishingManualBatch(ids,item.id,target.id);
  },'compact');
 };
}
async function publicationManual(id){
 const p=by('publications',id),article=by('articles',p.article_id),channel=by('channels',p.channel_id);
 if(!article||article.current_version!==p.version||article.status!=='approved'||channel?.status!=='available'||by('accounts',p.account_id)?.status!=='available')throw Error('稿件版本或渠道已变化，请核实后再发布');
 const url=safeHttpUrl(channel.editor_url);
 const assets=publicationAssetsPanel(await articlePublishingAssets(article.id));
 modal('手动发布',[['','','display','<h3>'+text(article.title)+'</h3><p>'+text(p.channel)+' · '+text(p.account)+'</p>'+duplicateSlot+acts(url&&'<a class="button-link primary" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">打开发布后台 '+manualPublishExternalIcon+'</a>',btn('登记回执','publication-receipt',id))+assets+publicationCopyPanel(article)]],null,'monitor-setup');bindPublicationCopy(article);
 await duplicateChecker([article],p.id)([publishingChannelCatalog().find(c=>c.id===channel.id)||channel]);
}
async function publishingLocalDetail(id){
 const draft=await api('/publishing/local-drafts/'+id),base='/api/publishing/local-drafts/'+id+'/';
 const targets=(draft.targets||[]).map(t=>t.channel+' · '+t.account_alias).join('、');
 const manual=isEdit()&&draft.imported?btn('分发到草稿箱','media-send',id,true):isEdit()?btn('发布文章','publishing-create',id,true):'';
 const results=(draft.publish_results||[]).map(r=>{const t=draft.targets.find(t=>t.account_id===r.account_id);return '<div class="publishing-progress-row"><div><strong>'+text(t.channel+' · '+t.account_alias)+'</strong>'+publishingTag(r.state==='platform_review'?'platform_review':'attention')+'</div>'+(r.reason?'<p>'+text(r.reason)+'</p>':'')+'</div>';}).join('');
 const info='<h3>'+text(draft.title)+'</h3><p>'+text(draft.imported?draft.filename:draft.question||'')+'</p>'+(targets?'<p>预设渠道 '+text(targets)+'</p>':'')+ (draft.result_reason?'<p role="status">'+text(draft.result_reason)+'</p>':'')+results+acts(manual,isEdit()&&!draft.imported&&btn('登记公开链接','publishing-local-register',id))+publicationAssetsPanel(draft,base)+publicationCopyPanel(draft);
 modal('本地稿件',[['','','display',info]],null,'monitor-setup');bindPublicationCopy(draft);
}
function publishingLocalRegister(id){
 const draft=by('localDrafts',id);if(!draft)throw Error('稿件不存在，请刷新');
 const channels=[...new Set((draft.targets||[]).map(t=>t.channel))];
 const fields=[F('public_url','公开文章链接','url'),F('title','文章标题','text',draft.title),channels.length?S('channel','发布渠道',channels.map(c=>[c,c]),channels[0]):F('channel','发布渠道')];
 saveForm('登记公开链接',fields,'/published-urls',{brand_id:draft.brand_id,question_id:draft.question_id,task_id:draft.task_id,source:'manual'});
}
Object.assign(handlers,{
 'publishing-prev':()=>{publishingState[section].page--;refreshPublishingList();($('[data-act="publishing-prev"]:not(:disabled)')||$('[data-act="publishing-next"]'))?.focus?.();},
 'publishing-next':()=>{publishingState[section].page++;refreshPublishingList();($('[data-act="publishing-next"]:not(:disabled)')||$('[data-act="publishing-prev"]'))?.focus?.();},
 'publishing-select-all':()=>{const q=publishingState.queue,rows=publishingFiltered(publishingQueueRows()).slice((q.page-1)*20,q.page*20);const all=rows.every(r=>selectedPublishingArticles.has(r.id));for(const row of rows)all?selectedPublishingArticles.delete(row.id):selectedPublishingArticles.add(row.id);syncPublishingChecks();},
 'publishing-clear':()=>{selectedPublishingArticles.clear();syncPublishingChecks();$('[data-publishing-pick-page]')?.focus();},
 'publishing-batch':()=>publishingCreate([...selectedPublishingArticles]),
 'publishing-create':id=>publishingCreate([id]),
 'publishing-open-article':async id=>{await navigate('content/articles');await articleDetail(id);},
 'publication-new':async id=>{if(route!=='publishing')await navigate('publishing/queue');return publishingCreate([id]);},
 'publishing-article-progress':publishingArticleProgress,
 'publication-detail':id=>modal('发布记录',[['','','display',publicationDetail(by('publications',id))]],null,'monitor-setup'),
 'pub-more':id=>handlers['publication-detail'](id),
 'publication-manual':publicationManual,
 'publishing-local-detail':publishingLocalDetail,
 'publishing-local-register':publishingLocalRegister,
 'publishing-url-detail':id=>{const r=by('publishedUrls',id);view('公开链接','<div class="publishing-detail"><h3>'+text(r.title||r.public_url)+'</h3><dl><dt>品牌</dt><dd>'+text(name(r.brand_id))+'</dd><dt>渠道</dt><dd>'+text(r.channel||'—')+'</dd><dt>公开链接</dt><dd>'+links(r.public_url)+'</dd><dt>发布时间</dt><dd>'+text(dt(r.published_at))+'</dd></dl>'+acts(btn('查看 AI 监测','nav','monitor/results'))+'</div>');},
 'publishing-channel-edit':id=>{const p=publishingPresetsForLanguage().find(c=>c.id===id);saveForm('编辑发布渠道',[F('name','渠道名称','text',p.name),S('type','类型',Object.entries(publishChannelTypes),p.type),F('editor_url','编辑后台网址','url',p.url),T('rules','渠道规则（选填）'),S('status','状态',choices('candidate','unverified','available','paused'),'candidate')],'/channels',{id:'preset:'+id});}
});
const reportRate=(n,d)=>d?pct(effectRate(n,d)):'—';
const inReportPeriod=a=>(!reportStart||a.observed_at>=reportStart)&&(!reportEnd||a.observed_at<=reportEnd);

const duplicateSlot='<div class="publication-check monitor-record-list" data-duplicate-check role="status"></div>';
function duplicateNotice({matches,unavailable}){
 const warning=matches.length?'<strong>'+text(uiText('疑似重复发布'))+' · '+matches.length+'</strong>'+
  table(['当前稿件','相似记录','正文相似度'],matches.map(r=>[
   '<span translate="no">'+text(r.source)+'</span><small class="monitor-meta">'+text(r.channel)+'</small>',
   '<span translate="no">'+(r.url?sourcePageLink(r.url,r.title):text(r.title))+'</span><small class="monitor-meta">'+
    text([r.account,r.date&&dt(r.date),uiText(r.state==='batch'?'同批稿件':publishingLabels[r.state]||labels[r.state]||r.state)].filter(Boolean).join(' · '))+'</small>',
   r.score===null?uiText('仅标题或关联稿件匹配'):r.score+'%'
  ]),false,{adjustable:true}):'<span>'+uiText('未发现相似发布记录')+'</span>';
 return warning+'<p class="muted">同品牌、同平台近 90 天的发布记录及本批稿件，正文相似度达到 85% 时提示。</p>'+
  (unavailable?'<small>'+text(uiText('缺少历史正文，仅核对标题和关联稿件'))+' · '+unavailable+'</small>':'');
}
function duplicateChecker(articles,exclude_publication){
 const slot=$('#dialog-body').querySelector('[data-duplicate-check]');
 let sequence=0;
 return async channels=>{
  const current=++sequence;
  if(!channels.length){slot.innerHTML='';return false;}
  slot.textContent=uiText('正在检查重复内容…');
  const sources=articles.map(a=>({id:a.id,revision:a.current_version||a.revision}));
  const targets=channels.map(c=>({id:c.id,name:c.title||c.name,domain:c.domain,aliases:[c.preset?.name,...(c.preset?.alternateNames||c.alternateNames||[])].filter(Boolean)}));
  try{
   const result=await post('/publishing/duplicates',{sources,channels:targets,exclude_publication});
   if(current!==sequence||!slot.isConnected)return false;
   slot.innerHTML=duplicateNotice(result);initTables(slot);
   return result.matches.length>0;
  }catch(e){
   if(current===sequence&&slot.isConnected)slot.textContent=uiText('查重未完成')+' · '+uiText(e.message);
   return true;
  }
 };
}
function bindBatchCheck(articles,selector,channelForAccount,update){
 const body=$('#dialog-body'),check=duplicateChecker(articles),box=body.querySelector('[data-duplicate-check]');
 let signature='',pending=false,ack,generation=0;
 function refresh(){
  const ids=[...new Set([...body.querySelectorAll(selector)].map(el=>channelForAccount(el.value)))];
  const key=JSON.stringify(ids);
  if(signature!==key){
   const request=++generation;
   signature=key;pending=true;ack=null;
   const catalog=publishingChannelCatalog();
   check(catalog.filter(c=>ids.includes(c.id))).then(warn=>{
    if(request!==generation||!box.isConnected)return;
    pending=false;
    if(warn){
     box.insertAdjacentHTML('afterend','<label class="check" data-confirm-duplicate><input type="checkbox">已核对重复风险，仍要继续</label>');
     ack=body.querySelector('[data-confirm-duplicate] input');
    }
    refresh();
   });
   body.querySelector('[data-confirm-duplicate]')?.remove();
  }
  update();
  if(pending||ack&&!ack.checked)$('#submit').disabled=true;
 }
 body.onchange=refresh;refresh();
}
