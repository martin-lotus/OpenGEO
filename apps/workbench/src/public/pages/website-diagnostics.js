const websitePath='/website-diagnostics';
const websiteScore=score=>score==null?'—':String(score)+'/100';
const websiteState=record=>record.state==='succeeded'?(record.score==null?'正文读取受限':'检测完成'):record.state==='running'?'检测中':'检测失败';
const websiteBrand=record=>record.brand_id?name(record.brand_id):'未关联品牌';
let websiteStarting=false;
const websiteModelLabel='使用默认模型 API 补充 AI 优化建议';
function websiteStartForm(){
 if(!isEdit())return '';
 const options=[['','未关联品牌'],...brandOpts()].map(([id,label])=>'<option value="'+esc(id)+'"'+(id===brand?' selected':'')+'>'+text(label)+'</option>').join('');
 return '<section class="website-start-panel"><form id="website-start-form" aria-label="开始检测"><fieldset class="website-start-inputs"'+(websiteStarting?' disabled':'')+'>'+
  '<div class="website-start-fields"><label class="form-field"><span>关联品牌</span>'+selectField('<select name="brand_id">'+options+'</select>')+'</label>'+
  '<label class="form-field"><span>官网或网页地址</span><input id="website-url" name="url" type="text" inputmode="url" required spellcheck="false" placeholder="https://example.com" value="'+esc(by('brands',brand)?.website||'')+'"></label></div>'+
  '<div class="website-start-controls"><div class="website-start-option"><label class="check"><input name="ai" type="checkbox" checked aria-describedby="website-model-hint"><span>'+text(websiteModelLabel)+'</span></label><p id="website-model-hint" class="field-hint">AI 建议可能消耗模型额度。</p></div>'+
  '<button id="website-start-submit" class="primary" type="submit"'+(websiteStarting?' disabled aria-busy="true"':'')+'>开始检测</button></div></fieldset>'+
  '<p id="website-start-progress" class="field-hint" role="status"'+(websiteStarting?'':' hidden')+'>正在检测，请稍候。</p><p id="website-start-error" class="error" role="alert" hidden></p></form></section>';
}
function websitePage(){
 const records=data.websiteDiagnostics||[];
 const recent=records.find(record=>record.state==='succeeded');
 const latest=recent?box('最近完成的检测',
  '<div class="website-latest"><div><strong translate="no">'+text(recent.title||recent.url)+'</strong><div class="muted website-url">'+links(recent.final_url||recent.url)+'</div><p class="muted">'+text(websiteBrand(recent))+' · '+text(dt(recent.finished_at))+'</p></div><div class="website-score"><small>GEO 基础评分</small><strong>'+text(websiteScore(recent.score))+'</strong></div></div><p class="muted">评分依据本次网页源代码的可读取信号，AI 推荐与引用表现可在 AI 监测中查看。</p>',btn('查看报告','website-detail',recent.id)):'';
 const rows=records.map(record=>[
  '<strong class="website-url" translate="no">'+text(record.title||record.url)+'</strong><div class="muted website-url">'+links(record.url)+'</div>',
  text(websiteBrand(record)),text(websiteScore(record.score)),
  '<span class="tag '+statusTone(record.state==='succeeded'&&record.score==null?'unknown':record.state)+'">'+text(websiteState(record))+'</span>'+(record.error?'<p class="muted">'+text(record.error)+'</p>':''),
  text(dt(record.created_at)),
  rowActions(record.title||record.url,btn('查看报告','website-detail',record.id),isEdit()&&record.state!=='running'&&btn('重新检测','website-retest',record.id))
 ]);
 return '<div class="website-page">'+websiteStartForm()+latest+box('诊断历史',table(['网页','品牌','评分','状态','检测时间','操作'],rows,false,{
  search:'搜索网页、品牌或状态',empty:monitorEmpty('暂无官网诊断记录','检测完成后会在此显示报告。')
 }),refreshPageButton())+'</div>';
}
function bindWebsiteStart(){
 const form=$('#website-start-form');
 if(!form?.elements)return;
 const field=name=>form.elements.namedItem(name);
 const brandSelect=field('brand_id'),urlInput=field('url'),submit=$('#website-start-submit');
 const inputs=form.querySelector('fieldset');
 const error=$('#website-start-error'),progress=$('#website-start-progress');
 brandSelect.onchange=()=>{urlInput.value=by('brands',brandSelect.value)?.website||'';error.hidden=true;};
 form.oninput=()=>{error.hidden=true;};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(websiteStarting)return;
  const revision=dialogRevision;
  const payload={brand_id:brandSelect.value,url:urlInput.value.trim(),ai:field('ai').checked};
  websiteStarting=true;inputs.disabled=true;submit.disabled=true;submit.setAttribute('aria-busy','true');progress.hidden=false;error.hidden=true;
  try{
   const result=await post(websitePath,payload);
   const samePage=route==='website'&&form.isConnected&&revision===dialogRevision;
   if(samePage&&brand&&result.brand_id!==brand)brand=result.brand_id||'';
   websiteStarting=false;
   if(route==='website'){
    await render();
    if(samePage&&route==='website'&&revision===dialogRevision)view('官网诊断报告',websiteReportMarkup(result));
   }
  }catch(e){
   if(form.isConnected){error.textContent=e.message;error.hidden=false;}
   else toast(e.message);
  }finally{
   websiteStarting=false;
   const current=$('#website-start-submit');
   if(current){$('#website-start-form fieldset').disabled=false;current.disabled=false;current.removeAttribute('aria-busy');$('#website-start-progress').hidden=true;}
  }
 };
}
function websiteResource(file){
 const status={found:'已发现',missing:'未发布',invalid:'格式异常',unknown:'无法核实'}[file.status];
 return text(status)+(file.status==='found'&&file.detail?'<p>'+text(file.detail)+'</p>':'')+(file.http_status!=null?' · HTTP '+text(file.http_status):'')+'<div class="website-url">'+links(file.url)+'</div>'+(file.error?'<p class="muted">'+text(file.error)+'</p>':'');
}
function websiteCheckList(checks){
 return '<ul class="website-checks">'+checks.map(check=>'<li><div class="website-check-title"><strong>'+text(check.label)+'</strong><span class="tag '+(check.status==='pass'?'success':check.status==='fail'?'waiting':'')+'">'+text({pass:'通过',fail:'待优化',info:'参考信息'}[check.status])+'</span></div><p translate="no">'+text(check.evidence)+'</p>'+(check.status==='fail'?'<p class="muted">'+text(check.action)+'</p>':'')+'</li>').join('')+'</ul>';
}
function websiteReportMarkup(record){
 const report=record.report;
 const meta='<p class="website-url">'+links(record.url)+'</p><p class="muted">'+text(websiteBrand(record))+' · '+text(dt(record.created_at))+'</p>';
 if(!report)return meta+'<div class="empty"><strong>'+text(websiteState(record))+'</strong><p>'+text(record.error||'检测正在进行，请稍后刷新报告。')+'</p></div>'+acts(record.state==='running'?btn('刷新报告','website-detail',record.id):isEdit()&&btn('重新检测','website-retest',record.id,true));
 const comparison=record.comparison;
 const summary='<div class="website-report-summary"><div><small>GEO 基础评分</small><strong>'+text(websiteScore(report.score))+'</strong></div><div><small>HTTP 状态</small><strong>'+text(report.http_status)+'</strong></div>'+(comparison?'<div><small>较上次检测</small><strong>'+text((comparison.delta>0?'+':'')+comparison.delta)+' 分</strong></div>':'')+'</div>';
 const compared=comparison?'<p class="muted">'+text(dt(comparison.created_at))+' · '+text('上次评分')+' '+text(websiteScore(comparison.score))+' '+btn('查看上次报告','website-detail',comparison.id)+'</p>'+(comparison.resolved.length?'<p>本次未再发现：'+text(comparison.resolved.join('、'))+'</p>':'')+(comparison.added.length?'<p>新增问题：'+text(comparison.added.join('、'))+'</p>':'')+(comparison.unverified?.length?'<p>本次无法核实：'+text(comparison.unverified.join('、'))+'</p>':''):'';
 const dimensions='<h3>检测维度</h3>'+Object.entries(report.dimensions).map(([key,d])=>'<details class="website-dimension"><summary><span>'+text(d.label)+' <small>'+text(report.weights[key])+'%</small></span><strong>'+text(websiteScore(d.score))+'</strong></summary>'+websiteCheckList(d.checks)+'</details>').join('');
 const discovery=report.discovery;
 const discoveryMarkup='<h3>抓取与索引</h3>'+table(['检测项','观察结果'],[
  ['robots.txt',websiteResource(discovery.robots)+(discovery.robots.declared_sitemaps.length?'<p class="muted">声明的站点地图</p>'+discovery.robots.declared_sitemaps.map(url=>'<div class="website-url">'+links(url)+'</div>').join(''):'')],['sitemap.xml',websiteResource(discovery.sitemap)+(discovery.sitemap.status==='found'&&!discovery.sitemap.detail?'<p>'+text(discovery.sitemap.locations)+' 个 loc 条目</p>':'')],['llms.txt',websiteResource(discovery.llms)+(discovery.llms.status==='found'&&discovery.llms.excerpt?'<p class="muted" translate="no">'+text(discovery.llms.excerpt)+'</p>':'')],
  ...(discovery.extras||[]).map(file=>[text(file.name)+' · '+text('可选'),websiteResource(file)]),
  ['索引及摘要指令',(discovery.indexing.restrictions.length?'':text('未发现常见限制指令'))+discovery.indexing.meta.map(item=>'<p translate="no">'+text(item.agent)+': '+text(item.value)+'</p>').join('')+(discovery.indexing.header?'<p translate="no">X-Robots-Tag: '+text(discovery.indexing.header)+'</p>':'')]
 ],true)+'<details class="website-dimension"><summary>查看 robots.txt 爬虫规则</summary>'+table(['爬虫','规则判断'],discovery.robots.decisions.map(item=>[text(item.agent),text({allowed:'未禁止',blocked:'已限制',unknown:'无法核实'}[item.status])+'<div class="muted website-url" translate="no">'+text(item.rule)+'</div>']),true)+'</details><p class="muted">根据当前网页地址和公开文件判断访问规则；实际抓取由各平台决定。llms.txt 为可选项。</p>';
 const recommendations=report.recommendations.length?'<ul class="website-checks">'+report.recommendations.map(item=>{
  const ai=report.ai?.items?.find(extra=>extra.id===item.id);
  return '<li><div class="website-check-title"><strong>'+text(item.title)+'</strong><span class="tag '+(item.priority==='urgent'?'waiting':'')+'">'+text({urgent:'优先处理',recommended:'建议优化',optional:'可选'}[item.priority])+'</span></div><p class="muted" translate="no">'+text(item.evidence)+'</p><p>'+text(item.action)+'</p>'+(ai?'<p><strong>AI 建议</strong> '+text(ai.action)+'</p>':'')+(item.code?'<details><summary>查看代码草稿</summary><pre class="website-code" translate="no">'+text(item.code)+'</pre></details>':'')+'</li>';
 }).join('')+'</ul>':'<p class="muted">本次规则检测未发现待优化项。</p>';
 return meta+(record.final_url!==record.url?'<p>最终网页 '+links(record.final_url)+'</p>':'')+summary+compared+
  '<p class="muted">检测依据网页源代码，综合评分按结构化数据 30%、内容结构 30%、Meta 信息 20%、引用与链接 20% 加权。抓取与索引单独核对。</p>'+
  (report.limited?'<p class="website-warning">页面正文读取受限，暂不计算综合评分。动态渲染内容需要补充检查。</p>':'')+
  dimensions+discoveryMarkup+'<h3>优化建议</h3>'+(report.ai?.status==='unavailable'?'<p class="muted">AI 建议暂不可用，已保留规则优化建议。</p>':report.ai?.status==='completed'?'<p class="muted">已补充 AI 建议 · '+text(report.ai.model)+'</p>':'')+recommendations+
  acts(isEdit()&&btn('重新检测','website-retest',record.id,true));
}
async function websiteDetail(id){
 const record=await api(websitePath+'/'+encodeURIComponent(id));
 view('官网诊断报告',websiteReportMarkup(record));
}
function websiteForm(record){
 const fields=[F('','','display','<p>'+text(websiteBrand(record))+'</p><p class="website-url">'+links(record.url)+'</p>'),
  K('ai',websiteModelLabel,true),F('','','display','<p class="field-hint">AI 建议可能消耗模型额度。</p>')];
 modal('重新检测',fields,async values=>{
  const result=await post(websitePath,{brand_id:record.brand_id,url:record.url,ai:values.ai});
  if(route==='website'&&brand&&result.brand_id!==brand)brand=result.brand_id||'';
  return ()=>{if(route==='website')view('官网诊断报告',websiteReportMarkup(result));};
 },'compact');
 $('#submit').textContent='重新检测';
}
