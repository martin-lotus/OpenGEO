import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
const origin='http://127.0.0.1:8787';
async function fixture(){
 const s=C.openStore(),u=C.provisionUser(s,{username:'TEST-slim',password:'TEST-password-123'}),app=createApp(s,{environment:'TEST'});let cookie='';
 const call=async(path,method='GET',body)=>{const r=await app(new Request(origin+path,{method,headers:{origin,cookie},...(body===undefined?{}:{body:JSON.stringify(body)})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};};
 const post=async(p,b)=>{const r=await call(p,'POST',b);assert.ok(r.status<300,p+' '+JSON.stringify(r.data));return r.data;};
 await post('/api/login',{username:'TEST-slim',password:'TEST-password-123'});
 const brand=await post('/api/brands',{name:'TEST品牌甲'}),other=await post('/api/brands',{name:'TEST品牌乙'});
 let sampleNumber=0;
 async function sample(brandId,reviewed=true){const q=await post('/api/questions',{brand_id:brandId,text:'TEST如何选择培训工具'+(++sampleNumber)+'？',status:'active'});const batch=await post('/api/batches',{brand_id:brandId,title:'TEST基线',questions:[q.id],sources:[{platform:'TEST客户端'}]});const t=s.get('SELECT id FROM tasks WHERE business_ref=?',batch.id);const a=await post('/api/tasks/'+t.id+'/sample',{answer_text:'TEST未提及目标品牌，参考公开指南。',citations:[{url:'https://example.invalid/guide',excerpt:'TEST引用片段'}]});if(reviewed)await post('/api/answers/'+a.id+'/evaluate',{classification:'none',evidence:'TEST原文未提及'});return {q,a};}
 return {s,u,app,call,post,brand:brand.id,other:other.id,sample};
}

test('monitor gap goes straight to source-less draft; start is idempotent and submission/approval gates remain',async()=>{
 const f=await fixture();try{
  const {a}=await f.sample(f.brand),o=await f.post('/api/opportunities',{answer_id:a.id,title:'TEST补齐选型指南',gap:'TEST缺少选择标准'});
  const started=await f.post('/api/opportunities/'+o.id+'/start',{});assert.equal((await f.post('/api/opportunities/'+o.id+'/start',{})).research_id,started.research_id);assert.equal(f.s.get('SELECT COUNT(*) n FROM research').n,1);
  const article=await f.post('/api/articles',{research_id:started.research_id,title:'TEST选型指南',body:'TEST草稿正文'});assert.equal((await f.post('/api/opportunities/'+o.id+'/start',{})).article_id,article.id);
  assert.equal((await f.call('/api/articles/'+article.id+'/submit','POST',{})).status,400);
  assert.equal((await f.call('/api/opportunities/'+o.id+'/status','POST',{status:'deferred',reason:'TEST已有稿件'})).status,409);
  const r=(await f.call('/api/research')).data[0],source={url:'https://example.invalid/fact',excerpt:'TEST真实来源摘录'};
  await f.post('/api/research/'+r.id,{summary:'TEST资料',outline:'TEST结构',missing:'',materials:[source],expected_revision:r.revision});
  assert.equal((await f.call('/api/research/'+r.id,'POST',{summary:'TEST冲突',materials:[],expected_revision:r.revision})).status,409);
  const unchanged=(await f.call('/api/articles')).data[0];assert.equal(unchanged.current_version,1);assert.equal(unchanged.source_refs.length,0);
  const updated=await f.post('/api/articles',{id:article.id,research_id:r.id,title:'TEST选型指南',body:'TEST有依据的正文',source_refs:[source],expected_version:1});assert.equal(updated.version,2);
  await f.post('/api/articles/'+article.id+'/submit',{});const channel=await f.post('/api/channels',{name:'TEST官网'});
  await f.post('/api/articles/'+article.id+'/review',{version:2,approve:true,note:'TEST人工审核',channel_ids:[channel.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true});
  const fresh=(await f.call('/api/research')).data[0];await f.post('/api/research/'+r.id,{summary:'TEST后续研究',materials:[],expected_revision:fresh.revision});
  assert.equal((await f.call('/api/articles')).data[0].status,'approved');assert.equal(f.s.get('SELECT COUNT(*) n FROM approvals').n,1);
  C.provisionUser(f.s,{username:'TEST-reviewer',password:'TEST-password-123',role:'reviewer'},f.u);await f.post('/api/login',{username:'TEST-reviewer',password:'TEST-password-123'});
  assert.equal((await f.call('/api/research/'+r.id,'POST',{materials:[],expected_revision:fresh.revision})).status,403);
 }finally{f.s.close();}
});

test('defer/restore keeps reasons and audit; pending answers and reviewer writes cannot enter new creation path',async()=>{
 const f=await fixture();try{
  const {a}=await f.sample(f.brand),o=await f.post('/api/opportunities',{answer_id:a.id,title:'TEST待写',gap:'TEST缺口'});
  assert.equal((await f.call('/api/opportunities/'+o.id+'/status','POST',{status:'deferred'})).status,400);
  await f.post('/api/opportunities/'+o.id+'/status',{status:'deferred',reason:'TEST等待资料'});assert.equal((await f.call('/api/opportunities')).data[0].decision_reason,'TEST等待资料');
  assert.equal((await f.call('/api/opportunities/'+o.id+'/start','POST',{})).status,409);assert.equal(f.s.get('SELECT COUNT(*) n FROM research').n,0);
  await f.post('/api/opportunities/'+o.id+'/status',{status:'candidate',reason:'TEST资料已齐'});assert.equal(f.s.get("SELECT COUNT(*) n FROM audit WHERE action='state' AND entity='opportunity'").n,2);
  const pending=await f.sample(f.brand,false);assert.equal((await f.call('/api/opportunities','POST',{answer_id:pending.a.id,title:'TEST待核验',gap:'TEST'})).status,400);
  C.provisionUser(f.s,{username:'TEST-reviewer',password:'TEST-password-123',role:'reviewer'},f.u);await f.post('/api/login',{username:'TEST-reviewer',password:'TEST-password-123'});
  assert.equal((await f.call('/api/opportunities/'+o.id+'/start','POST',{})).status,403);assert.equal((await f.call('/api/opportunities/'+o.id+'/status','POST',{status:'deferred',reason:'TEST'})).status,403);
 }finally{f.s.close();}
});

test('scoped source analysis and evidence replace retired global rankings without bloating reports',async()=>{
 const f=await fixture();try{
  for(const path of ['/api/sources','/api/sources/answers?domain=example.invalid'])assert.equal((await f.call(path)).status,404);
  assert.equal('sources' in (await f.call('/api/report')).data,false);
  const {a}=await f.sample(f.brand);
  await f.sample(f.brand,false);
  const endpoint='/api/answers/source-analysis?brand_id='+f.brand;
  const summary=(await f.call(endpoint)).data;
  assert.equal(summary.verified,1);
  assert.equal(summary.items[0].key,'example.invalid');
  const detail=(await f.call(endpoint+'&target=example.invalid')).data;
  assert.deepEqual(detail.items.map(x=>x.id),[a.id]);
  assert.equal(detail.items[0].citations[0].url,'https://example.invalid/guide');
  assert.equal('answer_text' in detail.items[0],false);
  assert.equal((await f.call(endpoint+'&page=bad')).status,400);
 }finally{f.s.close();}
});

test('eight work areas, settings, legacy links and supporting subpanels render with actual API data',async()=>{
 const f=await fixture();try{
  const {a}=await f.sample(f.brand);await f.post('/api/opportunities',{answer_id:a.id,title:'TEST选题',gap:'TEST缺口'});
  const fetch=async(path,opts={})=>{if(path==='/api/me')return Response.json({user:f.u,environment:'TEST'});const r=await f.call(path,opts.method||'GET',opts.body?JSON.parse(opts.body):undefined);return Response.json(r.data,{status:r.status});};
  const nodes=new Map(),element=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){}});return nodes.get(key);};
  const script=await (await f.app(new Request(origin+'/app.js'))).text();const context=vm.createContext({fetch,document:{querySelector:element,addEventListener(){}},location:{hash:''},URL,URLSearchParams,Blob,setTimeout,clearTimeout,console});
  vm.runInContext(script,context);await new Promise(resolve=>setImmediate(resolve));
  await vm.runInContext("user={role:'admin'};navigate('overview')",context);assert.equal((element('#nav').innerHTML.match(/data-page=/g)||[]).length,8);assert.match(element('#nav').innerHTML,/官网诊断/);assert.doesNotMatch(element('#nav').innerHTML,/信源与机会|品牌知识库|追踪与周报|设置与审计/);
  for(const [path,expected] of Object.entries({knowledge:['brand',''],sources:['monitor','answers'],'monitor/sources':['monitor','answers'],channels:['settings','resources'],tracking:['publishing','publications']})){await vm.runInContext(`navigate(${JSON.stringify(path)})`,context);assert.deepEqual(Array.from(vm.runInContext('[route,section]',context)),expected);assert.doesNotMatch(element('#root').innerHTML,/class="panel error"/);}
  for(const path of ['website','content/topics','monitor/results','publishing/inquiries','settings/system']){await vm.runInContext(`navigate(${JSON.stringify(path)})`,context);assert.doesNotMatch(element('#root').innerHTML,/class="panel error"/);}
  await vm.runInContext("navigate('content/topics')",context);assert.match(element('#root').innerHTML,/TEST选题/);assert.doesNotMatch(element('#root').innerHTML,/评分|\/10/);
 }finally{f.s.close();}
});
