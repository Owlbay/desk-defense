# 文字打磨：英文标点宽度、AI 面板漏中文、文档 10 同步

- 分支：`fix/doodle-polish`（未提交）
- 验证环境：`npx vite --port 5322 --strictPort`（已停）+ 无头 Chrome / CDP（已关），没有调用任何真实模型，AI 用的是内置的离线演示策略。
- 截图：`specs/doodle-ui/reports/polish-text/`（已被 gitignore）
- 检查结果：`npm run typecheck` 通过；`npm test` 58 个文件 616 条全过；`npx eslint src scripts tests --quiet` 无输出。

## 结论

| 事项 | 结果 |
|---|---|
| 1. 英文下 `…` `—` 等标点全角 | 已修，走字体层：只在 `<html lang="en">` 下把 9 个码位交给系统西文字体。中文 / 繁中 / 日文实测宽度逐字符不变 |
| 2. AI 面板里的「无可行动作…」 | 已修：引擎写进记录的句子一个字没动，界面显示时认出种类再翻译。顺带修了同一面板里的效果摘要（「金币 80→50 · 塔 3→4」）和桥接器连接失败原因 |
| 3. 文档 10 过时示例 | 已改：`fan(bad)` 换成现有事件的真实输出；另补了一句说明第 2 条的机制 |

## 1. 英文标点宽度

### 实测（修前）

在手写体 `var(--font-hand)`、100px 字号下量单个字符的宽度（单位 px，100 = 一个汉字宽）。对照列是正文字体 `var(--font-body)`。

| 字符 | 码位 | 手写体 | 正文字体 | 判断 |
|---|---|---:|---:|---|
| `·` | U+00B7 | 100 | 21 | 全宽，要修 |
| `×` | U+00D7 | 100 | 60 | 全宽，要修 |
| `÷` | U+00F7 | 100 | 60 | 全宽，要修 |
| `—` | U+2014 | 100 | 83 | 全宽，要修 |
| `‘` `’` | U+2018 / 2019 | 100 | 21 | 全宽，要修 |
| `“` `”` | U+201C / 201D | 100 | 36 | 全宽，要修 |
| `…` | U+2026 | 100 | 59 | 全宽，且悬在行中间，要修 |
| `–` `•` `−` `°` `‹` `›` `≈` `≤` `≥` | | 50 | 40–60 | 本来就是半宽，不动 |
| `→` `←` `★` `①` `✓` `■` `▶` `∞` | | 100 | 80–102 | 西文字体里也是宽字形，不动 |
| `～` `〜` | U+FF5E / 301C | 100 | 100 | 英文文案和代码里没用到，不动 |

量的范围是英文字典加上代码 / 页面里所有非 ASCII、非汉字的字符（用 `scripts/font-chars.mjs` 的 `collectChars` 取），所以上表就是英文界面可能出现的全部同类字符。

### 为什么走字体层，不改文案

`·`（英文字典文件里 122 处）、`×`（92 处）用得很多，而且大量出现在代码拼出来的字符串里（`×3`、`a · b`），这些代码在 `src/ui/hud/**` 等别人负责的目录里，只改英文字典改不全。字体层一处规则全部覆盖，以后新写的文案也不用再留意。

### 做法

```
英文界面  <html lang="en">
  --font-hand: 'DD Hand Punct', var(--font-hand-base)
                │                └ 原来的字体栈：'DD Hand', 'Hannotate SC', …
                └ 只认 9 个码位（unicode-range），用系统里的西文字体（local()）

其他语言
  --font-hand: var(--font-hand-base)        ← 和以前完全一样
```

- `src/styles/fonts.css`：新增 `'DD Hand Punct'` 两条 `@font-face`（同名、同范围）和 `:root:lang(en)` 规则。
  - 范围：`U+B7, U+D7, U+F7, U+2014, U+2018-2019, U+201C-201D, U+2026`。
  - 后一条优先，用带手写感的字体（Chalkboard SE、Comic Sans MS、Segoe Print）；它缺的字落到前一条（Helvetica Neue、Arial、Roboto、Noto Sans、DejaVu Sans）。实测 Chalkboard SE 没有 `×`，确实落到了 Helvetica Neue。
  - 只用 `local()`，不下载文件；系统里一个都没有时规则不生效，退回 `'DD Hand'`，即和修之前一样。
  - 范围里不含空格，行高不受影响（见下）。
- `src/styles/doodle.css`：只动了 `--font-hand` 那一行，拆成 `--font-hand-base`（字体栈本身）和 `--font-hand: var(--font-hand-base)`。
- `src/about/about.css`：介绍页有自己的一份 `--font-hand`，同样拆成两行。**这个文件不在给我的清单里**（也不在禁止清单里），不改的话介绍页的英文不会生效，所以动了这一行，请知悉。
- `public/404.html` 没动：它不引用 `fonts.css`，而且这几个标点只出现在浏览器标签页标题里。
- 没有改任何英文文案，`scripts/subset-font.mjs`、`scripts/font-chars.*` 也没改。

### 实测（修后）

单字符宽度（100px 字号）：

| 字符 | 英文 修前 → 修后 | 日文 | 简中 | 繁中 |
|---|---|---|---|---|
| `·` | 100 → 33 | 100 不变 | 100 不变 | 100 不变 |
| `×` | 100 → 60 | 100 不变 | 100 不变 | 100 不变 |
| `÷` | 100 → 54 | 100 不变 | 100 不变 | 100 不变 |
| `—` | 100 → 64 | 100 不变 | 100 不变 | 100 不变 |
| `‘` / `’` | 100 → 27 / 26 | 100 不变 | 100 不变 | 100 不变 |
| `“` / `”` | 100 → 44 / 46 | 100 不变 | 100 不变 | 100 不变 |
| `…` | 100 → 75 | 100 不变 | 100 不变 | 100 不变 |

修前修后两次全量测量逐项比对，四种语言里只有上面英文这 9 项变了，其余字符（含正文字体一列、字母 `x` 的宽度）全部相同。

整句（24px 字号，真实文案）：

| 文案 | 英文 修前 → 修后 | 行高 |
|---|---|---|
| `Loading…` | 111.2 → 105.2 | 24 → 24 |
| `The desk changed — paths updated` | 400.5 → 391.7 | 24 → 24 |
| `Wave 2 · Lives ×3 · 6÷2` | 314.6 → 262.0 | 24 → 24 |
| `“OK” ‘a’ don’t → ★ ① − –` | 365.0 → 285.7 | 24 → 24 |

日文、简中、繁中的对应句子修前修后宽度、行高完全一样（如简中「加载中…」96 → 96）。

英文修后实际用到的字体（CDP `CSS.getPlatformFontsForNode`，样本 `Loading… a — b · ×3`）：Xiaolai SC 15 个字形、Chalkboard SE 3 个、Helvetica Neue 1 个。

截图：`punct-<语言>-before.png` / `punct-<语言>-after.png`（四种语言各一对）。其中「修前」是在同一页面上临时把 `--font-hand` 设回 `var(--font-hand-base)` 截的，等价于改之前的字体栈，不是切回旧代码截的。

## 2. AI 面板里的「无可行动作…」

### 这句话的去向

```
gateDecision()  返回一句中文（src/agent/gating.ts）
      │
      ▼
engine.skipLocal(why)
      ├─ DecisionRecord.skipped            → 对局报告里的决策列表（界面只用它计数）
      ├─ 追踪事件 decision_start.skipped   ┐
      └─ 追踪事件 decision_end.skipped     ┴→ 思路面板显示；导出的记录文件里也有
      
不进入：发给模型的提示词 / 观测（ctx.skip 只攒事件、不带原因）、指令日志、回放
```

所以它不影响模型，也不影响回放，但会被存下来（追踪记录、导出文件），而且 `tests/agent/context.test.ts` 按中文原文断言。

### 做法

引擎写进记录的句子**一个字没改**，它本身就当作稳定标识；界面显示时再认出是哪一种、按当前语言显示。这样 AI 的决策、回放、已有的记录和测试都不受影响，旧记录也能被翻译。

- `src/agent/gating.ts`：新增 `parseSkipReason(text)`，把 6 种写法认成 `{ code, params }`（`budgetQuiet` / `nothingToBuy` / `cantAfford` / `noNewGold` / `saverHold` / `attackerIdle`）；认不出返回 `null`。生成和识别放在同一个文件里，注释写明措辞不能改。进攻方那句 `'attacker: not a build point'` 提成常量 `SKIP_ATTACKER_IDLE`（值不变）。
- `src/ui/ai/trace-text.ts`（新文件）：`skipText(raw)`，认得出就用 `agent.skip.<code>`，认不出原样显示。`trace-panel.ts` 两处显示（徽标的悬停提示、卡片里的一行说明）改为经过它。
- 四种语言新增 `agent.skip.*` 6 条。简体中文的文案和原句逐字相同，所以简中界面显示不变（测试里有断言）。

### 实测（离线演示策略跑到出现跳过）

| 界面语言 | 面板里实际显示 |
|---|---|
| 英文 | `Skipped (no valid action): Nothing affordable (gold 2 < cheapest action 12) — model not called` |
| 日文 | `スキップ（可能な行動なし）：可能な行動なし（ゴールド 9 < 最安の行動 12）——モデルは呼び出していません` |
| 繁中 | `跳過（無可行動作）：無可行動作（金幣 8 < 最便宜動作 20）——沒有呼叫模型` |
| 简中 | `跳过（无可行动作）：无可行动作（金币 15 < 最便宜动作 20）——没有调用模型`（和改之前一样） |

英文界面下把整个 AI 面板（展开的思路卡片在内）的文字取出来查了一遍，没有任何中文或假名。截图：`ai-skip-<语言>.png`。

### 顺带排查：`src/agent/**`、`src/ui/ai/**` 里的硬编码中文

用 TypeScript 解析取出所有含中日文的字符串字面量（不含注释），共 212 处，逐类看了去向。

**已修（会显示给玩家、不发给模型）：**

| 位置 | 内容 | 修法 |
|---|---|---|
| `engine.ts` `effectSummary` | 工具结果下面的效果摘要「金币 80→50 · 塔 3→4 · 等级 +1 · 生命 · 阶段 · 波次」 | 只写进追踪记录。原句不动，新增 `parseEffect`；界面用 `effectText` 显示，新增 `agent.trace.fx.*` 7 条。英文实测 `Gold 150→130 · Towers 0→1`，日文 `ゴールド 150→130 · タワー 0→1` |
| `engine.ts` | 「已排队，第 N 帧落地」（同一个 effect 字段） | 同上，`agent.trace.fx.queued`。这一条没有实际触发到，只有单元测试覆盖 |
| `bridge.ts` | 连接桥接器失败的三种原因（超时 / 连不上 / 配对码不对） | 原句提成常量 `BRIDGE_ERRORS`（值不变，命令行和测试照旧），新增 `bridgeErrorCode`；设置页用 `bridgeErrorText` 显示，新增 `agent.setup.bridge.err.*` 3 条。英文、日文实测「连不上」这一种显示正确；「超时」「配对码不对」没有实际触发 |

新增测试 `tests/agent/trace-text.test.ts`（4 条）：每种写法都认得回来、简中显示与原句逐字相同、其他语言不含中文原文、`effectSummary` 的输出能完整拆回。

**没动，列出来：**

| 位置 | 内容 | 为什么不动 |
|---|---|---|
| `routes.ts`（超出棋盘 / 已经有塔了 / 会堵死道路…）、`planner.ts`（金币不足…）、`engine.ts`（进攻方还在为下一波出题…） | 工具执行结果 | 发给模型，改了会改变模型看到的内容。思路面板里按原样显示「模型收到了什么」，英文界面下这几句仍是中文 |
| `board.ts`、`battle.ts`、`advice.ts`（激活 / 缺搭档 / 无用墙 / 安全 / 吃紧 / 危险…）、`observation.ts` 地图图例、`instructions.ts`、`attack.ts`、`prompts.ts` | 观测、战报、提示词 | 发给模型；`tools.ts`、`planner.ts` 里还有代码按「危险」「金币不足」等字样做判断 |
| `redact.ts`（`[太深，已省略]`、`[循环引用]`、`[已截断：共 N 字符…]`）、`trace.ts`（`[无法序列化]`、`[导出时因大小上限截断]`、导出文件开头的说明） | 思路面板「原始请求」里的占位标记、导出文件 | 嵌在 JSON 正文和导出文件里，要翻译就得让记录内容随语言变；只在展开原始数据时才看得到 |
| `providers/pi.ts`（`(无)`、`(见「系统提示词」)`） | 「原始请求」里的两个占位值 | 同上 |
| `duel.ts`（`[攻]` / `[守]` 错误前缀） | 对战报告的错误列表 | 会上传到对战记录（`tests/online/duels.test.ts` 按它断言）；界面只显示错误条数，不显示内容 |
| `config.ts`（思考等级、上下文模式、各服务预设的名称和说明）、`index.ts` `BYO_KEY_WARNING`、`relay.ts`「其他」、`types.ts` `usageLine` | 设置页文案的中文原文 | 界面已经用 `tOr(key, 原文)` 取翻译，四种语言都有，不会漏；`usageLine` 只有命令行脚本在用 |
| `doctrine.ts`、`instructions.ts`、`relay.ts`、`composer.ts`、`trace-panel.ts` 里的正则 | 识别玩家输入 / 服务商报错里的关键词 | 不显示 |
| `runner.ts`、`providers/claude.ts` 的报错 | 命令行 / 无头运行时抛出 | 网页里走不到 |
| 思路面板里 `agent.trace.botTook` / `noResult` 后面的兜底原因 | 引擎写的英文句子（`timeout`、`auto start_wave`…） | 是英文不是中文，不在这次范围；日文、中文界面下会看到英文原因。`hud.ts` 的 `fallbackText` 已经有一套翻译，思路面板没接上，可以另开一条处理 |

另外有一处观感问题没动：跳过说明的前缀本身叫「跳过（无可行动作）」，后面再接原因，于是出现「跳过（无可行动作）：无可行动作（…）」的重复；原因是「预算紧张」时前缀还不准确。这是原有文案的设计，改它要动四种语言的 `agent.trace.skipped` / `skippedSum`，没有擅自改。

## 3. 文档 `docs/10-Agent参战.md`

- §5 示例输出（第 177 行）：`"events":["fan(bad) warn in 4.0s area x3 y5 3×3"]` → `"events":["coffee_spill(bad) warn in 2.5s area x3 y10 3×3"]`。
  - `fan` 已不在 `RANDOM_EVENT_IDS` 里（现有 10 种：`lamp_outage` `coffee_spill` `reinforce` `shield_supply` `coins` `nap` `supply_crate` `goldbag` `bounty` `frenzy`）。
  - 新值是实际跑出来的：建两座塔、开波、强制触发 `coffee_spill`，`renderObservation` 输出 `coffee_spill(bad) warn in 2.5s area x3 y10 3×3`。区域是以被泼的塔为中心的 3×3，示例里铅笔在 4,11，所以是 x3 y10；数字不带多余的 `.0`（旧示例的 `4.0s` 现在的代码不会这样输出）。
  - 同一段示例的其他字段（塔、敌人分组、`next`、`spawners`、`build`）和实际输出格式对过，没有出入，没改。
- §17 门控一段：在「跳过的决策点在追踪里记为…」后面补了一句，说明跳过原因和效果摘要是固定写法、不发给模型、界面按语言显示。
- 全文搜过其余已删除事件的名字和 id，只有上面一处；第 10 行的版本说明里提到已删内容是当时的记录，保留。
- 顺手改了两处过时的代码注释（不影响行为）：`gating.ts` 文件头和 `compact.ts` 里提到已删除的「金色精英 / 急救小队 / 加练」。

## 改动文件

| 文件 | 改了什么 |
|---|---|
| `src/styles/fonts.css` | 新增 `'DD Hand Punct'` 和 `:root:lang(en)` 规则 |
| `src/styles/doodle.css` | `--font-hand` 一行拆成 `--font-hand-base` + `--font-hand` |
| `src/about/about.css` | 同上（清单外，见第 1 节） |
| `src/agent/gating.ts` | `parseSkipReason`、`SKIP_ATTACKER_IDLE`、注释 |
| `src/agent/engine.ts` | `parseEffect`、排队提示提成函数、用 `SKIP_ATTACKER_IDLE` |
| `src/agent/bridge.ts` | `BRIDGE_ERRORS`、`bridgeErrorCode` |
| `src/agent/index.ts` | 导出上面几个 |
| `src/agent/compact.ts` | 一行注释 |
| `src/ui/ai/trace-text.ts` | 新文件：`skipText` / `effectText` / `bridgeErrorText` |
| `src/ui/ai/trace-panel.ts` | 4 处显示改为经过上面的函数 |
| `src/ui/ai/model-form.ts` | 桥接器失败原因 1 处 |
| `src/i18n/locales/*/agent.ts` | 每种语言新增 16 条（`agent.skip.*` 6、`agent.trace.fx.*` 7、`agent.setup.bridge.err.*` 3） |
| `tests/agent/trace-text.test.ts` | 新文件，4 条 |
| `docs/10-Agent参战.md` | 两处 |
| `public/fonts/dd-hand.woff2`、`scripts/dd-hand-charset.json` | `npm run font:subset` 重新生成（2474 个字符，452.5 KB，四种语言缺字 0） |

## 没验证的

- 标点规则只在 macOS 的无头 Chrome 上实测过。Windows（应落到 Comic Sans MS 或 Segoe Print）、Android（应落到 Roboto）、iOS / Safari 内核没有实测；这些平台上如果 `local()` 一个都找不到，表现和修之前一样，不会更差。
- 手机应用（Capacitor）和桌面应用（Tauri）里没看。
- 「已排队，第 N 帧落地」、桥接器「超时」「配对码不对」三句的翻译没有在界面上实际触发，只有代码路径和单元测试。
- 没有接真实模型跑；跳过原因里只实际看到了「买不起」这一种，其余 5 种靠单元测试。

## 有风险、没动的

- 正文字体 `--font-body` 在 Windows 上会先用到「Microsoft YaHei」，英文正文里的 `…` `—` 可能同样偏宽。没有 Windows 环境确认，没改。
- 换上的西文标点和手写体笔画风格不完全一致（尤其是只有 Helvetica / Arial 的系统上的 `×`）。截图里 macOS 上看着协调，其他系统请留意。
- 上面「没动，列出来」表里的各项。
