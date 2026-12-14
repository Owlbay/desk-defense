# 阶段 4 · 界面逐页替换：共用说明

所有回复和报告用简体中文。先读 `specs/doodle-ui/spec.md`（唯一真源），再读 `src/styles/doodle.css` 的文件头注释（变量、手抖边框用法、`dd-` 基础件清单），看两张目标图：`docs/design/doodle-v2.jpg`（整体观感）和 `specs/doodle-ui/reports/p1/components-light.png`（基础件实际渲染）。组件总览页：`http://localhost:5288/docs/design/components.html`（`?theme=dark` 看深色）。

## 现状

- 颜色变量（`src/styles/tokens.css`）已经整体换成涂鸦风取值，浅色 = 白色方格纸 + 墨线，深色 = 深蓝方格纸 + 粉笔线。页面背景已是方格纸。`h1–h3` 和 `button` 已默认用手写体。
- 原来的 `main.css` 已按页面拆成：`main.css`（基础、按钮、页面框架）→ `screens.css`（主菜单、各模式页）→ `game.css`（对局）→ `events.css`（事件 / 进化）→ `theme.css`（亮色块名单等），加载顺序即此顺序。
- 旧变量 `--radius` / `--radius-s` / `--bw` / `--font` 现在指向新变量，仍可用，但新写的规则用 `--r-*`、`--line*`、`--font-hand` / `--font-body`、`--fs-*`、`--sp-*`。
- 素材（`art/*.svg`）正由另一个代理换成涂鸦版，期间页面上的图片可能短暂加载不出来，不是你的问题。棋盘画布（Phaser）由另一个代理负责，不要动 `src/render`。

## 你要把自己范围内的页面改成什么样

1. **框**：所有卡片、面板、按钮、输入框、标签的边框换成手抖墨线框（`border-image: var(--dd-frame…) var(--dd-bi…)`，见 doodle.css 头注释），需要"浮起"感的加排线阴影版本。删掉原来的 `box-shadow` 硬投影 / 模糊投影和 `filter: drop-shadow`。
2. **形状统一**：圆角只用 `--r-s / --r-m / --r-l`（或 999px 胶囊），线宽只用 `--line / --line-bold`（细分隔线可用 1–2px 铅笔虚线）。字号用 `--fs-*` 阶梯，间距用 `--sp-*`。把写死的数值换掉；个别确实需要特殊值的保留并加一句注释说明原因。
3. **字**：标题、按钮、标签、数字用 `var(--font-hand)`；两行以上的说明文字、日志、代码、输入内容用 `var(--font-body)`。手写体只有常规字重：去掉对它的 `font-weight: 700/800/900`（会被浏览器合成加粗，发糊），需要强调就用字号、荧光笔划线（`.dd-hl` 的写法）或颜色。
4. **语义色**：黄色填充只表示主操作；"当前选中"一律改成蓝色（`--c-select` / `--c-select-tint` / `--dd-frame-sel`）。把页面里用黄色表示选中的地方（`.on`、`.active`、`.selected`、`aria-selected` 等）改掉。主操作用 `--c-primary`。
5. **装饰**：面板标题用荧光笔划线；提示 / 活动类信息可以用便利贴；分隔用铅笔虚线；警告用红笔感（红色手写体）。不要过度：每屏的装饰不超过两三处。
6. **去重**：同一种东西（按钮、徽章、进度条、页签）在你范围里出现多套写法的，合并到 `dd-` 基础件或一套共用规则上，删掉被替换的旧规则，不保留两套。可以改 TS 里的类名（给元素加 `dd-btn` 等），也可以让现有类名复用同一组声明，选改动小、不易出错的方式。
7. **深色主题**：亮色块（黄、亮金、天蓝等底色）上的字必须是深色。`src/styles/theme.css` 里有"亮色块名单"，新增亮底元素要么加 `class="on-bright"`，要么在报告里列出需要加入名单的选择器（名单文件由"基础与菜单"代理维护）。
8. **动效**：这阶段只保证按压 / 悬停反馈一致（参考 `.dd-btn`），不做新的进场动画（阶段 5 统一做）。

## 约束

- 只改分配给你的文件。`src/styles/tokens.css`、`doodle.css`、`doodle-frames.css`、`fonts.css` 不要改；需要新变量或新基础件就在报告里提出。
- `src/styles/responsive.css` 是各页共用的：只改其中属于你范围选择器的规则，改动尽量小。
- 多个代理同时在这个工作区工作：不要提交、不要切分支、不要 `git stash` / `reset` / `checkout`；Edit 报"文件已变化"就重新读再改。
- 不改玩法逻辑、存档、文案含义；新增文案四种语言（zh-CN、zh-TW、en、ja）都要写。
- 每个可点击元素保持至少 44px 的点击区域（已有的更小目标不要再缩小）。
- 手机宽度（375px）下不能出现横向溢出、文字截断或被排线阴影撑出滚动条。

## 验证（必须做）

- `npm run typecheck`、`npm test` 通过。
- 实际看图：开发服务器在 `http://localhost:5288`（没起就用 `npx vite --port <自选 53xx 端口>` 起一个，用完关掉）。无头 Chrome 截图：
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --user-data-dir=<自己的临时目录> --window-size=W,H --virtual-time-budget=6000 --screenshot=out.png <URL>`
  无头 Chrome 跟随系统深浅色；要强制主题，写一个小的引导页或用 `--force-dark-mode` / 在 URL 进入前用 `localStorage` 设置（先看 `src/ui/theme.ts` 怎么读主题）。需要点进某个页面时，用 puppeteer / playwright（若已装）或 `--remote-debugging-port` 驱动；实在进不去的页面，说明没验证。
- 你范围内每个页面至少截：桌面 1280×800 浅色、深色各一张，手机 375×812 一张。截图存到 `specs/doodle-ui/reports/<你的任务名>/`，自己用 Read 看，和目标图对比，不像就继续改。

## 报告

写到 `specs/doodle-ui/reports/<你的任务名>.md`：结果、改了哪些文件、删掉 / 合并了哪些重复写法（数量）、检查输出、每个页面是否实际看过图、没验证的地方、需要加入亮色块名单的选择器、需要决定的事。最终回复用几句话概括，并列出最值得人工看的截图路径。只报告有工具结果作证的事。
