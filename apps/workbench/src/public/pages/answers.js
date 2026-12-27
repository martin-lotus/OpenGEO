function doubaoPanel(){
 const rows=data.tasks.filter(t=>t.input?.capture_protocol==='doubao_manual_v1'&&(!brand||t.input.brand_id===brand));
 return box('历史豆包人工任务',table(['锁定问题','条件 / 执行','进度','操作'],rows.map(t=>[text(t.input.question)+'<br><small>v'+t.input.question_version+'</small>',text(t.input.network_mode)+' / '+tag(t.mode),tag(t.state),rowActions(t.input.question,btn('提问步骤','doubao-guide',t.id),isEdit()&&['queued','assigned','running','waiting_human'].includes(t.state)&&btn('回填本次结果','doubao-receipt',t.id,true),isEdit()&&['queued','assigned','running','waiting_human'].includes(t.state)&&btn('记录异常','doubao-failure',t.id))])),'');
}
function doubaoGuide(id){const t=by('tasks',id);if(!t)throw Error('请刷新任务');view('豆包网页 · 本次锁定问法','<div class="note">豆包电脑网页 · v'+t.input.question_version+' · '+text(t.input.network_mode)+'<br>新会话，只提交下方完整问题，不附加品牌或引导。</div><pre>'+text(t.input.question)+'</pre><div class="actions"><a href="https://www.doubao.com/chat/" target="_blank" rel="noopener noreferrer">打开豆包正常网页</a>' + (['queued','assigned','running','waiting_human'].includes(t.state)?btn('复制锁定问题','doubao-copy',id):'') +'</div><ol><li>本人开启新的普通会话；按已选择模式提问。</li><li>等待回答完成，主动复制完整回答及实际可见的引用、时间。没有引用就留空，不能编造。</li><li>保留本次回答链接，或在<a href="/evidence?task_id='+esc(id)+'" target="_blank" rel="noopener noreferrer">证据页面</a>选择此任务上传截屏或原文；隐藏账号、其他聊天内容。</li><li>返回填入回执，审核员核验；不确定模型或搜索状态填未知。</li></ol>'+acts(isEdit()&&['queued','assigned','running','waiting_human'].includes(t.state)&&btn('回填本次结果','doubao-receipt',id,true),isEdit()&&btn('记录失败/等待人工','doubao-failure',id)));}
function doubaoReceiptDialog(id,failure=false){const t=by('tasks',id);if(!t)throw Error('任务不存在');const common=[['','','display','<div class="note">'+text(t.input.question)+' · v'+t.input.question_version+'<br>豆包 / 客户端 / '+text(t.input.network_mode)+' · 仅本次手动回传</div>'],F('observed_at','实际观察时间（必填，本机时区）','datetime-local'),K('new_chat','我在新的普通会话中提交锁定问法'),K('confirmed','确认仅回填本人正常获取的本次数据')];
 const fields=failure?[...common,S('outcome','异常结果',choices('failed','waiting_human'),'waiting_human'),T('message','实际失败或等待原因')]:[...common,T('answer_text','完整回答原文'),F('model','实际网页模型（未知填 unknown）','text','unknown'),S('search_requested','实际请求搜索',[['unknown','未知'],['yes','是'],['no','否']],'unknown'),S('search_observed','实际观察到搜索',[['unknown','未知'],['yes','是'],['no','否']],'unknown'),F('evidence_url','本次回答链接（或填写附件 ID）','url'),L('evidence_refs','在证据页上传的附件 ID（一行一个）'),T('evidence_note','实际会话及证据说明'),L('urls','实际可见的引用 URL（一行一个；没有则留空）')];
 modal(failure?'记录采样异常':'豆包 · 回传本次真实回答',fields,async f=>{const result=await post('/doubao/tasks/'+id+'/receipt',{...f,outcome:failure?f.outcome:'success',observed_at:formatDate(f.observed_at),network_mode:t.input.network_mode,citations:(f.urls||[]).map(url=>({url,kind:'body'}))});return async()=>{await navigate('monitor/answers');if(result.answer_id)handlers['answer-detail'](result.answer_id);};});
}
Object.assign(handlers,{'doubao-guide':doubaoGuide,'doubao-receipt':id=>doubaoReceiptDialog(id),'doubao-failure':id=>doubaoReceiptDialog(id,true),'doubao-copy':async id=>{const t=by('tasks',id);await navigator.clipboard.writeText(t.input.question);toast('问法已复制，请本人在豆包新会话提交');}});
function monitorAnswerStatus(a){
 if(a.task_state==='review_required')return monitorTag('待复核','waiting');
 return a.classification?tag(a.classification):webTag(a.task_state);
}
function monitorAnswerRows(answers){
 return answers.map(a=>[
  '<strong translate="no">'+text(a.question)+'</strong><small class="monitor-meta">'+text([name(a.brand_id),uiText('问题版本 '+a.question_version),uiText('第 '+a.round+' 次')].join(' · '))+'</small>',
  platformLabel(a.platform)+'<small class="monitor-meta">'+text(monitorSource(a.source_type))+'</small>',
  monitorAnswerStatus(a)+(a.rank_applicable&&a.rank?' · '+text(uiText('第 '+a.rank+' 名')):''),
  text(dt(a.observed_at)),
  rowActions(a.question,btn('查看回答','answer-detail',a.id),isReview()&&btn(a.task_state==='review_required'?'复核':'修改判断','answer-eval',a.id),
   isEdit()&&a.task_state==='succeeded'&&btn('据此创作','opportunity-new',a.id))
 ]);
}
function monitorAnswerTable(p){
 const rows=monitorAnswerRows(p.items);
 const empty=p.brand_total
  ?monitorEmpty('没有符合条件的记录',answerQuery.review_only
   ?(answerQuery.search.trim()?'试试其他关键词，或取消「只看待复核」。':'当前列表没有待复核记录，可取消「只看待复核」查看全部。')
   :'试试其他关键词，或清空搜索。')
  :monitorEmpty('还没有回答','采集完成后，这里可以查看原文、引用和品牌表现。');
 return table(['客户问题','平台与来源','品牌表现','采集时间','操作'],rows,true,{empty});
}
function answerLibraryNote(total,pending){return uiText(pending?total+' 条回答，'+pending+' 条待复核。':total+' 条回答');}
function monitorAnswerLibrary(){
 const p=data.answerPage;
 if(!p||!Number.isFinite(p.brand_total)){
  const answers=filter('answers');
  const pending=answers.filter(a=>a.task_state==='review_required').length;
  return monitorPanel('回答记录','<div class="monitor-record-list">'+table(['客户问题','平台与来源','品牌表现','采集时间','操作'],monitorAnswerRows(answers),false,{
   search:'搜索问题、品牌或平台',adjustable:true,
   reviewRows:pending?answers.map(a=>a.task_state==='review_required'):undefined,
   empty:monitorEmpty('还没有回答','采集完成后，这里可以查看原文、引用和品牌表现。')
  })+'</div>','',answerLibraryNote(answers.length,pending));
 }
 const pages=Math.max(1,Math.ceil(p.total/p.page_size));
 const showTools=p.brand_total>0||answerQuery.search.trim()||answerQuery.review_only;
 const tools=showTools?'<div class="table-tools list-toolbar">'+searchField('搜索问题、品牌或平台','id="answer-search" value="'+esc(answerQuery.search)+'"')+
  '<label class="table-status" '+(p.pending||answerQuery.review_only?'':'hidden')+'><input type="checkbox" id="answer-review-only"'+(answerQuery.review_only?' checked':'')+'>只看待复核</label></div>':'';
 return monitorPanel('回答记录','<div class="monitor-record-list"><div class="server-table-shell">'+tools+'<div id="answer-results">'+monitorAnswerTable(p)+'</div>'+(showTools?listPagination(p.total,p.page,pages,'data-act="answer-prev"','data-act="answer-next"','id="answer-page-label"','',p.page_size):'')+'</div></div>','',p.pending?uiText(p.pending+' 条待复核'):'');
}
let answerSearchTimer,answerSearchVersion=0;
async function reloadAnswersPage(focusSelector=''){
 const version=++answerSearchVersion,params=answerParams();
 const library=$('#monitor-answer-library'),results=$('#answer-results'),label=$('#answer-page-label');
 if(!library||!results)return;
 if(label)label.textContent='正在筛选…';
 try{
  const page=await api('/answers/page?'+params);
  if(version!==answerSearchVersion||answerParams()!==params||!results.isConnected)return;
  data.answerPage=page;data.answers=page.items;
  answerQuery.page=page.page;
  const pages=Math.max(1,Math.ceil(page.total/page.page_size));
  results.innerHTML=monitorAnswerTable(page);
  if(label)label.textContent=uiText(paginationLabel(page.total,page.page,pages,page.page_size));
  library.querySelector('[data-page-size-field]').hidden=page.total<=listPageSizes[0];
  const review=library.querySelector('#answer-review-only');
  if(review)review.closest('label').hidden=!page.pending&&!answerQuery.review_only;
  const prev=library.querySelector('[data-act="answer-prev"]'),next=library.querySelector('[data-act="answer-next"]');
  if(prev){prev.hidden=pages===1;prev.disabled=page.page<=1;}
  if(next){next.hidden=pages===1;next.disabled=page.page>=pages;}
  const headNote=library.querySelector('.panel-head p');
  if(headNote)headNote.textContent=page.pending?uiText(page.pending+' 条待复核'):'';
  if(focusSelector&&(!document.activeElement||document.activeElement===document.body||library.contains(document.activeElement))){
   const button=library.querySelector(focusSelector);
   (button?.disabled?(button===next?prev:next):button)?.focus({preventScroll:true});
  }
 }catch(error){
  if(version!==answerSearchVersion||answerParams()!==params||!results.isConnected)return;
  answerQuery.page=data.answerPage.page;
  answerQuery.page_size=data.answerPage.page_size;
  library.querySelector('[data-page-size]').value=answerQuery.page_size;
  if(label)label.textContent='筛选失败：'+error.message;
 }
}
function searchAnswers(input){
 clearTimeout(answerSearchTimer);
 answerQuery.search=input.value;answerQuery.page=1;
 answerSearchTimer=setTimeout(()=>reloadAnswersPage(),300);
}
function toggleAnswerReview(checked){
 clearTimeout(answerSearchTimer);
 answerQuery.review_only=checked;answerQuery.page=1;
 reloadAnswersPage();
}
function changeAnswerPageSize(value){
 clearTimeout(answerSearchTimer);
 answerQuery.page_size=Number(value);
 answerQuery.page=1;
 return reloadAnswersPage();
}
Object.assign(handlers,{
 'answer-prev':()=>{if(answerQuery.page>1){answerQuery.page--;return reloadAnswersPage('[data-act="answer-prev"]');}},
 'answer-next':()=>{answerQuery.page++;return reloadAnswersPage('[data-act="answer-next"]');}
});
function monitorHistory(){
 const batches=filter('batches');
 const schedules=(data.schedules||[]).filter(s=>!brand||s.config?.brand_id===brand);
 const pilots=data.tasks.some(t=>t.input?.capture_protocol==='doubao_manual_v1'&&(!brand||t.input.brand_id===brand));
 if(!batches.length&&!schedules.length&&!pilots)return '';
 return '<details class="monitor-disclosure"><summary>历史采集任务</summary>'+
  (batches.length?box('采集任务明细',table(['批次','品牌','已核验 / 计划','待复核 / 失败','时间','操作'],batches.map(b=>[
   text(monitorBatchTitle(b.title)),text(name(b.brand_id)),b.valid+' / '+b.planned,b.pending+' / '+b.failed,text(dt(b.created_at)),btn('查看任务','batch-tasks',b.id)
  ]))):'')+
  (schedules.length?box('历史周期计划','<p class="muted">计划到期后会生成本地待办。</p>'+
   table(['名称','间隔','下次时间','状态','说明','操作'],schedules.map(s=>[
    text(s.title),s.interval_days+' 天',text(dt(s.next_at)),tag(s.state),text(s.last_error||'—'),isEdit()?btn(s.state==='active'?'暂停':'启用','schedule-toggle',s.id):''
   ]))):'')+(pilots?doubaoPanel():'')+'</details>';
}
function monitoringAnswers(){
 return webMonitorPanel()+'<div id="monitor-answer-library">'+monitorAnswerLibrary()+'</div>'+monitorHistory();
}
