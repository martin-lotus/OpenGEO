import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../app.mjs';
import * as C from '../core.mjs';

test('editors can directly cancel and delete queue tasks while linked and active records are retained',async()=>{
 const store=C.openStore();
 try{
  const admin=C.provisionUser(store,{username:'admin',password:'test-password-123'});
  const operator=C.provisionUser(store,{username:'operator',password:'test-password-123',role:'operator'});
  const reviewer=C.provisionUser(store,{username:'reviewer',password:'test-password-123',role:'reviewer'});
  const app=createApp(store),origin='http://127.0.0.1:8787';
  const manual=title=>C.createTask(store,admin,{kind:'manual',title}).id;
  const independent=manual('独立任务');
  C.taskAction(store,admin,independent,{action:'cancel'});
  const running=manual('正在执行');
  C.taskAction(store,admin,running,{action:'start'});
  const assigned=C.createTask(store,admin,{kind:'manual',title:'有受派人',assignee_id:admin.id}).id;
  const cancelOnly=C.createTask(store,admin,{kind:'manual',title:'直接取消',assignee_id:admin.id}).id;
  const linked=C.createTask(store,admin,{kind:'draft',title:'业务任务',business_ref:'research-id'}).id;
  const editorial=manual('有关联研究的任务');
  const brand=C.saveBrand(store,admin,{name:'测试品牌'}).id;
  store.run('INSERT INTO editorial_requests(id,kind,brand_id,task_id,request_hash,created_by,created_at) VALUES(?,?,?,?,?,?,?)',
   'editorial','intent',brand,editorial,'test-hash',admin.id,C.now());
  const cookie=user=>'geo_session='+C.login(store,user.username,'test-password-123').token;
  const adminCookie=cookie(admin),operatorCookie=cookie(operator),reviewerCookie=cookie(reviewer);
  const request=(ids,session=adminCookie)=>app(new Request(origin+'/api/tasks/queue',{
   method:ids===undefined?'GET':'DELETE',headers:{origin,cookie:session},
   ...(ids===undefined?{}:{body:JSON.stringify({task_ids:ids})})
  }));
  assert.equal((await request([],adminCookie)).status,400);
  assert.equal((await request([independent],reviewerCookie)).status,403);
  const cancel=session=>app(new Request(origin+'/api/tasks/'+cancelOnly+'/action',{
   method:'POST',headers:{origin,cookie:session},body:JSON.stringify({action:'cancel'})
  }));
  assert.equal((await cancel(reviewerCookie)).status,403);
  assert.equal((await cancel(operatorCookie)).status,200);
  assert.equal(C.row(store,'tasks',cancelOnly).state,'canceled');

  const result=await request([independent,linked,editorial,assigned,running,independent],operatorCookie);
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{deleted:5,in_progress:1});
  assert.equal(store.get('SELECT id FROM tasks WHERE id=?',independent),undefined);
  assert.equal(store.get('SELECT id FROM attempts WHERE task_id=?',independent),undefined);
  assert.equal(store.get('SELECT id FROM tasks WHERE id=?',assigned),undefined);
  assert.ok(store.get('SELECT id FROM attempts WHERE task_id=?',linked));
  assert.equal(store.get('SELECT task_id FROM editorial_requests WHERE id=?','editorial').task_id,editorial);
  assert.equal(C.taskList(store).find(t=>t.id===linked).state,'canceled');
  assert.equal(C.row(store,'tasks',editorial).state,'canceled');
  assert.equal(C.row(store,'tasks',running).state,'running');
  const remaining=await (await request()).json();
  assert.deepEqual(remaining.map(t=>t.id),[cancelOnly]);
  assert.deepEqual(await (await request([independent,linked])).json(),{deleted:0,in_progress:0});
  assert.deepEqual(store.all('PRAGMA foreign_key_check'),[]);
 }finally{store.close();}
});
