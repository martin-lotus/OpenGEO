// F02 workspace: server-side question pages, immutable rule revisions and explicit handoffs.
const questionKinds={natural:'自然问题',information:'信息类问题',brand:'品牌问题',comparison:'对比问题'};
function questionParams(){const params=new URLSearchParams({...questionQuery,...brand?{brand_id:brand}:{}});if(questionQuery.status==='disabled'){params.delete('status');params.set('enabled','0');}return params.toString();}
function questionsPage(){return '<div class="question-workspace"><section class="question-library-pane" aria-label="客户问题库">'+questionLibrary()+'</section>'+(isEdit()?'<details id="question-tools" class="question-expansion-pane" aria-label="拓词工具" '+(expansionOpen?'open':'')+'><summary>拓展客户问题 · 场景拓词与问题研究</summary>'+sceneWorkspace()+box('客户问题研究','<p>围绕业务资料梳理问题簇、追问链和证据缺口，选择有价值的问题入库。</p>',btn('研究客户问题','editorial-new','intent'))+editorialPanel(['intent'])+'</details>':'')+'</div>';}
function questionSelectionActions(){const trash=questionQuery.deleted==='1',n=selectedQuestions.size;
 const action=(label,id)=>selectionButton(id,label,'question-bulk',id,!n);
 const current=data.questionPage.items.filter(q=>selectedQuestions.has(q.id)).length;
 const message=text(selectionSummary(n,current)).replace(String(n),'<strong id="question-selection-count">'+n+'</strong>');
 return selectionBar('question',trash?action('恢复所选','restore'):
  selectionButton('write','创作','question-create-selected','',false,true)+selectionButton('monitor','监测','question-sample')+
  action('启用','active')+action('停用','disabled')+action('删除','delete'),message,!n);
}
function syncQuestionSelection(){
 const rows=data.questionPage.items;
 syncPageCheckbox('question',rows.filter(q=>selectedQuestions.has(q.id)).length,rows.length);
 const actions=$('#question-selection-actions');
 if(actions)actions.innerHTML=questionSelectionActions();
}
function selectQuestionPage(checked){
 for(const q of data.questionPage.items)checked?selectedQuestions.set(q.id,q):selectedQuestions.delete(q.id);
 for(const input of document.querySelectorAll('[data-question-select]'))input.checked=checked;
 syncQuestionSelection();
}
function questionLibrary(){const p=data.questionPage,trash=questionQuery.deleted==='1';
 const select=(key,label,options)=>selectField('<select data-question-filter="'+esc(key)+'" aria-label="'+esc(label)+'">'+options.map(([v,n])=>'<option value="'+esc(v)+'" '+(questionQuery[key]===v?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>');
 return '<div class="page-actions">'+acts(btn('导出 JSON','question-export'),btn('导出 CSV','question-csv'),!trash&&isEdit()&&btn('监测启用问题','question-sample-brand'))+'</div>'+
 '<div class="collection-toolbar list-toolbar">'+searchField('搜索问题、主题或来源','id="question-search" value="'+esc(questionQuery.search)+'"')+select('status','筛选问题状态',[['','全部状态'],...choices('active','disabled')])+select('genre','筛选问题分组',[['','全部分组'],...questionGenres()])+btn(trash?'返回问题库':'回收站','question-trash')+'</div>'+
 '<div id="question-results">'+questionResults()+'</div>';}
function questionResults(){const p=data.questionPage,rows=p.items,trash=questionQuery.deleted==='1';return (trash?'<p class="muted">删除的问题可恢复；恢复后保持停用。历史回答、文章和已创建任务保留。</p>':'')+(isEdit()?'<div id="question-selection-actions">'+questionSelectionActions()+'</div>':'')+
 table([...(isEdit()?['选择']:[]),'客户问题','分组','状态','操作'],rows.map(q=>[
 ...(isEdit()?[rowCheckbox('question',q.id,q.text,selectedQuestions.has(q.id))]:[]),
 '<button type="button" class="question-title" translate="no" data-act="question-detail" data-id="'+esc(q.id)+'">'+text(q.text)+'</button><p class="muted">'+text([!brand?name(q.brand_id):'',q.theme].filter(Boolean).join(' · '))+'</p>',
 isEdit()&&!trash?'<span class="select-field select-inline"><select class="question-state question-genre" aria-label="问题分组：'+esc(q.text)+'" data-question-genre="'+esc(q.id)+'" data-version="'+q.current_version+'">'+(questionGenreName(q)==='未分组'?'<option disabled selected>未分组</option>':'')+questionGenres().map(([v,n])=>'<option value="'+esc(v)+'" '+(q.genre===v?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></span>':text(questionGenreName(q)),
 isEdit()&&!trash?'<span class="select-field select-inline"><select class="question-state '+(q.status==='active'?'enabled':'')+'" aria-label="问题状态：'+esc(q.text)+'" data-question-status="'+esc(q.id)+'">'+choices('active','disabled').map(([v,n])=>'<option value="'+esc(v)+'" '+(questionState(q)===v?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></span>':tag(questionState(q)),
 trash?rowActions(q.text,btn('详情','question-detail',q.id),isEdit()&&btn('恢复','question-restore',q.id)):rowActions(q.text,isEdit()&&btn('创作','question-create',q.id),isEdit()&&btn('删除','question-delete',q.id))
 ]),true,{pick:isEdit()?'question':'',empty:questionQuery.search.trim()||questionQuery.status||questionQuery.genre||questionQuery.priority
  ?monitorEmpty('没有符合条件的问题','试试其他关键词或筛选条件。')
  :trash?monitorEmpty('回收站为空','删除的客户问题会出现在这里。'):monitorEmpty('当前范围还没有客户问题','新增或导入问题后，就可以在这里管理。')})+
 listPagination(p.total,p.page,Math.max(1,Math.ceil(p.total/p.page_size)),'data-act="question-prev"','data-act="question-next"','id="question-count"',rows.length?'collection-footer':'')+'<p class="muted">启用的问题可进入监测与每周写作计划；点击问题查看来源、编辑及历史记录。</p>';}
function questionBulk(action,ids=[...selectedQuestions.keys()]){if(!ids.length)return toast('请先选择问题');if(ids.length>500)return toast('每次最多操作 500 条，请减少选择');const label={delete:'删除',restore:'恢复',active:'启用',disabled:'停用'}[action];
 const run=async()=>{await post('/questions/bulk',{action,question_ids:ids});selectedQuestions.clear();questionQuery.page=1;};
 if(action==='delete'){const current=new Map(data.questionPage.items.map(q=>[q.id,q.text]));modal('确认删除 '+ids.length+' 条客户问题',[['','','display','<p>将移入回收站并停用，可随时恢复。历史回答、文章和已创建任务保留；已创建任务不会自动取消。</p><p>本次共 '+ids.length+' 条，请核对以下问题；跨页选择也会计入。</p><ul>'+ids.slice(0,10).map(id=>'<li>'+text(current.get(id)||'其他页面的已选问题')+'</li>').join('')+'</ul>']],run);$('#submit').textContent='确认删除';}
 else return run().then(()=>{toast('已'+label+' '+ids.length+' 条'+(action==='restore'?'，请按需重新启用':''));return render();});
}
function intentWorkspace(){return sceneWorkspace();}
async function ruleForm(id){if(id)return loadSceneRun(id);await render();}
function provenanceHTML(c){if(c.provenance_status==='ai_free')return tag('AI 自由生成 · 无确定规则');if(!c.provenance?.length)return tag('历史来源 unknown');return c.provenance.map(p=>'<div>'+tag(p.rule_id+' v'+p.rule_version)+'<small>'+Object.entries(p.slot_terms_snapshot).map(([k,v])=>text(data.intentCatalog.slots[k])+': '+text(v)).join('；')+' · '+text(p.sentence_version==='ai-scene/1'?'AI 场景生成':p.sentence_version)+'</small></div>').join('');}
async function showIntentRun(id){return loadSceneRun(id);}
async function editIntentCandidate(id){return editSceneCandidate(id);}

async function showQuestion(id){const q=await api('/questions/'+id+'/detail');view('问题详情 · '+q.text,
 '<p>'+text(questionGenreName(q))+' · '+text(questionKinds[q.kind])+' '+tag(questionState(q))+' · v'+q.current_version+' · '+text(q.origin||'unknown')+'</p>'+table(['版本','问法','主题 / 客群','场景 / 语种地区','时间'],q.versions.map(v=>['v'+v.version,text(v.text),text(v.theme)+' / '+text(v.audience),text(v.scenario||'unknown')+' / '+text(v.locale||'unknown')+' / '+text(v.region||'unknown'),text(dt(v.created_at))]))+
 (q.provenance.editorial_request_id?'<h3>客户问题研究</h3><p>问题簇：'+text(q.provenance.cluster)+' · 独立问法：'+text(q.provenance.standalone_rewrite)+'</p>'+btn('查看研究依据与追问链','editorial-result',q.provenance.editorial_request_id):'')+'<h3>入库来源与人工修改记录</h3><p>'+text(q.provenance.source||'unknown')+' · 批次修订 '+text(q.provenance.revision??'unknown')+' · '+text(q.provenance.model||'本地 / 未记录')+' · '+(q.provenance.manually_modified?'已人工修改':'未记录人工修改')+'</p>'+provenanceHTML({provenance_status:q.provenance.combinations?.length?(q.provenance.source==='ai'?'ai_composed':'rules'):q.provenance.source==='ai'?'ai_free':'unknown',provenance:q.provenance.combinations})+'<h3>各版本原始回答</h3>'+table(['问题版本','平台 / 模式','原文摘要','操作'],q.answers.map(a=>['v'+a.question_version,text(platformDisplayName(a.platform))+' / '+text(a.source_type),text(short(a.answer_text)),btn('原文与引用','answer-detail',a.id)]))+
 acts(isEdit()&&questionQuery.deleted!=='1'&&btn('生成文章','question-create',q.id,true),isEdit()&&questionQuery.deleted!=='1'&&q.status==='active'&&btn('监测此题','question-sample-one',q.id),isEdit()&&questionQuery.deleted!=='1'&&btn('编辑新版本','question-edit',q.id)));}
async function questionImport(){modal('导入客户问题',[brandField(),S('format','导入格式',[['lines','每行一个问法'],['json','导出的 JSON']],'lines'),T('lines','粘贴问法或导出 JSON（每次最多 50 条，保存后自动启用，重复项跳过）'),S('genre','分组',questionGenres(),'')],async v=>{const body={brand_id:v.brand_id,questions:v.format==='json'?JSON.parse(v.lines).questions:v.lines.split('\n').map(x=>x.trim()).filter(Boolean).map(text=>({text,genre:v.genre}))},plan=await post('/questions/import',{...body,dry_run:true});const result=await post('/questions/import',{...body,dry_run:false,preview_token:plan.preview_token});
 return ()=>toast('已启用 '+result.imported.length+' 条，跳过重复 '+result.duplicates+' 条');
});}
async function sampleSelected(ids=[]){await navigate('monitor/answers');return webMonitorStart(ids);}

Object.assign(handlers,{
 'intent-candidate-page':value=>{const [id,page]=value.split(':');return showIntentRun(id,Number(page));},'question-detail':showQuestion,'question-prev':()=>{questionQuery.page--;return render()},'question-next':()=>{questionQuery.page++;return render()},
 'question-filter':()=>modal('服务端筛选问题',[F('search','搜索问法 / 岗位 / 主题 / 来源','text',questionQuery.search),S('status','状态',[['','全部'],...choices('active','disabled')],questionQuery.status),S('genre','问题分组',[['','全部'],...questionGenres()],questionQuery.genre),S('priority','优先级',[['','全部'],...choices('high','medium','low')],questionQuery.priority)],async v=>{selectedQuestions.clear();questionQuery={...questionQuery,...v,page:1};}),
 'question-clear':(focus=true)=>{selectedQuestions.clear();selectQuestionPage(false);if(focus!==false)$('[data-question-pick-page]')?.focus();},
 'question-bulk':action=>questionBulk(action),'question-delete':id=>questionBulk('delete',[id]),'question-restore':id=>questionBulk('restore',[id]),
 'question-trash':()=>{selectedQuestions.clear();questionQuery={page:1,page_size:20,search:'',status:'',genre:'',priority:'',deleted:questionQuery.deleted==='1'?'0':'1'};return render()},
 'question-reset':()=>{selectedQuestions.clear();questionQuery={...questionQuery,page:1,search:'',status:'',genre:'',priority:''};return render()},
 'question-export':async()=>download('GEO-客户问题库.json',await api('/questions/export?'+questionParams())),
 'question-csv':async()=>{const result=await api('/questions/export?'+questionParams()),keys=['id','brand_id','text','genre','status','theme','audience','customer_level','scenario','stage','priority','origin','locale','region','current_version'];const quote=x=>{let v=String(x??'');if(/^[=+@\-]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};download('GEO-客户问题库.csv','\uFEFF'+[keys.join(','),...result.questions.map(q=>keys.map(k=>quote(q[k])).join(','))].join('\n'),'text/csv;charset=utf-8')},
 'question-import':questionImport,'question-sample-brand':()=>sampleSelected(),'question-sample':()=>sampleSelected([...selectedQuestions.keys()]),'question-sample-one':id=>sampleSelected([id]),
 'intent-prev':()=>{intentPage--;return render()},'intent-next':()=>{intentPage++;return render()}
});


let questionSearchTimer,questionSearchVersion=0;
function searchQuestions(input){
 clearTimeout(questionSearchTimer);
 const value=input.value,version=++questionSearchVersion;
 if(selectedQuestions.size)handlers['question-clear'](false);
 questionQuery.search=value;
 questionQuery.page=1;
 const params=questionParams(),count=$('#question-count'),results=$('#question-results');
 count.textContent='正在搜索…';
 const current=()=>version===questionSearchVersion&&input.isConnected&&input.value===value&&questionParams()===params;
 questionSearchTimer=setTimeout(async()=>{
  try{
   const page=await api('/questions/page?'+params);
   if(!current())return;
   data.questionPage=page;data.questions=page.items;
   results.innerHTML=questionResults();syncQuestionSelection();
  }catch(error){if(current())count.textContent='搜索失败：'+error.message;}
 },350);
}
document.addEventListener('input',e=>{if(e.isComposing)return;if(e.target.id==='question-search')searchQuestions(e.target);else if(e.target.id==='task-search')filterTaskQueue('search',e.target.value);else if(e.target.id==='answer-search')searchAnswers(e.target);});
document.addEventListener('compositionend',e=>{if(e.target.id==='question-search')searchQuestions(e.target);else if(e.target.id==='task-search')filterTaskQueue('search',e.target.value);else if(e.target.id==='answer-search')searchAnswers(e.target);});
document.addEventListener('toggle',e=>{if(e.target.id==='question-tools')expansionOpen=e.target.open;},true);
document.addEventListener('change',async e=>{const target=e.target,id=target.dataset?.questionSelect;
 if(target.matches?.('#monitor-answer-library #answer-results ~ .list-pagination [data-page-size]'))return changeAnswerPageSize(target.value);
 if(target.hasAttribute?.('data-question-pick-page'))return selectQuestionPage(target.checked);if(target.id==='task-status-filter'){filterTaskQueue('status',target.value);return;}if(target.id==='answer-review-only'){toggleAnswerReview(target.checked);return;}if(target.dataset?.taskSelect||target.hasAttribute?.('data-task-pick-page')){changeTaskSelection(target);return;}if(id){if(target.checked){const q=data.questionPage.items.find(q=>q.id===id);if(q)selectedQuestions.set(id,q);}else selectedQuestions.delete(id);syncQuestionSelection();return;}try{if(target.dataset?.questionFilter){selectedQuestions.clear();clearTimeout(questionSearchTimer);questionQuery[target.dataset.questionFilter]=target.value;questionQuery.page=1;await render();}
 const genreId=target.dataset?.questionGenre,statusId=target.dataset?.questionStatus;
 if(genreId||statusId){
  target.disabled=true;
  try{
   if(genreId)await post('/questions/genre',{id:genreId,genre:target.value,expected_version:Number(target.dataset.version)});
   else await post('/questions/'+statusId+'/status',{status:target.value});
   toast(genreId?'分组已更新':'状态已更新');
  }finally{
   await render();
   const selector=genreId?'[data-question-genre]':'[data-question-status]';
   const replacement=[...(document.querySelectorAll?.(selector)||[])].find(node=>genreId?node.dataset.questionGenre===genreId:node.dataset.questionStatus===statusId);
   (replacement||$('#question-search'))?.focus?.();
  }
 }
}catch(error){toast(error.message);}});

let sceneState=null,sceneRun=null,scenePreviewSequence=0,sceneRequestSequence=0;
function openSceneWorkspace(){
 const tools=$('#question-tools');if(!tools)return;
 expansionOpen=true;tools.open=true;
 const target=$('#scene-form [name="category"]')||$('#question-tools [data-act="nav"]');
 target?.focus?.({preventScroll:true});
 ($('#question-tools .scene-words')||tools).scrollIntoView?.({block:'start'});
}
Object.assign(handlers,{'question-new':openSceneWorkspace});
const sceneLabels={category:'核心业务 / 品类',role:'客户 / 岗位',scenario:'使用场景',need:'需求 / 约束',region:'地区 / 市场',angle:'提问角度'};
const stageOptions=[['','不限定阶段'],['问题知晓','问题知晓：遇到了什么问题'],['业务熟悉','业务熟悉：了解品类与做法'],['合作考虑','合作考虑：比较与选择方案'],['品牌购买','品牌购买：核实品牌与咨询']];
function getSceneState(){if(!sceneState)sceneState={brand_id:brand||data.brands[0]?.id||'',stage:'',groups:Object.fromEntries(Object.keys(sceneLabels).map(k=>[k,[]])),auto_rules:true,selected_rules:['C'],count:30,suggestion_ids:[],dirty:false};return sceneState;}
function sceneWorkspace(){if(!data.brands.length)return box('先添加品牌 / 产品','<p>先建立品牌，再填写真实业务与场景生成候选提问。</p>',btn('添加品牌资料','nav','knowledge',true));const st=getSceneState();const field=(key,optional=true)=>'<label class="form-field"><span>'+text(sceneLabels[key])+'</span><textarea name="'+key+'" '+(!optional?'required':'')+' placeholder="'+text(({category:'填写真实业务或通用品类，每行一项',role:'目标客户或岗位，按需填写',scenario:'客户遇到的具体情境',need:'客户目标、限制或顾虑',region:'仅在地区影响选择时填写',angle:'例如：怎么解决、如何选择；留空也可生成'})[key])+'">'+text(st.groups[key].join('\n'))+'</textarea></label>';
 return '<section class="panel scene-words"><div class="panel-head"><h2>场景拓词</h2>'+acts(btn('手动新增问题','question-edit'),btn('清空','scene-clear'),btn('历史批次','scene-history'))+'</div><p class="muted">填写核心业务和客户场景，由 AI 生成问句，勾选后加入问题库并立即启用。</p><form id="scene-form"><label class="form-field"><span>入库归属品牌</span>'+selectField('<select name="brand_id">'+data.brands.filter(b=>!brand||b.id===brand).map(b=>'<option value="'+text(b.id)+'" '+(b.id===st.brand_id?'selected':'')+'>'+text(b.name)+'</option>').join('')+'</select>')+'</label>'+field('category',false)+
 '<details class="scene-options" open><summary>补充场景条件（均选填）</summary><label class="form-field"><span>客户处于哪个决策阶段</span>'+selectField('<select name="stage">'+stageOptions.map(([id,name])=>'<option value="'+text(id)+'" '+(id===st.stage?'selected':'')+'>'+text(name)+'</option>').join('')+'</select>')+'</label>'+['role','scenario','need','region','angle'].map(k=>field(k)).join('')+'</details>'+
 '<details class="scene-options" open><summary>组合与数量</summary><label class="check"><input type="checkbox" name="auto_rules" '+(st.auto_rules?'checked':'')+'> 根据已填词区自动选择组合</label><details class="scene-rule-options" '+(!st.auto_rules?'open':'')+'><summary>手动选择组合方式</summary><div class="scene-rule-list">'+data.intentCatalog.rules.map(r=>'<label class="check"><input type="checkbox" name="selected_rules" value="'+text(r.id)+'" '+(st.selected_rules.includes(r.id)?'checked':'')+'> '+text(r.id)+'</label>').join('')+'</div></details><label class="form-field"><span>候选上限</span><input type="number" min="1" max="80" name="count" value="'+st.count+'"></label><p id="scene-count" class="muted" aria-live="polite"></p></details>'+
 '<div class="scene-word-actions">'+btn('AI 补词','scene-suggest')+'</div><p id="scene-error" class="error" role="alert"></p><button id="scene-generate" class="primary" type="submit">AI 生成问题</button></form><div class="scene-results" '+(!sceneRun||!sceneRun.candidates.some(c=>c.revision===sceneRun.revision&&!c.imported_question_id)?'hidden':'')+'><h3>生成结果</h3><p id="scene-dirty" class="note" '+(!st.dirty?'hidden':'')+'>词库已修改，请重新生成。</p>'+sceneResults()+'</div></section>';
}
const sceneLimit=50;
let sceneSaving=false;
function sceneResults(){
 if(!sceneRun)return '';
 const r=sceneRun,c=r.counts,pending=r.candidates.filter(x=>x.revision===r.revision&&!x.imported_question_id);
 if(!pending.length)return '';
 const selectable=x=>isEdit()&&['available','near_duplicate'].includes(x.state);
 const n=pending.filter(selectable).length;
 const duplicates=(c.exact_duplicates||0)+(c.library_duplicates||0);
 const summary='可选 '+n+' 条'+(duplicates?' · 重复 '+duplicates+' 条':'')+(c.truncated?' · '+c.unexamined+' 个组合未检查':'');
 return '<fieldset id="scene-picks" aria-label="生成问题入库" '+(getSceneState().dirty||sceneSaving?'disabled':'')+'>'+
 '<div class="scene-toolbar">'+(n?'<label class="check"><input type="checkbox" id="scene-all">'+(n>sceneLimit?'选前 50 条':'全选')+'</label>':'')+
 '<span class="muted">'+summary+'</span></div>'+
 (n?selectionBar('scene-picks',selectionButton('add','加入问题库并启用','intent-import','',false,true)):'')+
 '<ol class="expansion-candidates">'+pending.map(x=>{
  const check=selectable(x)?'<input type="checkbox" name="scene-pick" value="'+esc(x.id)+'">':'';
  const title=check?'<label>'+check+'<span translate="no">'+text(x.text)+'</span></label>':'<div translate="no">'+text(x.text)+'</div>';
  const note=x.state==='near_duplicate'?'相似问法：'+x.near_duplicates.map(q=>q.text).join('；'):x.reason;
  return '<li class="expansion-candidate">'+title+(note?'<div class="muted">'+text(note)+'</div>':'')+
   '<div class="scene-row-tools"><details><summary>组合来源</summary>'+(x.manually_edited?'<p>原始问法：'+text(x.original_text)+'</p>':'')+provenanceHTML(x)+'</details>'+
   (isEdit()&&x.state!=='stale'?btn('编辑候选','scene-edit',x.id):'')+'</div></li>';
 }).join('')+'</ol></fieldset>';
}
handlers['scene-picks-clear']=()=>{
 const all=$('#scene-all');
 all.checked=false;
 all.dispatchEvent(new Event('change',{bubbles:true}));
 all.focus();
};
function bindScenePicks(){
 const box=$('#scene-picks'),all=$('#scene-all');
 if(!box?.elements||!all)return;
 const picks=Array.from(box.querySelectorAll('[name="scene-pick"]'));
 const update=()=>{
  const n=picks.filter(p=>p.checked).length;
  all.checked=n===Math.min(sceneLimit,picks.length)&&picks.slice(0,sceneLimit).every(p=>p.checked);
  all.indeterminate=n>0&&!all.checked;
  for(const p of picks)p.disabled=!p.checked&&n>=sceneLimit;
  box.querySelector('.selection-bar').hidden=!n;
  box.querySelector('[role="status"]').textContent='已选 '+n+' 条'+(n===sceneLimit?'（已达上限）':'');
  box.querySelector('[data-act="intent-import"]').disabled=!n;
 };
 for(const p of picks)p.checked=sceneRun.selectedIds?.has(p.value)??false;
 update();
 box.addEventListener('change',e=>{
  if(e.target===all)picks.forEach((p,i)=>p.checked=all.checked&&i<sceneLimit);
  sceneRun.selectedIds=new Set(picks.filter(p=>p.checked).map(p=>p.value));
  update();
 });
}
function sceneRead(){const form=$('#scene-form');if(!form)return getSceneState();const fd=new FormData(form),old=getSceneState(),next={...old,brand_id:String(fd.get('brand_id')||old.brand_id),stage:String(fd.get('stage')||''),groups:Object.fromEntries(Object.keys(sceneLabels).map(k=>[k,String(fd.get(k)||'').split('\n').map(x=>x.trim()).filter(Boolean)])),auto_rules:fd.has('auto_rules'),selected_rules:fd.getAll('selected_rules'),count:Number(fd.get('count')||30)};if(next.brand_id!==old.brand_id){next.suggestion_ids=[];sceneRun=null;if($('.scene-results'))$('.scene-results').hidden=true;}sceneState=next;return next;}
async function sceneCount(){const st=sceneRead(),serial=++scenePreviewSequence;try{const p=await post('/intent/preview',{...st,profile:{stage:st.stage}});if(serial!==scenePreviewSequence||!$('#scene-count'))return;$('#scene-count').textContent=st.groups.category.length?'原始组合 '+p.raw_combinations+' · '+p.rules.map(r=>r.id+(r.missing.length?' 缺少 '+r.missing.join('、'):': '+r.raw_combinations)).join(' / ')+' · 最多 '+p.limit+' 条':'';$('#scene-generate').disabled=!p.can_generate;}catch(e){if(serial===scenePreviewSequence&&$('#scene-count')){$('#scene-count').textContent=e.message;$('#scene-generate').disabled=true;}}}
async function bindScene(){const form=$('#scene-form');if(!form||!form.elements)return;bindScenePicks();let timer;
 form.addEventListener('input',()=>{sceneRequestSequence++;$('#scene-generate').textContent='AI 生成问题';sceneRead();if(sceneRun){sceneState.dirty=true;$('#scene-dirty').hidden=false;if($('#scene-picks'))$('#scene-picks').disabled=true;}clearTimeout(timer);timer=setTimeout(sceneCount,160);});
 form.addEventListener('change',()=>sceneCount());
 form.addEventListener('submit',async e=>{e.preventDefault();const st=sceneRead(),request=++sceneRequestSequence;$('#scene-generate').disabled=true;$('#scene-generate').textContent='生成中…';$('#scene-error').textContent='';try{const result=await post('/intent/runs',{...st,mode:'ai',grounded:true,profile:{category:st.groups.category[0]||'',role:st.groups.role[0]||'',scenario:st.groups.scenario[0]||'',need:st.groups.need[0]||'',region:st.groups.region[0]||'',stage:st.stage,question_kind:st.stage==='品牌购买'?'brand':st.stage==='问题知晓'||st.stage==='业务熟悉'?'information':'natural'}});if(request!==sceneRequestSequence)return;sceneRun=result;sceneState.dirty=false;await render();$('.scene-results')?.scrollIntoView?.({block:'nearest'});}catch(e){if(request!==sceneRequestSequence)return;$('#scene-error').textContent=e.message;$('#scene-generate').disabled=false;$('#scene-generate').textContent='AI 生成问题';}});await sceneCount();
}
async function loadSceneRun(id){const r=await api('/intent/runs/'+id);sceneRun=r;sceneState={...getSceneState(),brand_id:r.brand_id,groups:r.groups,stage:r.profile.stage||'',auto_rules:false,selected_rules:r.selected_rules.map(r=>r.id),dirty:false};route='questions';await render();}
async function clearScene(){const brandId=getSceneState().brand_id;sceneRequestSequence++;scenePreviewSequence++;sceneState=null;sceneRun=null;getSceneState().brand_id=brandId;await render();}
async function suggestSceneWords(){
 const st=sceneRead();if(!st.groups.category.length)throw Error('先填写核心业务词');
 const request=++sceneRequestSequence,button=document.querySelector('[data-act="scene-suggest"]');
 button.disabled=true;button.textContent='补词中…';$('#scene-error').textContent='';
 try{
  const result=await post('/intent/suggestions',{brand_id:st.brand_id,groups:st.groups,stage:st.stage});
  if(request!==sceneRequestSequence)return;
  const next={...st,groups:{...st.groups},suggestion_ids:[...st.suggestion_ids,result.id].slice(-10),dirty:!!sceneRun};
  for(const k of Object.keys(sceneLabels))next.groups[k]=[...new Set([...st.groups[k],...result.groups[k]])].slice(0,25);
  sceneState=next;await render();toast('已补充到词区');
 }catch(e){if(request===sceneRequestSequence)$('#scene-error').textContent=e.message;}
 finally{if(button.isConnected!==false){button.disabled=false;button.textContent='AI 补词';}}
}
async function saveSceneCandidate(candidateId){
 if(sceneSaving||!sceneRun)return;
 if(getSceneState().dirty)throw Error('词库已修改，请重新生成。');
 const r=sceneRun,box=$('#scene-picks');
 const ids=candidateId?[candidateId]:Array.from(box.querySelectorAll('[name="scene-pick"]:checked'),p=>p.value);
 if(!ids.length)return;
 sceneSaving=true;
 if(box)box.disabled=true;
 try{
  const out=await post('/intent/runs/'+r.id+'/import',{candidate_ids:ids,preview_revision:r.revision,preview_token:r.preview_token,activate:true});
  const refreshed=await api('/intent/runs/'+r.id);
  if(sceneRun===r){
   sceneRun=refreshed;
   sceneSaving=false;
   await render();
   $('#scene-all')?.focus?.();
  }
  toast('已加入并启用 '+out.imported.length+' 条'+(out.skipped.length?'，跳过 '+out.skipped.length+' 条':''));
 }finally{
  sceneSaving=false;
  if(box)box.disabled=!!sceneState?.dirty;
 }
}
async function editSceneCandidate(id){const r=await api('/intent/runs/'+sceneRun.id),c=r.candidates.find(c=>c.id===id);modal('编辑提问',[T('text','提问',c.text)],async v=>{const selectedIds=sceneRun.selectedIds;sceneRun=await post('/intent/candidates/'+id,{text:v.text,edit_version:c.edit_version});sceneRun.selectedIds=selectedIds;return ()=>render();});}
