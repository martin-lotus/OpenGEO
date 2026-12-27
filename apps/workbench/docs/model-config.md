# 工作台模型配置（2026-12-10）

管理员在「设置 → 系统设置 → 模型配置」添加、修改或删除 API，并选择默认配置。生成问题、补词与直接模型写作统一使用默认配置，其他配置保留为可选项，不自动向其他厂商回退。WorkBuddy 本地模板流程保持独立。

支持 DeepSeek、豆包、Kimi、OpenAI、Claude · Anthropic、Grok、Gemini、千问、智谱 GLM、腾讯混元、MiniMax 与其他 OpenAI 兼容 API。模型 ID 按厂商控制台填写；豆包可填模型 ID 或推理接入点 ID。Base URL 预填官方地址，兼容网关可修改，地址不含 `/chat/completions`。修改地址需重新输入密钥；同地址编辑时密钥留空保留。

Claude 选择「Claude · Anthropic」，Base URL 为 `https://api.anthropic.com/v1`，预填模型 `claude-sonnet-5-5`，可改为账号实际开通的 Claude 模型。填写 Anthropic 工作空间 API Key 后保存，可设为默认并用于生成问题、补词、内容生成和回答核验。OpenAI 兼容代理可填写相应 Base URL，并重新填写代理密钥。

Claude 与其他厂商共用现有 `POST {Base URL}/chat/completions`、Bearer 认证和回复解析，不引入专用适配器或 SDK。新增 Claude 配置不会更改已有配置或默认模型，也不会自动回退到 Claude。原有 30 秒超时、512000 字节响应上限、禁用重定向与业务格式校验保持不变。启动、查询配置和保存配置不会发送模型请求。

接入依据（2026-12-10 核对）：[Anthropic OpenAI 兼容说明](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk)、[模型 ID](https://platform.claude.com/docs/en/models/overview)。该兼容层有功能限制，官方主要定位为模型评测；工作台目前仅使用基础文本消息，不接入 Claude 原生工具、缓存、音频或文件功能。DeepSeek、Gemini 等厂商仍使用各自原有的 OpenAI 兼容地址和参数。

其他厂商均提供基础对话的 OpenAI 兼容接口，兼容不表示高级功能和全部参数相同。官方依据：[DeepSeek](https://api-docs.deepseek.com/guides/openai_api)、[Gemini](https://ai.google.dev/gemini-api/docs/openai)、[豆包](https://docs.volcengine.com/docs/ark/compatible-with-openai-sdk)、[Kimi](https://platform.moonshot.cn/docs/api/overview)、[千问](https://help.aliyun.com/en/model-studio/compatibility-of-openai-with-dashscope)、[智谱 GLM](https://docs.bigmodel.cn/cn/guide/develop/openai/introduction)、[腾讯混元](https://cloud.tencent.com/document/product/1729/111007)、[MiniMax](https://platform.minimax.cn/docs/api-reference/text-openai-api)、[Grok](https://docs.x.ai/developers/rest-api-reference/inference/chat-completions)。Grok 当前将 Chat Completions 标为旧接口并推荐 Responses；本次保持已有接入方式。

2026-12-10 回归：完整测试 199/199 通过，覆盖全部内置厂商的请求地址、认证、系统提示词与输出参数，以及新增、编辑、删除 Claude 后 DeepSeek / Gemini 配置和默认关系不变。用本机现有默认配置向 DeepSeek 发起一次无业务资料的最小请求，成功返回非空回复。当前私密配置未保存 Gemini 或 Claude 密钥，这两家未做真实联网验证；模拟回归通过不等于厂商账号、网络或额度已验证。

配置保存到根目录 `config/.models.local.json`，文件权限 600，已排除 Git。密钥仅在本机服务端保存，列表与状态不返回密钥。保存后立即生效，重启保留。配置管理沿用管理员权限，普通用户的生成操作使用默认模型。

首次使用会从原 `.env.local` 导入已有 DeepSeek、千问配置；尚未保存界面配置时沿用原环境开关与回退逻辑。首次保存后以界面中的默认配置为准。`GEO_NO_EXTERNAL_MODELS=1` 始终禁止外部模型请求。

接入依据：[豆包官方文档](https://docs.volcengine.com/docs/ark/integrate-third-party-tools?lang=zh)、[Kimi 官方文档](https://platform.kimi.com/docs/get-api-key)、[OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)、[Gemini OpenAI 兼容接口](https://aistudio.google.com/docs/openai)。

## 普通生成与 AI 监测：共享凭证，独立请求（2026-12-16）

两条调用链不能混用请求参数、会话、默认模型选择或响应验收标准：

| 使用场景 | 执行入口 | 选择与参数 |
| --- | --- | --- |
| 生成问句、补词、直接写作、监测结果的后台判定、模型连通测试 | `model-settings.mjs` → `chat-client.mjs` | 使用默认生成配置；普通 Chat Completions，不附带联网工具；已知支持的思考开关优先关闭，其余保留模型默认 |
| AI 监测 → 官方联网 API | `web-monitor.mjs` → `api-monitor.mjs` | 按所选监测平台独立解析官方厂商凭证；按该厂商搜索协议执行，回答模式仅作用于本次采样；未确认搜索不能进入监测统计 |

普通生成显式关闭千问 `enable_search`、混元官方兼容接口 `enable_enhancement`、Perplexity Sonar `disable_search:true`；官方 DeepSeek Flash/V4 和豆包 Seed 1.6/2.x 使用 `thinking.type:disabled`，不向未知模型/兼容网关强加思考参数。其他模型不传联网工具；OpenAI 专用搜索模型不允许用于普通生成。若网关仍返回搜索工具调用、搜索结果或 URL 引用等结构化证据，拒绝接收该普通生成结果。第三方自定义网关若在服务端隐式联网且不报告证据，工作台无法独立证明其未搜索，需在网关端关闭该能力。

监测不随默认生成模型变化。同厂商有多个已保存配置时，监测使用列表中最早配置且仍有效的一项，编辑不改变其顺序；豆包支持从 `ARK_API_KEY` / `ARK_MODEL` 一次性导入；已有豆包配置时不覆盖，已有默认模型保持不变。导入后与手动添加的配置完全一致，可修改、设为默认或删除，密钥保存在同一份私密模型配置文件中，删除后不会从环境变量自动恢复。API Key 无需针对两条链路重复保存。生成连通测试成功不代表搜索工具权限或监测连通已验证。

依据：[火山方舟深度思考](https://console.volcengine.com/ark/region:cn-beijing/docs/deep-thinking)、[DeepSeek 思考模式](https://api-docs.deepseek.com/guides/thinking_mode/)、[阿里云百炼联网搜索](https://help.aliyun.com/zh/model-studio/web-search)、[腾讯混元兼容接口](https://cloud.tencent.com/document/product/1729/111007)、[OpenAI 联网搜索](https://developers.openai.com/api/docs/guides/tools-web-search)、[Perplexity Sonar 迁移参数](https://docs.perplexity.ai/docs/agent-api/migrate-from-sonar/how-to)。Perplexity 当前仍保留同步 Sonar 兼容调用；官方已建议迁移 Agent API，后续单独做真实权限、参数和监测口径验证，不将模拟测试视作厂商实网验证。

以下为旧环境配置及验证记录，仅供迁移参考。

---

# 模型配置与验证（2026-12-03）

> **当前 WorkBuddy 流程：** 周一10:00调度、任务派发直接使用预制模板、问题数据及本地知识库，不请求 DeepSeek/千问，也不依赖其密钥或开关。以下模型优先级仍适用于已有 AI 补词与备用直接模型写作。见 本地模板协作（历史资料未随附）。


当前规则：**DeepSeek 优先；不可用时才使用千问。** 本说明取代历史实施报告中“只接千问”“双击启动禁用模型”和旧配置路径的操作要求。

## 唯一配置与启动

项目根目录 `config/.env.local` 是唯一私密模型配置。`src/model-config.mjs` 使用模块相对路径定位，仅解析模型相关环境变量，不执行 shell 内容。双击 `apps/workbench/start-workbench.command`、在该项目目录执行 `npm run local` 或 `npm start` 均由服务端读取同一文件；已有系统环境变量优先。修改后重启。

配置内容已整理为标准 dotenv；DeepSeek 和千问原有凭证保留，没有将真实密钥写入文档、日志或归档。目录权限 700，文件权限 600，已排除 Git；格式参考根目录 `config/.env.example`。不要在旧版目录维护第二份配置。

- `GEO_ENABLE_AI=1` 启用模型；`0` 关闭全部请求。
- 首选：`DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL=deepseek-flash`、`DEEPSEEK_BASE_URL=https://api.deepseek.com`；也支持模型 `deepseek-v4-pro`。
- 备用：自行填写 `QWEN_API_KEY`、`QWEN_MODEL` 和 HTTPS 网关地址 `QWEN_BASE_URL`，也可以用完整的 `QWEN_CHAT_COMPLETIONS_URL` 指定端点。`GEO_ENABLE_QWEN=0` 可单独关闭回退。

## 请求与回退

启动、管理员初始化、状态查询和模板拓词都不请求模型。登录后在问题库确认 AI 生成时，先发 DeepSeek；若未配置、连接/超时、认证、限流、空白/截断、上游 JSON 或候选业务结构不合格，再尝试千问。每家最多一次、各 30 秒超时；不循环重试。两家都失败则显示错误，不创建伪造 AI 候选，可手动使用模板。

页面确认明确包含回退时向千问发送同一份公开资料及可能计费。状态接口仅返回供应商、模型、配置状态和最近成功信息；候选批次及入库来源保存实际模型名。API 结果不作为消费端真实采样，不自动宣称搜索或引用。

DeepSeek 请求使用 `POST https://api.deepseek.com/chat/completions`、Bearer 服务端认证、`stream:false`、JSON Output 及 `thinking:{type:"disabled"}`。生产候选输出上限 6000 tokens；响应最多 512000 字节，不跟随重定向。依据 [官方接口文档](https://api-docs.deepseek.com/api/create-chat-completion/) 和 [JSON Output 文档](https://api-docs.deepseek.com/guides/json_mode/)。

## 验证结果

- `npm test`：47/47 通过，包含优先顺序、各类失败回退、两家失败不重试、开关、配置优先级、业务 JSON 校验后回退、无授权不请求、实际模型来源记录与原有 V3 流程。
- `npm run test:v2`：6/6 通过，备用千问配置结构及旧版回归均正常。
- 最小真实连通验证：2026-12-03 11:18（Asia/Taipei），DeepSeek `deepseek-flash` 返回 HTTP 200，`{"ok":true}` 校验通过。未发送业务资料，输出上限 64 tokens，未访问业务数据库；DeepSeek 成功，因此未调用千问。脱敏结果见 连通记录（历史资料未随附）。
- 最初沙箱内因 DNS `ENOTFOUND` 未建立连接，该环境失败单独保存在 沙箱记录（历史资料未随附），不能据此判断密钥或模型无效。
- 软件回退路径已由隔离 fixture 验证；本次未实测千问，也未将最小连通测试视为真实采购候选或全流程业务验收。

## WorkBuddy 本地模板

Node 直接组装现有完整分类提示词，知识库和业务数据按本地文件交接，记录 `local-template:<模板版本>` 来源。`GEO_ENABLE_AI=0`、`GEO_NO_EXTERNAL_MODELS=1` 不会禁用文件协作；`GEO_ENABLE_WORKBUDDY=0` 可单独停用。每周一10:00（Asia/Taipei）的启停、时间与发布账号在任务中心配置。原有补词/备用模型写作仍按上文读取私密模型配置；不删除或改写已有密钥。

## 官方 API 与企业网关（2026-12-07 更新）

原 `QWEN_*` 环境变量表示企业自定义兼容 API，并非阿里云官方服务；变量名保留以兼容已有启动配置。界面显示「企业自定义网关 · Qwen」，归属 `custom`。已有 `.models.local.json` 中标记为 `qwen`、地址又不属于百炼官方域名的记录，会在启动时迁移到 `custom`；配置 ID、默认关系、密钥、地址和模型 ID 保留。历史运行记录保持原样。迁移不发送 API 请求。

新增官方选项均通过服务端 `POST {Base URL}/chat/completions` 调用，使用 `Authorization: Bearer {API Key}` 和 `Content-Type: application/json`。配置后可编辑、设为默认；业务页面继续使用默认配置。

| 配置选项 | Base URL | 示例模型 ID | 密钥来源与差异 |
| --- | --- | --- | --- |
| 千问 · 阿里云官方 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` | 阿里云百炼 API Key；地址与密钥地域必须一致 |
| GLM · 智谱官方 | `https://open.bigmodel.cn/api/paas/v4` | `glm-5.4` | 智谱开放平台 API Key；通用 API 与 Coding Plan 地址、额度不同 |
| 腾讯混元 · 官方 | `https://api.hunyuan.cloud.tencent.com/v1` | `hunyuan-turbos-latest` | 混元兼容接口 API Key，非腾讯云 SecretId/SecretKey |
| MiniMax · 官方 | `https://api.minimax.cn/v1` | `MiniMax-M4` | MiniMax 开放平台 API Key，海外账户使用其对应地址 |
| 自定义兼容 API | 企业提供的 Base URL | 企业提供的模型 ID | 企业网关密钥，与官方密钥分开 |

模型示例可在表单修改，以账号控制台实际可用的模型为准。

千问：保留可用的北京公共地址，也支持官方推荐的工作空间专属地址，例如 `https://实际工作空间ID.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`；国际区域按控制台填写。对 `qwen-plus` / `qwen-turbo` 系列发送 `enable_thinking:false`，适用于当前非流式生成；其他模型保持厂商默认参数。企业地址应选择自定义兼容 API，不能冒充官方千问配置。

混元：官方文档提示新增模型服务逐步迁至 TokenHub。已有混元兼容服务可按上表配置；新账号请填写 TokenHub 实际提供的 Base URL、API Key 和模型 ID，不混用旧平台凭证。当前实现走兼容接口，不走腾讯云 TC3 签名接口。

MiniMax：使用 `max_completion_tokens:6000` 和 `reasoning_split:true`，最终只读取 `message.content`。思考内容 `reasoning_content` 不作为生成结果；不强行关闭 M4 等模型的思考。GLM 同样读取最终正文，不发送其他厂商专用的思考关闭参数。截断、空正文和无效业务 JSON 均会报错，不作为成功结果。

以下 Node.js 示例展示四家共同的 HTTP 调用方式（Node 22+，无额外 SDK 依赖）。先在本机环境设置 `MODEL_BASE_URL`、`MODEL_API_KEY`、`MODEL_ID`，不要把真实密钥写进源码：

```js
const base = process.env.MODEL_BASE_URL.replace(/\/+$/, '');
const model = process.env.MODEL_ID;
const body = {
  model,
  messages: [{ role: 'user', content: '请返回一个包含 ok 字段的 JSON 对象。' }],
  stream: false,
  ...(base.includes('api.minimax.cn')
    ? { max_completion_tokens: 6000, reasoning_split: true }
    : { max_tokens: 6000 }),
  ...(/^qwen-(plus|turbo)(-|$)/.test(model) ? { enable_thinking: false } : {}),
};
const response = await fetch(base + '/chat/completions', {
  method: 'POST',
  redirect: 'error',
  signal: AbortSignal.timeout(30000),
  headers: {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + process.env.MODEL_API_KEY,
  },
  body: JSON.stringify(body),
});
if (!response.ok) throw new Error('调用失败，HTTP ' + response.status);
const result = await response.json();
const choice = result.choices?.[0];
if (choice?.finish_reason !== 'stop' || !choice.message?.content?.trim()) {
  throw new Error('输出为空或未完整结束');
}
console.log(choice.message.content);
```

官方依据（核对日期 2026-12-07）：

- [阿里云 OpenAI 兼容接入及地域说明](https://help.aliyun.com/en/model-studio/compatibility-of-openai-with-dashscope)
- [千问 Chat Completions 参数](https://help.aliyun.com/en/model-studio/qwen-api-via-openai-chat-completions)
- [智谱 OpenAI API 兼容接入](https://docs.bigmodel.cn/cn/guide/develop/openai/introduction)
- [腾讯混元 OpenAI 兼容接口与迁移说明](https://cloud.tencent.cn/document/product/1729/111007)
- [MiniMax OpenAI SDK 与请求参数](https://platform.minimax.cn/docs/api-reference/text-openai-api)
