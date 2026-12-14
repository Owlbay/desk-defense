# 修复 · 对局以外的页面（fix-screens）

针对 `qa-screens.md` 的 21 条。分支 `feat/doodle-ui`，没有提交、没有切分支。

## 结论

- **必须修 3 条：全部已修。**
- **应该修 10 条：全部已修。**
- **可不修 8 条：修了 2 条（第 4、6 条的排行榜页签部分），6 条没修**（原因见下）。
- 另外顺手修了两处报告里没有、复查时看到的问题（见「报告之外」）。
- 没有需要留给对局路的条目；没有碰 `game.css`、`hud-motion.css`、`src/ui/hud/**`、`src/render/**`、`src/core/**`，也没有碰 `responsive.css`。

检查结果：`npm run typecheck` 通过；`npm test` 57 个文件 602 个用例全过；`npx eslint src scripts tests --quiet` 无输出；改过的文件 `prettier --check` 通过。

## 怎么验证的

- 开发服务器 `npx vite --port 5311 --strictPort`，无头 Chrome + CDP，沿用验收员的驱动脚本（只把截图目录换成 `fix-screens/`）。结束后服务器和 Chrome 都已关掉。
- 每条先在改之前跑一遍量出数值（截图前缀 `before-`），改完再跑同一段（前缀 `after-`）。脚本在 `/private/tmp/claude-501/-Users-yovinchen-Projects-game/5ce82483-2a4b-44d6-a47b-aebe317a8f67/scratchpad/fix/v.mjs`。
- 尺寸同验收：桌面 1280×800、手机 390×844 @2x。联机页面同样是在页面里替换 `fetch` 喂假数据（数据和验收员用的是同一份）。
- 截图共 219 张，在 `specs/doodle-ui/reports/fix-screens/`（已被 gitignore）。

---

## 必须修

### M1 · 本地桥接的命令框在手机上被压扁 —— 已修

- 属实。改前实测 `.ai-code pre` 高 20px（内容需要 34px）。
- 改动：`src/styles/ai.css` 手机断点里加 `.ai-code pre { flex: none; }`（按报告的建议）。
- 改后：手机上高 38px、`scrollHeight` 34 = `clientHeight` 34，简中 / 英文一致；桌面不变（44px）。
- 截图：`after-m1-bridge-code--zh-CN-dark-m.png`、`after-m1-bridge-code--en-light-m.png`

### M2 · AI 对战榜手机上英文、日文文字重叠 —— 已修（改法和建议不同）

- 属实。改前英文 4 行「Survived N waves」与模型标签重叠 3×16px、与得分重叠 13×5px；日文与得分重叠 11×5px。
- 没有按建议只让 `.lb-wave` 换行：中间一列只有 76px，换行后还是挤。改成把手机上的榜单行排成两层（`src/styles/online.css` 文件末尾的手机断点）：
  - 上层：名次 | 昵称（徽标、对阵、时间）| 得分 | 回放
  - 下层：难度 + 结果，占昵称和得分两列的宽度
  - 表头同样两层（「昵称」/「难度 · 波数」）。按位置（`nth-child`）摆放，因为表头没有 `.rank` / `.name` 这些类名。
- 改后：四种语言手机上，行内任意两段文字的重叠检测为 0；「Normal · Survived 37 waves」「ふつう · 37 ウェーブ耐えた」在一行里放得下。
- 截图：`after-m2-lb-duel--en-light-m.png`、`after-m2-lb-duel--ja-dark-m.png`、`after-m2-lb-duel--zh-CN-dark-m.png`
- 代价：对战榜每行从 92px 变成 116px。
- 仍然存在、没有处理的：对战榜手机上昵称和攻 / 守模型名是省略号截断（「ATK Built-in strategy (…」），这是原有设计（`.lb-duel-nick`、`.lb-duel-side` 本来就写的省略号），改前截得更狠（「ATK Bui…」），现在可用宽度从约 110px 变成 165px。

### M3 · 「我的记录」手机上文字被截断、右边空 102px —— 已修

- 属实，原因也和报告说的一样：手机断点写在基础规则前面，被盖掉了。同一个断点块里 `.olb-row .detail` 的 `align-items`、`gap` 也因为同样的原因没生效。
- 改动：`src/styles/online.css` 把整个手机断点块挪到文件末尾（和原来文件末尾那个小断点块合并），并加了注释说明为什么必须放最后。另外让说明文字放不下时换行而不是截断。
- 改后实测（英文手机）：`grid-template-columns` 为 `240px 60px`，得分右侧空 10px（就是内边距），三行说明都不再被截（`scrollWidth` = `clientWidth`）。日文、简中、繁中同样。桌面不变。
- 截图：`after-m3-lb-history--en-light-m.png`、`after-m3-lb-history--zh-CN-dark-m.png`、`after-m3-lb-history--ja-dark-m.png`

---

## 应该修

### S1 · 更新日志弹窗打开即滚到底（main 上就有）—— 已修

- 属实。改前 `scrollTop` 桌面 2653、手机 5010。
- 改动：`src/ui/update.ts` `closeBtn.focus({ preventScroll: true })`。
- 改后：`scrollTop` 0，标题 `h2` 在 83px（桌面）/ 89px（手机），焦点仍在「关闭」上，Esc 能关。
- 截图：`after-s1-changelog--zh-CN-light-d.png`、`after-s1-changelog--en-dark-m.png`

### S2 · 英文撇号、弯引号是全角宽度 —— 已修

- 属实（「Artist’ s Workbench」）。
- 改动：`src/i18n/locales/en/` 下 12 个文件共 60 行，把值里的 `‘ ’ “ ”` 换成直的 `'` `"`。只动值、不动 key，逐行替换，没有重排。值里出现撇号时按 prettier 的规则改用双引号包（`"Artist's Workbench"`），所以 `prettier --check` 仍然通过。`core.ts:217` 的一行注释里的弯撇号没动（不是文案）。
- 改后：英文主菜单、战役、无尽、每日四页的 `innerText` 里弯引号数量为 0；手写体回退数为 0。
- 字体子集：这次同时改了 404 页的文案（见 S9），所以跑了 `npm run font:subset`，`public/fonts/dd-hand.woff2` 和 `scripts/dd-hand-charset.json` 已更新（2465 个字符，缺 0 个），子集覆盖测试通过。
- 截图：`after-s2-campaign--en-light-m.png`、`after-s2-menu--en-light-m.png`、`after-s2-endless--en-light-m.png`、`after-s2-daily--en-light-m.png`
- 没有处理的：`…` 和 `—` 在手写体里同样是全角宽度（报告里提了一句）。任务只要求改撇号和引号；这两个在英文里换成 `...` / `-` 会改变文案的样子，没有动。

### S3 · 介绍页简中下主题按钮的提示是翻译 key（main 上就有）—— 已修

- 属实。改前 `title` 为 `guide.about.theme.label: guide.about.theme.light`。
- 改动：`src/about/i18n.ts` 新增 `SOURCE_EXTRA`（四个 key 的简中原文），`src/about/main.ts` 的 `tr()` 在字典和页面原文都取不到时用它兜底。`tests/guide/guide-i18n.test.ts` 加了一条用例：兜底文字必须和 zh-CN 字典一致，而且 `main.ts` 里用到、`about.html` 里取不到原文的 key 都要有兜底。
- 改后：简中 `title` 和读屏文字为「外观: 浅色」，点一下变「外观: 深色」；其他三种语言不变（「Appearance: Dark」「外観: ライト」「外觀: 淺色」）。

### S4 · 「已更新到 vX」便利贴盖住主菜单按钮 —— 已修

- 属实。改前桌面盖住 6 个按钮、右边伸出纸外 90px；手机盖住最后一排 3 个按钮和「反馈」。
- 改动：
  - `src/ui/update.ts`：更新内容默认收起（原来桌面默认展开）。「有新版本」那张卡片用的是同一个函数，也跟着默认收起。
  - `src/styles/update.css`：主菜单的「纸放在木桌上」断点下，便利贴贴在纸的右下角里面（`#app:has(> .menu-screen) > .update-card`）；手机上「已更新」这张把标题、「更新内容」和按钮排成一排，高度从 156px 压到 80px。
- 改后实测：
  - 桌面（1280×800）：便利贴 x 802–1166、y 609–765，纸是 x 100–1180、y 24–776，完全在纸内；不盖任何按钮。
  - 手机：便利贴 y 757–837，最后一排按钮在它上面，不盖任何按钮；只盖住页脚那行「进度自动保存在本机 · 反馈」。
  - 点开「更新内容」后仍然会盖住按钮（桌面 464px 高，手机 363px 高），这是用户自己点开的，点「知道了」就关。
- 截图：`after-s4-whatsnew--zh-CN-light-d.png`、`after-s4-whatsnew--zh-CN-dark-m.png`、`after-s4-whatsnew--ja-dark-d.png`、`after-s4-whatsnew--en-light-m.png`，展开后是 `after-s4-whatsnew-open--*.png`
- 没验证的：「有新版本」那张两个按钮的卡片（开发环境出不来）。它在手机上没有改成一排（两个按钮放不下），只是跟着默认收起。

### S5 · 日文「每日挑战」页标题被截断 —— 已修

- 属实。改前需要 180px，只有 163px。
- 改动：`src/i18n/locales/ja/ui.ts` 一行，`ui.daily.title` 从「デイリーチャレンジ」改成「デイリー」（和主菜单按钮一致；这个 key 只用在这一页的页头）。
- 改后：四种语言手机上 10 个页面的标题都没有被截（`scrollWidth` = `clientWidth`）。
- 截图：`after-s5-daily--ja-dark-m.png`

### S6 · 手机排行榜「AI 辅助 + 模型名」徽章折成四行 —— 已修

- 属实。改前徽章 78×56（一词一行），长模型名那个 78×80，所在的行高 161px。
- 改动：和 M2 是同一处（`online.css` 手机上行改成两层，昵称列从约 110px 变成约 165px）；另外去掉了手机断点里的 `.lb-ai-model { flex-basis: 100% }`，徽章按自然宽度折行。
- 改后：`claude-fable-5-2 · high` 的徽章 151×32（两行：「AI 辅助」/ 模型名），那一行高 123px（其中两行是那个 32 字符的假昵称）；38 字符的假模型名是 165×44（三行）。无尽、每日、战役三个页签和每日挑战页的今日排行一致。
- 截图：`after-s6-lb-endless--zh-CN-dark-m.png`、`after-s6-lb-endless--en-light-m.png`、`after-s6-daily-online-end--zh-CN-dark-m.png`

### S7 · 手机上点击区域小于 40px —— 已修（8 处）

| 元素 | 改前 | 改后 | 文件 |
|---|---|---|---|
| `.fold-toggle` 折叠标题 | 高 32 | 高 40（负外边距吃回去，卡片行距不变） | `src/styles/theme.css` |
| `.menu-feedback` 主菜单「反馈」 | 40×32 | 40×40（伪元素上下各扩 4px，页脚行高不变） | `src/styles/feedback.css` |
| `.guide-toc-link` 玩法页目录 | 高 36 | 高 40 | `src/styles/guide.css` |
| `.olb-replay` 回放按钮 | 38×36 | 40×40（只在手机断点） | `src/styles/online.css` |
| `.ai-pick-btn` 模型列表行 | 高 37 | 高 41 | `src/styles/ai.css` |
| `.ai-pick-del` 删除渠道 | 66×23 | 70×40 | `src/styles/ai.css` |
| `.feedback-url a` GitHub 链接 | 高 16 | 高 43 | `src/styles/feedback.css` |
| 介绍页 `a.brand` | 32×32 | 40×40 | `src/about/about.css` |

- 改后在简中 / 英文 / 日文手机上，主菜单、设置、图鉴玩法、AI 助手、添加渠道、反馈失败六个状态跑验收的体检脚本，「点击区域小于 40px」一项全部为空。
- 截图：`after-s7-settings--zh-CN-dark-m.png`、`after-s7-menu--zh-CN-dark-m.png`、`after-s7-guide-play--zh-CN-dark-m.png`、`after-s7-aiAssistant--zh-CN-dark-m.png`、`after-s7-addchannel-del--zh-CN-dark-m.png`、`after-ct-feedback-failed--en-light-m.png`

### S8 · 日文、英文的分段按钮在词中间折行 —— 已修

- 属实。
- 改动：
  - `src/styles/main.css`：`.seg` 加 `text-wrap: balance`（两行尽量一样长）；日文（`:lang(ja)`）加 `line-break: strict`（促音、长音符不放行首）、`word-break: auto-phrase`（按文节断，Chromium 支持，其他浏览器忽略这一条）、`overflow-wrap: anywhere` 兜底。
  - 设置页「配乐风格」「开波方式」两组在日文手机上改成两列：`src/ui/screens/settings.ts` 给这两组加类名 `long-labels`，`main.css` 里 `:lang(ja) .seg-grid.three.long-labels` 在 560px 以下两列。三列时一个按钮只放得下五个假名，怎么断都不行。
- 改后（日文手机）：
  - 「自動ローテーション」「えんぴつチップ」「難易度に応じて」一行放下
  - 「マリンバ＆ / ピチカート」「デスクライト・ / クラシック」
  - 「プログラマーの / デスク」「ローカルブリッジを / 使う」
  - 英文：「Marimba / & Pizz」（61|45，原来 76|30）、「Let the AI / pick」（53|47，原来 74|26），都是在空格处断。
  - 简中、繁中没有任何分段按钮折行，和改前一样。
- 截图：`after-s8-settings--ja-dark-m--s1.png`、`after-s8-endless--ja-dark-m.png`、`after-s8-aiAssistant--ja-dark-m.png`、`after-s8-settings--en-light-m--s1.png`
- 说明：「ローカルブリッジを / 使う」第二行仍然只有两个字，但这是日文正常的文节断行，没有再处理。在不支持 `auto-phrase` 的浏览器（Safari、Firefox）上断点由 `balance` + `strict` 决定，会不一样，**没有在那些浏览器上看过**。

### S9 · 404 页没有跟上改版、只有简中 —— 已修

- 属实。
- 改动：重写 `public/404.html`：方格纸背景；标题和按钮用 `/fonts/dd-hand.woff2`（常规字重），标题带荧光笔划线；「回到书桌防线」是黄色主操作按钮（墨色字 `#26262f`，硬边阴影，无模糊），174×54；四种语言，按「游戏里选过的语言 > 浏览器语言」挑一种显示，同时设 `<html lang>` 和标题；跟随游戏里选的浅色 / 深色。没有脚本时显示简中 + 英文两段。
- 页面里多了一段内联脚本，所以 `public/_headers` 的 CSP `script-src` 里加了它的哈希（`tests/csp.test.ts` 会校验，已通过）。**以后改这段脚本要同步改哈希。**
- 改后实测：浏览器语言 zh-CN / en-US / ja-JP / zh-TW 分别显示「页面不存在」「Page not found」「ページが見つかりません」「頁面不存在」，`lang` 和标题跟着变；字体 `DD Hand` 已加载、字重 400；体检脚本六个组合全部为空（没有小点击区域、没有英文界面里的中文）。
- 截图：`after-s9-404--zh-CN-light-d.png`、`after-s9-404--zh-CN-dark-m.png`、`after-s9-404--en-dark-d.png`、`after-s9-404--en-light-m.png`、`after-s9-404--ja-dark-m.png`、`after-s9-404--zh-TW-light-d.png`
- 没验证的：线上（Cloudflare Pages）带 CSP 响应头时这段脚本是否放行。本机开发服务器不发 CSP 头，只能靠测试保证哈希和脚本一致。「游戏里选过的语言」这条分支（读 `desk-defense.lang`）也没有单独测，只测了浏览器语言。

### S10 · 介绍页顶栏是毛玻璃 —— 已修

- 属实（`backdrop-filter: blur(8px)`，底色 78% 透明度）。
- 改动：`src/about/about.css` 顶栏改成不透明纸面色 + 同一张方格纸 + 铅笔虚线，去掉 `backdrop-filter`。
- 改后：`background-color` 浅色 `rgb(253, 252, 247)`、深色 `rgb(29, 34, 51)`，`backdrop-filter: none`。
- 截图：`after-s10-about--zh-CN-light-d--s1.png`、`after-s10-about--zh-CN-dark-m--s1.png`、`after-s10-about--en-dark-d--s1.png`

---

## 可不修

| # | 条目 | 结果 |
|---|---|---|
| 1 | 键盘焦点环和「选中」长得一样 | **没修。** 要改 `--focus` 这个全局变量，对局里也会跟着变，而且是设计取舍，不属于「改动小且无风险」。 |
| 2 | 魔境等级是紫色填充 | **没修。** `screens.css` 的注释写明是有意自成一套。 |
| 3 | 设置页每行小标题是系统黑体 | **没修。** 当表单标签留着说得通；改了会影响设置页所有行的高度。 |
| 4 | 三处对比度略低于 4.5:1 | **已修。** 噩梦卡片说明（`src/styles/screens.css`）、榜单前三名的时间戳（`src/styles/online.css`）、反馈失败的红字（`src/styles/feedback.css`，改用 `--bad-text-strong`）。改后在简中浅色 / 深色桌面、英文浅色手机上，无尽页、排行榜、反馈失败弹窗的对比度检查全部为空。截图 `after-ct-endless--zh-CN-light-d.png`、`after-ct-lb--zh-CN-light-d.png`、`after-ct-feedback-failed--zh-CN-light-d.png`。 |
| 5 | 悬浮的「开始」按钮压在内容上 | **没修。** 要加底衬或改布局，四个页面都受影响。 |
| 6 | 按钮排成 3+1 / 2+1 | **修了一部分。** 排行榜四个页签：桌面一排四个（226×44），手机两排两个（179×44），在 `src/styles/online.css`。截图 `after-ct-lb--zh-CN-light-d.png`、`after-s6-lb-endless--zh-CN-dark-m.png`。地图 2+1、难度 2+2+1 没动。 |
| 7 | 昵称里字库之外的字回退 | **没修。** 昵称是任意输入，属于预期。 |
| 8 | 回放加载失败时舞台是中灰色 | **没修。** 没有去定位灰色的来源。 |

---

## 报告之外

复查时看到、顺手修的两处，都在 `src/styles/online.css`：

1. **英文桌面排行榜的难度标记被截成「Night…」「Abyss…」。** 第三列固定 128px，放不下「Nightmare」+「Wave 60」。改成 168px。改前截图 `before-s6-lb-endless--en-light-d.png`，改后 `after-s6-lb-endless--en-light-d.png`，英文桌面三个页签的截断检测为空。
2. **英文桌面 AI 对战榜的难度标记被截成「N…」「E…」。** `.lb-duel-detail` 本来写的是上下两行（`display: grid`），被前面优先级更高的 `.olb-row .detail`（横排）盖掉了，难度标记被挤扁。把选择器改成 `.olb-row .lb-duel-detail`。改后截图 `after-m2-lb-duel--en-light-d.png`，截断检测为空。

副作用：桌面上昵称列窄了 40px。假数据里那个 38 字符的模型名让攻 / 守两个标记从并排变成上下两行（行高 70 → 94px）；正常长度的模型名不受影响。

---

## 没验证的

- **只在这台 Mac 的无头 Chrome 上看过。** Safari、Firefox、真机都没有。S8 的日文断行依赖 `word-break: auto-phrase`（只有 Chromium 支持）和 `text-wrap: balance`，S4 的桌面定位依赖 `:has()`，在不支持的浏览器上会退回改前的行为，不会坏。
- **联机页面仍然是假数据**（M2、S6、对比度第二项、两处「报告之外」）。
- 「有新版本」的手动升级卡片（开发环境出不来）。
- 404 页在线上 CSP 下的表现，以及它读游戏语言设置的分支。
- 只测了 1280×800 和 390×844；平板、横屏手机、375 宽没有测。
- 对局路同时在改 `game.css`、`responsive.css`、`src/ui/hud/**`、`src/render/**`。我跑检查时这些改动在工作区里，三项检查都过了；之后他们再改的部分不在这次检查范围内。如果之后有人改了文案，需要重新跑 `npm run font:subset`。
