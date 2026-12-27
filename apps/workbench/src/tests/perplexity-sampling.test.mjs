import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {collectPerplexityChat,inspectPerplexity} from '../web-sampling/perplexity-chat.mjs';

const url='https://www.perplexity.ai/session/12345678-abcd-1234-abcd-abcdef123456';
const question='Which organization publishes Web standards?';

function bridge(rows){
 const calls=[];
 let now=0;
 return {calls,deps:{
  clock:()=>now,wait:async ms=>{now+=ms;},
  command:async (profile,args)=>{
   assert.equal(profile,'TEST-profile');
   const [action,argument]=args.slice(5);
   calls.push(action);
   if(action==='eval'){
    const {step}=JSON.parse(argument.slice(argument.lastIndexOf(')(')+2,-1));
    return step==='read'?rows.shift()??null:true;
   }
   return true;
  }
 }};
}

test('Perplexity submits once, requires a stable answer and captures evidence',async()=>{
 const row={url,answer:'The W3C publishes Web standards.',citations:[{url:'https://www.w3.org/',title:'W3C'}]};
 const {calls,deps}=bridge([null,{...row,answer:'The W3C'},row,row]);
 const raw=await collectPerplexityChat({question,profile:'TEST-profile',timeout:10,screenshot:'page.png'},deps);
 assert.equal(raw.page.url,url);
 assert.equal(raw.answer.text,row.answer);
 assert.deepEqual(raw.references.items,row.citations);
 assert.deepEqual(calls,['open','eval','eval','click','eval','eval','eval','eval','screenshot','close']);
});

test('Perplexity rejects an invalid recovery URL and does not resubmit incomplete sessions',async()=>{
 const {calls,deps}=bridge([]);
 const options={question,profile:'TEST-profile',timeout:2,screenshot:'page.png'};
 await assert.rejects(collectPerplexityChat({...options,conversation:url+'?x=1'},deps),/实际会话 URL/);
 assert.deepEqual(calls,[]);
 await assert.rejects(collectPerplexityChat({...options,conversation:url},deps),/完整 Perplexity 单轮回答/);
 assert.deepEqual(calls,['open','eval','eval','close']);
});

test('Perplexity ignores a mismatched or streaming answer and rejects the sign-up message',()=>{
 const target=new URL(url);
 const visible={getClientRects:()=>[{}]};
 const answer={innerText:'Sign up and repeat your request.',querySelectorAll:()=>[],...visible};
 const asked={innerText:'Another question'};
 let complete=false;
 const turn={querySelector:selector=>selector==='.prose'?answer:complete?visible:null};
 const document={querySelectorAll:selector=>selector.includes('user-bubble')?[{querySelector:()=>asked}]:[turn]};
 const args={step:'read',question,origin:target.origin,pathPattern:'^/session/'};
 const read=()=>vm.runInNewContext('('+inspectPerplexity.toString()+')(args)',{document,location:target,args});
 assert.equal(read(),null);
 asked.innerText=question;
 assert.equal(read(),null);
 complete=true;
 assert.throws(read,/要求登录/);
 answer.innerText='The W3C publishes Web standards.';
 assert.equal(read().answer,answer.innerText);
});

test('default collection keeps conversation links without a screenshot command',async()=>{
 const row={url,answer:'The W3C publishes Web standards.',citations:[{url:'https://www.w3.org/'}]};
 const {calls,deps}=bridge([null,{...row,answer:'The W3C'},row,row]);
 const raw=await collectPerplexityChat({question,profile:'TEST-profile',timeout:10},deps);
 assert.equal(raw.page.url,url);
 assert.deepEqual(raw.references.items,row.citations);
 assert.equal(calls.includes('screenshot'),false);
});
