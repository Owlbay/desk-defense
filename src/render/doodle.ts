import type Phaser from 'phaser';

/**
 * 涂鸦画法工具（specs/doodle-ui/spec.md §2、§5）。
 *
 * Phaser Graphics 没有滤镜，所以「手抖」在几何上做：把线细分成小段，再按一张
 * 固定的二维噪声场偏移每个点 —— 等价于 SVG 的 feTurbulence + feDisplacementMap。
 * 偏移只由点的坐标（加一个 salt）决定，所以：
 *  - 同一块棋盘重画时线条不会乱跳；
 *  - 同一个形状的填色和描边用同一组坐标，自然对得上；
 *  - 想要「线条跳动」就换 salt（2–3 个来回切）。
 *
 * 这里的函数只在烘焙底板或低频重画时调用；每帧都要画的东西（射程圈等）
 * 请缓存点集（见 ringPoints）。
 */

export interface Pt {
  x: number;
  y: number;
}

type G = Phaser.GameObjects.Graphics;

// ───────────── 噪声 ─────────────

function hash2(ix: number, iy: number, salt: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(salt + 1, 2147483647 - 1640531535);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 二维值噪声，0..1 */
function vnoise(x: number, y: number, salt: number): number {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = x - ix,
    fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, salt),
    b = hash2(ix + 1, iy, salt),
    c = hash2(ix, iy + 1, salt),
    d = hash2(ix + 1, iy + 1, salt);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** 噪声场的基础频率（1 / 像素）：一个起伏大约 28 像素，对应样张里 baseFrequency≈.03–.045 */
const FREQ = 0.036;

/** 点 (x, y) 处的手抖偏移，幅度约 ±amp 像素（两层倍频） */
export function wobX(x: number, y: number, amp: number, salt = 0): number {
  const n = vnoise(x * FREQ, y * FREQ, salt * 4 + 1) * 0.68 + vnoise(x * FREQ * 2.1, y * FREQ * 2.1, salt * 4 + 2) * 0.32;
  return (n - 0.5) * 2 * amp;
}
export function wobY(x: number, y: number, amp: number, salt = 0): number {
  const n = vnoise(x * FREQ, y * FREQ, salt * 4 + 3) * 0.68 + vnoise(x * FREQ * 2.1, y * FREQ * 2.1, salt * 4 + 4) * 0.32;
  return (n - 0.5) * 2 * amp;
}

/** 坐标派生的稳定随机数 0..1（装饰用：选哪种涂鸦、倾斜多少…） */
export function rand2(x: number, y: number, salt = 0): number {
  return hash2(Math.round(x), Math.round(y), salt + 977);
}

// ───────────── 点集 ─────────────

/** 把折线细分到每段不超过 step 像素 */
export function subdivide(pts: Pt[], closed: boolean, step = 7): Pt[] {
  const out: Pt[] = [];
  const n = pts.length;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const k = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < k; j++) out.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k });
  }
  if (!closed && n) out.push({ x: pts[n - 1].x, y: pts[n - 1].y });
  return out;
}

/** 细分 + 手抖 */
export function rough(pts: Pt[], closed: boolean, amp = 1.4, salt = 0, step = 7): Pt[] {
  const out = subdivide(pts, closed, step);
  if (amp > 0)
    for (const p of out) {
      const x = p.x,
        y = p.y;
      p.x = x + wobX(x, y, amp, salt);
      p.y = y + wobY(x, y, amp, salt);
    }
  return out;
}

/** 圆角矩形轮廓（未抖动） */
export function rrectPts(x: number, y: number, w: number, h: number, r = 0): Pt[] {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r < 0.5)
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  const out: Pt[] = [];
  const seg = Math.max(2, Math.ceil(r / 3));
  const corner = (cx: number, cy: number, a0: number): void => {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  return out;
}

/** 椭圆轮廓（未抖动） */
export function ellipsePts(cx: number, cy: number, rx: number, ry: number): Pt[] {
  const n = Math.max(10, Math.ceil((Math.PI * (rx + ry)) / 6));
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return out;
}

/** 圆弧（未抖动；a0 → a1 弧度） */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number): Pt[] {
  const n = Math.max(3, Math.ceil((Math.abs(a1 - a0) * r) / 6));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

// ───────────── 排线 ─────────────

/** 排线方向：-45°（"/"）。样张里路径排线是 rotate(38) 的竖线，也是 "/" 方向 */
const HATCH_DX = Math.SQRT1_2;
const HATCH_DY = -Math.SQRT1_2;

/**
 * 通用排线：span(c, out) 给出「第 c 条排线」在形状内的若干 [t0, t1] 区间（沿排线方向的参数）。
 * 排线 c 是直线 { p : p·n = c }，n = (-dy, dx)；点 = n*c + d*t。
 */
function hatchLines(
  g: G,
  c0: number,
  c1: number,
  gap: number,
  color: number,
  width: number,
  alpha: number,
  amp: number,
  salt: number,
  span: (c: number, out: number[]) => void,
): void {
  const dx = HATCH_DX,
    dy = HATCH_DY;
  const nx = -dy,
    ny = dx;
  const buf: number[] = [];
  g.lineStyle(width, color, alpha);
  const first = Math.ceil(c0 / gap) * gap;
  for (let c = first; c <= c1; c += gap) {
    buf.length = 0;
    span(c, buf);
    for (let i = 0; i + 1 < buf.length; i += 2) {
      let t0 = buf[i],
        t1 = buf[i + 1];
      if (t1 - t0 < 1.5) continue;
      // 起笔收笔各不到头一点点，更像手画
      const j = rand2(c * 3.1, t0, salt);
      t0 += j * 1.2;
      t1 -= (1 - j) * 1.2;
      const ax = nx * c + dx * t0,
        ay = ny * c + dy * t0,
        bx = nx * c + dx * t1,
        by = ny * c + dy * t1;
      if (amp <= 0) {
        g.lineBetween(ax, ay, bx, by);
        continue;
      }
      const pts = rough(
        [
          { x: ax, y: ay },
          { x: bx, y: by },
        ],
        false,
        amp,
        salt,
        14,
      );
      g.strokePoints(pts, false, false);
    }
  }
}

/** 把一组可能重叠的区间合并（原地排序） */
function mergeSpans(v: number[]): void {
  const n = v.length / 2;
  if (n <= 1) return;
  const idx: number[] = [];
  for (let i = 0; i < n; i++) idx.push(i);
  idx.sort((a, b) => v[a * 2] - v[b * 2]);
  const out: number[] = [];
  for (const i of idx) {
    const a = v[i * 2],
      b = v[i * 2 + 1];
    if (out.length && a <= out[out.length - 1] + 0.01) out[out.length - 1] = Math.max(out[out.length - 1], b);
    else out.push(a, b);
  }
  v.length = 0;
  for (const x of out) v.push(x);
}

export interface HatchOpts {
  color: number;
  alpha?: number;
  gap?: number;
  width?: number;
  /** 手抖幅度；0 = 直线（每帧画的小阴影用） */
  amp?: number;
  salt?: number;
}

/** 轴对齐矩形内的排线 */
export function hatchRect(g: G, x: number, y: number, w: number, h: number, o: HatchOpts): void {
  const nx = -HATCH_DY,
    ny = HATCH_DX;
  const cs = [x * nx + y * ny, (x + w) * nx + y * ny, x * nx + (y + h) * ny, (x + w) * nx + (y + h) * ny];
  hatchLines(
    g,
    Math.min(...cs),
    Math.max(...cs),
    o.gap ?? 5,
    o.color,
    o.width ?? 1.2,
    o.alpha ?? 0.5,
    o.amp ?? 0.7,
    o.salt ?? 0,
    (c, out) => {
      // p = n*c + d*t；x(t) = nx*c + dx*t ∈ [x, x+w]，y(t) 同理
      const tx0 = (x - nx * c) / HATCH_DX,
        tx1 = (x + w - nx * c) / HATCH_DX;
      const ty0 = (y - ny * c) / HATCH_DY,
        ty1 = (y + h - ny * c) / HATCH_DY;
      const t0 = Math.max(Math.min(tx0, tx1), Math.min(ty0, ty1));
      const t1 = Math.min(Math.max(tx0, tx1), Math.max(ty0, ty1));
      if (t1 > t0) out.push(t0, t1);
    },
  );
}

/** 椭圆内的排线 */
export function hatchEllipse(g: G, cx: number, cy: number, rx: number, ry: number, o: HatchOpts): void {
  if (rx <= 0.5 || ry <= 0.5) return;
  const nx = -HATCH_DY,
    ny = HATCH_DX;
  const cc = cx * nx + cy * ny;
  const ext = Math.hypot(rx * nx, ry * ny);
  hatchLines(g, cc - ext, cc + ext, o.gap ?? 4, o.color, o.width ?? 1.2, o.alpha ?? 0.45, o.amp ?? 0, o.salt ?? 0, (c, out) => {
    // 归一化到单位圆：((px-cx)/rx)^2 + ((py-cy)/ry)^2 = 1
    const ox = (nx * c - cx) / rx,
      oy = (ny * c - cy) / ry;
    const ux = HATCH_DX / rx,
      uy = HATCH_DY / ry;
    const A = ux * ux + uy * uy,
      Bq = 2 * (ox * ux + oy * uy),
      Cq = ox * ox + oy * oy - 1;
    const D = Bq * Bq - 4 * A * Cq;
    if (D <= 0) return;
    const s = Math.sqrt(D);
    out.push((-Bq - s) / (2 * A), (-Bq + s) / (2 * A));
  });
}

/** 一串胶囊（粗折线）并集内的排线：用于路径纸带。clip 给出时再裁到这个矩形里（纸带贴边的两头不画出棋盘） */
export function hatchStrip(g: G, lines: Pt[][], r: number, o: HatchOpts, clip?: { x: number; y: number; w: number; h: number }): void {
  const dx = HATCH_DX,
    dy = HATCH_DY;
  const nx = -dy,
    ny = dx;
  let c0 = Infinity,
    c1 = -Infinity;
  for (const l of lines)
    for (const p of l) {
      const c = p.x * nx + p.y * ny;
      c0 = Math.min(c0, c - r);
      c1 = Math.max(c1, c + r);
    }
  if (!isFinite(c0)) return;
  const circle = (c: number, p: Pt, out: number[]): void => {
    const dc = c - (p.x * nx + p.y * ny);
    if (Math.abs(dc) >= r) return;
    const tc = p.x * dx + p.y * dy;
    const hh = Math.sqrt(r * r - dc * dc);
    out.push(tc - hh, tc + hh);
  };
  hatchLines(g, c0, c1, o.gap ?? 5.5, o.color, o.width ?? 1.3, o.alpha ?? 1, o.amp ?? 0.7, o.salt ?? 0, (c, out) => {
    for (const l of lines) {
      for (let i = 0; i < l.length; i++) {
        const a = l[i];
        circle(c, a, out);
        if (i + 1 >= l.length) continue;
        const b = l[i + 1];
        // 线段加粗成的矩形：在线段局部坐标里做裁剪
        const sx = b.x - a.x,
          sy = b.y - a.y;
        const L = Math.hypot(sx, sy);
        if (L < 0.01) continue;
        const ex = sx / L,
          ey = sy / L; // 沿线段
        const fx = -ey,
          fy = ex; // 垂直线段
        // 排线点 p(t) = n*c + d*t，相对 a：q0 + d*t
        const qx = nx * c - a.x,
          qy = ny * c - a.y;
        const u0 = qx * ex + qy * ey,
          ud = dx * ex + dy * ey;
        const v0 = qx * fx + qy * fy,
          vd = dx * fx + dy * fy;
        let t0 = -Infinity,
          t1 = Infinity;
        if (Math.abs(ud) < 1e-6) {
          if (u0 < 0 || u0 > L) continue;
        } else {
          const p = (0 - u0) / ud,
            q = (L - u0) / ud;
          t0 = Math.max(t0, Math.min(p, q));
          t1 = Math.min(t1, Math.max(p, q));
        }
        if (Math.abs(vd) < 1e-6) {
          if (Math.abs(v0) > r) continue;
        } else {
          const p = (-r - v0) / vd,
            q = (r - v0) / vd;
          t0 = Math.max(t0, Math.min(p, q));
          t1 = Math.min(t1, Math.max(p, q));
        }
        if (t1 > t0 && isFinite(t0) && isFinite(t1)) out.push(t0, t1);
      }
    }
    mergeSpans(out);
    if (!clip) return;
    const tx0 = (clip.x - nx * c) / dx,
      tx1 = (clip.x + clip.w - nx * c) / dx;
    const ty0 = (clip.y - ny * c) / dy,
      ty1 = (clip.y + clip.h - ny * c) / dy;
    const lo = Math.max(Math.min(tx0, tx1), Math.min(ty0, ty1));
    const hi = Math.min(Math.max(tx0, tx1), Math.max(ty0, ty1));
    let w = 0;
    for (let i = 0; i + 1 < out.length; i += 2) {
      const a = Math.max(out[i], lo),
        b = Math.min(out[i + 1], hi);
      if (b > a) {
        out[w++] = a;
        out[w++] = b;
      }
    }
    out.length = w;
  });
}

// ───────────── 画笔 ─────────────

/**
 * 包一层 Graphics：接口和常用的 Graphics 方法同名，但画出来的线和色块都带手抖。
 * 同一个形状先 fill 再 stroke，两者用的是同一组坐标，所以对得上。
 */
export class Sketch {
  /** 手抖幅度（像素） */
  amp = 1.3;
  /** 噪声场编号：换一个就是另一遍笔迹 */
  salt = 0;
  private lw = 2;
  private lc = 0;
  private la = 1;

  constructor(readonly g: G) {}

  fillStyle(color: number, alpha = 1): this {
    this.g.fillStyle(color, alpha);
    return this;
  }

  lineStyle(width: number, color: number, alpha = 1): this {
    this.lw = width;
    this.lc = color;
    this.la = alpha;
    this.g.lineStyle(width, color, alpha);
    return this;
  }

  /** 已抖动好的点集：描边（粗线在折点补圆点，避免拐角出现缺口） */
  private strokeRaw(pts: Pt[], closed: boolean): void {
    if (pts.length < 2) return;
    this.g.strokePoints(pts, closed, closed);
    if (this.lw >= 2.4 && this.la >= 0.99) {
      this.g.fillStyle(this.lc, this.la);
      const r = this.lw / 2;
      for (const p of pts) this.g.fillCircle(p.x, p.y, r * 0.98);
    }
  }

  /** 折线 */
  polyline(pts: Pt[], closed = false): this {
    this.strokeRaw(rough(pts, closed, this.amp, this.salt), closed);
    return this;
  }

  lineBetween(x0: number, y0: number, x1: number, y1: number): this {
    return this.polyline([
      { x: x0, y: y0 },
      { x: x1, y: y1 },
    ]);
  }

  fillPoints(pts: Pt[]): this {
    this.g.fillPoints(rough(pts, true, this.amp, this.salt), true, true);
    return this;
  }

  strokePoints(pts: Pt[], closed = true): this {
    return this.polyline(pts, closed);
  }

  fillRoundedRect(x: number, y: number, w: number, h: number, r = 0): this {
    return this.fillPoints(rrectPts(x, y, w, h, r));
  }
  strokeRoundedRect(x: number, y: number, w: number, h: number, r = 0): this {
    return this.polyline(rrectPts(x, y, w, h, r), true);
  }
  fillRect(x: number, y: number, w: number, h: number): this {
    return this.fillPoints(rrectPts(x, y, w, h, 0));
  }
  strokeRect(x: number, y: number, w: number, h: number): this {
    return this.polyline(rrectPts(x, y, w, h, 0), true);
  }
  fillEllipse(cx: number, cy: number, w: number, h: number): this {
    return this.fillPoints(ellipsePts(cx, cy, w / 2, h / 2));
  }
  strokeEllipse(cx: number, cy: number, w: number, h: number): this {
    return this.polyline(ellipsePts(cx, cy, w / 2, h / 2), true);
  }
  fillCircle(cx: number, cy: number, r: number): this {
    return this.fillPoints(ellipsePts(cx, cy, r, r));
  }
  strokeCircle(cx: number, cy: number, r: number): this {
    return this.polyline(ellipsePts(cx, cy, r, r), true);
  }
  fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): this {
    return this.fillPoints([
      { x: x0, y: y0 },
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ]);
  }
  strokeTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): this {
    return this.polyline(
      [
        { x: x0, y: y0 },
        { x: x1, y: y1 },
        { x: x2, y: y2 },
      ],
      true,
    );
  }
  arc(cx: number, cy: number, r: number, a0: number, a1: number): this {
    return this.polyline(arcPts(cx, cy, r, a0, a1));
  }

  /**
   * 第二遍细线稿（spec §2「重要物件叠第二遍细线稿」）：
   * 同一个轮廓换一个噪声场、幅度大一点，细线、半透明。
   */
  second(pts: Pt[], closed: boolean, color: number, width = 1.1, alpha = 0.55): this {
    this.g.lineStyle(width, color, alpha);
    this.g.strokePoints(rough(pts, closed, this.amp * 1.5, this.salt + 31), closed, closed);
    this.g.lineStyle(this.lw, this.lc, this.la);
    return this;
  }
}

// ───────────── 每帧用的虚线 ─────────────

/**
 * 手抖虚线：沿已经抖动好的点集走，画 dash / 留 gap。
 * 点集请缓存后传进来（见 ringPoints / boxPoints），这里只做线段切分，不算噪声。
 */
export function dashAlong(g: G, pts: Pt[], closed: boolean, dash: number, gap: number, ox = 0, oy = 0, offset = 0): void {
  const n = pts.length;
  if (n < 2) return;
  const period = dash + gap;
  let s = ((-offset % period) + period) % period; // 当前周期内的位置
  const last = closed ? n : n - 1;
  let open = false;
  for (let i = 0; i < last; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-4) continue;
    let done = 0;
    while (done < len - 1e-6) {
      const inDash = s < dash;
      const room = (inDash ? dash : period) - s;
      const step = Math.min(room, len - done);
      if (inDash) {
        const k0 = done / len,
          k1 = (done + step) / len;
        if (!open) {
          g.beginPath();
          g.moveTo(ox + a.x + (b.x - a.x) * k0, oy + a.y + (b.y - a.y) * k0);
          open = true;
        }
        g.lineTo(ox + a.x + (b.x - a.x) * k1, oy + a.y + (b.y - a.y) * k1);
      }
      done += step;
      s += step;
      if (s >= dash && open) {
        g.strokePath();
        open = false;
      }
      if (s >= period - 1e-6) s = 0;
    }
  }
  if (open) g.strokePath();
}

const ringCache = new Map<string, Pt[]>();

/** 以原点为圆心、半径 r 的手抖圆（缓存；salt 换一个就是另一帧「线条跳动」） */
export function ringPoints(r: number, salt = 0, amp = 1.6): Pt[] {
  const key = `${Math.round(r * 2)}|${salt}|${amp}`;
  let pts = ringCache.get(key);
  if (!pts) {
    if (ringCache.size > 160) ringCache.clear();
    // 噪声按「圆上的位置 + 半径」取样：不同半径的圈抖得不一样，同一半径永远一样
    pts = rough(ellipsePts(r * 3.7 + 211, r * 1.9 + 97, r, r), true, amp, salt, 8);
    const cx = r * 3.7 + 211,
      cy = r * 1.9 + 97;
    for (const p of pts) {
      p.x -= cx;
      p.y -= cy;
    }
    ringCache.set(key, pts);
  }
  return pts;
}

const boxCache = new Map<string, Pt[]>();

/** 左上角在原点的手抖圆角矩形（缓存） */
export function boxPoints(w: number, h: number, r: number, salt = 0, amp = 1.2): Pt[] {
  const key = `${Math.round(w * 2)}|${Math.round(h * 2)}|${r}|${salt}|${amp}`;
  let pts = boxCache.get(key);
  if (!pts) {
    if (boxCache.size > 160) boxCache.clear();
    const ox = w * 2.3 + 57,
      oy = h * 1.7 + 131;
    pts = rough(rrectPts(ox, oy, w, h, r), true, amp, salt, 6);
    for (const p of pts) {
      p.x -= ox;
      p.y -= oy;
    }
    boxCache.set(key, pts);
  }
  return pts;
}

/**
 * 「线条跳动」的帧号：每 period 秒换一个，在 n 个之间循环；减弱动效时固定为 0。
 * t 用真实时间或视觉时间都可以。
 */
export function boil(t: number, reduced: boolean, n = 3, period = 0.14): number {
  return reduced ? 0 : Math.floor(t / period) % n;
}

// ───────────── 颜色 ─────────────

/** 两色混合：k=0 → a，k=1 → b */
export function mix(a: number, b: number, k: number): number {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * k;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/**
 * 马克笔平涂色（spec §4 第 2 条，和素材转换用同一套规则，棋盘上程序画的杂物才能和素材一个调子）：
 * 很暗 → 墨色；很亮 → 白；低饱和 → 蓝灰铅笔色（按亮度插值）；其余 → 向白色混 24%。
 */
export function flat(c: number): number {
  const r = (c >> 16) & 255,
    g = (c >> 8) & 255,
    b = c & 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum < 62) return 0x26262f;
  if (lum > 236) return 0xffffff;
  if (Math.max(r, g, b) - Math.min(r, g, b) < 48) return mix(0x788cb0, 0xecf1fa, Math.max(0, Math.min(1, (lum - 62) / (236 - 62))));
  return mix(c, 0xffffff, 0.24);
}
