import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings, normalizeProfile } from '../../src/meta/profile';
import { HAPTIC_NATIVE, HAPTIC_PATTERN, haptics } from '../../src/ui/haptics';

/** 原生插件的替身。importFails = true 时模拟分块加载失败（取不到插件对象） */
const native = vi.hoisted(() => ({
  importFails: false,
  impact: vi.fn(async (_o: { style: string }) => {}),
  notification: vi.fn(async (_o: { type: string }) => {}),
  vibrate: vi.fn(async (_o: { duration: number }) => {}),
}));
vi.mock('@capacitor/haptics', () => ({
  get Haptics() {
    if (native.importFails) throw new Error('chunk load failed');
    return { impact: native.impact, notification: native.notification, vibrate: native.vibrate };
  },
}));

/** 装成某个原生壳（src/platform.ts 按这两个全局变量判断） */
function stubShell(shell: 'capacitor' | 'tauri'): void {
  vi.stubGlobal('window', shell === 'capacitor' ? { Capacitor: { isNativePlatform: () => true } } : { __TAURI_INTERNALS__: {} });
}
/** 等动态导入和插件调用的微任务跑完 */
const settle = async (): Promise<void> => {
  await vi.dynamicImportSettled();
  await new Promise((r) => setTimeout(r, 0));
};

/** 测试环境是 node：补一个最小的 document / navigator，让"减少动画"和震动接口可控 */
let reduce = false;
let vibrate: ReturnType<typeof vi.fn>;

beforeEach(() => {
  reduce = false;
  vibrate = vi.fn(() => true);
  vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => c === 'reduce-motion' && reduce } } });
  vi.stubGlobal('navigator', { vibrate });
  native.importFails = false;
  native.impact.mockReset();
  native.notification.mockReset();
  native.vibrate.mockReset();
  haptics.setEnabled(true);
  haptics.reset();
  vibrate.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('震动反馈', () => {
  it('开着时按对应的时序调 navigator.vibrate', () => {
    expect(haptics.supported).toBe(true);
    expect(haptics.play('heavy')).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERN.heavy);
    expect(haptics.play('tap')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERN.tap);
  });

  it('设置里关掉后不震；关的那一刻停掉正在进行的震动', () => {
    haptics.setEnabled(false);
    expect(vibrate).toHaveBeenCalledWith(0);
    vibrate.mockClear();
    expect(haptics.play('warn')).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
    haptics.setEnabled(true);
    expect(haptics.play('warn')).toBe(true);
  });

  it('"减少动画"开启时不震', () => {
    reduce = true;
    expect(haptics.play('heavy')).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
    reduce = false;
    expect(haptics.play('heavy')).toBe(true);
  });

  it('同一种震动太密时只震一次（一帧漏好几只怪）', () => {
    expect(haptics.play('warn')).toBe(true);
    expect(haptics.play('warn')).toBe(false);
    expect(haptics.play('warn')).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(1);
    // 不同种类互不影响
    expect(haptics.play('tap')).toBe(true);
  });

  it('不支持 vibrate 的环境静默跳过，不抛错', () => {
    vi.stubGlobal('navigator', {});
    expect(haptics.supported).toBe(false);
    expect(haptics.play('tap')).toBe(false);
    expect(() => haptics.stop()).not.toThrow();
  });

  it('vibrate 抛错或返回 false（没有用户手势）时返回 false，不抛错', () => {
    vi.stubGlobal('navigator', { vibrate: () => false });
    expect(haptics.play('tap')).toBe(false);
    haptics.reset();
    vi.stubGlobal('navigator', {
      vibrate: () => {
        throw new Error('blocked');
      },
    });
    expect(haptics.play('tap')).toBe(false);
  });
});

describe('Capacitor 原生壳里走 @capacitor/haptics', () => {
  it('浏览器里不加载插件', async () => {
    expect(haptics.play('tap')).toBe(true);
    await settle();
    expect(native.impact).not.toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('iOS 壳没有 navigator.vibrate 也算支持，各种震动按对照表调插件', async () => {
    stubShell('capacitor');
    vi.stubGlobal('navigator', {});
    expect(haptics.supported).toBe(true);
    for (const kind of Object.keys(HAPTIC_NATIVE) as (keyof typeof HAPTIC_NATIVE)[]) expect(haptics.play(kind)).toBe(true);
    await settle();
    expect(native.impact.mock.calls).toEqual([[{ style: 'LIGHT' }], [{ style: 'HEAVY' }]]);
    expect(native.notification.mock.calls).toEqual([[{ type: 'SUCCESS' }], [{ type: 'ERROR' }], [{ type: 'WARNING' }]]);
    expect(native.vibrate.mock.calls).toEqual([[{ duration: 300 }]]);
  });

  it('对照表里的字符串就是插件枚举的值', async () => {
    const real = await vi.importActual<typeof import('@capacitor/haptics')>('@capacitor/haptics');
    const styles: string[] = Object.values(real.ImpactStyle);
    const types: string[] = Object.values(real.NotificationType);
    for (const n of Object.values(HAPTIC_NATIVE)) {
      if (n.call === 'impact') expect(styles).toContain(n.style);
      if (n.call === 'notification') expect(types).toContain(n.type);
    }
  });

  it('原生壳里有 navigator.vibrate（Android）也只走插件，不重复震', async () => {
    stubShell('capacitor');
    expect(haptics.play('tap')).toBe(true);
    await settle();
    expect(native.impact).toHaveBeenCalledTimes(1);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('开关关闭、"减少动画"开启时不调插件；太密时只调一次', async () => {
    stubShell('capacitor');
    haptics.setEnabled(false);
    expect(haptics.play('tap')).toBe(false);
    haptics.setEnabled(true);
    reduce = true;
    expect(haptics.play('tap')).toBe(false);
    await settle();
    expect(native.impact).not.toHaveBeenCalled();
    reduce = false;
    expect(haptics.play('warn')).toBe(true);
    expect(haptics.play('warn')).toBe(false);
    await settle();
    expect(native.notification).toHaveBeenCalledTimes(1);
  });

  it('插件加载失败：不抛错，这一下和之后都退回 navigator.vibrate', async () => {
    stubShell('capacitor');
    native.importFails = true;
    expect(haptics.play('tap')).toBe(true);
    await settle();
    expect(native.impact).not.toHaveBeenCalled();
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERN.tap);
    expect(haptics.play('heavy')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERN.heavy);
  });

  it('插件加载失败且没有 navigator.vibrate（iOS）：静默不震，之后报告不支持', async () => {
    stubShell('capacitor');
    vi.stubGlobal('navigator', {});
    native.importFails = true;
    expect(() => haptics.play('tap')).not.toThrow();
    await settle();
    expect(haptics.supported).toBe(false);
    expect(haptics.play('heavy')).toBe(false);
  });

  it('原生侧没登记插件（调用被拒）：同样静默降级', async () => {
    stubShell('capacitor');
    native.impact.mockRejectedValue(new Error('"Haptics" plugin is not implemented on ios'));
    expect(haptics.play('tap')).toBe(true);
    await settle();
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERN.tap);
    expect(haptics.play('success')).toBe(true);
    await settle();
    expect(native.notification).not.toHaveBeenCalled();
  });

  it('等插件加载的时候开关被关掉：降级时也不震', async () => {
    stubShell('capacitor');
    native.importFails = true;
    haptics.reset();
    expect(haptics.play('tap')).toBe(true);
    haptics.setEnabled(false);
    vibrate.mockClear();
    await settle();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('Tauri 桌面壳不震，也不加载插件', async () => {
    stubShell('tauri');
    expect(haptics.supported).toBe(false);
    expect(haptics.play('tap')).toBe(false);
    await settle();
    expect(vibrate).not.toHaveBeenCalled();
    expect(native.impact).not.toHaveBeenCalled();
  });
});

describe('震动开关的存档', () => {
  it('默认开；旧存档没有这一项时按开处理；存了 false 保持 false', () => {
    expect(defaultSettings().haptics).toBe(true);
    expect(normalizeProfile({ settings: { sfx: 0.5 } }).settings.haptics).toBe(true);
    expect(normalizeProfile({ settings: { haptics: false } }).settings.haptics).toBe(false);
    expect(normalizeProfile({ settings: { haptics: true } }).settings.haptics).toBe(true);
  });
});
