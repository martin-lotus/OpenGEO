import {Problem} from '../core.mjs';

// Adapted from GEOrank's Apache-2.0 deterministic diagnosis engine
// (backend/app/tasks/diagnose.py, https://github.com/yaojingang/GEORank).
// The weights are preserved; checks are adjusted for page type and observed evidence.
export const RULE_VERSION = 'website-v2';
export const WEIGHTS = {schema: 30, content: 30, meta: 20, citation: 20};
const tidy = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const brief = (value, limit = 300) => tidy(value).slice(0, limit);
const attr = (node, name) => node?.attrs?.find(item => item.name === name)?.value ?? '';
const hasAttr = (node, name) => Boolean(node?.attrs?.some(item => item.name === name));
const excluded = new Set(['script','style','template','noscript','svg','nav','footer','aside']);
function nodes(root, visible = false) {
 const result = [], pending = [root];
 while (pending.length) {
  const node = pending.pop();
  if (visible && (excluded.has(node.tagName) || hasAttr(node, 'hidden') || attr(node, 'aria-hidden') === 'true' || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attr(node,'style')))) continue;
  result.push(node);
  for (let i = (node.childNodes?.length ?? 0) - 1; i >= 0; i--) pending.push(node.childNodes[i]);
 }
 return result;
}
const nodeText = (node, visible = false) => tidy(nodes(node, visible).filter(item => item.nodeName === '#text').map(item => item.value).join(' '));
const matching = (elements, tag) => elements.filter(node => node.tagName === tag);
function tokens(value) { return tidy(value).toLowerCase().split(/\s+/); }
function httpUrl(value, base) {
 try {
  if (!tidy(value)) return '';
  const url = new URL(value, base);
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
 } catch { return ''; }
}
function check(id, label, pass, evidence, action, points = 0, priority = 'recommended', code = '') {
 return {id, label, status: pass === null ? 'info' : pass ? 'pass' : 'fail', evidence: brief(evidence, 900), action, points, priority, ...(code ? {code} : {})};
}
function dimension(label, checks, metrics) {
 const scored = checks.filter(item => item.status !== 'info');
 const total = scored.reduce((sum, item) => sum + item.points, 0);
 const score = total ? Math.round(scored.reduce((sum, item) => sum + (item.status === 'pass' ? item.points : 0), 0) / total * 100) : null;
 return {label, score, checks, metrics};
}
function schemaTypes(value, entities) {
 const found = new Set(), stack = [value];
 while (stack.length) {
  const node = stack.pop();
  if (!node || typeof node !== 'object') continue;
  if (Array.isArray(node)) { for(let i=node.length-1;i>=0;i--)stack.push(node[i]); continue; }
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  const names=types.filter(t=>typeof t==='string'&&t.trim()).map(t=>t.trim().replace(/^https?:\/\/schema\.org\//i,''));
  for(const name of names)found.add(name);
  if(names.length)entities.push({node,names});
  for (const [key, child] of Object.entries(node)) if (key !== '@context' && child && typeof child === 'object') stack.push(child);
 }
 return [...found];
}
const values = value => Array.isArray(value)?value:value==null?[]:[value];
const nonempty = value => typeof value==='string' && Boolean(value.trim());
function entityChecks(entities, bodyText, brandName) {
 const checks=[];
 const select=pattern=>entities.filter(e=>e.names.some(name=>pattern.test(name))).map(e=>e.node);
 const ids=new Map(entities.filter(e=>nonempty(e.node['@id'])).map(e=>[e.node['@id'],e.node]));
 const resolve=value=>ids.get(value?.['@id'])||value;
 const orgs=select(/^(?:.*Organization|Corporation|LocalBusiness|Store|OnlineStore|ProfessionalService|Restaurant|Hotel|Manufacturer)$/);
 if(orgs.length){
  const complete=orgs.filter(o=>nonempty(o.name)&&httpUrl(o.url));
  const names=orgs.flatMap(o=>[o.name,...values(o.alternateName)]).filter(nonempty);
  checks.push(check('org_profile','机构名称与官网',complete.length>0,`${complete.length}/${orgs.length} 个机构同时提供名称和官网地址，${orgs.filter(o=>o.telephone||o.address||o.contactPoint).length} 个提供联系信息`,'为主要机构补充真实 name 和绝对 URL，核对公开联系方式与页面一致。',20));
  if(brandName&&names.length)checks.push(check('org_brand','品牌与机构别名',null,`所选品牌「${brief(brandName,80)}」${names.some(n=>n.toLowerCase().includes(brandName.toLowerCase()))?'出现在':'未出现在'}机构名称或别名中。请核对品牌与运营主体的关系。`,''));
 }
 const sites=select(/^WebSite$/).filter(site=>site.publisher);
 if(sites.length){
  const linked=sites.filter(site=>values(site.publisher).some(p=>nonempty(resolve(p)?.name)));
  checks.push(check('publisher','网站发布主体关联',linked.length===sites.length,`${linked.length}/${sites.length} 个已声明的 publisher 能在本页解析到名称`,'检查 WebSite.publisher 的 @id 是否对应本页具名主体，或直接嵌入发布者信息。',10));
 }
 const articles=select(/(?:Article|BlogPosting)$/);
 if(articles.length){
  const missing=new Set();
  for(const a of articles){
   if(!nonempty(a.headline)&&!nonempty(a.name))missing.add('标题');
   if(!values(a.author).some(v=>nonempty(v)||nonempty(resolve(v)?.name)))missing.add('作者');
   if(![a.datePublished,a.dateModified].some(v=>nonempty(v)&&Number.isFinite(Date.parse(v))))missing.add('发布或更新日期');
  }
  checks.push(check('article_source','文章署名与时效',!missing.size,missing.size?'文章标记缺少或无法识别：'+[...missing].join('、'):'文章标记包含标题、作者和日期','核实 headline、author、datePublished 或 dateModified，并在正文展示一致的署名与日期。',15));
 }
 const faqs=select(/^FAQPage$/);
 if(faqs.length){
  const compact=t=>t.replace(/\s+/g,'').toLowerCase();
  const visible=compact(bodyText);
  const questions=faqs.flatMap(f=>values(f.mainEntity)).slice(0,50).map(resolve);
  const matched=questions.filter(q=>nonempty(q?.name)&&visible.includes(compact(q.name))&&values(q.acceptedAnswer).some(a=>{
   const answer=resolve(a)?.text;
   return nonempty(answer)&&visible.includes(compact(answer.replace(/<[^<>]*>/g,'')))&&Boolean(answer.replace(/<[^<>]*>/g,'').trim());
  }));
  checks.push(check('faq_visible','FAQ 与正文一致性',visible.length>=40?questions.length>0&&matched.length===questions.length:null,`抽查 ${questions.length} 组，正文中匹配 ${matched.length} 组完整问答`,'核对 FAQPage.mainEntity 中的问题与 acceptedAnswer.text。仅标记读者能看到的问答，动态内容需人工复核。',15));
 }
 return checks;
}
function schemaRules(all, title, url, brandName, bodyText) {
 const scripts = matching(all,'script').filter(node => attr(node,'type').toLowerCase().trim() === 'application/ld+json');
 const types = new Set(), entities=[];
 let invalid = 0;
 for (const script of scripts) {
  try { for (const type of schemaTypes(JSON.parse(nodes(script).filter(item=>item.nodeName==='#text').map(item=>item.value).join('')),entities)) types.add(type); } catch { invalid++; }
 }
 const found = [...types].slice(0,100), valid = found.length > 0;
 const home = new URL(url).pathname === '/';
 const identity = found.some(type => /^(?:WebSite|WebPage|Organization|LocalBusiness|Corporation|OnlineStore|Store|ProfessionalService|Person|EducationalOrganization|MedicalOrganization|GovernmentOrganization|NGO|Restaurant|Hotel)$/.test(type));
 const pageType = identity || found.some(type => /(?:Article|BlogPosting|Product|Page|Service|Course|SoftwareApplication|Event|BreadcrumbList)$/.test(type));
 const template = JSON.stringify({'@context':'https://schema.org','@type':home?'WebSite':'WebPage',name:home?(brandName||title||'填写网站名称'):(title||'填写页面标题'),url}, null, 2);
 return dimension('结构化数据', [
  check('jsonld','识别 JSON-LD 类型',valid,found.length?`识别类型 ${found.join('、')}`:`发现 ${scripts.length} 个 JSON-LD 标签，未识别有效类型`,'按页面实际业务添加适用的 JSON-LD，核实字段后放入 application/ld+json 脚本标签。',50,'urgent',template),
  check('schema_identity',home?'网站或机构标记':'适合页面的结构化类型',home?identity:pageType,found.join('、')||'未识别类型','根据页面用途声明 WebSite、Organization、WebPage、Product 或 Article 等实际实体。',30,'recommended'),
  check('schema_syntax','JSON-LD 语法',scripts.length?invalid===0:null,`${scripts.length} 个标签，${invalid} 个无法解析`, '修复 JSON-LD 语法错误，避免无效 JSON。',20,'urgent'),
  ...entityChecks(entities,bodyText,brandName),
  check('schema_optional','其他结构化类型',null,found.filter(type=>['FAQPage','Article','Product','BreadcrumbList'].includes(type)).join('、')||'未识别 FAQ、文章、产品或面包屑类型。','仅在页面实际包含对应内容时添加相关类型。')
 ], {schema_count:scripts.length,invalid_count:invalid,found_types:found});
}
function metaRules(all, title, url, base) {
 const metas = matching(all,'meta'), links = matching(all,'link');
 const meta = (name, property = 'name') => attr(metas.find(node=>attr(node,property).toLowerCase()===name),'content');
 const rel = name => attr(links.find(node=>tokens(attr(node,'rel')).includes(name)),'href');
 const description = meta('description'), canonical = rel('canonical'), lang = attr(matching(all,'html')[0],'lang');
 const count=links.filter(node=>tokens(attr(node,'rel')).includes('canonical')).length;
 const target=httpUrl(canonical,base), share=httpUrl(meta('og:url','property'),base);
 const og = ['title','description','image'].map(name=>meta('og:'+name,'property'));
 const ogCount = og.filter(value=>tidy(value)).length;
 return dimension('Meta 信息', [
  check('title','页面标题',Boolean(title),title||'缺少 title','添加能够描述页面主题的唯一标题。',25,'urgent'),
  check('description','页面描述',Boolean(tidy(description)),description||'缺少 meta description','撰写与页面实际内容一致的简明摘要。',25,'urgent'),
  check('canonical','Canonical 链接',count===1&&Boolean(target),count>1?`发现 ${count} 条 canonical，请保留唯一规范地址`:canonical||'未声明 canonical','明确该页面的规范 URL，并核对跳转和页面内容是否一致。',15,'recommended'),
  check('url_alignment','规范地址与分享地址',target&&share&&count===1?target===share:null,`Canonical：${target||'未识别'} · og:url：${share||'未识别'}`,'核对 canonical 和 og:url 是否应指向同一公开地址，避免城市页或文章页误指向首页。',10),
  check('lang','页面语言',Boolean(tidy(lang)),lang||'未声明 lang','在 html 标签声明实际语言。',10),
  check('viewport','移动端 viewport',Boolean(tidy(meta('viewport'))),meta('viewport')||'未声明 viewport','设置移动端 viewport，便于移动设备阅读。',5),
  check('open_graph','Open Graph 摘要',ogCount===3,`${ogCount}/3 个核心字段（标题、描述、图片）`,'补充 og:title、og:description 及适合页面的 og:image。',20),
  check('preview_optional','其他预览字段',null,`og:type ${meta('og:type','property')||'未声明'}；og:locale ${meta('og:locale','property')||'未声明'}；twitter:card ${meta('twitter:card')||'未声明'}`,'按社交分享场景按需补充。'),
 ], {title,description:brief(description),canonical:brief(canonical),canonical_url:count===1?target:'',lang:brief(lang),og_count:ogCount});
}
function contentRules(elements, bodyText) {
 const h1 = matching(elements,'h1'), h2 = matching(elements,'h2'), paragraphs = matching(elements,'p');
 const images = matching(elements,'img'), alt = images.filter(node=>hasAttr(node,'alt')).length;
 const headings = elements.filter(node=>/^h[1-6]$/.test(node.tagName||'')).map(node=>nodeText(node));
 const lists = elements.filter(node=>['ul','ol'].includes(node.tagName)).length;
 const tableCount = matching(elements,'table').length;
 const charCount = bodyText.replace(/\s/g,'').length;
 const first = paragraphs.length ? nodeText(paragraphs[0],true) : '';
 const ratio = images.length ? Math.round(alt/images.length*100) : null;
 const structured = h2.length >= 2 || lists > 0 || tableCount > 0;
 return dimension('内容结构', [
  check('h1','清晰的主标题',h1.length===1,`${h1.length} 个 H1${h1.length?` · ${nodeText(h1[0])}`:''}`,'使用明确表达页面主题的 H1，核对重复或缺失的主标题。',25,'urgent'),
  check('headings','内容分节',charCount>=400?structured:null,`${h2.length} 个 H2，${lists} 个列表，${tableCount} 张表格`,'较长内容按主题使用 H2/H3、列表或表格组织。',25),
  check('opening','首段内容',paragraphs.length?first.length>40:null,first||'未识别正文段落','首段优先交代页面主题、核心价值或直接回答用户问题。',20),
  check('text_amount','正文文字量',null,`${charCount} 字符，${paragraphs.length} 个段落。`,'根据页面用途补充可核实的产品说明、事实、案例和常见问题。'),
  check('image_alt','图片替代文本',ratio===null?null:ratio===100,images.length?`${alt}/${images.length} 张图片有 alt 属性`:'未发现图片','为有信息价值的图片添加准确 Alt；纯装饰图片可使用空 Alt。',15),
  check('body_structure','可读取的正文',charCount>=80,`${charCount} 个非空白字符`,'确保主要文字信息能直接从页面 HTML 读取。',15,'urgent'),
  check('faq','问答及列表信号',null,`${headings.filter(value=>/(?:faq|常见问题|問答|问答|q&a)/i.test(value)).length} 个问答类标题，${lists} 个列表`,'根据客户实际问题增加有信息价值的 FAQ 或选型说明。')
 ], {h1_count:h1.length,h2_count:h2.length,paragraph_count:paragraphs.length,character_count:charCount,list_count:lists,table_count:tableCount,image_count:images.length,image_alt_ratio:ratio,body_excerpt:brief(bodyText,500)});
}
const authorityDomains = ['arxiv.org','scholar.google.com','pubmed.ncbi.nlm.nih.gov','doi.org','ieee.org','acm.org','nature.com','science.org','wikipedia.org'];
const hostMatches = (host, domain) => host===domain || host.endsWith('.'+domain);
const isAuthority = host => authorityDomains.some(domain=>hostMatches(host,domain)) || /(?:^|\.)(?:gov|edu)(?:\.[a-z]{2})?$/.test(host);
function citationRules(elements, url, base) {
 const internal = new Set(), external = new Set(), authority = new Set();
 const host = new URL(url).hostname.toLowerCase().replace(/^www\./,'');
 for (const anchor of matching(elements,'a')) {
  const href=attr(anchor,'href');
  if (!href || href.startsWith('#')) continue;
  const resolved=httpUrl(href,base);
  if (!resolved) continue;
  const target=new URL(resolved);target.hash='';
  if(target.href===url)continue;
  const domain=target.hostname.toLowerCase().replace(/^www\./,'');
  if (hostMatches(domain,host)||hostMatches(host,domain)) internal.add(target.href);
  else {external.add(target.href);if(isAuthority(domain))authority.add(target.href);}
 }
 return dimension('引用与链接', [
  check('internal','站内关联链接',internal.size>0,`${internal.size} 个不同站内链接`,'链接相关产品、公司资料、案例或帮助页面，方便进一步查找。',40),
  check('external','外部来源链接',external.size>0,`${external.size} 个不同外部链接`,'对需要证据支持的事实提供对应的原始资料或可靠来源链接。',35),
  check('authority','公开参考来源信号',authority.size>0,`${authority.size} 个预设参考域名链接${authority.size?' · '+[...authority].slice(0,3).join('、'):''}`,'如内容引用研究、官方数据或标准，链接到真实原始来源并人工核实。',25,'optional')
 ], {internal_count:internal.size,external_count:external.size,authority_count:authority.size,internal_links:[...internal].slice(0,8),external_links:[...external].slice(0,8),authority_links:[...authority].slice(0,5)});
}

export async function analyzeHtml(html, url, {brandName = '', headers = {}} = {}) {
 let parse;
 try { ({parse} = await import('parse5')); } catch (error) {
  if(error.code==='ERR_MODULE_NOT_FOUND')throw new Problem(503,'官网诊断需要先在 apps/workbench 安装 npm 依赖（npm ci）');
  throw error;
 }
 const document = parse(html), all = nodes(document), body = matching(all,'body')[0];
 const base = httpUrl(attr(matching(all,'base')[0],'href'),url)||url;
 const title = brief(nodeText(matching(all,'title')[0]||{childNodes:[]}));
 const visible = body?nodes(body,true):[];
 const main = visible.find(node=>node.tagName==='main'||attr(node,'role')==='main') || visible.find(node=>node.tagName==='article') || body;
 const bodyText=main?nodeText(main,true):'';
 const contentElements=main?nodes(main,true):[];
 const metaDirectives=matching(all,'meta').filter(node=>['robots','googlebot','bingbot','gptbot','oai-searchbot','chatgpt-user','claudebot','claude-searchbot','perplexitybot'].includes(attr(node,'name').toLowerCase())).slice(0,30).map(node=>({agent:attr(node,'name'),value:brief(attr(node,'content'))}));
 const headerDirectives=brief(headers['x-robots-tag']||'',1000);
 const dimensions={schema:schemaRules(all,title,url,brandName,bodyText),content:contentRules(contentElements,bodyText),meta:metaRules(all,title,url,base),citation:citationRules(body?nodes(body):[],url,base)};
 const limited=bodyText.replace(/\s/g,'').length<40;
 const score=limited?null:Math.round(Object.entries(WEIGHTS).reduce((sum,[key,weight])=>sum+dimensions[key].score*weight/100,0));
 return {rule_version:RULE_VERSION,title,score,dimensions,limited,meta_directives:metaDirectives,header_directives:headerDirectives};
}
