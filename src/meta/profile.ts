import type { Command, DifficultyId, DifficultyParams, MapId, RandomEventId, RunOptions, TalentId } from '../core/types';
import { type Locale, normalizeLocale } from '../i18n';
import { type AiAssist, sanitizeAssist } from './aiAssist';
import { type KV, safeStorage } from './storage';

/** 存档格式（文档 07 §3.3 的扩展） */
export const PROFILE_KEY = 'desk-defense.profile.v1';
/** 读不了的存档原文：JSON 损坏时另存一份，不让默认存档把它覆盖掉 */
export const PROFILE_CORRUPT_KEY = 'desk-defense.profile.corrupt';
export const PROFILE_VERSION = 1;

export type Quality = 'high' | 'low';

export interface Settings {
  quality: Quality;
  sfx: number; // 0..1
  music: number; // 0..1
  /** 界面语言：null = 跟随浏览器自动检测；旧存档的 'zh'（当时唯一取值，并非玩家选择）读入时视为 null */
  lang: Locale | null;
  /** 自动开波偏好（文档 09 §4）：null = 按难度默认（简单 / 新手引导为手动） */
  autoWave: boolean | null;
  /** 战役使用固定杂物布局 */
  fixedLayout: boolean;
  /** 减少动画（界面加上 html.reduce-motion，所有动画近乎瞬时） */
  reduceMotion: boolean;
  /** 震动反馈（手机；见 src/ui/haptics.ts）。默认开，「减少动画」开启时不震 */
  haptics: boolean;
  /** 界面主题：跟随系统 / 浅色 / 深色（见 src/ui/theme.ts） */
  theme: 'system' | 'light' | 'dark';
  /** 显示推荐迷宫：在棋盘上淡淡标出迷宫规划建议的书本墙位置（默认关） */
  mazeHint: boolean;
  /** 后台模式：AI 在玩（AI 玩家 / 替我玩 / AI 对战）时，切到后台继续打，不自动暂停（默认关） */
  bgPlay: boolean;
}

export interface LeaderEntry {
  wave: number;
  score: number;
  seed: string;
  date: string; // YYYY-MM-DD
  map: MapId;
  perks: string[];
  kills: number;
  /** 自动开波成绩（排行榜按开波方式分开） */
  auto?: boolean;
  /** AI 协助（「让 AI 替我玩」）的成绩：单独占名额，排行榜默认不显示 */
  ai?: boolean;
}

/** 对局规则版本：规则改动会让旧的中途存档回放对不上时加 1（2 = v0.3.15 精简事件 / 增益） */
export const MID_RUN_RULES = 2;

export interface MidRun {
  v: 1;
  /** 存档时的对局规则版本（缺省 = 1）；低于 MID_RUN_RULES 的读档时丢弃 */
  rules?: number;
  opts: RunOptions;
  /** 存档时的逻辑帧号 */
  tick: number;
  log: { tick: number; cmd: Command }[];
  /** 存档时已结束的波号（展示用） */
  wave: number;
  savedAt: number;
  /** 本局用过的 AI 助手（公平性标记，见 meta/aiAssist.ts）；没用过时不写 */
  aiAssist?: AiAssist;
}

export interface LastEndless {
  map: MapId;
  difficulty: DifficultyId;
  abyssLevel: number;
}

export interface LastCustom {
  map: MapId;
  base: DifficultyId;
  params: DifficultyParams | null;
  /** 被关闭的随机事件 */
  events?: Partial<Record<RandomEventId, boolean>>;
  autoWave?: boolean;
}

export interface Profile {
  v: number;
  /** `${map}:${difficulty}` → 最佳星数（战役） */
  campaign: Record<string, number>;
  /** map → 战役中到达过的最高波（任意难度，用于技能解锁） */
  campaignWave: Record<string, number>;
  currency: { star: number; ink: number };
  talents: Partial<Record<TalentId, number>>;
  /** 无尽：难度键（easy / normal / … / abyss1..abyss10）→ 撑过的最高波数 */
  bestWave: Record<string, number>;
  /** 难度键（自动开波加 ':auto'）→ 前 10 名 */
  leaderboard: Record<string, LeaderEntry[]>;
  customBest: { wave: number; score: number; date: string } | null;
  /** 新手引导：已看过的提示 id */
  tutorial: Record<string, boolean>;
  settings: Settings;
  lastEndless: LastEndless | null;
  lastCustom: LastCustom | null;
  midRun: MidRun | null;
}

export function defaultSettings(): Settings {
  return {
    quality: 'high',
    sfx: 0.8,
    music: 0.5,
    lang: null,
    autoWave: null,
    fixedLayout: false,
    reduceMotion: false,
    haptics: true,
    theme: 'system',
    mazeHint: false,
    bgPlay: false,
  };
}

export function defaultProfile(): Profile {
  return {
    v: PROFILE_VERSION,
    campaign: {},
    campaignWave: {},
    currency: { star: 0, ink: 0 },
    talents: {},
    bestWave: {},
    leaderboard: {},
    customBest: null,
    tutorial: {},
    settings: defaultSettings(),
    lastEndless: null,
    lastCustom: null,
    midRun: null,
  };
}

// ───────────── 校验（坏数据不让游戏崩溃） ─────────────

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

function numRecord(x: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObj(x)) return out;
  for (const [k, v] of Object.entries(x)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
}

function boolRecord(x: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!isObj(x)) return out;
  for (const [k, v] of Object.entries(x)) if (typeof v === 'boolean') out[k] = v;
  return out;
}

function leaderEntries(x: unknown): LeaderEntry[] {
  if (!Array.isArray(x)) return [];
  const out: LeaderEntry[] = [];
  for (const e of x) {
    if (!isObj(e)) continue;
    out.push({
      wave: num(e.wave, 0),
      score: num(e.score, 0),
      seed: typeof e.seed === 'string' ? e.seed : '',
      date: typeof e.date === 'string' ? e.date : '',
      map: (typeof e.map === 'string' ? e.map : 'ch1') as MapId,
      perks: Array.isArray(e.perks) ? e.perks.filter((p): p is string => typeof p === 'string') : [],
      kills: num(e.kills, 0),
      ...(typeof e.auto === 'boolean' ? { auto: e.auto } : {}),
      ...(e.ai === true ? { ai: true } : {}),
    });
  }
  // 真人与 AI 协助的成绩各占 10 个名额
  return [...out.filter((e) => !e.ai).slice(0, 10), ...out.filter((e) => e.ai).slice(0, 10)];
}

function midRunOf(x: unknown): MidRun | null {
  if (!isObj(x) || x.v !== 1 || !isObj(x.opts) || !Array.isArray(x.log)) return null;
  if (num(x.rules, 1) < MID_RUN_RULES) return null;
  // 旧存档的 opts 里可能还带着已移除的技能字段（skills / skillLevels），去掉免得提交成绩时被服务端拒绝
  const { skills: _skills, skillLevels: _levels, ...rest } = x.opts as Record<string, unknown>;
  const opts = rest as unknown as RunOptions;
  if (typeof opts.mode !== 'string' || typeof opts.map !== 'string') return null;
  const log = (x.log as unknown[]).filter(
    (e): e is { tick: number; cmd: Command } => isObj(e) && typeof e.tick === 'number' && isObj(e.cmd),
  );
  const aiAssist = sanitizeAssist(x.aiAssist);
  return {
    v: 1,
    rules: MID_RUN_RULES,
    opts,
    tick: num(x.tick, 0),
    log,
    wave: num(x.wave, 0),
    savedAt: num(x.savedAt, 0),
    ...(aiAssist ? { aiAssist } : {}),
  };
}

/** 已移除的天赋：每级退还的星星（按星星价，见 v0.3.10 移除技能） */
const REMOVED_TALENT_STARS: Record<string, number> = { alarm: 2, bigbag: 6 };

/**
 * 主动技能已移除（v0.3.10）：旧存档里升过的技能退还墨水（Lv2 100、Lv3 250），
 * 「闹钟」「大书包」两个技能相关天赋按星星价退还。只在旧字段还在时发生一次（保存后旧字段就没了）。
 */
function refundRemoved(raw: Record<string, unknown>, p: Profile): void {
  if (isObj(raw.skills) && isObj(raw.skills.levels)) {
    for (const v of Object.values(raw.skills.levels)) {
      const lv = Math.floor(num(v, 1));
      if (lv >= 2) p.currency.ink += 100;
      if (lv >= 3) p.currency.ink += 250;
    }
  }
  const talents = p.talents as Record<string, number>;
  for (const [id, star] of Object.entries(REMOVED_TALENT_STARS)) {
    const lv = Math.max(0, Math.floor(talents[id] ?? 0));
    if (lv > 0) p.currency.star += lv * star;
    delete talents[id];
  }
}

/** 把任意 JSON 规范化为合法存档（缺失字段补默认值） */
export function normalizeProfile(raw: unknown): Profile {
  const d = defaultProfile();
  if (!isObj(raw)) return d;
  const p = d;
  p.campaign = numRecord(raw.campaign);
  p.campaignWave = numRecord(raw.campaignWave);
  if (isObj(raw.currency)) {
    p.currency.star = Math.max(0, num(raw.currency.star, 0));
    p.currency.ink = Math.max(0, num(raw.currency.ink, 0));
  }
  p.talents = numRecord(raw.talents) as Profile['talents'];
  refundRemoved(raw, p);
  p.bestWave = numRecord(raw.bestWave);
  if (isObj(raw.leaderboard)) {
    // 纯净模式已移除：旧的 ':pure' 榜并入同难度的普通榜
    for (const [k0, v] of Object.entries(raw.leaderboard)) {
      const k = k0.replace(':pure', '');
      const list = p.leaderboard[k] ? [...p.leaderboard[k], ...leaderEntries(v)] : leaderEntries(v);
      p.leaderboard[k] = k === k0 && !p.leaderboard[k] ? list : leaderEntries(list.sort((x, y) => y.score - x.score || y.wave - x.wave));
    }
  }
  if (isObj(raw.customBest)) {
    p.customBest = {
      wave: num(raw.customBest.wave, 0),
      score: num(raw.customBest.score, 0),
      date: typeof raw.customBest.date === 'string' ? raw.customBest.date : '',
    };
  }
  p.tutorial = boolRecord(raw.tutorial);
  if (isObj(raw.settings)) {
    const s = raw.settings;
    p.settings.quality = s.quality === 'low' ? 'low' : 'high';
    p.settings.sfx = clamp01(num(s.sfx, d.settings.sfx));
    p.settings.music = clamp01(num(s.music, d.settings.music));
    p.settings.autoWave = typeof s.autoWave === 'boolean' ? s.autoWave : null;
    p.settings.fixedLayout = s.fixedLayout === true;
    p.settings.reduceMotion = s.reduceMotion === true;
    // 旧存档没有这一项：按默认开
    p.settings.haptics = s.haptics !== false;
    p.settings.mazeHint = s.mazeHint === true;
    p.settings.bgPlay = s.bgPlay === true;
    p.settings.theme = s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system';
    p.settings.lang = s.lang === 'zh' ? null : normalizeLocale(s.lang);
  }
  if (isObj(raw.lastEndless)) {
    const l = raw.lastEndless;
    p.lastEndless = {
      map: (typeof l.map === 'string' ? l.map : 'ch1') as MapId,
      difficulty: (typeof l.difficulty === 'string' ? l.difficulty : 'normal') as DifficultyId,
      abyssLevel: Math.max(1, Math.min(10, num(l.abyssLevel, 1))),
    };
  }
  if (isObj(raw.lastCustom)) {
    const l = raw.lastCustom;
    p.lastCustom = {
      map: (typeof l.map === 'string' ? l.map : 'ch1') as MapId,
      base: (typeof l.base === 'string' ? l.base : 'normal') as DifficultyId,
      params: isObj(l.params) ? (l.params as unknown as DifficultyParams) : null,
    };
    if (isObj(l.events)) {
      const ev: Partial<Record<RandomEventId, boolean>> = {};
      for (const [k, v] of Object.entries(l.events)) if (v === false) ev[k as RandomEventId] = false;
      p.lastCustom.events = ev;
    }
    if (typeof l.autoWave === 'boolean') p.lastCustom.autoWave = l.autoWave;
  }
  p.midRun = midRunOf(raw.midRun);
  return p;
}

export function loadProfile(kv: KV): Profile {
  const s = kv.get(PROFILE_KEY);
  if (!s) return defaultProfile();
  try {
    return normalizeProfile(JSON.parse(s));
  } catch {
    if (!kv.get(PROFILE_CORRUPT_KEY)) kv.set(PROFILE_CORRUPT_KEY, s);
    return defaultProfile();
  }
}

export function saveProfile(kv: KV, p: Profile): boolean {
  try {
    return kv.set(PROFILE_KEY, JSON.stringify(p));
  } catch {
    return false;
  }
}

// ───────────── 全局存档仓库 ─────────────

type Sub = (p: Profile) => void;

export class ProfileStore {
  private p: Profile;
  private subs = new Set<Sub>();
  constructor(readonly kv: KV = safeStorage()) {
    this.p = loadProfile(kv);
  }
  get(): Profile {
    return this.p;
  }
  /** 修改并立即保存 */
  update(fn: (p: Profile) => void): void {
    fn(this.p);
    saveProfile(this.kv, this.p);
    for (const s of this.subs) s(this.p);
  }
  /** 存档被外部改写（比如从备份恢复）后重新读取 */
  reload(): void {
    this.p = loadProfile(this.kv);
    for (const s of this.subs) s(this.p);
  }
  /** 清除全部存档 */
  reset(): void {
    this.kv.remove(PROFILE_KEY);
    this.p = defaultProfile();
    saveProfile(this.kv, this.p);
    for (const s of this.subs) s(this.p);
  }
  subscribe(fn: Sub): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
}
