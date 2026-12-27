function monitorPage(){
 const content=section==='detail'?samplingDetail():section==='answers'?monitoringAnswers():resultsPanel();
 const tabs=section==='detail'?'':pageTabs(workbenchTabs.monitor);
 return '<div class="monitor-page">'+tabs+content+'</div>';
}
function contentPage(){return pageTabs(workbenchTabs.content)+(section==='topics'?topicsPanel():section==='optimize'?editorialPanel(['light','deep','title']):articlesPanel());}
function topicsPanel(){
 const rows=filter('opportunities').filter(o=>!data.articles.some(a=>by('research',a.research_id)?.opportunity_id===o.id)).map(o=>{
  const r=data.research.find(r=>r.opportunity_id===o.id),deferred=o.status==='deferred';
  return [text(o.title),text(o.gap)+(o.decision_reason?'<p class="muted">处理理由：'+text(o.decision_reason)+'</p>':''),tag(deferred?'deferred':r?'writing':'todo'),rowActions(o.title,isEdit()&&!deferred&&btn('开始创作','topic-start',o.id,true),btn('来源回答','answer-detail',o.answer_id),r&&btn('资料与来源','research-detail',r.id),isEdit()&&btn(deferred?'恢复待写':'暂缓','topic-state',o.id))];
 });
 for(const r of data.research.filter(r=>(!brand||r.brand_id===brand)&&!r.opportunity_id&&!data.articles.some(a=>a.research_id===r.id)))rows.push([text(r.title||r.question),text(r.missing),tag('writing'),rowActions(r.title||r.question,isEdit()&&btn('继续写作','article-new',r.id,true),btn('资料与来源','research-detail',r.id),isEdit()&&btn('写作任务包','draft-task',r.id))]);
 return box('待写与暂缓',table(['选题','内容缺口 / 理由','进度','操作'],rows,false,{search:'搜索选题',empty:monitorEmpty('暂无待写选题','从 AI 回答中选择「据此创作」，即可保存待写选题。')}));
}
function settingsPage(){return pageTabs(workbenchTabs.settings)+'<div class="settings-page">'+(section==='resources'?resourceSettings():systemSettings())+'</div>';}
async function topicFromAnswer(id){const a=await loadAnswer(id);
 modal('据此创作',[F('title','文章选题','text',a.question),T('gap','回答中缺少什么、这篇文章要补充什么'),S('next','下一步',[['write','直接开始写作'],['save','先存入待写选题']],'write')],async v=>{
  const o=await post('/opportunities',{answer_id:id,title:v.title,gap:v.gap});
  return async()=>{await navigate('content/topics');if(v.next==='write')await startTopic(o.id);};
 });
}
async function startTopic(id){const result=await post('/opportunities/'+id+'/start',{});await navigate('content/topics');if(result.article_id)return articleDetail(result.article_id);articleForm(null,result.research_id);}
function topicState(id){const o=by('opportunities',id),restore=o.status==='deferred';saveForm(restore?'恢复待写':'暂缓选题',[T('reason',restore?'恢复理由':'暂缓理由')],'/opportunities/'+id+'/status',{status:restore?'candidate':'deferred'});}
function researchDetails(r){return '<p>'+text(r.summary)+'</p><h3>大纲</h3><p>'+text(r.outline).replace(/\n/g,'<br>')+'</p>'+table(['来源','真实摘录'],r.materials.map(m=>[links(m.url),text(m.excerpt)]))+'<p class="muted">'+text(r.missing)+'</p>'+acts(isEdit()&&btn('编辑资料','research-edit',r.id),isEdit()&&btn('导出写作任务包','draft-task',r.id))+'<details class="advanced-data"><summary>需要深入研究时</summary>'+acts(r.opportunity_id&&isEdit()&&btn('研究任务包','research-task',r.opportunity_id))+jsonView(r)+'</details>';}
function editResearch(id){const r=by('research',id);const sourceFields=r.materials.map((m,i)=>[F('url'+i,'来源 '+(i+1)+' 链接','url',m.url),T('excerpt'+i,'来源 '+(i+1)+' 真实摘录',m.excerpt)]).flat();
 modal('编辑资料与来源',[T('summary','资料摘要 / 客户意图',r.summary),T('outline','参考大纲',r.outline),...sourceFields,F('new_url','新增来源链接（选填）','url'),T('new_excerpt','新增来源真实摘录（选填）'),T('missing','尚缺资料',r.missing),['','','display','<p class="muted">保存资料后，编辑稿件并保存新版本才会将资料用于稿件。已有审核和发布记录保留原版本。</p>']],async v=>{
  const materials=r.materials.map((m,i)=>({...m,url:v['url'+i],excerpt:v['excerpt'+i]})).filter(m=>m.url||m.excerpt);if(v.new_url||v.new_excerpt)materials.push({url:v.new_url,excerpt:v.new_excerpt});
  await post('/research/'+id,{summary:v.summary,outline:v.outline,missing:v.missing,materials,expected_revision:r.revision});return ()=>view('资料已保存',researchDetails(by('research',id)));
 });
}
Object.assign(labels,{deferred:'暂缓',writing:'创作中',todo:'待写'});
pages.publishing=publishingPage;
if(typeof window!=='undefined')window.addEventListener('hashchange',()=>{const previous=route+'/'+section;applyPage(location.hash.slice(1));if(previous!==route+'/'+section)render();});

function workbuddyButton(t){if(!t||!isEdit()||!data.workbuddy?.enabled||!(['research','draft','publish'].includes(t.kind)||(t.kind==='manual'&&t.input?.skill_workflow)))return '';const j=data.workbuddy.jobs.find(j=>j.task_id===t.id);if(j?.state==='interrupted')return btn('重试提示词派发','workbuddy-dispatch',t.id);return j?btn('本地助手 · '+({preparing:'准备任务',ready:'待领取',running:'执行中',handed_off:'已交接',completed:'已回传',timed_out:'超时待核实',rejected:'待核实',interrupted:'生成中断'}[j.state]||j.state),'workbuddy-detail',j.id):['planned','queued','assigned'].includes(t.state)?btn('交给本地助手','workbuddy-dispatch',t.id):'';}
const weeklyDayOptions=[['Mon','周一'],['Tue','周二'],['Wed','周三'],['Thu','周四'],['Fri','周五'],['Sat','周六'],['Sun','周日']];
