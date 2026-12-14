import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultSettings, normalizeProfile } from '../../src/meta/profile';
import { HAPTIC_PATTERN, haptics } from '../../src/ui/haptics';

/** 测试环境是 node：补一个最小的 document / navigator，让"减少动画"和震动接口可控 */
let reduce = false;
let vibrate: ReturnType<typeof vi.fn>;

beforeEach(() => {
  reduce = false;
  vibrate = vi.fn(() => true);
  vi.stubGlobal('document', { documentElement: { classList: { contains: (c: string) => c === 'reduce-motion' && reduce } } });
  vi.stubGlobal('navigator', { vibrate });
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

describe('震动开关的存档', () => {
  it('默认开；旧存档没有这一项时按开处理；存了 false 保持 false', () => {
    expect(defaultSettings().haptics).toBe(true);
    expect(normalizeProfile({ settings: { sfx: 0.5 } }).settings.haptics).toBe(true);
    expect(normalizeProfile({ settings: { haptics: false } }).settings.haptics).toBe(false);
    expect(normalizeProfile({ settings: { haptics: true } }).settings.haptics).toBe(true);
  });
});
