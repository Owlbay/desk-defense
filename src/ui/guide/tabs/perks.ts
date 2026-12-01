/** 图鉴 · 增益 / 天赋 */
import { PERK_META, type Rarity, TALENT_IDS, TALENT_META } from '../../../core';
import { t } from '../../../i18n';
import { h } from '../../dom';
import { type Entry, rich, section, type TabContext, type TabModule, tag } from '../kit';

const RARITIES: Rarity[] = ['common', 'rare', 'epic'];

function row(id: string, name: string, desc: string, tags: (HTMLElement | null)[], cls = ''): HTMLElement {
  return h(
    `div.guide-row${cls}`,
    { data: { item: id }, attrs: { id: `guide-${id}`, tabindex: '-1' } },
    h('div.guide-row-main', null, h('div.guide-row-title', null, h('strong', null, name), tags), h('p', null, desc)),
  );
}

export const perkTab: TabModule = {
  entries(): Entry[] {
    return [
      ...PERK_META.map((p): Entry => ({ tab: 'perk', id: `perk-${p.id}`, title: p.name, text: p.desc })),
      ...TALENT_IDS.map((id): Entry => ({ tab: 'perk', id: `talent-${id}`, title: TALENT_META[id].name, text: TALENT_META[id].desc })),
    ];
  },
  render(_ctx: TabContext): HTMLElement {
    return h(
      'div.guide-tab',
      null,
      section(
        'perks',
        t('guide.perk.section.perks'),
        rich('p', t('guide.perk.intro')),
        RARITIES.map((r) => [
          h(`h3.guide-h3.g-rarity-${r}`, null, t(`guide.perk.rarity.${r}`)),
          h(
            'div.guide-rows',
            null,
            PERK_META.filter((p) => p.rarity === r).map((p) =>
              row(`perk-${p.id}`, p.name, p.desc, [p.needsTower ? tag(t('guide.perk.needsTower')) : null], `.g-rarity-${r}`),
            ),
          ),
        ]),
      ),
      section(
        'talents',
        t('guide.perk.section.talents'),
        rich('p', t('guide.talent.intro')),
        h(
          'div.guide-rows',
          null,
          TALENT_IDS.map((id) => {
            const m = TALENT_META[id];
            return row(`talent-${id}`, m.name, m.desc, [
              tag(t('guide.talent.max', { n: m.max })),
              tag(t('guide.talent.price', { star: m.star, ink: m.ink })),
            ]);
          }),
        ),
        rich('p.muted', t('guide.talent.tip')),
      ),
    );
  },
};
