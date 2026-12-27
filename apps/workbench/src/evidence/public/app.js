'use strict';
const $=s=>document.querySelector(s);let actor,preview,listSeq=0,searchTimer=null,listController=null;
const labels={pending:'待核验',accepted:'已人工核验',rejected:'已退回',withdrawn:'已撤回',ready:'可导入',duplicate:'重复，保留原记录',invalid:'校验失败',needs_evidence:'待补证据',imported:'已导入待复核',skipped:'已跳过',conflict:'确认时发生冲突'};
async function api(path,method='GET',body,signal){const r=await fetch('/api'+path,{method,headers:{'X-GEO-Language':uiLanguage,'Content-Type':'application/json'},...(signal?{signal}:{}),...(body!==undefined?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok){const error=Error(data.message||data.error||'请求失败');error.status=r.status;throw error;}return data;}
function action(fn){let running=false;return async e=>{e?.preventDefault();if(running)return;running=true;$('#error').textContent='';$('#status').textContent='处理中…';try{await fn(e)}catch(e){$('#error').textContent=e.message;}finally{running=false;if($('#status').textContent===uiText('处理中…'))$('#status').textContent='';}};}
function cell(row,value){const td=document.createElement('td');td.textContent=String(value??'—');row.append(td);return td;}
function button(td,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',action(fn));td.append(b);}
const invalidate=()=>{preview=null;$('#commit').disabled=true;};
async function tasks(){const rows=await api('/tasks');$('#task').replaceChildren(new Option('请选择任务',''));for(const t of rows.filter(t=>['sample','retest'].includes(t.kind)&&(actor.role!=='operator'||!t.assignee_id||t.assignee_id===actor.id)))$('#task').add(new Option(t.title+' · '+t.state,t.id));}
async function list(){
 invalidate();
 const target=$('#files'),taskId=$('#task').value,seq=++listSeq;
 listController?.abort?.();
 listController=typeof AbortController==='function'?new AbortController():null;
 if(!taskId){target.replaceChildren();return;}
 const r=await api('/evidence?task_id='+encodeURIComponent(taskId)+'&search='+encodeURIComponent($('#search').value),'GET',undefined,listController?.signal);
 if(seq!==listSeq)return;
 const rows=[];
 if(!r.items.length){const tr=document.createElement('tr');cell(tr,'暂无证据附件').colSpan=5;rows.push(tr);}
 for(const f of r.items){
  const tr=document.createElement('tr');
  cell(tr,f.name+'\n'+f.id);cell(tr,f.mime+' / '+f.size+' 字节');cell(tr,f.sha256);
  cell(tr,labels[f.state]+(f.review_note?'\n'+f.review_note:''));
  const td=cell(tr,'');
  button(td,'下载',()=>{location.href='/api/evidence/'+encodeURIComponent(f.id)+'/download';});
  button(td,'复制引用 ID',()=>navigator.clipboard.writeText(f.id));
  if(['admin','reviewer'].includes(actor.role)&&actor.id!==f.uploaded_by&&f.state!=='withdrawn'){
   for(const [label,state] of [['核验','accepted'],['退回','rejected']])button(td,label,async()=>{const note=prompt(uiText('请填写人工核验依据（不能仅凭哈希判断真实性）'));if(!note)return;await api('/evidence/'+encodeURIComponent(f.id)+'/review','POST',{state,note});await list();});
  }
  if(['admin','operator'].includes(actor.role)&&(actor.role==='admin'||actor.id===f.uploaded_by)&&f.state!=='withdrawn')button(td,'撤回',async()=>{const note=prompt(uiText('撤回原因；文件和原始记录将保留，已有效样本退回待复核'));if(!note)return;await api('/evidence/'+encodeURIComponent(f.id)+'/withdraw','POST',{note});await list();});
  rows.push(tr);
 }
 target.replaceChildren(...rows);
}
async function session(){const m=await api('/me');actor=m.user;$('#identity').textContent=actor.username+' · '+actor.role;$('#login').hidden=true;$('#workspace').hidden=false;$('#upload').hidden=!['admin','operator'].includes(actor.role);$('#preview').disabled=!['admin','operator'].includes(actor.role);await tasks();const selected=typeof location==='undefined'?null:new URLSearchParams(location.search).get('task_id');if(selected&&[...$('#task').options].some(o=>o.value===selected)){$('#task').value=selected;await list();}
 const key=typeof location==='undefined'?'':location.hash?.slice(1);
 if(key){
  const target=document.getElementById(key)||[...$('#upload').elements].find(el=>el.name===key);
  if(target?.closest('#workspace')&&!target.closest('[hidden]')){
   const details=target.closest('details');
   if(details)details.open=true;
   target.focus({preventScroll:true});
   target.scrollIntoView({block:'center'});
  }
 }
}
if(typeof window!=='undefined')window.addEventListener?.('keydown',e=>{
 if(!e.isComposing&&!e.repeat&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
  e.preventDefault();$('#search-workbench').click();
 }
});
$('#login').addEventListener('submit',action(async e=>{const f=new FormData(e.target);await api('/login','POST',Object.fromEntries(f));e.target.reset();await session();}));
$('#logout').onclick=action(async()=>{await api('/logout','POST',{});location.reload();});$('#refresh').onclick=action(tasks);$('#task').onchange=action(list);$('#search').oninput=()=>{if(typeof clearTimeout==='function')clearTimeout(searchTimer);searchTimer=setTimeout(()=>{list().catch(e=>{if(e?.name!=='AbortError')$('#error').textContent=e.message;});},220);};
$('#package').onclick=action(async()=>{if(!$('#task').value)throw Error('请选择任务');const value=await api('/tasks/'+encodeURIComponent($('#task').value)+'/evidence-package'),blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='GEO-input-snapshot.json';a.click();URL.revokeObjectURL(url);});
$('#upload').addEventListener('submit',action(async e=>{if(!$('#task').value)throw Error('请选择采样任务');const f=new FormData(e.target),file=f.get('file');if(!file?.size||file.size>5242880)throw Error('附件须为 1 字节至 5 MiB');const mime=/\.png$/i.test(file.name)?'image/png':/\.jpe?g$/i.test(file.name)?'image/jpeg':/\.txt$/i.test(file.name)?'text/plain':'';let binary='';for(const c of new Uint8Array(await file.arrayBuffer()))binary+=String.fromCharCode(c);await api('/evidence','POST',{task_id:$('#task').value,name:file.name,mime,base64:btoa(binary),source:f.get('source'),observed_at:new Date(f.get('observed_at')).toISOString()});await list();$('#status').textContent='附件已保存，等待另一位审核者核验';}));
$('#receipts').oninput=invalidate;$('#receipt-file').onchange=action(async()=>{invalidate();const file=$('#receipt-file').files[0];if(!file)return;if(file.size>1500000)throw Error('回执文件超过 1.5 MB');$('#receipts').value=await file.text();});
function results(items){$('#results').replaceChildren();for(const r of items){const tr=document.createElement('tr');cell(tr,r.index+1);cell(tr,r.task_id);cell(tr,labels[r.status]??r.status);cell(tr,r.message??r.verification??r.answer_id??'保留记录，不覆盖原文');$('#results').append(tr);}}
$('#preview').onclick=action(async()=>{invalidate();preview=await api('/receipt-imports/preview','POST',JSON.parse($('#receipts').value));results(preview.items);$('#summary').hidden=false;$('#summary').textContent='预览 '+preview.items.length+' 条；有效期至 '+new Date(preview.expires_at).toLocaleString(uiLanguage)+'。确认时重新校验权限、版本、证据和冲突。';$('#commit').disabled=!preview.items.some(r=>['ready','duplicate'].includes(r.status));});
$('#commit').onclick=action(async()=>{if(!preview)throw Error('请重新预览');$('#commit').disabled=true;const r=await api('/receipt-imports/'+preview.preview_id+'/commit','POST',{digest:preview.digest,confirmed:true});results(r.items);$('#summary').textContent=Object.entries(r.counts).map(([k,v])=>(labels[k]??k)+' '+v+' 条').join('；');preview=null;});
session().catch(e=>{if(e.status!==401)$('#error').textContent=e.message;});

// Share the workspace appearance preference on the evidence surface.
