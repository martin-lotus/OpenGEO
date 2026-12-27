当前推荐通过「设置 → 系统设置 → 模型配置」维护配置，保存到 `.models.local.json`（本机私密文件，已排除 Git）。`QWEN_*` 变量只代表原企业自定义兼容 API，不是阿里云官方千问。官方千问、GLM、腾讯混元、MiniMax 请使用界面各自的官方选项；企业网关请选择「自定义兼容 API」。详见 [模型接入说明](../apps/workbench/docs/model-config.md)。

以下为旧环境变量方式，界面保存配置前继续兼容。

# 本机模型配置

唯一私密文件为本目录 `.env.local`，已保留原有千问凭证，并将补充的 DeepSeek 说明整理为标准环境变量。不要在旧版目录另建配置。

双击主线启动入口、`npm run local`、`npm start` 都自动读取此文件，修改后重启。配置路径由服务端模块定位，不依赖当前工作目录；系统环境变量优先。程序只加载模型相关变量，不执行文件中的 shell 命令。真实密钥不输出到终端、页面、日志或归档。

- `GEO_ENABLE_AI=1`：DeepSeek 优先，失败后尝试企业自定义网关；设为 `0` 关闭全部模型。
- `DEEPSEEK_API_KEY`：DeepSeek 密钥，独立于千问密钥。
- `DEEPSEEK_BASE_URL=https://api.deepseek.com`，`DEEPSEEK_MODEL=deepseek-flash`；也支持 `deepseek-v4-pro`。
- `ARK_API_KEY`：火山方舟 API Key，用于 AI 监测的官方联网 API；`ARK_MODEL` 可选，默认 `doubao-seed-2-2-turbo-261215`。需在方舟开通模型及豆包搜索 Custom 版。首次读取时一次性导入模型配置，不覆盖已有豆包配置或改变现有默认模型。随后在模型设置中统一修改、删除或设为默认，删除后不会因为 `.env.local` 仍有密钥而自动恢复。模型设置中的默认模型只用于普通生成与判断；监测按所选厂商独立选择凭证与联网工具，普通生成不会继承监测回答模式或搜索参数。
- `QWEN_API_KEY`、`QWEN_MODEL`、`QWEN_CHAT_COMPLETIONS_URL`：现有公司网关备用配置。
- `GEO_ENABLE_QWEN=0`：关闭企业网关回退；设为 `1` 时仅在首选失败或未配置时使用。

2026-12-03 已用最小公开 JSON 验证 DeepSeek 连通（HTTP 200）；DeepSeek 成功，未调用千问。启动、初始化和模板生成均不调用模型；登录后确认 AI 生成才发送资料，最多各请求一次。仅提供可公开内容。

权限：目录 700、文件 600，已排除 Git。不要删除、提交或外发私密文件。`.env.example` 是不含密钥的格式参考，勿用它覆盖已配置的 `.env.local`。

## 豆包官方联网监测联调

从项目根目录（GEOgzt）运行 `npm run check:ark-search`，使用监测执行器发出一条公开测试问题，不写入业务数据库，可能产生一次模型及搜索费用。只有方舟响应完成且返回已完成的 `web_search_call`，才通过验证；正式监测同样拒绝未确认联网的回答。

- 官方接口：[联网搜索工具](https://console.volcengine.com/ark/region:cn-beijing/docs/web-search)、[创建 Response](https://console.volcengine.com/ark/region:cn-beijing/docs/create-model-responses-api)。
- 使用 Responses API，`tools: [{type: "web_search", sources: ["doubao"]}]`；保留原问题且每次独立调用，搜索由模型按官方默认策略选择。若没发生搜索，不计入联网样本。
- API 采样是方舟模型及所选搜索工具的结果，并非豆包网页/App 实测，统计需按采集来源分开。
