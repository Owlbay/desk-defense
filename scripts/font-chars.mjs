/**
 * 手写体子集的「字符从哪来」：scripts/subset-font.mjs（生成子集）和 tests/ui/font-subset.test.ts（检查子集有没有过期）共用。
 *
 * 字符来源：
 *  - 四种语言的字典 src/i18n/locales/<语言>/*.ts，和更新日志 src/meta/changelog.json 里对应语言的条目；
 *  - src 下其余 .ts 里的字符串（配置表、介绍页文案、语言名等，只取字符串字面量，不取注释）；
 *  - index.html、about.html、public/404.html 和 src 下的 CSS（去掉注释）；
 *  - 固定字符：ASCII、常用标点、全角标点、平假名 / 片假名全表、常用符号（见 FIXED）。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

/** 源字体（npm 包里的整套小赖字体，约 21 MB） */
export const SOURCE_FONT = require.resolve('@proj-airi/font-xiaolai/files/XiaolaiSC-Regular.ttf');
/** 生成的子集 */
export const OUT_FONT = join(ROOT, 'public/fonts/dd-hand.woff2');
/** 子集的覆盖清单（随子集一起提交）：{ fontSha256, count, ranges }，ranges 是十六进制码位区间，空格分隔 */
export const CHARSET_FILE = join(ROOT, 'scripts/dd-hand-charset.json');
export const LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja'];

/** 码位区间 [起, 止]（含两端）里的全部字符 */
const range = (from, to) => {
  let s = '';
  for (let cp = from; cp <= to; cp++) s += String.fromCodePoint(cp);
  return s;
};

/** 不依赖文案的固定字符：数字、标点、假名、符号。动态拼出来的内容（数值、时间、序号）靠这一组兜底 */
export const FIXED = [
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
export function codePoints(text) {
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
export function fontCodePoints(buf) {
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

/**
 * 扫一遍文案来源，返回要进子集的码位：各语言自己的（perLocale）、共用的（shared）、固定的（fixed）和三者的并集（wanted）。
 */
export function collectChars() {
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
  return { perLocale, shared, fixed, wanted };
}

const union = (...sets) => new Set(sets.flatMap((s) => [...s]));

/** 码位（升序）→ "20-7e a1-ff 2010 …" */
export function encodeRanges(sorted) {
  const out = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    out.push(i === j ? sorted[i].toString(16) : `${sorted[i].toString(16)}-${sorted[j].toString(16)}`);
    i = j + 1;
  }
  return out.join(' ');
}

/** encodeRanges 的逆运算 */
export function decodeRanges(text) {
  const set = new Set();
  for (const part of text.split(/\s+/).filter(Boolean)) {
    const [a, b = a] = part.split('-');
    for (let cp = parseInt(a, 16); cp <= parseInt(b, 16); cp++) set.add(cp);
  }
  return set;
}
