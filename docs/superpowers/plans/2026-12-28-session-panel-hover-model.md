# 会话面板悬停卡片模型行实施计划

> **给代理执行者：** REQUIRED SUB-SKILL：使用 subagent-driven-development（推荐）或 executing-plans 技能逐任务实施本计划；本包若未提供 subagent-driven-development，则使用 executing-plans。步骤用复选框（`- [ ]`）跟踪。

**目标：** 在会话面板子代理行的原生悬停卡片中显示该子代理的完整模型路由。

**架构：** 新增一个无 DOM 探测的 keyed 槽位组件，以 `itemId` 直接读取 `modelSelection`，复用现有 `modelText` 格式化。注册走 `slots.inject`，使不支持此槽位的旧宿主自然跳过。

**技术栈：** 浏览器客户端 JavaScript、宿主 React、现有 Node `test/selftest.cjs`。

**规范：** `docs/superpowers/specs/2026-12-28-session-panel-hover-model-design.md`

## 全局约束

- 槽位名固定为 `conversation.session.panel.activity.item.details`，注册键固定为 `subagents`。
- 有记录时显示 `provider/model · reasoningEffort`；没有记录或 external 不渲染额外内容。
- 不修改现有三个座位的行为，不引入新依赖，不提前修改包版本，不推送分支。

## 评审重点（Review Focus）

- 不同子代理连续悬停：必须按 `itemId` 取自己的投影，不能复用另一行的模型。
- 本地子代理缺少模型投影：挂载时请求一次刷新，不能每次渲染都发请求。
- external 子代理：不渲染模型行，也不请求不存在的本地投影。
- 旧宿主没有槽位：只能经 `slots.inject` 注册，不能绕开声明生命周期直接注册。
- 长模型路由：使用宿主题记和 CSS 换行，不能用 JS 截断。

---

### 任务 1：官方悬停详情槽位

**文件：**
- 修改：`client.js`
- 修改：`test/selftest.cjs`
- 修改：`README.md`、`README.zh.md`
- 修改：`docs/DETAIL.md`、`docs/DETAIL.zh.md`
- 修改：`package.json`、`locale/*.json` 的功能描述

**接口：**
- 消费：现有 `modelText(selection) -> string|null`、`sessionsService.refreshProjections(sessionId)`。
- 产出：`SubagentActivityModelDetails(props)`，消费字符串 `props.itemId` 与标准 `props.useSessions`，返回模型行或 `null`。

- [ ] **步骤 1：写失败的测试**

在自检中要求第四个注册项的名称和键分别为上述槽位与 `subagents`，并渲染组件断言：

```js
// next 优先于 lastUsed，文本与标记均对应 hover0 自己。
tree.children[0] === 'impl/st/glm-5.3 · high'
tree.props['data-subagent-model-hover'] === 'true'
// 无记录和 external 都返回 null；执行新 effects 后只有 missing0 被刷新一次。
missingTree === null && externalTree === null
JSON.stringify(refreshes) === JSON.stringify(['missing0'])
```

同时断言完整模型名不被截断，并检查注册经过 `slots.inject`。

- [ ] **步骤 2：运行测试，确认它失败**

运行：`node test/selftest.cjs`（Windows 使用工作区既有的完整 Node 路径）。
预期：FAIL，报第四个槽位注册项缺失。

- [ ] **步骤 3：实现最小组件与注册**

在 `client.js` 中新增 `SubagentActivityModelDetails`：分别订阅目标会话的 `modelSelection` 和它是否为 external 的布尔值；`next || lastUsed` 交给 `modelText`。无模型且不 external 时，在依赖 `itemId`、模型文本和 external 标记的 effect 中刷新一次；effect 总是返回清理函数。模型行使用 `data-subagent-model-hover="true"`、secondary 主题色、12px/16px 和 `overflowWrap: 'anywhere'`，不添加语言相关标签。

在 `apply` 中通过 `ctx.slots.inject` 注册 keyed 槽位，组件放在模块作用域。

- [ ] **步骤 4：运行测试，确认它通过**

运行同一条自检命令。
预期：现有断言全部保留并 PASS，新增悬停详情断言 PASS。

- [ ] **步骤 5：同步功能说明**

在中英 README、详情文档、包描述和 8 个 locale 的 `meta.description` 中补充这一展示位置及无记录规则，然后再次运行自检，确认 JSON 与详情路径校验通过。

- [ ] **步骤 6：验证运行页面并评审**

检查浏览器控制台无槽位错误；可以安全重载页面时实际悬停一个本地子代理和一个 external 子代理，否则明确记录未做的视觉验证。按 `dsh-doc/references/verification.md` 派一个 UI/UX 评审子代理，提供目标、代码差异和可用运行证据，处理其实质问题后重跑自检。

- [ ] **步骤 7：提交**

```bash
git add client.js test/selftest.cjs README.md README.zh.md docs locale package.json
git commit -m "Show subagent models in session panel hover cards"
```
