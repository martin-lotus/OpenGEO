import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../app.mjs';
import * as C from '../core.mjs';

test('brand deletion requires edit access and preserves linked business records',async t=>{
 const s=C.openStore();t.after(()=>s.close());
 const password='TEST-password-123';
 const operator=C.provisionUser(s,{username:'operator',password,role:'operator'});
 const reviewer=C.provisionUser(s,{username:'reviewer',password,role:'reviewer'});
 const brand=name=>C.saveBrand(s,operator,{name}).id;
 const unused=brand('Unused'),used=brand('In use'),parent=brand('Parent'),taskBrand=brand('Task brand');
 const child=C.saveBrand(s,operator,{name:'Child',parent_id:parent}).id;
 const question=C.saveQuestion(s,operator,{brand_id:used,text:'How to choose a tool?'}).id;
 C.createTask(s,operator,{kind:'manual',title:'Linked task',input:{brand_id:taskBrand}});
 for(const id of [unused,used]){
  s.run('INSERT INTO brand_editorial_profiles VALUES(?,?,?,?,?,?)',id,1,'[]','[]',operator.id,C.now());
  s.run('INSERT INTO brand_feishu(brand_id,app_id,secret,doc,revision,title,content,checked) VALUES(?,?,?,?,?,?,?,?)',id,'app','secret','doc','1','Test','Content',C.now());
 }
 const app=createApp(s),origin='http://localhost';
 const cookie=user=>'geo_session='+C.login(s,user.username,password).token;
 const operatorCookie=cookie(operator),reviewerCookie=cookie(reviewer);
 const remove=(id,session=operatorCookie)=>app(new Request(origin+'/api/brands/'+encodeURIComponent(id),{method:'DELETE',headers:{origin,cookie:session}}));
 const list=async()=>await (await app(new Request(origin+'/api/brands',{headers:{cookie:operatorCookie}}))).json();

 assert.equal((await remove(unused,reviewerCookie)).status,403);
 assert.equal((await remove(parent)).status,409);
 assert.equal((await remove(used)).status,409);
 assert.equal((await remove(taskBrand)).status,409);
 assert.ok(s.get('SELECT 1 FROM brand_editorial_profiles WHERE brand_id=?',used));
 assert.ok(s.get('SELECT 1 FROM brand_feishu WHERE brand_id=?',used));
 assert.equal(C.row(s,'questions',question).brand_id,used);
 assert.equal(C.row(s,'brands',child).parent_id,parent);

 const deleted=await remove(unused);
 assert.equal(deleted.status,200);
 assert.deepEqual(await deleted.json(),{id:unused});
 assert.ok(!(await list()).some(b=>b.id===unused));
 assert.ok((await list()).some(b=>b.id===used));
 assert.equal(s.get('SELECT 1 FROM brand_editorial_profiles WHERE brand_id=?',unused),undefined);
 assert.equal(s.get('SELECT 1 FROM brand_feishu WHERE brand_id=?',unused),undefined);
 assert.equal(s.get("SELECT action FROM audit WHERE entity='brand' AND entity_id=? ORDER BY id DESC",unused).action,'delete');
 assert.equal((await remove(unused)).status,404);
 assert.deepEqual(s.all('PRAGMA foreign_key_check'),[]);
});
