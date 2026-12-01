/**
 * 塔的性价比基准（文档 02 §3 "平衡靠模拟脚本验证"）
 *
 *   npx vite-node scripts/bench.ts -- [--waves 35] [--budget 600] [--seeds 3] [--maps ch1,ch2,ch3] [--only solo|support|branch|mythic|prism] [--towers pencil,glue]
 *
 * 1) 单塔性价比：完整蛇形迷宫（墙免费），用同样的金币只买某一种塔放在最佳位置，不升级（经验照常），
 *    无限生命跑若干波，比较"打掉的敌人总生命 / 金币"。
 * 2) 辅助塔：同样金币的 一半铅笔 + 一半辅助塔，对比 全部铅笔。
 * 3) 传奇分支：每种塔 3 座直接升到 Lv10 的 A / B 分支（配 8 座 Lv5 铅笔打底），比较 25～40 波这些塔的输出与漏怪。
 * 4) 神话（文档 11 §5）：同样的布置但 3 座塔专精点满（3/3/3；苍蝇拍：1 座，配 8 座 Lv5 订书机），只有第一座的神话能力自动释放（其余压住冷却），统计 40～52 波：
 *    A / B 的"打掉的生命占比"之比（目标 ±15%），以及能力单次释放的价值 ÷ 大橡皮单次释放的价值（目标 1～1.5）。
 *    价值 = 开 / 关能力（或大橡皮）两局的漏掉生命之差 ÷ 释放次数。
 * 5) 台灯联动（文档 02 §2.5）：同样的位置（挨在一起），联动开 / 关（LAMP.link = 0）对比 Boss 波与普通波的输出；
 *    再拿 10 座激光笔（不限座数的大组）与同样金币的传奇 A 铅笔 / 尺子比较。单塔性价比里的"孤灯"用 --patch '{"lamp.link":0}' 跑 solo。
 */
import { ABILITY_FX, SPEC } from '../src/config/evolution';
import { BRANCH, LAMP, SWATTER, TOWERS } from '../src/config/towers';
import { type Branch, createWorld, type IWorld, type MapId, type TowerId } from '../src/core';
import { airSamples, coverage, groundSamples, planMaze, targetCells } from './bots/maze';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const arg = (n: string, d: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const WAVES = Number(arg('waves', '35'));
const BUDGET = Number(arg('budget', '600'));
const SEEDS = Number(arg('seeds', '3'));
const MAPS = arg('maps', 'ch1,ch2,ch3').split(',') as MapId[];
const ATTACKERS: TowerId[] = ['pencil', 'stapler', 'glue', 'lamp', 'compass', 'eraser', 'ruler', 'pen'];
/** 传奇 / 神话对比的塔（苍蝇拍只打空中，不参加单塔性价比） */
const LEGENDS: TowerId[] = [...ATTACKERS, 'swatter', 'calculator', 'piggy'];

// --patch '{"branch.glue.B.dps":8,"fx.pencil_b.mul":2}'：运行时临时改配置（branch / swatter / fx / spec / towers），不写文件
const patchArg = arg('patch', '{}') === '{}' ? '' : arg('patch', '');
if (patchArg) {
  const roots: Record<string, unknown> = { branch: BRANCH, swatter: SWATTER, fx: ABILITY_FX, spec: SPEC, towers: TOWERS, lamp: LAMP };
  for (const [path, v] of Object.entries(JSON.parse(patchArg) as Record<string, number>)) {
    const parts = path.split('.');
    let o = roots[parts[0]] as Record<string, unknown>;
    for (const k of parts.slice(1, -1)) o = o[k] as Record<string, unknown>;
    if (!o || !(parts[parts.length - 1] in o)) throw new Error(`bad patch path ${path}`);
    o[parts[parts.length - 1]] = v;
  }
}

function world(map: MapId, seed: string, skills: 'eraser_strike'[] = []): IWorld {
  // 对比塔的输出：手动开波、关闭随机事件、固定杂物布局（文档 09 的动态因素会干扰对比）
  return createWorld({
    mode: 'custom',
    map,
    difficulty: 'normal',
    seed,
    skills,
    pure: true,
    autoWave: false,
    fixedLayout: true,
    custom: { lives: 1e6, startGold: 1e6, interestCap: 0, eventRate: 0 },
  });
}

function buildMaze(w: IWorld): void {
  const plan = planMaze(w);
  const g = w.state.grid;
  for (const i of plan.all) w.command({ type: 'place', tower: 'wall', cx: i % g.cols, cy: Math.floor(i / g.cols) });
}

/** 在迷宫墙上挑最好的位置换成塔；near = 只挑离已放的同类塔 LAMP.link 格以内的位置（台灯联动成组） */
function placeBest(w: IWorld, id: TowerId, n: number, near = false): number[] {
  const g = w.state.grid;
  const scratch = new Float32Array(g.cols * g.rows);
  const plan = planMaze(w);
  const gs = groundSamples(w, targetCells(w, plan, 99, scratch), scratch);
  const as = airSamples(w);
  const d = TOWERS[id];
  const uids: number[] = [];
  for (let k = 0; k < n; k++) {
    let best = -1;
    let bv = -1;
    for (const i of plan.all) {
      const t = w.state.towers.get(g.towerAt[i]);
      if (!t || t.id !== 'wall') continue;
      const cx = i % g.cols;
      const cy = Math.floor(i / g.cols);
      if (near && uids.length) {
        let ok = false;
        for (const u of uids) {
          const o = w.state.towers.get(u)!;
          if ((o.cx - cx) ** 2 + (o.cy - cy) ** 2 <= LAMP.link * LAMP.link) ok = true;
        }
        if (!ok) continue;
      }
      let v = d.hitsGround ? coverage(cx, cy, d.range, d.inner ?? 0, gs) : 0;
      if (d.hitsAir) v += 0.3 * coverage(cx, cy, d.range, 0, as);
      if (id === 'calculator') {
        v = 0;
        for (const o of w.state.towers.values()) if (o.id !== 'wall' && (o.cx - cx) ** 2 + (o.cy - cy) ** 2 <= 4) v++;
      }
      if (v > bv) {
        bv = v;
        best = i;
      }
    }
    if (best < 0) break;
    const cx = best % g.cols;
    const cy = Math.floor(best / g.cols);
    w.command({ type: 'sell', uid: g.towerAt[best] });
    if (!w.command({ type: 'place', tower: id, cx, cy }).ok) break;
    uids.push(g.towerAt[best]);
  }
  return uids;
}

interface RunOut {
  hpRemoved: number;
  hpSpawned: number;
  leaks: number;
  dmgBy: Map<number, number>;
}

function runWaves(w: IWorld, from: number, to: number, onWave?: (wave: number) => void): RunOut {
  const s = w.state;
  let hpSpawned = 0;
  let leaks = 0;
  const dmg0 = new Map<number, number>();
  for (let guard = 0; guard < 60 * 60 * 60 * 2; guard++) {
    if (s.phase === 'perk') {
      // 只选不影响战斗的增益，避免干扰对比
      const neutral = ['pocketmoney', 'earlybird', 'thickcover', 'safe', 'quickreview', 'compound', 'tradein', 'pocket'];
      const c = s.perkChoices!.find((x) => neutral.includes(x.id)) ?? s.perkChoices!.find((x) => !x.needsTower)!;
      w.command({ type: 'choosePerk', id: c.id });
      continue;
    }
    if (s.phase === 'build') {
      if (s.wave === from - 1) for (const t of s.towers.values()) dmg0.set(t.uid, t.damage);
      if (s.wave >= to) break;
      onWave?.(s.wave + 1);
      w.command({ type: 'startWave' });
    }
    w.step();
    for (const ev of w.drainEvents()) {
      if (s.wave < from) continue;
      if (ev.type === 'spawn') {
        const e = s.enemies.find((x) => x.uid === ev.enemyUid);
        if (e) hpSpawned += e.maxHp + e.maxShield;
      } else if (ev.type === 'leak') leaks++;
    }
  }
  const dmgBy = new Map<number, number>();
  let hpRemoved = 0;
  for (const t of s.towers.values()) {
    const d = t.damage - (dmg0.get(t.uid) ?? 0);
    dmgBy.set(t.uid, d);
    hpRemoved += d;
  }
  return { hpRemoved, hpSpawned, leaks, dmgBy };
}

function pad(s: string | number, n: number): string {
  return String(s).padStart(n);
}

function soloBench(): void {
  console.log(`\n## 1) 单塔性价比：预算 ${BUDGET} 金币只买一种塔（不升级），第 1～${WAVES} 波，无限生命`);
  console.log(`${'塔'.padEnd(10)}${pad('数量', 6)}${pad('打掉生命', 12)}${pad('每金币', 9)}${pad('漏怪', 7)}${pad('平均等级', 9)}`);
  const rows: { id: TowerId; per: number }[] = [];
  for (const id of ATTACKERS) {
    let removed = 0;
    let leaks = 0;
    let lv = 0;
    let n = 0;
    let runs = 0;
    for (const map of MAPS)
      for (let k = 0; k < SEEDS; k++) {
        const w = world(map, `bench-${map}-${k}`);
        buildMaze(w);
        const count = Math.floor(BUDGET / TOWERS[id].cost);
        const uids = placeBest(w, id, count);
        const r = runWaves(w, 1, WAVES);
        removed += r.hpRemoved;
        leaks += r.leaks;
        n += uids.length;
        lv += uids.reduce((a, u) => a + (w.state.towers.get(u)?.level ?? 0), 0) / Math.max(1, uids.length);
        runs++;
      }
    const per = removed / runs / BUDGET;
    rows.push({ id, per });
    console.log(
      `${(TOWERS[id].name + '(' + id + ')').padEnd(10)}${pad(Math.round(n / runs), 6)}${pad(Math.round(removed / runs), 12)}${pad(per.toFixed(1), 9)}${pad(Math.round(leaks / runs), 7)}${pad((lv / runs).toFixed(1), 9)}`,
    );
  }
  const med = rows.map((r) => r.per).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  console.log(`  相对中位数：${rows.map((r) => `${r.id} ${(r.per / med).toFixed(2)}`).join(' · ')}`);
}

function supportBench(): void {
  console.log(`\n## 2) 辅助塔：${BUDGET / 2} 金币铅笔 + ${BUDGET / 2} 金币辅助塔 vs ${BUDGET} 金币全铅笔（第 1～${WAVES} 波）`);
  for (const id of ['pencil', 'glue', 'eraser', 'lamp', 'stapler', 'compass', 'pen', 'ruler', 'calculator'] as TowerId[]) {
    let removed = 0;
    let leaks = 0;
    let runs = 0;
    for (const map of MAPS)
      for (let k = 0; k < SEEDS; k++) {
        const w = world(map, `bench-${map}-${k}`);
        buildMaze(w);
        placeBest(w, 'pencil', Math.floor(BUDGET / 2 / TOWERS.pencil.cost));
        placeBest(w, id, Math.max(1, Math.floor(BUDGET / 2 / TOWERS[id].cost)));
        const r = runWaves(w, 1, WAVES);
        removed += r.hpRemoved;
        leaks += r.leaks;
        runs++;
      }
    console.log(
      `  铅笔 + ${TOWERS[id].name.padEnd(5)} 打掉生命 ${pad(Math.round(removed / runs), 8)}  漏怪 ${pad(Math.round(leaks / runs), 5)}`,
    );
  }
}

function branchBench(): void {
  const from = 25;
  const to = Math.max(WAVES, 40);
  console.log(`\n## 3) 传奇分支：3 座 Lv10（A / B）+ 8 座 Lv5 铅笔打底，统计第 ${from}～${to} 波`);
  const onlyB = arg('towers', '');
  for (const id of LEGENDS.filter((x) => x !== 'piggy')) {
    if (onlyB && !onlyB.split(',').includes(id)) continue;
    const out: Record<Branch, { dmg: number; leaks: number; base: number }> = {
      A: { dmg: 0, leaks: 0, base: 0 },
      B: { dmg: 0, leaks: 0, base: 0 },
    };
    for (const br of ['A', 'B'] as Branch[]) {
      for (const map of MAPS)
        for (let k = 0; k < SEEDS; k++) {
          const w = world(map, `branch-${map}-${k}`);
          buildMaze(w);
          const base = placeBest(w, 'pencil', 8);
          for (const u of base) for (let l = 1; l < 5; l++) w.command({ type: 'upgrade', uid: u });
          const uids = placeBest(w, id, 3);
          for (const u of uids) for (let l = 1; l < 10; l++) w.command({ type: 'upgrade', uid: u, branch: br });
          const r = runWaves(w, from, to);
          out[br].dmg += uids.reduce((a, u) => a + (r.dmgBy.get(u) ?? 0), 0);
          out[br].base += base.reduce((a, u) => a + (r.dmgBy.get(u) ?? 0), 0);
          out[br].leaks += r.leaks;
        }
    }
    const n = MAPS.length * SEEDS;
    const d = TOWERS[id];
    console.log(
      `  ${(d.name + '(' + id + ')').padEnd(12)} A·${d.A.name.padEnd(6)} 本塔 ${pad(Math.round(out.A.dmg / n), 8)} 铅笔 ${pad(Math.round(out.A.base / n), 8)} 漏 ${pad(Math.round(out.A.leaks / n), 4)} | B·${d.B.name.padEnd(5)} 本塔 ${pad(Math.round(out.B.dmg / n), 8)} 铅笔 ${pad(Math.round(out.B.base / n), 8)} 漏 ${pad(Math.round(out.B.leaks / n), 4)}  B/A 总 ${((out.B.dmg + out.B.base) / Math.max(1, out.A.dmg + out.A.base)).toFixed(2)}`,
    );
  }
}

interface MythOut {
  spawned: number;
  leaked: number;
  casts: number;
}

/** 跑第 1～to 波，统计 from 起的出怪生命、漏掉的生命（漏怪时的剩余生命 + 护盾）、释放次数；cast 每 20 步调用一次 */
function mythRun(w: IWorld, from: number, to: number, cast?: () => void, each?: () => void): MythOut {
  const s = w.state;
  const out: MythOut = { spawned: 0, leaked: 0, casts: 0 };
  const last = new Map<number, { id: string; hp: number }>();
  for (let step = 0; step < 60 * 60 * 60 * 2; step++) {
    if (s.phase === 'perk') {
      const neutral = ['pocketmoney', 'earlybird', 'thickcover', 'safe', 'quickreview', 'compound', 'tradein', 'pocket'];
      const c = s.perkChoices!.find((x) => neutral.includes(x.id)) ?? s.perkChoices!.find((x) => !x.needsTower)!;
      w.command({ type: 'choosePerk', id: c.id });
      continue;
    }
    if (s.phase === 'build') {
      if (s.wave >= to) break;
      w.command({ type: 'startWave' });
    }
    if (cast && s.wave >= from && step % 20 === 0) cast();
    each?.();
    last.clear();
    for (const e of s.enemies) last.set(e.uid, { id: e.id, hp: e.hp + e.shield });
    w.step();
    const alive = new Set(s.enemies.map((e) => e.uid));
    for (const ev of w.drainEvents()) {
      if (s.wave < from) continue;
      if (ev.type === 'spawn') {
        const e = s.enemies.find((x) => x.uid === ev.enemyUid);
        if (e) out.spawned += e.maxHp + e.maxShield;
      } else if (ev.type === 'leak') {
        for (const [uid, v] of last) {
          if (alive.has(uid) || v.id !== ev.enemy || v.hp <= 0) continue;
          out.leaked += v.hp;
          last.delete(uid);
          break;
        }
      } else if (ev.type === 'towerAbility' || (ev.type === 'skill' && ev.skill === 'eraser_strike')) out.casts++;
    }
  }
  return out;
}

function mythicBench(): void {
  const from = 40;
  const to = 52;
  console.log(`\n## 4) 神话：3 座专精 3/3/3（A / B，能力自动释放）+ 8 座 Lv5 铅笔，统计第 ${from}～${to} 波`);
  console.log(
    '   打掉占比 = 1 − 漏掉生命 / 出怪生命；能力价值 = (关能力漏掉 − 开能力漏掉) / 次数（只有 1 座塔放能力），与同布置下"大橡皮"的同一指标相比',
  );
  const setup = (id: TowerId, br: Branch, map: MapId, seed: string, skills: 'eraser_strike'[] = []): IWorld => {
    const w = world(map, seed, skills);
    buildMaze(w);
    // 苍蝇拍：打底换成只打地面的订书机、只放 1 座，否则飞行敌人全被打光，防空能力没有可衡量的价值
    const air = id === 'swatter';
    const base = placeBest(w, air ? 'stapler' : 'pencil', 8);
    for (const u of base) for (let l = 1; l < 5; l++) w.command({ type: 'upgrade', uid: u });
    for (const u of placeBest(w, id, air ? 1 : 3)) {
      for (let l = 1; l < 10; l++) w.command({ type: 'upgrade', uid: u, branch: br });
      for (let lv = 0; lv < 3; lv++) for (const track of [0, 1, 2] as const) w.command({ type: 'specialize', uid: u, track });
    }
    return w;
  };
  // 神话能力在 core 里自动释放。只让第一座放（另外两座压住冷却 / 充能）：三座同时放会互相重叠（全场定身、白昼……），
  // 每次释放的价值就被低估了；大橡皮也只有一个施法者。keep = 0：全部压住（"关能力"对照）
  const suppress = (w: IWorld, keep: number) => {
    const myth = [...w.state.towers.values()].filter((t) => t.spec[2] >= 1).slice(keep);
    return () => {
      for (const t of myth) {
        t.abilityCd = 1e9;
        t.abilityCharges = 0;
      }
    };
  };
  const eraserCaster = (w: IWorld) => () => {
    const sk = w.state.skills.find((k) => k.id === 'eraser_strike');
    if (!sk || sk.cd > 0 || w.state.enemies.length < 3) return;
    let best: { x: number; y: number; v: number } | null = null;
    for (const a of w.state.enemies) {
      let v = 0;
      for (const b of w.state.enemies) if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= 2.25) v += b.hp + b.shield;
      if (!best || v > best.v) best = { x: a.x, y: a.y, v };
    }
    if (best) w.command({ type: 'cast', skill: 'eraser_strike', x: best.x, y: best.y });
  };
  const ratios: number[] = [];
  const values: string[] = [];
  const eraserVals: number[] = [];
  const only = arg('towers', '');
  for (const id of LEGENDS) {
    if (only && !only.split(',').includes(id)) continue;
    const r: Record<Branch, { on: MythOut; off: MythOut; er: MythOut }> = {} as never;
    for (const br of ['A', 'B'] as Branch[]) {
      const acc = {
        on: { spawned: 0, leaked: 0, casts: 0 },
        off: { spawned: 0, leaked: 0, casts: 0 },
        er: { spawned: 0, leaked: 0, casts: 0 },
      };
      const add = (a: MythOut, b: MythOut) => {
        a.spawned += b.spawned;
        a.leaked += b.leaked;
        a.casts += b.casts;
      };
      for (const map of MAPS)
        for (let k = 0; k < SEEDS; k++) {
          const seed = `myth-${map}-${k}`;
          const w1 = setup(id, br, map, seed);
          add(acc.on, mythRun(w1, from, to, undefined, suppress(w1, 1)));
          const w2 = setup(id, br, map, seed);
          add(acc.off, mythRun(w2, from, to, undefined, suppress(w2, 0)));
          const w3 = setup(id, br, map, seed, ['eraser_strike']);
          add(acc.er, mythRun(w3, from, to, eraserCaster(w3), suppress(w3, 0)));
        }
      r[br] = acc;
    }
    const kill = (o: MythOut) => 1 - o.leaked / Math.max(1, o.spawned);
    const val = (o: MythOut, off: MythOut) => (off.leaked - o.leaked) / Math.max(1, o.casts);
    const ratio = kill(r.B.on) / Math.max(1e-9, kill(r.A.on));
    ratios.push(ratio);
    const d = TOWERS[id];
    const line = (br: Branch) => {
      const o = r[br];
      const ev = val(o.er, o.off);
      const av = val(o.on, o.off);
      values.push(`${id}_${br.toLowerCase()} ${ev > 0 ? (av / ev).toFixed(2) : '—'}`);
      eraserVals.push(ev);
      return `${br} 打掉 ${(kill(o.on) * 100).toFixed(1)}%（关能力 ${(kill(o.off) * 100).toFixed(1)}%）能力 ${pad((o.on.casts / (MAPS.length * SEEDS)).toFixed(1), 4)} 次/局 价值×大橡皮 ${ev > 0 ? (av / ev).toFixed(2) : '—'}`;
    };
    console.log(`  ${(d.name + '(' + id + ')').padEnd(12)} ${line('A')} | ${line('B')} | B/A ${ratio.toFixed(2)}`);
  }
  const off = ratios.filter((x) => Math.abs(x - 1) > 0.15).length;
  console.log(
    `  B/A 超出 ±15% 的塔：${off} 个；大橡皮每次少漏 ${Math.round(eraserVals.reduce((a, b) => a + b, 0) / Math.max(1, eraserVals.length))} 生命`,
  );
}

interface SplitOut {
  boss: number;
  normal: number;
  leakBoss: number;
  leakNormal: number;
  size: number;
  spawned: number;
  leaked: number;
}

/** 跑第 1～to 波，统计 from 起"这组塔"在 Boss 波 / 普通波的输出，以及漏怪数 */
function splitRun(w: IWorld, uids: number[], from: number, to: number): SplitOut {
  const s = w.state;
  const out: SplitOut = { boss: 0, normal: 0, leakBoss: 0, leakNormal: 0, size: 0, spawned: 0, leaked: 0 };
  const last = new Map<number, { id: string; hp: number }>();
  let boss = false;
  let d0 = 0;
  const sum = () => uids.reduce((a, u) => a + (s.towers.get(u)?.damage ?? 0), 0);
  let sizeN = 0;
  for (let guard = 0; guard < 60 * 60 * 60 * 2; guard++) {
    if (s.phase === 'perk') {
      const neutral = ['pocketmoney', 'earlybird', 'thickcover', 'safe', 'quickreview', 'compound', 'tradein', 'pocket'];
      const c = s.perkChoices!.find((x) => neutral.includes(x.id)) ?? s.perkChoices!.find((x) => !x.needsTower)!;
      w.command({ type: 'choosePerk', id: c.id });
      continue;
    }
    if (s.phase === 'build') {
      if (s.wave >= to) break;
      w.command({ type: 'startWave' });
    }
    last.clear();
    for (const e of s.enemies) last.set(e.uid, { id: e.id, hp: e.hp + e.shield });
    w.step();
    if (guard % 60 === 0 && s.wave >= from) {
      let m = 0;
      for (const u of uids) m = Math.max(m, s.towers.get(u)?.prismSize ?? 1);
      out.size += m;
      sizeN++;
    }
    for (const ev of w.drainEvents()) {
      if (ev.type === 'waveStart') {
        boss = ev.tags.includes('boss');
        d0 = sum();
      } else if (ev.type === 'waveEnd' && ev.wave >= from) {
        const d = sum() - d0;
        if (boss) out.boss += d;
        else out.normal += d;
      } else if (ev.type === 'spawn' && s.wave >= from) {
        const e = s.enemies.find((x) => x.uid === ev.enemyUid);
        if (e) out.spawned += e.maxHp + e.maxShield;
      } else if (ev.type === 'leak' && s.wave >= from) {
        if (boss) out.leakBoss++;
        else out.leakNormal++;
        for (const [uid, v] of last) {
          if (s.enemies.some((x) => x.uid === uid) || v.id !== ev.enemy || v.hp <= 0) continue;
          out.leaked += v.hp;
          last.delete(uid);
          break;
        }
      }
    }
  }
  out.size /= Math.max(1, sizeN);
  return out;
}

function prismBench(): void {
  const from = 20;
  const to = Math.max(WAVES, 40);
  console.log(`\n## 5) 台灯联动：8 座 Lv5 铅笔打底 + 一组挨在一起的塔，统计第 ${from}～${to} 波 Boss 波 / 普通波的输出（伤害 / 投入金币）`);
  const link0 = LAMP.link;
  type Cfg = { label: string; id: TowerId; n: number; level: number; branch?: Branch; link: boolean; gold?: number; late?: boolean };
  const lampGold = (n: number, level: number) => {
    const w = world('ch1', 'gold');
    buildMaze(w);
    const u = placeBest(w, 'lamp', 1)[0];
    for (let l = 1; l < level; l++) w.command({ type: 'upgrade', uid: u, branch: 'A' });
    return w.state.towers.get(u)!.invested * n;
  };
  const g10 = lampGold(10, 10);
  const cfgs: Cfg[] = [
    { label: '1 台灯 Lv7', id: 'lamp', n: 1, level: 7, link: true },
    { label: '4 台灯 Lv7 联动', id: 'lamp', n: 4, level: 7, link: true },
    { label: '4 台灯 Lv7 不联动', id: 'lamp', n: 4, level: 7, link: false },
    { label: '4 护眼灯 联动', id: 'lamp', n: 4, level: 10, branch: 'B', link: true },
    { label: '4 护眼灯 不联动', id: 'lamp', n: 4, level: 10, branch: 'B', link: false },
    { label: '10 激光笔 联动', id: 'lamp', n: 10, level: 10, branch: 'A', link: true, late: true },
    { label: '10 激光笔 不联动', id: 'lamp', n: 10, level: 10, branch: 'A', link: false, late: true },
    { label: '同金币 自动铅笔', id: 'pencil', n: 0, level: 10, branch: 'A', link: true, gold: g10, late: true },
    { label: '同金币 钢尺', id: 'ruler', n: 0, level: 10, branch: 'A', link: true, gold: g10, late: true },
  ];
  for (const c of cfgs) {
    const acc: SplitOut = { boss: 0, normal: 0, leakBoss: 0, leakNormal: 0, size: 0, spawned: 0, leaked: 0 };
    let gold = 0;
    for (const map of MAPS)
      for (let k = 0; k < SEEDS; k++) {
        LAMP.link = c.link ? link0 : 0;
        const w = world(map, `prism-${map}-${k}`);
        buildMaze(w);
        // 大组（late）不放打底铅笔、统计第 40～58 波，否则全部被打光，比不出差别
        if (!c.late) {
          const base = placeBest(w, 'pencil', 8);
          for (const u of base) for (let l = 1; l < 5; l++) w.command({ type: 'upgrade', uid: u });
        }
        let uids: number[] = [];
        if (c.gold) {
          // 同样金币：逐座放置升级，直到投入达到 c.gold
          let inv = 0;
          while (inv < c.gold) {
            const u = placeBest(w, c.id, 1)[0];
            if (u === undefined) break;
            for (let l = 1; l < c.level; l++) w.command({ type: 'upgrade', uid: u, branch: c.branch });
            inv += w.state.towers.get(u)!.invested;
            uids.push(u);
          }
        } else {
          LAMP.link = link0; // 放置时按联动距离挨着放（开 / 关两组位置相同）
          uids = placeBest(w, c.id, c.n, true);
          LAMP.link = c.link ? link0 : 0;
          for (const u of uids) for (let l = 1; l < c.level; l++) w.command({ type: 'upgrade', uid: u, branch: c.branch });
        }
        gold += uids.reduce((a, u) => a + w.state.towers.get(u)!.invested, 0);
        const r = c.late ? splitRun(w, uids, 40, 58) : splitRun(w, uids, from, to);
        acc.spawned += r.spawned;
        acc.leaked += r.leaked;
        acc.boss += r.boss;
        acc.normal += r.normal;
        acc.leakBoss += r.leakBoss;
        acc.leakNormal += r.leakNormal;
        acc.size += r.size;
      }
    LAMP.link = link0;
    const n = MAPS.length * SEEDS;
    // 合成场地：一只打不死的 Boss（碎纸机，护甲 6）走完整条迷宫；一串第 45 波强度的面包屑（每 0.25 秒 1 只，共 240 只）
    let arenaBoss = 0;
    let arenaSwarm = 0;
    for (const map of MAPS)
      for (let k = 0; k < SEEDS; k++) {
        for (const kind of ['boss', 'swarm'] as const) {
          LAMP.link = link0;
          const w = world(map, `arena-${map}-${k}`);
          buildMaze(w);
          let uids: number[];
          if (c.gold) {
            uids = [];
            let inv = 0;
            while (inv < c.gold) {
              const u = placeBest(w, c.id, 1)[0];
              if (u === undefined) break;
              for (let l = 1; l < c.level; l++) w.command({ type: 'upgrade', uid: u, branch: c.branch });
              inv += w.state.towers.get(u)!.invested;
              uids.push(u);
            }
          } else {
            uids = placeBest(w, c.id, c.n, true);
            for (const u of uids) for (let l = 1; l < c.level; l++) w.command({ type: 'upgrade', uid: u, branch: c.branch });
          }
          LAMP.link = c.link ? link0 : 0;
          const pw = w as unknown as {
            createEnemy(
              id: string,
              wave: number,
              eff: number,
              x: number,
              y: number,
              cx: number,
              cy: number,
              o: object,
            ): { hp: number; maxHp: number; dead: boolean };
          };
          const sp = w.state.grid.spawns[0];
          const d0 = uids.reduce((a, u) => a + w.state.towers.get(u)!.damage, 0);
          if (kind === 'boss') {
            const b = pw.createEnemy('boss_shredder', 45, 45, sp.x + 0.5, sp.y + 0.5, sp.x, sp.y, {});
            b.hp = b.maxHp = 1e12;
            for (let i = 0; i < 60 * 240 && !b.dead && w.state.enemies.includes(b as never); i++) {
              w.step();
              w.drainEvents();
            }
          } else {
            for (let i = 0; i < 60 * 90; i++) {
              if (i % 15 === 0 && i < 15 * 240) pw.createEnemy('crumb', 45, 45, sp.x + 0.5, sp.y + 0.5, sp.x, sp.y, {});
              w.step();
              w.drainEvents();
            }
          }
          const d = uids.reduce((a, u) => a + w.state.towers.get(u)!.damage, 0) - d0;
          if (kind === 'boss') arenaBoss += d;
          else arenaSwarm += d;
        }
      }
    LAMP.link = link0;
    console.log(
      `  ${c.label.padEnd(14)} 投入 ${pad(Math.round(gold / n), 6)}  Boss 波 ${pad(Math.round(acc.boss / n), 9)}（${(acc.boss / gold).toFixed(1)}/金）  普通波 ${pad(Math.round(acc.normal / n), 9)}（${(acc.normal / gold).toFixed(1)}/金）  漏 Boss 波 ${pad(Math.round(acc.leakBoss / n), 4)} 普通 ${pad(Math.round(acc.leakNormal / n), 4)}  组大小 ${(acc.size / n).toFixed(1)}  打掉 ${((1 - acc.leaked / Math.max(1, acc.spawned)) * 100).toFixed(1)}%${c.late ? '（40～58 波，无打底）' : ''} | 场地 Boss ${(arenaBoss / gold).toFixed(1)}/金 虫群 ${(arenaSwarm / gold).toFixed(1)}/金`,
    );
  }
}

const which = arg('only', 'all');
const t0 = performance.now();
if (which === 'all' || which === 'solo') soloBench();
if (which === 'all' || which === 'support') supportBench();
if (which === 'all' || which === 'branch') branchBench();
if (which === 'all' || which === 'mythic') mythicBench();
if (which === 'all' || which === 'prism') prismBench();
console.log(`\n(${((performance.now() - t0) / 1000).toFixed(1)}s)`);
