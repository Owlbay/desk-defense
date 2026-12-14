# 阶段 5 · 动效和反馈（motion-feedback）

## 结果

- 弹窗、提示、横幅、下拉菜单、便利贴、抽屉收敛到一套进场 `dd-pop-in` 和一套退场 `dd-pop-out`，公共代码在 `src/ui/modal.ts`，样式在 `doodle.css`「弹窗进退场」。退场播完（160ms）才移除节点。
- 关键帧从 85 个降到 43 个：删除或合并 57 个旧的，新增 15 个共用的（13 个 `m-*` 在 `motion.css`，2 个 `dd-pop-*` 在 `doodle.css`）。
- 补了清波盖章、Boss 登场音效和红笔警示、震动模块和设置开关、选中塔的提示音、买不起的错误反馈；去掉了漏怪时界面和棋盘各抖一次的重复。
- 事件到反馈的对照表在 `src/ui/eventFeedback.ts`，声音和震动由一个入口分发；棋盘仍自己订阅事件（原因见"事件处理收拢"）。
- `npm run typecheck`、`npm test`（57 个文件 601 个用例）、`npm run build` 都通过。

## 1. 弹窗统一

进场：遮罩 `m-fade` 淡入，纸片从略小（0.9）略歪（-2.5°）拍到位，`steps(3, jump-none)` 两段共 6 格，260ms。退场：同一条路反着走，160ms。无遮罩的浮层用 `.dd-pop-solo`，起始位移、角度、落定角度用 `--pop-*` 变量调。

`modal.ts` 的接口：`pop` / `openPop`（标记并挂载）、`showPop`（反复显示的浮层）、`closePop`（播退场后移除，`keep: true` 时改为隐藏）、`isClosing`。退场期间节点带 `inert`；减少动效时立即移除。焦点、Esc、点遮罩关闭的代码都留在各弹窗原处，没有改动。

找到的弹窗和处理方式：

| 弹窗 | 位置 | 之前的退场 | 现在 |
|---|---|---|---|
| 确认框 | `App.ts` confirmDialog | 透明度过渡 | `openPop` / `closePop` |
| 反馈对话框 | `feedback.ts` | 透明度过渡 | 同上 |
| 更新日志 | `update.ts` changelogDialog | 透明度过渡 | 同上 |
| 升级提示便利贴 | `update.ts` showCard / removeCard | 过渡 | solo |
| 昵称 | `online/nickname.ts` | 过渡 | `openPop` / `closePop` |
| AI 对战详情 | `online/duels.ts` | 直接消失 | 同上 |
| AI 离线演示询问 | `ai/assist.ts` offerDialog | 直接消失 | 同上 |
| AI 模型设置 | `ai/assist.ts` openConfigOverlay | 直接消失 | 同上 |
| AI 报告卡 | `ai/report.ts`、`ai/launch.ts` | 不关闭（换页） | 只统一进场 |
| 增益三选一 | `hud/Modals.ts` PerkModal | 直接隐藏 | `showPop` / `closePop keep` |
| 传奇分支 | `hud/Modals.ts` branchModal | 过渡 | `closePop` |
| 暂停菜单 | `hud/Modals.ts` + `GameScreen.ts` | 直接消失 | `closePop` |
| 结算 | `hud/Modals.ts` gameOverView | 不关闭（换页） | 只统一进场 |
| 读档进度 | `hud/Modals.ts` loadingOverlay | 直接消失 | `closePop` |
| AI 下拉菜单 | `hud/AiMenu.ts` | 直接隐藏 | solo，`showPop` / `closePop keep` |
| 补给箱三选一 | `hud/BoardOverlay.ts` | 过渡 | solo |
| 开波横幅、Boss 血条、局内提示 | `hud/BoardOverlay.ts` | 各自的过渡 | solo |
| 应用提示 | `App.ts` toast | 过渡 | solo |
| 新手气泡 | `hud/Tutorial.ts` | 过渡 | solo |
| AI 建议卡 | `ai/hud.ts` | 过渡 | solo |
| AI 面板抽屉、思路抽屉 | `ai-dock.css`、`ai-trace.css` | 无（切换模式） | 进场改用 `dd-pop-in`（不缩放不歪） |

没有并进来的三处：

- 胜负大字进场仍是盖章（`m-stamp`），退场走 `closePop`。
- 随机事件横幅的退场仍是缩进状态栏的 FLIP。
- 回放页是整页视图，关闭时棋盘同时销毁，没有加退场；两个 AI 抽屉收起是切换模式而不是移除节点，也没有退场。

## 2. 两代动效合并

- `motion.css` 现在是唯一的规范：变量、共用关键帧、减少动态效果总开关。新增变量 `--frames: steps(3, jump-none)`。
- `screens-motion.css` 和 `hud-motion.css` 只留"哪个元素用哪个关键帧加参数"和各自独有的演出关键帧。
- 删除或合并的 57 个旧关键帧，例如：
  - `fade-in`、`sm-fade` 合成 `m-fade`。
  - `screen-in`、`sm-rise`、`hud-rise`、`hud-info-in`、`ai-pop`、`olb-in` 合成 `m-rise`。
  - `pop-in`、`hud-pop-in`、`hud-chip-in`、`sm-badge-pop`、`sm-parade-in`、`sm-slot-fill` 合成 `m-pop-in`。
  - `hud-pop`、`sm-pop`、`hud-ding`、`hud-success`、`hud-evo-ico`、`count-blink` 合成 `m-pop`。
  - `hud-stamp`、`hud-title-stamp` 合成 `m-stamp`；`hud-halo`、`hud-ring`、`sm-slot-ring` 合成 `m-ring`。
  - `bob`、`sm-bob`、`hud-float` 合成 `m-bob`；`hud-breathe`、`hud-urgent`、`hud-urgent-txt` 合成 `m-breathe`。
  - 8 个各式弹窗进场（`sm-dialog-in`、`hud-pause-in`、`hud-go-in`、`hud-crate-in`、`hud-event-in`、`hud-boss-in`、`hud-coach-in`、`ai-menu-in`）、3 个提示进场、3 个抽屉进场、2 个横幅进出场都并进 `dd-pop-in` / `dd-pop-out`。
- 没人用的规则一并删掉：`.screen-enter`、`.g-board.shake`、各处 `.out` 过渡、4 处分散的减少动效块。
- 写死的时长换成变量 14 处。留着没换的是结算演出的依次延迟和金币冒字的 900ms 停留。
- 减少动效的判断原来有 5 份，界面层合成 `src/ui/motionPref.ts` 一份；`render/motion.ts` 和 `theme.ts` 各自那份没动。

## 3. 涂鸦感

- 一次性动画统一用 `var(--frames)`，循环动画用 `steps(2, jump-none)` 在两个姿势之间切。
- 页面切换（`App.ts`）改成逐帧、带一点歪的拍入；`pop`、`shake` 等小工具同样改成逐帧。按钮按压的位移过渡改成两格。
- `.dd-boil` 只用在两处：悬停的主按钮（按下时让位给按压位移）、塔栏里选中那一格的图标。
- 循环动画数量（脚本实测）：
  - 主菜单 4 个；结算页 2 个。
  - 对局布防阶段实测 1 个（开波按钮光环）。
  - 对局最坏情况是我按规则推算的 4 个（光环、Boss 标记、生命告急、满经验条），没有实测到这个组合。
- 为了压数量删了两个循环：开波按钮本体的呼吸缩放、新手气泡"知道了"按钮的呼吸。

## 4. 补反馈

核对表（✚ 是这次新增，✂ 是去掉的重复）：

| 事件 | 声音 | 棋盘 | 界面 | 震动 |
|---|---|---|---|---|
| 清完一波 | `waveEnd`（✚ 加了盖章的"咚"） | ✚ 绿色手写"第 N 波 ✓"盖章 | 奖励提示 | — |
| Boss 波开波 | `bossWarn` 三声警报 | 出生点红圈 | 骷髅横幅 + 红色排线色带 | — |
| Boss 登场 | ✚ `bossSpawn` | ✚ 红笔"BOSS 来了!"；原有红圈、震屏、镜头轻推 | 血条 + "Boss 来袭"提示 | ✚ heavy |
| Boss 被击败 | `bossDeath` | 连环爆裂、震屏、白闪 | 血条退场 | ✚ heavy |
| 漏怪 | `leak` | 作业本翻页、"-N♥"、震屏 | 生命格抖 ✂（原来还把整个棋盘再抖一次） | ✚ warn（真的扣血才震） |
| 建造 | `place` | 灰尘 + 圈 | 金币数字跳动 | ✚ tap |
| 升级 | `upgrade` / `levelXp` / `tierUp` | "LvN" + 星点 | 按钮鼓一下、进阶提示 | ✚ success（经验自动升级不震） |
| 出售 | `sell` | 折叠 + 硬币 | 取消选中、退款飞入 | ✚ tap |
| 买不起（指令被拒） | `error` | — | 提示原因；✚ 金币栏抖 | ✚ error |
| 买不起（选塔栏格子） | ✚ 改成 `error`（原来是 `select`） | 放置预览 | 提示"金币不够" | ✚ error |
| 选中塔 | ✚ `select`（原来没声音） | 选中圈 + 射程圈 | 信息面板冒出 | — |
| 结算 | `win` / `lose` | — | 盖章横幅 → 结算弹窗 | ✚ end |

其余事件（开火、命中、随机事件、拾取等）逐行写在 `eventFeedback.ts` 里。

审计里说"Boss 登场没有专门提示"不完全准确：开波时本来就有警报和横幅，登场时有红圈和震屏。缺的是登场那一刻的声音、文字和震动，这次补上了。

震动：

- `src/ui/haptics.ts` 只用 `navigator.vibrate`，不支持时静默跳过。项目没有装 Capacitor 震动插件，按要求没有新装。
- 设置项 `settings.haptics` 默认开，旧存档没有这一项时按开处理。设置页"震动反馈"开关四种语言都写了，打开时会震一下。
- 减少动效开启时不震；同一种震动有最小间隔。读档重放、观看回放、AI 替玩家操作时不震。

## 5. 事件处理收拢

- `eventFeedback.ts`：一张按事件类型写全的表（少写一行编译不过），加两个纯函数 `sfxFor`、`hapticFor`。
- `feedbackDispatch.ts`：`dispatchFeedback(ev)` 一次发声音和震动。`GameScreen` 的事件处理先调它，再做界面部分。
- `audio.onGameEvent` 不再有自己的事件到音效 `switch`，只留配乐状态切换。
- 棋盘没有并进同一个分发点：它在 `Board.ts` 里自己订阅会话，渲染层目前不依赖界面层，并进来要改依赖方向，所以只做了对照表。

## 6. 减少动态效果

| 项 | 做法 | 验证 |
|---|---|---|
| CSS 循环动画 | `motion.css` 总开关对两种触发方式一视同仁（时长 0.01ms、只播一次、延迟清零） | 主菜单、对局里两种方式下运行中的动画都是 0 个 |
| 位移 / 旋转类 | 同上，直接到位 | 确认框、暂停菜单打开时运行中的动画为 0 |
| 弹窗退场 | `closePop` 立即移除 | 实测立即移除 |
| 粒子层、稿纸转场 | `display: none` | 没有单独验证 |
| JS 动画 | 统一问 `motionPref.ts` | 没有单独验证 |
| 棋盘震屏、镜头、闪光 | `CameraRig.reduced`（原有） | 两种方式下 `ctx` / `cam` 的 `reduced` 都是 true |
| 新加的盖章和警示文字 | 不缩放、不抖，直接显示再淡出 | 没有单独截图 |
| 震动 | 不震 | 单元测试 + 浏览器实测 `played: false` |

之前系统偏好那一路只清了变量和延迟，写死周期的循环动画靠 `game.css` 里另一条规则兜底，而且没清延迟；现在两路完全一致。

## 改动的文件

- 新增：`src/ui/modal.ts`、`motionPref.ts`、`haptics.ts`、`eventFeedback.ts`、`feedbackDispatch.ts`，`tests/ui/eventFeedback.test.ts`、`tests/ui/haptics.test.ts`。
- 样式：`motion.css`、`doodle.css`（只加了"弹窗进退场"一节和头注释一行）、`screens-motion.css`、`hud-motion.css`、`main.css`、`game.css`、`events.css`、`update.css`、`online.css`、`ai.css`、`ai-trace.css`、`ai-dock.css`（都只动动画相关声明）。
- 界面：`App.ts`、`audio.ts`、`feedback.ts`、`update.ts`、`screens/motion.ts`、`screens/settings.ts`、`online/nickname.ts`、`online/duels.ts`、`ai/assist.ts`、`ai/hud.ts`、`ai/report.ts`、`ai/launch.ts`。
- 对局界面：`hud/GameScreen.ts`、`Modals.ts`、`BoardOverlay.ts`、`AiMenu.ts`、`Tutorial.ts`、`BuildBar.ts`、`motion.ts`。
- 棋盘：`render/fx.ts`（`stamp`、`alarm` 两种文字）、`render/events.ts`。
- 其他：`meta/profile.ts`（`haptics` 设置项）、四种语言的 `ui.ts`（各 4 条）。

## 检查

- `npm run typecheck` 通过；`npm test` 57 个文件 601 个用例通过；`npm run build` 通过。
- 第一次跑全量测试有两处失败。一处是我的对照表里写了中文字符串，违反界面文案检查，已改成布尔标记加注释。另一处是 `font-subset` 测试缺 `scripts/dd-hand-charset.json`，是别的代理进行中的文件，重跑时已存在。
- 浏览器实测用无头 Chrome 加调试端口，开发服务器 `:5288`，1280×800 浅色。截图在 `specs/doodle-ui/reports/motion-feedback/`。
  - 弹窗：确认框和暂停菜单在 10 倍慢放下中途截帧，进场是 `m-fade` + `dd-pop-in`，退场是 `m-fade-out` + `dd-pop-out`，带 `inert`。真实速度下点遮罩关闭，100ms 时节点还在，220ms 时已移除。Esc 关闭、焦点落在确认按钮都正常。
  - 清波：真实打完第 1 波，棋盘上出现"第 1 波 ✓"。
  - Boss：快进到第 10 波后按真实时间开波，出现"BOSS 来了!"、血条、横幅。
  - 调用记录（包了一层 `audio.play` 和 `navigator.vibrate`）：

    | 操作 | 声音 | 震动 |
    |---|---|---|
    | 建造 | `place` | 12 |
    | 选中塔 | `select` | — |
    | 升级 | `upgrade` | [14,40,24] |
    | 买不起 | `error` | [18,36,18] |
    | 出售 | `sell` | 12 |
    | 清波 | `waveStart`、`waveEnd` | — |
    | Boss | `bossWarn`、`bossSpawn` | [70,40,110] |
    | 漏怪 | `leak` | [40,50,40] |
    | 结算 | `lose` | [30,60,30,60,90] |

## 没验证的地方

- 声音和震动只验证了函数被调用和参数，没有听到、感到。新音效 `bossSpawn` 和改过的 `waveEnd` 的听感需要人听。
- iOS（Safari 和 Capacitor 壳）没有 `navigator.vibrate`，震动在 iOS 上不会生效。
- 只在桌面 1280×800 浅色下实测，手机宽度和深色主题没有单独截图。
- 没有实际打开过的弹窗：反馈、更新日志、昵称、AI 对战详情、AI 询问、AI 模型设置、传奇分支、补给箱、读档进度、AI 建议卡、新手气泡。它们和确认框、暂停菜单走同一段代码，但各自的样式没逐个看图。
- 两个 AI 抽屉的进场改成 `dd-pop-in` 后没有实际看图。
- 塔栏选中图标的歪和放大改用独立的 `scale` / `rotate` 属性，旧 WebView 不支持时只是不歪，没在旧设备上验证。
- 对局脚本第一次跑到末段时页面被重载过一次（怀疑是其他代理改文件触发），末段拆成单独脚本重跑通过，重跑时确认没有重载。

## 需要决定的事

1. iOS 震动：要不要装 `@capacitor/haptics`。装了以后 `haptics.ts` 里加一个分支即可。
2. 买不起时选塔栏格子的声音从 `select` 改成了 `error`（格子仍会被选中）。如果觉得"能选中却报错"别扭，可以改回只提示不报错。
3. 清波盖章放在棋盘正中，会压在塔上 1.7 秒（不挡点击）。如果嫌挡视线可以挪到棋盘上沿或缩小。
4. 回放页和两个 AI 抽屉的退场动画没做，需要的话要改 `viewer.ts`、`dock.ts`、`trace-panel.ts` 的关闭流程。
5. 棋盘层要不要并进同一个分发点（需要调整渲染层和界面层的依赖方向）。
