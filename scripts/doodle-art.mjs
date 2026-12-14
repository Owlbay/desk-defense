// 把 art-src/ 下的原图批量改成手绘涂鸦画法，输出到 art/ 的同名路径（规则见 specs/doodle-ui/spec.md §4）。
// 用法：node scripts/doodle-art.mjs     （npm run art:doodle）
// 输出是确定性的：同一份输入永远得到同一份输出。游戏只读 art/，art-src/ 只给这个脚本用。
//
// 输出结构（图层 id 和顺序不变，棋盘渲染按 <g id> 拆部件）：
//   <defs> 两个手抖滤镜 dd-a / dd-b（+ 仍被引用的 clipPath）</defs>
//   <g id="shadow">   斜线排线（不套滤镜）
//   <g id="glow">     <g filter="url(#dd-a)"> 虚线圈 + 放射短线 + 原有的实心小装饰
//   <g id="其他图层"> <g filter="url(#dd-a)"> 平涂 + 墨线      ← 第一遍
//                     <g filter="url(#dd-b)" opacity=".55"> 只留细线 ← 第二遍线稿
// 滤镜用 userSpaceOnUse 写死区域（viewBox 外扩 12.5%，与 src/render/assets.ts 的 PAD 一致），
// 噪声锚定在用户坐标系，所以图层被拆成独立部件后抖动形状不变，也不会被 bbox 裁掉。
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'art-src');
const OUT = join(root, 'art');
const GROUPS = ['towers', 'enemies', 'abilities', 'affixes', 'events'];

const INK = '#26262f';
const PAPER = '#fdfcf7';
/** feTurbulence 的 numOctaves。spec 写的是 2；1 和 2 肉眼几乎分不出（边缘毛刺略少），栅格化省一成多，所以用 1 */
const OCTAVES = '1';
const PENCIL_DARK = [120, 140, 176]; // #788cb0
const PENCIL_LIGHT = [236, 241, 250]; // #ecf1fa
const GEOM = ['cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'd', 'points', 'transform', 'x1', 'y1', 'x2', 'y2'];
const SHAPES = new Set(['path', 'circle', 'rect', 'ellipse', 'polygon', 'polyline', 'line']);
/** 与 src/render/assets.ts 的 PAD 保持一致 */
const PAD = 0.125;
/** 炮塔主体比底座略大的几张塔：炮塔的大块形状不垫贴纸白边（原因见 doodle() 里 bigBody 的注释）。以后有同样问题的图把文件名加进来 */
const BIG_TURRET_NO_HALO = new Set(['stapler_t5b.svg', 'compass_t5a.svg', 'eraser_t5a.svg']);

// ---------- 极简 XML 解析 / 序列化（素材里只有元素和属性，没有文本、样式表、实体） ----------

function parseXml(src) {
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  const top = { name: '#root', attrs: {}, children: [] };
  const stack = [top];
  let m;
  while ((m = re.exec(src))) {
    if (m[1]) {
      const open = stack.pop();
      if (open.name !== m[1]) throw new Error(`标签不配对：<${open.name}> … </${m[1]}>`);
    } else if (m[2]) {
      const el = { name: m[2], attrs: {}, children: [] };
      for (const a of m[3].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) el.attrs[a[1]] = a[2] ?? a[3];
      stack[stack.length - 1].children.push(el);
      if (!m[4]) stack.push(el);
    } else if (m[5] && m[5].trim()) {
      throw new Error(`不支持文本节点：${m[5].trim().slice(0, 40)}`);
    }
  }
  if (stack.length !== 1) throw new Error('有未闭合的标签');
  const svg = top.children.find((c) => c.name === 'svg');
  if (!svg) throw new Error('找不到 <svg>');
  return svg;
}

function ser(el) {
  const attrs = Object.entries(el.attrs)
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('');
  return el.children.length ? `<${el.name}${attrs}>${el.children.map(ser).join('')}</${el.name}>` : `<${el.name}${attrs}/>`;
}

const el = (name, attrs = {}, children = []) => ({ name, attrs, children });
const fmt = (n) => String(+n.toFixed(2));

// ---------- 颜色 ----------

function hex(c) {
  let s = c.trim().replace('#', '');
  if (s.length === 3) s = [...s].map((x) => x + x).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) throw new Error(`不认识的颜色：${c}`);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const sat = (c) => Math.max(...c) - Math.min(...c);

/** 规则 2：填色改成马克笔平涂 */
function flat(color) {
  const c = hex(color);
  const l = lum(c);
  // 够暗的算墨色；例外：深蓝（墨水瓶、钢笔、夜空底色）保留颜色，否则整块变成认不出形状的黑团
  if (l < 62 && !(sat(c) >= 30 && c[2] > c[0])) return INK;
  if (l > 236) return '#fff';
  if (sat(c) < 48) return toHex(mix(PENCIL_DARK, PENCIL_LIGHT, Math.min(1, (l - 50) / 150))); // 金属 / 灰 → 蓝灰铅笔色
  return toHex(mix(c, [255, 255, 255], 0.24));
}

/** 渐变的主色：沿渐变按面积加权求平均（径向渐变外圈占的面积更大） */
function gradientColor(grad) {
  const stops = grad.children
    .filter((s) => s.name === 'stop')
    .map((s) => {
      const o = s.attrs.offset ?? '0';
      return {
        at: Math.min(1, Math.max(0, o.endsWith('%') ? parseFloat(o) / 100 : parseFloat(o))),
        c: hex(s.attrs['stop-color'] ?? '#000'),
        a: parseFloat(s.attrs['stop-opacity'] ?? '1'),
      };
    })
    .sort((a, b) => a.at - b.at);
  if (!stops.length) throw new Error(`渐变 ${grad.attrs.id} 没有 stop`);
  const radial = grad.name === 'radialGradient';
  const at = (t) => {
    if (t <= stops[0].at) return stops[0];
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i].at) {
        const p = stops[i - 1];
        const q = stops[i];
        const f = q.at === p.at ? 1 : (t - p.at) / (q.at - p.at);
        return { c: mix(p.c, q.c, f), a: p.a + (q.a - p.a) * f };
      }
    }
    return stops[stops.length - 1];
  };
  const N = 200;
  const sum = [0, 0, 0];
  let wa = 0;
  let wsum = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const w = radial ? t : 1;
    const s = at(t);
    for (let k = 0; k < 3; k++) sum[k] += s.c[k] * s.a * w;
    wa += s.a * w;
    wsum += w;
  }
  return { color: toHex(wa > 0 ? sum.map((v) => v / wa) : stops[0].c), opacity: wa / wsum };
}

// ---------- 确定性随机 ----------

function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 规则 6 / 7：种子由文件名派生；同一座塔的各级形态（pencil_t1 … pencil_t5b、wall_l1 … l3）共用塔 id */
function seedOf(group, file) {
  const id = file.replace(/\.svg$/, '');
  const key = group === 'towers' ? `towers/${id.replace(/_(t\d[ab]?|l\d)$/, '')}` : `${group}/${id}`;
  return (fnv(key) % 900) + 1;
}

// ---------- 包围盒（粗略，宁大勿小；用来判断炮塔的哪些形状伸出了底座） ----------

const IDENT = [1, 0, 0, 1, 0, 0];
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
function parseTransform(str) {
  let m = IDENT;
  for (const [, fn, raw] of str.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = raw
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    let t;
    if (fn === 'translate') t = [1, 0, 0, 1, v[0], v[1] ?? 0];
    else if (fn === 'scale') t = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
    else if (fn === 'matrix') t = v;
    else if (fn === 'rotate') {
      const r = (v[0] * Math.PI) / 180;
      const [c, sn] = [Math.cos(r), Math.sin(r)];
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
      t = [c, sn, -sn, c, cx - c * cx + sn * cy, cy - sn * cx - c * cy];
    } else throw new Error(`没处理的 transform：${fn}`);
    m = mul(m, t);
  }
  return m;
}
/** 路径经过的点 + 控制点（贝塞尔曲线落在控制点凸包内；圆弧按「弦中点为圆心、2 倍半径」的圆兜住） */
function pathPoints(d) {
  const pts = [];
  const toks = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) ?? [];
  const N = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  let i = 0;
  let cmd = '';
  let [x, y, sx, sy] = [0, 0, 0, 0];
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const lc = cmd.toLowerCase();
    const n = N[lc];
    if (n === undefined) throw new Error(`没处理的路径指令 ${cmd}`);
    const rel = cmd === lc;
    if (lc === 'z') {
      [x, y] = [sx, sy];
      continue;
    }
    const a = toks.slice(i, i + n).map(Number);
    if (a.length < n || a.some(Number.isNaN)) throw new Error(`路径数据不完整：${d.slice(0, 40)}`);
    i += n;
    const [ox, oy] = rel ? [x, y] : [0, 0];
    if (lc === 'h') x = a[0] + ox;
    else if (lc === 'v') y = a[0] + oy;
    else if (lc === 'a') {
      const [nx, ny] = [a[5] + ox, a[6] + oy];
      const R = 2 * Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.hypot(nx - x, ny - y) / 2);
      const [mx, my] = [(x + nx) / 2, (y + ny) / 2];
      pts.push([mx - R, my - R], [mx + R, my + R]);
      [x, y] = [nx, ny];
    } else {
      for (let j = 0; j + 1 < n; j += 2) pts.push([a[j] + ox, a[j + 1] + oy]);
      [x, y] = [a[n - 2] + ox, a[n - 1] + oy];
    }
    pts.push([x, y]);
    if (lc === 'm') {
      [sx, sy] = [x, y];
      cmd = rel ? 'l' : 'L';
    }
  }
  return pts;
}
/** 一棵输出节点树的包围盒 [x0, y0, x1, y1]（含描边宽度），坐标系是这棵树外层的用户坐标 */
function bboxOf(nodes) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (node, m, sw) => {
    const a = node.attrs;
    if (a.transform) m = mul(m, parseTransform(a.transform));
    if ('stroke-width' in a) sw = parseFloat(a['stroke-width']);
    if (!SHAPES.has(node.name)) return node.children.forEach((ch) => walk(ch, m, sw));
    const f = (n) => parseFloat(a[n] ?? '0');
    let pts;
    if (node.name === 'circle')
      pts = [
        [f('cx') - f('r'), f('cy') - f('r')],
        [f('cx') + f('r'), f('cy') + f('r')],
      ];
    else if (node.name === 'ellipse')
      pts = [
        [f('cx') - f('rx'), f('cy') - f('ry')],
        [f('cx') + f('rx'), f('cy') + f('ry')],
      ];
    else if (node.name === 'rect')
      pts = [
        [f('x'), f('y')],
        [f('x') + f('width'), f('y') + f('height')],
      ];
    else if (node.name === 'line')
      pts = [
        [f('x1'), f('y1')],
        [f('x2'), f('y2')],
      ];
    else if (node.name === 'path') pts = pathPoints(a.d ?? '');
    else {
      const v = (a.points ?? '')
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      pts = [];
      for (let j = 0; j + 1 < v.length; j += 2) pts.push([v[j], v[j + 1]]);
    }
    if (!pts.length) return;
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const half = sw / 2;
    const [x0, y0, x1, y1] = [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half];
    for (const [px, py] of [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ]) {
      const [tx, ty] = [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]];
      box[0] = Math.min(box[0], tx);
      box[1] = Math.min(box[1], ty);
      box[2] = Math.max(box[2], tx);
      box[3] = Math.max(box[3], ty);
    }
  };
  nodes.forEach((n) => walk(n, IDENT, 1));
  if (!box.every(Number.isFinite)) throw new Error('包围盒算不出来');
  return box;
}

// ---------- 转换 ----------

const urlId = (v) => /^url\(#([^)]+)\)$/.exec(v ?? '')?.[1];

function doodle(src, group, file) {
  const svg = parseXml(src);
  const vbox = (svg.attrs.viewBox ?? '0 0 128 128')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const vb = vbox[2] || 128;
  // 线宽、抖动幅度按画布大小缩放：64 的图标减半；256 的 Boss 在棋盘上占 2 格（1 单位仍是 1/128 格），
  // 但在界面里当图标用时会被缩到和别的图一样大，取折中值
  const k = vb <= 64 ? 0.5 : vb >= 256 ? 1.5 : 1;
  const seed = seedOf(group, file);
  const rand = rng(fnv(`${group}/${file}`));

  const grads = new Map();
  const clips = [];
  for (const d of svg.children.filter((c) => c.name === 'defs')) {
    for (const ch of d.children) {
      if (ch.name === 'linearGradient' || ch.name === 'radialGradient') grads.set(ch.attrs.id, gradientColor(ch));
      else if (ch.name === 'clipPath') clips.push(ch);
      else if (ch.name !== 'filter') throw new Error(`defs 里有没处理的 <${ch.name}>`);
    }
  }
  const paint = (v) => {
    const id = urlId(v);
    if (!id) return { color: v, opacity: 1, gradient: false };
    const g = grads.get(id);
    if (!g) throw new Error(`找不到渐变 #${id}`);
    return { ...g, gradient: true };
  };
  /**
   * 规则 1：描边改墨色。例外：原图里本来就是彩色的线（高阶塔的金边、青色刻度、指示灯圈）保留颜色——
   * 这些线全改成墨色后，神话塔会糊成一团黑。判断标准和填色一样：够暗或者偏灰的才算墨线。
   */
  const isInk = (v) => {
    if (urlId(v)) return false;
    const c = hex(v);
    return lum(c) < 100 || (sat(c) < 48 && lum(c) < 150);
  };
  const strokeColor = (v) => (isInk(v) ? INK : flat(paint(v).color));
  // T4 / T5 的塔层层叠叠全是粗线：不加粗，并且把墨线压到 INK_MAX 以内；第二遍线稿也不叠（见 twoPass）
  const heavy = group === 'towers' && /_t[45][ab]?\.svg$/.test(file);
  const INK_MAX = 4.4;
  const thick = (w) => (heavy ? Math.min(w, INK_MAX) : w >= 3 * k ? Math.max(w, 4.6 * k) : w);
  /** 贴纸白边：比原线宽多出来的宽度（两侧各一半） */
  const HALO = 5.5 * k;
  const geomKey = (n) => n.name + GEOM.map((g) => n.attrs[g] ?? '').join('|');

  /** 继承下来的绘制属性（只用来判断「有没有描边」「是不是半透明」） */
  const CTX0 = { fill: 'default', stroke: 'none', sw: 1, fo: 1, so: 1, cw: 1 };
  const inherit = (a, ctx) => {
    const c = { ...ctx };
    if ('fill' in a) c.fill = a.fill;
    if ('stroke' in a) c.stroke = a.stroke;
    if ('stroke-width' in a) c.sw = parseFloat(a['stroke-width']);
    if ('fill-opacity' in a) c.fo = parseFloat(a['fill-opacity']);
    if ('stroke-opacity' in a) c.so = parseFloat(a['stroke-opacity']);
    return c;
  };
  /** 没有填充：fill="none"，或者没写 fill 的开放路径（默认黑色填充，但直线围不出面积） */
  const unfilled = (node, c) => c.fill === 'none' || (c.fill === CTX0.fill && node.name === 'path' && !/z/i.test(node.attrs.d ?? ''));
  const stroked = (c) => c.stroke !== 'none' && c.sw > 0 && c.so > 0;

  /** 规则 1–3：就地改写一个节点；返回 false 表示这个节点要删掉 */
  function convert(node, ctx, isLayer = false) {
    const a = node.attrs;
    delete a.filter; // 原图的滤镜只有高斯模糊
    if ('fill' in a && a.fill !== 'none') {
      const p = paint(a.fill);
      a.fill = p.color;
      if (p.opacity < 0.995) a['fill-opacity'] = fmt(parseFloat(a['fill-opacity'] ?? String(ctx.fo)) * p.opacity);
    }
    const c = inherit(a, ctx);
    const shape = SHAPES.has(node.name);
    if (shape) {
      // 规则 3：半透明且没有描边的填充（明暗、高光）删掉
      if (c.fill !== 'none' && c.fo < 1 && !stroked(c)) return false;
      // 半透明的白色高光线：涂鸦画法里没有高光，改成墨色会变成一道脏线，删掉
      // 半透明的彩色粗线是柔光，同样删掉
      if (unfilled(node, c) && stroked(c) && c.so < 1 && !isInk(c.stroke)) {
        if (lum(hex(paint(c.stroke).color)) > 200 || c.sw >= 5 * k) return false;
      }
      node.inked = stroked(c) && isInk(c.stroke);
      node.halo = node.inked || !unfilled(node, c); // 有填充或有墨线的才参与白边（彩色细线都画在色块里面）
      node.open = unfilled(node, c);
    } else if (node.name !== 'g') {
      throw new Error(`没处理的元素 <${node.name}>`);
    }
    node.ink = c.stroke !== 'none' && isInk(c.stroke); // 生效的描边是不是墨线（含继承）
    node.ownInk = 'stroke' in a && a.stroke !== 'none' && isInk(a.stroke);
    if ('fill' in a && a.fill !== 'none') a.fill = flat(a.fill);
    if ('stroke' in a && a.stroke !== 'none') a.stroke = strokeColor(a.stroke);
    // 只有墨线加粗；彩色线（金边、青色刻度）保持原来的粗细
    // 「粗墨线垫底 + 同一条路径的细彩线」是带墨边的彩线，垫底的那条不能压细，否则墨边就没了
    if ('stroke-width' in a && node.ink && !node.underlay) a['stroke-width'] = fmt(thick(parseFloat(a['stroke-width'])));
    if ('stroke-width' in a) c.cw = parseFloat(a['stroke-width']);
    if (shape) node.cw = stroked(c) ? c.cw : 0;
    delete a['stroke-linecap']; // 圆头圆角统一写在外层
    delete a['stroke-linejoin'];
    const kids = node.children;
    kids.forEach((ch, i) => {
      if (!SHAPES.has(ch.name)) return;
      const key = geomKey(ch);
      ch.underlay = kids.slice(i + 1).some((o) => {
        const st = o.attrs.stroke;
        return SHAPES.has(o.name) && st && st !== 'none' && !isInk(st) && geomKey(o) === key;
      });
    });
    const had = node.children.length;
    node.children = node.children.filter((ch) => convert(ch, c));
    if (node.name === 'g' && had && !node.children.length && !isLayer) return false;
    return true;
  }

  /**
   * 规则 5：第二遍线稿——只留墨线、线宽封顶、不透明度 0.55、换一个抖动种子。
   * 做法：把整层再画一遍，墨线变细，其余（填色、彩色线）全部涂白；dd-b 滤镜抖动之后把「不是墨色」的像素变透明。
   * 白色部分只起遮挡作用：被上层色块盖住的线不会透出来（直接把线稿叠在最上面的话，复杂的高阶塔会像 X 光片）。
   */
  const LINE_MAX = 2.2 * k;
  function lineart(node) {
    const a = {};
    for (const [key, v] of Object.entries(node.attrs)) {
      if (key === 'id' || key === 'fill-opacity') continue;
      if (key === 'fill') a.fill = v === 'none' ? 'none' : '#fff';
      else if (key === 'stroke') a.stroke = v === 'none' ? 'none' : node.ownInk ? INK : '#fff';
      else if (key === 'stroke-width') a[key] = node.ink ? fmt(Math.min(parseFloat(v), LINE_MAX)) : v;
      else if (key === 'stroke-opacity') {
        if (node.ink) a[key] = v;
      } else a[key] = v;
    }
    return el(node.name, a, node.children.map(lineart));
  }
  const hasInk = (node) => (SHAPES.has(node.name) ? node.inked : node.children.some(hasInk));

  /** 贴纸白边：有填充或有墨线的形状各复制一份，线宽加 HALO；被裁剪的内容本来就在色块里面，不用管 */
  function haloOf(node) {
    if ('clip-path' in node.attrs) return null;
    if (SHAPES.has(node.name)) {
      if (!node.halo) return null;
      const a = {};
      for (const g of GEOM) if (g in node.attrs) a[g] = node.attrs[g];
      a['stroke-width'] = fmt(node.cw + HALO);
      if (node.open) a.fill = 'none';
      return el(node.name, a);
    }
    const kids = node.children.map(haloOf).filter(Boolean);
    return kids.length ? el('g', node.attrs.transform ? { transform: node.attrs.transform } : {}, kids) : null;
  }
  const haloGroup = (halos) => (halos.length ? [el('g', { fill: PAPER, stroke: PAPER }, halos)] : []);

  /**
   * 两种滤镜，全图共用（区域是 viewBox 外扩 12.5%，与 src/render/assets.ts 的 PAD 一致，拆成部件后不会被裁）。
   * 试过把区域收紧到各图层的包围盒：Chrome 里栅格化耗时完全不变，反而每个部件要多带一堆滤镜定义，所以没用。
   */
  const usedKinds = new Set();
  function filtered(kind, attrs, nodes) {
    usedKinds.add(kind);
    return el('g', { filter: `url(#dd-${kind})`, ...attrs }, nodes);
  }

  /**
   * 把一组节点包成「白边 + 第一遍」和「第二遍」。layer 是原图层 <g>（已转换），图标类素材没有图层时为 null；
   * halos 是垫在最底下的白边（和第一遍共用一个滤镜组，不多一次滤镜开销）。T4 / T5 不叠第二遍。
   */
  function twoPass(nodes, layer, halos) {
    const round = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const own = (attrs) => Object.fromEntries(Object.entries(attrs).filter(([key]) => key !== 'id' && key !== 'transform'));
    const out = [filtered('a', { ...round, ...own(layer?.attrs ?? {}) }, [...haloGroup(halos), ...nodes])];
    if (!heavy && nodes.some(hasInk)) {
      const la = layer ? own(lineart({ ...layer, children: [] }).attrs) : {};
      // 图层上没写线宽时默认是 1，本来就不超过上限
      out.push(filtered('b', { opacity: '.55', fill: '#fff', ...round, ...la }, nodes.map(lineart)));
    }
    return out;
  }

  /** 规则 4：阴影 → 同位置同大小的斜线排线椭圆 */
  function hatchShadow(layer) {
    const segs = [];
    for (const e of layer.children) {
      let cx, cy, rx, ry;
      if (e.name === 'ellipse') [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map((n) => parseFloat(e.attrs[n] ?? '0'));
      else if (e.name === 'circle')
        [cx, cy, rx, ry] = [parseFloat(e.attrs.cx ?? '0'), parseFloat(e.attrs.cy ?? '0'), parseFloat(e.attrs.r), parseFloat(e.attrs.r)];
      else throw new Error(`阴影图层里有没处理的 <${e.name}>`);
      if (e.attrs.transform) throw new Error('阴影带 transform，没处理');
      // 一组 x + y = c 的平行线（屏幕上是「/」方向），和椭圆求交
      const half = Math.hypot(rx, ry);
      const step = 5.2 * k; // 垂直间距 ≈ 3.7
      const A = 1 / (rx * rx) + 1 / (ry * ry);
      for (let c0 = -half + step * 0.6; c0 < half; c0 += step) {
        // 以椭圆中心为原点：y = c0 - x
        const B = (-2 * c0) / (ry * ry);
        const C = (c0 * c0) / (ry * ry) - 1;
        const D = B * B - 4 * A * C;
        if (D <= 0) continue;
        const x1 = (-B - Math.sqrt(D)) / (2 * A);
        const x2 = (-B + Math.sqrt(D)) / (2 * A);
        if (x2 - x1 < 1.2 * k) continue;
        const j = () => (rand() - 0.5) * 1.2 * k;
        segs.push(`M${fmt(cx + x1 + j())} ${fmt(cy + c0 - x1 + j())}L${fmt(cx + x2 + j())} ${fmt(cy + c0 - x2 + j())}`);
      }
    }
    return segs.length
      ? [
          el('path', {
            d: segs.join(''),
            fill: 'none',
            stroke: INK,
            'stroke-width': fmt(1.5 * k),
            'stroke-linecap': 'round',
            'stroke-opacity': '.5',
          }),
        ]
      : [];
  }

  /** 规则 4：发光 → 平涂的虚线圈 + 放射短线；原有的实心小装饰（绕圈的宝石等）照常保留 */
  function flatGlow(layer) {
    const rings = []; // { node, cx, cy, r, soft }
    const glowColor = (v) => {
      const p = paint(v);
      return lum(hex(p.color)) > 236 ? '#b4c8e2' : p.color; // 白光在纸上看不见，改成淡蓝铅笔线
    };
    function walk(node, ctx, blurred) {
      const a = node.attrs;
      const blur = blurred || 'filter' in a;
      delete a.filter;
      const c = inherit(a, ctx);
      if (!SHAPES.has(node.name)) {
        if (node.name !== 'g') throw new Error(`没处理的元素 <${node.name}>`);
        node.children = node.children.filter((ch) => walk(ch, c, blur));
        return node.children.length > 0;
      }
      const hasFill = c.fill !== 'none';
      const soft = blur || (hasFill && (urlId(c.fill) || (c.fo < 1 && !stroked(c))));
      const circle =
        node.name === 'circle' && !a.transform ? { cx: parseFloat(a.cx ?? '0'), cy: parseFloat(a.cy ?? '0'), r: parseFloat(a.r) } : null;
      if (soft) {
        const color = glowColor(hasFill ? c.fill : c.stroke);
        const keep = {};
        for (const g of GEOM) if (g in a) keep[g] = a[g];
        if (circle && hasFill) keep.r = fmt((circle.r *= 0.94)); // 柔光的边缘本来就是淡出的，圈画在里面一点
        node.attrs = {
          ...keep,
          fill: 'none',
          stroke: color,
          'stroke-width': fmt(2.4 * k),
          'stroke-dasharray': [7, 6, 5, 6.5, 8.5, 5.5].map((v) => fmt(v * k)).join(' '),
        };
        if (circle) rings.push({ node, ...circle, soft: true, color });
        return true;
      }
      // 清晰的装饰：填色平涂；深色描边改墨色，彩色描边保留（它本身就是「光」）
      if ('fill' in a && a.fill !== 'none') a.fill = flat(a.fill);
      if ('stroke' in a && a.stroke !== 'none') a.stroke = lum(hex(a.stroke)) < 62 ? INK : glowColor(a.stroke);
      delete a['stroke-linecap'];
      delete a['stroke-linejoin'];
      if (circle && !hasFill && stroked(c)) rings.push({ node, ...circle, soft: false });
      return true;
    }
    layer.children = layer.children.filter((ch) => walk(ch, CTX0, false));
    // 同圆心、半径相近的圈只留一个：优先留原图里本来就清晰的，其次留大的
    rings.sort((p, q) => Number(p.soft) - Number(q.soft) || q.r - p.r);
    const kept = [];
    const drop = new Set();
    for (const r of rings) {
      const dup = kept.find((o) => Math.hypot(o.cx - r.cx, o.cy - r.cy) < 3 * k && Math.abs(o.r - r.r) < 7 * k);
      if (dup && r.soft) drop.add(r.node);
      else kept.push(r);
    }
    const prune = (node) => {
      node.children = node.children.filter((ch) => !drop.has(ch) && (ch.name !== 'g' || (prune(ch), ch.children.length > 0)));
    };
    prune(layer);
    // 每个圆心最外圈再加一圈放射短线
    const ticks = [];
    const centers = [];
    for (const r of [...kept].sort((p, q) => q.r - p.r)) {
      if (centers.some((o) => Math.hypot(o.cx - r.cx, o.cy - r.cy) < 3 * k)) continue;
      centers.push(r);
      const color = r.color ?? r.node.attrs.stroke;
      const lim = Math.min(r.cx, r.cy, vb - r.cx, vb - r.cy) + vb * PAD - 1; // 留白以内才画得出来
      const r0 = r.r + 3.5 * k;
      const r1 = Math.min(r0 + 5 * k, lim);
      if (r1 - r0 < 2 * k) continue;
      const n = Math.max(8, Math.min(18, Math.round((2 * Math.PI * r.r) / (18 * k))));
      const off = rand() * Math.PI * 2;
      let d = '';
      for (let i = 0; i < n; i++) {
        const t = off + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.12;
        d += `M${fmt(r.cx + Math.cos(t) * r0)} ${fmt(r.cy + Math.sin(t) * r0)}L${fmt(r.cx + Math.cos(t) * r1)} ${fmt(r.cy + Math.sin(t) * r1)}`;
      }
      ticks.push(el('path', { d, fill: 'none', stroke: color, 'stroke-width': fmt(2.4 * k) }));
    }
    const nodes = [...ticks, ...layer.children];
    // 发光层不套滤镜（每套一次滤镜都要整张图算一遍）：圈是虚线、短线带随机偏移，本身已经不规整
    return nodes.length ? [el('g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, nodes)] : [];
  }

  // ---- 逐个处理根节点下的内容 ----
  // 先转换，再统一组装：静态图层（棋盘渲染会把它们合并成一个部件）的白边全部垫到第一个静态图层最底下，
  // 这样图层之间不会互相压出白边；单独旋转 / 扇动的 turret、wing-l、wing-r 各带各的白边。
  const OWN_PARTS = new Set(['turret', 'wing-l', 'wing-r']); // 与 src/render/assets.ts 一致（shadow / glow 另行处理）
  const items = []; // { kind: 'shadow' | 'glow' | 'own' | 'static', id?, layer?, nodes }
  let run = []; // 不属于任何图层的连续节点（图标类素材整张都是）
  const hasLayers = svg.children.some((c) => c.name === 'g' && c.attrs.id);
  const flushRun = () => {
    const nodes = run.filter((n) => convert(n, CTX0));
    run = [];
    if (nodes.length) items.push({ kind: 'static', nodes, wrap: hasLayers });
  };
  for (const ch of svg.children) {
    if (ch.name === 'defs') continue;
    if (!(ch.name === 'g' && ch.attrs.id)) {
      run.push(ch);
      continue;
    }
    flushRun();
    const id = ch.attrs.id;
    if (id === 'shadow' || id === 'glow') items.push({ kind: id, id, layer: ch });
    else {
      convert(ch, CTX0, true);
      items.push({ kind: OWN_PARTS.has(id) ? 'own' : 'static', id, layer: ch, nodes: ch.children });
    }
  }
  flushRun();

  const halosOf = (it) => it.nodes.map(haloOf).filter(Boolean);
  const statics = items.filter((it) => it.kind === 'static');
  // 有图层带 transform 时坐标系对不上，退回每层各垫各的
  const merge = statics.every((it) => !it.layer?.attrs.transform);
  const staticHalos = merge ? statics.flatMap(halosOf) : [];
  // 炮塔 / 翅膀里完全落在底座范围内的形状不垫白边（否则浅色纸上底座里面会多出一圈白线）；伸出底座的才垫
  const staticBox = staticHalos.length ? bboxOf(staticHalos) : null;
  const inside = (b, o) => !!o && b[0] >= o[0] + 2 * k && b[1] >= o[1] + 2 * k && b[2] <= o[2] - 2 * k && b[3] <= o[3] - 2 * k;
  // 个别神话塔的炮塔主体比底座略大一圈，按上面的规则会整圈垫白边，浅色纸上看得到底座里面多一圈白线。
  // 这几张（见 BIG_TURRET_NO_HALO）的炮塔里，包围盒面积达到底座 35% 的大块形状不垫白边；伸出去的小零件（针尖等）照旧垫。
  const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const bigBody = (b, o) => BIG_TURRET_NO_HALO.has(file) && !!o && area(b) >= 0.35 * area(o);
  const out = [];
  for (const it of items) {
    if (it.kind === 'shadow') out.push(el('g', { id: it.id }, hatchShadow(it.layer)));
    else if (it.kind === 'glow') out.push(el('g', { id: it.id }, flatGlow(it.layer)));
    else {
      let halos;
      if (it.kind === 'own')
        halos = halosOf(it).filter((h) => {
          const hb = bboxOf([h]);
          return !inside(hb, staticBox) && !bigBody(hb, staticBox);
        });
      else if (!merge) halos = halosOf(it);
      else halos = it === statics[0] ? staticHalos : [];
      const two = it.nodes.length || halos.length ? twoPass(it.nodes, it.layer ?? null, halos) : [];
      if (!it.layer) out.push(...(it.wrap ? [el('g', {}, two)] : two));
      else {
        const outer = { id: it.id };
        if (it.layer.attrs.transform) outer.transform = it.layer.attrs.transform;
        out.push(el('g', outer, two));
      }
    }
  }

  // ---- defs：手抖滤镜 + 仍被引用的 clipPath ----
  const body = out.map(ser);
  const used = new Set([...body.join('').matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]));
  // 只留墨色：输出颜色恒为墨色，alpha = (A − 亮度) / (1 − 墨色亮度)。墨线 → 1，白色遮挡块 → 0，抗锯齿边缘按比例过渡
  const ink = hex(INK).map((v) => +(v / 255).toFixed(3));
  const g = 1 / (1 - lum(ink));
  const co = [0.3, 0.59, 0.11].map((w) => +(-w * g).toFixed(3)).join(' ');
  const inkOnly = el('feColorMatrix', {
    type: 'matrix',
    values: `0 0 0 0 ${ink[0]} 0 0 0 0 ${ink[1]} 0 0 0 0 ${ink[2]} ${co} ${+g.toFixed(3)} 0`,
  });
  const pad = vb * PAD;
  const region = { filterUnits: 'userSpaceOnUse', x: fmt(-pad), y: fmt(-pad), width: fmt(vb + 2 * pad), height: fmt(vb + 2 * pad) };
  const turb = (freq, sd) =>
    el('feTurbulence', {
      type: 'fractalNoise',
      baseFrequency: String(+(freq / k).toFixed(4)).replace(/^0\./, '.'),
      numOctaves: OCTAVES,
      seed: String(sd),
      result: 'n',
    });
  const disp = (scale) =>
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: fmt(scale * k), xChannelSelector: 'R', yChannelSelector: 'G' });
  // 规则 6：第一遍 baseFrequency .045 / scale 5，第二遍 .06 / scale 7（种子 +31）。噪声锚定在用户坐标系
  const KINDS = {
    a: () => [turb(0.045, seed), disp(5)],
    b: () => [turb(0.06, seed + 31), disp(7), inkOnly],
  };
  const defs = el('defs', {}, [
    ...Object.keys(KINDS)
      .filter((kind) => usedKinds.has(kind))
      .map((kind) => el('filter', { id: `dd-${kind}`, ...region, 'color-interpolation-filters': 'sRGB' }, KINDS[kind]())),
    ...clips.filter((c) => used.has(c.attrs.id)),
  ]);

  const rootAttrs = Object.entries(svg.attrs)
    .map(([key, v]) => ` ${key}="${v}"`)
    .join('');
  return `<svg${rootAttrs}>\n${ser(defs)}\n${body.join('\n')}\n</svg>\n`;
}

// ---------- 入口 ----------

let count = 0;
let bytes = 0;
for (const group of GROUPS) {
  const dir = join(SRC, group);
  if (!existsSync(dir)) continue;
  mkdirSync(join(OUT, group), { recursive: true });
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort();
  for (const file of files) {
    let svg;
    try {
      svg = doodle(readFileSync(join(dir, file), 'utf8'), group, file);
    } catch (e) {
      throw new Error(`${group}/${file}: ${e.message}`, { cause: e });
    }
    writeFileSync(join(OUT, group, file), svg);
    count++;
    bytes += svg.length;
  }
  const stale = readdirSync(join(OUT, group)).filter((f) => f.endsWith('.svg') && !files.includes(f));
  if (stale.length) console.warn(`art/${group}/ 里有 art-src/ 没有的文件（未处理）：${stale.join(', ')}`);
}
console.log(`art-src → art：${count} 个文件，共 ${(bytes / 1024).toFixed(0)} KB`);
