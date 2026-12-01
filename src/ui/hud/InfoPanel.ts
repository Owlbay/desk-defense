import type { BuildOption, SpawnerState, TargetMode, TowerId, TowerInfo, WorldState } from '../../core/types';
import { ui } from '../../game/UiStore';
import { getLocale, t } from '../../i18n';
import { enemyIcon, svgUrl, towerIcon } from '../assets';
import { audio } from '../audio';
import { ENEMY_META, SKILL_META, spawnerName } from '../coreMeta';
import { fmtNum, h, img, setText, toggle } from '../dom';
import { G } from '../icons';
import { BUILD_KEYS, fmtSec, type GameCtx, TARGET_NAME } from './context';
import { reduced, replay, sparkle } from './motion';
import { abilityStatus, nextSpecTrack, specView, specXpText } from './spec';
import { executeSwap, planSwap } from './swap';

/** 一个专精按钮 */
interface SpecBtn {
  el: HTMLButtonElement;
  pips: HTMLElement[];
  price: HTMLElement;
  level: number;
  /** 下方说明列表里对应的一行（等级标签 + 是否点亮） */
  item: HTMLElement;
  itemLv: HTMLElement;
}

/** 神话能力的只读冷却条（自动释放） */
interface SpecCd {
  wrap: HTMLElement;
  fill: HTMLElement;
  cdMax: number;
  charged: boolean;
  lastFill: number;
  wasReady: boolean | null;
}

/** 传奇专精区（Lv10 选了分支之后） */
interface SpecRefs {
  pts: HTMLElement;
  disc: HTMLElement;
  btns: SpecBtn[];
  cd: SpecCd | null;
}

interface SwapChip {
  el: HTMLButtonElement;
  price: HTMLElement;
  name: string;
}

/** 「再放一个 / 换成…」快捷行 */
interface QuickRefs {
  row: HTMLElement;
  again: HTMLButtonElement;
  label: HTMLElement;
  chips: Map<TowerId, SwapChip>;
}

interface TowerRefs {
  key: string;
  uid: number;
  level: number;
  tier: number;
  lastFill: string;
  xpBar: HTMLElement;
  xpFill: HTMLElement;
  xpText: HTMLElement;
  stats: HTMLElement[];
  modeBtns: Map<TargetMode, HTMLElement>;
  upBtn: HTMLButtonElement;
  upLabel: HTMLElement;
  upPrice: HTMLElement;
  upDisc: HTMLElement;
  sellBtn: HTMLButtonElement;
  sellLabel: HTMLElement;
  sellSub: HTMLElement;
  record: HTMLElement;
  spec: SpecRefs | null;
  quick: QuickRefs;
}

interface SpawnerRefs {
  key: string;
  status: HTMLElement;
  demolish: HTMLButtonElement | null;
  demolishSub: HTMLElement | null;
  seal: HTMLButtonElement | null;
}

const TIER_CLS = ['', 't1', 't2', 't3', 't4', 't5'];

/** 传奇（Lv10 已选分支）之后才有专精 */
const isLegend = (i: TowerInfo): boolean => i.id !== 'wall' && i.level >= i.maxLevel && i.branch !== null && !!i.spec?.length;

export class InfoPanel {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private refs: TowerRefs | null = null;
  private spRefs: SpawnerRefs | null = null;
  private mode = '';
  private info: TowerInfo | null = null;
  private sellArmed = 0;
  /** 换塔两步确认：第一次点（或 Shift+数字）预览净花费，期限内再点同一个执行 */
  private swapArmed: { uid: number; to: TowerId; until: number } | null = null;
  /** 「再放一个」：交给塔栏选中同种塔（GameScreen 注入，沿用塔栏的解锁 / 上限提示） */
  onBuild: (id: TowerId) => void = (id) => ui.set({ build: id, selected: null, aiming: null, relocateFrom: null, pending: null });
  /** 当前显示内容的「身份」：变了才播放切换动画（同一座塔升级重建不算） */
  private ident = '';
  /** 最近一次花钱升级 / 专精成功的时间（用来区分经验升级） */
  private paidAt = 0;
  private locale = getLocale();
  private markScroll: () => void = () => undefined;

  constructor(private ctx: GameCtx) {
    this.body = h('div.info-body');
    this.el = h('div.infopanel', { attrs: { 'aria-live': 'off' } }, this.body);
    // 内容超出可视高度时打标记，样式据此在底部渐隐，提示还能往下滚动
    const markScroll = (this.markScroll = (): void => {
      const el = this.el;
      const scrollable = el.scrollHeight > el.clientHeight + 4;
      el.classList.toggle('is-scrollable', scrollable);
      el.classList.toggle('at-end', !scrollable || el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
    });
    this.el.addEventListener('scroll', markScroll, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(markScroll);
      ro.observe(this.el);
      ro.observe(this.body);
    }
  }

  /** 选中塔信息（null 时根据 build / 提示显示） */
  update(info: TowerInfo | null, buildOpt: BuildOption | null): void {
    this.render(info, buildOpt);
    requestAnimationFrame(() => this.markScroll());
    // 给样式用：hint（空）/ build / tower / spawner / aim / perk
    const kind = this.mode.split(':')[0] || 'hint';
    if (this.el.dataset.kind !== kind) this.el.dataset.kind = kind;
  }

  private render(info: TowerInfo | null, buildOpt: BuildOption | null): void {
    this.info = info;
    // 语言切换后：丢掉缓存的结构，按当前状态用新语言重建（身份不变，所以不播切换动画）
    if (this.locale !== getLocale()) {
      this.locale = getLocale();
      this.mode = '';
      this.refs = null;
      this.spRefs = null;
    }
    // 空降出生点（文档 09 §2.2）
    const spId = ui.state.spawnerSelected;
    if (spId !== null) {
      const st = this.ctx.world.state;
      const sp = st.spawners.find((s) => s.id === spId);
      if (sp) {
        this.refs = null;
        this.showSpawner(st, sp);
        return;
      }
      ui.set({ spawnerSelected: null });
    }
    this.spRefs = null;
    if (info) {
      const key = this.structKey(info);
      if (!this.refs || this.refs.key !== key || this.mode !== 'tower') this.buildTower(info, key);
      this.applyTower(info);
      return;
    }
    this.refs = null;
    if (ui.state.perkTargeting)
      return this.setSimple('perk', h('div.info-hint', null, h('span.gi', { html: G.target }), t('ui.info.perkTarget')));
    if (buildOpt) {
      const key = `build:${buildOpt.id}:${buildOpt.cost}:${buildOpt.affordable}`;
      const ident = `build:${buildOpt.id}`;
      if (this.mode === key) return;
      const air = t(
        buildOpt.hitsAir && buildOpt.hitsGround
          ? 'ui.info.hitsBoth'
          : buildOpt.hitsAir
            ? 'ui.info.hitsAir'
            : buildOpt.hitsGround
              ? 'ui.info.hitsGround'
              : 'ui.info.noAttack',
      );
      const touch = ui.state.touch;
      this.setSimple(
        key,
        h(
          'div.build-info',
          null,
          h(
            'div.info-head',
            null,
            h('span.info-ico', null, img(towerIcon(buildOpt.id), 'ico')),
            h('div', null, h('h3', null, buildOpt.name), h('div.tags', null, h('span.tag', null, buildOpt.role), h('span.tag', null, air))),
          ),
          h('p.info-desc', null, buildOpt.desc),
          h('p.muted.small', null, touch ? t('ui.info.buildTouch') : t('ui.info.buildMouse')),
        ),
        ident,
      );
      return;
    }
    if (ui.state.aiming) {
      const spawnerAim = SKILL_META[ui.state.aiming]?.target === 'spawner' || ui.state.aiming === 'seal_tape';
      return this.setSimple(
        `aim:${spawnerAim}`,
        h(
          'div.info-hint',
          null,
          h('span.gi', { html: G.target }),
          spawnerAim ? t('ui.info.aimSpawner') : ui.state.touch ? t('ui.info.aimTouch') : t('ui.info.aimMouse'),
        ),
      );
    }
    this.setSimple('hint', h('div.info-hint.muted', null, t('ui.info.idle')));
  }

  private setSimple(key: string, node: HTMLElement, ident = key): void {
    if (this.mode === key) return;
    this.mode = key;
    this.swap(node, ident);
  }

  /**
   * 换内容：身份变了就让旧内容原地淡出（绝对定位的残影，不占布局）、新内容滑入。
   * 全程只有 transform / opacity，输入立即作用在新内容上。
   */
  private swap(node: HTMLElement, ident: string): void {
    const changed = ident !== this.ident;
    this.ident = ident;
    const old = this.body.firstElementChild as HTMLElement | null;
    if (!changed || !old || old.classList.contains('info-ghost') || reduced()) {
      this.body.replaceChildren(node);
      return;
    }
    old.classList.remove('info-enter');
    old.classList.add('info-ghost');
    old.setAttribute('aria-hidden', 'true');
    node.classList.add('info-enter');
    this.body.replaceChildren(node, old);
    setTimeout(() => old.remove(), 200);
  }

  /** 每帧调用：只更新神话能力的冷却条（一个 transform），其余内容仍按低频刷新 */
  tickFast(st: WorldState): void {
    const r = this.refs;
    const c = r?.spec?.cd;
    if (!r || !c || c.charged || c.cdMax <= 0 || c.wrap.hidden) return;
    const t = st.towers.get(r.uid);
    if (!t) return;
    this.setCdFill(c, 1 - Math.max(0, Math.min(1, Math.max(0, t.abilityCd ?? 0) / c.cdMax)));
  }

  private setCdFill(c: SpecCd, p: number): void {
    if (Math.abs(p - c.lastFill) <= 0.002 && !(p === 1 && c.lastFill !== 1)) return;
    c.lastFill = p;
    c.fill.style.transform = `scaleX(${p.toFixed(3)})`;
  }

  // ───────────── 出生点 ─────────────

  private showSpawner(st: WorldState, sp: SpawnerState): void {
    const hasSeal = st.skills.some((s) => s.id === 'seal_tape');
    const key = `sp:${sp.id}:${sp.kind}:${sp.demolishCost ?? -1}:${sp.icon ?? ''}:${hasSeal}`;
    if (!this.spRefs || this.spRefs.key !== key || this.mode !== 'spawner') this.buildSpawner(st, sp, key, hasSeal);
    const r = this.spRefs;
    if (!r) return;
    // 状态行
    let status: string;
    if (sp.warnUntil !== undefined && sp.warnUntil > st.time) status = t('ui.info.sp.warn', { n: Math.ceil(sp.warnUntil - st.time) });
    else if (sp.kind === 'drop' || sp.kind === 'hidden') {
      if (sp.expiresAfterWave !== undefined) {
        const left = sp.expiresAfterWave - st.wave;
        status =
          left > 0
            ? t('ui.info.sp.closesIn', { wave: sp.expiresAfterWave, n: left })
            : t('ui.info.sp.closesNow', { wave: sp.expiresAfterWave });
      } else status = sp.active ? t('ui.info.sp.open') : t('ui.info.sp.closed');
    } else status = sp.active ? t('ui.info.sp.open') : t('ui.info.sp.notOpen');
    setText(r.status, status);
    if (r.demolish && sp.demolishCost !== undefined) {
      toggle(r.demolish, 'poor', st.gold < sp.demolishCost);
    }
    if (r.seal) {
      const sk = st.skills.find((s) => s.id === 'seal_tape');
      r.seal.disabled = !sk?.ready;
      setText(
        r.seal.querySelector('.act-sub') ?? r.seal,
        sk?.ready ? t('ui.info.sp.sealNow') : t('ui.info.cooldownSec', { s: fmtSec(sk?.cd ?? 0) }),
      );
    }
  }

  private buildSpawner(st: WorldState, sp: SpawnerState, key: string, hasSeal: boolean): void {
    this.mode = 'spawner';
    const drop = sp.kind === 'drop';
    const status = h('p.sp-status');
    const kindName = t(drop ? 'ui.info.sp.drop' : sp.kind === 'hidden' ? 'ui.info.sp.hidden' : 'ui.info.sp.edge');
    let demolish: HTMLButtonElement | null = null;
    let demolishSub: HTMLElement | null = null;
    let seal: HTMLButtonElement | null = null;
    if (drop && sp.demolishCost !== undefined) {
      demolishSub = h('span.act-sub', null, t('ui.info.gold', { n: fmtNum(sp.demolishCost) }));
      demolish = h<HTMLButtonElement>(
        'button.btn.act.demolish',
        {
          onclick: () => {
            const r = this.ctx.cmd({ type: 'demolishSpawner', id: sp.id });
            if (r.ok) ui.set({ spawnerSelected: null });
          },
        },
        h('span.gi', { html: G.hammer }),
        h('span.act-text', null, h('span.act-label', null, t('ui.info.sp.demolish')), demolishSub),
      );
    }
    if (drop && hasSeal) {
      seal = h<HTMLButtonElement>(
        'button.btn.act.seal',
        {
          onclick: () => {
            const r = this.ctx.cmd({ type: 'cast', skill: 'seal_tape', spawner: sp.id });
            if (r.ok) ui.set({ spawnerSelected: null, aiming: null });
          },
        },
        h('span.gi', { html: G.tape }),
        h(
          'span.act-text',
          null,
          h('span.act-label', null, SKILL_META.seal_tape?.name ?? t('ui.info.sp.seal')),
          h('span.act-sub', null, ''),
        ),
      );
    }
    const icon = sp.icon ? img(enemyIcon(sp.icon), 'ico') : img(svgUrl(drop ? G.parachute : G.warn), 'ico');
    const node = h(
      `div.spawner-info.k-${sp.kind}`,
      null,
      h(
        'div.info-head',
        null,
        h('span.info-ico', null, icon),
        h('div.info-title', null, h('h3', null, spawnerName(sp.id, st.spawners), h('span.tier-badge', null, kindName)), status),
        h(
          'button.btn.icon-btn.close-info',
          {
            attrs: { 'aria-label': t('common.close') },
            onclick: () => {
              audio.play('click');
              ui.set({ spawnerSelected: null });
            },
          },
          h('span.gi', { html: G.close }),
        ),
      ),
      sp.icon ? h('p.muted.small', null, t('ui.info.sp.boxIcon', { name: ENEMY_META[sp.icon]?.name ?? sp.icon })) : null,
      demolish || seal ? h('div.actions', null, demolish, seal) : null,
      drop && !hasSeal
        ? h('p.muted.small', null, t('ui.info.sp.sealTip', { skill: SKILL_META.seal_tape?.name ?? t('ui.info.sp.seal') }))
        : null,
      !drop ? h('p.muted.small', null, t('ui.info.sp.edgeFixed')) : null,
    );
    this.swap(node, `sp:${sp.id}`);
    this.spRefs = { key, status, demolish, demolishSub, seal };
  }

  // ───────────── 塔 ─────────────

  private structKey(i: TowerInfo): string {
    return [
      i.uid,
      i.level,
      i.tier,
      i.branch,
      i.needsBranch,
      i.upgradeCost === null,
      i.targetMode === null,
      i.targetModes.join('|'),
      i.stats.map((s) => s.label).join('|'),
      i.traits.map((t) => `${t.name}${t.unlocked ? 1 : 0}`).join('|'),
      i.xpCapped,
      (i.spec ?? []).map((l) => `${l.track}:${l.name}:${l.max}`).join('|'),
      i.ability ? `${i.ability.id}:${i.ability.maxCharges ?? ''}` : '',
    ].join(';');
  }

  private buildTower(i: TowerInfo, key: string): void {
    const prev = this.mode === 'tower' && this.refs && this.refs.uid === i.uid ? this.refs : null;
    const lvUp = !!prev && i.level > prev.level;
    // 神话能力点到 1 级 = 变身神话（tier 5）
    const mythicUp = !!prev && i.tier >= 5 && prev.tier < 5;
    this.mode = 'tower';
    const legend = isLegend(i);
    const pips = h('span.pips.level-pips');
    for (let k = 1; k <= i.maxLevel; k++) pips.appendChild(h(`span.pip${k <= i.level ? '.on' : ''}${k === 10 ? '.legend' : ''}`));
    const xpFill = h('span.xp-fill');
    const xpBar = h(`span.xp-bar${legend ? '.evo' : ''}`, null, xpFill);
    const xpText = h('span.xp-text');
    const statEls = i.stats.map(() => h('b'));
    const modeBtns = new Map<TargetMode, HTMLElement>();
    const modeRow =
      i.targetMode !== null && i.targetModes.length > 1
        ? h(
            'div.target-row',
            null,
            h('span.muted.small', null, t('ui.info.target')),
            h(
              'div.seg-mini',
              null,
              i.targetModes.map((m) => {
                const b = h(
                  'button.mini',
                  {
                    onclick: () => {
                      audio.play('click');
                      this.ctx.cmd({ type: 'setTarget', uid: i.uid, mode: m });
                    },
                  },
                  TARGET_NAME[m] ?? m,
                );
                modeBtns.set(m, b);
                return b;
              }),
            ),
          )
        : null;

    const upLabel = h('span.act-label');
    const upPrice = h('span.act-sub');
    const upDisc = h('span.disc');
    const upBtn = h<HTMLButtonElement>(
      'button.btn.act.upgrade',
      { title: t('ui.quick.upgradeTitle'), onclick: () => this.upgrade() },
      h('span.gi', { html: G.up }),
      h('span.act-text', null, upLabel, upPrice),
      upDisc,
    );
    // 传奇之后升级按钮让位给下面的专精区（U 键仍可用：点等级最低的一条）
    upBtn.hidden = legend;
    const sellLabel = h('span.act-label');
    const sellSub = h('span.act-sub');
    const sellBtn = h<HTMLButtonElement>(
      'button.btn.act.sell',
      { onclick: () => this.sell(false) },
      h('span.gi', { html: G.sell }),
      h('span.act-text', null, sellLabel, sellSub),
    );
    const record = h('span.muted.small');
    const quick = this.buildQuick(i);

    const traitList = (list: TowerInfo['traits']) =>
      list.length > 0
        ? h(
            'ul.traits',
            null,
            list.map((t) =>
              h(
                `li.trait${t.unlocked ? '.on' : ''}`,
                { title: t.desc },
                h('span.trait-lv', null, `Lv${t.unlockLevel}`),
                h('span', null, h('b', null, t.name), ' ', h('span.muted', null, t.desc)),
                t.unlocked ? null : h('span.gi', { html: G.lock }),
              ),
            ),
          )
        : null;

    // 传奇专精：三个按钮一排（名字 + 等级圆点 + 下一级价格），说明放在下面的列表里（手机没有悬停提示）
    let spec: SpecRefs | null = null;
    let specBox: HTMLElement | null = null;
    let specHead: HTMLElement | null = null;
    let specList: HTMLElement | null = null;
    if (legend && i.spec) {
      const btns: SpecBtn[] = [];
      let cd: SpecCd | null = null;
      const grid = h('div.spec-grid');
      const list = h('ul.traits.evo-traits.spec-list');
      specList = list;
      for (const line of i.spec) {
        const pipEls: HTMLElement[] = [];
        for (let k = 0; k < line.max; k++) pipEls.push(h('span.pip'));
        const price = h('span.spec-price');
        let cdEl: HTMLElement | null = null;
        if (line.kind === 'ability') {
          const fill = h('span.spec-cd-fill');
          cdEl = h('span.spec-cd', { attrs: { 'aria-hidden': 'true' } }, fill);
          cd = {
            wrap: cdEl,
            fill,
            cdMax: i.ability?.cdMax ?? 0,
            charged: i.ability?.maxCharges !== undefined,
            lastFill: -1,
            wasReady: null,
          };
        }
        const el = h<HTMLButtonElement>(
          `button.spec-btn.k-${line.kind}`,
          { attrs: { 'data-track': String(line.track) }, onclick: () => this.specialize(line.track) },
          h(
            'span.spec-name',
            null,
            line.kind === 'ability' ? h('span.spec-auto', null, t('ui.spec.auto')) : null,
            h('span.spec-name-t', null, line.name),
          ),
          h('span.spec-meta', null, h('span.pips.spec-pips', { attrs: { 'aria-hidden': 'true' } }, ...pipEls), price),
          cdEl,
        );
        const itemLv = h('span.trait-lv');
        const item = h(
          'li.trait',
          null,
          itemLv,
          h(
            'span',
            null,
            h('b', null, line.name),
            line.kind === 'ability' ? h('span.tag.spec-auto', null, t('ui.spec.auto')) : null,
            ' ',
            h('span.muted', null, line.desc),
          ),
        );
        list.appendChild(item);
        grid.appendChild(el);
        btns.push({ el, pips: pipEls, price, level: line.level, item, itemLv });
      }
      const pts = h('span.spec-pts');
      const disc = h('span.spec-disc');
      // 标题 / 已点级数 / 经验折扣放在操作行里（升级按钮的位置），省出一行让三个按钮在桌面不用滚动就能看到
      specHead = h('div.spec-head', { title: t('ui.spec.keyHint') }, h('b', null, t('ui.spec.title')), h('span.spec-sub', null, pts, disc));
      specBox = h('div.spec-box', { attrs: { role: 'group', 'aria-label': t('ui.spec.title') } }, grid);
      spec = { pts, disc, btns, cd };
    }

    const lvEl = h('span.lv', null, `Lv${i.level}`);
    const tierCls = TIER_CLS[i.tier] ?? 't4';
    const node = h(
      `div.tower-info.${tierCls}${i.branch ? `.br-${i.branch}` : ''}${i.tier >= 5 ? '.mythic' : ''}`,
      null,
      h(
        'div.info-head',
        null,
        h('span.info-ico', null, img(towerIcon(i.id, i.tier, i.branch, i.level), 'ico')),
        h(
          'div.info-title',
          null,
          h('h3', null, i.name, h('span.tier-badge', null, i.tierName)),
          h('div.lv-row', null, lvEl, pips),
          h('div.xp', null, xpBar, xpText),
        ),
        h(
          'button.btn.icon-btn.close-info',
          {
            attrs: { 'aria-label': t('ui.info.deselect') },
            onclick: () => {
              audio.play('click');
              ui.set({ selected: null });
            },
          },
          h('span.gi', { html: G.close }),
        ),
      ),
      h('div.actions', null, upBtn, specHead, sellBtn),
      specBox,
      quick.row,
      modeRow,
      h(
        'dl.stats-grid',
        null,
        i.stats.map((s, k) => h('div', null, h('dt', null, s.label), h('dd', null, statEls[k]))),
      ),
      specList,
      traitList(i.traits),
      h('div.record', null, record),
    );
    this.swap(node, `tower:${i.uid}`);
    // ── 成长演出（同一座塔重建时才有）──
    if ((lvUp || mythicUp) && !reduced()) {
      const paid = performance.now() - this.paidAt < 800;
      this.paidAt = 0;
      if (lvUp) {
        (pips.children[i.level - 1] as HTMLElement | undefined)?.classList.add('pop');
        lvEl.classList.add('pop');
        if (!paid) {
          // 靠经验升级：经验条闪光 + 星点
          xpBar.classList.add('lvup');
          sparkle(xpBar.parentElement ?? xpBar, { x: 40, n: 8, spread: 30 });
        }
      }
      if (mythicUp) {
        node.classList.add('mythic-moment');
        node.appendChild(h('span.info-shimmer', { attrs: { 'aria-hidden': 'true' } }));
        const ico = node.querySelector<HTMLElement>('.info-ico');
        if (ico) sparkle(ico, { n: 12, spread: 44, cls: 'gold' });
        const abBtn = spec?.btns[2]?.el;
        if (abBtn) sparkle(abBtn, { n: 8, spread: 30, cls: 'gold' });
        setTimeout(() => {
          node.classList.remove('mythic-moment');
          node.querySelector('.info-shimmer')?.remove();
        }, 1700);
      } else if (paid) {
        upBtn.classList.add('success');
        sparkle(upBtn, { x: 22, n: 8, spread: 30 });
        setTimeout(() => upBtn.classList.remove('success'), 500);
      }
    }
    this.refs = {
      key,
      uid: i.uid,
      level: i.level,
      tier: i.tier,
      lastFill: '',
      xpBar,
      xpFill,
      xpText,
      stats: statEls,
      modeBtns,
      upBtn,
      upLabel,
      upPrice,
      upDisc,
      sellBtn,
      sellLabel,
      sellSub,
      record,
      spec,
      quick,
    };
  }

  /** 快捷行：再放一个同种塔 + 换成其他塔（图标 + 净花费；买不起 / 未解锁置灰） */
  private buildQuick(i: TowerInfo): QuickRefs {
    const again = h<HTMLButtonElement>(
      'button.quick-again',
      {
        title: t('ui.quick.againTitle', { name: i.name }),
        attrs: { 'aria-label': t('ui.quick.againTitle', { name: i.name }) },
        onclick: () => this.placeAgain(),
      },
      h('span.gi', { html: G.refresh }),
      h('span.qa-text', null, t('ui.quick.again')),
      h('kbd.key-hint.inline', null, 'B'),
    );
    const label = h('span.quick-label', { title: t('ui.quick.swapHint') }, t('ui.quick.swap'));
    const chips = new Map<TowerId, SwapChip>();
    const list = h('div.swap-list', { attrs: { role: 'group', 'aria-label': t('ui.quick.swapList') } });
    this.ctx.world.getBuildOptions().forEach((o, k) => {
      if (o.id === i.id) return;
      const price = h('span.sw-price');
      const el = h<HTMLButtonElement>(
        'button.swap-chip',
        { attrs: { 'data-key': BUILD_KEYS[k] ?? '' }, onclick: () => this.swapTo(o.id) },
        img(towerIcon(o.id), 'ico'),
        price,
        h('span.sw-lock.gi', { html: G.lock }),
      );
      chips.set(o.id, { el, price, name: o.name });
      list.appendChild(el);
    });
    const row = h('div.quick-row', null, again, h('div.quick-swap', null, label, list));
    return { row, again, label, chips };
  }

  private applyQuick(i: TowerInfo, opts: BuildOption[]): void {
    const q = this.refs?.quick;
    if (!q) return;
    const inspect = ui.state.inspectOnly;
    q.row.hidden = inspect;
    if (inspect) return;
    const now = performance.now();
    const armed = this.swapArmed && this.swapArmed.uid === i.uid && this.swapArmed.until > now ? this.swapArmed : null;
    if (!armed) this.swapArmed = null;
    setText(q.label, armed ? t('ui.quick.swapArmed') : t('ui.quick.swap'));
    toggle(q.label, 'armed', !!armed);
    for (const [id, c] of q.chips) {
      const opt = opts.find((o) => o.id === id);
      const plan = planSwap(this.ctx.world, i.uid, id, opts, i);
      const locked = !opt?.unlocked;
      const net = plan.net;
      setText(c.price, locked ? '' : net > 0 ? fmtNum(net) : `+${fmtNum(-net)}`);
      toggle(c.price, 'gain', net <= 0);
      toggle(c.el, 'locked', locked);
      toggle(c.el, 'poor', !locked && !plan.ok);
      toggle(c.el, 'armed', armed?.to === id);
      c.el.setAttribute('aria-disabled', plan.ok ? 'false' : 'true');
      const what = locked
        ? t('ui.quick.swapLocked', { name: c.name })
        : net > 0
          ? t('ui.quick.swapPay', { name: c.name, cost: fmtNum(plan.cost), refund: fmtNum(plan.refund), n: fmtNum(net) })
          : t('ui.quick.swapGain', { name: c.name, cost: fmtNum(plan.cost), refund: fmtNum(plan.refund), n: fmtNum(-net) });
      const key = c.el.dataset.key;
      const title = key ? `${what}\n${t('ui.quick.swapKey', { key })}` : what;
      if (c.el.title !== title) {
        c.el.title = title;
        c.el.setAttribute('aria-label', what);
      }
    }
  }

  private applyTower(i: TowerInfo): void {
    const r = this.refs;
    if (!r) return;
    // 经验：Lv10 之后的经验 = 下一次专精的折扣
    const sp = r.spec;
    if (sp && i.spec) {
      const allMax = i.spec.every((l) => l.cost === null || l.level >= l.max);
      if (allMax || (i.evoXpNext ?? 0) <= 0) this.setFill(r, 1, true);
      else this.setFill(r, Math.min(1, i.evoXp / i.evoXpNext), i.evoXp >= i.evoXpNext);
      setText(r.xpText, specXpText(i, allMax));
    } else if (i.level >= i.maxLevel) {
      this.setFill(r, 1, true);
      setText(r.xpText, t('ui.info.maxLevel'));
    } else if (i.xpCapped) {
      this.setFill(r, 1, true);
      setText(r.xpText, t('ui.info.xpFullGold'));
    } else {
      const pct = i.xpNext > 0 ? Math.min(100, (i.xp / i.xpNext) * 100) : 0;
      this.setFill(r, pct / 100, false);
      setText(r.xpText, `${Math.floor(i.xp)}/${Math.ceil(i.xpNext)}`);
    }
    i.stats.forEach((s, k) => r.stats[k] && setText(r.stats[k], s.value));
    for (const [m, b] of r.modeBtns) toggle(b, 'on', i.targetMode === m);
    // 升级（传奇之后隐藏，见专精区）
    if (i.upgradeCost === null) {
      setText(r.upLabel, t('ui.info.maxed'));
      setText(r.upPrice, '');
      setText(r.upDisc, '');
      toggle(r.upDisc, 'show', false);
      r.upBtn.disabled = true;
    } else {
      r.upBtn.disabled = false;
      setText(r.upLabel, i.needsBranch ? t('ui.info.chooseBranch') : t('ui.info.upgrade'));
      setText(r.upPrice, t('ui.info.gold', { n: fmtNum(i.upgradeCost) }));
      setText(r.upDisc, i.upgradeDiscount > 0.005 ? t('ui.info.xpDisc', { n: Math.round(i.upgradeDiscount * 100) }) : '');
      toggle(r.upDisc, 'show', i.upgradeDiscount > 0.005);
    }
    toggle(r.upBtn, 'poor', i.upgradeCost !== null && !i.canAffordUpgrade);
    toggle(r.upBtn, 'branch', i.needsBranch);
    if (sp && i.spec) this.applySpec(sp, i);
    // 出售 / 撤销
    const armed = this.sellArmed > performance.now();
    if (i.canUndo) {
      setText(r.sellLabel, t('ui.info.undo', { n: Math.ceil(i.undoRemaining) }));
      setText(r.sellSub, t('ui.info.undoRefund', { n: fmtNum(i.sellValue) }));
    } else if (armed) {
      setText(r.sellLabel, t('ui.info.sellConfirm'));
      setText(r.sellSub, t('ui.info.goldPlus', { n: fmtNum(i.sellValue) }));
    } else {
      setText(r.sellLabel, t('ui.info.sell'));
      setText(r.sellSub, `+${fmtNum(i.sellValue)} · ${Math.round(i.refundRate * 100)}%`);
    }
    toggle(r.sellBtn, 'undo', i.canUndo);
    toggle(r.sellBtn, 'armed', armed && !i.canUndo);
    const sellTitle = t('ui.quick.sellTitle', { n: fmtNum(i.sellValue) });
    if (r.sellBtn.title !== sellTitle) r.sellBtn.title = sellTitle;
    this.applyQuick(i, this.ctx.world.getBuildOptions());
    setText(r.record, t('ui.info.record', { kills: fmtNum(i.kills), dmg: fmtNum(i.damage) }));
  }

  /** 专精区：等级圆点、价格、可点状态、神话能力冷却（只读） */
  private applySpec(sp: SpecRefs, i: TowerInfo): void {
    const lines = i.spec ?? [];
    const points = i.specPoints ?? lines.reduce((a, l) => a + l.level, 0);
    const max = lines.reduce((a, l) => a + l.max, 0);
    setText(sp.pts, t('ui.spec.points', { n: points, max }));
    const d = i.evolveDiscount ?? 0;
    const showDisc = d > 0.005 && lines.some((l) => l.cost !== null);
    setText(sp.disc, showDisc ? t('ui.info.xpDisc', { n: Math.round(d * 100) }) : '');
    toggle(sp.disc, 'show', showDisc);
    const inspect = ui.state.inspectOnly;
    // 神话能力：自动释放，这里只显示冷却
    const abLine = lines.find((l) => l.kind === 'ability');
    const abSt = abilityStatus(i.ability, abLine?.level ?? 0);
    lines.forEach((line, k) => {
      const b = sp.btns[k];
      if (!b) return;
      const v = specView(line, d);
      b.pips.forEach((p, n) => toggle(p, 'on', n < v.level));
      setText(b.price, v.price);
      toggle(b.el, 'maxed', v.state === 'max');
      toggle(b.el, 'poor', v.state === 'poor');
      toggle(b.el, 'on', v.level > 0);
      b.el.disabled = v.state !== 'ok' || inspect;
      const title = line.kind === 'ability' && abSt ? `${v.title}\n${abSt.text}` : v.title;
      if (b.el.title !== title) {
        b.el.title = title;
        b.el.setAttribute('aria-label', title.replace(/\n/g, ' · '));
      }
      setText(b.itemLv, `${v.label} ${v.level}/${v.max}`);
      toggle(b.item, 'on', v.level > 0);
      // 点了一级：新亮的圆点弹一下
      if (v.level > b.level && !reduced()) {
        const pip = b.pips[v.level - 1];
        if (pip) replay(pip, 'pop', 600);
        if (performance.now() - this.paidAt < 800) sparkle(b.el, { n: 6, spread: 24, cls: 'gold' });
      }
      b.level = v.level;
    });
    const c = sp.cd;
    if (c) {
      c.wrap.hidden = !abSt;
      if (abSt) {
        c.cdMax = i.ability?.cdMax ?? c.cdMax;
        this.setCdFill(c, abSt.fill);
        toggle(c.wrap, 'ready', abSt.ready);
        const abBtn = sp.btns[abLine?.track ?? 2]?.el;
        if (abBtn) {
          toggle(abBtn, 'ready', abSt.ready);
          if (abSt.ready && c.wasReady === false) replay(abBtn, 'ding', 600);
        }
        c.wasReady = abSt.ready;
      }
    }
  }

  /** 经验条：用 scaleX 表示进度（不改 width，不触发布局） */
  private setFill(r: TowerRefs, p: number, full: boolean): void {
    const v = `scaleX(${Math.max(0, Math.min(1, p)).toFixed(3)})`;
    if (v !== r.lastFill) {
      r.lastFill = v;
      r.xpFill.style.transform = v;
    }
    toggle(r.xpBar, 'full', full);
  }

  /** U：升级；Lv10 之后点专精（等级最低的一条，同级按特性一 → 特性二 → 神话能力） */
  upgrade(): void {
    const i = this.info;
    if (!i) return;
    if (i.upgradeCost === null) {
      const track = nextSpecTrack(i.spec);
      if (track !== null) this.specialize(track);
      return;
    }
    if (i.needsBranch) {
      audio.play('click');
      this.ctx.openBranch(i.uid);
      return;
    }
    if (this.ctx.cmd({ type: 'upgrade', uid: i.uid }).ok) this.paidAt = performance.now();
  }

  /** 点一级传奇专精（track 0 = 特性一、1 = 特性二、2 = 神话能力） */
  specialize(track: 0 | 1 | 2): void {
    const i = this.info;
    if (!i || ui.state.inspectOnly) return;
    if (this.ctx.cmd({ type: 'specialize', uid: i.uid, track }).ok) {
      this.paidAt = performance.now();
      audio.play('select');
    }
  }

  /** B：再放一个同种塔（塔栏选中该塔，可连续放置） */
  placeAgain(): void {
    const i = this.info;
    if (!i || ui.state.inspectOnly) return;
    this.onBuild(i.id);
  }

  /** Shift + 塔栏快捷键：换成塔栏第 k 个塔 */
  swapIndex(k: number): void {
    const id = this.ctx.world.getBuildOptions()[k]?.id;
    if (id) this.swapTo(id);
  }

  /** 换塔：第一次预览净花费，再点一次执行（出售 + 原地放置两条普通指令） */
  swapTo(to: TowerId): void {
    const i = this.info;
    if (!i || ui.state.inspectOnly) return;
    const world = this.ctx.world;
    const plan = planSwap(world, i.uid, to, world.getBuildOptions(), i);
    const name = world.getBuildOptions().find((o) => o.id === to)?.name ?? to;
    if (!plan.ok) {
      audio.play('error');
      this.swapArmed = null;
      const code = plan.code ?? '';
      const msg =
        code === 'same'
          ? t('ui.quick.same')
          : code === 'locked'
            ? t('ui.quick.swapLocked', { name })
            : t(`core.reason.${code}`, plan.params);
      this.ctx.toast(msg, 'warn');
      this.applyTower(i);
      return;
    }
    const now = performance.now();
    const a = this.swapArmed;
    if (!a || a.uid !== i.uid || a.to !== to || a.until <= now) {
      audio.play('click');
      this.swapArmed = { uid: i.uid, to, until: now + 3000 };
      this.applyTower(i);
      return;
    }
    this.swapArmed = null;
    const r = executeSwap(world, (c) => this.ctx.cmd(c), i.uid, to);
    if (r.ok && r.uid) {
      ui.set({ selected: r.uid });
      this.ctx.toast(t('ui.quick.swapDone', { name }), 'good');
    } else if (r.sold) {
      ui.set({ selected: null });
      this.ctx.toast(t('ui.quick.swapLost', { name, reason: r.fail?.reason ?? '' }), 'warn');
    }
  }

  /** 一点即卖（按钮上已写明退款）；只有传奇 / 神话这种大投入的塔要再点一次确认。immediate：键盘 S / Delete 直接出售 */
  sell(immediate: boolean): void {
    const i = this.info;
    if (!i) return;
    const precious = i.id !== 'wall' && i.level >= i.maxLevel;
    if (!immediate && precious && !i.canUndo && this.sellArmed <= performance.now()) {
      audio.play('click');
      this.sellArmed = performance.now() + 2500;
      this.applyTower(i);
      return;
    }
    this.sellArmed = 0;
    const r = this.ctx.cmd({ type: 'sell', uid: i.uid });
    if (r.ok) ui.set({ selected: null });
  }
}
