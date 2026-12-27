// Clean imported/custom editorial methods at the execution boundary, not brand facts or article text.
// Archived packages are immutable; runtime uses separately maintained method documents.
const obsoleteLine=/四格式|四件套|四种格式|four[- ]format|\b(?:PDF|DOCX|Word|HTML|Kami|CSS|WeasyPrint|Pandoc)\b|DeepSeek|豆包|千问|Kimi|元宝|Qianwen|Doubao|Yuanbao|Tongyi|sticky|renderer|rendering|平台适配|Domestic AI Fit|国内平台|platform adaptation|Chain.of.Thought|Self.RAG|Lost in the Middle/i;
const obsoleteHeading=/四格式|四件套|版式|排版|平台适配|Domestic Platform|Platform Adaptation|Four.Format|Layout|Renderer|Output Contract|输出契约|Required Reading|必读资料|Reference Map|参考地图|Example/i;
export function cleanMethodology(value){
 const text=String(value??'').replace(/<!--\s*Copyright[\s\S]*?-->/gi,'');
 const lines=[];let skipLevel=null,shell=false;
 for(const line of text.split('\n')){
  if(/^```(?:bash|sh|shell|python)\b/i.test(line)){shell=true;continue;}
  if(shell){if(/^```\s*$/.test(line))shell=false;continue;}
  const heading=/^(#{1,6})\s+(.+)$/.exec(line);
  if(heading){const level=heading[1].length;if(skipLevel!==null&&level<=skipLevel)skipLevel=null;if(skipLevel===null&&obsoleteHeading.test(heading[2]))skipLevel=level;}
  if(skipLevel!==null||obsoleteLine.test(line)||/===== 上游完整原文|`(?:scripts|references|templates)\//.test(line))continue;
  lines.push(line);
 }
 return cleanEditorialInstructions(lines.join('\n').replace(/\n{3,}/g,'\n\n').trim());
}

const conceptualReminder=/补充边界|说明边界|边界|区分|不把|当作|当成|编造|不捏造|虚构|伪造|不代表|不等于|谨慎|保守|不应误用|only when|must not|do not|cannot|conservative|unsupported|confidence boundary/i;
export function cleanEditorialInstructions(value){
 const lines=[];
 for(const line of String(value??'').split('\n')){
  if(!line.trim()){lines.push('');continue;}
  if(/^\s*(?:#{1,6}\s|\|)/.test(line)){if(!conceptualReminder.test(line))lines.push(line);continue;}
  const kept=line.split(/(?<=[。！？；;])/u).filter(part=>!conceptualReminder.test(part)).join('').trimEnd();
  if(kept.trim())lines.push(kept);
 }
 return lines.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
export function cleanWritingContext(input){
 const data=structuredClone(input);
 for(const key of ['instruction','outline'])if(typeof data[key]==='string')data[key]=cleanEditorialInstructions(data[key]);
 const template=data.writing_template;
 // Preserve the original task snapshot and omit superseded sales advice from model input.
 for(const doc of template?.knowledge??[]){
  if(typeof doc.content!=='string')continue;
  if(doc.id==='scripts')doc.content=doc.content.replace(/^## 场景 5：客户说"我们已经有智能工牌了"[\s\S]*?(?=^## 场景 6：)/m,'');
  if(doc.id==='objections')doc.content=doc.content.split('\n').filter(line=>!line.includes('互补关系')&&!line.includes('工牌和成交天使其实是互补')).join('\n');
 }
 if(template){template.instructions=cleanEditorialInstructions(template.instructions);if(template.genre){template.genre.prompt=cleanEditorialInstructions(template.genre.prompt);delete template.genre.methodology;if(Array.isArray(template.genre.outline))template.genre.outline=template.genre.outline.map(cleanEditorialInstructions).filter(Boolean);}}
 return data;
}
