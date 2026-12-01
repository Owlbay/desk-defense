/**
 * 传奇专精（文档 11）在信息面板里的显示逻辑：纯函数、不碰 DOM，方便单测。
 * 三条线：特性一 / 特性二 / 神话能力，各 0..3 级，任意顺序花金币点；神话能力点到 1 级后自动释放。
 */
import type { SpecLine, TowerInfo } from '../../core/types';
import { fmtNumber, t } from '../../i18n';
import { fmtSec } from './context';

type Ability = NonNullable<TowerInfo['ability']>;

/** 一个专精按钮的显示状态 */
export interface SpecView {
  track: 0 | 1 | 2;
  /** 「特性一 / 特性二 / 神话能力」 */
  label: string;
  name: string;
  level: number;
  max: number;
  /** 价格文字（「120 金」）；满级为「满级」 */
  price: string;
  /** max = 已满级；poor = 买不起；ok = 可以点 */
  state: 'max' | 'poor' | 'ok';
  /** 提示 / 读屏：线名、等级、说明、下一级价格 */
  title: string;
}

/** 专精线名称 */
export const specTrackName = (track: number): string => t(`ui.spec.track.${track === 1 ? 1 : track === 2 ? 2 : 0}`);

/** 经验折扣大于这个比例才显示 */
const DISC_MIN = 0.005;

export function specView(line: SpecLine, discount = 0): SpecView {
  const label = specTrackName(line.track);
  const maxed = line.cost === null || line.level >= line.max;
  const state: SpecView['state'] = maxed ? 'max' : line.canAfford ? 'ok' : 'poor';
  const price = maxed ? t('ui.spec.max') : t('ui.info.gold', { n: fmtNumber(line.cost ?? 0) });
  const d = Math.round(discount * 100);
  const next = maxed
    ? t('ui.spec.maxed')
    : discount > DISC_MIN
      ? t('ui.spec.nextDisc', { n: fmtNumber(line.cost ?? 0), d })
      : t('ui.spec.next', { n: fmtNumber(line.cost ?? 0) });
  const lv = t('ui.spec.lv', { n: line.level, max: line.max });
  const lines = [t('ui.spec.head', { track: label, name: line.name, lv }), line.desc];
  if (line.kind === 'ability') lines.push(t('ui.spec.autoNote'));
  lines.push(state === 'poor' ? `${next} · ${t('ui.spec.poor')}` : next);
  return { track: line.track, label, name: line.name, level: line.level, max: line.max, price, state, title: lines.join('\n') };
}

/** 快捷键 U 点哪条：等级最低、没满的那条（同级按特性一 → 特性二 → 神话能力，与核心的旧「进化」指令一致） */
export function nextSpecTrack(spec: readonly SpecLine[] | undefined): 0 | 1 | 2 | null {
  let best: SpecLine | null = null;
  for (const l of spec ?? []) {
    if (l.cost === null || l.level >= l.max) continue;
    if (!best || l.level < best.level || (l.level === best.level && l.track < best.track)) best = l;
  }
  return best ? best.track : null;
}

/** 神话能力的冷却显示（只读，自动释放）：fill = 已充好的比例 0..1 */
export interface AbilityStatus {
  fill: number;
  ready: boolean;
  text: string;
}

export function abilityStatus(ab: Ability | undefined, level: number): AbilityStatus | null {
  if (!ab || level < 1) return null;
  if (ab.maxCharges !== undefined) {
    const n = ab.charges ?? 0;
    return {
      fill: ab.maxCharges > 0 ? Math.min(1, n / ab.maxCharges) : 0,
      ready: n > 0,
      text: t('ui.spec.charge', { n, max: ab.maxCharges }),
    };
  }
  const cd = Math.max(0, ab.cd);
  const fill = ab.cdMax > 0 ? Math.max(0, Math.min(1, 1 - cd / ab.cdMax)) : 1;
  return ab.ready || cd <= 0
    ? { fill: 1, ready: true, text: t('ui.spec.cdReady') }
    : { fill, ready: false, text: t('ui.spec.cdLeft', { s: fmtSec(cd) }) };
}

/** 头部经验条（Lv10 之后的经验 = 下一次专精的折扣） */
export function specXpText(i: Pick<TowerInfo, 'evoXp' | 'evoXpNext' | 'evolveDiscount' | 'specPoints'>, allMax: boolean): string {
  if (allMax || (i.evoXpNext ?? 0) <= 0) return t('ui.spec.allMax');
  if (i.evoXp >= i.evoXpNext) return t('ui.spec.discFull', { n: Math.round((i.evolveDiscount ?? 0) * 100) });
  return t('ui.spec.discXp', { a: fmtNumber(Math.floor(i.evoXp)), b: fmtNumber(Math.ceil(i.evoXpNext)) });
}
