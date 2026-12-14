# 阶段 4 · ui-misc 报告（图鉴 / 联机 / 回放 / 更新提示 / 反馈 / 图标 / 介绍页）

## 结果

范围内的页面都已换成涂鸦风，`npm run typecheck`、`npm test` 通过，375px 下没有横向溢出。

- **图鉴**：条目（塔、敌人、搜索结果、问答）是小号手抖框 + 排线阴影的卡片；h1 / h2 荧光笔划线；数值表和行列表用铅笔虚线分隔；分类页签用 `.dd-tab`，当前页蓝色虚线框；深链 / 搜索定位到的条目用蓝色虚线圈一下再淡出。
- **排行榜 / 每日 / 上传区**：榜单是一行行铅笔虚线分隔的记录，前三名淡色底，「我」那一行蓝色虚线框 + 淡蓝底（原来是绿底 + 实线框）。昵称和反馈输入框是小号手抖框，聚焦时变蓝色虚线框。
- **回放**：播放 / 上一波 / 下一波 / 倍速 / 退出都是 `.dd-btn.sm`，当前倍速蓝色；进度条是 `.dd-bar` 的样子（小号手抖框 + 蓝色斜纹），波次刻度是铅笔竖线，Boss 波是红笔粗线。
- **更新提示**：「有新版本」/「已更新到 vX」是贴在右下角的便利贴（`.dd-sticky`）；更新日志弹窗里版本号荧光笔划线，版本之间铅笔虚线。
- **图标**（`src/ui/icons.ts`，50 个）：线宽统一 2.4（内部小刻度 1.6），圆头圆角，路径坐标手工打乱，填充换成马克笔平涂色。导出名和用法没变。
- **介绍页**（`about.html`）：方格纸、手写体标题、手抖框按钮和卡片、荧光笔标题。

## 改了哪些文件

| 文件 | 改动 |
|---|---|
| `src/styles/guide.css` | 整体改写：共用框规则、手写体分组、变量化 |
| `src/styles/online.css` | 整体改写：榜单行、徽标、上传区、每日、回放外壳 |
| `src/styles/replay.css` | 控制条、进度条、跳转提示 |
| `src/styles/update.css` | 重写：便利贴 + 更新日志 |
| `src/styles/feedback.css` | 变量化，失败提示改成红色虚线框 |
| `src/styles/responsive.css` | 只改 2 个选择器：`.replay-speed .seg` → `.replay-speed .dd-btn`，`.replay-bar .btn.small` → `.replay-bar .dd-btn.sm` |
| `src/ui/icons.ts` | 全部图标重画 |
| `src/ui/guide/index.ts` | 页签加 `dd-tabs` / `dd-tab` |
| `src/ui/online/table.ts`、`duels.ts` | 难度 / 攻守标记加 `dd-badge`，看回放按钮改 `dd-btn sm` |
| `src/ui/replay/viewer.ts` | 按钮改 `dd-btn sm`，根元素加 `dd-paper`，进度改成写 `--v` 变量，跳转进度条改成 `.dd-bar > i` |
| `src/ui/update.ts` | 三处卡片 `.card` → `.dd-sticky` |
| `about.html` | 内联一段覆盖样式，引入 `fonts.css` 和 `doodle-frames.css`，内联 SVG 墨色 `#3B2F2A` → `#26262f`（4 处） |

没改的范围内文件：`src/ui/feedback.ts`、`collapse.ts`、`screens/guide.ts`、`guide/kit.ts`、`guide/tabs/*`、`online/nickname.ts`、`submit.ts` 等（它们用的是通用类，只需要样式跟上）。

新增（只为自查）：`specs/doodle-ui/reports/ui-misc/icons.html`，开发服务器下打开 `/specs/doodle-ui/reports/ui-misc/icons.html`（`?theme=dark` 看深色）。

## 删掉 / 合并的重复写法（10 处）

1. 图鉴页签自己的一套胶囊按钮（边框、底色、选中色）→ `.dd-tab`。
2. 图鉴里 10 处各写各的边框（搜索框、目录链接、示意图、说明小卡、表格、形态格子、分支卡、能力块、`kbd`、条目卡片）→ 2 条共用框规则。
3. 图鉴里 25 处 `font-weight: 700/800/900` → 1 条手写体分组（常规字重）；只保留正文 `strong` 的 700。
4. 榜单徽标 6 份重复的字号 / 内边距（`.pending`、`.rejected`、`.me-tag`、`.lb-ai-badge`、`.lb-unranked`、`.nick-default`）→ 1 条尺寸规则，各自只留颜色。
5. `.lb-diff` 自己的胶囊 → `.dd-badge`。
6. `.lb-duel-side` 自己的胶囊和红 / 蓝底 → `.dd-badge.red` / `.blue`。
7. 回放里的三种按钮写法（`.btn.small`、`.seg`、带自定义投影的 `.olb-replay`）→ 都是 `.dd-btn.sm`。
8. 跳转进度条 `.rs-bar` / `.rs-fill` 自己的一套 → `.dd-bar`（规则删除）；主进度条 `.rt-rail` 用同样的框和斜纹。
9. 昵称对话框和反馈对话框的输入框 → 1 条共用规则（在 `online.css`）。
10. `.online-submit p` 写了两遍 → 合并。

另外：`online.css` 里 17 处、`replay.css` / `update.css` / `feedback.css` 里 4 处加粗全部去掉；`box-shadow` 从 9 处减到 1 处（剩的那处是 `box-shadow: none`，用来清掉通用 `.input` 的聚焦光晕）。

## 检查输出

- `npm run typecheck`：无报错。
- `npm test`：`Test Files 53 passed (53)`，`Tests 578 passed (578)`。
- `npx prettier --check`（我改的文件）：`All matched files use Prettier code style!`
- `npx eslint`（我改的 TS）：无输出。
- `npx vite build --outDir <临时目录>`：构建成功。介绍页产物引用 `about-*.css`（含手抖框贴图变量）和一个 131 字节的共享字体声明 CSS。没有写项目里的 `dist/`。
- 所有截图时记录的 `scrollWidth == clientWidth`（1280 和 375 两种宽度都没有横向溢出）。

## 每个页面是否实际看过图

截图在 `specs/doodle-ui/reports/ui-misc/`。「看过」指我用 Read 打开过那张图。

| 页面 | 桌面浅色 | 桌面深色 | 手机 375 | 说明 |
|---|---|---|---|---|
| 图标总览 | 看过 | 看过 | — | 真实模块渲染，16 / 20 / 24 / 32px + 亮色块上一排 |
| 图鉴 · 塔列表 | 看过 | — | 看过 | 真实页面 |
| 图鉴 · 塔详情 | 看过 | 看过（滚到分支部分） | 看过 | 真实页面 |
| 图鉴 · 敌人 | 看过 | 看过 | 看过（深色） | 真实页面 |
| 图鉴 · 玩法 / 组合技 / 常见问题 / 搜索结果 | 看过 | 看过（常见问题） | 看过（玩法的表格） | 真实页面 |
| 排行榜 | 看过 | 看过 | 看过 | 真实页面 + 真实的 `leaderTable()` / `stateBox()`，榜单数据是我造的 7 行（本地没有联机后端） |
| 每日挑战 | 看过 | 截了没看 | 看过 | 真实页面（联机不可用状态） |
| 昵称对话框 | 看过（含聚焦态） | 看过 | 截了没看 | 真实的 `askNickname()` |
| 反馈对话框 | 看过 | 截了没看 | 看过 | 真实的 `feedbackDialog()` |
| 更新日志弹窗 | 看过 | 截了没看 | 没截 | 真实的 `changelogDialog()` |
| 更新提示便利贴 | 看过 | 看过 | 看过 | 真实的「已更新到 vX」卡片（改 `dd.seenVersion` 触发） |
| 回放 | 看过 | 看过（含结束卡片） | 看过 | 真实的 `openReplayView()` 外壳；倍速按钮、进度、刻度、跳转提示是按 `viewer.ts` 的类名手动摆出来的，没有放真实对局 |
| 上传区（结算面板里） | 截了没看 | 看过 | 看过 | **手写的同结构 DOM**，不是真实结算流程 |
| 介绍页 | 看过（首屏 + 中段） | 看过（特色卡片） | 看过 | 真实页面 |

## 没验证的地方

- **真实回放播放**：没有跑过一局真实回放。进度条现在靠 `--v` 变量 + `clip-path` 裁剪（原来是 `transform: scaleX`），逻辑上只换了写法，但拖动、逐帧更新、扫描进度这三条路径都没在真实播放下看过。
- **真实结算面板里的上传区**、**AI 对战榜**（`duels.ts` 的行和详情弹窗）、**「有新版本」的手动升级卡片**（开发环境不走在线升级）：只改了样式 / 类名，没有截到真实状态。
- 英文、日文、繁体下的排版没有逐页截图（没有新增文案）。
- 没有在真机 / Safari 上看过；`clip-path: inset()` 和 `border-image` 在 Safari 的表现没验证。
- 素材图在图鉴里最小显示 36px（进化表）；24px 这一档图鉴里没有用到，没法在本页验证。

## 需要加入亮色块名单的选择器

没有。我新增的底色都跟随主题变暗（`--sticky`、`--c-select-tint`、各 `--tint-*`），上面的字用 `--ink` 或对应的文字色。图标里画在黄 / 牛皮纸色填充上的内部线条直接写死了墨色 `#26262f`，不依赖名单。

## 需要决定的事

1. **图标墨色的实现换了**。原来靠 `theme.css` 的 `svg[stroke='#3B2F2A']` 选择器改色；现在图标自带 `style="stroke:var(--icon-line,currentColor)"`，那条选择器对 `icons.ts` 的图标不再生效（`src/ui/screens/common.ts`、`src/ui/ai/icon.ts` 里还有写死 `#3B2F2A` 的图标，仍靠它）。这两个文件不在我的范围，是否一并改成新写法请定。
2. **图标的「纸面」填充跟随 `--surface`**：深色主题下骷髅、纸飞机、眼睛、复制这些图标是深色底 + 粉笔线，不再是白底。看 `icons-dark.png`，不合适的话改回固定白色只需改 `PAPER` 一个常量。
3. **介绍页引入了两份共用样式**（`fonts.css`、`doodle-frames.css`）。任务说明写的是「不加载游戏的样式表，可内联少量样式」；这两份只有字体声明和贴图变量，没有任何界面规则，但介绍页的 CSS 因此从约 14 KB 涨到 51 KB（未压缩）。不接受的话，备选是只内联用到的 3 个贴图变量。另外 `src/about/about.css` 本身不在我的范围，旧规则还在，只是被内联样式盖住；彻底清理需要有人改那个文件。
4. **倒计时字体**：每日挑战的倒计时从等宽字体换成了手写体。手写体数字不完全等宽，我给盒子加了最小宽度，盒子不会抖，但数字本身每秒可能有 1px 左右的位移。介意的话倒计时单独保留等宽字体。
5. **分支 A / B 的区分方式**：原来给边框染青 / 品红，手抖框是贴图染不了色，改成了格子顶部一道色条。要更明显可以换成淡色底。
6. **回放结束卡片会盖住进度条的悬停提示**（`.replay-end` 的遮罩层级高于 `.rt-tip`）。这是原有行为，我没动，顺手报一下。
