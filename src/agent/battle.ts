/**
 * 战报、威胁估算与提示（文档 10 §19）：给模型的"打法信息"，紧凑、一次性（不进增量基线）。
 *
 *  - 战报 BR：上一次汇报以来清掉的波——漏怪（按敌人 / 出生点）、击杀、每座塔造成的伤害（前几名 + 零输出的塔）、
 *    建造阶段闲置金币、被拒动作；
 *  - 威胁 TH：下一波每条地面路线 / 飞行线的"可造成伤害 ÷ 来袭总血量"（Σ 塔秒伤 × 敌人在射程内的时间，
 *    护甲按每发伤害折减，群伤塔 ×1.5），给出 安全 / 吃紧 / 危险；
 *  - 克制 CTR：下一波敌人的克制提示（与速查表同一规则）；
 *  - 闲置 IDLE：建造阶段金币偏多时提醒花掉（save 意图生效时不提醒）。
 *
 * 只读世界状态；不发任何指令。
 */
import { ELITE, ENEMIES } from '../config/enemies';
import { TOWERS } from '../config/towers';
import { armorAt, hpScale, speedScale } from '../core/scaling';
import type { EnemyId, GameEvent, IWorld, TowerId, WavePreviewGroup } from '../core/types';
import { generateWave } from '../core/wavegen';
import { ENEMY_CODE } from './compact';
import type { PlannerState } from './planner';
import { counterOf } from './prompts';
import { enemyPurposes, type Purpose, PURPOSE_CORE } from './purpose';
import { flightLines, groundRoutes, pathFrom, type Shooter, shooters } from './routes';

const code = (id: string): string => ENEMY_CODE[id as EnemyId] ?? id;

interface WaveAcc {
  kills: number;
  leaks: Map<string, number>;
  waves: number[];
}

/** 跨决策累积的战报（引擎持有；每个决策点喂入事件，包括被门控跳过的） */
export class BattleLog {
  private acc: WaveAcc = { kills: 0, leaks: new Map(), waves: [] };
  private dmg0 = new Map<number, number>();
  /** 波号 → 每种敌人来自哪些出生点（开波前的预告） */
  private from = new Map<number, Map<string, Set<string>>>();
  private idle: number[] = [];
  private rejected: string[] = [];
  private pending: string | null = null;
  /** 全局统计（评测用） */
  readonly stats = { idleSamples: [] as number[], rejected: 0, recovered: 0 };

  constructor(private readonly w: IWorld) {
    for (const t of w.state.towers.values()) this.dmg0.set(t.uid, t.damage);
  }

  /** 每个决策点调用一次（含门控跳过的），events = 自上次以来的事件 */
  feed(events: readonly GameEvent[]): void {
    const s = this.w.state;
    const nw = s.nextWave;
    if (!this.from.has(nw.wave)) {
      const m = new Map<string, Set<string>>();
      for (const g of nw.groups) {
        if (!m.has(g.enemy)) m.set(g.enemy, new Set());
        m.get(g.enemy)!.add(g.spawner || '*');
      }
      this.from.set(nw.wave, m);
    }
    // 新塔（引擎开始之后才放的）从 0 开始计伤害：它的累计伤害全部发生在放下之后。
    // （原来按"第一次看到时"的累计伤害作基线：决策里放的塔要到下一个决策点才看到，整波的伤害被当成基线，战报误报 0dmg）
    for (const t of s.towers.values()) if (!this.dmg0.has(t.uid)) this.dmg0.set(t.uid, 0);
    let ended = false;
    for (const e of events) {
      if (e.type === 'death') this.acc.kills++;
      else if (e.type === 'leak') {
        const cur = this.acc.waves.length ? this.acc.waves[this.acc.waves.length - 1] : s.wave;
        const sp = this.from.get(cur)?.get(e.enemy);
        const where = sp && sp.size === 1 ? [...sp][0] : sp ? [...sp].join('/') : '?';
        const k = `${code(e.enemy)}${ENEMIES[e.enemy]?.flying ? '(air)' : ''}@${where}`;
        this.acc.leaks.set(k, (this.acc.leaks.get(k) ?? 0) + 1);
      } else if (e.type === 'waveStart') this.acc.waves.push(e.wave);
      else if (e.type === 'waveEnd') ended = true;
    }
    if (ended) this.close();
  }

  /** 建造阶段的决策结束时剩下的金币（闲置） */
  noteBuildGold(gold: number): void {
    this.idle.push(gold);
    this.stats.idleSamples.push(gold);
  }

  /** act 结果里的被拒 / 自动修正行 */
  noteActResult(text: string): void {
    for (const line of text.split('\n')) {
      const m = /^\d+ (REJECTED|ERROR)(.*)$/.exec(line);
      if (m) {
        this.stats.rejected++;
        this.rejected.push(
          m[2]
            .replace(/\{[^}]*"cx":(\d+),"cy":(\d+)[^}]*\}/, '$1,$2')
            .trim()
            .slice(0, 60),
        );
      }
      if (/MOVED/.test(line)) this.stats.recovered++;
    }
  }

  private close(): void {
    const s = this.w.state;
    const rows: { uid: number; id: TowerId; d: number; old: boolean }[] = [];
    for (const t of s.towers.values()) {
      if (!TOWERS[t.id].attacks) continue;
      // old：上次汇报前就在（或本窗口开始时已在）且放了 10 秒以上——这样的塔 0 伤害才算"放错了地方"
      rows.push({
        uid: t.uid,
        id: t.id,
        d: Math.round(t.damage - (this.dmg0.get(t.uid) ?? t.damage)),
        old: this.dmg0.has(t.uid) && s.time - t.placedAt > 10,
      });
    }
    this.dmg0 = new Map([...s.towers.values()].map((t) => [t.uid, t.damage]));
    rows.sort((a, b) => b.d - a.d || a.uid - b.uid);
    const a = this.acc;
    const leaks = [...a.leaks.values()].reduce((x, y) => x + y, 0);
    const waves = a.waves.length ? `w${a.waves.join(',')}` : `w${s.wave}`;
    const parts = [
      `BR ${waves}: ${leaks ? `LEAK ${leaks} ${[...a.leaks].map(([k, v]) => k.replace('@', `×${v}@`)).join(' ')}` : 'no leaks'}`,
      `kills ${a.kills}`,
    ];
    if (rows.length)
      parts.push(
        `dmg ${rows
          .slice(0, 4)
          .map((r) => `#${r.uid}${r.id}:${r.d}`)
          .join(' ')}`,
      );
    const zero = rows.filter((r) => r.d === 0 && r.old);
    if (zero.length)
      parts.push(
        `0dmg ${zero
          .slice(0, 5)
          .map((r) => `#${r.uid}`)
          .join(',')} (out of reach?)`,
      );
    if (this.idle.length) parts.push(`idle@build ${Math.round(this.idle.reduce((x, y) => x + y, 0) / this.idle.length)}g`);
    if (this.rejected.length) parts.push(`rejected ${this.rejected.length}: ${this.rejected.slice(-2).join('; ')}`);
    this.pending = parts.join(' | ');
    this.acc = { kills: 0, leaks: new Map(), waves: [] };
    this.idle = [];
    this.rejected = [];
  }

  /** 取走未发过的战报（每份只发一次） */
  take(): string | undefined {
    const p = this.pending;
    this.pending = null;
    return p ?? undefined;
  }
}

// ───────────────────────── 威胁估算 ─────────────────────────

const parseNum = (v: string | undefined): number => {
  const m = v ? /-?\d+(\.\d+)?/.exec(v) : null;
  return m ? Number(m[0]) : 0;
};

/** 一座塔的秒伤（来自 getTowerInfo 的"秒伤"，台灯 A 用持续伤害）、每发伤害、是否群伤 */
export function towerDps(w: IWorld, uid: number): { dps: number; hit: number; aoe: boolean } {
  const info = w.getTowerInfo(uid);
  if (!info) return { dps: 0, hit: 0, aoe: false };
  const st = (label: string) => info.stats.find((x) => x.label === label)?.value;
  const dpsTxt = st('秒伤');
  const dps = dpsTxt ? parseNum(dpsTxt) : parseNum(st('持续伤害'));
  return { dps, hit: parseNum(st('伤害')) || dps, aoe: !!dpsTxt && dpsTxt.includes('×N') };
}

export interface ThreatLine {
  /** 出生点 id；空中线为 "air:<id>" */
  id: string;
  hp: number;
  cap: number;
  ratio: number;
  verdict: '安全' | '吃紧' | '危险';
  enemies: string;
}

export const THREAT_SAFE = 2;
export const THREAT_TIGHT = 1.2;

const inRange = (q: Shooter, px: number, py: number): boolean => {
  const d = Math.hypot(px - (q.x + 0.5), py - (q.y + 0.5));
  return d <= q.range + 1e-6 && d >= q.inner;
};

/** 碎纸机 Boss 每隔几秒在身边吐出几只纸屑（与 world.ts 一致） */
const SHRED = { every: 5, n: 2 };
/** 分裂产物出生在半路：只按射程内长度的这个比例挨打 */
const CHILD_EXPOSURE = 0.5;
/** 纸团死亡分裂成 3 只小纸屑、每只 30% 血；「分裂」词缀分成 2 只、每只 30% */
const PAPERBALL_SPLIT = 3 * 0.3;
const AFFIX_SPLIT = 2 * 0.3;
/** 会被闪避的弹道（world.ts：笔芯 / 彩色 / 胶水 / 墨水 / 笔触） */
const DODGEABLE = new Set<TowerId>(['pencil', 'glue', 'pen']);

interface Acc {
  hp: number;
  cap: number;
  /** 下一波：敌人代号 × 数量 */
  next: string[];
  /** 场上还没打完的（上一波的残兵、Boss） */
  field: Map<string, number>;
  /** 单只 Boss 自己的 cap / hp 里最低的（Boss 要单独扛得住：小怪的富余火力分不到它身上） */
  boss: number;
}

/**
 * 下一波威胁：每条路线 cap = Σ_塔 秒伤 × 护甲折减 × 群伤系数 × 有效时间，
 * 有效时间 = Σ_组 min(n × 射程内格数 / 速度, 出怪跨度 + 射程内格数 / 速度)。ratio = cap / 来袭总血量（含护盾、精英）。
 *
 * 另外算进两类以前漏掉、实测最常导致"判安全却大漏"的血量（scripts/threat-calib.ts 校准）：
 *  - 场上还活着的敌人（慢吞吞的 Boss 常常拖到下一波才漏）：按它剩下的路、剩余血量 + 护盾计；
 *  - 半路冒出来的敌人：碎纸机 Boss 一路吐纸屑、纸团 / 「分裂」词缀死后分裂——血量照加，挨打时间按一半算。
 */
export function threatEstimate(w: IWorld): ThreatLine[] {
  const s = w.state;
  const nw = s.nextWave;
  const live = s.enemies.filter((e) => e.hp > 0);
  if (!nw.groups.length && !live.length) return [];
  const D = s.params;
  const eff = nw.groups.length ? generateWave({ seed: s.seed, mode: s.opts.mode, map: s.opts.map, params: D }, nw.wave).effWave : 0;
  const sh = shooters(w);
  const dps = new Map(sh.map((q) => [q.key, q.uid !== undefined ? towerDps(w, q.uid) : { dps: 0, hit: 0, aoe: false }]));
  const routes = groundRoutes(w);
  const lines = flightLines(w, sh);
  const acc = new Map<string, Acc>();
  const accOf = (k: string): Acc => {
    let a = acc.get(k);
    if (!a) acc.set(k, (a = { hp: 0, cap: 0, next: [], field: new Map(), boss: Infinity }));
    return a;
  };
  /**
   * 一种敌人在 reach（塔 → 射程内长度）上能挨的伤害；t(L) = 它们在该塔射程里待的总时间。
   * one = 单只血量：单体塔一发打死一只就浪费了多出来的伤害（成群的小怪对高等级铅笔尤其明显）；
   * dodge = 闪避（飞蛾躲笔芯 / 胶水 / 墨水弹）。
   */
  const capOf = (reach: Map<string, number>, armor: number, t: (L: number) => number, one = Infinity, dodge = 0): number => {
    let c = 0;
    for (const q of sh) {
      const L = reach.get(q.key);
      if (!L) continue;
      const d = dps.get(q.key)!;
      if (d.dps <= 0) continue;
      const hit = Math.max(0, d.hit - armor);
      const armorK = d.hit > 0 ? Math.max(0.2, hit / d.hit) : 1;
      const overkill = !d.aoe && hit > one ? one / hit : 1;
      const miss = dodge > 0 && DODGEABLE.has(q.id) ? 1 - dodge : 1;
      c += d.dps * armorK * overkill * miss * (d.aoe ? 1.5 : 1) * t(L);
    }
    return c;
  };
  /** 地面：一组格子在每座塔射程内的格数 */
  const groundReach = (cells: readonly { x: number; y: number }[], div = 1): Map<string, number> => {
    const m = new Map<string, number>();
    for (const q of sh) {
      if (!q.ground) continue;
      let c = 0;
      for (const p of cells) if (inRange(q, p.x + 0.5, p.y + 0.5)) c++;
      if (c > 0) m.set(q.key, c / div);
    }
    return m;
  };
  /** 空中：线段 (x0,y0)→(x1,y1) 在每座防空塔射程内的长度 */
  const airReach = (
    segs: readonly { from: { x: number; y: number }; to: { x: number; y: number }; len: number }[],
  ): Map<string, number> => {
    const m = new Map<string, number>();
    for (const q of sh) {
      if (!q.air) continue;
      let len = 0;
      for (const l of segs) {
        const n = Math.max(1, Math.ceil(l.len / 0.25));
        let c = 0;
        for (let i = 0; i <= n; i++)
          if (inRange(q, l.from.x + ((l.to.x - l.from.x) * i) / n, l.from.y + ((l.to.y - l.from.y) * i) / n)) c++;
        len += (l.len * c) / (n + 1);
      }
      if (len > 0) m.set(q.key, len / Math.max(1, segs.length));
    }
    return m;
  };
  const crumbHp = (wave: number): number => ENEMIES.crumb.hp * hpScale(D, wave);
  const crumbV = (wave: number): number => Math.max(0.3, ENEMIES.crumb.speed * speedScale(D, wave));

  // ── 下一波 ──
  const bySp = new Map<string, WavePreviewGroup[]>();
  const openIds = routes.filter((r) => r.status === 'open').map((r) => r.id);
  const lineIds = lines.map((l) => l.id);
  for (const g of nw.groups) {
    const air = ENEMIES[g.enemy].flying;
    // 分散出怪（'*'）：平摊到每个出生点各算一遍——防守最弱的那条才是会漏的那条（平均会把它掩盖掉）
    const ids = g.spawner && g.spawner !== '*' ? [g.spawner] : air ? lineIds : openIds;
    const parts = ids.length ? ids : ['*'];
    for (const id of parts) {
      const k = `${air ? 'air:' : ''}${id}`;
      if (!bySp.has(k)) bySp.set(k, []);
      bySp
        .get(k)!
        .push(parts.length > 1 ? { ...g, count: Math.ceil(g.count / parts.length), elite: Math.ceil(g.elite / parts.length) } : g);
    }
  }
  for (const [k, groups] of bySp) {
    const air = k.startsWith('air:');
    const spId = air ? k.slice(4) : k;
    let reach: Map<string, number>;
    let pathLen: number;
    if (air) {
      const ls = spId === '*' ? lines : lines.filter((l) => l.id === spId);
      reach = airReach(ls);
      pathLen = ls.length ? ls.reduce((x, l) => x + l.len, 0) / ls.length : 0;
    } else {
      const rs = spId === '*' ? routes.filter((r) => r.status === 'open') : routes.filter((r) => r.id === spId);
      reach = groundReach(
        rs.flatMap((r) => r.cells),
        Math.max(1, rs.length),
      );
      pathLen = rs.length ? rs.reduce((x, r) => x + r.len, 0) / rs.length : 0;
    }
    const a = accOf(k);
    for (const g of groups) {
      const def = ENEMIES[g.enemy];
      let one = def.hp * hpScale(D, eff) * (def.boss ? D.bossHpMul : 1);
      one *= 1 + (def.shieldRatio ?? 0);
      const elites = Math.min(g.elite, g.count);
      const hp = one * (g.count - elites) + one * ELITE.hp * elites;
      const v = Math.max(0.3, def.speed * speedScale(D, eff));
      const armor = armorAt(D, def.armor, eff);
      a.hp += hp;
      const c0 = capOf(
        reach,
        armor,
        (L) => Math.min(g.count * (L / v), g.count * (def.interval ?? 1) + L / v),
        hp / Math.max(1, g.count),
        def.dodge ?? 0,
      );
      a.cap += c0;
      if (def.boss && hp > 0) a.boss = Math.min(a.boss, c0 / hp);
      // 死后分裂
      const split = (g.enemy === 'paperball' ? PAPERBALL_SPLIT : 0) + (g.affixes.includes('split') ? AFFIX_SPLIT : 0);
      if (split > 0) {
        a.hp += hp * split;
        a.cap += capOf(reach, armor, (L) => g.count * ((L * CHILD_EXPOSURE) / v));
      }
      // 碎纸机：走完全程一路吐纸屑
      if (g.enemy === 'boss_shredder' && pathLen > 0) {
        const n = g.count * SHRED.n * Math.floor(pathLen / v / SHRED.every);
        if (n > 0) {
          const cv = crumbV(eff);
          a.hp += n * crumbHp(eff);
          a.cap += capOf(reach, armorAt(D, ENEMIES.crumb.armor, eff), (L) => n * ((L * CHILD_EXPOSURE) / cv));
        }
      }
      a.next.push(`${code(g.enemy)}×${g.count}`);
    }
  }

  // ── 场上还活着的敌人 ──
  const routeOfCell = new Map<number, string>();
  for (const r of routes)
    if (r.status === 'open') for (const p of r.cells) if (!routeOfCell.has(p.y * 1000 + p.x)) routeOfCell.set(p.y * 1000 + p.x, r.id);
  const firstRoute = routes.find((r) => r.status === 'open')?.id ?? '*';
  const reachCache = new Map<number, { reach: Map<string, number>; len: number; key: string }>();
  for (const e of live) {
    const def = ENEMIES[e.id];
    const v = Math.max(0.3, e.speed);
    const hp = e.hp + e.shield;
    let reach: Map<string, number>;
    let key: string;
    let len: number;
    if (e.flying) {
      // 最近的飞行线；从当前位置直飞那条线的终点
      let best = lines[0];
      let bd = Infinity;
      for (const l of lines) {
        const d = Math.hypot(l.to.x - e.x, l.to.y - e.y) + Math.abs(l.from.x - e.x) * 0.01;
        if (d < bd) {
          bd = d;
          best = l;
        }
      }
      if (!best) continue;
      const seg = { from: { x: e.x, y: e.y }, to: best.to, len: Math.hypot(best.to.x - e.x, best.to.y - e.y) };
      reach = airReach([seg]);
      key = `air:${best.id}`;
      len = seg.len;
    } else {
      const ci = Math.floor(e.y) * 1000 + Math.floor(e.x);
      let c = reachCache.get(ci);
      if (!c) {
        const path = pathFrom(w, e.x, e.y);
        let rid: string | undefined;
        for (const p of path) if ((rid = routeOfCell.get(p.y * 1000 + p.x))) break;
        c = { reach: groundReach(path), len: path.length, key: rid ?? firstRoute };
        reachCache.set(ci, c);
      }
      ({ reach, key, len } = c);
    }
    const a = accOf(key);
    a.hp += hp;
    const c0 = capOf(reach, e.armor, (L) => L / v, hp, def.dodge ?? 0);
    a.cap += c0;
    if (e.boss && hp > 0) a.boss = Math.min(a.boss, c0 / hp);
    if (e.id === 'boss_shredder') {
      const n = SHRED.n * Math.floor(len / v / SHRED.every);
      if (n > 0) {
        const wave = Math.max(1, s.wave);
        const cv = crumbV(wave);
        a.hp += n * crumbHp(wave);
        a.cap += capOf(reach, armorAt(D, ENEMIES.crumb.armor, wave), (L) => n * ((L * CHILD_EXPOSURE) / cv));
      }
    }
    if (e.id === 'paperball' || e.affixes.includes('split')) {
      const split = (e.id === 'paperball' ? PAPERBALL_SPLIT : 0) + (e.affixes.includes('split') ? AFFIX_SPLIT : 0);
      a.hp += e.maxHp * split;
      a.cap += capOf(reach, e.armor, (L) => (L * CHILD_EXPOSURE) / v);
    }
    const cd = code(def.id);
    a.field.set(cd, (a.field.get(cd) ?? 0) + Math.max(1, e.group));
  }

  const out: ThreatLine[] = [];
  for (const [k, a] of acc) {
    const ratio = Math.min(a.hp > 0 ? a.cap / a.hp : 99, a.boss);
    const field = [...a.field].map(([c, n]) => `${c}×${n}`).join(' ');
    out.push({
      id: k,
      hp: Math.round(a.hp),
      cap: Math.round(a.cap),
      ratio: Math.round(ratio * 10) / 10,
      verdict: ratio >= THREAT_SAFE ? '安全' : ratio >= THREAT_TIGHT ? '吃紧' : '危险',
      enemies: [a.next.join(' '), field ? `on field ${field}` : ''].filter(Boolean).join(' + '),
    });
  }
  return out;
}

/**
 * 克制：下一波每种敌人需要的用途 + 最近漏怪的精英词缀带来的用途；缺主力塔的用途给出建议意图。
 * "CTR pc→armor ik→slow+aoe | 缺 armor,aoe → {do:"build_near",purpose:"armor"} …"
 */
/** 下一波（+ 最近漏怪）需要、但场上还没有对应主力塔的用途（dps / air 不算：它们看 TH） */
export function missingPurposes(w: IWorld, extra: Purpose[] = []): Purpose[] {
  const need = new Set<Purpose>(extra);
  for (const g of w.state.nextWave.groups) for (const p of enemyPurposes(ENEMIES[g.enemy])) need.add(p);
  const have = new Set([...w.state.towers.values()].map((t) => t.id));
  return [...need].filter((p) => p !== 'dps' && p !== 'air' && !PURPOSE_CORE[p].some((id) => have.has(id)));
}

export function counterLine(w: IWorld, extra: Purpose[] = []): string | undefined {
  const nw = w.state.nextWave;
  const need = new Map<Purpose, string[]>();
  const per: string[] = [];
  for (const id of [...new Set(nw.groups.map((g) => g.enemy))]) {
    const def = ENEMIES[id];
    const c = counterOf(def);
    if (c !== 'any') per.push(`${code(id)}→${c}`);
    for (const p of enemyPurposes(def)) {
      if (!need.has(p)) need.set(p, []);
      need.get(p)!.push(code(id));
    }
  }
  for (const p of extra) {
    if (!need.has(p)) need.set(p, []);
    need.get(p)!.push('leak');
  }
  if (!per.length && !extra.length) return undefined;
  const have = new Set([...w.state.towers.values()].map((t) => t.id));
  const missing = [...need.keys()].filter((p) => p !== 'dps' && p !== 'air' && !PURPOSE_CORE[p].some((id) => have.has(id)));
  const fix = missing.slice(0, 3).map((p) => `{do:"build_near",purpose:"${p}"}`);
  const ex = extra.length ? ` | leaks need ${[...new Set(extra)].join(',')}` : '';
  return `CTR ${per.join(' ')}${ex}${missing.length ? ` | 缺 ${missing.join(',')} → ${fix.join(' ')}` : ''}`;
}

/** 威胁 + 克制 → 一行（给模型）；危险时附带建议的意图 */
export function threatLine(w: IWorld, extra: Purpose[] = [], th: ThreatLine[] = threatEstimate(w)): string | undefined {
  if (!th.length) return undefined;
  const nw = w.state.nextWave;
  const parts = th.map((t) => `${t.id} ${t.verdict} ×${t.ratio} (${t.enemies} hp${t.hp})`);
  const fix: string[] = [];
  for (const t of th) {
    if (t.verdict === '安全') continue;
    if (t.id.startsWith('air:')) fix.push(`{do:"build_near",purpose:"air",route:"${t.id.slice(4)}"}`);
    else fix.push(`{do:"build_near",purpose:"dps",target:"route${t.id === '*' ? '' : `:${t.id}`}"} / maze / upgrade_best`);
  }
  const ctr = counterLine(w, extra);
  return `TH w${nw.wave}: ${parts.join(' | ')}${fix.length ? ` → ${[...new Set(fix)].join(' ')}` : ''}${ctr ? `\n${ctr}` : ''}`;
}

/** 建造阶段金币闲置提醒（save 生效时不提醒） */
export const IDLE_GOLD = 60;

export function idleLine(w: IWorld, ps?: PlannerState): string | undefined {
  const s = w.state;
  const g = Math.floor(s.gold);
  if (ps?.saveUntil !== undefined) {
    if (g < ps.saveUntil && s.wave - (ps.saveWave ?? s.wave) < 2) return undefined;
    ps.saveUntil = undefined;
  }
  if (g < IDLE_GOLD) return undefined;
  const interest = Math.min(s.params.interestCap, Math.floor(g * 0.05));
  return `IDLE ${g}g unspent (interest only +${interest}/wave): put it to work, e.g. {do:"spend",reserve:20} or maze/build_near/upgrade_best; {do:"save",until:N} if saving on purpose.`;
}

/** 需要模型应对的怪物类事件（ev 行的补充，按当前局面给一句话；速查表里有对策） */
const EVENT_HINT: Record<string, string> = {
  tea_break: 'enemies heal: burst damage / pen ink',
  shield_supply: 'shields up: eraser / burst damage',
  medic_squad: 'healers: kill wo first (pen/aoe)',
  frenzy: 'fast enemies, +50% kill gold: slow, buy DPS',
  bounty: '2x kill gold: buy DPS now',
  training: '2x XP: keep towers firing',
};

/**
 * EVT 行：进行中的怪物类事件 + 金色目标（金币袋怪 / 金色精英，击杀掉硬币）。
 * 没有相关事件时返回 undefined。
 */
export function eventLine(w: IWorld): string | undefined {
  const s = w.state;
  const parts: string[] = [];
  for (const e of s.events) {
    if (e.phase === 'done') continue;
    const h = EVENT_HINT[e.id];
    if (!h) continue;
    const left =
      e.phase === 'warn' ? `in ${Math.ceil(Math.max(0, e.startsAt - s.time))}s` : `${Math.ceil(Math.max(0, e.endsAt - s.time))}s`;
    parts.push(`${e.id} ${left}: ${h}`);
  }
  const gold = s.enemies.filter((e) => e.hp > 0 && (e.id === 'goldbag' || e.affixes.includes('golden')));
  if (gold.length) {
    parts.push(
      `coin targets ${gold
        .slice(0, 3)
        .map((e) => `${code(e.id)}#${e.uid} ${Math.round(e.x)},${Math.round(e.y)} ${Math.round(e.hp + e.shield)}hp`)
        .join(', ')}: focus`,
    );
  }
  return parts.length ? `EVT ${parts.join(' | ')}` : undefined;
}
