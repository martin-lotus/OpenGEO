import {randomUUID} from 'node:crypto';
import {browserCommand} from './dom-capture.mjs';

const origin='https://www.google.com';
const pause=ms=>new Promise(done=>setTimeout(done,ms));

// Use the normal Search results, not AI Mode (udm=50) or a Gemini response.
// Keep Google's language aligned with the task; do not modify the query or location.
export function googleOverviewURL(question,locale='en'){
 const url=new URL('/search',origin);
 url.searchParams.set('q',question);
 url.searchParams.set('hl',locale||'en');
 return url.href;
}

export function matchesGoogleSearch(value,question){
 try{
  const url=new URL(value),norm=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();
  return url.protocol==='https:'&&['www.google.com','google.com'].includes(url.hostname)&&!url.port&&!url.username&&!url.password&&
   url.pathname==='/search'&&url.searchParams.getAll('q').length===1&&norm(url.searchParams.get('q'))===norm(question)&&
   (!url.searchParams.has('udm')||url.searchParams.get('udm')==='0')&&(!url.searchParams.has('tbm')||!url.searchParams.get('tbm'));
 }catch{return false;}
}

// Executed inside a dedicated OpenCLI tab. The December 2026 live layout uses
// data-dvz-sf=aio + main-col. Retain the older Kevs9/Y3BBE layout as a fallback,
// but never read general Search results as an AI Overview.
export function inspectGoogleOverview({question,matchSource,allowExpand}){
 const matches=matchSource; // caller supplies the standalone query matcher
 if(!matches(location.href,question)){
  if(/(^|\.)google\.com$/.test(location.hostname)&&location.pathname.startsWith('/sorry'))throw Error('Google requires verification. Complete it manually in Chrome before starting a new sample.');
  if(location.hostname==='consent.google.com')throw Error('Google requires consent. Complete it manually in Chrome before starting a new sample.');
  throw Error('Google Search navigated away from the requested query.');
 }
 const visible=el=>Boolean(el?.getClientRects().length)&&!el.closest('[hidden],[aria-hidden="true"]')&&
  (typeof getComputedStyle!=='function'||(getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).opacity!=='0'));
 const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();
 const headings=/^(AI Overview|AI Overviews|Обзор от ИИ|Обзор ИИ|Ответ от ИИ|Vista creada con IA|Vista general creada por IA|Resumen de IA|Visión general de IA|Aperçu IA|Aperçu de l’IA|Aperçu de l'IA|Übersicht mit KI|KI-Übersicht|Visão geral criada por IA|Visão geral de IA|Panoramica AI|AI による概要|AI による回答|AI 개요|AI 摘要|AI 概览)$/i;
 const heading=[...document.querySelectorAll('h1,h2,[role="heading"],.Fzsovc,.YzCcne,[aria-label]')]
  .find(el=>visible(el)&&headings.test(norm(el.getAttribute('aria-label')||el.innerText)));
 const modern=[...document.querySelectorAll('[data-dvz-sf="aio"]')].find(visible);
 const explicit=[...document.querySelectorAll('[data-attrid="ai_overview"],[data-attrid="AI_OVERVIEW"]')].find(visible);
 let scope=modern||explicit||heading?.closest('.Kevs9');
 if(!scope&&heading){
  // The heading and answer may be siblings in different Google layouts.
  for(let el=heading.parentElement,depth=0;el&&depth<8;el=el.parentElement,depth++){
   if(el.matches('body,main,#search,#rso,#main,#center_col'))break;
   if(el.querySelector('.Y3BBE')){scope=el;break;}
  }
 }
 if(!scope){
  const hasResults=document.readyState==='complete'&&Boolean(document.querySelector('#rso a h3,#rso [data-hveid]'));
  return {state:heading||explicit||!hasResults?'pending':'absent'};
 }
 if([...scope.querySelectorAll('[aria-busy="true"],[role="progressbar"]')].some(visible)||scope.getAttribute('aria-busy')==='true')return {state:'pending'};
 const expandLabel=/^(show more(?: AI Overview)?|show all|read more|see more|ver más|mostrar más|afficher plus|voir plus|mehr anzeigen|показать ещё|показать еще|подробнее|mostrar mais|もっと見る|더보기|展开更多|顯示更多)$/i;
 // In the current layout, the expand control is a sibling outside the AIO turn.
 const controls=[...scope.querySelectorAll('button,[role="button"]')];
 if(modern)for(const el of document.querySelectorAll('[aria-controls][aria-expanded]')){
  const controlled=document.getElementById(el.getAttribute('aria-controls'));
  if(controlled?.contains(scope))controls.push(el);
 }
 const expand=controls.find(el=>el.getAttribute('aria-expanded')==='false'&&
  (expandLabel.test(norm(el.getAttribute('aria-label')||el.innerText))||(modern&&el.getAttribute('aria-controls')==='m-x-content')));
 const legacyExpand=!modern&&controls.find(el=>el.getAttribute('aria-expanded')!=='true'&&visible(el)&&expandLabel.test(norm(el.getAttribute('aria-label')||el.innerText)));
 if(expand||legacyExpand){
  const button=expand||legacyExpand;
  if(!allowExpand||!visible(button))return {state:'pending'};
  button.click();return {state:'expanding'};
 }
 const main=modern?.querySelector('[data-container-id="main-col"]');
 if(modern&&!visible(main))return {state:'pending'};
 // A visible Copy action, or the fully expanded content control, confirms the
 // current response is no longer just the first streamed paragraph.
 const completed=modern&&controls.some(el=>el.getAttribute('aria-expanded')==='true'&&el.getAttribute('aria-controls')==='m-x-content' ||
  visible(el)&&/^(copy text|copy response|copiar texto|copiar respuesta|копировать текст|копировать ответ|copier le texte|text kopieren|テキストをコピー|텍스트 복사)$/i.test(norm(el.getAttribute('aria-label'))));
 if(modern&&!completed)return {state:'pending'};
 const blocks=modern?[main]:[...scope.querySelectorAll('.Y3BBE')].filter(el=>visible(el)&&!el.parentElement?.closest('.Y3BBE')&&!el.closest('li.jydCyd'));
 const paragraphs=[];
 for(const block of blocks){
  const copy=block.cloneNode(true);
  copy.querySelectorAll('style,script,button,[role="button"],[hidden],[aria-hidden="true"],.WTfRgd,.wJwe6c,li.jydCyd,.YfjC6e,[data-rfsp],.xrOenc').forEach(el=>el.remove());
  copy.querySelectorAll('br').forEach(el=>el.replaceWith('\n'));
  copy.querySelectorAll('li,p,div,h1,h2,h3,h4,h5,h6,ul,ol').forEach(el=>el.append('\n'));
  const paragraph=copy.textContent.replace(/\u2060/g,'').split('\n').map(line=>line.trim()).filter(Boolean).join('\n');
  if(paragraph)paragraphs.push(paragraph);
 }
 const answer=paragraphs.join('\n\n').trim();
 if(!answer||/^(generating|thinking|loading|searching|just a moment|an AI Overview is not available|AI Overview is not available|can't generate an AI Overview|try again later)[.!…\s]*$/i.test(answer))return {state:'pending'};
 const citations=[],seen=new Set();
 for(const link of scope.querySelectorAll(modern?'[data-container-id="main-col"] a[href],[data-src-id] a[href]':'.Y3BBE a[href],li.jydCyd a[href],a[data-citation][href]')){
  if(!visible(link))continue;
  let url;try{
   url=new URL(link.href);
   if(['www.google.com','google.com'].includes(url.hostname)&&url.pathname==='/url')url=new URL(url.searchParams.get('url')||url.searchParams.get('q'));
  }catch{continue;}
  // Current Google source cards may provide an opaque /goto redirect instead
  // of a destination URL. Keep the actual clickable href; never guess a URL.
  const googleRedirect=['www.google.com','google.com'].includes(url.hostname)&&url.pathname==='/goto'&&url.searchParams.has('url');
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||(['www.google.com','google.com'].includes(url.hostname)&&!googleRedirect)||seen.has(url.href))continue;
  seen.add(url.href);
  citations.push({url:url.href,title:norm(link.querySelector('.Nn35F')?.innerText||link.innerText||link.getAttribute('aria-label'))||url.hostname});
 }
 return {state:'ready',url:location.href,answer,citations,complete:modern?true:null};
}

export async function collectGoogleOverview({question,locale='en',profile,timeout=180,screenshot,conversation,answerMode='default'},
 {command=browserCommand,wait=pause,clock=Date.now}={}){
 // Search URLs are repeatable queries, not saved conversations. Reopening one
 // can generate a different overview and cannot recover the original sample.
 if(conversation)throw Error('Google AI Overview cannot recover a previous search. Start a new monitoring sample.');
 const session='geo-google-overview-'+randomUUID(),url=googleOverviewURL(question,locale),deadline=clock()+timeout*1000;
 const browser=args=>command(profile,['browser','--window','foreground','--session',session,...args]);
 const inspect=()=>browser(['eval','('+inspectGoogleOverview.toString()+')({question:'+JSON.stringify(question)+',allowExpand:'+JSON.stringify(!expanded)+',matchSource:('+matchesGoogleSearch.toString()+')})']);
 let previous='',stable=0,absentSince=null,expanded=false,lastState='';
 try{
  await browser(['open',url]);
  while(clock()<deadline){
   const result=await inspect();
   lastState=result?.state;
   if(lastState==='expanding'){
    expanded=true;
   }
   if(lastState==='absent'){
    absentSince??=clock();
    if(clock()-absentSince>=18000)throw Error('No Google AI Overview appeared for this search. Ordinary search results are not AI answers.');
   }else absentSince=null;
   if(lastState==='ready'&&result.answer?.trim()&&matchesGoogleSearch(result.url,question)){
    // The overview may stream or load sources asynchronously. Wait for the
    // answer AND source URLs to remain stable across three observations.
    const signature=JSON.stringify([result.answer,result.citations]);
    stable=signature===previous?stable+1:1;
    previous=signature;
    if(stable>=3){
     if(screenshot)await browser(['screenshot',screenshot]);
     return {ok:true,engine:'google-ai-overview',transport:'opencli-visible-dom',collected_at:new Date().toISOString(),question,search:true,
      options:{new_conversation:true,search:true},page:{url},answer:{text:result.answer},
      references:{requested:true,items:result.citations,verified:true},
      extraction:{source_surface:'google-ai-overview',question_matched:true,overview_observed:true,complete_marker_verified:result.complete??null,screenshot,...(answerMode!=='default'?{answer_mode_requested:answerMode,answer_mode_applied:false}:{})}};
    }
   }else{previous='';stable=0;}
   await wait(1200);
  }
  throw Error(lastState==='absent'?'No Google AI Overview appeared for this search. Ordinary search results are not AI answers.':'Google AI Overview was not fully available or its layout could not be verified. Check Google Search in Chrome.');
 }finally{try{await browser(['close']);}catch{}}
}
