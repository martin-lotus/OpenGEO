function inquiriesPanel(){return box('询盘登记',table(['需求','来源','有效性','跟进','时间'],filter('inquiries').map(i=>[text(i.need_text),text(i.source),tag(i.validity),text(i.followup),text(dt(i.observed_at))]),false,{empty:monitorEmpty('当前范围暂无询盘','登记客户询盘后，这里会显示需求和跟进记录。')}),isEdit()?btn('登记询盘','inquiry-new','',true):'');}
function articlesPanel(){return box('稿件',table(['标题 / 版本','品牌','状态','类型','操作'],filter('articles').map(a=>{
 const nextAction=isEdit()&&['draft','needs_changes'].includes(a.status)?btn('提交审核','article-submit',a.id,true):isReview()&&a.status==='review'?btn('审核','article-review',a.id,true):isEdit()&&a.status==='approved'?btn('发布文章','publication-new',a.id,true):'';
 const extras=[isEdit()&&btn('智能配图','article-illustrate',a.id),manualPublishingEnabled()&&a.status==='approved'&&btn('手动发布平台','manual-publishing',a.id),isEdit()&&btn('编辑','article-edit',a.id),isEdit()&&btn('优化正文','editorial-article',a.id),isEdit()&&btn('优化标题','editorial-title',a.id),isEdit()&&!a.parent_id&&btn('渠道改写','article-adapt',a.id)].filter(Boolean);
 const primaryInline=nextAction||extras.shift()||'';
 return [text(a.title)+'<br><small>v'+a.current_version+'</small>',text(name(a.brand_id)),tag(a.status),a.parent_id?'渠道版':'原创',rowActions(a.title,primaryInline,btn('查看稿件','article-detail',a.id),...extras)];
}),false,{search:'搜索稿件',empty:monitorEmpty('当前范围暂无稿件','从客户问题创作或导入旧文优化后，稿件会出现在这里。')}));}
const modelProviderMarkKey=id=>({doubao:'doubao-huoshan',openai:'chatgpt',anthropic:'claude',custom:'custom-api'}[id]??id);
const settingsGuideLink=(href,label)=>'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+text(uiText(label))+'</a>';
const searchGuides=()=>settingsGuideLink('https://console.cloud.tencent.com/wsapi/apikey','元宝搜索控制台')+' · '+settingsGuideLink('https://cloud.tencent.com/document/product/1806/130615','元宝搜索接入指南');
const hunyuanGuides=()=>settingsGuideLink('https://console.cloud.tencent.com/tokenhub/apikey','TokenHub 控制台')+' · '+settingsGuideLink('https://cloud.tencent.com/document/product/1823/132252','混元接入指南');
const apiConnectionTest=hint=>'<div class="model-connection"><div class="model-connection-heading"><strong>连接测试</strong><button type="button" id="model-test">测试连接</button></div><div id="model-test-result" role="status" aria-live="polite"></div><p class="field-hint">'+text(uiText(hint))+'</p></div>';
function modelProviderOptions(includeSearch){
 const settings=data.modelSettings;
 const options=[];
 for(const provider of settings.providers){
  options.push([provider.id,provider.name]);
  if(provider.id==='hunyuan'&&includeSearch&&settings.yuanbao_search)options.push(['yuanbao-search','元宝搜索 API']);
 }
 return options;
}

function wireApiConnectionTest(path,detail,extra={}){
 const form=$('#dialog-form'),dialog=$('#dialog'),testButton=$('#model-test'),result=$('#model-test-result'),submit=$('#submit');
 let revision=0,busy=false;
 const setResult=(state,message,note='')=>{
  result.dataset.state=state;
  result.replaceChildren();
  const status=document.createElement('strong');status.textContent=uiText(message);result.append(status);
  if(note){const description=document.createElement('span');description.textContent=uiText(note);result.append(description);}
 };
 const reset=()=>{revision++;setResult(busy?'testing':'idle',busy?'配置已更改，等待当前测试结束…':'尚未测试');};
 reset();
 testButton.onclick=async()=>{
  if(busy||submit.disabled||!form.reportValidity())return;
  const tested=revision;
  busy=true;testButton.disabled=true;testButton.textContent=uiText('测试中…');submit.disabled=true;
  setResult('testing','正在测试连接…');
  try{
   const response=await post(path,{...Object.fromEntries(new FormData(form)),...extra});
   if(dialog.open&&testButton.isConnected&&tested===revision)setResult('success','连接成功',detail(response));
  }catch(e){
   if(dialog.open&&testButton.isConnected&&tested===revision)setResult('failed','连接失败',e.message);
  }finally{
   busy=false;
   if(dialog.open&&testButton.isConnected){testButton.disabled=false;testButton.textContent=uiText('测试连接');submit.disabled=false;if(tested!==revision)setResult('idle','尚未测试');}
  }
 };
 submit.textContent=uiText('保存配置');
 return reset;
}
function modelPanel(){
 const settings=data.modelSettings;
 const usage='<p class="muted">默认模型用于问题、关键词和内容生成及监测评价。API 监测使用对应平台的配置。</p>';
 if(!settings)return box('模型配置',usage+'<p>当前默认：'+text(data.intentStatus.provider)+' · '+text(data.intentStatus.model)+'</p><p>如需更改，请联系管理员。</p>');
 const configs=[...settings.configs].sort((a,b)=>Number(b.id===settings.default_id)-Number(a.id===settings.default_id));
 const rows=configs.map(c=>{
  const provider=settings.providers.find(p=>p.id===c.provider);
  const active=c.id===settings.default_id;
  return '<li><div class="model-identity">'+platformMark(modelProviderMarkKey(c.provider))+
   '<div><div class="model-name"><strong translate="no">'+text(c.name===provider?.name?uiText(c.name):c.name)+'</strong>'+(active?'<span>默认模型</span>':'')+'</div>'+
   (c.name===provider?.name?'':'<small>'+text(provider?.name??c.provider)+'</small>')+'</div></div>'+
   '<code>'+text(c.model)+'</code>'+
   rowActions(c.name,!active&&btn('设为默认','model-default',c.id),btn('修改','model-edit',c.id),!active&&btn('删除','model-delete',c.id))+'</li>';
 });
 const search=settings.yuanbao_search;
 if(search)rows.push('<li><div class="model-identity">'+platformMark('yuanbao')+
  '<div><div class="model-name"><strong>'+text(uiText('元宝搜索 API'))+'</strong></div></div></div>'+
  '<code>SearchPro</code>'+rowActions('元宝搜索 API',btn(search.has_key?'修改':'配置元宝搜索','yuanbao-search-settings'))+'</li>');
 const empty=configs.length?'':'<div class="model-empty"><strong>尚未添加模型</strong><p>准备好厂商提供的模型 ID 和 API Key，添加的第一个模型会自动设为默认。</p></div>';
 return box('模型配置',usage+empty+(rows.length?'<ul class="model-list" aria-label="模型配置">'+rows.join('')+'</ul>':''),
  btn('添加模型 API','model-new','',true));
}
function modelForm(id,initialProvider){
 const settings=data.modelSettings,c=settings.configs.find(x=>x.id===id)||{};
 const preset=settings.providers.find(p=>p.id===(c.provider||initialProvider))||settings.providers[0];
 modal(id?'修改模型 API':'添加模型 API',[
  S('provider','模型厂商',modelProviderOptions(!id),preset.id),
  F('base_url','接口地址（Base URL）','url',c.base_url||preset.base_url,[],'HTTPS 地址，无需添加 /chat/completions。'),
  F('model','模型 ID','text',c.model||preset.model,[],'填写厂商控制台中的实际模型 ID。'),
  F('api_key','API Key','password','',[],c.has_key?'已保存，留空沿用原密钥。':'粘贴厂商提供的 API Key。'),
  ['','','display','<p id="model-provider-hint" class="field-hint model-provider-hint" '+(!preset.hint?'hidden':'')+'>'+text(preset.hint||'')+'</p>'],
  F('','','display','<p id="hunyuan-guides" class="field-hint" '+(preset.id==='hunyuan'?'':'hidden')+'>'+hunyuanGuides()+'</p>'),
  F('name','配置名称','text',c.name??(preset.id==='custom'?'':preset.name)),
  F('','','display',apiConnectionTest('发送一条简短的模型请求，可能消耗少量额度。不测试联网搜索，也不会保存配置。'))
 ],v=>post('/model-settings',{...v,...id?{id}:{}}),'compact');
 const select=$('#dialog-body [name="provider"]');
 const input=k=>$('#dialog-body [name="'+k+'"]');
 const key=input('api_key'),dialog=$('#dialog');
 const resetTest=wireApiConnectionTest('/model-settings/test',response=>uiText('模型已返回有效回答。')+' '+(response.latency_ms/1000).toFixed(1)+' s',id?{id}:{});
 key.autocomplete='new-password';
 key.spellcheck=false;
 key.maxLength=2000;
 input('model').required=true;
 input('model').maxLength=200;
 input('model').placeholder='例如厂商提供的模型 ID';
 input('model').spellcheck=false;
 input('base_url').required=true;
 input('base_url').maxLength=1000;
 input('base_url').placeholder='https://…';
 input('base_url').spellcheck=false;
 input('name').maxLength=100;
 input('name').placeholder='便于识别此模型';
 const keyField=key.closest('label'),keyWrap=document.createElement('div');
 keyWrap.className='model-key-wrap';
 keyField.before(keyWrap);keyWrap.append(keyField);
 const reveal=document.createElement('button');
 reveal.type='button';reveal.className='quiet model-key-toggle';reveal.textContent=uiText('显示');reveal.setAttribute('aria-label',uiText('显示 API Key'));reveal.setAttribute('aria-pressed','false');
 reveal.onclick=()=>{const show=key.type==='password';key.type=show?'text':'password';reveal.textContent=uiText(show?'隐藏':'显示');reveal.setAttribute('aria-label',uiText(show?'隐藏 API Key':'显示 API Key'));reveal.setAttribute('aria-pressed',String(show));};
 keyWrap.append(reveal);
 key.setAttribute('aria-describedby','dialog-hint-api_key model-provider-hint');
 const syncRequirements=()=>{
  const changed=c.has_key&&(select.value!==c.provider||input('base_url').value.trim().replace(/\/+$/,'')!==c.base_url);
  input('name').required=select.value==='custom';
  $('#dialog-field-name').textContent=uiText(select.value==='custom'?'配置名称':'配置名称（可选）');
  key.required=!c.has_key||changed;
  key.placeholder=uiText(c.has_key&&!changed?'留空保留已保存的密钥':'粘贴 API Key');
  $('#dialog-hint-api_key').textContent=uiText(changed?'厂商或接口地址已更改，请填写新的 API Key。':c.has_key?'已保存，留空沿用原密钥。':'密钥仅用于调用配置的模型接口。');
 };
 syncRequirements();
 const mark=document.createElement('span');
 mark.className='model-provider-mark';
 select.before(mark);
 const updateMark=()=>{mark.innerHTML=platformMark(modelProviderMarkKey(select.value));};
 updateMark();
 select.onchange=()=>{
  if(select.value==='yuanbao-search'){
   key.value='';
   yuanbaoSearchForm(true);
   $('#dialog-body [name="provider"]').focus();
   return;
  }
  const p=settings.providers.find(p=>p.id===select.value);
  updateMark();
  $('#model-provider-hint').textContent=uiText(p.hint||'');
  $('#model-provider-hint').hidden=!p.hint;
  $('#hunyuan-guides').hidden=p.id!=='hunyuan';
  for(const k of ['name','base_url','model'])input(k).value=k==='name'&&p.id==='custom'?'':p[k]||'';
  key.value='';key.type='password';reveal.textContent=uiText('显示');reveal.setAttribute('aria-label',uiText('显示 API Key'));reveal.setAttribute('aria-pressed','false');
  syncRequirements();resetTest();
 };
 $('#dialog-body').oninput=e=>{if(e.target.matches('input')){syncRequirements();resetTest();}};
 dialog.addEventListener('close',()=>{key.value='';key.type='password';},{once:true});
}

function yuanbaoSearchForm(chooseProvider=false){
 const config=data.modelSettings?.yuanbao_search;
 if(!config)return;
 modal(chooseProvider?'添加模型 API':'配置元宝搜索',[
  ...(chooseProvider?[S('provider','模型厂商',modelProviderOptions(true),'yuanbao-search')]:[]),
  F('','','display','<p class="field-hint">'+text(uiText('用于 AI 监测的网页检索。采集回答还需要腾讯混元模型配置。'))+'</p>'),
  F('','','display','<p class="field-hint">'+searchGuides()+'</p>'),
  F('api_key','元宝搜索 API Key','password','',[],config.has_key?'已保存，留空沿用原密钥。':'粘贴元宝搜索控制台创建的 API Key。'),
  S('version','连接测试版本',[['flagship','旗舰版'],['general','通用版']],'flagship'),
  F('','','display',apiConnectionTest('发送一条公开搜索词，可能消耗少量搜索额度。测试版本仅用于本次连接测试。'))
 ],v=>post('/model-settings',{action:'yuanbao-search',api_key:v.api_key}),'compact');
 const key=$('#dialog-body [name="api_key"]');
 key.autocomplete='new-password';key.spellcheck=false;key.maxLength=2000;key.required=!config.has_key;
 const reset=wireApiConnectionTest('/model-settings/yuanbao-search/test',response=>uiText('搜索结果数')+' '+response.result_count);
 $('#dialog-body').oninput=reset;
 $('#dialog-body').onchange=reset;
 if(chooseProvider){
  const select=$('#dialog-body [name="provider"]');
  select.onchange=()=>{
   key.value='';
   modelForm(null,select.value);
   $('#dialog-body [name="provider"]').focus();
  };
 }
 $('#dialog').addEventListener('close',()=>{key.value='';},{once:true});
}
function systemSettings(){return modelPanel()+(user.role==='admin'?box('初始化与权限',table(['用户','角色','状态','操作'],data.users.map(u=>[text(u.username),tag(u.role),u.active?'启用':'停用',u.id!==user.id?btn(u.active?'停用':'启用','user-toggle',u.id):''])),acts(btn('导入交接备份','import-default'),btn('添加用户','user-new','',true))):'');}


const workbenchTabs={
 content:[['articles','文章'],['topics','待写选题'],['optimize','内容优化']],
 monitor:[['results','品牌表现'],['answers','采集与回答']],
 settings:[['system','系统设置'],['resources','渠道与账号']],
 publishing:publishingTabs
};
const pageSections=Object.fromEntries(Object.entries(workbenchTabs).map(([key,tabs])=>[key,tabs.map(([id])=>id)]));
pageSections.monitor.push('detail');
