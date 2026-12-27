const languages={
 'zh-CN':{name:'简体中文',messages:{}},
 en:{name:'English',messages:englishMessages,patterns:localizedPatterns(englishMessages)},
 ru:internationalLocale('Русский',russianMessages,russianTemplates),
 es:internationalLocale('Español',spanishMessages,spanishTemplates)
};

function internationalLocale(name,translations,templates){
 const messages={...englishMessages,...translations};
 return {name,messages,patterns:localizedPatterns(messages,templates)};
}
const uiLanguage=(()=>{
 let code='zh-CN';
 try {
  const saved=localStorage.getItem('geo-language');
  if(Object.hasOwn(languages,saved))code=saved;
 } catch {}
 if(!document.documentElement)return code;
 document.documentElement.lang=code;
 for(const select of document.querySelectorAll('[data-language]')){
  select.innerHTML=Object.entries(languages).map(([id,{name}])=>'<option value="'+id+'" lang="'+id+'">'+name+'</option>').join('');
  select.value=code;
  select.onchange=()=>{
   try{localStorage.setItem('geo-language',select.value);}catch{select.value=code;return;}
   location.reload();
  };
 }
 if(code==='zh-CN')return code;
 const attrs=['placeholder','aria-label','aria-valuetext','title','alt'];
 const protectedContent='script,style,pre,code,[translate=no],[contenteditable=true],[data-picker="question_ids"] .actions,#brand option:not([value=""])';
 function localize(node){
  if(node.nodeType===3){
   const value=uiText(node.data,code);
   if(value!==node.data)node.data=value;
   return;
  }
  if(node.nodeType!==1||node.matches(protectedContent))return;
  for(const attr of attrs){
   const value=node.getAttribute(attr);
   if(value&&uiText(value,code)!==value)node.setAttribute(attr,uiText(value,code));
  }
  if(!node.matches('textarea'))for(const child of node.childNodes)localize(child);
 }
 // Pass the locale explicitly because uiLanguage is still initializing.
 localize(document.documentElement);
 new MutationObserver(records=>{
  for(const record of records){
   if((record.target.nodeType===3?record.target.parentElement:record.target)?.closest?.(protectedContent))continue;
   if(record.type==='characterData'&&record.target.parentElement?.closest('textarea'))continue;
   if(record.type==='childList'){if(!record.target.matches?.('textarea'))record.addedNodes.forEach(localize);}
   else localize(record.target);
  }
 }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
 return code;
})();

// Translate only UI messages, never values submitted to APIs or saved in records.
function uiText(value,code=uiLanguage){
 if(typeof value!=='string'||code==='zh-CN')return value;
 const {messages,patterns=[]}=languages[code]||languages['zh-CN'];
 const key=value.trim();
 if(!/[\u3400-\u9fff]/.test(key))return value;
 if(Object.hasOwn(messages,key))return value.replace(key,()=>messages[key]);
 for(const [pattern,replacement] of patterns){
  if(pattern.test(key))return value.replace(key,()=>key.replace(pattern,replacement));
 }
 return value;
}
