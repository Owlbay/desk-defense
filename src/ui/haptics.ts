import type { HapticsPlugin, ImpactStyle, NotificationType } from '@capacitor/haptics';

import { nativeShell } from '../platform';
import { reducedMotion } from './motionPref';

/**
 * 震动反馈（手机）。按运行环境分三路（平台判断见 src/platform.ts）：
 *   - Capacitor 原生壳（iOS / Android 应用）：用官方插件 @capacitor/haptics。iOS 的 WKWebView 没有 navigator.vibrate，只能走插件。
 *     插件是动态导入的，只有在原生壳里才会去加载那个分块；网页版 / PWA 的主包里没有它。
 *     插件加载失败或原生侧没登记（没跑 cap sync）时静默降级到下面的 navigator.vibrate（有就用，没有就不震）。
 *   - 浏览器 / PWA（含 Android 网页版）：navigator.vibrate；不支持的环境（桌面浏览器、iOS Safari）静默跳过。
 *   - Tauri 桌面壳：不震。
 * 开关：设置页「震动反馈」（Settings.haptics），并且"减少动画"/系统的减少动态效果开启时不震。
 * 哪个游戏事件用哪一种震动，见 src/ui/eventFeedback.ts 的对照表。
 *
 * 各种震动在两路上的对应（docs/07-技术与多平台.md §2.3 有同一张表）：
 *
 *   种类     用在哪                 navigator.vibrate（毫秒）   @capacitor/haptics
 *   tap      建造、出售             12                          impact({ style: 'LIGHT' })
 *   success  升级、进阶、选增益     [14, 40, 24]                notification({ type: 'SUCCESS' })
 *   error    操作被拒（金币不足…）  [18, 36, 18]                notification({ type: 'ERROR' })
 *   warn     漏怪                   [40, 50, 40]                notification({ type: 'WARNING' })
 *   heavy    Boss 登场 / 被击败     [70, 40, 110]               impact({ style: 'HEAVY' })
 *   end      结算：胜利 / 失败      [30, 60, 30, 60, 90]        vibrate({ duration: 300 })
 *
 * 插件在 iOS 上对应系统的 UIImpactFeedbackGenerator / UINotificationFeedbackGenerator / Core Haptics 连续震动，
 * 在 Android 上是插件内置的几组时序；两边都不支持自定义时序，所以原生壳里不用上面的毫秒数组。
 */

export type Haptic =
  /** 轻点：建造、出售 */
  | 'tap'
  /** 成功：升级、进阶 */
  | 'success'
  /** 操作被拒：金币不足等 */
  | 'error'
  /** 警告：漏怪 */
  | 'warn'
  /** 重击：Boss 登场 / 被击败 */
  | 'heavy'
  /** 结算：胜利 / 失败 */
  | 'end';

/** 浏览器里的震动时序（毫秒）：单个数字 = 震一下；数组 = 震、停、震… */
export const HAPTIC_PATTERN: Record<Haptic, number | number[]> = {
  tap: 12,
  success: [14, 40, 24],
  error: [18, 36, 18],
  warn: [40, 50, 40],
  heavy: [70, 40, 110],
  end: [30, 60, 30, 60, 90],
};

/** 同一种震动的最小间隔（秒）：一帧里漏好几只怪、连点建造时不连成一片 */
const MIN_GAP: Record<Haptic, number> = { tap: 0.06, success: 0.15, error: 0.25, warn: 0.3, heavy: 0.5, end: 1 };

type Vibrate = (pattern: number | number[]) => boolean;

/** 各种震动在 @capacitor/haptics 上怎么发（对照表见文件开头的注释） */
export type NativeHaptic =
  | { call: 'impact'; style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }
  | { call: 'notification'; type: 'SUCCESS' | 'WARNING' | 'ERROR' }
  | { call: 'vibrate'; duration: number };

export const HAPTIC_NATIVE: Record<Haptic, NativeHaptic> = {
  tap: { call: 'impact', style: 'LIGHT' },
  success: { call: 'notification', type: 'SUCCESS' },
  error: { call: 'notification', type: 'ERROR' },
  warn: { call: 'notification', type: 'WARNING' },
  heavy: { call: 'impact', style: 'HEAVY' },
  end: { call: 'vibrate', duration: 300 },
};

function callNative(plugin: HapticsPlugin, n: NativeHaptic): Promise<void> {
  // 插件的枚举值就是这些字符串；这里只引用类型，不静态导入插件（否则会被打进主包）
  if (n.call === 'impact') return plugin.impact({ style: n.style as ImpactStyle });
  if (n.call === 'notification') return plugin.notification({ type: n.type as NotificationType });
  return plugin.vibrate({ duration: n.duration });
}

class Haptics {
  private enabled = true;
  private last = new Map<Haptic, number>();
  /** 原生插件：undefined = 还没去加载；加载或调用失败后 nativeFailed = true，之后不再尝试 */
  private plugin: Promise<HapticsPlugin | null> | undefined;
  private nativeFailed = false;

  /** 设置页开关 */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.stop();
    // 原生壳里提前把插件分块加载好，第一下震动不用等
    else if (this.useNative()) void this.loadPlugin();
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** 当前环境能不能震：Capacitor 原生壳里总是能（走插件）；Tauri 桌面壳不震；浏览器看有没有 navigator.vibrate */
  get supported(): boolean {
    const shell = nativeShell();
    if (shell === 'tauri') return false;
    if (shell === 'capacitor' && !this.nativeFailed) return true;
    return this.vibrateFn() !== null;
  }

  private useNative(): boolean {
    return !this.nativeFailed && nativeShell() === 'capacitor';
  }

  private loadPlugin(): Promise<HapticsPlugin | null> {
    this.plugin ??= import('@capacitor/haptics')
      .then((m) => m.Haptics)
      .catch(() => {
        this.nativeFailed = true;
        return null;
      });
    return this.plugin;
  }

  private vibrateFn(): Vibrate | null {
    if (typeof navigator === 'undefined') return null;
    const v = (navigator as Navigator & { vibrate?: Vibrate }).vibrate;
    return typeof v === 'function' ? v.bind(navigator) : null;
  }

  private vibrate(kind: Haptic): boolean {
    const vibrate = this.vibrateFn();
    if (!vibrate) return false;
    try {
      // 页面还没有过用户手势时浏览器会拒绝并返回 false，不算错误
      return vibrate(HAPTIC_PATTERN[kind]) !== false;
    } catch {
      return false;
    }
  }

  /** 走原生插件（异步，不等结果）。加载不到或调用被拒时记下来，这一下和以后都退回 navigator.vibrate */
  private async playNative(kind: Haptic): Promise<void> {
    const plugin = await this.loadPlugin();
    if (plugin) {
      try {
        await callNative(plugin, HAPTIC_NATIVE[kind]);
        return;
      } catch {
        this.nativeFailed = true;
      }
    }
    // 等插件的这段时间里开关可能已经被关掉
    if (this.enabled && !reducedMotion()) this.vibrate(kind);
  }

  /** 震一下。返回是否真的发出了震动请求（没开、不支持、减少动效、太密、Tauri 桌面壳都返回 false） */
  play(kind: Haptic): boolean {
    if (!this.enabled || reducedMotion()) return false;
    if (nativeShell() === 'tauri') return false;
    const native = this.useNative();
    if (!native && !this.vibrateFn()) return false;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const prev = this.last.get(kind);
    if (prev !== undefined && now - prev < MIN_GAP[kind]) return false;
    this.last.set(kind, now);
    if (native) {
      void this.playNative(kind);
      return true;
    }
    return this.vibrate(kind);
  }

  /** 停掉正在进行的震动。原生插件发出的都是一次性的短震，没有取消接口 */
  stop(): void {
    try {
      this.vibrateFn()?.(0);
    } catch {
      /* 忽略 */
    }
  }

  /** 测试用：清掉间隔记录和插件的加载状态 */
  reset(): void {
    this.last.clear();
    this.plugin = undefined;
    this.nativeFailed = false;
  }
}

export const haptics = new Haptics();
