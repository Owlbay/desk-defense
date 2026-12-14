# docs-brand 报告（阶段 6：文档和品牌素材）

## 结果

- 应用图标重画成涂鸦风，新增 `npm run icons` 导出各尺寸 PNG；分享图按新画风重做；`npm run build` 通过，`dist/` 里的图标、manifest、预缓存清单一致。
- `docs/06-美术与建模.md` 整篇改写；`docs/01`（一行）、`docs/07`、`docs/08`、`CONTRIBUTING.md`、四份 README 同步；`specs/doodle-ui/spec.md` 按实际实现修订；规划文档末尾加了「七、实际完成情况」。
- `art/events/` 下确认无引用的素材是 **11 张**，不是 13 张：`drop_box` 和 `praise` 被介绍页 `about.html` 引用。没有删任何素材。
- **`npx tauri icon public/icon.svg` 不能再用**：新图标的手抖是 SVG 滤镜，Tauri 的渲染器会把它画歪。改成先导出 PNG 再喂给它，文档已更新。
- **字体子集现在是旧的**：我试跑 `npm run font:subset` 时输出从 2457 个字符变成 2462 个（别的代理在改文案）。`public/fonts/` 不在我的范围，我把文件恢复成了原样，需要有人在文案定稿后重跑并提交。

## 图标

源文件两份，手写的 SVG：

- `public/icon.svg`：方格纸片 + 墨线框，铅笔塔（造型取自 `pencil_t1` 的炮塔，加了金属箍和橡皮头）指向一个橡皮屑敌人，底下一道荧光笔黄。手抖用 SVG 滤镜。
- `public/favicon.svg`：小尺寸简化稿，只留纸片、荧光笔和铅笔，线更粗，不带滤镜和方格。

`scripts/gen-icons.mjs`（`npm run icons`）用项目已有的 resvg 导出，没有新增依赖。原来这些 PNG 没有生成脚本。

| 文件 | 尺寸 | 说明 |
|---|---|---|
| `public/icon-192.png`、`icon-512.png` | 192、512 | 圆角纸片，四角透明 |
| `public/icon-maskable-512.png`（新增） | 512 | 满版方格纸，主体缩到中心 80% 的安全区内，不带透明通道 |
| `public/apple-touch-icon.png` | 180 | 满版，不带透明通道 |
| `public/favicon-32.png`（新增） | 32 | `favicon.svg` 的位图兜底 |

引用的改动：

- `vite.config.ts`：manifest 里 maskable 那一项从 `icon-512.png` 改成 `icon-maskable-512.png`（原来普通图标和 maskable 共用一张带圆角透明的图）。只改了这一行。
- `index.html`：`apple-touch-icon` 原来指向 `favicon.svg`，改成 `apple-touch-icon.png`；加了一行 32px PNG 图标。`about.html` 没动（它本来就是这两个文件名）。
- `package.json`：加 `"icons": "node scripts/gen-icons.mjs"`。

看过的图：`specs/doodle-ui/reports/docs-brand/icons-sheet.png`（各尺寸在浅色底、深色底上，maskable 叠了安全区圆）。16px 的 favicon 能认出是一支斜放的黄铅笔；maskable 的主体都在红色虚线圈（安全区）内；没有裁切。

### 原生工程的图标（没有改）

都还是旧画风。先 `node scripts/gen-icons.mjs --native <临时目录>` 导出三张 1024 大图（`icon-1024.png` 圆角透明、`icon-full-1024.png` 满版不透明、`icon-foreground-1024.png` 只有主体），再：

| 位置 | 需要的文件和尺寸 | 做法 |
|---|---|---|
| `src-tauri/icons/` | `32x32.png`、`64x64.png`、`128x128.png`、`128x128@2x.png`、`icon.png`、`icon.icns`、`icon.ico`、`Square{30,44,71,89,107,142,150,284,310}…Logo.png`、`StoreLogo.png` | `npx tauri icon <临时目录>/icon-1024.png` |
| `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` | 1024×1024，无透明通道 | 用 `icon-full-1024.png` 替换 |
| `android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` | `ic_launcher.png`、`ic_launcher_round.png`：48 / 72 / 96 / 144 / 192；`ic_launcher_foreground.png`：108 / 162 / 216 / 324 / 432 | 前两个用 `icon-full-1024.png` 缩小，前景用 `icon-foreground-1024.png` 缩小 |
| `android/app/src/main/res/values/ic_launcher_background.xml` | 颜色值，现在是旧桌面色 `#E8D5B5` | 改成纸面色 `#fdfcf7` |
| `ios/App/App/Assets.xcassets/Splash.imageset/`（3 张 2732×2732）、`android/app/src/main/res/drawable*/splash.png`（11 张，320×480 到 1920×1280） | 启动图 | 没有脚本，需要手工出图 |

验证过的：在临时目录里跑 `npx tauri icon <临时目录>/icon-1024.png -o <临时目录>`，能生成整套文件，128px 和 32px 的结果看过，正常。直接传 `public/icon.svg` 的结果也看过，是扭曲的。`sips -Z 192` 缩小 `icon-full-1024.png` 后仍是不带透明通道的 PNG。Android 和 iOS 的图标没有实际替换，也没有在原生工程里构建验证。

## 分享图

`scripts/gen-og.mjs` 重写版式：木桌上的一张方格纸（页边红线、活页孔、手抖墨线框、排线阴影），左边手写体标题 + 荧光笔、英文名、一句话介绍、铅笔塔五种形态、便利贴上的网址；右边一块示意棋盘（路径纸带、方向箭头、蓝色虚线射程圈和选中框、红笔伤害数字），素材取 `art/` 的成品。

- 字体没有用 `public/fonts/dd-hand.woff2`：resvg 不读 woff2，而且那是子集。改用开发依赖里的完整 TTF（`@proj-airi/font-xiaolai`，和界面手写体同一款），标题用字不受子集限制。脚本不再读系统字体。
- 产物：`scripts/og/og.svg`（165 KB）、`public/og.png`（1200×630，212 KB）。看过图，文字、素材、边框都正常，没有裁切。

## 文档

| 文件 | 改动 |
|---|---|
| `docs/06-美术与建模.md` | 整篇改写：风格、调色板（界面和棋盘取 `tokens.css` / `doodle.css` / `palette.ts` 的实际值；素材成品；原图）、原图规格（图层、形态、命名，补了 T5、事件图标、`goldbag`）、`art-src → art` 管线和两处例外、新增素材的步骤、动画、棋盘画法、基础件和手抖边框、字体、图标和分享图、检查页一览。旧的「建模做法对比表」和旧界面调色板删掉了 |
| `docs/07-技术与多平台.md` | 「图标」一段改成表格（位置、尺寸、做法）；目录树加 `art-src/` |
| `docs/08-实现约定.md` | 目录表加 `art-src/`；新增「样式」一节（文件清单、加载顺序） |
| `docs/01-概述与玩法.md` | 一行：「几何扁平风」改成手绘涂鸦风 |
| `CONTRIBUTING.md` | 新增「样式约定」；「主题」里亮色块名单的位置改成 `theme.css`；「美术流程」改成 `art-src` → `art:doodle` → `art`，加图标命令；目录表加 `art-src/` |
| 四份 README | 画风那一条、代码结构表里的 `art-src/` / `art/` 两行，四种语言一致；简体版的设计文档表里 06 的简介 |
| `docs/images/menu.jpg` | 用新主菜单重截（1280×800，浅色）。四份 README 都引用它 |
| `specs/doodle-ui/spec.md` | 开头加修订说明；§2 字体；§3 补实际取值（桌面色、黄色淡底、卡片色、便利贴、棋盘标记压深一档、深色下素材靠贴纸白边）；§4 按脚本实际规则重写并加第 9、10 条；§5 补实际做法；§6 加样式文件清单 |
| `docs/design/涂鸦风改版规划.md` | 末尾加「七、实际完成情况」，阶段 0–4 和 6 逐项写；阶段 5 还没有报告，没有写 |

没有需要更新的：`docs/guide/` 里嵌的都是 `art/` 下的 SVG，已经是新图；`docs/promo/linuxdo-post.png` 是一段文字的截图，不是界面截图。

## 没有引用的素材

在 `src`、`functions`、`scripts`、`tests`、`migrations`、`public`、`docs`、三个根目录 HTML、四份 README、`CONTRIBUTING.md`、`CHANGELOG.md`、`vite.config.ts` 里按整词搜了 13 个 id，并看了事件图标的取法（`src/ui/guide/tabs/play.ts` 按 `RANDOM_EVENT_IDS` 的 10 个 id 拼 `events/${id}`）。

**确认无引用（11 张，`art-src/events/` 和 `art/events/` 各一份）：**
`books_fall`、`fan`、`golden_elite`、`homework_check`、`inspiration`、`medic_squad`、`secret_door`、`tea_break`、`tidy`、`training`、`wind`

- 它们只出现在总览页脚本 `scripts/build-gallery.mjs` 的名称表里（`secret_door` 连这里也没有）。
- `fan`、`wind` 另外搜到的是英文文案里的普通单词，和 `docs/10-Agent参战.md:177` 一段示例输出里的 `fan(bad)`（已经不存在的事件，文档没同步）。

**有引用，不能删（2 张）：** `drop_box`（`about.html:167`）、`praise`（`about.html:177`），介绍页的特色卡片在用。

顺带一提：`src/ui/assets.ts` 和 `src/render/assets.ts` 都是整目录 `import.meta.glob`，所以这 11 张虽然没人用，也会被打进包里。

## 检查

| 检查 | 结果 |
|---|---|
| `npm run build` | 通过，`precache 192 entries (4960.47 KiB)`。前两次失败在 `tsc`，报的是别的代理改到一半的 `src/ui/screens/settings.ts` 和 `tests/ui/*.test.ts`，之后恢复 |
| `dist/manifest.webmanifest` | 三个图标 `icon-192.png`、`icon-512.png`、`icon-maskable-512.png` 都在 `dist/` 里 |
| `dist/sw.js` 预缓存 | 含 `icon.svg`、`favicon.svg`、`favicon-32.png`、`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`；不含 `og.png`（原来就排除了） |
| `dist/` 与 `public/` | 上述 7 个图标文件和 `og.png` 逐字节相同 |
| `dist/index.html` | 三条图标链接指向 `favicon.svg`、`favicon-32.png`、`apple-touch-icon.png` |
| `eslint`、`prettier --check`（两个脚本、`package.json`、`vite.config.ts`） | 通过 |
| `npm run icons`、`node scripts/gen-icons.mjs --preview …`、`--native …` | 能跑，输出见上 |
| `node scripts/gen-og.mjs` | 能跑 |
| `npm run art:doodle` | 能跑；跑完 `art/` 下全部 SVG 的校验和不变 |
| `npm run frames` | 能跑；`doodle-frames.css` 和 `src/about/frames.css` 不变 |
| `npm run gallery` | 能跑；`art/gallery.html` 不变 |
| `npm run font:subset` | 能跑；**输出变了**（见上），已恢复原文件 |
| 文档里的路径和链接 | 用脚本逐个核对存在；检查页的四个地址在开发服务器上能打开 |

## 没验证的地方

- 图标只看了 resvg 渲染出的 PNG，没有在真机主屏、Android 的各种图标形状、浏览器标签页里实际看。
- `public/icon.svg` 带滤镜，没有在浏览器里直接打开看（游戏里没有地方直接显示它）。
- 分享图没有在社交平台的卡片预览里看。
- 原生工程图标的替换步骤只验证了 Tauri 那一条和 `sips` 缩图，iOS / Android 没有实际替换。
- README 的截图只截了主菜单浅色一张。别的代理还在改 `src/`，界面如果再变，截图需要重截：`specs/doodle-ui/reports/docs-brand/shot.html` 是引导页，命令是
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --lang=zh-CN --user-data-dir=<新的临时目录> --window-size=1280,800 --virtual-time-budget=8000 --screenshot=menu.png "http://localhost:5288/specs/doodle-ui/reports/docs-brand/shot.html?theme=light"`，再用 `sips -s format jpeg -s formatOptions 72 menu.png --out docs/images/menu.jpg` 转格式。
- `docs/06` 动画表里的「塔放下」「开火后坐」「敌人行走」三行沿用旧文档的描述并去掉了具体数值，没有逐项对代码；其余几行对过 `src/render/towers.ts` / `enemies.ts`。

## 需要决定的事

1. **11 张无引用的事件素材要不要删。** 删的话 `art-src/events/` 和 `art/events/` 两处一起删，并删掉 `scripts/build-gallery.mjs` 名称表里对应的行。
2. **旧桌面色 `#E8D5B5` 还留在几处界面外壳上**，都不在我的范围：`index.html` 和 `about.html` 的 `theme-color`、`vite.config.ts` manifest 的 `background_color` / `theme_color`、`public/404.html`、`capacitor.config.ts`、`src-tauri/tauri.conf.json`。装成 PWA 后启动画面和状态栏会是旧的米色。建议统一改成纸面色 `#fdfcf7`。
3. **原生工程的图标和启动图**要不要这一版一起换（做法见上表）。
4. **字体子集**：文案定稿后需要重跑 `npm run font:subset`。
5. `src/styles/tokens.css` 文件头注释还写着亮色块名单「在本文件末尾」，实际在 `theme.css`；`src/render/palette.ts` 的注释还指向「文档 06 §2」的旧小节。两处都在 `src/`，我没动。
6. `docs/10-Agent参战.md:177` 的示例里还有已删除的 `fan` 事件，属于内容过时，不是画风问题，没有改。

## 预览

都在 `specs/doodle-ui/reports/docs-brand/`：

- `icons-sheet.png`：全部图标尺寸的对比图
- `icon-512.png`、`icon-192.png`、`maskable-512.png`、`apple-180.png`、`icon-48.png`、`favicon-48.png`、`favicon-32.png`、`favicon-16.png`
- `og.png`：分享图
- `menu-light.png`、`menu-dark.png`：主菜单截图（README 用的是浅色那张）
- `shot.html`：截图引导页

我没有另起开发服务器，用的是已经在跑的 5288。
