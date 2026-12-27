const agents = ['OAI-SearchBot','GPTBot','ChatGPT-User','Claude-SearchBot','ClaudeBot','PerplexityBot','Googlebot','Bingbot','Baiduspider','Bytespider','Sogou web spider','YisouSpider','360Spider'];

function robotGroups(body) {
 const groups=[];let group=null;
 for(const raw of body.split(/\r?\n/)) {
  const line=raw.split('#')[0].trim();
  const colon=line.indexOf(':');if(colon<0)continue;
  const field=line.slice(0,colon).trim().toLowerCase(), value=line.slice(colon+1).trim();
  if(field==='user-agent'&&value) {
   if(!group||group.hasRules){group={agents:[],rules:[],hasRules:false};groups.push(group);}
   group.agents.push(value.toLowerCase());
  } else if(group&&['allow','disallow'].includes(field)) {
   group.hasRules=true;
   if(value)group.rules.push({field,value});
  }
 }
 return groups;
}
function matchesRule(pattern, path) {
 const anchored=pattern.endsWith('$');
 const parts=(anchored?pattern.slice(0,-1):pattern).split('*');
 if(!path.startsWith(parts[0]))return false;
 let position=parts[0].length;
 for(let i=1;i<parts.length;i++) {
  const last=i===parts.length-1;
  if(last&&anchored)return path.endsWith(parts[i])&&path.length-parts[i].length>=position;
  const found=path.indexOf(parts[i],position);if(found<0)return false;
  position=found+parts[i].length;
 }
 return !anchored||position===path.length;
}
export function robotsDecisions(body, url) {
 const groups=robotGroups(body), target=new URL(url), path=target.pathname+target.search;
 return agents.map(agent=>{
  const name=agent.toLowerCase();
  const specific=groups.filter(g=>g.agents.includes(name));
  const applicable=specific.length?specific:groups.filter(g=>g.agents.includes('*'));
  const matching=applicable.flatMap(g=>g.rules).filter(rule=>matchesRule(rule.value,path));
  // Longer matching rule wins. Allow wins ties.
  const length=rule=>rule.value.replace(/[*$]/g,'').length;
  matching.sort((a,b)=>length(b)-length(a)||Number(b.field==='allow')-Number(a.field==='allow'));
  const rule=matching[0];
  return {agent,status:rule?.field==='disallow'?'blocked':'allowed',rule:rule?`${rule.field}: ${rule.value.slice(0,300)}`:'未匹配限制规则'};
 });
}
async function resource(fetcher, url) {
 try {
  const result=await fetcher(url,{maxBytes:500_000,timeout:8000});
  return {url:result.url,status:result.status,body:result.body,content_type:result.contentType,error:''};
 } catch(error) {return {url,status:null,body:'',content_type:'',error:error.message};}
}
function resourceState(value, valid) {
 if(value.status===404||value.status===410)return 'missing';
 if(value.status!==200)return 'unknown';
 return valid?'found':'invalid';
}
function summary(result, state, extra={}) {
 return {url:result.url,http_status:result.status,status:state,error:result.error,...extra};
}
const htmlLike = body => /<\s*(?:!doctype\s+html|html|head|body)\b/i.test(body.slice(0,4096));
function absolute(value) {
 try {
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return '';
  url.hash='';
  return url.href;
 }catch{return '';}
}
function parseMap(file){
 const xml=file.body.replace(/<!--[\s\S]*?-->/g,'').trim().replace(/^<\?xml[^>]*>\s*/i,'');
 const kind=/^<(?:[\w-]+:)?(urlset|sitemapindex)\b/i.exec(xml)?.[1]?.toLowerCase()||'';
 const urls=[];
 if(kind&&!htmlLike(xml)&&new RegExp('</(?:[\\w-]+:)?'+kind+'\\s*>$','i').test(xml)){
  for(const match of xml.matchAll(/<(?:[\w-]+:)?loc\s*>([^<]*)<\/(?:[\w-]+:)?loc\s*>/gi)){
   const url=absolute(match[1].trim().replace(/&amp;/g,'&'));
   if(url)urls.push(url);
  }
 }
 return {kind,urls,status:resourceState(file,urls.length>0)};
}
async function inspectMap(fetcher,file,origin,target){
 const map=parseMap(file);
 const result=summary(file,map.status,{kind:map.kind,locations:map.urls.length});
 if(map.status!=='found')return result;
 const index=map.kind==='sitemapindex';
 const sample=index?[...new Set(map.urls.filter(url=>new URL(url).origin===origin))].slice(0,2):[];
 const maps=index?await Promise.all(sample.map(async url=>parseMap(await resource(fetcher,url)))):[map];
 const readable=maps.filter(m=>m.status==='found'&&m.kind==='urlset');
 const found=readable.some(m=>m.urls.includes(target));
 const coverage=index?`索引含 ${map.urls.length} 个条目，抽查 ${sample.length} 个同源分片，成功读取 ${readable.length} 个`:`地址集含 ${map.urls.length} 个有效地址`;
 const message=!readable.length?'无法核实规范页':found?'已找到规范页':'在已读范围内未找到规范页';
 return {...result,matched:readable.length?found:null,detail:coverage+'，'+message+'。'};
}
function guide(file,origin){
 const title=/^#\s+\S/m.test(file.body);
 const sections=/^##\s+\S/m.test(file.body);
 const links=new Set();
 for(const match of file.body.matchAll(/https?:\/\/[^\s<>()\]"]+/gi)){
  const url=absolute(match[0]);
  if(url&&new URL(url).origin===origin)links.add(url);
 }
 const valid=file.body.trim()&&!htmlLike(file.body);
 const status=resourceState(file,valid);
 return summary(file,status,{excerpt:status==='found'?file.body.trim().slice(0,300):'',
  complete:status==='found'&&title&&sections&&links.size>0,
  detail:status==='found'?`站点标题${title?'已识别':'未识别'}，资料分节${sections?'已识别':'未识别'}，${links.size} 个同源绝对链接。`:''});
}
export async function siteDiscovery(fetcher, page, analysis) {
 const origin=new URL(page.url).origin;
 const target=absolute(analysis.dimensions.meta.metrics.canonical_url)||absolute(page.url);
 const [robots,llms,full,policy,plain]=await Promise.all(['robots.txt','llms.txt','llms-full.txt','ai.txt','sitemap.txt'].map(path=>resource(fetcher,origin+'/'+path)));
 const textUrls=plain.body.split(/\r?\n/).map(line=>absolute(line.trim())).filter(Boolean);
 const extras=[
  summary(plain,resourceState(plain,!htmlLike(plain.body)&&textUrls.length>0),{name:'sitemap.txt',detail:`有效地址 ${textUrls.length} 个，${textUrls.includes(target)?'已找到':'未找到'}规范页`}),
  summary(full,resourceState(full,!htmlLike(full.body)&&Boolean(full.body.trim())),{name:'llms-full.txt'}),
  summary(policy,resourceState(policy,!htmlLike(policy.body)&&Boolean(policy.body.trim())),{name:'ai.txt'})
 ];
 const robotsState=resourceState(robots,!htmlLike(robots.body));
 const declared=robotsState==='found'?[...robots.body.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map(match=>match[1]).slice(0,10):[];
 const sameOrigin=declared.find(value=>{try{return new URL(value).origin===origin;}catch{return false;}});
 const sitemap=await resource(fetcher,sameOrigin||origin+'/sitemap.xml');
 const map=await inspectMap(fetcher,sitemap,origin,target);
 const decisions=robotsState==='found'?robotsDecisions(robots.body,page.url):agents.map(agent=>({agent,status:robotsState==='missing'?'allowed':'unknown',rule:robotsState==='missing'?'未发布 robots.txt':'无法核实规则'}));
 const meta=analysis.meta_directives;
 const restrictions=meta.filter(item=>/\b(?:noindex|none|nosnippet|nofollow)\b|max-snippet\s*:\s*0/i.test(item.value));
 if(/\b(?:noindex|none|nosnippet|nofollow)\b|max-snippet\s*:\s*0/i.test(analysis.header_directives))restrictions.push({agent:'HTTP X-Robots-Tag',value:analysis.header_directives});
 return {
  robots:summary(robots,robotsState,{decisions,declared_sitemaps:declared}),
  sitemap:map,llms:guide(llms,origin),extras,
  indexing:{meta,header:analysis.header_directives,restrictions}
 };
}
