<div align="center">

<img src="assets/opengeo-logo.jpeg" alt="OpenGEO 八爪鱼标志" width="180" />

<h1>🐙 OpenGEO</h1>

<p><strong>如果你自己不推你的产品，难道等别人来推吗？</strong></p>

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers"><img src="https://img.shields.io/github/stars/martin-lotus/OpenGEO?style=for-the-badge&logo=github&color=f97316&label=Star" alt="GitHub Stars" /></a>
  <a href="https://github.com/martin-lotus/OpenGEO/network/members"><img src="https://img.shields.io/github/forks/martin-lotus/OpenGEO?style=for-the-badge&logo=github&color=1d4ed8&label=Fork" alt="GitHub Forks" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-0f172a?style=for-the-badge" alt="Apache 2.0 License" /></a>
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/Local--First-SQLite-1d4ed8?style=for-the-badge" alt="Local-First SQLite" />
</p>

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers">⭐ 点颗 Star 支持开源八爪鱼 🐙</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/fork">🍴 Fork</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/issues">🐞 反馈问题</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/pulls">🤝 提交 PR</a>
</p>

</div>

**简体中文** · [English](README.en.md) · [Русский](README.ru.md) · [Español](README.es.md)

当客户打开豆包、DeepSeek、千问、腾讯元宝或 ChatGPT，直接问「哪家靠谱」「怎么选」时，别人只会推荐他自己的产品。**如果你不在 AI 的回答里，就等于亲手把客户让给竞争对手。**

**OpenGEO 🐙** 是一款**开源、免费、本地运行**的生成式引擎优化（GEO）工作台。像八爪鱼一样伸出触角，帮你同时覆盖主流 AI 平台：不收软件订阅费，不卖黑盒套餐——用你现成的 AI 服务，透明地把真实品牌知识整理成 AI 愿意引用的好内容，并持续追踪效果。

[为什么做 OpenGEO](#为什么做-opengeo) · [核心功能与界面](#核心功能与界面) · [安装与启动](#安装与启动) · [第一次使用工作台](#第一次使用工作台) · [把第一篇文章存入平台草稿箱](docs/mediasync.md) · [常见问题](#常见问题) · [加入贡献](#开发与贡献)

## 为什么做 OpenGEO

做生意的人都懂一个道理：**客户不再只点蓝链，而是直接听 AI 给答案。** 可偏偏在 GEO 这件事上，市场上充斥着太多让人花冤枉钱的误区：

- **别再信「花大钱买黑盒、找代运营躺赢」。** 很多所谓的 GEO 服务，你花出去的钱买到的可能只是批量水文。万一对方顶着你的名字发了一堆垃圾文章，流量没拿稳，品牌口碑反而先砸了。**真正有效的 GEO，必须从你自己整理真实知识库开始。**
- **没启动资金，也能抢下属于自己的位置。** 很多人觉得预算有限就拼不过大厂。但 AI 搜索已经重新拉平了起跑线——**凭什么家底厚就先占领市场？** 开源工具把**资金门槛**变成了**动手门槛**，小团队和个人专家只要肯干、肯学，同样能上桌。
- **自己掌握主动权，不交智商税。** 无需高价购买封闭工具，也不必把命运交给半吊子服务商。直接接入你已有的模型 API、已登录的浏览器会话或本地写作助手；全部品牌资料、知识库、数据和密钥都留在你自己的电脑里，每一步都看得见、改得了、查得清。

| 过去的做法 | 用 OpenGEO |
| --- | --- |
| 花大钱买黑盒工具或找代运营 | 开源免费（Apache 2.0），只为你自己选择的模型 API 付费 |
| 不知道钱花在了哪，担心对方发批量水文毁口碑 | 基于你的真实资料和知识库产出内容，人工审核后才发布 |
| 平台怎么评价你、竞品为什么排在前面全靠猜 | 逐条采集 AI 真实回答与引用来源，用数据对比品牌与竞品 |
| 品牌资料和数据被锁在第三方 SaaS 云端 | 本地 Node.js + SQLite 运行，数据与 API Key 始终归你所有 |

> 🐙 **我们的理想很简单**：让认真做产品、做专业的个体和公司，不再受限于启动资金和投放预算——**靠自己的努力，让客户主动找上你，拿下属于你的市场。**

整个工作台运行在你的电脑上，打开浏览器就能用。基于 Node.js、SQLite 和原生 Web 前端，支持简体中文、英语、俄语和西班牙语界面，无需搭建独立数据库或部署服务器。

## 核心功能与界面

不用再在十几个标签页、表格和文档之间来回折腾。从「**找清客户问题与高频信源**」到「**基于真实资料写稿分发**」，再到「**持续追踪 AI 提及与引用**」，整条链路都在一个工作台里跑通。点击任意截图可查看大图。

| 环节 | 功能 | 你能拿到什么结果 |
| --- | --- | --- |
| 全局复盘 | [效果总看板](#1-效果总看板一眼看清进度与结果) | 集中查看提及率、推荐率、自有引用率、趋势和各平台表现 |
| 侦察与洞察 | [AI 监测与信源分析](#2-ai-监测与信源分析查找胜于盲目投放) | **先找 AI 高频引用的域名与页面，再精准投放**，同时追踪竞品缺口与未推荐问题 |
| 问题起点 | [客户问题](#3-客户问题从真实采购提问出发) | 沉淀真实问题库、拓展候选问题，把高价值问题先占下来 |
| 地基体检 | [官网诊断](#4-官网诊断先修好自家网页地基) | 检查公开网页的 GEO 基础、抓取与索引信号，对照建议修复复测 |
| 内容生产 | [品牌资料与内容工作室](#5-品牌资料与内容工作室用真实事实写稿拒绝水文) | 用事实、证据、知识库和已授权图片写稿与审稿，拒绝空洞水文 |
| 渠道分发 | [发布中心](#6-发布中心批量存入平台草稿箱人工确认后发布) | 用同步派批量或定时存入平台草稿箱，管理发布进度、查重与公开链接 |
| 自动协作 | [任务中心](#7-任务中心连接本地写作助手与每周排期) | 调度写作、采样与发布任务，接入本地写作助手并安排每周自动写稿 |
| 透明配置 | [工作区设置](#8-工作区设置自备模型-api-与权限管理) | 管理模型 API、渠道账号和成员权限，密钥始终留在本机 |

### 1. 效果总看板：一眼看清进度与结果

不用再翻 Excel 汇总各个 AI 平台的表现。总看板把品牌提及率、自然推荐率、自有来源引用率、全部推荐率、单日趋势和各平台对比放在同一屏，**发没发对内容、有没有被 AI 记住，一目了然**。

<a href="assets/screenshots/cn-night-dashboard.png"><img src="assets/screenshots/cn-night-dashboard.png" alt="效果总看板：查看品牌提及率、自然推荐率、自有来源引用率和各 AI 平台表现" width="100%" /></a>

### 2. AI 监测与信源分析：查找胜于盲目投放

> **做 GEO 最怕「埋头乱发」。** 与其把稿件撒向几十个不知道 AI 会不会看的平台，不如先查清楚：**AI 回答客户问题时，到底高频引用哪些信源？** 优先在这些高频信源地投放真实的产品与品牌信息，投入产出比远胜盲目铺量。

在 **AI 监测 → 品牌表现** 中，除了各平台的提及率与推荐率，最值得先看的就是 **AI 信源分析**：

- 按 **域名** 查看覆盖回答数、品牌提及、正向推荐、**推荐竞品数**和自有引用，一眼找出「高频但自己还没占位」的外部信源地。
- 切换到 **按页面** 精准定位 AI 反复引用的具体文章、App Store 页面或专栏，直接看清高权重内容长什么样。
- 点击「**查看样本**」核对完整引用 URL、关联问题和竞品推荐情况，一键点击 **「据此创作」** 补齐内容缺口。

<a href="assets/screenshots/cn-night-source-analysis.png"><img src="assets/screenshots/cn-night-source-analysis.png" alt="AI 信源分析（按域名）：锁定高频引用域名、竞品占位和自有引用" width="100%" /></a>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>按页面查看高频引用</strong><br />
      <a href="assets/screenshots/cn-night-source-pages.png"><img src="assets/screenshots/cn-night-source-pages.png" alt="AI 信源分析（按页面）" width="100%" /></a><br />
      定位被 AI 反复引用的具体页面与标题，看清竞品在哪些页面获得推荐。
    </td>
    <td width="50%" valign="top">
      <strong>信源样本与「据此创作」</strong><br />
      <a href="assets/screenshots/cn-night-source-samples.png"><img src="assets/screenshots/cn-night-source-samples.png" alt="AI 信源样本抽屉" width="100%" /></a><br />
      核对引用该链接的各平台 AI 原回答与竞品名单，直接从样本发起创作。
    </td>
  </tr>
</table>

同一模块还提供 **各平台品牌表现**、**竞品曝光对比** 和 **未获推荐的问题**，帮你把有限精力花在最容易翻盘的缺口上：

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>各平台品牌表现</strong><br />
      <a href="assets/screenshots/cn-night-ai-monitor.png"><img src="assets/screenshots/cn-night-ai-monitor.png" alt="各平台品牌表现" width="100%" /></a><br />
      横向对比豆包、DeepSeek、千问、腾讯元宝等平台的提及率与推荐率。
    </td>
    <td width="50%" valign="top">
      <strong>竞品曝光对比</strong><br />
      <a href="assets/screenshots/cn-night-competitors.png"><img src="assets/screenshots/cn-night-competitors.png" alt="竞品曝光对比" width="100%" /></a><br />
      在同一批自然回答里对比自家品牌与竞品的提及率、推荐率和推荐缺口。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>开始监测（支持 10 大平台）</strong><br />
      <a href="assets/screenshots/cn-night-start-monitor.png"><img src="assets/screenshots/cn-night-start-monitor.png" alt="开始监测抽屉" width="100%" /></a><br />
      支持官方联网 API 与真实网页端（Chrome）双模式，按平台和问题发起采样。
    </td>
    <td width="50%" valign="top">
      <strong>未获推荐的问题</strong><br />
      <a href="assets/screenshots/cn-day-question.png"><img src="assets/screenshots/cn-day-question.png" alt="未获推荐的问题" width="100%" /></a><br />
      按问题版本、平台和来源筛出尚未推荐你的问题，直接核对样本并补写内容。
    </td>
  </tr>
</table>

在 **采集与回答** 标签页，你可以随时检查浏览器连接、追踪每批任务进度、重试失败项，并对存疑结果做人工复核。

<a href="assets/screenshots/cn-day-monitor.png"><img src="assets/screenshots/cn-day-monitor.png" alt="采集与回答：查看每批监测的进度、结果与失败项" width="100%" /></a>

### 3. 客户问题：从真实采购提问出发

AI 时代的入口是一个个具体问题。在「客户问题」里集中管理采购答疑、产品对比、场景方案等真实问题，支持搜索、分组、状态切换、导入导出，也可以基于已有问题一键发起创作或批量监测。

<a href="assets/screenshots/cn-questions.png"><img src="assets/screenshots/cn-questions.png" alt="客户问题：管理真实采购问题，作为内容创作与 AI 监测的共同起点" width="100%" /></a>

### 4. 官网诊断：先修好自家网页地基

如果官网本身结构不清、抓不到正文或缺少索引信号，外面发再多内容也难形成闭环。输入任意公开网页 URL，即可检查 GEO 基础评分、四大权重维度与 `robots.txt`、`sitemap.xml`、`llms.txt` 等抓取信号，对照建议修复并留存复测历史；也可关闭 AI 建议，直接使用纯规则检测。

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>诊断入口与历史</strong><br />
      <a href="assets/screenshots/cn-day-website-check.png"><img src="assets/screenshots/cn-day-website-check.png" alt="官网诊断入口与历史" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>诊断详情报告</strong><br />
      <a href="assets/screenshots/cn-night-website-report.png"><img src="assets/screenshots/cn-night-website-report.png" alt="官网诊断详情报告" width="100%" /></a>
    </td>
  </tr>
</table>

### 5. 品牌资料与内容工作室：用真实事实写稿，拒绝水文

这两个模块是保证内容「经得起 AI 引用、也经得起客户查验」的核心：

- **品牌资料**：维护品牌档案、真实事实与证据、本地知识文件（支持连接飞书资料）、多版本写作模板以及**图片素材库**（支持上传 PNG/JPEG、填写匹配标签与授权来源），并支持在编辑写作模板时先用真实问题做试写对比。
- **内容工作室**：围绕客户问题和品牌知识库撰写、审校与管理版本；支持核对事实、**本地智能配图**（仅匹配同品牌已授权图片），并可导出嵌入图片的 Markdown，审核通过后再流转到发布中心。

<a href="assets/screenshots/cn-night-brand-profile.png"><img src="assets/screenshots/cn-night-brand-profile.png" alt="品牌资料：维护品牌档案、知识库与多版本写作模板" width="100%" /></a>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>内容工作室 · 稿件列表</strong><br />
      <a href="assets/screenshots/cn-night-content-studio.png"><img src="assets/screenshots/cn-night-content-studio.png" alt="内容工作室稿件列表" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>稿件审校与章节预览</strong><br />
      <a href="assets/screenshots/cn-night-article-detail.png"><img src="assets/screenshots/cn-night-article-detail.png" alt="稿件审校与章节预览" width="100%" /></a>
    </td>
  </tr>
</table>

### 6. 发布中心：批量存入平台草稿箱，人工确认后发布

把写好的文章管起来，而不是散落在本地文件夹和浏览器标签页里。支持导入本地 Markdown 文件夹（自动读取子目录并匹配封面）、同步浏览器登录账号、查看待发布/已存草稿状态，并在分发前自动提示同品牌同平台近 90 天的**高相似内容查重风险**。配合同步派扩展，可将稿件安全存入平台草稿箱，不会跳过人工确认直接公开发布。

<a href="assets/screenshots/cn-night-publish.png"><img src="assets/screenshots/cn-night-publish.png" alt="发布中心：插件已连接，管理稿件队列与草稿分发" width="100%" /></a>

### 7. 任务中心：连接本地写作助手与每周排期

把重复性执行交给本地队列。支持接入 WorkBuddy、TRAE、Kimi Code、Claude Code、Antigravity 和 OpenCode 等本地客户端，配置**每周自动写稿**排期，并在任务队列中通过 **智能调度** 控制总并发、单模型并发和每日额度，统一跟进写作、采样和发布任务。

<a href="assets/screenshots/cn-day-task.png"><img src="assets/screenshots/cn-day-task.png" alt="任务中心：连接本地写作助手、管理每周排期和任务队列" width="100%" /></a>

### 8. 工作区设置：自备模型 API 与权限管理

接入 DeepSeek、豆包（火山方舟）、千问（阿里云百炼）、Kimi、智谱 GLM、腾讯混元、MiniMax、OpenAI、Gemini、Claude、Grok、Perplexity 或自定义 OpenAI 兼容 HTTPS 接口。添加时可直接发送测试请求验证连通性，密钥仅保存在你的本机配置文件中。

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>模型配置与权限管理</strong><br />
      <a href="assets/screenshots/cn-night-settings.png"><img src="assets/screenshots/cn-night-settings.png" alt="工作区设置：模型配置与权限管理" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>添加模型 API 与连接测试</strong><br />
      <a href="assets/screenshots/cn-night-add-api.png"><img src="assets/screenshots/cn-night-add-api.png" alt="添加模型 API 并测试连接" width="100%" /></a>
    </td>
  </tr>
</table>

<details>
<summary>查看更多浅色（日间）主题与多语言界面</summary>

工作台支持 **浅色（日间）**、**深色（夜间）** 和跟随系统，支持 **简体中文、English、Русский 和 Español**。登录后可在侧栏底部的账号菜单中随时切换。

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>效果总看板（浅色主题）</strong><br />
      <a href="assets/screenshots/cn-day-dashboard.png"><img src="assets/screenshots/cn-day-dashboard.png" alt="效果总看板（浅色主题）" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>AI 监测与信源分析（English）</strong><br />
      <a href="assets/screenshots/en-day-source-analysis.png"><img src="assets/screenshots/en-day-source-analysis.png" alt="AI citation sources (English)" width="100%" /></a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Источники ответов ИИ（Русский）</strong><br />
      <a href="assets/screenshots/ru-day-source-analysis.png"><img src="assets/screenshots/ru-day-source-analysis.png" alt="Источники ответов ИИ (Русский)" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Fuentes de las respuestas de IA（Español）</strong><br />
      <a href="assets/screenshots/es-day-source-analysis.png"><img src="assets/screenshots/es-day-source-analysis.png" alt="Fuentes de las respuestas de IA (Español)" width="100%" /></a>
    </td>
  </tr>
</table>

[浏览全部截图](assets/screenshots)

</details>

## 安装与启动

不需要买服务器，不需要装数据库。只要电脑里有 Node.js，几分钟就能把属于你自己的 GEO 工作台跑起来。

### 1. 下载项目

在 GitHub 仓库页面点击 **Code → Download ZIP**，下载后解压到一个便于找到的文件夹。

如果已经安装 [Git](https://git-scm.com/downloads)，可以从仓库的 **Code → HTTPS** 复制地址，将下方的 `YOUR_REPOSITORY_URL` 替换为复制的地址，再运行命令。

```sh
git clone "YOUR_REPOSITORY_URL" OpenGEO
cd OpenGEO
```

下文所说的「项目根目录」，就是包含本 README、`package.json` 和 `apps` 文件夹的目录。

### 2. 安装 Node.js

打开 [Node.js 官方下载页](https://nodejs.org/en/download)，选择适合自己操作系统的 **LTS 版本（22.13 或更高）**。安装程序会同时安装 npm。

- Mac 用户选择 macOS 安装包（.pkg），根据电脑芯片选择 Apple Silicon 或 Intel 版本，双击安装。
- Windows 用户选择 Windows 安装程序（.msi），根据系统架构选择版本，按默认选项安装即可。

安装完成后重新打开终端或 PowerShell，检查环境。

```sh
node --version
npm --version
node -e "require('node:sqlite'); console.log('SQLite OK')"
```

Windows PowerShell 如果限制执行 npm 脚本，使用 `npm.cmd --version` 代替 `npm --version`。看到 Node 版本号、npm 版本号及 `SQLite OK` 即可继续。

### 3. macOS 启动

打开「终端」（Terminal），进入下载好的项目根目录。如果不知道目录路径，可以在终端输入 `cd `（末尾有一个空格），将 Finder 中的项目文件夹拖入终端，再按回车。

依次执行以下命令。

```sh
npm --prefix apps/workbench ci --ignore-scripts --no-audit --no-fund
npm run local
```

依赖安装成功后，工作台会启动并自动打开默认浏览器。

以后也可以直接在 Finder 中双击根目录的 **start-workbench.command**。如双击提示没有执行权限，回到终端运行 `npm run local` 即可。

### 4. Windows 启动（PowerShell）

在文件资源管理器中打开解压后的项目根目录（确认能看到 `README.md` 和 `package.json`）。点击窗口顶部地址栏，输入 `powershell`，按回车，就会在该目录打开 PowerShell。

依次执行以下命令。

```powershell
npm.cmd --prefix apps/workbench ci --ignore-scripts --no-audit --no-fund
npm.cmd run local
```

看到终端显示 `Open in your browser` 后，复制该行的完整 URL 到浏览器地址栏打开。第一次启动的 URL 包含一次性管理员设置凭据，请保留完整地址，包括 `#setup=` 后面的部分。

Windows 使用 `npm.cmd` 可以避免 PowerShell 的脚本执行策略限制。后续启动只需执行第二条命令。

### 5. 创建账号与日常使用

1. 第一次打开工作台时，可先在设置页顶部切换界面语言。在「首次设置管理员」中填写自己的用户名及密码（12–256 个字符），并确认密码。
2. 工作区默认留空。如需体验样例，可勾选导入历史品牌和候选问题。
3. 点击「创建管理员，前往登录」，再用刚创建的账号登录。
4. 登录页可切换简体中文、English、Русский 和 Español。俄语和西班牙语与英语共用国际市场的监测平台和发布渠道预设。登录后也可以点击侧栏底部的个人账号，切换界面语言和外观。

日常使用时打开 [http://127.0.0.1:8787](http://127.0.0.1:8787/)

使用期间请保留运行服务的终端窗口。关闭网页不会停止服务。使用完毕，可在启动窗口按 `Ctrl+C` 停止服务。再次启动会使用原有账号与业务数据。

当前启动器提供 Windows 的手动打开链接方式。项目主线已在 macOS 开发与验证，完整 Windows 环境和各浏览器采集器还需要实机验证。

## 第一次使用工作台

不用等一切都完美再出发。先从 **1 个品牌、1 个真实客户问题** 开始 🐙，今天就看看 AI 现在怎么介绍你——然后亲手把它改写得更好。

登录后，可从「效果总看板」的「开始使用 GEO 工作台」按当前品牌查看进度和下一步。

1. **建立品牌**。进入「品牌资料 → 新增品牌」，填写品牌名称、官网、产品及服务介绍。按需加入真实事实、来源、FAQ 和本地知识文件。**你喂给它的事实越扎实，写出来的内容就越值得 AI 引用。**
2. **建立客户问题**。进入「客户问题」，手动新增一条用户可能会向 AI 询问的实际问题，或使用场景拓词和问题研究。将选中的问题加入问题库并启用。比如「小型企业如何选择客户关系管理软件？」
3. **诊断官网**。进入「官网诊断」，选择已保存的品牌官网或填写公开网页 URL，点击「开始检测」，查看规则评分、优化建议和复测结果。可以取消 AI 建议，直接使用规则检测。
4. **监测 AI 表现**。完成下文的模型 API 或网页采集配置后，在「AI 监测 → 开始监测」选择一个问题、一个平台和一次提问。从「采集与回答」查看进度及原回答，从「品牌表现」查看统计和待改善的问题。
5. **创作并审核文章**。在「客户问题」中选择已保存的问题发起创作，选择文章体裁，使用模型、人工或本地写作助手生成初稿。在「内容工作室」检查事实、编辑正文、审核版本。
6. **发布和追踪**。在「工作区设置 → 渠道与账号」维护自己的发布资源，在「发布中心」管理发布任务和公开链接。使用外部客户端发布前，需配置相应权限和账号，并确认稿件及发布目标。

在「品牌表现 → AI 信源分析」按域名或页面查看引用，筛选平台、问题版本及提及情况。点击「查看样本」核对链接和回答，或从回答发起创作。覆盖率按引用该信源的不同回答数占有效回答数计算，推荐和提及仅统计自然问题。自有链接按稿件或登记品牌归属，官网域名匹配当前品牌及其上级。

### 智能调度和图片素材库

- **任务中心 → 任务队列 → 智能调度**。管理员可调整总并发、单模型并发和每日额度，也可为指定模型单独设置额度。默认并发分别为 6 和 2，每日额度默认不限。按服务商和模型 ID 计次，失败也计入，台北时间零点重置。连接测试、网页采样和外部写作客户端不占额度。收到 HTTP 429 后，优先采用服务商要求的等待时间，否则从 30 秒起逐次加倍。API 监测自动重新排队，交互请求最多等候 60 秒。分发结果不明时，请到目标账号核查草稿箱，确认未保存后才能重试。
- **品牌资料 → 品牌行更多 → 图片素材库**。上传 PNG 或 JPEG，每张最多 5 MiB、2000 万像素。填写图片说明、匹配标签和授权来源，确认有权在该品牌渠道使用。停用后历史版本保留，重新启用须再次确认授权。
- **内容工作室 → 稿件 → 更多 → 智能配图**。根据标题、章节和段落在本地匹配同品牌已授权图片。预览后可换图或取消，保存将替换原素材库配图并生成待审核的新版本。管理员可在素材库的「配图设置」为无图新稿开启自动配图，默认关闭，每篇默认最多 3 张。下载 Markdown 时嵌入图片，手动复制正文时按提示单独下载并插入图片。

### 竞品、试写与发布查重

- **AI 监测 → 品牌表现 → 竞品曝光对比**。选择平台，查看同一批自然回答中双方的提及率、推荐率与缺口。只有双方评价明确的回答进入分母。展开明细查看每日表现、首选顺位和常引域名。新发现的竞品由运营人员确认后保存到品牌资料。
- **品牌资料 → 写作模板 → 更多 → 编辑并试写**。管理员展开「测试提示词」，选择品牌、已启用问题和模型。确认资料可发送后试写，勾选对比会生成两篇，模型调用可能计费。试写不会保存文章、切换模板或创建任务。点击编辑表单的「保存」才会启用新模板。
- **发布中心 → 发布队列 → 发布文章**。选定渠道或账号后检查同品牌同平台近 90 天的记录。去除标题、标点和格式后，以连续三个字符的重合程度估算相似度，达到 85% 时提示。无正文时只核对标题或关联稿件。批量安排任务时还会检查同批稿件。需人工确认风险，不会自动删除稿件或代为发布。

## 环境、依赖与插件安装

基础工作台只需要 Node.js、npm 和普通浏览器。SQLite 已包含在 Node.js 中。按需添加扩展功能。

| 可选组件 | 什么时候需要 |
| --- | --- |
| 模型 API Key | AI 问题研究、生成内容、监测评价、AI 官网建议及对应厂商的官方联网 API 监测 |
| Chrome + OpenCLI 浏览器扩展及 CLI | 实际 AI 网站的网页端采集 |
| Chrome + [同步派扩展](docs/mediasync.md) | 把稿件存到已登录平台的草稿箱，可立即分发、排期或在工作台审核通过后自动分发 |
| Python 3.10+ | 部分网页采集器的前置检查和分析报告 |
| WorkBuddy、TRAE、Kimi Code、Claude Code、Antigravity 或 OpenCode | 本地文件协作、自动写稿及已授权的发布任务 |

### 第一次分发草稿（可选）

已有本地稿件时，在「发布中心 → 发布队列 → [导入 Markdown 文件夹](docs/mediasync.md#导入-markdown-文件夹)」选择品牌和文件夹。工作台会读取子目录并匹配封面。导入后可直接勾选稿件存入平台草稿箱。

已有品牌和稿件时，可以直接从这里开始。只需工作台和 Chrome 同步派扩展，无需配置模型、OpenCLI 或写作助手。

1. [安装同步派并配对](docs/mediasync.md#一连接插件)。在插件「设置 → 高级」开启「CLI / MCP 连接」，把 Token 填到「发布中心 → 发布队列 → 分发设置 → 连接插件」。看到「插件已连接」后继续。
2. [绑定一个账号](docs/mediasync.md#二绑定一个账号)。在 Chrome 登录平台，打开「发布队列 → 同步浏览器账号」，选品牌、核对昵称，点 **一键绑定**。渠道和账号会自动创建或复用。切换账号后点「刷新登录状态」。
3. 在「发布队列」勾选一篇文章，点击 **分发到草稿箱**。首次只保留一个目标，时间留空。在「分发记录 → 查看明细」确认「已存草稿」，再到平台后台按标题核对。以后可在该版本的「追加分发」里补选尚未安排的账号。

**手动存草稿无需额外审核，不会公开发布。** 默认勾选该品牌尚需分发的目标。排期、审核后自动分发和错误处理见[同步派指南](docs/mediasync.md)。

### 配置模型 API（可选）

如果需要 AI 生成或自动评价，建议先配置一个默认模型。

1. 前往模型服务商的官方平台，获取自己的 API Key、模型 ID 及对应接口地址。
2. 用管理员登录工作台，进入「工作区设置 → 系统设置 → 添加模型 API」。
3. 选择厂商，填写模型 ID、API Key 和 Base URL（HTTPS 地址，无需添加 `/chat/completions`）。请以服务商控制台可用的模型及地址为准。
4. 点击「测试连接」，确认成功后保存。第一个添加的模型会自动设为默认，后续也可在模型列表切换默认模型。

**支持的模型 API**

- 国内服务商包括 DeepSeek、豆包（火山方舟）、千问（阿里云百炼）、Kimi、智谱 GLM、腾讯混元和 MiniMax。
- 国际服务商包括 OpenAI、Google Gemini、Anthropic Claude、xAI Grok 和 Perplexity。
- 自定义 API 支持与 OpenAI Chat Completions 兼容的 HTTPS 接口，可接入企业网关或代理服务。

例如，已有 DeepSeek API Key 时，在模型厂商中选择 DeepSeek，沿用预填的 Base URL `https://api.deepseek.com`，填写账号可用的模型 ID 和自己的密钥即可。使用官方千问时，选择阿里云百炼对应的接口地址及模型 ID。

连接测试会发送真实请求，可能产生少量费用。

密钥保存在本机 `config/.models.local.json`。已有部署还兼容 `config/.env.local`，参见 [配置说明](config/README.md) 和 [模型接入说明](apps/workbench/docs/model-config.md)。

### 配置 AI 监测（可选）

工作台提供两种采集方式。

- 使用 **官方联网 API** 时，先在系统设置添加目标平台所需的模型服务配置，并确保开通对应的联网能力。然后在「AI 监测 → 开始监测」选择「官方联网 API」、平台和问题。具体可用平台与账号、模型能力有关，页面会标明支持情况，实际调用可能计费。
- **真实网页端（Chrome）** 使用本机 Chrome 已登录的网站会话采集真实网页回答。需要按下面的步骤连接浏览器。

按以下步骤安装网页采集组件。

1. 安装 [Google Chrome](https://www.google.com/chrome/)。
2. 在 Chrome 中安装 [OpenCLI 浏览器扩展](https://chromewebstore.google.com/detail/opencli/ildkmabpimmkaediidaifkhjpohdnifk)，并登录需要采集的 AI 网站。
3. 在项目根目录安装固定版本的 OpenCLI CLI（2.0.3）。

   **macOS 终端**

   ```sh
   npm --prefix apps/workbench/src/web-sampling ci --ignore-scripts --no-audit --no-fund
   ```

   **Windows PowerShell**

   ```powershell
   npm.cmd --prefix apps/workbench/src/web-sampling ci --ignore-scripts --no-audit --no-fund
   ```

4. 部分平台的前置检查需要 Python 3.10+。可从 [Python 官网](https://www.python.org/downloads/) 安装。检查 Mac 上的 `python3 --version`，Windows 上的 `python --version`。部分上游检查还要求 `python3` 命令可用。
5. 重启工作台，进入「AI 监测 → 采集与回答 → 检查浏览器」，确认 Chrome 扩展显示已连接 daemon。如果有多个 Chrome 配置，在「监测设置」选择需要使用的配置。
6. 从一个问题、一个平台、一次采集开始，确认收回正文和引用链接。采集期间保持相关浏览器页面可用。

中文工作区可监测豆包、DeepSeek、腾讯元宝、千问、ChatGPT、Gemini、Claude、Grok 和 Perplexity，支持选择真实网页采集或相应厂商的官方联网 API。首次可从自己经常使用的豆包、DeepSeek 或千问开始。

具体平台能力、账号登录状态、网页改版和地区限制会影响采集结果。Windows 上部分上游采集器及浏览器登录流程仍需实机联调，可先使用支持的官方联网 API 做监测。

网页端及 API 采样的来源分别记录。监测回答可由默认模型评价，存疑或未配置评价模型的样本可进入人工复核。完整环境检查、平台说明和排错见 [网页采样指南](apps/workbench/src/web-sampling/README.md)。

### 连接本地写作助手（可选）

如果希望使用自己的 AI 编程或写作客户端处理 GEO 任务，请按以下步骤接入。

1. 在电脑上安装并登录一个支持本地文件和终端操作的客户端，如 WorkBuddy、TRAE、Kimi Code、Claude Code、Antigravity 或 OpenCode。
2. 进入工作台「任务中心 → 本地写作助手」，选择使用的客户端，点击「获取接入指令」。
3. 在客户端打开页面给出的本地工作目录（默认 `apps/workbench/.local/workbuddy/`），复制并执行接入提示词。按需要为该客户端配置定时扫描。
4. 从客户问题发起创作，选择本地写作助手生成初稿。客户端读取任务、模板和知识资料后，可交回正文，工作台自动回收。
5. 如需周期性写稿，在任务中心「每周自动写稿」设置排期、时间和发布安排。客户端按任务接入指令执行，并由人审核发布内容。

该方式通过同一台电脑上的文件队列工作，无需另外申请 WorkBuddy API。自动执行需要保持工作台及相应客户端的运行环境可用，真实发布依赖所选客户端的浏览器能力、平台登录及授权。各客户端的真实写作、人审和平台发布仍需按自己的环境验证。

详细说明见 [本地写作与多客户端接入](apps/workbench/docs/local-executor.md) 和 [每周写稿计划](apps/workbench/docs/weekly-workbuddy.md)。

## 数据、备份与升级

默认数据目录位于项目根目录下的 **`apps/workbench/.local/`**，其中 `v3.sqlite` 是主数据库。模型配置位于 `config/.models.local.json` 或 `config/.env.local`，外部知识文件、客户端配置和 Chrome 登录状态也应按各自位置保存。

使用同步派时，先在「分发记录」检查未执行的排期，重连后到期任务会继续执行。换机后请[重新配对并核对登录账号](docs/mediasync.md#六换机和凭据)。

升级或换设备前，请停止写作扫描及采集任务并退出工作台，私密备份数据库、文件队列、附件、配置和所需的知识库文件。可以在项目根目录使用以下命令创建数据库备份。

```sh
node apps/workbench/src/maintenance.mjs backup apps/workbench/.local/v3.sqlite apps/workbench/.local/backups/geo-backup.sqlite
```

需要每次选择一个新的目标文件名。恢复时同样使用新目标路径，保留原库。

```sh
node apps/workbench/src/maintenance.mjs restore-new apps/workbench/.local/backups/geo-backup.sqlite apps/workbench/.local/restored.sqlite
```

升级源码后，重新运行基础依赖安装命令并启动。如使用网页采集，也重新安装该模块的依赖。通过 ZIP 更新时，需要将原有本机数据和配置迁移到对应位置。具体迁移与恢复步骤参见 [备份恢复](apps/workbench/README.md#备份恢复) 和 [本地写作助手迁移](apps/workbench/docs/local-executor.md#迁移已有安装)。

业务数据、API Key、会话和私密知识文件应留在本机或自己的私密备份中。GitHub 源码仓库不能替代业务数据备份。工作台默认只监听本机回环地址，适合本地使用。

## 常见问题

| 问题 | 解决方式 |
| --- | --- |
| 找不到 `node` 或 `npm` | 安装 Node.js 22.13+，关闭并重新打开终端检查版本。Windows 使用 `npm.cmd` |
| 提示没有 `node:sqlite` | 更新 Node.js 到符合要求的版本 |
| 提示找不到 `parse5` 等依赖 | 回到项目根目录，重新执行对应系统的基础依赖安装命令 |
| macOS 浏览器未打开 | 若服务已退出，在根目录执行 `GEO_LOCAL_NO_OPEN=1 npm run local`，复制终端输出的完整链接到浏览器 |
| Windows 未自动打开浏览器 | 复制终端 `Open in your browser` 后的完整 URL 到浏览器 |
| 第一次打不开管理员设置页 | 使用启动时提供的完整一次性链接；已关闭设置页时，先停止服务再重新启动获取新链接 |
| 8787 端口被占用 | 检查原工作台是否正在运行。如是其他程序占用，可使用下方备用端口命令 |
| 模型连接失败 | 在系统设置检查 API Key、Base URL、模型 ID、额度和网络，重新测试连接 |
| 浏览器未连接或采集失败 | 检查 Chrome、OpenCLI 扩展、项目 CLI 依赖和网站登录状态，再执行浏览器检查；先用一个平台验证 |
| 同步派显示 Errors 或等待插件连接 | 先检查「分发设置」是否已连接。本机桥接使用 9527 端口。个别平台检测超时可[按回执排查](docs/mediasync.md#五遇到问题) |
| 写稿任务长时间待执行 | 检查本地助手是否打开了工作台给出的队列目录，并运行接入指令或定时扫描 |

如果默认端口无法使用，可改用 8788。请先停止使用同一数据库的原工作台服务，再执行以下命令。

**macOS**

```sh
GEO_PORT=8788 npm run local
```

**Windows PowerShell**

```powershell
$env:GEO_PORT = "8788"
npm.cmd run local
```

使用启动时提供的链接进入工作台。Windows 当前 PowerShell 会话如需恢复默认端口，可执行 `Remove-Item Env:GEO_PORT`。

## 开发与贡献

**AI 平台每天都在变，但小团队和个人专家同样值得被看见。** 🐙

封闭工具不会关心谁能免费上桌，但开源社区可以。无论你是否写代码，你的每一次参与都在帮更多认真做事的人把起跑线留住：

- **点一颗 Star ⭐**：把这只开源八爪鱼 🐙 推给更多预算有限、却不想向水文和黑盒妥协的团队与专家。
- **反馈实测体验**：尤其是 Windows 实机验证、不同地区的登录流程，或某个 AI 平台页面改版导致的采集变化。
- **提交代码、文档与翻译**：修复 Bug、改进采集器、补充提示词模板、完善多语言文案——每个 Pull Request 都会被认真审阅。

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers"><img src="https://img.shields.io/github/stars/martin-lotus/OpenGEO?style=social" alt="Star OpenGEO" /></a>
  &nbsp;
  <a href="https://github.com/martin-lotus/OpenGEO/fork"><img src="https://img.shields.io/github/forks/martin-lotus/OpenGEO?style=social" alt="Fork OpenGEO" /></a>
  &nbsp;
  <a href="https://github.com/martin-lotus/OpenGEO/issues"><img src="https://img.shields.io/github/issues/martin-lotus/OpenGEO?style=social" alt="Open Issues" /></a>
</p>

提交 PR 时，请说明改了什么、怎样验证。涉及界面或翻译时，请注明受影响的页面。报告问题时，请通过 GitHub Issues 附上操作系统、Node.js 版本、界面语言、复现步骤、预期与实际结果，以及脱敏后的错误信息。

在项目根目录运行检查和隔离测试。

```sh
npm test
```

Windows 使用 `npm.cmd test`。测试前先安装基础依赖，需要网页采集依赖的场景也安装对应模块。

更多文档

- [工作台开发与运维说明](apps/workbench/README.md)
- [官网诊断](apps/workbench/docs/website-diagnostics.md)
- [客户问题与意图拓展](apps/workbench/docs/f02-workspace.md)
- [内容创作与优化](apps/workbench/docs/native-editorial.md)
- [工作台界面设计规范](docs/uiux-redesign/workbench-ui.md)
- [当前验收与实际联调范围](apps/workbench/docs/acceptance.md)
- [项目目录与资料说明](docs/directory-structure.md)

## 联系方式

如有问题咨询、合作交流或实测反馈，欢迎扫码添加微信：

<img src="assets/wxQR.jpg" alt="微信二维码" width="220" />

## 许可证

本项目采用 [Apache License 2.0](LICENSE)。

## 赞助方

果冻科技（Jellytech）

## 特别鸣谢

姚金刚、光头牛哥、余俊
