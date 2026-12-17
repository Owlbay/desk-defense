#!/usr/bin/env node
/**
 * 生成涂鸦风的"手抖边框"贴图（九宫格 border-image 用），写到 src/styles/doodle-frames.css；
 * 另出一份只含介绍页用到的几张的子集 src/about/frames.css。
 *
 *   npm run frames
 *
 * 为什么不用实时 SVG 滤镜：元素一多，低端手机会卡。这里把手抖线和排线阴影预先画进一张小 SVG，
 * 用 border-image 贴到任意大小的盒子上：四角各自不同，四条边按固定周期平铺（round）。
 *
 * 一张贴图 = 边长 3×T 的正方形，切片 T。盒子的 border-box 在贴图里从 (O1,O1) 到 (3T-O2, 3T-O2)：
 *   O1 = 左 / 上外扩，O2 = 右 / 下外扩（给排线阴影留位置）。
 * 抖动函数和排线都以 T 为周期，所以中间那一格可以无缝平铺。
 *
 * 输出是确定性的：同样的参数永远生成同样的文件。
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'src/styles/doodle-frames.css');

const f = (n) => (Math.round(n * 100) / 100).toString();
const TAU = Math.PI * 2;

/**
 * @param {object} o
 * @param {number} o.T      切片 / 平铺周期
 * @param {number} o.r      圆角
 * @param {number} o.sw     线宽
 * @param {number} o.shadow 排线阴影偏移（0 = 没有）
 * @param {string} o.ink    线色
 * @param {string} [o.hatch] 排线色（默认同线色）
 * @param {number} [o.hatchOpacity]
 * @param {boolean} [o.dashed]
 * @param {number} [o.seed]
 */
function frame(o) {
  const { T, r, sw, shadow, ink, dashed = false, seed = 0 } = o;
  const S = T * 3;
  const O1 = 2;
  const O2 = shadow > 0 ? shadow + 3 : 2; // 右 / 下外扩：阴影 + 余量
  const x0 = O1 + sw / 2;
  const y0 = O1 + sw / 2;
  const x1 = S - O2 - sw / 2;
  const y1 = S - O2 - sw / 2;
  const amp = sw * 0.15;
  // 以 T 为周期的抖动；k 区分四条边和第二遍线稿
  const w = (t, k) => amp * (Math.sin((TAU * t) / T + seed + k * 1.7) + 0.3 * Math.sin((TAU * 2 * t) / T + seed * 2 + k * 2.9));

  const step = 3;
  const range = (a, b) => {
    const out = [];
    const n = Math.max(1, Math.round(Math.abs(b - a) / step));
    for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
    return out;
  };

  /** 一圈闭合路径；k 偏移用来画第二遍；j = 四角的不规则量 */
  const loop = (k, j) => {
    const top = range(x0 + r, x1 - r).map((x) => [x, y0 + w(x, k)]);
    const right = range(y0 + r, y1 - r).map((y) => [x1 + w(y, k + 1), y]);
    const bottom = range(x1 - r, x0 + r).map((x) => [x, y1 + w(x, k + 2)]);
    const left = range(y1 - r, y0 + r).map((y) => [x0 + w(y, k + 3), y]);
    const L = (pts) => pts.map(([x, y]) => `L${f(x)} ${f(y)}`).join('');
    const Q = (cx, cy, [x, y]) => `Q${f(cx)} ${f(cy)} ${f(x)} ${f(y)}`;
    return (
      `M${f(top[0][0])} ${f(top[0][1])}` +
      L(top.slice(1)) +
      Q(x1 + j, y0 - j * 0.6, right[0]) +
      L(right.slice(1)) +
      Q(x1 - j * 0.5, y1 + j, bottom[0]) +
      L(bottom.slice(1)) +
      Q(x0 - j, y1 + j * 0.4, left[0]) +
      L(left.slice(1)) +
      Q(x0 + j * 0.7, y0 - j, top[0]) +
      'Z'
    );
  };

  let body = '';
  if (shadow > 0) {
    const d = shadow;
    const rr = (ax, ay, bx, by, rad) =>
      `M${f(ax + rad)} ${f(ay)}H${f(bx - rad)}Q${f(bx)} ${f(ay)} ${f(bx)} ${f(ay + rad)}V${f(by - rad)}Q${f(bx)} ${f(by)} ${f(bx - rad)} ${f(by)}H${f(ax + rad)}Q${f(ax)} ${f(by)} ${f(ax)} ${f(by - rad)}V${f(ay + rad)}Q${f(ax)} ${f(ay)} ${f(ax + rad)} ${f(ay)}Z`;
    const clip = rr(x0 + d, y0 + d, x1 + d, y1 + d, r) + rr(x0, y0, x1, y1, r);
    const p = T / Math.round(T / 5); // 排线间距，整除 T
    let lines = '';
    for (let c = p; c < S * 2; c += p) lines += `M${f(c)} 0L0 ${f(c)}`;
    body +=
      `<clipPath id="c"><path clip-rule="evenodd" d="${clip}"/></clipPath>` +
      `<path clip-path="url(#c)" d="${lines}" stroke="${o.hatch ?? ink}" stroke-opacity="${o.hatchOpacity ?? 0.62}" stroke-width="${f(Math.max(1.1, sw * 0.45))}" fill="none"/>`;
  }
  if (dashed) {
    // 直边上的虚线按固定位置显式画，保证平铺接缝对得上；四角单独画
    const P = T / 2;
    const on = P * 0.6;
    let d = '';
    for (let a = 0; a < S; a += P) {
      const b = a + on;
      const cx = (lo, hi) => Math.max(lo, Math.min(hi, a)) < Math.max(lo, Math.min(hi, b));
      if (cx(x0 + r, x1 - r)) {
        const xa = Math.max(x0 + r, a);
        const xb = Math.min(x1 - r, b);
        d += `M${f(xa)} ${f(y0 + w(xa, 0))}L${f(xb)} ${f(y0 + w(xb, 0))}M${f(xa)} ${f(y1 + w(xa, 2))}L${f(xb)} ${f(y1 + w(xb, 2))}`;
        d += `M${f(x0 + w(xa, 3))} ${f(xa)}L${f(x0 + w(xb, 3))} ${f(xb)}M${f(x1 + w(xa, 1))} ${f(xa)}L${f(x1 + w(xb, 1))} ${f(xb)}`;
      }
    }
    d +=
      `M${f(x0)} ${f(y0 + r - 1)}Q${f(x0)} ${f(y0)} ${f(x0 + r - 1)} ${f(y0)}` +
      `M${f(x1 - r + 1)} ${f(y0)}Q${f(x1)} ${f(y0)} ${f(x1)} ${f(y0 + r - 1)}` +
      `M${f(x1)} ${f(y1 - r + 1)}Q${f(x1)} ${f(y1)} ${f(x1 - r + 1)} ${f(y1)}` +
      `M${f(x0 + r - 1)} ${f(y1)}Q${f(x0)} ${f(y1)} ${f(x0)} ${f(y1 - r + 1)}`;
    body += `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(sw)}" stroke-linecap="round"/>`;
  } else {
    body +=
      `<path d="${loop(0, r * 0.12)}" fill="none" stroke="${ink}" stroke-width="${f(sw)}" stroke-linejoin="round"/>` +
      // 第二遍细线稿：略微错开，像描了两次
      `<path d="${loop(5, -r * 0.1)}" fill="none" stroke="${ink}" stroke-opacity=".38" stroke-width="${f(sw * 0.33)}" stroke-linejoin="round" transform="translate(${f(sw * 0.3)} ${f(-sw * 0.25)})"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${body}</svg>`;
  return { svg, O1, O2 };
}

const uri = (svg) => `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E')}")`;

const SIZES = {
  // 名字后缀 → 几何
  '': { T: 24, r: 10, sw: 3, shadow: 5 },
  '-s': { T: 16, r: 6, sw: 2.5, shadow: 3 },
};
const THEMES = {
  light: { ink: '#26262f', blue: '#3b7df0', green: '#1fae76', red: '#ef4a50', hatchOpacity: 0.62 },
  // 深色主题 = 台灯下的纸：仍是墨线，只是偏暖；蓝 / 绿 / 红压深到在纸面和各自的淡色底上都不低于 3:1
  dark: { ink: '#2a2622', blue: '#3570cf', green: '#198657', red: '#cd3e41', hatchOpacity: 0.62 },
};

function vars(theme) {
  const t = THEMES[theme];
  const out = [];
  for (const [suffix, g] of Object.entries(SIZES)) {
    const mk = (extra) => uri(frame({ ...g, ink: t.ink, hatchOpacity: t.hatchOpacity, seed: suffix ? 2.1 : 0.6, ...extra }).svg);
    out.push([`--dd-frame${suffix}`, mk({ shadow: 0 })]);
    out.push([`--dd-frame${suffix}-shadow`, mk({})]);
    out.push([`--dd-frame${suffix}-sel`, mk({ shadow: 0, ink: t.blue, dashed: true })]);
    out.push([`--dd-frame${suffix}-good`, mk({ shadow: 0, ink: t.green, dashed: true })]);
    out.push([`--dd-frame${suffix}-bad`, mk({ shadow: 0, ink: t.red, dashed: true })]);
  }
  return out;
}

const block = (sel, list, ind = '  ') => `${sel} {\n${list.map(([k, v]) => `${ind}${k}: ${v};`).join('\n')}\n${ind.slice(2)}}`;
const geo = Object.entries(SIZES).flatMap(([suffix, g]) => {
  const { O1, O2 } = frame({ ...g, ink: '#000' });
  const { O2: O2n } = frame({ ...g, shadow: 0, ink: '#000' });
  return [
    [`--dd-slice${suffix}`, `${g.T}`],
    // border-image 简写里 slice 之后的部分：/ 宽度 / 外扩 平铺方式
    [`--dd-bi${suffix}`, `${g.T} / ${g.T}px / ${O1}px ${O2n}px ${O2n}px ${O1}px round`],
    [`--dd-bi${suffix}-shadow`, `${g.T} / ${g.T}px / ${O1}px ${O2}px ${O2}px ${O1}px round`],
  ];
});

const dark = vars('dark');
const css = `/*
 * 涂鸦风手抖边框贴图。由 scripts/gen-doodle-frames.mjs 生成（npm run frames），请勿手改。
 * 用法见 src/styles/doodle.css。
 */
${block(':root', [...geo, ...vars('light')])}

${block(":root[data-theme='dark']", dark)}

@media (prefers-color-scheme: dark) {
${block("  :root:not([data-theme='light'])", dark, '    ')}
}
`;
writeFileSync(OUT, css);
console.log(`✔ ${OUT}（${(css.length / 1024).toFixed(1)} KB）`);

// 介绍页（about.html）不加载游戏样式，只要其中几张贴图：另出一份子集，免得整份 35 KB 都带过去
const ABOUT_OUT = resolve(root, 'src/about/frames.css');
const ABOUT_VARS = new Set(['--dd-bi-shadow', '--dd-bi-s', '--dd-frame-shadow', '--dd-frame-s']);
const pick = (list) => list.filter(([k]) => ABOUT_VARS.has(k));
const aboutCss = `/*
 * 介绍页用到的手抖边框贴图（doodle-frames.css 的子集）。由 scripts/gen-doodle-frames.mjs 生成（npm run frames），请勿手改。
 */
${block(':root', pick([...geo, ...vars('light')]))}

${block(":root[data-theme='dark']", pick(dark))}

@media (prefers-color-scheme: dark) {
${block("  :root:not([data-theme='light'])", pick(dark), '    ')}
}
`;
writeFileSync(ABOUT_OUT, aboutCss);
console.log(`✔ ${ABOUT_OUT}（${(aboutCss.length / 1024).toFixed(1)} KB）`);
