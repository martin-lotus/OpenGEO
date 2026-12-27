import {randomUUID} from 'node:crypto';
import {browserCommand} from './dom-capture.mjs';

export function validateGrokConversation(value){
 const u=new URL(value);
 if(u.origin!=='https://grok.com'||u.username||u.password||u.search||u.hash||!/^\/c\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(u.pathname))throw Error('必须指定 Grok 的实际会话 URL');
 return u.href;
}

// Message markers are shared with OpenCLI; current Grok uses a copy-response
// action and data-response-markdown instead of the older action-buttons class.
export function visibleGrokConversation(){
 const users=document.querySelectorAll('[data-testid="user-message"]'),bots=document.querySelectorAll('[data-testid="assistant-message"]');
 if(users.length!==1||bots.length!==1)return null;
 const bot=bots[0],turn=bot.closest('[id^="response-"]');
 const complete=turn?.querySelector('button[aria-label="Copy response"],button[aria-label="复制回答"],button[aria-label="复制回复"],.action-buttons button');
 if(!complete||document.querySelector('button[aria-label="Stop generating"],button[aria-label="Stop streaming"],button[aria-label="停止生成"]'))return null;
 const markdown=bot.querySelector('[data-response-markdown]');
 const body=markdown?markdown.querySelector('[data-streamdown-chat-markdown]'):bot,user=users[0].querySelector('[data-bubble-text]')||users[0];
 // During hydration Grok exposes raw markdown in a hidden fallback. Wait for
 // the rendered answer so screenshots and links refer to the same visible DOM.
 if(!body?.getClientRects().length||!body.innerText?.trim()||document.hidden)return null;
 const clean=node=>{
  const clone=node.cloneNode(true);
  clone.querySelectorAll('.sr-only,.thinking-container,.action-buttons,[data-no-copy],[data-testid="conversation-trace-slot"],[data-testid="response-footer-actions"],[data-testid="user-message-actions"],button').forEach(n=>n.remove());
  const holder=document.createElement('div');holder.setAttribute('aria-hidden','true');
  holder.style.cssText='position:fixed;left:-99999px;top:0;width:800px;';holder.appendChild(clone);document.body.appendChild(holder);
  try{return (clone.innerText||clone.textContent||'').trim();}finally{holder.remove();}
 };
 return {url:location.href,question:clean(user),text:clean(body),items:[...body.querySelectorAll('a[href]')]
  .filter(a=>['http:','https:'].includes(a.protocol)&&a.origin!==location.origin)
  .map(a=>({url:a.href,title:a.innerText}))};
}

export async function collectGrokChat({question,profile,timeout=300,screenshot,conversation,answerMode='default'},
 {command=browserCommand,pause=ms=>new Promise(done=>setTimeout(done,ms)),clock=()=>Date.now()}={}){
 const run=args=>command(profile,args),deadline=clock()+timeout*1000;
 // Grok adds a response ID query to newly created tabs. Open the canonical
 // conversation and verify its question below; recovery input remains strict.
 const valid=value=>{try{const u=new URL(value);u.search='';u.hash='';return validateGrokConversation(u.href);}catch{return '';}};
 const urls=async()=>(await run(['browser','chrome','call','tabs.query',JSON.stringify([{url:'https://grok.com/c/*'}])])).map(t=>valid(t.url)).filter(Boolean);
 let url=conversation?validateGrokConversation(conversation):'';
 if(!url){
  const before=new Set(await urls());
  // Send once; use the completed DOM below rather than ask's possible partial result.
  let sendError;
  try{await run(['grok','send',question,'--new','true','--format','json']);}catch(error){sendError=error;}
  while(!url&&clock()<deadline){
   const fresh=[...new Set((await urls()).filter(value=>!before.has(value)))];
   if(fresh.length>1)throw Error('无法确定唯一的新 Grok 会话');
   url=fresh[0]||'';if(!url)await pause(700);
  }
  if(!url)throw Error('未取得本轮 Grok 会话地址，请核对网页，不会自动重发'+(sendError?'：'+sendError.message:''));
 }
 const session='geo-grok-'+randomUUID(),browser=args=>run(['browser','--window','foreground','--session',session,...args]);
 const normalize=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim();
 try{
  await browser(['open',url]);let previous='';
  while(clock()<deadline){
   const row=await browser(['eval','('+visibleGrokConversation.toString()+')()']);
   if(row?.url&&valid(row.url)!==url)throw Error('Grok 会话页面发生跳转，停止采集');
   if(row&&normalize(row.question)===normalize(question)&&row.text?.trim()){
    if(previous===row.text){
     if(screenshot)await browser(['screenshot',screenshot]);
     return {ok:true,engine:'grok',transport:'opencli-visible-dom',collected_at:new Date().toISOString(),question,
      options:{new_conversation:true,recovered_existing:Boolean(conversation)},page:{url},answer:{text:row.text.trim()},
      references:{requested:true,items:row.items},extraction:{source_surface:'grok',complete_marker_verified:true,screenshot,...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:false}:{})}};
    }
    previous=row.text;
   }else previous='';
   await pause(1000);
  }
  throw Error('未取得与问题匹配的完整 Grok 单轮回答，请核对网页，不会自动重发');
 }finally{try{await browser(['close']);}catch{}}
}
