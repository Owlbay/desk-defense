/**
 * 手写体子集：npm run font:subset
 *
 * 界面手写体 'DD Hand'（src/styles/fonts.css）用的是小赖字体 Xiaolai SC（SIL OFL 1.1，授权见 public/fonts/OFL.txt）。
 * 整套字体约 21 MB，不能随游戏发布；这里只取游戏实际用到的字，生成 public/fonts/dd-hand.woff2。
 *
 * 字符从哪来：
 *  - 四种语言的字典 src/i18n/locales/<语言>/*.ts，和更新日志 src/meta/changelog.json 里对应语言的条目；
 *  - src 下其余 .ts 里的字符串（配置表、介绍页文案、语言名等，只取字符串字面量，不取注释）；
 *  - index.html、about.html、public/404.html 和 src 下的 CSS（去掉注释）；
 *  - 固定字符：ASCII、常用标点、全角标点、平假名 / 片假名全表、常用符号（见 FIXED）。
 *
 * 字体里没有的字不进子集，浏览器逐字回退到 font-family 里排在后面的字体；缺哪些字写在覆盖率报告里。
 * 玩家自己输入的文字（昵称等）不在子集内，同样逐字回退。
 *
 * 输出是确定的：字符按码位排序，同样的文案和同一版字体得到完全相同的文件。
 * 改了文案、加了语言后重新运行，并把 public/fonts/dd-hand.woff2 和覆盖率报告一起提交。
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import subsetFont from 'subset-font';
import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const SOURCE_FONT = require.resolve('@proj-airi/font-xiaolai/files/XiaolaiSC-Regular.ttf');
const OUT_FONT = join(ROOT, 'public/fonts/dd-hand.woff2');
const OUT_REPORT = join(ROOT, 'specs/doodle-ui/reports/font/coverage.md');
const LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja'];

/** 码位区间 [起, 止]（含两端）里的全部字符 */
const range = (from, to) => {
  let s = '';
  for (let cp = from; cp <= to; cp++) s += String.fromCodePoint(cp);
  return s;
};

/** 不依赖文案的固定字符：数字、标点、假名、符号。动态拼出来的内容（数值、时间、序号）靠这一组兜底 */
const FIXED = [
  range(0x20, 0x7e), // ASCII 可见字符
  range(0xa1, 0xff), // 拉丁文补充：¡ © ° ± × ÷ 和带重音的字母
  range(0x2010, 0x2027), // 连字符、破折号、弯引号、† ‡ • … ‧
  '‰′″‹›※‼⁇⁈⁉€™℃№',
  '←↑→↓↔↕↖↗↘↙⇐⇒⇔',
  '−∞≈≠≤≥√∑∏∆',
  range(0x2460, 0x2473), // ①–⑳
  '■□▲△▶▷▼▽◀◁◆◇○◎●★☆♠♡♢♣♤♥♦♧♪♫✓✔✕✖✗✘',
  range(0x3000, 0x3020), // 全角空格、、。〃々〆〇 和各种书名号、括号
  '〰〱〲〳〴〵〶',
  '〜〝〞〟',
  range(0x3041, 0x3096), // 平假名
  range(0x3099, 0x309f), // 浊点、半浊点、叠字符号
  range(0x30a0, 0x30ff), // 片假名
  range(0xff01, 0xff5e), // 全角 ASCII：！＂＃… ０–９ Ａ–Ｚ ａ–ｚ ～
  '｡｢｣､･￠￡￥￣',
  // 数字和计量常用的汉字：文案里多半已经有，这里保证拼接数值时不缺
  '零〇一二三四五六七八九十百千万萬亿億两兩半第年月日时時分秒天周週',
].join('');

/** 目录下（递归）所有满足 test 的文件，按路径排序 */
function walk(dir, test) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, test));
    else if (test(p)) out.push(p);
  }
  return out.sort();
}

/** 一个 .ts 文件里所有字符串字面量和模板字符串的文字部分（不含注释） */
function tsStrings(file) {
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, false);
  let out = '';
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isRegularExpressionLiteral(node)
    ) {
      out += node.text + '\n';
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

const htmlText = (file) => readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const cssText = (file) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** 文字 → 要进子集的码位集合。丢掉控制字符、私用区、零宽连接符、变体选择符、孤立的代理项 */
function codePoints(text) {
  const set = new Set();
  for (const ch of text.normalize('NFC')) {
    const cp = ch.codePointAt(0);
    if (cp < 0x20 || (cp >= 0x7f && cp <= 0xa0)) continue;
    if (cp >= 0xd800 && cp <= 0xf8ff) continue; // 代理项、私用区
    if (cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0x2060 || cp === 0xfeff) continue;
    if (cp >= 0xfe00 && cp <= 0xfe0f) continue;
    set.add(cp);
  }
  return set;
}

/** 读字体的 cmap 表，返回字体支持的全部码位（只认 Unicode 子表：格式 4 和格式 12） */
function fontCodePoints(buf) {
  const numTables = buf.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (buf.toString('latin1', rec, rec + 4) === 'cmap') cmap = buf.readUInt32BE(rec + 8);
  }
  if (cmap < 0) throw new Error('字体里没有 cmap 表');
  const set = new Set();
  const n = buf.readUInt16BE(cmap + 2);
  for (let i = 0; i < n; i++) {
    const rec = cmap + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    const encoding = buf.readUInt16BE(rec + 2);
    const isUnicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!isUnicode) continue;
    const sub = cmap + buf.readUInt32BE(rec + 4);
    const format = buf.readUInt16BE(sub);
    if (format === 4) {
      const segX2 = buf.readUInt16BE(sub + 6);
      const ends = sub + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const offsets = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = buf.readUInt16BE(ends + s);
        const start = buf.readUInt16BE(starts + s);
        const delta = buf.readUInt16BE(deltas + s);
        const offset = buf.readUInt16BE(offsets + s);
        for (let cp = start; cp <= end && cp < 0xffff; cp++) {
          let gid;
          if (offset === 0) gid = (cp + delta) & 0xffff;
          else {
            const g = buf.readUInt16BE(offsets + s + offset + (cp - start) * 2);
            gid = g === 0 ? 0 : (g + delta) & 0xffff;
          }
          if (gid !== 0) set.add(cp);
        }
      }
    } else if (format === 12) {
      const groups = buf.readUInt32BE(sub + 12);
      for (let g = 0; g < groups; g++) {
        const at = sub + 16 + g * 12;
        const start = buf.readUInt32BE(at);
        const end = buf.readUInt32BE(at + 4);
        const gid = buf.readUInt32BE(at + 8);
        for (let cp = start; cp <= end; cp++) if (gid + (cp - start) !== 0) set.add(cp);
      }
    }
  }
  if (set.size === 0) throw new Error('没能从 cmap 表读出任何字符');
  return set;
}

const isEmoji = (cp) => /\p{Extended_Pictographic}/u.test(String.fromCodePoint(cp)) && cp > 0x2fff;
const show = (cps) => [...cps].sort((a, b) => a - b).map((cp) => String.fromCodePoint(cp));
const hex = (cp) => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
const rel = (p) => relative(ROOT, p).split('\\').join('/');
const union = (...sets) => new Set(sets.flatMap((s) => [...s]));

// ---- 1. 收集字符 ----

const changelog = JSON.parse(readFileSync(join(ROOT, 'src/meta/changelog.json'), 'utf8'));
const localeDir = join(ROOT, 'src/i18n/locales');

/** 每种语言自己的文案：字典 + 更新日志 */
const perLocale = new Map();
for (const l of LOCALES) {
  const files = walk(join(localeDir, l), (p) => p.endsWith('.ts'));
  if (files.length === 0) throw new Error(`没找到 ${l} 的字典文件`);
  let text = files.map(tsStrings).join('\n');
  for (const entry of changelog) text += '\n' + (entry.notes?.[l] ?? []).join('\n');
  perLocale.set(l, codePoints(text));
}

/** 各语言共用的文字：src 下其余代码里的字符串、页面、样式 */
const sharedFiles = [
  ...walk(join(ROOT, 'src'), (p) => /\.tsx?$/.test(p) && !p.startsWith(localeDir)),
  ...walk(join(ROOT, 'src'), (p) => p.endsWith('.css')),
  join(ROOT, 'index.html'),
  join(ROOT, 'about.html'),
  join(ROOT, 'public/404.html'),
];
const shared = codePoints(
  sharedFiles.map((p) => (p.endsWith('.css') ? cssText(p) : p.endsWith('.html') ? htmlText(p) : tsStrings(p))).join('\n'),
);
const fixed = codePoints(FIXED);
const wanted = union(fixed, shared, ...perLocale.values());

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
console.log(`覆盖率报告：${rel(OUT_REPORT)}`);
