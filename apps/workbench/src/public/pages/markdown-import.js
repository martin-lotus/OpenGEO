// Only send the selected Markdown and its matched assets to the workspace.
function markdownFolder(files){
 const articles=[],images=new Map(),counts=new Map();
 for(const file of files){
  const path=file.webkitRelativePath.normalize('NFC');
  if(path.split('/').some(part=>part.startsWith('.')))continue;
  const dir=path.slice(0,path.lastIndexOf('/')+1);
  if(/\.(md|markdown)$/i.test(path)){
   counts.set(dir,(counts.get(dir)||0)+1);
   articles.push({file,path,dir,stem:path.slice(dir.length).replace(/\.[^.]+$/,'')});
  }else if(/\.(png|jpe?g)$/i.test(path))images.set(path.toLowerCase(),file);
 }
 return articles.map(item=>({...item,images,single:counts.get(item.dir)===1}));
}

async function markdownUpload({file,path,dir,stem,images,single},brandId){
 if(file.size>200000)throw Error('Markdown 文件超过 200 KB');
 let body=(await file.text()).trim();
 const header=body.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
 const meta=key=>header?.[1].match(new RegExp('^'+key+':[ \\t]*(.+)$','mi'))?.[1].trim().replace(/^["']|["']$/g,'');
 if(header)body=body.slice(header[0].length).trim();
 if(!body)throw Error('正文为空');
 const title=meta('title')||body.match(/^#[ \t]+(.+)$/m)?.[1].trim()||stem;
 const form=new FormData();
 for(const [key,value] of Object.entries({brand_id:brandId,filename:path,title,body}))form.set(key,value);
 const lookup=name=>{
  if(!name)return;
  let relative=name;
  try{relative=decodeURIComponent(name);}catch{}
  const parts=dir.split('/').filter(Boolean);
  for(const part of relative.split('/')){
   if(part==='..'){if(parts.length<=1)return;parts.pop();}
   else if(part&&part!=='.')parts.push(part);
  }
  return images.get(parts.join('/').normalize('NFC').toLowerCase());
 };
 const match=names=>{
  for(const name of names)for(const ext of ['png','jpg','jpeg']){
   const image=lookup(name+'.'+ext);
   if(image)return image;
  }
 };
 const attached=new Map();
 function attach(image,key){
  if(!image)return;
  if(image.size>10000000)throw Error(image.name+' 超过 10 MB');
  form.set('image:'+key,image);
  attached.set(image,key);
 }
 let first;
 for(const m of body.matchAll(/!\[[^\]]*\]\((?:\.\/)?([^()\n]+?\.(?:png|jpe?g))\)/gi)){
  if(/^(?:[a-z]+:|\/)/i.test(m[1]))continue;
  const image=lookup(m[1]);
  if(image){attach(image,m[1]);first??=image;}
 }
 const explicit=lookup(meta('cover'));
 const named=match([stem,stem+'-cover',stem+'_cover',stem+'-封面',stem+'_封面','covers/'+stem,'封面/'+stem]);
 const covers={};
 for(const ratio of ['3x4','4x3']){
  const image=!explicit&&match([stem+'-cover-'+ratio,stem+'-'+ratio,stem+'_cover_'+ratio])||
   (!explicit&&!named&&single&&match(['cover-'+ratio,'封面-'+ratio]));
  if(image)covers['cover-'+ratio]=image;
 }
 const generic=explicit||named||(single&&match(['cover','封面']))||(!Object.keys(covers).length&&first);
 if(generic)covers.cover=generic;
 for(const [key,image] of Object.entries(covers)){
  if(!attached.has(image))attach(image,'@'+key);
  form.set(key,attached.get(image));
 }
 return form;
}

function importMarkdownFolder(){
 if(!data.brands.length)throw Error('请先在品牌资料中新增品牌');
 const choices=data.brands.map(b=>[b.id,b.name]);
 if(!brand&&choices.length>1)choices.unshift(['','请选择品牌']);
 modal('导入 Markdown 文件夹',[
  S('brand_id','绑定到品牌',choices,brand),
  F('','','display','<label class="form-field"><span>选择稿件文件夹</span><input id="markdown-folder" type="file" webkitdirectory multiple required></label>'+
   '<p class="muted">包含子目录。优先匹配同名图片，单篇目录也可用 cover.jpg 或封面.png。导入只保存到工作台。</p><p role="status" id="markdown-progress"></p>')
 ],async v=>{
  if(!v.brand_id)throw Error('请选择品牌');
  const articles=markdownFolder(input.files);
  if(!articles.length)throw Error('没有找到 Markdown 文件');
  const counts={created:0,updated:0,skipped:0},errors=[];
  for(const [i,item] of articles.entries()){
   progress.textContent=(i+1)+' / '+articles.length+' · '+item.file.name;
   try{
    const body=await markdownUpload(item,v.brand_id);
    const response=await fetch('/api/publishing/import-markdown',{method:'POST',body});
    if(response.status===413)throw Error('图片总量超过 50 MB');
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'导入失败');
    counts[result.state]++;
   }catch(error){errors.push(item.path+' · '+error.message);}
  }
  const summary='新增 '+counts.created+' 篇，更新 '+counts.updated+' 篇，跳过 '+counts.skipped+' 篇';
  if(brand&&brand!==v.brand_id)brand=v.brand_id;
  selectedPublishingArticles.clear();
  Object.assign(publishingState.queue,{page:1,status:'',search:'',channel:''});
  return ()=>errors.length?modal('导入结果',[F('','','display','<p>'+text(summary)+'</p>'+errors.map(e=>'<p>'+text(e)+'</p>').join(''))],null):toast(summary);
 });
 const input=$('#markdown-folder'),progress=$('#markdown-progress');
 input.onchange=()=>{progress.textContent='找到 '+markdownFolder(input.files).length+' 篇 Markdown 稿件';};
 $('#submit').textContent='导入稿件';
}
handlers['markdown-import']=importMarkdownFolder;
