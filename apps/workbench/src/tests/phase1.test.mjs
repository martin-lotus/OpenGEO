import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openStore,provisionUser,releaseDue} from '../core.mjs';
import {createApp} from '../app.mjs';
const backup=JSON.parse(readFileSync(new URL('../../../../data/workspace-backup-2026-12-01.json',import.meta.url)));
const initial=JSON.parse(readFileSync(new URL('../../../../data/initial-config.json',import.meta.url)));
const base='http://127.0.0.1:8787';
const pw='TEST-only-password-123';
async function req(dispatch,path,method='GET',body,cookie){const r=await dispatch(new Request(base+path,{method,headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}));return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
test('phase 1 actual APIs: identity, import, shared roles, versioning, audit, task and restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'geo-v3-TEST-')),db=join(dir,'db.sqlite');let s=openStore(db);
 try{
  provisionUser(s,{username:'TEST-admin',password:pw});let app=createApp(s,{environment:'TEST'});
  assert.equal((await req(app,'/api/brands')).status,401);
  const a=(await req(app,'/api/login','POST',{username:'TEST-admin',password:pw})).cookie;assert.ok(a);
  assert.equal((await req(app,'/api/users','POST',{username:'TEST-op',password:pw,role:'operator'},a)).status,201);
  assert.equal((await req(app,'/api/users','POST',{username:'TEST-review',password:pw,role:'reviewer'},a)).status,201);
  const o=(await req(app,'/api/login','POST',{username:'TEST-op',password:pw})).cookie,r=(await req(app,'/api/login','POST',{username:'TEST-review',password:pw})).cookie;
  assert.equal((await req(app,'/api/legacy','POST',{backup,initial,dry_run:true},a)).data.questions,10);
  assert.equal((await req(app,'/api/brands','GET',undefined,o)).data.length,0);
  assert.equal((await req(app,'/api/legacy','POST',{backup,initial},a)).data.brands,2);
  assert.equal((await req(app,'/api/legacy','POST',{backup,initial},a)).data.duplicate,true);
  assert.equal((await req(app,'/api/questions','GET',undefined,o)).data.length,10);
  const brands=(await req(app,'/api/brands','GET',undefined,r)).data;assert.equal(brands.find(x=>x.id==='jelly').website,'https://www.jellytech.com.cn/');
  assert.equal((await req(app,'/api/questions','POST',{brand_id:'angel',text:'成交天使好吗？',kind:'natural'},o)).status,400);
  const q=(await req(app,'/api/questions','POST',{brand_id:'angel',text:'TEST 如何选择工具？',kind:'natural',status:'active'},o)).data;
  assert.ok(q.id);assert.equal((await req(app,'/api/questions','POST',{brand_id:'angel',text:'TEST 如何选择工具?',kind:'natural'},o)).status,409);
  assert.equal((await req(app,'/api/questions','POST',{id:q.id,brand_id:'angel',text:'TEST 如何选择系统？',status:'active'},o)).data.version,2);
  assert.equal((await req(app,'/api/questions/'+q.id+'/versions','GET',undefined,r)).data.length,2);
  assert.equal((await req(app,'/api/questions','POST',{brand_id:'angel',text:'TEST reviewer deny'},r)).status,403);
  const f=(await req(app,'/api/facts','POST',{brand_id:'angel',statement:'TEST fact',excerpt:'TEST source'},o)).data;
  assert.equal((await req(app,'/api/facts/'+f.id+'/review','POST',{version:1,verification:'verified',public_allowed:true},o)).status,403);
  assert.equal((await req(app,'/api/facts/'+f.id+'/review','POST',{version:1,verification:'verified',public_allowed:true},r)).status,200);
  const t=(await req(app,'/api/tasks','POST',{kind:'manual',title:'TEST task'},o)).data;
  assert.equal((await req(app,'/api/tasks/'+t.id+'/action','POST',{action:'claim'},o)).data.state,'assigned');
  assert.equal((await req(app,'/api/tasks/'+t.id+'/action','POST',{action:'submit',output:{note:'TEST'}},o)).data.state,'review_required');
  assert.equal((await req(app,'/api/tasks/'+t.id+'/review','POST',{approve:true},r)).data.state,'succeeded');
  assert.ok((await req(app,'/api/audit','GET',undefined,a)).data.length>10);
  s.close();s=openStore(db);app=createApp(s);assert.equal((await req(app,'/api/questions','GET',undefined,o)).data.length,11);
  assert.equal((await req(app,'/api/audit','GET',undefined,o)).status,403);
 }finally{s.close();rmSync(dir,{recursive:true,force:true});}
});
