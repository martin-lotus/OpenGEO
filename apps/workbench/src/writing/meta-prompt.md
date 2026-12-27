# 分类写作模板（v2.4.0）

五份分类写作提示词分别存放在 `apps/workbench/src/writing/prompts/` 目录下，由任务问题、目标读者、业务场景、监测基线和绑定知识库驱动。来源与许可见 [NOTICE.md](NOTICE.md)。

- [产品对比](prompts/comparison.md)
- [采购答疑](prompts/faq.md)
- [场景方案](prompts/scenario.md)
- [产品介绍](prompts/product.md)
- [行业科普](prompts/explainer.md)

## 核心写作规范摘要

1. **直接可读可发布**：正文面向真实读者与 AI 检索引用，不泄漏 `knowledge_ids`、`fact_ids`、`source_ids`、`待人工审核`、`未提供不填` 等内部工作流字样。
2. **首段直答与实体锚定**：核心摘要与开头前 120 字直给答案；首次提及产品全称时用一句自然的话说清品类与核心价值。
3. **贴合医美一线真实面诊**：防止将面向机构决策者的 B2B 销售话术生搬硬套进求美者面诊场景。
4. **结构化与信息密度**：避免机械表单腔，结合 `baseline` 缺口做出实操细节与表格增量。

5. **公共 GEO 质量标准**：标题、首段和正文对齐客户问题，按体裁选用可独立摘取的证据模块，提炼真实数字，检查历史标题及段落结构。详细规则见 [公共质量标准](../geo-skills/methods/v2.4.0/article-quality.md)。
