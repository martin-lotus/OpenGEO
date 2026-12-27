import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {appScript} from '../assets.mjs';

function ui(language='zh-CN'){
 const nodes=new Map(),element=key=>{
  if(!nodes.has(key))nodes.set(key,{innerHTML:'',textContent:'',value:'',hidden:false,classList:{add(){},remove(){}},addEventListener(){},setAttribute(){},showModal(){}});
  return nodes.get(key);
 };
 const context=vm.createContext({document:{querySelector:element,addEventListener(){}},localStorage:{getItem:()=>language},fetch:async()=>({ok:false,json:async()=>({})}),location:{hash:''},setTimeout,clearTimeout,URLSearchParams});
 vm.runInContext(appScript,context);
 vm.runInContext("user={role:'operator'};data={brands:[{id:'b',name:'TEST'}],articles:[{id:'approved',brand_id:'b',title:'已批准的测试稿件',current_version:2,status:'approved'},{id:'draft',brand_id:'b',title:'草稿测试',current_version:1,status:'draft'}]};route='publishing'",context);
 return context;
}

const chinesePlatformNames=['抖音-文章','百家号','微信公众号','搜狐号','知乎','今日头条','网易号','企鹅号','小红书','什么值得买','微博','新浪财经头条','B站专栏','雪球','东方财富号','大鱼号','大风号','CSDN','稀土掘金','腾讯云开发者社区','博客园','51CTO博客','SegmentFault 思否','开源中国','百度贴吧','百度经验','百度文库','简书','豆瓣日记','人人都是产品经理','钛媒体','虎嗅','豆丁网','道客巴巴','58同城'];

test('Chinese publishing puts Douyin first and preserves the existing editor URLs, with safe new-tab links',()=>{
 const ctx=ui(),html=vm.runInContext('manualPublishingPanel(data.articles[0])',ctx);
 const hrefs=[...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
 assert.equal((html.match(/target="_blank" rel="noopener noreferrer"/g)||[]).length,chinesePlatformNames.length);
 assert.match(html,/35 个平台/);
 const cardNames=[...html.matchAll(/<span class="manual-platform-info"><strong>([^<]+)<\/strong><\/span>/g)].map(m=>m[1]);
 assert.deepEqual(cardNames,chinesePlatformNames);
 assert.ok(hrefs.every(url=>new URL(url).protocol==='https:'));
 assert.equal(new Set(hrefs).size,chinesePlatformNames.length);
 const urls=Object.fromEntries(cardNames.map((name,index)=>[name,hrefs[index]]));
 assert.equal(urls['知乎'],'https://zhuanlan.zhihu.com/write');
 assert.equal(urls['百家号'],'https://baijiahao.baidu.com/builder/rc/edit?type=news&is_from_cms=1');
 assert.equal(urls['今日头条'],'https://mp.toutiao.com/profile_v4/graphic/publish?from=toutiao_pc');
 assert.equal(urls['网易号'],'https://mp.163.com/subscribe_v4/index.html#/article-publish');
 assert.equal(urls['抖音-文章'],'https://creator.douyin.com/creator-micro/content/upload?enter_from=dou_web');
 assert.equal(urls['搜狐号'],'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1');
 assert.equal(urls['58同城'],'https://post.58.com/hy/predictpost/2/s5?ertry_source=main&page_from=main&PGTID=0d000000-0000-2cf0-da71-5f13992d3972&ClickID=2');
 assert.equal(urls['豆丁网'],'https://www.docin.com/app/docin_upload/index');
 assert.equal(urls['微信公众号'],'https://mp.weixin.qq.com/');
 assert.equal(urls['小红书'],'https://creator.xiaohongshu.com/');
 assert.equal(urls['微博'],'https://weibo.com/');
 assert.doesNotMatch(html,/问答社区|资讯媒体|社交媒体|分类信息|文档分享|搜索平台名称或类型/);
 assert.match(html,/搜索平台名称/);
 assert.match(html,/复制标题/);assert.match(html,/复制正文（Markdown）/);
 assert.match(html,/打开发布页不代表发布成功/);
 assert.doesNotMatch(html,/AI 代操作/);
});
test('directory supports name, alias, category, URL and empty searches',()=>{
 const ctx=ui(),names=q=>JSON.parse(vm.runInContext('JSON.stringify(manualPublishingMatches('+JSON.stringify(q)+').map(p=>p.name))',ctx));
 assert.deepEqual(names('百度'),['百家号','百度贴吧','百度经验','百度文库']);assert.deepEqual(names('  TOUTIAO  '),['今日头条']);
 assert.deepEqual(names('资讯媒体'),['百家号','搜狐号','今日头条','网易号','企鹅号','大鱼号','大风号']);
 assert.deepEqual(names('163.com'),['网易号']);assert.deepEqual(names('不存在'),[]);
 assert.deepEqual(names('搜狐号'),['搜狐号']);assert.deepEqual(names('SOHU 资讯媒体'),['搜狐号']);
 assert.deepEqual(names('58 同城'),['58同城']);assert.deepEqual(names('分类信息'),['58同城']);
 assert.deepEqual(names('PGTID=0d000000-0000-2cf0-da71-5f13992d3972'),['58同城']);
 assert.deepEqual(names('文档分享'),['百度文库','豆丁网','道客巴巴']);assert.deepEqual(names('docin_upload'),['豆丁网']);
 assert.deepEqual(names('iesdouyin.com'),['抖音-文章']);assert.deepEqual(names('雪球'),['雪球']);
 assert.deepEqual(names('腾讯新闻'),['企鹅号']);assert.deepEqual(names('掘金'),['稀土掘金']);
 assert.deepEqual(names(''),chinesePlatformNames);
});
test('editors in both languages can open the article directory; the publishing queue uses the overview refresh button',()=>{
 const zh=ui(),en=ui('en');
 for(const ctx of [zh,en]){
  const articles=vm.runInContext('articlesPanel()',ctx),heading=vm.runInContext('headingActions()',ctx);
  assert.match(articles,/data-act="manual-publishing" data-id="approved"/);
  assert.doesNotMatch(articles,/data-act="manual-publishing" data-id="draft"/);
  assert.match(articles,/data-act="article-submit" data-id="draft"/);
  assert.match(articles,/data-act="publication-new" data-id="approved"/);
  assert.equal((heading.match(/<button\b/g)||[]).length,2);
  assert.match(heading,/data-act="global-search"/);
  assert.match(heading,/data-act="reload-page"/);
  const overview=vm.runInContext("route='overview';headingActions()",ctx);
  assert.equal(heading.match(/<button data-act="reload-page".*?<\/button>/)[0],overview.match(/<button data-act="reload-page".*?<\/button>/)[0]);
  vm.runInContext("route='publishing'",ctx);
 }
 assert.equal(vm.runInContext('manualPublishingEnabled()',en),true);
 assert.throws(()=>vm.runInContext("manualPublishingDialog('draft')",en),/Review the current article version first/);
 assert.throws(()=>vm.runInContext("manualPublishingDialog('draft')",zh),/请先审核/);
 assert.equal(vm.runInContext("user={role:'reviewer'};manualPublishingEnabled()",zh),false);
 assert.equal(vm.runInContext("user={role:'reviewer'};manualPublishingEnabled()",en),false);
 assert.doesNotMatch(vm.runInContext('articlesPanel()',en),/data-act="manual-publishing"/);
 assert.doesNotMatch(vm.runInContext('headingActions()',zh),/manual-publishing/);
});
test('international directory uses the same platforms and URLs for English, Russian and Spanish',()=>{
 const ctx=ui('en'),html=vm.runInContext('manualPublishingPanel(data.articles[0])',ctx);
 const cardNames=[...html.matchAll(/<span class="manual-platform-info"><strong>([^<]+)<\/strong><\/span>/g)].map(m=>m[1]);
 assert.deepEqual(cardNames,['Reddit','LinkedIn','Quora','Medium','Facebook','X Articles','Substack','WordPress.com','Blogger','DEV Community','HackerNoon','Hashnode','Tumblr','SlideShare']);
 assert.equal((html.match(/target="_blank" rel="noopener noreferrer"/g)||[]).length,14);
 const hrefs=[...html.matchAll(/href="([^"]+)"/g)].map(m=>new URL(m[1]));
 assert.ok(hrefs.every(url=>url.protocol==='https:'));
 assert.equal(new Set(hrefs.map(url=>url.hostname)).size,14);
 assert.match(html,/aria-label="Open Reddit publishing page \(new tab\)"/);
 assert.match(html,/14 platforms/);assert.match(html,/Copy title/);assert.match(html,/Copy body \(Markdown\)/);
 assert.match(html,/Search platform names/);assert.match(html,/No matching platforms/);
 assert.doesNotMatch(html,/知乎|微信公众号|复制正文/);
 for(const code of ['ru','es']){
  const localized=vm.runInContext('manualPublishingPanel(data.articles[0])',ui(code));
  assert.deepEqual([...localized.matchAll(/href="([^"]+)"/g)].map(m=>m[1]),hrefs.map(url=>url.href));
  assert.doesNotMatch(localized,/知乎|微信公众号|Open Reddit publishing page/);
 }
 const names=q=>JSON.parse(vm.runInContext('JSON.stringify(manualPublishingMatches('+JSON.stringify(q)+').map(p=>p.name))',ctx));
 assert.deepEqual(names('twitter'),['X Articles']);assert.deepEqual(names('LinkedIn pulse'),['LinkedIn']);
 assert.deepEqual(names('Developer community'),['DEV Community','Hashnode']);
 assert.deepEqual(names('  PDF  '),['SlideShare']);assert.deepEqual(names('missing platform'),[]);
 assert.deepEqual(names(''),cardNames);
});
test('drawer interaction filters and restores cards, and copies the article without creating a task',async()=>{
 const ctx=ui();
 const input={value:'',addEventListener(_,fn){this.input=fn;},focus(){this.focused=true;}};
 const grid={innerHTML:'',hidden:false},count={textContent:''},empty={hidden:true};
 const status={textContent:''},fallback={hidden:true,value:'',focus(){},select(){this.selected=true;}};
 const copy={dataset:{publishCopy:'body'},addEventListener(_,fn){this.click=fn;}};
 const controls={'[data-publish-search]':input,'.manual-platform-grid':grid,'[data-publish-count]':count,'.manual-publish-empty':empty,'.manual-copy-feedback':status,'.manual-copy-fallback':fallback};
 const body=ctx.document.querySelector('#dialog-body');
 body.querySelector=key=>controls[key];body.querySelectorAll=()=>[copy];
 // The common modal helper invokes initTables() before binding the directory.
 const oldQueryAll=body.querySelectorAll;
 body.querySelectorAll=selector=>selector==='.table-shell'?[]:oldQueryAll();
 const clipboard=[];
 ctx.navigator={clipboard:{writeText:async value=>clipboard.push(value)}};
 vm.runInContext("data.articles[0].body='## 原文\\n\\n测试正文';manualPublishingDialog('approved')",ctx);
 assert.equal(input.focused,true);
 input.value='资讯媒体';input.input();assert.equal((grid.innerHTML.match(/manual-platform-card/g)||[]).length,7);assert.equal(count.textContent,'7 个平台');
 input.value='分类信息';input.input();assert.match(grid.innerHTML,/58同城/);assert.doesNotMatch(grid.innerHTML,/分类信息/);assert.equal(count.textContent,'1 个平台');
 input.value='文档分享';input.input();assert.match(grid.innerHTML,/豆丁网/);assert.doesNotMatch(grid.innerHTML,/文档分享/);assert.equal(count.textContent,'3 个平台');
 input.value='雪球';input.input();assert.match(grid.innerHTML,/雪球/);assert.equal(count.textContent,'1 个平台');
 input.value='不存在';input.input();assert.equal(empty.hidden,false);assert.equal(grid.hidden,true);
 input.value='';input.input();assert.equal(empty.hidden,true);assert.equal(grid.hidden,false);assert.equal(count.textContent,'35 个平台');
 assert.equal((grid.innerHTML.match(/manual-platform-card/g)||[]).length,chinesePlatformNames.length);
 await copy.click();assert.deepEqual(clipboard,['## 原文\n\n测试正文']);assert.match(status.textContent,/正文已复制/);
 ctx.navigator.clipboard.writeText=async()=>{throw Error('Denied');};
 await copy.click();assert.equal(fallback.hidden,false);assert.equal(fallback.selected,true);assert.equal(fallback.value,'## 原文\n\n测试正文');
});
