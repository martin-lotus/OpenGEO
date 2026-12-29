function effectTotals(rows){const keys=['all_recommend_n','natural_n','mention_n','recommend_n','rank_n','first_n','valid','pending','own_citation_n'];return Object.fromEntries(keys.map(k=>[k,rows.reduce((n,r)=>n+(Number(r[k])||0),0)]));}
const effectRate=(n,d)=>d?Math.round(n/d*1000)/10:null;
const isTrendAnswer=a=>a.task_state==='succeeded'&&a.question_kind==='natural'&&a.classification&&a.classification!=='unknown';
const dayKey=value=>{const ts=Date.parse(value);return Number.isNaN(ts)?'':new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ts));};
let trendMetric=0,trendPlatform='';
const trendMetrics=[
 {label:'品牌提及率',key:'mentions',denominator:'n',total:'mention_n',totalDenominator:'natural_n',countLabel:'已提及'},
 {label:'自然推荐率',key:'recommendations',denominator:'n',total:'recommend_n',totalDenominator:'natural_n',countLabel:'正向推荐'},
 {label:'自有来源引用率',key:'own_citations',denominator:'valid',total:'own_citation_n',totalDenominator:'valid',countLabel:'自有来源引用'},
 {label:'全部推荐率',key:'recommendations',denominator:'valid',total:'all_recommend_n',totalDenominator:'valid',countLabel:'正向推荐'}
];
function overviewTrendPath(query){
 const params=new URLSearchParams(query);
 params.set('by_platform','1');
 return '/answers/trend?'+params;
}
function trendPoints(metric=trendMetric){
 if(trendPlatform){
  const series=data.trend?.platforms?.[trendPlatform];
  return (trendMetrics[metric].denominator==='valid'?series?.all_points:series?.points)||[];
 }
 if(trendMetrics[metric].denominator==='valid')return data.trend?.all_points||[];
 if(data.trend?.points)return data.trend.points;
 const valid=filter('answers').filter(isTrendAnswer),days=new Map();
 for(const a of valid){
  const date=dayKey(a.observed_at);if(!date)continue;
  const d=days.get(date)||{n:0,mentions:0,recommendations:0};
  d.n++;if(a.classification!=='none')d.mentions++;if(a.classification==='positive')d.recommendations++;
  days.set(date,d);
 }
 return [...days].sort(([a],[b])=>a.localeCompare(b));
}
function trendValue(metric,day){return effectRate(day[metric.key],day[metric.denominator]);}
function metricNote(metric,day){
 const denominator=metric.denominator==='n'?'条有效自然回答':'条有效回答';
 return day[metric.key]+' / '+day[metric.denominator]+' '+uiText(denominator);
}
function overviewMetricCards(){
 const totals=effectTotals(data.metrics||[]);
 return '<div class="effect-metrics" role="group" aria-label="切换趋势指标">'+trendMetrics.map((metric,i)=>{
  const value=effectRate(totals[metric.total],totals[metric.totalDenominator]);
  const note=totals[metric.total]+' / '+totals[metric.totalDenominator]+' '+uiText(metric.denominator==='n'?'条有效自然回答':'条有效回答');
  return '<button type="button" class="stat trend-stat" data-act="trend-metric" data-id="'+i+'" aria-pressed="'+(i===trendMetric)+'" aria-controls="daily-trend"><small>'+text(uiText(metric.label))+'</small><strong>'+text(pct(value))+'</strong><span class="trend-stat-note">'+text(note)+'</span></button>';
 }).join('')+'</div>';
}
function trendPlatformLabel(){
 return trendPlatform?platformLabel(trendPlatform):text(uiText('全部平台'));
}
function mentionTrend(){
 return '<section class="overview-performance" aria-labelledby="overview-performance-title"><div class="overview-performance-head"><div class="overview-performance-title"><h2 id="overview-performance-title">品牌表现趋势</h2></div>'+btn('查看采样明细','nav','monitor/detail')+'</div>'+overviewMetricCards()+
  '<div class="trend-platform-scope"><span id="overview-trend-platform" role="status">'+trendPlatformLabel()+'</span><div data-trend-platform-reset'+(trendPlatform?'':' hidden')+'>'+rowActions('',btn('全部平台','trend-platform'))+'</div></div>'+
  '<div id="daily-trend" tabindex="-1" role="region" aria-labelledby="overview-performance-title" aria-describedby="overview-trend-platform">'+dailyTrend(trendPoints())+'</div></section>';
}
function updateDailyTrend(){
 const chart=$('#daily-trend');
 const expanded=chart.querySelector('details')?.open;
 chart.innerHTML=dailyTrend(trendPoints());
 initTables(chart);
 const details=chart.querySelector('details');
 if(expanded&&details)details.open=true;
}
function dailyTrend(points){
 const metric=trendMetrics[trendMetric];
 if(!points.length)return '<div class="trend-empty"><strong>'+text(uiText(metric.label))+' · —</strong><p>'+text(uiText('当前指标暂无已核验回答'))+'</p><p>'+text(uiText(trendPlatform?'试试其他平台，或切回全部平台查看。':'完成采样和核验后，即可查看趋势。'))+'</p></div>';
 const dated=points.map(([date,d])=>({date,time:Date.parse(date+'T00:00:00Z'),day:d,value:trendValue(metric,d)}));
 const first=dated[0],last=dated.at(-1);
 // Keep the full selected calendar span visible, even when some days have no samples.
 const startDate=reportStart?dayKey(reportStart):first.date,endDate=reportEnd?dayKey(reportEnd):last.date;
 const startTime=Date.parse(startDate+'T00:00:00Z'),endTime=Date.parse(endDate+'T00:00:00Z'),span=endTime-startTime;
 const x=d=>span?12+(d.time-startTime)/span*976:500;
 const y=value=>188-(value||0)/100*176;
 const grid=[0,25,50,75,100];
 const line=dated.map(d=>x(d)+','+y(d.value)).join(' ');
 const dots=dated.map((d,i)=>{
  return '<g class="chart-point" data-chart-index="'+i+'" data-chart-x="'+x(d)+'" data-chart-y="'+y(d.value)+'" data-chart-date="'+esc(d.date)+'" data-chart-value="'+esc(pct(d.value))+'" data-chart-note="'+esc(metricNote(metric,d.day))+'" aria-hidden="true"><path d="M '+x(d)+' '+y(d.value)+' h 0"/></g>';
 }).join('');
 const area=dated.length>1?'<polygon class="chart-area" points="'+x(first)+',188 '+line+' '+x(last)+',188"/>':'';
 const path=dated.length>1?'<polyline class="chart-line" points="'+line+'"/>':'';
 const axis=grid.slice().reverse().map(n=>'<span>'+text(pct(n))+'</span>').join('');
 const dateLabel=date=>date.slice(5).replace('-','/');
 const middle=new Date(startTime+Math.floor(span/86400000/2)*86400000).toISOString().slice(0,10);
 const ticks=span===0?[dateLabel(startDate)]:span<2*86400000?[dateLabel(startDate),dateLabel(endDate)]:[dateLabel(startDate),dateLabel(middle),dateLabel(endDate)];
 const dates=ticks.map(s=>'<span>'+text(s)+'</span>').join('');
 const gridlines=grid.map(n=>'<line class="chart-gridline" x1="0" x2="1000" y1="'+y(n)+'" y2="'+y(n)+'"/>').join('');
 const metricLabel=uiText(metric.label);
 const readout='<div class="chart-readout" aria-live="polite"><span class="chart-readout-label">'+text(uiText('单日')+' '+metricLabel)+'</span><strong data-trend-value>'+text(pct(last.value))+'</strong><span class="chart-readout-context"><span data-trend-date>'+text(last.date)+'</span><span data-trend-note>'+text(metricNote(metric,last.day))+'</span></span></div>';
 const graph='<div class="chart-layout"><div class="chart-axis" aria-hidden="true">'+axis+'</div><div class="chart-plot" tabindex="0" role="group" aria-label="'+esc(uiText('趋势图，使用左右方向键查看采样日期'))+'" data-chart-active="'+(dated.length-1)+'"><svg class="trend-chart" viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">'+gridlines+area+path+'<line class="chart-cursor" x1="'+x(last)+'" x2="'+x(last)+'" y1="12" y2="188"/>'+dots+'<path class="chart-marker" d="M '+x(last)+' '+y(last.value)+' h 0"/></svg></div><div class="chart-dates'+(ticks.length===1?' single':'')+'" aria-hidden="true">'+dates+'</div></div>';
 const columns=['采样日期（台北时间）',metric.label,metric.countLabel+' / '+(metric.denominator==='n'?'有效自然回答':'有效回答')];
 const rows=dated.map(d=>[text(d.date),text(pct(d.value)),d.day[metric.key]+' / '+d.day[metric.denominator]]);
 return '<div class="chart-stage"><div class="chart-top">'+readout+'<span class="chart-period">'+text(uiText(dated.length+' 个有采样日期'))+'</span></div>'+graph+'<div class="chart-foot"><p class="chart-caption">'+text(uiText('按台北时间归日，未采样日期无数据。'))+'</p><details class="advanced-data"><summary>查看趋势数据</summary>'+table(columns,rows,true)+'</details></div></div>';
}
function setTrendPoint(plot,index){
 const points=plot.querySelectorAll('[data-chart-index]');
 index=Math.max(0,Math.min(points.length-1,index));
 if(!points.length||plot.dataset.chartActive===String(index))return;
 const point=points[index],stage=plot.closest('.chart-stage'),{chartX,chartY,chartValue,chartDate,chartNote}=point.dataset;
 plot.dataset.chartActive=String(index);
 stage.querySelector('[data-trend-value]').textContent=chartValue;
 stage.querySelector('[data-trend-date]').textContent=chartDate;
 stage.querySelector('[data-trend-note]').textContent=chartNote;
 const cursor=plot.querySelector('.chart-cursor');cursor.setAttribute('x1',chartX);cursor.setAttribute('x2',chartX);
 plot.querySelector('.chart-marker').setAttribute('d','M '+chartX+' '+chartY+' h 0');
}
function moveTrendPointer(e){
 const plot=e.target?.closest?.('.chart-plot');if(!plot||e.type==='pointermove'&&e.pointerType==='touch')return;
 const bounds=plot.getBoundingClientRect(),pos=(e.clientX-bounds.left)/bounds.width*1000;
 const points=[...plot.querySelectorAll('[data-chart-index]')];
 if(!points.length)return;
 const nearest=points.reduce((a,b)=>Math.abs(Number(a.dataset.chartX)-pos)<=Math.abs(Number(b.dataset.chartX)-pos)?a:b);
 setTrendPoint(plot,Number(nearest.dataset.chartIndex));
}
function moveTrendKey(e){
 const plot=e.target?.closest?.('.chart-plot');if(!plot||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 e.preventDefault();const current=Number(plot.dataset.chartActive);
 setTrendPoint(plot,e.key==='Home'?0:e.key==='End'?plot.querySelectorAll('[data-chart-index]').length-1:current+(e.key==='ArrowLeft'?-1:1));
}
function allRecommendationNote(t){
 return text(uiText('全部推荐率')+' '+pct(effectRate(t.all_recommend_n,t.valid))+'（'+t.all_recommend_n+' / '+t.valid+'）');
}
function platformEffects(){
 const platforms=new Map();for(const row of data.metrics){if(!platforms.has(row.platform))platforms.set(row.platform,[]);platforms.get(row.platform).push(row);}
 if(!platforms.size)return '<div class="empty">暂无平台数据</div>';
 const rows=[...platforms].map(([platform,items])=>({platform,t:effectTotals(items)}));
 rows.sort((a,b)=>(effectRate(b.t.mention_n,b.t.natural_n)??-1)-(effectRate(a.t.mention_n,a.t.natural_n)??-1)||b.t.natural_n-a.t.natural_n||String(a.platform).localeCompare(String(b.platform)));
 function comparison(n,t,label,tone=''){
  const rate=effectRate(n,t);
  return '<div class="platform-comparison"><strong>'+text(pct(rate))+'</strong><meter class="comparison-meter '+tone+'" min="0" max="100" value="'+(rate??0)+'" aria-label="'+esc(uiText(label))+'" aria-valuetext="'+esc(rate===null?uiText('暂无有效自然回答'):pct(rate)+' · '+n+' / '+t)+'"></meter></div>';
 }
 return '<div class="platform-comparison-grid"><div class="platform-comparison-header"><span>AI 平台 / 自然样本</span><span>提及率</span><span>自然推荐率</span></div>'+rows.map(({platform,t},i)=>{
  const labelId='overview-platform-name-'+i;
  const label='<span class="platform-choice-label"><span id="'+labelId+'">'+platformLabel(platform||'未知平台')+'</span><svg class="platform-choice-check" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8 3 3 6-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  return '<div class="platform-comparison-row"><div class="platform-name">'+label+'<button type="button" data-act="trend-platform" data-id="'+esc(platform)+'" aria-pressed="'+(platform===trendPlatform)+'" aria-controls="daily-trend" aria-labelledby="'+labelId+'"></button><small class="platform-sample-count">'+t.natural_n+' '+text(uiText('条'))+(t.pending?' · '+t.pending+' '+text(uiText('待核验')):'')+'</small><small class="platform-sample-count">'+allRecommendationNote(t)+'</small></div>'+comparison(t.mention_n,t.natural_n,'品牌提及率')+comparison(t.recommend_n,t.natural_n,'自然推荐率','recommend')+'</div>';
 }).join('')+'</div>';
}
function captureSummaryTable(rows){
 const headers=['平台','已回收回答','正文含品牌名或别名','带已回收引用的回答','正向推荐 / 已判定','明确推荐顺位','需人工复核'];
 const showReview=rows.some(row=>Number(row[6])>0);
 return table(showReview?headers:headers.slice(0,-1),showReview?rows:rows.map(row=>row.slice(0,-1)));
}
function captureSummary(rows){
 if(rows&&!Array.isArray(rows)&&Array.isArray(rows.platforms)){
  const summaryRows=rows.platforms.map(c=>[platformLabel(c.platform||'未知平台'),c.answers,c.mentions+' / '+c.answers+'（'+pct(effectRate(c.mentions,c.answers))+'）',c.cited+' / '+c.answers,c.positive+' / '+c.judged,c.rank_count?'平均第 '+(c.rank_sum/c.rank_count).toFixed(1)+' 名（'+c.rank_count+' 条）':'—',c.uncertain]);
  return box('自动采样结果',summaryRows.length?captureSummaryTable(summaryRows):'<p class="muted">当前范围暂无已回收回答。</p>');
 }
 const platforms=new Map();
 const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().trim();
 const names=new Map(data.brands.map(b=>[b.id,[b.name,...(b.aliases||[])].map(normalize).filter(Boolean)]));
 const reportWindow=route==='overview'||route==='monitor'&&section==='results';
 for(const answer of rows){
  if(brand&&answer.brand_id!==brand)continue;
  if(reportWindow&&((reportStart&&answer.observed_at<reportStart)||(reportEnd&&answer.observed_at>reportEnd)))continue;
  const counts=platforms.get(answer.platform)??{answers:0,mentions:0,cited:0,positive:0,judged:0,ranks:[],uncertain:0};
  const body=normalize(answer.answer_text);
  counts.answers++;
  if(answer.task_state==='succeeded'){counts.judged++;if(answer.classification==='positive')counts.positive++;if(answer.rank_applicable&&answer.rank)counts.ranks.push(answer.rank);}
  if(answer.task_state==='review_required'&&answer.classification==='unknown')counts.uncertain++;
  if(names.get(answer.brand_id)?.some(name=>body.includes(name)))counts.mentions++;
  if(answer.citations?.length)counts.cited++;
  platforms.set(answer.platform,counts);
 }
 return box('自动采样结果',platforms.size?captureSummaryTable([...platforms].sort(([a],[b])=>String(a).localeCompare(String(b))).map(([platform,c])=>[platformLabel(platform||'未知平台'),c.answers,c.mentions+' / '+c.answers+'（'+pct(effectRate(c.mentions,c.answers))+'）',c.cited+' / '+c.answers,c.positive+' / '+c.judged,c.ranks.length?'平均第 '+(c.ranks.reduce((sum,n)=>sum+n,0)/c.ranks.length).toFixed(1)+' 名（'+c.ranks.length+' 条）':'—',c.uncertain])):'<p class="muted">当前范围暂无已回收回答。</p>');
}
function capturePanel(rows){return '<div id="capture-summary">'+captureSummary(rows)+'</div>';}
let captureRefreshBusy=false;
if(typeof window!=='undefined'&&typeof setInterval==='function')setInterval(async()=>{
 const panel=$('#capture-summary');
 if(!user||!panel||document.hidden||captureRefreshBusy||panel.contains(document.activeElement))return;
 const query=new URLSearchParams(brand?{brand_id:brand}:{});
 if(route==='overview'||(route==='monitor'&&section==='results')){
  if(reportStart)query.set('start',reportStart);
  if(reportEnd)query.set('end',reportEnd);
 }
 captureRefreshBusy=true;
 try{
  const qs=query.toString();
  const summary=await api('/answers/capture-summary'+(qs?'?'+qs:''));
  if(panel!==$('#capture-summary')||JSON.stringify(summary)===JSON.stringify(data.captureSummary))return;
  // Keep the chart, cards and capture counts on the same refresh cycle.
  const [report,trend]=await Promise.all([
   api('/report'+(qs?'?'+qs:'')),
   route==='overview'?api(overviewTrendPath(qs)):null
  ]);
  if(panel!==$('#capture-summary'))return;
  const root=$('#root');
  const regions=route==='overview'
   ?['.overview-scope-meta','.effect-metrics','#daily-trend','.overview-platforms','.output-summary','#capture-summary']
   :['.monitor-scorecard','.monitor-scorecard + .monitor-panel','.monitor-disclosure:has(#monitor-export)'];
  const targets=regions.map(selector=>root.querySelector(selector));
  if(targets.some(el=>!el||(!el.matches('.effect-metrics')&&el.contains(document.activeElement))))return;
  Object.assign(data,{report,metrics:report.metrics,trend,captureSummary:summary});
  const next=document.createElement('template');
  next.innerHTML=pages[route]();
  targets.forEach((el,i)=>{
   const replacement=next.content.querySelector(regions[i]);
   if(el.matches('.effect-metrics')){
    el.querySelectorAll('button').forEach((button,index)=>{button.innerHTML=replacement.children[index].innerHTML;});
    return;
   }
   if(el.open)replacement.open=true;
   if(el.querySelector('details[open]'))replacement.querySelector('details')?.setAttribute('open','');
   el.replaceWith(replacement);
   initTables(replacement,el.querySelector('.table-shell')?.tableQuery);
  });
 }
 catch{}finally{captureRefreshBusy=false;}
},15000);
let reportPeriodMode='';
function setReportPreset(mode,now=new Date()){
 if(mode==='all'){reportStart='';reportEnd='';reportPeriodMode=mode;return;}
 const today=dayKey(now),startDay=new Date(Date.parse(today+'T00:00:00Z')-(Number(mode)-1)*86400000).toISOString().slice(0,10);
 reportStart=new Date(startDay+'T00:00:00+08:00').toISOString();
 reportEnd=new Date(today+'T23:59:59.999+08:00').toISOString();
 reportPeriodMode=mode;
}
function setCustomReportDates(start,end){
 if(!start&&!end){setReportPreset('all');return;}
 if(start&&end&&start>end)throw Error('结束时间要晚于或等于开始时间。');
 reportStart=start?new Date(start+'T00:00:00+08:00').toISOString():'';
 reportEnd=end?new Date(end+'T23:59:59.999+08:00').toISOString():'';
 reportPeriodMode='custom';
}
function ensureOverviewPeriod(){
 if(reportPeriodMode==='7'||reportPeriodMode==='30'){setReportPreset(reportPeriodMode);return;}
 if(reportPeriodMode)return;
 if(reportStart||reportEnd)reportPeriodMode='custom';
 else setReportPreset('30');
}
function overviewPeriodButtons(){
 return '<div class="segmented overview-period-picker" role="group" aria-label="时间范围">'+[['7','近 7 天'],['30','近 30 天'],['all','全部时间'],['custom','自定义']].map(([mode,label])=>'<button type="button" data-act="report-preset" data-id="'+mode+'" aria-pressed="'+(reportPeriodMode===mode)+'">'+text(uiText(label))+'</button>').join('')+'</div>';
}
function overviewPeriodLabel(){
 if(!reportStart&&!reportEnd)return uiText('全部时间');
 return (reportStart?dayKey(reportStart):'…')+' – '+(reportEnd?dayKey(reportEnd):'…');
}
function onboardingGuide(){
 const progress=data.report.onboarding;
 if(!isEdit()||!progress)return '';
 const profiles=data.brands.filter(b=>!brand||b.id===brand);
 const written=new Set(data.articles.map(a=>a.brand_id));
 // In the all-brands view, guide the first setup without combining different brands.
 const candidates=(profiles.length?profiles:[null]).map(b=>{
  const steps=[
   ['新增品牌','brand',!!b],
   ['填写官方网址','brand',!!b?.website],
   ['启用客户问题','questions',progress.activeBrands.includes(b?.id)],
   ['完成首次 AI 监测','monitor/answers',progress.monitoredBrands.includes(b?.id)],
   ['创作第一篇文章','questions',written.has(b?.id)]
  ];
  return {b,steps,count:steps.filter(step=>step[2]).length};
 });
 const {b,steps,count}=candidates.reduce((best,item)=>item.count>best.count?item:best);
 if(count===steps.length)return '';
 const [label,page]=steps.find(step=>!step[2]);
 const items=steps.map(([title,,done],i)=>'<li class="'+(done?'done':'')+'"><span '+(done?'role="img" aria-label="'+esc(uiText('已完成'))+'"':'aria-hidden="true"')+'>'+(done?'✓':i+1)+'</span>' +text(uiText(title))+'</li>').join('');
 const next=btn(label,'setup-next',page,true);
 const backup=!b&&user.role==='admin'?btn('导入交接备份','import-default'):'';
 return '<details class="panel setup-guide" open><summary><strong>'+text(uiText('开始使用 GEO 工作台'))+'</strong> '+count+' / '+steps.length+'</summary>'+
  (b?'<p>'+text(b.name)+'</p>':'')+'<ol>'+items+'</ol><div class="actions" data-setup-brand="'+esc(b?.id||'')+'">'+next+backup+'</div></details>';
}
function overviewPage(){
 const c=data.report.counts,totals=effectTotals(data.metrics||[]);
 const latestTs=data.trend?.latest_observed_at?Date.parse(data.trend.latest_observed_at):filter('answers').reduce((max,a)=>{const ts=Date.parse(a.observed_at);return Number.isNaN(ts)?max:Math.max(max,ts);},0);
 const scopeBar='<div class="overview-scope"><div class="overview-scope-meta"><span>范围：<strong>'+text(brand?name(brand):'全部品牌')+'</strong></span><span>'+text(overviewPeriodLabel())+'</span><span>最近采样：'+text(latestTs?dt(latestTs):'暂无采样记录')+'</span></div><div class="overview-scope-actions">'+overviewPeriodButtons()+'<details class="metric-defs"><summary>指标口径</summary><dl><div><dt>品牌提及率</dt><dd>提及品牌的已核验自然问题回答 / 全部已核验自然问题回答</dd></div><div><dt>自然推荐率</dt><dd>正向推荐品牌的已核验自然问题回答 / 全部已核验自然问题回答</dd></div><div><dt>全部推荐率</dt><dd>所有问题类型中正向推荐品牌的回答 / 全部已核验回答（含点名品牌的问题）</dd></div><div><dt>自有来源引用率</dt><dd>引用品牌官网或已登记、已核验发布链接的回答 / 全部已核验回答</dd></div><div><dt>有效回答</dt><dd>已人工或规则核验完成的样本数（待核验样本不计入分母）</dd></div></dl></details></div></div>';
 return onboardingGuide()+scopeBar+'<div class="overview-analysis-grid">'+mentionTrend()+'<section class="overview-platforms" aria-labelledby="overview-platform-title"><div class="overview-performance-head"><h2 id="overview-platform-title">各 AI 平台表现</h2><span class="platform-order">按提及率排序</span></div>'+platformEffects()+'</section></div><div class="output-summary"><span>有效回答<strong>'+totals.valid+'</strong></span>'+(totals.pending?'<span>待核验<strong>'+totals.pending+'</strong></span>':'')+[['已启用问题',c.active_questions??c.questions],['已审核原创',c.approved_originals],['公开原创',c.published_originals],['已核验发布',c.verified_publications],['待处理任务',c.pending_tasks]].map(([label,n])=>'<span>'+label+'<strong>'+text(n)+'</strong></span>').join('')+'</div>'+capturePanel(data.captureSummary??data.answers)+box('待执行任务',taskTable(data.tasks.filter(t=>(!brand||!t.input?.brand_id||t.input.brand_id===brand)&&!['succeeded','canceled','handed_off'].includes(t.state)).slice(0,8)),btn('全部任务','nav','tasks'))+recentArticles()+inquiriesPanel();
}

const pages={
 overview(){return overviewPage();},
 brand(){return '<div class="settings-page">'+brandSettings()+editorialPanel(['knowledge'])+'</div>'; },
 questions(){return questionsPage();},
 website(){return websitePage();},
 monitor(){return monitorPage();},
 content(){return contentPage();},
 tasks(){return workbuddyPanel()+taskQueuePanel();},
 settings(){return settingsPage();}
};
const slotLabels={region:'A 地区/市场',role:'B 客户角色/限定',category:'C 核心产品品类',scenario:'D 机构/场景',need:'E 采购需求/阶段',angle:'F 疑问/选择角度'};
function intentPanel(){return intentWorkspace();}
async function intentRunDetail(id){return showIntentRun(id);}
