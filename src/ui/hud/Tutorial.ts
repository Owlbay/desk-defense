import type { GameEvent } from '../../core/types';
import { fmtRatio, maxCells } from '../../game/route-length';
import { ui } from '../../game/UiStore';
import { onLocaleChange, t } from '../../i18n';
import { audio } from '../audio';
import { h, setText } from '../dom';
import { closePop } from '../modal';
import type { GameCtx } from './context';
import { firstStep, ghostSegment, type LessonEvent, lessonStep, MAZE_STEPS, type MazeStep } from './maze-lesson';
import type { MazeGuide } from './MazeGuide';

/**
 * 第一章新手引导（文档 01 §6）：不阻塞操作的气泡提示，指向相关按钮，每条只出现一次。
 */

export type TutorialStep =
  | 'ch1-place'
  | 'ch1-start'
  | 'ch1-wall'
  | 'ch1-upgrade'
  | 'ch1-sell'
  // 摆迷宫小教学（放下第一座铅笔之后；步骤推进见 maze-lesson.ts）
  | MazeStep
  // 所有模式通用的一次性提示（文档 09 / 11）
  | 'tip-event'
  | 'tip-evolve'
  // 对局里的 AI 按钮（第一次出现时）
  | 'tip-ai';

interface Targets {
  build(id: 'pencil' | 'wall'): HTMLElement | null;
  start(): HTMLElement | null;
  info(): HTMLElement | null;
  board(): HTMLElement | null;
  /** 随机事件横幅 / 即将发生时间轴 */
  events(): HTMLElement | null;
  /** 顶栏的 AI 按钮 */
  ai(): HTMLElement | null;
}

interface Active {
  step: TutorialStep;
  bubble: HTMLElement;
  ring: HTMLElement;
  target: () => HTMLElement | null;
  /** 摆迷宫教学：路线长度那一行、「按推荐摆放」按钮 */
  route?: HTMLElement;
  place?: HTMLButtonElement;
  /** 手机竖屏的提示条：「展开 / 收起」按钮、当前是否展开、上次排版时的状态（没变就不重新量） */
  fold: HTMLButtonElement;
  open: boolean;
  dockKey: string;
}

const isMaze = (s: TutorialStep | undefined): s is MazeStep => !!s && (MAZE_STEPS as readonly string[]).includes(s);

/** 非引导性的一次性提示（不要求玩家点某个地方）：气泡不拦截棋盘点击，只有「知道了」能点 */
const isTip = (s: TutorialStep): boolean => s === 'tip-ai' || s === 'tip-event' || s === 'tip-evolve';

/** 气泡文字：ui.tutorial.<step>.title / .body */
const text = (step: TutorialStep): { title: string; body: string } => {
  return { title: t(`ui.tutorial.${step}.title`), body: t(`ui.tutorial.${step}.body`) };
};

export class Tutorial {
  private active: Active | null = null;
  private queue: TutorialStep[] = [];
  private raf = 0;
  private offLocale: () => void;
  private offBoard: () => void = () => {};
  readonly enabled: boolean;
  /** 摆迷宫教学开始时的路线格数（气泡里显示「路线 A → B 格」） */
  private routeFrom = 0;

  constructor(
    private ctx: GameCtx,
    private tg: Targets,
    private maze?: MazeGuide,
  ) {
    const o = ctx.opts;
    this.enabled = o.mode === 'campaign' && o.map === 'ch1';
    // 语言切换：正在显示的气泡就地换成新语言
    this.offLocale = onLocaleChange(() => this.relabel());
    if (maze && this.enabled) maze.onChange = () => this.onTerrain();
    // 手机竖屏：展开的提示条盖着塔栏和开波按钮，玩家一碰棋盘就收回成一条
    const board = tg.board();
    if (board) {
      const onDown = (): void => this.setOpen(false);
      board.addEventListener('pointerdown', onDown, { capture: true, passive: true });
      this.offBoard = () => board.removeEventListener('pointerdown', onDown, { capture: true });
    }
  }

  /** 手机竖屏提示条：展开（完整说明 + 全部按钮）/ 收起（一条） */
  private setOpen(open: boolean): void {
    const a = this.active;
    if (!a || a.open === open) return;
    a.open = open;
    this.position();
  }

  private relabel(): void {
    const a = this.active;
    if (!a) return;
    const tx = text(a.step);
    const title = a.bubble.querySelector<HTMLElement>('.coach-title');
    const body = a.bubble.querySelector<HTMLElement>('.coach-body');
    const ok = a.bubble.querySelector<HTMLElement>('.coach-ok');
    if (title) setText(title, tx.title);
    if (body) setText(body, tx.body);
    if (ok) setText(ok, t('ui.tutorial.ok'));
    const skip = a.bubble.querySelector<HTMLElement>('.coach-skip');
    if (skip) setText(skip, t('ui.tutorial.skip'));
    if (a.place) setText(a.place, t('ui.tutorial.mazePlace'));
    a.dockKey = '';
    this.refreshMaze();
  }

  private seen(s: TutorialStep): boolean {
    return !!this.ctx.app.store.get().tutorial[s];
  }

  private markSeen(s: TutorialStep): void {
    this.ctx.app.store.update((p) => {
      p.tutorial[s] = true;
    });
  }

  start(): void {
    // AI 按钮的一次性提示：第一章新手引导期间不打扰（第 1 波结束后再出现）
    if (!this.enabled || this.seen('ch1-start')) this.show('tip-ai');
    if (!this.enabled) return;
    const st = this.ctx.world.state;
    if (st.wave === 0 && st.phase === 'build') {
      if (!this.seen('ch1-place') && st.towers.size === 0) this.show('ch1-place');
      else this.afterPlace();
    }
  }

  /** 放下第一座塔之后：先上摆迷宫小教学（没看过的话），再提示开波 */
  private afterPlace(): void {
    const step = this.maze ? firstStep((s) => this.seen(s)) : null;
    if (step) this.show(step);
    else this.show('ch1-start');
  }

  // ───────────── 摆迷宫小教学 ─────────────

  /** 地形变化 / 规划算好：按已建好的推荐段推进，刷新气泡里的路线长度 */
  private onTerrain(): void {
    const cur = this.active?.step;
    if (!isMaze(cur) || !this.maze?.ready) return;
    this.lesson({ type: 'progress', built: this.maze.built() });
  }

  private lesson(ev: LessonEvent): void {
    const cur = this.active?.step;
    if (!isMaze(cur)) return;
    const r = lessonStep(cur, ev);
    for (const s of r.seen) this.markSeen(s);
    // 第一排墙亲手摆过了：第 1 波后那条「用书本墙改路线」就不用再讲
    if (ev.type === 'progress' && r.seen.includes('ch1-maze-row')) this.markSeen('ch1-wall');
    if (r.step === cur) {
      this.refreshMaze();
      return;
    }
    this.hide();
    const next: TutorialStep | null | undefined = r.step ?? (ev.type === 'abort' ? this.queue.shift() : 'ch1-start');
    if (next) setTimeout(() => this.show(next), 250);
  }

  /** 气泡里的路线长度、「按推荐摆放」按钮的状态 */
  private refreshMaze(): void {
    const a = this.active;
    if (!a || !isMaze(a.step)) return;
    if (a.route) {
      const now = maxCells(this.ctx.world.currentPaths());
      const from = this.routeFrom || now;
      setText(a.route, now > 0 ? t('ui.tutorial.mazeRoute', { from, to: now, r: fmtRatio(now / Math.max(1, from)) }) : '');
    }
    if (a.place) {
      const seg = ghostSegment(a.step);
      a.place.hidden = seg === null || !this.maze?.ready || !ui.state.mazeLesson?.length;
    }
  }

  /** 「按推荐摆放」：只摆金币够的部分 */
  private placeSuggested(): void {
    if (!this.maze) return;
    const r = this.maze.placeLesson();
    if (r.short) this.ctx.toast(r.placed > 0 ? t('ui.tutorial.mazePartial', { n: r.placed }) : t('ui.tutorial.mazeNoGold'), 'warn');
  }

  onEvent(ev: GameEvent): void {
    const cur = this.active?.step;
    // 通用提示：任何模式下第一次遇到时出现
    switch (ev.type) {
      case 'randomEvent':
        if (ev.phase !== 'end') this.show('tip-event');
        break;
      case 'levelUp':
        if (ev.level >= 10) this.show('tip-evolve');
        break;
      case 'evolve':
        if (cur === 'tip-evolve') this.done();
        break;
      case 'waveEnd':
        this.show('tip-ai');
        break;
    }
    if (!this.enabled) return;
    switch (ev.type) {
      case 'place':
        if (cur === 'ch1-place') {
          this.done();
          this.afterPlace();
        } else if (cur === 'ch1-wall' && ev.tower === 'wall') this.done();
        break;
      case 'waveStart':
        if (isMaze(cur)) {
          // 教学途中直接开波：剩下的步骤和「开始第 1 波」都不用再提示
          this.lesson({ type: 'abort' });
          this.ack('ch1-start');
        }
        if (cur === 'ch1-start' || cur === 'ch1-place') this.done();
        break;
      case 'waveEnd':
        if (ev.wave === 1) this.show('ch1-wall');
        else if (ev.wave === 2) this.show('ch1-upgrade');
        else if (ev.wave === 4) this.show('ch1-sell');
        break;
      case 'levelUp':
        if (cur === 'ch1-upgrade' && !ev.byXp) this.done();
        break;
      case 'sell':
        if (cur === 'ch1-sell') this.done();
        break;
      case 'gameOver':
        this.hide();
        break;
    }
  }

  private targetFor(s: TutorialStep): () => HTMLElement | null {
    switch (s) {
      case 'ch1-place':
        return () => this.tg.build('pencil');
      case 'ch1-start':
        return () => this.tg.start();
      case 'ch1-wall':
        return () => this.tg.build('wall');
      case 'ch1-upgrade':
      case 'ch1-sell':
        return () => this.tg.info() ?? this.tg.board();
      case 'ch1-maze-row':
      case 'ch1-maze-snake':
      case 'ch1-maze-lanes':
        return () => this.tg.board();
      case 'tip-event':
        return () => this.tg.events() ?? this.tg.board();
      case 'tip-evolve':
        return () => this.tg.info() ?? this.tg.board();
      case 'tip-ai':
        return () => this.tg.ai();
    }
  }

  show(s: TutorialStep): void {
    if (this.seen(s)) return;
    if (this.active) {
      if (this.active.step === s) return;
      if (!this.queue.includes(s)) this.queue.push(s);
      return;
    }
    const tx = text(s);
    const maze = isMaze(s);
    const ok = h(
      'button.btn.small.coach-ok',
      {
        onclick: () => {
          audio.play('click');
          if (maze) this.lesson({ type: 'ok' });
          else this.done();
        },
      },
      t('ui.tutorial.ok'),
    );
    let route: HTMLElement | undefined;
    let place: HTMLButtonElement | undefined;
    let actions: HTMLElement = ok;
    if (maze) {
      route = h('div.coach-route.dd-badge', { attrs: { 'aria-live': 'polite' } });
      place = h<HTMLButtonElement>(
        'button.btn.small.primary.coach-place',
        {
          onclick: () => {
            audio.play('click');
            this.placeSuggested();
          },
        },
        t('ui.tutorial.mazePlace'),
      );
      const skip = h(
        'button.btn.small.coach-skip',
        {
          onclick: () => {
            audio.play('click');
            this.lesson({ type: 'skip' });
          },
        },
        t('ui.tutorial.skip'),
      );
      actions = h('div.coach-actions', null, skip, place, ok);
      if (s === 'ch1-maze-row') this.routeFrom = maxCells(this.ctx.world.currentPaths());
      // 幽灵墙要点得到：收起塔栏里选中的塔（选着铅笔时点幽灵格会放铅笔）
      if (ui.state.build && ui.state.build !== 'wall') ui.set({ build: null, pending: null });
    }
    // 手机竖屏的提示条（见 dockRect）：点标题 / 正文或这个按钮展开、收起。其他布局里按钮不显示
    const toggle = (): void => {
      const a = this.active;
      if (!a || a.bubble.dataset.dock === undefined) return;
      if (!a.open && a.bubble.dataset.more === undefined) return;
      audio.play('click');
      this.setOpen(!a.open);
    };
    const fold = h<HTMLButtonElement>(
      'button.coach-fold',
      {
        attrs: { type: 'button', 'aria-expanded': 'false' },
        onclick: (e: Event) => {
          e.stopPropagation();
          toggle();
        },
      },
      h('span.coach-fold-label'),
      h('span.coach-fold-ico', { attrs: { 'aria-hidden': 'true' } }),
    );
    const bubble = h(
      'div.coach.dd-pop-solo',
      { attrs: { role: 'note' }, data: { step: s, ...(maze ? { maze: '' } : isTip(s) ? { passive: '' } : {}) } },
      h('div.coach-title', { onclick: toggle }, tx.title),
      fold,
      h('div.coach-body', { onclick: toggle }, tx.body),
      route ?? null,
      actions,
      h('span.coach-arrow'),
    );
    const ring = h('div.coach-ring');
    this.ctx.root.append(ring, bubble);
    // 摆迷宫的说明长：先展开给玩家读（向下盖住塔栏，不盖棋盘），碰棋盘后收成一条
    this.active = { step: s, bubble, ring, target: this.targetFor(s), route, place, fold, open: maze, dockKey: '' };
    if (maze) {
      if (!this.routeFrom) this.routeFrom = maxCells(this.ctx.world.currentPaths());
      this.maze?.setLesson(ghostSegment(s));
      this.refreshMaze();
      this.onTerrain();
    }
    // 目标基本是静止的界面元素：前几帧立即定位，之后每 6 帧（约 10 次/秒）才重新量一次位置，
    // 避免每帧读布局；提示圈的呼吸动画由 CSS 完成。
    let n = 0;
    const loop = () => {
      if (n < 3 || n % 6 === 0) this.position();
      n++;
      this.raf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.raf);
    loop();
  }

  private position(): void {
    const a = this.active;
    if (!a) return;
    const tgt = a.target();
    const root = this.ctx.root.getBoundingClientRect();
    const bw = a.bubble.offsetWidth;
    const bh = a.bubble.offsetHeight;
    const put = (left: number, top: number, side: string): void => {
      a.bubble.style.left = `${left}px`;
      a.bubble.style.top = `${top}px`;
      a.bubble.dataset.side = side;
    };
    const hasTarget = !!tgt && tgt.isConnected && tgt.getClientRects().length > 0;
    if (!hasTarget) {
      // 找不到目标：不画圈
      a.ring.style.opacity = '0';
      delete a.ring.dataset.k;
    }
    // 手机竖屏：不做悬浮气泡，改成停在棋盘下面那一条里的提示条（不盖棋盘、入口、出口和顶栏数值）
    const dock = this.dockRect();
    if (dock) {
      if (hasTarget) this.ringAt(a, tgt.getBoundingClientRect(), root);
      this.layoutDock(a, dock, root);
      return;
    }
    this.undock(a);
    // 桌面横屏的两处「不挡东西」的位置：侧栏空档（优先）、棋盘左下角
    const desk = this.deskSpots(root, bw, bh);
    if (!hasTarget) {
      // 气泡放到不挡棋盘的位置
      const spot = desk?.slot ?? desk?.corner;
      if (spot) put(spot.left, spot.top, 'none');
      else put((root.width - bw) / 2, Math.max(10, Math.min(root.height - bh - 10, root.height * 0.3)), 'none');
      return;
    }
    const r = tgt.getBoundingClientRect();
    const x = r.left - root.left;
    const y = r.top - root.top;
    this.ringAt(a, r, root);
    const cx = x + r.width / 2;
    const cy = y + r.height / 2;
    if (desk) {
      // 目标是塔栏 / 开波 / AI 按钮、整块棋盘（摆迷宫）或事件横幅：气泡不贴着目标放（会盖住要点的格子、入口和状态栏），
      // 侧栏空档有位置就放那里，没有（选中了塔）就放棋盘左下角；提示圈仍然圈着目标。
      // 目标是塔信息面板（升级 / 出售 / 专精）时照旧放在面板左侧，箭头指着面板
      const spot = tgt.closest('.g-info') ? null : (desk.slot ?? desk.corner);
      if (spot) {
        // 贴着波次面板上沿放时，目标正好是下面的开波按钮：带向下的箭头
        const below = spot === desk.slot && !!tgt.closest('.g-wave');
        put(spot.left, spot.top, below ? 'top' : 'none');
        a.bubble.style.setProperty('--ax', `${Math.max(14, Math.min(bw - 14, cx - spot.left))}px`);
        return;
      }
    }
    const margin = 10;
    const gap = 14;
    const clampX = (v: number) => Math.max(margin, Math.min(root.width - bw - margin, v));
    const clampY = (v: number) => Math.max(margin, Math.min(root.height - bh - margin, v));
    // 横屏时目标在棋盘旁边的面板里：气泡要越过整块面板放到棋盘上，
    // 否则会盖住同一面板里的其他按钮（塔栏、顶栏数值）
    let edgeL = x;
    let edgeR = x + r.width;
    const board = this.ctx.landscape() ? this.tg.board() : null;
    if (board && board !== tgt) {
      const br = board.getBoundingClientRect();
      if (r.left >= br.right - 1) edgeL = br.right - root.left;
      else if (r.right <= br.left + 1) edgeR = br.left - root.left;
    }
    // 竖屏时目标在底部操作区（塔栏 / 技能 / 开波）：气泡放到塔栏上方，不挡住这几排按钮
    let edgeT = y;
    if (!board) {
      const build = this.ctx.root.querySelector<HTMLElement>('.g-build');
      const bt = build && build.getClientRects().length > 0 ? build.getBoundingClientRect().top : null;
      if (bt !== null && r.top >= bt - 1) edgeT = bt - root.top;
    }
    // 四个方向各剩多少空间（负数 = 放不下）
    const room = {
      top: edgeT - gap - bh - margin,
      bottom: root.height - margin - (y + r.height + gap + bh),
      left: edgeL - gap - bw - margin,
      right: root.width - margin - (edgeR + gap + bw),
    };
    type Side = keyof typeof room;
    // 横屏时界面在两侧，气泡优先放到棋盘一侧（不挡塔栏 / 开波按钮）；竖屏优先放上面
    const order: Side[] = this.ctx.landscape() ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right'];
    let left: number;
    let top: number;
    let side: string;
    const big = r.width * r.height > root.width * root.height * 0.3;
    // 大目标里只有棋盘（或四周都放不下时）才把气泡放进目标内部；
    // 横置手机上的塔信息卡也很大，但气泡放进去会盖住「升级 / 出售」
    if (big && (tgt === this.tg.board() || !order.some((s) => room[s] >= 0))) {
      // 目标是整块棋盘之类的大区域：放在它里面靠上，不带箭头；
      // 摆迷宫教学的幽灵墙在入口一侧（上方），气泡改放到棋盘里靠下
      left = clampX(cx - bw / 2);
      top = isMaze(a.step) ? clampY(y + r.height - bh - 12) : clampY(y + Math.min(72, r.height * 0.18));
      side = 'none';
    } else {
      const pick: Side = order.find((s) => room[s] >= 0) ?? order.reduce((best, s) => (room[s] > room[best] ? s : best));
      side = pick;
      if (pick === 'top' || pick === 'bottom') {
        left = clampX(cx - bw / 2);
        top = clampY(pick === 'top' ? edgeT - gap - bh : y + r.height + gap);
      } else {
        top = clampY(cy - bh / 2);
        left = clampX(pick === 'left' ? edgeL - gap - bw : edgeR + gap);
      }
    }
    put(left, top, side);
    const arrowX = Math.max(14, Math.min(bw - 14, cx - left));
    a.bubble.style.setProperty('--ax', `${arrowX}px`);
    a.bubble.style.setProperty('--ay', `${Math.max(14, Math.min(bh - 14, cy - top))}px`);
  }

  /** 提示圈圈住目标（位置没变就不动） */
  private ringAt(a: Active, r: DOMRect, root: DOMRect): void {
    const x = r.left - root.left;
    const y = r.top - root.top;
    const ringKey = `${Math.round(x)},${Math.round(y)},${Math.round(r.width)},${Math.round(r.height)}`;
    if (a.ring.dataset.k === ringKey) return;
    a.ring.dataset.k = ringKey;
    a.ring.style.opacity = '1';
    a.ring.style.transform = `translate(${x - 4}px, ${y - 4}px)`;
    a.ring.style.width = `${r.width + 8}px`;
    a.ring.style.height = `${r.height + 8}px`;
  }

  /**
   * 手机竖屏（宽 < 700）下提示条停靠的那一条，其他布局返回 null：
   * - 平时是棋盘和塔栏之间的信息栏（那里只有一句提示或建造说明）：收起时正好盖住这一条，展开时向下盖住塔栏和波次栏；
   * - 选中了塔时信息卡是一张盖住信息栏 + 塔栏的纸片（升级 / 出售在上面）：提示条让到最底下的波次栏，展开时向上长。
   * 两种情况都不碰棋盘。
   */
  private dockRect(): { rect: DOMRect; up: boolean } | null {
    const game = this.ctx.root;
    if (this.ctx.landscape() || game.clientWidth >= 700) return null;
    const info = game.querySelector<HTMLElement>('.g-info');
    if (!info || info.getClientRects().length === 0) return null;
    if (getComputedStyle(info).position !== 'absolute') return { rect: info.getBoundingClientRect(), up: false };
    const wave = game.querySelector<HTMLElement>('.g-wave');
    if (!wave || wave.getClientRects().length === 0) return null;
    return { rect: wave.getBoundingClientRect(), up: true };
  }

  /** 把气泡排成停靠的提示条（收起：一条，正文按能放下的整行数截断；展开：完整说明） */
  private layoutDock(a: Active, dock: { rect: DOMRect; up: boolean }, root: DOMRect): void {
    const b = a.bubble;
    const r = dock.rect;
    const key = [
      a.step,
      a.open,
      dock.up,
      Math.round(r.left),
      Math.round(r.top),
      Math.round(r.width),
      Math.round(r.height),
      Math.round(root.height),
      a.place?.hidden,
      a.route?.textContent?.length,
    ].join();
    if (a.dockKey === key && b.dataset.dock !== undefined) return;
    a.dockKey = key;
    const body = b.querySelector<HTMLElement>('.coach-body');
    const title = b.querySelector<HTMLElement>('.coach-title');
    b.dataset.dock = dock.up ? 'up' : 'down';
    b.dataset.side = 'none';
    b.style.left = `${r.left - root.left + 4}px`;
    b.style.width = `${r.width - 8}px`;
    const top = r.top - root.top;
    // 先按收起的样子量一遍：正文能放下几整行、有没有被截断（决定要不要给「展开」）
    delete b.dataset.open;
    b.style.height = `${r.height}px`;
    b.style.maxHeight = '';
    b.style.top = `${top}px`;
    let clipped = false;
    if (body && title) {
      body.style.removeProperty('--coach-lines');
      const cs = getComputedStyle(b);
      const lh = parseFloat(getComputedStyle(body).lineHeight) || 16;
      const gap = parseFloat(cs.rowGap) || 0;
      const routeH = a.route && a.route.offsetHeight > 0 ? a.route.offsetHeight + gap : 0;
      const inner = r.height - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth);
      const avail = inner - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - title.offsetHeight - gap - routeH;
      const lines = Math.max(1, Math.floor((avail + 1) / lh));
      body.style.setProperty('--coach-lines', String(lines));
      clipped = body.scrollHeight > body.clientHeight + 1;
    }
    // 摆迷宫的「跳过教学 / 知道了」只在展开后出现，所以一定给「展开」
    const more = clipped || isMaze(a.step);
    if (more) b.dataset.more = '';
    else delete b.dataset.more;
    const open = a.open && more;
    a.fold.setAttribute('aria-expanded', String(open));
    setText(a.fold.firstElementChild as HTMLElement, open ? t('ui.tutorial.less') : t('ui.tutorial.more'));
    if (!open) return;
    b.dataset.open = '';
    b.style.height = 'auto';
    if (dock.up) {
      b.style.maxHeight = `${Math.max(r.height, r.bottom - root.top - 6)}px`;
      b.style.top = `${Math.max(6, r.bottom - root.top - b.offsetHeight)}px`;
    } else b.style.maxHeight = `${Math.max(r.height, root.height - top - 4)}px`;
  }

  /** 离开手机竖屏布局（转屏、窗口变宽）：还原成普通气泡 */
  private undock(a: Active): void {
    const b = a.bubble;
    if (b.dataset.dock === undefined) return;
    delete b.dataset.dock;
    delete b.dataset.open;
    delete b.dataset.more;
    a.dockKey = '';
    b.style.width = '';
    b.style.height = '';
    b.style.maxHeight = '';
  }

  /**
   * 桌面横屏（非紧凑）下气泡的两处落点，坐标相对 root：
   * - slot：侧栏里塔栏与波次面板之间的空档，贴着波次面板上沿。只在没选中塔时可用
   *   （那里只有键盘小抄或建造说明；选中塔后是升级 / 出售，不能盖）。
   * - corner：棋盘左下角——离入口（上方）、出口（下方正中）、Boss 血条和状态栏都远。
   * 其他布局返回 null，沿用「贴着目标找空位」的老办法。
   */
  private deskSpots(
    root: DOMRect,
    bw: number,
    bh: number,
  ): { slot: { left: number; top: number } | null; corner: { left: number; top: number } | null } | null {
    const game = this.ctx.root;
    if (!this.ctx.landscape() || game.dataset.compact !== undefined) return null;
    const rect = (sel: string): DOMRect | null => {
      const e = game.querySelector<HTMLElement>(sel);
      return e && e.getClientRects().length > 0 ? e.getBoundingClientRect() : null;
    };
    let slot: { left: number; top: number } | null = null;
    const build = rect('.g-build');
    const wave = rect('.g-wave');
    const kind = game.querySelector<HTMLElement>('.g-info')?.dataset.kind ?? 'hint';
    if (build && wave && (kind.startsWith('hint') || kind === 'build')) {
      const top = wave.top - 10 - bh;
      if (top >= build.bottom + 6 && build.width >= bw)
        slot = { left: build.left + (build.width - bw) / 2 - root.left, top: top - root.top };
    }
    let corner: { left: number; top: number } | null = null;
    const board = this.tg.board()?.getBoundingClientRect();
    if (board && board.width >= bw + 20 && board.height >= bh + 20)
      corner = { left: board.left + 10 - root.left, top: board.bottom - bh - 12 - root.top };
    return { slot, corner };
  }

  /** 玩家已经用过对应的按钮：正在显示就收起，否则直接记为已看过 */
  ack(s: TutorialStep): void {
    if (this.active?.step === s) this.done();
    else if (!this.seen(s)) {
      this.queue = this.queue.filter((q) => q !== s);
      this.markSeen(s);
    }
  }

  private done(): void {
    const a = this.active;
    if (!a) return;
    this.markSeen(a.step);
    this.hide();
    const next = this.queue.shift();
    if (next) setTimeout(() => this.show(next), 250);
  }

  hide(): void {
    const a = this.active;
    cancelAnimationFrame(this.raf);
    if (!a) return;
    this.active = null;
    if (isMaze(a.step)) this.maze?.setLesson(null);
    a.ring.classList.add('out');
    setTimeout(() => a.ring.remove(), 200);
    closePop(a.bubble);
  }

  destroy(): void {
    this.offLocale();
    this.offBoard();
    this.queue = [];
    this.hide();
  }
}
