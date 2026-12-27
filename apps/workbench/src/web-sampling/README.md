# OpenGEO 网页采样指南

2026-12-07：豆包、ChatGPT、DeepSeek 已接入 **AI 监测 → 开始监测**，每次默认仅勾选豆包，可单选或多选平台。在页面选择问题、平台和轮次后，服务逐条采样并回收回答、可见外链。下方 CLI 保留用于诊断与隔离验证，不是日常使用前置。2026-12-08 已通过隔离联调回收一条 DeepSeek 网页回答，正文 1027 个字符，重复导入已跳过。本次未回收到可核对的会话链接或引用。

2026-12-08 腾讯元宝、千问国际站、Gemini 和 Claude各已通过一次前台新会话采样、截图、原文回收及重复导入检查。采样时保持采样标签页可见，避免切换导致网页延迟渲染。

2026-12-10 新增 Grok 网页监测：复用 OpenCLI 的新会话发送能力，核对单轮问题、回答完成标记及稳定正文后回收可见外链；失败不自动重发。已在隔离库验证一次真实新会话发送，并通过同一会话补采回收 759 字可见正文、2 条正文链接及截图；重复导入去重通过。只采集正文可见链接，不声称覆盖来源面板全部信源。

## 页面入口与后台执行

在 [采集与回答](http://127.0.0.1:8787/#monitor/answers) 点击 **检查浏览器** 确认连接，管理员可打开 **监测设置**。点击 **开始监测** 后勾选问题和平台，或选用当前范围内的全部启用问题。平台默认只选豆包。表单会显示提问总次数，提交后才开始执行。

工作台会锁定问题版本和浏览器配置，按队列串行执行；默认相邻任务启动间隔 60 秒。管理员可调整为 15 秒–60 分钟。浏览器仅有一个连接配置时自动识别，多配置时在监测设置中填写对应 contextId/别名。

批次的“查看进度”自动刷新，提供会话链接和回答详情，历史截图和原始 JSON 仅在文件仍存在时可查看。网页监测回答由工作台默认模型判断推荐倾向与明确顺位，附原文依据，直接进入效果统计。模型无法判断、依据不符或服务不可用时进入人工复核。事实准确性跳过。暂停、改版、删除的问题在执行前拦截。支持取消剩余任务；在途网页可能仍生成，取消后不自动回收或重发。服务意外退出的在途任务记为结果未知待人工处理，不悄悄重发。

默认开启网页执行服务；可在项目 `config/.env.local` 或启动环境中设 `GEO_ENABLE_WEB_MONITOR=0` 后重启关闭。网页监测在 SQLite 保存一份回答正文供判断和复核，引用只保留链接及其规范化地址和域名。任务、采集和转换文件使用系统临时目录，执行结束后清理。历史文件仍在原路径，备份历史证据时请同时备份 `.local/web-monitor/`。

独立 CLI 的 `collect` 命令保留输出目录用于校验和后续导入，默认不截图。诊断时可显式传入 `--screenshot`，支持截图的采集器会写入 `page.png`。

豆包、DeepSeek、腾讯元宝和千问国内站选择快速或专家思考时，会分别核验网页的快速/专家、深度思考、Instant/Thinking 和思考研究控件。未能确认所选模式时停止发送，已确认的实际模式记录在采集回执的 `answer_mode_observed` 中。元宝使用普通问答的 Thinking 模式，同时兼容旧版深度思考开关。

工作台当前提供 `/api/web-monitor/status`、`/check`、`/settings`、`/preview`、`/runs` 及批次取消、证据查看接口。界面语言由 X-GEO-Language 随请求传入，默认 zh-CN。中文默认只选豆包，千问使用 www.qianwen.com。其他语言默认只选 ChatGPT，平台依次为 ChatGPT、Claude、Google AI Overview、Gemini、Perplexity、Grok、Qwen、DeepSeek、Dola、Copilot，不提供豆包和腾讯元宝。Qwen 使用 chat.qwen.ai；Dola、Google AI Overview 和 Copilot 使用网页采集。Copilot 也可在中文界面选择，每批可选 1–10 个平台。Google AI Overview 使用任务语言和原始问题打开普通 Google 搜索页，展开并采集 AI Overview 正文、可见引用链接及搜索地址；没有 AI Overview、被验证码拦截或无法确认正文时标记采集失败，不把普通搜索结果算作 AI 回答。搜索地址不是永久回放链接，重开时内容可能变化，不能用 --conversation 恢复原采样。新版 Google 可能只暴露 /goto 跳转链接；这种情况下保留实际可点击的链接，不猜测目标地址或声称已核验目标域名。任务保存创建时的语言。Copilot 使用已登录的 [Microsoft 365 Copilot](https://copilot.cloud.microsoft/home)，按原文发送问题，回收匹配的完整单轮回答、正文引用与外链及会话地址。采集会等待微软安全验证完成。验证未能在采集时限内完成时，可在浏览器处理后重试该项。Perplexity 使用登录后的网页搜索模式，保存与单轮问题匹配的完整正文、正文可见链接和会话地址。DeepSeek 网页问答及正文回收已通过单条实测。后台复用本目录采样器和本机浏览器登录态。采样完成后的评价使用工作台默认模型 API。

页面/队列新增 5 项隔离测试通过，全量 **156/156 通过、0 跳过**，见 页面接入回归日志（历史资料未随附）。已在用户现用 Tabbit 页面实际验证三按钮、连接检查、21 条启用问题的选择表单；没有点击提交启动现用问题批次。此前两平台真实单条证据见本文后面的“真实单条验证结果”。长期批量稳定性与业务评价仍不以隔离测试替代。

## 当前已完成

- 原文保留 DeepSeek、豆包、ChatGPT 的采样器、分析脚本、参考文档、fixtures、许可证；文件清单与 SHA256 在 `vendor/manifest.json`。
- 独立固定依赖 OpenCLI 2.0.3，不改变工作台根 package.json 或核心启动要求。安装时跳过生命周期脚本。
- `bin/opencli` 兼容层转换上游旧的 `browser <session>` 参数和新版 JSON success envelope，保持上游原文件不变。命令帮助与转换规则已验证，真实平台执行尚未验证。
- 任务包导出、单条新会话采集、原文留存、三平台统一回执转换、任务/问题版本核对、经既有 API 回收、重复导入去重。
- 失败/结果未知不自动重发；既有目录不隐式重跑；原始文件和准备回执修改后拒绝导入。实际来源/引用仍需人工核对，文件哈希不证明页面真实性。
- 回收后保留待评价状态，不自动认定为有效样本。不冒充已接通现有自动监测队列。
- 新版 DOM 补采核对对应平台的会话 URL、单轮用户问题、完成标记和稳定正文，保存可见外链；豆包的 `link.wtturl.cn` 跳转保留原始地址，同时按显式 target 参数记录实际链接。多轮会话、错误页面及“正在工作中”等状态文字不作为最终回答。

## 首次环境准备

统一组件清单见 [项目 README](../../../../README.md#环境依赖与插件安装)。Node.js 22.13+（含 npm）、Chrome、OpenCLI 扩展和 CLI 为网页采样环境；上游预检及报告需要 Python 3.10+。豆包/ChatGPT 分析器输出 Markdown、Excel、HTML 使用 Python 标准库，不需要 pip 安装 openpyxl、pandas、Playwright、Appium 或 PDF 工具。当前不生成 PDF；以后需要其他格式时，再补充对应依赖和安装命令。

在 `src/web-sampling` 目录执行：

```sh
npm ci --ignore-scripts --no-audit --no-fund
node cli.mjs doctor --analysis-only
```

`analysis-only` 只验证离线分析依赖，即使返回 ready 也不表示浏览器已连接。

浏览器部分使用官方 [OpenCLI 扩展商店页](https://chromewebstore.google.com/detail/opencli/ildkmabpimmkaediidaifkhjpohdnifk)。扩展通过本机 daemon 操作浏览器并复用网站登录会话。用户已自行安装 v1.0.27 并授权测试豆包/ChatGPT；已观察到扩展显示 Connected to daemon v2.0.3。无需手动导出或复制平台 Cookie。

安装后在 Chrome 登录需要验证的平台。扩展接入与三个平台登录分别验证，不能以其中一个成功代替全部通过。当前 OpenCLI 2.0.3 已包含三个站点的适配器，不需要照旧上游文案额外安装 DeepSeek 第三方插件。

```sh
node cli.mjs doctor --platform doubao --profile YOUR_PROFILE
node cli.mjs doctor --platform chatgpt --profile YOUR_PROFILE
```

前置检查会访问浏览器连接及平台登录状态。首次运行 OpenCLI 会在使用者目录初始化 `.opencli` 状态，daemon 也需要本机 loopback 可用；受限沙箱中失败不代表业务接口失败。

### 连接检查和排错

1. 先执行 `./bin/opencli --version`，应为本项目固定的 2.0.3。不要直接调用另一个全局版本代替兼容入口。
2. 执行 `./bin/opencli doctor`，再点击 Chrome 工具栏中的 OpenCLI，确认面板显示 Connected to daemon。扩展刚安装/重启时需等连接出现再检查。
3. 执行 `./bin/opencli profile list`，取 `connected:true` 的 `contextId` 或已设别名作为 `YOUR_PROFILE`。不同电脑的值不同，不把本机值硬编码进源码。
4. 再逐个平台运行上面的 doctor。扩展连通不代表网站已登录；登录问题在 Chrome 对应网站处理，不提供密码给脚本。
5. 如果提示 `EPERM` 创建 `.opencli` 或禁止监听 loopback，应在正常本机终端运行，或按当前执行环境批准所需本机访问。不要关闭浏览器安全设置或反复重装扩展。
6. 上游预检仍匹配旧版 doctor 文本；项目兼容入口会转换 OpenCLI 2 JSON envelope 与 doctor 连接行。预检单命令等待 20 秒，不把过短的首次加载超时当成扩展未安装。
7. `bin/opencli` 会自动调用 `runtime-patches.mjs`，只对项目 `node_modules` 内固定 2.0.3 应用三个站点的兼容修正，并备份原文件。ChatGPT 按真实登录控件判断，支持新版输入框并等待其就绪。豆包发送前等待输入框。DeepSeek 的快速和思考采集根据页面「深度思考」「智能搜索」开关的可访问状态确认选择，发送前再次核验。来源哈希不匹配或发现其他编辑时拒绝覆盖。`npm ci` 后会重新应用，不需要手动改依赖文件，也不新增浏览器插件。

### 不接触正式数据的真实联调

以下命令新建独立 SQLite 和本机临时 API 服务，只向网站发送一条公开的 Notion/飞书文档比较问题，自动验证任务导出、真实采样、回执导入、重复去重和待评价状态；不需要正式工作台账号或 `GEO_SAMPLING_COOKIE`。原文与完整记录保存在项目 `.local/web-sampling/live-<平台>-<时间>/`。命令仅测试指定平台。

```sh
node live-smoke.mjs --platform deepseek --profile YOUR_PROFILE
node live-smoke.mjs --platform doubao --profile YOUR_PROFILE
node live-smoke.mjs --platform chatgpt --profile YOUR_PROFILE
node live-smoke.mjs --platform perplexity --profile YOUR_PROFILE
node live-smoke.mjs --platform google-ai-overview --profile YOUR_PROFILE
```

逐个平台执行，前一条结束后再执行下一条。浏览器执行期间尽量不要切换/操作采样会话；失败时先看 `smoke-failure.json`、`capture/failure.json` 和实际页面，不能把重试产生的多次回答算作一次独立采样。

如果网站已经收到问题，只需补采同一会话，使用实际页面 URL：

```sh
node live-smoke.mjs --platform deepseek --profile YOUR_PROFILE
node live-smoke.mjs --platform doubao --profile YOUR_PROFILE --conversation https://www.doubao.com/chat/ACTUAL_NUMERIC_ID
node live-smoke.mjs --platform chatgpt --profile YOUR_PROFILE --conversation https://chatgpt.com/c/ACTUAL_CONVERSATION_ID
```

URL 中占位符需替换为实际值。此模式只回读已存在的单轮回答，不重新发问；记录 `recovered_existing:true`。不接受其他域名、带凭据/查询参数的地址或多轮上下文会话。常规 `collect` 同样支持 `--conversation URL`，须使用新的输出目录，不能覆盖旧原文或已提交回执。

## CLI 诊断与手动采样（可选）

1. 在 GEO 既有采样入口建立一个问题、一个平台、一个轮次的测试批次。来源选 `client`，平台填 `DeepSeek`、`豆包` 或 `ChatGPT`，会话条件选新会话；不要使用豆包人工试点专用协议任务。真实联网条件未核验前保留 unknown。
2. 使用当前登录的 GEO 会话设置 `GEO_SAMPLING_COOKIE`，只供本机 API 鉴权，不写入命令参数、输出文件或仓库。CLI 不自动读取浏览器 Cookie。实际操作时应在本机设置，不在聊天里发送凭据。
3. 导出指定任务，演练或实际执行，每次使用一个新的输出目录。建议输出到项目 `.local/web-sampling/`，该目录已排除 Git。

```sh
node cli.mjs export --task TASK_ID --out ../../.local/web-sampling/task.json

# 演练，只落任务与计划，不打开网站、不生成答案
node cli.mjs collect --task-file ../../.local/web-sampling/task.json \
  --out ../../.local/web-sampling/dry-run-01 --dry-run

# 真采样：前置检查通过后发出一次问题，不自动重发；等待对应会话的最终回答再回收
node cli.mjs collect --task-file ../../.local/web-sampling/task.json \
  --out ../../.local/web-sampling/live-01 --profile YOUR_PROFILE

# 查看 raw.json、prepared.json 的原文、实际会话链接及 warnings 后回收
node cli.mjs import --dir ../../.local/web-sampling/live-01
```

`export/import` 默认访问 `http://127.0.0.1:8787`，可用 `--base` 设置其他本机端口；拒绝向远程地址发送 GEO 会话。导入走现有角色、任务受派与状态检查，采样成功不自动批准评价。

多个轮次应使用 GEO 建出的各个独立任务，逐条执行并保留单独目录。当前 CLI 不提供自动批跑或失败重试；先验收三平台单条真实链路，再接节流队列与工作台按钮。并发平台操作、长期无人值守和移动端均未验收。

## 已知采样限制

- 豆包上游 Web 脚本主要从回答文字提取链接；本项目额外按回答容器补采可见链接，仍不保证包含全部引用浮层来源。ChatGPT 同样只保证本轮可见回答链接，不宣称整个来源面板完全覆盖。
- DeepSeek 引用只有在上游核对问题及答案匹配后才导入，未核对成功的引用丢弃并提示。
- ChatGPT 上游显式搜索失败可能回退。回执保留警告，`search_observed` 不擅自改成 yes。三平台当前统一保留实际模型为 unknown，待页面核实后再设计正式模型字段。
- 当前导入保留会话 URL、原始文件路径与哈希；未把文件上传到工作台受控证据附件库。原始文件仍需留在本机，不可删除后声称已有完整附件备份。
- 提及和排名仍走现有评价/统计规则，未直接迁入上游分析器的 Top1/3/5 分母，也未更改会话条件分组。
- `vendor` 的 fixtures 仅供测试，绝不能当真实客户采样导入。分析器可单独按上游说明使用，其报告产物不直接变成工作台的真实业务结论。

## 验证记录

2026-12-07 本机隔离验证：

- 新增 `src/tests/web-sampling.test.mjs`：9/9 通过，包括三个平台的回执、既有工作台 API 入库/去重/待评价、数据篡改与任务冲突、演练模式和 OpenCLI 2 兼容转换。
- 上游三个 Node 回归入口：14/14 通过（模拟 CLI 输出，不是实际浏览器）。
- 主线 `npm test`：138 项，137 通过、0 失败、1 项后台监听测试因沙箱限制跳过。测试使用隔离数据，不修改现用业务库。
- 上述 9 项 / 138 项为迁移初期历史记录。本轮最新采样适配测试 **11/11** 通过；主线 **147 项，146 通过、0 失败、1 项后台监听测试因沙箱限制跳过**。完整记录见 最新回归日志（历史资料未随附）。

### 真实单条验证结果

2026-12-07，Chrome 扩展 1.0.27、本机 CLI 2.0.3。公开测试问题为“请联网查找并比较 Notion 与飞书文档的公开功能差异，附上各自官方网站链接。请用中文简要回答。”

| 平台 | 完整正文 | 可见外链 | 回收结果 | 本机证据目录（项目根目录下） |
| --- | ---: | ---: | --- | --- |
| 豆包工作（本机实际页面版本） | 1608 字 | 5 | 单条原文入库、重复导入跳过、保留待评价 | `.local/web-sampling/live-doubao-2026-12-07T09-30-47-280Z/` |
| ChatGPT | 860 字 | 7 | 单条原文入库、重复导入跳过、保留待评价 | `.local/web-sampling/live-chatgpt-2026-12-07T09-31-34-207Z/` |
| DeepSeek | — | — | 按用户要求未访问 | — |

两条实际会话均已发出过一次问题，本次最终核验通过 `--conversation` 回读同一会话取得完整正文和链接，没有重复发问。每个目录保留 `summary.json`、独立 SQLite、`answers.json` 和 `capture/{raw.json,prepared.json,task.json,plan.json,page.png}`。真实样本和截图仅本机私密保管，不提交 Git；摘要统计不替代实际事实评价。

初次豆包上游输出错误地把“正在工作中”当回答；该隔离任务已标为失败，原文件保留并追加 `review-correction.json`，不计入有效样本。ChatGPT 初次上游输出遗漏引用，最终按实际回答 DOM 补采后取得 7 条可见链接。首次完整 DOM 回收又遇到开发中回执格式更新产生的校验冲突，记录保留；最终上表目录按统一代码版本回收成功。

上述真实证据验证单条发问及同会话补采/隔离回收；后续已接入页面与后台队列，见本文开头。未启动现用业务题库的整批采样、未完成业务评价或声称所有引用面板来源完整。跨轮统计与长期无人值守稳定性继续独立验收。

真实验收应逐个平台保存：实际问题与轮次、会话 URL/截图、原始 JSON、引用核对结果、入库后的待评价记录。全部满足后才能标记该平台“跑通”。

## DeepSeek 接线与默认平台更新

2026-12-07：DeepSeek 已接入页面选项及网页采样队列，复用随项目迁入的 `yao-deepseek-crawler`，不增加环境或插件。平台勾选框每次打开默认仅豆包，可勾选任意 1–3 个平台；DeepSeek 单独标记待实测。

本次没有运行 DeepSeek 登录检查、真实发问或网络采样。只运行离线模拟执行器、回执校验与 CLI `--dry-run`，不承诺当前网络环境可用。DeepSeek 复用原始采样器的来源匹配核对；未核对的引用不导入，不自动切换网络或重复发送，截图以实际产物为准。前面的豆包/ChatGPT 真实记录不代表 DeepSeek 已通过实测。

本次全量隔离回归 **159/159 通过**，见 平台选项日志（历史资料未随附）。已在现用浏览器打开监测表单，确认三个平台以勾选框展示且默认只有豆包选中，没有点击提交。
