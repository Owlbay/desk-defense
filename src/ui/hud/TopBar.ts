import type { WorldState } from '../../core/types';
import { t } from '../../i18n';
import { diffLabel } from '../../meta/progress';
import { audio } from '../audio';
import { fmtNum, h, setText } from '../dom';
import { G } from '../icons';
import type { GameCtx } from './context';
import { reduced, replay, Roll } from './motion';

/** 数值面板宽度固定：位数多了（金币上千、「12/30」）就标出来，样式里缩小字号，数字不顶出面板 */
function fitLen(box: HTMLElement, len: number): void {
  const v = len >= 7 ? '7' : len >= 5 ? String(len) : '';
  if ((box.dataset.len ?? '') === v) return;
  if (v) box.dataset.len = v;
  else delete box.dataset.len;
}

export class TopBar {
  readonly el: HTMLElement;
  private lives: HTMLElement;
  private wave: HTMLElement;
  private livesBox: HTMLElement;
  private goldBox: HTMLElement;
  private waveBox: HTMLElement;
  private goldRoll: Roll;
  private scoreRoll: Roll;
  /** 金币入账时冒出的「+N」（短时间内的多笔合并显示） */
  private pop: HTMLElement;
  private popSum = 0;
  private popUntil = 0;
  private last = { lives: -1, gold: -1, wave: -1, total: -1, score: -1 };
  readonly pauseBtn: HTMLButtonElement;
  private statBoxes: { box: HTMLElement; label: HTMLElement; key: string }[] = [];
  private diffChip: HTMLElement;

  constructor(
    private ctx: GameCtx,
    onPause: () => void,
  ) {
    const stat = (glyph: string, cls: string, label: string) => {
      const v = h('b.stat-v');
      // 小面板：上面一行小标签（紧凑布局里隐藏），下面图标 + 手写体数字
      const k = h('span.stat-k', { attrs: { 'aria-hidden': 'true' } });
      const box = h(`div.stat.${cls}`, null, k, h('span.gi', { html: glyph }), v);
      this.statBoxes.push({ box, label: k, key: label });
      return { box, v };
    };
    const l = stat(G.heart, 'lives', 'ui.topbar.lives');
    const g = stat(G.coin, 'gold', 'ui.topbar.gold');
    const w = stat(G.wave, 'wave', 'ui.topbar.wave');
    const s = stat(G.score, 'score', 'ui.topbar.score');
    this.lives = l.v;
    this.wave = w.v;
    this.livesBox = l.box;
    this.goldBox = g.box;
    this.waveBox = w.box;
    this.goldRoll = new Roll(g.v, fmtNum, 320);
    this.scoreRoll = new Roll(s.v, fmtNum, 420);
    this.pop = h('span.stat-pop', { attrs: { 'aria-hidden': 'true' } });
    g.box.appendChild(this.pop);
    this.pauseBtn = h<HTMLButtonElement>(
      'button.btn.icon-btn.pause-btn',
      {
        onclick: () => {
          audio.play('click');
          onPause();
        },
      },
      h('span.gi', { html: G.pause }),
    );
    this.diffChip = h('span.diff-chip');
    this.el = h('div.topbar', null, h('div.stats', null, l.box, g.box, w.box, s.box), this.diffChip, this.pauseBtn);
    this.relabel();
  }

  /** 按当前语言刷新标签文字（切换语言时调用） */
  relabel(): void {
    for (const { box, label, key } of this.statBoxes) {
      label.textContent = t(key);
      box.title = t(key);
      box.setAttribute('aria-label', t(key));
    }
    const pause = t('ui.topbar.pause');
    this.pauseBtn.title = pause;
    this.pauseBtn.setAttribute('aria-label', pause);
    const o = this.ctx.opts;
    const diff = o.mode === 'custom' ? t('ui.topbar.custom') : diffLabel(o.difficulty, o.abyssLevel ?? 1);
    this.diffChip.textContent = diff;
  }

  /** 金币飞入动画的落点（金币图标） */
  get goldIcon(): HTMLElement {
    return this.goldBox.querySelector<HTMLElement>('.gi') ?? this.goldBox;
  }

  /** 一笔金币到账：图标弹一下 + 「+N」上浮（连续到账合并成一个数） */
  goldArrive(amount: number): void {
    if (amount <= 0 || reduced()) return;
    const now = performance.now();
    this.popSum = now < this.popUntil ? this.popSum + amount : amount;
    this.popUntil = now + 700;
    setText(this.pop, `+${fmtNum(this.popSum)}`);
    replay(this.pop, 'show', 900);
    replay(this.goldBox, 'bump', 320);
  }

  update(st: WorldState): void {
    const L = this.last;
    const now = performance.now();
    if (st.lives !== L.lives) {
      if (L.lives >= 0 && st.lives < L.lives) replay(this.livesBox, 'hurt', 520);
      else if (L.lives >= 0) replay(this.livesBox, 'up', 520);
      L.lives = st.lives;
      setText(this.lives, st.lives);
      fitLen(this.livesBox, String(st.lives).length);
      this.livesBox.classList.toggle('low', st.lives <= Math.max(3, st.maxLives * 0.25));
    }
    const gold = Math.floor(st.gold);
    if (gold !== L.gold) {
      if (L.gold >= 0) replay(this.goldBox, gold > L.gold ? 'up' : 'down', 520);
      this.goldRoll.set(gold, now, L.gold < 0);
      fitLen(this.goldBox, fmtNum(gold).length);
      L.gold = gold;
    }
    this.goldRoll.step(now);
    if (st.wave !== L.wave || st.totalWaves !== L.total) {
      if (L.wave >= 0 && st.wave > L.wave) replay(this.waveBox, 'flip', 560);
      L.wave = st.wave;
      L.total = st.totalWaves;
      const waveText = st.totalWaves > 0 ? `${st.wave}/${st.totalWaves}` : String(st.wave);
      setText(this.wave, waveText);
      fitLen(this.waveBox, waveText.length);
    }
    const sc = Math.round(st.score);
    if (sc !== L.score) {
      this.scoreRoll.set(sc, now, L.score < 0);
      L.score = sc;
    }
    this.scoreRoll.step(now);
  }
}
