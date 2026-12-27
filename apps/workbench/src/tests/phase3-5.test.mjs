import {test} from 'node:test';import assert from 'node:assert/strict';import {openStore,provisionUser} from '../core.mjs';import {createApp} from '../app.mjs';
const origin='http://127.0.0.1:8787';
function client(app){let cookie;return async(path,m='GET',body)=>{const r=await app(new Request(origin+path,{method:m,headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}));if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const d=await r.json();return {status:r.status,data:d};}}
test('phase 3–5 manual loop: research evidence, draft revision, approval, authorized package, receipt, checks and retest',async()=>{
 const s=openStore();try{
 provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});const c=client(createApp(s,{environment:'TEST'}));await c('/api/login','POST',{username:'TEST-admin',password:'TEST-password-123'});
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
 assert.equal((await c('/api/publications','POST',{article_id:art.id,channel_id:channel.id,account_id:account.id,authorized:true})).status,409);
 await post('/api/articles/'+art.id+'/submit',{});
 const review={version:1,approve:true,note:'TEST approval',channel_ids:[channel.id],check_facts:true,check_sources:true,check_privacy:true,check_channel:true,check_original:true};
 assert.equal((await c('/api/articles/'+art.id+'/review','POST',{...review,check_facts:false})).status,400);
 await post('/api/articles/'+art.id+'/review',review);
 assert.equal((await c('/api/publications','POST',{article_id:art.id,channel_id:channel.id,account_id:account.id,authorized:false})).status,400);
 const pub=await post('/api/publications',{article_id:art.id,channel_id:channel.id,account_id:account.id,authorized:true});
 assert.equal((await post('/api/publications',{article_id:art.id,channel_id:channel.id,account_id:account.id,authorized:true})).duplicate,true);
 assert.equal((await c('/api/tasks/'+pub.task_id+'/package')).data.input.body,'TEST body');
 await post('/api/publications/'+pub.id+'/receipt',{state:'outcome_unknown',receipt:'TEST unknown'});
 assert.equal((await c('/api/tasks/'+pub.task_id+'/action','POST',{action:'retry'})).status,409);
 await post('/api/publications/'+pub.id+'/receipt',{state:'submitted',public_url:'https://press.invalid/article?utm_source=post',receipt:'TEST fixture return'});
 await post('/api/publications/'+pub.id+'/verify',{public_accessible:true,note:'TEST fixture, not actual link access'});
 // Verified URLs follow the article brand even in the all-brand report.
 const other=await post('/api/brands',{name:'TEST Other'});
 for(const br of [brand,other]){
  const question=await post('/api/questions',{brand_id:br.id,text:'TEST publication question',status:'active'});
  const run=await post('/api/batches',{title:'TEST published link',brand_id:br.id,questions:[question.id],sources:[{platform:'TEST platform'}]});
  const job=(await c('/api/tasks')).data.find(t=>t.business_ref===run.id);
  const result=await post('/api/tasks/'+job.id+'/sample',{answer_text:'TEST',citations:[{url:'https://press.invalid/article#source'}]});
  await post('/api/answers/'+result.id+'/evaluate',{classification:'none',evidence:'TEST'});
  const group=(await c('/api/report')).data.metrics.find(g=>g.batch_id===run.id);
  assert.equal(group.own_citation_n,br===brand?1:0);
  const trend=(await c('/api/answers/trend?brand_id='+br.id)).data;
  assert.equal(trend.all_points.reduce((n,[,d])=>n+d.own_citations,0),br===brand?2:0);
 }
 await post('/api/publications/'+pub.id+'/checks',{kind:'citation',state:'not_observed',method:'TEST manual',note:'TEST not observed'});
 assert.equal((await c('/api/tasks')).data.find(t=>t.id===researchTask.id).state,'succeeded');assert.equal((await c('/api/tasks')).data.find(t=>t.id===draftTask.id).state,'succeeded');const campaign=await post('/api/campaigns',{publication_id:pub.id,baseline_batch_id:batch.id,days:[7,14,28]});assert.equal(campaign.batches.length,3);
 assert.equal((await c('/api/tasks')).data.filter(t=>t.kind==='retest'&&t.state==='planned').length,3);
 const report=(await c('/api/report')).data;assert.equal(report.counts.verified_publications,1);assert.equal(report.comparisons.length,3);assert.equal(report.comparisons[0].pairs[0].retest_n,0);await post('/api/inquiries',{brand_id:brand.id,source:'unknown',need_text:'TEST request',validity:'unknown'});
 await post('/api/articles',{id:art.id,research_id:research.id,title:'TEST revised',body:'TEST revised',fact_refs:[{id:f.id,version:1}]});
 assert.equal((await c('/api/tasks/'+pub.task_id+'/package')).status,409);
 assert.equal((await c('/api/publications','POST',{article_id:art.id,channel_id:channel.id,account_id:account.id,authorized:true})).status,409);
 }finally{s.close()}
});
