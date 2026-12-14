import { describe, expect, it } from 'vitest';

import type { GameEvent } from '../../src/core/types';
import { EVENT_FEEDBACK, hapticFor, sfxFor } from '../../src/ui/eventFeedback';

type Type = GameEvent['type'];
const ev = <T extends Type>(e: Extract<GameEvent, { type: T }>): GameEvent => e;

/** 每种事件至少一个样例；有分支的（Boss / 非 Boss、手动 / 经验升级…）各给一个 */
const SAMPLES: Record<Type, GameEvent[]> = {
  place: [ev({ type: 'place', uid: 1, tower: 'pencil', cx: 1, cy: 1 })],
  sell: [ev({ type: 'sell', uid: 1, tower: 'pencil', cx: 1, cy: 1, refund: 30 })],
  levelUp: [
    ev({ type: 'levelUp', uid: 1, level: 2, tier: 1, tierChanged: false, byXp: false }),
    ev({ type: 'levelUp', uid: 1, level: 3, tier: 1, tierChanged: false, byXp: true }),
    ev({ type: 'levelUp', uid: 1, level: 4, tier: 2, tierChanged: true, byXp: true }),
  ],
  fire: [ev({ type: 'fire', uid: 1, tower: 'stapler', x: 0, y: 0, tx: 1, ty: 1 })],
  beam: [ev({ type: 'beam', uid: 1, x: 0, y: 0, tx: 1, ty: 1, color: 'warm', width: 3 })],
  prismLink: [ev({ type: 'prismLink', from: 1, to: 2, x: 0, y: 0, tx: 1, ty: 1 })],
  pulse: [ev({ type: 'pulse', x: 0, y: 0, r: 1, color: 'steel' })],
  sweep: [ev({ type: 'sweep', uid: 1, x: 0, y: 0, r0: 0, r1: 1, angle: 0, arc: 1 })],
  hit: [ev({ type: 'hit', enemyUid: 1, x: 0, y: 0, amount: 5, crit: false, kind: 'normal' })],
  immune: [ev({ type: 'immune', x: 0, y: 0 })],
  dodge: [ev({ type: 'dodge', x: 0, y: 0 })],
  heal: [ev({ type: 'heal', x: 0, y: 0, amount: 3 })],
  death: [
    ev({ type: 'death', enemyUid: 1, enemy: 'crumb', x: 0, y: 0, gold: 3, boss: false, elite: false }),
    ev({ type: 'death', enemyUid: 2, enemy: 'crumb', x: 0, y: 0, gold: 90, boss: true, elite: false }),
  ],
  split: [ev({ type: 'split', x: 0, y: 0, enemy: 'crumb' })],
  leak: [
    ev({ type: 'leak', enemy: 'crumb', lives: 9, lost: 1, stolenGold: 0 }),
    ev({ type: 'leak', enemy: 'crumb', lives: 10, lost: 0, stolenGold: 20 }),
  ],
  spawn: [ev({ type: 'spawn', enemyUid: 1, enemy: 'crumb', boss: false }), ev({ type: 'spawn', enemyUid: 2, enemy: 'crumb', boss: true })],
  bossSkill: [ev({ type: 'bossSkill', enemyUid: 1, skill: 'ring', x: 0, y: 0, r: 2 })],
  towerDisabled: [ev({ type: 'towerDisabled', uid: 1, until: 3 })],
  gold: [ev({ type: 'gold', amount: 5, reason: 'kill' }), ev({ type: 'gold', amount: 5, reason: 'interest' })],
  waveStart: [ev({ type: 'waveStart', wave: 3, tags: [] }), ev({ type: 'waveStart', wave: 10, tags: ['boss'] })],
  waveEnd: [ev({ type: 'waveEnd', wave: 3, bonus: 10, interest: 2, piggy: 0 })],
  perkOffer: [ev({ type: 'perkOffer', cards: [] })],
  perkChosen: [ev({ type: 'perkChosen', id: 'x' })],
  gameOver: [ev({ type: 'gameOver', won: true, wave: 20, score: 1 }), ev({ type: 'gameOver', won: false, wave: 4, score: 1 })],
  toast: [ev({ type: 'toast', text: 'hi', tone: 'info' })],
  swat: [ev({ type: 'swat', uid: 1, x: 0, y: 0, r: 1 })],
  chain: [ev({ type: 'chain', uid: 1, points: [] })],
  randomEvent: [
    ev({ type: 'randomEvent', uid: 1, id: 'x' as never, phase: 'warn', name: '', desc: '', tone: 'bad' }),
    ev({ type: 'randomEvent', uid: 1, id: 'x' as never, phase: 'end', name: '', desc: '', tone: 'bad' }),
  ],
  terrainChanged: [ev({ type: 'terrainChanged', reason: 'event' })],
  pickup: [
    ev({ type: 'pickup', uid: 1, kind: 'coin', x: 0, y: 0, phase: 'spawn' }),
    ev({ type: 'pickup', uid: 1, kind: 'crate', x: 0, y: 0, phase: 'collect' }),
  ],
  autoWave: [ev({ type: 'autoWave', secondsLeft: 1 })],
  towerMoved: [ev({ type: 'towerMoved', uid: 1, fromX: 0, fromY: 0, cx: 1, cy: 1 })],
  evolve: [ev({ type: 'evolve', uid: 1, stars: 1, mythic: false }), ev({ type: 'evolve', uid: 1, stars: 3, mythic: true })],
  towerAbility: [ev({ type: 'towerAbility', uid: 1, ability: 'x' })],
};

describe('事件 → 反馈对照表', () => {
  it('表里每个事件类型都有样例，样例也都在表里', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(Object.keys(EVENT_FEEDBACK).sort());
    for (const [type, list] of Object.entries(SAMPLES)) for (const e of list) expect(e.type).toBe(type);
  });

  it('「声音」「震动」两列和实现一致：标了 true 的至少有一个样例真的触发，false 的一个都不触发', () => {
    for (const type of Object.keys(EVENT_FEEDBACK) as Type[]) {
      const row = EVENT_FEEDBACK[type];
      expect(
        SAMPLES[type].some((e) => sfxFor(e) !== null),
        `${type} sound`,
      ).toBe(row.sound);
      expect(
        SAMPLES[type].some((e) => hapticFor(e) !== null),
        `${type} haptic`,
      ).toBe(row.haptic);
    }
  });

  it('每个事件至少有一路反馈', () => {
    for (const [type, row] of Object.entries(EVENT_FEEDBACK)) {
      expect(row.sound || row.board || row.ui || row.haptic, type).toBe(true);
    }
  });
});

describe('关键事件的声音和震动', () => {
  const one = (t: Type, i = 0): GameEvent => SAMPLES[t][i];

  it('清完一波：有专门的音效，不震', () => {
    expect(sfxFor(one('waveEnd'))).toEqual({ sfx: 'waveEnd' });
    expect(hapticFor(one('waveEnd'))).toBeNull();
  });

  it('Boss：开波是三声警报，登场是另一个音效 + 重震；普通怪出生没有反馈', () => {
    expect(sfxFor(one('waveStart', 1))?.sfx).toBe('bossWarn');
    expect(sfxFor(one('waveStart', 0))?.sfx).toBe('waveStart');
    expect(sfxFor(one('spawn', 1))?.sfx).toBe('bossSpawn');
    expect(hapticFor(one('spawn', 1))).toBe('heavy');
    expect(sfxFor(one('spawn', 0))).toBeNull();
    expect(hapticFor(one('spawn', 0))).toBeNull();
    expect(sfxFor(one('death', 1))?.sfx).toBe('bossDeath');
    expect(hapticFor(one('death', 1))).toBe('heavy');
    expect(hapticFor(one('death', 0))).toBeNull();
  });

  it('漏怪：真的扣了生命才震（偷钱怪不震），声音都有', () => {
    expect(sfxFor(one('leak', 0))?.sfx).toBe('leak');
    expect(hapticFor(one('leak', 0))).toBe('warn');
    expect(sfxFor(one('leak', 1))?.sfx).toBe('leak');
    expect(hapticFor(one('leak', 1))).toBeNull();
  });

  it('建造 / 出售轻震；手动升级和进阶是成功震，经验自动升级不震', () => {
    expect(hapticFor(one('place'))).toBe('tap');
    expect(hapticFor(one('sell'))).toBe('tap');
    expect(sfxFor(one('levelUp', 0))?.sfx).toBe('upgrade');
    expect(hapticFor(one('levelUp', 0))).toBe('success');
    expect(sfxFor(one('levelUp', 1))?.sfx).toBe('levelXp');
    expect(hapticFor(one('levelUp', 1))).toBeNull();
    expect(sfxFor(one('levelUp', 2))?.sfx).toBe('tierUp');
    expect(hapticFor(one('levelUp', 2))).toBe('success');
  });

  it('结算：胜负音效不同，都震', () => {
    expect(sfxFor(one('gameOver', 0))?.sfx).toBe('win');
    expect(sfxFor(one('gameOver', 1))?.sfx).toBe('lose');
    expect(hapticFor(one('gameOver', 0))).toBe('end');
    expect(hapticFor(one('gameOver', 1))).toBe('end');
  });

  it('战斗中的高频事件一律不震', () => {
    for (const t of ['fire', 'hit', 'beam', 'pulse', 'sweep', 'chain', 'gold', 'heal'] as const) {
      for (const e of SAMPLES[t]) expect(hapticFor(e), t).toBeNull();
    }
  });

  it('带变体的音效把变体带出去（开火的塔、事件好坏、倒计时秒数）', () => {
    expect(sfxFor(one('fire'))).toEqual({ sfx: 'fire', variant: 'stapler' });
    expect(sfxFor(one('randomEvent', 0))).toEqual({ sfx: 'eventWarn', variant: 'bad' });
    expect(sfxFor(one('randomEvent', 1))).toBeNull();
    expect(sfxFor(one('autoWave'))).toEqual({ sfx: 'countdown', variant: '1' });
    expect(sfxFor(one('pickup', 0))).toBeNull();
    expect(sfxFor(one('pickup', 1))?.sfx).toBe('crateOpen');
  });
});
