# ui-ai 报告（阶段 4：AI 相关界面）

## 结果

AI 的五个样式文件全部按涂鸦风重写，AI 页面自己另写的按钮 / 徽章 / 页签收敛到了 `dd-` 基础件或通用类；类型检查和测试通过；375px 下检查过的页面都没有横向溢出。
没有填任何真实密钥，没有发起真实模型请求，所有对局内容都来自内置离线策略（演示 / 脚本化对手）。需要真实密钥才出现的状态都没验证，清单在下面。

## 改了哪些文件

| 文件 | 改动 |
| --- | --- |
| `src/styles/ai.css` | 整体重写，1637 → 1778 行（把其他四个文件共用的声明收到这里） |
| `src/styles/ai-trace.css` | 整体重写，1273 → 1064 行 |
| `src/styles/ai-dock.css` | 整体重写，936 → 787 行 |
| `src/styles/ai-duel.css` | 重写，78 行 |
| `src/styles/ai-attack.css` | 重写，10 行 |
| `src/ui/ai/hud.ts`、`trace-panel.ts`、`replay.ts`、`dock.ts`、`composer.ts` | 只换类名，共 13 行（见下） |

五个样式文件合计 3932 → 3717 行（`git diff --stat`：999 行新增，1214 行删除）。

没有改：`src/styles/responsive.css`、`src/ui/screens/ai.ts`、`src/ui/screens/aiAssistant.ts`、`tokens.css`、`doodle.css`、`doodle-frames.css`、`fonts.css`、`theme.css`、`main.css`、`src/render`。密钥输入框相关的 TS 一行没动。

### 主要做法

- 外框：面板、卡片、菜单、输入框都换成手抖框（`--dd-frame*` / `--dd-frame-s*`）；选中态用蓝色虚线框加淡蓝底（角色卡、模型、渠道行、菜单项、当前页签）。
- 字体：标题、按钮、徽章用手写体；模型输出、决策日志、工具参数、JSON、令牌统计用正文字体或等宽字体。
- 代码 / 日志块：`--code-bg` 深底、`--code-ink` 浅字，外框小号手抖框。
- 状态点：空闲绿、思考 / 加载蓝、执行黄、暂停 / 结束灰、回退橙、出错红。
- 阴影：模糊阴影全部去掉，五个文件里只剩 1 处 `box-shadow`（建议卡便利贴的无模糊错位投影）。

### TS 里换的类名

- `hud.ts`：对局里的 AI 按钮 → `dd-btn sm`，未读数 → `dd-badge red`
- `trace-panel.ts`：开关按钮 → `dd-btn sm`；4 处 `tr-tag` → `dd-badge tr-tag`
- `replay.ts`：回放顶栏的思路开关 `btn small` → `dd-btn sm`（另补 `min-height: 44px`，不缩小点击范围）
- `dock.ts`：页签 → `dd-tab`；2 处未读数 → `dd-badge red`
- `composer.ts`：快捷指令 → `dd-tab`；"常驻"标记 → `dd-badge blue`

## 删掉 / 合并的重复写法

合并成一份声明的共用件，12 组（都在 `ai.css` 的「AI 共用件」一段）：

1. 聚焦框（原来各文件各写一遍，现在一条分组规则）
2. 转圈指示 `.ai-spinner`
3. 状态点：`.ai-dot`、`.dock-dot`、`.tr-live` 三套合一
4. 未读数：`.ai-chip-badge`、`.dock-badge`
5. 徽章配色（蓝 / 琥珀 / 红），攻 / 守徽章色从 `ai-duel.css` 并入
6. 数据小标：`.tr-tot`、`.tr-ops-tot`、`.tr-chip`、`.tr-rail-count`、`.ai-feed-count`
7. 左侧批注条：`.tr-thinking`、`.tr-opg.kind-*`、`.tr-instr`、`.ic-item`、`.ai-feed-instr`、`.ai-feed-item.side-*`，统一用 `--bar` / `--bar-bg` 两个局部变量
8. 拖动条：`.dock-resizer`、`.tr-resizer`、`.tr-splitter`
9. 收起后的细边：`.dock-rail`、`.tr-rail`
10. 代码块：`.ai-code pre`、`.tr-code`
11. 说明框：`.ai-note`、`.ai-model-picker`
12. 出错框：`.ai-warn-strong`、`.ai-error`、`.ai-errors ul`

删掉的无用或重复规则，11 组：

- `.ai-close`、`.menu-btn .badge.ai-new`、`.badge.ai-provider-badge`、`.ai-assist-note*`、`.ai-ch-editor > summary`、`.ai-mode-chip` 的字号
- `.ai-panel` 的浮动面板外框、竖屏抽屉和 `ai-drawer` 关键帧（面板现在只挂在侧栏里，这些永远不生效）
- `.game[data-layout='portrait'] .ai-suggest-card*`
- `.game-screen[data-trace-mode='column'] … .ai-panel`
- `.tr-follow.on` / `.tr-tools-btn.on` / `.tr-ops-btn.on`（通用 `.btn.on` 已覆盖）
- `.ai-btn.on[data-role='player']` 黄底，和两条状态小点规则（并成一条）
- 局部变量 `--tr-mono`（改用 `--ai-mono`），`.ai-diag-err` 的 `!important`

## 检查输出

最后一次改动之后重跑的结果：

- `npm run typecheck`：通过（`tsc --noEmit` 无输出）
- `npm test`：`Test Files 53 passed (53)`，`Tests 578 passed (578)`
- `npx prettier --check`（五个 AI 样式文件 + `src/ui/ai`）：`All matched files use Prettier code style!`
- `npx eslint src/ui/ai`：无报错
- 375px 横向溢出（自写脚本，查 `scrollWidth` 和越界元素）：设置页（简中 / 英 / 日 / 繁中）、渠道编辑器、桥接、对局抽屉三个页签 / 全屏 / 输入聚焦、军师、对战、配置弹窗、结算、回放、询问弹窗、AI 助手页，结果都是 `sw=375, bad=[]`
- 英文界面侧栏三个页签：`scrollWidth 327 / clientWidth 327`，刚好放下，高度 40px

## 每页是否实际看过图

截图都在 `specs/doodle-ui/reports/ui-ai/`，共 77 张。下面列的都是我自己打开看过的。

| 页面 | 桌面浅 | 桌面深 | 手机 375 |
| --- | --- | --- | --- |
| AI 设置页 | `setup-desktop-light(-full)` | `setup-desktop-dark(-full)` | `setup-mobile-light(-full)`，另有 en / ja / zh-TW |
| 渠道表单 | `form-channel-light` | `form-channel-dark` | `form-channel-mobile` |
| 桥接表单 | `form-bridge-light` | `form-bridge-dark` | `form-bridge-mobile` |
| 渠道编辑器 | `form-editor-1..4-light`、`form-focus-light` | `form-editor-2/3-dark` | `form-editor-mobile-1..3` |
| 对局 · AI 状态 | `game-status-light`、`game-desktop-en-status` | `game-status-dark` | `game-mobile-tab0`、`game-mobile-full-status`、`game-mobile-en-status` |
| 对局 · 思路 | `game-trace-light`、`trace-code-light`、`trace-code-en-light`、`trace-export-light` | `game-trace-dark` | `game-mobile-tab1`、`game-mobile-full-trace` |
| 对局 · 操作 | `game-ops-light` | `game-ops-dark` | `game-mobile-tab2`、`game-mobile-en-ops` |
| 军师（建议卡、指令输入） | `advisor-status-light`、`advisor-composer-light` | `advisor-status-dark` | `advisor-mobile`、`game-mobile-composer-focus` |
| AI 对战 | `duel-status-light` | `duel-status-dark` | `duel-mobile` |
| 对局里的 AI 菜单 | `menu-light`、`menu-normal-light` | `menu-dark` | 没拍 |
| 配置弹窗 | `config-dialog-light` | `config-dialog-dark` | `config-dialog-mobile` |
| 结算 | `report-light`、`report-light-2` | `report-dark` | `report-mobile` |
| 回放 | `replay-light` | `replay-dark` | `replay-mobile` |
| 询问弹窗 | `offer-light` | `offer-dark` | `offer-mobile` |
| AI 助手页 | `assistant-light` | `assistant-dark` | `assistant-mobile` |

拍了但没打开看的：`setup-duel-light.png`、重拍后的 `trace-code-dark.png`。

## 没验证的地方

需要真实密钥或真实请求才出现，按要求没有触发：

- 连接测试的结果卡（成功 / 警告 / 失败）、桥接连接成功 / 失败提示
- 拉取到的模型列表、模型选中态、带模型的渠道行选中态
- 令牌用量非零时的统计、预算条的中 / 高 / 用尽三档、预算用尽的询问
- 请求出错、回退到内置策略、工具调用失败、机器人接手这几种卡片

没走到的界面状态：

- 宽屏下"思路 | 操作"两栏并排：在 1680 宽下点了操作按钮，面板仍是单栏（`view: trace, compact: 1`），所以分栏和中间的拖动条没看到图
- 侧栏收成细边、拖动改宽
- 矮横屏下的紧凑抽屉
- 单独的"AI 出题"模式（只在对战里看到了波次上的 AI 出题标记）
- 对局里点策略标签弹出的菜单
- 表单校验错误列表
- 排行榜里的 AI 辅助徽章
- 思路面板的独立列 / 抽屉模式（目前没有调用方，两处都嵌在侧栏里）
- 对局里的 AI 菜单在手机上的样子

## 需要加入亮色块名单的选择器

没有新增。反过来有一个要**移除**：`theme.css` 亮色块名单里的 `.ai-model-chip.on`（第 23、69、88 行）。它现在是淡蓝底，不再是亮黄底，留在名单里深色下文字颜色会不对。这个文件归"基础与菜单"那边，我没动。

## 需要决定的事

1. **三个新变量放哪**。我在 `ai.css` 的 `:root` 里定义了 `--ai-mono`（等宽字体栈）、`--ai-bi-left`（只画左边的手抖线）、`--ai-bi-sheet`（画上 / 左 / 右三边）。如果其他页面也要等宽字体或单边手抖线，建议收进 `tokens.css` / `doodle.css` 并改名。
2. **样式里写死的中文**。`.ai-feed-list:empty::after` 的"还没有决策"和 `.tr-card.folded > .tr-card-head::after` 的"展开"是原来就写在 CSS 里的，其他三种语言下也显示中文。改它要动 TS 和文案表，我没改。
3. **AI 按钮不再用黄底区分"AI 代打"**。按"选中用蓝色不用黄色"去掉了，现在只靠右上角小点（绿 = AI 在场，橙 = 本局用过 AI）。如果还想一眼分出代打和军师，需要另定一个标记。
4. **状态点默认色改成了绿**。原来空闲是蓝，现在蓝只表示思考中。
5. **思路面板独立模式的样式是否删掉**。没有调用方，`ai-trace.css` 里约一百行只为它保留。
6. **侧栏副标题和面板标题下的模型名重复**（原来就有），要不要去掉一处。
7. **英文页签刚好放下**。三个页签在 420px 侧栏里正好 327 / 327，再长一点的译文会变成横向滚动（原设计就允许滚动）。
