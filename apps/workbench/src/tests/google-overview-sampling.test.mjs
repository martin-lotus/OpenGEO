import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {collectGoogleOverview,googleOverviewURL,matchesGoogleSearch,inspectGoogleOverview} from '../web-sampling/google-overview.mjs';
import {normalizeResult} from '../web-sampling/adapter.mjs';

const question='Compare Notion & Google Docs for teams?';
const url=googleOverviewURL(question,'en');
const row={state:'ready',url,answer:'Notion and Google Docs have different collaboration features.',citations:[{url:'https://www.notion.com/',title:'Notion'}]};
function bridge(rows){
 const calls=[];let now=0;
 return {calls,deps:{clock:()=>now,wait:async ms=>{now+=ms;},command:async (profile,args)=>{
  assert.equal(profile,'TEST-profile');
  const [action,argument]=args.slice(5);calls.push({action,argument});
  if(action==='eval')return rows.shift()??null;
  return true;
 }}};
}

test('Google AI Overview uses ordinary Google Search, respects locale, waits for stable expanded text and references, and closes its tab',async()=>{
 const {calls,deps}=bridge([{state:'pending'},{state:'expanding'},{...row,answer:'Notion'},row,{...row,citations:[]},row,row,row]);
 const raw=await collectGoogleOverview({question,locale:'en',profile:'TEST-profile',timeout:20,answerMode:'thinking'},deps);
 assert.equal(raw.page.url,url);
 assert.equal(new URL(url).searchParams.get('q'),question);
 assert.equal(new URL(googleOverviewURL(question,'ru')).searchParams.get('hl'),'ru');
 assert.equal(new URL(url).searchParams.has('udm'),false);
 assert.equal(raw.answer.text,row.answer);
 assert.deepEqual(raw.references.items,row.citations);
 assert.equal(raw.extraction.answer_mode_applied,false);
 assert.equal(raw.extraction.overview_observed,true);
 assert.deepEqual(calls.filter(x=>x.action!=='eval').map(x=>x.action),['open','close']);
 assert.equal(calls[0].argument,url);
 assert.match(calls[3].argument,/allowExpand:false/);
});

test('Google AI Overview never substitutes organic results, partial answers or an unrelated search; no automatic repeat',async()=>{
 for(const [rows,timeout,reason] of [
  [Array.from({length:18},()=>({state:'absent'})),30,/No Google AI Overview appeared/],
  [[{state:'pending'},{state:'expanding'},row],5,/not fully available/],
  [Array.from({length:6},()=>({...row,url:googleOverviewURL('Other query')})),5,/not fully available/]
 ]){
  const {calls,deps}=bridge(rows);
  await assert.rejects(collectGoogleOverview({question,profile:'TEST-profile',timeout},deps),reason);
  assert.deepEqual(calls.filter(x=>x.action!=='eval').map(x=>x.action),['open','close']);
 }
 const {calls,deps}=bridge([]);
 await assert.rejects(collectGoogleOverview({question,profile:'TEST-profile',conversation:url},deps),/cannot recover/);
 assert.equal(calls.length,0);
});

test('Google Search provenance validates the exact query and excludes AI Mode and arbitrary Google pages',()=>{
 assert.ok(matchesGoogleSearch(url,question));
 assert.ok(matchesGoogleSearch(url+'&ved=ignored',question));
 for(const value of [url+'&udm=50',url+'&udm=14',url+'&tbm=nws',url+'&q=other','https://www.google.com/',url.replace('www.google.com','example.invalid'),googleOverviewURL('Other')])assert.equal(matchesGoogleSearch(value,question),false,value);
 const id='11111111-1111-4111-8111-111111111111';
 const task={schema_version:1,task_id:id,kind:'sample',input:{source_type:'client',session_mode:'new',question_id:id,question_version:1,question,brand_id:id,batch_id:id,round:1,platform:'Google AI Overview'}};
 const raw={ok:true,engine:'google-ai-overview',transport:'opencli-visible-dom',collected_at:new Date().toISOString(),question,options:{new_conversation:true},page:{url},answer:{text:row.answer},references:{items:row.citations},extraction:{source_surface:'google-ai-overview',question_matched:true,overview_observed:true}};
 const r=normalizeResult(raw,task);
 assert.equal(r.receipt.search_observed,'yes');assert.equal(r.receipt.search_requested,'yes');
 assert.equal(r.receipt.model,'unknown');
 assert.equal(JSON.parse(r.receipt.evidence_note).live_search_url,true);
 for(const patch of [{page:{url:url+'&udm=50'}},{page:{url:googleOverviewURL('Other')}},{extraction:{source_surface:'google-ai-overview',overview_observed:false}}])assert.throws(()=>normalizeResult({...raw,...patch},task));
});

test('DOM inspector requires an actual overview scope, expands it, and ignores ordinary results',()=>{
 const target=new URL(url);
 const visible={getClientRects:()=>[{}],closest:()=>null};
 let heading=null,scope=null,hasOrganic=true,expand=false,clicks=0;
 const button={...visible,innerText:'Show more',click(){clicks++;expand=false;},getAttribute:()=>null};
 const block={...visible,parentElement:{closest:()=>null},cloneNode:()=>({querySelectorAll:()=>[],textContent:row.answer})};
 const link={...visible,href:'https://www.google.com/url?url=https%3A%2F%2Fwww.notion.com%2F',innerText:'Notion',getAttribute:()=>null,querySelector:()=>null};
 const document={
  readyState:'complete',
  querySelectorAll(selector){return selector.startsWith('[data-dvz-sf')?[]:selector.startsWith('[data-attrid')?(scope?[scope]:[]):heading?[heading]:[];},
  querySelector(){return hasOrganic?{}:null;}
 };
 const read=(allowExpand=true)=>vm.runInNewContext('('+inspectGoogleOverview.toString()+')(args)',{URL,location:target,document,args:{question,matchSource:matchesGoogleSearch,allowExpand}});
 assert.equal(read().state,'absent'); // Organic results are not used as an answer.
 hasOrganic=false;assert.equal(read().state,'pending');
 heading={...visible,innerText:'AI Overview',getAttribute:()=>null};
 scope={...visible,getAttribute:()=>null,querySelector:()=>null,querySelectorAll(selector){
  if(selector.startsWith('[aria-busy'))return [];
  if(selector==='button,[role="button"]')return expand?[button]:[];
  if(selector==='.Y3BBE')return [block];
  return [link];
 }};
 expand=true;assert.equal(read().state,'expanding');assert.equal(clicks,1);
 expand=true;assert.equal(read(false).state,'pending');assert.equal(clicks,1);
 expand=false;const result=read(false);assert.equal(result.state,'ready');assert.equal(result.answer,row.answer);
 assert.equal(result.citations[0].url,'https://www.notion.com/');
});

test('December 2026 AIO layout uses the main-col body, external expand control, completed marker and actual source redirects',()=>{
 const target=new URL(url),visible={getClientRects:()=>[{}],closest:()=>null};
 let expanded='false',clicks=0,loading=true;
 const expand={...visible,innerText:'Show more',getAttribute:k=>({'aria-label':'Show more AI Overview','aria-controls':'m-x-content','aria-expanded':expanded}[k]??null),click(){clicks++;expanded='true';}};
 const hiddenProgress={...visible,getClientRects:()=>[]};
 const main={...visible,cloneNode:()=>({querySelectorAll:()=>[],textContent:'Title\n\nFull response.'})};
 const link={...visible,href:'https://www.google.com/goto?url=opaque-token',innerText:'',getAttribute:k=>k==='aria-label'?'Actual cited source':null,querySelector:()=>null};
 const scope={...visible,getAttribute:()=>null,querySelector:selector=>selector.includes('main-col')?main:null,querySelectorAll(selector){
  if(selector.startsWith('[aria-busy'))return loading?[visible]:[hiddenProgress];
  if(selector==='button,[role="button"]')return [];
  assert.match(selector,/data-src-id/);return [link];
 }};
 const document={readyState:'complete',getElementById:()=>({contains:e=>e===scope}),querySelectorAll(selector){
  if(selector==='[data-dvz-sf="aio"]')return [scope];
  if(selector==='[aria-controls][aria-expanded]')return [expand];
  return [];
 }};
 const read=(allowExpand=true)=>vm.runInNewContext('('+inspectGoogleOverview.toString()+')(args)',{URL,location:target,document,args:{question,matchSource:matchesGoogleSearch,allowExpand}});
 assert.equal(read().state,'pending');assert.equal(clicks,0);
 loading=false;assert.equal(read().state,'expanding');assert.equal(clicks,1);
 const result=read(false);assert.equal(result.state,'ready');assert.equal(result.complete,true);
 assert.equal(result.answer,'Title\nFull response.');
 assert.equal(result.citations[0].url,link.href);assert.equal(result.citations[0].title,'Actual cited source');
});
