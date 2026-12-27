import {randomUUID} from 'node:crypto';
import {browserCommand} from './dom-capture.mjs';

const origin='https://www.perplexity.ai';
const sessionPath=/^\/session\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const pause=ms=>new Promise(done=>setTimeout(done,ms));

function sessionURL(value){
 try{
  const url=new URL(value);
  if(url.origin===origin&&!url.username&&!url.password&&!url.search&&!url.hash&&sessionPath.test(url.pathname))return url.href;
 }catch{}
 return '';
}

// Runs inside the browser tab. Require the final answer's own Copy action,
// since the query and streaming prose can appear before the answer is complete.
export function inspectPerplexity({step,question,origin,pathPattern,answerMode='default'}){
 if(location.origin!==origin)throw Error('Perplexity 网页发生跳转，请检查网络或登录状态');
 if(document.hidden)return null;
 const normalize=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();
 const users=document.querySelectorAll('main [class~="group/user-bubble"]');
 if(step==='read'){
  if(!new RegExp(pathPattern,'i').test(location.pathname)||users.length!==1)return null;
  const asked=users[0].querySelector(':scope > .whitespace-pre-wrap');
  const turns=document.querySelectorAll('main [class~="group/final-text"]');
  if(normalize(asked?.innerText)!==normalize(question)||turns.length!==1)return null;
  const turn=turns[0];
  const body=turn.querySelector('.prose');
  const copy=turn.querySelector('button[aria-label="Copy"]');
  const answer=body?.innerText.trim();
  if(!copy?.getClientRects().length||copy.disabled||!body?.getClientRects().length||!answer)return null;
  if(/^(sign (?:up|in|log in)|log in)\b.*(?:repeat|continue)|^(请先?登录|注册后重试)/i.test(normalize(answer))){
   throw Error('Perplexity 要求登录，请在监测使用的浏览器中登录');
  }
  const citations=[...body.querySelectorAll('a[href]')]
   .filter(link=>/^https?:$/.test(link.protocol)&&!/(^|\.)perplexity\.ai$/i.test(link.hostname)&&link.getClientRects().length)
   .map(link=>({url:link.href,title:link.innerText.trim()||link.getAttribute('aria-label')||link.hostname}));
  return {url:location.href,answer,citations};
 }
 if(location.pathname!=='/'||users.length)throw Error('Perplexity 未处于新会话，已停止发送');
 const editor=document.querySelector('main [data-lexical-editor="true"][contenteditable="true"]');
 const search=document.querySelector('main button[aria-label="Search"][aria-pressed]');
 if(!editor?.getClientRects().length||!search?.getClientRects().length)return null;
 if([...document.querySelectorAll('button')].some(button=>button.getClientRects().length&&/^sign in$/i.test(button.innerText.trim()))){
  throw Error('请在监测使用的浏览器中登录 Perplexity');
 }
 if(step==='mode'||step==='verify-mode'){
  const want=answerMode==='thinking';
  const toggle=[...document.querySelectorAll('main button[aria-pressed]')].find(b=>{
   if(!b.getClientRects().length||b===search)return false;
   const label=((b.getAttribute('aria-label')||'')+' '+(b.innerText||'')).trim();
   return /pro|reasoning|deep|research/i.test(label);
  });
  if(!toggle)return {found:false,toggled:false};
  const state=toggle.getAttribute('aria-pressed');
  if(!['true','false'].includes(state))return {found:true,toggled:false,applied:false};
  const pressed=state==='true';
  if(pressed!==want&&step==='mode'){toggle.click();return {found:true,toggled:true,applied:false};}
  return {found:true,toggled:false,applied:pressed===want};
 }
 if(step==='fill'){
  if(normalize(editor.innerText))throw Error('Perplexity 新会话输入框已有内容，已停止发送');
  if(search.getAttribute('aria-pressed')!=='true'){
   search.click();
   return null;
  }
  editor.focus();
  document.execCommand('insertText',false,question);
  return true;
 }
 const submit=document.querySelector('main button[aria-label="Submit"]');
 if(step==='ready')return normalize(editor.innerText)===normalize(question)&&search.getAttribute('aria-pressed')==='true'&&Boolean(submit?.getClientRects().length&&!submit.disabled);
}

export async function collectPerplexityChat({question,profile,timeout=300,screenshot,conversation,answerMode='default'},
 {command=browserCommand,wait=pause,clock=Date.now}={}){
 const recovered=conversation?sessionURL(conversation):'';
 if(conversation&&!recovered)throw Error('必须指定 Perplexity 的实际会话 URL');
 const session='geo-perplexity-'+randomUUID(),deadline=clock()+timeout*1000;
 const browser=args=>command(profile,['browser','--window','foreground','--session',session,...args]);
 const inspect=step=>browser(['eval','('+inspectPerplexity.toString()+')('+JSON.stringify({step,question,origin,pathPattern:sessionPath.source,answerMode})+')']);
 const until=async(step,message)=>{
  while(clock()<deadline){
   const result=await inspect(step);
   if(result)return result;
   await wait(800);
  }
  throw Error(message);
 };
 let modeApplied=false;
 try{
  await browser(['open',recovered||origin+'/']);
  if(!recovered){
   const unavailable='未找到 Perplexity 的搜索输入框或提交按钮，请检查登录与网页状态';
   await until('fill',unavailable);
   if(answerMode!=='default'){
    const modeRes=await inspect('mode');
    if(modeRes?.toggled)await wait(300);
   }
   await until('ready',unavailable);
   if(answerMode!=='default')modeApplied=(await inspect('verify-mode'))?.applied===true;
   await browser(['click','main button[aria-label="Submit"]:not([disabled])']);
  }
  let previous=null;
  while(clock()<deadline){
   const result=await inspect('read');
   const url=sessionURL(result?.url);
   if(url&&recovered&&url!==recovered)throw Error('Perplexity 会话页面发生跳转，停止采集');
   if(url&&previous?.url===url&&previous.answer===result.answer){
    if(screenshot)await browser(['screenshot',screenshot]);
    return {ok:true,engine:'perplexity',transport:'opencli-visible-dom',collected_at:new Date().toISOString(),
     question,options:{new_conversation:true,recovered_existing:Boolean(recovered)},page:{url},answer:{text:result.answer},
     references:{requested:true,items:result.citations},extraction:{source_surface:'perplexity',complete_marker_verified:true,screenshot,...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:modeApplied}:{})}};
   }
   previous=url?result:null;
   await wait(1000);
  }
  throw Error('未取得与问题匹配的完整 Perplexity 单轮回答，请核对网页');
 }finally{try{await browser(['close']);}catch{}}
}
