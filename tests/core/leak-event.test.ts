import { describe, expect, it } from 'vitest';

import { createWorld, type GameEvent, type RunOptions, type World } from '../../src/core';

const opts: RunOptions = {
  mode: 'custom',
  map: 'ch1',
  difficulty: 'normal',
  seed: 'leak-event',
  fixedLayout: true,
  custom: { lives: 50, startGold: 0, eventRate: 0 },
};

describe('leak event', () => {
  it('lost = 本次扣掉的生命，lives = 扣完后剩下的生命', () => {
    const w = createWorld(opts) as World;
    w.command({ type: 'startWave' });
    let before = w.state.lives;
    const leaks: Extract<GameEvent, { type: 'leak' }>[] = [];
    for (let i = 0; i < 60 * 120 && leaks.length < 3; i++) {
      w.step();
      for (const e of w.drainEvents()) {
        if (e.type !== 'leak') continue;
        expect(e.lost).toBe(before - e.lives);
        before = e.lives;
        leaks.push(e);
      }
    }
    expect(leaks.length).toBeGreaterThan(0);
    expect(leaks[0].lost).toBeGreaterThan(0);
    // 剩余生命远大于单次扣血：两者不能混用
    expect(leaks[0].lives).toBeGreaterThan(leaks[0].lost);
  });
});
