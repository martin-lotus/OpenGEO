import {randomUUID} from 'node:crypto';
import {browserCommand} from './dom-capture.mjs';
import {collectGoogleOverview} from './google-overview.mjs';
import {collectGrokChat} from './grok-chat.mjs';
import {collectPerplexityChat} from './perplexity-chat.mjs';
import {collectCopilotChat} from './copilot-chat.mjs';

const sites={
 gemini:{host:'gemini.google.com',path:/^\/app\/[a-z0-9-]+$/i,body:'.model-response-text'},
 claude:{host:'claude.ai',path:/^\/chat\/[a-f0-9-]+$/i,body:'[data-testid="assistant-message"] .standard-markdown'}
};
const normalize=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();

export async function collectNativeChat({platform,locale,question,profile,timeout,screenshot,conversation,answerMode='default'}){
 if(platform==='google-ai-overview')return collectGoogleOverview({question,locale,profile,timeout,screenshot,conversation,answerMode});
 if(platform==='grok')return collectGrokChat({question,profile,timeout,screenshot,conversation,answerMode});
 if(platform==='perplexity')return collectPerplexityChat({question,profile,timeout,screenshot,conversation,answerMode});
 if(platform==='copilot')return collectCopilotChat({question,profile,timeout,screenshot,conversation,answerMode});
 const site=sites[platform],origin='https://'+site.host;
 const run=(args,ms)=>browserCommand(profile,args,ms);
 const valid=url=>{try{const u=new URL(url);return u.origin===origin&&!u.username&&!u.password&&!u.search&&!u.hash&&site.path.test(u.pathname);}catch{return false;}};
 const urls=async()=>(await run(['browser','chrome','call','tabs.query',JSON.stringify([{url:origin+'/*'}])])).map(t=>t.url).filter(valid);
 let turns,url='';
 if(platform==='claude'){
  if(conversation&&!valid(conversation))throw Error('会话地址与平台不符');
  url=conversation||'';
  const deadline=Date.now()+timeout*1000;
  if(!url){
   const before=new Set(await urls());
   await run(['claude','send',question,'--new','true','--format','json']);
   while(!url&&Date.now()<deadline){
    const fresh=[...new Set((await urls()).filter(x=>!before.has(x)))];
    if(fresh.length>1)throw Error('无法确定唯一的新 Claude 会话');
    url=fresh[0]||'';if(!url)await new Promise(r=>setTimeout(r,700));
   }
   if(!url)throw Error('未取得本轮 Claude 会话地址');
  }
  const session='geo-claude-'+randomUUID(),browser=args=>run(['browser','--window','foreground','--session',session,...args]);
  try{
   await browser(['open',url]);
   let previous='';
   while(Date.now()<deadline){
    const row=await browser(['eval',`(()=>{const users=document.querySelectorAll('[data-testid="user-message"]'),bots=document.querySelectorAll('[data-testid="assistant-message"]');const body=bots[0]?.querySelector('.standard-markdown');if(users.length!==1||bots.length!==1||!body||!bots[0].querySelector('[data-testid="action-bar-copy"]')||document.querySelector('[data-testid="stop-button"]'))return null;return {url:location.href,question:users[0].innerText,text:body.innerText,items:[...body.querySelectorAll('a[href]')].filter(a=>['http:','https:'].includes(a.protocol)&&a.origin!==location.origin).map(a=>({url:a.href,title:a.innerText}))};})()`]);
    if(row?.url===url&&normalize(row.question)===normalize(question)&&row.text?.trim()){
     if(previous===row.text){
      if(screenshot)await browser(['screenshot',screenshot]);
      return {ok:true,engine:platform,transport:'opencli-web',collected_at:new Date().toISOString(),question,options:{new_conversation:true,recovered_existing:Boolean(conversation)},page:{url},answer:{text:row.text.trim()},references:{requested:true,items:row.items},extraction:{source_surface:platform,screenshot,...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:false}:{})}};
     }
     previous=row.text;
    }else previous='';
    await new Promise(r=>setTimeout(r,1000));
   }
   throw Error('未取得与问题匹配的完整 Claude 回答');
  }finally{try{await browser(['close']);}catch{}}
 }
 if(conversation){
  if(!valid(conversation))throw Error('会话地址与平台不符');
  url=conversation;turns=await run([platform,'detail',new URL(url).pathname.split('/').pop(),'--format','json']);
 }else{
  const before=new Set(await urls());
  const reply=await run([platform,'ask',question,'--new','true','--timeout',String(timeout),'--format','json'],(timeout+90)*1000);
  if(!reply[0]?.response?.trim())throw Error('未取得本次网页回答');
  turns=await run([platform,'read','--format','json']);
  const fresh=[...new Set((await urls()).filter(x=>!before.has(x)))];
  if(fresh.length===1)url=fresh[0];
 }
 if(turns.length!==2||turns[0].Role?.toLowerCase()!=='user'||normalize(turns[0].Text)!==normalize(question)||turns[1].Role?.toLowerCase()!=='assistant'||!turns[1].Text?.trim())throw Error('网页未显示与本轮问题匹配的完整单轮回答');
 const answer=turns[1].Text.trim(),items=[];
 let captured=false;
 if(url){
  const session='geo-evidence-'+randomUUID(),browser=args=>run(['browser','--window','foreground','--session',session,...args]);
  try{
   await browser(['open',url]);
   await browser(['wait','selector',site.body]);
   const snapshot=await browser(['eval',`(()=>{const nodes=document.querySelectorAll(${JSON.stringify(site.body)});if(nodes.length!==1)return null;const el=nodes[0];return {url:location.href,text:el.innerText,links:[...el.querySelectorAll('a[href]')].filter(a=>['http:','https:'].includes(a.protocol)&&a.origin!==location.origin).map(a=>({url:a.href,title:a.innerText}))}})()`]);
   if(snapshot?.url===url&&normalize(snapshot.text).includes(normalize(answer))){
    if(screenshot){await browser(['screenshot',screenshot]);captured=true;}
    items.push(...snapshot.links);
   }else url='';
  }catch{url='';}finally{try{await browser(['close']);}catch{}}
 }
 return {ok:true,engine:platform,transport:'opencli-web',collected_at:new Date().toISOString(),question,options:{new_conversation:true,recovered_existing:Boolean(conversation)},page:{url},answer:{text:answer},references:{requested:true,items},extraction:{source_surface:platform,screenshot:captured?screenshot:null,...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:false}:{})}};
}
