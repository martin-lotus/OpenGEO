function defaultPageSection(page){return page==='settings'?'resources':pageSections[page]?.[0]||'';}
function applyPage(value,tab=''){
 const aliases={knowledge:'brand','settings/brand':'brand',sources:'monitor/answers','monitor/sources':'monitor/answers',channels:'settings/resources',tracking:'publishing/publications','publishing/inquiries':'overview'};
 const [next,wanted]=(aliases[value]||value||'overview').split('/');
 route=pageTitles.some(r=>r[0]===next)?next:'overview';
 const tabs=pageSections[route]||[];section=tabs.includes(wanted||tab)?wanted||tab:defaultPageSection(route);
}
function navigate(value){clearTimeout(questionSearchTimer);applyPage(value);if(route!=='tasks')selectedQueueTasks.clear();location.hash=route+(section?'/'+section:'');return render();}
function pageTabs(items){return '<div class="page-tabs" role="group" aria-label="页面分区">'+items.map(([key,label])=>'<button type="button" data-act="page-tab" data-id="'+key+'" aria-pressed="'+(section===key)+'" class="'+(section===key?'selected':'')+'">'+esc(label)+'</button>').join('')+'</div>';}
function recentArticles(){return box('最近内容',table(['标题','品牌','状态','操作'],filter('articles').slice(0,5).map(a=>[text(a.title),text(name(a.brand_id)),tag(a.status),btn('继续处理','article-detail',a.id)])));}
