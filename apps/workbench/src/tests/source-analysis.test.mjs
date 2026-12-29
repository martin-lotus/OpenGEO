import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,provisionUser,saveBrand,saveQuestion} from '../core.mjs';
import {createBatch,submitSample,evaluate,metrics,answersTrend,sourceAnalysis} from '../monitor.mjs';
import {savePublishedUrl} from '../content.mjs';

function fixture(t){
 const s=openStore();
 t.after(()=>s.close());
 const u=provisionUser(s,{username:'TEST-admin',password:'TEST-password-123'});
 const a=saveBrand(s,u,{name:'Alpha',website:'https://alpha.invalid'});
 const b=saveBrand(s,u,{name:'Beta'});
 function sample(brand,citations,{platform='DeepSeek',question,classification='none',competitors=[],date='2026-12-04T17:00:00Z',kind='natural'}={}){
  const q=question||saveQuestion(s,u,{brand_id:brand.id,text:'What to choose?',kind,status:'active'});
  const batch=createBatch(s,u,{brand_id:brand.id,title:'Baseline',questions:[q.id],sources:[{platform}]});
  const task=s.get('SELECT id FROM tasks WHERE business_ref=?',batch.id);
  const answer=submitSample(s,u,task.id,{observed_at:date,answer_text:'TEST original',citations});
  if(classification)evaluate(s,u,answer.id,{classification,competitors,evidence:'TEST evidence'});
  return {id:answer.id,q};
 }
 return {s,u,a,b,sample};
}

test('registered links belong to one brand in metrics and Taipei trends, preserving parent websites',t=>{
 const {s,u,a,b,sample}=fixture(t);
 const child=saveBrand(s,u,{name:'Alpha child',parent_id:a.id});
 const link={url:'https://news.invalid/story?utm_source=sample#title'};
 sample(b,[link]);
 sample(a,[link]);
 const {q}=sample(child,[link]);
 sample(child,[{url:'https://alpha.invalid/post'}],{question:q});
 savePublishedUrl(s,u,{brand_id:a.id,public_url:'https://news.invalid/story?utm_source=post'});
 for(const [id,valid,hits] of [[b.id,1,0],[a.id,1,1],[child.id,2,1]]){
  const f={brand_id:id};
  assert.equal(metrics(s,f).reduce((sum,g)=>sum+g.own_citation_n,0),hits);
  assert.deepEqual(answersTrend(s,f).all_points,[['2026-12-05',{valid,own_citations:hits,recommendations:0}]]);
 }
 assert.equal(answersTrend(s).all_points[0][1].own_citations,2);
});

test('source coverage counts answers, keeps distinct pages, filters scope and uses the latest evaluation',t=>{
 const {s,u,a,b,sample}=fixture(t);
 const url='https://news.invalid/a',link={url:url+'?utm_campaign=x#p',title:'Guide'};
 const first=sample(a,[link,{url},{url:'https://news.invalid/b'}],{classification:'positive',competitors:[{name:'Peer',classification:'positive'}]});
 const question=first.q;
 sample(a,[{url}],{question,platform:'Doubao',date:'2026-12-04T15:59:59Z'});
 sample(a,[],{question});
 sample(a,[{url:'https://pending.invalid/'}],{question,classification:null});
 const revoked=sample(a,[{url:'https://removed.invalid/'}],{question});
 evaluate(s,u,revoked.id,{classification:'unknown',evidence:'Not enough data'});
 sample(b,[link]);
 savePublishedUrl(s,u,{brand_id:a.id,public_url:url});
 const scope={brand_id:a.id};
 const r=sourceAnalysis(s,scope);
 assert.deepEqual([r.verified,r.cited,r.owned,r.domains,r.pages],[3,2,2,1,2]);
 const g=r.items[0];
 assert.deepEqual([g.key,g.answers,g.page_count,g.natural,g.mentions,g.recommendations,g.owned],['news.invalid',2,2,2,1,1,2]);
 assert.equal(sourceAnalysis(s,{brand_id:b.id}).items[0].owned,0);
 assert.equal(sourceAnalysis(s,{focus:'owned'}).items[0].owned,2);
 assert.equal(sourceAnalysis(s,{...scope,focus:'competitor'}).items[0].competitor_hits,1);
 assert.equal(sourceAnalysis(s,{...scope,focus:'competitor',platform:'Doubao'}).total,0);
 assert.equal(sourceAnalysis(s,{...scope,focus:'gap'}).total,0);
 assert.equal(sourceAnalysis(s,{...scope,focus:'gap',platform:'Doubao'}).total,1);
 const byPage=sourceAnalysis(s,{...scope,dimension:'page',search:'GUIDE'});
 assert.equal(byPage.total,1);
 assert.equal(byPage.items[0].key,url);
 assert.equal(byPage.items[0].answers,2);
 const f={...scope,question_id:question.id,question_version:1,start:'2026-12-05T00:00:00+08:00',end:'2026-12-05T23:59:59+08:00'};
 assert.equal(sourceAnalysis(s,f).verified,2);
 const detail=sourceAnalysis(s,{...f,target:g.key});
 assert.equal(detail.total,1);
 assert.equal(detail.items[0].id,first.id);
 assert.equal(detail.items[0].competitors[0].name,'Peer');
 assert.deepEqual(detail.items[0].citations.map(c=>c.owned),[true,false]);
 assert.equal(sourceAnalysis(s,{...f,target:g.key,platform:'Doubao'}).total,0);
 assert.equal(sourceAnalysis(s,{...f,target:url,dimension:'page'}).items[0].citations.length,1);
 assert.equal(sourceAnalysis(s,{...scope,question_version:2}).total,0);
 assert.equal(sourceAnalysis(s,{...scope,search:'unmatched'}).total,0);
 assert.throws(()=>sourceAnalysis(s,{dimension:'invalid'}),/信源维度/);
 assert.throws(()=>sourceAnalysis(s,{page:-1}),/分页/);
});

test('brand-specific questions have no natural denominator, pagination is stable and negative alerts reflect the answer',t=>{
 const {a,s,u,sample}=fixture(t);
 const links=Array.from({length:21},(_,i)=>({url:'https://site'+i+'.invalid/p'}));
 sample(a,links,{kind:'brand'});
 const r=sourceAnalysis(s);
 assert.equal(r.total,21);
 assert.equal(r.items.length,20);
 assert.equal(r.items[0].natural,0);
 assert.equal(sourceAnalysis(s,{focus:'gap'}).total,0);
 const end=sourceAnalysis(s,{page:2});
 assert.equal(end.items.length,1);
 assert.ok(!r.items.some(g=>g.key===end.items[0].key));
 const compact=sourceAnalysis(s,{page:2,page_size:10});
 assert.equal(compact.page_size,10);
 assert.deepEqual(compact.items.map(g=>g.key),r.items.slice(10).map(g=>g.key));
 assert.equal(sourceAnalysis(s,{page:9,page_size:10}).page,3);
 const q=saveQuestion(s,u,{brand_id:a.id,text:'Which tool?',status:'active'});
 for(let i=0;i<21;i++)sample(a,[links[0]],{question:q,classification:'negative'});
 assert.equal(sourceAnalysis(s,{focus:'negative'}).items[0].negative,21);
 const target='site0.invalid';
 assert.equal(sourceAnalysis(s,{target,page:2}).items.length,2);
});

test('peer comparisons pair only explicit judgments, deduplicate and isolate evidence by brand and platform',async t=>{
 const {competitorSamples}=await import('../monitor.mjs');
 const {s,u:fixtureUser,a,b,sample}=fixture(t);
 const yes={name:'Peer',classification:'positive'},no={...yes,classification:'none'};
 const hit=sample(a,[{url:'https://one.invalid/a'},{url:'https://one.invalid/b'}],{competitors:[yes,yes]});
 sample(a,[],{question:hit.q,classification:'positive',competitors:[no]});
 sample(a,[],{question:hit.q,competitors:[yes,no]});
 sample(a,[],{question:saveQuestion(s,fixtureUser,{brand_id:a.id,text:'Alpha review?',kind:'brand',status:'active'}),competitors:[yes]});
 sample(a,[],{question:hit.q,competitors:[yes],platform:'Other'});
 sample(b,[],{competitors:[yes]});
 const filter={brand_id:a.id,platform:'DeepSeek',peer:'Peer'};
 const groups=metrics(s,filter);
 assert.equal(groups.reduce((n,r)=>n+(r.competitors.Peer?.known||0),0),2);
 const g=groups.find(r=>r.competitors.Peer?.gaps);
 assert.equal(g.competitors.Peer.brand_picks,0);
 assert.equal(g.competitors.Peer.recommended,1);
 const result=competitorSamples(s,filter);
 assert.equal(result.samples.length,2);
 assert.equal(result.samples.find(x=>x.peer==='positive').id,hit.id);
 assert.deepEqual(result.domains,[['one.invalid',1]]);
 assert.equal(competitorSamples(s,{...filter,start:'2026-12-07T00:00:00Z'}).samples.length,0);
});

test('discovery and competitor rank require a supporting quote from the answer',async()=>{
 const {parseJudgment}=await import('../answer-judge.mjs');
 const brand={name:'Alpha',aliases:'[]',competitors:'["Beta","Delta"]'};
 const answer='首推 Beta，也推荐 Gamma。';
 const payload={confidence:'high',classification:'none',rank:null,quote:'',
  competitors:[{name:'Beta',classification:'positive',rank:1,quote:'首推 Beta'},{name:'Delta',classification:'none'}],
  discovered:[{name:'Gamma',classification:'positive',rank:1,quote:'也推荐 Gamma'},{name:'Omega',classification:'positive',quote:'推荐 Omega'}]};
 const peers=parseJudgment(JSON.stringify(payload),answer,brand).competitors;
 assert.deepEqual(peers.map(p=>p.name),['Beta','Delta','Gamma']);
 assert.equal(peers[0].rank,1);
 assert.equal(peers[2].rank,undefined);
});

test('all recommendations include information questions once and preserve historical kind after edits',t=>{
 const {s,u,a,sample}=fixture(t);
 const {q}=sample(a,[{url:'https://alpha.invalid/a'},{url:'https://alpha.invalid/b'}],{kind:'information',classification:'positive'});
 saveQuestion(s,u,{id:q.id,brand_id:a.id,text:'Which tools should I choose?',kind:'natural',status:'active'});
 sample(a,[],{question:q,classification:'none'});
 sample(a,[],{question:q,classification:null});
 const f={brand_id:a.id};
 const groups=metrics(s,f);
 assert.equal(groups.reduce((sum,g)=>sum+g.all_recommend_n,0),1);
 assert.equal(groups.find(g=>g.question_kind==='information').all_recommend_rate,100);
 assert.equal(groups.find(g=>g.pending).all_recommend_rate,null);
 const trend=answersTrend(s,f);
 assert.deepEqual(trend.all_points,[['2026-12-05',{valid:2,own_citations:1,recommendations:1}]]);
 assert.deepEqual(trend.points,[['2026-12-05',{n:1,mentions:0,recommendations:0}]]);
});

test('overview platform series match the individual trends within the same brand and Taipei dates',t=>{
 const {s,u,a,b,sample}=fixture(t);
 const own=[{url:'https://alpha.invalid/a'},{url:'https://alpha.invalid/b'}];
 const {q}=sample(a,own,{platform:'腾讯元宝',classification:'positive'});
 sample(a,[],{question:q,platform:'元宝搜索 + 混元',classification:'none'});
 const brandQuestion=saveQuestion(s,u,{brand_id:a.id,text:'How is Alpha?',kind:'brand',status:'active'});
 sample(a,own,{question:brandQuestion,platform:'DeepSeek',classification:'positive'});
 sample(a,[],{question:q,platform:'豆包',classification:null});
 sample(a,[],{question:q,platform:'Gemini',date:'2026-12-04T15:59:59Z'});
 sample(b,[],{platform:'Claude',classification:'positive'});
 const scope={brand_id:a.id,start:'2026-12-04T16:00:00.000Z',end:'2026-12-05T15:59:59.999Z'};
 const {platforms,...total}=answersTrend(s,{...scope,by_platform:'1'});
 assert.deepEqual(total,answersTrend(s,scope));
 assert.deepEqual(Object.keys(platforms).sort(),['DeepSeek','腾讯元宝']);
 for(const [platform,series] of Object.entries(platforms)){
  const {points,all_points}=answersTrend(s,{...scope,platform});
  assert.deepEqual(series,{points,all_points});
 }
 assert.deepEqual(platforms['腾讯元宝'].points,[['2026-12-05',{n:2,mentions:1,recommendations:1}]]);
 assert.deepEqual(platforms['腾讯元宝'].all_points,[['2026-12-05',{valid:2,own_citations:1,recommendations:1}]]);
 assert.deepEqual(platforms.DeepSeek.points,[]);
});
