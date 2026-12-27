function creationAuthorizationText(execution){return execution==='workbuddy'?'授权本地写作助手读取模板与资料写稿':execution==='ai'?'授权备用模型读取写作资料生成初稿，本次调用可能计费':'';}
async function createFromQuestion(id){return questionCreationForm([await api('/questions/'+id+'/detail')]);}
function createFromSelectedQuestions(){
 const questions=[...selectedQuestions.values()];
 if(!questions.length)return toast('请先选择问题');
 if(questions.length>500)return toast('每次最多创作 500 条问题，请减少选择');
 return questionCreationForm(questions,true);
}
async function questionCreationForm(questions,batch=false){
 const genres=await api('/creation/genres'),q=questions[0],count=questions.length;
 const nonce=crypto.randomUUID(),execution=data.workbuddy?.enabled?'workbuddy':data.intentStatus.enabled?'ai':'manual';
 data.creationGenres=genres;
 const sourceInputs='<details class="scene-options"><summary>补充资料（选填；已按类型预配PPT知识库）</summary>'+
  (batch?'<p class="muted">补充资料将用于本次所选的所有问题。</p>':'')+
  '<label class="form-field"><span>公开来源链接</span><input name="creation_source_url" type="url"></label><label class="form-field"><span>真实摘录</span><textarea name="creation_source_excerpt"></textarea></label></details>';
 const genreFor=q=>genres.find(g=>g.id===q.genre)||genres[0];
 const questionSummary=batch?'<details class="scene-options"><summary>查看 '+count+' 条所选问题</summary><ol class="creation-batch-list">'+
  questions.map(q=>'<li>'+text(q.text)+' <small class="muted">'+text(name(q.brand_id))+' · '+text(uiText(genreFor(q).name))+' · v'+q.current_version+'</small></li>').join('')+'</ol></details>':
  '<p class="creation-question" translate="no">'+text(q.text)+'</p><p class="muted">'+text(name(q.brand_id))+' · 问题 v'+q.current_version+
  ' · '+(q.answers.length?'已有回答可参考':'暂无采样基线，可先创作')+'</p>';
 const defaultGenre=genreFor(q);
 modal(batch?'批量创作文章':'选择文章种类',[
  ['','','display',questionSummary],
  ...(batch?[]:[['genre','文章种类','radio',defaultGenre.id,genres.map(g=>[g.id,uiText(g.name)+'｜'+uiText(g.description)+' '+uiText('知识库：')+(g.knowledge_ids||[]).map(id=>uiText(knowledgeNames[id])).join(uiLanguage==='zh-CN'?'、':', ')])]]),
  ['','','display',sourceInputs],
  S('execution','完成方式',[...(data.workbuddy?.enabled?[['workbuddy','本地写作助手生成初稿（定时扫描）']]:[]),...(data.intentStatus.enabled?[['ai','模型直接生成初稿（备用）']]:[]),['manual','人工 / 现有 AI 工具']],execution),
  ['','','display','<p class="muted">'+(batch?'所选 '+count+' 条问题按各自分组创作，同题待执行任务自动跳过。':'本次创作 1 篇。')+
   '内容须回答用户场景；没有核实材料，不编造品牌能力、案例或结果。</p>']
 ],async v=>{
  const fd=new FormData($('#dialog-form')),url=String(fd.get('creation_source_url')||'').trim(),excerpt=String(fd.get('creation_source_excerpt')||'').trim();
  if(!!url!==!!excerpt)throw Error('参考资料的链接和真实摘录需一起填写，也可全部留空');
  const options={...(!batch?{genre:v.genre}:{}),idem_key:nonce,materials:url?[{url,excerpt}]:[],case_authorized:fd.has('creation_case_authorized')};
  const refs=questions.map(q=>({question_id:q.id,question_version:q.current_version}));
  if(batch){
   const dialog=$('#dialog'),close=$('#close'),cancel=$('#cancel');
   dialog.oncancel=e=>e.preventDefault();close.disabled=cancel.disabled=true;
   try{
    $('#submit').textContent='正在创建 '+count+' 项写作任务…';
    const prepared=await post('/creation/batch',{...options,questions:refs});
    const results=[];
    for(const brief of prepared){
     if(v.execution!=='manual')$('#submit').textContent='正在处理 '+(results.length+1)+' / '+count+'…';
     results.push(await executeQuestionCreation(brief,v.execution));
    }
    questions.forEach(q=>selectedQuestions.delete(q.id));
    return ()=>showCreationBatch(results,v.execution);
   }finally{
    dialog.oncancel=null;close.disabled=cancel.disabled=false;updateExecution();
   }
  }
  const prepared=await post('/creation',{...options,...refs[0]});
  if(prepared.reused)return ()=>view('已有写作任务','<p>此问题已有待执行或正在写作的任务，已跳过重复创建。</p>'+acts(btn('查看任务中心','nav','tasks',true),prepared.article_id&&btn('查看文章','article-detail',prepared.article_id)));
  if(v.execution==='manual')return ()=>creationHandoff(prepared);
  $('#submit').textContent=v.execution==='workbuddy'?'正在准备本地模板与任务…':'正在生成初稿…';
  const {result,error}=await executeQuestionCreation(prepared,v.execution);
  if(v.execution==='workbuddy')return ()=>error?view('本地任务派发未完成','<p class="error">'+text(error)+'</p><p>写作任务已保留，可在任务中心重试派发。</p>'+acts(btn('查看任务中心','nav','tasks',true),btn('人工写作 / 回传','article-new',prepared.research_id))):
   view('已交给本地写作助手','<p>预制模板和任务已写入本地队列，等待执行客户端的扫描任务读取。正文回传后会自动出现在内容工作室。</p><p>任务：'+text(result.id)+'</p>'+acts(btn('查看任务中心','nav','tasks',true)));
  if(error)return ()=>view('生成未完成，任务已保留','<p class="error">'+text(error)+'</p>'+creationRecoveryActions(prepared,v.execution));
  return async()=>{await navigate('content/articles');await handlers['article-detail'](result.article_id);};
 },batch?'creation-batch':'');
 const updateExecution=()=>{
  const method=$('#dialog-body [name="execution"]').value||execution;
  $('#submit').textContent=method==='manual'?(batch?'创建 '+count+' 项写作任务':'创建写作任务'):method==='workbuddy'?'交给本地助手写稿':(batch?'生成 '+count+' 篇文章':'开始生成文章');
 };
 $('#dialog-body').onchange=e=>{if(e.target.name==='execution')updateExecution();};updateExecution();
}
async function executeQuestionCreation(brief,execution){
 if(brief.reused)return {brief,result:{id:brief.task_id,article_id:brief.article_id,reused:true}};
 if(execution==='manual')return {brief};
 const path=execution==='workbuddy'?'/tasks/'+brief.task_id+'/workbuddy':'/creation/'+brief.id+'/generate';
 try{return {brief,result:await post(path,{authorized:true})};}
 catch(e){return {brief,error:e.message};}
}
function creationRecoveryActions(brief,execution){
 return acts(btn('导出写作任务包','task-package',brief.task_id),btn('人工写作 / 回传初稿','article-new',brief.research_id),
  execution==='ai'&&btn('重试本次生成','creation-retry',brief.id),
  execution==='workbuddy'&&btn('重试派发','workbuddy-dispatch',brief.task_id));
}
function showCreationBatch(results,execution){
 const failed=results.filter(item=>item.error).length,reused=results.filter(item=>!item.error&&(item.brief.reused||item.result?.duplicate)).length,succeeded=results.length-failed-reused;
 const summary=execution==='manual'?'已准备 '+succeeded+' 项写作任务。':execution==='workbuddy'?'已派发 '+succeeded+' 项写作任务。':'已生成 '+succeeded+' 篇文章。';
 modal('批量创作结果',[['','','display','<p>'+summary+(reused?' '+reused+' 项复用已有任务。':'')+(failed?' '+failed+' 项执行未完成，写作任务已保留。':'')+'</p>'+
  acts(btn('查看任务中心','nav','tasks',true))+'<ol class="creation-batch-list">'+results.map(({brief,result,error})=>
   '<li><strong>'+text(brief.question_snapshot)+'</strong> <small class="muted">'+text(name(brief.brand_id))+'</small>'+
   (error?'<p class="error">'+text(error)+'</p>'+creationRecoveryActions(brief,execution):
    result?.reused?acts(btn('查看任务','task-detail',brief.task_id)):
    result?.article_id?acts(btn('查看文章','article-detail',result.article_id)):
    execution==='manual'?creationRecoveryActions(brief,execution):acts(btn('查看任务','task-detail',brief.task_id)))+'</li>').join('')+'</ol>']],null,'creation-batch');
}
function creationHandoff(b){view('写作任务已准备','<p>已按问题、体裁和公开事实准备写作资料包，并锁定写作模板版本；当前尚未生成文章正文。</p>'+acts(btn('导出写作任务包','task-package',b.task_id),btn('写作 / 回传初稿','article-new',b.research_id,true)));}
Object.assign(handlers,{
 'scene-suggest':suggestSceneWords,'scene-edit':editSceneCandidate,'scene-save':saveSceneCandidate,
 'question-create':createFromQuestion,'question-create-selected':createFromSelectedQuestions,'scene-history':()=>view('历史拓词批次',table(['品牌','阶段 / 场景','候选','操作'],data.intentRuns.map(r=>[text(name(r.brand_id)),text([r.profile.stage,r.profile.scenario].filter(Boolean).join(' / ')),r.count,btn('打开候选','scene-open',r.id)]))),
 'scene-clear':clearScene,'scene-open':loadSceneRun,'creation-retry':id=>modal('重试这篇初稿',[K('authorized','确认按原问题与资料重试本次付费模型调用')],async v=>{if(!v.authorized)throw Error('请确认');const r=await post('/creation/'+id+'/generate',{authorized:true,recover:true});return async()=>{applyPage('content');location.hash='content';await render();await handlers['article-detail'](r.article_id);};})
});

function markdownPreview(body){return '<article class="article-preview" translate="no">'+String(body||'').replace(/^(#{1,3} [^\n]*)$/gm,'\n\n$1\n\n').trim().split(/\n\s*\n/).map(block=>{const safe=text(block);const image=block.match(/^!\[([^\]]*)\]\(\/api\/images\/([a-f0-9-]{36})\)$/);if(image)return '<img loading="lazy" src="/api/images/'+image[2]+'" alt="'+esc(image[1])+'">';if(/^#{1,3} /.test(block)){const n=Math.min(4,block.match(/^#+/)[0].length+1);return '<h'+n+'>'+text(block.replace(/^#+ /,''))+'</h'+n+'>';}return '<p>'+safe.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\n/g,'<br>')+'</p>';}).join('')+'</article>';}
function articleQualityPanel(report,version){
 if(!report||report.article_version!==version)return '<p class="muted" role="status">GEO 质量检查暂不可用，请刷新稿件后查看。</p>';
 const m=report.metrics,percent=v=>v===null?'—':v+'%',issues=report.issues||[];
 const metrics=[['标题字数',m.title_length],['段落作答就绪率（结构估计）',percent(m.paragraph_ready_rate)],['平均句长',m.average_sentence_length],['带单位数字',m.number_count],['FAQ 篇幅',percent(m.faq_share)]];
 return '<details class="article-materials"><summary id="article-quality">'+text(uiText('GEO 质量检查'))+' · '+text(issues.length?issues.length+' '+uiText('项改进建议'):uiText('暂无规则提示'))+'</summary><p class="muted">基于当前稿件的结构与标题检测，结合原问题及来源人工判断内容质量。</p><p>'+metrics.map(([label,value])=>text(uiText(label)+' '+value)).join(' · ')+'</p>'+(issues.length?'<ul>'+issues.map(issue=>'<li>'+text(issue.message)+'</li>').join('')+'</ul>':'')+(report.duplicates.length?'<h4>相似历史标题</h4><ul>'+report.duplicates.map(item=>'<li>'+text(item.title)+' · '+text(item.exact?uiText('完全相同'):item.similarity+'% '+uiText('相似'))+'</li>').join('')+'</ul>':'')+'</details>';
}
async function articleDetail(id){const a=by('articles',id);if(!a)throw Error('文章不存在，请刷新');const [versions,quality,assets]=await Promise.all([api('/articles/'+id+'/versions'),api('/articles/'+id+'/quality').catch(()=>null),articlePublishingAssets(id)]);view(a.title,'<p>'+tag(a.status)+' · v'+a.current_version+' · '+text((data.creationGenres||[]).find(g=>g.id===(a.genre==='guide'?'comparison':a.genre))?.name||'原创 / 渠道稿')+(a.baseline==='none'?' · 暂无采样基线':'')+'</p>'+(isEdit()&&a.status==='approved'?'<div class="article-publish-entry">'+acts(btn('发布文章','publication-new',a.id,true),manualPublishingEnabled()&&btn('手动发布平台','manual-publishing',a.id))+'</div>':'')+markdownPreview(a.body)+publicationAssetsPanel(assets)+articleQualityPanel(quality,a.current_version)+'<h3 id="article-references">引用与资料</h3>'+(a.source_refs.length?table(['来源','真实摘录'],a.source_refs.map(r=>[links(r.url),text(r.excerpt)])):'<p class="muted">暂无公开来源链接；下方已引用的PPT知识库也会随稿送交人工核验。</p>')+((a.knowledge_refs||[]).length?'<h3>本稿使用的PPT知识库</h3>'+table(['文件','快照','操作'],a.knowledge_refs.map(k=>[text(k.file),text(k.hash.slice(0,12)),btn('查看本稿使用的原文','article-knowledge-view',a.id+'@'+k.knowledge_id)])):'')+'<details class="article-materials"><summary>资料与来源</summary>'+researchDetails(by('research',a.research_id))+'</details>'+'<h3 id="article-versions">版本记录</h3>'+table(['版本','标题','状态','保存时间'],versions.map(v=>['v'+v.version,text(v.title),tag(v.status),text(dt(v.created_at))]))+acts(isEdit()&&btn('智能配图','article-illustrate',a.id),isEdit()&&btn('编辑稿件','article-edit',a.id,true),isEdit()&&btn('优化正文','editorial-article',a.id),isEdit()&&btn('优化标题','editorial-title',a.id),isEdit()&&['draft','needs_changes'].includes(a.status)&&btn('提交审核','article-submit',a.id),isReview()&&a.status==='review'&&btn('审核','article-review',a.id),isEdit()&&a.status==='approved'&&btn('安排发布','publication-new',a.id),btn('下载 Markdown','article-markdown',a.id),a.question_id&&btn('查看原问题','question-detail',a.question_id)));}
Object.assign(handlers,{'article-markdown':async id=>{const a=by('articles',id);const body=/^\s*# +[^\n]+/.test(a.body)?a.body.replace(/^\s*# +[^\n]+/,'# '+a.title):'# '+a.title+'\n\n'+a.body;download(a.title+'.md',await portableMarkdown(body),'text/markdown;charset=utf-8');}});


// Six daily work areas; configuration and evidence live next to the work they support.
function writingTemplatePanel(){
 const result=data.writingTemplates;
 if(!result)return box('写作模板','<p role="alert">无法加载写作模板。'+text(data.templateError)+'</p>',btn('重新加载','template-retry'));
 const t=result.active,admin=user.role==='admin';
 const rows=t.genres.map(g=>{
  const sources=(g.knowledge_ids||[]).map(id=>knowledgeNames[id]||id);
  return '<li><div><strong>'+text(g.name)+'</strong><p>'+text(g.description)+'</p><small>知识库 · '+text(sources.join('、')||'未绑定')+'</small></div>'+
   rowActions(g.name,btn('查看提示词','writing-genre-view',g.id),btn('研究与质量标准','writing-method',g.id),admin&&btn('编辑并试写','writing-genre-edit',g.id))+'</li>';
 }).join('');
 return '<details open class="panel template-panel"><summary>写作模板 <span>'+t.genres.length+' 种文章类型</span></summary>'+
  '<div class="template-current"><div>当前使用 <strong>'+text(t.name)+'</strong> <span>v'+text(t.version)+'</span><p>更改模板仅影响新任务，已有任务保留原版本。</p></div>'+
  btn(admin?'管理模板与版本':'资料库与版本历史','writing-templates')+'</div><ul>'+rows+'</ul></details>';
}
handlers['template-retry']=()=>render();
function brandLibraryPanel(){
 const rows=data.brands.filter(b=>(!brand||b.id===brand)&&(b.library||user.role==='admin'));
 if(!rows.length)return '';
 return box('品牌知识库','<p class="muted">AI 生成问题和文章时会参考这些资料。公开事实仍需核验。</p><div class="brand-library">'+
 table(['品牌','资料名称','来源','状态','操作'],rows.map(b=>{
  const doc=b.library,remote=doc?.checked,admin=user.role==='admin';
  return [text(b.name),text(doc?.title),doc?text(uiText(remote?'飞书':'本地文件')):'—',
   !doc?text(uiText('暂无资料')):remote?tag(doc.failed?'同步失败，使用上次版本':'已同步')+'<br><small>'+text(new Date(remote).toLocaleString())+'</small>':tag('已加载'),
   rowActions(b.name,doc&&btn('查看资料','library-view',b.id),admin&&(remote?btn('立即同步','library-sync',b.id):btn('连接飞书','library-connect',b.id)),admin&&remote&&btn('断开连接','library-disconnect',b.id))];
 }))+'</div>');
}
const libraryPath=id=>'/brands/'+encodeURIComponent(id)+'/library';
handlers['library-view']=async id=>{
 const doc=await api(libraryPath(id));
 view(doc.title,'<pre tabindex="0">'+text(doc.content)+'</pre>');
};
handlers['library-connect']=id=>{
 modal('连接飞书',[
  ['','','display','<strong>'+text(name(id))+'</strong><p>'+text(uiText('请给飞书自建应用授予文档阅读权限。连接后使用飞书正文，每 15 分钟检查更新，原文件保留。'))+'</p>'],
  F('link','飞书文档链接','url','',[],'支持新版文档和知识库中的新版文档。'),
  F('app_id','App ID'),F('secret','App Secret','password','',[],'凭据保存在本机数据库，仅用于读取飞书文档。')
 ],v=>post(libraryPath(id),{...v,action:'connect'}),'compact');
 $('#submit').textContent=uiText('连接并同步');
};
handlers['library-sync']=async id=>{
 try{await post(libraryPath(id),{action:'sync'});toast(uiText('已同步'));}
 finally{await render();}
};
handlers['library-disconnect']=id=>{modal('断开连接',[
 ['','','display','<strong>'+text(name(id))+'</strong><p>'+text(uiText('将删除飞书凭据与同步缓存。如有本地资料，将恢复使用本地文件。历史任务不变。'))+'</p>']
],()=>post(libraryPath(id),{action:'disconnect'}),'compact');
 $('#submit').textContent=uiText('断开连接');
};
function brandSettings(){return box('品牌资料',table(['品牌','官网','介绍','别名 / 竞品','操作'],data.brands.filter(b=>!brand||b.id===brand).map(b=>[text(b.name),links(b.website),text(short(b.description)),text(b.aliases.join('、')+' / '+b.competitors.join('、')),isEdit()?rowActions(b.name,btn('编辑','brand-edit',b.id),btn('图片素材库','image-library',b.id),btn('整理资料','editorial-knowledge',b.id),btn('问答与禁用表达','brand-editorial',b.id),btn('删除品牌','brand-delete',b.id)):btn('问答与禁用表达','brand-editorial',b.id)])),isEdit()?btn('新增品牌','brand-edit','',true):'')+
 brandLibraryPanel()+writingTemplatePanel()+
 box('事实与证据',table(['品牌','事实 / 版本','证据','状态 / 公开','操作'],filter('facts').map(f=>[text(name(f.brand_id)),text(f.statement)+'<br><small>v'+f.current_version+'</small>',links(f.source_url)+'<br>'+text(short(f.excerpt)),tag(f.verification)+' '+(f.public_allowed?'允许公开':'不可公开'),rowActions(f.statement,btn('历史','fact-history',f.id),isEdit()&&btn('修改版本','fact-edit',f.id),isReview()&&btn('核验','fact-review',f.id))])),isEdit()?btn('新增事实','fact-edit'):'');}
function channelSettings(){
 const channels=publishingChannelCatalog();
 const hint=isEdit()&&channels.some(c=>!c.configured)?'<p class="muted">'+text('编辑并保存预置渠道后，即可为该渠道添加账号。')+'</p>':'';
 return box('发布渠道',hint+table(['渠道','类型','状态','操作'],channels.map(c=>[
  text(c.title),text(c.type),publishingTag(c.state),rowActions(c.title,
   c.editor&&'<a class="publishing-link" href="'+esc(safeHttpUrl(c.editor))+'" target="_blank" rel="noopener noreferrer">打开后台 '+manualPublishExternalIcon+'</a>',
   isEdit()&&btn('编辑',c.configured?'channel-edit':'publishing-channel-edit',c.id))
 ]),false,{empty:monitorEmpty('暂无发布渠道','在渠道与账号中添加可用渠道。'),...(uiLanguage==='zh-CN'?{search:'搜索渠道名称',searchValues:channels.map(c=>[c.editor,c.domain,c.preset&&publishingPlatformSearchText(c.preset)].join(' '))}:{})}),isEdit()?btn('新增渠道','channel-edit','',true):'');
}
function resourceSettings(){return channelSettings()+box('账号资源',table(['账号','渠道','设备','状态','操作'],data.accounts.map(a=>[text(a.alias),text(by('channels',a.channel_id)?.name),text(by('devices',a.device_id)?.name??'人工'),tag(a.status),isEdit()?btn('编辑','account-edit',a.id):''])),isEdit()?btn('新增账号','account-edit'):'')+box('执行环境',table(['电脑 / 浏览器环境','负责人','操作'],data.devices.map(d=>[text(d.name),text(d.owner_note),isEdit()?btn('编辑','device-edit',d.id):''])),isEdit()?btn('新增设备','device-edit'):'');}
