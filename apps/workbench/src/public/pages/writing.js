function weeklyTimezoneOptions(current){const common=[['Asia/Taipei','台北（Asia/Taipei）'],['Asia/Shanghai','北京 / 上海（Asia/Shanghai）'],['Asia/Hong_Kong','香港（Asia/Hong_Kong）'],['Asia/Singapore','新加坡（Asia/Singapore）'],['Asia/Tokyo','东京（Asia/Tokyo）'],['Europe/London','伦敦（Europe/London）'],['America/New_York','纽约（America/New_York）'],['America/Los_Angeles','洛杉矶（America/Los_Angeles）'],['UTC','协调世界时（UTC）']],known=new Set(common.map(([zone])=>zone));const zones=typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('timeZone'):[];for(const zone of [current,...zones])if(zone&&!known.has(zone)){common.push([zone,zone]);known.add(zone);}return common;}
const executorOptions=()=>data.workbuddy?.client_options||[['generic','通用（任意本地客户端）'],['workbuddy','WorkBuddy'],['trae','TRAE'],['kimi','Kimi Code'],['claude','Claude Code'],['antigravity','Antigravity'],['opencode','OpenCode']];
const executorName=()=>executorOptions().find(([id])=>id===(data.workbuddy?.executor||'generic'))?.[1]||'通用（任意本地客户端）';
const executorIcons={workbuddy:'workbuddy-color.svg',trae:'trae.svg',kimi:'kimi.svg',claude:'claude.svg',antigravity:'antigravity.svg',opencode:'opencode.svg'};
function executorMark(id){return '<span class="executor-logo">'+(id==='generic'?'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>':'<img src="/executor-icons/'+executorIcons[id]+'" width="28" height="28" alt="">')+'</span>';}
function executorIdentity(){
 const id=data.workbuddy?.executor||'generic';
 const picker='<div class="executor-quick-picker" role="group" aria-label="写作客户端">'+executorOptions().map(([key,name])=>'<button type="button" data-act="executor-select" data-id="'+key+'" aria-label="使用'+text(key==='generic'?'通用模式':name)+'" title="'+text(key==='generic'?'通用模式':name)+'" aria-pressed="'+(key===id)+'" '+(user.role!=='admin'?'disabled':'')+'>'+executorMark(key)+'</button>').join('')+'</div>';
 return '<div class="executor-identity">'+picker+'<div class="executor-identity-text"><span class="executor-caption">当前客户端</span><strong>'+text(id==='generic'?'通用模式':executorName())+'</strong><span class="executor-caption">'+(user.role==='admin'?'点击图标切换':'使用客户端自带模型写稿')+'</span></div></div>';
}
let executorSwitching=false;
async function selectExecutor(id){
 if(executorSwitching||id===data.workbuddy.executor)return;
 const focusBack=document.activeElement;executorSwitching=true;const buttons=[...(document.querySelectorAll?.('.executor-quick-picker button')||[])];buttons.forEach(b=>b.disabled=true);
 try{const saved=await post('/workbuddy/settings',{executor:id});data.workbuddy=saved;const identity=$('#root .executor-identity');if(identity)identity.outerHTML=executorIdentity();toast('已选择 '+(id==='generic'?'通用模式':executorName()));}
 finally{buttons.forEach(b=>b.disabled=false);executorSwitching=false;if(focusBack?.matches?.('.executor-quick-picker button')){if(focusBack.isConnected)focusBack.focus();else $('#root .executor-quick-picker button[aria-pressed="true"]')?.focus?.();}}
}

const executorCopyIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>';
function executorDirectory(){return '<div class="executor-directory"><span class="executor-directory-label">工作目录</span><code title="'+text(data.workbuddy.directory)+'">'+text(data.workbuddy.directory)+'</code><button type="button" class="executor-copy" data-act="executor-copy-directory" data-keep-dialog aria-label="复制工作目录">'+executorCopyIcon+'<span>复制</span></button></div>';}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeExecutorMenu();});
function closeExecutorMenu(){document.querySelectorAll?.('.executor-more[open]')?.forEach(el=>{const restore=el.contains(document.activeElement);el.removeAttribute('open');if(restore)el.querySelector('summary')?.focus();});}
async function copyExecutorText(value,label){
 try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(value);toast(label+'已复制');}
 catch{modal('复制'+label,[['','','display','<p>当前浏览器无法自动复制，请选中下面内容手动复制。</p><pre tabindex="0">'+text(value)+'</pre>']],null,'compact');}
}
function weeklyBatchRow(batch){
 const result=batch.state==='preparing'?'准备中':!batch.total?'无启用问题':'已派发 '+(batch.dispatched||0)+' / '+batch.total+' 篇';
 return '<li><time datetime="'+esc(batch.week_date)+'">'+text(batch.week_date)+' 周批次</time><span>'+text(result)+
  (batch.skipped?' · 跳过 '+text(batch.skipped):'')+(batch.expired?' · 过期 '+text(batch.expired):'')+(batch.deleted?' · 已删除 '+text(batch.deleted):'')+(batch.failed?' <span class="weekly-batch-failure">'+text(batch.failed)+' 篇失败</span>':'')+'</span></li>';
}
function weeklyPlanTime(config){
 const day=weeklyDayOptions.find(([value])=>value===(config.weekday||'Mon'))?.[1]||'周一';
 return uiText('每'+day+' '+config.time);
}
function weeklyPlanRow(plan){
 const {id,config,batches}=plan;
 const time=weeklyPlanTime(config);
 const title=config.name||time;
 const zone=weeklyTimezoneOptions(config.timezone).find(([value])=>value===config.timezone)?.[1]||config.timezone;
 const latest=batches[0];
 const actions=user.role==='admin'?rowActions(title,btn('编辑排期','workbuddy-weekly-settings',id),
  btn(config.enabled?'暂停':'启用','workbuddy-weekly-toggle',id),btn('删除排期','workbuddy-weekly-delete',id)):'';
 const history='<div class="weekly-history"><h4>最近批次</h4>'+
  (latest?'<ul class="weekly-batch-list">'+weeklyBatchRow(latest)+'</ul>':'<p class="muted">还没有派发记录</p>')+
  (batches.length>1?'<details data-weekly-history="'+esc(id)+'"><summary>更早的批次（'+(batches.length-1)+'）</summary><ul class="weekly-batch-list">'+batches.slice(1).map(weeklyBatchRow).join('')+'</ul></details>':'')+'</div>';
 return '<article class="weekly-plan" aria-label="'+esc(title)+'"><div class="weekly-plan-main"><div class="weekly-heading"><h3 translate="no">'+text(title)+'</h3>'+
  '<span class="tag '+(config.enabled?'success':'')+'">'+(config.enabled?'已启用':'已暂停')+'</span></div>'+
  '<p class="muted">'+(config.name?text(time)+' · ':'')+text(uiText(zone))+'</p><p class="muted">'+
  (config.account_ids.length?'已选 '+config.account_ids.length+' 个账号，逐篇审稿后发布':'仅写稿')+'</p></div>'+history+actions+'</article>';
}
function weeklyWritingPanel(weekly){
 if(!weekly?.schedules)return '';
 return '<section class="panel weekly-writing" aria-labelledby="weekly-writing-title"><div class="panel-head"><h2 id="weekly-writing-title">每周自动写稿</h2>'+
  (user.role==='admin'?btn('新增排期','workbuddy-weekly-new'):'')+'</div>'+
  (weekly.schedules.length?'<div class="weekly-plans">'+weekly.schedules.map(weeklyPlanRow).join('')+'</div>':
   '<div class="empty">'+text(uiText('暂无每周排期'))+'</div>')+'</section>';
}
let weeklyTogglePending=false;
async function toggleWeeklyWriting(id){
 if(weeklyTogglePending)return;
 const plan=data.workbuddy.weekly.schedules.find(plan=>plan.id===id);
 if(!plan)return;
 const enabled=!plan.config.enabled;
 const selector='[data-act="workbuddy-weekly-toggle"][data-id="'+id+'"]';
 const button=$(selector);
 const openHistory=[...(document.querySelectorAll?.('[data-weekly-history][open]')||[])].map(node=>node.dataset.weeklyHistory);
 weeklyTogglePending=true;
 if(button)button.disabled=true;
 try{
  const weekly=await post('/workbuddy/weekly/schedules/'+encodeURIComponent(id)+'/enabled',{enabled});
  data.workbuddy.weekly=weekly;
  const panel=$('.weekly-writing');
  if(panel){
   panel.outerHTML=weeklyWritingPanel(weekly);
   for(const key of openHistory){
    const history=$('[data-weekly-history="'+key+'"]');
    if(history)history.open=true;
   }
   $(selector)?.closest?.('.row-actions')?.querySelector('.row-more')?.focus();
  }
  toast(enabled?'已启用排期':'已暂停排期');
 }finally{
  weeklyTogglePending=false;
  if(button)button.disabled=false;
 }
}
function editWeeklySchedule(id='default'){
 const c=id?data.workbuddy.weekly.schedules.find(plan=>plan.id===id)?.config:null;
 if(id&&!c)return;
 const accounts=data.accounts.filter(a=>a.status==='available'&&by('channels',a.channel_id)?.status==='available')
  .map(a=>[a.id,by('channels',a.channel_id).name+' · '+a.alias]);
 const available=new Set(accounts.map(([id])=>id));
 const accountIds=c?.account_ids??[];
 for(const key of accountIds)if(!available.has(key))accounts.push([key,(by('accounts',key)?.alias||key)+'（不可用，保存前取消勾选）']);
 const timezone=c?.timezone||'Asia/Taipei';
 modal(id?'编辑每周排期':'新增每周排期',[
  ['','','display','<p class="weekly-config-intro">每周按所选时间，为所有已启用的问题各派发一篇写稿任务。</p>'],
  F('name','排期名称（可选）','text',c?.name||''),
  S('weekday','执行星期',weeklyDayOptions,c?.weekday||'Mon'),F('time','执行时间','time',c?.time||'10:00'),
  S('timezone','时区',weeklyTimezoneOptions(timezone),timezone),
  F('account_ids','审稿后发布的账号','optional-checks',accountIds,accounts,'只选择允许发布的账号，仍需在执行客户端逐篇审核。未选择账号时仅写稿。')
 ],async v=>{
  const path='/workbuddy/weekly/schedules';
  await api(id?path+'/'+encodeURIComponent(id):path,id?'PATCH':'POST',v);
  return ()=>{
   const control=id?'[data-act="workbuddy-weekly-settings"][data-id="'+id+'"]':'[data-act="workbuddy-weekly-new"]';
   $(control)?.focus?.();
   toast(id?'每周排期已保存':'已新增每周排期');
  };
 },'compact');
 $('#submit').textContent=id?'保存排期':'新增并启用';
}
function deleteWeeklySchedule(id){
 const plan=data.workbuddy.weekly.schedules.find(plan=>plan.id===id);
 if(!plan)return;
 const title=plan.config.name||weeklyPlanTime(plan.config);
 modal('删除排期',[
  F('','','display','<strong translate="no">'+text(title)+'</strong><p>'+text(uiText('删除后将停止此排期的自动派发，已生成的任务会保留。'))+'</p>')
 ],async()=>{
  await api('/workbuddy/weekly/schedules/'+encodeURIComponent(id),'DELETE');
  return ()=>{
   $('[data-act="workbuddy-weekly-new"]')?.focus?.();
   toast('已删除排期');
  };
 },'compact');
 $('#submit').textContent=uiText('确认删除');
 $('#cancel').focus?.();
}
function workbuddyPanel(){
 const w=data.workbuddy;
 if(!w?.enabled)return box('本地写作助手','<div class="empty"><p>本地文件协作尚未启用。</p><p>启用后可使用 WorkBuddy、TRAE、Kimi Code、Claude Code、Antigravity 或 OpenCode 写作。</p></div>');
 const more='<details class="executor-more"><summary>更多操作</summary><div class="executor-more-menu">'+btn('下载完整扫描指令','workbuddy-scan')+(isEdit()?btn('立即回收结果','workbuddy-collect'):'')+'</div></details>';
 const assets=w.draft_assets_instruction?'<details class="article-materials"><summary>每篇交稿素材 · 3 个标签、2 张封面（3:4 / 4:3）</summary><p>'+text(w.draft_assets_instruction)+'</p></details>':'';
 return box('本地写作助手','<div class="executor-connection">'+executorIdentity()+'<div class="executor-actions">'+(user.role==='admin'?btn('更换客户端','executor-settings'):'')+btn('获取接入指令','executor-guide','',true)+'</div></div>'+executorDirectory()+assets,more)+
 weeklyWritingPanel(w.weekly);
}

Object.assign(handlers,{
 'executor-select':selectExecutor,
 'executor-settings':()=>{closeExecutorMenu();modal('配置写作客户端',[
  F('executor','写作客户端','executor',data.workbuddy.executor||'generic',executorOptions(),'保存后更新接入指令，已领取任务仍由原客户端完成。')
 ],async v=>{data.workbuddy=await post('/workbuddy/settings',v);},'compact');},
 'executor-guide':()=>{closeExecutorMenu();modal('接入本地写作助手',[
  ['','','display','<ol class="executor-steps"><li><h3>选择工作目录</h3><p>在客户端打开本地会话，选择此文件夹。</p>'+executorDirectory()+'</li><li><h3>复制接入提示词</h3><pre>'+text(data.workbuddy.client_prompt)+'</pre>'+acts('<button type="button" class="primary" data-act="executor-copy-prompt" data-keep-dialog>'+executorCopyIcon+'复制接入提示词</button>','<button type="button" data-act="executor-prompt" data-keep-dialog>下载提示词</button>')+'</li><li><h3>设置定时扫描</h3><p>在客户端设置扫描频率，工作台按每周计划生成任务。</p></li></ol><p class="executor-guide-note">在客户端审稿；明确通过后按预设账号发布。保存配置不会自动启动客户端或创建定时任务。</p>']
 ],null,'compact');},
 'executor-copy-directory':()=>copyExecutorText(data.workbuddy.directory,'工作目录'),
 'executor-copy-prompt':()=>copyExecutorText(data.workbuddy.client_prompt,'接入提示词'),
 'executor-prompt':()=>download('GEO-本地写作助手-接入提示词.txt',data.workbuddy.client_prompt,'text/plain;charset=utf-8'),
 'workbuddy-weekly-settings':editWeeklySchedule,
 'workbuddy-weekly-new':()=>editWeeklySchedule(null),
 'workbuddy-weekly-toggle':toggleWeeklyWriting,
 'workbuddy-weekly-delete':deleteWeeklySchedule,
 'workbuddy-scan':()=>{closeExecutorMenu();download('GEO-本地写作助手-扫描指令.txt',data.workbuddy.scan_prompt,'text/plain;charset=utf-8');},
 'workbuddy-collect':async()=>{closeExecutorMenu();const r=await post('/workbuddy/collect',{});toast('已入库 '+r.imported+' 条，待核实 '+r.rejected+' 条');await render();},
 'workbuddy-detail':id=>{const j=data.workbuddy.jobs.find(j=>j.id===id);view('本地助手执行状态','<p>'+text(j.state)+' · '+text(dt(j.created_at))+'</p><p>'+text(j.error||'等待定时执行或查看回传结果')+'</p>'+jsonView(j));},
 'published-url-new':()=>saveForm('登记公开链接',[brandField(),F('public_url','公开文章链接','url'),F('title','文章标题（选填）','text'),F('channel','发布渠道（选填）','text')],'/published-urls',{source:'manual'}),
 'workbuddy-dispatch':async id=>{await post('/tasks/'+id+'/workbuddy',{authorized:true});toast('已写入本地写作队列');await render();}
});
let workbuddyPollBusy=false;
if(typeof window!=='undefined'&&typeof setInterval==='function')setInterval(async()=>{
 if(workbuddyPollBusy||document.hidden||!user||!['tasks','content','publishing'].includes(route)||$('#dialog')?.open||!data.workbuddy?.jobs.some(j=>['ready','running','preparing','timed_out'].includes(j.state)))return;
 if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;
 workbuddyPollBusy=true;
 try{const w=await api('/workbuddy/status');if(JSON.stringify(w.jobs)!==JSON.stringify(data.workbuddy.jobs))await render();}catch{}finally{workbuddyPollBusy=false;}
},4000);

// Each article type owns its prompt and local MD bindings.
const knowledgeNames={product:'产品知识库',methodology:'销售方法论库',scripts:'场景话术库',objections:'异议处理库'};
const templateKey=t=>t.id+'@'+t.version;
handlers['writing-templates']=async()=>{
 const result=await api('/writing-templates');data.writingTemplates=result;const t=result.active;
 view('分类提示词与知识库','<p>当前：'+text(t.name)+' · '+text(t.version)+'</p><p>各类模板均包含标题与证据检查，科普、对比分别配置解释框架和同口径比较方法。可逐类编辑写作要求、研究方法与知识库；切换只影响新任务。</p>'+acts(user.role==='admin'?btn('配置与版本','writing-template-edit','',true):'')+table(['文章类型','用途','预配知识库','操作'],t.genres.map(g=>[text(g.name),text(g.description),text((g.knowledge_ids||[]).map(id=>knowledgeNames[id]).join('、')||'未绑定'),rowActions(g.name,btn('查看提示词','writing-genre-view',g.id),btn('研究与质量标准','writing-method',g.id),user.role==='admin'&&btn('编辑并试写','writing-genre-edit',g.id),user.role==='admin'&&t.genres.length>1&&btn('删除此类','writing-genre-delete',g.id))]))+'<h3 id="writing-catalog">话术资料库</h3>'+table(['文档','状态','操作'],result.knowledge_catalog.map(k=>[text(k.file),k.available?'可用':'文件缺失',k.available?btn('查看原文','writing-knowledge-view',k.id):'']))+'<details><summary id="writing-history">版本历史</summary>'+table(['配置','版本','操作'],result.versions.map(v=>[text(v.name),text(v.version),rowActions(v.name+' v'+v.version,btn('查看','writing-template-view',templateKey(v)),user.role==='admin'&&btn('设为当前','writing-template-activate',templateKey(v)))]))+'</details>');
};
handlers['writing-knowledge-view']=async id=>{const k=await api('/writing-knowledge/'+id);view(k.name,'<pre>'+text(k.content)+'</pre>');};
handlers['writing-genre-view']=id=>{const g=data.writingTemplates.active.genres.find(g=>g.id===id);view(g.name+' · 预配提示词','<p>'+text(g.description)+'</p><pre>'+text(g.prompt||data.writingTemplates.active.instructions)+'</pre><p>知识库：'+text((g.knowledge_ids||[]).map(id=>knowledgeNames[id]).join('、')||'旧版本未绑定')+'</p>');};
function nextWritingVersion(){const t=data.writingTemplates.active,parts=t.version.split('.');do{parts[2]=String(Number(parts[2])+1);}while(data.writingTemplates.versions.some(v=>v.id===t.id&&v.version===parts.join('.')));return parts.join('.');}
async function saveWritingConfig(patch){const t=data.writingTemplates.active;await post('/writing-templates',{expected_active_hash:t.hash,config:{...t,version:nextWritingVersion(),...patch}});return ()=>handlers['writing-templates']();}
handlers['writing-genre-edit']=id=>{const g=data.writingTemplates.active.genres.find(g=>g.id===id);modal('编辑 '+g.name,[F('name','类型名称','text',g.name),T('description','用途边界',g.description),T('prompt','该类预配提示词',g.prompt||''),L('outline','文章结构（一行一项）',g.outline),M('knowledge_ids','预配知识库',data.writingTemplates.knowledge_catalog.map(k=>[k.id,k.name+(k.available?'':'（文件缺失）')]),g.knowledge_ids||[]),F('','','display',previewControls())],v=>saveWritingConfig({genres:data.writingTemplates.active.genres.map(x=>x.id===id?{...x,...v}:x)}));bindPreview(g);};
handlers['writing-genre-delete']=id=>{const g=data.writingTemplates.active.genres.find(g=>g.id===id);modal('删除文章类型',[['','','display','<p>从新建文章中移除“'+text(g.name)+'”。历史文章和任务继续保留。</p>']],()=>saveWritingConfig({genres:data.writingTemplates.active.genres.filter(x=>x.id!==id)}));};
handlers['writing-template-view']=key=>{const t=data.writingTemplates.versions.find(t=>templateKey(t)===key);view(t.name+' · '+t.version,table(['类型','提示词','知识库'],t.genres.map(g=>[text(g.name),text(g.prompt||t.instructions),text((g.knowledge_ids||[]).map(id=>knowledgeNames[id]).join('、'))])));};
handlers['writing-template-edit']=()=>{const t=data.writingTemplates.active;modal('写作配置新版本',[F('version','新版本号','text',nextWritingVersion()),F('name','配置名称','text',t.name),T('instructions','通用写作要求',t.instructions),L('knowledge_brand_names','话术资料库适用品牌（一行一个）',t.knowledge_brand_names||['成交天使','果冻科技'])],v=>saveWritingConfig(v));};
handlers['writing-template-activate']=key=>{const t=data.writingTemplates.versions.find(t=>templateKey(t)===key),hash=data.writingTemplates.active.hash;modal('切换写作配置',[['','','display','<p>新任务使用 '+text(t.name)+' · '+text(t.version)+'；已有任务保持原版本。</p>']],async()=>{await post('/writing-templates',{expected_active_hash:hash,activate_version:{id:t.id,version:t.version}});return ()=>handlers['writing-templates']();});};

handlers['article-knowledge-view']=async key=>{const [id,kid]=key.split('@'),a=by('articles',id),docs=await api('/articles/'+id+'/knowledge/'+a.current_version),doc=docs.find(d=>d.knowledge_id===kid);view(doc.name+' · 稿件v'+a.current_version+'知识库快照','<pre>'+text(doc.content)+'</pre>');};

handlers['geo-skill-result']=async id=>{const attempts=await api('/tasks/'+id+'/attempts'),results=attempts.map(a=>JSON.parse(a.output_json||'{}')).filter(o=>o.body);if(!results.length)return view('任务成果','<p>尚无成果回传，请在任务中心派发给本地写作助手，或等待执行完成。</p>');const out=results.at(-1);view(out.title,markdownPreview(out.body)+'<h3>缺口与未完成项</h3><p>'+text(out.missing||'未报告')+'</p>'+table(['格式','本机成果文件'],(out.artifacts||[]).map(a=>[text(a.format),text(a.path)]))+btn('下载 Markdown','geo-skill-download',id));};
handlers['geo-skill-download']=async id=>{const attempts=await api('/tasks/'+id+'/attempts'),out=attempts.map(a=>JSON.parse(a.output_json||'{}')).filter(o=>o.body).at(-1);if(!out)throw Error('尚无成果');download(out.title+'.md',out.body,'text/markdown;charset=utf-8');};

const editorialNames={knowledge:'品牌资料整理',intent:'客户问题研究',title:'标题优化',light:'结构优化',deep:'深度改写'};
function editorialPanel(kinds){const rows=(data.editorial||[]).filter(r=>kinds.includes(r.kind));const title=kinds.includes('knowledge')?'资料整理记录':kinds.includes('intent')?'问题研究记录':'内容优化记录';return box(title,(kinds.includes('light')?'<p class="muted">选择已有文章优化结构、深度改写或优化标题，也可导入外部旧文。原文与历史版本会保留，采纳后存为草稿。</p>':'')+(rows.length?table(['内容 / 品牌','处理方式','进度','操作'],rows.map(r=>[text(r.result?.title||r.name)+'<br><small>'+text(name(r.brand_id))+'</small>',text(editorialNames[r.kind]),tag(r.adopted.article_id?'已存为草稿':Object.keys(r.adopted).length?'已入库 '+Object.keys(r.adopted).length+' 条':r.result?'待采纳':r.state),btn(r.result?'查看与采纳':'查看进度','editorial-result',r.id)]),false,{search:'搜索处理记录'}):monitorEmpty('暂无记录',kinds.includes('knowledge')?'整理品牌资料后，处理记录会显示在这里。':kinds.includes('intent')?'研究客户问题后，处理记录会显示在这里。':'从稿件发起优化或导入旧文后，处理记录会显示在这里。')));}
async function editorialForm(kind,articleId='',brandId=''){
 const article=articleId?by('articles',articleId):null,mode=kind==='rewrite'?'light':kind,nonce=crypto.randomUUID();
 const executions=[...(data.workbuddy?.enabled?[['workbuddy','本地写作助手']]:[]),...(data.intentStatus?.enabled?[['ai','当前默认模型（按配置计费）']]:[])];
 if(!executions.length)return view('先配置生成方式','<p>请在系统设置配置默认模型，或启用本地写作助手后再生成。</p>'+btn('前往设置','nav','settings/system'));
 const fields=[...(article?[['','','display','<p>'+text(article.title)+' · v'+article.current_version+'</p>']]:[brandField(brandId||brand)]),...(kind==='rewrite'?[S('kind','优化程度',[['light','结构优化 · 保留观点，补强摘要、FAQ与引用'],['deep','深度改写 · 重建结构、拆分事实与检查证据']],'light')]:[]),T('brief',mode==='knowledge'?'整理目标与业务范围':mode==='intent'?'研究目标、客户角色与决策场景':'目标读者与本次优化要求',mode==='title'?'提供适合目标读者的标题候选，忠实于文章内容':mode==='knowledge'?'从提供的资料提取品牌事实、常见问答和禁用表达':mode==='intent'?'研究客户决策中的问题簇、追问链与证据缺口':'保留核心观点，提升结构、证据边界与可引用性'),...(!article?[T('original',mode==='knowledge'?'粘贴品牌或产品资料':mode==='intent'?'补充业务资料（选填）':'完整旧文（必填）')]:[]),F('source_url','参考来源链接（选填）','url'),T('source_excerpt','实际取得的来源原文（填写链接时必填）'),S('execution','生成方式',executions,executions[0][0])];
 modal(mode==='knowledge'?'整理品牌资料':mode==='intent'?'研究客户问题':mode==='title'?'优化文章标题':'优化文章内容',fields,async v=>{const body={kind:v.kind||mode,brand_id:article?.brand_id||v.brand_id,article_id:article?.id,brief:v.brief,original:v.original||'',materials:v.source_url?[{url:v.source_url,excerpt:v.source_excerpt}]:[],idem_key:nonce};const job=await post('/editorial/jobs',body);await post('/editorial/jobs/'+job.id+'/run',{authorized:true,execution:v.execution});return async()=>{await render();await handlers['editorial-result'](job.id);};});
 $('#submit').textContent='开始生成';
}
Object.assign(handlers,{
 'editorial-new':kind=>editorialForm(kind),
 'editorial-article':id=>editorialForm('rewrite',id),
 'editorial-title':id=>editorialForm('title',id),
 'editorial-knowledge':id=>editorialForm('knowledge','',id),
 'editorial-task-result':async id=>{const jobs=await api('/editorial/jobs'),job=jobs.find(r=>r.task_id===id);return job?handlers['editorial-result'](job.id):handlers['geo-skill-result'](id);},
 'editorial-result':async id=>{
  const r=await api('/editorial/jobs/'+id),out=r.result,p=out?.proposal;
  if(!out)return view(r.name,'<p>'+tag(r.state)+' · '+text(name(r.brand_id))+'</p><p>生成结果会显示在本页面。可刷新查看；资料已保存，无需再次创建。</p>'+acts(btn('刷新进度','editorial-result',id),isEdit()&&['queued','waiting_human','failed'].includes(r.state)&&btn('继续生成','editorial-run',id)));
  let structured='';
  if(r.kind==='knowledge')structured=table(['待核验事实','证据原句','采纳'],p.facts.map((f,i)=>[text(f.statement),text(f.excerpt),r.adopted[i]?'已入事实库':'待选择']))+acts(isEdit()&&p.facts.length&&btn('选择事实入库','editorial-select',id,true),isEdit()&&btn('设置品牌问答与禁用表达','editorial-profile',id));
  else if(r.kind==='intent')structured=table(['候选问题','问题簇 / 优先级','操作'],p.questions.map((q,i)=>[text(q.text),text(q.cluster)+' / '+text(q.priority),r.adopted[i]?'已入问题库':'待选择']))+(isEdit()&&p.questions.length?btn('选择问题入库','editorial-select',id,true):'');
  else if(r.kind==='title')structured=table(['标题候选','选择依据','操作'],p.titles.map((t,i)=>[text(t.title)+(t.duplicates?.length?'<br><small>'+text(uiText('相似标题')+' · '+t.duplicates[0].title)+'</small>':''),text(t.reason),isEdit()&&!r.adopted.article_id?btn('采用此标题','editorial-adopt-title',id+'@'+i):'']));
  else structured='<h3>优化正文</h3>'+markdownPreview(p.body)+'<h3>修改说明</h3><ul>'+p.changes.map(v=>'<li>'+text(v)+'</li>').join('')+'</ul>'+acts(isEdit()&&!r.adopted.article_id&&btn(r.article_id?'保存为原稿新版本':'保存为新稿','editorial-adopt',id,true));
  view(out.title,'<p>'+text(name(r.brand_id))+' · '+text(editorialNames[r.kind])+'</p>'+structured+(r.adopted.article_id?'<p>已保存稿件 v'+text(r.adopted.version)+'</p>'+btn('查看稿件','article-detail',r.adopted.article_id):'')+'<details class="article-materials"><summary>完整分析与质量检查</summary>'+markdownPreview(out.body)+'</details>'+(out.missing?'<h3>待补充资料</h3><p>'+text(out.missing)+'</p>':''));
 },
 'editorial-select':async id=>{const r=await api('/editorial/jobs/'+id),knowledge=r.kind==='knowledge',items=knowledge?r.result.proposal.facts:r.result.proposal.questions;modal(knowledge?'选择事实入库':'选择问题入库',[M('indices','选择需要保留的条目',items.map((x,i)=>[String(i),(r.adopted[i]?'[已入库] ':'')+(x.statement||x.text)])),['','','display','<p>'+(knowledge?'新事实进入待核验，沿用品牌事实的核验与公开许可流程。':'问题以候选状态入库，可在左侧问题库编辑和启用。')+'</p>']],async v=>{await post('/editorial/jobs/'+id+'/adopt',{indices:v.indices.map(Number)});return async()=>{await render();await handlers['editorial-result'](id);};});},
 'editorial-adopt-title':async key=>{const [id,index]=key.split('@');await post('/editorial/jobs/'+id+'/adopt',{index:Number(index)});await render();return handlers['editorial-result'](id);},
 'editorial-adopt':async id=>{await post('/editorial/jobs/'+id+'/adopt',{});await render();return handlers['editorial-result'](id);},
 'editorial-run':async id=>{const options=[...(data.workbuddy?.enabled?[['workbuddy','本地写作助手']]:[]),...(data.intentStatus.enabled?[['ai','当前默认模型（按配置计费）']]:[])];if(!options.length)throw Error('请先配置生成方式');await post('/editorial/jobs/'+id+'/run',{authorized:true,execution:options[0][0]});return handlers['editorial-result'](id);},
 'brand-editorial':id=>brandEditorialForm(id),
 'editorial-profile':async id=>{const r=await api('/editorial/jobs/'+id);return brandEditorialForm(r.brand_id,r.result.proposal);},
 'writing-method':async id=>{const method=await api('/writing-methods/'+id),config=await api('/writing-templates');if(user.role!=='admin')return view(method.name+' · 研究与质量标准','<pre>'+text(method.methodology)+'</pre>');modal(method.name+' · 研究与质量标准',[T('methodology','完整研究方法与质量要求',method.methodology)],v=>{data.writingTemplates=config;return saveWritingConfig({genres:config.active.genres.map(g=>g.id===id?{...g,methodology:v.methodology}:g)});});}
});
async function brandEditorialForm(id,suggestion){const profile=await api('/brands/'+id+'/editorial'),value=suggestion||profile;if(!isEdit())return view('品牌问答与禁用表达',table(['常见问题','回答口径'],value.faq.map(f=>[text(f.question),text(f.answer)]))+'<p>'+text(value.prohibited.join('；'))+'</p>');modal('品牌问答与禁用表达',[['','','display','<p>这些资料将用于本品牌后续写作。问答口径不代替已核验事实，禁用表达会随任务交给写作助手。</p>'],T('faq_text','常见问答（一行一组，问题与回答用 | 分隔）',value.faq.map(f=>f.question+' | '+f.answer).join('\n')),L('prohibited','禁用表达（一行一项）',value.prohibited)],v=>post('/brands/'+id+'/editorial',{expected_version:profile.version,faq:v.faq_text.split('\n').filter(x=>x.trim()).map(line=>{const at=line.indexOf('|');if(at<1)throw Error('每组问答请使用 | 分隔');return {question:line.slice(0,at).trim(),answer:line.slice(at+1).trim()};}),prohibited:v.prohibited}));}

function previewControls(){
 return '<details id="prompt-trial" class="article-materials"><summary>测试提示词</summary>'+
  '<p class="muted">使用上方未保存的内容和所选品牌资料试写。不会创建任务、入库或切换模板。</p>'+
  '<div data-trial-options></div><div role="status" data-trial-result></div></details>';
}
function bindPreview(genre){
 const panel=$('#prompt-trial');
 if(!panel?.querySelector)return;
 const active=data.writingTemplates.active;
 const options=panel.querySelector('[data-trial-options]'),output=panel.querySelector('[data-trial-result]');
 const field=(key,label)=>'<label class="form-field"><span>'+uiText(label)+'</span>'+selectField('<select data-trial-'+key+'></select>')+'</label>';
 const option=(value,label)=>'<option translate="no" value="'+esc(value)+'">'+text(label)+'</option>';
 const find=k=>panel.querySelector('[data-trial-'+k+']');
 let busy=false;
 panel.ontoggle=async()=>{
  if(!panel.open||options.childElementCount||busy)return;
  busy=true;output.textContent=uiText('正在加载…');
  try{
   const questions=await api('/questions'),settings=data.modelSettings;
   if(!panel.isConnected)return;
   options.innerHTML=field('brand','归属品牌')+searchField('搜索试写问题','data-trial-filter')+field('question','客户问题')+field('model','试写模型')+
    '<label class="check"><input type="checkbox" data-trial-pair>同时试写当前版本进行对比（生成两篇）</label>'+
    '<label class="check"><input type="checkbox" data-trial-consent>允许向模型发送问题与相关资料，调用可能计费</label>'+
    '<button type="button" data-trial-run>开始试写</button>';
   output.textContent='';
   const br=find('brand'),q=find('question'),model=find('model'),run=find('run'),filter=find('filter');
   br.innerHTML=data.brands.map(b=>option(b.id,b.name)).join('');
   if(brand)br.value=brand;
   model.innerHTML=option('',uiText('默认写作模型'))+(settings?.configs||[]).filter(c=>c.has_key).map(c=>option(c.id,c.name+' · '+c.model)).join('');
   function refresh(){
    const matches=questions.filter(x=>x.brand_id===br.value&&x.status==='active'&&x.text.toLowerCase().includes(filter.value.trim().toLowerCase()));
    q.innerHTML=matches.map(x=>option(x.id,x.text)).join('')||option('',uiText('没有匹配的已启用问题'));
    run.disabled=!matches.length;
   }
   br.onchange=filter.oninput=refresh;
   filter.onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
   refresh();
   const form=$('#dialog-form');
   function invalidate(){output.textContent='';find('consent').checked=false;}
   $('#dialog-body').oninput=e=>{if(e.target!==find('consent'))invalidate();};
   run.onclick=async()=>{
    if(!find('consent').checked){output.textContent=uiText('请先确认试写授权');return;}
    const question=questions.find(x=>x.id===q.value);
    if(!question||run.disabled)return;
    const fd=new FormData(form);
    const changes={name:fd.get('name'),description:fd.get('description'),prompt:fd.get('prompt'),outline:fd.get('outline').split('\n').map(x=>x.trim()).filter(Boolean),knowledge_ids:fd.getAll('knowledge_ids')};
    const body={brand_id:br.value,question_id:q.value,question_version:question.current_version,genre:genre.id,model_id:model.value,expected_active_hash:active.hash,changes,compare:find('pair').checked,authorized:true};
    const controls=[...$('#dialog-body').querySelectorAll('input,select,textarea,button'),$('#submit')].filter(el=>!el.disabled);
    controls.forEach(el=>el.disabled=true);
    output.textContent=uiText('正在试写…');
    try{
     const {results}=await post('/writing-templates/preview',body);
     output.innerHTML=results.map((r,i)=>'<h3>'+uiText(i===0&&results.length===2?'当前版本':'未保存版本')+'</h3>'+
      '<p translate="no">'+text(r.model)+' · '+text(r.knowledge.join('、')||uiText('未绑定'))+'</p><strong translate="no">'+text(r.title)+'</strong>'+
      articleQualityPanel(r.quality).replace('id="article-quality"','')+'<details><summary>预览正文</summary>'+markdownPreview(r.body)+'</details>').join('');
    }catch(e){output.textContent=uiText(e.message);}
    finally{if(panel.isConnected){controls.forEach(el=>el.disabled=false);find('consent').checked=false;run.focus();}}
   };
  }catch(e){output.textContent=uiText(e.message);}
  finally{busy=false;}
 };
}
