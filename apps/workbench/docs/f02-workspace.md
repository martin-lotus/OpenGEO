# F02 客户问题库与意图拓展交付

> 2026-12-03 当前完成标记：**F02 P0 软件功能完成，本轮全量隔离回归 74/74 通过**，范围见 F01/F02 复核（历史资料未随附）。最新操作为左侧正式问题库、右侧拓词；AI 只补同一词库，右侧无创作，显式入库后只在左库管理并进入体裁选择。无依据行业预设已移除。以 职责核查（历史资料未随附） 及 当前流程（历史资料未随附） 为准；下文首批行业预设/双路径等使用与 API 描述是历史，不应当作当前操作。R05 仍仅完成 F02 衔接部分。

2026-12-03 · 对应 PRD V1.3 F02、G02/G03、R01–R04；R05 只覆盖所选问题的采样预览与确认。

## 首批使用记录（历史）

1. 打开「客户问题库」，选择归属品牌。「搜索 / 筛选」按全量数据查询问法、岗位、主题、来源、状态、类型及优先级；每页 20 条，总数与 JSON/CSV 导出保持相同范围。选项、筛选和页码在关闭详情后保留。
2. 「规则组合拓词」中选择行业预设或自行编辑 A–F 词库，按需多选 C+F、B+C+F、A+C+F、C+D+F、C+E+F。只有参与槽位需要词，每词区最多 25 项。原始组合量随编辑更新；缺词列明原因，不生成空词组合。
3. 点击保存后查看候选、参与词/规则、数量和筛选状态。单次最多 80 条，批次累积最多 200 条。修改词库/规则建立新修订，历史候选及来源保留；旧修订不能冒用新预览入库。候选问法可编辑，保留原文及编辑历史。
4. 「AI 自由候选 / 建议词」保留既有 DeepSeek 优先、千问失败回退。只有确认本次公开资料及可能费用后才调用。自由问法没有确定规则，明确标 AI 自由生成；如采纳建议词，使用「编辑词库 / 规则」人工确认后建立本地规则修订。启动、计数、规则生成和采样预览不请求模型。
5. 人工选择最多 50 条入库。精确重复或含品牌词的自然题不能入库；近重复必须逐条写保留理由。默认候选，可明确确认直接启用。品牌查询/竞品比较请在问题库选对应分组。重复提交返回 imported/skipped，不创建重复问题。
6. 启用入库后点击「用刚启用的问题采样」；或勾选列表内已启用同品牌题后打开采样预览。可分别设置两来源的入口、模型、联网、会话及语种地区，选择轮次/排期/执行方式。确认题集及版本/实际单元数量后才创建任务；重复确认同一预览不重复派单。当前来源能力由执行人员核验，费用未知。
7. 问题可新增、改版、启停，保留主题、岗位、客户层级、场景、阶段、优先级、来源、语种地区。详情展示历史版本、入库来源与各版本原回答/引用。导入支持逐行问法或导出 JSON（每次最多 50 条），先 dry-run，再确认全部以候选入库；不从导入文件信任启用状态或伪造组合证据。

## 数据与迁移

- `src/migrations/20261203-f02.sql` 是可审阅的幂等增表 SQL，已并入 `schema.sql`；正常 `openStore()` 执行 schema 时创建缺失表/索引，不改旧表的列序、不重写旧问题或答案。
- 新表：`intent_revisions`（不可变词库/规则/画像/模型/计数快照），`intent_candidate_details`（原文、修订、全部组合来源、编辑序号），`intent_candidate_edits`（每次编辑快照），`question_details`（版本化补充字段及入库来源），`sampling_previews`（锁定版本的预览与已建批次）。全部在原 SQLite 备份/恢复范围内。
- 历史无来源的记录保持 `unknown`，不拿当前词库倒推旧来源；旧 16 题仍为历史候选。问题改版继承原来源并标记人工修改，历史采样仍引用原版本。
- 本次只使用内存/临时库，未打开或迁移 `.local/v3.sqlite`。实际使用者启动前可先按 README 备份到新的私密路径；恢复使用 `restore-new`，不覆盖原库。

## API 契约（需登录；写入限 admin/operator）

| 方法 / 路径 | 输入与返回 |
|---|---|
| GET `/api/intent/catalog` | 返回 `slot_schema_version=geo-slots/1`、语义槽位、规则及行业预设 |
| POST `/api/intent/preview` | `brand_id, groups, selected_rules, count`；返回每规则原始量、缺词、原始总量、可生成状态；不请求模型、不建候选 |
| POST `/api/intent/runs` | `mode=template/ai, brand_id, profile, count(1..80)`；规则路径带 `groups, selected_rules, slot_schema_version`；AI 必须 `authorized=true`；返回批次、修订、候选、计数、预览 token |
| GET `/api/intent/runs?page=1&page_size=10&brand_id=…` | 服务端分页 `items,total,page,page_size`；保留无 page 时旧数组返回形式 |
| GET `/api/intent/runs/:id?page=1&page_size=20` | 分页候选并保留全量 `counts,candidates_total,preview_token,revisions`；无 page 返回有界整批（最多200）供人工选择 |
| POST `/api/intent/runs/:id/groups` | `groups,selected_rules,count,regenerate,expected_revision`；创建新修订；批次累计保存超200返回400，不截掉历史 |
| POST `/api/intent/candidates/:id` | `text,persona,intent,stage,theme,edit_version`；编辑序号冲突409，已入库或历史修订拒绝修改 |
| POST `/api/intent/runs/:id/import` | `candidate_ids(1..50),preview_revision,preview_token,activate,near_duplicate_confirmations:{candidateId:reason}`；返回 `imported,skipped,active_question_ids`。token 包含当前候选编辑与去重状态，过期409；全批事务，失败不留下部分入库 |
| GET `/api/questions/page` | `brand_id,search,status,kind,priority,start,end,page,page_size`；SQL过滤与COUNT；返回 `items,total,page,page_size`；`page_size<=100` |
| GET `/api/questions/export` | 与分页接口同一过滤条件，导出范围内全量当前题及版本/来源；JSON不受页大小限制；页面CSV对公式前缀转义 |
| POST `/api/questions/import` | `brand_id,questions(1..50),dry_run`；默认dry-run返回 `ready,duplicates,items,preview_token`；正式提交带 `dry_run=false,preview_token`。先在savepoint验证并回滚，无副作用预览；正式提交再次校验 |
| GET `/api/questions/:id/detail` | 当前题补充字段、版本、来源、各版本回答与引用；没有回答保持空数组 |
| POST `/api/questions/sampling-preview` | `brand_id,questions,sources,rounds,title,mode,due_at`；每来源独立配置，最多50题/6来源/5轮且总量<=200；返回 `id,questions(含version),sources,units,total,estimated_cost=null` |
| POST `/api/questions/sampling-preview/:id/confirm` | 校验创建者/管理员、已启用题与锁定版本，事务创建批次并关联预览；再次确认返回同一批次及 `duplicate=true` |

问题保存沿用 `/api/questions`；编辑请求可带 `expected_version`，冲突409。原数组列表接口保留兼容，问题页实际使用分页接口，不全量加载问题后隐藏行。

错误：未登录401、角色/AI未确认403、记录缺失404、版本/预览冲突409、无效槽位/规则/数量/逐条确认400、模型未配置503、模型结构错误502。失败不回填模板冒充AI结果，不泄露密钥或上游响应。

## 数量口径与生成边界

每规则参与槽位词数相乘，各规则相加为 `raw_combinations`。确定性轮转规则与词项，用混合进制对角映射避免只取第一角色/品类。最多检查2,000组合，达到单次候选预算后按规则整轮收束。精确规范键处理全半角、标点和空白；同句的全部**已检查**组合来源合并。

`examined = unique_generated + exact_duplicates`。`unique_generated` 是已检查范围唯一数；`actual_candidates` 是本修订实际保存数；最后整轮可能产生少量 `preview_omitted`。`rejected/library_duplicates/imported/selectable` 反映当前库状态，`near_duplicate_flags` 是可选中的提示标签，不能再当排他状态相加。`unexamined=raw_combinations-examined`；尚未枚举完时 `unique_total=null`，不报告全量精确唯一数。AI自由候选没有笛卡尔积，原始组合、全量唯一数与未检查量为null。

## 验证与边界

- 自动测试：`npm test`；重点：`node --test src/tests/f02-workspace.test.mjs`。R01–R04、80/200/50限制、历史unknown、AI授权/回退、525题分页与品牌范围、dry-run、版本冲突、3×2×2预览幂等、旧schema重复迁移与备份恢复。
- 浏览器：Playwright + Chrome + 仅内存TEST服务；完成18组合预览、来源展示、选择3题启用、两来源两轮12单元、任务创建。截图见 `output/playwright/f02-sampling-preview.png`、`f02-sampling-created.png`；补充的最终页面/角色记录见测试报告。
- 本包不声称完成整个R05、R06–R15；来源能力目录、其余模块统一统计分页、内容简报与发布恢复继续按原开发说明排期。未进行本次正式付费模型调用、真实客户采样或对外发布。规则与模型生成均为模拟采购意图，搜索量未知。
