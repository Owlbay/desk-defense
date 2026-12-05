/**
 * 威胁估算校准（src/agent/battle.ts threatEstimate）：重放跑好的对局，在每一波开波前那一刻算一次威胁，
 * 再看这一波实际漏了多少生命。用来回答"估算说安全的波，实际漏了吗"。
 *
 *   npx vite-node scripts/threat-calib.ts DIR [DIR…] [--detail] [--all]
 *
 * DIR 里是 agent-batch / agent-eval 的输出（replay-*.json）。输出：
 *   - 每档判定（安全 / 吃紧 / 危险）的波数、漏怪波数、漏掉的生命；
 *   - 判"安全"却漏了 ≥3 命的波（--detail 时列出全部漏怪波，--all 列出每一波）。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { threatEstimate, type ThreatLine } from '../src/agent/battle';
import { createWorld } from '../src/core';
import type { RunOptions } from '../src/core/types';

const args = process.argv.slice(2).filter((a) => a !== '--');
const detail = args.includes('--detail');
const every = args.includes('--all');
const dirs = args.filter((a) => !a.startsWith('--'));
if (!dirs.length) {
  console.error('usage: threat-calib DIR [DIR…] [--detail]');
  process.exit(1);
}

type Verdict = ThreatLine['verdict'];
interface WaveRow {
  game: string;
  wave: number;
  /** 最危险那条线 */
  worst: ThreatLine | null;
  lines: ThreatLine[];
  lives: number;
  leaks: Map<string, number>;
}

/** 刷新间隔（tick）：开波前最后一次估算距离开波最多这么久 */
const EVERY = 30;

function analyse(file: string): WaveRow[] {
  const j = JSON.parse(readFileSync(file, 'utf8')) as { replay: { opts: RunOptions; tick: number; log: { tick: number; cmd: never }[] } };
  const rp = j.replay;
  const w = createWorld(rp.opts);
  const game = file.replace(/^.*replay-/, '').replace(/\.json$/, '');
  const rows: WaveRow[] = [];
  const byWave = new Map<number, WaveRow>();
  let last: ThreatLine[] = [];
  let lastAt = -EVERY;
  let next = 0;
  let lives = w.state.lives;
  w.drainEvents();
  for (;;) {
    const s = w.state;
    while (next < rp.log.length && rp.log[next].tick <= s.tick) w.command(rp.log[next++].cmd);
    if (s.phase === 'won' || s.phase === 'lost' || s.tick > rp.tick) break;
    // 指令刚执行（塔变了）或到了刷新时间：重算
    if (s.tick - lastAt >= EVERY || (next > 0 && rp.log[next - 1].tick === s.tick)) {
      last = threatEstimate(w);
      lastAt = s.tick;
    }
    w.step();
    for (const e of w.drainEvents()) {
      if (e.type === 'waveStart') {
        const worst = last.length ? last.reduce((a, b) => (b.ratio < a.ratio ? b : a)) : null;
        const r: WaveRow = { game, wave: e.wave, worst, lines: last, lives: 0, leaks: new Map() };
        rows.push(r);
        byWave.set(e.wave, r);
        lastAt = -EVERY;
      } else if (e.type === 'leak') {
        // 记到当前波（波次重叠时上一波的残兵也算进来，近似）；leak 事件的 lives 是扣完后剩下的生命
        const r = byWave.get(w.state.wave) ?? rows[rows.length - 1];
        if (!r) continue;
        r.lives += Math.max(0, lives - e.lives);
        lives = e.lives;
        r.leaks.set(e.enemy, (r.leaks.get(e.enemy) ?? 0) + 1);
      }
    }
    lives = w.state.lives;
  }
  return rows;
}

const all: WaveRow[] = [];
for (const d of dirs)
  for (const f of readdirSync(d).filter((x) => x.startsWith('replay-') && x.endsWith('.json'))) all.push(...analyse(join(d, f)));

const order: Verdict[] = ['安全', '吃紧', '危险'];
const tally = new Map<string, { waves: number; leaky: number; leaks: number; big: number }>();
for (const r of all) {
  const v = r.worst?.verdict ?? '—';
  const t = tally.get(v) ?? { waves: 0, leaky: 0, leaks: 0, big: 0 };
  t.waves++;
  if (r.lives > 0) t.leaky++;
  if (r.lives >= 3) t.big++;
  t.leaks += r.lives;
  tally.set(v, t);
}
console.log(`${all.length} waves from ${dirs.join(', ')}\n`);
console.log('| 判定 | 波数 | 有漏怪 | 漏 ≥3 | 漏怪数 |');
console.log('|---|---|---|---|---|');
for (const v of [...order.filter((x) => tally.has(x)), ...[...tally.keys()].filter((x) => !order.includes(x as Verdict))]) {
  const t = tally.get(v)!;
  console.log(`| ${v} | ${t.waves} | ${t.leaky} (${Math.round((t.leaky / t.waves) * 100)}%) | ${t.big} | ${t.leaks} |`);
}
const fmt = (r: WaveRow) =>
  `${r.game} w${r.wave}: leaked ${r.lives} [${[...r.leaks].map(([k, v]) => `${k}×${v}`).join(' ')}] ← ${r.lines
    .map((l) => `${l.id} ${l.verdict} ×${l.ratio} (${l.enemies})`)
    .join(' | ')}`;
const missed = all.filter((r) => r.lives >= 3 && r.worst?.verdict === '安全');
console.log(`\n判"安全"却漏 ≥3：${missed.length} 波`);
for (const r of missed) console.log('  ' + fmt(r));
if (detail || every) {
  console.log('\n所有漏怪波：');
  for (const r of all.filter((x) => every || x.lives > 0)) console.log('  ' + fmt(r));
}
