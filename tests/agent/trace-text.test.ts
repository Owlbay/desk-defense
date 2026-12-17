/**
 * 追踪记录里的固定写法（门控跳过原因、effect）要能被认回来：界面靠 parseSkipReason / parseEffect 把它们换成当前语言。
 * 引擎写进记录的句子本身不变（旧记录、其他测试都按原文识别）。
 */
import { describe, expect, it } from 'vitest';

import { effectSummary, parseEffect } from '../../src/agent/engine';
import { parseSkipReason, SKIP_ATTACKER_IDLE } from '../../src/agent/gating';
import { getLocale, setLocale, t } from '../../src/i18n';
import { effectText, skipText } from '../../src/ui/ai/trace-text';

describe('门控跳过原因', () => {
  it('每一种写法都认得出，数字原样带出', () => {
    expect(parseSkipReason('预算紧张：波次中的定期检查跳过')).toEqual({ code: 'budgetQuiet', params: {} });
    expect(parseSkipReason('没有可买的东西')).toEqual({ code: 'nothingToBuy', params: {} });
    expect(parseSkipReason('无可行动作（金币 12 < 最便宜动作 30）')).toEqual({ code: 'cantAfford', params: { gold: 12, min: 30 } });
    expect(parseSkipReason('无新可行动作（上次叫模型后只多了 0 金币）')).toEqual({ code: 'noNewGold', params: { gained: 0 } });
    expect(parseSkipReason('波次中省流跳过（金币 45 < 2×30）')).toEqual({ code: 'saverHold', params: { gold: 45, min: 30 } });
    expect(parseSkipReason(SKIP_ATTACKER_IDLE)).toEqual({ code: 'attackerIdle', params: {} });
    expect(parseSkipReason('别的版本写的原因')).toBeNull();
  });

  it('简体中文界面显示的和记录里的原文一字不差；其他语言不含中文原文', async () => {
    const before = getLocale();
    const raw = '无可行动作（金币 12 < 最便宜动作 30）';
    try {
      await setLocale('zh-CN');
      for (const s of [
        raw,
        '预算紧张：波次中的定期检查跳过',
        '没有可买的东西',
        '无新可行动作（上次叫模型后只多了 3 金币）',
        '波次中省流跳过（金币 45 < 2×30）',
      ])
        expect(skipText(s)).toBe(s);
      expect(effectText('金币 80→50 · 塔 3→4 · 生命 20→18')).toBe('金币 80→50 · 塔 3→4 · 生命 20→18');
      for (const l of ['en', 'ja', 'zh-TW'] as const) {
        await setLocale(l);
        expect(skipText(raw)).toBe(t('agent.skip.cantAfford', { gold: 12, min: 30 }));
        expect(skipText(raw)).not.toContain('无可行动作');
        expect(skipText(raw)).toContain('12');
        expect(effectText('金币 80→50 · 等级 +1')).not.toMatch(/金币|等级/);
      }
      expect(skipText('别的版本写的原因')).toBe('别的版本写的原因');
    } finally {
      await setLocale(before);
    }
  });
});

describe('effect 摘要', () => {
  const snap = { gold: 80, lives: 20, towers: 3, levels: 5, phase: 'build', wave: 2 };

  it('effectSummary 的每一项都拆得回来', () => {
    const s = effectSummary(snap, { gold: 50, lives: 18, towers: 4, levels: 6, phase: 'wave', wave: 3 });
    expect(s).toBe('金币 80→50 · 塔 3→4 · 生命 20→18 · 阶段 build→wave · 波次 2→3');
    expect(parseEffect(s)).toEqual([
      { k: 'gold', from: '80', to: '50' },
      { k: 'towers', from: '3', to: '4' },
      { k: 'lives', from: '20', to: '18' },
      { k: 'phase', from: 'build', to: 'wave' },
      { k: 'wave', from: '2', to: '3' },
    ]);
    expect(parseEffect(effectSummary(snap, { ...snap, levels: 7 }))).toEqual([{ k: 'levels', delta: '+2' }]);
    expect(parseEffect(effectSummary(snap, { ...snap, levels: 4 }))).toEqual([{ k: 'levels', delta: '-1' }]);
  });

  it('排队提示和认不出的片段', () => {
    expect(parseEffect('已排队，第 1234 帧落地')).toEqual([{ k: 'queued', tick: '1234' }]);
    expect(parseEffect('runner×6[tough], tank×2 +3s')).toEqual([{ k: 'raw', text: 'runner×6[tough], tank×2 +3s' }]);
  });
});
