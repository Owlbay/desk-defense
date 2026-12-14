import type Phaser from 'phaser';

import type { GridState, Obstacle, SpawnerState } from '../core/types';
import {
  ellipsePts,
  flat,
  hatchEllipse,
  hatchRect,
  hatchStrip,
  type Pt,
  rand2,
  rough,
  rrectPts,
  Sketch,
  subdivide,
  wobX,
  wobY,
} from './doodle';
import { BOARD_H, BOARD_W, CELL, PAD_B, PAD_R } from './layout';
import { B, C, D, getBoardTheme } from './palette';

/**
 * 棋盘底板（specs/doodle-ui/spec.md §5）：方格纸 + 手抖墨线框 + 外侧排线阴影，
 * 路径纸带、入口、出口（作业本）、障碍都是墨线 + 平涂。
 * 整张底板只在 boardKey / pathsKey / 主题变化时重画一次，再由 Board 烘焙成贴图；
 * 这里的手抖全部由坐标派生（见 doodle.ts），重画时线条不会跳。
 */

type G = Phaser.GameObjects.Graphics;

/** 物件描边宽度 */
const OUT = 2.5;
/** 路径纸带：底色半宽、勾边再往外的宽度 */
const PATH_R = 17.5;
const PATH_INK = 2.3;

/** 障碍物的稳定键（用于差异比较 / 暂时隐藏正在落下的书） */
export function obstacleKey(o: Obstacle): string {
  return `${o.kind}@${o.x},${o.y},${o.w},${o.h}`;
}

/** 背景缓存键：障碍物 + 固定出生点（边缘 / 隐藏，含开放状态）+ 出口 */
export function boardKey(grid: GridState, spawners: SpawnerState[] | undefined, hidden?: Set<string>): string {
  let k = '';
  for (const o of grid.obstacles) k += obstacleKey(o) + (hidden?.has(obstacleKey(o)) ? '~' : '') + ';';
  k += '|';
  if (spawners && spawners.length) {
    for (const sp of spawners) {
      k += `${sp.id}:${sp.kind}:${sp.active ? 1 : 0}:`;
      for (const c of sp.cells) k += `${c.x},${c.y} `;
      k += ';';
    }
  } else for (const c of grid.spawns) k += `${c.x},${c.y};`;
  k += '|';
  for (const c of grid.exits) k += `${c.x},${c.y};`;
  return k;
}

/** 路径纸带的缓存键（接在 boardKey 后面）：寻路结果变了才重画底板 */
export function pathsKey(paths: Pt[][] | undefined): string {
  let k = '#';
  if (paths)
    for (const p of paths) {
      for (const c of p) k += `${c.x},${c.y} `;
      k += ';';
    }
  return k;
}

/** 物件的排线阴影：向右下错开，露出一条边 */
function shadowRect(g: G, x: number, y: number, w: number, h: number): void {
  hatchRect(g, x + 4, y + 5, w, h, { color: B.shadow, alpha: 0.5 * B.shadowK, gap: 3.6, width: 1.1, amp: 0.5 });
}
function shadowEllipse(g: G, cx: number, cy: number, w: number, h: number): void {
  hatchEllipse(g, cx + 4, cy + 5, w / 2, h / 2, { color: B.shadow, alpha: 0.5 * B.shadowK, gap: 3.6, width: 1.1, amp: 0.5 });
}

/**
 * 画整张底板：外侧排线阴影、纸面、格线、铅笔涂鸦、路径纸带、入口、出口、障碍物、墨线框。
 * spawners 为空时退回旧字段 grid.spawns（全部按边缘入口画）。
 * hidden 中的障碍物暂不画（例如正在播放下落动画的书）。
 * paths 是当前的地面寻路结果（world.currentPaths()，格坐标序列）。
 */
export function drawBoard(g: G, grid: GridState, spawners?: SpawnerState[], hidden?: Set<string>, paths?: Pt[][]): void {
  g.clear();
  const sk = new Sketch(g);

  // 外侧排线阴影（右、下两条，和线框错开）
  const sh = { color: B.shadow, alpha: 0.5 * B.shadowK, gap: 4.4, width: 1.2, amp: 0.8 };
  hatchRect(g, BOARD_W + 1, 9, PAD_R - 2, BOARD_H + PAD_B - 11, sh);
  hatchRect(g, 9, BOARD_H + 1, BOARD_W - 8, PAD_B - 3, sh);

  // 纸面（和线框同一组手抖点，边缘对得上）
  const frame = rrectPts(-1.5, -1.5, BOARD_W + 3, BOARD_H + 3, 5);
  sk.amp = 1.7;
  sk.fillStyle(B.desk, 1).fillPoints(frame);
  sk.amp = 1.3;

  // 格线：印在纸上的，直线
  g.lineStyle(1.2, B.grid, 1);
  for (let x = 1; x < grid.cols; x++) g.lineBetween(x * CELL, 1, x * CELL, BOARD_H - 1);
  for (let y = 1; y < grid.rows; y++) g.lineBetween(1, y * CELL, BOARD_W - 1, y * CELL);

  drawScribbles(sk, grid);
  if (paths && paths.length) drawPaths(sk, grid, paths);

  if (spawners && spawners.length) {
    for (const sp of spawners) drawEntrances(sk, grid, sp.cells, sp.active);
  } else drawEntrances(sk, grid, grid.spawns, true);
  drawExit(sk, grid);
  for (const o of grid.obstacles) if (!hidden || !hidden.has(obstacleKey(o))) drawObstacle(sk, o);

  // 墨线框：一遍粗线 + 一遍细线稿
  sk.amp = 1.7;
  sk.lineStyle(3.4, B.edge, 1).polyline(frame, true);
  sk.second(frame, true, B.edge, 1.1, 0.5);
  sk.amp = 1.3;
}

/** 空地上的铅笔涂鸦（纯装饰；位置和样式由格坐标决定，永远不变；被路径 / 杂物盖住就盖住） */
function drawScribbles(sk: Sketch, grid: GridState): void {
  sk.lineStyle(1.5, B.grain, 0.75);
  for (let cy = 0; cy < grid.rows; cy++)
    for (let cx = 0; cx < grid.cols; cx++) {
      if (rand2(cx * 13 + 5, cy * 29 + 3, 1) > 0.085) continue;
      const x = (cx + 0.3 + rand2(cx, cy, 2) * 0.4) * CELL;
      const y = (cy + 0.35 + rand2(cx, cy, 3) * 0.35) * CELL;
      const kind = Math.floor(rand2(cx, cy, 4) * 5);
      switch (kind) {
        case 0: // 小草
          sk.lineBetween(x - 6, y + 5, x - 3, y - 4);
          sk.lineBetween(x, y + 5, x + 1, y - 6);
          sk.lineBetween(x + 6, y + 5, x + 4, y - 3);
          break;
        case 1: // 叉
          sk.lineBetween(x - 4, y - 4, x + 4, y + 4);
          sk.lineBetween(x + 4, y - 4, x - 4, y + 4);
          break;
        case 2: {
          // 五角星（一笔画）
          const pts: Pt[] = [];
          for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
            pts.push({ x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6 });
          }
          sk.polyline(pts, true);
          break;
        }
        case 3: // 棒棒糖 / 小气球
          sk.strokeEllipse(x, y - 3, 10, 8);
          sk.lineBetween(x, y + 1, x, y + 10);
          break;
        default: {
          // 一圈螺旋
          const pts: Pt[] = [];
          for (let i = 0; i <= 14; i++) {
            const a = i * 0.62;
            const r = 1.5 + i * 0.42;
            pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r });
          }
          sk.polyline(pts);
        }
      }
    }
}

/** 贴边的格子沿法线方向到棋盘边线外一点的点（让纸带从线框底下伸进来 / 伸出去）；不贴边返回 null */
function edgePoint(c: Pt, grid: GridState): Pt | null {
  const x = (c.x + 0.5) * CELL,
    y = (c.y + 0.5) * CELL;
  if (c.y === 0) return { x, y: -1.5 };
  if (c.y === grid.rows - 1) return { x, y: BOARD_H + 1.5 };
  if (c.x === 0) return { x: -1.5, y };
  if (c.x === grid.cols - 1) return { x: BOARD_W + 1.5, y };
  return null;
}

/**
 * 路径纸带：墨线勾边 + 底色 + 排线 + 方向箭头。
 * 画法：沿（手抖过的）中心线盖一串圆章，外圈墨色、里圈底色 —— 几条路线重叠时自然并成一片；
 * 贴边的两头用一小段直条收口，和棋盘边线齐平。
 */
function drawPaths(sk: Sketch, grid: GridState, paths: Pt[][]): void {
  const g = sk.g;
  const lines: Pt[][] = [];
  const hl: Pt[][] = [];
  const caps: { e: Pt; p: Pt }[] = [];
  for (const path of paths) {
    if (path.length < 1) continue;
    const pts: Pt[] = path.map((c) => ({ x: (c.x + 0.5) * CELL, y: (c.y + 0.5) * CELL }));
    const e0 = edgePoint(path[0], grid);
    const e1 = path.length > 1 ? edgePoint(path[path.length - 1], grid) : null;
    if (e0) caps.push({ e: e0, p: pts[0] });
    if (e1) caps.push({ e: e1, p: pts[pts.length - 1] });
    lines.push(pts);
    // 排线用的中心线：贴边的两头接到边线
    hl.push([...(e0 ? [e0] : []), ...pts, ...(e1 ? [e1] : [])]);
  }
  if (!lines.length) return;
  // 圆章的位置：细分后手抖；墨线外圈的半径再带一点粗细变化
  const stamps: Pt[][] = lines.map((l) => {
    const pts = subdivide(l, false, 5);
    for (const p of pts) {
      const x = p.x,
        y = p.y;
      p.x = x + wobX(x, y, 1.3, 7);
      p.y = y + wobY(x, y, 1.3, 7);
    }
    return pts;
  });
  const pass = (r: number, vary: number): void => {
    for (const { e, p } of caps) {
      // 贴边的直条：从边线到第一格中心
      const dx = p.x - e.x,
        dy = p.y - e.y;
      const L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * r,
        ny = (dx / L) * r;
      g.fillPoints(
        [
          { x: e.x + nx, y: e.y + ny },
          { x: p.x + nx, y: p.y + ny },
          { x: p.x - nx, y: p.y - ny },
          { x: e.x - nx, y: e.y - ny },
        ],
        true,
        true,
      );
    }
    for (const l of stamps) for (const p of l) g.fillCircle(p.x, p.y, r + (vary ? wobX(p.y, p.x, vary, 9) : 0));
  };
  g.fillStyle(B.line, 1);
  pass(PATH_R + PATH_INK, 0.45);
  g.fillStyle(B.pathFill, 1);
  pass(PATH_R, 0);
  // 排线：裁在纸带里面
  hatchStrip(
    g,
    hl,
    PATH_R - 2.2,
    { color: B.pathHatch, alpha: 1, gap: 5.6, width: 1.3, amp: 0.6, salt: 5 },
    { x: 1, y: 1, w: BOARD_W - 2, h: BOARD_H - 2 },
  );

  // 方向箭头：隔一格一个小尖角（出生格 / 出口格不画，那里有入口标签和作业本）
  const skip = new Set<string>();
  for (const c of grid.exits) skip.add(`${c.x},${c.y}`);
  for (const c of grid.spawns) skip.add(`${c.x},${c.y}`);
  const seen = new Set<string>();
  sk.lineStyle(2.1, B.line, 0.5);
  for (const path of paths) {
    for (let i = 1; i < path.length - 1; i += 2) {
      const c = path[i];
      if (skip.has(`${c.x},${c.y}`)) continue;
      const a = path[i - 1],
        b = path[i + 1];
      const dx = b.x - c.x,
        dy = b.y - c.y;
      // 只画在直行的格子上（拐弯处的尖角指向含糊）
      if (c.x - a.x !== dx || c.y - a.y !== dy) continue;
      const L = Math.hypot(dx, dy);
      if (L < 0.01) continue;
      const ux = dx / L,
        uy = dy / L;
      const key = `${c.x},${c.y},${Math.round(ux * 2)},${Math.round(uy * 2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const x = (c.x + 0.5) * CELL,
        y = (c.y + 0.5) * CELL;
      const px = -uy,
        py = ux;
      sk.polyline([
        { x: x - ux * 3 - px * 6.5, y: y - uy * 3 - py * 6.5 },
        { x: x + ux * 3.5, y: y + uy * 3.5 },
        { x: x - ux * 3 + px * 6.5, y: y - uy * 3 + py * 6.5 },
      ]);
    }
  }
}

/** 把相邻格合并成矩形块 */
function groupCells(cells: { x: number; y: number }[]): { x: number; y: number; w: number; h: number }[] {
  const seen = new Set<string>();
  const out: { x: number; y: number; w: number; h: number }[] = [];
  const key = (x: number, y: number) => `${x},${y}`;
  const has = new Set(cells.map((c) => key(c.x, c.y)));
  for (const c of cells) {
    if (seen.has(key(c.x, c.y))) continue;
    // 水平扩展
    let w = 1;
    while (has.has(key(c.x + w, c.y)) && !seen.has(key(c.x + w, c.y))) w++;
    let h = 1;
    if (w === 1) while (has.has(key(c.x, c.y + h)) && !seen.has(key(c.x, c.y + h))) h++;
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) seen.add(key(c.x + i, c.y + j));
    out.push({ x: c.x, y: c.y, w, h });
  }
  return out;
}

function edgeOf(b: { x: number; y: number; w: number; h: number }, grid: GridState): 'top' | 'bottom' | 'left' | 'right' {
  if (b.y === 0) return 'top';
  if (b.y + b.h >= grid.rows) return 'bottom';
  if (b.x === 0) return 'left';
  if (b.x + b.w >= grid.cols) return 'right';
  return 'top';
}

/** 包围盒（格） */
export function cellBounds(cells: { x: number; y: number }[]): { x: number; y: number; w: number; h: number } {
  if (!cells.length) return { x: 0, y: 0, w: 1, h: 1 };
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const c of cells) {
    x0 = Math.min(x0, c.x);
    y0 = Math.min(y0, c.y);
    x1 = Math.max(x1, c.x);
    y1 = Math.max(y1, c.y);
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 绕 (cx, cy) 旋转一组点 */
function rot(pts: Pt[], cx: number, cy: number, ang: number): Pt[] {
  const c = Math.cos(ang),
    s = Math.sin(ang);
  return pts.map((p) => ({ x: cx + (p.x - cx) * c - (p.y - cy) * s, y: cy + (p.x - cx) * s + (p.y - cy) * c }));
}

/** 标签 / 便签纸的底色：浅色主题纯白，深色主题用更暗的一档纸色 */
function tagFill(): number {
  return getBoardTheme() === 'dark' ? B.paper2 : D.white;
}

/**
 * 入口：贴着棋盘边的一张小标签，里面一个朝棋盘里指的箭头（对应样张的「入口 →」，不写字，免去四种语言）。
 * 尚未开放的入口：铅笔虚框 + 叉。
 */
function drawEntrances(sk: Sketch, grid: GridState, cells: { x: number; y: number }[], active: boolean): void {
  const g = sk.g;
  for (const b of groupCells(cells)) {
    const edge = edgeOf(b, grid);
    const X = b.x * CELL,
      Y = b.y * CELL,
      W = b.w * CELL,
      H = b.h * CELL;
    const cx = X + W / 2,
      cy = Y + H / 2;
    if (!active) {
      const box = rrectPts(X + 6, Y + 6, W - 12, H - 12, 6);
      sk.fillStyle(B.paper2, 1).fillPoints(box);
      // 铅笔虚框：沿手抖过的轮廓隔段画
      const pts = rough(box, true, sk.amp, sk.salt, 6);
      g.lineStyle(1.8, B.pit, 1);
      for (let i = 0; i < pts.length; i += 2) {
        const p = pts[i],
          q = pts[(i + 1) % pts.length];
        g.lineBetween(p.x, p.y, q.x, q.y);
      }
      sk.lineStyle(2.2, B.pit, 1);
      sk.lineBetween(cx - 8, cy - 8, cx + 8, cy + 8);
      sk.lineBetween(cx + 8, cy - 8, cx - 8, cy + 8);
      continue;
    }
    const dir = edge === 'top' ? [0, 1] : edge === 'bottom' ? [0, -1] : edge === 'left' ? [1, 0] : [-1, 0];
    // 标签靠近棋盘边，略微歪一点
    const tx = cx - dir[0] * (W / 2 - 13),
      ty = cy - dir[1] * (H / 2 - 13);
    const ang = Math.atan2(dir[1], dir[0]);
    const tilt = (rand2(b.x, b.y, 11) - 0.5) * 0.16;
    const tag = rot(rrectPts(tx - 14, ty - 9, 28, 18, 6), tx, ty, ang + tilt);
    sk.fillStyle(tagFill(), 1).fillPoints(tag);
    sk.lineStyle(2.2, B.line, 1).polyline(tag, true);
    const arrow = rot(
      [
        { x: tx - 8, y: ty },
        { x: tx + 8, y: ty },
      ],
      tx,
      ty,
      ang + tilt,
    );
    const head = rot(
      [
        { x: tx + 3, y: ty - 4.5 },
        { x: tx + 8.5, y: ty },
        { x: tx + 3, y: ty + 4.5 },
      ],
      tx,
      ty,
      ang + tilt,
    );
    sk.lineStyle(2, B.line, 1).polyline(arrow).polyline(head);
  }
}

/** 出口：一本作业本（蓝封皮、横线纸、红页边线、一个红勾） */
function drawExit(sk: Sketch, grid: GridState): void {
  const g = sk.g;
  for (const b of groupCells(grid.exits)) {
    const X = b.x * CELL + 5,
      Y = b.y * CELL + 6,
      W = b.w * CELL - 10,
      H = b.h * CELL - 11;
    shadowRect(g, X - 2, Y - 2, W + 4, H + 4);
    // 封皮
    const cover = rrectPts(X - 2, Y - 2, W + 4, H + 4, 5);
    sk.fillStyle(D.blue, 1).fillPoints(cover);
    // 纸面
    sk.fillStyle(D.white, 1).fillRoundedRect(X + 1.5, Y + 1.5, W - 3, H - 3, 2);
    // 横线（印刷的，直线）
    g.lineStyle(1.1, 0xb4c8e2, 1);
    for (let y = Y + 10; y < Y + H - 4; y += 6) g.lineBetween(X + 4, y, X + W - 4, y);
    // 红色页边线
    g.lineStyle(1.3, D.margin, 1);
    g.lineBetween(X + 12, Y + 3, X + 12, Y + H - 3);
    // 中缝 + 线圈
    sk.lineStyle(1.3, C.ink, 0.55).lineBetween(X + W / 2, Y + 2, X + W / 2, Y + H - 2);
    g.fillStyle(0x8e9bb3, 1);
    for (let y = Y + 6; y < Y + H - 3; y += 7) g.fillCircle(X + W / 2, y, 1.9);
    // 红笔打的勾
    sk.lineStyle(2.6, D.red, 1).polyline([
      { x: X + W * 0.66, y: Y + H * 0.46 },
      { x: X + W * 0.73, y: Y + H * 0.62 },
      { x: X + W * 0.89, y: Y + H * 0.28 },
    ]);
    sk.lineStyle(OUT, C.ink, 1).polyline(cover, true);
    sk.second(cover, true, C.ink);
  }
}

/** 物件填色：按素材转换的同一套规则压成马克笔平涂 */
const F = flat;

/** 填色 + 墨线 + 第二遍细线稿（障碍物的主体轮廓） */
function body(sk: Sketch, pts: Pt[], fill: number): void {
  sk.fillStyle(fill, 1).fillPoints(pts);
  sk.lineStyle(OUT, C.ink, 1).polyline(pts, true);
  sk.second(pts, true, C.ink);
}

export function drawObstacle(sk: Sketch, o: Obstacle): void {
  const g = sk.g;
  const X = o.x * CELL,
    Y = o.y * CELL,
    W = o.w * CELL,
    H = o.h * CELL;
  const cx = X + W / 2,
    cy = Y + H / 2;
  const m = 5;
  switch (o.kind) {
    case 'cup': {
      const r = Math.min(W, H) / 2 - m;
      shadowEllipse(g, cx, cy, r * 2 + 4, r * 2 + 4);
      // 把手
      const hx = cx + r * 0.75,
        hy = cy + r * 0.1;
      sk.fillStyle(D.white, 1).fillRoundedRect(hx, hy - r * 0.25, r * 0.6, r * 0.5, r * 0.2);
      sk.lineStyle(OUT, C.ink, 1).strokeRoundedRect(hx, hy - r * 0.25, r * 0.6, r * 0.5, r * 0.2);
      // 杯身
      body(sk, ellipsePts(cx, cy, r, r), F(C.blueCap));
      sk.fillStyle(D.white, 1).fillCircle(cx, cy, r * 0.82);
      sk.lineStyle(2, C.ink, 1).strokeCircle(cx, cy, r * 0.82);
      // 咖啡
      sk.fillStyle(F(C.coffee), 1).fillCircle(cx, cy, r * 0.64);
      sk.lineStyle(1.5, C.ink, 0.6).arc(cx, cy, r * 0.4, Math.PI * 1.05, Math.PI * 1.5);
      break;
    }
    case 'books': {
      const cols = [C.bookRed, C.penBlue, C.teal, C.pencil];
      const n = Math.max(2, Math.round(H / 26));
      const bh = (H - m * 2) / n;
      shadowRect(g, X + m, Y + m, W - 2 * m, H - 2 * m);
      for (let i = 0; i < n; i++) {
        const inset = (i % 2) * 4 + (i === 0 ? 2 : 0);
        const bx = X + m + inset,
          by = Y + m + i * bh,
          bw = W - 2 * m - inset * 1.5;
        const cover = rrectPts(bx, by, bw, bh - 1, 3);
        sk.fillStyle(F(cols[i % cols.length]), 1).fillPoints(cover);
        // 书页边
        sk.fillStyle(D.white, 1).fillRect(bx + bw - 8, by + 2.5, 6, bh - 6);
        sk.lineStyle(1.2, C.ink, 0.7).lineBetween(bx + bw - 8, by + 3, bx + bw - 8, by + bh - 4);
        // 书名：一道黄色马克笔
        sk.lineStyle(2.4, D.yellow, 1).lineBetween(bx + 8, by + bh / 2 - 0.5, bx + Math.min(40, bw * 0.4), by + bh / 2 - 0.5);
        sk.lineStyle(OUT, C.ink, 1).polyline(cover, true);
        if (i === 0) sk.second(cover, true, C.ink);
      }
      break;
    }
    case 'keyboard': {
      shadowRect(g, X + m, Y + m, W - 2 * m, H - 2 * m);
      body(sk, rrectPts(X + m, Y + m, W - 2 * m, H - 2 * m, 8), F(C.slate));
      const kx0 = X + m + 6,
        ky0 = Y + m + 6;
      const kw = W - 2 * m - 12,
        kh = H - 2 * m - 12;
      const rows = Math.max(2, Math.round(kh / 13));
      const cols = Math.max(4, Math.round(kw / 13));
      const sw = kw / cols,
        sh = kh / rows;
      // 键帽：白块 + 细墨线（数量多，用直线画，靠整体轮廓的手抖撑住观感）
      const key = (x: number, y: number, w: number, h: number): void => {
        g.fillStyle(D.white, 1);
        g.fillRoundedRect(x, y, w, h, 2);
        g.lineStyle(1, C.ink, 0.75);
        g.strokeRoundedRect(x, y, w, h, 2);
      };
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          if (rr === rows - 1 && cc > cols * 0.25 && cc < cols * 0.75) continue;
          key(kx0 + cc * sw + 1.2, ky0 + rr * sh + 1.2, sw - 2.4, sh - 2.4);
        }
      }
      // 空格键
      key(
        kx0 + Math.ceil(cols * 0.25 + 0.01) * sw + 1.2,
        ky0 + (rows - 1) * sh + 1.2,
        (Math.floor(cols * 0.75 - 0.01) - Math.ceil(cols * 0.25 + 0.01) + 1) * sw - 2.4,
        sh - 2.4,
      );
      break;
    }
    case 'mouse': {
      const rw = Math.min(W - 2 * m, (H - 2 * m) * 0.7);
      const rh = Math.min(H - 2 * m, rw * 1.45);
      // 线
      sk.lineStyle(2.6, C.ink, 1).polyline([
        { x: cx, y: cy - rh / 2 },
        { x: cx + 5, y: cy - rh / 2 - (cy - rh / 2 - Y - 2) * 0.5 },
        { x: cx + 3, y: Y + 2 },
      ]);
      shadowEllipse(g, cx, cy, rw, rh);
      body(sk, ellipsePts(cx, cy, rw / 2, rh / 2), F(C.metal));
      sk.lineStyle(1.8, C.ink, 1);
      sk.lineBetween(cx, cy - rh / 2 + 2, cx, cy - rh * 0.08);
      sk.lineBetween(cx - rw / 2 + 2, cy - rh * 0.08, cx + rw / 2 - 2, cy - rh * 0.08);
      sk.fillStyle(D.white, 1).fillRoundedRect(cx - 2.5, cy - rh * 0.36, 5, 9, 2);
      sk.lineStyle(1.2, C.ink, 1).strokeRoundedRect(cx - 2.5, cy - rh * 0.36, 5, 9, 2);
      break;
    }
    case 'palette': {
      const rw = W - 2 * m,
        rh = H - 2 * m;
      shadowEllipse(g, cx, cy, rw, rh);
      body(sk, ellipsePts(cx, cy, rw / 2, rh / 2), F(C.tapeTan));
      // 拇指孔：露出纸面
      sk.fillStyle(B.desk, 1).fillEllipse(cx + rw * 0.25, cy + rh * 0.18, rw * 0.16, rh * 0.18);
      sk.lineStyle(2, C.ink, 1).strokeEllipse(cx + rw * 0.25, cy + rh * 0.18, rw * 0.16, rh * 0.18);
      const blobs = [D.red, D.yellow, D.blue, D.green, D.purple, D.white];
      const rr = Math.min(rw, rh) * 0.11;
      blobs.forEach((c, i) => {
        const a = Math.PI * (0.85 + i * 0.25);
        const bx = cx + Math.cos(a) * rw * 0.32,
          by = cy + Math.sin(a) * rh * 0.3;
        sk.fillStyle(c, 1).fillCircle(bx, by, rr);
        sk.lineStyle(1.5, C.ink, 1).strokeCircle(bx, by, rr);
      });
      break;
    }
    case 'paint': {
      // 一排颜料管
      const n = Math.max(2, Math.round(W / 22));
      const tw = (W - 2 * m) / n;
      const cols = [D.red, D.blue, D.yellow, D.green, D.purple];
      for (let i = 0; i < n; i++) {
        const tx = X + m + i * tw + 2;
        const ty = Y + m + (i % 2) * 5;
        const th = H - 2 * m - 6;
        shadowRect(g, tx, ty, tw - 4, th);
        const tube = rrectPts(tx, ty, tw - 4, th, 4);
        sk.fillStyle(D.white, 1).fillPoints(tube);
        sk.fillStyle(cols[i % cols.length], 1).fillRect(tx + 1, ty + th * 0.35, tw - 6, th * 0.35);
        sk.fillStyle(F(C.slate), 1).fillRoundedRect(tx + (tw - 4) * 0.2, ty - 4, (tw - 4) * 0.6, 8, 2);
        sk.lineStyle(OUT, C.ink, 1).polyline(tube, true);
        sk.lineStyle(2, C.ink, 1).strokeRoundedRect(tx + (tw - 4) * 0.2, ty - 4, (tw - 4) * 0.6, 8, 2);
        // 挤出的颜料
        sk.fillStyle(cols[i % cols.length], 1).fillCircle(tx + (tw - 4) / 2, ty + th + 2, 3);
      }
      break;
    }
    case 'eraser': {
      // 粉蓝两色橡皮，沿长边摆放
      const hor = W >= H;
      const rx = X + m + 2,
        ry = Y + m + 4,
        rw = W - 2 * m - 4,
        rh = H - 2 * m - 8;
      shadowRect(g, rx, ry, rw, rh);
      const out = rrectPts(rx, ry, rw, rh, 6);
      sk.fillStyle(F(C.pink), 1).fillPoints(out);
      sk.fillStyle(F(C.blueCap), 1);
      if (hor) sk.fillRoundedRect(rx + rw * 0.58, ry + 1, rw * 0.42 - 1, rh - 2, 4);
      else sk.fillRoundedRect(rx + 1, ry + rh * 0.58, rw - 2, rh * 0.42 - 1, 4);
      sk.lineStyle(1.6, C.ink, 1);
      if (hor) sk.lineBetween(rx + rw * 0.58, ry + 1, rx + rw * 0.58, ry + rh - 1);
      else sk.lineBetween(rx + 1, ry + rh * 0.58, rx + rw - 1, ry + rh * 0.58);
      sk.lineStyle(OUT, C.ink, 1).polyline(out, true);
      sk.second(out, true, C.ink);
      // 擦过的碎屑
      g.fillStyle(F(C.pink), 1);
      g.fillCircle(rx - 2, ry + rh + 3, 1.6);
      g.fillCircle(rx + 6, ry + rh + 5, 1.2);
      break;
    }
    case 'pencilcup': {
      // 俯视：笔筒 + 几支笔的笔尾
      const r = Math.min(W, H) / 2 - m;
      shadowEllipse(g, cx, cy, r * 2 + 2, r * 2 + 2);
      body(sk, ellipsePts(cx, cy, r, r), F(C.slate));
      sk.fillStyle(C.ink, 1).fillCircle(cx, cy, r * 0.78);
      const tips = [D.yellow, D.red, D.blue, D.green, F(C.pink), D.purple];
      for (let i = 0; i < tips.length; i++) {
        const a = i * 1.1 + 0.3;
        const d = r * (i % 2 ? 0.45 : 0.2);
        const px = cx + Math.cos(a) * d,
          py = cy + Math.sin(a) * d;
        const pr = r * 0.2;
        sk.fillStyle(tips[i], 1).fillCircle(px, py, pr);
        sk.lineStyle(1.4, D.white, 0.9).strokeCircle(px, py, pr);
      }
      break;
    }
    case 'sticky': {
      // 一叠便利贴：底下两张错开，顶上一张翘角
      const s0 = Math.min(W, H) - 2 * m - 4;
      const cols2 = [F(C.pink), F(C.screen), 0xffefb3];
      for (let i = 0; i < 3; i++) {
        const ox = cx + (i - 1) * 3 - s0 / 2 + (W > H ? (i - 1) * (W - H) * 0.3 : 0);
        const oy = cy + (1 - i) * 2 - s0 / 2 + (H > W ? (i - 1) * (H - W) * 0.3 : 0);
        if (i === 0) shadowRect(g, ox, oy, s0, s0);
        if (i < 2) {
          sk.fillStyle(cols2[i], 1).fillRect(ox, oy, s0, s0);
          sk.lineStyle(OUT, C.ink, 1).strokeRect(ox, oy, s0, s0);
        } else {
          const k = s0 * 0.28;
          const pts = [
            { x: ox, y: oy },
            { x: ox + s0, y: oy },
            { x: ox + s0, y: oy + s0 - k },
            { x: ox + s0 - k, y: oy + s0 },
            { x: ox, y: oy + s0 },
          ];
          sk.fillStyle(cols2[i], 1).fillPoints(pts);
          // 手写线
          sk.lineStyle(1.5, C.ink, 0.55);
          for (let l = 0; l < 3; l++) sk.lineBetween(ox + 5, oy + 8 + l * 7, ox + s0 - 8 - l * 4, oy + 8 + l * 7);
          sk.lineStyle(OUT, C.ink, 1).polyline(pts, true);
          sk.fillStyle(D.yellow, 1).fillTriangle(ox + s0, oy + s0 - k, ox + s0 - k, oy + s0, ox + s0 - k, oy + s0 - k);
          sk.lineStyle(1.6, C.ink, 1).strokeTriangle(ox + s0, oy + s0 - k, ox + s0 - k, oy + s0, ox + s0 - k, oy + s0 - k);
        }
      }
      break;
    }
    case 'phone': {
      const hor = W > H;
      const rw = W - 2 * m - (hor ? 0 : 6),
        rh = H - 2 * m - (hor ? 6 : 0);
      const rx = cx - rw / 2,
        ry = cy - rh / 2;
      shadowRect(g, rx, ry, rw, rh);
      const out = rrectPts(rx, ry, rw, rh, 8);
      sk.fillStyle(C.ink, 1).fillPoints(out);
      // 屏幕：蓝灰铅笔色平涂 + 一道斜的反光线
      sk.fillStyle(0x788cb0, 1).fillRoundedRect(rx + 4, ry + 4, rw - 8, rh - 8, 5);
      sk.lineStyle(1.6, D.white, 0.8).lineBetween(rx + 8, ry + rh * 0.55, rx + rw * 0.45, ry + 8);
      // 一条通知
      sk.fillStyle(D.white, 1);
      if (hor) sk.fillRoundedRect(rx + rw * 0.55, ry + 8, rw * 0.35, 8, 3);
      else sk.fillRoundedRect(rx + 8, ry + rh * 0.35, rw - 16, 8, 3);
      sk.lineStyle(OUT, C.ink, 1).polyline(out, true);
      sk.second(out, true, C.ink);
      break;
    }
    case 'ruler': {
      const hor = W >= H;
      const t = Math.min(W, H) - 2 * m - 10;
      const rx = hor ? X + m : cx - t / 2,
        ry = hor ? cy - t / 2 : Y + m;
      const rw = hor ? W - 2 * m : t,
        rh = hor ? t : H - 2 * m;
      shadowRect(g, rx, ry, rw, rh);
      const out = rrectPts(rx, ry, rw, rh, 3);
      sk.fillStyle(F(C.ruler), 1).fillPoints(out);
      // 刻度（印刷的，直线）
      g.lineStyle(1.2, C.ink, 0.85);
      const L = hor ? rw : rh;
      for (let i = 1; i * 6 < L - 2; i++) {
        const tl = i % 5 === 0 ? 9 : 5;
        if (hor) g.lineBetween(rx + i * 6, ry + 1, rx + i * 6, ry + tl);
        else g.lineBetween(rx + 1, ry + i * 6, rx + tl, ry + i * 6);
      }
      sk.lineStyle(OUT, C.ink, 1).polyline(out, true);
      sk.second(out, true, C.ink);
      break;
    }
    case 'tape': {
      // 胶带卷：米色圆环 + 露出纸面的中心孔
      const r = Math.min(W, H) / 2 - m;
      shadowEllipse(g, cx, cy, r * 2, r * 2);
      // 拉出来的一截
      sk.fillStyle(F(C.tapeTan), 1).fillRect(cx + r * 0.6, cy + r * 0.55, r * 0.7, r * 0.3);
      sk.lineStyle(1.8, C.ink, 1).strokeRect(cx + r * 0.6, cy + r * 0.55, r * 0.7, r * 0.3);
      body(sk, ellipsePts(cx, cy, r, r), F(C.tapeTan));
      sk.lineStyle(1.1, C.ink, 0.45).strokeCircle(cx, cy, r * 0.76);
      sk.fillStyle(D.white, 1).fillCircle(cx, cy, r * 0.52);
      sk.lineStyle(2, C.ink, 1).strokeCircle(cx, cy, r * 0.52);
      sk.fillStyle(B.desk, 1).fillCircle(cx, cy, r * 0.4);
      sk.lineStyle(1.5, C.ink, 1).strokeCircle(cx, cy, r * 0.4);
      break;
    }
    case 'stapler': {
      // 桌上的大订书机（俯视）：底座 + 上盖 + 金属压板
      const hor = W >= H;
      const t = Math.min(W, H) - 2 * m - 6;
      const rx = hor ? X + m : cx - t / 2,
        ry = hor ? cy - t / 2 : Y + m;
      const rw = hor ? W - 2 * m : t,
        rh = hor ? t : H - 2 * m;
      shadowRect(g, rx, ry, rw, rh);
      body(sk, rrectPts(rx, ry, rw, rh, Math.min(t / 2, 10)), F(C.slate));
      const ix = hor ? rx + 4 : rx + 3,
        iy = hor ? ry + 3 : ry + 4;
      const iw = hor ? rw * 0.78 : rw - 6,
        ih = hor ? rh - 6 : rh * 0.78;
      sk.fillStyle(F(C.bookRed), 1).fillRoundedRect(ix, iy, iw, ih, Math.min(t / 2 - 3, 8));
      sk.fillStyle(F(C.metal), 1);
      if (hor) sk.fillRect(ix + iw - 10, iy + 3, 6, ih - 6);
      else sk.fillRect(ix + 3, iy + ih - 10, iw - 6, 6);
      sk.lineStyle(2, C.ink, 1).strokeRoundedRect(ix, iy, iw, ih, Math.min(t / 2 - 3, 8));
      break;
    }
    case 'clip': {
      // 长尾夹：黑色梯形夹身 + 两个银色把手
      const s0 = Math.min(W, H) - 2 * m - 8;
      const bx = cx - s0 / 2,
        by = cy - s0 * 0.25;
      shadowRect(g, bx, by, s0, s0 * 0.55);
      sk.lineStyle(2.6, 0x788cb0, 1);
      sk.polyline([
        { x: bx + s0 * 0.2, y: by },
        { x: bx + s0 * 0.1, y: by - s0 * 0.4 },
        { x: bx + s0 * 0.45, y: by - s0 * 0.4 },
        { x: bx + s0 * 0.4, y: by },
      ]);
      sk.polyline([
        { x: bx + s0 * 0.8, y: by },
        { x: bx + s0 * 0.9, y: by - s0 * 0.4 },
        { x: bx + s0 * 0.55, y: by - s0 * 0.4 },
        { x: bx + s0 * 0.6, y: by },
      ]);
      const pts = [
        { x: bx + s0 * 0.12, y: by },
        { x: bx + s0 * 0.88, y: by },
        { x: bx + s0, y: by + s0 * 0.55 },
        { x: bx, y: by + s0 * 0.55 },
      ];
      sk.fillStyle(C.ink, 1).fillPoints(pts);
      sk.lineStyle(OUT, C.ink, 1).polyline(pts, true);
      sk.lineStyle(1.5, D.white, 0.8).lineBetween(bx + s0 * 0.22, by + 5, bx + s0 * 0.68, by + 5);
      break;
    }
  }
}
