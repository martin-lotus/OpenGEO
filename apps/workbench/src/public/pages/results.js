function monitorScorecard(rows){
 const {mention_n,recommend_n,natural_n,own_citation_n,valid,pending}=effectTotals(rows);
 const metrics=[
  [trendMetrics[0].label,reportRate(mention_n,natural_n),mention_n+' / '+natural_n+' 条有效自然回答'],
  [trendMetrics[1].label,reportRate(recommend_n,natural_n),recommend_n+' / '+natural_n+' 条有效自然回答'],
  [trendMetrics[2].label,reportRate(own_citation_n,valid),own_citation_n+' / '+valid+' 条有效回答'],
  ['有效回答',valid,pending?pending+' 条待复核':'']
 ];
 return '<dl class="monitor-metrics">'+metrics.map(([label,value,note])=>'<div><dt>'+label+'</dt><dd>'+text(value)+
  (note?'<small>'+text(note)+'</small>':'')+'</dd></div>').join('')+'</dl>';
}
function monitorPlatformChart(rows){
 const groups=new Map();
 for(const row of rows){
  const key=JSON.stringify([row.platform,row.source_type]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 const summary=[...groups.values()].map(group=>({...effectTotals(group),platform:group[0].platform,source:group[0].source_type}))
  .filter(row=>row.natural_n>0).sort((a,b)=>b.natural_n-a.natural_n||a.platform.localeCompare(b.platform));
 if(!summary.length)return monitorEmpty('还没有可对比的平台数据','采集并核验不带品牌名的采购问题后，这里会显示提及率和推荐率。');
 return '<div class="monitor-chart-key"><span>提及品牌</span><span>推荐品牌</span></div><ul class="monitor-platforms">'+summary.map(row=>{
  const bars=[['提及品牌',row.mention_n],['推荐品牌',row.recommend_n]].map(([label,n],i)=>'<div class="monitor-bar">'+
   '<meter class="'+(i?'recommend':'mention')+'" min="0" max="'+row.natural_n+'" value="'+n+'" aria-label="'+label+
   '" aria-valuetext="'+n+' / '+row.natural_n+' 条（'+reportRate(n,row.natural_n)+'）"></meter>'+
   '<span aria-hidden="true">'+reportRate(n,row.natural_n)+'</span></div>').join('');
  return '<li><div><strong>'+platformLabel(row.platform)+'</strong><small class="monitor-meta">'+text(monitorSource(row.source))+
   ' · '+row.natural_n+' 条</small></div><div>'+bars+'</div></li>';
 }).join('')+'</ul>';
}
const gapKey=row=>JSON.stringify([row.brand_id,row.question_id,row.question_version,row.platform,row.source_type]);
function monitorGapTable(rows){
 const groups=new Map();
 for(const row of rows){
  if(!row.natural_n)continue;
  const key=gapKey(row);
  if(!groups.has(key))groups.set(key,{row,n:0,mentions:0,recommendations:0});
  const group=groups.get(key);
  group.n+=row.natural_n;group.mentions+=row.mention_n;group.recommendations+=row.recommend_n;
 }
 const gaps=[...groups.entries()].filter(([,group])=>!group.recommendations)
  .sort(([,a],[,b])=>Number(a.mentions>0)-Number(b.mentions>0)||b.n-a.n);
 return '<div class="monitor-record-list">'+table(['客户问题','平台与来源','样本结果','已核验','操作'],gaps.map(([key,{row,n,mentions}])=>[
  '<strong translate="no">'+text(row.question)+'</strong><small class="monitor-meta">'+text(name(row.brand_id))+' · 问题版本 '+text(row.question_version)+'</small>',
  text(platformDisplayName(row.platform))+'<small class="monitor-meta">'+text(monitorSource(row.source_type))+'</small>',
  monitorTag(mentions?'有提及，未推荐':'未提及','waiting'),n+' 条',btn('查看样本','monitor-gap',key)
 ]),false,{search:'搜索问题、品牌或平台',adjustable:true,empty:monitorEmpty(groups.size?'当前样本未发现这类问题':'还没有已核验的自然问题回答',
  groups.size?'在当前时间内，每组问题和平台至少有一次正向推荐。':'完成监测和核验后，这里会列出尚未获得推荐的问题。')})+'</div>';
}
async function monitorGapDetail(key){
 const [brandId,questionId,questionVersion,platform,sourceType]=JSON.parse(key);
 const params=new URLSearchParams({view:'summary',brand_id:brandId,question_id:questionId,question_version:String(questionVersion),platform,source_type:sourceType,...(reportStart?{start:reportStart}:{}),...(reportEnd?{end:reportEnd}:{})});
 const rows=(await api('/answers?'+params)).filter(isTrendAnswer);
 view('问题样本',rows.length?'<p class="monitor-form-note" translate="no">'+text(rows[0].question)+'</p>'+
  table(['时间','品牌表现','回答摘要','操作'],rows.map(a=>[
   text(dt(a.observed_at)),monitorAnswerStatus(a),text(short(a.answer_excerpt??a.answer_text,160)),
   rowActions(a.question,btn('查看回答','answer-detail',a.id),isEdit()&&btn('据此创作','opportunity-new',a.id))
  ])):monitorEmpty('没有找到对应回答','请刷新页面，再从问题列表打开样本。'));
}
handlers['monitor-gap']=monitorGapDetail;
function monitorRetests(){
 const campaigns=data.campaigns.filter(c=>!brand||by('batches',c.baseline_batch_id)?.brand_id===brand);
 const comparisons=data.report.comparisons.flatMap(c=>c.pairs.map(p=>[
  text(p.question),text(platformDisplayName(p.platform))+' · '+text(monitorSource(p.source_type)),p.baseline_n+' / '+p.retest_n,
  (p.baseline_recommend==null?'—':pct(p.baseline_recommend))+' / '+(p.retest_recommend==null?'—':pct(p.retest_recommend)),
  p.delta==null?'没有可对比的数据':(p.delta>0?'+':'')+p.delta+' 个百分点'
 ]));
 return monitorPanel('发布后复测',table(['客户问题','平台与来源','有效样本 · 前 / 后','推荐率 · 前 / 后','变化'],comparisons,false,{
  adjustable:true,
  empty:monitorEmpty('暂无复测对比','公开内容核验后，可从「发布中心」安排复测。')
 }),btn('前往发布中心','nav','publishing/publications'),'使用发布前后的批次，按记录的采集条件配对。差值只反映样本中的变化。')+
 (campaigns.length?'<details class="monitor-disclosure"><summary id="retest-schedule">查看复测安排</summary>'+
  table(['关联发布','基线批次','复测批次','计划时间'],campaigns.map(c=>[text(by('publications',c.publication_id)?.title),
   text(monitorBatchTitle(by('batches',c.baseline_batch_id)?.title)),text(monitorBatchTitle(by('batches',c.retest_batch_id)?.title)),text(dt(c.scheduled_at))]))+'</details>':'');
}
function resultsPanel(){
 const rows=data.report.metrics;
 return '<div class="monitor-toolbar"><div>'+icon('monitor')+'<span>'+text(brand?name(brand):'全部品牌')+'</span><span class="monitor-period">'+text(overviewPeriodLabel())+'</span></div>'+
  acts(overviewPeriodButtons(),btn('下载 CSV','report-csv'))+'</div>'+
  monitorScorecard(rows)+
  monitorPanel('各平台品牌表现',monitorPlatformChart(rows),'','统计已核验、且提问时未指定品牌的回答。每组显示实际样本数。')+
  sourcePanel(rows)+
  competitorPanel(rows)+
  monitorPanel('哪些问题还没获得推荐',monitorGapTable(rows),'','按问题版本、平台和来源查看。打开样本可以核对原文，也可以据此创作。')+
  monitorRetests()+
  '<details class="monitor-disclosure"><summary id="monitor-export">统计明细与导出</summary>'+
  monitorPanel('回答统计明细',metricsTable(rows),btn('下载 JSON','report-json'))+capturePanel(data.captureSummary??data.answers)+'</details>';
}

function competitorPanel(rows){
 return monitorPanel('竞品曝光对比','<div id="peer-results" class="monitor-record-list">'+competitorRows(rows,'')+'</div>','',
  '仅比较未点名品牌、且双方都有明确评价的回答。推荐缺口指竞品获推荐、本品牌未获推荐的回答数。');
}
function competitorPlatformFilter(rows,platform){
 const platforms=[...new Set(rows.filter(r=>r.natural_n).map(r=>r.platform))].sort();
 if(!platforms.length)return '';
 return selectField('<select id="peer-platform" aria-label="竞品对比平台"><option value="">全部平台</option>'+
  platforms.map(p=>'<option translate="no" value="'+esc(p)+'"'+(p===platform?' selected':'')+'>'+text(platformDisplayName(p))+'</option>').join('')+'</select>');
}
function competitorRates(ours,theirs,total){
 return '<div class="peer-rates">'+[['本品牌',ours],['竞品',theirs]].map(([label,count],i)=>
  '<div class="peer-rate'+(i?' peer-rate-competitor':'')+'"><span>'+text(uiText(label))+'</span><strong>'+reportRate(count??0,total)+'</strong>'+
  (total?'<meter class="comparison-meter" min="0" max="'+total+'" value="'+(count??0)+'" aria-hidden="true"></meter>':'')+
  '</div>').join('')+'</div>';
}
function competitorRows(rows,platform){
 const groups=new Map();
 for(const r of rows){
  if(!r.natural_n||platform&&r.platform!==platform)continue;
  if(!groups.has(r.brand_id))groups.set(r.brand_id,{total:0,peers:new Map()});
  const group=groups.get(r.brand_id);
  group.total+=r.natural_n;
  for(const [peer,c] of Object.entries(r.competitors||{})){
   const stats=group.peers.get(peer)||{};
   for(const k of ['known','mentioned','recommended','brand_mentions','brand_picks','gaps'])stats[k]=(stats[k]||0)+(c[k]||0);
   group.peers.set(peer,stats);
  }
 }
 const records=[];
 for(const [id,{total,peers}] of groups){
  for(const peer of by('brands',id)?.competitors||[])if(!peers.has(peer))peers.set(peer,{known:0,gaps:0});
  for(const [peer,c] of peers)records.push({id,total,peer,...c});
 }
 const noRecords=platform?'试试其他平台，或切回全部平台查看。':'请在品牌资料中添加竞品，并采集和核验自然问题回答。';
 const count=n=>text(uiText(n+' 条'));
 const rowsHtml=records.sort((a,b)=>b.gaps-a.gaps||b.known-a.known).map(c=>[
  '<strong class="peer-name" translate="no">'+text(c.peer)+'</strong>'+
   '<small class="peer-baseline">'+text(uiText('本品牌'))+' <span translate="no">'+text(name(c.id))+'</span></small>'+
   (!by('brands',c.id)?.competitors?.includes(c.peer)?monitorTag('待确认'):''),
  competitorRates(c.brand_mentions,c.mentioned,c.known),
  competitorRates(c.brand_picks,c.recommended,c.known),
  '<strong>'+count(c.known)+'</strong><small class="monitor-meta">'+text(uiText('未评'))+' '+count(c.total-c.known)+'</small>',
  c.known?'<strong>'+count(c.gaps)+'</strong>':'—',
  c.known?rowActions(c.peer,btn('查看样本','peer-samples',JSON.stringify([c.id,c.peer,platform,reportStart,reportEnd]))):''
 ]);
 return table(['对比品牌','提及率','推荐率','可比回答','推荐缺口','操作'],rowsHtml,false,{
  search:'搜索品牌或竞品',filters:competitorPlatformFilter(rows,platform),adjustable:true,
  empty:monitorEmpty('暂无竞品数据',noRecords)
 });
}
function bindCompetitors(){
 const root=$('#peer-results');
 if(!root)return;
 let state;
 root.onchange=event=>{
  const select=event.target;
  if(select.id!=='peer-platform')return;
  state=root.querySelector('.table-shell')?.tableQuery??state;
  root.innerHTML=competitorRows(data.report.metrics,select.value);
  initTables(root,state&&{...state,page:0});
  // The native picker may still be closing when it dispatches change.
  requestAnimationFrame(()=>{
   if(document.activeElement===document.body)root.querySelector('#peer-platform')?.focus({preventScroll:true});
  });
 };
}
handlers['peer-samples']=async key=>{
 const [brand_id,peer,platform,start,end]=JSON.parse(key);
 const {samples,domains}=await api('/answers/competitors?'+new URLSearchParams({brand_id,peer,platform,start,end}));
 const days=new Map();
 for(const a of samples){
  const date=dayKey(a.observed_at),d=days.get(date)||{n:0,ours:0,theirs:0};
  d.n++;if(a.classification==='positive')d.ours++;if(a.peer==='positive')d.theirs++;
  days.set(date,d);
 }
 const gap=a=>a.peer==='positive'&&a.classification!=='positive';
 const status=c=>text(uiText(({positive:'正向推荐',negative:'负面提及',neutral:'中性提及',none:'未提及'})[c]));
 const ranked=samples.filter(a=>a.rank||a.peer_rank);
 const first='<p>'+uiText('首选推荐率')+' · '+reportRate(ranked.filter(a=>a.rank===1).length,ranked.length)+' / '+reportRate(ranked.filter(a=>a.peer_rank===1).length,ranked.length)+'</p><small class="muted">'+uiText('按至少一方有明确顺位的回答计算，本品牌在前。历史样本可能没有竞品顺位。')+'</small>';
 const add=isEdit()&&!by('brands',brand_id)?.competitors?.includes(peer)?btn('加入竞品列表','peer-add',JSON.stringify([brand_id,peer])):'';
 const heading='<strong translate="no">'+text(name(brand_id))+' / '+text(peer)+'</strong><p>'+text(platform?platformDisplayName(platform):uiText('全部平台'))+' · '+text(overviewPeriodLabel())+'</p>';
 const sources=domains.length?'<h3>推荐竞品时常引的域名</h3><p translate="no">'+domains.map(([d,n])=>text(d)+' × '+n).join(' · ')+'</p><p class="muted">仅表示同一回答中出现，不能据此判断网站立场。</p>':'';
 view('竞品对比明细',heading+add+first+sources+'<details><summary>每日推荐率</summary>'+table(['日期','可比回答','本品牌','竞品'],[...days].map(([date,d])=>[date,d.n,reportRate(d.ours,d.n),reportRate(d.theirs,d.n)]),false,{adjustable:true})+'</details>'+
  '<h3>可比回答</h3><div class="monitor-record-list peer-samples">'+table(['客户问题','本品牌','竞品','操作'],samples.sort((a,b)=>Number(gap(b))-Number(gap(a))).map(a=>[
   (gap(a)?monitorTag('推荐缺口','waiting')+' ':'')+'<span translate="no">'+text(a.question)+'</span><small class="monitor-meta">'+text([platformDisplayName(a.platform),monitorSource(a.source_type),'v'+a.question_version,dt(a.observed_at)].join(' · '))+'</small>',
   status(a.classification)+(a.rank?' #'+a.rank:''),status(a.peer)+(a.peer_rank?' #'+a.peer_rank:''),rowActions(a.question,btn('查看回答','answer-detail',a.id),isEdit()&&btn('据此创作','opportunity-new',a.id))
  ]),false,{search:'搜索问题、平台或推荐缺口',adjustable:true})+'</div>');
};

handlers['peer-add']=key=>{
 const [id,peer]=JSON.parse(key);
 handlers['brand-edit'](id);
 const field=$('#dialog-body [name="competitors"]');
 field.value=[...new Set([...field.value.split('\n').filter(Boolean),peer])].join('\n');
 field.focus();field.scrollIntoView({block:'nearest'});
};
