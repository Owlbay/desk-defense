/**
 * 传奇专精（取代 ★1～★3）在 AI 参战里的用法：act 的 specialize、旧 evolve / tower_ability 的兼容、
 * 观测里的专精行、规划器 upgrade_best 点专精。
 */
import { describe, expect, it } from 'vitest';

import { compactObservation } from '../../src/agent/compact';
import { McpGameServer } from '../../src/agent/mcp';
import { Planner } from '../../src/agent/planner';
import { executeTool, SLIM_TOOLS, validateAgainst } from '../../src/agent/tools';
import { createWorld, type IWorld, type RunOptions } from '../../src/core';

const OPTS: RunOptions = {
  mode: 'custom',
  map: 'ch1',
  difficulty: 'normal',
  seed: 'spec-test',
  skills: ['eraser_strike', 'bell', 'whiteout_zone'],
  pure: true,
  autoWave: false,
  custom: { lives: 100, startGold: 1e5, interestCap: 0, eventRate: 0 },
};

/** 在路线旁放一座铅笔直接升到 Lv10（分支 A） */
function legend(w: IWorld): number {
  const path = w.currentPaths()[0];
  for (const c of path.slice(3))
    for (const [x, y] of [
      [c.x + 1, c.y],
      [c.x - 1, c.y],
      [c.x, c.y + 1],
      [c.x, c.y - 1],
    ]) {
      if (!w.canPlace('pencil', x, y).ok) continue;
      const pv = w.previewPath('pencil', x, y);
      if (!pv || pv.some((p) => !p.length)) continue;
      w.command({ type: 'place', tower: 'pencil', cx: x, cy: y });
      const uid = [...w.state.towers.keys()].pop()!;
      for (let l = 1; l < 10; l++) expect(w.command({ type: 'upgrade', uid, branch: l === 9 ? 'A' : undefined }).ok).toBe(true);
      return uid;
    }
  throw new Error('no cell');
}

describe('legend specializations (agent)', () => {
  it('act specialize buys one level of the chosen track; old evolve = lowest track', () => {
    const w = createWorld(OPTS);
    const uid = legend(w);
    const ctx = { world: w, role: 'player' as const };
    const r = executeTool(ctx, 'act', { actions: [{ do: 'specialize', uid, track: 2 }] });
    expect(r.ok).toBe(true);
    expect(r.text).toMatch(new RegExp(`OK #${uid} spec 0/0/1`));
    expect(w.state.towers.get(uid)!.spec).toEqual([0, 0, 1]);
    // 旧名字 evolve：点等级最低的线（特性一）
    const r2 = executeTool(ctx, 'act', { actions: [{ do: 'evolve', uid }] });
    expect(r2.ok).toBe(true);
    expect(w.state.towers.get(uid)!.spec).toEqual([1, 0, 1]);
    // 坏 track 被拒（不是 schema 错，是参数错）
    expect(executeTool(ctx, 'act', { actions: [{ do: 'specialize', uid, track: 7 }] }).text).toMatch(/track must be/);
  });

  it('tower_ability is a harmless NOOP that explains auto-cast, and is gone from the model schema', () => {
    const w = createWorld(OPTS);
    const uid = legend(w);
    const r = executeTool({ world: w, role: 'player' }, 'act', { actions: [{ do: 'tower_ability', uid, x: 3, y: 3 }] });
    expect(r.text).toMatch(/NOOP .*automatically/);
    expect(r.endTurn).toBe(true);
    const schema = JSON.stringify(SLIM_TOOLS[0].input_schema);
    expect(schema).not.toMatch(/tower_ability|"evolve"|target_uid/);
    expect(schema).toMatch(/specialize/);
    expect(validateAgainst(SLIM_TOOLS[0].input_schema, { actions: [{ do: 'specialize', uid: 1, track: 0 }] })).toEqual([]);
    // 旧细粒度工具
    expect(executeTool({ world: w, role: 'player' }, 'tower_ability', { uid }).text).toMatch(/automatically/);
    expect(executeTool({ world: w, role: 'player' }, 'specialize_tower', { uid, track: 1 }).ok).toBe(true);
    expect(w.state.towers.get(uid)!.spec).toEqual([0, 1, 0]);
  });

  it('MCP lists specialize_tower (not evolve / tower_ability) but still answers the old names', () => {
    const m = new McpGameServer();
    const names = m.listTools().map((t) => t.name);
    expect(names).toContain('specialize_tower');
    expect(names).not.toContain('tower_ability');
    expect(names).not.toContain('evolve_tower');
    const sid = /session_id: (\S+)/.exec(m.callTool('new_game', { include_rules: false }).content[0].text)![1];
    const r = m.callTool('act', { session_id: sid, actions: [{ do: 'tower_ability', uid: 1 }] });
    expect(r.content[0].text).toMatch(/automatically/);
    expect(m.callTool('tower_ability', { session_id: sid, uid: 1 }).content[0].text).toMatch(/automatically/);
  });

  it('compact tower line shows spec levels and next spec costs', () => {
    const w = createWorld(OPTS);
    const uid = legend(w);
    w.command({ type: 'specialize', uid, track: 2 });
    const line = compactObservation(w).T!.find((l) => l.startsWith(`#${uid} `))!;
    expect(line).toMatch(/ s0\/0\/1 \$\d+\/\d+\/\d+/);
    expect(line).not.toMatch(/★|ev\d|ab[R\d]/);
  });

  it('upgrade_best spends on specializations of a Lv10 tower (ability track first)', () => {
    const w = createWorld(OPTS);
    const uid = legend(w);
    const p = new Planner(w, (c) => w.command(c));
    // 只有 1 座塔时 dps 口径会先建议买新塔（不饿死棋盘），这里用 coverage 口径直接看专精的选择
    const o = p.upgradeBest(1, 'coverage');
    expect(o.done).toBe(1);
    expect(o.text).toMatch(new RegExp(`#${uid} pencil →s0/0/1`));
    // 点满 9 级后不再有专精可买
    const o2 = p.upgradeBest(10, 'coverage');
    expect(o2.done).toBeGreaterThan(0);
    const t = w.state.towers.get(uid)!;
    expect(t.spec.reduce((a, b) => a + b, 0)).toBeGreaterThan(1);
  });
});
