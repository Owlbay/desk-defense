/**
 * 弹窗 / 对话框 / 抽屉 / 横幅的进场和退场：全游戏只有这一套。
 *
 * 样式在 src/styles/doodle.css「弹窗进退场」：
 *   .dd-pop        带遮罩的弹窗（遮罩淡入，里面的纸片"拍"到位）
 *   .dd-pop-solo   没有遮罩的浮层（下拉菜单、横幅、提示、便利贴、抽屉）
 *   .is-closing    退场（反向、更快）
 *
 * 用法：
 *   openPop(parent, el)           挂到 parent 上并播进场
 *   pop(el) / pop(el, 'solo')     只做标记（节点由别处挂载；挂上去时自动播进场）
 *   showPop(el)                   反复显示 / 隐藏的浮层：重新显示
 *   closePop(el)                  播退场，播完再移除节点
 *   closePop(el, { keep: true })  播退场，播完设 hidden（节点留着下次用）
 *   closePop(el, { shield, before })  整页视图用：退场期间自己仍挡住点击，移除前先跑 before（销毁里面的东西）
 *   flushPop(el)                  还在播退场的立刻收尾（同一类视图马上要再开一个时用）
 *
 * 焦点、Esc、点遮罩关闭仍由各弹窗自己处理：closePop 只负责"播完再拿走"，
 * 退场期间节点带 inert，不接收点击和键盘焦点。
 * "减少动画"或系统的减少动态效果开启时不等动画，立即移除。
 */

import { reducedMotion } from './motionPref';

export type PopKind = 'scrim' | 'solo';

/** 退场时长（毫秒），与 motion.css 的 --dur-s 一致 */
export const POP_OUT_MS = 160;

const CLOSING = 'is-closing';
const SHIELD = 'popShield';
const timers = new WeakMap<HTMLElement, { id: number; finish: () => void }>();

function cancel(el: HTMLElement): void {
  const tm = timers.get(el);
  if (tm) {
    clearTimeout(tm.id);
    timers.delete(el);
  }
}

/** 退场期间不接收点击和焦点。shield：节点自己仍是点击目标（挡住后面的页面），里面的子节点 inert */
function setInert(el: HTMLElement, on: boolean, shield: boolean): void {
  const targets = shield ? (Array.from(el.children) as HTMLElement[]) : [el];
  for (const x of targets) {
    if (on) {
      if (shield && !x.hasAttribute('inert')) x.dataset[SHIELD] = '1';
      x.setAttribute('inert', '');
    } else if (!shield || x.dataset[SHIELD]) {
      x.removeAttribute('inert');
      delete x.dataset[SHIELD];
    }
  }
}

/** 标记成弹窗（挂进文档时自动播进场）。返回原元素，方便套在 h(...) 外面 */
export function pop<T extends HTMLElement>(el: T, kind: PopKind = 'scrim'): T {
  cancel(el);
  el.classList.remove(CLOSING);
  setInert(el, false, false);
  setInert(el, false, true);
  el.classList.add(kind === 'solo' ? 'dd-pop-solo' : 'dd-pop');
  return el;
}

/** 挂到 parent 上并播进场 */
export function openPop<T extends HTMLElement>(parent: Node, el: T, kind: PopKind = 'scrim'): T {
  parent.appendChild(pop(el, kind));
  return el;
}

/** 反复显示 / 隐藏的浮层：重新显示（取消还没播完的退场） */
export function showPop(el: HTMLElement, kind: PopKind = 'scrim'): void {
  pop(el, kind);
  el.hidden = false;
}

/** 正在播退场（节点还在文档里，但已经不算"打开着"） */
export function isClosing(el: Element | null | undefined): boolean {
  return !!el && el.classList.contains(CLOSING);
}

export interface CloseOptions {
  /** 播完后设 hidden 而不是移除节点 */
  keep?: boolean;
  /**
   * 整页视图用：退场期间节点自己仍挡住点击（不会点到后面的页面），改为把子节点设成 inert。
   * 默认整个节点 inert，点击会落到它后面。
   */
  shield?: boolean;
  /** 退场播完、节点移除 / 隐藏之前调用（销毁里面的东西：销毁顺序和不播退场时一样，只是整体晚一个退场时长） */
  before?: () => void;
  /** 节点移除 / 隐藏之后调用 */
  then?: () => void;
}

/** 播退场，播完再移除（或隐藏）节点。重复调用无副作用 */
export function closePop(el: HTMLElement | null | undefined, o: CloseOptions = {}): void {
  if (!el) return;
  const finish = (): void => {
    timers.delete(el);
    try {
      o.before?.();
    } catch (e) {
      console.error(e);
    }
    if (o.keep) {
      el.hidden = true;
      el.classList.remove(CLOSING);
      setInert(el, false, !!o.shield);
    } else el.remove();
    o.then?.();
  };
  if (timers.has(el)) return;
  if (!el.isConnected || el.hidden || reducedMotion()) {
    finish();
    return;
  }
  el.classList.add(CLOSING);
  setInert(el, true, !!o.shield);
  // 用定时器而不是 animationend：标签页在后台、动画被别的规则关掉时也一定会收尾
  timers.set(el, { id: window.setTimeout(finish, POP_OUT_MS), finish });
}

/** 还在播退场的节点立刻收尾（跑 before、移除 / 隐藏、跑 then）；没在退场时什么也不做 */
export function flushPop(el: HTMLElement | null | undefined): void {
  const tm = el && timers.get(el);
  if (!tm) return;
  clearTimeout(tm.id);
  tm.finish();
}

// ── 把键盘焦点圈在最上层的模态弹窗里 ──
// 模态弹窗 = 带遮罩的 .overlay（pop / openPop 的 'scrim' 类）。Tab 走到头就绕回去，不会落到遮罩后面的页面上。
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function topModal(): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`.overlay.dd-pop:not(.${CLOSING}):not([hidden])`);
  return all.length ? all[all.length - 1] : null;
}

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (x) => !(x as HTMLButtonElement).disabled && !x.closest('[inert], [hidden]') && x.getClientRects().length > 0,
  );
}

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab' || ev.defaultPrevented) return;
    const modal = topModal();
    if (!modal) return;
    const list = focusables(modal);
    if (!list.length) {
      ev.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const cur = document.activeElement as HTMLElement | null;
    const inside = !!cur && modal.contains(cur);
    if (ev.shiftKey ? !inside || cur === first : !inside || cur === last) {
      ev.preventDefault();
      (ev.shiftKey ? last : first).focus();
    }
  });
}
