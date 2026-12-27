import {readFileSync} from 'node:fs';
import * as C from './core.mjs';

const localFile='brands/sales-angel/geo-cases.md';
function local(brand){
 if(brand.id!=='angel'||brand.name!=='成交天使')return null;
 try{
  const content=readFileSync(new URL('../../../resources/'+localFile,import.meta.url),'utf8');
  return content.trim()?{title:'成交天使 GEO 资料库',content}:null;
 }catch(e){if(e.code!=='ENOENT')throw e;return null;}
}
export function library(s,brand){
 const remote=s.get('SELECT title,content,checked,failed FROM brand_feishu WHERE brand_id=?',brand.id);
 if(!remote)return local(brand);
 return remote;
}
export function libraryStatus(s,brand){
 const source=library(s,brand);
 if(!source)return null;
 const {content,...status}=source;
 return status;
}
function parseLink(link){
 let url;
 try{url=new URL(link);}catch{}
 const match=url?.pathname.match(/^\/(docx|wiki)\/([a-zA-Z0-9]+)\/?$/);
 C.need(match&&url.protocol==='https:'&&/(^|\.)feishu\.cn$/.test(url.hostname),'请输入飞书新版文档或知识库链接');
 return match.slice(1);
}
async function request(path,token,body){
 const res=await fetch('https://open.feishu.cn/open-apis/'+path,{
  redirect:'error',signal:AbortSignal.timeout(12000),
  ...(token?{headers:{Authorization:'Bearer '+token}}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 });
 const result=await res.json();
 if(!res.ok||result.code!==0)throw Error('Feishu request failed');
 return result;
}
const pending=new WeakMap();
export async function changeLibrary(s,id,body){
 C.row(s,'brands',id);
 const active=pending.get(s)??new Set();
 pending.set(s,active);
 C.need(!active.has(id),'正在同步，请稍后再试',409);
 if(body.action==='disconnect'){
  s.run('DELETE FROM brand_feishu WHERE brand_id=?',id);
  return;
 }
 const connect=body.action==='connect';
 C.need(connect||body.action==='sync','操作无效');
 const saved=s.get('SELECT * FROM brand_feishu WHERE brand_id=?',id);
 C.need(connect||saved,'尚未连接飞书');
 const [type,key]=connect?parseLink(body.link):['docx',saved.doc];
 const app_id=connect?C.txt(body.app_id,'App ID',128):saved.app_id;
 const secret=connect?C.txt(body.secret,'App Secret',256):saved.secret;
 active.add(id);
 try{
  const {tenant_access_token:token}=await request('auth/v3/tenant_access_token/internal',null,{app_id,app_secret:secret});
  if(!token)throw Error();
  let doc=key;
  if(type==='wiki'){
   const {data:{node}}=await request('wiki/v2/spaces/get_node?token='+key,token);
   if(node.obj_type!=='docx'||!node.obj_token||!/^[a-zA-Z0-9]+$/.test(node.obj_token))throw Error();
   doc=node.obj_token;
  }
  const path='docx/v1/documents/'+doc;
  const {data:{document}}=await request(path,token);
  if(document.revision_id==null)throw Error();
  const revision=String(document.revision_id);
  if(!connect&&revision===saved.revision){
   s.run('UPDATE brand_feishu SET checked=?,failed=0 WHERE brand_id=?',C.now(),id);
   return;
  }
  const {data:{content}}=await request(path+'/raw_content',token);
  if(typeof content!=='string'||!content.trim()||content.length>50000)throw Error();
  s.run('INSERT OR REPLACE INTO brand_feishu(brand_id,app_id,secret,doc,revision,title,content,checked) VALUES(?,?,?,?,?,?,?,?)',id,app_id,secret,doc,revision,document.title||"飞书",content,C.now());
 }catch{
  if(!connect)s.run('UPDATE brand_feishu SET failed=1 WHERE brand_id=?',id);
  throw new C.Problem(502,'同步失败，请检查网络、应用凭据和文档权限，正文须为 1 至 50000 字');
 }finally{active.delete(id);}
}
export function startLibrarySync(s){
 const check=()=>{
  for(const {brand_id} of s.all('SELECT brand_id FROM brand_feishu')){
   changeLibrary(s,brand_id,{action:'sync'}).catch(()=>{});
  }
 };
 check();
 return setInterval(check,15*60*1000).unref();
}
