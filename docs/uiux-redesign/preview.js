'use strict';

const $ = selector => document.querySelector(selector);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const paths = {
  overview:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  questions:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M7 9h8M7 13h5"/>',
  content:'<path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m13 6 5 5"/>',
  monitor:'<path d="M3 3v18h18M6 15l4-5 5 3 6-8"/>',
  publishing:'<path d="m22 2-7 20-4-9L2 9Z"/><path d="m11 13 6-6"/>',
  tasks:'<rect x="4" y="4" width="16" height="18" rx="2"/><path d="M9 2h6v5H9ZM8 13l2 2 5-5M8 18h8"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  warning:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>',
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  settings:'<path d="m9 3-1 3-3 1-2 4 2 3v4l4 2 3-1 3 1 4-2v-4l2-3-2-4-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  moon:'<path d="M20.5 13.5A9 9 0 0 1 10.5 3 9 9 0 1 0 20.5 13.5Z"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  mention:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M7 10h10M7 14h6"/>',
  recommend:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
  citation:'<path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 1) scale(.9)"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">'+(paths[name] || paths.tasks)+'</svg>';
const nav = [['overview','效果总看板'],['questions','客户问题'],['content','内容工作室'],['monitor','AI 监测'],['publishing','发布管理'],['tasks','任务中心'],['settings','工作区设置']];
const brands = ['示例品牌 A','示例品牌 B'];
const questions = [
  {id:1,title:'企业如何选择适合自己的 GEO 服务商？',brand:brands[0],kind:'自然推荐',state:'启用',topic:'服务选型',priority:'高',origin:'客户访谈 · 2026-12-02'},
  {id:2,title:'AI 搜索优化与传统 SEO 有什么区别？',brand:brands[0],kind:'信息问法',state:'启用',topic:'行业认知',priority:'中',origin:'销售记录 · 2026-12-03'},
  {id:3,title:'B2B 企业做 GEO，需要先准备哪些资料？',brand:brands[0],kind:'自然推荐',state:'启用',topic:'实施准备',priority:'高',origin:'客户访谈 · 2026-12-02'},
  {id:4,title:'如何判断 AI 回答中的品牌推荐是否准确？',brand:brands[1],kind:'信息问法',state:'启用',topic:'效果评估',priority:'中',origin:'人工新增 · 2026-12-04'},
  {id:5,title:'企业自建 GEO 团队与采购服务怎么选？',brand:brands[0],kind:'竞品比较',state:'停用',topic:'采购决策',priority:'中',origin:'拓词入库 · 尚未启用'},
  {id:6,title:'GEO 监测应该覆盖哪些 AI 平台？',brand:brands[1],kind:'信息问法',state:'启用',topic:'监测策略',priority:'高',origin:'销售记录 · 2026-12-05'},
  {id:7,title:'GEO 内容发布后，多久应该安排复测？',brand:brands[0],kind:'信息问法',state:'启用',topic:'效果评估',priority:'中',origin:'客户访谈 · 2026-12-06'},
  {id:8,title:'怎么评估 AI 搜索带来的有效询盘？',brand:brands[1],kind:'信息问法',state:'停用',topic:'效果评估',priority:'中',origin:'拓词入库 · 尚未启用'},
];
const work = [
  {title:'补充 2 篇文章的发布回执',note:'等待公开链接及平台结果',state:'待人工',brand:brands[0],type:'publishing',time:'今天 10:24'},
  {title:'核验本轮 AI 回答',note:'4 条回答待核验，核验后计入指标',state:'待人工',brand:brands[1],type:'monitor',time:'今天 10:18'},
  {title:'GEO 采购答疑 · 内容创作',note:'WorkBuddy 正在处理 · 已完成 2 / 3',state:'执行中',brand:brands[0],type:'content',time:'今天 10:05'},
  {title:'本周启用问题定期采样',note:'豆包、ChatGPT · 2 条启用问题',state:'已排期',brand:brands[1],type:'monitor',time:'12 月 10 日 10:00'},
  {title:'已发布内容复测',note:'按原采样条件复测',state:'已排期',brand:brands[0],type:'monitor',time:'12 月 14 日 10:00'},
];
const articles = [
  {title:'B2B 企业启动 GEO 前的资料准备清单',brand:brands[0],genre:'采购答疑',state:'执行中',time:'今天 10:05'},
  {title:'如何建立可追溯的 AI 品牌监测流程',brand:brands[1],genre:'场景方案',state:'已完成',time:'昨天 16:42'},
  {title:'企业选择 GEO 服务商的五个评估维度',brand:brands[0],genre:'选型指南',state:'待修改',time:'昨天 15:18'},
  {title:'GEO 与 SEO 的工作边界及配合方式',brand:brands[0],genre:'行业科普',state:'草稿',time:'12 月 6 日 11:20'},
];
const publications = [
  {title:'企业 AI 搜索优化实践指南',brand:brands[0],state:'待回执',channel:'企业官网'},
  {title:'GEO 内容建设的基础流程',brand:brands[1],state:'已核验',channel:'企业官网'},
  {title:'AI 搜索时代的采购信息管理',brand:brands[0],state:'已提交',channel:'行业媒体'},
];
const collectionQueries = Object.fromEntries(['content','monitor','publishing','tasks'].map(key=>[key,{search:'',state:''}]));
let refreshCollection = null;
let theme = 'light';
try {theme = localStorage.getItem('geo-preview-theme') === 'dark' ? 'dark' : 'light';} catch { /* Storage is optional for the preview. */ }
let dashboardDays = 7;
let chartMetric = 'mention';
let pendingDelete = null;
let route = 'overview';
let search = '';
let stateFilter = '';
let typeFilter = '';
let questionView = 'library';
let toastTimer;
const selected = new Set();
const scoped = records => records.filter(record => $('#brand').value === '全部品牌' || record.brand === $('#brand').value);
function status(label) {
  const tone = ['启用','已完成','已核验','可用'].includes(label) ? 'success' : ['待人工','待修改','待回执','待核验'].includes(label) ? 'waiting' : ['执行中','采样中'].includes(label) ? 'running' : label === '失败' ? 'failed' : '';
  return '<span class="status '+tone+'">'+escapeHTML(label)+'</span>';
}
function heading(title, description, actions = '') {
  return '<div class="page-heading"><div><div class="context-label">'+escapeHTML($('#brand').value)+' / 企业运营</div><h1>'+title+'</h1><p>'+description+'</p></div><div class="actions">'+actions+'</div></div>';
}
function button(label, action, primary = false, item = '') {
  return '<button data-action="'+action+'"'+(item !== '' ? ' data-item="'+item+'"' : '')+(primary ? ' class="primary"' : '')+'>'+label+'</button>';
}
function openTitle(title, action, item) {
  return '<button class="work-title" data-action="'+action+'" data-item="'+item+'">'+escapeHTML(title)+'</button>';
}
function workList(limit = 3) {
  return scoped(work).slice(0,limit).map(item=>'<div class="work-row"><span class="work-icon">'+icon(item.type)+'</span><div class="work-copy">'+openTitle(item.title,'task',work.indexOf(item))+'<p>'+escapeHTML(item.brand)+' · '+escapeHTML(item.note)+'</p></div>'+status(item.state)+'</div>').join('');
}
function collectionFooter(count,noun='条') {
  return '<footer class="collection-footer"><span id="page-count">共 '+count+' '+noun+' · 每页 20 '+noun+'</span><div><button disabled aria-label="上一页">‹</button><span>1 / 1</span><button disabled aria-label="下一页">›</button></div></footer>';
}
function collection(records,headers,cells,states,{label,noun='条',extra=''}={}) {
  const query = collectionQueries[route];
  const filtered = ()=>records.filter(item=>(!query.search || Object.values(item).join(' ').toLowerCase().includes(query.search.toLowerCase())) && (!query.state || item.state === query.state));
  const rows = ()=>filtered().length?filtered().map(item=>'<tr>'+cells(item).map((cell,index)=>'<td'+(index === headers.length-1?' class="actions-cell"':'')+'>'+cell+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'"><div class="empty"><h3>没有匹配的记录</h3><p>试试其他关键词或清除筛选。</p></div></td></tr>';
  refreshCollection = ()=>{
    $('#collection-rows').innerHTML = rows();
    $('#collection-count').textContent = filtered().length+' '+noun;
    $('#page-count').textContent = '共 '+filtered().length+' '+noun+' · 每页 20 '+noun;
  };
  return '<div class="collection-toolbar" aria-label="'+escapeHTML(label)+'搜索与筛选"><label class="search">'+icon('search')+'<input id="collection-search" type="search" placeholder="搜索'+escapeHTML(label)+'" aria-label="搜索'+escapeHTML(label)+'" value="'+escapeHTML(query.search)+'"></label><select id="collection-state" class="filter" aria-label="筛选'+escapeHTML(label)+'状态"><option value="">全部状态</option>'+states.map(state=>'<option '+(query.state === state?'selected':'')+'>'+state+'</option>').join('')+'</select>'+extra+'<span class="toolbar-count" id="collection-count">'+filtered().length+' '+noun+'</span></div>'+
    '<div class="table-scroll"><table class="data-list" aria-label="'+escapeHTML(label)+'列表"><thead><tr>'+headers.map((title,index)=>'<th'+(index === headers.length-1?' class="num"':'')+'>'+escapeHTML(title)+'</th>').join('')+'</tr></thead><tbody id="collection-rows">'+rows()+'</tbody></table></div>'+collectionFooter(filtered().length,noun);
}
function overview() { return dashboardOverview(); }
function visibleQuestions() {
  return scoped(questions).filter(item=>(questionView === 'trash' ? item.deleted : !item.deleted) && (!search || (item.title+item.topic+item.brand).toLowerCase().includes(search.toLowerCase())) && (!stateFilter || item.state === stateFilter) && (!typeFilter || item.kind === typeFilter));
}
function questionRows() {
  const items = visibleQuestions();
  if(!items.length) return '<tr><td colspan="6"><div class="empty"><h3>没有匹配的问题</h3><p>试试其他关键词，或清除筛选。</p></div></td></tr>';
  return items.map(item=>'<tr class="'+(selected.has(item.id)?'selected':'')+'"><td><input type="checkbox" data-select="'+item.id+'" aria-label="选择问题：'+escapeHTML(item.title)+'" '+(selected.has(item.id)?'checked':'')+'></td><td>'+openTitle(item.title,'question',item.id)+'<small>'+item.brand+' · '+item.topic+'</small></td><td>'+item.kind+'</td><td>'+(item.deleted?'<span class="row-state-disabled">停用</span>':'<select class="question-state '+(item.state === '启用'?'enabled':'')+'" data-question-state="'+item.id+'" aria-label="'+escapeHTML(item.title)+'的状态">'+['启用','停用'].map(value=>'<option '+(item.state === value?'selected':'')+'>'+value+'</option>').join('')+'</select>')+'</td><td>'+item.priority+'</td><td class="actions-cell">'+(item.deleted?button('恢复','restore-question',false,item.id):button('创作','create',false,item.id)+'<button class="question-delete" aria-label="删除问题：'+escapeHTML(item.title)+'" data-action="delete-question" data-item="'+item.id+'">'+icon('trash')+'<span>删除</span></button>')+'</td></tr>').join('');
}
function questionsPage() {
  const trash = questionView === 'trash';
  const stateOptions = ['启用','停用'].map(value=>'<option '+(stateFilter === value?'selected':'')+'>'+value+'</option>').join('');
  const typeOptions = ['自然推荐','信息问法','竞品比较'].map(value=>'<option '+(typeFilter === value?'selected':'')+'>'+value+'</option>').join('');
  const viewAction = '<button class="collection-view" data-action="question-view">'+icon(trash?'arrow':'trash')+(trash?'返回问题库':'回收站')+'</button>';
  return heading(trash?'问题回收站':'客户问题',trash?'已删除的问题可恢复；恢复后保持停用。':'管理真实采购问题，作为内容创作与 AI 监测的共同起点。',trash?'':button('拓展问题','expand')+button(icon('plus')+'新增问题','new-question',true))+
    '<div class="collection-toolbar" aria-label="问题搜索与筛选">'+
      '<label class="search">'+icon('search')+'<input id="search" type="search" placeholder="搜索问题、主题或品牌" aria-label="搜索问题" value="'+escapeHTML(search)+'"></label>'+
      '<select class="filter" id="state-filter" aria-label="筛选状态"><option value="">全部状态</option>'+stateOptions+'</select>'+
      '<select class="filter" id="type-filter" aria-label="筛选类型"><option value="">全部类型</option>'+typeOptions+'</select>'+
      '<span class="toolbar-count" id="result-count">'+visibleQuestions().length+' 条问题</span>'+viewAction+
    '</div>'+
    '<div id="bulk" class="bulk" '+(!selected.size?'hidden':'')+'><span id="selection-count">已选 '+selected.size+' 条</span>'+(trash?button('恢复所选','restore-selected'):button('批量创作','bulk-create'))+button('清空选择','clear')+'</div>'+
    '<div class="table-scroll"><table class="question-list"><thead><tr><th><input id="select-all" type="checkbox" aria-label="选择当前筛选下的全部问题"></th><th>客户问题</th><th>类型</th><th>状态</th><th>优先级</th><th class="num">操作</th></tr></thead><tbody id="question-rows">'+questionRows()+'</tbody></table></div>'+
    collectionFooter(visibleQuestions().length)+
    '<p class="helper">'+(trash?'恢复不会重新启用问题。':'启用的问题参与后续周期采样；停用或删除不影响已保存的历史回答和文章。')+'</p>';
}
function monitorCards() {
  return '<dl class="monitor-overview">'+samplePlatforms.map((label,i)=>{
    const summary = summarizeSamples(sampleWindow().filter(sample=>sample.platform === label));
    return '<div class="monitor-cell"><dt><span class="platform-icon">'+['豆','G','D'][i]+'</span><strong>'+label+'</strong>'+status(i === 2?'待实测':'可用')+'</dt><dd><strong>'+summary.valid+'</strong> 条已核验 <span>'+summary.pending+' 条待核验</span></dd><dd class="monitor-note">'+(summary.total?'采集 '+summary.total+' 条 · 近 '+dashboardDays+' 天':'暂无有效样本，不计入表现指标')+'</dd></div>';
  }).join('')+'</dl>';
}
function monitorPage() {
  const summary = summarizeSamples(sampleWindow());
  const runs = [{title:'本周采购问题监测',platform:'豆包、ChatGPT',state:'待核验',condition:'全部启用问题 · 新会话 · 网页联网',answers:summary.total,valid:summary.valid,time:'今天 09:00'}];
  return heading('AI 监测','观察真实 AI 回答，核验品牌提及与引用。',button('指标口径','metrics')+button('采样设置','sample-settings')+button(icon('plus')+'开始监测','sampling',true))+monitorCards()+
    collection(runs,['采样批次','平台','状态','回答 / 已核验','开始时间','操作'],item=>[openTitle(item.title,'run',0)+'<small>'+item.condition+'</small>',item.platform,status(item.state),item.answers+' / '+item.valid,item.time,button('查看回答','run',false,0)],['待核验','执行中','已完成'],{label:'采样批次',noun:'个批次',extra:'<label class="period-select"><select id="dashboard-period" aria-label="采样时间范围"><option value="7" '+(dashboardDays === 7?'selected':'')+'>近 7 天</option><option value="30" '+(dashboardDays === 30?'selected':'')+'>近 30 天</option></select></label>'})+'<p class="helper">仅已核验回答计入指标；待核验和未实测不会被记作未提及。</p>';
}
function contentPage() {
  return heading('内容工作室','围绕客户问题创作，按体裁组织来源和稿件。',button(icon('plus')+'从问题创建','navigate',true,'questions'))+
    collection(scoped(articles),['文章标题','品牌 / 体裁','状态','更新时间','操作'],item=>[openTitle(item.title,'article',articles.indexOf(item)),escapeHTML(item.brand)+'<small>'+item.genre+'</small>',status(item.state),item.time,button('查看稿件','article',false,articles.indexOf(item))],['草稿','执行中','待修改','已完成'],{label:'内容',noun:'篇'})+'<p class="helper">正文在 WorkBuddy 中审阅。任务详情保留输入资料及生成结果。</p>';
}
function tasksPage() {
  return heading('任务中心','优先处理人工阻塞，查看执行进度与排期。',button('查看执行环境','environment'))+
    collection(scoped(work),['任务','品牌','状态','时间 / 排期','操作'],item=>[openTitle(item.title,'task',work.indexOf(item))+'<small>'+item.note+'</small>',item.brand,status(item.state),item.time,button('查看详情','task',false,work.indexOf(item))],['待人工','执行中','已排期'],{label:'任务',noun:'项'});
}
function publishingPage() {
  return heading('发布管理','跟踪内容交接、公开链接与发布结果。')+
    collection(scoped(publications),['内容','品牌 / 渠道','状态','操作'],item=>[openTitle(item.title,'publication',item.state),item.brand+'<small>'+item.channel+'</small>',status(item.state),button('查看记录','publication',false,item.state)],['待回执','已提交','已核验'],{label:'发布记录',noun:'条'})+'<p class="helper">回执、可公开访问、搜索可见与 AI 引用分别记录，不互相替代。</p>';
}
function settingsPage() {
  return heading('工作区设置','集中维护品牌资料、渠道资源和执行配置。')+'<div class="settings-list">'+[['questions','品牌知识','管理品牌事实、来源与公开许可。'],['publishing','渠道与账号','维护发布渠道、账号代号和负责人。'],['tasks','执行环境','管理 WorkBuddy、采样浏览器和运行参数。'],['settings','成员与权限','维护管理员、运营与审核员的访问权限。']].map(([glyph,title,note])=>'<section class="settings-row">'+icon(glyph)+'<div><h2>'+title+'</h2><p>'+note+'</p></div><button data-action="setting" data-item="'+title+'" aria-label="查看'+title+'配置">查看 '+icon('arrow')+'</button></section>').join('')+'</div>';
}
const pages = {overview,questions:questionsPage,content:contentPage,monitor:monitorPage,publishing:publishingPage,tasks:tasksPage,settings:settingsPage};
function render() {
  const names = Object.fromEntries(nav);
  $('#crumb').textContent = names[route];
  $('#nav').innerHTML = nav.map(([key,label])=>'<a class="nav-item" href="#'+key+'" '+(route === key?'aria-current="page"':'')+'>'+icon(key)+label+(key === 'tasks'?'<span>'+scoped(work).length+'</span>':'')+'</a>').join('');
  refreshCollection = null;
  $('#main').innerHTML = pages[route]();
  $('#main').classList.add('collection-page');
  $('#main').classList.toggle('question-page',route === 'questions');
  if(route === 'questions') updateQuestionSelection();
}
function updateQuestionSelection() {
  $('#bulk').hidden = !selected.size;
  $('#selection-count').textContent = '已选 '+selected.size+' 条';
  const items = visibleQuestions(), count = items.filter(item=>selected.has(item.id)).length;
  $('#select-all').checked = items.length > 0 && count === items.length;
  $('#select-all').indeterminate = count > 0 && count < items.length;
}
function updateQuestionRows() {
  $('#question-rows').innerHTML = questionRows();
  $('#result-count').textContent = visibleQuestions().length+' 条问题';
  $('#page-count').textContent = '共 '+visibleQuestions().length+' 条 · 每页 20 条';
  updateQuestionSelection();
}
function drawer(kind, title, body) {
  $('#drawer-kind').textContent = kind;
  $('#drawer-body').innerHTML = '<span class="demo-tag">示例内容</span><h2 id="detail-title">'+escapeHTML(title)+'</h2>'+body;
  $('#detail').showModal();
}
function note(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(()=>{$('#toast').hidden = true;},4000);
}
function applyTheme() {
  document.body.dataset.theme = theme;
  const dark = theme === 'dark';
  $('#theme-toggle').setAttribute('aria-pressed',String(dark));
  $('#theme-toggle').setAttribute('aria-label',dark ? '切换为浅色模式' : '切换为深色模式');
  $('#theme-toggle').innerHTML = icon(dark ? 'sun' : 'moon')+'<span>'+(dark ? '浅色模式' : '深色模式')+'</span>';
}
$('#theme-toggle').onclick = ()=>{
  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  try {localStorage.setItem('geo-preview-theme',theme);} catch { /* Theme still works without storage. */ }
};
function deleteQuestion(id) {
  const question = questions.find(item=>item.id === Number(id));
  if(!question || question.deleted) return;
  pendingDelete = question.id;
  $('#delete-question-title').textContent = question.title;
  $('#delete-dialog').showModal();
}
$('#confirm-delete').onclick = ()=>{
  const question = questions.find(item=>item.id === pendingDelete);
  if(question){question.deleted = true;question.state = '停用';selected.delete(question.id);}
  $('#delete-dialog').close();
  pendingDelete = null;
  render();
  $('#main').focus({preventScroll:true});
  note('已移入回收站，可在回收站恢复。仅修改本次预览。');
};
function restoreQuestion(id) {
  const question = questions.find(item=>item.id === Number(id));
  if(!question) return;
  question.deleted = false;
  question.state = '停用';
  selected.delete(question.id);
  render();
  note('问题已恢复为停用，可按需启用。仅修改本次预览。');
}
function inspectChartPoint(id) {
  const [seriesIndex,pointIndex] = id.split(':').map(Number), platform = samplePlatforms[seriesIndex];
  const point = trendPoints(platform)[pointIndex];
  $('#chart-tooltip').textContent = platform+' · '+point.label+' · '+effectMetrics[chartMetric].label+' '+formatRate(point.value)+' · '+point.summary[chartMetric]+' / '+point.summary.valid+' 条有效回答';
}
function questionDetail(id) {
  const item = questions.find(question=>question.id === Number(id));
  if(!item) return;
  drawer('客户问题 / 详情',item.title,'<p>'+item.brand+' · 问题版本 v1</p><dl class="detail-meta"><dt>当前状态</dt><dd>'+status(item.state)+'</dd><dt>问题类型</dt><dd>'+item.kind+'</dd><dt>主题</dt><dd>'+item.topic+'</dd><dt>优先级</dt><dd>'+item.priority+'</dd><dt>问题来源</dt><dd>'+item.origin+'</dd></dl><h3>接下来</h3><p>可基于这条已保存问题选择体裁，再进入内容创作。采样使用问题的锁定版本。</p><h3>维护操作</h3><div class="actions">'+button('编辑问题','prototype-note')+button('查看历史版本','prototype-note')+'</div><h3>来源记录</h3><div class="source-box">此处呈现原始问法与来源说明。正式界面保留现有版本及来源追溯能力。</div>');
}
const handlers = {
  navigate:item=>{location.hash = item;},
  question:questionDetail,
  'question-view':()=>{questionView = questionView === 'trash' ? 'library' : 'trash';search = '';stateFilter = '';typeFilter = '';selected.clear();render();},
  'delete-question':deleteQuestion,
  'restore-question':restoreQuestion,
  'restore-selected':()=>{questions.filter(question=>selected.has(question.id)).forEach(question=>{question.deleted = false;question.state = '停用';});selected.clear();render();note('已恢复所选问题，保持停用状态。');},
  'chart-point':inspectChartPoint,
  'metric-definition':key=>drawer('效果总看板 / 指标口径',effectMetrics[key].label,'<p>'+effectMetrics[key].description+'</p><dl class="detail-meta"><dt>计算</dt><dd>'+effectMetrics[key].numerator+'回答数 ÷ 有效回答数 × 100%</dd><dt>统计范围</dt><dd>当前品牌、时间范围内的已核验样本</dd><dt>提及与推荐</dt><dd>使用自然问法样本，避免直接询问品牌导致偏高</dd><dt>变化</dt><dd>与前一个等长时间窗口比较，单位为百分点</dd></dl><div class="source-box">所有数值均由同一组示例回答计算。趋势描述观察到的变化，不能单独归因为 GEO 运营。</div>'),
  task:item=>{const task = work[Number(item)];drawer('任务 / 执行详情',task.title,'<p>'+task.brand+'</p><dl class="detail-meta"><dt>状态</dt><dd>'+status(task.state)+'</dd><dt>更新时间</dt><dd>'+task.time+'</dd><dt>下一步</dt><dd>'+task.note+'</dd></dl><h3>处理记录</h3><div class="source-box">在这里查看执行步骤、输入资料、结果附件和异常原因。人工操作保留明确的执行入口。</div>');},
  article:item=>{const article = articles[Number(item)];drawer('内容 / 稿件详情',article.title,'<p>'+article.brand+' · '+article.genre+'</p><dl class="detail-meta"><dt>创作状态</dt><dd>'+status(article.state)+'</dd><dt>更新于</dt><dd>'+article.time+'</dd><dt>执行工具</dt><dd>WorkBuddy</dd></dl><h3>内容与来源</h3><div class="source-box">完整编辑器承载正文、问题版本、事实来源和体裁提示词。正文在 WorkBuddy 审阅，GEO 保留任务与结果的关联。</div>');},
  create:item=>{const q = questions.find(record=>record.id === Number(item));drawer('内容创作 / 选择体裁',q.title,'<p>已保存问题 → 选择体裁 → 确认资料 → 创建写作任务</p><h3>选择文章体裁</h3><div class="settings-grid">'+['选型指南','采购答疑','场景方案','产品介绍','产品对比','行业科普'].map(genre=>button(genre,'genre',false,genre)).join('')+'</div><h3>资料范围</h3><div class="source-box">当前品牌的已确认资料及对应体裁知识库。选择后会展示任务输入预览。</div>');},
  genre:item=>note('已选择「'+item+'」。预览到此为止，未创建写作任务。'),
  expand:()=>drawer('客户问题 / 拓展工具','围绕真实业务拓展问题','<p>从品牌资料开始，按需补充采购角色、业务场景和关注点。候选经过人工确认后再入库。</p><h3>拓展流程</h3><div class="source-box">1. 核对品牌与真实业务<br>2. 选择场景与问题角度<br>3. 生成候选并编辑<br>4. 去重、确认来源后显式入库</div><h3>设计调整</h3><p>拓词工具按需打开，问题库始终保有完整阅读宽度。</p>'),
  'new-question':()=>drawer('客户问题 / 新增','记录一个真实客户问题','<p>正式界面会收集以下信息，保存后再选择创作或启用监测。</p><dl class="detail-meta"><dt>必填</dt><dd>所属品牌、客户实际问法</dd><dt>问题属性</dt><dd>类型、主题、优先级</dd><dt>来源</dt><dd>访谈、销售记录或其他可追溯说明</dd><dt>初始状态</dt><dd>停用；确认后再启用</dd></dl>'),
  sampling:()=>drawer('AI 监测 / 新建采样','确认监测范围','<p>问题范围 → 平台选择 → 输入与执行预览 → 明确确认后开始。</p><dl class="detail-meta"><dt>品牌范围</dt><dd>'+escapeHTML($('#brand').value)+'</dd><dt>已启用问题</dt><dd>'+scoped(questions).filter(q=>!q.deleted && q.state === '启用').length+' 条</dd><dt>默认平台</dt><dd>豆包；可多选 ChatGPT</dd><dt>DeepSeek</dt><dd>待实测，需明确识别其状态</dd><dt>执行前检查</dt><dd>浏览器连接、问题版本、会话模式、间隔</dd></dl><div class="source-box">这是设计预览，没有开始网页采样，也没有请求任何模型。</div>'),
  run:()=>drawer('AI 监测 / 回答与证据','本周采购问题监测','<p>按平台和核验状态浏览回答，打开原文、引用和采样证据。</p><dl class="detail-meta"><dt>采样来源</dt><dd>网页采样</dd><dt>会话模式</dt><dd>新会话 · 联网</dd><dt>已核验</dt><dd>'+summarizeSamples(sampleWindow()).valid+' 条</dd><dt>待核验</dt><dd>'+summarizeSamples(sampleWindow()).pending+' 条</dd></dl><h3>核验工作流</h3><div class="source-box">完整回答 → 观察时间与实际模型 → 真实引用 → 原文判定依据 → 保存核验。</div>'),
  metrics:()=>drawer('效果总看板 / 指标口径','用真实样本解释品牌表现','<p>仅汇总当前品牌、时间窗口和采样条件下的已核验回答。</p><dl class="detail-meta"><dt>品牌提及率</dt><dd>提及品牌的有效自然问法回答 / 有效自然问法回答</dd><dt>品牌推荐率</dt><dd>正向推荐品牌的有效自然问法回答 / 有效自然问法回答</dd><dt>自有信源引用率</dt><dd>引用自有网站的有效回答 / 全部有效回答</dd><dt>汇总规则</dt><dd>先汇总分子和分母，再计算比率，不平均各平台百分比</dd><dt>前期比较</dt><dd>前一个等长窗口，单位为百分点；数据不足时不展示变化</dd><dt>缺失样本</dt><dd>显示「— / 暂无有效样本」，不写作 0%</dd></dl><div class="source-box">示例回答均为自然问法。正式看板按实际问题类型区分分母，展示平台、采样方式和版本条件；不把观察到的变化自动归因为 GEO 运营。</div>'),
  publication:item=>drawer('发布 / 记录','发布结果与可见性','<p>当前记录：'+escapeHTML(item)+'</p><h3>分别记录每一步证据</h3><div class="source-box">平台回执<br>公开页面及正文一致性<br>搜索可见性<br>AI 引用证据<br>后续询盘与复测</div>'),
  environment:()=>drawer('设置 / 执行环境','执行环境与连接','<p>浏览器连接状态、WorkBuddy 交接目录、执行间隔与运行结果集中在这里。</p><div class="source-box">本原型没有检测本机环境。正式界面只展示真实返回的连接与运行状态。</div>'),
  'sample-settings':()=>handlers.environment(),
  setting:item=>drawer('工作区设置',item,'<p>沿用已有权限和业务规则，以分组表单维护当前配置。</p><div class="source-box">展示已保存配置、修改项和明确的保存结果。敏感字段不回显到普通页面。</div>'),
  'bulk-create':()=>note('已选择 '+selected.size+' 条问题。正式界面将预览任务范围，本次未创建任务。'),
  clear:()=>{selected.clear();updateQuestionRows();},
  'prototype-note':()=>note('这是操作位置预览，业务数据未修改。'),
};

document.addEventListener('click', event=>{
  const target = event.target.closest('button[data-action],button[data-chart-metric],circle[data-action]');
  if(!target) return;
  if(target.dataset.chartMetric) {
    chartMetric = target.dataset.chartMetric;
    render();
  } else handlers[target.dataset.action]?.(target.dataset.item);
});
document.addEventListener('input',event=>{
  if(event.target.id === 'search'){search = event.target.value;updateQuestionRows();}
  if(event.target.id === 'collection-search'){collectionQueries[route].search = event.target.value;refreshCollection?.();}
});
document.addEventListener('change',event=>{
  const target = event.target;
  if(target.id === 'dashboard-period'){dashboardDays = Number(target.value);render();}
  if(target.dataset.questionState){const question = questions.find(item=>item.id === Number(target.dataset.questionState));if(question && ['启用','停用'].includes(target.value)){question.state = target.value;updateQuestionRows();(document.querySelector('[data-question-state="'+question.id+'"]') || $('#state-filter')).focus();note('已'+question.state+'该问题。仅修改本次预览。');}}
  if(target.id === 'brand'){selected.clear();render();}
  if(target.id === 'state-filter'){stateFilter = target.value;updateQuestionRows();}
  if(target.id === 'type-filter'){typeFilter = target.value;updateQuestionRows();}
  if(target.id === 'collection-state'){collectionQueries[route].state = target.value;refreshCollection?.();}
  if(target.dataset.select){const id = Number(target.dataset.select);if(target.checked)selected.add(id);else selected.delete(id);target.closest('tr').classList.toggle('selected',target.checked);updateQuestionSelection();}
  if(target.id === 'select-all'){visibleQuestions().forEach(item=>{if(target.checked)selected.add(item.id);else selected.delete(item.id);});updateQuestionRows();}
});
document.addEventListener('pointerover',event=>{const point = event.target.closest('circle[data-item]');if(point)inspectChartPoint(point.dataset.item);});
document.addEventListener('focusin',event=>{const point = event.target.closest('circle[data-item]');if(point)inspectChartPoint(point.dataset.item);});
document.addEventListener('keydown',event=>{const point = event.target.closest('circle[data-item]');if(point && ['Enter',' '].includes(event.key)){event.preventDefault();inspectChartPoint(point.dataset.item);}});
$('#close').onclick = $('#done').onclick = ()=>$('#detail').close();
window.addEventListener('hashchange',()=>{
  if(location.hash === '#main'){$('#main').focus({preventScroll:true});return;}
  route = Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
  render();
  $('#main').focus({preventScroll:true});
});
route = Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
applyTheme();
render();
