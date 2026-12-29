'use strict';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(path,method='GET',data,signal)=>{const r=await fetch('/api'+path,{method,headers:{'X-GEO-Language':uiLanguage,'Content-Type':'application/json'},...(signal?{signal}:{}),...(data!==undefined?{body:JSON.stringify(data)}:{})});const x=await r.json();if(!r.ok)throw Error(x.error||x.message||'请求失败');return x};
function safeHttpUrl(u){const s=String(u??'').trim();if(!/^https?:\/\//i.test(s))return '';if(typeof URL==='function'){try{const parsed=new URL(s);return ['http:','https:'].includes(parsed.protocol)?parsed.href:'';}catch{return '';}}return s;}
const text=v=>esc(v??'—'),tag=v=>'<span class="tag '+statusTone(v)+'">'+text(uiText(labels[v]??v))+'</span>',btn=(label,act,key='',primary=false)=>'<button type="button" class="'+(primary?'primary':'')+'" data-act="'+esc(act)+'" data-id="'+esc(key)+'">'+esc(uiText(label))+'</button>';
const labels={admin:'管理员',operator:'运营',reviewer:'审核员',candidate:'候选',active:'启用',disabled:'停用',pending:'待核实',verified:'已核验',rejected:'退回',expired:'失效',comparison:'产品对比',high:'高',medium:'中',low:'低',queued:'待执行',planned:'已排期',assigned:'已领取',running:'执行中',handed_off:'已交给本地助手',waiting_human:'待人工',review_required:'待复核',succeeded:'已核验完成',failed:'失败',canceled:'取消',outcome_unknown:'结果未知',sample:'采样',retest:'复测',manual:'人工任务',publish:'发布',positive:'正向推荐',neutral:'中性提及',negative:'负面提及',none:'未提及',unknown:'未知',draft:'草稿',review:'待审核',approved:'已批准',needs_changes:'需修改',available:'人工核验可用',unverified:'未验证',paused:'暂停',submitted:'已提交待核验',platform_review:'平台审核中',observed:'观察到',not_observed:'未观察到',valid:'有效',invalid:'无效',api:'API',client:'客户端',import:'导入'};
const routes=[['overview','效果总看板','overview'],['brand','品牌资料','brand'],['website','官网诊断','website'],['questions','客户问题','questions'],['monitor','AI 监测','monitor'],['content','内容工作室','content'],['publishing','发布中心','publishing'],['tasks','任务中心','tasks']];
const pageTitles=[...routes,['settings','工作区设置','settings']];

function statusTone(v){return ['active','verified','approved','succeeded','available','启用','已核验'].includes(v)?'success':['failed','rejected','expired','invalid','negative'].includes(v)?'failed':['running','assigned','handed_off'].includes(v)?'running':['pending','review','review_required','waiting_human','platform_review'].includes(v)?'waiting':'';}
function icon(key){const paths={brand:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M6 16a3 3 0 0 1 6 0M15 10h3m-3 4h3"/>',overview:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',website:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 3.5 6 3.5 9S14.5 18 12 21c-2.5-3-3.5-6-3.5-9S9.5 6 12 3Z"/>',questions:'<path d="M21 11a9 9 0 0 1-9 9H4l-3 2V11a10 10 0 0 1 20 0Z"/><path d="M7 8h9M7 12h6"/>',content:'<path d="m4 16-1 5 5-1L21 7l-4-4Z M14 6l4 4"/>',monitor:'<path d="M3 3v18h18M6 15l5-6 4 3 6-8"/>',publishing:'<path d="m22 2-7 20-4-9-9-4Z M11 13 22 2"/>',tasks:'<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4V2h6v2M8 10l2 2 5-5M8 17h8"/>',settings:'<path d="M10.5 2h3l.6 2.6 1.8.7 2.3-1.4 2.1 2.1-1.4 2.3.7 1.8 2.4.4v3l-2.4.4-.7 1.8 1.4 2.3-2.1 2.1-2.3-1.4-1.8.7-.6 2.6h-3l-.6-2.6-1.8-.7-2.3 1.4-2.1-2.1 1.4-2.3-.7-1.8-2.4-.4v-3l2.4-.4.7-1.8-1.4-2.3 2.1-2.1 2.3 1.4 1.8-.7Z"/><circle cx="12" cy="12" r="3"/>',moon:'<path d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2M12 21v2M1 12h2M21 12h2M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2"/>',mention:'<path d="M21 11a9 9 0 0 1-9 9H4l-3 2V11a10 10 0 0 1 20 0Z"/><path d="M7 8h9M7 12h6"/>',recommend:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',link:'<path d="m10 14 4-4M8 16l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M14 8l2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>',sample:'<path d="M3 3v18h18M7 17v-4M12 17V7M17 17v-7"/>'};return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(paths[key]||paths.sample)+'</svg>';}
const questionState=q=>q.status==='active'?'active':'disabled';
const pageDescriptions={overview:'看清品牌在 AI 回答中的可见度，以及内容与发布带来的进展。',questions:'管理真实采购问题，作为内容创作与 AI 监测的共同起点。',website:'检测官网的 GEO 基础，发现网页结构、内容与抓取问题。',content:'围绕客户问题组织资料、创作文章并持续优化内容。',monitor:'看看客户向 AI 咨询采购时，你的品牌有没有被提到、被推荐或被引用。',publishing:'安排内容发布，跟进各渠道的发布结果。',tasks:'跟进写作、采样与发布任务的执行进度。',brand:'维护品牌资料、事实与证据、品牌知识库和写作模板。',settings:'管理渠道与账号、模型和工作区权限。'};
let section='';
let user,brand='',route='overview',data={},formHandler=null,fields=[],refreshId=0,reportStart='',reportEnd='',intentDetail=null;
let expansionOpen=true;
const questionGenres=()=>(data.creationGenres||[]).map(g=>[g.id,g.name]);
const questionGenreName=q=>data.creationGenres?.find(g=>g.id===q.genre)?.name||'未分组';
let questionQuery={page:1,page_size:20,search:'',status:'',genre:'',priority:'',deleted:'0'},selectedQuestions=new Map(),intentPage=1;
const listPageSizes=[10,20];
let answerQuery={page:1,page_size:listPageSizes[0],search:'',review_only:false};
function answerParams(){
 const params=new URLSearchParams({page:answerQuery.page,page_size:answerQuery.page_size,...brand?{brand_id:brand}:{}});
 if(answerQuery.search.trim())params.set('search',answerQuery.search.trim());
 if(answerQuery.review_only)params.set('review_only','1');
 return params.toString();
}
async function loadAnswer(id){
 const cached=by('answers',id);
 if(cached&&typeof cached.answer_text==='string'&&Array.isArray(cached.citations))return cached;
 return api('/answers/'+encodeURIComponent(id));
}
const isEdit=()=>['admin','operator'].includes(user?.role),isReview=()=>['admin','reviewer'].includes(user?.role);
const opt=(a,k='id',name='name')=>a.map(x=>[x[k],x[name]??x[k]]), choices=(...a)=>a.map(x=>[x,labels[x]??x]), brandOpts=()=>opt(data.brands||[]);
const by=(k,id)=>data[k]?.find(x=>x.id===id)??(k==='tasks'?data.taskQueue?.find(x=>x.id===id):undefined), filter=(k)=> (data[k]||[]).filter(x=>!brand||x.brand_id===brand), name=(id)=>by('brands',id)?.name??id;
const dt=v=>v?new Date(v).toLocaleString(uiLanguage,{hour12:false}):'—', pct=v=>v==null?'—':v+'%', short=(v,n=120)=>String(v??'').length>n?String(v).slice(0,n)+'…':v;
const box=(title,content,actions='')=>'<section class="panel"><div class="panel-head"><h2 data-panel-title="'+esc(title)+'">'+esc(title)+'</h2><div class="actions">'+actions+'</div></div>'+content+'</section>';
function searchField(prompt,attributes=''){
 return '<span class="search-field">'+icon('search')+'<input type="search" aria-label="'+esc(prompt)+'" placeholder="'+esc(prompt)+'" '+attributes+'>'+
  '<button type="button" class="search-clear" aria-label="'+esc(uiText('清空搜索'))+'">'+
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></span>';
}
function clearSearch(input){
 if(!input.value||input.disabled||input.readOnly)return;
 input.value='';
 input.focus({preventScroll:true});
 input.dispatchEvent(new Event('input',{bubbles:true}));
}
document.addEventListener('click',e=>{
 const clear=e.target.closest?.('.search-clear');
 if(clear)clearSearch(clear.previousElementSibling);
});
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return;
 const group=e.target.closest?.('.segmented, .page-tabs');
 if(group&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
  const options=[...group.querySelectorAll('button:enabled:not([hidden])')];
  const index=options.indexOf(e.target);
  if(index<0)return;
  const next={Home:0,End:options.length-1,ArrowLeft:index-1,ArrowRight:index+1}[e.key];
  e.preventDefault();
  options[(next+options.length)%options.length].focus();
  return;
 }
 if(e.key!=='Escape')return;
 if(e.target.matches?.('.search-field input')&&e.target.value){
  e.preventDefault();
  clearSearch(e.target);
 }
});
// Match known platform names/IDs without changing the label stored in the record.
const platformMarks=[
 ['doubao-icon-scarf-web.png',['doubao','豆包']],
 ['doubao-huoshan.svg',['doubao-huoshan']],
 ['deepseek.svg',['deepseek']],
 ['qwen.svg',['qwen','千问','通义千问']],
 ['gemini.svg',['gemini','google gemini']],
 ['google.svg',['google-ai-overview','google ai overview']],
 ['claude.svg',['claude']],
 ['openai-chatgpt.svg',['chatgpt','gpt'],true],
 ['grok-light.svg',['grok'],true],
 ['perplexity-color.svg',['perplexity']],
 ['copilot-color.svg',['copilot','microsoft copilot']],
 ['yuanbao-color.svg',['yuanbao','元宝','腾讯元宝','元宝搜索 + 混元']],
 ['hunyuan-color.svg',['hunyuan','混元','腾讯混元']],
 ['kimi.svg',['kimi']],
 ['glm.svg',['glm','智谱 glm','智谱glm']],
 ['minimax.svg',['minimax']],
 ['custom-api.svg',['custom-api'],true],
 ['meta.svg',['meta ai','metaai']]
];
function platformMark(key){
 const id=String(key??'').normalize('NFKC').trim().toLowerCase();
 const mark=platformMarks.find(([,aliases])=>aliases.includes(id));
 if(!mark)return '';
 return '<img class="platform-mark'+(mark[2]?' platform-mark-mono':'')+
  '" src="/platform-icons/'+mark[0]+'" width="16" height="16" alt="" aria-hidden="true">';
}
const platformDisplayName=value=>value==='元宝搜索 + 混元'?'腾讯元宝':/^microsoft copilot$/i.test(value)?'Copilot':value;
const monitorModelLabel=value=>value?.replace(/^Microsoft Copilot(?= 网页)/,'Copilot');
const monitorBatchTitle=value=>value?.replace(/^(网页监测 · )(.+)$/,(_,prefix,names)=>prefix+names.split(' / ').map(platformDisplayName).join(' / '));
const taskDisplayTitle=t=>t.title.replace(/ · (Microsoft Copilot|元宝搜索 \+ 混元)(?= #\d+$)/,(_,platform)=>' · '+platformDisplayName(platform));
function platformLabel(label,key=label){
 const mark=platformMark(key);
 label=platformDisplayName(label);
 return mark?'<span class="platform-label">'+mark+'<span>'+text(label)+'</span></span>':text(label);
}
const selectField=control=>'<span class="select-field">'+control+'</span>';
function pageCheckbox(kind){
 return '<label class="list-check '+kind+'-checkbox"><input type="checkbox" data-'+kind+'-pick-page aria-label="'+esc(uiText('选择本页'))+'"><span>'+text(uiText('选择本页'))+'</span></label>';
}
function rowCheckbox(kind,id,title,checked){
 return '<label class="list-check '+kind+'-checkbox"><input type="checkbox" data-'+kind+'-select="'+esc(id)+'" aria-label="'+esc(uiText('选择')+' '+title)+'" '+(checked?'checked':'')+'></label>';
}
function syncPageCheckbox(kind,current,total){
 const input=$('[data-'+kind+'-pick-page]');
 if(!input)return;
 input.disabled=!total;
 input.checked=total>0&&current===total;
 input.indeterminate=current>0&&current<total;
}
const selectionIcons={
 write:'<path d="M13 6H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7M16 4l4 4M9 15l1-4 8-8a2 2 0 0 1 3 3l-8 8-4 1Z"/>',
 monitor:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 active:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 disabled:'<circle cx="12" cy="12" r="9"/><path d="M10 9v6m4-6v6"/>',
 delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>',
 restore:'<path d="M3 4v6h6M4 10a9 9 0 1 1 1 8"/>',
 publish:'<path d="m21 3-7 18-4-8-8-4 19-6ZM10 13l11-10"/>',
 add:'<path d="M12 5v14M5 12h14"/>',
 clear:'<path d="m6 6 12 12M18 6 6 18"/>'
};
function selectionButton(glyph,label,act,id='',disabled=false,primary=false){
 return '<button type="button" class="'+(primary?'primary':'')+'" data-act="'+esc(act)+'" data-id="'+esc(id)+'" '+(disabled?'disabled':'')+
  '><svg viewBox="0 0 24 24" aria-hidden="true">'+selectionIcons[glyph]+'</svg>'+text(uiText(label))+'</button>';
}
function selectionBar(kind,buttons,count='',hidden=true){
 return '<div class="selection-bar" data-selection="'+kind+'" '+(hidden?'hidden':'')+'><span role="status" data-'+kind+'-selected>'+count+'</span>'+
  acts(buttons)+selectionButton('clear','清空选择',kind+'-clear')+'</div>';
}
function selectionSummary(count,current){
 return uiText('已选 '+count+' 条'+(count>current?' · '+(count-current)+' 条在其他页':''));
}
function paginationLabel(total,page,pages,pageSize){
 if(pageSize&&pages>1)return '第 '+((page-1)*pageSize+1)+'–'+Math.min(page*pageSize,total)+' 条，共 '+total+' 条';
 return total+' 条'+(pages>1?' · '+page+'/'+pages:'');
}
function listPagination(total,page,pages,previous,next,labelAttributes='',extraClass='',pageSize){
 const button=(label,attrs,disabled)=>'<button type="button" '+attrs+(pages<=1?' hidden':'')+(disabled?' disabled':'')+'>'+text(uiText(label))+'</button>';
 const size=pageSize?'<span data-page-size-field'+(total<=listPageSizes[0]?' hidden':'')+'>'+
  selectField('<select data-page-size aria-label="'+esc(uiText('每页条数'))+'">'+listPageSizes.map(n=>
   '<option value="'+n+'"'+(n===pageSize?' selected':'')+'>'+text(uiText('每页 '+n+' 条'))+'</option>').join('')+'</select>')+'</span>':'';
 return '<div class="list-pagination'+(pageSize?' list-pagination-adjustable':'')+(extraClass?' '+extraClass:'')+'"><span data-page-label role="status" '+labelAttributes+'>'+text(uiText(paginationLabel(total,page,pages,pageSize)))+'</span>'+acts(size,button('上一页',previous,page<=1),button('下一页',next,page>=pages))+'</div>';
}
function table(head,rows,serverPage=false,{empty='',search='',filters='',reviewRows,searchValues,pick,adjustable=false}={}){
 const toolbar=controls=>'<div class="table-tools list-toolbar">'+controls+filters+'</div>';
 if(!rows.length)return (filters?toolbar(''):'')+(empty||'<div class="empty">当前范围暂无记录。</div>');
 const pageSize=adjustable?listPageSizes[0]:20;
 const paged=!serverPage&&(rows.length>pageSize||search);
 const tools=paged?toolbar(searchField(search||'筛选当前列表','data-table-search')+
  (reviewRows?'<label class="table-status"><input type="checkbox" data-table-review>只看待复核</label>':'')):filters?toolbar(''):'';
 return '<div class="'+(paged?'table-shell':'server-table-shell')+'">'+tools+'<div class="table-wrap"><table><thead><tr>'+head.map((x,i)=>'<th scope="col">'+(!i&&pick?pageCheckbox(pick):esc(x))+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map((row,i)=>'<tr'+(paged&&adjustable&&i>=pageSize?' hidden':'')+(reviewRows?.[i]?' data-needs-review':'')+(searchValues?.[i]?' data-search-value="'+esc(searchValues[i])+'"':'')+
   '>'+row.map((c,j)=>'<td data-label="'+esc(uiText(head[j]))+'">'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
  (paged?'<div class="monitor-empty" data-table-empty hidden><strong>没有符合条件的记录</strong><p data-table-empty-hint>试试其他关键词，或清空搜索。</p></div>'+listPagination(rows.length,1,Math.ceil(rows.length/pageSize),'data-table-prev','data-table-next','','',adjustable?pageSize:undefined):'')+'</div>';
}
const acts=(...s)=>'<div class="actions">'+s.filter(Boolean).join('')+'</div>';
function rowActions(title,...buttons){
 const items=buttons.filter(Boolean);
 if(!items.length)return '';
 const destructive=item=>/data-act="(?:question-delete|task-delete|brand-delete|model-delete|library-disconnect|web-run-cancel|media-unbind|media-cancel|task-cancel|workbuddy-weekly-delete)"/.test(item);
 const safe=items.filter(item=>!destructive(item)),danger=items.filter(destructive);
 // Keep the manuscript accessible while its next workflow step is visible.
 const keepPreview=/data-act="(?:article-detail|publishing-open-article|publishing-local-detail|publishing-article-progress)"/.test(safe[1]||'');
 const inline=safe.splice(0,items.length>2&&!keepPreview?1:2);
 const hasExtra=safe.length||danger.length;
 const label=uiText(title?'更多操作：'+title:'更多操作');
 const more=hasExtra?'<button type="button" class="row-more" aria-expanded="false" aria-label="'+esc(label)+'" title="'+esc(uiText('更多操作'))+'">'+
  '<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg></button>'+
  '<div popover="manual" class="row-more-menu" role="group" aria-label="'+esc(label)+'">'+safe.join('')+
  (danger.length?'<div class="row-danger">'+danger.join('')+'</div>':'')+'</div>':'';
 return '<div class="actions row-actions">'+inline.join('')+more+'</div>';
}
function openRowMenu(trigger,last=false){
 const menu=trigger.nextElementSibling;
 if(menu.matches(':popover-open')){menu.hidePopover();return;}
 document.querySelector('.row-more-menu:popover-open')?.hidePopover();
 const rect=trigger.getBoundingClientRect(),gap=6,edge=8;
 menu.anchorRect=rect;
 menu.showPopover();
 trigger.setAttribute('aria-expanded','true');
 const above=rect.top-edge-gap,below=window.innerHeight-rect.bottom-edge-gap;
 menu.style.maxHeight=Math.max(above,below)+'px';
 const up=menu.offsetHeight>below&&above>below;
 menu.style.top=(up?rect.top-gap-menu.offsetHeight:rect.bottom+gap)+'px';
 menu.style.left=Math.max(edge,Math.min(rect.right-menu.offsetWidth,window.innerWidth-menu.offsetWidth-edge))+'px';
 menu.onbeforetoggle=e=>{if(e.newState==='closed')trigger.setAttribute('aria-expanded','false');};
 const options=menu.querySelectorAll('button:not(:disabled),a[href]');
 options[last?options.length-1:0]?.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest?.('.row-more');
 if(trigger)return openRowMenu(trigger);
 const item=e.target.closest?.('.row-more-menu button,.row-more-menu a');
 if(item){
  const menu=item.closest('.row-more-menu');
  menu.hidePopover();
  menu.previousElementSibling.focus({preventScroll:true});
 }
});
document.addEventListener('keydown',e=>{
 const trigger=e.target.closest?.('.row-more');
 if(trigger&&e.key==='Escape'&&trigger.nextElementSibling.matches(':popover-open')){
  e.preventDefault();trigger.nextElementSibling.hidePopover();return;
 }
 if(trigger&&['ArrowDown','ArrowUp'].includes(e.key)){
  e.preventDefault();openRowMenu(trigger,e.key==='ArrowUp');return;
 }
 const menu=e.target.closest?.('.row-more-menu');
 if(!menu)return;
 if(e.key==='Escape'){
  e.preventDefault();menu.hidePopover();menu.previousElementSibling.focus({preventScroll:true});return;
 }
 const options=[...menu.querySelectorAll('button:not(:disabled),a[href]')],index=options.indexOf(e.target);
 const next={ArrowDown:(index+1)%options.length,ArrowUp:(index+options.length-1)%options.length,Home:0,End:options.length-1}[e.key];
 if(typeof next==='number'){e.preventDefault();options[next]?.focus();}
});
function dismissRowMenu(e){
 const menu=document.querySelector('.row-more-menu:popover-open');
 if(!menu||menu.contains(e.target))return;
 if(e.type==='scroll'){
  const rect=menu.previousElementSibling.getBoundingClientRect();
  if(rect.top===menu.anchorRect.top&&rect.left===menu.anchorRect.left)return;
 }
 if(e.type==='pointerdown'&&menu.previousElementSibling.contains(e.target))return;
 if(e.type==='focusin'&&menu.previousElementSibling===e.target)return;
 menu.hidePopover();
}
document.addEventListener('pointerdown',dismissRowMenu,true);
document.addEventListener('focusin',dismissRowMenu);
document.addEventListener('scroll',dismissRowMenu,true);
if(typeof window!=='undefined')window.addEventListener?.('resize',()=>document.querySelector('.row-more-menu:popover-open')?.hidePopover());
const links=u=>{const safe=safeHttpUrl(u);return safe?'<a target="_blank" rel="noopener noreferrer" href="'+esc(safe)+'">'+esc(short(safe,75))+'</a>':u?text(short(u,75)):'—';};
const jsonView=x=>'<details class="advanced-data"><summary>高级数据（JSON）</summary><pre>'+esc(JSON.stringify(x,null,2))+'</pre></details>';
function initTables(root,savedState){
 if(!root.querySelectorAll)return;
 for(const shell of root.querySelectorAll('.table-shell')){
  const rows=[...shell.querySelectorAll('tbody tr')],search=shell.querySelector('[data-table-search]'),
   review=shell.querySelector('[data-table-review]'),empty=shell.querySelector('[data-table-empty]'),
   hint=shell.querySelector('[data-table-empty-hint]'),wrap=shell.querySelector('.table-wrap'),
   prev=shell.querySelector('[data-table-prev]'),next=shell.querySelector('[data-table-next]'),label=shell.querySelector('[data-page-label]'),
   size=shell.querySelector('[data-page-size]'),sizeField=shell.querySelector('[data-page-size-field]');
  const state=shell.tableQuery=savedState||{page:0,search:'',pageSize:size?Number(size.value):20};
  search.value=state.search;
  if(size)size.value=state.pageSize;
  function update(){
   state.search=search.value;
   const query=state.search.trim().toLowerCase(),pageSize=state.pageSize;
   const visible=rows.filter(row=>(!review?.checked||row.hasAttribute('data-needs-review'))&&
    (row.textContent+' '+(row.dataset.searchValue||'')).toLowerCase().includes(query));
   const pages=Math.max(1,Math.ceil(visible.length/pageSize));
   const page=state.page=Math.max(0,Math.min(state.page,pages-1));
   const shown=new Set(visible.slice(page*pageSize,(page+1)*pageSize));
   for(const row of rows)row.hidden=!shown.has(row);
   const noMatches=visible.length===0;
   wrap.hidden=noMatches;
   empty.hidden=!noMatches;
   if(noMatches)hint.textContent=review?.checked
    ?(query?'试试其他关键词，或取消「只看待复核」。':'当前列表没有待复核记录，可取消「只看待复核」查看全部。')
    :'试试其他关键词，或清空搜索。';
   label.textContent=uiText(paginationLabel(visible.length,page+1,pages,size?pageSize:undefined));
   if(sizeField)sizeField.hidden=visible.length<=listPageSizes[0];
   prev.hidden=next.hidden=pages===1;
   prev.disabled=page===0;next.disabled=page>=pages-1;
  }
  const reset=()=>{state.page=0;update()};
  search.addEventListener('input',reset);
  review?.addEventListener('change',reset);
  size?.addEventListener('change',()=>{state.pageSize=Number(size.value);reset()});
  function turn(delta){
   state.page+=delta;update();
   const current=delta>0?next:prev;
   if(current.disabled)(delta>0?prev:next).focus({preventScroll:true});
  }
  prev.onclick=()=>turn(-1);next.onclick=()=>turn(1);update();
 }
}
let toastTimer;
function toast(s){clearTimeout(toastTimer);const el=$('#toast');el.textContent=s;el.classList.add('visible');toastTimer=setTimeout(()=>el.classList.remove('visible'),2800);}
function download(label,content,type='application/json'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([typeof content==='string'?content:JSON.stringify(content,null,2)],{type}));a.download=label;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
let dialogRevision=0;
function modal(title,f,handler,layout=''){
 dialogRevision++;
 $('#submit').removeAttribute?.('aria-busy');
 $('#dialog').setAttribute?.('data-layout',layout||(handler?'form':''));
 $('#submit').textContent='保存';$('#dialog-body').oninput=null;$('#dialog-body').onchange=null;$('#submit').disabled=false;fields=f;formHandler=handler;$('#dialog-title').textContent=title;$('#dialog-error').textContent='';$('#submit').hidden=!handler;$('#cancel').textContent=handler?'取消':'关闭';$('#dialog-body').innerHTML=f.map(field=>{
 const [key,label,type='text',value='',opts=[],hint='']=field;let x='';
 if(type==='display')return '<section>'+value+'</section>';
 if(type==='checkbox')return '<label class="check"><input name="'+esc(key)+'" type="checkbox" '+(value?'checked':'')+'> '+esc(label)+'</label>';
 if(type==='checks')return '<fieldset class="platform-picker" data-picker="'+esc(key)+'"><legend>'+esc(label)+'</legend><div class="actions">'+
  opts.map(([k,n])=>'<label class="check"><input name="'+esc(key)+'" type="checkbox" value="'+esc(k)+'" '+(value.includes(k)?'checked':'')+'>'+(key==='platforms'?platformLabel(n,k):'<span>'+esc(n)+'</span>')+'</label>').join('')+'</div></fieldset>';
 if(type==='optional-checks')return '<details class="optional-checks" '+(value.length?'open':'')+'><summary>'+text(label)+'（可选）</summary><p id="dialog-hint-'+esc(key)+'" class="field-hint">'+text(hint)+'</p>'+
  (opts.length?'<fieldset aria-label="'+esc(label)+'" aria-describedby="dialog-hint-'+esc(key)+'">'+opts.map(([k,n])=>'<label class="check"><input type="checkbox" name="'+esc(key)+'" value="'+esc(k)+'" '+(value.includes(k)?'checked':'')+'><span>'+text(n)+'</span></label>').join('')+'</fieldset>':'<p class="muted">暂无可用发布账号。</p>')+'</details>';
 if(type==='executor')return '<fieldset class="executor-picker" aria-describedby="dialog-hint-'+esc(key)+'"><legend>'+esc(label)+'</legend><div class="executor-picker-grid">'+opts.map(([k,n])=>'<label class="executor-choice"><input type="radio" name="'+esc(key)+'" value="'+esc(k)+'" '+(k===value?'checked':'')+'>'+executorMark(k)+'<span>'+esc(k==='generic'?'通用模式':n)+'</span></label>').join('')+'</div></fieldset><p class="field-hint" id="dialog-hint-'+esc(key)+'">'+esc(hint)+'</p>';
 if(type==='radio')return '<fieldset class="genre-picker"><legend>'+esc(label)+'</legend>'+opts.map(([k,n])=>'<label class="genre-option"><input name="'+esc(key)+'" type="radio" value="'+esc(k)+'" '+(value===k?'checked':'')+'><span>'+esc(n.split('｜')[0])+'<small>'+esc(n.split('｜')[1]||'')+'</small>'+'</span></label>').join('')+'</fieldset>';
 const labelId='dialog-field-'+esc(key);
 const naming=' aria-labelledby="'+labelId+'"'+(hint?' aria-describedby="dialog-hint-'+esc(key)+'"':'');
 if(type==='select'||type==='multi'){
  x='<select name="'+esc(key)+'"'+naming+(type==='multi'?' multiple':'')+'>'+opts.map(([k,n])=>
   '<option value="'+esc(k)+'" '+((Array.isArray(value)?value.includes(k):value===k)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>';
  if(type==='select')x=selectField(x);
 }
 else if(['textarea','json','lines'].includes(type))x='<textarea name="'+esc(key)+'"'+naming+'>'+esc(type==='json'?(typeof value==='string'?value:JSON.stringify(value,null,2)):type==='lines'&&Array.isArray(value)?value.join('\n'):value)+'</textarea>';
 else x='<input name="'+esc(key)+'" type="'+esc(type)+'" value="'+esc(value)+'"'+naming+'>';
 const markup='<label class="form-field"><span id="'+labelId+'">'+esc(label)+'</span>'+x+'</label>'+
  (hint?'<p class="field-hint" id="dialog-hint-'+esc(key)+'">'+esc(hint)+'</p>':'');return type==='json'?'<details class="advanced-data"><summary>'+esc(label)+'（高级）</summary>'+markup+'</details>':markup;
 }).join('');$('#dialog-body').scrollTop=0;$('#dialog').showModal();initTables($('#dialog-body'));
 const preview=$('#dialog-body').querySelector?.('.article-preview');
 if(preview&&(!handler||title.startsWith('审核稿件'))){
  const targets=[...preview.querySelectorAll('h2,h3,h4'),...$('#dialog-body').querySelectorAll(':scope > h3,:scope > details > summary')];
  if(targets.length<2)return;
  const nav=document.createElement('div');
  nav.className='article-outline';
  nav.innerHTML=selectField('<select aria-label="'+text(uiText('跳转章节'))+'"><option value="">'+text(uiText('跳转章节'))+'</option>'+
   targets.map((h,i)=>'<option value="'+i+'">'+text(h.textContent.trim().slice(0,80))+'</option>').join('')+'</select>');
  nav.onchange=e=>{
   const h=targets[e.target.value];if(!h)return;
   if(h.tagName==='SUMMARY')h.parentElement.open=true;
   h.tabIndex=-1;h.focus();h.scrollIntoView({block:'start'});
   e.target.value='';
  };
  $('#dialog-body').prepend(nav);
 }}
function view(title,html){modal(title,[['','', 'display',html]],null);}
function resetFieldError(){
 const input=$('#dialog-body [aria-errormessage="field-error"]');
 if(!input)return;
 input.removeAttribute('aria-invalid');
 input.removeAttribute('aria-errormessage');
 $('#field-error').remove();
}
function showFieldError(input,message){
 resetFieldError();
 $('#dialog-error').textContent='';
 const details=input.closest('details');
 if(details)details.open=true;
 const error=document.createElement('span');
 error.id='field-error';
 error.className='error';
 error.setAttribute('role','alert');
 input.closest('.form-field').append(error);
 error.textContent=uiText(message);
 input.setAttribute('aria-invalid','true');
 input.setAttribute('aria-errormessage',error.id);
 input.focus();
 input.scrollIntoView({block:'nearest'});
}
$('#dialog-form').addEventListener('input',e=>{
 if(e.target.getAttribute('aria-errormessage')==='field-error')resetFieldError();
});
$('#dialog-form').addEventListener('invalid',e=>{
 if(!e.target.matches('.form-field :is(input,textarea,select)'))return;
 e.preventDefault();
 // A single submit can emit invalid for several fields. Keep focus on the first.
 if(e.target===e.currentTarget.querySelector(':is(input,select,textarea):invalid')){
  showFieldError(e.target,e.target.validationMessage);
 }
},true);
$('#dialog-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const dialog=$('#dialog'),submit=$('#submit'),revision=dialogRevision;
 if(!formHandler){dialog.close();return;}
 if(submit.disabled||submit.hasAttribute('aria-busy'))return;
 resetFieldError();
 $('#dialog-error').textContent='';
 const fd=new FormData(e.target),values={};
 for(const [key,,type='text'] of fields){
  if(type==='display')continue;
  const v=fd.get(key);
  if(type==='json'){
   try{values[key]=JSON.parse(v||'[]');}
   catch{return showFieldError(e.target.elements.namedItem(key),'JSON 格式无效');}
  }else if(type==='checkbox')values[key]=fd.has(key);
  else if(['multi','checks','optional-checks'].includes(type))values[key]=fd.getAll(key);
  else if(type==='lines')values[key]=String(v).split('\n').map(x=>x.trim()).filter(Boolean);
  else values[key]=type==='number'?Number(v):v;
 }
 submit.disabled=true;
 submit.setAttribute('aria-busy','true');
 try{
  const next=await formHandler(values);
  if(revision!==dialogRevision)return;
  dialog.close();
  toast('操作已保存');
  await render();
  if(typeof next==='function'&&revision===dialogRevision)await next();
 }catch(error){
  if(revision===dialogRevision&&dialog.open)$('#dialog-error').textContent=error.message;
  else toast(error.message);
 }finally{
  if(revision===dialogRevision){
   submit.removeAttribute('aria-busy');
   submit.disabled=false;
  }
 }
});
$('#cancel').onclick=$('#close').onclick=()=>$('#dialog').close();
const F=(key,label,type='text',value='',opts=[],hint='')=>[key,label,type,value,opts,hint], S=(key,label,opts,v='')=>F(key,label,'select',v,opts), M=(key,label,opts,v=[])=>F(key,label,'multi',v,opts), T=(key,label,v='')=>F(key,label,'textarea',v), J=(key,label,v=[])=>F(key,label,'json',v), L=(key,label,v=[])=>F(key,label,'lines',v), K=(key,label,v=false)=>F(key,label,'checkbox',v);
const questionChannel=typeof window!=='undefined'&&typeof window.BroadcastChannel==='function'
 ?new window.BroadcastChannel('geo-question-status'):null;
function refreshQuestionReports(){
 if(user&&(route==='monitor'||route==='overview'))return render();
}
if(questionChannel)questionChannel.onmessage=refreshQuestionReports;
async function post(path,body){
 const result=await api(path,'POST',body);
 if(path==='/questions/bulk'||/^\/questions\/[^/]+\/status$/.test(path)){
  questionChannel?.postMessage('changed');
  await refreshQuestionReports();
 }
 return result;
}
function saveForm(title,fields,path,extra={},transform=x=>x){modal(title,fields,x=>post(path,{...extra,...transform(x)}))}
const brandField=(v=brand)=>S('brand_id','归属品牌',brandOpts(),v||data.brands?.[0]?.id);
const formatDate=v=>v?new Date(v).toISOString():undefined;
const stateAction=(p,body)=>async()=>{await post(p,body);toast('操作已保存');await render()};
const metricsTable=rows=>table(['问题版本','平台与来源','已核验 / 待复核','品牌提及率','品牌推荐率','首选推荐率','自有页面引用率'],rows.map(r=>[text(r.question)+'<br><small>v'+r.question_version+'</small>',text(platformDisplayName(r.platform))+' · '+tag(r.source_type)+'<br><small>'+text(r.network_mode)+' / '+text(monitorModelLabel(r.model))+'</small>',r.valid+' / '+r.pending,pct(r.mention_rate)+'<br><small>'+r.mention_n+'/'+r.natural_n+'</small>',pct(r.recommend_rate)+'<br><small>'+r.recommend_n+'/'+r.natural_n+'</small>',pct(r.first_rate)+'<br><small>'+r.first_n+'/'+r.rank_n+'</small>',pct(r.own_citation_rate)]));
const taskKindLabels={sample:'采样',evaluate:'评估',research:'研究',draft:'写作',channel_adapt:'渠道改写',publish:'发布',check_url:'链接检查',retest:'复测',report:'报告',manual:'人工任务'};
const taskModeLabels={manual:'人工执行',ai_assisted:'AI 代操作'};
function taskActions(t,queue=true){
 const edit=isEdit(),active=['queued','assigned','running','waiting_human'].includes(t.state);
 const executor=workbuddyButton(t);
 const result=t.input?.skill_workflow&&btn('查看结果','editorial-task-result',t.id);
 const receipt=edit&&active&&({
  sample:()=>sampleReceiptButton(t),retest:()=>sampleReceiptButton(t),
  research:()=>btn('研究回传','research-new',t.business_ref),
  draft:()=>btn('稿件回传','article-new',t.business_ref),
  manual:()=>!t.input?.editorial_kind&&btn(queue?'提交结果':'提交','manual-receipt',t.id)
 }[t.kind]?.());
 const review=isReview()&&t.kind==='manual'&&!t.input?.editorial_kind&&t.state==='review_required'&&btn('审核','manual-review',t.id);
 const claim=edit&&t.state==='queued'&&btn('领取','task-claim',t.id);
 const retry=edit&&['failed','waiting_human'].includes(t.state)&&t.kind!=='publish'&&btn('重试','task-retry',t.id);
 const pack=!['succeeded','canceled','planned'].includes(t.state)&&btn('任务包','task-package',t.id);
 const wait=edit&&['assigned','running','queued'].includes(t.state)&&btn(queue?'记录异常':'异常','task-wait',t.id);
 const cancel=edit&&['planned','queued','assigned','waiting_human','failed'].includes(t.state)&&btn(queue?'取消任务':'取消','task-cancel',t.id);
 return (queue?[executor,review,retry,receipt,claim,result,pack,wait,cancel]:
  [result,pack,executor,claim,receipt,review,wait,retry,cancel]).filter(Boolean);
}
function sampleReceiptButton(t){
 return t.input?.capture_protocol==='doubao_manual_v1'?btn('豆包回填','doubao-receipt',t.id,true):btn('采样回执','sample-receipt',t.id,true);
}
const taskTable=rows=>table(['任务','执行方式','状态','计划时间','操作'],rows.map(t=>[
 text(taskDisplayTitle(t))+'<br>'+tag(t.kind),tag(t.mode),tag(t.state),text(dt(t.due_at)),
 rowActions(taskDisplayTitle(t),btn('详情','task-detail',t.id),...taskActions(t,false))
]));
const taskQueuePageSize=20;
const taskQueueQuery={search:'',status:'',page:0};
const selectedQueueTasks=new Set();
const needsAttention=t=>['failed','outcome_unknown','waiting_human','review_required'].includes(t.state);
function taskQueuePage(){
 const query=taskQueueQuery.search.trim().toLowerCase();
 const matches=data.taskQueue.filter(t=>(taskQueueQuery.status==='attention'?needsAttention(t):!taskQueueQuery.status||t.state===taskQueueQuery.status)&&
  [t.title,taskKindLabels[t.kind]||t.kind,labels[t.state]||t.state,taskModeLabels[t.mode]||t.mode,uiText(taskKindLabels[t.kind]||t.kind),uiText(labels[t.state]||t.state),uiText(taskModeLabels[t.mode]||t.mode)]
   .some(value=>value.toLowerCase().includes(query)));
 const pages=Math.max(1,Math.ceil(matches.length/taskQueuePageSize));
 taskQueueQuery.page=Math.min(taskQueueQuery.page,pages-1);
 const start=taskQueueQuery.page*taskQueuePageSize;
 return {rows:matches.slice(start,start+taskQueuePageSize),total:matches.length,pages,start};
}
function taskQueueRow(t){
 const [action,...more]=taskActions(t);
 const label=taskDisplayTitle(t);
 const title='<button type="button" data-act="task-detail" data-id="'+esc(t.id)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+
  '<span class="task-title" translate="no">'+text(label)+'</span><span class="task-meta">'+text(uiText(taskKindLabels[t.kind]||t.kind))+' · '+text(uiText(taskModeLabels[t.mode]||t.mode))+'</span></button>';
 const checkbox=rowCheckbox('task',t.id,label,selectedQueueTasks.has(t.id));
 const remove=isEdit()?'<button type="button" data-act="task-delete" data-id="'+esc(t.id)+'" aria-label="删除 '+esc(label)+'">删除</button>':'';
 return '<tr>'+(isEdit()?'<td class="task-pick">'+checkbox+'</td>':'')+
  '<td class="task-main">'+title+'</td>'+
  '<td class="task-state">'+tag(t.state)+'</td>'+
  '<td class="task-due">'+text(dt(t.due_at))+'</td><td class="task-ops">'+rowActions(label,action||btn('详情','task-detail',t.id),...more,remove)+'</td></tr>';
}
function taskQueueResults(){
 const {rows,total,pages}=taskQueuePage();
 const pagination=listPagination(total,taskQueueQuery.page+1,pages,'data-act="task-page" data-id="-1"','data-act="task-page" data-id="1"','data-task-result-count','task-footer');
 if(!rows.length)return '<div class="task-empty"><strong>'+(data.taskQueue.length?'没有符合条件的任务':'任务队列为空')+'</strong><p>'+
  (data.taskQueue.length?'试试其他关键词，或调整状态筛选。':'新建的人工任务和各业务流程生成的任务会出现在这里。')+'</p></div>'+pagination;
 return '<div class="task-records"><table aria-label="任务队列"><thead><tr>'+
  (isEdit()?'<th scope="col" class="task-pick">'+pageCheckbox('task')+'</th>':'')+
  '<th scope="col">任务</th><th scope="col">状态</th><th scope="col">计划时间</th><th scope="col">操作</th></tr></thead><tbody>'+
  rows.map(taskQueueRow).join('')+'</tbody></table></div>'+
  pagination;
}
function taskQueuePanel(){
 const available=new Set(data.taskQueue.map(t=>t.id));
 for(const id of selectedQueueTasks)if(!available.has(id))selectedQueueTasks.delete(id);
 const states=[...new Set(['','attention',...data.taskQueue.map(t=>t.state),taskQueueQuery.status])];
 const filters=searchField('搜索任务名称、类型或状态','id="task-search" value="'+esc(taskQueueQuery.search)+'"')+
  selectField('<select id="task-status-filter" aria-label="筛选任务状态">'+states.map(state=>
   '<option value="'+esc(state)+'" '+(state===taskQueueQuery.status?'selected':'')+'>'+text(state==='attention'?'需处理':state?(labels[state]||state):'全部状态')+'</option>').join('')+'</select>');
 return '<section class="task-queue" aria-labelledby="task-queue-title"><div class="panel-head"><h2 id="task-queue-title">任务队列</h2>'+
  acts(btn('智能调度','scheduler-view'),'<a href="/evidence" class="button-link quiet">采样证据与回执</a>',isEdit()&&btn('新建人工任务','task-new','',true))+'</div>'+
  '<div class="task-filters list-toolbar">'+filters+
  '<button type="button" data-act="task-attention" aria-pressed="'+(taskQueueQuery.status==='attention')+'">'+text(uiText('需处理'))+' · '+data.taskQueue.filter(needsAttention).length+'</button></div>'+
  selectionBar('task',selectionButton('delete','删除所选','task-delete'))+'<span class="task-sr-only" role="status" id="task-results-status"></span>'+
  '<div id="task-results">'+taskQueueResults()+'</div></section>';
}
function updateTaskSelection(){
 const bar=$('[data-selection="task"]');
 const pageInputs=[...(document.querySelectorAll?.('.task-queue [data-task-select]')||[])];
 const current=pageInputs.filter(input=>input.checked).length;
 const count=selectedQueueTasks.size;
 syncPageCheckbox('task',current,pageInputs.length);
 if(bar){
  bar.hidden=!count;
  const message=selectionSummary(count,current);
  $('[data-task-selected]').textContent=message;
  $('#task-results-status').textContent=count?message:$('[data-task-result-count]').textContent;
 }
}
function updateTaskQueue(){
 $('#task-results').innerHTML=taskQueueResults();
 updateTaskSelection();
}
function filterTaskQueue(field,value){
 if(taskQueueQuery[field]===value)return;
 taskQueueQuery[field]=value;
 if(field==='status'){
  $('#task-status-filter').value=value;
  $('[data-act="task-attention"]')?.setAttribute?.('aria-pressed',String(value==='attention'));
 }
 taskQueueQuery.page=0;
 selectedQueueTasks.clear();
 updateTaskQueue();
}
function changeTaskSelection(input){
 const inputs=input.hasAttribute('data-task-pick-page')?document.querySelectorAll('.task-queue [data-task-select]'):[input];
 for(const item of inputs){
  item.checked=input.checked;
  if(item.checked)selectedQueueTasks.add(item.dataset.taskSelect);
  else selectedQueueTasks.delete(item.dataset.taskSelect);
 }
 updateTaskSelection();
}
function changeTaskPage(delta){
 taskQueueQuery.page=Math.max(0,taskQueueQuery.page+delta);
 updateTaskQueue();
 ($('#task-results [data-act="task-detail"]')||$('#task-search'))?.focus();
}
let taskQueueDeleting=false;
async function deleteTaskSelection(id){
 const ids=id?[id]:[...selectedQueueTasks];
 if(!ids.length||taskQueueDeleting)return;
 taskQueueDeleting=true;
 try{
  const result=await api('/tasks/queue','DELETE',{task_ids:ids});
  for(const key of ids)selectedQueueTasks.delete(key);
  await render();
  toast(result.deleted?'已从队列删除 '+result.deleted+' 条任务'+(result.in_progress?'，其中 '+result.in_progress+' 条已交由执行端处理':''):'所选任务已从队列移除');
  if(route==='tasks')$('#task-search')?.focus();
 }finally{taskQueueDeleting=false;}
}
let loadController=null;
function emptyDataSnapshot(){
 return {brands:[],websiteDiagnostics:[],facts:[],questions:[],batches:[],schedules:[],answers:[],answerPage:{items:[],total:0,brand_total:0,pending:0,page:1,page_size:answerQuery.page_size},captureSummary:null,trend:null,opportunities:[],research:[],articles:[],channels:[],devices:[],accounts:[],publications:[],publishedUrls:[],localDrafts:[],publishingInsights:{sample_count:0,domains:{},urls:{}},campaigns:[],inquiries:[],tasks:[],intentRuns:[],intentCatalog:{rules:[],slots:{}},intentStatus:{enabled:false},workbuddy:{enabled:false,jobs:[]},editorial:[],metrics:[],report:{counts:{}},taskQueue:[]};
}
async function load(signal){
 if(route==='overview'||route==='monitor'&&section!=='answers')ensureOverviewPeriod();
 const next=emptyDataSnapshot();
 const routeEndpoints={
  overview:['brands','tasks','articles','publications'],
  questions:['brands'],
  website:['brands'],
  content:['brands','articles','opportunities','research','facts','channels'],
  monitor:section==='results'?['brands','campaigns','publications','batches']:section==='detail'?['brands']:['brands','batches','schedules','tasks'],
  publishing:['brands','publications','articles','channels','accounts','batches','campaigns','tasks'],
  tasks:['brands','tasks','channels','accounts'],
  brand:['brands','facts'],
  settings:['brands','channels','devices','accounts']
 };
 const keys=routeEndpoints[route]||['brands'];
 const result=await Promise.all(keys.map(x=>api('/'+x,'GET',undefined,signal)));
 keys.forEach((k,i)=>{next[k]=result[i];});
 const query=brand?'?brand_id='+encodeURIComponent(brand):'';
 const rp=new URLSearchParams({...(brand?{brand_id:brand}:{}),...(reportStart?{start:reportStart}:{}),...(reportEnd?{end:reportEnd}:{})}).toString();
 const reportQuery=rp?'?'+rp:'';
 if(route==='questions'){
  const [runPage,status,catalog,wb,ed,qp]=await Promise.all([
   api('/intent/runs?'+new URLSearchParams({page:intentPage,page_size:10,...brand?{brand_id:brand}:{}}),'GET',undefined,signal),
   api('/intent/status','GET',undefined,signal),
   api('/intent/catalog','GET',undefined,signal),
   api('/workbuddy/status','GET',undefined,signal),
   api('/editorial/jobs'+query,'GET',undefined,signal),
   api('/questions/page?'+questionParams(),'GET',undefined,signal)
  ]);
  next.intentRunPage=runPage;next.intentRuns=runPage.items;next.intentStatus=status;next.intentCatalog=catalog;
  next.workbuddy=wb;next.editorial=ed;next.questionPage=qp;next.creationGenres=qp.genres;next.questions=qp.items;
 }else if(route==='website'){
  next.websiteDiagnostics=await api(websitePath+query,'GET',undefined,signal);
 }else if(route==='content'){
  const [wb,genres,ed,status]=await Promise.all([
   api('/workbuddy/status','GET',undefined,signal),
   api('/creation/genres','GET',undefined,signal),
   api('/editorial/jobs'+query,'GET',undefined,signal),
   api('/intent/status','GET',undefined,signal)
  ]);
  next.workbuddy=wb;next.creationGenres=genres;next.editorial=ed;next.intentStatus=status;
 }else if(route==='monitor'){
  if(section==='results'){
   const [rep,cap]=await Promise.all([
    api('/report'+reportQuery,'GET',undefined,signal),
    api('/answers/capture-summary'+reportQuery,'GET',undefined,signal)
   ]);
   next.report=rep;next.metrics=rep.metrics;next.captureSummary=cap;
  }else if(section==='detail'){
   next.answers=await api('/answers?view=summary'+(rp?'&'+rp:''),'GET',undefined,signal);
  }else{
   const [webMonitor,ap]=await Promise.all([
    api('/web-monitor/status','GET',undefined,signal),
    api('/answers/page?'+answerParams(),'GET',undefined,signal)
   ]);
   next.webMonitor=webMonitor;next.answerPage=ap;next.answers=ap.items;
  }
 }else if(route==='overview'){
  const [rep,trend,cap]=await Promise.all([
   api('/report'+reportQuery,'GET',undefined,signal),
   api(overviewTrendPath(rp),'GET',undefined,signal),
   api('/answers/capture-summary'+reportQuery,'GET',undefined,signal)
  ]);
  next.report=rep;next.inquiries=rep.inquiries||[];next.metrics=rep.metrics;next.trend=trend;next.captureSummary=cap;
 }else if(route==='publishing'){
  const [wb,urls,drafts,insights]=await Promise.all([
   api('/workbuddy/status','GET',undefined,signal),
   api('/published-urls','GET',undefined,signal),
   api('/publishing/local-drafts'+query,'GET',undefined,signal),
   api('/publishing/insights'+query,'GET',undefined,signal)
  ]);
  next.workbuddy=wb;next.publishedUrls=urls;next.localDrafts=drafts;next.publishingInsights=insights;
 }else if(route==='tasks'){
  const [wb,tq,ed]=await Promise.all([
   api('/workbuddy/status','GET',undefined,signal),
   api('/tasks/queue','GET',undefined,signal),
   api('/editorial/jobs'+query,'GET',undefined,signal)
  ]);
  next.workbuddy=wb;next.taskQueue=tq;next.editorial=ed;
 }else if(route==='brand'){
  await Promise.all([
   api('/intent/status','GET',undefined,signal).then(v=>{next.intentStatus=v;}),
   api('/editorial/jobs'+query,'GET',undefined,signal).then(v=>{next.editorial=v;}),
   api('/writing-templates','GET',undefined,signal).then(v=>{next.writingTemplates=v;}).catch(e=>{if(e?.name==='AbortError')throw e;next.templateError=e.message;})
  ]);
 }else if(route==='settings'){
  const tasks=[
   api('/intent/status','GET',undefined,signal).then(v=>{next.intentStatus=v;})
  ];
  if(user.role==='admin'){
   tasks.push(api('/users','GET',undefined,signal).then(v=>{next.users=v;}));
   tasks.push(api('/model-settings','GET',undefined,signal).then(v=>{next.modelSettings=v;}));
  }
  await Promise.all(tasks);
 }
 return next;
}
async function render(){
 applyPage(route,section);
 const version=++refreshId;
 loadController?.abort?.();
 const controller=typeof AbortController==='function'?new AbortController():null;
 loadController=controller;
 $('#root').innerHTML='<p class="empty">读取共享数据…</p>';
 try{
  const nextData=await load(controller?.signal);
  if(version!==refreshId)return;
  data=nextData;
  $('#brand').innerHTML='<option value="">全部品牌</option>'+data.brands.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join('');
  $('#brand').value=brand;
  $('#nav').innerHTML=routes.map(([key,label,glyph])=>'<button class="nav-btn '+(route===key?'on':'')+'" aria-current="'+(route===key?'page':'false')+'" data-page="'+key+'">'+icon(glyph)+label+'</button>').join('');
  $('#settings-link').innerHTML=icon('settings')+'工作区设置';
  $('#settings-link').setAttribute?.('aria-current',route==='settings'?'page':'false');
  if(route==='settings')$('#settings-link').classList.add('on');else $('#settings-link').classList.remove('on');
  const title=pageTitles.find(r=>r[0]===route)?.[1];
  $('#root').innerHTML=(route==='monitor'?monitorHeading():'<div class="page-heading"><div><h1>'+esc(title)+'</h1><p>'+esc(pageDescriptions[route])+'</p></div>'+headingActions()+'</div>')+pages[route]();
  initTables($('#root'));
  if(route==='monitor'&&section==='results'){bindSourceAnalysis();bindCompetitors();}
  if(route==='tasks')updateTaskSelection();
  if(route==='publishing')bindPublishing();
  if(route==='website')bindWebsiteStart();
  if(route==='questions'&&isEdit()){syncQuestionSelection();await bindScene();}
 }catch(e){
  if(version!==refreshId||e?.name==='AbortError')return;
  $('#root').innerHTML='<div class="panel error">'+esc(e.message)+' '+btn('重新加载','reload-page')+'</div>';
 }
}
// All summaries weight raw numerators/denominators; never average percentages.
