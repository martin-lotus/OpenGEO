# 首批能力迁移说明

2026-12-07：已按原生SaaS模块重新整合，撤下独立“GEO专项技能”中心。

当前产品落点、完整业务流程、数据契约和验证见 [内容、品牌与客户问题的原生整合](native-editorial.md)。旧版独立任务接口只用于兼容历史记录，不再作为产品入口。

迁入的7个目录完整保存在 `src/geo-skills/upstream/skills/`：

- yao-geo-intent-miner
- yao-geo-knowledge-base-builder
- yao-geo-title-optimizer
- yao-geo-explainer-builder
- yao-geo-comparison-builder
- yao-geo-article-friendly
- yao-geo-content-refiner

SKILL.md、references、templates、scripts、evals、agents、示例与历史检查报告全部保留；shared目录与MIT LICENSE一起迁入，共206个文件、约27MB。适配代码在包外，未改写原文。逐文件SHA256记录于 `src/geo-skills/manifest.json`。

核验（项目根目录）：

```sh
node src/geo-skills/scripts/verify.mjs
node src/geo-skills/scripts/verify.mjs /absolute/path/to/yao-geo-skills-main
```

2026-12-07后续修订：新写稿、AI拓词和页面生成使用独立维护的 `src/geo-skills/methods/` 七份详细方法。按模型品牌区分写法、多格式交付、报告排版脚本和强制栏目等旧约束已移除。本地助手只接收所选新版方法及许可证，方法哈希通过 `method_files` 锁定；原始技能、脚本和示例仅归档供追溯。

普通业务页面将方法输出适配为事实卡、候选问题、标题或正文版本；没有把这些方法缩写成几行通用提示词。原报告渲染工具仅在来源归档保留，不参与日常执行。未在真实WorkBuddy环境安装/验收全部Python/PDF依赖，不能将代码与隔离测试等同真实模型内容质量或报告排版通过。
