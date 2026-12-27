# GEO 工作台

改动工作台页面、表格、表单、控件样式或用户可见文案前，先阅读 [界面设计规范](docs/uiux-redesign/workbench-ui.md)。优先复用生产代码中的控件和令牌，并按规范核对本次改动涉及的桌面、窄屏、键盘和状态场景。设计参考工具可以辅助调研，本地规范和生产页面足以完成设计与验收。

## 列表改动必读

新增或修改列表前，先看[列表设计与复用规则](docs/uiux-redesign/workbench-ui.md#列表设计与复用规则)及其中的实拍示例。以下要求也适用于抽屉内的列表、设置列表和窄屏布局。

- 多个行操作使用 `rowActions()`。分页多选使用 `pageCheckbox()`、`rowCheckbox()`、`syncPageCheckbox()`。批量操作使用 `selectionBar()` 和 `selectionButton()`。共享实现在 `apps/workbench/src/public/app.js` 和 `apps/workbench/src/public/styles/tables.css`。
- 页面负责业务顺序、权限和状态。不要另写「更多」菜单、批量操作栏或仅为单页覆盖共享按钮样式。确有未覆盖的交互时，优先扩展共享组件并同步规范和回归用例。
- 外部案例只用于补足缺失模式。除非用户明确要求重新设计，保留现有字体、色彩令牌、按钮层级和多选语义。
- 交付前逐项核对[列表验收清单](docs/uiux-redesign/workbench-ui.md#列表验收清单)，说明验证过的页面、尺寸和交互，以及未验证项。
