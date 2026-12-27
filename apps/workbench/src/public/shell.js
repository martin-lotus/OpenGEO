function refreshPageButton(){
 return '<button data-act="reload-page" aria-label="刷新" title="刷新"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8m0-6v6h-6"/></svg></button>';
}
function headingActions(){
 const tools=(...buttons)=>acts(globalSearchButton(),...buttons);
 switch(route){
  case 'overview':return tools(refreshPageButton());
  case 'questions':return questionQuery.deleted!=='1'&&isEdit()?tools(btn('导入问题','question-import'),btn('新增问题','question-new','',true)):tools();
  case 'content':return tools(btn('从问题创作','nav','questions',true),isEdit()&&btn('导入旧文优化','editorial-new','rewrite'));
  case 'publishing':
   if(section==='channels')return tools(isEdit()&&btn('同步浏览器账号','media-discover'),btn('渠道与账号','nav','settings/resources'),isEdit()&&btn('添加渠道','channel-edit','',true));
   if(section==='publications')return tools(isEdit()&&btn('登记公开链接','published-url-new','',true));
   return tools(refreshPageButton());
  default:return tools();
 }
}

function setupShell(){
 const account=$('#account'), panel=$('#preferences'), footer=$('.side-footer');
 function showPreferences(open){
  panel.hidden=!open;
  account.setAttribute('aria-expanded',String(open));
 }
 account.onclick=()=>showPreferences(panel.hidden);
 for(const event of ['focusin','pointerdown']){
  document.addEventListener(event,e=>{if(!footer.contains(e.target))showPreferences(false);});
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.hidden){
   e.preventDefault();
   showPreferences(false);
   account.focus();
  }
 });

 const narrow=window.matchMedia('(max-width: 600px)');
 const drawer=$('#nav-drawer'), sidebar=$('#sidebar'), scope=$('.scope');
 function placeNavigation(){
  if(drawer.open)drawer.close();
  showPreferences(false);
  if(narrow.matches){
   $('.main > header').append(scope);
   drawer.append(sidebar);
  }else{
   $('#workspace').prepend(sidebar);
   $('.brandmark').after(scope);
  }
 }
 narrow.addEventListener('change',placeNavigation);
 placeNavigation();
 $('#open-nav').onclick=()=>drawer.showModal();
 $('#close-nav').onclick=()=>drawer.close();
 drawer.onclick=e=>{
  if(e.target===drawer||e.target.closest('[data-page]'))drawer.close();
 };
 drawer.onclose=()=>showPreferences(false);
}
if(typeof window!=='undefined'&&window.matchMedia)setupShell();
