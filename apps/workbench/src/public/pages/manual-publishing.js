// Chinese publishing entry points, ordered by broad AI source relevance and
// publishing suitability. Douyin is the requested fixed first choice.
// https://www.newrank.cn/article/detail/34813
// https://www.meijieguo.cn/source
const chinesePublishingPlatforms = [
 {id:'douyin',type:'social',domain:'douyin.com',citationDomains:['iesdouyin.com'],name:'抖音-文章',alternateNames:['抖音'],category:'社交媒体',mark:'抖',aliases:'douyin 抖音 文章 图文',url:'https://creator.douyin.com/creator-micro/content/upload?enter_from=dou_web'},
 {id:'baijiahao',type:'media',domain:'baijiahao.baidu.com',name:'百家号',category:'资讯媒体',mark:'百',aliases:'baijiahao 百度 baidu',url:'https://baijiahao.baidu.com/builder/rc/edit?type=news&is_from_cms=1'},
 {id:'wechat',type:'social',domain:'mp.weixin.qq.com',name:'微信公众号',category:'社交媒体',mark:'微',aliases:'wechat weixin 微信 公众平台 公众号',url:'https://mp.weixin.qq.com/'},
 {id:'sohu',type:'media',domain:'sohu.com',name:'搜狐号',category:'资讯媒体',mark:'搜',aliases:'sohu 搜狐',url:'https://mp.sohu.com/mpfe/v4/contentManagement/news/addarticle?contentStatus=1'},
 {id:'zhihu',type:'community',domain:'zhihu.com',name:'知乎',category:'问答社区',mark:'知',aliases:'zhihu 专栏',url:'https://zhuanlan.zhihu.com/write'},
 {id:'toutiao',type:'media',domain:'toutiao.com',name:'今日头条',category:'资讯媒体',mark:'头',aliases:'toutiao 头条号',url:'https://mp.toutiao.com/profile_v4/graphic/publish?from=toutiao_pc'},
 {id:'netease',type:'media',domain:'163.com',name:'网易号',category:'资讯媒体',mark:'网',aliases:'netease 163 网易',url:'https://mp.163.com/subscribe_v4/index.html#/article-publish'},
 {id:'qiehao',type:'media',domain:'news.qq.com',citationDomains:['new.qq.com','view.inews.qq.com','page.om.qq.com'],name:'企鹅号',alternateNames:['腾讯新闻','腾讯内容开放平台'],category:'资讯媒体',mark:'企',aliases:'腾讯新闻 腾讯内容开放平台 企鹅 qiehao qq',url:'https://om.qq.com/'},
 {id:'xiaohongshu',type:'social',domain:'xiaohongshu.com',name:'小红书',category:'社交媒体',mark:'红',aliases:'xiaohongshu xhs rednote 小红书 笔记',url:'https://creator.xiaohongshu.com/'},
 {id:'smzdm',type:'community',domain:'smzdm.com',name:'什么值得买',category:'消费社区',mark:'值',aliases:'smzdm 值得买 新巢 商家号 消费评测',url:'https://shangjia.smzdm.com/'},
 {id:'weibo',type:'social',domain:'weibo.com',citationDomains:['weibo.cn'],name:'微博',category:'社交媒体',mark:'博',aliases:'weibo 新浪微博 头条文章 长文',url:'https://weibo.com/'},
 {id:'sinafinance',type:'media',domain:'finance.sina.com.cn',citationDomains:['cj.sina.com.cn','c.sina.com.cn','finance.sina.cn'],name:'新浪财经头条',category:'财经媒体',mark:'新',aliases:'sina 新浪财经 财经头条 财经头条号',url:'https://author-c.sina.com.cn/article'},
 {id:'bilibili',type:'social',domain:'bilibili.com',name:'B站专栏',alternateNames:['B站','哔哩哔哩'],category:'创作社区',mark:'B',aliases:'bilibili 哔哩哔哩 b站 专栏 图文',url:'https://member.bilibili.com/'},
 {id:'xueqiu',type:'community',domain:'xueqiu.com',name:'雪球',category:'财经社区',mark:'球',aliases:'xueqiu snowball 投资 财经 长文 专栏',url:'https://mp.xueqiu.com/write/'},
 {id:'eastmoney',type:'media',domain:'eastmoney.com',name:'东方财富号',alternateNames:['财富号','东方财富'],category:'财经媒体',mark:'财',aliases:'eastmoney 东方财富 财富号 股吧 财经',url:'https://mp.eastmoney.com/'},
 {id:'dayu',type:'media',domain:'dayu.com',citationDomains:['uc.cn','ucweb.com'],name:'大鱼号',category:'资讯媒体',mark:'鱼',aliases:'dayu 阿里 UC头条 UC浏览器',url:'https://mp.dayu.com/'},
 {id:'ifeng',type:'media',domain:'ifeng.com',name:'大风号',alternateNames:['凤凰号','凤凰新闻'],category:'资讯媒体',mark:'凤',aliases:'ifeng 凤凰网 凤凰号 凤凰新闻',url:'https://mp.ifeng.com/'},
 {id:'csdn',type:'industry',domain:'csdn.net',name:'CSDN',category:'技术社区',mark:'C',aliases:'csdn 程序员 博客 技术 开发',url:'https://editor.csdn.net/md/'},
 {id:'juejin',type:'industry',domain:'juejin.cn',name:'稀土掘金',alternateNames:['掘金'],category:'技术社区',mark:'掘',aliases:'juejin 掘金 技术博客 开发者',url:'https://juejin.cn/editor/drafts/new'},
 {id:'tencentcloud',type:'industry',domain:'cloud.tencent.com',name:'腾讯云开发者社区',category:'技术社区',mark:'云',aliases:'tencent cloud 云+社区 腾讯云 技术博客 开发者',url:'https://cloud.tencent.com/developer/article/write-new'},
 {id:'cnblogs',type:'industry',domain:'cnblogs.com',name:'博客园',category:'技术社区',mark:'园',aliases:'cnblogs 博客 开发者 技术',url:'https://i.cnblogs.com/'},
 {id:'51cto',type:'industry',domain:'51cto.com',name:'51CTO博客',category:'技术社区',mark:'51',aliases:'51cto 技术博客 开发者',url:'https://blog.51cto.com/blogger/publish'},
 {id:'segmentfault',type:'industry',domain:'segmentfault.com',name:'SegmentFault 思否',category:'技术社区',mark:'S',aliases:'segmentfault 思否 技术问答 开发者',url:'https://segmentfault.com/write'},
 {id:'oschina',type:'industry',domain:'oschina.net',name:'开源中国',category:'技术社区',mark:'开',aliases:'oschina osc 开源中国 技术博客',url:'https://www.oschina.net/blog/write'},
 {id:'tieba',type:'community',domain:'tieba.baidu.com',name:'百度贴吧',category:'讨论社区',mark:'贴',aliases:'baidu tieba 百度 贴吧 发帖',url:'https://tieba.baidu.com/'},
 {id:'jingyan',type:'community',domain:'jingyan.baidu.com',name:'百度经验',category:'知识分享',mark:'验',aliases:'baidu jingyan 百度 经验 教程',url:'https://jingyan.baidu.com/'},
 {id:'wenku',type:'other',domain:'wenku.baidu.com',name:'百度文库',category:'文档分享',mark:'文',aliases:'baidu wenku 百度 文库 PDF 文档 上传',url:'https://wenku.baidu.com/?forcewk=1'},
 {id:'jianshu',type:'community',domain:'jianshu.com',name:'简书',category:'图文创作',mark:'简',aliases:'jianshu 写文章 博客',url:'https://www.jianshu.com/writer'},
 {id:'douban',type:'community',domain:'douban.com',name:'豆瓣日记',category:'图文创作',mark:'豆',aliases:'douban 豆瓣 日记 长文',url:'https://www.douban.com/note/create'},
 {id:'woshipm',type:'industry',domain:'woshipm.com',name:'人人都是产品经理',category:'垂直媒体',mark:'产',aliases:'woshipm 产品 运营 设计 投稿',url:'https://www.woshipm.com/'},
 {id:'tmtpost',type:'industry',domain:'tmtpost.com',name:'钛媒体',category:'垂直媒体',mark:'钛',aliases:'tmtpost 钛度号 科技 财经 投稿',url:'https://www.tmtpost.com/about/write'},
 {id:'huxiu',type:'industry',domain:'huxiu.com',name:'虎嗅',category:'垂直媒体',mark:'虎',aliases:'huxiu 虎嗅网 商业 科技 投稿',url:'https://m.huxiu.com/contribute/article'},
 {id:'docin',type:'other',domain:'docin.com',name:'豆丁网',category:'文档分享',mark:'豆',aliases:'docin 豆丁 文档 上传',url:'https://www.docin.com/app/docin_upload/index'},
 {id:'doc88',type:'other',domain:'doc88.com',name:'道客巴巴',category:'文档分享',mark:'道',aliases:'doc88 道客巴巴 PDF 文档 上传',url:'https://www.doc88.com/'},
 {id:'58',type:'other',domain:'58.com',name:'58同城',category:'分类信息',mark:'58',aliases:'58 同城 58.com',url:'https://post.58.com/hy/predictpost/2/s5?ertry_source=main&page_from=main&PGTID=0d000000-0000-2cf0-da71-5f13992d3972&ClickID=2'}
];
// Default order balances observed AI citation prominence with suitability for
// publishing articles. The channel list can promote sources cited for the brand.
// https://www.meltwater.com/en/intelligence-hub/ai-search-visibility-report-november-2026
// https://cituna.com/learn/ai-citation-study
const internationalPublishingPlatforms = [
 {id:'reddit',type:'community',domain:'reddit.com',name:'Reddit',category:'Discussion forum',mark:'R',aliases:'reddit subreddit discussion community',url:'https://www.reddit.com/submit'},
 {id:'linkedin',type:'social',domain:'linkedin.com',name:'LinkedIn',category:'Professional network',mark:'in',aliases:'linkedin pulse articles newsletter b2b',url:'https://www.linkedin.com/article/new/'},
 {id:'quora',type:'community',domain:'quora.com',name:'Quora',category:'Q&A community',mark:'Q',aliases:'quora answers questions spaces',url:'https://www.quora.com/answer'},
 {id:'medium',type:'media',domain:'medium.com',name:'Medium',category:'Blog platform',mark:'M',aliases:'medium stories articles publications',url:'https://medium.com/new-story'},
 {id:'facebook',type:'social',domain:'facebook.com',name:'Facebook',category:'Social media',mark:'f',aliases:'facebook meta business suite pages',url:'https://business.facebook.com/latest/home'},
 {id:'x',type:'social',domain:'x.com',citationDomains:['twitter.com'],name:'X Articles',category:'Social media',mark:'X',aliases:'x twitter long form articles premium',url:'https://x.com/compose/articles'},
 {id:'substack',type:'media',domain:'substack.com',name:'Substack',category:'Newsletter',mark:'S',aliases:'substack blog newsletter publication',url:'https://substack.com/publish'},
 {id:'wordpress',type:'website',domain:'wordpress.com',name:'WordPress.com',category:'Blog platform',mark:'W',aliases:'wordpress blog cms',url:'https://wordpress.com/posts'},
 {id:'blogger',type:'website',domain:'blogspot.com',name:'Blogger',category:'Blog platform',mark:'B',aliases:'blogger blogspot.com google blog',url:'https://www.blogger.com/blogs'},
 {id:'devto',type:'industry',domain:'dev.to',name:'DEV Community',category:'Developer community',mark:'D',aliases:'dev.to forem developer technology blog',url:'https://dev.to/new'},
 {id:'hackernoon',type:'industry',domain:'hackernoon.com',name:'HackerNoon',category:'Technology media',mark:'H',aliases:'hackernoon tech technology editorial submission',url:'https://app.hackernoon.com/new'},
 {id:'hashnode',type:'industry',domain:'hashnode.com',name:'Hashnode',category:'Developer community',mark:'#',aliases:'hashnode developer technology blog',url:'https://hashnode.com/draft'},
 {id:'tumblr',type:'social',domain:'tumblr.com',name:'Tumblr',category:'Blog platform',mark:'t',aliases:'tumblr microblog text post',url:'https://www.tumblr.com/new/text'},
 {id:'slideshare',type:'other',domain:'slideshare.net',name:'SlideShare',category:'Document sharing',mark:'S',aliases:'slideshare pdf presentation document upload scribd',url:'https://www.slideshare.net/upload'}
];
const publishingPresetsForLanguage=()=>uiLanguage==='zh-CN'?chinesePublishingPlatforms:internationalPublishingPlatforms;
const manualPublishingEnabled=()=>isEdit();
const manualPublishExternalIcon='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4"/></svg>';
function publishingPlatformSearchText(p){
 return [p.name,p.category,p.aliases,p.domain,...(p.citationDomains||[]),p.url].join(' ');
}
function manualPublishingMatches(query,platforms=publishingPresetsForLanguage()){
 const terms=String(query||'').normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
 return platforms.filter(p=>terms.every(term=>publishingPlatformSearchText(p).normalize('NFKC').toLowerCase().includes(term)));
}
function manualPublishingCards(platforms){
 return platforms.map(p=>'<li><a class="manual-platform-card" href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(uiText('打开'+p.name+'发布页（新标签页）'))+'">'+
  '<span class="manual-platform-mark manual-platform-'+esc(p.id)+'" aria-hidden="true">'+text(p.mark)+'</span>'+
  '<span class="manual-platform-info"><strong>'+text(p.name)+'</strong></span>'+
  '<span class="manual-platform-arrow">'+manualPublishExternalIcon+'</span></a></li>').join('');
}
function manualPublishingPanel(article){
 const platforms=publishingPresetsForLanguage();
 return '<div class="manual-publishing-panel">'+
  (article?duplicateSlot+'<section class="manual-publish-article"><div class="manual-publish-article-label"><span>'+text(uiText('当前稿件'))+'</span><span>v'+text(article.current_version)+'</span></div>'+
   '<strong translate="no">'+text(article.title)+'</strong><div class="manual-publish-copy actions"><button type="button" data-publish-copy="title">'+text(uiText('复制标题'))+'</button><button type="button" data-publish-copy="body">'+text(uiText('复制正文（Markdown）'))+'</button></div>'+
   '<div class="manual-copy-feedback" role="status" aria-live="polite"></div><textarea class="manual-copy-fallback" aria-label="'+esc(uiText('手动复制内容'))+'" readonly hidden></textarea></section>':'')+
  '<p class="manual-publish-note">'+text(uiText('选择平台，在新标签页登录并手动发布'+(article?'当前稿件':'文章')+'。请先确认发布授权。'))+'</p>'+
  '<div class="manual-publish-tools"><div class="manual-publish-search">'+searchField(uiText('搜索平台名称'),'data-publish-search autocomplete="off"')+'</div>'+
  '<div class="manual-publish-list-heading"><h3>'+text(uiText('全部平台'))+'</h3><span data-publish-count role="status">'+text(uiText(platforms.length+' 个平台'))+'</span></div></div>'+
  '<ul class="manual-platform-grid" aria-label="'+esc(uiText('发布平台列表'))+'">'+manualPublishingCards(platforms)+'</ul>'+
  '<div class="manual-publish-empty" hidden><strong>'+text(uiText('没有匹配的平台'))+'</strong><p>'+text(uiText('试试其他关键词，或清空搜索。'))+'</p></div>'+
  '<p class="manual-publish-footnote">'+text(uiText('打开发布页不代表发布成功。发布后可在「发布中心」登记公开链接。'))+'</p></div>';
}
function manualPublishingDialog(id){
 if(!manualPublishingEnabled())return;
 const article=id?by('articles',id):null;
 if(id&&(!article||article.status!=='approved'))throw Error(uiText('请先审核当前稿件版本。'));
 modal(article?'发布文章':'发布平台',[['','','display',manualPublishingPanel(article)]],null,'manual-publishing');
 const body=$('#dialog-body'),search=body.querySelector('[data-publish-search]'),grid=body.querySelector('.manual-platform-grid'),
  count=body.querySelector('[data-publish-count]'),empty=body.querySelector('.manual-publish-empty');
 search.addEventListener('input',()=>{
  const matches=manualPublishingMatches(search.value);
  grid.innerHTML=manualPublishingCards(matches);
  count.textContent=uiText(matches.length+' 个平台');
  grid.hidden=!matches.length;empty.hidden=Boolean(matches.length);
 });
 if(article){
  if(body.querySelector('[data-duplicate-check]'))duplicateChecker([article])(publishingPresetsForLanguage());
  const status=body.querySelector('.manual-copy-feedback'),fallback=body.querySelector('.manual-copy-fallback');
  for(const button of body.querySelectorAll('[data-publish-copy]'))button.addEventListener('click',async()=>{
   const key=button.dataset.publishCopy,value=String(article[key]??''),label=key==='title'?'标题':'正文';
   fallback.hidden=true;
   try{
    if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
    await navigator.clipboard.writeText(value);
    status.textContent=uiText(label+'已复制，可前往平台粘贴。');
   }catch{
    status.textContent=uiText('浏览器未允许自动复制，请手动复制下方内容。');
    fallback.value=value;fallback.hidden=false;fallback.focus();fallback.select();
   }
  });
 }
 search.focus();
}
handlers['manual-publishing']=manualPublishingDialog;
