import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {appScript} from '../assets.mjs';

function workbench(){
 const document={querySelector:()=>({addEventListener(){}}),addEventListener(){}};
 const context=vm.createContext({document,fetch:async()=>({ok:false,json:async()=>({})}),location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams});
 const run=source=>vm.runInContext(source,context);
 run(appScript);
 return run;
}

test('model configuration uses the same row layout and offers Yuanbao Search directly after Hunyuan',()=>{
 const run=workbench();
 run("data.modelSettings={configs:[{id:'sonar',name:'Perplexity',provider:'perplexity',model:'sonar'}],default_id:'sonar',providers:[{id:'hunyuan',name:'腾讯混元'},{id:'perplexity',name:'Perplexity'}],yuanbao_search:{has_key:true}}");
 const markup=run('modelPanel()');
 assert.match(markup,/<ul class="model-list"[^>]*>.*Perplexity.*元宝搜索 API.*SearchPro.*data-act="yuanbao-search-settings".*<\/ul>/s);
 assert.doesNotMatch(markup,/<small>(?:已配置|未配置)<\/small>/);
 assert.deepEqual(JSON.parse(run('JSON.stringify(modelProviderOptions(true))')).map(([id])=>id),['hunyuan','yuanbao-search','perplexity']);
 assert.doesNotMatch(run('JSON.stringify(modelProviderOptions(false))'),/yuanbao-search/);
 run('data.modelSettings.yuanbao_search.has_key=false');
 assert.match(run('modelPanel()'),/元宝搜索 API.*配置元宝搜索/s);
});

test('daily metric changes chart and accessible data with the same denominator',()=>{
 const run=workbench();
 run("data.trend={points:[['2026-12-11',{n:4,mentions:3,recommendations:1}]],all_points:[['2026-12-11',{valid:8,own_citations:2,recommendations:5}]]}");
 assert.match(run('mentionTrend()'),/data-trend-value>75%/);
 const chart=run('trendMetric=1;mentionTrend()');
 assert.match(chart,/data-trend-value>25%/);
 assert.match(chart,/1 \/ 4/);
 assert.match(run('trendMetric=2;mentionTrend()'),/data-trend-note>2 \/ 8 条有效回答/);
 assert.match(run('trendMetric=3;mentionTrend()'),/data-trend-value>62.5%.*data-trend-note>5 \/ 8 条有效回答/);
 assert.equal((run('mentionTrend()').match(/data-act="trend-metric"/g)||[]).length,4);
});

test('platform selection scopes all trend metrics and their sampling detail',()=>{
 const run=workbench();
 run(`data.metrics=[{platform:'DeepSeek'},{platform:'豆包'}];
  data.trend={points:[['2026-12-11',{n:4,mentions:3,recommendations:1}]],
   platforms:{DeepSeek:{points:[['2026-12-11',{n:2,mentions:1,recommendations:1}]],
    all_points:[['2026-12-11',{valid:4,own_citations:1,recommendations:3}]]}}};
  data.answers=['DeepSeek','豆包'].map(platform=>({id:platform,platform,question:platform+' 的问题',
   brand_id:'brand',observed_at:'2026-12-11',task_state:'succeeded',question_kind:'natural',classification:'positive'}));`);
 assert.match(run('mentionTrend()'),/data-trend-value>75%/);
 run("trendPlatform='DeepSeek'");
 assert.match(run('platformEffects()'),/data-id="DeepSeek" aria-pressed="true" aria-controls="daily-trend"/);
 assert.match(run('mentionTrend()'),/role="status">.*DeepSeek.*data-trend-value>50%/s);
 assert.match(run('trendMetric=1;mentionTrend()'),/data-trend-value>50%/);
 assert.match(run('trendMetric=2;mentionTrend()'),/data-trend-value>25%/);
 assert.match(run('trendMetric=3;mentionTrend()'),/data-trend-value>75%/);
 assert.match(run('samplingDetail()'),/DeepSeek 的问题/);
 assert.doesNotMatch(run('samplingDetail()'),/豆包 的问题/);
 assert.match(run("trendPlatform='豆包';mentionTrend()"),/当前指标暂无已核验回答/);
 assert.match(run("trendPlatform='';trendMetric=0;mentionTrend()"),/data-trend-value>75%/);
});

test('overview period presets include today in Taipei and custom dates include both endpoints',()=>{
 const run=workbench();
 run("setReportPreset('7',new Date('2026-12-19T18:00:00Z'))");
 assert.equal(run('reportStart'), '2026-12-13T16:00:00.000Z');
 assert.equal(run('reportEnd'), '2026-12-20T15:59:59.999Z');
 run("setReportPreset('30',new Date('2026-12-19T18:00:00Z'))");
 assert.equal(run('reportStart'),'2026-11-20T16:00:00.000Z');
 run("setCustomReportDates('2026-12-01','2026-12-01')");
 assert.equal(run('reportStart'),'2026-11-30T16:00:00.000Z');
 assert.equal(run('reportEnd'),'2026-12-01T15:59:59.999Z');
 assert.match(run('overviewPeriodButtons()'),/data-id="custom" aria-pressed="true"/);
 assert.throws(()=>run("setCustomReportDates('2026-12-02','2026-12-01')"),/结束时间/);
 assert.equal(run('reportStart'),'2026-11-30T16:00:00.000Z');
});

test('run progress separates successes, errors and unprocessed work',()=>{
 const run=workbench();
 const bar=run('webRunProgress({counts:{succeeded:2,failed:1,queued:1},processed:3,total:4})');
 assert.match(bar,/run-succeeded" x="0" width="2"/);
 assert.match(bar,/run-failed" x="2" width="1"/);
 assert.match(bar,/aria-valuenow="3"/);
});

test('monitor retry actions appear only for editors and failed records',()=>{
 const run=workbench();
 run(`user={role:'operator'};const retryRun={id:'run',state:'completed',config:{platforms:['doubao']},created_at:'2026-12-20',counts:{failed:1,succeeded:1,queued:0,running:0},total:2,processed:2,units:[{id:'failed',state:'failed',question:'失败问题',platform:'doubao'},{id:'success',state:'succeeded',answer_id:'answer',question:'成功问题',platform:'doubao'}]};data.webMonitor={runs:[retryRun]}`);
 assert.match(run('webMonitorContent()'),/data-act="web-run-retry" data-id="run"/);
 assert.match(run('webRunContent(retryRun)'),/data-keep-dialog[^>]*data-act="web-unit-retry" data-id="failed"/);
 assert.doesNotMatch(run('webRunContent(retryRun)'),/data-act="web-unit-retry" data-id="success"/);
 run("user={role:'reviewer'}");
 assert.doesNotMatch(run('webMonitorContent()'),/web-run-retry/);
 assert.doesNotMatch(run('webRunContent(retryRun)'),/web-unit-retry/);
});

test('publishing and task shortcuts combine status groups with existing search',()=>{
 const run=workbench();
 run(`section='queue';publishingState.queue.status='pendingGroup';
 data.brands=[];data.taskQueue=['failed','review_required','waiting_human','outcome_unknown','succeeded'].map(state=>({state,title:state,mode:'manual',kind:'manual'}));
 taskQueueQuery.status='attention'`);
 assert.equal(run("publishingFiltered(['ready','planned','review'].map(state=>({state,channels:[]}))).length"),2);
 assert.equal(run('taskQueuePage().total'),4);
 assert.equal(run("taskQueueQuery.search='failed';taskQueuePage().total"),1);
});

test('page selection uses native mixed state and clear is available across lists',()=>{
 const run=workbench();
 run('const pageInput={};document.querySelector=()=>pageInput');
 for(const kind of ['task','question','publishing']){
  assert.match(run(`pageCheckbox('${kind}')`),new RegExp('data-'+kind+'-pick-page'));
  for(const [count,total,expected] of [[0,0,'false,false,true'],[1,2,'false,true,false'],[2,2,'true,false,false'],[0,2,'false,false,false']]){
   assert.equal(run(`syncPageCheckbox('${kind}',${count},${total});[pageInput.checked,pageInput.indeterminate,pageInput.disabled].join()`),expected);
  }
  assert.match(run(`selectionBar('${kind}','')`),new RegExp('data-act="'+kind+'-clear"'));
 }
});

test('toggling the current question page preserves other pages',()=>{
 const run=workbench();
 run("document.querySelectorAll=()=>[];data.questionPage={items:[{id:'here'}]};selectedQuestions.set('other',{});selectQuestionPage(true)");
 assert.match(run('questionSelectionActions()'),/1 条在其他页/);
 assert.equal(run("selectQuestionPage(false);[...selectedQuestions.keys()].join()"),'other');
});

test('overview palette scopes business results by brand and searches article bodies',()=>{
 const run=workbench();
 run(`brand='a';data=emptyDataSnapshot();
 data.articles=['a','b'].map(brand_id=>({brand_id,id:brand_id,title:'Title',body:'Example'}));
 data.tasks=[{id:'t',title:'Example',input:{brand_id:'b'}}];
 data.publications=[{id:'p',brand_id:'a',channel:'Example'}]`);
 assert.equal(run("commandMatches('example').map(i=>i.id).join()"),'a,p');
 assert.equal(run("commandMatches('任务中心')[0].page"),'tasks');
 assert.equal(run("commandMatches('').every(i=>!i.action)"),true);
});

test('command palette covers every tab, ranks model settings and respects roles',()=>{
 const run=workbench();
 run("user={role:'admin'}");
 for(const term of ['模型配置','默认模型','模型设置','API Key','配置模型','DeepSeek','model settings']){
  const item=run('commandNavigation('+JSON.stringify(term)+')[0]');
  assert.equal(item.page,'settings/system');
  assert.equal(item.title,'模型配置');
  assert.equal(item.target,'[data-panel-title="模型配置"]');
 }
 assert.equal(run("commandNavigation('添加模型 API')[0].target"),'@model-new');
 assert.ok(run("Object.entries(workbenchTabs).every(([key,tabs])=>tabs.every(([id,label])=>commandNavigation(label).some(item=>item.page===key+'/'+id)))"));
 assert.equal(run("commandNavigation('账号资源')[0].page"),'settings/resources');
 assert.equal(run("commandNavigation('监测设置')[0].target"),'@web-settings');
 run("user={role:'reviewer'}");
 assert.equal(run("commandNavigation('模型配置')[0].page"),'settings/system');
 assert.ok(run("commandFeatures().every(f=>!['@model-new','@user-new','@web-settings','@brand-edit'].includes(f.target))"));
});

test('row actions keep common controls inline and group destructive actions last',()=>{
 const run=workbench();
 const html=run(`rowActions('A < B',btn('提交结果','manual-receipt','a'),btn('删除','task-delete','a'),false,btn('领取','task-claim','a'))`);
 assert.match(html,/更多操作：A &lt; B/);
 const [inline,menu]=html.split('<div popover=');
 assert.match(inline,/manual-receipt/);
 assert.doesNotMatch(inline,/task-delete|task-claim/);
 assert.match(menu,/task-claim.*row-danger.*task-delete/);
 assert.doesNotMatch(run("rowActions('A',btn('查看','article-detail','a'),false)"),/row-more/);
 assert.equal(run("rowActions('A',false,'')"),'');
});

test('task overflow respects permissions and does not replace the task title link',()=>{
 const run=workbench();
 run("user={role:'admin'};const taskFixture={id:'id-1',kind:'manual',mode:'manual',state:'queued',title:'任务甲'}");
 assert.match(run('taskQueueRow(taskFixture)'),/task-detail.*manual-receipt.*row-more-menu.*task-delete/);
 run("user={role:'reviewer'}");
 assert.doesNotMatch(run('taskQueueRow(taskFixture)'),/task-delete|task-cancel|manual-receipt/);
});

test('brand overflow offers deletion to editors and returns to all brands after confirmation',async()=>{
 const run=workbench();
 run("user={role:'operator'};data=emptyDataSnapshot();data.brands=[{id:'a',name:'Brand <A>',aliases:[],competitors:[]}];brand='a'");
 const html=run('brandSettings()');
 assert.match(html,/row-danger.*brand-delete/);
 run("user={role:'reviewer'}");
 assert.doesNotMatch(run('brandSettings()'),/brand-delete/);
 run(`user={role:'operator'};let pendingDeletion,request;
  modal=(title,fields,handler)=>{pendingDeletion={title,fields,handler};};
  document.querySelector=()=>({focus(){}});
  fetch=async(path,options)=>{request={path,method:options.method};return {ok:true,json:async()=>({id:'a'})};};
  handlers['brand-delete']('a')`);
 assert.equal(run('pendingDeletion.title'),'删除品牌');
 assert.match(run('pendingDeletion.fields[0][3]'),/Brand &lt;A&gt;/);
 assert.equal(run('brand'),'a');
 assert.equal(run('request'),undefined);
 await run('pendingDeletion.handler()');
 assert.equal(run('request.path'),'/api/brands/a');
 assert.equal(run('request.method'),'DELETE');
 assert.equal(run('brand'),'');
});

test('all workspace headings expose search and every indexed feature resolves by its visible name',()=>{
 const run=workbench();
 run("data=emptyDataSnapshot();user={role:'admin'}");
 const pages=run("pageTitles.flatMap(([key])=>(pageSections[key]||['']).map(tab=>[key,tab]))");
 for(const [key,tab] of pages){
  const heading=run(`route='${key}';section='${tab}';route==='monitor'?monitorHeading():headingActions()`);
  assert.equal(heading.match(/class="command-trigger"/g)?.length,1,key+'/'+tab);
 }
 const entries=run('commandFeatures()');
 for(const f of entries){
  const results=run('commandNavigation('+JSON.stringify(f.title)+')');
  assert.ok(results.some(r=>r.page===f.page&&r.title===f.title&&r.target),f.title);
  if(f.target.startsWith('@')){
   const action=f.target.slice(1).split(/[:#]/)[0];
   assert.equal(run('typeof handlers['+JSON.stringify(action)+']'),'function',action);
  }
 }
});

test('search points to the current dashboard, nested controls and permission-gated forms',()=>{
 const run=workbench();
 run("user={role:'admin'};data=emptyDataSnapshot()");
 for(const [name,target] of [
  ['设置时间范围','@report-preset:custom'],['品牌表现趋势','#overview-performance-title'],
  ['各 AI 平台表现','#overview-platform-title'],['自然推荐率','[data-act="trend-metric"][data-id="1"]'],
  ['网页端跨平台并发数','@web-settings#web_concurrency'],['历史批次','@scene-history'],
  ['版本历史','@writing-templates#writing-history'],['批量回执预览','evidence:receipts'],
  ['下载 JSON','[data-act="report-json"]'],['核验发布','[data-act="publication-verify"]']
 ])assert.equal(run('commandNavigation('+JSON.stringify(name)+')[0].target'),target,name);
 run("user={role:'reviewer'}");
 assert.ok(run("commandFeatures().every(f=>!/^@(model-new|web-settings|web-start|workbuddy-weekly-new)/.test(f.target))"));
 run("user={role:'operator'}");
 assert.ok(run("commandFeatures().every(f=>!['核验发布','复核回答','添加用户','修改模型 API'].includes(f.title))"));
});

test('shared pagination places count after records and exposes consistent page boundaries',()=>{
 const run=workbench();
 const html=run("table(['标题'],Array.from({length:21},(_,i)=>['记录 '+i]))");
 assert.ok(html.indexOf('list-toolbar')<html.indexOf('<table>'));
 assert.ok(html.indexOf('list-pagination')>html.indexOf('</table>'));
 assert.match(html,/21 条 · 1\/2/);
 assert.match(html,/data-table-prev disabled/);
 assert.doesNotMatch(html,/data-table-next disabled/);
 const single=run("listPagination(1,1,1,'data-act=\"prev\"','data-act=\"next\"')");
 assert.match(single,/data-act="prev" hidden disabled/);
 assert.match(single,/data-act="next" hidden disabled/);
 assert.match(run("listPagination(21,2,2,'data-act=\"prev\"','data-act=\"next\"')"),/data-act="next" disabled/);
});

test('adjustable pagination starts at ten and keeps the twenty-row choice on a single page',()=>{
 const run=workbench();
 const html=run("table(['标题'],Array.from({length:11},(_,i)=>['记录 '+i]),false,{adjustable:true})");
 assert.match(html,/<tr hidden><td data-label="标题">记录 10/);
 assert.match(html,/第 1–10 条，共 11 条/);
 assert.match(html,/<option value="10" selected>每页 10 条/);
 const expanded=run("listPagination(11,1,1,'data-prev','data-next','','',20)");
 assert.match(expanded,/<span data-page-size-field>/);
 assert.match(expanded,/<option value="20" selected>每页 20 条/);
 assert.match(expanded,/data-next hidden disabled/);
 assert.match(run("listPagination(10,1,1,'data-prev','data-next','','',10)"),/<span data-page-size-field hidden>/);
 assert.equal(run("new URLSearchParams(answerParams()).get('page_size')"),'10');
});

test('template management uses the shared menu and treats removal of a type as an ordinary action',async()=>{
 const run=workbench();
 run(`user={role:'admin'};let openedTemplate;
  fetch=async()=>({ok:true,json:async()=>({active:{name:'TEST',version:'1',genres:[{id:'a',name:'模板甲',description:'甲'},{id:'b',name:'模板乙',description:'乙'}]},knowledge_catalog:[],versions:[]})});
  view=(title,html)=>{openedTemplate=html;}`);
 await run("handlers['writing-templates']()");
 const html=run('openedTemplate');
 assert.match(html,/更多操作：模板甲/);
 assert.match(html,/row-more-menu.*writing-method.*writing-genre-edit.*writing-genre-delete/);
 assert.doesNotMatch(html,/row-danger/);
});

test('report filters and metric names are shared, and empty review states are omitted',()=>{
 const run=workbench();
 run("user={role:'admin'};data=emptyDataSnapshot();data.answerPage={items:[],total:36,brand_total:36,pending:0,page:1,page_size:20};data.report.metrics=[];setReportPreset('all')");
 assert.equal(run('overviewPeriodLabel()'),'全部时间');
 assert.match(run('overviewPeriodButtons()'),/data-id="all" aria-pressed="true"/);
 assert.match(run('monitorScorecard([])'),/自然推荐率.*自有来源引用率/);
 assert.doesNotMatch(run('monitorScorecard([])'),/待复核/);
 assert.match(run('monitorAnswerLibrary()'),/class="table-status" hidden/);
 assert.doesNotMatch(run('samplingDetail()'),/待复核回答 · 尚未计入趋势/);
 run('data.answerPage.pending=1');
 assert.doesNotMatch(run('monitorAnswerLibrary()'),/class="table-status" hidden/);
 assert.match(run('monitorAnswerLibrary()'),/1 条待复核/);
 assert.doesNotMatch(run("captureSummaryTable([['平台',1,'0 / 1','0 / 1','0 / 1','—',0]])"),/需人工复核/);
 assert.match(run("captureSummaryTable([['平台',1,'0 / 1','0 / 1','0 / 1','—',1]])"),/需人工复核/);
});

test('global search refreshes on IME commit without another key and ignores duplicate final input',()=>{
 const run=workbench();
 run(`const listeners={},field={value:'',addEventListener(type,fn){listeners[type]=fn;}};
  const queries=[];
  bindCommandInput(field,()=>queries.push(field.value));
  field.value='moxing';listeners.input({isComposing:true});
  field.value='模型配置';listeners.input({isComposing:true});`);
 assert.equal(run('queries.length'),0);
 run('listeners.compositionend()');
 assert.equal(run('queries.join()'),'模型配置');
 run(`listeners.input({isComposing:false});
  field.value='账号资源';listeners.compositionend();
  field.value='账号资';listeners.input({isComposing:false});
  field.value='';listeners.input({isComposing:false})`);
 assert.equal(run('JSON.stringify(queries)'),JSON.stringify(['模型配置','账号资源','账号资','']));
});

test('search clear restores focus and dispatches one bubbling input without submitting',()=>{
 const run=workbench();
 assert.match(run("searchField('搜索问题')"),/type="button" class="search-clear" aria-label="清空搜索"/);
 run(`class Event{constructor(type,options){this.type=type;this.bubbles=options.bubbles;}}
 const events=[],input={value:'问题',focus(){events.push('focus')},
  dispatchEvent(e){events.push(e.type+':'+e.bubbles+':'+this.value)}};
 clearSearch(input);clearSearch(input);
 input.value='保留';input.disabled=true;clearSearch(input);`);
 assert.equal(run('events.join()'),'focus,input:true:');
 assert.equal(run('input.value'),'保留');
});

test('report date fields clear the range error on either endpoint and allow one-sided ranges',()=>{
 const run=workbench();
 run(`const startDate={value:'2026-12-02'},endDate={value:'2026-12-01',setCustomValidity(message){this.error=message}};
 document.querySelector=s=>s.includes('name="start"')?startDate:s.includes('name="end"')?endDate:s.includes('aria-errormessage')?null:{};
 modal=()=>{};
 handlers['report-period']();endDate.oninput();`);
 assert.match(run('endDate.error'),/结束时间/);
 assert.equal(run("startDate.value=endDate.value;startDate.oninput();endDate.error"),'');
 assert.equal(run("endDate.value='';endDate.oninput();endDate.error"),'');
});

test('dialog ignores duplicate submits and an earlier completion cannot close a replacement',async()=>{
 const listeners={},attrs=new Set();
 const submit={disabled:false,setAttribute:k=>attrs.add(k),hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k)};
 const dialog={open:true,close(){this.open=false;}};
 const form={addEventListener(type,fn){listeners[type]=fn;}};
 const document={addEventListener(){},querySelector:s=>s.includes('aria-errormessage')?null:
  ({'#dialog-form':form,'#submit':submit,'#dialog':dialog}[s]||{addEventListener(){}})};
 const context=vm.createContext({document,fetch:async()=>({ok:false,json:async()=>({})}),location:{hash:''},
  setTimeout,clearTimeout,URL,URLSearchParams,FormData});
 vm.runInContext(appScript+`
 let calls=0,finish;
 formHandler=()=>{calls++;return new Promise(resolve=>finish=resolve)};`,context);
 const event={preventDefault(){}};
 const pending=listeners.submit(event);
 assert.ok(attrs.has('aria-busy'));
 submit.disabled=false;
 await listeners.submit(event);
 assert.equal(vm.runInContext('calls',context),1);
 vm.runInContext('dialogRevision++;finish()',context);
 await pending;
 assert.ok(dialog.open);
 assert.ok(attrs.has('aria-busy'));
});

test('draft delivery controls follow editor permissions and keep cancellations in the row menu',()=>{
 const run=workbench();
 for(const action of ['media-unbind','media-cancel']){
  assert.match(run("rowActions('测试',btn('取消','"+action+"','job'))"),new RegExp('row-danger.*'+action));
 }
 run("section='queue';data={articles:[],localDrafts:[],publishedUrls:[],publications:[]};user={role:'reviewer'}");
 assert.doesNotMatch(run('publishingPage()'),/media-settings|media-batch/);
 assert.match(run("user.role='operator';publishingPage()"),/media-settings.*media-batch/);
});
test('weekly schedule removal is the final row menu action and is available to admins only',()=>{
 const run=workbench();
 run("user={role:'admin'};const plan={id:'default',config:{enabled:true,name:'每周例行写作',weekday:'Mon',time:'10:00',timezone:'Asia/Taipei',account_ids:[]},batches:[]}");
 const html=run('weeklyPlanRow(plan)');
 assert.match(html,/workbuddy-weekly-settings.*aria-label="更多操作：每周例行写作".*row-more-menu.*workbuddy-weekly-toggle.*row-danger.*workbuddy-weekly-delete" data-id="default"/);
 for(const role of ['operator','reviewer','viewer']){
  assert.doesNotMatch(run("user.role='"+role+"';weeklyPlanRow(plan)"),/row-more|workbuddy-weekly-/);
 }
});

test('MediaSync groups per source version and brand and excludes previously attempted accounts',()=>{
 const run=workbench();
 run(`const mediaFixture={targets:['1','2','3'].map(id=>({id,brand_id:'a'})).concat({id:'4',brand_id:'b'}),
 jobs:[['a','1','1','saved'],['a','1','2','failed'],['a','2','1','unknown'],['b','1','4','queued']].map(([brand_id,revision,target_id,state])=>({brand_id,revision,target_id,state,source_id:'doc'}))}`);
 assert.equal(run('mediaGroups(mediaFixture).length'),3);
 assert.equal(run("brand='a';mediaGroups(mediaFixture).length"),2);
 assert.equal(run('mediaGroups(mediaFixture)[0].missing.map(t=>t.id).join()'),'3');
 assert.equal(run('mediaGroups(mediaFixture)[1].missing.map(t=>t.id).join()'),'2,3');
});

test('comparison, prompt trial and duplicate notices use shared controls and escape untrusted values',()=>{
 const run=workbench();
 run("user={role:'admin'};data={brands:[{id:'a',name:'Brand',competitors:['Peer']}]};const peers=[{brand_id:'a',platform:'web',natural_n:2,competitors:{Peer:{known:1,mentioned:1,recommended:1,gaps:1}}}]");
 const html=run("competitorPanel(peers)");
 assert.match(html,/peer-samples/);
 assert.match(html,/list-toolbar[^>]*>.*data-table-search.*id="peer-platform"/);
 assert.match(html,/<span>本品牌<\/span><strong>0%<\/strong>.*<span>竞品<\/span><strong>100%<\/strong>/);
 assert.match(html,/可比回答"><strong>1 条<\/strong><small class="monitor-meta">未评 1 条/);
 assert.match(run("competitorRows(peers,'other')"),/暂无竞品数据/);
 const unrated=run("competitorRows([{...peers[0],competitors:{}}],'web')");
 assert.match(unrated,/<span>本品牌<\/span><strong>—<\/strong>/);
 assert.doesNotMatch(unrated,/<meter|data-act="peer-samples"/);
 assert.match(run("previewControls()"),/测试提示词/);
 assert.match(run("duplicateNotice({matches:[{source:'x',title:'<test>',channel:'url',score:94,state:'batch'}]})"),/\&lt;test\&gt;/);
 assert.doesNotMatch(run("duplicateNotice({matches:[{source:'x',url:'javascript:alert(1)',title:'test',channel:'url',score:null,state:'registered'}]})"),/href=/);
});

test('folder imports expose draft actions only and respect the editor role',()=>{
 const run=workbench();
 run("section='queue';data={brands:[{id:'b',name:'测试'}],articles:[],localDrafts:[{id:'m',brand_id:'b',title:'测试导入',covers:['cover'],imported:true}],publishedUrls:[],publications:[]};user={role:'reviewer'}");
 assert.doesNotMatch(run('publishingPage()'),/markdown-import|media-send|publishing-create/);
 const html=run("user.role='operator';publishingPage()");
 assert.match(html,/markdown-import.*已匹配封面.*media-send/);
 assert.doesNotMatch(html,/data-act="publishing-create"/);
});

test('all recommendations include information-only platforms and drill down without changing natural samples',()=>{
 const run=workbench();
 run(`data=emptyDataSnapshot(); data.brands=[{id:'a',name:'Alpha'}];
 data.metrics=[{platform:'DeepSeek',source_type:'api',valid:2,all_recommend_n:1,natural_n:0}];
 data.answers=[{brand_id:'a',platform:'DeepSeek',source_type:'api',id:'a1',question:'Which tool?',question_kind:'information',classification:'positive',task_state:'succeeded',observed_at:'2026-12-01T02:00:00Z'}]`);
 for(const expr of ['monitorScorecard(data.metrics)','platformEffects()','monitorPlatformChart(data.metrics)']){
  assert.match(run(expr),/全部推荐率.*50%.*1 \/ 2/);
 }
 assert.match(run('trendMetric=3;samplingDetail()'),/Which tool.*信息类问题.*正向推荐.*API/);
 assert.doesNotMatch(run('trendMetric=1;samplingDetail()'),/Which tool/);
});
