import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {collectCopilotChat,copilotConversationURL,inspectCopilot} from '../web-sampling/copilot-chat.mjs';

const origin='https://copilot.cloud.microsoft',home='/home';
const url=origin+'/chat/conversation/12345678-abcd-1234-abcd-abcdef123456';
const question='ما الموقع الرسمي لمعايير W3C؟';
const citations=[{url:'https://www.w3.org/',title:'W3C'}];
const reply={url,answer:'الموقع الرسمي هو W3C.',citations};
const intervention={intervention:'Copilot 网页需要人工操作'};

function bridge(rows){
 const calls=[];
 let now=0;
 return {calls,deps:{
  clock:()=>now,
  wait:async ms=>{now+=ms;},
  command:async(profile,args)=>{
   assert.equal(profile,'TEST-profile');
   const [action,argument]=args.slice(5);
   if(action!=='eval'){calls.push([action,argument]);return true;}
   const payload=JSON.parse(argument.slice(argument.lastIndexOf(')(')+2,-1));
   assert.equal(payload.question,question);
   calls.push([payload.step]);
   return payload.step==='read'?rows.shift()??null:true;
  }
 }};
}

test('Copilot sends the original question once and collects only a stable reply with a real session URL',async()=>{
 const {calls,deps}=bridge([intervention,reply,{...reply,answer:'الموقع الرسمي'},reply,{...reply,url:url+'?from=home'}]);
 const raw=await collectCopilotChat({question,profile:'TEST-profile',timeout:10,screenshot:'page.png',answerMode:'thinking'},deps);
 assert.deepEqual(calls.map(([step])=>step),['open','fill','ready','click','read','read','read','read','read','screenshot','close']);
 assert.equal(calls[0][1],origin+home);
 assert.match(calls[3][1],/data-composer-send-slot/);
 assert.equal(raw.page.url,url);
 assert.equal(raw.answer.text,reply.answer);
 assert.deepEqual(raw.references.items,citations);
 assert.equal(raw.extraction.answer_mode_applied,false);
});

test('Copilot stops on intervention, validates recovery URLs, and never sends when recovering',async()=>{
 const options={question,profile:'TEST-profile',timeout:3};
 const {calls,deps}=bridge([intervention,intervention,intervention]);
 await assert.rejects(collectCopilotChat(options,deps),/需要人工操作/);
 assert.deepEqual(calls.map(([step])=>step),['open','fill','ready','click','read','read','read','close']);
 const recovery=bridge([reply,reply]);
 for(const invalid of [origin+home,url+'?x=1','https://copilot.microsoft.com/chat/conversation/12345678-abcd-1234-abcd-abcdef123456',url.replace('https://','https://user@')]){
  assert.equal(copilotConversationURL(invalid),'');
  await assert.rejects(collectCopilotChat({...options,conversation:invalid},recovery.deps),/会话 URL/);
 }
 assert.equal(recovery.calls.length,0);
 const raw=await collectCopilotChat({...options,conversation:url},recovery.deps);
 assert.equal(raw.options.recovered_existing,true);
 assert.deepEqual(recovery.calls.map(([step])=>step),['open','read','read','close']);
});

test('Copilot page checks the exact rendered question, single turn, completed body, links and modal state',()=>{
 const node=properties=>({getClientRects:()=>[{}],getAttribute:()=>null,...properties});
 const link=(value,title,hidden=false)=>{
  const {href,protocol,origin}=new URL(value);
  return node({href,protocol,origin,innerText:title,getClientRects:()=>hidden?[]:[{}]});
 };
 const asked=node({innerText:question+'\u200f'});
 const citationButton=node({getAttribute:name=>name==='data-grouped-citations'?'[{"url":"https://www.w3.org/TR/WCAG22/","name":"WCAG 2.2"}]':null});
 const body=node({innerText:reply.answer,querySelectorAll:selector=>selector.includes('data-grouped-citations')?
  [citationButton]:[link(citations[0].url,'W3C'),link(url,'Conversation'),link('https://example.invalid/hidden','Hidden',true)]});
 const copy=node({disabled:false});
 const response=node({getAttribute:()=> '2',querySelector:selector=>selector.includes('CopyButtonTestId')?copy:body});
 const turn=node({getAttribute:()=> '0',querySelector:selector=>selector.includes('chatQuestion')?asked:response});
 let modal=false,multiple=false;
 const document={querySelectorAll:selector=>selector.includes('dialog')?(modal?[node({})]:[]):multiple?[turn,turn]:[turn]};
 const args={step:'read',question,origin,home,pathPattern:'^/chat/conversation/'};
 const read=()=>vm.runInNewContext('('+inspectCopilot.toString()+')(args)',{document,URL,location:new URL(url),args,getComputedStyle:()=>({visibility:'visible'})});
 assert.equal(read().answer,reply.answer);
 assert.deepEqual(JSON.parse(JSON.stringify(read().citations)),[{url:'https://www.w3.org/TR/WCAG22/',title:'WCAG 2.2'},...citations]);
 copy.disabled=true;
 assert.equal(read(),null);
 copy.disabled=false;
 asked.innerText='Another question';
 assert.equal(read(),null);
 asked.innerText=question;
 multiple=true;
 assert.equal(read(),null);
 modal=true;
 assert.match(read().intervention,/需要人工操作/);
});

test('Copilot accepts the editor suffix while preserving joiner characters inside multilingual questions',()=>{
 const question='نشانی وب‌سایت W3C چیست؟';
 const button={getClientRects:()=>[{}],getAttribute:()=>null};
 const editor={innerText:question.replace('\u200c','')+'\u200b\u200c',getClientRects:()=>[{}],closest:()=>({querySelectorAll:()=>[button]})};
 const document={querySelectorAll:selector=>selector.includes('data-composer-slot')?[editor]:[]};
 const inspect=step=>{
  const args={step,question,origin,home,composerSelector:'[data-chat-input-pill]',editorSelector:'[data-composer-slot="editor"]',sendSelector:'button'};
  return vm.runInNewContext('('+inspectCopilot.toString()+')(args)',{document,location:new URL(origin+home),args,getComputedStyle:()=>({visibility:'visible'})});
 };
 assert.equal(inspect('ready'),false);
 assert.match(inspect('fill').blocked,/已有内容/);
 editor.innerText=question+'\u200b\u200c';
 assert.equal(inspect('fill'),true);
 assert.equal(inspect('ready'),true);
});
