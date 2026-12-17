/**
 * 决策门控（文档 10 §4.3）：决策点到了，但局面里没有任何值得叫模型的事 → 不调用模型，本地处理（手动开波模式下自动开波），
 * 追踪里记一条"跳过（无可行动作）"。
 *
 * 永远不跳过：开局、增益三选一、补给箱、随机事件预警、Boss 出场、漏怪、有危险（敌人离出口 ≤3 格）。
 * 没有预警、直接开始的怪物类事件（金币袋怪 / 赏金时刻）在「相关」时也按 event_warn 叫模型，
 * 见 eventNeedsDecision。
 * 其余（建造阶段、波次中定期检查）按激进程度判断"有没有买得起的有用动作"：
 *   normal：金币 ≥ 最便宜的有用动作（建一座攻击塔 / 升级 / 分支 / 进化）才叫模型；
 *   aggressive：另外要求自上次真正叫模型以来新增的金币 ≥ 最便宜动作，且波次中的定期检查只有"金币 ≥ 2× 最便宜动作"才叫；
 *   off：从不跳过。
 */
import { RANDOM_EVENTS } from '../config/events';
import { TOWERS } from '../config/towers';
import type { IWorld, RandomEventId } from '../core/types';
import type { DecisionReason } from './types';

export type GatingLevel = 'aggressive' | 'normal' | 'off';

const ALWAYS: DecisionReason[] = ['game_start', 'perk', 'crate', 'event_warn', 'boss_spawn', 'leak', 'player'];

/** 最便宜的"有用"花钱动作（攻击塔 / 升级 / 分支 / 专精；墙不算——墙要配合规划，留给建造阶段的正常决策） */
export function cheapestUsefulAction(w: IWorld): number {
  let min = Infinity;
  for (const b of w.getBuildOptions()) {
    if (!b.unlocked || b.limitReached || !TOWERS[b.id].attacks) continue;
    min = Math.min(min, b.cost);
  }
  for (const t of w.state.towers.values()) {
    if (t.id === 'wall') continue;
    const info = w.getTowerInfo(t.uid);
    if (!info) continue;
    if (info.upgradeCost !== null) min = Math.min(min, info.upgradeCost);
    for (const l of info.spec ?? []) if (l.cost !== null) min = Math.min(min, l.cost);
  }
  return min;
}

/** 有敌人离出口 ≤ 3 格，或场上有 Boss */
export function inDanger(w: IWorld): boolean {
  const s = w.state;
  if (s.bossUids.length) return true;
  const g = s.grid;
  for (const e of s.enemies) {
    let d: number;
    if (e.flying) {
      d = Infinity;
      for (const ex of g.exits) d = Math.min(d, Math.hypot(ex.x + 0.5 - e.x, ex.y + 0.5 - e.y));
    } else {
      const cx = Math.max(0, Math.min(g.cols - 1, Math.floor(e.x)));
      const cy = Math.max(0, Math.min(g.rows - 1, Math.floor(e.y)));
      d = g.dist[cy * g.cols + cx];
    }
    if (d <= 3) return true;
  }
  return false;
}

/**
 * 怪物类事件开始时要不要叫模型：
 *   always：金币袋怪（集火）、护盾补给（爆发输出）；
 *   spend：赏金 / 狂暴——手里的钱够做一件有用的事（花在输出上）时才叫。
 */
export const EVENT_DECIDE: Partial<Record<RandomEventId, 'always' | 'spend'>> = {
  goldbag: 'always',
  shield_supply: 'always',
  bounty: 'spend',
  frenzy: 'spend',
};

/** 随机事件「开始」时是否值得叫模型（有预警的事件已在预警时叫过，这里只看没有预警的） */
export function eventNeedsDecision(id: RandomEventId, w: IWorld): boolean {
  const k = EVENT_DECIDE[id];
  if (!k || RANDOM_EVENTS[id].warn !== 0) return false;
  if (k === 'always') return true;
  return Math.floor(w.state.gold) >= cheapestUsefulAction(w);
}

export interface GateContext {
  /** 上次真正叫模型时的金币 */
  goldAtLastCall: number;
  /** 本局第几个决策点（1 = 第一个） */
  seq: number;
  /** 预算紧张（≥90%）：只在建造阶段 / 事件 / 增益时决策，波次中的定期检查一律跳过 */
  quiet?: boolean;
}

/**
 * 返回跳过原因；null = 需要叫模型。
 * 原因是一句固定格式的中文，会原样写进追踪记录（decision_start / decision_end 的 skipped）和导出的记录文件，不发给模型。
 * 它同时是「内部标识」：措辞不要改（旧记录、测试都按它识别）；界面不直接显示它，而是用 parseSkipReason 认出是哪一种再按当前语言显示。
 * 新增一种原因时，在 SKIP_FORMS 里补一条，并给四种语言加上 agent.skip.<code>。
 */
export function gateDecision(w: IWorld, reasons: DecisionReason[], level: GatingLevel, gc: GateContext): string | null {
  if (level === 'off' || gc.seq <= 1) return null;
  if (reasons.some((r) => ALWAYS.includes(r))) return null;
  const s = w.state;
  if (s.phase === 'perk' || s.crateChoice) return null;
  if (gc.quiet && reasons.every((r) => r === 'wave_interval') && !inDanger(w)) return '预算紧张：波次中的定期检查跳过';
  const danger = inDanger(w);
  const gold = Math.floor(s.gold);
  const min = cheapestUsefulAction(w);
  if (!Number.isFinite(min)) return danger ? null : '没有可买的东西';
  if (gold < min) return `无可行动作（金币 ${gold} < 最便宜动作 ${min}）`;
  if (level === 'aggressive' && reasons.every((r) => r === 'wave_interval') && !danger) {
    // 省流：波次中的定期检查要"新到手的钱够做一件事"且"手里的钱够做两件事"才叫模型；建造阶段照常
    const gained = gold - gc.goldAtLastCall;
    if (gained < min) return `无新可行动作（上次叫模型后只多了 ${Math.max(0, gained)} 金币）`;
    if (gold < 2 * min) return `波次中省流跳过（金币 ${gold} < 2×${min}）`;
  }
  return null;
}

/** 进攻方在非出题时机被本地处理时记的跳过原因（engine.ts 用；同样是固定写法） */
export const SKIP_ATTACKER_IDLE = 'attacker: not a build point';

/** 跳过原因的种类（界面文案 key：agent.skip.<code>） */
export type SkipCode = 'budgetQuiet' | 'nothingToBuy' | 'cantAfford' | 'noNewGold' | 'saverHold' | 'attackerIdle';

export interface SkipReason {
  code: SkipCode;
  /** 原因里的数字：gold / min / gained */
  params: Record<string, number>;
}

/** gateDecision 各种返回值的写法 → 种类；捕获组依次对应 keys */
const SKIP_FORMS: { code: SkipCode; re: RegExp; keys: string[] }[] = [
  { code: 'budgetQuiet', re: /^预算紧张：波次中的定期检查跳过$/, keys: [] },
  { code: 'nothingToBuy', re: /^没有可买的东西$/, keys: [] },
  { code: 'cantAfford', re: /^无可行动作（金币 (\d+) < 最便宜动作 (\d+)）$/, keys: ['gold', 'min'] },
  { code: 'noNewGold', re: /^无新可行动作（上次叫模型后只多了 (\d+) 金币）$/, keys: ['gained'] },
  { code: 'saverHold', re: /^波次中省流跳过（金币 (\d+) < 2×(\d+)）$/, keys: ['gold', 'min'] },
  { code: 'attackerIdle', re: /^attacker: not a build point$/, keys: [] },
];

/** 认出追踪记录里的跳过原因是哪一种；认不出（别的版本写的）返回 null，界面原样显示 */
export function parseSkipReason(text: string): SkipReason | null {
  for (const f of SKIP_FORMS) {
    const m = f.re.exec(text);
    if (!m) continue;
    const params: Record<string, number> = {};
    f.keys.forEach((k, i) => (params[k] = Number(m[i + 1])));
    return { code: f.code, params };
  }
  return null;
}
