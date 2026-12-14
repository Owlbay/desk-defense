import type { RunOptions } from '../../core/types';
import { getLocale, t } from '../../i18n';
import { chapterCleared, customUnlocked, diffLabel, endlessUnlocked } from '../../meta/progress';
import { dailyInfo, dayOf } from '../../shared/leaderboard';
import { AI_GLYPH } from '../ai/icon';
import { type App, currencyChips, type Screen } from '../App';
import { enemyIcon, towerIcon } from '../assets';
import { audio } from '../audio';
import { MAP_META } from '../coreMeta';
import { h, img } from '../dom';
import { feedbackDialog } from '../feedback';
import { G } from '../icons';

const modeName = (m: RunOptions['mode']): string => t(`ui.menu.mode.${m}`);

export function runSummary(opts: RunOptions): string {
  const map = MAP_META[opts.map]?.name ?? opts.map;
  const diff = opts.mode === 'custom' ? t('ui.menu.mode.custom') : diffLabel(opts.difficulty, opts.abyssLevel ?? 1);
  const wave = opts.autoWave === true ? t('ui.menu.autoWave') : opts.autoWave === false ? t('ui.menu.manualWave') : '';
  return [modeName(opts.mode), map, diff, wave].filter(Boolean).join(' · ');
}

export function menuScreen(app: App): Screen {
  const p = app.store.get();
  const mid = p.midRun;
  const go = (r: Parameters<App['go']>[0]) => () => {
    audio.play('click');
    app.go(r);
  };

  const lockedBtn = (label: string, glyph: string, hint: string, cls = '') =>
    h(
      `button.btn.menu-btn.locked${cls}`,
      {
        onclick: () => (audio.play('error'), app.toast(t('ui.menu.lockedToast', { label, hint }), 'warn')),
        attrs: { 'aria-disabled': 'true' },
      },
      h('span.gi', { html: glyph }),
      h('span.menu-label', null, label, h('small', null, hint)),
      h('span.gi.lock', { html: G.lock }),
    );

  const btn = (label: string, glyph: string, onclick: () => void, sub?: string, cls = '') =>
    h(
      `button.btn.menu-btn${cls}`,
      { onclick },
      h('span.gi', { html: glyph }),
      h('span.menu-label', null, label, sub ? h('small', null, sub) : null),
    );

  /** 次要入口：小图标 + 名字（说明放进悬停提示），排在大按钮下面 */
  const mini = (label: string, glyph: string, onclick: () => void, sub?: string, cls = '') =>
    h(`button.btn.menu-btn.mini${cls}`, { onclick, title: sub ?? label }, h('span.gi', { html: glyph }), h('span.menu-label', null, label));
  const lockedMini = (label: string, glyph: string, hint: string) => {
    const b = lockedBtn(label, glyph, hint);
    b.classList.add('mini');
    b.title = hint;
    b.querySelector('small')?.remove();
    return b;
  };

  const endlessOk = endlessUnlocked(p);
  const clearedCount = (['ch1', 'ch2', 'ch3'] as const).filter((m) => chapterCleared(p, m)).length;

  // 对阵：四座塔 VS 四个敌人（只是装饰，读屏跳过）
  const parade = h(
    'div.parade',
    { attrs: { 'aria-hidden': 'true' } },
    h(
      'span.parade-side.towers',
      null,
      (['pencil', 'stapler', 'glue', 'lamp'] as const).map((id) => h('span.parade-item', null, img(towerIcon(id, 1), 'ico'))),
    ),
    h('span.parade-vs', null, 'VS'),
    h(
      'span.parade-side.foes',
      null,
      (['crumb', 'inkdot', 'paperball', 'paperclip'] as const).map((id) => h('span.parade-item', null, img(enemyIcon(id), 'ico'))),
    ),
  );

  const openDaily = () => {
    audio.play('click');
    app.go({ name: 'daily' });
    if (app.route.name !== 'daily') app.toast(t('ui.menu.dailySoon'), 'info');
  };
  const dailyLocked = () => (
    audio.play('error'),
    app.toast(t('ui.menu.lockedToast', { label: t('ui.menu.daily'), hint: t('ui.menu.unlockCh1') }), 'warn')
  );

  // 便利贴：今天的每日挑战（地图 · 难度）。本地按日期算，和每日挑战页离线时显示的一致
  const today = dailyInfo(dayOf(Date.now()));
  const dailyNote = h(
    `button.menu-note.dd-sticky${endlessOk ? '' : '.locked'}`,
    { attrs: { type: 'button', 'aria-disabled': endlessOk ? null : 'true' }, onclick: endlessOk ? openDaily : dailyLocked },
    h(
      'span.menu-note-title',
      null,
      t('ui.menu.daily'),
      endlessOk ? h('span.badge.today', null, t('ui.menu.today')) : h('span.gi.lock', { html: G.lock }),
    ),
    h(
      'span.menu-note-body',
      null,
      endlessOk
        ? `${MAP_META[today.map]?.name ?? today.map} · ${diffLabel(today.difficulty, today.abyssLevel ?? 1)}`
        : t('ui.menu.unlockCh1'),
    ),
  );

  const el = h(
    'div.screen.menu-screen',
    null,
    h(
      'div.menu-sheet',
      null,
      h('div.menu-top', null, currencyChips(app.store)),
      h(
        'div.menu-hero',
        null,
        h(
          'div.logo',
          null,
          // 标题逐字落下；读屏只读整词
          h(
            'span.logo-zh',
            {
              attrs: { role: 'img', 'aria-label': t('ui.menu.logo') },
            },
            [...t('ui.menu.logo')].map((ch, i) =>
              h('span.logo-ch', { style: `--i:${i}`, attrs: { 'aria-hidden': 'true' } }, ch === ' ' ? '\u00a0' : ch),
            ),
          ),
          // 英文界面里主标题已是英文，不再重复副标题
          getLocale() === 'en' ? null : h('span.logo-en', null, 'DESK DEFENSE'),
        ),
        parade,
        dailyNote,
      ),
      h(
        'nav.menu-card',
        null,
        // 主操作（黄色大按钮）：有未打完的对局就是「继续」，否则「开始游戏」进战役
        mid
          ? btn(
              t('ui.menu.continue'),
              G.play,
              () => {
                audio.play('select');
                app.go({ name: 'game', opts: mid.opts, resume: mid });
              },
              t('ui.menu.continueSub', { summary: runSummary(mid.opts), n: mid.wave }),
              '.primary.start.continue',
            )
          : btn(t('ui.menu.start'), G.play, go({ name: 'campaign' }), undefined, '.primary.start'),
        h(
          'div.menu-modes',
          null,
          btn(
            t('ui.menu.mode.campaign'),
            G.book,
            go({ name: 'campaign' }),
            t('ui.menu.campaignSub', { n: clearedCount, total: 3 }),
            '.mode.campaign',
          ),
          endlessOk
            ? btn(t('ui.menu.mode.endless'), G.infinity, go({ name: 'endless' }), t('ui.menu.endlessSub'), '.mode.endless')
            : lockedBtn(t('ui.menu.mode.endless'), G.infinity, t('ui.menu.unlockCh1'), '.mode'),
          endlessOk
            ? btn(t('ui.menu.daily'), G.target, openDaily, t('ui.menu.dailySub'), '.mode.daily')
            : lockedBtn(t('ui.menu.daily'), G.target, t('ui.menu.unlockCh1'), '.mode'),
        ),
        // 其余入口收成一排小按钮
        h(
          'div.menu-grid.menu-icons',
          null,
          customUnlocked(p)
            ? mini(t('ui.menu.mode.custom'), G.sliders, go({ name: 'custom' }), t('ui.menu.customSub'))
            : lockedMini(t('ui.menu.mode.custom'), G.sliders, t('ui.menu.unlockCh1')),
          mini(t('ui.menu.ai'), AI_GLYPH, go({ name: 'ai' }), t('ui.menu.aiSub'), '.ai-entry'),
          mini(t('guide.menu.label'), G.list, go({ name: 'guide' }), t('guide.menu.sub'), '.guide-entry'),
          mini(t('ui.menu.talents'), G.bag, go({ name: 'talents' }), t('ui.menu.talentsSub')),
          mini(t('ui.menu.leaderboard'), G.trophy, go({ name: 'leaderboard' }), t('ui.lb.menuSub')),
          mini(t('ui.menu.settings'), G.gear, go({ name: 'settings' }), t('ui.menu.settingsSub')),
        ),
      ),
      h(
        'footer.menu-foot.muted',
        null,
        h('span', null, app.store.kv.persistent ? t('ui.menu.savedLocal') : t('ui.menu.noSave')),
        // 小小的「反馈」入口（设置页底部也有）
        h(
          'button.menu-feedback',
          {
            attrs: { type: 'button' },
            onclick: () => {
              audio.play('click');
              feedbackDialog(app.root, app.route);
            },
          },
          t('ui.feedback.button'),
        ),
      ),
    ),
  );
  return { el };
}
