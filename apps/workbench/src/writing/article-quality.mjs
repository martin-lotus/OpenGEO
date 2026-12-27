// GEO editorial checks adapted from Yao GEO Skills, 2026-12-16 (MIT).
// Source: https://github.com/yaojingang/yao-geo-skills. These checks measure text features.
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const qualityVersion='2.4.0';
const normalized=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const visible=value=>String(value??'').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/[*_`~]/g,'');
const units=value=>[...visible(value).replace(/\s/g,'')].length;
function bigrams(value){const letters=[...value];return new Set(letters.slice(0,-1).map((letter,index)=>letter+letters[index+1]));}
function overlap(a,b){return [...a].filter(value=>b.has(value)).length;}
export function titleSimilarity(left,right){
 const a=normalized(left),b=normalized(right);
 if(!a||!b)return 0;
 if(a===b)return 1;
 const x=bigrams(a),y=bigrams(b);
 return x.size&&y.size?2*overlap(x,y)/(x.size+y.size):0;
}
export function similarTitles(title,history=[]){
 const key=normalized(title);
 return [...new Set(history)].filter(value=>typeof value==='string'&&value.trim()).map(value=>({title:value,similarity:titleSimilarity(title,value),exact:Boolean(key)&&key===normalized(value)})).filter(match=>match.exact||match.similarity>=0.72).sort((a,b)=>b.similarity-a.similarity).slice(0,5).map(match=>({...match,similarity:Math.round(match.similarity*100)}));
}
const numberPattern=/(?:[¥￥$€]\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:%|％|倍|项|类|步|个|条|家|年|月|周|天|小时|分钟|秒|元|万|亿|次|人|处|USD|CNY))/giu;
const answerCue=/(?:是指|定义为|是一[种款套]|主要用于|适用于|适合|核心|建议|可以|需要|应当|因此|结论|先.{1,30}再|相比|差异|关键|步骤|\d+(?:\.\d+)?\s*(?:%|项|类|步|个|家|元|人|天))/u;
const hypeWords=['行业第一','全网最强','绝对领先','保证收录','必定推荐','100%保证','稳赚','最安全','唯一权威'];

function inspectMarkdown(body){
 const headings=[],blocks=[];
 let section=null,faqLevel=0,paragraph=[],isCode=false,table=false,steps=false,blockquote=false;
 function add(text,kind){blocks.push({text,kind,faq:faqLevel>0,heading:section?.text??'',first:section?.first??false});if(section)section.first=false;}
 function flush(){if(paragraph.length){add(paragraph.join(' '),'paragraph');paragraph=[];}}
 for(const line of String(body??'').split(/\r?\n/)){
  const trimmed=line.trim();
  if(/^\s*(?:```|~~~)/.test(line)){flush();isCode=!isCode;continue;}
  if(isCode)continue;
  const h=/^(#{1,6})\s+(.+)$/.exec(trimmed);
  if(h){flush();const level=h[1].length,text=h[2].trim();headings.push({level,text});if(faqLevel&&level<=faqLevel)faqLevel=0;if(/FAQ|常见问题|答疑|高频问答/i.test(text)&&level>=2)faqLevel=level;section={text,first:true};continue;}
  if(!trimmed){flush();continue;}
  if(/^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed)){flush();table=true;continue;}
  if(/^\|.+\|$/.test(trimmed)){flush();add(trimmed.replace(/\|/g,' '),'table');continue;}
  if(/^(?:\d+[.)]\s+|\d+、\s*)/.test(trimmed)){flush();steps=true;add(trimmed.replace(/^(?:\d+[.)]\s+|\d+、\s*)/,''),'list');continue;}
  if(/^[-+*]\s+/.test(trimmed)){flush();add(trimmed.replace(/^[-+*]\s+/,''),'list');continue;}
  if(/^>/.test(trimmed)){flush();blockquote=true;add(trimmed.replace(/^>\s*/,''),'quote');continue;}
  paragraph.push(trimmed);
 }
 flush();return {headings,blocks,table,steps,blockquote};
}

export function evaluateArticle({title='',body='',question='',genre='',title_history=[]}={}){
 const {headings,blocks,table,steps,blockquote}=inspectMarkdown(body),h1=headings.filter(h=>h.level===1),paragraphs=blocks.filter(block=>block.kind==='paragraph');
 const actualTitle=title||h1[0]?.text||'';
 const prose=paragraphs.map(p=>p.text).join('\n'),bodyText=blocks.map(p=>p.text).join('\n');
 const length=units(bodyText),count=paragraphs.length;
 const ready=paragraphs.filter(p=>units(p.text)>=25&&units(p.text)<=200&&(answerCue.test(p.text)||(p.first&&/[？?]$/.test(p.heading)))).length;
 const sentences=prose.split(/[。！？!?\n]+/u).filter(s=>s.trim());
 const mean=sentences.length?Math.round(sentences.reduce((total,s)=>total+units(s),0)/sentences.length):0;
 const faq=length?Math.round(100*blocks.filter(p=>p.faq).reduce((total,p)=>total+units(p.text),0)/length):null;
 const duplicates=similarTitles(actualTitle,title_history),issues=[];
 const add=(code,message)=>issues.push({code,message});
 const titleLength=units(actualTitle),readiness=count?Math.round(100*ready/count):null;
 const alignment=question?Math.round(titleSimilarity(actualTitle,question)*100):null;
 const lead=blocks[0]?.text??'';
 if(titleLength<20||titleLength>32)add('title_length','标题建议约20–32字，以清晰回答问题为先。');
 if(h1.length>1)add('heading_count','正文有多个一级标题，请保留一个主标题。');
 if(h1.length===1&&normalized(h1[0].text)!==normalized(actualTitle))add('heading_mismatch','文章标题与正文一级标题不一致，请核对。');
 if(duplicates.length)add('title_duplicate','已有相同或高度相似标题，请检查内容角度是否有增量。');
 if(alignment!==null&&alignment<25)add('title_alignment','标题与客户问题的文字重合较少，请核对实际意图。');
 if(!lead||!answerCue.test(lead))add('lead','检查首段是否直接给出问题答案与主体。');
 if(readiness!==null&&readiness<60)add('paragraph_readiness','部分段落可补充独立结论、主体或证据，使段落单独阅读时仍然完整。');
 if(mean>45)add('sentence_length','平均句长偏长，可拆分复杂句。');
 if(faq!==null&&faq>25&&genre&&genre!=='faq')add('faq_share','FAQ篇幅超过普通长文参考比例，请检查其是否重复正文。');
 if(genre==='comparison'&&!table)add('comparison_table','核对是否需要同口径对比表。');
 if(genre==='scenario'&&!steps)add('ordered_steps','核对是否可用编号步骤说明实操流程。');
 const hype=hypeWords.filter(word=>bodyText.includes(word)||actualTitle.includes(word));
 if(hype.length)add('promotional_terms','核对绝对化表达及其证据：'+hype.join('、')+'。');
 const numbers=[...bodyText.matchAll(numberPattern)].length;
 return {version:qualityVersion,metrics:{title_length:titleLength,body_length:length,paragraph_count:count,ready_paragraphs:ready,paragraph_ready_rate:readiness,average_sentence_length:mean,number_count:numbers,number_density:length?Math.round(numbers*10000/length)/10:null,faq_share:faq,heading_count:headings.length,comparison_table:table,ordered_steps:steps,blockquote,title_question_overlap:alignment},duplicates,issues};
}

// Shared CLI for local writing clients; read the job's data and the finished draft.
if(process.argv[1]&&existsSync(process.argv[1])&&pathToFileURL(realpathSync(process.argv[1])).href===import.meta.url){
 const [dataPath,draftPath,historyPath]=process.argv.slice(2);
 if(!dataPath||!draftPath){console.error('用法：node article-quality.mjs <data.json> <draft.json 或 draft.md>');process.exitCode=1;}
 else{
  const data=JSON.parse(readFileSync(dataPath,'utf8')),raw=readFileSync(draftPath,'utf8');
  const draft=draftPath.endsWith('.json')?JSON.parse(raw):{body:raw};
  const history=historyPath?JSON.parse(readFileSync(historyPath,'utf8')):data.title_history;
  const common={question:data.question,genre:data.genre??data.writing_template?.genre?.id,title_history:history};
  const result=Array.isArray(draft.proposal?.titles)?{version:qualityVersion,titles:draft.proposal.titles.map(item=>({title:item.title,duplicates:similarTitles(item.title,history)}))}:evaluateArticle({...common,...(draft.proposal??draft)});
  console.log(JSON.stringify(result,null,2));
 }
}
