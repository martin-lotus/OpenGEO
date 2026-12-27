function sourcePanel(rows){
 const platforms=new Set(),questions=new Map();
 for(const r of rows){
  if(!r.valid)continue;
  platforms.add(r.platform);
  const label=(brand?'':name(r.brand_id)+' · ')+r.question+' · v'+r.question_version;
  questions.set(JSON.stringify([r.question_id,r.question_version]),label);
 }
 const select=(key,label,options)=>selectField('<select data-source-'+key+' aria-label="'+esc(label)+'"><option value="">'+text(label)+'</option>'+
  options.map(([v,n])=>'<option value="'+esc(v)+'"'+(key==='focus'?'':' translate="no"')+'>'+text(n)+'</option>').join('')+'</select>');
 const controls='<div class="segmented" role="group" aria-label="信源维度">'+
  '<button type="button" data-dimension="domain" aria-pressed="true">按域名</button>'+
  '<button type="button" data-dimension="page" aria-pressed="false">按页面</button></div>';
 const filters='<div class="list-toolbar">'+searchField('搜索域名','data-source-search')+
  select('platform','全部平台',[...platforms].sort().map(p=>[p,platformDisplayName(p)]))+
  select('question','全部问题',[...questions])+
  select('focus','全部信源',[['gap','自然回答均未提及品牌'],['competitor','回答推荐了竞品'],['owned','含自有页面'],['negative','出现负面提及']])+'</div>';
 return monitorPanel('AI 信源分析','<div id="source-analysis">'+filters+'<div id="source-results" class="monitor-record-list" aria-busy="true"></div></div>',controls,
  '覆盖率按引用该信源的回答数除以全部有效回答数计算。同一回答内去重，提及和推荐只看自然问题。');
}

function sourcePager(result,adjustable=false){
 return listPagination(result.total,result.page,Math.max(1,Math.ceil(result.total/result.page_size)),
  'data-source-page="'+(result.page-1)+'"','data-source-page="'+(result.page+1)+'"','','',adjustable?result.page_size:undefined);
}
function sourcePageLink(url,title){
 const href=safeHttpUrl(url),label=text(title||url);
 return href?'<a translate="no" target="_blank" rel="noopener noreferrer" href="'+esc(href)+'" title="'+esc(url)+'">'+label+'</a>':label;
}
function sourceResults(r,dimension){
 const byPage=dimension==='page';
 const totals=[['有效回答',r.verified],['有引用的回答',r.cited],['域名数',r.domains],['页面数',r.pages],['引用自有页面的回答',r.owned]];
 const summary='<dl class="source-totals" role="status">'+totals.map(([k,n])=>'<div><dt>'+text(k)+'</dt><dd>'+n+'</dd></div>').join('')+'</dl>';
 const empty=!r.verified?monitorEmpty('暂无有效回答','请调整范围，或先采集并核验回答。'):
  !r.cited?monitorEmpty('暂无引用链接','当前有效回答没有记录引用链接。可在采集与回答中核对原文。'):
  monitorEmpty('没有符合条件的信源','请更换关键词或调整信源筛选。');
 const headers=[byPage?'引用页面':'信源域名','覆盖回答','品牌提及','正向推荐','自有引用','操作'];
 const rows=r.items.map(g=>[
  '<strong class="source-name" translate="no">'+(byPage?sourcePageLink(g.key,g.title):text(g.key))+'</strong>'+
  '<small class="monitor-meta">'+(byPage?text(g.domain):text(uiText('页面数'))+' '+g.page_count)+' · '+text(uiText('最近引用'))+' '+text(dayKey(g.latest))+'</small>',
  '<strong>'+g.answers+'</strong><small class="monitor-meta">'+reportRate(g.answers,r.verified)+'</small>',
  (g.natural?g.mentions+' / '+g.natural:'—')+(g.negative?'<small class="monitor-meta">'+text(uiText('负面提及'))+' '+g.negative+'</small>':''),
  (g.natural?g.recommendations+' / '+g.natural:'—')+(g.competitor_hits?'<small class="monitor-meta">'+text(uiText('推荐竞品'))+' '+g.competitor_hits+'</small>':''),
  g.owned+' / '+g.answers,
  rowActions(g.key,'<button type="button" aria-label="'+esc(uiText('查看样本')+' · '+(byPage?g.title||g.key:g.key))+'" data-source-target="'+esc(g.key)+'">查看样本</button>')
 ]);
 return summary+table(headers,rows,true,{empty})+(r.total?sourcePager(r,true):'');
}
function sourceEvidence(r){
 const list=r.items.map(a=>{
  const peers=a.competitors.filter(c=>c.classification==='positive').map(c=>c.name);
  return '<article><strong translate="no">'+text(a.question)+'</strong>'+
   '<small class="monitor-meta" translate="no">'+text([name(a.brand_id),'v'+a.question_version,platformDisplayName(a.platform),uiText(monitorSource(a.source_type)),dt(a.observed_at)].join(' · '))+'</small>'+
   '<p>'+monitorAnswerStatus(a)+(peers.length?' · '+text(uiText('回答推荐的竞品'))+' <span translate="no">'+text(peers.join('、'))+'</span>':'')+'</p>'+
   '<ul>'+a.citations.map(c=>'<li>'+sourcePageLink(c.url,c.title)+(c.owned?' '+monitorTag('自有页面'):'')+'</li>').join('')+'</ul>'+
   rowActions(a.question,btn('查看回答','answer-detail',a.id),isEdit()&&btn('据此创作','opportunity-new',a.id))+'</article>';
 }).join('');
 return list?list+sourcePager(r):monitorEmpty('暂无有效回答','请刷新品牌表现，重新查看信源。');
}

function bindSourceAnalysis(){
 const panel=$('#source-analysis')?.closest?.('.monitor-panel');
 if(!panel)return;
 const find=selector=>panel.querySelector(selector);
 const results=find('#source-results'),search=find('[data-source-search]');
 const platform=find('[data-source-platform]'),question=find('[data-source-question]'),focus=find('[data-source-focus]');
 const searches={domain:'',page:''};
 let dimension='domain',timer,pageSize=listPageSizes[0];
 const base={brand_id:brand,start:reportStart,end:reportEnd};
 function scope(){
  const [question_id,question_version]=JSON.parse(question.value||'["",""]');
  return {...base,platform:platform.value,question_id,question_version,dimension};
 }
 function loader(container){
  let sequence=0;
  async function loadPage(params,renderRows,page=1,restoreSizeFocus=false){
   const current=++sequence;
   container.setAttribute('aria-busy','true');
   container.innerHTML='<p class="muted" role="status">正在读取信源…</p>';
   try{
    const result=await api('/answers/source-analysis?'+new URLSearchParams({...params,page}));
    if(current!==sequence||!container.isConnected)return;
    container.innerHTML=renderRows(result);
    for(const button of container.querySelectorAll('[data-source-page]'))button.onclick=()=>{
     loadPage(params,renderRows,Number(button.dataset.sourcePage));
     container.focus({preventScroll:true});container.scrollIntoView({block:'nearest'});
    };
    const size=container.querySelector('[data-page-size]');
    if(size){
     size.onchange=()=>{
      pageSize=Number(size.value);
      container.focus({preventScroll:true});
      loadPage({...params,page_size:pageSize},renderRows,1,true);
     };
     if(restoreSizeFocus&&document.activeElement===container&&!size.closest('[hidden]'))size.focus();
    }
   }catch(e){
    if(current!==sequence||!container.isConnected)return;
    container.innerHTML='<p role="alert">'+text(uiText('信源读取失败'))+' · '+text(uiText(e.message))+'</p><button type="button" data-source-retry>重试</button>';
    container.querySelector('[data-source-retry]').onclick=()=>loadPage(params,renderRows,page);
   }finally{if(current===sequence)container.setAttribute('aria-busy','false');}
  }
  container.tabIndex=-1;
  return loadPage;
 }
 const load=loader(results);
 function refresh(){
  clearTimeout(timer);
  if(panel.isConnected)load({...scope(),focus:focus.value||'all',search:search.value,page_size:pageSize},r=>sourceResults(r,dimension));
 }
 for(const el of [platform,question,focus])el.onchange=refresh;
 search.oninput=()=>{clearTimeout(timer);timer=setTimeout(refresh,200);};
 const buttons=panel.querySelectorAll('[data-dimension]');
 for(const button of buttons)button.onclick=()=>{
  if(button.dataset.dimension===dimension)return;
  searches[dimension]=search.value;
  dimension=button.dataset.dimension;
  search.value=searches[dimension];
  search.placeholder=uiText(dimension==='page'?'搜索页面标题或网址':'搜索域名');
  search.setAttribute('aria-label',search.placeholder);
  for(const option of buttons)option.setAttribute('aria-pressed',String(option===button));
  refresh();
 };
 results.addEventListener('click',event=>{
  const target=event.target.closest('[data-source-target]')?.dataset.sourceTarget;
  if(!target)return;
  const context=[brand?name(brand):uiText('全部品牌'),overviewPeriodLabel(),platform.value,question.value&&question.selectedOptions[0].text].filter(Boolean);
  view('信源样本','<div class="source-context" translate="no"><strong>'+text(target)+'</strong><p>'+text(context.join(' · '))+'</p></div>'+
   '<p class="muted">品牌和竞品评价来自 AI 回答，不能据此判断网页的立场。</p><div id="source-evidence"></div>');
  loader($('#source-evidence'))({...scope(),target},sourceEvidence);
 });
 refresh();
}
