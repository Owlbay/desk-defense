import { beforeAll, describe, expect, it } from 'vitest';

import { createWorld, type IWorld, type RunOptions, type SpecLine, type TowerInfo } from '../../src/core';
import { setLocale } from '../../src/i18n';
import { abilityStatus, nextSpecTrack, specView, specXpText } from '../../src/ui/hud/spec';

const opts = (gold: number): RunOptions => ({
  mode: 'custom',
  map: 'ch1',
  difficulty: 'normal',
  seed: 'spec-ui',
  skills: ['eraser_strike', 'bell', 'whiteout_zone'],
  fixedLayout: true,
  custom: { startGold: gold },
});

/** 放一座铅笔并升到传奇 A，返回 uid */
function legend(w: IWorld): number {
  expect(w.command({ type: 'place', tower: 'pencil', cx: 7, cy: 2 }).ok).toBe(true);
  const uid = [...w.state.towers.values()].find((t) => t.id === 'pencil')!.uid;
  for (let i = 0; i < 9; i++) w.command({ type: 'upgrade', uid, branch: 'A' });
  expect(w.getTowerInfo(uid)!.level).toBe(10);
  return uid;
}

const line = (o: Partial<SpecLine>): SpecLine => ({
  track: 0,
  kind: 'trait',
  name: '连射',
  desc: '说明',
  level: 0,
  max: 3,
  cost: 120,
  canAfford: true,
  ...o,
});

beforeAll(async () => {
  await setLocale('zh-CN');
});

describe('传奇专精显示逻辑', () => {
  it('按钮状态：可点 / 买不起 / 满级，价格与折扣写进提示', () => {
    const ok = specView(line({}));
    expect(ok.state).toBe('ok');
    expect(ok.label).toBe('特性一');
    expect(ok.price).toBe('120 金');
    expect(ok.title).toContain('下一级 120 金');

    const poor = specView(line({ canAfford: false, track: 1 }), 0.3);
    expect(poor.state).toBe('poor');
    expect(poor.label).toBe('特性二');
    expect(poor.title).toContain('−30%');
    expect(poor.title).toContain('金币不够');

    const max = specView(line({ level: 3, cost: null, track: 2, kind: 'ability' }));
    expect(max.state).toBe('max');
    expect(max.price).toBe('满级');
    expect(max.title).toContain('自动释放');
  });

  it('U 键选等级最低、没满的那条（同级按顺序）', () => {
    expect(nextSpecTrack(undefined)).toBeNull();
    expect(nextSpecTrack([line({ track: 0, level: 1 }), line({ track: 1, level: 0 }), line({ track: 2, level: 0 })])).toBe(1);
    expect(nextSpecTrack([line({ track: 0, level: 3, cost: null }), line({ track: 1, level: 2 }), line({ track: 2, level: 2 })])).toBe(1);
    expect(nextSpecTrack([0, 1, 2].map((k) => line({ track: k as 0 | 1 | 2, level: 3, cost: null })))).toBeNull();
  });

  it('神话能力冷却只读显示：未解锁不显示，冷却中按比例，充能制显示次数', () => {
    const ab: NonNullable<TowerInfo['ability']> = { id: 'x', name: 'x', desc: '', cd: 5, cdMax: 10, ready: false, target: 'none' };
    expect(abilityStatus(ab, 0)).toBeNull();
    const cooling = abilityStatus(ab, 1)!;
    expect(cooling.ready).toBe(false);
    expect(cooling.fill).toBeCloseTo(0.5);
    expect(cooling.text).toContain('5.0');
    expect(abilityStatus({ ...ab, cd: 0, ready: true }, 2)).toMatchObject({ ready: true, fill: 1 });
    expect(abilityStatus({ ...ab, ready: true, charges: 1, maxCharges: 1 }, 1)).toMatchObject({ ready: true, fill: 1 });
  });

  it('与核心的 TowerInfo 对得上：点专精后等级、形态、U 键顺序随之变化', () => {
    const w = createWorld(opts(100000));
    const uid = legend(w);
    let info = w.getTowerInfo(uid)!;
    expect(info.spec?.map((l) => l.kind)).toEqual(['trait', 'trait', 'ability']);
    expect(nextSpecTrack(info.spec)).toBe(0);
    for (const l of info.spec!) expect(specView(l, info.evolveDiscount).state).toBe('ok');
    expect(specXpText(info, false)).toMatch(/专精折扣|已满/);

    // 先点神话能力：直接变身神话，能力自动释放（冷却条可见）
    expect(w.command({ type: 'specialize', uid, track: 2 }).ok).toBe(true);
    info = w.getTowerInfo(uid)!;
    expect(info.tier).toBe(5);
    expect(info.spec![2].level).toBe(1);
    expect(abilityStatus(info.ability, info.spec![2].level)).not.toBeNull();
    expect(nextSpecTrack(info.spec)).toBe(0);

    // 特性一点满：按钮变成「满级」，U 键改点特性二
    for (let i = 0; i < 3; i++) expect(w.command({ type: 'specialize', uid, track: 0 }).ok).toBe(true);
    info = w.getTowerInfo(uid)!;
    expect(specView(info.spec![0]).state).toBe('max');
    expect(nextSpecTrack(info.spec)).toBe(1);
  });

  it('金币不够时按钮是「买不起」', () => {
    const w = createWorld(opts(100000));
    const uid = legend(w);
    (w.state as { gold: number }).gold = 0;
    const info = w.getTowerInfo(uid)!;
    for (const l of info.spec!) expect(specView(l).state).toBe('poor');
  });
});
