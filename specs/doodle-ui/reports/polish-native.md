# 原生壳打磨：iOS 震动 + 深色启动图

分支 `fix/doodle-polish`，未提交。

## 结论

- iOS / Android 原生壳的震动改走 `@capacitor/haptics`（动态导入），浏览器保持 `navigator.vibrate`，Tauri 不震。
- 启动图加了深色一套（iOS 3 张、Android 11 张），并入 `npm run icons:native`，重复运行输出不变。
- 深色系统下「启动图 → 网页首帧」之间的闪白：Android 已用配置 + 资源解决；iOS 改成跟随系统背景色（深色下是黑，不是 `#1d2233`）；Tauri 没有配置办法，现状不变。
- 以上都**没有在真机或模拟器上看过 / 感受过**。

## 一、震动

### 怎么分路

```
haptics.play(kind)
  ├─ 开关关 / 减少动画 / 太密 ──────────→ 不震
  ├─ Tauri 桌面壳 ──────────────────────→ 不震
  ├─ Capacitor 原生壳 ─→ import('@capacitor/haptics') ─→ 插件调用
  │                          └─ 加载失败或调用被拒 ─→ 记下来，这次和以后都走下面一路
  └─ 浏览器 / PWA ──────→ navigator.vibrate（没有就不震）
```

### 对照表（代码注释 `src/ui/haptics.ts` 和 docs/07 §2.3 各有一份）

| 种类 | 用在哪 | `navigator.vibrate`（毫秒） | `@capacitor/haptics` |
|---|---|---|---|
| tap | 建造、出售 | 12 | `impact({ style: 'LIGHT' })` |
| success | 升级、进阶、选增益 | [14, 40, 24] | `notification({ type: 'SUCCESS' })` |
| error | 操作被拒 | [18, 36, 18] | `notification({ type: 'ERROR' })` |
| warn | 漏怪 | [40, 50, 40] | `notification({ type: 'WARNING' })` |
| heavy | Boss 登场 / 被击败 | [70, 40, 110] | `impact({ style: 'HEAVY' })` |
| end | 结算 | [30, 60, 30, 60, 90] | `vibrate({ duration: 300 })` |

插件不支持自定义时序，所以原生壳里每种震动对应一次系统预设的反馈。`end` 用 300 毫秒连续震动，胜利和失败是同一种，手感是否合适需要真机判断。

### 「是否支持」的判断

- `haptics.supported` 以前只看 `navigator.vibrate`，iOS 壳里是 false。现在 Capacitor 壳里为 true，Tauri 为 false，浏览器照旧。
- 设置页的「震动反馈」开关本来就不看 `supported`，一直显示且可用，所以 `src/ui/screens/settings.ts` 没改。`eventFeedback.ts`、`feedbackDispatch.ts`、`platform.ts` 也没改。

### 依赖

`@capacitor/haptics@^8.0.2` 装在 devDependencies（与 `@capacitor/core` 等放在一起），`package.json`、`package-lock.json` 已更新。

### 构建产物

同一份工作区代码，只把 `haptics.ts` 换回旧版做对比（其他几路的改动同时在变，直接比改动前后的构建不准）：

| | 接入前 | 接入后 |
|---|---|---|
| 主包 `main-*.js` | 1,477.14 kB（gzip 293.25） | 1,478.23 kB（gzip 293.60），多 1.1 kB |
| 插件分块 | 无 | `assets/ai/esm-*.js` 8.12 kB（gzip 3.29，含 `@capacitor/core`）+ `assets/ai/web-*.js` 0.91 kB |
| SW 预缓存 | 192 项，4954.29 KiB | 192 项，4955.36 KiB；两个插件分块**不在**预缓存清单里 |

插件分块落在 `assets/ai/` 是因为 `vite.config.ts` 现有的分块命名规则把它归了过去，那个目录不进预缓存。网页版不会去加载它；原生壳里文件在本地、也不注册 Service Worker，不受影响。没有改 `vite.config.ts`（不在文件边界内）。

## 二、深色启动图

对比图：`specs/doodle-ui/reports/polish-native/splash-sheet.png`（上排浅色、下排深色，iOS 1 张 + Android 11 张）；`splash-dark-center.png` 是深色图标放大，`splash-dark-small-2x.png` 是最小一档（480×320）放大。

- 底色 `#1d2233`，方格线 `#2b3350`。
- 图标仍是浅色纸片。看图后加了一圈粉笔白细边：纸片的墨线边框 `#26262f` 在深底上看不出来，不加的话纸片边缘发虚。
- iOS：`splash-dark-2732x2732{,-1,-2}.png`，`Contents.json` 加了 3 条 `luminosity = dark`。`Contents.json` 现在也由脚本写，原有 3 条内容不变。
- Android：目录名是 `drawable-night`、`drawable-port-night-<密度>`、`drawable-land-night-<密度>`，不是 `drawable-night-port-*`。Android 规定限定符顺序是「方向 → night → 密度」，顺序错了编译不过。
- 浅色那 14 张 PNG 字节没变。
- `npm run icons:native` 连跑两遍：`ios/ android/ public/` 下所有改动和新增文件的哈希一致，`git status` 无新差异。

### 首帧闪白

| 平台 | 改了什么 | 深色系统下启动图之后露出的颜色 |
|---|---|---|
| iOS | `capacitor.config.ts` 去掉全局 `backgroundColor`。Capacitor 8 的这个选项只能填一个固定颜色；不填时它用系统背景色 | 黑（浅色系统下是白，原来是 `#fdfcf7`，肉眼差别很小） |
| Android | `android.backgroundColor` 设全透明 `#fdfcf700`；`styles.xml` 的 `AppTheme.NoActionBar` 加 `android:windowBackground = @color/splash_background`，启动主题加 `windowSplashScreenBackground`；颜色在 `values/` 是 `#fdfcf7`，`values-night/` 是 `#1d2233` | `#1d2233` |
| Tauri | 没改。`tauri.conf.json` 的窗口 `backgroundColor` 是单值，配置里没有按深浅色设置的办法 | 纸面色 `#fdfcf7`，会闪一下 |

Tauri 要解决需要写 Rust（按窗口主题设底色，或窗口先隐藏、网页就绪再显示），超出「用配置解决」的范围，没做。

游戏里手动选的主题与系统相反时，三个平台露出的都是系统那一边的颜色，原生层读不到网页存的设置。

## 三、受版本管理的原生工程文件

`npx cap sync` 成功（iOS 工程用 Swift Package Manager，不需要 CocoaPods）。

| 文件 | 改动 | 谁改的 |
|---|---|---|
| `ios/App/CapApp-SPM/Package.swift` | 加 `CapacitorHaptics` 本地包依赖和 product，共 2 处 | cap sync |
| `android/capacitor.settings.gradle` | 加 `include ':capacitor-haptics'` 和它的 `projectDir` | cap sync |
| `android/app/capacitor.build.gradle` | `dependencies` 里加 `implementation project(':capacitor-haptics')` | cap sync |
| `ios/App/App/Assets.xcassets/Splash.imageset/Contents.json` | 加 3 条深色条目；文件末尾多了换行 | 图标脚本 |
| `ios/.../Splash.imageset/splash-dark-2732x2732{,-1,-2}.png` | 新增 3 张 | 图标脚本 |
| `android/app/src/main/res/drawable-night/`、`drawable-{port,land}-night-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/splash.png` | 新增 11 张 | 图标脚本 |
| `android/app/src/main/res/values/styles.xml` | 加 2 个 item（窗口底色、系统启动画面底色） | 手写 |
| `android/app/src/main/res/values/splash_background.xml`、`values-night/splash_background.xml` | 新增，各一个颜色 | 手写 |

`AndroidManifest.xml` 没改：震动权限由插件自己的清单合并进来。iOS 的插件类登记在 `ios/App/App/capacitor.config.json` 的 `packageClassList`，这个文件被 gitignore，每次 `cap sync` 重新生成。

其他改动：`src/ui/haptics.ts`、`tests/ui/haptics.test.ts`、`scripts/gen-icons.mjs`、`capacitor.config.ts`、`docs/07-技术与多平台.md`、`package.json`、`package-lock.json`。

## 四、检查结果

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npx eslint src scripts tests --quiet` | 通过 |
| `npm run build` | 通过 |
| `tests/ui/haptics.test.ts` | 17 条全过（新增 10 条：原生壳走插件、浏览器不加载插件、Android 壳不重复震、开关关 / 减少动画不调用、加载失败降级、原生侧未登记降级、Tauri 不震等） |
| `npm test` | 616 条里 2 条失败，都不在本任务的文件里：`tests/i18n-ui.test.ts`（`src/ui/ai/format.ts:61-63` 有硬编码中文）、`tests/ui/font-subset.test.ts`（「幀」不在手写体子集里）。应是其他几路正在改的内容 |
| `aapt2 compile`（Android 资源） | 通过：目录限定符和 XML 语法没问题 |
| `npm run icons:native` 两遍 | 输出一致 |

## 五、没验证的

- 没有在真机或模拟器上感受震动、看启动图和首帧过渡。
- Android 没有做完整的资源链接或编译。试过 `./gradlew --offline :app:processDebugResources`，因本机默认 JDK 是 25 而失败（`Unsupported class file major version 69`，docs/07 已写明需要 JDK 21），没有继续。所以 `windowSplashScreenBackground` 这个属性名、透明 WebView 的实际表现只是按 Capacitor 和 androidx 的源码 / 文档判断的。
- **这次尝试有个副作用**：gradlew 把项目指定的 Gradle 8.14.3 发行包从 services.gradle.org 下载到了 `~/.gradle/wrapper/dists/`（`--offline` 管不到 wrapper 自己的下载）。仓库里没有因此产生改动。
- iOS 没有跑 `xcodebuild`，Swift 包能否解析、深色启动图是否被 LaunchScreen 正确选中都没验证。
- Tauri 没有改动，也没有运行。

## 六、需要你自己跑的命令

```bash
# iOS：在 Xcode 里跑到真机上试震动（模拟器没有震动），并切系统深色看启动图
npm run cap:ios

# Android：用 JDK 21 打调试包
npm run cap:sync && (cd android && JAVA_HOME=/path/to/jdk-21 ./gradlew assembleDebug)
```

真机上建议看三件事：六种震动的手感（尤其 `end` 的 300 毫秒）；深色系统下冷启动有没有闪白；Android 透明 WebView 在游戏里有没有露底。Android 那项如果有问题，把 `capacitor.config.ts` 里的 `android.backgroundColor` 改回 `'#fdfcf7'` 即可回到原来的表现。
