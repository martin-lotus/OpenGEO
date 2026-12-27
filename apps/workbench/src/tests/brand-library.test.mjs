import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import * as C from '../core.mjs';
import {seedLegacy} from '../local-start/bootstrap.mjs';
import {brandEditorialContext} from '../editorial-data.mjs';
import {changeLibrary,library,libraryStatus} from '../brand-library.mjs';
import {createApp} from '../app.mjs';

test('local reference follows only the seeded product and remains optional',t=>{
 const s=C.openStore();t.after(()=>s.close());
 seedLegacy(s,C.provisionUser(s,{username:'admin',password:'TEST-password-123'}));
 const ref=brandEditorialContext(s,'angel').internal_reference;
 if(existsSync(new URL('../../../../resources/brands/sales-angel/geo-cases.md',import.meta.url))){
  assert.match(ref.content,/成交天使 GEO 资料库/);
  assert.equal(ref.hash,C.hash(ref.content));
 }else assert.equal(ref,undefined);
 assert.equal(brandEditorialContext(s,'jelly').internal_reference,undefined);
});

test('Feishu uses revision checks, isolates credentials and preserves last good text',async t=>{
 const s=C.openStore();t.after(()=>s.close());
 const credentials={username:'admin',password:'TEST-password-123'};
 seedLegacy(s,C.provisionUser(s,credentials));
 const brand=C.row(s,'brands','angel'),original=library(s,brand);
 const app=createApp(s),origin='http://localhost';
 const login=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin},body:JSON.stringify(credentials)}));
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const call=(path,body)=>app(new Request(origin+'/api/'+path,{headers:{origin,cookie},...(body?{method:'POST',body:JSON.stringify(body)}:{})}));
 let revision_id=1,reads=0,content='Test reference';
 t.mock.method(globalThis,'fetch',async url=>{
  assert.ok(url.startsWith('https://open.feishu.cn/open-apis/'));
  if(url.endsWith('/internal'))return Response.json({code:0,tenant_access_token:'token'});
  if(url.includes('get_node'))return Response.json({code:0,data:{node:{obj_type:'docx',obj_token:'doc1'}}});
  if(url.endsWith('/doc1'))return Response.json({code:0,data:{document:{title:'Test',revision_id}}});
  assert.ok(url.endsWith('/doc1/raw_content'));reads++;
  return Response.json({code:0,data:{content}});
 });
 const path='brands/angel/library';
 const connect={action:'connect',link:'https://tenant.feishu.cn/wiki/abc',app_id:'app',secret:'private-test-secret'};
 assert.equal((await call(path,{...connect,link:'https://example.com/docx/abc'})).status,400);
 assert.equal((await call(path,connect)).status,200);
 for(const endpoint of ['brands',path,'brands/angel/editorial'])assert.doesNotMatch(await (await call(endpoint)).text(),/private-test-secret/);
 assert.equal(libraryStatus(s,brand).content,undefined);
 const snapshot=brandEditorialContext(s,'angel');
 const sync=()=>changeLibrary(s,'angel',{action:'sync'});
 await sync();assert.equal(reads,1);
 revision_id++;content='Updated';await sync();
 assert.equal(library(s,brand).content,'Updated');
 assert.equal(snapshot.internal_reference.content,'Test reference');
 revision_id++;content='';await assert.rejects(sync);
 assert.equal(library(s,brand).failed,1);
 assert.equal(library(s,brand).content,'Updated');
 await changeLibrary(s,'angel',{action:'disconnect'});
 assert.deepEqual(library(s,brand),original);
});
