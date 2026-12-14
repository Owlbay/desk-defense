import { reducedMotion } from './motionPref';

/**
 * 震动反馈（手机）。只用 navigator.vibrate：
 *   - 不支持的环境（桌面浏览器、iOS Safari / iOS 壳）静默跳过；
 *   - 项目没有装 Capacitor 的震动插件，所以 iOS 上目前没有震动（见 specs/doodle-ui/reports/motion-feedback.md）。
 * 开关：设置页「震动反馈」（Settings.haptics），并且"减少动画"/系统的减少动态效果开启时不震。
 * 哪个游戏事件用哪一种震动，见 src/ui/eventFeedback.ts 的对照表。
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

/** 震动时序（毫秒）：单个数字 = 震一下；数组 = 震、停、震… */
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

class Haptics {
  private enabled = true;
  private last = new Map<Haptic, number>();

  /** 设置页开关 */
  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.stop();
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** 当前环境能不能震 */
  get supported(): boolean {
    return this.vibrateFn() !== null;
  }

  private vibrateFn(): Vibrate | null {
    if (typeof navigator === 'undefined') return null;
    const v = (navigator as Navigator & { vibrate?: Vibrate }).vibrate;
    return typeof v === 'function' ? v.bind(navigator) : null;
  }

  /** 震一下。返回是否真的发出了震动请求（没开、不支持、减少动效、太密都返回 false） */
  play(kind: Haptic): boolean {
    if (!this.enabled || reducedMotion()) return false;
    const vibrate = this.vibrateFn();
    if (!vibrate) return false;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    const prev = this.last.get(kind);
    if (prev !== undefined && now - prev < MIN_GAP[kind]) return false;
    this.last.set(kind, now);
    try {
      // 页面还没有过用户手势时浏览器会拒绝并返回 false，不算错误
      return vibrate(HAPTIC_PATTERN[kind]) !== false;
    } catch {
      return false;
    }
  }

  stop(): void {
    try {
      this.vibrateFn()?.(0);
    } catch {
      /* 忽略 */
    }
  }

  /** 测试用：清掉间隔记录 */
  reset(): void {
    this.last.clear();
  }
}

export const haptics = new Haptics();
