# 手写体接入（DD Hand）· 报告

## 结果

- 界面手写体 `'DD Hand'` 已接入：`src/styles/fonts.css` 声明字体，`public/fonts/dd-hand.woff2` 是子集文件，`src/main.ts` 第一行导入样式。
- 一个文件覆盖四种语言，四种语言的界面文案缺字都是 0，所以没有按语言拆成多个文件。
- 子集文件 460,016 字节（449.2 KB），含 2457 个字符。

## 字体和来源

- 字体：小赖字体 Xiaolai SC（比例版 `XiaolaiSC-Regular.ttf`，包内说明写的是 3.120 版），21.16 MB，字体内共 44846 个字符。
- 来源：npm 官方源的 `@proj-airi/font-xiaolai@0.17.0`，装成 devDependency（版本写死）。源文件 SHA-256 `65e0c689eb0aff0782cc5a2adba97127bf2843fc302bfbc92e3cdf21ed20207f`。
- 没有从 npm 以外的地方下载任何文件。

看过的其他来源，以及没选的原因：

| 包 | 内容 | 没选的原因 |
|---|---|---|
| `@fontpkg/xiaolai-sc@3.11.0` | 完整 TTF（3.11 版） | 包里没有授权文件；仓库地址是占位的 `github.com/user/fontpkg`；说明里写着「此页面非字体下载页」 |
| `@chinese-fonts/xiaolai@3.0.0` | 366 个 woff2 分片，无完整文件 | 拿不到完整字体；包的 LICENSE 是切片工具作者的 MIT，不是字体的授权 |
| `cn-fontsource-xiaolai-sc-regular@1.0.2` | 619 个 woff2 分片 | 拿不到完整字体 |
| `kose-font@1.0.0` | 日文字形版 Kosefont-JP（OFL，25 MB） | 备选，本次没用，见「需要决定的事」 |

## 授权依据

- `@proj-airi/font-xiaolai` 包内的 `LICENSE` 是 SIL Open Font License 1.1 全文，开头的版权声明是：
  `Copyright 2020-2024 LXGW (https://github.com/lxgw/kose-font)` 和 `Copyright 2014 Nozomi Seto (https://ja.osdn.net/projects/setofont/)`。
- 这份 LICENSE 没有声明保留字体名（Reserved Font Name），所以子集文件不需要改内部字体名。
- OFL 1.1 允许随软件打包、再分发、修改（子集化属于修改），条件是带上版权声明和授权全文、不单独售卖字体。授权全文已原样复制到 `public/fonts/OFL.txt`，构建后在 `dist/fonts/OFL.txt`。
- 这个包的说明里有一句「Do not modify the font file in this package」。这是包作者的使用建议，OFL 本身允许修改，我按 OFL 处理。如果对此有顾虑，见「需要决定的事」。
- 四份说明文档的许可段落各加了一行字体署名，并写明字体不适用 MIT。

## 覆盖率

完整数据在 `specs/doodle-ui/reports/font/coverage.md`（脚本生成）。

| 范围 | 不同字符数 | 缺字 |
|---|---:|---:|
| zh-CN | 1231 | 0 |
| zh-TW | 1240 | 0 |
| en | 120 | 0 |
| ja | 1047 | 0 |
| 共用（代码里的字符串、页面、样式） | 869 | 0 |
| 固定字符（标点、假名、符号） | 667 | 0 |
| 合计 | 2457 | 0 |

- 各语言的字符来自 `src/i18n/locales/<语言>/*.ts` 和 `src/meta/changelog.json` 里对应语言的条目。
- 「共用」来自 `src` 下其余 `.ts` 的字符串字面量（不取注释）、`src` 下的 CSS、`index.html`、`about.html`、`public/404.html`。
- 「固定字符」是 ASCII、拉丁文补充、常用标点、全角标点、平假名和片假名全表、箭头、星号、带圈数字等。
- 小赖 SC 的繁体字和日文汉字由全濑体补全，所以 zh-TW 和 ja 没有缺字，任务里预设的补救方案（拆成 `dd-hand-tc.woff2`、`dd-hand-ja.woff2`）没有用上。

## 文件大小和预缓存

- `public/fonts/dd-hand.woff2`：460,016 字节（449.2 KB）。连续运行两次，SHA-256 相同：`8b4ce952d4e6342d88591ccaa966cf59f3f310973d1757ce0364a1e4e2756af2`。
- `npm run build` 后 `dist/sw.js` 里有 `{url:"fonts/dd-hand.woff2",revision:"27b06da56025b55307d2f5c5a0179960"}`，和 `dist/fonts/dd-hand.woff2` 的 MD5 一致。
- 字体让预缓存增加 1 个条目、460,016 字节。
- 预缓存总大小的前后对比拿不到干净的数字：别的代理同时在改美术和样式，三次构建的结果分别是 145 个条目 3833.4 KB（我改动之前留下的 dist）、89 个条目 3264.3 KB、164 个条目 4829.7 KB（最后一次）。最后一次的 4829.7 KB 里字体占 449.2 KB。
- 打包后的 CSS 里路径是 `url(../fonts/dd-hand.woff2)`（`dist/assets/main-*.css`），是相对路径，部署到子路径也能解析。

## 改了哪些文件

- 新增 `scripts/subset-font.mjs`：收集字符、生成子集、写覆盖率报告。
- 新增 `public/fonts/dd-hand.woff2`、`public/fonts/OFL.txt`。
- 新增 `src/styles/fonts.css`：只有一条 `@font-face`，没有给任何元素设 `font-family`。
- `src/main.ts`：在样式导入最前面加了 `import './styles/fonts.css';` 一行。
- `package.json`：scripts 加 `"font:subset"`；devDependencies 加 `@proj-airi/font-xiaolai` 0.17.0 和 `subset-font` 2.10.0。别的代理加的 `"frames"` 一行还在。`package-lock.json` 随之更新。
- `README.md`、`README.zh-TW.md`、`README.en.md`、`README.ja.md`：许可段落各加一行字体署名。
- 新增 `specs/doodle-ui/reports/font/`：`coverage.md`（脚本生成）、`test.html`（临时测试页）、`test.png`（截图）。

## 检查

- `npm run font:subset`：四种语言缺字 0，输出 2457 个字符、449.2 KB。
- `npm run typecheck`：通过（退出码 0）。
- `npm test`：53 个文件、578 个测试全部通过。
- `npm run build`：通过，`precache 164 entries (4778.84 KiB)`。
- `npx prettier --check` 和 `npx eslint` 检查 `scripts/subset-font.mjs`：通过。
- 截图：开发服务器（端口 5297，用完已关）下打开 `specs/doodle-ui/reports/font/test.html`，无头 Chrome 截图存为 `specs/doodle-ui/reports/font/test.png`。页面上 `document.fonts` 显示 DD Hand 状态是 `loaded`；四种语言的标题、正文、按钮、数字都是手写体，清晰好读；回退字体故意设成宋体，四段文案里没有出现宋体字；对照行里子集没有的字（龘、齉、한국어、鑫淼焱）按预期回退成宋体。

中途有一段时间 `npm run typecheck` 和 `npm run build` 失败，报错是 `src/render/Board.ts` 引用了 `src/render/background.ts` 里还没有的 `pathsKey`。那是别的代理改到一半的状态，大约一分钟后恢复，上面的结果是恢复之后跑的。

## 没验证的地方

- 只在开发服务器下截了图。构建产物只核对了文件位置和 CSS 里的相对路径，没有在 `vite preview`、子路径部署、Capacitor、Tauri 里实际打开看。
- 没有在真实游戏界面里看效果：`--font-hand` 的使用在别的代理写的样式里，截图用的是测试页。
- 只在这台 Mac 的 Chrome 上看过，没有在 iOS Safari、Android WebView、Windows 上看。
- 粗体：字体只有一个字重（400）。样式里用 `font-weight: bold` 时浏览器会合成粗体，没有检查合成后的效果。
- `npm install` 报告 4 个安全公告（cross-spawn、minimatch、tar、terser），这四个包都不在这次新增的依赖里（新增的是 subset-font、fontverter、harfbuzzjs、wawoff2、woff2sfnt-sfnt2woff、pako、argparse 和字体包），没有进一步处理。

## 需要决定的事

1. **文案改了要重新生成子集。** 新增或修改文案后要跑 `npm run font:subset` 并提交新的 woff2，否则新出现的字会回退成系统字体（不会报错，只是那几个字不是手写体）。现在没有自动检查。可以加一个测试，在文案里出现子集没有的字时失败；要不要加请决定。阶段 4 改完文案后至少要再跑一次。
2. **日文字形。** 小赖 SC 是在濑户字体（日文字体）上补简体字做成的，截图里日文读起来正常，但我没有逐字核对日文汉字的字形是否都是日本写法。如果要严格的日文字形，可以用 `kose-font` 包里的 Kosefont-JP（OFL，已确认包内有授权文件）另出一个 `dd-hand-ja.woff2`，预缓存会再多一个文件（大小没有实测）。我没有做，因为覆盖率没问题，截图里也没有看到明显不对的字。
3. **英文玩家也会下载这 449 KB。** 字体在预缓存里，四种语言都下载同一个文件。如果要让英文更轻，可以另出一个只含拉丁字符的小文件，用 `unicode-range` 分开；代价是多一个文件、多一份配置。
4. **`about.html` 没加署名。** 介绍页的页脚没有许可或致谢的位置，加一行要新增四种语言的文案键，超出了「只加一行」的范围，所以署名只加在四份 README 里。OFL 要求的是授权文件随字体分发，这一点已满足（`dist/fonts/OFL.txt`）。要不要在介绍页或游戏的设置页再加一行，请决定。
5. **玩家输入的文字**（昵称、排行榜上别人的名字）不在子集里，会逐字回退。这些位置建议用 `var(--font-body)` 而不是手写体，避免一行里混两种字体。
6. **❤、⚠、★、✓ 这类符号**字体里有，用手写体的地方会显示成手写风格的单色符号，不是系统的彩色表情。和涂鸦风一致，但如果某处想要彩色表情，需要单独指定字体。
7. **包说明里的「Do not modify」一句**（见授权依据）。如果想完全避开，可以改从上游 `lxgw/kose-font` 的发布页取同一个文件，但那不在 npm 上，本次任务限定只从 npm 取。
