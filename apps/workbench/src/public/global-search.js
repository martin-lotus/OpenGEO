function globalSearchButton(){
 const shortcut=typeof navigator!=='undefined'&&/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K';
 return '<button type="button" class="command-trigger" data-act="global-search" aria-haspopup="dialog" aria-keyshortcuts="Meta+k Control+k">'+
  icon('search')+text(uiText('全局搜索'))+'<kbd>'+shortcut+'</kbd></button>';
}

const commandLimit=6;
// Only list destinations and forms. Never dispatch a save, import or external request from search.
function commandFeatures(){
 const admin=user?.role==='admin',edit=isEdit();
 const features=[];
 function group(page,rows){
  for(const [title,aliases='',target='',allowed=true] of rows){
   if(allowed)features.push({page,title,aliases,target});
  }
 }
 group('settings',[
  ['界面语言','语言设置 中文 英语 俄语 西班牙语 English language русский español','#language'],
  ['退出登录','注销账号 登出','#logout'],
  ['外观','主题设置 深色模式 浅色模式 暗色模式 夜间模式 亮色模式 跟随系统 theme','#appearance']
 ]);
 group('settings/system',[
  ['模型配置','模型设置 配置模型 默认模型 大模型 模型管理 模型厂商 模型服务 切换模型 API 配置 API Key 密钥 接口地址 Base URL 模型 ID 连接测试 LLM OpenAI GPT DeepSeek 豆包 火山方舟 Kimi Claude Anthropic 通义千问 Qwen 智谱 GLM 混元 MiniMax Perplexity Grok Gemini 自定义 API model settings'],
  ['添加模型 API','新增模型 添加模型 配置 API key 接口密钥 测试连接','@model-new',admin],
  ['配置元宝搜索','元宝搜索 API WSA SearchPro 密钥 旗舰版 通用版','@yuanbao-search-settings',admin],
  ['初始化与权限','用户管理 成员管理 角色权限 账号权限 导入交接备份', '',admin],
  ['添加用户','新增内部成员 新建用户','@user-new',admin]
 ]);
 group('brand',[
  ['品牌知识库','飞书文档 连接飞书 同步资料 资料库'],
  ['写作模板','提示词 研究与质量标准 文章类型 模版 管理模板与版本 话术资料库','.template-panel > summary, [data-panel-title="写作模板"]'],
  ['事实与证据','事实库 核验事实 公开证据'],
  ['资料整理记录','整理品牌资料'],
  ['新增品牌','添加品牌 新建产品','@brand-edit',edit],
  ['新增事实','添加证据','@fact-edit',edit]
 ]);
 group('settings/resources',[
  ['发布渠道','渠道管理 编辑渠道 渠道配置'],
  ['账号资源','发布账号 账号管理 账号配置 账户管理'],
  ['执行环境','浏览器环境 设备管理 电脑 设备配置'],
  ['新增渠道','添加渠道','@channel-edit',edit],
  ['新增账号','添加账号','@account-edit',edit],
  ['新增设备','添加设备','@device-edit',edit]
 ]);
 group('overview',[
  ['设置时间范围','日期筛选 时间段 报表周期 自定义时间范围','@report-preset:custom'],
  ['指标口径','指标定义 引用率 有效回答','.metric-defs'],
  ['品牌表现趋势','提及率 推荐率 趋势图 趋势数据','#overview-performance-title'],
  ['各 AI 平台表现','各平台提及 各 AI 平台品牌提及率','#overview-platform-title'],
  ['自动采样结果','采样汇总'],['待执行任务'],['最近内容'],['询盘登记','线索管理 跟进'],
  ['登记询盘','人工登记询盘 新增询盘','@inquiry-new',edit]
 ]);
 group('website',[
  ['开始检测','官网体检 网站诊断 GEO 评分 Schema robots sitemap','#website-url',edit],
  ['诊断历史','官网报告 检测记录 历史复测','[data-panel-title="诊断历史"]']
 ]);
 group('questions',[
  ['回收站','已删除问题','[data-act="question-trash"]'],
  ['场景拓词','拓展客户问题 关键词 问题生成 扩词 新增问题','@question-new',edit],
  ['客户问题研究','意图分析 问题簇','',edit],
  ['问题研究记录','研究历史','',edit],
  ['导入问题','批量导入 客户问题导入','@question-import',edit],
  ['手动新增问题','添加问题 新建问题','@question-edit',edit],
  ['导出 CSV','导出问题','[data-act="question-csv"]'],
  ['导出 JSON','导出问题','[data-act="question-export"]']
 ]);
 group('content/optimize',[['导入旧文优化','改写文章 优化旧文','@editorial-new:rewrite',edit]]);
 group('monitor/answers',[
  ['监测设置','浏览器设置 Chrome 配置 采集设置 采集间隔','@web-settings',admin],
  ['开始监测','新建监测 创建采集 批量采样','@web-start',edit],
  ['采集准备','检查浏览器 浏览器连接 官方 API','.monitor-connection'],
  ['监测记录','监测进度 采集批次 采集记录'],
  ['回答记录','AI 回答 回答原文 引用链接 复核回答'],
  ['历史采集任务','历史周期计划 采集任务明细 历史豆包人工任务','.monitor-disclosure > summary']
 ]);
 group('monitor/results',[
  ['AI 信源分析','引用域名 引用页面 竞品 自有引用 信源样本'],
  ['竞品曝光对比','竞品分析 竞争品牌 提及率 推荐缺口 竞品推荐率'],
  ['各平台品牌表现','平台对比'],['哪些问题还没获得推荐','推荐缺口'],['发布后复测','复测安排'],
  ['回答统计明细','统计明细与导出 下载 JSON 导出报表'],
  ['下载 CSV','下载报表 导出 CSV','[data-act="report-csv"]']
 ]);
 group('monitor/detail',[['趋势样本','采样明细 查看采样明细','[data-panel-title^="趋势对应的回答"]'],['待复核回答 · 尚未计入趋势']]);
 group('publishing/queue',queueGroups.map(([key,label])=>[label,'发布队列','[data-queue-group="'+key+'"]']));
 group('publishing/publications',[['登记公开链接','录入链接 登记网址','@published-url-new',edit]]);
 group('tasks',[
  ['本地写作助手','本地助手 WorkBuddy TRAE Kimi Code Claude Code Antigravity OpenCode 写作客户端 更换客户端 接入指令 扫描 工作目录'],
  ['每周自动写稿','自动写作 定时写作 新增排期 编辑排期 每周排期','#weekly-writing-title'],
  ['智能调度','调度设置 模型额度 冷却 并发','@scheduler-view'],
  ['任务队列','任务列表','#task-queue-title'],
  ['需处理','失败任务 异常任务 待人工 待复核 结果未知','[data-act="task-attention"]'],
  ['新建人工任务','新增任务 创建任务','@task-new',edit],
  ['采样证据与回执','采样附件','evidence:task'],
  ['选择采样任务','采样 / 复测任务','evidence:task'],
  ['刷新任务','重新加载采样任务','evidence:refresh'],
  ['下载版本快照','证据包','evidence:package'],
  ['上传原文或截图','上传受控附件 证据文件','evidence:file',edit],
  ['附件要求','附件大小 文件格式','evidence:requirements'],
  ['采集来源与方式','采集方式与会话','evidence:source',edit],
  ['实际观察时间','本机时区','evidence:observed_at',edit],
  ['搜索文件名','搜索当前任务附件 核验状态 复制引用 ID','evidence:search'],
  ['批量回执预览','回执 JSON 导入回执','evidence:receipts'],
  ['回执 JSON 文件','选择回执文件','evidence:receipt-file',edit],
  ['导入格式','回执格式','evidence:format'],
  ['校验并预览','确认导入预览中的可用项','evidence:preview',edit]
 ]);
 // Row commands focus the action so that selecting a result never changes a record.
 function controls(page,entries){
  group(page,entries.map(([title,act,allowed=true,aliases=''])=>[title,aliases,'[data-act="'+act+'"]',allowed]));
 }
 const review=isReview();
 group('overview',[
  ...trendMetrics.map((m,i)=>[m.label,'切换趋势指标','[data-act="trend-metric"][data-id="'+i+'"]']),
  ['近 7 天','最近一周 7天','[data-act="report-preset"][data-id="7"]'],
  ['近 30 天','最近一个月 30天','[data-act="report-preset"][data-id="30"]'],
  ['全部时间','不限时间 全部日期 全部历史','[data-act="report-preset"][data-id="all"]'],
  ['查看趋势数据','每日数据 明细表','#daily-trend summary'],
  ['有效回答','待核验 已审核原创 公开原创 已核验发布 待处理任务','.output-summary'],
  ['全部任务','任务中心','[data-act="nav"][data-id="tasks"]'],
  ['切换品牌','当前品牌 全部品牌 品牌筛选','#brand']
 ]);
 group('questions',[
  ['搜索问题','客户问题库 问题搜索 主题 来源','#question-search'],
  ['筛选问题状态','启用 停用','[data-question-filter="status"]'],
  ['筛选问题分组','文章类型','[data-question-filter="genre"]'],
  ['问题分组','修改分组','[data-question-genre]',edit],
  ['问题状态','启用问题 停用问题','[data-question-status]',edit],
  ['批量创作','从问题创作 选择问题 批量监测 批量启用 停用 删除问题','[data-question-pick-page]',edit],
  ['恢复问题','还原问题','[data-act="question-restore"]',edit],
  ['历史批次','历史拓词批次 候选问题','@scene-history',edit],
  ['补充场景条件','决策阶段 客户处于哪个决策阶段','#scene-form [name="stage"]',edit],
  ['入库归属品牌','场景拓词品牌','#scene-form [name="brand_id"]',edit],
  ...Object.entries(sceneLabels).map(([key,label])=>[label,'场景拓词','#scene-form [name="'+key+'"]',edit]),
  ['组合与数量','候选上限','#scene-form [name="count"]',edit],
  ['手动选择组合方式','组合规则','.scene-rule-options > summary',edit],
  ['AI 生成问题','生成问句','#scene-generate',edit],
  ['研究客户问题','意图研究','@editorial-new:intent',edit]
 ]);
 controls('questions',[['监测启用问题','question-sample-brand',edit],['AI 补词','scene-suggest',edit],['问题详情','question-detail'],['创作','question-create',edit],['删除问题','question-delete',edit]]);
 group('content/articles',[['稿件','文章列表'],['从问题创作','选择客户问题','[data-act="nav"][data-id="questions"]',edit]]);
 controls('content/articles',[
  ['智能配图','article-illustrate',edit,'插图 配图推荐'],
  ['查看稿件','article-detail',true,'版本记录 引用与资料 下载 Markdown GEO 质量检查 章节'],
  ['编辑稿件','article-edit',edit],['优化标题','editorial-title',edit],['优化正文','editorial-article',edit],
  ['渠道改写','article-adapt',edit],['提交审核','article-submit',edit],['审核稿件','article-review',review],
  ['发布文章','publication-new',edit,'安排发布'],['手动发布平台','manual-publishing',manualPublishingEnabled()]
 ]);
 group('content/topics',[['待写与暂缓','内容缺口']]);
 controls('content/topics',[['资料与来源','research-detail'],['来源回答','answer-detail'],['开始创作','topic-start',edit],['暂缓选题','topic-state',edit,'恢复待写'],['继续写作','article-new',edit],['写作任务包','draft-task',edit]]);
 group('content/optimize',[['内容优化记录','改写历史']]);
 group('monitor/answers',[
  ['只看待复核','待复核筛选','#answer-review-only'],['搜索回答','搜索问题、品牌或平台','#answer-search'],
  ['采集任务明细','历史批次明细'],['历史周期计划','采集计划'],['历史豆包人工任务','豆包手动采集']
 ]);
 controls('monitor/answers',[['检查浏览器','web-check',edit],['查看进度','web-run-detail',true,'监测进度与回答'],['停止采集','web-run-cancel',edit],['查看回答','answer-detail',true,'回答原文与引用'],['复核回答','answer-eval',review,'修改判断'],['据此创作','opportunity-new',edit],['查看任务','batch-tasks']]);
 controls('monitor/results',[['下载 JSON','report-json'],['查看样本','monitor-gap']]);
 group('monitor/results',[['统计明细与导出','导出统计','#monitor-export'],['查看复测安排','发布复测计划','#retest-schedule']]);
 group('monitor/detail',[['查看回答原文','趋势样本回答','[data-act="answer-detail"]']]);
 for(const [tab] of publishingTabs){
  group('publishing/'+tab,[
   [tab==='channels'?'搜索渠道名称':'搜索文章、渠道或链接','搜索发布','[data-publishing-search]'],
   ['筛选发布状态','全部状态','[data-publishing-filter="status"]'],
   ['筛选发布渠道','全部渠道','[data-publishing-filter="channel"]',tab!=='channels']
  ]);
 }
 group('publishing/queue',[['批量发布','选择稿件 选择本页','[data-publishing-pick-page]',edit]]);
 controls('publishing/queue',[['导入 Markdown 文件夹','markdown-import',edit],['同步浏览器账号','media-discover',edit],['分发记录','media-jobs',edit],['分发设置','media-settings',edit],['查看发布进度','publishing-article-progress'],['查看本地稿件','publishing-local-detail'],['发布稿件','publishing-create',edit,'发布查重 重复发布 正文相似度']]);
 controls('publishing/publications',[['查看发布记录','publication-detail'],['查看公开链接','publishing-url-detail'],['登记回执','publication-receipt',edit],['核验发布','publication-verify',review],['检查历史','publication-checks'],['检查发布链接','publication-check',edit],['安排复测','retest-new',edit],['手动发布','publication-manual',edit]]);
 controls('publishing/channels',[['同步浏览器账号','media-discover',edit,'同步派 插件 刷新登录状态 绑定账号']]);
 group('publishing/channels',[['添加渠道','新增发布渠道','@channel-edit',edit],['打开后台','平台后台','a.publishing-link'],['编辑发布渠道','配置预置渠道','[data-act="publishing-channel-edit"], [data-act="channel-edit"][data-id]:not([data-id=""])',edit]]);
 group('tasks',[
  ['更换客户端','配置写作客户端','@executor-settings',admin],['获取接入指令','接入本地写作助手 复制接入提示词 设置定时扫描','@executor-guide'],
  ['新增排期','新建排期 每周自动写稿','@workbuddy-weekly-new',admin],
  ['搜索任务','搜索任务名称 类型 状态','#task-search'],['筛选任务状态','任务状态','#task-status-filter'],
  ['删除所选','批量删除任务','[data-task-pick-page]',edit],
  ...executorOptions().map(([id,label])=>['使用'+label,'切换客户端','[data-act="executor-select"][data-id="'+id+'"]',admin])
 ]);
 controls('tasks',[
  ['复制工作目录','executor-copy-directory'],['下载完整扫描指令','workbuddy-scan'],['立即回收结果','workbuddy-collect',edit],
  ['编辑排期','workbuddy-weekly-settings',admin],['暂停排期','workbuddy-weekly-toggle',admin,'启用排期'],
  ['任务详情','task-detail'],['领取任务','task-claim',edit],['重试任务','task-retry',edit],['记录异常','task-wait',edit],['取消任务','task-cancel',edit],
  ['任务包','task-package'],['提交结果','manual-receipt',edit],['审核任务','manual-review',review],['采样回执','sample-receipt',edit],
  ['研究回传','research-new',edit],['稿件回传','article-new',edit],['交给本地助手','workbuddy-dispatch',edit],['查看结果','editorial-task-result']
 ]);
 group('brand',[
  ['管理模板与版本','资料库与版本历史 分类提示词与知识库 话术资料库','@writing-templates'],
  ['编辑品牌','品牌别名 竞品 官网','[data-act="brand-edit"]:not([data-id=""])',edit],
  ['修改版本','编辑事实','[data-act="fact-edit"]:not([data-id=""])',edit]
 ]);
 controls('brand',[
  ['图片素材库','image-library',edit,'上传图片 授权 配图设置'],
  ['整理资料','editorial-knowledge',edit],['问答与禁用表达','brand-editorial'],['删除品牌','brand-delete',edit],
  ['连接飞书','library-connect',admin],['立即同步','library-sync',admin],['断开连接','library-disconnect',admin],['查看资料','library-view'],
  ['查看提示词','writing-genre-view'],['研究与质量标准','writing-method'],['编辑写作模板','writing-genre-edit',admin,'测试提示词 编辑并试写 提示词对比'],
  ['事实历史','fact-history'],['核验事实','fact-review',review]
 ]);
 group('settings/resources',['渠道','账号','设备'].map((label,i)=>['编辑'+label,label+'配置','[data-act="'+['channel','account','device'][i]+'-edit"]:not([data-id=""])',edit]));
 controls('settings/system',[['修改模型 API','model-edit',admin,'编辑模型'],['设为默认','model-default',admin,'更改默认模型'],['删除模型','model-delete',admin],['导入交接备份','import-default',admin],['启用或停用用户','user-toggle',admin]]);
 // Deep link to specific fields in read-only previews and unsaved forms.
 function form(page,action,allowed,fields){
  if(!allowed)return;
  group(page,fields.map(([title,key,aliases])=>[title,aliases,'@'+action+'#'+key]));
 }
 form('settings/system','model-new',admin,[
  ['模型厂商','provider'],['接口地址（Base URL）','base_url'],['模型 ID','model'],
  ['配置名称','name'],['测试连接','model-test','连接测试'],['模型密钥','api_key','填写 API Key']
 ]);
 form('monitor/answers','web-settings',admin,[
  ['Chrome 配置名称','profile','浏览器配置'],['同平台提问间隔','interval_seconds','采集间隔'],
  ['网页端跨平台并发数','web_concurrency'],['官方 API 并发数','api_concurrency']
 ]);
 form('monitor/answers','web-start',edit,[
  ['采集方式','channel','真实网页端 官方联网 API'],['回答模式','answer_mode','思考模式 快速模式 专家模式'],
  ['选择 AI 平台','platforms'],['选择要监测的问题','question_ids'],['每题每平台提问次数','rounds']
 ]);
 form('tasks','workbuddy-weekly-new',admin,[['排期名称','name'],['执行星期','weekday'],['执行时间','time'],['时区','timezone'],['审稿后发布的账号','account_ids']]);
 group('questions',[
  ['批量监测','监测所选','[data-question-pick-page]',edit],
  ['启用所选','批量启用','[data-question-pick-page]',edit],
  ['停用所选','批量停用','[data-question-pick-page]',edit],
  ['删除所选','批量删除问题','[data-question-pick-page]',edit],
  ['恢复所选','批量恢复','[data-question-pick-page]',edit]
 ]);
 group('brand',[
  ['配置与版本','写作配置新版本','@writing-templates#writing-template-edit',admin],
  ['话术资料库','知识库原文','@writing-templates#writing-catalog'],
  ['版本历史','查看模板版本 设为当前','@writing-templates#writing-history']
 ]);
 group('content/articles',[
  ['GEO 质量检查','质量审核','article:#article-quality'],
  ['引用与资料','资料来源 引用链接','article:#article-references'],
  ['版本记录','历史版本','article:#article-versions'],
  ['下载 Markdown','导出正文','article:[data-act="article-markdown"]'],
  ['查看原问题','文章原问题','article:[data-act="question-detail"]']
 ]);
 group('questions',[
  ['新增问题','拓展客户问题','@question-new',edit],
  ['编辑问题','创建问题新版本','question:[data-act="question-edit"]',edit],
  ['监测此题','单题监测','question:[data-act="question-sample-one"]',edit]
 ]);
 group('monitor/answers',[['采集详情','会话与证据','answer:.monitor-disclosure summary']]);
 group('publishing/channels',publishingPresetsForLanguage().map(c=>[c.name,publishingPlatformSearchText(c),'channel:'+c.id]));
 return features;
}

function commandNavigation(query){
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·/_()—-]/g,'');
 const term=normalize(query),items=[];
 function add(page,title,aliases='',target='',primary=false){
  const [key,tab]=page.split('/');
  const [,parent,glyph]=pageTitles.find(([id])=>id===key);
  const sectionTitle=workbenchTabs[key]?.find(([id])=>id===tab)?.[1];
  const path=primary?[]:[parent];
  if(sectionTitle&&sectionTitle!==title)path.push(sectionTitle);
  const labels=[title,uiText(title)].map(normalize);
  const keywords=normalize([aliases,primary||sectionTitle===title?page:'',...path,...path.map(v=>uiText(v))].join(' '));
  const score=labels.includes(term)?0:labels.some(s=>s.startsWith(term))?1:labels.some(s=>s.includes(term))?2:
   keywords.includes(term)||query.split(/\s+/).every(word=>(keywords+labels.join('')).includes(normalize(word)))?3:4;
  if(score===4||(!term&&!primary))return;
  items.push({group:primary?'页面导航':'功能与设置',glyph,title:uiText(title),meta:path.map(v=>uiText(v)).join(' › '),page,target,score});
 }
 for(const [key,label] of pageTitles)add(key,label,key==='brand'?'品牌设置 品牌管理 问答与禁用表达 竞品 别名':'','',true);
 if(term){
  const aliases={articles:'稿件 文章管理 审核稿件',topics:'选题库 待写与暂缓',optimize:'优化标题 优化正文 内容优化记录',resources:'渠道账号管理',queue:'待发布 本地稿件 批量发布 手动发布'};
  for(const [key,tabs] of Object.entries(workbenchTabs)){
   for(const [id,label] of tabs)add(key+'/'+id,label,aliases[id],'[data-act="page-tab"][data-id="'+id+'"]');
  }
  for(const f of commandFeatures())add(f.page,f.title,f.aliases,f.target||'[data-panel-title="'+f.title+'"]');
 }
 return items.sort((a,b)=>a.score-b.score);
}

function missingCommand(item){
 const action=item.target||'';
 const panels={
  'settings/system':/user-/.test(action)?'初始化与权限':'模型配置',
  'settings/resources':/device/.test(action)?'执行环境':/account/.test(action)?'账号资源':'发布渠道',
  'brand':/fact/.test(action)?'事实与证据':/library/.test(action)?'品牌知识库':'品牌资料',
  'content/articles':'稿件','content/topics':'待写与暂缓',
  'monitor/answers':/web-|历史|采集/.test(action)?'监测记录':'回答记录',
  'monitor/results':/retest/.test(action)?'发布后复测':'哪些问题还没获得推荐'
 };
 const fallback={
  tasks:/executor|workbuddy-weekly|workbuddy-scan|workbuddy-collect|weekly-writing/.test(action)?'[data-panel-title="本地写作助手"]':'#task-queue-title',
  publishing:'.publishing-toolbar',questions:'#question-search',overview:'#overview-performance-title',monitor:'.monitor-heading'
 };
 const panel=panels[item.page];
 const anchor=(panel&&$('#root [data-panel-title="'+panel+'"]'))||(fallback[route]&&$('#root '+fallback[route]));
 if(anchor)focusCommandTarget(anchor,item);
 toast(item.title+' · '+uiText('当前范围没有可操作的记录，或该功能尚未启用。'));
}
function focusCommandTarget(node,item){
 for(let parent=node;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
 const menu=node.closest('.row-more-menu');
 const anchor=menu?menu.previousElementSibling:node;
 if(node.disabled){
  anchor.scrollIntoView({block:'center'});
  if(node.id==='scene-generate')$('#scene-form [name="category"]')?.focus();
  toast(uiText('请先填写必填项或检查功能配置。'));
  return;
 }
 if(!anchor.getClientRects().length){
  if(node.id==='answer-review-only')return missingCommand(item);
  return toast(uiText('请先调整筛选条件或选择记录。'));
 }
 anchor.scrollIntoView({block:'center',behavior:'instant'});
 if(menu&&!menu.matches(':popover-open'))openRowMenu(anchor);
 if(node.tabIndex<0)node.tabIndex=-1;
 node.focus({preventScroll:true});
 node.classList.add('command-destination');
 setTimeout(()=>node.classList.remove('command-destination'),2200);
 if(node.matches('[data-question-pick-page],[data-task-pick-page],[data-publishing-pick-page]'))toast(uiText('勾选记录后可使用批量操作。'));
}

function commandMatches(query,records=data){
 const term=query.toLowerCase();
 const matches=(...values)=>values.some(v=>String(v??'').toLowerCase().includes(term));
 const items=commandNavigation(query);
 function add(group,glyph,title,meta,page,action,id){
  items.push({group,glyph,title,meta,page,action,id});
 }
 if(!term)return items;
 const scope=id=>id?name(id):uiText('全部品牌');
 const info=(id,value)=>[scope(id),value].filter(Boolean).join(' · ');
 const status=s=>uiText(labels[s]||s);
 for(const a of records.articles.filter(a=>(!brand||a.brand_id===brand)&&matches(a.title,a.body)).slice(0,commandLimit)){
  add('内容工作室','content',a.title,info(a.brand_id,status(a.status)),'content/articles','article-detail',a.id);
 }
 for(const p of records.publications.filter(p=>(!brand||p.brand_id===brand)&&matches(p.title,p.channel,p.account,p.public_url)).slice(0,commandLimit)){
  add('发布记录','publishing',p.title||p.public_url,info(p.brand_id,p.channel),'publishing/publications','publication-detail',p.id);
 }
 for(const t of records.tasks.filter(t=>(!brand||!t.input?.brand_id||brand===t.input.brand_id)&&matches(t.title,status(t.state),status(t.kind))).slice(0,commandLimit)){
  add('任务中心','tasks',taskDisplayTitle(t),info(t.input?.brand_id,status(t.state)),'tasks','task-detail',t.id);
 }
 return items;
}

async function openCommandResult(item,query){
 if(item.target?.startsWith('evidence:')){
  location.assign('/evidence#'+item.target.slice(9));
  return;
 }
 if(['#language','#appearance','#logout'].includes(item.target)){
  const drawer=$('#nav-drawer');
  if(drawer.contains($('#account'))&&!drawer.open)drawer.showModal();
  if($('#preferences').hidden)$('#account').click();
  $(item.target).focus();
  return;
 }
 if(item.action==='question-detail'){
  questionQuery={page:1,page_size:20,search:query,status:'',genre:'',priority:'',deleted:'0'};
 }
 if(item.target==='#brand'){
  const drawer=$('#nav-drawer');
  if(drawer.contains($('#brand'))&&!drawer.open)drawer.showModal();
  $('#brand').focus();
  return;
 }
 if(item.page==='questions'&&!item.action){
  const deleted=['回收站','恢复问题','恢复所选'].some(title=>item.title===uiText(title))?'1':'0';
  if(questionQuery.deleted!==deleted){
   selectedQuestions.clear();
   questionQuery={page:1,page_size:20,search:'',status:'',genre:'',priority:'',deleted};
  }
 }
 if(route==='monitor'&&section!=='answers'&&item.target?.includes('report-preset'))return handlers['report-preset'](item.target==='@report-preset:custom'?'custom':$(item.target).dataset.id);
 const [page,tab]=item.page.split('/');
 if(route!==page||section!==(tab||defaultPageSection(page))||page==='questions'||item.action)await navigate(item.page);
 if(route!==page||tab&&section!==tab||$('#root > .panel.error'))return;
 if(item.action)return handlers[item.action](item.id);
 const target=item.target||'h1';
 if(target.startsWith('channel:')){
  const channel=publishingChannelRows().find(c=>c.preset?.id===target.slice(8));
  if(!channel)return missingCommand(item);
  const search=$('[data-publishing-search]');
  const status=$('[data-publishing-filter="status"]');
  status.value='';
  status.dispatchEvent(new Event('change',{bubbles:true}));
  search.value=channel.title;
  search.dispatchEvent(new Event('input',{bubbles:true}));
  const match=[...document.querySelectorAll('#publishing-list strong')].find(el=>el.textContent===channel.title);
  return focusCommandTarget(match||search,item);
 }
 if(/^(article|question|answer):/.test(target)){
  const [kind,selector]=target.split(':');
  const trigger=$('#root [data-act="'+kind+'-detail"]');
  if(!trigger)return missingCommand(item);
  await handlers[kind+'-detail'](trigger.dataset.id);
  const control=$('#dialog-body '+selector);
  if(control)focusCommandTarget(control,item);
  else toast(uiText('当前范围没有可操作的记录，或该功能尚未启用。'));
  return;
 }
 if(tab==='publications'&&/^\[data-act="(?:publication-(?:verify|manual|receipt|checks?)|retest-new)"\]$/.test(target)){
  const record=scopedPublications().find(p=>publicationActions(p).some(html=>html.includes(target.slice(1,-1))));
  if(!record)return missingCommand(item);
  handlers['publication-detail'](record.id);
  return focusCommandTarget($('#dialog-body '+target),item);
 }
 if(target.startsWith('@')){
  const [command,field]=target.slice(1).split('#');
  const [action,id='']=command.split(':');
  const button=$('#root [data-act="'+action+'"][data-id="'+id+'"]');
  if(!button||button.disabled)return missingCommand(item);
  await handlers[action](id);
  if(field&&$('#dialog').open){
   const control=$('#dialog [name="'+field+'"]')||$('#dialog #'+field)||$('#dialog [data-act="'+field+'"]')||$('#dialog [data-picker="'+field+'"] legend')||$('#dialog .optional-checks summary');
   if(control)focusCommandTarget(control,item);
  }
  return;
 }
 const findTarget=()=>target.split(', ').map(selector=>$('#root '+selector)).find(Boolean);
 // Look past the current task filter and page without changing the selected records.
 if(page==='tasks'&&!findTarget()&&/^\[data-(act="(?:task-|manual-|research-|sample-|article-|workbuddy-dispatch|editorial-task)|task-pick-page)/.test(target)){
  const index=data.taskQueue.findIndex(t=>target==='[data-task-pick-page]'||taskQueueRow(t).includes(target.slice(1,-1)));
  if(index>=0){
   Object.assign(taskQueueQuery,{search:'',status:'',page:Math.floor(index/taskQueuePageSize)});
   $('#task-search').value=$('#task-status-filter').value='';
   $('[data-act="task-attention"]').setAttribute('aria-pressed','false');
   updateTaskQueue();
  }
 }
 if(page==='publishing'&&!findTarget()&&target.startsWith('[data-act=')){
  const rows=publishingRows();
  const index=rows.findIndex(row=>publishingRowsMarkup([row]).includes(target.slice(1,-1)));
  if(index>=0){
   Object.assign(publishingState[section],{search:'',status:'',channel:'',page:1+Math.floor(index/20)});
   if(section==='queue')selectedPublishingArticles.clear();
   await render();
  }
 }
 const node=findTarget();
 if(!node)return missingCommand(item);
 if(node.matches('[data-queue-group],[data-act="task-attention"],[data-act="trend-metric"]')&&node.getAttribute('aria-pressed')==='false'){
  node.click();
 }else if(node.matches('[data-act="report-preset"]')){
  await handlers['report-preset'](node.dataset.id);
 }
 focusCommandTarget(findTarget()||node,item);
}

function bindCommandInput(input,search){
 // Chrome can mark the last input as composing, with no further input after compositionend.
 let lastValue=input.value;
 function refresh(){
  if(input.value===lastValue)return;
  lastValue=input.value;
  search();
 }
 input.addEventListener('input',event=>{if(!event.isComposing)refresh();});
 input.addEventListener('compositionend',refresh);
}

handlers['global-search']=()=>{
 if(document.querySelector('dialog[open]'))return;
 const dialog=document.createElement('dialog');
 dialog.id='command-menu';
 dialog.setAttribute('aria-label',uiText('全局搜索'));
 const label=value=>text(uiText(value));
 dialog.innerHTML='<div class="command-input">'+searchField(uiText('搜索功能、设置、问题、稿件、回答或任务'),
  'autofocus autocomplete="off" maxlength="200" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="command-results"')+
  '<button type="button" aria-label="'+label('关闭')+'">Esc</button></div>'+
  '<div class="command-scope"><span translate="no">'+text(brand?name(brand):uiText('全部品牌'))+'</span> · '+label('全部日期')+'</div>'+
  '<div id="command-results" role="listbox" aria-label="'+label('全局搜索')+'"></div><div class="command-message" role="status"></div>'+
  '<div class="command-footer"><span>'+label('↑↓ 选择')+'</span><span>'+label('↵ 打开')+'</span></div>';
 document.body.append(dialog);
 const input=dialog.querySelector('input'),list=dialog.querySelector('[role=listbox]'),message=dialog.querySelector('[role=status]');
 let timer,controller,items=[],active=-1,recordsRequest;
 const lifetime=new AbortController();
 // Other pages load only part of the dashboard data. Fetch missing collections once per search session.
 function records(){
  if(route==='overview')return data;
  return recordsRequest??=Promise.all(['articles','publications','tasks'].map(key=>api('/'+key,'GET',undefined,lifetime.signal)))
   .then(([articles,publications,tasks])=>({articles,publications,tasks}));
 }
 function select(index,scroll=true){
  if(!items.length)return;
  list.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected','false');
  active=(index+items.length)%items.length;
  const option=list.querySelector('#command-option-'+active);
  option.setAttribute('aria-selected','true');
  input.setAttribute('aria-activedescendant',option.id);
  if(scroll)option.scrollIntoView({block:'nearest'});
 }
 function display(rows,note){
  items=rows;
  active=-1;
  input.removeAttribute('aria-activedescendant');
  list.innerHTML=rows.map((r,i)=>
   (rows[i-1]?.group!==r.group?'<div class="command-group" role="presentation">'+label(r.group)+'</div>':'')+
   '<div role="option" aria-selected="false" id="command-option-'+i+'" data-index="'+i+'">'+icon(r.glyph)+
   '<span translate="no">'+text(r.title)+'</span><small translate="no">'+text(r.meta)+'</small></div>').join('');
  list.scrollTop=0;
  select(0,false);
  message.textContent=note?uiText(note):rows.length?'':uiText('没有匹配结果，试试其他关键词。');
 }
 function search(){
  clearTimeout(timer);
  controller?.abort();
  const query=input.value.trim(),local=commandMatches(query);
  display(local,query?'搜索中…':'');
  if(!query)return;
  controller=new AbortController();
  const {signal}=controller;
  timer=setTimeout(async()=>{
   const params=new URLSearchParams({search:query,page_size:commandLimit,...brand?{brand_id:brand}:{}});
   const [questions,answers,business]=await Promise.allSettled([
    api('/questions/page?'+params,'GET',undefined,signal),
    api('/answers/page?include_body=1&'+params,'GET',undefined,signal),records()
   ]);
   if(signal.aborted||!dialog.open)return;
   const rows=business.value?commandMatches(query,business.value):[...local];
   for(const q of questions.value?.items||[])rows.push({group:'客户问题',glyph:'questions',title:q.text,meta:name(q.brand_id),page:'questions',action:'question-detail',id:q.id});
   for(const a of answers.value?.items||[])rows.push({group:'AI 回答',glyph:'monitor',title:a.question,meta:platformDisplayName(a.platform)+' · '+dt(a.observed_at),page:'monitor/answers',action:'answer-detail',id:a.id});
   const previous=items[active],top=list.scrollTop;
   display(rows,[questions,answers,business].some(r=>r.status==='rejected')?'部分结果加载失败，请重新搜索。':rows.some(r=>r.action)?'每类业务记录最多显示 6 条':'');
   const position=previous?rows.findIndex(r=>r.title===previous.title&&r.target===previous.target&&r.page===previous.page&&r.id===previous.id):-1;
   if(position>=0){select(position,false);list.scrollTop=top;}
  },180);
 }
 function choose(index){
  const item=items[index];
  if(!item)return;
  dialog.close();
  openCommandResult(item,input.value.trim()).catch(e=>toast(e.message));
 }
 bindCommandInput(input,search);
 input.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();select(active+(e.key==='ArrowDown'?1:-1));}
  if(e.key==='Enter'){e.preventDefault();choose(active);}
  if(e.key==='Escape'){e.preventDefault();dialog.close();}
 };
 list.onclick=e=>{const row=e.target.closest('[data-index]');if(row)choose(Number(row.dataset.index));};
 list.onpointermove=e=>{const row=e.target.closest('[data-index]');if(row&&Number(row.dataset.index)!==active)select(Number(row.dataset.index),false);};
 dialog.querySelector('.command-input > button').onclick=()=>dialog.close();
 dialog.onclose=()=>{lifetime.abort();clearTimeout(timer);controller?.abort();dialog.remove();};
 search();
 dialog.showModal();
};
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.repeat||!(e.metaKey||e.ctrlKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k')return;
 if(!$('#root .command-trigger')||$('#workspace').hidden||document.querySelector('dialog[open]'))return;
 e.preventDefault();
 handlers['global-search']();
});
