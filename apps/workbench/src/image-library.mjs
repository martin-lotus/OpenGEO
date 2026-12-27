import * as C from './core.mjs';
import {validBytes} from './evidence/service.mjs';

const columns='id,brand_id,name,tags,alt,source,mime,active,created_at';
const images=(s,brand,active=false)=>s.all('SELECT '+columns+' FROM brand_images WHERE brand_id=?'+(active?' AND active=1':'')+' ORDER BY active DESC,created_at DESC',brand);
const prefs=(s,key)=>s.get('SELECT max_count,auto_insert FROM image_preferences WHERE brand_id=?',key)||{max_count:3,auto_insert:0};
const metadata=b=>[C.txt(b.name,'名称',120),C.txt(b.tags??'','标签',300,false),C.txt(b.alt,'图片说明',240),C.txt(b.source,'授权来源',300)];
export async function uploadImage(s,u,req){
 C.edit(u);
 let form;
 try{form=await req.formData();}catch{throw new C.Problem(400,'请上传图片文件');}
 const b=Object.fromEntries(form),file=b.file;
 C.need(b.authorized==='true','请确认图片已获得使用授权');
 C.need(file&&['image/png','image/jpeg'].includes(file.type),'仅支持 PNG 或 JPEG');
 const bytes=Buffer.from(await file.arrayBuffer());
 validBytes(file.type,bytes);
 const key=C.id(),digest=C.hash(bytes),brand=C.txt(b.brand_id,'品牌',80);
 C.row(s,'brands',brand);
 C.need(!s.get('SELECT id FROM brand_images WHERE brand_id=? AND digest=?',brand,digest),'该品牌已收录此图片，请检查已停用素材',409);
 s.run('INSERT INTO brand_images VALUES(?,?,?,?,?,?,?,?,?,1,?,?)',key,brand,...metadata(b),file.type,digest,bytes,C.now(),u.id);
 s.audit(u,'authorize','brand_image',key,{brand,digest,source:b.source});
 return {id:key};
}

const refs=/!\[([^\]\r\n]*)\]\(\/api\/images\/([a-f0-9-]{36})\)/g;
export const stripImages=body=>body.replace(/(?:\r?\n\r?\n)?!\[[^\]\r\n]*\]\(\/api\/images\/[a-f0-9-]{36}\)/g,'');
export function publishImages(s,brand,body,put){
 return [...body.matchAll(refs)].map(([,alt,id])=>{
  const row=s.get('SELECT bytes,mime FROM brand_images WHERE id=? AND brand_id=? AND active=1',id,brand);
  C.need(row,'配图已停用或不可用，请更换后重新审核',409);
  return {id,alt,...put(id+(row.mime==='image/png'?'.png':'.jpg'),Buffer.from(row.bytes))};
 });
}
export function embedImages(s,brand,body,used=0){
 return body.replace(refs,(_,alt,key)=>{
  const row=s.get('SELECT bytes,mime FROM brand_images WHERE id=? AND brand_id=? AND active=1',key,brand);
  C.need(row,'配图已停用或不可用，请更换后重新审核',409);
  used+=row.bytes.length;
  C.need(used<=50000000,'配图总量超过 50 MB，请压缩后重试');
  return '!['+alt+'](data:'+row.mime+';base64,'+Buffer.from(row.bytes).toString('base64')+')';
 });
}

// Only place illustrations after complete prose paragraphs, outside fenced code.
function positions(body){
 const result=[];
 let offset=0,heading='',fence='',start=-1;
 const lines=body.split('\n');
 for(let i=0;i<lines.length;i++){
  const raw=lines[i],line=raw.trim();
  if(fence){if(line.startsWith(fence))fence='';}
  else if(/^(?:```|~~~)/.test(line))fence=line.slice(0,3);
  else if(/^#{1,6}\s/.test(line))heading=line.replace(/^#+\s+/,'');
  else if(line&&!/^(?:[>#|*+-]|!\[|\d+[.)]\s|\s{4}|\t|<)/.test(raw)&&!line.includes('|')){
   if(start<0)start=offset;
   if(!lines[i+1]?.trim()||/^#{1,6}\s/.test(lines[i+1])){
    const end=offset+raw.trimEnd().length;
    result.push({index:end,heading,content:body.slice(start,end)});
    start=-1;
   }
   offset+=raw.length+1;continue;
  }
  start=-1;offset+=raw.length+1;
 }
 return result;
}
function terms(img){
 const tags=img.tags.toLowerCase().split(/[\s,，、;；]+/).filter(x=>x.length>=2);
 const words=(img.name+' '+img.alt).toLowerCase().match(/[a-z0-9]{3,}|[\p{Script=Han}]+/gu)||[];
 const tokens=new Set(words.flatMap(w=>w.length>2&&/^[\p{Script=Han}]/u.test(w)?Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2)):[w]));
 return [...new Set([...tags,...tokens])].filter(x=>x.length>=2).map(x=>[x,tags.includes(x)?5:1]);
}
function plan(s,brand,title,body){
 const library=images(s,brand,true),{max_count}=prefs(s,brand);
 const slots=positions(stripImages(body)),scores=[];
 const dictionary=library.map(image=>({image,words:terms(image)}));
 for(const slot of slots){
  const h=slot.heading.toLowerCase(),p=slot.content.toLowerCase();
  for(const {image,words} of dictionary){
   let score=0;const hits=[];
   for(const [word,weight] of words){
    const points=(p.includes(word)?4:0)+(h.includes(word)?3:0)+(slot===slots[0]&&title.toLowerCase().includes(word)?1:0);
    if(points){score+=points*weight;hits.push(word);}
   }
   if(score>=5)scores.push({slot,id:image.id,score,reason:hits.slice(0,4).join('、')});
  }
 }
 const seen=new Set();
 for(const {slot,id,reason} of scores.sort((a,b)=>b.score-a.score)){
  if(seen.size>=max_count)break;
  if(slot.id||seen.has(id))continue;
  seen.add(id);Object.assign(slot,{id,reason});
 }
 return {library,max_count,slots:slots.map(({content,...slot})=>({...slot,excerpt:content.slice(0,70)}))};
}
function apply(body,proposal,choices){
 C.need(Array.isArray(choices)&&choices.length<=proposal.max_count,'超过品牌配图上限');
 let out=stripImages(body);
 const seen=new Set(),indexes=new Set();
 for(const item of [...choices].sort((a,b)=>b?.index-a?.index)){
  const image=proposal.library.find(x=>x.id===item?.id);
  C.need(image&&!seen.has(image.id)&&!indexes.has(item.index)&&proposal.slots.some(x=>x.index===item.index),'配图已停用、重复或位置无效',409);
  seen.add(image.id);indexes.add(item.index);
  const alt=image.alt.replace(/[\[\]()\\\r\n]/g,' ');
  out=out.slice(0,item.index)+'\n\n!['+alt+'](/api/images/'+image.id+')'+out.slice(item.index);
 }
 return out;
}
export function articleImages(s,brand,title,body,old){
 if(!old&&prefs(s,brand).auto_insert&&!body.includes('![')){
  const proposal=plan(s,brand,title,body);
  body=apply(body,proposal,proposal.slots.filter(x=>x.id));
 }
 C.need(body.length<=100000,'配图后正文超过长度限制');
 assertActiveImages(s,brand,body);
 return body;
}
export function assertActiveImages(s,brand,body){
 const keys=[...body.matchAll(refs)].map(x=>x[2]);
 C.need(keys.length<=8&&!body.replace(refs,'').includes('/api/images/'),'配图链接格式或数量无效');
 for(const key of keys)C.need(s.get('SELECT 1 FROM brand_images WHERE brand_id=? AND active=1 AND id=?',brand,key),'图片不可用，请移除停用或跨品牌配图',409);
}
export function imageRoute(s,u,path,method,b,query,save){
 const key=path.split('/')[3],read=method==='GET';
 C.need(read||method==='POST','请求方式无效',405);
 if(!read)C.edit(u);
 if(path.startsWith('/api/articles/')){
  const a=C.row(s,'articles',key);
  const v=s.get('SELECT * FROM article_versions WHERE article_id=? AND version=?',key,a.current_version);
  const proposal=plan(s,a.brand_id,v.title,v.body);
  if(read)return {...proposal,version:a.current_version,brand_id:a.brand_id};
  C.need(b.expected_version===a.current_version,'稿件已被修改，请刷新',409);
  const body=apply(v.body,proposal,b.selections);
  C.need(body!==v.body,'配图未变化');
  return save(s,u,{id:key,expected_version:a.current_version,research_id:a.research_id,title:v.title,body,fact_refs:C.dec(v.fact_refs),source_refs:C.dec(v.source_refs),channel_note:v.channel_note});
 }
 if(!key&&read){
  const brand=query.get('brand_id')||'';
  C.row(s,'brands',brand);
  return {library:images(s,brand),...prefs(s,brand)};
 }
 if(key==='preferences'&&!read){
  C.role(u,'admin');
  const brand=C.txt(b.brand_id,'品牌',80);
  C.row(s,'brands',brand);
  C.need(Number.isInteger(b.max_count)&&b.max_count>=1&&b.max_count<=8&&typeof b.auto_insert==='boolean','每篇限 1 至 8 张');
  s.run('INSERT OR REPLACE INTO image_preferences VALUES(?,?,?)',brand,+b.auto_insert,b.max_count);
  s.audit(u,'configure','image_preferences',brand,prefs(s,brand));
  return prefs(s,brand);
 }
 const row=C.row(s,'brand_images',key);
 if(read)return new Response(row.bytes,{headers:{'Content-Type':row.mime,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}});
 if(typeof b.active==='boolean'){
  C.need(!b.active||b.authorized===true,'请重新确认使用授权');
  s.run('UPDATE brand_images SET active=? WHERE id=?',+b.active,key);
  s.audit(u,b.active?'authorize':'disable','brand_image',key,{source:row.source});
 }else{
  C.need(b.authorized===true,'请确认图片已获得使用授权');
  s.run('UPDATE brand_images SET name=?,tags=?,alt=?,source=? WHERE id=?',...metadata(b),key);
  s.audit(u,'update','brand_image',key,{source:b.source});
 }
 return {id:key};
}
