import { CELL_PX, GRID_COLS, GRID_ROWS } from '../core/types';

export const CELL = CELL_PX;
export const BOARD_W = GRID_COLS * CELL_PX;
export const BOARD_H = GRID_ROWS * CELL_PX;

/**
 * 棋盘四周留给墨线框和排线阴影的空白（逻辑像素）：左 / 上只有线框，右 / 下还有外侧排线阴影。
 * 画布按「棋盘 + 留白」等比缩放，镜头对准这个范围的中心。
 */
export const PAD_L = 5;
export const PAD_T = 5;
export const PAD_R = 13;
export const PAD_B = 14;
export const VIEW_W = BOARD_W + PAD_L + PAD_R;
export const VIEW_H = BOARD_H + PAD_T + PAD_B;
export const VIEW_CX = BOARD_W / 2 + (PAD_R - PAD_L) / 2;
export const VIEW_CY = BOARD_H / 2 + (PAD_B - PAD_T) / 2;

/** 画布（CSS 像素，宽 w 高 h）里棋盘的缩放：每个逻辑像素占多少 CSS 像素 */
export const boardScaleFor = (w: number, h: number): number => Math.min(w / VIEW_W, h / VIEW_H);

/**
 * 棋盘在画布里的实际位置（CSS 像素，相对画布左上角）：格 (0,0) 左上角在 (ox, oy)，每格 cell 像素。
 * 界面层把格坐标换成页面坐标时用它（画布按「棋盘 + 留白」缩放并居中，不是铺满容器）。
 * w / h 传容器的宽高（与 Board 一样向下取整）。
 */
export function boardRectIn(w: number, h: number): { ox: number; oy: number; cell: number } {
  const cw = Math.max(1, Math.floor(w));
  const ch = Math.max(1, Math.floor(h));
  const s = boardScaleFor(cw, ch);
  return { ox: cw / 2 - VIEW_CX * s, oy: ch / 2 - VIEW_CY * s, cell: CELL * s };
}

/** 渲染层级 */
export const DEPTH = {
  bg: 0,
  inputUnder: 4,
  zone: 6,
  fieldUnder: 7, // 出生点高亮、事件预警底色
  under: 8,
  box: 9.5, // 精英环、定身胶团等脚下标记
  tower: 10, // + cy * 0.01
  ghost: 18,
  ground: 20,
  proj: 30,
  air: 34,
  pickup: 36, // 硬币 / 补给箱（在敌人之上，便于点击）
  over: 40, // 血条、状态
  overIcons: 41,
  fieldTop: 48, // 事件覆盖（Zzz、预警框）
  fx: 50,
  inputOver: 55,
  text: 60,
  tint: 65,
  loading: 80,
} as const;

/** 格坐标（浮点）→ 逻辑像素 */
export const px = (c: number): number => c * CELL;

export type Quality = 'high' | 'low';
