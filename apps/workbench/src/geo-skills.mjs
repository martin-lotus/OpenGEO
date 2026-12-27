import {cleanMethodology,cleanEditorialInstructions} from './geo-skills/methodology.mjs';
import {readFileSync} from 'node:fs';
import * as C from './core.mjs';
const root=new URL('./geo-skills/upstream/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('./geo-skills/manifest.json',import.meta.url),'utf8'));
const titles=['深度意图研究','品牌知识库构建','标题优化','行业科普','产品对比','旧文轻量优化','旧文深度改造'];
const upgraded=manifest.skills.slice(2);
const currentMethodVersion='2.4.0';
const qualityChecker=new URL('./writing/article-quality.mjs',import.meta.url);
function methodUrl(id,version){return new URL('./geo-skills/methods/'+(version===currentMethodVersion&&(upgraded.includes(id)||id==='article-quality')?'v2.4.0/':'')+id+'.md',import.meta.url);}
function methodIds(pack){return [...pack.ids,...(pack.method_version===currentMethodVersion?['article-quality']:[])];}
export const skillCatalog=()=>manifest.skills.map((id,i)=>({id,name:titles[i],source:manifest.source,files:Object.keys(manifest.files).filter(p=>p.startsWith('skills/'+id+'/')).length,requires_original:['yao-geo-article-friendly','yao-geo-content-refiner'].includes(id)}));
function paths(ids){C.need(Array.isArray(ids)&&ids.length>0&&ids.every(id=>manifest.skills.includes(id)),'技能不存在');return Object.keys(manifest.files).filter(p=>ids.some(id=>p.startsWith('skills/'+id+'/'))||p.startsWith('shared/')||p==='LICENSE');}
export function pinSkills(ids,version=currentMethodVersion){
 const pack={schema_version:1,ids:[...new Set(ids)],files:Object.fromEntries(paths(ids).map(p=>[p,manifest.files[p]]))};
 if(version===currentMethodVersion&&ids.some(id=>upgraded.includes(id))){pack.method_version=version;pack.checker_hash=C.hash(readFileSync(qualityChecker));}
 pack.method_files=Object.fromEntries(methodIds(pack).map(id=>[id,C.hash(readFileSync(methodUrl(id,pack.method_version)))]));
 return pack;
}
export function verifySkills(pack){
 C.need(pack?.schema_version===1,'技能快照版本无效',409);
 const expected=pinSkills(pack.ids,pack.method_version??'legacy');if(!pack.method_files)delete expected.method_files;
 C.need(C.enc(pack)===C.enc(expected),'技能包已改版，请重新准备任务',409);
 for(const [p,digest] of Object.entries(pack.files))C.need(C.hash(readFileSync(new URL(p,root)))===digest,'技能原文校验失败：'+p,409);
 return pack;
}
export function archivedSkillText(pack){
 verifySkills(pack);
 return Object.keys(pack.files).filter(p=>p.endsWith('.md')&&!p.includes('/examples/')&&!p.includes('/hubspot-demo/')&&!p.includes('/assets/')).map(p=>'\n\n===== 上游完整原文：'+p+' =====\n'+readFileSync(new URL(p,root),'utf8')).join('');
}
export function skillText(pack){
 verifySkills(pack);
 return methodIds(pack).map(id=>'\n\n===== 工作台内容方法 =====\n'+readFileSync(methodUrl(id,pack.method_version),'utf8')).join('');
}
export const writingSkills=(genre,version=currentMethodVersion)=>pinSkills(['yao-geo-title-optimizer',...(genre==='explainer'?['yao-geo-explainer-builder']:genre==='comparison'?['yao-geo-comparison-builder']:[])],version);
export const articleQualityStandard=()=>readFileSync(methodUrl('article-quality',currentMethodVersion),'utf8');
export const adapter='按本次目标与页面契约生成内容和结构化数据。正文使用Markdown，辅助字段用于页面展示、选择与采纳。';
export function snapshotSkillFiles(pack,put){
 verifySkills(pack);const files=[];
 const entries=[...methodIds(pack).map(id=>({source:'methods/'+id+'.md',url:methodUrl(id,pack.method_version)})),...(pack.checker_hash?[{source:'methods/article-quality.mjs',url:qualityChecker}]:[]),{source:'LICENSE',url:new URL('LICENSE',root)}];
 for(const {source,url} of entries)files.push({...put(source,readFileSync(url)),source});
 return files;
}
export function skillRoutes(s,u,p,m,b){
 if(p==='/api/geo-skills'&&m==='GET')return {skills:skillCatalog(),source:manifest.source,snapshot_date:manifest.snapshot_date};
 const match=p.match(/^\/api\/geo-skills\/([a-z-]+)$/);
 if(match&&m==='GET'){const item=skillCatalog().find(x=>x.id===match[1]);C.need(item,'技能不存在',404);const pack=pinSkills([item.id]);return {...item,pack,text:archivedSkillText(pack)};}
 if(p==='/api/geo-skills/tasks'&&m==='POST'){
  C.edit(u);const item=skillCatalog().find(x=>x.id===b.skill_id);C.need(item,'技能不存在');const brand=C.row(s,'brands',b.brand_id);
  const brief=C.txt(b.brief,'任务简报',20000),original=C.txt(b.original??'','原文',100000,false);C.need(!item.requires_original||original,'旧文优化必须提供原文');
  const materials=b.materials??[];C.need(Array.isArray(materials)&&materials.length<=30,'来源格式无效');const sources=materials.map(x=>({url:C.url(x.url),excerpt:C.txt(x.excerpt,'实际来源摘录',8000),title:C.txt(x.title??'','来源标题',300,false)}));C.need(sources.every(x=>x.url),'来源URL不能为空');
  const facts=C.currentFacts(s).filter(f=>f.brand_id===brand.id&&f.verification==='verified'&&f.public_allowed).map(f=>({id:f.id,version:f.current_version,statement:f.statement}));
  const input={skill_workflow:true,skill_id:item.id,geo_skills:pinSkills([item.id]),brand_id:brand.id,brand:{name:brand.name,website:brand.website,description:brand.description},brief,original,materials:sources,public_facts:facts};
  // Dedicated proposals use manual tasks; never insert generated facts/questions as verified business records.
  if(b.idem_key){const old=s.get('SELECT * FROM tasks WHERE idem_key=?',b.idem_key);if(old){const previous=C.dec(old.input_json);C.need(old.created_by===u.id&&old.input_json===C.enc({...input,geo_skills:previous.geo_skills}),'幂等键已用于其他任务或输入已变化',409);return {id:old.id,duplicate:true};}}
  return C.createTask(s,u,{kind:'manual',title:item.name+' · '+brand.name,input,idem_key:b.idem_key??C.id()});
 }
}
export function intentSkillClient(client){
 if(!client)return client;
 return {...client,generate:(messages,options)=>client.generate(messages.map((m,i)=>i===0&&m.role==='system'?{...m,content:skillText(pinSkills(['yao-geo-intent-miner']))+'\n'+adapter+'\n当前是工作台词库/候选任务；输出字段、数量、词槽来源与品牌限制严格服从以下本任务契约。\n'+m.content}:m),options)};
}

// Product-facing methodology omits package routing metadata; immutable attributed source files remain intact.
export function writingMethodText(pack){return cleanMethodology(skillText(pack));}
