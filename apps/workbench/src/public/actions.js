const handlers={
 'website-detail':id=>websiteDetail(id),
 'website-retest':async id=>websiteForm(await api(websitePath+'/'+encodeURIComponent(id))),
 'reload-page':async()=>{await render(); $('#root').focus?.();},
 'model-new':()=>modelForm(),
 'yuanbao-search-settings':()=>yuanbaoSearchForm(),
 'model-edit':id=>modelForm(id),
 'model-default':id=>stateAction('/model-settings',{action:'default',id})(),
 'model-delete':id=>{
  const config=data.modelSettings.configs.find(c=>c.id===id);
  modal('删除模型配置',[['','','display','<p class="model-confirm">确定删除「'+text(config.name)+'」（'+text(config.model)+'）？重新添加时需要再次填写 API Key。</p>']],()=>post('/model-settings',{action:'delete',id}),'compact');
  $('#submit').textContent='确认删除';
 },
 nav:id=>navigate(id),
 'setup-next':async page=>{
  const id=$('[data-setup-brand]').dataset.setupBrand;
  if(id!==brand)changeBrand(id);
  await navigate(page);
  if(page==='brand'&&route==='brand'&&isEdit())handlers['brand-edit'](id);
 },
 'page-tab':id=>navigate(route+'/'+id),
 'import-default':async()=>{const p=await post('/legacy/default',{dry_run:true});modal('导入交接备份',[['','','display','<p>准备导入 '+p.brands+' 个品牌、'+p.questions+' 个历史候选问题。现有记录不会被覆盖。</p>'],K('confirm','确认执行非破坏性导入')],async f=>{if(!f.confirm)throw Error('请确认');await post('/legacy/default',{});})},
 'brand-edit':id=>{const b=by('brands',id)||{};saveForm(id?'编辑品牌':'新增品牌',[F('name','品牌名称','text',b.name),S('parent_id','上级公司',[['','无'],...brandOpts().filter(x=>x[0]!==id)],b.parent_id||''),F('website','官方网址','url',b.website),T('description','已确认介绍',b.description),L('aliases','别名（一行一个）',b.aliases),L('competitors','竞品（一行一个）',b.competitors)],'/brands',id?{id}:{})},
 'brand-delete':id=>{
  modal('删除品牌',[F('','','display','<strong translate="no">'+text(name(id))+'</strong><p>'+text(uiText('删除后无法恢复，品牌资料、问答设置和飞书连接将一并删除。已有业务记录的品牌无法删除。'))+'</p>')],async()=>{
   await api('/brands/'+encodeURIComponent(id),'DELETE');
   if(brand===id){brand='';questionQuery.page=1;answerQuery.page=1;intentPage=1;selectedQuestions.clear();sceneState=null;sceneRun=null;}
   return ()=>($('#root [data-act="brand-edit"]')||$('#brand'))?.focus();
  },'compact');
  $('#submit').textContent=uiText('确认删除');
  $('#cancel').focus();
 },
 'fact-edit':id=>{const f=by('facts',id)||{};saveForm(id?'创建事实新版本':'新增待核实事实',[brandField(f.brand_id),T('statement','事实正文',f.statement),F('source_url','公开来源','url',f.source_url),T('excerpt','证据摘录',f.excerpt),S('source_type','证据类型',[['unknown','未知'],['official','官方自述'],['independent','独立来源'],['internal','内部材料']],f.source_type||'unknown')],'/facts',id?{id}:{})},
 'fact-history':async id=>{const versions=await api('/facts/'+id+'/versions');view('事实版本历史',table(['版本','事实','来源','核验 / 公开'],versions.map(v=>['v'+v.version,text(v.statement),links(v.source_url),tag(v.verification)+' '+(v.public_allowed?'允许公开':'不可公开')])));},
 'fact-review':id=>{const f=by('facts',id);saveForm('核验事实 v'+f.current_version,[['','','display','<p>'+text(f.statement)+'</p><p>'+links(f.source_url)+'<br>'+text(f.excerpt)+'</p>'],S('verification','核验状态',choices('pending','verified','rejected','expired'),f.verification),K('public_allowed','确认事实允许公开',Boolean(f.public_allowed))],'/facts/'+id+'/review',{version:f.current_version})},
 'question-edit':id=>{const q=by('questions',id)||{};saveForm(id?'创建问题新版本':'新增客户问题',[brandField(q.brand_id),T('text','实际问法',q.text),S('kind','监测问题类型（仅自然问题计入自然推荐率）',id?Object.entries(questionKinds):[['','自动识别品牌或自然问题'],...Object.entries(questionKinds)],q.monitoring_kind||q.kind||''),S('genre','分组',questionGenres(),q.genre),S('status','状态',choices('active','disabled'),questionState(q)),F('theme','主题','text',q.theme),F('audience','客群 / 岗位','text',q.audience),F('stage','采购阶段','text',q.stage),F('customer_level','客户层级','text',q.customer_level||''),F('scenario','机构 / 使用场景','text',q.scenario||''),F('locale','语种','text',q.locale||'unknown'),F('region','地区 / 市场','text',q.region||'unknown'),S('priority','优先级',choices('high','medium','low'),q.priority||'medium'),F('origin','来源说明','text',q.origin)],'/questions',id?{id,expected_version:q.current_version}:{},v=>({...v,kind:v.kind||undefined}))},
 'question-history':id=>showQuestion(id),
 'question-toggle':id=>stateAction('/questions/'+id+'/status',{status:by('questions',id).status==='active'?'disabled':'active'})(),
 'intent-ai':()=>suggestSceneWords(),
 'intent-template':()=>ruleForm(),
 'intent-detail':id=>intentRunDetail(id),
 'intent-groups':id=>ruleForm(id),
 'intent-candidate-edit':id=>editIntentCandidate(id),
 'intent-import':()=>saveSceneCandidate(),
 'question-expand':()=>ruleForm(),
 'batch-new':()=>saveForm('新建采样批次',[brandField(),F('title','批次名称'),M('questions','已启用问题（仅选择同品牌）',data.questions.filter(q=>q.status==='active').map(q=>[q.id,name(q.brand_id)+' · '+q.text])),L('platforms','平台名（一行一个）',[uiLanguage.startsWith('zh')?'豆包':'ChatGPT']),S('source_type','采集来源',choices('client','api','import'),'client'),F('network_mode','联网模式','text','unknown'),F('locale','语言 / 地区','text',uiLanguage),F('model','实际模型（未知填 unknown）','text','unknown'),F('session_mode','新会话/其他','text','unknown'),F('rounds','重复轮次','number',1),F('due_at','计划时间（可空）','datetime-local'),S('mode','执行方式',[['manual','人工'],['ai_assisted','AI 代操作']],'manual')],'/batches',{},f=>({...f,due_at:formatDate(f.due_at),sources:f.platforms.map(platform=>({platform,source_type:f.source_type,network_mode:f.network_mode,locale:f.locale,model:f.model,session_mode:f.session_mode}))})),
 'schedule-new':()=>saveForm('周期采样计划',[brandField(),F('title','计划名称'),M('questions','已启用问题（同一品牌）',data.questions.filter(q=>q.status==='active').map(q=>[q.id,name(q.brand_id)+' · '+q.text])),L('platforms','平台名（一行一个）',[uiLanguage.startsWith('zh')?'豆包':'ChatGPT']),S('source_type','采集来源',choices('client','api','import'),'client'),F('network_mode','联网模式','text','unknown'),F('rounds','轮次','number',1),F('interval_days','每隔天数','number',7),F('next_at','首次计划时间（可空则现在）','datetime-local')],'/schedules',{},f=>({...f,next_at:formatDate(f.next_at),sources:f.platforms.map(platform=>({platform,source_type:f.source_type,network_mode:f.network_mode,locale:uiLanguage,model:'unknown',session_mode:'unknown'}))})),
 'schedule-toggle':id=>stateAction('/schedules/'+id+'/state',{state:by('schedules',id).state==='active'?'paused':'active'})(),
 'batch-tasks':id=>view('批次任务',taskTable(data.tasks.filter(t=>t.business_ref===id))),
 'task-new':()=>saveForm('新建人工任务',[F('title','任务名称'),T('note','任务要求'),F('due_at','计划时间（可空）','datetime-local'),S('mode','执行方式',[['manual','人工'],['ai_assisted','AI 代操作']],'manual')],'/tasks',{kind:'manual'},f=>({...f,input:{note:f.note},due_at:formatDate(f.due_at)})),
 'task-attention':()=>filterTaskQueue('status',taskQueueQuery.status==='attention'?'':'attention'),
 'task-page':id=>changeTaskPage(Number(id)),
 'task-clear':()=>{selectedQueueTasks.clear();document.querySelectorAll('.task-queue [data-task-select]:checked').forEach(input=>{input.checked=false;});updateTaskSelection();$('[data-task-pick-page]')?.focus();},
 'task-delete':deleteTaskSelection,
 'task-detail':async id=>{const t=by('tasks',id),attempts=await api('/tasks/'+id+'/attempts');view(taskDisplayTitle(t),'<p>'+tag(t.kind)+' '+tag(t.state)+' '+tag(t.mode)+'</p><p>计划时间：'+text(dt(t.due_at))+'</p><p>'+text(t.input.question||t.input.note||'')+'</p>'+table(['处理时间','状态','结果'],attempts.map(a=>[text(dt(a.created_at)),tag(a.status),text((()=>{const out=JSON.parse(a.output_json||'{}');return out.note||out.reason||(out.result_id?'结果已保存':'已记录');})())]))+jsonView({task:t,attempts}))},
 'task-package':async id=>{const pkg=await api('/tasks/'+id+'/package');download('GEO-task-'+id+'.json',pkg);toast('已生成任务包，请在授权环境执行')},
 'task-claim':id=>stateAction('/tasks/'+id+'/action',{action:'claim'})(),
 'task-retry':id=>stateAction('/tasks/'+id+'/action',{action:'retry'})(),
 'task-cancel':async id=>{await post('/tasks/'+id+'/action',{action:'cancel'});await render();toast('已取消任务');if(route==='tasks')$('#task-search')?.focus();},
 'task-wait':id=>saveForm('记录异常并等待人工',[T('reason','异常原因及下一步')],'/tasks/'+id+'/action',{action:'wait'},f=>({output:{reason:f.reason}})),
 'manual-receipt':id=>saveForm('人工任务结果',[T('note','执行结果及证据')],'/tasks/'+id+'/action',{action:'submit'},f=>({output:{note:f.note}})),
 'manual-review':id=>saveForm('审核人工任务',[K('approve','确认结果完整、证据真实')],'/tasks/'+id+'/review'),
 'sample-receipt':id=>{const t=by('tasks',id);saveForm('回传真实采样',[['','','display','<div class="note"><strong>'+text(t.input.question)+'</strong><br>'+text(platformDisplayName(t.input.platform))+' / '+text(t.input.source_type)+' / #'+t.input.round+'</div>'],T('answer_text','完整回答原文'),F('observed_at','实际观察时间（可空则当前）','datetime-local'),F('model','实际模型', 'text',monitorModelLabel(t.input.model)),S('search_requested','请求联网',[['unknown','未知'],['yes','是'],['no','否']],'unknown'),S('search_observed','观察到搜索',[['unknown','未知'],['yes','是'],['no','否']],'unknown'),F('evidence_url','回答链接/截图链接','url'),T('evidence_note','证据及实际会话说明'),L('urls','引用链接（一行一个）'),J('structured','可选结构化引用（url/title/excerpt/kind）',[])],'/tasks/'+id+'/sample',{},f=>({...f,observed_at:formatDate(f.observed_at),citations:[...f.urls.map(url=>({url})),...f.structured]}))},
 'trend-metric':id=>{
  trendMetric=Number(id);
  updateDailyTrend();
  document.querySelectorAll('[data-act="trend-metric"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)));
 },
 'trend-platform':id=>{
  const reset=$('[data-trend-platform-reset]');
  const resetting=reset.contains(document.activeElement);
  trendPlatform=trendPlatform===id?'':id;
  $('#overview-trend-platform').innerHTML=trendPlatformLabel();
  reset.hidden=!trendPlatform;
  document.querySelectorAll('.platform-name [data-act="trend-platform"]').forEach(button=>{
   button.setAttribute('aria-pressed',String(button.dataset.id===trendPlatform));
  });
  updateDailyTrend();
  if(resetting)$('#daily-trend').focus({preventScroll:true});
  if(id&&window.matchMedia('(max-width: 900px)').matches&&!document.activeElement?.matches(':focus-visible')){
   $('.trend-platform-scope').scrollIntoView({block:'start'});
  }
 },
 'answer-detail':async (id,origin)=>{
  const a=await loadAnswer(id);
  if(origin&&(!origin.isConnected||!$('#dialog').open))return;
  const pending=a.task_state==='review_required';
  const mode=value=>({unknown:'未记录',new:'新会话',web_enabled:'已联网',web_disabled:'未联网',manual:'手动',ai_assisted:'自动或辅助'}[value]||value||'未记录');
  const answerModeLabel=({default:'平台默认',fast:'快速模式',thinking:'专家思考模式'})[a.answer_mode||'default']||a.answer_mode||'平台默认';
  const search=value=>({yes:'是',no:'否'}[value]||'未记录');
  const meta=[
   ['采集来源',monitorSource(a.source_type)],['回答模式',answerModeLabel],['采集方式',mode(a.execution_mode)],['会话',mode(a.session_mode)],
   ['联网模式',mode(a.network_mode)],['请求联网',search(a.search_requested)],['观察到联网',search(a.search_observed)],['模型',mode(monitorModelLabel(a.model))]
  ];
  view('回答原文与引用','<p class="creation-question" translate="no">'+text(a.question)+'</p><p class="muted">'+
   text([name(a.brand_id),platformDisplayName(a.platform),dt(a.observed_at),'问题版本 '+a.question_version].join(' · '))+'</p>'+
   '<div class="monitor-run-summary">'+monitorAnswerStatus(a)+(a.rank_applicable&&a.rank?' · 第 '+text(a.rank)+' 名':'')+
   (a.judgment_evidence?'<p>'+text(a.judgment_evidence)+'</p>':'')+'</div>'+
   '<h3>AI 回答</h3><div class="monitor-quote" translate="no">'+text(a.answer_text)+'</div>'+
   (a.citations.length?'<h3>引用链接</h3>'+table(['链接'],a.citations.map(c=>[links(c.original_url)])):'')+
   (safeHttpUrl(a.evidence_url)?'<p><a target="_blank" rel="noopener noreferrer" href="'+esc(safeHttpUrl(a.evidence_url))+'">'+text(a.platform==='Google AI Overview'?'打开 Google 搜索结果':'打开原会话或证据')+'</a></p>':'')+
   (a.capture_protocol==='doubao_manual_v1'?'<p><a href="/evidence?task_id='+esc(a.task_id)+'" target="_blank" rel="noopener noreferrer">查看本次人工采集的附件</a></p>':'')+
   '<details class="monitor-disclosure"><summary>采集详情</summary>'+meta.map(([k,v])=>'<p>'+text(k)+' · '+text(v)+'</p>').join('')+
   (a.evidence_note?'<p>'+text(a.evidence_note)+'</p>':'')+'</details>'+
   acts(isEdit()&&a.task_state==='succeeded'&&btn('据此创作','opportunity-new',a.id,true),isReview()&&pending&&btn('复核回答','answer-eval',a.id,true)));
  if(origin)$('#cancel').textContent=uiText('返回批次');
 },
 'answer-eval':async id=>{
  const a=await loadAnswer(id);
  saveForm('复核回答',[F('','','display','<p class="monitor-form-note">根据原回答判断品牌表现。只有回答明确列出推荐顺序时，才填写品牌排第几。</p><div class="monitor-quote" translate="no">'+text(a.answer_text)+'</div>'),
   S('classification','AI 怎么评价这个品牌？',choices('none','neutral','positive','negative','unknown'),a.classification||'unknown'),
   K('rank_applicable','回答有明确的推荐顺序',Boolean(a.rank_applicable)),F('rank','品牌排第几','text',a.rank??''),
   T('evidence','判断依据（可摘录原文）',a.judgment_evidence),J('competitors','竞品判断',a.competitors)
  ],'/answers/'+id+'/evaluate',{accuracy:a.accuracy??'unknown'});
  $('#submit').textContent='保存判断';
 },
 'opportunity-new':id=>topicFromAnswer(id),
 'research-task':async id=>{const t=await post('/opportunities/'+id+'/task',{mode:'ai_assisted'});const pkg=await api('/tasks/'+t.id+'/package');download('GEO-research-'+t.id+'.json',pkg);toast('研究任务包已生成');render()},
 'draft-task':async id=>{const t=await post('/research/'+id+'/task',{mode:'ai_assisted'});const pkg=await api('/tasks/'+t.id+'/package');download('GEO-draft-'+t.id+'.json',pkg);toast('写作任务包已生成');render()},
 'research-new':id=>{const o=by('opportunities',id);saveForm('创建研究包',[['','','display','<div class="note">'+text(o.title)+'<br>'+text(o.gap)+'</div>'],T('summary','研究结论 / 客户意图'),T('outline','文章大纲'),J('materials','研究来源（至少一个 URL 及实际摘录）',[{url:'',excerpt:'',title:''}]),T('missing','未解决的资料缺口')],'/research',{opportunity_id:id})},
 'research-detail':id=>{const r=by('research',id);view('资料与来源',researchDetails(r));},
 'research-edit':id=>editResearch(id),
 'topic-start':id=>startTopic(id),
 'topic-state':id=>topicState(id),
 'article-new':id=>articleForm(null,id),
 'article-edit':id=>articleForm(by('articles',id),by('articles',id).research_id),
 'article-adapt':id=>{const a=by('articles',id);articleForm({...a,id:null,parent_id:a.id},a.research_id)},
 'article-detail':id=>articleDetail(id),
 'article-submit':id=>stateAction('/articles/'+id+'/submit',{})(),
 'article-review':id=>{const a=by('articles',id);saveForm('审核稿件 v'+a.current_version,[['','','display',markdownPreview(a.body)],K('approve','批准本稿件版本及渠道'),M('channel_ids','批准的发布渠道',opt(data.channels)),K('check_facts','产品事实和公开许可已核对'),K('check_sources','来源可回溯'),K('check_privacy','无敏感或未授权资料'),K('check_channel','渠道及 AI 标识符合要求'),K('check_original','原创、相关、无占位及不实承诺'),T('note','审核意见')],'/articles/'+id+'/review',{version:a.current_version})},
 'channel-edit':id=>{const c=by('channels',id)||{};saveForm('渠道资源',[F('name','平台名称','text',c.name),S('type','类型',[['website','官网'],['community','问答社区'],['media','资讯媒体'],['social','社媒'],['industry','垂直媒体'],['other','其他']],c.type||'other'),F('editor_url','编辑后台网址','url',c.editor_url),T('rules','准入及政策核验说明',c.rules),S('status','人工核验状态',choices('candidate','unverified','available','paused'),c.status||'candidate')],'/channels',id?{id}:{})},
 'device-edit':id=>{const d=by('devices',id)||{};saveForm('执行环境',[F('name','电脑 / 浏览器环境说明','text',d.name),F('owner_note','负责人','text',d.owner_note)],'/devices',{...(id?{id}:{}),type:d.type||'manual',capabilities:d.capabilities||'',status:d.status||'unverified'})},
 'account-edit':id=>{const a=by('accounts',id)||{};saveForm('媒体账号台账',[S('channel_id','渠道',opt(data.channels),a.channel_id),F('alias','账号内部代号（不是密码）','text',a.alias),F('owner_note','负责人','text',a.owner_note),S('device_id','执行设备',[['','人工'],...opt(data.devices)],a.device_id||''),S('status','人工交接',[['unverified','待确认'],['available','已确认可用'],['paused','暂不使用']],a.status==='needs_login'?'unverified':a.status||'unverified')],'/accounts',id?{id}:{})},
 'publication-receipt':id=>saveForm('登记真实外部回执',[S('state','发布结果',choices('platform_review','outcome_unknown','submitted','failed'),'platform_review'),F('public_url','实际公开链接（若有）','url'),T('receipt','平台回执/错误及实际执行证据')],'/publications/'+id+'/receipt'),
 'publication-verify':id=>saveForm('核验公开发布',[['','','display','<p>'+links(by('publications',id).public_url)+'</p>'],K('public_accessible','我已人工打开公开页面并确认对应稿件'),T('note','核验依据和时间')],'/publications/'+id+'/verify'),
 'publication-check':id=>saveForm('独立可见性检查',[S('kind','检查项',[['access','公开访问'],['consistency','正文一致'],['search_visible','搜索可见'],['retrieval','检索证据'],['citation','AI 引用']],'access'),S('state','观察结果',choices('observed','not_observed','unknown'),'unknown'),F('method','检查方式'),F('evidence_url','证据 URL','url'),T('note','记录实际观察及限制'),F('checked_at','检查时间（可空）','datetime-local')],'/publications/'+id+'/checks',{},f=>({...f,checked_at:formatDate(f.checked_at)})),
 'publication-checks':async id=>{const checks=await api('/publications/'+id+'/checks');view('可见性检查历史',table(['检查项','结果','方式 / 证据','时间'],checks.map(c=>[text(c.kind),tag(c.state),text(c.method)+'<p>'+text(c.note)+'</p>'+links(c.evidence_url),text(dt(c.checked_at))])));},
 'retest-new':id=>saveForm('同条件复测排期',[S('baseline_batch_id','基线批次',data.batches.filter(b=>b.kind==='baseline').map(b=>[b.id,monitorBatchTitle(b.title)])),F('days','发布后天数，以逗号分隔','text','7,14,28')],'/campaigns',{publication_id:id},f=>({...f,days:f.days.split(',').map(x=>Number(x.trim()))})),
 'inquiry-new':()=>saveForm('人工登记询盘',[brandField(),S('publication_id','关联发布（可选）',[['','未知'],...opt(data.publications,'id','title')]),F('source','来源（未知填 unknown）','text','unknown'),T('need_text','业务需求（不记录敏感联系方式）'),T('evidence','来源及有效性核验说明'),S('validity','有效性',choices('unknown','valid','invalid'),'unknown'),F('followup','跟进状态','text','待跟进'),F('owner_note','负责人'),F('observed_at','日期时间（可空）','datetime-local')],'/inquiries',{},f=>({...f,observed_at:formatDate(f.observed_at)})),
 'report-preset':async mode=>{
  if(mode==='custom')return handlers['report-period']();
  if(!['7','30','all'].includes(mode))return;
  setReportPreset(mode);
  await render();
  document.querySelector('[data-act="report-preset"][data-id="'+mode+'"]')?.focus({preventScroll:true});
 },
 'report-period':()=>{
  modal('自定义时间范围',[F('','','display','<p class="monitor-form-note">按台北时间选择采样日期，包含开始日和结束日。</p>'),F('start','开始日期','date',reportStart?dayKey(reportStart):''),F('end','结束日期','date',reportEnd?dayKey(reportEnd):'')],async f=>{
   setCustomReportDates(f.start,f.end);
   return ()=>document.querySelector('[data-act="report-preset"][data-id="'+reportPeriodMode+'"]')?.focus({preventScroll:true});
  },'compact');
  const start=$('#dialog-body [name="start"]'),end=$('#dialog-body [name="end"]');
  const syncRange=()=>end.setCustomValidity(start.value&&end.value&&start.value>end.value
   ?uiText('结束时间要晚于或等于开始时间。'):'');
  start.oninput=()=>{resetFieldError();syncRange();};
  end.oninput=syncRange;
  $('#submit').textContent='应用时间范围';
 },
 'report-json':()=>download('GEO-report.json',data.report),
 'report-csv':()=>{const keys=['question','question_version','platform','source_type','valid','all_recommend_n','all_recommend_rate','natural_n','mention_rate','recommend_rate','rank_n','first_rate','own_citation_rate'];const quote=x=>{let v=String(x??'');if(/^[=+@\-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};download('GEO-metrics.csv','\uFEFF'+[keys.join(','),...data.report.metrics.map(r=>keys.map(k=>quote(r[k])).join(','))].join('\n'),'text/csv;charset=utf-8')},
 'user-toggle':id=>{const u=by('users',id);return stateAction('/users/'+id+'/active',{active:!u.active})()},
 'user-new':()=>saveForm('新增内部成员',[F('username','用户名'),F('password','初始密码（至少12字符）','password'),S('role','角色',choices('operator','reviewer','admin'),'operator')],'/users')
};
function articleForm(a,researchId){const r=by('research',researchId),o=by('opportunities',r.opportunity_id)||{title:r.title||r.question,brand_id:r.brand_id},br=by('brands',o.brand_id);const facts=data.facts.filter(f=>[br.id,br.parent_id].includes(f.brand_id)&&f.verification==='verified'&&f.public_allowed);saveForm(a?.id?'编辑新稿件版本':a?.parent_id?'创建渠道改写':'创建原创文章',[F('title','标题','text',a?.title||o.title),T('body','正文',a?.body),M('selected_facts','已核实事实（多选）',facts.map(f=>[f.id+':'+f.current_version,f.statement+' v'+f.current_version]),(a?.fact_refs||[]).map(f=>f.id+':'+f.version)),T('channel_note','渠道要求 / AI 标识 / 素材说明（选填）',a?.channel_note),F('source_url','补充来源链接（选填）','url'),T('source_excerpt','补充来源真实摘录（有链接时填写）')],'/articles',{research_id:researchId,...(a?.id?{id:a.id,expected_version:a.current_version}:{}),...(a?.parent_id?{parent_id:a.parent_id}:{})},f=>({...f,source_refs:[...new Map([...(r.materials||[]),...(a?.source_refs||[]),...(f.source_url?[{url:f.source_url,excerpt:f.source_excerpt}]:[])].map(x=>[x.url+'\n'+x.excerpt,x])).values()],fact_refs:f.selected_facts.map(v=>{const [id,n]=v.split(':');return{id,version:Number(n)}})}))}
document.addEventListener('click',async e=>{moveTrendPointer(e);const b=e.target?.closest?.('[data-act],[data-page]');if(!b)return;const action=b.dataset.act||'nav',id=b.dataset.page||b.dataset.id||'';try{if(action!=='web-answer'&&$('#dialog').open&&b.closest('#dialog')&&!b.hasAttribute('data-keep-dialog'))$('#dialog').close();await handlers[action]?.(id);}catch(e){toast(e.message)}});
document.addEventListener('pointermove',moveTrendPointer);
document.addEventListener('keydown',moveTrendKey);
$('#dialog')?.addEventListener?.('close',()=>{if(!$('#dialog').open)webDetailId='';});
function changeBrand(id){brand=id;questionQuery.page=1;answerQuery.page=1;intentPage=1;selectedQuestions.clear();sceneState=null;sceneRun=null;}
$('#brand').addEventListener('change',()=>{changeBrand($('#brand').value);render()});

$('#logout').onclick=async()=>{try{await post('/logout',{})}finally{location.reload()}};
function enter(info){user=info.user;$('#setup').hidden=true;$('#login').hidden=true;$('#workspace').hidden=false;$('#identity').textContent=user.username;$('#role').textContent=labels[user.role];$('#mode').hidden=info.environment!=='TEST';$('#mode').textContent='隔离测试';applyPage(location.hash.slice(1)||'overview');
 const search=location.hash==='#global-search';
 render().then(()=>{if(search&&location.hash==='#global-search'){
  history.replaceState(null,'','#overview');
  handlers['global-search']();
 }});
}
$('#login-form').addEventListener('submit',async e=>{e.preventDefault();try{const fd=new FormData(e.target);enter(await post('/login',Object.fromEntries(fd)));e.target.reset()}catch(e){$('#login-error').textContent=e.message}});
let setupToken=new URLSearchParams(location.hash.slice(1)).get('setup');
if(setupToken)history.replaceState(null,'',location.pathname+location.search);
$('#setup-form').addEventListener('submit',async e=>{
 e.preventDefault();$('#setup-submit').disabled=true;$('#setup-error').textContent='';
 try{
  const fd=new FormData(e.target),body={username:fd.get('username'),password:fd.get('password'),confirm_password:fd.get('confirm_password'),seed_history:fd.has('seed_history')};
  if(body.password!==body.confirm_password)throw Error('两次密码不一致');
  const response=await fetch('/api/local/setup',{method:'POST',headers:{'Content-Type':'application/json','X-GEO-Setup-Token':setupToken||''},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw Error(result.error||'初始化失败');
  setupToken=null;e.target.reset();$('#setup').hidden=true;$('#login').hidden=false;
  $('#login-form').elements.username.value=result.user.username;
  $('#login-error').textContent='管理员已建立，请输入刚设置的密码登录。';
 }catch(error){$('#setup-error').textContent=error.message;}finally{$('#setup-submit').disabled=false;}
});
(async()=>{
 try{
  const status=await api('/local/setup');
  if(status.required){
   $('#setup').hidden=false;
   if(!setupToken){$('#setup-submit').disabled=true;$('#setup-error').textContent='请关闭工作台终端窗口，再双击启动入口；使用自动打开的初始化页面。';}
   return;
  }
 }catch{} // In-process upstream API fixtures have no preview bootstrap wrapper.
 api('/me').then(enter).catch(()=>{$('#login').hidden=false});
})();
