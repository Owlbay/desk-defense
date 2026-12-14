// 生成社交分享图 public/og.png（1200×630），涂鸦风：木桌上的一张方格纸，手写体标题，右边一块示意棋盘。
// 用游戏自己的美术（art/**/*.svg，涂鸦版成品）拼一张 SVG（scripts/og/og.svg，作为可提交的源文件），再用 resvg 渲染成 PNG。
// 用法：node scripts/gen-og.mjs
//
// 字体：标题用小赖字体的完整 TTF（开发依赖 @proj-airi/font-xiaolai，和界面手写体 DD Hand 是同一款）。
// 不用 public/fonts/dd-hand.woff2：那是按界面文案裁的子集，而且 resvg 不读 woff2。完整字体里什么字都有，改标题不用管子集。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const FONT_FILE = require.resolve('@proj-airi/font-xiaolai/files/XiaolaiSC-Regular.ttf');
const HAND = 'Xiaolai SC';

// 颜色取 specs/doodle-ui/spec.md §3 的浅色表
const INK = '#26262f';
const PAPER = '#fdfcf7';
const GRID = '#d3dff0';
const GRID_STRONG = '#b4c8e2';
const YELLOW = '#ffc933';
const RED = '#ff5a5f';
const BLUE = '#2f6fe6'; // 棋盘上的选中 / 射程标记（浅色主题压深一档）

const art = (path) => `data:image/svg+xml;base64,${readFileSync(resolve(root, 'art', `${path}.svg`)).toString('base64')}`;
const img = (path, x, y, size) => `<image href="${art(path)}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;

// ---------- 纸 ----------
const SHEET = { x: 30, y: 26, w: 1140, h: 578, r: 20 };
const sheetGrid = [];
for (let x = SHEET.x + 30; x < SHEET.x + SHEET.w; x += 30) sheetGrid.push(`M${x} ${SHEET.y}V${SHEET.y + SHEET.h}`);
for (let y = SHEET.y + 30; y < SHEET.y + SHEET.h; y += 30) sheetGrid.push(`M${SHEET.x} ${y}H${SHEET.x + SHEET.w}`);
const wood = [];
for (let x = 60; x < 1200; x += 150) wood.push(`M${x} 0V630`);
const holes = [120, 250, 380, 510].map((y) => `<circle cx="66" cy="${y}" r="11" fill="#a97c4f" stroke="${INK}" stroke-width="3"/>`);

// ---------- 右侧的示意棋盘：7 × 6 格，每格 66px ----------
const B = { x: 686, y: 112, cell: 66, cols: 7, rows: 6 };
const BW = B.cell * B.cols;
const BH = B.cell * B.rows;
const cx = (c) => B.x + c * B.cell;
const cy = (r) => B.y + r * B.cell;
const mid = (c, r) => [cx(c) + B.cell / 2, cy(r) + B.cell / 2];
const at = (path, c, r, scale = 0.9) => {
  const size = B.cell * scale;
  return img(path, cx(c) + (B.cell - size) / 2, cy(r) + (B.cell - size) / 2, size);
};

const boardGrid = [];
for (let c = 1; c < B.cols; c++) boardGrid.push(`M${cx(c)} ${B.y}V${cy(B.rows)}`);
for (let r = 1; r < B.rows; r++) boardGrid.push(`M${B.x} ${cy(r)}H${cx(B.cols)}`);

// 敌人走的路：上边中间进，蛇形绕过两排塔，下边中间出
const route = [
  [cx(3) + B.cell / 2, B.y - 6],
  mid(3, 0),
  mid(6, 0),
  mid(6, 2),
  mid(0, 2),
  mid(0, 4),
  mid(3, 4),
  [cx(3) + B.cell / 2, cy(B.rows) + 6],
];
const routeD = route.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
// 每段中点画一个方向箭头
const chevrons = [];
for (let i = 1; i < route.length; i++) {
  const [x0, y0] = route[i - 1];
  const [x1, y1] = route[i];
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < B.cell) continue;
  const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  chevrons.push(`<path transform="translate(${(x0 + x1) / 2} ${(y0 + y1) / 2}) rotate(${ang})" d="M-5 -8L5 0L-5 8"/>`);
}

const towers = [
  ['towers/wall_l1', 0, 1],
  ['towers/stapler_t2', 1, 1],
  ['towers/wall_l2', 2, 1],
  ['towers/glue_t1', 3, 1],
  ['towers/wall_l1', 4, 1],
  ['towers/pencil_t1', 5, 1],
  ['towers/lamp_t1', 1, 3],
  ['towers/wall_l3', 2, 3],
  ['towers/compass_t2', 3, 3],
  ['towers/wall_l1', 4, 3],
  ['towers/wall_l2', 5, 3],
  ['towers/swatter_t1', 6, 3],
];
const foes = [
  ['enemies/crumb', 4, 0, 0.76],
  ['enemies/inkdot', 5, 0, 0.76],
  ['enemies/paperclip', 4, 2, 0.76],
  ['enemies/paperball', 2, 2, 0.76],
  ['enemies/plane', 3, 2, 0.8],
  ['enemies/boss_coffee', 1, 4, 0.98],
];
const [selX, selY] = mid(5, 1); // 选中的铅笔塔：蓝色虚线框 + 射程圈
const forms = ['pencil_t1', 'pencil_t2', 'pencil_t3', 'pencil_t4a', 'pencil_t5a'];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <filter id="wobble" filterUnits="userSpaceOnUse" x="0" y="0" width="1200" height="630" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="1" seed="11" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <path d="M0 3.5H7" stroke="${INK}" stroke-opacity=".6" stroke-width="1.8"/>
    </pattern>
    <pattern id="hatch-path" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <path d="M0 4.5H9" stroke="#c9b98f" stroke-width="1.6"/>
    </pattern>
    <clipPath id="sheet"><rect x="${SHEET.x}" y="${SHEET.y}" width="${SHEET.w}" height="${SHEET.h}" rx="${SHEET.r}"/></clipPath>
    <clipPath id="board"><rect x="${B.x}" y="${B.y}" width="${BW}" height="${BH}" rx="8"/></clipPath>
  </defs>

  <!-- 木桌 -->
  <rect width="1200" height="630" fill="#c59a69"/>
  <path d="${wood.join('')}" stroke="#a97c4f" stroke-width="3"/>

  <!-- 方格纸：排线阴影、纸面、格线、页边红线、活页孔、手抖墨线框 -->
  <rect x="${SHEET.x + 10}" y="${SHEET.y + 10}" width="${SHEET.w}" height="${SHEET.h}" rx="${SHEET.r}" fill="url(#hatch)"/>
  <rect x="${SHEET.x}" y="${SHEET.y}" width="${SHEET.w}" height="${SHEET.h}" rx="${SHEET.r}" fill="${PAPER}"/>
  <g clip-path="url(#sheet)">
    <path d="${sheetGrid.join('')}" fill="none" stroke="${GRID}" stroke-width="1.5"/>
    <path d="M104 0V630" stroke="#ff8c96" stroke-width="2.5"/>
  </g>
  ${holes.join('')}
  <rect x="${SHEET.x}" y="${SHEET.y}" width="${SHEET.w}" height="${SHEET.h}" rx="${SHEET.r}" fill="none" stroke="${INK}" stroke-width="6" filter="url(#wobble)"/>

  <!-- 棋盘 -->
  <rect x="${B.x + 9}" y="${B.y + 9}" width="${BW}" height="${BH}" rx="8" fill="url(#hatch)"/>
  <rect x="${B.x}" y="${B.y}" width="${BW}" height="${BH}" rx="8" fill="${PAPER}"/>
  <g clip-path="url(#board)">
    <path d="${boardGrid.join('')}" fill="none" stroke="${GRID_STRONG}" stroke-width="2"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="butt" filter="url(#wobble)">
      <path d="${routeD}" stroke="${INK}" stroke-width="45"/>
      <path d="${routeD}" stroke="#fbf1d6" stroke-width="38"/>
      <path d="${routeD}" stroke="url(#hatch-path)" stroke-width="38"/>
    </g>
    <g fill="none" stroke="${INK}" stroke-opacity=".5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${chevrons.join('')}</g>
  </g>
  <rect x="${B.x}" y="${B.y}" width="${BW}" height="${BH}" rx="8" fill="none" stroke="${INK}" stroke-width="6" filter="url(#wobble)"/>
  <circle cx="${selX}" cy="${selY}" r="${B.cell * 1.45}" fill="${BLUE}" fill-opacity=".07" stroke="${BLUE}" stroke-width="3" stroke-dasharray="11 8" stroke-linecap="round" filter="url(#wobble)"/>
  ${towers.map(([p, c, r]) => at(p, c, r)).join('\n  ')}
  ${foes.map(([p, c, r, s]) => at(p, c, r, s)).join('\n  ')}
  <rect x="${cx(5) + 3}" y="${cy(1) + 3}" width="${B.cell - 6}" height="${B.cell - 6}" rx="6" fill="none" stroke="${BLUE}" stroke-width="3.5" stroke-dasharray="9 7" stroke-linecap="round"/>
  <!-- 红笔批注：命中短线和伤害数字 -->
  <g transform="translate(${cx(4) + 4} ${cy(0) + 20})" stroke="${RED}" stroke-width="3.5" stroke-linecap="round"><path d="M0 0l-9 -7M-2 10l-11 2M6 -8l-2 -10"/></g>
  <text x="${cx(3) + 22}" y="${cy(0) + 30}" transform="rotate(-8 ${cx(3) + 22} ${cy(0) + 30})" font-family="${HAND}" font-size="32" fill="${RED}" stroke="#fff" stroke-width="5" paint-order="stroke" stroke-linejoin="round">-8</text>

  <!-- 标题：荧光笔在下，字在上 -->
  <path d="M136 232L606 212" fill="none" stroke="${YELLOW}" stroke-opacity=".8" stroke-width="44" filter="url(#wobble)"/>
  <text x="136" y="222" font-family="${HAND}" font-size="124" fill="${INK}" letter-spacing="2">书桌防线</text>
  <text x="142" y="286" font-family="${HAND}" font-size="36" fill="${INK}" fill-opacity=".72" letter-spacing="11">DESK DEFENSE</text>
  <text x="140" y="350" font-family="${HAND}" font-size="35" fill="${INK}">用文具搭迷宫，守住你的作业本</text>

  <!-- 铅笔塔的五种形态 -->
  <rect x="148" y="396" width="486" height="116" rx="14" fill="url(#hatch)"/>
  <rect x="140" y="388" width="486" height="116" rx="14" fill="#fff" stroke="${INK}" stroke-width="5" filter="url(#wobble)"/>
  ${forms.map((f, i) => img(`towers/${f}`, 154 + i * 93, 402, 88)).join('\n  ')}
  ${[0, 1, 2, 3].map((i) => `<path d="M${154 + i * 93 + 87} 446l8 0m-5 -5l5 5l-5 5" fill="none" stroke="${INK}" stroke-opacity=".55" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join('\n  ')}

  <!-- 便利贴 -->
  <g transform="rotate(-3 250 560)">
    <rect x="146" y="532" width="212" height="52" fill="${INK}" fill-opacity=".16" transform="translate(5 5)"/>
    <rect x="146" y="532" width="212" height="52" fill="#fff3a6"/>
    <rect x="222" y="522" width="60" height="18" fill="#9cc9ff" fill-opacity=".8"/>
    <text x="252" y="570" text-anchor="middle" font-family="${HAND}" font-size="30" fill="${INK}">jjjj.games</text>
  </g>
</svg>
`;

mkdirSync(resolve(root, 'scripts/og'), { recursive: true });
writeFileSync(resolve(root, 'scripts/og/og.svg'), svg);
const png = new Resvg(svg, {
  fitTo: { mode: 'width', value: 1200 },
  font: { loadSystemFonts: false, fontFiles: [FONT_FILE], defaultFontFamily: HAND },
})
  .render()
  .asPng();
writeFileSync(resolve(root, 'public/og.png'), png);
console.log(`og.svg ${(svg.length / 1024).toFixed(0)} KB → public/og.png ${(png.length / 1024).toFixed(0)} KB`);
