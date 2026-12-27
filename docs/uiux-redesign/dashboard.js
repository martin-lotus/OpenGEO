'use strict';

// Deterministic, fictional observations. Every rate and plotted point is derived
// from these records; this file never fetches production or external data.
const samplePlatforms = ['豆包','ChatGPT','DeepSeek'];
const sampleSeries = ['doubao','chatgpt','deepseek'];
const demoSamples = [];
for(let day = 0; day < 30; day++) {
  for(let platform = 0; platform < 2; platform++) {
    for(let brandIndex = 0; brandIndex < 2; brandIndex++) {
      for(let slot = 0; slot < 2; slot++) {
        const signal = (day * 13 + platform * 17 + brandIndex * 11 + slot * 29) % 100;
        const mentioned = signal < 32 + day * 1.2 + (platform ? -8 : 8) + brandIndex * 4;
        demoSamples.push({
          day, platform:samplePlatforms[platform], brand:'示例品牌 '+(brandIndex ? 'B' : 'A'),
          verified:!(day >= 28 && slot === 1),
          mention:mentioned, recommend:mentioned && (day + slot + brandIndex) % 4 !== 0,
          citation:mentioned && (day + platform + slot) % 3 !== 0,
          condition:'自然问法 / 网页联网 / 新会话',
        });
      }
    }
  }
}
const effectMetrics = {
  mention:{label:'品牌提及率',description:'有效自然问法回答中提及品牌的比例',numerator:'提及',icon:'mention'},
  recommend:{label:'品牌推荐率',description:'有效自然问法回答中正向推荐品牌的比例',numerator:'推荐',icon:'recommend'},
  citation:{label:'自有信源引用率',description:'有效回答中引用品牌自有网站的比例',numerator:'引用',icon:'citation'},
};
function sampleWindow(days = dashboardDays, previous = false) {
  const end = previous ? 30 - days : 30;
  if(end - days < 0) return [];
  return scoped(demoSamples).filter(sample=>sample.day >= end - days && sample.day < end);
}
function summarizeSamples(records) {
  const valid = records.filter(sample=>sample.verified);
  return {total:records.length,valid:valid.length,pending:records.length-valid.length,...Object.fromEntries(Object.keys(effectMetrics).map(key=>[key,valid.filter(sample=>sample[key]).length]))};
}
function rateValue(summary, key) { return summary.valid ? summary[key] / summary.valid * 100 : null; }
function formatRate(value) { return value == null ? '—' : value.toFixed(1)+'%'; }
function sampleDate(day) {
  return new Date(Date.UTC(2026,10,9+day)).toISOString().slice(5,10).replace('-','.');
}
function effectKpis() {
  const now = summarizeSamples(sampleWindow()), before = summarizeSamples(sampleWindow(dashboardDays,true));
  return '<div class="metrics effect-metrics">'+Object.entries(effectMetrics).map(([key,metric])=>{
    const value = rateValue(now,key), old = rateValue(before,key), delta = value == null || old == null ? null : value-old;
    return '<section class="metric"><div class="metric-label"><span>'+icon(metric.icon)+metric.label+'</span><button data-action="metric-definition" data-item="'+key+'" aria-label="'+metric.label+'的计算口径">ⓘ</button></div><div class="metric-value">'+formatRate(value)+'</div><p class="metric-note">'+now[key]+' / '+now.valid+' 条有效回答</p><p class="metric-change '+(delta == null?'':delta >= 0?'positive':'negative')+'">'+(delta == null?'暂无同期对比':(delta >= 0?'↑ +':'↓ ')+delta.toFixed(1)+' 个百分点')+'<span> '+(delta == null?'':'较前 '+dashboardDays+' 天')+'</span></p></section>';
  }).join('')+'<section class="metric"><div class="metric-label"><span>'+icon('check')+'有效监测样本</span></div><div class="metric-value">'+now.valid+'<span>条</span></div><p class="metric-note">采集 '+now.total+' 条 · '+now.pending+' 条待核验</p><p class="metric-change">覆盖 2 个 AI 平台 <span>DeepSeek 待实测</span></p></section></div>';
}
function trendPoints(platform) {
  const records = sampleWindow().filter(sample=>sample.platform === platform), bucketSize = dashboardDays === 7 ? 1 : 5, points = [];
  for(let offset = 0; offset < dashboardDays; offset += bucketSize) {
    const start = 30 - dashboardDays + offset, end = Math.min(30,start+bucketSize), summary = summarizeSamples(records.filter(sample=>sample.day >= start && sample.day < end));
    points.push({summary,label:sampleDate(start)+(bucketSize > 1?'–'+sampleDate(end-1):''),value:rateValue(summary,chartMetric)});
  }
  return points;
}
function trendChart() {
  const series = samplePlatforms.slice(0,2).map(platform=>({platform,points:trendPoints(platform)}));
  const x = (i,count) => 48 + i * 544 / (count-1), y = value => 200 - value * 1.6;
  const axes = [0,25,50,75,100].map(value=>'<line class="chart-gridline" x1="48" y1="'+y(value)+'" x2="592" y2="'+y(value)+'"/><text class="chart-axis" x="35" y="'+(y(value)+4)+'" text-anchor="end">'+value+'%</text>').join('');
  const labels = series[0].points.map((point,i)=>'<text class="chart-axis" x="'+x(i,series[0].points.length)+'" y="229" text-anchor="middle">'+point.label.split('–')[0]+'</text>').join('');
  const lines = series.map(({platform,points},seriesIndex)=>{
    const validPoints = points.map((point,i)=>point.value == null ? null : [x(i,points.length),y(point.value),i]).filter(Boolean);
    const line = validPoints.map((point,i)=>(i?'L':'M')+point[0].toFixed(2)+','+point[1].toFixed(2)).join(' ');
    return '<g class="series-'+sampleSeries[seriesIndex]+'"><path class="chart-line" d="'+line+'"/>'+validPoints.map(([px,py,i])=>{
      const point = points[i], title = platform+' · '+point.label+' · '+effectMetrics[chartMetric].label+' '+formatRate(point.value)+'（'+point.summary[chartMetric]+'/'+point.summary.valid+'）';
      return '<circle class="chart-point" cx="'+px+'" cy="'+py+'" r="4" tabindex="0" role="button" aria-label="'+title+'" data-action="chart-point" data-item="'+seriesIndex+':'+i+'"><title>'+title+'</title></circle>';
    }).join('')+'</g>';
  }).join('');
  return '<section class="analysis-section trend-panel"><div class="section-heading"><div><h2>'+effectMetrics[chartMetric].label+'趋势</h2><p class="chart-subtitle">'+(dashboardDays === 7?'每日':'每 5 天')+'按有效样本计算 · 同口径观察</p></div><div class="chart-metrics" role="group" aria-label="趋势指标">'+Object.entries(effectMetrics).map(([key,metric])=>'<button data-chart-metric="'+key+'" aria-pressed="'+(chartMetric === key)+'">'+metric.label.replace('品牌','').replace('自有信源','')+'</button>').join('')+'</div></div><div class="chart-legend"><span class="legend-dot doubao"></span>豆包<span class="legend-dot chatgpt"></span>ChatGPT<span class="chart-caption">DeepSeek 暂无样本</span></div><div class="chart-container"><svg class="trend-chart" viewBox="0 0 640 245" role="group" aria-label="'+effectMetrics[chartMetric].label+'趋势图">'+axes+labels+lines+'</svg></div><p class="chart-tooltip" id="chart-tooltip" aria-live="polite">悬停或选择数据点，查看当期比率与样本数</p></section>';
}
function platformEffects() {
  return '<section class="analysis-section platform-effects"><div class="section-heading"><div><h2>各 AI 平台表现</h2><p class="chart-subtitle">'+effectMetrics[chartMetric].label+' · 已核验样本</p></div>'+button('查看回答 →','navigate',false,'monitor')+'</div><div class="platform-effect-list">'+samplePlatforms.map((platform,i)=>{
    const summary = summarizeSamples(sampleWindow().filter(sample=>sample.platform === platform)), value = rateValue(summary,chartMetric);
    return '<div class="platform-effect"><div class="platform-effect-heading"><span class="platform-icon">'+['豆','G','D'][i]+'</span><strong>'+platform+'</strong><span class="platform-rate">'+formatRate(value)+'</span></div><div class="comparison-track"><span class="'+sampleSeries[i]+'" style="width:'+(value ?? 0)+'%"></span></div><div class="platform-effect-meta"><span>'+(summary.valid?effectMetrics[chartMetric].numerator+' '+summary[chartMetric]+' / '+summary.valid+' 条':'暂无有效样本')+'</span><span>'+(summary.valid?summary.pending+' 条待核验':'待实测')+'</span></div></div>';
  }).join('')+'</div><div class="coverage-note">无有效样本显示「—」，不记作 0%。</div></section>';
}
function outputSummary() {
  const items = scoped(questions).filter(item=>!item.deleted);
  return '<section class="output-summary"><div><h2>运营产出</h2><p>业务进度与效果分开观察</p></div>'+[
    ['questions','启用问题',items.filter(item=>item.state === '启用').length,'questions'],
    ['content','内容稿件',scoped(articles).length,'content'],
    ['publishing','已核验发布',$('#brand').value === '全部品牌'?7:$('#brand').value === brands[0]?4:3,'publishing'],
    ['tasks','待处理任务',scoped(work).length,'tasks'],
  ].map(([glyph,label,value,page])=>'<button data-action="navigate" data-item="'+page+'">'+icon(glyph)+'<span>'+label+'<strong>'+value+'</strong></span>'+icon('arrow')+'</button>').join('')+'</section>';
}
function dashboardOverview() {
  const start = sampleDate(30-dashboardDays), end = sampleDate(29);
  return heading('效果总看板','了解品牌在 AI 回答中被看见、被推荐和被引用的情况。','<label class="period-select"><span class="sr-only">看板时间范围</span><select id="dashboard-period" aria-label="看板时间范围"><option value="7" '+(dashboardDays === 7?'selected':'')+'>近 7 天</option><option value="30" '+(dashboardDays === 30?'selected':'')+'>近 30 天</option></select></label>'+button(icon('plus')+'开始监测','sampling',true))+
    '<div class="dashboard-context"><span>'+start+' – '+end+'</span><span>网页联网 · 新会话 · 自然问法</span>'+button('指标口径','metrics')+'<span class="dashboard-updated">更新于 12.08 10:18 · 示例数据</span></div>'+effectKpis()+'<div class="effects-grid">'+trendChart()+platformEffects()+'</div>'+outputSummary()+'<div class="overview-columns dashboard-bottom"><section class="analysis-section"><div class="section-heading"><h2>待推进的工作</h2><a href="#tasks">全部任务 →</a></div>'+workList()+'</section><section class="analysis-section"><div class="section-heading"><h2>最近内容</h2><a href="#content">全部内容 →</a></div>'+scoped(articles).slice(0,3).map(article=>'<div class="work-row"><div class="work-copy">'+openTitle(article.title,'article',articles.indexOf(article))+'<p>'+article.brand+' · '+article.genre+'</p></div>'+status(article.state)+'</div>').join('')+'</section></div>';
}
