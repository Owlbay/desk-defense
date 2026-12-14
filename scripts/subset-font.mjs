/**
 * 手写体子集：npm run font:subset
 *
 * 界面手写体 'DD Hand'（src/styles/fonts.css）用的是小赖字体 Xiaolai SC（SIL OFL 1.1，授权见 public/fonts/OFL.txt）。
 * 整套字体约 21 MB，不能随游戏发布；这里只取游戏实际用到的字，生成 public/fonts/dd-hand.woff2。
 *
 * 字符从哪来：见 scripts/font-chars.mjs（四种语言的字典、更新日志、代码里的字符串、页面、样式，加一组固定字符）。
 *
 * 字体里没有的字不进子集，浏览器逐字回退到 font-family 里排在后面的字体；缺哪些字写在覆盖率报告里。
 * 玩家自己输入的文字（昵称等）不在子集内，同样逐字回退。
 *
 * 输出是确定的：字符按码位排序，同样的文案和同一版字体得到完全相同的文件。
 * 改了文案、加了语言后重新运行，并把 public/fonts/dd-hand.woff2、覆盖清单 scripts/dd-hand-charset.json 和覆盖率报告一起提交。
 * 忘了重跑：tests/ui/font-subset.test.ts 会在文案里出现子集没有的字时失败。
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import subsetFont from 'subset-font';

import { CHARSET_FILE, collectChars, encodeRanges, fontCodePoints, LOCALES, OUT_FONT, ROOT, SOURCE_FONT } from './font-chars.mjs';

const OUT_REPORT = join(ROOT, 'specs/doodle-ui/reports/font/coverage.md');

const isEmoji = (cp) => /\p{Extended_Pictographic}/u.test(String.fromCodePoint(cp)) && cp > 0x2fff;
const show = (cps) => [...cps].sort((a, b) => a - b).map((cp) => String.fromCodePoint(cp));
const hex = (cp) => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
const rel = (p) => relative(ROOT, p).split('\\').join('/');

// ---- 1. 收集字符 ----

const { perLocale, shared, fixed, wanted } = collectChars();

// ---- 2. 对照字体，生成子集 ----

const source = readFileSync(SOURCE_FONT);
const available = fontCodePoints(source);
const kept = [...wanted].filter((cp) => available.has(cp)).sort((a, b) => a - b);

const woff2 = await subsetFont(source, kept.map((cp) => String.fromCodePoint(cp)).join(''), {
  targetFormat: 'woff2',
  noHinting: true, // 手写体不需要屏幕微调指令，去掉能小一截
});
mkdirSync(dirname(OUT_FONT), { recursive: true });
writeFileSync(OUT_FONT, woff2);
// 覆盖清单：测试拿它和当前文案对照，文案里出现清单外的字就说明该重跑了
writeFileSync(
  CHARSET_FILE,
  JSON.stringify(
    { fontSha256: createHash('sha256').update(woff2).digest('hex'), count: kept.length, ranges: encodeRanges(kept) },
    null,
    2,
  ) + '\n',
);

// ---- 3. 覆盖率报告 ----

const sha = (b) => createHash('sha256').update(b).digest('hex');
const kb = (n) => (n / 1024).toFixed(1) + ' KB';

/** 一组字符的统计：缺的字分成文字和表情（表情本来就由系统表情字体显示，不算缺字） */
function stat(set) {
  const missing = [...set].filter((cp) => !available.has(cp));
  const emoji = missing.filter(isEmoji);
  const text = missing.filter((cp) => !isEmoji(cp));
  const base = set.size - emoji.length;
  return { total: set.size, emoji, text, rate: base === 0 ? 0 : (text.length / base) * 100 };
}

const rows = [
  ...LOCALES.map((l) => [l, perLocale.get(l)]),
  ['共用（代码里的字符串、页面、样式）', shared],
  ['固定字符（标点、假名、符号）', fixed],
  ['合计', wanted],
].map(([name, set]) => [name, stat(set)]);

const lines = [
  '# 手写体子集覆盖率',
  '',
  '由 `npm run font:subset`（`scripts/subset-font.mjs`）生成，不要手改。',
  '',
  `- 源字体：\`${rel(SOURCE_FONT)}\`（${(source.length / 1024 / 1024).toFixed(2)} MB，字体内共 ${available.size} 个字符）`,
  `- 源字体 SHA-256：\`${sha(source)}\``,
  `- 输出：\`${rel(OUT_FONT)}\`（${kb(woff2.length)}，${kept.length} 个字符）`,
  `- 输出 SHA-256：\`${sha(woff2)}\``,
  '',
  '「缺字」指文案里用到、字体里没有的字，显示时逐字回退到系统字体。表情符号本来就由系统表情字体显示，单独列出，不算缺字。',
  '',
  '| 范围 | 不同字符数 | 缺字 | 缺字比例 | 表情符号 |',
  '|---|---:|---:|---:|---:|',
  ...rows.map(([name, s]) => `| ${name} | ${s.total} | ${s.text.length} | ${s.rate.toFixed(2)}% | ${s.emoji.length} |`),
  '',
  '## 缺的字',
  '',
  ...rows
    .filter(([name]) => name !== '合计')
    .flatMap(([name, s]) => [
      `### ${name}`,
      '',
      s.text.length === 0
        ? '无。'
        : show(s.text)
            .map((ch) => `\`${ch}\` ${hex(ch.codePointAt(0))}`)
            .join('、'),
      '',
      ...(s.emoji.length === 0 ? [] : [`表情符号（系统字体显示）：${show(s.emoji).join(' ')}`, '']),
    ]),
];
mkdirSync(dirname(OUT_REPORT), { recursive: true });
writeFileSync(OUT_REPORT, lines.join('\n'));

console.log(`源字体 ${rel(SOURCE_FONT)}：${available.size} 个字符`);
for (const [name, s] of rows) {
  const miss = s.text.length === 0 ? '' : `（${show(s.text).join('')}）`;
  console.log(`  ${name}：${s.total} 个字符，缺 ${s.text.length} 个 ${s.rate.toFixed(2)}%${miss}，表情 ${s.emoji.length} 个`);
}
console.log(`已写入 ${rel(OUT_FONT)}：${kept.length} 个字符，${kb(woff2.length)}`);
console.log(`覆盖清单：${rel(CHARSET_FILE)}`);
console.log(`覆盖率报告：${rel(OUT_REPORT)}`);
