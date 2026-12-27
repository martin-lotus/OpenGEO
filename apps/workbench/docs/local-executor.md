# 多客户端本地写作与目录迁移

## 适用范围

GEO 生成本地模板和资料，由同一台电脑上的执行客户端用自己的模型写作。WorkBuddy、TRAE、Kimi Code、Claude Code、Antigravity 共用文件协议，不需要为每个客户端添加模型 API。客户端必须有本地文件读写和 Node 终端权限；Claude 应使用 Code 本地会话，其他客户端也应使用具备相应工具的本地 Agent 模式。

本次验证覆盖真实 Node 子进程的文件领取、结果回收和安装目录迁移；不表示已在这些真实客户端完成模型写作、人审或浏览器发文。发文需要客户端另具浏览器能力及人的明确审核。

## 配置

管理员可直接点击任务中心中的客户端图标保存选择，也可在「任务中心 → 本地写作助手 → 更换客户端」通过图标单选选择客户端。保存后立即更新当前队列的扫描指令，无需重启；页面中的「获取接入指令」提供工作目录和可下载的通用提示词。设置保存在配套数据库，重启和完整迁移后保留，优先于下面环境变量中的客户端默认值。选择客户端不自动启动软件或建立定时任务，已领取任务继续由原客户端完成。

在仓库的 `config/.env.local` 按需设置，修改后重启 GEO。不要覆盖现有密钥配置。

```dotenv
GEO_ENABLE_LOCAL_EXECUTOR=1
GEO_EXECUTOR_CLIENT=generic
# 默认不用指定目录：队列跟随数据库。
# GEO_EXECUTOR_DIR=.local/workbuddy
GEO_EXECUTOR_TIMEOUT_MINUTES=60
```

| 配置 | 契约 |
| --- | --- |
| `GEO_EXECUTOR_CLIENT` | `generic`（默认）、`workbuddy`、`trae`、`kimi`、`claude`、`antigravity`；只选择指令中的客户端称呼，不安装、启动客户端，不切换模型服务，不限制其他客户端领取 |
| `GEO_ENABLE_LOCAL_EXECUTOR` | `0` 停止文件桥接和每周调度，其余值启用；未设置时沿用 `GEO_ENABLE_WORKBUDDY` |
| `GEO_EXECUTOR_DIR` | 可选；相对路径以 `apps/workbench` 为基准，与终端所在目录无关；新名称优先于 `GEO_WORKBUDDY_DIR` |
| `GEO_EXECUTOR_TIMEOUT_MINUTES` | 1–10080 分钟；默认 60，兼容 `GEO_WORKBUDDY_TIMEOUT_MINUTES`；不对 `handed_off` 的人审任务执行超时 |

不指定目录时，主库队列为 `apps/workbench/.local/workbuddy`；独立数据库使用其所在目录下的 `<数据库文件名>.workbuddy`。旧的 WorkBuddy 环境变量、API 和页面操作入口继续兼容。客户端配置与实际生成模型名称不作自动探测，回收稿件标记为“本地客户端”。

新安装只需启动 GEO 一次，再在客户端选择实际队列目录。日常换客户端无需改源码；保持 `generic` 时也无需修改 GEO 配置。

## 客户端通用提示词

工作目录选择队列文件夹，例如在客户端的文件选择器中选中 `apps/workbench/.local/workbuddy`。定时任务或手动会话使用相同的提示词：

```text
你是 GEO 工作台的本地执行者，工作目录为我在客户端中选择的队列文件夹。
每次运行先读取该目录的 EXECUTOR-SCAN.txt，并严格按最新内容执行。
每轮只领取一条到期的新任务；无任务则结束，不另建周期写作任务。
```

这段提示词不包含用户名、安装目录、Node 版本或客户端品牌。旧任务先读取 `WORKBUDDY-SCAN.txt` 也可继续运行；两个文件由 GEO 启动时生成，内容相同。原先粘贴在外部客户端里的绝对工作目录不会自动更新，换设备后仍需在客户端重新选择文件夹。

定时扫描由客户端或系统调度负责，GEO 不会自动创建其他客户端的定时任务。每周任务的生成星期、时间和时区沿用 GEO 的每周计划；执行端只比较任务 `due_at` 的实际时间，不固定周一或 Asia/Taipei。

## 执行与文件契约

由 [local-executor.mjs](../src/local-executor.mjs) 生成客户端指令和本地启动器，[workbuddy.mjs](../src/workbuddy.mjs) 继续负责唯一领取、校验、调度和回收。

在队列目录中运行：

```sh
node ./geo-executor.cjs claim <job_id>
node ./geo-executor.cjs complete <job_id> <output-json-path>
```

启动器根据自己的位置定位 CLI，以独立参数调用，不拼接 Shell 命令。不固定 Homebrew 的 Node 版本路径；客户端 `PATH` 无 `node` 时，可使用 `bridge.json.node` 中本次 GEO 启动所检测到的解释器。该路径是本机运行信息，不能当作跨设备配置复制到外部提示词里。

- `claim`：退出码 0 且 JSON 返回 `claimed:true` 后方可执行，读取返回的最新 `local_files`，不用旧会话缓存中的路径。
- `complete`：输入仍为 `{status,output}`；CLI 补齐任务标识、快照哈希和领取凭据。`status` 为 `succeeded`、`waiting_human`、`failed` 或 `outcome_unknown`。
- `workflow=review_then_publish`：领取后 `handed_off`；当前客户端展示全文和待审文件，等待人审核。没有配置目标、没有明确通过或缺少浏览器能力时不发布，不要求 `complete`。
- 快照与知识文件仍核对 SHA256。新 `data.json` 的知识路径相对队列目录；旧快照不改写，历史绝对路径只作来源记录，以 `local_files` 为准。
- `/api/workbuddy/status` 增加 `executor`，原有 `directory`、`scan_prompt`、`weekly`、`jobs` 保留。页面下载的扫描指令同样不含安装绝对路径。
- `POST /api/workbuddy/settings`：管理员保存 `{executor:"generic"|"workbuddy"|"trae"|"kimi"|"claude"|"antigravity"}`，返回最新 status；不合法客户端返回 400，非管理员返回 403，未登录返回 401。保存写入 `local_executor_settings(queue_id,executor)` 并同步两份扫描指令，不更改已有任务、每周计划或发布授权。status 同时提供 `client_options`（选项对数组）及 `client_prompt`（可复用的短提示词）。

## 迁移已有安装

1. 在原位置先启动一次新版 GEO，将旧的 v1 绑定升级为 v2。升级不重写模板、知识库快照，不清除已领取状态。
2. 停止原 GEO 和所有扫描任务。完整复制安装目录，包括数据库、队列 `assets`、`processing`、`results`、`bridge.json` 及所需私有 `resources`、`config`。使用相对队列配置或默认目录；自行配置的外置绝对路径要在新机调整。
3. 在新位置安装所需 Node，启动 GEO。数据库与队列保持原相对结构；启动会刷新本机路径、启动器和扫描指令，并修复任务交付文件的路径。
4. 在新机客户端重新选择队列工作目录并恢复扫描。不要同时运行两份复制出来的安装。已领取任务不得再次领取；客户端对话、人的审核记录和登录状态不会随 GEO 文件迁移，原人审会话需人工核实后继续。

v2 `bridge.json` 包含 `queue_id`、相对数据库路径 `db_relative` 和刷新后的本机 `directory`、`cli`、`node`；数据库新增 `local_executor_queues(id,directory)` 记录同一队列的稳定身份。迁移只更新执行文件引用和目录元数据，保留 `input_hash`、文件哈希、状态、领取凭据及发布授权。引用只允许在原队列内迁移，不替换正文、URL 或业务授权内容。

队列身份校验是为了拒绝拿其他数据库接管原队列；这不提供跨机器同步。迁移后原来放在队列之外的输出附件、外部浏览器环境和客户端私有配置须另行迁移，历史附件中的绝对路径也应人工核对。

## 校验与错误

| 场景 | 预期行为 |
| --- | --- |
| 新用户安装在不同目录，默认配置 | 启动自动生成本机绑定；通用提示词原样使用 |
| 本机换 WorkBuddy / TRAE / Kimi / Claude | 同一领取与回收协议；不需要模型 API，任务仍只领取一次 |
| 完整迁移 v2 安装 | 队列身份匹配后更新路径；`running`、`handed_off` 和领取凭据保留 |
| 刚复制目录，还未在新位置启动 GEO 就运行启动器 | 拒绝；即使原目录仍存在，也不会误领取原安装的任务 |
| 只复制队列，换成不配套的数据库 | 拒绝，报数据库路径或队列身份不匹配 |
| 移动未升级的 v1 队列 | 拒绝，提示先在原位置升级；不自动猜测数据库归属 |
| 模板或知识库被修改 | 领取校验失败，不写作、不发布 |
| 已领取任务、取消任务、资料或账号授权变化 | 沿用原协议拒绝领取或回收，不重新排队 |
| Node 不可用、未授权终端或文件权限 | 客户端停止并报告；不直接改数据库绕过领取 |

错误示例：把 `/opt/homebrew/Cellar/node/<版本>/bin/node /Users/<用户名>/...` 长期粘贴到外部任务中。

正确示例：客户端只选工作目录、读取 `EXECUTOR-SCAN.txt`，执行 `node ./geo-executor.cjs`。

验证命令：仓库根目录 `npm test`。专项测试 [local-executor.test.mjs](../src/tests/local-executor.test.mjs) 覆盖配置优先级、相对路径、五客户端配置与通用配置的真实 CLI 领取/回收、含中文空格且不同层级的目录迁移、Windows 历史路径转换、旧绑定升级、复制后未启动的保护及错误数据库拒绝；原 WorkBuddy/weekly 测试继续覆盖来源校验、人审、授权、去重、超时及后台回收。跨系统路径转换有单测，未声称已经实测 Windows 客户端或完整 Windows 启动流程。

切换模式只保存客户端偏好并更新扫描指令中的称呼。任务队列、完整模板、领取与回收协议相同，已领取任务保留。当前选择不会自动启动软件、设置模型或限制其他客户端领取；实际模型和工具由执行客户端提供。Antigravity 同样使用该协议，不额外接入模型 API。
