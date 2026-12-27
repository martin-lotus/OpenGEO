async function schedulerView(){
 const {config:c,models,running,day}=await api('/scheduler');
 const states={quota:'额度用完',busy:'并发已满',cooldown:'冷却中',ready:'可用'};
 const admin=user.role==='admin';
 const rows=models.map((m,index)=>[
  text(m.model)+'<br><small>'+text(m.provider)+'</small>',
  text(states[m.state])+(m.state==='cooldown'?' <span data-until="'+(Date.now()+m.seconds*1000)+'">'+m.seconds+'s</span>':''),
  m.running+' / '+c.model_limit,String(m.waiting),m.used+' / '+(m.limit||'∞')+(m.custom?' · '+text('独立额度'):''),String(m.throttled),
  ...(admin?[btn('调整额度','scheduler-limit',String(index))]:[])
 ]);
 view('智能调度',acts(btn('刷新','scheduler-view'),user.role==='admin'&&btn('调度设置','scheduler-config','',true))+
  '<p>'+text(day)+' · '+text('总并发')+' '+running+' / '+c.total_limit+'</p><p class="muted">按服务商和模型统计请求次数，每日台北时间零点重置。限流后 API 监测自动排队，其他模型可继续。等待数仅含交互请求。</p>'+
  table(['模型','状态','并发','等待','今日请求','限流次数',...(admin?['操作']:[])],rows,false,{adjustable:true,search:'搜索模型',empty:monitorEmpty('暂无模型请求','完成一次模型调用后可查看用量。')}));
 if(admin)handlers['scheduler-limit']=index=>{
  const m=models[Number(index)];
  modal('调整额度',[
   F('','','display','<p>'+text(m.provider)+' · '+text(m.model)+'</p>'),
   F('limit','每日请求上限','number',m.limit,[],'0 表示不限，失败请求也计入用量。'),
   K('reset','恢复默认额度')
  ],async b=>{
   await post('/scheduler',{provider:m.provider,model:m.model,limit:b.reset?null:b.limit});return schedulerView;
  },'compact');
 };
 const rev=dialogRevision;
 function countdown(){
  if(rev!==dialogRevision||!$('#dialog').open)return;
  let current=false;
  for(const el of $('#dialog-body').querySelectorAll('[data-until]')){
   const seconds=Math.max(0,Math.ceil((Number(el.dataset.until)-Date.now())/1000));
   el.textContent=seconds+'s';
   if(seconds)current=true;
   else el.parentElement.textContent=uiText('请刷新状态');
  }
  if(current)setTimeout(countdown,1000);
 }
 countdown();
}
async function schedulerConfig(){
 const {config:c}=await api('/scheduler');
 modal('调度设置',[
  F('total_limit','总并发','number',c.total_limit,[],'1 – 32'),
  F('model_limit','单模型并发','number',c.model_limit),
  F('daily_limit','每个模型每日请求上限','number',c.daily_limit,[],'0 表示不限，失败请求也计入用量。'),
  F('cooldown_seconds','初始冷却秒数','number',c.cooldown_seconds,[],'1 – 3600，优先使用服务商返回的等待时间。')
 ],async b=>{await post('/scheduler',b);return schedulerView;},'compact');
}
const libraryUrl=id=>'/images?brand_id='+encodeURIComponent(id);
function libraryThumb(image){
 return '<img class="library-thumb" loading="lazy" src="/api/images/'+esc(image.id)+'" alt="'+esc(image.alt)+'">';
}
async function imageLibrary(id){
 const {library,auto_insert,max_count}=await api(libraryUrl(id));
 const rows=library.map(x=>[libraryThumb(x),text(x.name)+'<br><small>'+text(x.tags)+'</small>',text(x.alt),text(x.source),text(x.active?'已授权':'已停用'),
  rowActions(x.name,btn('编辑素材','image-edit',id+'@'+x.id),btn(x.active?'停用':'重新授权','image-toggle',id+'@'+x.id))]);
 view('图片素材库','<h3>'+text(name(id))+'</h3>'+acts(btn('上传图片','image-upload',id,true),user.role==='admin'&&btn('配图设置','image-settings',id))+
  '<p>'+text(auto_insert?'新稿自动配图':'仅手动配图')+' · '+text('每篇上限')+' '+max_count+'</p>'+
  table(['图片','名称 / 标签','图片说明','授权来源','状态','操作'],rows,false,{adjustable:true,search:'搜索图片或标签',empty:monitorEmpty('暂无品牌图片','上传获得授权的 PNG 或 JPEG 图片。')}));
}
async function imageForm(key,toggle=false){
 const [id,imageId]=key.split('@');
 const x=imageId?(await api(libraryUrl(id))).library.find(r=>r.id===imageId):{};
 if(!x)throw Error('素材不存在');
 const display=F('','','display',imageId?libraryThumb(x)+'<p>'+text(x.name)+'</p>':'<label>PNG / JPEG · 5 MiB<input id="brand-image-file" required type="file" accept="image/png,image/jpeg"></label>');
 const consent=K('authorized','已确认图片授权范围包含该品牌的发布渠道');
 modal(toggle?(x.active?'停用图片':'重新授权'):imageId?'编辑素材':'上传图片',toggle?[display,x.active?F('','','display','<p>停用后不能继续分发含此图的稿件，历史版本保留。</p>'):consent]:[
  display,F('name','图片名称','text',x.name),F('alt','图片说明','text',x.alt),F('tags','匹配标签','text',x.tags,[],'用逗号分隔，例如产品界面、协作流程'),F('source','授权来源','text',x.source),consent
 ],async b=>{
  if(imageId)await post('/images/'+imageId,toggle?{...b,active:!x.active}:b);
  else{
   const form=new FormData();
   for(const [k,v] of Object.entries({...b,brand_id:id}))form.append(k,v);
   form.append('file',$('#brand-image-file').files[0]);
   const response=await fetch('/api/images',{method:'POST',body:form});
   if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'上传失败');
  }
  return ()=>imageLibrary(id);
 },'compact');
 if(!imageId)$('#brand-image-file').onchange=e=>{
  const field=$('#dialog-body input[name=name]');
  if(!field.value)field.value=e.target.files[0]?.name.replace(/\.[^.]+$/,'')||'';
 };
}
async function imageSettings(id){
 const x=await api(libraryUrl(id));
 modal('配图设置',[K('auto_insert','为该品牌无图片的新稿自动配图',x.auto_insert),F('max_count','每篇上限','number',x.max_count,[],'1 – 8，未匹配时留空。')],async b=>{
  await post('/images/preferences',{...b,brand_id:id});return ()=>imageLibrary(id);
 },'compact');
}
async function illustrate(id){
 const path='/articles/'+id+'/illustrations';
 const {slots,library,brand_id,version,max_count}=await api(path);
 const intro=acts(btn('图片素材库','image-library',brand_id))+'<p>v'+version+' · '+text('每篇上限')+' '+max_count+'</p>';
 if(!slots.length||!library.length)return view('智能配图',intro+'<p>'+text(!library.length?'请先上传该品牌的授权图片':'暂无可配图的正文段落')+'</p>');
 const options=[['','不配图'],...library.map(x=>[x.id,x.name+' · '+x.alt])];
 const fields=[F('','','display',intro+'<p class="muted">本机按标题、章节、正文和素材标签推荐。保存将替换原素材库配图并生成新版草稿，需重新审核。</p>')];
 for(const [i,slot] of slots.entries()){
  fields.push(S('slot'+i,(i+1)+' · '+(slot.heading?slot.heading+' · ':'')+slot.excerpt,options,slot.id),
   F('','','display','<div id="image-preview-'+i+'"></div>'));
 }
 modal('智能配图',fields,async b=>{
  const selections=slots.map((slot,i)=>({index:slot.index,id:b['slot'+i]})).filter(x=>x.id);
  await post(path,{expected_version:version,selections});return ()=>articleDetail(id);
 });
 slots.forEach((slot,i)=>{
  const select=$('#dialog-body select[name=slot'+i+']');
  const preview=()=>{
   const image=library.find(x=>x.id===select.value);
   $('#image-preview-'+i).innerHTML=image?libraryThumb(image)+'<p>'+text(image.alt)+(image.id===slot.id?' · '+text('匹配词')+' '+text(slot.reason):'')+'</p>':'';
  };
  select.onchange=preview;preview();
 });
}
const libraryRefs=/!\[([^\]\r\n]*)\]\(\/api\/images\/([a-f0-9-]{36})\)/g;
function illustrationDownloads(body){
 const links=[...String(body).matchAll(libraryRefs)].map(([,alt,key])=>'<a download href="/api/images/'+key+'">'+libraryThumb({id:key,alt})+text(alt)+'</a>');
 return links.length?'<p>复制正文后，请按顺序下载并插入配图。</p>'+acts(...links):'';
}
async function portableMarkdown(body){
 for(const [marker,alt,key] of body.matchAll(libraryRefs)){
  const response=await fetch('/api/images/'+key);
  if(!response.ok)throw Error('无法读取配图');
  const blob=await response.blob();
  const url=await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
  });
  body=body.replace(marker,()=>'!['+alt+']('+url+')');
 }
 return body;
}
Object.assign(handlers,{
 'scheduler-view':schedulerView,'scheduler-config':schedulerConfig,
 'image-library':imageLibrary,'image-upload':key=>imageForm(key),'image-edit':key=>imageForm(key),
 'image-settings':imageSettings,'image-toggle':key=>imageForm(key,true),'article-illustrate':illustrate
});
