import {
  type DifficultyId,
  type DifficultyParams,
  GRID_COLS,
  GRID_ROWS,
  type MapId,
  type ModeId,
  type RandomEventId,
  type RunOptions,
} from '../../core/types';
import { t } from '../../i18n';
import type { Profile } from '../../meta/profile';
import { effectiveAutoWave } from '../../meta/progress';
import { audio } from '../audio';
import { generateLayout, spawnerName } from '../coreMeta';
import { h } from '../dom';
import { G } from '../icons';
import { anim, DUR, EASE_IN, EASE_SPRING } from './motion';

export interface RunBase {
  mode: ModeId;
  map: MapId;
  difficulty: DifficultyId;
  abyssLevel?: number;
  custom?: Partial<DifficultyParams>;
  seed?: string;
  /** 自动开波；缺省按玩家偏好 / 难度默认 */
  autoWave?: boolean;
  /** 被关闭的随机事件（自定义） */
  events?: Partial<Record<RandomEventId, boolean>>;
}

/** 组合开局参数：天赋、开波方式等 */
export function buildRunOptions(p: Profile, b: RunBase): RunOptions {
  const opts: RunOptions = { mode: b.mode, map: b.map, difficulty: b.difficulty, talents: { ...p.talents } };
  if (b.difficulty === 'abyss') opts.abyssLevel = b.abyssLevel ?? 1;
  if (b.custom) opts.custom = { ...b.custom };
  const seed = b.seed?.trim();
  if (seed) opts.seed = seed;
  // 文档 09：总是写明开波方式，回放 / 排行榜不依赖 core 的默认值
  opts.autoWave = b.autoWave ?? effectiveAutoWave(p, b.mode, b.map, b.difficulty);
  if (b.mode === 'campaign' && p.settings.fixedLayout) opts.fixedLayout = true;
  if (b.events) {
    const off: Partial<Record<RandomEventId, boolean>> = {};
    for (const [k, v] of Object.entries(b.events)) if (v === false) off[k as RandomEventId] = false;
    if (Object.keys(off).length) opts.events = off;
  }
  return opts;
}

/** 界面生成的随机种子（用于布局缩略图，开局时作为种子传入，保证所见即所得） */
export function randomSeed(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

/** 开关行（label.switch-row） */
export function switchRow(
  title: string,
  hint: string,
  checked: boolean,
  onChange: (v: boolean) => void,
): { el: HTMLElement; input: HTMLInputElement } {
  const input = h<HTMLInputElement>('input', { attrs: { type: 'checkbox' } });
  input.checked = checked;
  input.onchange = () => {
    audio.play('click');
    onChange(input.checked);
  };
  const el = h(
    'label.switch-row',
    null,
    h('span', null, h('b', null, title), h('small.muted', null, hint)),
    h('span.switch', null, input, h('span.knob')),
  );
  return { el, input };
}

/** 杂物在缩略图里的颜色：马克笔平涂（与 src/ui/icons.ts 同一组色），两套主题通用 */
const OBST_COLOR: Record<string, string> = {
  cup: '#b9d4ff',
  books: '#ff7479',
  keyboard: '#b9c3d6',
  mouse: '#dfe5f0',
  palette: '#ffd45c',
  paint: '#ff8fb0',
  eraser: '#ff8fb0',
  pencilcup: '#5dd4a1',
  sticky: '#ffe58a',
  phone: '#8e9bb3',
  ruler: '#b9d4ff',
  tape: '#e6c79c',
  stapler: '#b79bff',
  clip: '#b9c3d6',
};

/** 缩略图里的手画方块：四个角各偏一点（偏移只由位置决定，同一布局每次画出来一样） */
function sketchRect(x: number, y: number, w: number, h: number, inset: number, fill: string, lw: number): string {
  const j = (n: number): number => {
    const v = Math.sin((x * 12.9898 + y * 78.233 + n * 37.719) * 43758.5453);
    return (v - Math.floor(v) - 0.5) * 0.09;
  };
  const x0 = x + inset;
  const y0 = y + inset;
  const x1 = x + w - inset;
  const y1 = y + h - inset;
  const p = (px: number, py: number, n: number): string => `${(px + j(n)).toFixed(2)} ${(py + j(n + 1)).toFixed(2)}`;
  return `<path d="M${p(x0, y0, 0)}L${p(x1, y0, 2)}L${p(x1, y1, 4)}L${p(x0, y1, 6)}Z" fill="${fill}" stroke-width="${lw}"/>`;
}

/** 布局缩略图（文档 09 §5.2）：杂物、出生点、出口。墨线跟随主题（--icon-line），底色是外层 .layout-svg 的纸面 */
export function layoutThumb(map: MapId, seed: string, fixedLayout = false): HTMLElement {
  const lay = generateLayout(map, seed, fixedLayout);
  if (!lay) return h('div.layout-thumb.empty', null, h('small.muted', null, t('ui.screen.layoutUnavailable')));
  const W = GRID_COLS;
  const H = GRID_ROWS;
  const parts: string[] = [];
  let grid = '';
  for (let x = 1; x < W; x++) grid += `M${x} 0V${H}`;
  for (let y = 1; y < H; y++) grid += `M0 ${y}H${W}`;
  parts.push(`<path d="${grid}" style="stroke:rgb(var(--grain-rgb,180 200 226))" stroke-width=".05"/>`);
  for (const o of lay.obstacles) parts.push(sketchRect(o.x, o.y, o.w, o.h, 0.09, OBST_COLOR[o.kind] ?? '#e6c79c', 0.14));
  for (const sp of lay.spawners) for (const c of sp.cells) parts.push(sketchRect(c.x, c.y, 1, 1, 0.13, '#ff5a5f', 0.12));
  for (const e of lay.exits) parts.push(sketchRect(e.x, e.y, 1, 1, 0.13, '#4d8dff', 0.12));
  const svg = `<svg viewBox="-0.2 -0.2 ${W + 0.4} ${H + 0.4}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${t('ui.screen.layoutThumb')}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" style="stroke:var(--icon-line,currentColor)">${parts.join('')}</svg>`;
  const names = lay.spawners.map((s) => spawnerName(s.id));
  return h(
    'div.layout-thumb',
    null,
    h('div.layout-svg', { html: svg }),
    h(
      'div.layout-legend',
      null,
      h('span', null, h('i.lg.spawn'), names.length > 1 ? t('ui.screen.spawnN', { n: names.length }) : t('ui.screen.spawn')),
      h('span', null, h('i.lg.exit'), t('ui.screen.exit')),
      h('span', null, h('i.lg.obst'), t('ui.screen.clutterN', { n: lay.obstacles.length })),
    ),
  );
}

/** 布局预览卡片（缩略图 + 换一个） */
export function layoutPicker(o: { map: () => MapId; seed: () => string; onReroll: () => void; fixed?: () => boolean }): {
  el: HTMLElement;
  refresh(): void;
} {
  const host = h('div.layout-host');
  const refresh = () => host.replaceChildren(layoutThumb(o.map(), o.seed(), o.fixed?.() ?? false));
  const icon = h('span.gi', { html: G.refresh });
  let flipOut: Animation | null = null;
  /** 翻牌：先翻到侧面，换内容，再弹回正面；连点时取消上一次、直接重来 */
  const flipRefresh = () => {
    if (flipOut) {
      flipOut.onfinish = null;
      flipOut.cancel();
    }
    anim(icon, [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: DUR.l, easing: EASE_SPRING });
    const out = anim(
      host,
      [{ transform: 'perspective(520px) rotateY(0) scale(1)' }, { transform: 'perspective(520px) rotateY(88deg) scale(0.94)' }],
      {
        duration: 120,
        easing: EASE_IN,
        fill: 'forwards',
      },
    );
    if (!out) return refresh();
    flipOut = out;
    out.onfinish = () => {
      flipOut = null;
      refresh();
      out.cancel();
      anim(
        host,
        [{ transform: 'perspective(520px) rotateY(-88deg) scale(0.94)' }, { transform: 'perspective(520px) rotateY(0) scale(1)' }],
        {
          duration: DUR.m + 60,
          easing: EASE_SPRING,
        },
      );
    };
  };
  const btn = h(
    'button.btn.small',
    {
      onclick: () => {
        audio.play('click');
        o.onReroll();
        flipRefresh();
      },
    },
    icon,
    t('ui.screen.reroll'),
  );
  const el = h('div.layout-picker', null, host, h('div.layout-side', null, h('p.muted.small', null, t('ui.screen.seedHint')), btn));
  refresh();
  return { el, refresh };
}

/**
 * 星级。earnedFrom：从第几颗星开始是"刚刚获得"的 —— 这些星先显示空星，再依次盖上实心星（.earn-fill）。
 */
export function starRow(n: number, max = 3, earnedFrom = n): HTMLElement {
  const wrap = h('span.stars', { attrs: { role: 'img', 'aria-label': t('ui.screen.starsAria', { n, max }) } });
  for (let i = 0; i < max; i++) {
    if (i < n && i >= earnedFrom) wrap.appendChild(h('span.star.earn', { style: `--i:${i - earnedFrom}` }, h('span.star.on.earn-fill')));
    else wrap.appendChild(h(`span.star${i < n ? '.on' : ''}`));
  }
  return wrap;
}
