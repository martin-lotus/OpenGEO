import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
const execute=promisify(execFile),bin=fileURLToPath(new URL('./bin/opencli',import.meta.url));
export async function browserCommand(profile,args,timeout=60000){
 const {stdout}=await execute(process.execPath,[bin,...(profile?['--profile',profile]:[]),...args],{timeout,maxBuffer:20_000_000});return JSON.parse(stdout);
}
export async function siteTabs(platform,profile){
 const urls=platform==='doubao'?['https://*.doubao.com/chat*','https://doubao.com/chat*']:['https://chatgpt.com/c/*'];
 return browserCommand(profile,['browser','chrome','call','tabs.query',JSON.stringify([{url:urls}])]);
}
export function validateConversation(platform,url){
 const u=new URL(url),allowed=platform==='doubao'?['www.doubao.com','doubao.com']:['chatgpt.com'];
 if(u.protocol!=='https:'||!allowed.includes(u.hostname)||u.username||u.password||u.search||u.hash||!(platform==='doubao'?/^\/chat\/\d+$/:/^\/c\/[a-f0-9-]+$/).test(u.pathname))throw Error('必须指定对应平台的实际会话 URL');
 return u.href;
}
// The selectors below were observed on the real Dec 2026 pages, rather than inferred from fixtures.
export function visibleConversation({platform,question}){
 const text=e=>(e?.innerText||'').trim(),norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').trim();
 let users=[],scope,complete=false;
 if(platform==='doubao'){
  users=[...document.querySelectorAll('[data-testid="send_message"] [data-testid="message_text_content"]')];
  scope=[...document.querySelectorAll('[data-testid="receive_message"] [data-testid="message_text_content"]')].at(-1);
  complete=Boolean(scope?.closest('[data-testid="union_message"]')?.querySelector('[data-testid="message_action_bar"]'));
 }else{
  users=[...document.querySelectorAll('[data-conversation-role="user"]')];
  scope=[...document.querySelectorAll('[data-chatgpt-assistant-response][data-final-response]')].at(-1)
   ||[...document.querySelectorAll('[data-message-author-role="assistant"]')].at(-1);
  complete=scope?.closest('[data-talvt-turn-state]')?.getAttribute('data-talvt-turn-state')==='complete';
 }
 const lastUser=users.at(-1),userScope=platform==='doubao'?lastUser:lastUser?.parentElement;
 const matched=users.length===1&&norm(text(userScope)).includes(norm(question));
 if(!scope||!matched)return {ready:false,reason:'等待本次单轮问题和对应回答渲染',users:users.length,url:location.href};
 const copy=scope.cloneNode(true);copy.querySelectorAll('h4[data-conversation-role],button').forEach(n=>n.remove());
 const answer=text(copy);
 const statusOnly=/^(正在工作中|正在工作|正在思考|思考中|正在生成|生成中|搜索中|正在搜索)[。.!！…\s]*$/.test(answer);
 const stop=[...document.querySelectorAll('button')].some(b=>/^(停止生成|停止回答|Stop generating|Stop streaming)$/i.test(b.getAttribute('aria-label')||text(b))&&b.getClientRects().length);
 const items=[],seen=new Set();
 for(const a of scope.querySelectorAll('a[href]')){
  let u;try{u=new URL(a.href);}catch{continue;}
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password)continue;
  if(['chatgpt.com','www.doubao.com','doubao.com'].includes(u.hostname))continue;
  const original=u.href;
  if(u.hostname==='link.wtturl.cn'&&u.searchParams.has('target')){try{const target=new URL(u.searchParams.get('target'));if(['http:','https:'].includes(target.protocol)&&!target.username&&!target.password)u=target;}catch{}}
  if(seen.has(u.href))continue;seen.add(u.href);
  items.push({url:u.href,raw_url:original,title:text(a)||a.getAttribute('aria-label')||u.hostname,source:u.hostname,domain:u.hostname,source_position:'visible_answer_link'});
 }
 return {ready:complete&&!stop&&!statusOnly&&answer.length>0,reason:statusOnly?'只有生成状态文字':!complete?'等待最终回答完成标记':'',url:location.href,title:document.title,answer,answer_html:copy.innerHTML,question:text(userScope),user_count:users.length,items};
}
export async function captureConversation({platform,url,question,profile='',timeout=180,recovered=false,screenshot=''}){
 if(!['doubao','chatgpt'].includes(platform))throw Error('DOM capture does not run DeepSeek');
 url=validateConversation(platform,url);const session='geogzt-evidence-'+randomBytes(6).toString('hex');
 try{
  await browserCommand(profile,['browser','--session',session,'open',url]);
  const deadline=Date.now()+timeout*1000;let last='',stable=0,observed;
  while(Date.now()<deadline){
   observed=await browserCommand(profile,['browser','--session',session,'eval','('+visibleConversation.toString()+')('+JSON.stringify({platform,question})+')']);
   if(observed.url!==url)throw Error('会话页面发生跳转，停止采集');
   if(observed.ready){stable=observed.answer===last?stable+1:1;last=observed.answer;if(stable>=2)break;}else stable=0;
   await new Promise(done=>setTimeout(done,1000));
  }
  if(!observed?.ready||stable<2)throw Error('未取得匹配问题的完整单轮回答：'+(observed?.reason??'超时'));
  if(screenshot)await browserCommand(profile,['browser','--session',session,'screenshot',screenshot]);
  return {ok:true,engine:platform,transport:'opencli-visible-dom-v1',collected_at:new Date().toISOString(),question,
   options:{search:true,new_conversation:true,capture_current:false,recovered_existing:recovered},
   page:{url:observed.url,title:observed.title,conversation_id:new URL(url).pathname.split('/').at(-1)},
   answer:{text:observed.answer,html:observed.answer_html},
   references:{requested:true,count:observed.items.length,items:observed.items,verified:true,note:'只采集本次完整回答中的可见链接，未声明引用浮层全部覆盖'},
   extraction:{user_count:observed.user_count,question_matched:true,complete_marker_verified:true,source_surface:platform==='doubao'&&observed.title.includes('豆包工作')?'doubao-work':platform,screenshot}};
 }finally{
  try{await browserCommand(profile,['browser','--session',session,'close']);}catch{}
 }
}
