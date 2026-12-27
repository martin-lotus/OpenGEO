import * as C from './core.mjs';

export function imageType(data){
 if(data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(data[0]===255&&data[1]===216&&data[2]===255)return 'image/jpeg';
 throw new C.Problem(400,'封面或配图格式无效，请使用 PNG 或 JPEG');
}

export async function importMarkdown(s,user,request){
 C.edit(user);
 C.need(request.headers.get('content-type')?.startsWith('multipart/form-data'),'请选择稿件文件夹');
 const form=await request.formData();
 const brand=C.row(s,'brands',form.get('brand_id')).id;
 const filename=C.txt(form.get('filename'),'文件名',1024);
 const title=C.txt(form.get('title'),'标题',500);
 const body=C.txt(form.get('body')?.replace?.(/\r\n/g,'\n'),'正文',200000);
 const images=new Map(),covers={};
 let total=0;
 for(const [key,file] of form){
  if(!key.startsWith('image:'))continue;
  const name=key.slice(6);
  total+=file.size;
  C.need(file.size>0&&file.size<=10000000&&total<=50000000,'图片单张最多 10 MB，每篇合计最多 50 MB');
  const bytes=Buffer.from(await file.arrayBuffer());
  imageType(bytes);
  images.set(name,bytes);
 }
 for(const key of ['cover-3x4','cover-4x3','cover']){
  const name=form.get(key);
  if(name&&images.has(name))covers[key]=name;
 }
 const revision=C.hash(C.enc([title,body,covers,[...images].map(([name,data])=>[name,C.hash(data)])]));
 return s.tx(()=>{
  const old=s.get('SELECT id,revision FROM markdown_drafts WHERE brand_id=? AND filename=?',brand,filename);
  if(old?.revision===revision)return {id:old.id,state:'skipped'};
  const id=old?.id||C.id();
  s.run(`INSERT INTO markdown_drafts VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(brand_id,filename)
   DO UPDATE SET title=excluded.title,body=excluded.body,revision=excluded.revision,covers=excluded.covers,updated_at=excluded.updated_at`,
   id,brand,filename,title,body,revision,C.enc(covers),C.now());
  s.run('DELETE FROM markdown_images WHERE draft_id=?',id);
  for(const [name,data] of images)s.run('INSERT INTO markdown_images VALUES(?,?,?)',id,name,data);
  s.audit(user,'import','markdown_draft',id,{brand_id:brand,revision});
  return {id,state:old?'updated':'created'};
 });
}

export function importedDrafts(s,brand,key){
 const fields='id,brand_id,filename,title,revision,covers,updated_at'+(key?',body':'');
 const where=key?' WHERE id=?':brand?' WHERE brand_id=?':'';
 return s.all('SELECT '+fields+' FROM markdown_drafts'+where+' ORDER BY updated_at DESC',...(key||brand?[key||brand]:[]))
  .map(row=>({...row,imported:true,covers:Object.keys(C.dec(row.covers))}));
}

export function importedFiles(s,id){
 const covers=C.dec(s.get('SELECT covers FROM markdown_drafts WHERE id=?',id).covers);
 const images=s.all('SELECT name,bytes FROM markdown_images WHERE draft_id=?',id)
  .map(({name,bytes})=>({name,data:Buffer.from(bytes),size:bytes.length}));
 return {images,covers:Object.entries(covers).map(([key,name])=>({...images.find(i=>i.name===name),key}))};
}
