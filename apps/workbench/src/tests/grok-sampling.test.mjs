import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {collectGrokChat,validateGrokConversation,visibleGrokConversation} from '../web-sampling/grok-chat.mjs';

const url='https://grok.com/c/11111111-1111-4111-8111-111111111111',question='TEST 如何选型？';
function fixture(rows,{fresh=[url],sendError=false}={}){
 const calls=[];let now=0,queries=0,index=0;
 return {calls,options:{command:async(profile,args)=>{
  calls.push(args);
  if(args.includes('tabs.query'))return (++queries===1?[]:fresh).map(url=>({url}));
  if(args.includes('eval'))return rows[Math.min(index++,rows.length-1)];
  if(args[0]==='grok'&&sendError)throw Error('TEST send acknowledgment timed out');
  return {};
 },pause:async ms=>{now+=ms;},clock:()=>now}};
}
const row={url,question,text:'TEST 完整回答',items:[{url:'https://example.invalid/source',title:'TEST 引用'}]};
test('Grok current DOM reads the final markdown and exact prompt; rejects missing completion or streaming',()=>{
 let complete=true,streaming=false,rendered=true;
 const node=text=>({cloneNode:()=>({innerText:text,querySelectorAll:()=>[]})});
 const user={querySelector:selector=>selector==='[data-bubble-text]'?node(question):null};
 const body={...node(row.text),innerText:row.text,getClientRects:()=>[{}],querySelectorAll:()=>[{protocol:'https:',origin:'https://example.invalid',href:row.items[0].url,innerText:'TEST 引用'}]};
 const markdown={querySelector:selector=>rendered&&selector==='[data-streamdown-chat-markdown]'?body:null};
 const bot={...node('Grok Thought for 21s WRONG'),closest:()=>({querySelector:selector=>complete&&selector.includes('Copy response')?{}:null}),querySelector:selector=>selector==='[data-response-markdown]'?markdown:null};
 const document={querySelectorAll:selector=>selector.includes('user-message')?[user]:[bot],querySelector:()=>streaming?{}:null,
  createElement:()=>({setAttribute(){},style:{},appendChild(){},remove(){}}),body:{appendChild(){}}};
 const context=vm.createContext({document,location:{href:url,origin:'https://grok.com'}});
 const read=()=>vm.runInContext('('+visibleGrokConversation.toString()+')()',context);
 const result=read();assert.equal(result.question,question);assert.equal(result.text,row.text);assert.equal(result.items[0].url,row.items[0].url);
 rendered=false;assert.equal(read(),null);rendered=true;
 complete=false;assert.equal(read(),null);complete=true;streaming=true;assert.equal(read(),null);
});
test('Grok validates recovery URLs before any browser operation',async()=>{
 assert.equal(validateGrokConversation(url),url);
 for(const value of ['https://grok.com/','https://evil.invalid/c/test',url+'?x=1',url+'#x',url.replace('grok.com','user:pass@grok.com'),url.replace('https:','http:')]){
  const f=fixture([row]);await assert.rejects(collectGrokChat({question,conversation:value},f.options));assert.equal(f.calls.length,0);
 }
});
test('Grok sends once, waits for complete stable answer and retains citations and screenshot',async()=>{
 const f=fixture([null,{...row,text:'TEST 未稳定'},row,row]);
 const result=await collectGrokChat({question,timeout:30,screenshot:'/TEST/page.png'},f.options);
 assert.equal(f.calls.filter(a=>a[0]==='grok'&&a[1]==='send').length,1);
 assert.equal(result.answer.text,row.text);assert.deepEqual(result.references.items,row.items);
 assert.equal(result.extraction.complete_marker_verified,true);assert.equal(result.extraction.screenshot,'/TEST/page.png');
 assert.equal(f.calls.at(-1).at(-1),'close');
});
test('Grok recovery does not resend; mismatched or incomplete answers time out and close the page',async()=>{
 for(const rows of [[row,row],[null],[{...row,question:'别的问题'}]]){
  const f=fixture(rows),promise=collectGrokChat({question,conversation:url,timeout:3,screenshot:'/TEST/page.png'},f.options);
  if(rows[0]===row)assert.equal((await promise).options.recovered_existing,true);
  else await assert.rejects(promise,/完整 Grok 单轮回答/);
  assert.equal(f.calls.some(a=>a[0]==='grok'),false);assert.equal(f.calls.at(-1).at(-1),'close');
 }
});
test('Grok rejects ambiguous new conversations and redirects without retrying sends',async()=>{
 const ambiguous=fixture([],{fresh:[url,url.replace('11111111-','22222222-')]});
 await assert.rejects(collectGrokChat({question,timeout:3},ambiguous.options),/唯一/);
 assert.equal(ambiguous.calls.filter(a=>a[0]==='grok').length,1);
 const redirected=fixture([{...row,url:'https://grok.com/'}]);
 await assert.rejects(collectGrokChat({question,conversation:url,timeout:3},redirected.options),/跳转/);
 assert.equal(redirected.calls.at(-1).at(-1),'close');
});
test('Grok recovers a unique new tab with rid after an uncertain send without resending',async()=>{
 const withResponse={...row,url:url+'?rid=22222222-2222-4222-8222-222222222222'};
 const f=fixture([withResponse,withResponse],{fresh:[withResponse.url],sendError:true});
 const result=await collectGrokChat({question,timeout:3,screenshot:'/TEST/page.png'},f.options);
 assert.equal(result.page.url,url);assert.equal(f.calls.filter(a=>a[0]==='grok').length,1);
 assert.equal(result.answer.text,row.text);
 const missing=fixture([],{fresh:[],sendError:true});
 await assert.rejects(collectGrokChat({question,timeout:3},missing.options),/会话地址.*不会自动重发/);
 assert.equal(missing.calls.filter(a=>a[0]==='grok').length,1);
});
