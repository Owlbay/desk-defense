import { describe, expect, it } from 'vitest';

import { createWorld, type IWorld, type RunOptions, stateHash, TOWER_IDS, type TowerId } from '../../src/core';

const opts = (seed: string): RunOptions => ({
  mode: 'custom',
  map: 'ch1',
  difficulty: 'normal',
  seed,
  fixedLayout: true,
  custom: { startGold: 1_000_000 },
});

/** 每种塔放一座（挨着放，让相邻加成 / 组合技 / 光环都参与计算），返回 uid */
function placeAll(w: IWorld): Map<TowerId, number> {
  const g = w.state.grid;
  const out = new Map<TowerId, number>();
  let from = 0;
  for (const id of TOWER_IDS) {
    for (let i = from; i < g.cols * g.rows; i++) {
      const cx = i % g.cols;
      const cy = Math.floor(i / g.cols);
      if (!w.canPlace(id, cx, cy).ok) continue;
      expect(w.command({ type: 'place', tower: id, cx, cy }).ok).toBe(true);
      out.set(id, g.towerAt[i]);
      from = i + 1;
      break;
    }
  }
  expect(out.size).toBe(TOWER_IDS.length);
  return out;
}

/**
 * 塔的全部字段，用来确认预览没有留下任何痕迹。
 * 不比 prismMark：它是台灯分组的临时计数（每次分组 +1），原有的 getTowerInfo 查台灯时就会让它前进，不参与玩法和状态哈希。
 */
const dump = (w: IWorld): string =>
  JSON.stringify([...w.state.towers.values()], (k, v: unknown) => (k === 'def' || k === 'calcCovers' || k === 'prismMark' ? undefined : v));

describe('下一级数值预览（getTowerInfo next）', () => {
  it('预览值等于真的升一级之后的面板值', () => {
    const w = createWorld(opts('next-a'));
    const uids = placeAll(w);
    let shown = 0;
    for (const [id, uid] of uids) {
      for (;;) {
        const before = w.getTowerInfo(uid, { next: true });
        if (!before || before.upgradeCost === null || before.needsBranch) {
          // 满级 / 该选分支了：不给预览
          expect(before?.stats.some((s) => s.next !== undefined)).toBe(false);
          break;
        }
        expect(w.command({ type: 'upgrade', uid }).ok).toBe(true);
        const after = w.getTowerInfo(uid);
        const now = new Map(after?.stats.map((s) => [s.label, s.value]));
        for (const s of before.stats) {
          if (!now.has(s.label)) continue;
          expect(now.get(s.label), `${id} Lv${before.level} ${s.label}`).toBe(s.next ?? s.value);
          if (s.next !== undefined) shown++;
        }
      }
    }
    expect(shown).toBeGreaterThan(50);
  });

  it('默认不带 next 字段', () => {
    const w = createWorld(opts('next-b'));
    for (const uid of placeAll(w).values()) {
      expect(w.getTowerInfo(uid)?.stats.every((s) => !('next' in s))).toBe(true);
    }
  });

  it('预览不改对局状态：每步都查和从不查，状态哈希与塔字段完全一致', () => {
    const play = (peek: boolean): IWorld => {
      const w = createWorld(opts('next-c'));
      const uids = [...placeAll(w).values()];
      for (const uid of uids.slice(0, 6)) w.command({ type: 'upgrade', uid });
      for (let tick = 0; tick < 2400; tick++) {
        if (w.state.phase === 'build') w.command({ type: 'startWave' });
        if (peek) for (const uid of uids) w.getTowerInfo(uid, { next: true });
        else if (tick % 7 === 0) for (const uid of uids) w.getTowerInfo(uid);
        w.step();
      }
      return w;
    };
    const a = play(true);
    const b = play(false);
    expect(a.state.wave).toBeGreaterThan(1);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(dump(a)).toBe(dump(b));
  });

  it('单次预览前后塔字段逐项不变', () => {
    const w = createWorld(opts('next-d'));
    const uids = [...placeAll(w).values()];
    for (const uid of uids) w.getTowerInfo(uid); // 先让派生数值和台灯分组算好（原有行为）
    const before = dump(w);
    for (const uid of uids) w.getTowerInfo(uid, { next: true });
    expect(dump(w)).toBe(before);
  });
});
