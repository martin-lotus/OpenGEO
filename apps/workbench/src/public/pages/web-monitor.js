let webDetailId='',webPollBusy=false,webRetryBusy=false;
const webPlatformLabels={dola:'Dola','google-ai-overview':'Google AI Overview',doubao:'豆包',chatgpt:'ChatGPT',deepseek:'DeepSeek',yuanbao:'腾讯元宝',qwen:uiLanguage.startsWith('zh')?'千问':'Qwen',gemini:'Gemini',claude:'Claude',grok:'Grok',perplexity:'Perplexity',copilot:'Copilot'};
const webStateLabels={queued:'排队中',running:'正在采集',completed:'采集结束',canceled:'已取消',review_required:'待复核',succeeded:'已核验',failed:'采集失败'};
const monitorSourceLabels={client:'网页或客户端',api:'API',import:'导入'};
const monitorChannelLabels={web:'真实网页端',api:'官方联网 API'};
const monitorAnswerModeLabels={default:'平台默认',fast:'快速模式',thinking:'专家思考模式'};
const yuanbaoSearchVersionLabels={flagship:'旗舰版',general:'通用版'};
const monitorSource=value=>monitorSourceLabels[value]||value||'来源未知';
const monitorTag=(label,tone='')=>'<span class="tag '+tone+'">'+text(label)+'</span>';
const webTag=state=>monitorTag(webStateLabels[state]||state,statusTone(state));
const monitorEmpty=(title,hint)=>'<div class="monitor-empty"><strong>'+text(title)+'</strong><p>'+text(hint)+'</p></div>';
const monitorPanel=(title,body,actions='',description='')=>'<section class="panel monitor-panel"><div class="panel-head"><div><h2 data-panel-title="'+esc(title)+'">'+text(title)+'</h2>'+
 (description?'<p>'+text(description)+'</p>':'')+'</div>'+(actions?acts(actions):'')+'</div>'+body+'</section>';
function monitorHeading(){
 const title=section==='detail'?'趋势样本':'AI 监测';
 const description={answers:'选择问题和平台，跟踪采集进度，查看 AI 的实际回答。',detail:'查看效果总看板所选时间范围内用于趋势统计的回答。'};
 return '<div class="page-heading monitor-heading"><div><h1>'+title+'</h1><p>'+text(description[section]||pageDescriptions.monitor)+'</p></div>'+
 acts(globalSearchButton(),section!=='detail'&&isEdit()&&btn('开始监测','web-start','',true))+'</div>';
}
function browserStatus(w){
 if(!w?.enabled)return ['网页采集未开启','请用本地启动入口重新打开工作台。','waiting'];
 if(!w.installed)return ['缺少网页采集组件','请按项目 README 安装 OpenCLI，再重启工作台。','waiting'];
 const check=w.last_check;
 if(!check)return ['尚未检查浏览器','开始前请打开 Chrome，并登录要监测的 AI 平台。',''];
 if(check.ok)return ['上次检查已连接','请保持 Chrome 开启，并登录要监测的平台。','success'];
 if(check.message?.includes('多个浏览器'))return ['需要选择浏览器','请在监测设置中指定要使用的 Chrome 配置。','waiting'];
 return ['浏览器连接失败','请打开 Chrome，确认 OpenCLI 扩展已连接，然后再检查一次。','failed'];
}
function webBrowserPanel(){
 const [label,hint,tone]=browserStatus(data.webMonitor);
 const counts=data.webMonitor?.active_by_brand||{};
 const count=brand?(counts[brand]??0):Object.values(counts).reduce((sum,n)=>sum+n,0);
 const apiNames=(data.webMonitor?.api_ready_platforms||[]).map(id=>webPlatformLabels[id]||id);
 const apiSummary=apiNames.length?'官方 API 已就绪：'+apiNames.join('、')+'。':'官方 API 尚未配置，可在系统设置中添加。';
 return '<section class="monitor-connection"><div><strong>采集准备</strong>'+monitorTag(label,tone)+
  '<p>'+count+' 个已启用问题。'+text(hint)+' '+text(apiSummary)+'</p></div>'+
  acts(isEdit()&&btn('检查浏览器','web-check'),user.role==='admin'&&btn('监测设置','web-settings'))+'</section>';
}
function webRunProgress(r){
 const counts=['queued','running','review_required','succeeded','failed','canceled']
  .filter(state=>r.counts[state]>0)
  .map(state=>'<span>'+text(webStateLabels[state])+' '+r.counts[state]+'</span>').join('');
 let offset=0;
 const segments=['succeeded','review_required','failed','canceled','running'].filter(k=>r.counts[k]>0)
  .map(k=>{
   const start=offset;
   offset+=r.counts[k];
   return '<rect class="run-'+k+'" x="'+start+'" width="'+r.counts[k]+'" height="1"/>';
  }).join('');
 return '<div class="monitor-progress"><div><svg class="run-track" viewBox="0 0 '+(r.total||1)+' 1" preserveAspectRatio="none" role="progressbar" aria-label="采集进度" aria-valuenow="'+r.processed+'" aria-valuemax="'+(r.total||1)+'">'+segments+'</svg>'+
  '<span>'+r.processed+' / '+r.total+'</span></div><p>'+counts+'</p></div>';
}
function webMonitorContent(){
 const rows=(data.webMonitor?.runs||[]).map(r=>{
  const chLabel=monitorChannelLabels[r.config.channel||'web']||'真实网页端';
  const modeLabel=monitorAnswerModeLabels[r.config.answer_mode||'default']||'平台默认';
  return [
   '<strong class="monitor-run-platforms">'+r.config.platforms.map(p=>'<span>'+platformLabel(webPlatformLabels[p]||p,p)+'</span>').join('')+
    '</strong><small class="monitor-meta">'+text(dt(r.created_at))+' · '+text(uiText(chLabel))+' · '+text(uiText(modeLabel))+'</small>',
   webTag(r.state),webRunProgress(r),
   rowActions(r.title||r.id,btn('查看进度','web-run-detail',r.id),isEdit()&&r.counts.failed>0&&btn('重试失败项','web-run-retry',r.id),isEdit()&&(r.counts.queued+r.counts.running)>0&&btn('停止采集','web-run-cancel',r.id))
  ];
 });
 return table(['平台与时间','状态','已处理任务','操作'],rows,false,{
  adjustable:true,
  empty:monitorEmpty('还没有监测记录','点击「开始监测」，选好通道、平台和问题后，就可以在这里查看进度。')
 });
}
function webMonitorPanel(){
 return webBrowserPanel()+monitorPanel('监测记录','<div id="web-monitor-live">'+webMonitorContent()+'</div>','','记录按工作区显示，可能包含多个品牌。');
}
function refreshWebMonitorList(node){
 const query=node.querySelector('.table-shell')?.tableQuery;
 node.innerHTML=webMonitorContent();
 initTables(node,query);
}
async function webMonitorStart(selected=[]){
 const w=data.webMonitor||await api('/web-monitor/status');
 const platforms=w.platforms.filter(p=>p.enabled);
 const yuanbao=platforms.find(p=>p.id==='yuanbao');
 const defaults=w.default_platforms.filter(id=>platforms.some(p=>p.id===id));
 const p=await post('/web-monitor/preview',{platforms:defaults});
 const items=p.items.filter(q=>!brand||q.brand_id===brand);
 if(!items.length){view('先启用要监测的问题','<p>在「客户问题」中启用一条采购问题，就可以开始监测。</p>'+btn('打开客户问题','nav','questions',true));return;}
 if(selected.some(id=>!items.some(q=>q.id===id))){toast('有些问题已停用或已移除，请在客户问题中重新选择。');return;}
 const nonce=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 const initial=selected;
 const formHint=w.enabled&&w.installed?'单 Chrome 单用户模式，不同平台并发、同平台按间隔串行。请先在 Chrome 登录所选平台。':browserStatus(w)[1];
 modal('开始监测',[
  F('','','display','<p id="web-mode-hint" class="monitor-form-note">'+text(formHint)+'</p>'),
  S('channel','采集方式',[['web','真实网页端（Chrome）'],['api','官方联网 API']],'web'),
  S('answer_mode','回答模式',[['default','平台默认'],['fast','快速模式'],['thinking','专家思考模式']],'default'),
  F('platforms','选择 AI 平台','checks',defaults,platforms.map(p=>[p.id,webPlatformLabels[p.id]||p.name])),
  ...(yuanbao?.api_search_versions?[F('yuanbao_search_version','元宝搜索版本','select',yuanbao.api_search_default,Object.entries(yuanbao.api_search_versions),'使用元宝搜索检索，混元根据检索结果生成回答。')]:[]),
  K('all_questions',brand?'使用该品牌全部已启用问题':'使用全部品牌的已启用问题'),
  ...(items.length>8?[F('','','display','<div class="monitor-question-search">'+searchField('搜索要监测的问题','data-question-picker-search')+
   '<p class="field-hint" data-question-picker-empty hidden>没有匹配的问题。</p></div>')]:[]),
  F('question_ids','选择要监测的问题','checks',initial,items.map(q=>[q.id,(brand?'':name(q.brand_id)+' · ')+q.question])),
  F('rounds','每题每平台提问次数','select','1',Array.from({length:5},(_,i)=>[String(i+1),i+1+' 次'])),
  F('','','display','<p id="web-plan-count" class="monitor-plan-count" role="status"></p>')
 ],async v=>{
  if(v.all_questions)v.question_ids=items.map(q=>q.id);
  const channel=v.channel||'web',answer_mode=v.answer_mode||'default';
  if(!v.platforms.length)throw Error('请至少勾选一个 AI 平台。');
  if(!v.question_ids.length)throw Error('请选择至少一个问题。');
  const request={platforms:v.platforms,question_ids:v.question_ids,rounds:Number(v.rounds),channel,answer_mode};
  if(channel==='api'&&v.platforms.includes('yuanbao')&&v.yuanbao_search_version)request.yuanbao_search_version=v.yuanbao_search_version;
  const plan=await post('/web-monitor/preview',request);
  const run=await post('/web-monitor/runs',{...request,snapshot_hash:plan.hash,idem_key:nonce});
  return async()=>{await navigate('monitor/answers');await webRunDetail(run.id);};
 },'monitor-setup');
 const form=$('#dialog-body');
 const picker=form.querySelector?.('[data-picker="question_ids"]');
 const all=form.querySelector?.('[name="all_questions"]');
 const rounds=form.querySelector?.('[name="rounds"]');
 const channelSelect=form.querySelector?.('[name="channel"]');
 const modeSelect=form.querySelector?.('[name="answer_mode"]');
 const yuanbaoVersionSelect=form.querySelector?.('[name="yuanbao_search_version"]');
 const yuanbaoVersionHint=form.querySelector?.('#dialog-hint-yuanbao_search_version');
 const platformPicker=form.querySelector?.('[data-picker="platforms"]');
 const search=form.querySelector?.('[data-question-picker-search]');
 if(picker&&brand&&!selected.length)all.checked=true;
 const apiReady=new Set(w.api_ready_platforms||[]);
 const webOnly=new Set(platforms.filter(p=>p.api_supported===false).map(p=>p.id));
 function syncPlatformMode(event){
  if(!platformPicker)return;
  const ch=channelSelect?.value||'web';
  const labels=[...platformPicker.querySelectorAll('label')];
  for(const lbl of labels){
   const cb=lbl.querySelector('input[type="checkbox"]');
   if(!cb)continue;
   const ready=ch==='web'||apiReady.has(cb.value);
   cb.disabled=!ready;
   if(!ready)cb.checked=false;
   lbl.classList?.toggle?.('platform-disabled',!ready);
   let tagEl=lbl.querySelector('.platform-api-tag');
   if(ch==='api'&&!ready){
    if(!tagEl){tagEl=document.createElement('span');tagEl.className='platform-api-tag';tagEl.textContent=uiText(webOnly.has(cb.value)?'仅支持网页':'未配置');lbl.appendChild(tagEl);}
   }else if(tagEl){tagEl.remove();}
  }
  if(event?.target===channelSelect){
   const anyChecked=labels.some(lbl=>lbl.querySelector('input')?.checked);
   if(!anyChecked){
    const fallback=ch==='api'?labels.find(lbl=>apiReady.has(lbl.querySelector('input')?.value)):labels.find(lbl=>defaults.includes(lbl.querySelector('input')?.value));
    if(fallback){fallback.querySelector('input').checked=true;}
   }
  }
 }
 function updateModeHint(ch,mode,checkedPlatforms){
  const hintNode=form.querySelector?.('#web-mode-hint');
  if(!hintNode)return;
  if(ch==='api'){
   const yuanbaoNote=yuanbao?.api_setup_hint&&!apiReady.has('yuanbao')?' '+uiText(yuanbao.api_setup_hint):'';
   if(!apiReady.size){hintNode.textContent=(yuanbaoNote||'尚未配置任何官方 API 密钥，请先前往「工作区设置 → 系统设置」添加模型 API。').trim();return;}
   const modeNote=mode==='thinking'?'当前将使用专家思考模式并提升搜索深度。':mode==='fast'?'当前将使用快速模式，优先低延迟返回。':'当前使用各平台 API 默认配置。';
   const dsNote=checkedPlatforms.includes('deepseek')?' DeepSeek 监测使用 Flash。':'';
   hintNode.textContent='API 并发采集无需 Chrome。未确认联网搜索的回答会标为失败，不计入监测。'+modeNote+dsNote+yuanbaoNote;
  }else{
   const base=w.enabled&&w.installed?'单 Chrome 单用户模式，不同平台并发、同平台按间隔串行。请先在 Chrome 登录所选平台。':browserStatus(w)[1];
   const modeNote=mode==='default'?'':' 已选「'+monitorAnswerModeLabels[mode]+'」，将优先切换网页开关，未适配开关的平台按默认采集并留痕。';
   hintNode.textContent=base+modeNote;
  }
 }
 function showCount(q,p,r,ch){
  const validRounds=Number.isInteger(r)&&r>=1&&r<=5;
  const total=q*p*r;
  $('#web-plan-count').textContent=!q?'先选要监测的问题。':!p?'至少选择一个 AI 平台。':
   validRounds?q+' 道问题 × '+p+' 个平台 × '+r+' 次，共 '+total+' 次提问。':'每道问题最多重复 5 次。';
  $('#submit').textContent=q&&p&&validRounds&&total<=10000?'开始 '+total+' 次提问':'开始提问';
  if(validRounds&&total>10000)$('#web-plan-count').textContent='最多可提问 10,000 次，请缩小监测范围。';
  const channelReady=ch==='api'?(w.enabled&&apiReady.size>0):(w.enabled&&w.installed);
  $('#submit').disabled=!q||!p||!validRounds||total>10000||!channelReady;
 }
 function updatePlan(event){
  syncPlatformMode(event);
  picker.hidden=picker.disabled=all.checked;
  if(search){
   search.closest('.monitor-question-search').hidden=all.checked;
   const query=search.value.trim().toLowerCase();
   let visible=0;
   for(const option of picker.querySelectorAll('label')){
    option.hidden=!option.textContent.toLowerCase().includes(query);
    if(!option.hidden)visible++;
   }
   form.querySelector('[data-question-picker-empty]').hidden=visible>0;
  }
  const ch=channelSelect?.value||'web',mode=modeSelect?.value||'default';
  const checkedPlatforms=[...(form.querySelectorAll?.('[name="platforms"]:checked')||[])].map(el=>el.value);
  if(yuanbaoVersionSelect){
   const visible=ch==='api'&&checkedPlatforms.includes('yuanbao');
   yuanbaoVersionSelect.closest('.form-field').hidden=yuanbaoVersionSelect.disabled=!visible;
   if(yuanbaoVersionHint)yuanbaoVersionHint.hidden=!visible;
  }
  updateModeHint(ch,mode,checkedPlatforms);
  const count=all.checked?items.length:picker.querySelectorAll('input:checked').length;
  showCount(count,checkedPlatforms.length,Number(rounds.value),ch);
 }
 if(picker){form.oninput=updatePlan;form.onchange=updatePlan;updatePlan();}
 else showCount(initial.length,defaults.length,1,'web');
}
function webRunContent(r){
 const chLabel=monitorChannelLabels[r.config.channel||'web']||'真实网页端';
 const modeLabel=monitorAnswerModeLabels[r.config.answer_mode||'default']||'平台默认';
 const rows=r.units.map(u=>[
  '<strong translate="no">'+text(u.question)+'</strong><small class="monitor-meta">'+
   [u.brand_name&&text(u.brand_name),platformLabel(webPlatformLabels[u.platform]||u.platform,u.platform),
    text(uiText('第 '+u.round+' 次')),text(uiText('问题版本 '+u.question_version))].filter(Boolean).join(' · ')+'</small>',
  webTag(u.state),u.error?'<details><summary>查看原因</summary><pre>'+text(uiText(u.platform==='copilot'?u.error.replace(/Microsoft Copilot/g,'Copilot'):u.error))+'</pre></details>':'—',
  rowActions(u.question,isEdit()&&u.state==='failed'&&!u.answer_id&&btn('重试','web-unit-retry',u.id).replace('<button ','<button data-keep-dialog '),u.answer_id&&btn('查看回答','web-answer',u.answer_id),
   safeHttpUrl(u.conversation_url)&&'<a target="_blank" rel="noopener noreferrer" href="'+esc(safeHttpUrl(u.conversation_url))+'">'+text(u.platform==='google-ai-overview'?'Google 搜索结果':'平台会话')+'</a>',
   u.has_screenshot&&'<a target="_blank" rel="noopener noreferrer" href="/api/web-monitor/units/'+esc(u.id)+'/screenshot">截图</a>',
   u.has_raw&&'<a target="_blank" rel="noopener noreferrer" href="/api/web-monitor/units/'+esc(u.id)+'/raw">原始记录</a>')
 ]);
 const version=yuanbaoSearchVersionLabels[r.config.yuanbao_search_version];
 return '<div class="monitor-run-summary"><p class="monitor-run-mode muted">'+text(uiText(chLabel))+' · '+text(uiText(modeLabel))+(version?' · '+text(uiText('元宝搜索版本'))+' '+text(uiText(version)):'')+'</p>'+webRunProgress(r)+'</div>'+table(['问题与平台','状态','异常原因','回答与链接'],rows);
}
async function webRunDetail(id){const r=await api('/web-monitor/runs/'+id),content=webRunContent(r);webDetailId=id;view('监测进度与回答','<div id="web-run-live">'+content+'</div>');$('#web-run-live').monitorContent=content;}
async function retryWebMonitor(path){
 if(webRetryBusy)return;
 webRetryBusy=true;
 const trigger=document.activeElement,detail=$('#web-run-live'),list=$('#web-monitor-live');
 const retryButton=trigger?.dataset?.act?.endsWith('-retry')?trigger:null;
 const fromList=list?.contains?.(retryButton);
 if(retryButton){retryButton.disabled=true;retryButton.setAttribute('aria-busy','true');}
 if(detail)$('#dialog-error').textContent='';
 try{
  const result=await post(path,{});
  toast(uiText('失败任务已重新排队'));
  const fresh=await api('/web-monitor/status');
  if(list&&list===$('#web-monitor-live')){
   data.webMonitor=fresh;
   refreshWebMonitorList(list);
   if(fromList)list.querySelector('[data-act="web-run-detail"][data-id="'+result.id+'"]')?.focus({preventScroll:true});
   const library=$('#monitor-answer-library');
   if(library)library.dataset.refresh='true';
  }
  if(detail&&detail===$('#web-run-live')&&webDetailId===result.id&&$('#dialog').open){
   const run=await api('/web-monitor/runs/'+result.id);
   if(detail===$('#web-run-live')){
    refreshMonitorDetail(detail,webRunContent(run));
    if(trigger&&!trigger.isConnected)$('#close').focus();
   }
  }
 }catch(error){
  if(detail&&detail===$('#web-run-live')&&$('#dialog').open)$('#dialog-error').textContent=error.message;
  else throw error;
 }finally{
  webRetryBusy=false;
  if(retryButton?.isConnected){retryButton.disabled=false;retryButton.removeAttribute('aria-busy');}
 }
}
Object.assign(handlers,{
 'web-start':()=>webMonitorStart(),
 'web-check':async()=>{const r=await post('/web-monitor/check',{});await render();toast(browserStatus(data.webMonitor)[0]);if(!r.ok)view('浏览器连接检查','<p>'+text(browserStatus(data.webMonitor)[1])+'</p><details><summary>查看检查详情</summary><pre>'+text(r.message)+'</pre></details>');},
 'web-settings':async()=>{
  const w=await api('/web-monitor/status');
  modal('监测设置',[F('profile','Chrome 配置名称','text',w.config.profile,[],'只连接一个浏览器时可留空（单 Chrome 单用户）。'),
   F('interval_seconds','同平台提问间隔（秒）','number',Math.round(w.config.interval_ms/1000),[],'允许设置 15–3600 秒。不同平台并发推进，同平台按此间隔串行限频。'),
   F('web_concurrency','网页端跨平台并发数','number',w.config.web_concurrency??3,[],'允许设置 1–5 个平台同时在网页端采集。'),
   F('api_concurrency','官方 API 并发数','number',w.config.api_concurrency??5,[],'允许设置 1–10 个官方 API 请求同时执行。')],
   v=>post('/web-monitor/settings',{profile:v.profile,interval_ms:v.interval_seconds*1000,web_concurrency:v.web_concurrency,api_concurrency:v.api_concurrency}),'compact');
 },
 'web-run-detail':webRunDetail,
 'web-run-retry':id=>retryWebMonitor('/web-monitor/runs/'+id+'/retry'),
 'web-unit-retry':id=>retryWebMonitor('/web-monitor/units/'+id+'/retry'),
 'web-run-cancel':id=>{
  modal('停止采集？',[F('','','display','<p>已保存的回答会保留。尚未发送的问题会取消，正在生成的回答将停止收集。</p>')],async()=>{await post('/web-monitor/runs/'+id+'/cancel',{});});
  $('#submit').textContent='停止采集';
 },
 'web-answer':async id=>{
  const origin=$('#web-run-live'),dialog=$('#dialog'),scroll=dialog.scrollTop,trigger=document.activeElement;
  if(!origin)return handlers['answer-detail'](id);
  await handlers['answer-detail'](id,origin);
  if(origin.isConnected||!dialog.open||!webDetailId)return;
  dialog.scrollTop=0;
  $('#close').focus();
  const answer=$('#dialog-body .monitor-quote');
  const restore=e=>{
   e.preventDefault();
   cleanup();
   view('监测进度与回答','');
   $('#dialog-body').replaceChildren(origin);
   dialog.scrollTop=scroll;
   trigger?.focus({preventScroll:true});
  };
  function cleanup(event){
   if(event&&dialog.open&&$('#dialog-body').contains(answer))return;
   dialog.removeEventListener('cancel',restore);
   dialog.removeEventListener('close',cleanup);
   $('#cancel').onclick=$('#close').onclick=()=>dialog.close();
  }
  dialog.addEventListener('cancel',restore);
  dialog.addEventListener('close',cleanup);
  $('#cancel').onclick=$('#close').onclick=restore;
 }
});
if(typeof window!=='undefined'&&typeof setInterval==='function')setInterval(async()=>{
 const node=$('#web-monitor-live');
 if(webPollBusy||webRetryBusy||!node||document.hidden)return;
 webPollBusy=true;
 try{
  const fresh=await api('/web-monitor/status');
  if(webRetryBusy||node!==$('#web-monitor-live'))return;
  if(!node.contains(document.activeElement)&&JSON.stringify(fresh.runs)!==JSON.stringify(data.webMonitor.runs)){
   data.webMonitor=fresh;
   refreshWebMonitorList(node);
   const library=$('#monitor-answer-library');
   if(library)library.dataset.refresh='true';
  }
  const library=$('#monitor-answer-library');
  const tableIsInUse=library?.contains(document.activeElement)||library?.querySelector('#answer-search')?.value||library?.querySelector('#answer-review-only')?.checked||library?.querySelector('[data-table-search]')?.value||library?.querySelector('[data-table-review]')?.checked;
  if(library?.dataset.refresh&&!tableIsInUse){
   const params=answerParams(),version=answerSearchVersion;
   const page=await api('/answers/page?'+params);
   if(library===$('#monitor-answer-library')&&params===answerParams()&&version===answerSearchVersion&&!library.contains(document.activeElement)){
    data.answerPage=page;
    data.answers=page.items;
    answerQuery.page=page.page;
    library.innerHTML=monitorAnswerLibrary();
    delete library.dataset.refresh;
   }
  }
  const detail=$('#web-run-live');
  if(detail&&webDetailId&&$('#dialog')?.open&&!detail.contains(document.activeElement)){
   const run=await api('/web-monitor/runs/'+webDetailId);
   const content=webRunContent(run);
   if(!webRetryBusy&&detail===$('#web-run-live')&&!detail.contains(document.activeElement))refreshMonitorDetail(detail,content);
  }
 }catch{}finally{webPollBusy=false;}
},3000);
function refreshMonitorDetail(node,content){
 if(node.monitorContent===content)return;
 node.monitorContent=content;
 node.innerHTML=content;
 initTables(node);
}
