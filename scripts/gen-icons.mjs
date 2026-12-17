// 从 public/icon.svg（大图标源文件）和 public/favicon.svg（小尺寸简化稿）导出各尺寸 PNG。
// 用法：node scripts/gen-icons.mjs              （npm run icons）
//       node scripts/gen-icons.mjs --preview <目录>   另外把各尺寸和一张对比图写到指定目录，供人工检查
//       node scripts/gen-icons.mjs --native <目录>    另外导出给原生工程用的两张 1024 大图（不进 public）
// 用 resvg 栅格化（项目已有的开发依赖），输出是确定性的。
//
// 产物（都在 public/，由 vite.config.ts 的 manifest 和 index.html / about.html 引用）：
//   icon-192.png / icon-512.png   圆角纸片，四角透明（manifest 的普通图标）
//   icon-maskable-512.png         满版方格纸，主体缩到中心 80% 的安全区内（manifest 的 maskable 图标）
//   apple-touch-icon.png          180×180，满版、不透明（iOS 自己裁圆角，不能有透明通道）
//   favicon-32.png                favicon.svg 的位图兜底（不认 SVG 图标的浏览器用）
//
//       node scripts/gen-icons.mjs --apply-native     （npm run icons:native）把图标和启动图直接写进 ios/ 和 android/
// 桌面端（src-tauri/icons/）不由这个脚本写入：用 --native 导出的 icon-1024.png 跑 `npx tauri icon`，见 docs/07-技术与多平台.md 的「图标」。
// （不要把 icon.svg 直接喂给 `tauri icon`：它的 SVG 渲染器处理不好手抖滤镜，出来的图是扭曲的。）
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

import { Resvg } from '@resvg/resvg-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (name) => resolve(root, 'public', name);

const icon = readFileSync(pub('icon.svg'), 'utf8');
const favicon = readFileSync(pub('favicon.svg'), 'utf8');

/** 取出源文件里 <!-- name:start --> … <!-- name:end --> 之间的内容 */
function section(name) {
  const m = new RegExp(`<!-- ${name}:start -->([\\s\\S]*?)<!-- ${name}:end -->`).exec(icon);
  if (!m) throw new Error(`public/icon.svg 里找不到 ${name}:start / ${name}:end 标记`);
  return m;
}

/** 满版图标：方格纸铺满整张画布、不画纸片边框，主体绕中心缩到 artScale */
function fullBleed(artScale) {
  const tile = section('tile');
  const art = section('art');
  const lines = [];
  for (let v = 64; v < 512; v += 64) lines.push(`M${v} 0V512M0 ${v}H512`);
  const paper = `<rect width="512" height="512" fill="#fdfcf7"/><path d="${lines.join('')}" fill="none" stroke="#d3dff0" stroke-width="3"/>`;
  const k = artScale;
  const scaled = `<g transform="translate(${256 * (1 - k)} ${256 * (1 - k)}) scale(${k})">${art[1]}</g>`;
  return icon.replace(tile[0], paper).replace(art[0], scaled);
}

function render(svg, size) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } }).render().asPng();
}

/** 同 render，但输出不带透明通道的 RGB PNG（iOS 的图标不能有透明通道；resvg 自己只会出 RGBA）。只用于满版图 */
function renderOpaque(svg, size) {
  const img = new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } }).render();
  const { width, height, pixels } = img;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0, o = 0, i = 0; y < height; y++) {
    raw[o++] = 0; // 每行开头的滤波类型：不滤波
    for (let x = 0; x < width; x++, i += 4) {
      raw[o++] = pixels[i];
      raw[o++] = pixels[i + 1];
      raw[o++] = pixels[i + 2];
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8); // 8 位、RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const MASKABLE_SCALE = 0.8; // maskable 的安全区是中心直径 80% 的圆
const APPLE_SCALE = 0.9;

const outputs = [
  ['icon-192.png', render(icon, 192)],
  ['icon-512.png', render(icon, 512)],
  ['icon-maskable-512.png', renderOpaque(fullBleed(MASKABLE_SCALE), 512)],
  ['apple-touch-icon.png', renderOpaque(fullBleed(APPLE_SCALE), 180)],
  ['favicon-32.png', render(favicon, 32)],
];

for (const [name, png] of outputs) {
  writeFileSync(pub(name), png);
  console.log(`public/${name}  ${png.readUInt32BE(16)}×${png.readUInt32BE(20)}  ${(png.length / 1024).toFixed(1)} KB`);
}

/** 命令行里 --name 后面跟的目录（没有这个参数时返回 null） */
function dirArg(name) {
  const i = process.argv.indexOf(name);
  if (i === -1) return null;
  if (!process.argv[i + 1]) throw new Error(`${name} 后面要跟输出目录`);
  const dir = resolve(process.cwd(), process.argv[i + 1]);
  mkdirSync(dir, { recursive: true });
  return dir;
}

// ---------- 原生工程用的大图（不进 public） ----------
const nativeDir = dirArg('--native');
if (nativeDir) {
  // 圆角透明版：给 `npx tauri icon` 当输入；满版不透明版：iOS 的 AppIcon 和 Android 的各密度图标
  writeFileSync(resolve(nativeDir, 'icon-1024.png'), render(icon, 1024));
  writeFileSync(resolve(nativeDir, 'icon-full-1024.png'), renderOpaque(fullBleed(APPLE_SCALE), 1024));
  // Android 自适应图标的前景：只有主体、背景透明，主体缩到中心（系统会裁掉外圈约三分之一）
  const fg = icon
    .replace(section('tile')[0], '')
    .replace(section('art')[0], `<g transform="translate(${256 * 0.4} ${256 * 0.4}) scale(0.6)">${section('art')[1]}</g>`);
  writeFileSync(resolve(nativeDir, 'icon-foreground-1024.png'), render(fg, 1024));
  console.log(
    `原生工程用的大图写到 ${nativeDir}：icon-1024.png（圆角透明）、icon-full-1024.png（满版不透明）、icon-foreground-1024.png（只有主体）`,
  );
}

// ---------- 预览（不进 public） ----------
const dir = dirArg('--preview');
if (dir) {
  const uri = (png) => `data:image/png;base64,${png.toString('base64')}`;
  const shots = [
    ['icon-512', render(icon, 512), 256],
    ['icon-192', render(icon, 192), 192],
    ['maskable-512', render(fullBleed(MASKABLE_SCALE), 512), 256],
    ['apple-180', render(fullBleed(APPLE_SCALE), 180), 180],
    ['icon-48', render(icon, 48), 48],
    ['favicon-48', render(favicon, 48), 48],
    ['favicon-32', render(favicon, 32), 32],
    ['favicon-16', render(favicon, 16), 16],
  ];
  for (const [name, png] of shots) writeFileSync(resolve(dir, `${name}.png`), png);

  // 对比图：上排浅色底、下排深色底；maskable 那张叠一个安全区圆（直径 80%）和圆形裁切的样子
  const row = (y, bg) => {
    let x = 24;
    const parts = [`<rect x="0" y="${y}" width="1180" height="304" fill="${bg}"/>`];
    for (const [name, png, show] of shots) {
      parts.push(`<image href="${uri(png)}" x="${x}" y="${y + 24}" width="${show}" height="${show}"/>`);
      if (name === 'maskable-512') {
        const c = show / 2;
        parts.push(
          `<circle cx="${x + c}" cy="${y + 24 + c}" r="${c * 0.8}" fill="none" stroke="#ff5a5f" stroke-width="2" stroke-dasharray="6 5"/>`,
          `<circle cx="${x + c}" cy="${y + 24 + c}" r="${c}" fill="none" stroke="#4d8dff" stroke-width="2"/>`,
        );
      }
      x += show + 24;
    }
    return parts.join('');
  };
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 608" width="1180" height="608">${row(0, '#e9edf3')}${row(304, '#2b211a')}</svg>`;
  writeFileSync(resolve(dir, 'icons-sheet.png'), render(sheet, 1180));
  console.log(`预览写到 ${dir}（icons-sheet.png：红虚线 = maskable 安全区，蓝圈 = 圆形裁切）`);
}

// ---------- 直接写进原生工程（iOS / Android 的图标和启动图） ----------
// 桌面端（src-tauri/icons/）另跑：node scripts/gen-icons.mjs --native <临时目录> && npx tauri icon <临时目录>/icon-1024.png
if (process.argv.includes('--apply-native')) {
  const at = (...p) => resolve(root, ...p);
  const put = (file, png) => {
    writeFileSync(file, png);
    console.log(`${file.slice(root.length + 1)}  ${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`);
  };
  const full = fullBleed(APPLE_SCALE);

  // iOS 图标：1024，不带透明通道
  put(at('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'), renderOpaque(full, 1024));

  // Android 图标：方形、圆形（旧系统用）和自适应图标的前景（底色在 values/ic_launcher_background.xml）
  const round = fullBleed(MASKABLE_SCALE)
    .replace(
      /<svg([^>]*)>/,
      '<svg$1><defs><clipPath id="dd-round"><circle cx="256" cy="256" r="256"/></clipPath></defs><g clip-path="url(#dd-round)">',
    )
    .replace(/<\/svg>\s*$/, '</g></svg>');
  const fg = icon
    .replace(section('tile')[0], '')
    .replace(section('art')[0], `<g transform="translate(${256 * 0.4} ${256 * 0.4}) scale(0.6)">${section('art')[1]}</g>`);
  for (const [dpi, k] of [
    ['mdpi', 1],
    ['hdpi', 1.5],
    ['xhdpi', 2],
    ['xxhdpi', 3],
    ['xxxhdpi', 4],
  ]) {
    const dirOf = (name) => at('android/app/src/main/res', `mipmap-${dpi}`, name);
    put(dirOf('ic_launcher.png'), render(full, 48 * k));
    put(dirOf('ic_launcher_round.png'), render(round, 48 * k));
    put(dirOf('ic_launcher_foreground.png'), render(fg, 108 * k));
  }

  // 启动图：正中放圆角纸片图标（图标按短边取比例，横竖屏都一样大）。浅色、深色各一套，和游戏的两套主题一致：
  //   浅色 = 方格纸铺满（src/styles/tokens.css 的 --bg、doodle.css 的 --grid-line）；
  //   深色 = 「台灯下的纸」：暗木桌面铺底（doodle.css 深色块的 --desk-1），几条竖的木板缝（--desk-2），不画方格；
  //          纸片图标按「白纸 → 灯下的纸」的比例压暗偏暖（正片叠底 #ebe4d4，白纸 #fdfcf7 正好变成游戏里的纸色 #e9e1cd）。
  const SPLASH_THEMES = {
    light: { paper: '#fdfcf7', line: '#d3dff0', desk: false, lamp: null },
    dark: { paper: '#2b211a', line: '#1d1611', desk: true, lamp: '#ebe4d4' },
  };
  const tileUri = `data:image/png;base64,${render(icon, 1024).toString('base64')}`;
  const splash = (w, h, theme) => {
    const { paper, line, desk, lamp } = SPLASH_THEMES[theme];
    const m = Math.min(w, h);
    // 方格纸：每格 = 短边的 1/12，格线过正中；木桌：木板宽 = 短边的一半，只有竖缝，图标落在一块木板正中
    const cell = desk ? m / 2 : m / 12;
    const lines = [];
    for (let x = (w / 2 + (desk ? cell / 2 : 0)) % cell; x < w; x += cell) lines.push(`M${x.toFixed(1)} 0V${h}`);
    if (!desk) for (let y = (h / 2) % cell; y < h; y += cell) lines.push(`M0 ${y.toFixed(1)}H${w}`);
    const s = m * 0.34;
    const x0 = (w - s) / 2;
    const y0 = (h - s) / 2;
    // 纸片在 512 的画布里是 x=16…496、圆角 104（见 public/icon.svg 的 tile）；压暗只盖住纸片本身
    const u = s / 512;
    const warm = lamp
      ? `<rect x="${(x0 + 16 * u).toFixed(2)}" y="${(y0 + 16 * u).toFixed(2)}" width="${(480 * u).toFixed(2)}" height="${(480 * u).toFixed(2)}" rx="${(104 * u).toFixed(2)}" fill="${lamp}" style="mix-blend-mode:multiply"/>`
      : '';
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
      `<rect width="${w}" height="${h}" fill="${paper}"/>` +
      `<path d="${lines.join('')}" fill="none" stroke="${line}" stroke-width="${Math.max(1, m / (desk ? 180 : 360)).toFixed(2)}"/>` +
      `<image href="${tileUri}" x="${x0}" y="${y0}" width="${s}" height="${s}"/>${warm}</svg>`;
    return renderOpaque(svg, w);
  };

  // iOS：Splash.imageset 里浅色 3 张 + 深色 3 张（Contents.json 里用 appearances: luminosity = dark 登记，这个文件也由这里写）
  const iosDir = (n) => at('ios/App/App/Assets.xcassets/Splash.imageset', n);
  const iosLight = splash(2732, 2732, 'light');
  const iosDark = splash(2732, 2732, 'dark');
  const iosSlots = [
    ['1x', '-2'],
    ['2x', '-1'],
    ['3x', ''],
  ];
  const images = [];
  for (const [scale, suffix] of iosSlots) {
    const name = `splash-2732x2732${suffix}.png`;
    put(iosDir(name), iosLight);
    images.push({ idiom: 'universal', filename: name, scale });
  }
  for (const [scale, suffix] of iosSlots) {
    const name = `splash-dark-2732x2732${suffix}.png`;
    put(iosDir(name), iosDark);
    images.push({ appearances: [{ appearance: 'luminosity', value: 'dark' }], idiom: 'universal', filename: name, scale });
  }
  // 写成 Xcode 自己保存这个文件时的格式（两个空格缩进、冒号两边有空格），在 Xcode 里动过资源目录后不会多出无关的差异
  const contents = JSON.stringify({ images, info: { version: 1, author: 'xcode' } }, null, 2).replace(/^(\s*"[^"]+"):/gm, '$1 :');
  writeFileSync(iosDir('Contents.json'), `${contents}\n`);
  console.log('ios/App/App/Assets.xcassets/Splash.imageset/Contents.json');

  // Android：drawable*/splash.png 是浅色；深色放在带 night 限定符的同名目录里。
  // 限定符有固定顺序（屏幕方向 → night → 密度），所以深色目录是 drawable-night、drawable-port-night-<密度>、drawable-land-night-<密度>。
  const res = (dir) => at('android/app/src/main/res', dir, 'splash.png');
  const night = (dir) => {
    mkdirSync(at('android/app/src/main/res', dir), { recursive: true });
    return res(dir);
  };
  put(res('drawable'), splash(480, 320, 'light'));
  put(night('drawable-night'), splash(480, 320, 'dark'));
  for (const [dpi, a, b] of [
    ['mdpi', 320, 480],
    ['hdpi', 480, 800],
    ['xhdpi', 720, 1280],
    ['xxhdpi', 960, 1600],
    ['xxxhdpi', 1280, 1920],
  ]) {
    put(res(`drawable-port-${dpi}`), splash(a, b, 'light'));
    put(res(`drawable-land-${dpi}`), splash(b, a, 'light'));
    put(night(`drawable-port-night-${dpi}`), splash(a, b, 'dark'));
    put(night(`drawable-land-night-${dpi}`), splash(b, a, 'dark'));
  }
}
