import {randomUUID} from 'node:crypto';
import {browserCommand} from './dom-capture.mjs';

const origin='https://copilot.cloud.microsoft';
const home='/home';
const conversationPath=/^\/chat\/conversation\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/?$/i;
const composerSelector='main [data-chat-input-pill]';
const editorSelector='[data-composer-slot="editor"] [data-lexical-editor="true"][contenteditable="true"]';
const sendSelector='[data-composer-send-slot] button:not([disabled]):not([aria-disabled="true"])';
const pause=ms=>new Promise(done=>setTimeout(done,ms));

export function copilotConversationURL(value,{canonicalize=false}={}){
 try{
  const url=new URL(value);
  if(url.origin===origin&&!url.username&&!url.password&&conversationPath.test(url.pathname)&&
     (canonicalize||(!url.search&&!url.hash)))return url.origin+url.pathname.replace(/\/$/,'');
 }catch{}
 return '';
}

// Runs in the sampling tab. Use structural markers shared by localized pages.
export function inspectCopilot({step,question,origin,home,pathPattern,composerSelector,editorSelector,sendSelector}){
 if(location.origin!==origin)return {blocked:'Copilot 网页发生跳转，请检查浏览器登录状态'};
 const visible=element=>Boolean(element?.getClientRects().length&&getComputedStyle(element).visibility==='visible');
 const usable=element=>visible(element)&&!element.disabled&&element.getAttribute('aria-disabled')!=='true';
 if([...document.querySelectorAll('[role="dialog"][aria-modal="true"],dialog[open]')].some(visible)){
  return {intervention:'Copilot 网页需要人工操作，请在采集浏览器中检查安全验证或其他弹窗'};
 }
 // Lexical appends a zero-width pair to the composer. Joiner characters within the question are meaningful.
 const normalize=value=>String(value??'').replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'')
  .replace(/\u200b\u200c(?=\s*$)/,'').replace(/\s+/g,' ').trim();
 const turns=[...document.querySelectorAll('main [data-testid="m365-chat-llm-web-ui-chat-message"]')];
 if(step==='read'){
  if(!new RegExp(pathPattern,'i').test(location.pathname)||turns.length!==1||turns[0].getAttribute('data-message-index')!=='0')return null;
  const asked=turns[0].querySelector('[data-testid="chatQuestion"] [role="article"] > div[id^="user-message-"]');
  const reply=turns[0].querySelector('[data-testid="copilot-message-reply-div"] [role="article"]');
  const body=reply?.querySelector('[data-testid="markdown-reply"][aria-hidden="false"]');
  const copy=reply?.querySelector('button[data-testid="CopyButtonTestId"]');
  const size=reply?.getAttribute('aria-setsize');
  if((size&&size!=='2')||!visible(asked)||normalize(asked.innerText)!==normalize(question)||!visible(body)||!usable(copy))return null;
  const answer=body.innerText.trim();
  if(!answer)return null;
  const links=[...body.querySelectorAll('a[href]')]
   .filter(link=>visible(link)&&/^https?:$/.test(link.protocol)&&link.origin!==origin)
   .map(link=>({url:link.href,title:link.innerText.trim()||link.getAttribute('aria-label')||link.hostname}));
  const citations=[];
  for(const button of body.querySelectorAll('button[data-grouped-citations]')){
   if(!visible(button))continue;
   try{
    const group=JSON.parse(button.getAttribute('data-grouped-citations'));
    if(!Array.isArray(group))continue;
    for(const item of group){
     const url=URL.parse(item?.url);
     if(url&&/^https?:$/.test(url.protocol)&&!url.username&&!url.password&&url.origin!==origin){
      citations.push({url:url.href,title:button.getAttribute('aria-label')||item.name||url.hostname});
     }
    }
   }catch{}
  }
  return {url:location.href,answer,citations:[...citations,...links]};
 }

 if(location.pathname!==home||turns.length)return {blocked:'Copilot 未处于新会话，已停止发送'};
 const editors=[...document.querySelectorAll(composerSelector+' '+editorSelector)].filter(visible);
 if(editors.length!==1)return null;
 const editor=editors[0];
 const typed=normalize(editor.innerText);
 if(step==='fill'){
  // A previous attempt can leave this exact question in Copilot's saved draft.
  if(typed===normalize(question))return true;
  if(typed)return {blocked:'Copilot 新会话输入框已有内容，已停止发送'};
  editor.focus();
  document.execCommand('insertText',false,question);
  return true;
 }
 const composer=editor.closest(composerSelector);
 const buttons=[...(composer?.querySelectorAll(sendSelector)??[])].filter(usable);
 return typed===normalize(question)&&buttons.length===1;
}

export async function collectCopilotChat({question,profile,timeout=300,screenshot,conversation,answerMode='default'},
 {command=browserCommand,wait=pause,clock=Date.now}={}){
 const recovered=conversation?copilotConversationURL(conversation):'';
 if(conversation&&!recovered)throw Error('必须指定 Copilot 的实际会话 URL');
 const session='geo-copilot-'+randomUUID(),deadline=clock()+timeout*1000;
 const browser=args=>command(profile,['browser','--window','foreground','--session',session,...args]);
 async function inspect(step){
  const input={step,question,origin,home,pathPattern:conversationPath.source,composerSelector,editorSelector,sendSelector};
  const result=await browser(['eval','('+inspectCopilot.toString()+')('+JSON.stringify(input)+')']);
  if(result?.blocked)throw Error(result.blocked);
  return result;
 }

 async function waitFor(step){
  const until=Math.min(deadline,clock()+30000);
  let intervention;
  while(clock()<until){
   const result=await inspect(step);
   if(result===true)return;
   intervention=result?.intervention||intervention;
   await wait(800);
  }
  throw Error(intervention||'未找到可用的 Copilot 输入框或发送按钮，请检查浏览器登录状态');
 }

 try{
  await browser(['open',recovered||origin+home]);
  if(!recovered){
   await waitFor('fill');
   await waitFor('ready');
   await browser(['click',composerSelector+':has('+editorSelector+') '+sendSelector]);
  }
  let previous=null,intervention;
  while(clock()<deadline){
   const result=await inspect('read');
   intervention=result?.intervention||intervention;
   const url=copilotConversationURL(result?.url,{canonicalize:true});
   if(url&&recovered&&url!==recovered)throw Error('Copilot 会话页面发生跳转，已停止采集');
   if(url&&previous?.url===url&&previous.answer===result.answer){
    if(screenshot)await browser(['screenshot',screenshot]);
    return {ok:true,engine:'copilot',transport:'opencli-visible-dom',collected_at:new Date().toISOString(),
     question,options:{new_conversation:true,recovered_existing:Boolean(recovered)},page:{url},answer:{text:result.answer},
     references:{requested:true,items:result.citations},extraction:{source_surface:'copilot',question_matched:true,complete_marker_verified:true,screenshot,
      ...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:false}:{})}};
   }
   previous=url?{...result,url}:null;
   await wait(1000);
  }
  throw Error(intervention||'未取得与问题匹配的完整 Copilot 单轮回答，请核对网页会话');
 }finally{try{await browser(['close']);}catch{}}
}
