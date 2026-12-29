import {appScript,appStyles} from '../assets.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
import {questionPage} from '../questions.mjs';

// Legacy candidates retain provenance but share the disabled operational view.
test('binary question filter is paginated and combines legacy candidates with disabled records',()=>{
 const s=C.openStore();try{
  const u=C.provisionUser(s,{username:'test-palette',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST'});
  for(const status of ['active','candidate','disabled'])C.saveQuestion(s,u,{brand_id:brand.id,text:'TEST '+status,kind:'information',status});
  const params=new URLSearchParams({enabled:'0',page_size:'1'}),first=questionPage(s,params);assert.equal(first.total,2);assert.equal(first.items.length,1);assert.notEqual(first.items[0].status,'active');
  params.set('page','2');const second=questionPage(s,params);assert.notEqual(first.items[0].id,second.items[0].id);
  assert.equal(questionPage(s,new URLSearchParams({enabled:'1'})).total,1);
  assert.equal(questionPage(s,new URLSearchParams({status:'disabled'})).total,1,'old status API remains exact');
  assert.throws(()=>questionPage(s,new URLSearchParams({enabled:'invalid'})),/enabled/);
  assert.equal(s.get("SELECT COUNT(*) n FROM questions WHERE status='candidate'").n,1,'view does not mutate history');
 }finally{s.close();}
});
function ui(){const nodes=new Map();const element=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){}});return nodes.get(key);};const context=vm.createContext({document:{querySelector:element,addEventListener(){}},fetch:async()=>({ok:false,json:async()=>({})}),location:{hash:''},setTimeout,clearTimeout,URLSearchParams});vm.runInContext(appScript,context);return context;}
test('every client-side searchable table renders an empty state, including automatic pagination',()=>{
 const context=ui();
 for(const expression of ["table(['标题'],Array.from({length:21},(_,i)=>['稿件 '+i]))", "table(['标题'],[['稿件']],false,{search:'搜索稿件'})"]){
  const html=vm.runInContext(expression,context);
  assert.match(html,/data-table-search/);assert.match(html,/data-table-empty hidden/);assert.match(html,/data-page-label role="status"/);
 }
 for(const expression of ["table(['标题'],Array.from({length:20},()=>['稿件']))", "table(['标题'],[['稿件']],true,{search:'搜索稿件'})"]){
  const html=vm.runInContext(expression,context);
  assert.doesNotMatch(html,/data-table-search|data-table-empty/);
 }
 assert.equal(vm.runInContext("table(['标题'],[],false,{empty:'业务空态'})",context),'业务空态');
});
test('client-side table search and review filters show zero results and restore pagination',()=>{
 const context=ui();
 const rows=Array.from({length:41},(_,i)=>({textContent:'稿件 '+i,dataset:{searchValue:i===40?'https://example.invalid/long-address':'',},hasAttribute:()=>i===40,hidden:false}));
 // A DOM stub exercises the actual event handlers with independent table controls.
 const control=()=>({hidden:false,disabled:false,value:'',checked:false,textContent:'',addEventListener(type,fn){this[type]=fn;}});
 const search=control(),review=control(),empty=control(),hint=control(),wrap=control(),prev=control(),next=control(),label=control();
 const selectors={'[data-table-search]':search,'[data-table-review]':review,'[data-table-empty]':empty,'[data-table-empty-hint]':hint,'.table-wrap':wrap,'[data-table-prev]':prev,'[data-table-next]':next,'[data-page-label]':label};
 const shell={querySelectorAll:()=>rows,querySelector:key=>selectors[key]};
 context.testRoot={querySelectorAll:()=>[shell]};vm.runInContext('initTables(testRoot)',context);
 const shown=()=>rows.filter(r=>!r.hidden);
 assert.equal(shown().length,20);assert.equal(label.textContent,'41 条 · 1/3');assert.equal(empty.hidden,true);
 next.onclick();assert.equal(label.textContent,'41 条 · 2/3');assert.equal(shown()[0],rows[20]);
 search.value='没有匹配项';search.input();assert.equal(shown().length,0);assert.equal(label.textContent,'0 条');assert.equal(empty.hidden,false);assert.equal(wrap.hidden,true);assert.equal(prev.hidden&&next.hidden,true);assert.match(hint.textContent,/清空搜索/);assert.equal(search.value,'没有匹配项');
 review.checked=true;review.change();assert.match(hint.textContent,/取消「只看待复核」/);
 search.value='long-address';search.input();assert.deepEqual(shown(),[rows[40]]);assert.equal(empty.hidden,true);assert.equal(wrap.hidden,false);assert.equal(label.textContent,'1 条');
 search.value='';review.checked=false;review.change();assert.equal(label.textContent,'41 条 · 1/3');assert.equal(shown()[0],rows[0]);assert.equal(next.hidden,false);
 for(const row of rows)row.hasAttribute=()=>false;
 review.checked=true;review.change();assert.equal(label.textContent,'0 条');assert.match(hint.textContent,/没有待复核记录/);
 review.checked=false;review.change();assert.equal(shown().length,20);assert.equal(empty.hidden,true);
});
test('business empty states distinguish missing records from server-side filtered questions',()=>{
 const context=ui();vm.runInContext(`user={role:'operator'};data={brands:[],articles:[],publications:[],inquiries:[],answers:[],questionPage:{items:[],total:0,page:1,page_size:20}}`,context);
 for(const [expression,copy] of [['articlesPanel()','暂无稿件'],['publicationPanel()','暂无发布记录'],['inquiriesPanel()','暂无询盘'],['samplingDetail()','暂无趋势对应的回答'],['questionResults()','还没有客户问题']]){
  assert.ok(vm.runInContext(expression,context).includes(copy),expression);
 }
 vm.runInContext("questionQuery.search='不匹配'",context);
 const filtered=vm.runInContext('questionLibrary()',context);assert.match(filtered,/没有符合条件的问题/);assert.match(filtered,/value="不匹配"/);assert.doesNotMatch(filtered,/class="collection-footer"/);
 vm.runInContext("questionQuery.search='';questionQuery.deleted='1'",context);assert.match(vm.runInContext('questionResults()',context),/回收站为空/);
});
test('dashboard weights numerators and denominators and excludes unverified answers from its trend',()=>{
 const context=ui();vm.runInContext(`data={metrics:[{platform:'One',natural_n:1,mention_n:1,recommend_n:1,valid:1,own_citation_n:1,pending:0},{platform:'Two',natural_n:9,mention_n:0,recommend_n:0,valid:9,own_citation_n:0,pending:2}],answers:[{brand_id:'A',observed_at:'2026-12-01T16:00:00Z',task_state:'succeeded',question_kind:'natural',classification:'positive'},{brand_id:'A',observed_at:'2026-12-01T16:00:00Z',task_state:'review_required',question_kind:'natural',classification:'none'},{brand_id:'A',observed_at:'2026-12-01T16:00:00Z',task_state:'succeeded',question_kind:'brand',classification:'none'}],report:{counts:{}},tasks:[],articles:[],brands:[{id:'A'}]}`,context);
 const html=vm.runInContext('overviewPage()',context);assert.match(html,/10%/);assert.doesNotMatch(html,/<strong>50%<\/strong>/);assert.match(html,/1 \/ 10 条有效自然回答/);assert.match(html,/<span>待核验<strong>2<\/strong><\/span>/);
 const trend=vm.runInContext('mentionTrend()',context);assert.match(trend,/2026-12-02/,'dates use Taipei boundaries');assert.match(trend,/100%/);assert.match(trend,/data-trend-note>1 \/ 1 条有效自然回答/);
 vm.runInContext(`brand='B'`,context);assert.match(vm.runInContext('mentionTrend()',context),/当前指标暂无已核验回答/);
 vm.runInContext(`data.metrics=[]`,context);assert.match(vm.runInContext('overviewPage()',context),/<strong>—<\/strong>/);assert.doesNotMatch(vm.runInContext('overviewPage()',context),/<strong>0%<\/strong>/);
});
test('question controls expose only enabled and disabled, including legacy candidate details',()=>{
 const context=ui();vm.runInContext(`user={role:'operator'};data={brands:[{id:'b',name:'TEST'}],questionPage:{items:[{id:'q',brand_id:'b',text:'TEST question',kind:'natural',status:'candidate'}],total:1,page:1,page_size:20}}`,context);
 const html=vm.runInContext('questionLibrary()',context);assert.match(html,/value="disabled" selected/);assert.doesNotMatch(html,/<option value="candidate"/);assert.match(html,/data-act="question-delete"/);
 vm.runInContext(`questionQuery.status='disabled'`,context);const params=new URLSearchParams(vm.runInContext('questionParams()',context));assert.equal(params.get('enabled'),'0');assert.equal(params.get('status'),null);
});

test('automatic results include pending answers, count an alias once and scope by brand and report dates',()=>{
 const context=ui();
 vm.runInContext(`brand='A';route='monitor';section='results';reportStart='2026-12-01';data.brands=[{id:'A',name:'Alpha',aliases:['Beta']}];`,context);
 const base={platform:'DeepSeek',brand_id:'A',task_state:'review_required',observed_at:'2026-12-02',answer_text:'ＢＥＴＡ beta',citations:[]};
 const rows=[base,{...base,answer_text:'其他',citations:[{url:'https://example.com'}]},{...base,brand_id:'B'},{...base,observed_at:'2026-11-30'}];
 context.samples=rows;
 const html=vm.runInContext('captureSummary(samples)',context);
 assert.match(html,/DeepSeek/);assert.match(html,/1 \/ 2（50%）/);assert.match(html,/1 \/ 2<\/td>/);
});

test('source analysis is embedded in brand performance and keeps evidence actions role-aware',()=>{
 const context=ui();
 const panel=vm.runInContext('sourcePanel([])',context);
 assert.match(panel,/AI 信源分析/);
 assert.match(panel,/data-dimension="page"/);
 assert.doesNotMatch(appScript,/source-view|api\('\/sources/);
 context.sample={items:[{id:'a',question:'<b>Q</b>',brand_id:'b',competitors:[],classification:'none',
  citations:[{title:'<img>',url:'javascript:alert(1)',owned:false}]}],page:1,page_size:20,total:1};
 const reviewer=vm.runInContext("user={role:'reviewer'};sourceEvidence(sample)",context);
 assert.match(reviewer,/answer-detail/);
 assert.match(reviewer,/&lt;img&gt;/);
 assert.doesNotMatch(reviewer,/opportunity-new|javascript:|<img>|<b>Q/);
 assert.match(vm.runInContext("user={role:'operator'};sourceEvidence(sample)",context),/opportunity-new/);
});

test('platform marks use local assets and preserve the original name or text-only fallback',async()=>{
 const context=ui(),s=C.openStore();
 try{
  const app=createApp(s);
  const assets=vm.runInContext(`platformMarks.flatMap(([file,aliases])=>aliases.map(label=>[file,label,platformLabel(label)]))`,context);
  for(const [file,label,html] of assets){
   const expected={'microsoft copilot':'Copilot','元宝搜索 + 混元':'腾讯元宝'}[label]??label;
   assert.ok(html.includes('<span>'+expected+'</span>'));
   assert.ok(html.includes('src="/platform-icons/'+file+'"'));
   assert.match(html,/alt="" aria-hidden="true"/);
   const response=await app(new Request('http://127.0.0.1/platform-icons/'+file));
   assert.equal(response.status,200);
   assert.equal(response.headers.get('Content-Type'),file.endsWith('.svg')?'image/svg+xml':'image/png');
   assert.ok((await response.arrayBuffer()).byteLength>0);
  }
  assert.match(vm.runInContext("platformLabel('ChatGPT','chatgpt')",context),/platform-mark-mono.*openai-chatgpt\.svg/);
  for(const [key,label,file] of [
   ['yuanbao','腾讯元宝','yuanbao-color.svg'],
   ['hunyuan','腾讯混元','hunyuan-color.svg'],
   ['qwen','千问','qwen.svg']
  ]){
   const html=vm.runInContext('platformLabel('+JSON.stringify(label)+','+JSON.stringify(key)+')',context);
   assert.ok(html.includes('class="platform-mark" src="/platform-icons/'+file+'"'));
   const response=await app(new Request('http://127.0.0.1/platform-icons/'+file));
   assert.equal(await response.text(),readFileSync(new URL('../public/platform-icons/'+file,import.meta.url),'utf8'));
  }
  for(const label of ['DeepSeek 其他','<New platform>']){
   assert.equal(vm.runInContext('platformLabel('+JSON.stringify(label)+')',context),label.replace('<','&lt;').replace('>','&gt;'));
  }
  for(const path of ['/platform-icons/missing.svg','/platform-icons/../index.html']){
   assert.equal((await app(new Request('http://127.0.0.1'+path))).status,404);
  }
 }finally{s.close();}
});

test('overview renders outcome metrics before raw capture table, uses — for missing ratios, and keeps semantic landmarks & CSS hygiene',()=>{
 const context=ui();
 vm.runInContext(`user={role:'admin'};data={metrics:[{platform:'Doubao',natural_n:2,mention_n:1,recommend_n:0,valid:2,own_citation_n:0,pending:1}],answers:[{brand_id:'A',platform:'Doubao',observed_at:'2026-12-01T16:00:00Z',task_state:'succeeded',question_kind:'natural',classification:'positive',answer_text:'Alpha',citations:[]}],report:{counts:{questions:1,approved_originals:0,published_originals:0,verified_publications:0,pending_tasks:0}},tasks:[],articles:[],brands:[{id:'A',name:'Alpha',aliases:[]}]}`,context);
 assert.equal(vm.runInContext('pct(null)',context),'—');
 const overview=vm.runInContext('overviewPage()',context);
 assert.match(overview,/class="overview-scope"/);
 assert.match(overview,/class="metric-defs"/);
 assert.ok(overview.indexOf('class="effect-metrics"')>0);
 assert.ok(overview.indexOf('class="effect-metrics"')<overview.indexOf('id="capture-summary"'),'KPI metrics must appear above raw capture table');
 const trend=vm.runInContext('mentionTrend()',context);
 assert.match(trend,/class="chart-readout"/);
 assert.match(trend,/class="chart-axis" aria-hidden="true"/);

 const indexHtml=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(indexHtml,/<main id="root" tabindex="-1"><\/main>/);
 assert.doesNotMatch(indexHtml,/nav-label/);
 assert.match(indexHtml,/<nav class="side-navigation"[^>]*>.*id="settings-link".*<\/nav>/);
 assert.match(indexHtml,/id="login-error"[^>]*role="alert"/);
 assert.match(indexHtml,/id="dialog-error"[^>]*role="alert"/);

 const css=appStyles;
 assert.doesNotMatch(css,/font-size:\s*(10|11)px/);
 assert.doesNotMatch(css,/transition:\s*all\b/);
});
