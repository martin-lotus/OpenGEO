function samplingDetail(){
 const answers=filter('answers').filter(a=>!trendPlatform||a.platform===trendPlatform).sort((a,b)=>Date.parse(b.observed_at)-Date.parse(a.observed_at));
 const natural=trendMetrics[trendMetric].denominator==='n';
 const valid=answers.filter(a=>natural?isTrendAnswer(a):a.task_state==='succeeded'&&a.classification&&a.classification!=='unknown');
 const rows=(list,empty)=>table(['采样时间','品牌 / 问题','平台','操作'],list.map(a=>[
  text(dt(a.observed_at)),text(name(a.brand_id))+' · '+text(a.question)+'<p class="muted">'+text(questionKinds[a.question_kind]||a.question_kind)+' · '+monitorAnswerStatus(a)+'</p>',platformLabel(a.platform)+'<small class="monitor-meta">'+text(monitorSource(a.source_type))+'</small>',btn('查看回答原文','answer-detail',a.id)
 ]),false,{empty,adjustable:true});
 const pending=answers.filter(a=>a.task_state==='review_required'&&(!natural||a.question_kind==='natural'));
 return '<div class="monitor-toolbar"><div>'+icon('monitor')+'<span>'+text(brand?name(brand):'全部品牌')+'</span><span class="monitor-period">'+text(overviewPeriodLabel())+'</span>'+(trendPlatform?'<span class="monitor-period">'+trendPlatformLabel()+'</span>':'')+'</div>'+overviewPeriodButtons()+'</div>'+box('趋势对应的回答 · '+trendMetrics[trendMetric].label,rows(valid,monitorEmpty('暂无趋势对应的回答',natural?'采集并核验自然问题回答后，符合趋势统计条件的记录会出现在这里。':'采集并核验回答后，符合趋势统计条件的记录会出现在这里。')),btn('返回效果总看板','nav','overview'))+
  (pending.length?box('待复核回答 · 尚未计入趋势',rows(pending,monitorEmpty('当前范围暂无待复核回答','新采集且尚未完成核验的回答会出现在这里。'))):'');
}
