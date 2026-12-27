import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,provisionUser} from '../core.mjs';
import {createApp} from '../app.mjs';
import {createMediaSync} from '../mediasync.mjs';
import {mediaBridge} from '../mediasync-bridge.mjs';
import WebSocket from 'ws';
import {once} from 'node:events';
const origin='http://127.0.0.1:8787';
function client(app){let cookie;return async(path,m='GET',body)=>{const r=await app(new Request(origin+path,{method:m,headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const d=await r.json();return {status:r.status,data:d};}}
test('draft delivery with a simulated extension, scheduling, automatic approval and account isolation',async t=>{
 const s=openStore();
 const bridge=mediaBridge(null,0);
 const service=createMediaSync(s,bridge);
 t.after(()=>{service.close();s.close();});
 bridge.configure('fixture-token');
 const port=await bridge.port();
 const mock=new WebSocket('ws://127.0.0.1:'+port,{origin:'chrome-extension://fixture'});
 let user='person',draftOnly=true;
 const sent=[];
 mock.on('message',bytes=>{
  const {id,method,params,token}=JSON.parse(bytes);
  assert.equal(token,'fixture-token');
  let result;
  if(method==='checkAuth')result={isAuthenticated:true,userId:user,username:'Account'};
  else{
   assert.equal(method,'syncArticle');
   sent.push(params);
   result={results:[{platform:params.platforms[0],success:true,draftOnly,postUrl:'https://example.invalid/draft'}]};
  }
  mock.send(JSON.stringify({id,result}));
 });
 await once(mock,'open');
 provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});const c=client(createApp(s,{mediaSync:service,environment:'TEST'}));await c('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});
 const post=async(path,b)=>{const r=await c(path,'POST',b);assert.ok(r.status<300,path+' '+JSON.stringify(r));return r.data};
 const brand=await post('/api/brands',{name:'TEST Brand',website:'https://example.invalid/'}),f=await post('/api/facts',{brand_id:brand.id,statement:'TEST fact',source_url:'https://example.invalid/fact',excerpt:'TEST evidence'});
 await post('/api/facts/'+f.id+'/review',{version:1,verification:'verified',public_allowed:true});
 const q=await post('/api/questions',{brand_id:brand.id,text:'TEST selection question',status:'active'}),batch=await post('/api/batches',{title:'TEST base',brand_id:brand.id,questions:[q.id],sources:[{platform:'TEST platform'}]});
 const task=(await c('/api/tasks')).data.find(t=>t.business_ref===batch.id);
 const answer=await post('/api/tasks/'+task.id+'/sample',{answer_text:'TEST answer',citations:[{url:'https://example.invalid/source'}]});
 await post('/api/answers/'+answer.id+'/evaluate',{classification:'none',evidence:'TEST judgment'});
 const op=await post('/api/opportunities',{answer_id:answer.id,title:'TEST gap',gap:'TEST evidence',score:5});const researchTask=await post('/api/opportunities/'+op.id+'/task',{});assert.equal((await c('/api/tasks/'+researchTask.id+'/package')).data.input.question,'TEST selection question');const research=await post('/api/research',{opportunity_id:op.id,summary:'TEST research',outline:'TEST outline',materials:[{url:'https://example.invalid/source',excerpt:'TEST quote'}]});
 const draftTask=await post('/api/research/'+research.id+'/task',{});assert.equal((await c('/api/tasks/'+draftTask.id+'/package')).data.input.research_id,research.id);const channel=await post('/api/channels',{name:'TEST site',type:'website',status:'available'});
 const account=await post('/api/accounts',{channel_id:channel.id,alias:'TEST account',status:'available'});
 const art=await post('/api/articles',{research_id:research.id,title:'TEST article',body:'TEST body',fact_refs:[{id:f.id,version:1}]});
 const postMedia=(action,b)=>post('/api/mediasync/'+action,b);
 const status=async()=> (await c('/api/mediasync')).data;
 const bind=async(platform,account_id)=>{
  const auth=await postMedia('detect',{platform});
  await postMedia('bind',{platform,account_id,brand_id:brand.id,automatic:true,...auth});
 };
 await bind('zhihu',account.id);
 const other=await post('/api/channels',{name:'Weixin',status:'available'});
 await bind('weixin',(await post('/api/accounts',{channel_id:other.id,alias:'Other',status:'available'})).id);
 assert.equal((await c('/api/mediasync/detect','POST',{platform:'hupu'})).status,400);
 const targets=(await status()).targets.map(x=>x.id);
 const sources=[{id:art.id,revision:1}];
 await post('/api/articles/'+art.id+'/submit',{});
 const review={version:1,approve:true,note:'TEST approval',channel_ids:[channel.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true};
 assert.equal((await c('/api/articles/'+art.id+'/review','POST',{...review,check_facts:false})).status,400);
 await post('/api/articles/'+art.id+'/review',review);
 assert.equal((await status()).jobs.length,1);
 const schedule={sources,targets,due_at:'2099-01-01'};
 assert.equal((await postMedia('queue',schedule)).count,1);
 assert.equal((await postMedia('queue',schedule)).count,0);
 await service.tick();
 assert.deepEqual(sent,[{platforms:['zhihu'],article:{title:'TEST article',markdown:'TEST body'}}]);
 const jobs=(await status()).jobs;
 assert.equal(jobs.find(j=>j.state==='saved').edit_url,'https://example.invalid/draft');
 const pending=jobs.find(j=>j.state==='queued');
 await postMedia('cancel',pending);
 await postMedia('retry',pending);
 user='other';
 await service.tick();
 assert.equal(sent.length,1);
 assert.equal((await status()).jobs[0].state,'failed');
 user='person';draftOnly=false;
 await postMedia('retry',pending);
 await service.tick();
 assert.equal((await status()).jobs[0].state,'unknown');
 assert.equal((await c('/api/mediasync/retry','POST',{id:pending.id})).status,409);
 await service.tick();
 assert.equal((await status()).jobs[0].state,'unknown');
 await postMedia('retry',{id:pending.id,confirmed_missing:true});
 assert.equal((await status()).jobs[0].state,'queued');
 assert.ok(s.get("SELECT 1 FROM audit WHERE action='confirmed_missing' AND entity_id=?",pending.id));
 assert.equal(s.all('SELECT * FROM publications').length,0);
 assert.equal(sent.length,2);
});

test('discovery filters direct publishers, binds with live identity, reuses resources and never retries login timeouts',async t=>{
 const s=openStore();t.after(()=>s.close());
 const {saveBrand}=await import('../core.mjs');
 const {saveChannel,saveAccount}=await import('../publishing-resources.mjs');
 const u=provisionUser(s,{username:'operator',password:'TEST-password-123',role:'operator'});
 const brand_id=saveBrand(s,u,{name:'工作台测试'}).id;
 let checks=0,timeout=false;
 const bridge={status:()=>({connected:true}),async request(method,params){
  if(method==='listPlatforms')return [
   {id:'hupu',isAuthenticated:true,username:'直发'},
   {id:'meipian',capabilities:['draft'],isAuthenticated:true,username:'直发'},
   {id:'zhihu',capabilities:['draft'],isAuthenticated:true,username:'作者'},
   {id:'weixin',isAuthenticated:true},
   {id:'xiaohongshu',error:'请手动重新检测登录状态'},
   {id:'weibo',error:'认证检查超时（20秒）'},
   {id:'csdn',isAuthenticated:false},
   {id:'sohu',isAuthenticated:true,capabilities:['article']}
  ];
  assert.equal(method,'checkAuth');checks++;
  if(timeout)return {isAuthenticated:false,error:'认证检查超时'};
  return {isAuthenticated:true,username:'作者',userId:'abc'};
 }};
 const service=createMediaSync(s,bridge);
 const post=(action,b)=>service.route(u,action,'POST',b);
 const items=await post('discover',{});
 assert.equal(items.length,17);
 assert.deepEqual(items.filter(a=>a.state==='online').map(a=>a.platform),['zhihu']);
 assert.deepEqual(['weixin','xiaohongshu','weibo','sohu'].map(p=>items.find(i=>i.platform===p).state),['unidentified','manual','timeout','unsupported']);
 const b={platform:'zhihu',username:'作者',brand_id};
 await assert.rejects(post('import',{...b,platform:'meipian'}),/草稿平台/);
 await assert.rejects(post('import',{...b,platform:'sohu'}),/不支持该平台草稿/);
 await assert.rejects(post('import',{...b,username:'其他人'}),/已变化/);
 assert.equal(s.all('SELECT * FROM channels').length,0);
 const ch=saveChannel(s,u,{name:'知乎',rules:'保留规则',status:'candidate'});
 const account=saveAccount(s,u,{alias:'作者',channel_id:ch.id,owner_note:'保留负责人'});
 const bound=await post('import',b);
 assert.equal((await post('import',b)).duplicate,true);
 assert.equal(s.get('SELECT * FROM media_targets WHERE id=?',bound.id).account_id,account.id);
 assert.equal(s.get('SELECT automatic FROM media_targets').automatic,0);
 assert.equal(s.get('SELECT rules FROM channels').rules,'保留规则');
 assert.equal(s.get('SELECT owner_note FROM accounts').owner_note,'保留负责人');
 assert.equal(s.all('SELECT * FROM accounts').length,1);
 saveChannel(s,u,{name:'微博',status:'paused'});
 await assert.rejects(post('import',{...b,platform:'weibo'}),/已暂停/);
 assert.equal(s.all('SELECT * FROM accounts').length,1);
 const before=checks;timeout=true;
 await assert.rejects(post('import',{...b,platform:'csdn'}),/超时/);
 assert.equal(checks,before+1);
 assert.equal(s.all('SELECT * FROM media_drafts').length,0);
 await assert.rejects(service.route({role:'reviewer'},'discover','POST',{}),/权限/);
});
