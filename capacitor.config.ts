import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor 原生壳（文档 07 §2 阶段 ③）：iOS / Android 直接加载 `npm run build` 的 dist/。
 * 原生工程（ios/、android/）由 `npx cap add ios|android` 生成，构建产物已在 .gitignore 中忽略。
 */
const config: CapacitorConfig = {
  appId: 'games.jjjj.deskdefense',
  appName: '书桌防线',
  webDir: 'dist',
  plugins: {
    // 不劫持全局 fetch：CapacitorHttp 不支持流式响应，会弄坏 AI 参战的模型流式调用。
    // 排行榜 API 改为对原生壳的 Origin（capacitor://localhost、https://localhost）放行 CORS，见文档 07 §2.3。
    CapacitorHttp: { enabled: false },
  },
  // WebView 的底色（启动图撤掉后、网页画出第一帧前会露出来一下）。Capacitor 的 backgroundColor 只能填一个固定颜色，
  // 不能按系统深浅色各填一个；填纸面色 #fdfcf7 的话深色系统下会闪一下白。所以两个平台都不填固定的不透明色：
  //   iOS：不填 → Capacitor 用系统背景色（浅色白、深色黑，跟随系统；不是游戏的纸面色 / 暗桌面色，但深色启动图撤掉时不会闪白）。
  //   Android：填全透明 → 露出的是窗口底色 @color/splash_background（values/ 浅色 #fdfcf7，values-night/ 深色 #2b211a = 深色启动图的暗木桌面色，见 styles.xml）。
  // 游戏里手动选的主题与系统相反时，这一下仍然是系统那一边的颜色（原生层读不到网页的设置）。
  ios: { contentInset: 'never' },
  android: { allowMixedContent: false, backgroundColor: '#fdfcf700' },
};

export default config;
