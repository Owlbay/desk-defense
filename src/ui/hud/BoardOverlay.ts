import type { CrateChoice, GameEvent, RandomEventState, WavePreview, WorldState } from '../../core/types';
import { GRID_COLS } from '../../core/types';
import { t } from '../../i18n';
import { boardRectIn } from '../../render/layout';
import { enemyIcon } from '../assets';
import { ENEMY_META } from '../coreMeta';
import { fmtNum, h, img, setText } from '../dom';
import { G } from '../icons';
import { closePop } from '../modal';
import { anim, replay } from './motion';

type RandomEv = Extract<GameEvent, { type: 'randomEvent' }>;
const TONE_GLYPH: Record<RandomEventState['tone'], string> = { bad: G.warn, good: G.gift, neutral: G.swirl };

interface EventCard {
  el: HTMLElement;
  secs: HTMLElement;
  phase: 'warn' | 'start';
  collapseAt: number;
}

interface Chip {
  el: HTMLElement;
  secs: HTMLElement;
}

interface BossRow {
  el: HTMLElement;
  hp: HTMLElement;
  ghost: HTMLElement;
  shield: HTMLElement;
  text: HTMLElement;
  lastHp: string;
  lastShield: string;
  lastFrac: number;
  lastGhost: string;
  ghostAt: number;
}

/** 棋盘上方叠加层：Boss 血条、提示、开波横幅 */
export class BoardOverlay {
  readonly el: HTMLElement;
  private bossBox: HTMLElement;
  private topBox: HTMLElement;
  /** 叠加层与顶部容器的尺寸（只在尺寸变化后重新量一次，不每帧读布局） */
  private geo = { w: 0, h: 0, topL: 0, topW: 0 };
  private geoDirty = true;
  private dockKey = '';
  private ro: ResizeObserver | null = null;
  private toastBox: HTMLElement;
  private bannerBox: HTMLElement;
  readonly hintBox: HTMLElement;
  private bosses = new Map<number, BossRow>();
  private recent = new Map<string, number>();
  private eventHost: HTMLElement;
  private chipBox: HTMLElement;
  private crateBox: HTMLElement;
  private cards = new Map<number, EventCard>();
  private chips = new Map<number, Chip>();
  private crateUid: number | null = null;
  /** 补给箱三选一：选择回调（GameScreen 设置） */
  onCrate: ((option: string, name: string) => void) | null = null;

  constructor() {
    this.bossBox = h('div.boss-bars');
    this.eventHost = h('div.event-banners', { attrs: { 'aria-live': 'polite' } });
    this.chipBox = h('div.event-chips');
    this.crateBox = h('div.crate-host');
    this.toastBox = h('div.toasts', { attrs: { 'aria-live': 'polite' } });
    this.bannerBox = h('div.banner-host');
    this.hintBox = h('div.board-hint-host');
    this.topBox = h('div.overlay-top', null, this.bossBox, this.eventHost);
    this.el = h('div.board-overlay', null, this.topBox, this.chipBox, this.toastBox, this.bannerBox, this.crateBox, this.hintBox);
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => {
        this.geoDirty = true;
      });
      this.ro.observe(this.el);
    }
  }

  /**
   * Boss 血条避开入口：出生点在棋盘顶上时，血条不再居中压在入口那一行，
   * 而是缩窄后停在入口左侧（或右侧，取较宽的一边）的那段顶边上，入口格和刚出生的敌人始终看得见。
   * 出生点不在顶上、或两边都太窄时保持居中。
   */
  private dockBoss(st: WorldState): void {
    if (this.bosses.size === 0) return;
    if (this.geoDirty) {
      this.geoDirty = false;
      const topW = this.topBox.offsetWidth;
      // .overlay-top 用 left: 50% + translateX(-50%) 居中，offsetLeft 是中线
      this.geo = { w: this.el.clientWidth, h: this.el.clientHeight, topW, topL: this.topBox.offsetLeft - topW / 2 };
    }
    const { w, h: hh, topL, topW } = this.geo;
    const xs = st.grid.spawns.filter((p) => p.y <= 1).map((p) => p.x);
    const key = `${w},${hh},${topL},${topW},${xs.join()}`;
    if (key === this.dockKey) return;
    this.dockKey = key;
    const box = this.bossBox;
    const clear = (): void => {
      delete box.dataset.dock;
      box.style.marginLeft = '';
      box.style.width = '';
    };
    if (xs.length === 0 || w <= 0 || hh <= 0) return clear();
    const { ox, oy, cell } = boardRectIn(w, hh);
    // 棋盘上方本来就有留白（手机竖屏）：血条在留白里，压不到入口，保持居中的宽条
    if (oy >= 36) return clear();
    const pad = 6;
    const boardL = ox + pad;
    const boardR = ox + cell * GRID_COLS - pad;
    const spawnL = ox + Math.min(...xs) * cell - pad;
    const spawnR = ox + (Math.max(...xs) + 1) * cell + pad;
    const leftW = spawnL - boardL;
    const rightW = boardR - spawnR;
    const useLeft = leftW >= rightW - 1;
    const width = Math.min(440, useLeft ? leftW : rightW);
    if (width < 120) return clear();
    box.dataset.dock = useLeft ? 'left' : 'right';
    box.style.marginLeft = `${((useLeft ? boardL : spawnR) - topL).toFixed(1)}px`;
    box.style.width = `${width.toFixed(1)}px`;
  }

  /** 当前显示中的事件横幅 / 状态栏小图标本身（新手提示的红圈要圈住真实元素，不是外层容器）；都没有时返回 null */
  eventsEl(): HTMLElement | null {
    for (const c of this.cards.values()) return c.el;
    for (const c of this.chips.values()) return c.el;
    return null;
  }

  // ───────────── 随机事件（文档 09 §3.3） ─────────────

  /** 事件横幅：预警 / 开始时从顶部滑下，3 秒后缩进状态栏 */
  randomEvent(ev: RandomEv): void {
    if (ev.phase === 'end') {
      this.dropCard(ev.uid);
      return;
    }
    this.dropCard(ev.uid);
    const secs = h('span.ev-secs');
    const el = h(
      `div.event-card.dd-pop-solo.tone-${ev.tone}.ph-${ev.phase}`,
      { attrs: { role: 'status' } },
      h('span.ev-ico', { html: TONE_GLYPH[ev.tone] ?? G.warn }),
      h(
        'div.ev-main',
        null,
        h(
          'div.ev-name',
          null,
          h('b', null, ev.name),
          h('span.ev-phase', null, ev.phase === 'warn' ? t('ui.board.eventSoon') : t('ui.board.eventNow')),
        ),
        h('div.ev-desc', null, ev.desc),
      ),
      secs,
    );
    while (this.cards.size >= 2) {
      const first = this.cards.keys().next().value;
      if (first === undefined) break;
      this.dropCard(first);
    }
    this.eventHost.appendChild(el);
    this.cards.set(ev.uid, { el, secs, phase: ev.phase, collapseAt: performance.now() + 3000 });
  }

  private dropCard(uid: number): EventCard | null {
    const c = this.cards.get(uid);
    if (!c) return null;
    this.cards.delete(uid);
    c.el.classList.add('collapse');
    setTimeout(() => c.el.remove(), 380);
    return c;
  }

  /**
   * FLIP：横幅缩进状态栏里对应的小图标。
   * 只在收起的那一刻读两次布局（横幅和小图标的位置），之后全是合成层上的 transform / opacity。
   */
  private flipToChip(card: HTMLElement, chip: HTMLElement): void {
    const a = card.getBoundingClientRect();
    const b = chip.getBoundingClientRect();
    if (a.width <= 0 || b.width <= 0) return;
    const sx = Math.max(0.05, b.width / a.width);
    const sy = Math.max(0.05, b.height / a.height);
    const fly = anim(
      card,
      [
        { transform: 'translate(0, 0) scale(1, 1)', opacity: 1 },
        {
          transform: `translate(${(b.left - a.left).toFixed(1)}px, ${(b.top - a.top).toFixed(1)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
          opacity: 0.15,
        },
      ],
      { duration: 360, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' },
    );
    if (!fly) return;
    card.classList.remove('collapse');
    card.classList.add('to-chip');
    // 小图标等横幅「到达」时再弹出来
    anim(
      chip,
      [
        { transform: 'scale(0.4)', opacity: 0 },
        { transform: 'scale(0.4)', opacity: 0, offset: 0.55 },
        { transform: 'scale(1.18)', opacity: 1, offset: 0.82 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 560, easing: 'ease-out' },
    );
  }

  private updateEvents(st: WorldState): void {
    const now = performance.now();
    let collapsing: [number, HTMLElement][] | null = null;
    for (const [uid, c] of this.cards) {
      const e = st.events.find((x) => x.uid === uid);
      if (!e || now >= c.collapseAt) {
        const dropped = this.dropCard(uid);
        if (dropped && e) (collapsing ??= []).push([uid, dropped.el]);
        continue;
      }
      if (e.phase === 'warn') setText(c.secs, `${Math.max(0, Math.ceil(e.startsAt - st.time))}s`);
      else if (e.phase === 'active' && e.endsAt > st.time) setText(c.secs, `${Math.ceil(e.endsAt - st.time)}s`);
      else setText(c.secs, '');
    }
    // 状态栏小图标：进行中的持续型事件
    const seen = new Set<number>();
    for (const e of st.events) {
      if (e.phase !== 'active' || e.endsAt <= e.startsAt || e.endsAt <= st.time) continue;
      if (this.cards.has(e.uid)) continue; // 横幅还在
      seen.add(e.uid);
      let chip = this.chips.get(e.uid);
      if (!chip) {
        const secs = h('b');
        const el = h(
          `div.event-chip.dd-badge.tone-${e.tone}`,
          { title: t('ui.board.nameDesc', { name: e.name, desc: e.desc }) },
          h('span.gi', { html: TONE_GLYPH[e.tone] ?? G.warn }),
          h('span.chip-name', null, e.name),
          secs,
        );
        this.chipBox.appendChild(el);
        chip = { el, secs };
        this.chips.set(e.uid, chip);
      }
      setText(chip.secs, `${Math.ceil(e.endsAt - st.time)}s`);
    }
    for (const [uid, chip] of this.chips) {
      if (!seen.has(uid)) {
        chip.el.remove();
        this.chips.delete(uid);
      }
    }
    if (collapsing) {
      for (const [uid, el] of collapsing) {
        const chip = this.chips.get(uid);
        if (chip) this.flipToChip(el, chip.el);
      }
    }
  }

  // ───────────── 补给箱三选一（不暂停） ─────────────

  private updateCrate(c: CrateChoice | null): void {
    const uid = c ? c.uid : null;
    if (uid === this.crateUid) return;
    this.crateUid = uid;
    if (!c) {
      const old = this.crateBox.firstElementChild;
      if (old instanceof HTMLElement) closePop(old);
      return;
    }
    const card = h(
      'div.crate-card.dd-pop-solo',
      { attrs: { role: 'dialog', 'aria-label': t('ui.board.crateLabel') } },
      h(
        'div.crate-head',
        null,
        h('span.gi', { html: G.crate }),
        h('b', null, t('ui.board.crate')),
        h('small.muted', null, t('ui.board.cratePick')),
      ),
      h(
        'div.crate-opts',
        null,
        c.options.map((o, i) =>
          h(
            'button.crate-opt',
            {
              style: `--i:${i}`,
              title: o.desc,
              onclick: () => this.onCrate?.(o.id, o.name),
            },
            h('b', null, o.name),
            h('small', null, o.desc),
          ),
        ),
      ),
    );
    this.crateBox.replaceChildren(card);
  }

  /** 切换语言：补给箱卡片与事件小图标下一帧按新语言重建 */
  relabel(): void {
    if (this.crateUid !== null) {
      this.crateUid = null;
      this.crateBox.replaceChildren();
    }
    for (const chip of this.chips.values()) chip.el.remove();
    this.chips.clear();
  }

  update(st: WorldState): void {
    this.updateEvents(st);
    this.updateCrate(st.crateChoice ?? null);
    const now = performance.now();
    const seen = new Set<number>();
    for (const uid of st.bossUids) {
      const e = st.enemies.find((x) => x.uid === uid);
      if (!e) continue;
      seen.add(uid);
      let row = this.bosses.get(uid);
      if (!row) {
        const hp = h('span.boss-hp');
        const ghost = h('span.boss-ghost');
        const shield = h('span.boss-shield');
        const text = h('span.boss-num');
        const el = h(
          'div.boss-row.dd-pop-solo',
          null,
          img(enemyIcon(e.id), 'ico'),
          h(
            'div.boss-main',
            null,
            h('div.boss-name', null, ENEMY_META[e.id]?.name ?? e.id, text),
            h('div.boss-bar.dd-bar', null, ghost, hp, shield),
          ),
        );
        this.bossBox.appendChild(el);
        row = { el, hp, ghost, shield, text, lastHp: '', lastShield: '', lastFrac: 1, lastGhost: '', ghostAt: 0 };
        this.bosses.set(uid, row);
      }
      const total = Math.max(1, e.maxHp + e.maxShield);
      // 血条用 scaleX（不改 width）；残影条每 ~0.45 秒才跟一次，靠 CSS 过渡慢慢追上来
      const frac = Math.max(0, Math.min(1, e.hp / total));
      const hpT = `scaleX(${frac.toFixed(4)})`;
      if (hpT !== row.lastHp) {
        row.lastHp = hpT;
        row.hp.style.transform = hpT;
        // 一次掉血超过 4%：血条闪一下
        if (row.lastFrac - frac > 0.04) {
          replay(row.el, 'hit', 260);
          row.lastFrac = frac;
        } else if (frac > row.lastFrac) row.lastFrac = frac;
        row.el.classList.toggle('low', frac < 0.25);
      }
      if (hpT !== row.lastGhost && (row.lastGhost === '' || now - row.ghostAt > 450)) {
        row.lastGhost = hpT;
        row.ghostAt = now;
        row.ghost.style.transform = hpT;
      }
      const shT = `translateX(${(frac * 100).toFixed(2)}%) scaleX(${Math.max(0, Math.min(1, e.shield / total)).toFixed(4)})`;
      if (shT !== row.lastShield) {
        row.lastShield = shT;
        row.shield.style.transform = shT;
      }
      setText(row.text, e.shield > 0 ? `${fmtNum(e.hp)} +${fmtNum(e.shield)}` : fmtNum(e.hp));
    }
    for (const [uid, row] of this.bosses) {
      if (!seen.has(uid)) {
        closePop(row.el);
        this.bosses.delete(uid);
      }
    }
    this.dockBoss(st);
  }

  /** 清掉还在显示的提示（回放跳转后，旧时间点的提示不该留在画面上） */
  clearToasts(): void {
    this.toastBox.replaceChildren();
  }

  toast(text: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
    const now = performance.now();
    const last = this.recent.get(text) ?? 0;
    if (now - last < 900) return; // 去重
    this.recent.set(text, now);
    while (this.toastBox.children.length >= 3) this.toastBox.firstElementChild?.remove();
    const el = h(`div.toast.dd-pop-solo.tone-${tone}`, null, text);
    this.toastBox.appendChild(el);
    setTimeout(() => closePop(el), 2000);
  }

  banner(wave: number, tags: WavePreview['tags'], total: number): void {
    const boss = tags.includes('boss');
    const sub = tags
      .map((tag) => t(tag === 'boss' ? 'ui.board.tagBoss' : tag === 'air' ? 'ui.board.tagAir' : 'ui.board.tagRush'))
      .join(' · ');
    const el = h(
      `div.banner.dd-pop-solo${boss ? '.boss' : ''}`,
      null,
      boss ? h('span.gi.banner-ico', { html: G.skull }) : null,
      h('div.banner-title', null, total > 0 ? t('ui.board.waveOf', { wave, total }) : t('ui.board.wave', { wave })),
      sub ? h('div.banner-sub', null, sub) : null,
    );
    // 横幅身后扫过整个棋盘的色带
    const streak = h(`span.banner-streak${boss ? '.boss' : ''}`, { attrs: { 'aria-hidden': 'true' } });
    this.bannerBox.replaceChildren(streak, el);
    setTimeout(() => closePop(el, { then: () => streak.remove() }), boss ? 2000 : 1300);
  }

  bigText(title: string, sub: string, cls: string): void {
    const el = h(`div.banner.stamp.${cls}`, null, h('div.banner-title', null, title), h('div.banner-sub', null, sub));
    this.bannerBox.replaceChildren(el);
    setTimeout(() => closePop(el), 1600);
  }
}
