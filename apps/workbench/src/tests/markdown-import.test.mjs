import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {openStore,provisionUser,saveBrand} from '../core.mjs';
import {createApp} from '../app.mjs';
import {mediaSource} from '../publishing.mjs';

const ui=vm.createContext({handlers:{},FormData});
vm.runInContext(readFileSync(new URL('../public/pages/markdown-import.js',import.meta.url),'utf8'),ui);
function file(path,content){
 const f=new File([content],path.split('/').pop());
 return Object.assign(f,{webkitRelativePath:'稿件/'+path});
}
const jpeg=n=>Buffer.from([255,216,255,n]);
const uri=n=>'data:image/jpeg;base64,'+jpeg(n).toString('base64');

test('Markdown folder selection isolates sibling articles, nested images and front matter',async()=>{
 const items=ui.markdownFolder([
  file('一.md','# 一\n\n正文'),file('二.MD','正文'),file('cover.jpg',jpeg(1)),file('一.jpg',jpeg(2)),
  file('子目录/article.markdown','---\ntitle: "标题"\ncover: ../图片/示例.jpg\n---\n正文'),
  file('子目录/cover.png',jpeg(3)),file('图片/示例.jpg',jpeg(4)),file('.git/隐藏.md','x'),
  file('另一篇/内容.md','![图](配图.jpg)'),file('另一篇/配图.jpg',jpeg(5))
 ]);
 assert.equal(items.length,4);
 const [a,b,c,d]=await Promise.all(items.map(item=>ui.markdownUpload(item,'brand')));
 assert.equal(a.get('image:@cover').name,'一.jpg');
 assert.equal(b.get('title'),'二');
 assert.equal(b.has('cover'),false);
 assert.equal(c.get('image:@cover').name,'示例.jpg');
 assert.equal(c.get('title'),'标题');
 assert.equal(c.get('body'),'正文');
 assert.equal(d.get('cover'),'配图.jpg');
});

test('folder snapshots persist without a local assistant, update covers, and remain drafts only',async t=>{
 const s=openStore();t.after(()=>s.close());
 const user=provisionUser(s,{username:'TEST-import',password:'TEST-password-123'});
 const brand=saveBrand(s,user,{name:'测试品牌'}).id,other=saveBrand(s,user,{name:'其他品牌'}).id;
 const app=createApp(s),origin='http://127.0.0.1:8787';
 const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify({username:user.username,password:'TEST-password-123'})}));
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const get=path=>app(new Request(origin+'/api/publishing/local-drafts'+path,{headers:{cookie}}));
 async function upload(n,brandId=brand){
  const [item]=ui.markdownFolder([file('文章.md','# 标题\n\n正文 ![图](./配图/图.jpg)'),file('配图/图.jpg',jpeg(3)),
   file('cover-3x4.jpg',jpeg(1)),file('cover-4x3.jpg',n?jpeg(n):'invalid')]);
  const body=await ui.markdownUpload(item,brandId);
  return app(new Request(origin+'/api/publishing/import-markdown',{method:'POST',headers:{origin,cookie},body}));
 }
 const response=await upload(2);
 const first=await response.json();
 assert.equal(first.state,'created',JSON.stringify(first));
 const {id}=first;
 assert.equal((await (await upload(2)).json()).state,'skipped');
 const [row]=await (await get('?brand_id='+brand)).json();
 assert.equal(row.id,id);assert.equal(row.body,undefined);
 assert.equal((await get('/'+id+'/cover-3x4')).headers.get('content-type'),'image/jpeg');
 assert.equal(mediaSource(s,null,id,'xiaohongshu').article.cover,uri(1));
 const original=mediaSource(s,null,id,'zhihu');
 assert.equal(original.article.cover,uri(2));
 assert.equal(original.article.markdown,'正文 ![图]('+uri(3)+')');
 assert.equal((await upload(0)).status,400);
 assert.equal(mediaSource(s,null,id).revision,original.revision);
 assert.deepEqual(await (await upload(4)).json(),{id,state:'updated'});
 assert.notEqual(mediaSource(s,null,id).revision,original.revision);
 assert.equal(mediaSource(s,null,id,'zhihu').article.cover,uri(4));
 assert.notEqual((await (await upload(4,other)).json()).id,id);
 assert.equal((await (await get('?brand_id='+brand)).json()).length,1);
 assert.equal(s.all('SELECT * FROM media_drafts').length,0);
 assert.equal(s.all('SELECT * FROM publications').length,0);
 s.run("UPDATE users SET role='reviewer' WHERE id=?",user.id);
 assert.equal((await upload(5)).status,403);
});
