import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {appScript} from '../assets.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,symlinkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as C from '../core.mjs';
import {prepareCreation} from '../creation.mjs';
import {contentRoutes} from '../content.mjs';
import {createWorkBuddy} from '../workbuddy.mjs';
import {createApp} from '../app.mjs';
import {createBatch,submitSample,evaluate} from '../monitor.mjs';

const origin='http://127.0.0.1:8787';
function fixture(){
 const root=mkdtempSync(join(tmpdir(),'geo-publishing-')),dbPath=join(root,'test.sqlite'),directory=join(root,'queue'),s=C.openStore(dbPath),u=C.provisionUser(s,{username:'TEST-publishing',password:'TEST-password-123'}),brand=C.saveBrand(s,u,{name:'TEST品牌'}).id;
 const other=C.saveBrand(s,u,{name:'TEST品牌乙'}).id;
 const bridge=createWorkBuddy(s,{dbPath,directory,clock:()=>Date.parse('2026-12-07T02:00:00Z')});
 const app=createApp(s,{workbuddy:bridge});let cookie='';
 const call=async(path,method='GET',body)=>{const response=await app(new Request(origin+path,{method,headers:{origin,cookie},...(body===undefined?{}:{body:JSON.stringify(body)})}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return response;};
 const save=(path,body)=>contentRoutes(s,u,path,'POST',body);
 const channel=name=>{const c=save('/api/channels',{name,status:'available',editor_url:'https://example.invalid/editor'});return {channel:c.id,account:save('/api/accounts',{channel_id:c.id,alias:name+'账号',status:'available'}).id};};
 function article(channels,title,prose='TEST正文'){const q=C.saveQuestion(s,u,{brand_id:brand,text:title,status:'active'}),source={url:'https://example.invalid/source',excerpt:'TEST真实资料'};const brief=prepareCreation(s,u,{question_id:q.id,question_version:1,genre:'comparison',idem_key:C.id(),materials:[source]});const a=save('/api/articles',{research_id:brief.research_id,title,body:'# '+title+'\n\n'+prose,source_refs:[source]});save('/api/articles/'+a.id+'/submit',{});save('/api/articles/'+a.id+'/review',{version:1,approve:true,channel_ids:channels,note:'TEST批准',check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true});return a;}
 return {s,u,brand,other,bridge,root,directory,call,channel,article,save,close:()=>{s.close();rmSync(root,{recursive:true,force:true});}};
}
const login=f=>f.call('/api/login','POST',{username:'TEST-publishing',password:'TEST-password-123'});

test('multi-channel publishing pins approved versions, rolls back invalid batches and remains idempotent',async()=>{
 const f=fixture();try{
  await login(f);const a=f.channel('官网'),b=f.channel('知乎'),one=f.article([a.channel,b.channel],'TEST如何选型'),two=f.article([a.channel],'TEST怎样比较');
  const request={articles:[{id:one.id,version:1},{id:two.id,version:1}],account_ids:[a.account,b.account],authorized:true};
  assert.equal((await f.call('/api/publications/batch','POST',request)).status,403);
  assert.equal(f.s.get('SELECT count(*) n FROM publications').n,0);
  const stale={...request,articles:[{id:one.id,version:2}]};assert.equal((await f.call('/api/publications/batch','POST',stale)).status,409);
  const valid={...request,articles:[{id:one.id,version:1}]};const response=await f.call('/api/publications/batch','POST',valid);assert.equal(response.status,200);const {items}=await response.json();assert.equal(items.length,2);
  const again=await (await f.call('/api/publications/batch','POST',valid)).json();assert.ok(again.items.every(x=>x.duplicate));
  const rows=await (await f.call('/api/publications')).json();assert.equal(rows.length,2);assert.ok(rows.every(p=>p.brand_id===f.brand&&p.task_state==='queued'&&p.version===1));
  const articles=await (await f.call('/api/articles')).json();assert.deepEqual(new Set(articles.find(x=>x.id===one.id).approved_channel_ids),new Set([a.channel,b.channel]));
  const receipt=await f.call('/api/publications/'+items[0].id+'/receipt','POST',{state:'submitted',public_url:'https://example.invalid/article?utm_source=test',receipt:'已确认公开'});assert.equal(receipt.status,200);
  assert.equal((await f.call('/api/publications/'+items[0].id+'/verify','POST',{public_accessible:true,note:'TEST人工核验'})).status,200);
  const records=await (await f.call('/api/publications')).json();assert.equal(records.find(r=>r.id===items[0].id).canonical_url,'https://example.invalid/article');
 }finally{f.close();}
});

test('local drafts expose only pinned job artifacts in the brand scope and actual receipts feed citation tracking',async()=>{
 const f=fixture();try{
  const q=C.saveQuestion(f.s,f.u,{brand_id:f.brand,text:'TEST如何使用？',status:'active'});
  f.bridge.tick();const job=f.bridge.status().jobs[0];f.bridge.claim(job.id);
  const output=join(f.directory,'assets',job.id,'output');mkdirSync(output,{recursive:true});writeFileSync(join(output,'article.md'),'# TEST本地稿件\n\n真实正文');writeFileSync(join(output,'tags.txt'),'GEO\n内容运营\n品牌');
  const secret=join(f.root,'outside.png');writeFileSync(secret,'not a cover');symlinkSync(secret,join(output,'cover-3x4.png'));
  await login(f);
  const drafts=await (await f.call('/api/publishing/local-drafts?brand_id='+f.brand)).json();assert.equal(drafts.length,1);assert.equal(drafts[0].title,'TEST本地稿件');assert.deepEqual(drafts[0].covers,[]);assert.equal(drafts[0].body,undefined);
  assert.deepEqual(await (await f.call('/api/publishing/local-drafts?brand_id='+f.other)).json(),[]);
  const detail=await (await f.call('/api/publishing/local-drafts/'+job.id)).json();assert.match(detail.body,/真实正文/);assert.match(detail.tags,/内容运营/);assert.equal((await f.call('/api/publishing/local-drafts/'+job.id+'/cover-3x4')).status,404);
  f.bridge.complete(job.id,{status:'succeeded',output:{published_urls:[{public_url:'https://zhihu.com/p/example?utm_source=geo',title:detail.title,channel:'知乎'}]}});assert.equal(f.bridge.collect().imported,1);
  const registered=await (await f.call('/api/published-urls')).json();assert.equal(registered[0].task_id,job.task_id);assert.equal(registered[0].question_id,q.id);
  const batch=createBatch(f.s,f.u,{brand_id:f.brand,title:'TEST采样',questions:[q.id],sources:[{platform:'TEST'}]}),task=f.s.get('SELECT id FROM tasks WHERE business_ref=?',batch.id),answer=submitSample(f.s,f.u,task.id,{answer_text:'TEST品牌',citations:[{url:'https://zhihu.com/p/example'}]});
  assert.equal((await (await f.call('/api/publishing/insights')).json()).sample_count,0);
  evaluate(f.s,f.u,answer.id,{classification:'positive',evidence:'TEST品牌'});
  const insight=await (await f.call('/api/publishing/insights?brand_id='+f.brand)).json();assert.equal(insight.domains['zhihu.com'],1);assert.equal(insight.urls['https://zhihu.com/p/example'],1);
  assert.equal((await (await f.call('/api/publishing/insights?brand_id='+f.other)).json()).sample_count,0);
 }finally{f.close();}
});

test('returned writing tasks expose their tags and covers on the matching stored article only',async()=>{
 const f=fixture();try{
  const question=C.saveQuestion(f.s,f.u,{brand_id:f.brand,text:'TEST选型问题',status:'active'});
  const brief=prepareCreation(f.s,f.u,{question_id:question.id,genre:'comparison',idem_key:C.id()});
  const job=f.bridge.dispatch(f.u,brief.task_id,{authorized:true});f.bridge.claim(job.id);
  const title='TEST文章',body='TEST正文',output=join(f.directory,'assets',job.id,'output');
  mkdirSync(output,{recursive:true});
  writeFileSync(join(output,'article.md'),'# '+title+'\n\n'+body);
  writeFileSync(join(output,'tags.txt'),'GEO\n内容创作\n品牌');
  writeFileSync(join(output,'cover-3x4.png'),Buffer.from([137,80,78,71,13,10,26,10]));
  writeFileSync(join(output,'cover-4x3.jpg'),Buffer.from([255,216,255,217]));
  f.bridge.complete(job.id,{status:'succeeded',output:{title,body,fact_ids:[],source_ids:[]}});
  assert.equal(f.bridge.collect().imported,1);
  const article=f.s.get('SELECT * FROM articles WHERE research_id=?',brief.research_id);
  const path='/api/publishing/article-assets/'+article.id;
  assert.equal((await f.call(path)).status,401);await login(f);
  const assets=await (await f.call(path)).json();
  assert.deepEqual(assets,{tags:'GEO\n内容创作\n品牌',covers:['cover-3x4','cover-4x3']});
  assert.equal((await f.call(path+'/cover-3x4')).headers.get('Content-Type'),'image/png');
  assert.equal((await f.call(path+'/cover-4x3')).headers.get('Content-Type'),'image/jpeg');
  assert.deepEqual(await (await f.call('/api/publishing/local-drafts')).json(),[]);
  f.save('/api/articles',{id:article.id,research_id:brief.research_id,title,body:'已改版正文'});
  assert.deepEqual(await (await f.call(path)).json(),{tags:'',covers:[]});
  assert.equal((await f.call(path+'/cover-3x4')).status,404);
 }finally{f.close();}
});


test('all readable drafts remain selectable without configured accounts, and preset rows have edit actions',async()=>{
 const nodes=new Map(),element=key=>{if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',classList:{add(){},remove(){}},addEventListener(){}});return nodes.get(key);};
 const context=vm.createContext({document:{querySelector:element,addEventListener(){}},fetch:async()=>({ok:false,json:async()=>({})}),location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams,Blob});
 vm.runInContext(appScript,context);
 vm.runInContext(`user={role:'admin'};route='publishing';section='queue';data={brands:[{id:'b',name:'TEST品牌'}],articles:[{id:'draft',brand_id:'b',title:'草稿',status:'draft',current_version:1},{id:'review',brand_id:'b',title:'审核中',status:'review',current_version:1},{id:'approved',brand_id:'b',title:'已审核未配置账号',status:'approved',current_version:1}],localDrafts:[{id:'local',brand_id:'b',title:'本地稿件',task_id:'task',targets:[]}],publications:[],publishedUrls:[],channels:[],accounts:[]}`,context);
 const queue=vm.runInContext('publishingPage()',context);assert.equal((queue.match(/data-publishing-select=/g)||[]).length,4);
 assert.equal((queue.match(/data-act="media-discover"/g)||[]).length,1);
 assert.match(queue,/data-act="publishing-open-article" data-id="draft"[\s\S]*?class="row-more"[\s\S]*?data-act="media-send" data-id="draft"/);
 vm.runInContext("handlers['publishing-select-all']()",context);assert.equal(vm.runInContext('selectedPublishingArticles.size',context),4);
 assert.equal(element('[data-act="publishing-batch"]').disabled,false);
 vm.runInContext('publishingManualBatch=ids=>ids',context);assert.equal((await vm.runInContext("handlers['publishing-batch']()",context)).length,4);
 vm.runInContext("section='channels'",context);const channels=vm.runInContext('publishingPage()',context);
 assert.equal((channels.match(/data-act="publishing-channel-edit"/g)||[]).length,20);assert.doesNotMatch(channels,/添加渠道/);
 assert.match(channels,/抖音-文章[\s\S]*百家号/);
 const secondPage=vm.runInContext('publishingState.channels.page=2;publishingPage()',context);
 assert.equal((secondPage.match(/data-act="publishing-channel-edit"/g)||[]).length,15);
 const channelActions=vm.runInContext('headingActions()',context);
 assert.match(channelActions,/data-act="media-discover"/);
 assert.match(channelActions,/添加渠道/);
 assert.doesNotMatch(vm.runInContext("user={role:'reviewer'};headingActions()",context),/media-discover|channel-edit/);
 assert.doesNotMatch(vm.runInContext("section='queue';publishingPage()",context),/publishing-check-col|media-discover/);
 vm.runInContext("user={role:'admin'};section='channels'",context);
 const settings=vm.runInContext("route='settings';section='resources';data.devices=[];settingsPage()",context);
 const expected=['知乎','百家号','今日头条','网易号','抖音-文章','搜狐号','58同城','豆丁网','微信公众号','小红书','微博','企鹅号','什么值得买','大鱼号','大风号','新浪财经头条','CSDN','稀土掘金','B站专栏','雪球','东方财富号','百度文库','虎嗅'];
 for(const name of expected){assert.ok((channels+secondPage).includes(name),name);assert.ok(settings.includes(name),name);}
 assert.equal((settings.match(/data-act="publishing-channel-edit"/g)||[]).length,35);
 assert.match(settings,/待配置/);
 const form=vm.runInContext("let capturedForm;saveForm=(title,fields,path,extra)=>{capturedForm={fields,path,extra}};handlers['publishing-channel-edit']('wechat');capturedForm",context);
 assert.equal(form.path,'/channels');assert.equal(form.extra.id,'preset:wechat');
 const values=Object.fromEntries(form.fields.map(([key,,type,value])=>[key,value]));
 assert.equal(values.name,'微信公众号');assert.equal(values.editor_url,'https://mp.weixin.qq.com/');assert.equal(values.type,'social');
 const f=fixture();try{
  const saved=f.save('/api/channels',{...form.extra,...values});
  const account=f.save('/api/accounts',{channel_id:saved.id,alias:'TEST公众号',status:'available'});
  f.save('/api/channels',{name:'知乎专栏',type:'community',editor_url:'https://zhuanlan.zhihu.com/write',status:'paused'});
  context.savedChannels=f.s.all('SELECT * FROM channels');context.savedAccounts=f.s.all('SELECT * FROM accounts');
  const updated=vm.runInContext('data.channels=savedChannels;data.accounts=savedAccounts;settingsPage()',context);
  assert.equal((updated.match(/data-act="publishing-channel-edit"/g)||[]).length,33);
  assert.match(updated,/data-act="channel-edit" data-id="preset:wechat"/);
  assert.match(updated,/TEST公众号/);assert.ok(account.id);
  const rows=JSON.parse(vm.runInContext('JSON.stringify(publishingChannelRows())',context));
  assert.equal(rows.length,35);
  assert.equal(rows[0].id,'douyin');
  assert.equal(rows.find(r=>r.id==='preset:wechat').accounts,1);
  assert.equal(rows.filter(r=>r.preset?.id==='zhihu').length,1);
  assert.equal(rows.find(r=>r.preset?.id==='zhihu').state,'paused');
  const reader=vm.runInContext("user={role:'reviewer'};settingsPage()",context);
  assert.doesNotMatch(reader,/data-act="(?:publishing-channel-edit|channel-edit)"/);
  for(const name of ['微信公众号','小红书','微博'])assert.ok(reader.includes(name));
 }finally{f.close();}
});

test('Chinese channels pin Douyin, rank the rest by evidence, and identify existing configured platforms',()=>{
 const context=vm.createContext({document:{querySelector(){return {addEventListener(){},classList:{add(){},remove(){}}};},addEventListener(){}},localStorage:{getItem:()=> 'zh-CN'},location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams});
 vm.runInContext(appScript,context);
 vm.runInContext("user={role:'admin'};route='publishing';section='channels';data=emptyDataSnapshot()",context);
 const rows=()=>JSON.parse(vm.runInContext('JSON.stringify(publishingChannelRows())',context));
 const initial=rows(),names=initial.map(r=>r.title);
 assert.equal(initial.length,35);
 assert.deepEqual(names.slice(0,6),['抖音-文章','百家号','微信公众号','搜狐号','知乎','今日头条']);
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(publishingChannelCatalog().map(c=>c.title))',context)),names);
 assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(commandFeatures().filter(f=>f.target.startsWith('channel:')).map(f=>f.title))",context)),names);
 vm.runInContext("data.channels=[{id:'custom-douyin',name:'抖音',status:'available'},{id:'custom-tech',name:'自有官网',editor_url:'https://example.invalid/editor',status:'available'},{id:'custom-qq',name:'腾讯新闻',status:'available'}];data.publishingInsights={sample_count:10,domains:{'xueqiu.com':20,'news.qq.com':8,'new.qq.com':5,'iesdouyin.com':2,'douyin.com':1,'weibo.cn':4,'qq.com':100,'notdouyin.com':100}}",context);
 const ranked=rows();
 assert.equal(ranked.length,36);
 assert.deepEqual(ranked.slice(0,4).map(r=>[r.title,r.citations]),[['抖音',3],['雪球',20],['腾讯新闻',13],['微博',4]]);
 assert.equal(ranked[0].id,'custom-douyin');assert.equal(ranked.filter(r=>r.preset?.id==='douyin').length,1);
 assert.equal(ranked.filter(r=>r.preset?.id==='qiehao').length,1);
 assert.equal(ranked.at(-1).title,'自有官网');
 const filtered=JSON.parse(vm.runInContext("publishingState.channels.search='雪球';JSON.stringify(publishingFiltered(publishingChannelRows(),'channels'))",context));
 assert.deepEqual(filtered.map(r=>r.title),['雪球']);
 const aliased=JSON.parse(vm.runInContext("publishingState.channels.search='iesdouyin.com';JSON.stringify(publishingFiltered(publishingChannelRows(),'channels'))",context));
 assert.deepEqual(aliased.map(r=>r.title),['抖音']);
 const form=vm.runInContext("let capturedForm;saveForm=(title,fields,path,extra)=>{capturedForm={fields,path,extra}};handlers['publishing-channel-edit']('xueqiu');capturedForm",context);
 assert.equal(form.path,'/channels');assert.equal(form.extra.id,'preset:xueqiu');
 const values=Object.fromEntries(form.fields.map(([key,,,value])=>[key,value]));
 assert.equal(values.name,'雪球');assert.equal(values.editor_url,'https://mp.xueqiu.com/write/');
});

test('international channel presets appear across publishing, settings and search, and real citations override default order',()=>{
 const context=vm.createContext({document:{querySelector(){return {addEventListener(){},classList:{add(){},remove(){}}};},addEventListener(){}},localStorage:{getItem:()=> 'en'},location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams});
 vm.runInContext(appScript,context);
 vm.runInContext("user={role:'admin'};route='publishing';section='channels';data=emptyDataSnapshot()",context);
 const rows=()=>JSON.parse(vm.runInContext('JSON.stringify(publishingChannelRows())',context));
 const initial=rows();
 assert.equal(initial.length,14);
 assert.deepEqual(initial.slice(0,4).map(r=>r.title),['Reddit','LinkedIn','Quora','Medium']);
 assert.ok(initial.every(r=>r.citations===null&&r.state==='candidate'));
 const html=vm.runInContext('publishingPage()',context),settings=vm.runInContext('resourceSettings()',context);
 assert.equal((html.match(/data-act="publishing-channel-edit"/g)||[]).length,14);
 assert.equal((settings.match(/data-act="publishing-channel-edit"/g)||[]).length,14);
 assert.doesNotMatch(html,/知乎|百家号/);
 const features=JSON.parse(vm.runInContext("JSON.stringify(commandFeatures().filter(f=>f.target.startsWith('channel:')))",context));
 assert.deepEqual(features.map(f=>f.title),initial.map(r=>r.title));
 vm.runInContext("data.publishingInsights={sample_count:5,domains:{'medium.com':3,'example.medium.com':2,'twitter.com':2,'x.com':1,'blog.blogspot.com':1,'notreddit.com':8}}",context);
 const ranked=rows();
 assert.deepEqual(ranked.slice(0,5).map(r=>[r.title,r.citations]),[['Medium',5],['X Articles',3],['Blogger',1],['Reddit',0],['LinkedIn',0]]);
 const form=vm.runInContext("let capturedForm;saveForm=(title,fields,path,extra)=>{capturedForm={fields,path,extra}};handlers['publishing-channel-edit']('linkedin');capturedForm",context);
 assert.equal(form.path,'/channels');assert.equal(form.extra.id,'preset:linkedin');
 const values=Object.fromEntries(form.fields.map(([key,,,value])=>[key,value]));
 assert.equal(values.name,'LinkedIn');assert.equal(values.editor_url,'https://www.linkedin.com/article/new/');
 vm.runInContext("data.channels=[{id:'custom-linkedin',name:'Our LinkedIn page',type:'social',editor_url:'https://www.linkedin.com/feed/',status:'available'}];data.accounts=[{channel_id:'custom-linkedin',status:'available'}]",context);
 const configured=rows();assert.equal(configured.length,14);assert.equal(configured[0].title,'Our LinkedIn page');
 assert.equal(configured[0].preset.id,'linkedin');assert.equal(configured[0].available,1);
 assert.equal(configured.filter(r=>r.preset?.id==='linkedin').length,1);
 assert.doesNotMatch(vm.runInContext("user={role:'reviewer'};publishingPage()",context),/data-act="(?:publishing-channel-edit|channel-edit)"/);
});

test('MediaSync delivers only the selected brand and local revision with its cover and inline image',async()=>{
 const {createMediaSync}=await import('../mediasync.mjs');
 const f=fixture();
 try{
  C.saveQuestion(f.s,f.u,{brand_id:f.brand,text:'TEST分发',status:'active'});
  f.bridge.tick();
  const job=f.bridge.status().jobs[0];
  f.bridge.claim(job.id);
  const output=join(f.directory,'assets',job.id,'output');
  mkdirSync(output,{recursive:true});
  const body='# 标题\n\n正文 ![图](./pic.png)';
  const png=Buffer.from([137,80,78,71,13,10,26,10]);
  writeFileSync(join(output,'article.md'),body);
  for(const file of ['pic.png','cover-4x3.png'])writeFileSync(join(output,file),png);
  const sent=[];
  const media=createMediaSync(f.s,{status:()=>({connected:true}),request:async(method,params)=>{
   if(method==='checkAuth')return {isAuthenticated:true,username:'测试'};
   sent.push(params.article);
   return [{platform:'zhihu',draftOnly:true,success:true}];
  }},f.bridge);
  const post=(action,b)=>media.route(f.u,action,'POST',b);
  const {account}=f.channel('知乎');
  for(const brand_id of [f.brand,f.other])await post('bind',{brand_id,account_id:account,platform:'zhihu',identity:'name:测试'});
  const sources=[{id:job.id,revision:C.hash(body)}];
  const targets=f.s.all('SELECT * FROM media_targets');
  await assert.rejects(post('queue',{sources,targets:targets.map(t=>t.id)}),/品牌/);
  assert.equal(f.s.all('SELECT * FROM media_drafts').length,0);
  const request={sources,targets:[targets.find(t=>t.brand_id===f.brand).id]};
  await post('queue',request);
  await media.tick();
  const image='data:image/png;base64,'+png.toString('base64');
  assert.deepEqual(sent,[{title:'标题',markdown:'正文 ![图]('+image+')',cover:image}]);
  writeFileSync(join(output,'article.md'),body+'更新');
  await assert.rejects(post('queue',request),/稿件已变化/);
 }finally{f.close();}
});

test('duplicate preflight compares changed titles within a brand and channel without scheduling anything',async()=>{
 const f=fixture();try{
  await login(f);
  const a=f.channel('知乎'),b=f.channel('公众号');
  const first=f.article([a.channel],'TEST 选型要点'),second=f.article([a.channel],'TEST 全新标题');
  const check=(sources,channel=a.channel,name='知乎')=>f.call('/api/publishing/duplicates','POST',{sources:sources.map(s=>({id:s.id,revision:s.version??1})),channels:[{id:channel,name}]});
  const batch=await (await check([first,second])).json();
  assert.equal(batch.matches[0].state,'batch');
  assert.equal(batch.matches[0].score,100);
  const prose='先向客户核对预算、团队人数和实施范围，再整理真实的采购问题，确认所需的功能和使用条件，最后选择两款工具进行小范围试用。';
  const similar=f.article([a.channel],'TEST 试用步骤',prose);
  const revised=f.article([a.channel],'TEST 采购方法',prose.replace('两款','三款'));
  const near=await (await check([similar,revised,second])).json();
  assert.equal(near.matches.length,1);
  assert.ok(near.matches[0].score>=85&&near.matches[0].score<100);
  assert.equal(f.s.get('SELECT count(*) n FROM publications').n,0);
  f.save('/api/publications',{article_id:first.id,version:1,channel_id:a.channel,account_id:a.account,authorized:true});
  const result=await (await check([second])).json();
  assert.equal(result.matches[0].title,'TEST 选型要点');
  assert.equal(result.matches[0].account,'知乎账号');
  assert.equal((await (await check([second],b.channel,'公众号')).json()).matches.length,0);
  assert.equal((await check([{id:second.id,version:9}])).status,409);
  f.save('/api/published-urls',{brand_id:f.other,channel:'知乎',title:'TEST 全新标题',public_url:'https://example.invalid/other'});
  assert.equal((await (await check([second])).json()).matches.length,1);
  f.save('/api/published-urls',{brand_id:f.brand,channel:'知乎',title:'TEST 全新标题',public_url:'https://example.invalid/posted'});
  const manual=await (await check([second])).json();
  assert.ok(manual.matches.some(m=>m.score===null&&m.url.endsWith('/posted')));
 }finally{f.close();}
});

test('six additional adapters deliver only missing draft targets, no retry after timeout',async()=>{
 const f=fixture();
 try{
  const {createMediaSync}=await import('../mediasync.mjs');
  const platforms=['aliyun-developer','baidu-developer','tencentcloud','infoq','oschina','segmentfault'];
  const sent=[];let timeout=false,checks=0;
  const media=createMediaSync(f.s,{status:()=>({connected:true}),request:async(method,params)=>{
   if(method==='checkAuth'){
    checks++;
    if(timeout)throw Error('登录检测超时');
    return {isAuthenticated:true,userId:'123',username:'Test'};
   }
   assert.equal(method,'syncArticle');
   assert.deepEqual(Object.keys(params).sort(),['article','platforms']);
   const [platform]=params.platforms;sent.push(platform);
   return {results:[{platform,draftOnly:true,success:true,postUrl:'https://example.invalid/edit'}]};
  }},f.bridge);
  const post=(action,b)=>media.route(f.u,action,'POST',b);
  const bind=(platform,brand_id=f.brand)=>post('import',{platform,brand_id,username:'Test'});
  const targets=[];
  for(const p of platforms)targets.push((await bind(p)).id);
  assert.equal(f.s.all("SELECT * FROM accounts WHERE status='available'").length,6);
  const first=f.s.get('SELECT * FROM media_targets WHERE id=?',targets[0]);
  const a=f.article([first.channel_id],'测试分发到技术社区');
  await post('queue',{targets:[first.id],sources:[{id:a.id,revision:1}]});
  await media.tick();
  const job_id=f.s.get('SELECT id FROM media_drafts').id;
  const other=await bind('infoq',f.other);
  await assert.rejects(post('append',{job_id,targets:[targets[1],other.id]}),/品牌/);
  assert.equal(f.s.all('SELECT * FROM media_drafts').length,1);
  assert.equal((await post('append',{job_id,targets})).count,5);
  assert.equal((await post('append',{job_id,targets})).count,0);
  await media.tick();
  assert.deepEqual(sent,platforms);
  assert.equal(f.s.all("SELECT * FROM media_drafts WHERE state='saved'").length,6);
  const single=await bind('zhihu');
  await post('append',{job_id,targets:[single.id]});
  timeout=true;const initial=checks;
  await media.tick();await media.tick();
  assert.equal(checks,initial+1);
  assert.equal(sent.length,6);
  assert.equal(f.s.get('SELECT state FROM media_drafts WHERE target_id=?',single.id).state,'failed');
  assert.equal(f.s.all('SELECT * FROM publications').length,0);
 }finally{f.close();}
});

test('licensed brand images, versioned recommendations, automatic placement and publication files',async()=>{
 const f=fixture();
 try{
  await login(f);
  const {uploadImage}=await import('../image-library.mjs');
  const {mediaSource}=await import('../publishing.mjs');
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  function upload(brand,authorized=true,file=bytes){
   const form=new FormData();
   for(const [key,value] of Object.entries({brand_id:brand,name:'界面',tags:'选型,协作',source:'自有',alt:'协作示意图',authorized}))form.set(key,value);
   form.set('file',new Blob([file],{type:'image/png'}),'example.png');
   return uploadImage(f.s,f.u,new Request(origin,{method:'POST',body:form}));
  }
  await assert.rejects(upload(f.brand,false),{status:400});
  await assert.rejects(upload(f.brand,true,Buffer.from('bad')),{status:400});
  const image=await upload(f.brand),other=await upload(f.other);
  await assert.rejects(upload(f.brand),{status:409});
  const c=f.channel('官网'),a=f.article([c.channel],'选型指南','概述\n\n## 协作\n\n协作流程与选型建议。');
  const path='/api/articles/'+a.id+'/illustrations';
  const proposal=await (await f.call(path)).json();
  assert.deepEqual(proposal.library.map(x=>x.id),[image.id]);
  assert.equal(proposal.slots[1].id,image.id);
  assert.equal(proposal.slots[0].id,undefined);
  const choose=id=>f.call(path,'POST',{expected_version:1,selections:[{id,index:proposal.slots[1].index}]});
  assert.equal((await choose(other.id)).status,409);
  assert.equal((await choose(image.id)).status,200);
  assert.equal((await choose(image.id)).status,409);
  const versions=f.s.all('SELECT status,body,source_refs FROM article_versions WHERE article_id=? ORDER BY version',a.id);
  assert.deepEqual(versions.map(v=>v.status),['approved','draft']);
  assert.equal(versions[1].source_refs,versions[0].source_refs);
  assert.equal(versions[1].body,versions[0].body+'\n\n![协作示意图](/api/images/'+image.id+')');
  assert.equal((await f.call('/api/images/preferences','POST',{brand_id:f.brand,auto_insert:true,max_count:1})).status,200);
  const auto=f.article([c.channel],'自动选型','第一段协作流程。\n\n第二段协作流程。');
  const md=mediaSource(f.s,null,auto.id,'zhihu').article.markdown;
  assert.equal(md.split('data:image/png;base64,').length,2);
  assert.ok(md.includes(bytes.toString('base64')));
  const p=f.save('/api/publications',{article_id:auto.id,version:1,channel_id:c.channel,account_id:c.account,authorized:true});
  const job=f.bridge.dispatch(f.u,p.task_id,{authorized:true});
  const envelope=C.dec(f.s.get('SELECT envelope_json FROM workbuddy_jobs WHERE id=?',job.id).envelope_json);
  assert.equal(envelope.local_files.images[0].hash,C.hash(bytes));
  assert.equal((await f.call('/api/images/'+image.id,'POST',{active:false})).status,200);
  assert.throws(()=>mediaSource(f.s,null,auto.id,'zhihu'),{status:409});
  assert.throws(()=>f.bridge.claim(job.id),{status:409});
  assert.equal((await (await f.call(path)).json()).library.length,0);
  assert.equal((await f.call('/api/images/'+image.id,'POST',{active:true})).status,400);
  assert.equal((await f.call('/api/images/'+image.id,'POST',{active:true,authorized:true})).status,200);
  assert.equal(f.bridge.claim(job.id).claimed,true);
 }finally{f.close();}
});
