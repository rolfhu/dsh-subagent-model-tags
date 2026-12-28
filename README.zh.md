# dsh-subagent-model-tags

[![CI](https://github.com/rolfhu/dsh-subagent-model-tags/actions/workflows/ci.yml/badge.svg)](https://github.com/rolfhu/dsh-subagent-model-tags/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@hukj/dsh-subagent-model-tags)](https://www.npmjs.com/package/@hukj/dsh-subagent-model-tags)

[English](README.md) | 中文

一个 DeepSeek Harness 插件：在会话顶部的子代理面板里显示每个子代理所使用的模型名，并在子代理会话窗口内显示当前模型名。

## 效果展示

模型名显示在行的名称行上（有描述的行就是第二行），右对齐到行的右缘：

![单个子代理行，名称行上显示模型名 impl/st/glm-5.3](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/one-row.png)

每一层嵌套都带自己的模型名，包含 provider 与推理档位：

![嵌套的子代理列表，每行显示自己的模型名，如 impl/st/kimi-k3 · high](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/nested-panel.png)

进入子代理会话后，面包屑面板同样显示模型名：

![子代理会话的面包屑面板，每行都有模型名](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/breadcrumb-panel.png)

进入子代理会话后，输入框右下角显示模型短名，悬停可看完整的路由与推理档位：

![子代理会话的输入框右下角显示模型短名，悬停显示完整路由](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/model-label.png)

打开会话面板后，将鼠标悬停在“子智能体”区域的某一行上，原生悬停卡片会显示完整的模型路由：

![子智能体悬停卡片，名称与用量之间显示模型路由 impl/st/glm-5.3](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/session-panel-hover-model.png)

## 功能说明

- 在会话顶部的各子代理面板中，在每个子代理的名称行显示模型名（右对齐到该行右缘）：根会话的子代理面板、子代理会话的兄弟切换面板、以及它自己的子代理面板，所有嵌套层级都生效。模型名格式为 `provider/model · 推理档位`。
- 各行右侧的 tokens/时长列宽会归一到同一宽度（取一小时以内的最宽者），使各行的模型名右缘对齐；时长超过一小时的超宽列保持原宽，其模型名偏左。没有 tokens/时长数据的行（如 external 子代理）会在文字列上补足同样的宽度，同样对齐。
- 没有任何模型记录的子代理、以及没有本地会话的 external 子代理显示 `—`。
- 把子代理面板加宽到 460px（仍受窗口宽度限制）。
- 进入子代理会话后，在输入框右下角（模型选择按钮原本的位置）显示**只读的当前模型名标签**：取模型名的最后一段（不在 JS 里截断，行宽不够时由行内 CSS 省略号收尾），悬停可见完整的 `provider/model · 推理档位`。宿主自带的选择器已覆盖 continuable 子代理时（0.2.3-alpha.3 及以后），标签对它们自动隐藏、不与原生重复；one-shot 与 unknown 子代理在任何版本都保留标签。主会话完全不受影响——原生模型选择按钮保持原样；没有模型记录时不显示标签。
- 打开会话面板后，将鼠标悬停在“子代理”区域的某一行上时，原生悬停卡片会在描述之后、tokens/时长之前增加该子代理完整的 `provider/model · 推理档位`。本地子代理尚未加载模型记录时会请求刷新一次；external 子代理和没有模型记录的子代理不会增加空行。DSH 0.3.x/0.4.x 上走宿主的 keyed 悬停详情槽位；DSH 0.2.3-alpha.x 的悬停卡片是共享的 `PanelDetails` 工厂、不含会话 ID，插件会把悬停的行与目录条目配对后把模型行注入打开的卡片。

模型名取自每个子代理会话的 `modelSelection` 投影（Harness 会持久记录），因此显示的是子代理实际使用的模型，而不是父会话「要求」的模型。

## 安装

要求 DeepSeek Harness `0.2.2-rc.1` 到 `0.4.x`。0.4.x 上宿主不再声明子代理面板的 footer 槽位，该座位会静默不挂载——同样的面板由 header-actions 座位继续覆盖。

- **已发布版本**：在 Web 侧边栏打开 **Plugins**，选择 **Add plugin**，输入 [`@hukj/dsh-subagent-model-tags`](https://www.npmjs.com/package/@hukj/dsh-subagent-model-tags)。管理器会先按自身配置的 registry 查询，失败再按配置的回退 registry 依次尝试。
- **本地开发**：在同一个对话框里输入本目录的绝对路径。

若插件被关闭，请在列表里启用它。改动需要刷新页面后生效。

## 已知限制

- 模型名是以文本形式注入到面板已渲染的行里的，因此 DSH 未来改动面板结构时可能悄悄失效。插件只会在「能把面板每一行与已知目录（当前会话或某个祖先会话的目录）完整配对，且每行显示名与条目期望名逐一匹配」时才写入模型名；无法校验通过的面板宁可不显示，也不显示错误的模型。
- 两个目录层级的显示名序列完全相同时仍可能交叉配对；实际上要求同一条链上存在两组完全相同的子代理。
- 面板宽度通过宿主 `--dsh-subagent-menu-width` 变量提升；宿主重构面板时宽度规则可能失效。
- 模型名右缘对齐与 metrics 列宽归一依赖行的 flex 布局与量取的 7px 列间距；宿主改版可能使归一失效，退回自然列宽、模型名不再对齐。
- 输入框标签挂在公开的 `conversation.input.right` 槽上；DSH 0.3.x/0.4.x 的会话面板悬停模型行挂在 `conversation.session.panel.activity.item.details` 上。DSH 0.2.3-alpha.x 上则通过结构配对把模型行注入宿主的 `[data-session-panel-details]` 卡片，宿主改动卡片或行的 DOM 结构时可能失效；卡片标题与配对行不一致时不会注入。更旧的宿主若没有会话面板的子代理悬停卡片，悬停行静默缺席，徽章与输入框标签不受影响。这些内容都是只读的，不替换任何原生控件。
- 调试方法：面板打开时在浏览器控制台执行 `__subagentModelsDebug()`，可以看到最近一次同步配对了什么、候选根为什么被拒绝，以及最近一次标签渲染（`debug.label`）。

## 文件说明

| 文件 | 作用 |
|---|---|
| `client.js` | Web 客户端模块：面板加宽、输入框模型标签、会话面板悬停模型行与写入模型名的隐形座位 |
| `index.js` | 空的 Host 入口 |
| `cordis.patch.yml` | 插入插件行的 bundle 补丁 |
| `locale/*.json` | 八种语言的插件展示元数据 |
| `docs/DETAIL.md`、`docs/preview.svg` | 详情页图片 |
| `docs/images/*.png` | README 截图 |
| `screenshots.json` | 插件市场用的截图清单 |
| `assets/icon-180.png` | 插件市场用的位图图标 |
| `icon.svg` | 插件图标 |

## 开发

自检脚本会用桩模块加载器加载客户端模块、执行工厂、检查所有槽位注册、渲染各组件，并用一个极简假 DOM 执行 effect 主体——其中包括一个「行数相同但目录根错误」的面板同步场景（必须被名称校验拒绝）、输入框标签的隐藏规则、会话面板悬停详情按 Session ID 精确映射、本地缺记录时刷新一次和 external 隐藏的规则，以及 DSH 0.2.3 悬停卡片兜底（行配对、注入行位置、指针兜底、原生槽位激活时关闭 DOM 路径）。

```sh
node test/selftest.cjs
```

该脚本不参与 npm 发布包。

## 发布

发布全自动，**版本标签是唯一版本来源**。两个入口，同一条流水线：

- **Releases 页（推荐）**：Releases → Draft a new release → 标签填 `vX.Y.Z` → Publish release
- **Actions 页**：Actions → Release → Run workflow → 输版本号，或**留空自动 patch +1**（tag 和 Release 由工作流自己创建）

无论哪个入口，工作流都会：把该版本写进 `package.json`、提交 bump 到 `main`、把 tag 移到该提交上（**tag 指向的树与发布物完全一致**，与 `npm version` 形态相同）、跑自检，然后通过 Trusted Publishing（OIDC，不存令牌、无需批准）直接发布到 npm 并附带 provenance。比已发布版本旧的版本会被拒绝；已发布的版本会跳过。

不需要在本地改版本号——tag 就是版本。工作流的 trusted-publisher 连接允许的是直接 `npm publish`。如果连接只允许 `npm stage publish`（2026-09-03 之后创建的连接默认如此），发布会以 `403 OIDC permission denied` 失败——连接不能编辑，只能删除重建并显式选择直接发布。`CI` 工作流会在每次推送到 `main` 和每个 PR 上跑自检。

[RELEASING.md](RELEASING.md) 记录了 npm 账号状态、trusted-publisher 配置和插件市场投稿的完整操作手册，供以后的发布使用。

## 许可证

MIT
