import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { CHARSET_FILE, collectChars, decodeRanges, fontCodePoints, OUT_FONT, SOURCE_FONT } from '../../scripts/font-chars.mjs';

/**
 * 手写体子集（public/fonts/dd-hand.woff2）只含文案用到的字。改了文案忘了重跑 npm run font:subset，
 * 新出现的字会悄悄回退成系统字体——这里把它变成测试失败。
 */
describe('手写体子集', () => {
  const manifest = JSON.parse(readFileSync(CHARSET_FILE, 'utf8')) as { fontSha256: string; count: number; ranges: string };
  const kept = decodeRanges(manifest.ranges);

  it('覆盖清单和已提交的字体文件是同一次生成的', () => {
    expect(kept.size).toBe(manifest.count);
    const sha = createHash('sha256').update(readFileSync(OUT_FONT)).digest('hex');
    expect(sha, '字体文件和 scripts/dd-hand-charset.json 对不上：重跑 npm run font:subset 并一起提交').toBe(manifest.fontSha256);
  });

  it('文案里的字都在子集里（源字体本身没有的字除外）', () => {
    const { wanted } = collectChars();
    const available = fontCodePoints(readFileSync(SOURCE_FONT));
    const stale = [...wanted].filter((cp) => available.has(cp) && !kept.has(cp)).sort((a, b) => a - b);
    expect(
      stale.map((cp) => String.fromCodePoint(cp)).join(''),
      '这些字在文案里出现了，但不在手写体子集里：跑 npm run font:subset，把字体、覆盖清单和覆盖率报告一起提交',
    ).toBe('');
  }, 30_000);
});
