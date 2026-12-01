import type { SkillId, SkillState, WorldState } from '../../core/types';
import { ui } from '../../game/UiStore';
import { t } from '../../i18n';
import { skillIcon } from '../assets';
import { audio } from '../audio';
import { SKILL_META } from '../coreMeta';
import { h, img, setText, toggle } from '../dom';
import { G } from '../icons';
import { fmtSec, type GameCtx, SKILL_KEYS } from './context';
import { replay } from './motion';

/**
 * 充能显示：不超过 5 格时画成小圆点（充能 / 消耗时圆点弹一下），更多则退回「n/m」文字。
 * 只在数值变化时写 DOM。
 */
function setCharges(el: HTMLElement, n: number, max: number): void {
  const key = `${n}/${max}`;
  if (el.dataset.v === key) return;
  const first = el.dataset.v === undefined;
  el.dataset.v = key;
  el.setAttribute('aria-label', t('ui.skillbar.charges', { v: key }));
  if (max > 5 || max <= 0) {
    el.classList.remove('dots');
    el.textContent = key;
    return;
  }
  if (el.childElementCount !== max) {
    el.classList.add('dots');
    el.replaceChildren(...Array.from({ length: max }, () => h('i')));
  }
  for (let k = 0; k < max; k++) {
    const d = el.children[k] as HTMLElement;
    const on = k < n;
    if (d.classList.contains('on') === on) continue;
    d.classList.toggle('on', on);
    if (!first) replay(d, on ? 'gain' : 'spend', 420);
  }
}

interface Btn {
  wrap: HTMLElement;
  el: HTMLButtonElement;
  sweep: HTMLElement;
  secs: HTMLElement;
  charges: HTMLElement | null;
  axis: HTMLButtonElement | null;
  lastPct: number;
  wasReady: boolean;
}

export class SkillBar {
  readonly el: HTMLElement;
  private btns = new Map<SkillId, Btn>();
  private order: SkillId[] = [];
  private sig = '';
  private list: HTMLElement;

  constructor(private ctx: GameCtx) {
    this.list = h('div.skill-list');
    this.el = h('div.skillbar', { attrs: { role: 'toolbar' } }, this.list);
    this.labelStatic();
  }

  private labelStatic(): void {
    this.el.setAttribute('aria-label', t('ui.skillbar.skills'));
  }

  /** 切换语言：刷新固定标签，下次 update 时重建按钮（名字 / 说明按新语言） */
  relabel(): void {
    this.labelStatic();
    this.sig = '';
  }

  buttonFor(id: SkillId): HTMLElement | null {
    return this.btns.get(id)?.el ?? null;
  }

  pickIndex(i: number): void {
    const id = this.order[i];
    if (id) this.pick(id);
  }

  toggleAxis(): void {
    const next = ui.state.aimAxis === 'row' ? 'col' : 'row';
    ui.set({ aimAxis: next });
    audio.play('click');
    this.syncAiming();
  }

  pick(id: SkillId): void {
    const s = this.ctx.world.state.skills.find((k) => k.id === id);
    if (!s) return;
    if (ui.state.aiming === id) {
      audio.play('click');
      ui.set({ aiming: null, relocateFrom: null, pending: null });
      return;
    }
    if (!s.ready) {
      audio.play('error');
      const name = SKILL_META[id]?.name ?? id;
      this.ctx.toast(s.maxCharges ? t('ui.skillbar.noChargesRegen', { name }) : t('ui.game.cooldown', { name, s: fmtSec(s.cd) }), 'warn');
      return;
    }
    if (s.target === 'none') {
      this.ctx.cmd({ type: 'cast', skill: id });
      ui.set({ aiming: null, relocateFrom: null });
      return;
    }
    if (s.target === 'spawner') {
      // 封箱胶带：已点选空降点 / 场上只有一个时直接释放
      const drops = this.ctx.world.state.spawners.filter((sp) => sp.kind === 'drop');
      const chosen =
        ui.state.spawnerSelected !== null && drops.some((d) => d.id === ui.state.spawnerSelected)
          ? ui.state.spawnerSelected
          : drops.length === 1
            ? drops[0].id
            : null;
      if (drops.length === 0) {
        audio.play('error');
        this.ctx.toast(t('ui.skillbar.noDrops'), 'warn');
        return;
      }
      if (chosen !== null) {
        const r = this.ctx.cmd({ type: 'cast', skill: id, spawner: chosen });
        if (r.ok) ui.set({ aiming: null, spawnerSelected: null });
        return;
      }
    }
    audio.play('select');
    ui.set({
      aiming: id,
      build: null,
      relocateFrom: null,
      pending: null,
      selected: s.target === 'tower' || s.target === 'tower+cell' ? ui.state.selected : null,
    });
  }

  update(st: WorldState): void {
    const sig = st.skills.map((s) => s.id).join(',');
    if (sig !== this.sig) this.rebuild(st.skills);
    for (const s of st.skills) {
      const b = this.btns.get(s.id);
      if (!b) continue;
      const charged = s.maxCharges !== undefined;
      let pct = 0;
      if (!s.ready && s.cdMax > 0 && s.cd > 0) pct = Math.max(0, Math.min(1, s.cd / s.cdMax));
      if (charged && (s.charges ?? 0) > 0) pct = 0;
      if (Math.abs(pct - b.lastPct) > 0.002) {
        b.lastPct = pct;
        b.sweep.style.setProperty('--cd', `${(pct * 360).toFixed(1)}deg`);
      }
      setText(b.secs, !s.ready && s.cd > 0 && !(charged && (s.charges ?? 0) > 0) ? fmtSec(s.cd) : '');
      if (b.charges) setCharges(b.charges, s.charges ?? 0, s.maxCharges ?? 0);
      toggle(b.el, 'ready', s.ready);
      toggle(b.el, 'cooling', !s.ready);
      if (s.ready && !b.wasReady) replay(b.el, 'ping', 650);
      b.wasReady = s.ready;
    }
  }

  syncAiming(): void {
    for (const [id, b] of this.btns) {
      const on = ui.state.aiming === id;
      toggle(b.el, 'aiming', on);
      b.el.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (b.axis) {
        toggle(b.axis, 'show', on);
        b.axis.innerHTML = '';
        b.axis.appendChild(h('span.gi', { html: ui.state.aimAxis === 'row' ? G.axisRow : G.axisCol }));
        b.axis.title = ui.state.aimAxis === 'row' ? t('ui.skillbar.axisRow') : t('ui.skillbar.axisCol');
      }
    }
  }

  private rebuild(skills: SkillState[]): void {
    this.sig = skills.map((s) => s.id).join(',');
    this.list.replaceChildren();
    this.btns.clear();
    this.order = skills.map((s) => s.id);
    skills.forEach((s, i) => {
      const meta = SKILL_META[s.id];
      const sweep = h('span.cd-sweep');
      const secs = h('span.cd-secs');
      const charges = s.maxCharges !== undefined ? h('span.charges') : null;
      const el = h<HTMLButtonElement>(
        'button.skill-btn',
        {
          title: `${t('ui.build.nameRole', { name: meta?.name ?? s.id, role: SKILL_KEYS[i] ?? '' })}\n${meta?.desc ?? ''}`,
          attrs: { 'aria-label': meta?.name ?? s.id, 'aria-pressed': 'false' },
          onclick: () => this.pick(s.id),
        },
        img(skillIcon(s.id), 'ico'),
        sweep,
        secs,
        charges,
        SKILL_KEYS[i] ? h('kbd.key-hint', null, SKILL_KEYS[i]) : null,
        s.level > 1 ? h('span.skill-lv', null, `${s.level}`) : null,
      );
      const axis =
        s.target === 'line'
          ? h<HTMLButtonElement>('button.axis-btn', {
              attrs: { 'aria-label': t('ui.skillbar.axisToggle') },
              onclick: (e: MouseEvent) => {
                e.stopPropagation();
                this.toggleAxis();
              },
            })
          : null;
      const wrap = h('div.skill-wrap', null, el, axis, h('span.skill-name', null, meta?.name ?? s.id));
      this.list.appendChild(wrap);
      this.btns.set(s.id, { wrap, el, sweep, secs, charges, axis, lastPct: -1, wasReady: s.ready });
    });
    this.syncAiming();
  }
}
