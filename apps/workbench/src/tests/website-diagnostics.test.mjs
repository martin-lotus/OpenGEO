import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import * as C from '../core.mjs';
import {createApp} from '../app.mjs';
import {fetchPublic,publicAddress,websiteUrl,resolveWebsiteAddresses} from '../website-diagnostics/fetch.mjs';
import {analyzeHtml} from '../website-diagnostics/rules.mjs';
import {robotsDecisions} from '../website-diagnostics/discovery.mjs';
import {auditWebsite} from '../website-diagnostics/service.mjs';

const url='https://example.com/';
const html=(improved=false)=>'<html lang="zh-CN"><head><title>官网 &amp; 服务</title>'+
 (improved?'<meta name="description" content="品牌介绍"><link rel="canonical" href="/"><meta name="viewport" content="width=device-width"><meta property="og:title" content="官网"><meta property="og:description" content="介绍"><meta property="og:image" content="/cover.png">':'<meta name="robots" content="noindex,nosnippet">')+
 '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":["WebSite","Organization"]},{"@type":"WebPage"}]}</script>'+
 (!improved?'<script type="application/ld+json">{broken}</script>':'')+
 '</head><body><nav><a href="/about">关于</a></nav><main><h1>产品和服务</h1><p>这是网站正文的第一段，为采购人员说明产品功能、实际用途、服务内容和联系方法，并介绍选型时需要核对的具体信息。'+
 '这些文字用于隔离测试，说明网站如何展示可阅读的实际页面信息。'.repeat(4)+'</p><h2>使用说明</h2><h2>常见问题</h2><img src="/cover.png" '+(improved?'alt="产品图"':'')+'><a href="/products">产品</a><a href="https://doi.org/10.1">原始来源</a><a href="https://notdoi.org/example">非预设来源</a></main></body></html>';
function pageResponse(address,body,status=200,contentType='text/html',headers={}){
 return {url:address,body,status,contentType,headers,redirects:[]};
}
function fixtures(improved=false){
 return async address=>{
  const path=new URL(address).pathname;
  if(path==='/robots.txt')return pageResponse(address,'User-agent: *\nDisallow: /private\nUser-agent: GPTBot\nDisallow: /\nAllow: /public\nSitemap: https://example.com/maps.xml',200,'text/plain');
  if(path==='/maps.xml')return pageResponse(address,'<?xml version="1.0"?><urlset><url><loc>https://example.com/</loc></url></urlset>',200,'application/xml');
  if(path==='/llms.txt')return pageResponse(address,'',404,'text/plain');
  if(path==='/error')return pageResponse(address,'',403);
  return pageResponse(address,html(improved),200,'text/html',improved?{}:{'x-robots-tag':'noindex'});
 };
}
test('GEO rules parse JSON-LD graphs, entities, visible text, relative links and optional signals',async()=>{
 const basic=await analyzeHtml(html(),url);
 const improved=await analyzeHtml(html(true),url);
 assert.equal(basic.title,'官网 & 服务');
 assert.deepEqual(basic.dimensions.schema.metrics.found_types,['WebSite','Organization','WebPage']);
 assert.equal(basic.dimensions.schema.metrics.invalid_count,1);
 assert.equal(basic.dimensions.content.metrics.image_alt_ratio,0);
 assert.equal(improved.dimensions.content.metrics.image_alt_ratio,100);
 assert.equal(basic.dimensions.citation.metrics.internal_count,2);
 assert.equal(basic.dimensions.citation.metrics.authority_count,1);
 assert.ok(improved.score>basic.score);
 assert.equal(basic.meta_directives[0].value,'noindex,nosnippet');
 const limited=await analyzeHtml('<title>SPA</title><div id="app"></div><script>document.write("text");</script>',url);
 assert.equal(limited.limited,true);
 assert.equal(limited.score,null);
});
test('robots file rules preserve specific agents, longest prefix, wildcard, allow ties and empty groups',()=>{
 const source='User-agent: *\nDisallow: /\nAllow: /public/*\nDisallow: /public/private$\nUser-agent: GPTBot\nDisallow:\nUser-agent: ClaudeBot\nDisallow: /';
 const decisions=robotsDecisions(source,'https://example.com/public/private');
 assert.equal(decisions.find(x=>x.agent==='GPTBot').status,'allowed');
 assert.equal(decisions.find(x=>x.agent==='ClaudeBot').status,'blocked');
 assert.equal(decisions.find(x=>x.agent==='OAI-SearchBot').status,'blocked');
 assert.equal(robotsDecisions(source,'https://example.com/public/private/more').find(x=>x.agent==='OAI-SearchBot').status,'allowed');
});
test('public fetching rejects local addresses, validates all DNS answers, pins the selected address, and repeats checks for redirects',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','100.64.0.1','169.254.169.254','192.168.0.2','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','2002::1'])assert.equal(publicAddress(ip),false,ip);
 for(const ip of ['8.8.8.8','1.1.1.1','2606:4700:4700::1111'])assert.equal(publicAddress(ip),true,ip);
 for(const value of ['http://localhost','http://127.1','http://[::1]','http://0x7f000001','https://user:pass@example.com','file:///etc/passwd','https://example.com:8080'])assert.throws(()=>websiteUrl(value),C.Problem);
 assert.equal(websiteUrl('example.com#top'),url);
 const fakeResponse=(status,headers={},body='')=>Object.assign(Readable.from([Buffer.from(body)]),{statusCode:status,headers});
 let requests=0;
 const resolve=async host=>host==='private.example.com'?[{address:'192.168.0.1',family:4}]:[{address:'93.184.215.14',family:4}];
 const request=async (target,pin)=>{
  requests++;assert.equal(pin.address,'93.184.215.14');
  return fakeResponse(302,{location:'https://private.example.com/'});
 };
 await assert.rejects(fetchPublic(url,{resolve,request}),/非公开/);
 assert.equal(requests,1);
 await assert.rejects(fetchPublic(url,{resolve:async()=>[{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}],request}),/非公开/);
 const result=await fetchPublic(url,{resolve,request:async()=>fakeResponse(200,{'content-type':'text/html; charset=utf-8'},'网页')});
 assert.equal(result.body,'网页');
 await assert.rejects(fetchPublic(url,{resolve,maxBytes:5,request:async()=>fakeResponse(200,{},'0123456789')}),/大小上限/);
});
test('synthetic proxy DNS uses verified public DNS only for 198.18/15 and never accepts private answers',async()=>{
 const signal=AbortSignal.timeout(5000),options={all:true};
 const synthetic=async()=>[{address:'198.18.0.147',family:4}];
 let queries=0;
 const doh=address=>async endpoint=>{
  queries++;const type=Number(endpoint.searchParams.get('type'));
  assert.equal(endpoint.origin,'https://1.1.1.1');
  return Response.json({Status:0,Question:[{name:'example.com.',type}],Answer:type===1?[{type:1,data:address}]:[]});
 };
 const verified=await resolveWebsiteAddresses('example.com',options,signal,{lookupImpl:synthetic,fetchImpl:doh('8.8.8.8')});
 assert.deepEqual(verified,[{address:'8.8.8.8',family:4}]);assert.equal(queries,2);
 await assert.rejects(resolveWebsiteAddresses('example.com',options,signal,{lookupImpl:synthetic,fetchImpl:doh('127.0.0.1')}),/未能核实/);
 const unchanged=await resolveWebsiteAddresses('example.com',options,signal,{lookupImpl:async()=>[{address:'192.168.0.1',family:4}],fetchImpl:()=>{throw Error('must not query');}});
 assert.equal(unchanged[0].address,'192.168.0.1');
});
test('audit checks site files, records unknown restrictions, keeps deterministic score and optional AI separate',async()=>{
 let calls=0;
 const client={generate:async messages=>{calls++;assert.doesNotMatch(messages[1].content,/<html/);return {model:'TEST-model',content:JSON.stringify({items:[{id:'description',action:'补充页面实际服务信息'}]})};}};
 const base=await auditWebsite(url,{fetcher:fixtures(),client});
 assert.equal(calls,0);
 assert.equal(base.ai.status,'not_requested');
 assert.equal(base.discovery.robots.decisions.find(x=>x.agent==='GPTBot').status,'blocked');
 assert.equal(base.discovery.sitemap.status,'found');
 assert.equal(base.discovery.sitemap.locations,1);
 assert.equal(base.discovery.llms.status,'missing');
 assert.equal(base.discovery.indexing.restrictions.length,2);
 const withAI=await auditWebsite(url,{fetcher:fixtures(),client,ai:true});
 assert.equal(calls,1);assert.equal(withAI.ai.status,'completed');assert.equal(withAI.score,base.score);
 const unavailable=await auditWebsite(url,{fetcher:fixtures(),client:{generate:async()=>{throw Error('provider');}},ai:true});
 assert.equal(unavailable.ai.status,'unavailable');assert.deepEqual(unavailable.recommendations,base.recommendations);
 await assert.rejects(auditWebsite('https://example.com/error',{fetcher:fixtures()}),/HTTP 403/);
});
test('authorized routes persist audit history, same-URL comparisons, failures and brand scope',async t=>{
 const store=C.openStore();t.after(()=>store.close());
 const admin=C.provisionUser(store,{username:'admin',password:'TEST-password-123'});
 const reviewer=C.provisionUser(store,{username:'reviewer',password:'TEST-password-123',role:'reviewer'},admin);
 const brand=C.saveBrand(store,admin,{name:'TEST brand',website:url}).id;
 const other=C.saveBrand(store,admin,{name:'TEST other',website:url}).id;
 const origin='http://127.0.0.1:8787';
 let improved=false;const app=createApp(store,{websiteFetcher:(...args)=>fixtures(improved)(...args)});
 function caller(user){const cookie='geo_session='+C.login(store,user.username,'TEST-password-123').token;return (path,body)=>app(new Request(origin+'/api'+path,{method:body===undefined?'GET':'POST',headers:{cookie,origin,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));}
 const call=caller(admin),readOnly=caller(reviewer);
 assert.equal((await readOnly('/website-diagnostics',{brand_id:brand})).status,403);
 const first=await (await call('/website-diagnostics',{brand_id:brand})).json();
 assert.equal(first.state,'succeeded');assert.equal(first.url,url);assert.equal(first.comparison,null);
 improved=true;
 const second=await (await call('/website-diagnostics',{brand_id:brand,url})).json();
 assert.equal(second.comparison.id,first.id);assert.ok(second.comparison.delta>0);assert.ok(second.comparison.resolved.includes('页面描述'));
 const unrelated=await (await call('/website-diagnostics',{brand_id:other,url})).json();
 assert.equal(unrelated.comparison,null);
 const failed=await (await call('/website-diagnostics',{brand_id:brand,url:'https://example.com/error'})).json();
 assert.equal(failed.state,'failed');assert.equal(failed.score,null);assert.match(failed.error,/HTTP 403/);
 const history=await (await readOnly('/website-diagnostics?brand_id='+brand)).json();
 assert.deepEqual(history.map(item=>item.id),[failed.id,second.id,first.id]);
 assert.equal(history.some(item=>item.report),false);
 const detail=await (await readOnly('/website-diagnostics/'+second.id)).json();
 assert.equal(detail.report.score,second.score);
 assert.equal(detail.comparison.id,first.id);
 assert.equal((await call('/website-diagnostics',{url:'http://127.0.0.1'})).status,400);
 assert.equal(store.get('SELECT count(*) n FROM website_diagnostics').n,4);
});
test('website diagnostics preserve a running record during repeated requests and recover interrupted runs',async t=>{
 const store=C.openStore();t.after(()=>store.close());
 const admin=C.provisionUser(store,{username:'admin',password:'TEST-password-123'});
 const origin='http://127.0.0.1:8787', cookie='geo_session='+C.login(store,admin.username,'TEST-password-123').token;
 let entered,release;
 const ready=new Promise(resolve=>{entered=resolve;});
 const wait=new Promise(resolve=>{release=resolve;});
 const app=createApp(store,{websiteFetcher:async(address,...rest)=>{
  if(address===url){entered();await wait;}
  return fixtures(true)(address,...rest);
 }});
 function post(body,dispatch=app){return dispatch(new Request(origin+'/api/website-diagnostics',{method:'POST',headers:{cookie,origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));}
 const inProgress=post({url});
 await ready;
 try {
  const duplicate=await (await post({url})).json();
  assert.equal(duplicate.state,'running');
  assert.equal((await post({url:'https://example.com/other'})).status,409);
  assert.equal(store.get('SELECT count(*) n FROM website_diagnostics').n,1);
 } finally {release();}
 const completed=await (await inProgress).json();
 assert.equal(completed.state,'succeeded');
 store.run("UPDATE website_diagnostics SET state='running',score=NULL,result_json=NULL,finished_at=NULL WHERE id=?",completed.id);
 createApp(store,{websiteFetcher:fixtures()});
 assert.equal(store.get('SELECT state FROM website_diagnostics WHERE id=?',completed.id).state,'failed');
});

test('the audit entry is visible before history and defaults to the model API on both new and repeat runs',async()=>{
 const {default:vm}=await import('node:vm');
 const {appScript}=await import('../assets.mjs');
 const calls=[];
 const controls={brand_id:{value:'brand'},url:{value:''},ai:{checked:true}};
 const inputs={disabled:false};
 const form={elements:{namedItem:key=>controls[key]},querySelector:()=>inputs,isConnected:true};
 const submit={disabled:false,setAttribute(){},removeAttribute(){}};
 const error={hidden:true},progress={hidden:true};
 const nodes={'#website-start-form':form,'#website-start-form fieldset':inputs,'#website-start-submit':submit,'#website-start-error':error,'#website-start-progress':progress};
 const generic={addEventListener(){},textContent:''};
 const document={querySelector:selector=>nodes[selector]??generic,addEventListener(){}};
 const fetch=async(path,options)=>{
  if(path==='/api/website-diagnostics'&&options.method==='POST'){
   calls.push(JSON.parse(options.body));
   return {ok:true,json:async()=>({brand_id:'brand',state:'succeeded'})};
  }
  return {ok:false,json:async()=>({})};
 };
 const context=vm.createContext({document,fetch,location:{hash:''},setTimeout,clearTimeout,URL,URLSearchParams});
 const run=source=>vm.runInContext(source,context);
 run(appScript);
 run("user={role:'admin'};data=emptyDataSnapshot();data.brands=[{id:'brand',name:'测试品牌',website:'https://example.com/'}];brand='brand';route='website'");
 const html=run('websitePage()');
 assert.ok(html.indexOf('id="website-start-form"')<html.indexOf('诊断历史'));
 assert.match(html,/name="ai" type="checkbox" checked/);
 assert.match(html,/name="url"[^>]+value="https:\/\/example\.com\/"/);
 assert.match(html,/class="primary" type="submit"[^>]*>开始检测/);
 assert.doesNotMatch(run('headingActions()'),/>开始检测</);
 assert.equal(run("commandNavigation('开始检测')[0].target"),'#website-url');
 run("route='overview';bindWebsiteStart()");
 controls.brand_id.onchange();
 assert.equal(controls.url.value,'https://example.com/');
 await form.onsubmit({preventDefault(){}});
 assert.deepEqual(calls[0],{brand_id:'brand',url:'https://example.com/',ai:true});
 controls.ai.checked=false;
 await form.onsubmit({preventDefault(){}});
 assert.equal(calls[1].ai,false);
 run("let testFields;modal=(title,fields,handler)=>{testFields=fields;};websiteForm({brand_id:'brand',url:'https://example.com/'})");
 assert.equal(run("testFields.find(field=>field[0]==='ai')[3]"),true);
 run("user={role:'reviewer'}");
 assert.doesNotMatch(run('websitePage()'),/website-start-form/);
});

test('website-v2 resolves graph references and verifies visible FAQ, byline and canonical signals',async()=>{
 const graph=[
  {'@type':'Organization','@id':'#org',name:'示例公司',alternateName:'示例',url},
  {'@type':'WebSite',publisher:{'@id':'#org'}},
  {'@type':'BlogPosting',headline:'选型',author:{'@id':'#org'},datePublished:'2026-01-01'},
  {'@type':'FAQPage',mainEntity:[{'@id':'#q'}]},
  {'@type':'Question','@id':'#q',name:'如何选择？',acceptedAnswer:{'@type':'Answer',text:'根据需求选择。'}}
 ];
 const render=async(extra='')=>analyzeHtml('<base href="/docs/"><link rel="canonical" href="guide"><meta property="og:url" content="/docs/guide">'+extra+
  '<script type="application/ld+json">'+JSON.stringify({'@graph':graph})+'</script><main>如何选择？根据需求选择。'+'正文'.repeat(40)+'<span hidden>隐藏答案</span></main>',url,{brandName:'示例'});
 const statuses=r=>Object.fromEntries(Object.values(r.dimensions).flatMap(d=>d.checks.map(c=>[c.id,c.status])));
 const good=await render();
 assert.equal(good.rule_version,'website-v2');
 for(const id of ['publisher','org_profile','article_source','faq_visible','url_alignment'])assert.equal(statuses(good)[id],'pass',id);
 assert.equal(statuses(good).org_brand,'info');
 graph[0].url='javascript:void(0)';
 graph[1].publisher={'@id':'#missing'};
 delete graph[2].author;
 graph[4].acceptedAnswer.text='隐藏答案';
 const bad=await render('<link rel="canonical" href="/">');
 for(const id of ['publisher','org_profile','article_source','faq_visible','canonical'])assert.equal(statuses(bad)[id],'fail',id);
 assert.ok(bad.score<good.score);
});

test('discovery samples two same-origin shards, decodes loc and separates optional resources from scoring',async()=>{
 const requested=[];
 const files={
  '/robots.txt':'User-agent: Bytespider\nDisallow: /\nSitemap: '+url+'sitemap-index.xml',
  '/sitemap-index.xml':'<sitemapindex>'+['https://other.example/a',url+'one',url+'two',url+'three'].map(u=>'<sitemap><loc>'+u+'</loc></sitemap>').join('')+'</sitemapindex>',
  '/one':'<urlset><url><loc>'+url+'?a=1&amp;b=2</loc></url></urlset>',
  '/two':'<html>fallback</html>',
  '/llms.txt':'# 品牌\n## Site\n- [官网]('+url+')',
  '/llms-full.txt':'# 品牌资料','/ai.txt':'Owner: Example','/sitemap.txt':url+'?a=1&b=2'
 };
 const fetcher=async address=>{
  requested.push(address);
  return pageResponse(address,files[new URL(address).pathname]??html());
 };
 const audit=()=>auditWebsite(url+'?a=1&b=2',{fetcher});
 const first=await audit(),d=first.discovery;
 assert.equal(d.sitemap.matched,true);
 assert.equal(d.sitemap.locations,4);
 assert.equal(d.llms.complete,true);
 assert.ok(d.extras.every(f=>f.status==='found'));
 assert.equal(d.robots.decisions.find(a=>a.agent==='Bytespider').status,'blocked');
 assert.equal(requested.length,9);
 assert.ok(requested.every(u=>u.startsWith(url)&&!u.endsWith('/three')));
 files['/one']='<urlset></urlset>';
 files['/llms.txt']='hello';
 files['/ai.txt']='<html>fallback</html>';
 const second=await audit();
 assert.equal(second.discovery.sitemap.matched,null);
 assert.equal(second.discovery.extras.find(f=>f.name==='ai.txt').status,'invalid');
 assert.ok(second.recommendations.some(i=>i.id==='llms_format'&&i.priority==='optional'));
 assert.equal(first.score,second.score);
});
