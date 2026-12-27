import {randomUUID} from 'node:crypto';
import {browserCommand,visibleConversation} from './dom-capture.mjs';

import {siteFor} from './adapter.mjs';
const delay=ms=>new Promise(done=>setTimeout(done,ms));

// Only serializable selectors are passed into the browser session.
const composer='textarea:not([disabled]),[contenteditable="true"][role="textbox"],.ProseMirror[contenteditable="true"]';
const send='[data-testid="chat_input_send_button"],button[aria-label="Send"],button[aria-label="发送"],button.send-button,[class*="sendBtn"],[class*="sendButton"]';
const sites={
 doubao:{
  home:'/chat/',path:'^/chat/\\d+$',editor:'[data-testid="chat_input_input"] [contenteditable="true"]',
  send:'[data-testid="chat_input_send_button"]',user:'[data-testid="send_message"] [data-testid="message_text_content"]',
  model:'[data-testid="chat_input_action_model"]',modeLabels:{fast:['快速'],thinking:['专家']}
 },
 dola:{
  home:'/chat/',path:'^/chat/[\\w-]+/?$',editor:composer,send,
  user:'[data-testid="send_message"] [data-testid="message_text_content"]',
  assistant:'[data-testid="receive_message"] [data-testid="message_text_content"]',
  container:'[data-testid="union_message"]',complete:'[data-testid="message_action_bar"]'
 },
 qianwen:{
  path:'^/(chat|c|s)/[\\w-]+/?$',editor:'#qianwen-left-panel [contenteditable="true"],'+composer,nativeFill:true,
  send:'button[data-session-switch-target="send-query"],button[aria-label="发送消息"],'+send,
  user:'[class*="questionItem"],.qwen-chat-message-user .user-message-content,[data-role="user"]',
  assistant:'[class*="answerItem"],.qwen-chat-message-assistant,[data-role="assistant"]',
  body:'.qwen-markdown,.markdown-body,[class*="markdown"]',complete:'[aria-label*="复制"],[class*="copy"],[title*="复制"]',
  modeToggle:'button[aria-label="思考研究"][aria-pressed]',modeLabels:{fast:['快速'],thinking:['思考研究']}
 },
 qwen:{
  path:'^/c/[\\w-]+/?$',editor:'textarea.message-input-textarea',send:'button.send-button',
  user:'.qwen-chat-message-user .user-message-content',assistant:'.qwen-chat-message-assistant',
  body:'.phase-answer .qwen-markdown',complete:'.response-message-footer .copy-response-button'
 },
 yuanbao:{
  path:'^/chat/[\\w-]+/[\\w-]+/?$',editor:'.ql-editor[contenteditable=true]',
  send:'[class*="SendButton_sendButton"],a[class*="send-btn"]:not([class*="disabled"])',
  user:'.agent-chat__list__item--human .agent-chat__bubble__content',assistant:'.agent-chat__list__item--ai',body:'.hyc-content-md-done',
  model:'[data-thinking-mode-switcher-trigger="true"]',modeMenu:'[role="menuitemradio"]',legacyModeToggle:'[dt-button-id="deep_think"][class*="ThinkSelector_iconContainer__"]',
  modeLabels:{fast:['Instant','快速','极速','快答','深度思考已关闭'],thinking:['Thinking','深度思考','思考','深度思考已开启'],other:['Expert','专家']}
 }
};

function interact({site,step,question,origin,answerMode}){
 if(location.origin!==origin)throw Error('采样页跳转，请检查网络或平台登录');
 const users=document.querySelectorAll(site.user);
 if(step==='choose-mode'){
  const items=[...document.querySelectorAll(site.modeMenu)].filter(item=>item.getClientRects().length&&item.getAttribute('aria-disabled')!=='true'&&site.modeLabels[answerMode].includes(item.innerText.split('\n')[0].trim()));
  if(items.length!==1)return false;
  items[0].click();return true;
 }
 if(step==='mode'||step==='verify-mode'){
  if(site.model){
   const model=document.querySelector(site.model);
   if(model?.getClientRects().length)return model.innerText.trim();
   if(site.legacyModeToggle){
    const legacy=document.querySelector(site.legacyModeToggle);
    if(legacy?.getClientRects().length)return [...legacy.classList].some(name=>name.startsWith('ThinkSelector_selected__'))?'深度思考已开启':'深度思考已关闭';
   }
   return null;
  }
  if(site.modeToggle){
   const toggle=document.querySelector(site.modeToggle);
   const pressed=toggle?.getAttribute('aria-pressed');
   if(!toggle?.getClientRects().length||!['true','false'].includes(pressed))return null;
   return site.modeLabels[pressed==='true'?'thinking':'fast'][0];
  }
  const want=answerMode==='thinking';
  const buttons=[...document.querySelectorAll('button,[role="button"]')].filter(b=>b.getClientRects().length);
  const toggle=buttons.find(b=>{
   const label=((b.getAttribute('aria-label')||'')+' '+(b.innerText||'')).replace(/\s+/g,' ').trim();
   return label.length<=24&&/深度思考|DeepThink|Thinking/i.test(label);
  });
  if(!toggle)return {found:false,toggled:false};
  const state=toggle.getAttribute('aria-pressed')??toggle.getAttribute('aria-checked');
  const classes=String(toggle.className||'');
  let pressed=null;
  if(state==='true'||state==='false')pressed=state==='true';
  else if(/\b(?:inactive|unselected|unchecked)\b/i.test(classes))pressed=false;
  else if(/\b(?:active|selected|checked)\b/i.test(classes))pressed=true;
  if(pressed!==null&&pressed!==want&&step==='mode'){toggle.click();return {found:true,toggled:true,applied:false};}
  return {found:true,toggled:false,applied:pressed===want};
 }
 if(step==='read'){
  const assistant=document.querySelectorAll(site.assistant);
  const body=site.body?assistant[0]?.querySelector(site.body):assistant[0];
  const container=site.container?body?.closest(site.container):assistant[0];
  const completed=site.complete?container?.querySelector(site.complete):body;
  const pathOK=new RegExp(site.path).test(location.pathname);
  if(!completed||users.length!==1||assistant.length!==1||users[0].innerText.trim()!==question||!body?.innerText.trim())return null;
  const items=[...body.querySelectorAll('a[href]')].filter(a=>/^https?:$/.test(a.protocol)&&a.origin!==origin).map(a=>({url:a.href,title:a.innerText}));
  return {answer:body.innerText.trim(),items,url:pathOK?location.href:''};
 }
 if(users.length)throw Error('新会话已有消息，已停止发送');
 const editor=document.querySelector(site.editor);
 if(!editor||!editor.getClientRects().length)return false;
 if(step==='fill'){
  editor.focus();
  if(editor.tagName==='TEXTAREA'){
   Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(editor,question);
   editor.dispatchEvent(new Event('input',{bubbles:true}));
  }else document.execCommand('insertText',false,question);
  return true;
 }
 if(step==='ready')return document.readyState==='complete'&&!document.hidden;
 const button=document.querySelector(site.send);
 const typed=(editor.value??editor.innerText).replace(/\u200B|\uFEFF/g,'').trim();
 return typed===question&&Boolean(button&&!button.disabled&&button.getAttribute('aria-disabled')!=='true'&&button.getClientRects().length);
}

export async function collectSiteChat({platform,locale,profile,question,timeout,screenshot,conversation,answerMode='default'},{command=browserCommand,clock=Date.now,pause=delay}={}){
 const target=siteFor(platform,locale),site=sites[target.layout||platform];
 const origin='https://'+target.host,session='geo-sample-'+randomUUID(),browser=args=>command(profile,['browser','--window','foreground','--session',session,...args]);
 const deadline=clock()+timeout*1000;
 const action=async step=>{
  if(platform==='doubao'&&step==='read'){
   const value=await browser(['eval','('+visibleConversation.toString()+')('+JSON.stringify({platform,question})+')']);
   if(!value?.ready)return null;
   const url=new URL(value.url);
   if(url.origin!==origin||!new RegExp(site.path).test(url.pathname))throw Error('豆包未生成有效的新会话地址');
   return value;
  }
  return browser(['eval','('+interact.toString()+')('+JSON.stringify({site,step,question,origin,answerMode})+')']);
 };
 async function wait(step){
  // A missing send control should not consume the answer generation budget.
  const until=target.layout==='qianwen'&&step==='send'?Math.min(deadline,clock()+15000):deadline;
  while(clock()<until){const value=await action(step);if(value)return value;await pause(650);}
  throw Error(step==='read'?'未取得本轮完整回答，请核对网页':'未找到可用输入框或发送按钮，请检查登录与网页状态');
 }
 let modeApplied=false;
 let modeObserved;
 const modeLabels=site.modeLabels,expectedModels=modeLabels?.[answerMode];
 async function waitForSiteMode(expected){
  const until=Math.min(deadline,clock()+10000);
  while(clock()<until){
   const current=await action('mode');
   if((expected||Object.values(modeLabels).flat()).includes(current))return current;
   await pause(400);
  }
  throw Error(target.name+'未确认'+(expected?.[0]||'所选')+'模式，本次未发送');
 }
 try{
  if(conversation){
   if(expectedModels)throw Error('无法核验已有'+target.name+'会话发送时的回答模式');
   const u=new URL(conversation);
   if(u.origin!==origin||u.username||u.password||u.search||u.hash||!new RegExp(site.path).test(u.pathname))throw Error('会话地址与目标平台不符');
   await browser(['open',u.href]);
  }else{
   await browser(['open',origin+(site.home||'/')]);await wait('ready');
   // Some sites initially render a usable-looking composer before restoring the signed-in session.
   await pause(5000);await wait('ready');
   if(answerMode!=='default'){
    if(expectedModels){
     const current=await waitForSiteMode();
     if(!expectedModels.includes(current)){
      try{
       if(site.modeToggle)await browser(['click',site.modeToggle]);
       else if(site.legacyModeToggle&&['深度思考已开启','深度思考已关闭'].includes(current))await browser(['click',site.legacyModeToggle]);
       else{
        await browser(['click',site.model]);
        if(site.modeMenu){
         await browser(['wait','selector',site.modeMenu]);
         if(!await action('choose-mode'))throw Error('未找到唯一的模式选项');
        }else{
         const item='[role="menuitem"]:has([title="'+expectedModels[0]+'"])';
         await browser(['wait','selector',item]);
         await browser(['click',item]);
        }
       }
      }catch(error){throw Error(target.name+'无法选择'+expectedModels[0]+'模式，本次未发送',{cause:error});}
      await waitForSiteMode(expectedModels);
     }
    }else{
     const modeRes=await action('mode');
     if(modeRes?.toggled)await pause(400);
    }
   }
   if(site.nativeFill){
    await wait('ready');
    await browser(['type',site.editor,question]);
   }else await wait('fill');
   await wait('send');
   await pause(1000);
   if(expectedModels){
    modeObserved=await waitForSiteMode(expectedModels);
    modeApplied=true;
   }else if(answerMode!=='default'){
    modeApplied=(await action('verify-mode'))?.applied===true;
   }
   await browser(['click',site.send]);
   await pause(9000);
  }
  let observed=await wait('read');
  for(;;){await pause(800);const next=await wait('read');if(next.answer===observed.answer&&next.url===observed.url){observed=next;break;}observed=next;}
  if(screenshot)await browser(['screenshot',screenshot]);
  const raw={ok:true,engine:platform,transport:'opencli-visible-dom',collected_at:new Date().toISOString(),question,options:{new_conversation:true,recovered_existing:Boolean(conversation)},page:{url:observed.url},answer:{text:observed.answer},references:{requested:true,items:observed.items},extraction:{complete_marker_verified:true,screenshot,...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:modeApplied}:{})}};
  if(modeApplied&&modeObserved)raw.extraction.answer_mode_observed=modeObserved;
  if(platform==='doubao'){
   Object.assign(raw.page,{title:observed.title,conversation_id:new URL(observed.url).pathname.split('/').at(-1)});
   Object.assign(raw.answer,{html:observed.answer_html});
   Object.assign(raw.references,{count:observed.items.length,verified:true});
   Object.assign(raw.extraction,{source_surface:'doubao',question_matched:true,user_count:observed.user_count});
  }
  return raw;
 }finally{try{await browser(['close']);}catch{}}
}
