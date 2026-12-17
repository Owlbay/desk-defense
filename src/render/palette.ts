import type { EnemyId, TowerId } from '../core/types';

/** 调色板（文档 06 §2；墨色 / 危险 / 增益按 specs/doodle-ui/spec.md §3），全部为 0xRRGGBB 数值 */
export const C = {
  desk: 0xe8d5b5,
  deskDark: 0xd4bc94,
  ink: 0x26262f,
  paper: 0xfbf8f1,
  white: 0xffffff,
  t2Base: 0x6b5b4e,
  teal: 0x2a9d8f,
  gold: 0xd4a82c,
  goldLight: 0xf5d76e,
  goldDark: 0x9c7a1c,
  cyan: 0x4fd1c5,
  magenta: 0xd53f8c,
  bookRed: 0xb23a48,
  bookPage: 0xf2e3c6,
  pencil: 0xf2c14e,
  wood: 0xe07a5f,
  lead: 0x4a4a4a,
  pink: 0xf28aa0,
  steel: 0x5c6b7a,
  metal: 0xa0aec0,
  glue: 0xf4f1e8,
  blueCap: 0x6fa8dc,
  lamp: 0xf29e4c,
  lampLight: 0xffe8a3,
  slate: 0x4a5568,
  ruler: 0x9bd1e5,
  penBlue: 0x2e4a7d,
  screen: 0x9ae6b4,
  piggy: 0xf6a6b2,
  swatter: 0x7bc67e,
  netString: 0xf4ead2,
  inkBlue: 0x2b3a67,
  alarmRed: 0xe63946,
  coffee: 0x6f4e37,
  whiteoutBlue: 0x4fa3e0,
  tapeTan: 0xc8b68e,
  good: 0x35c98a,
  bad: 0xff5a5f,
} as const;

/** 涂鸦风强调色（spec §3，浅色 / 深色通用：物件本身的颜色不随主题变，只有纸面和纸面上的标记变） */
export const D = {
  yellow: 0xffc933,
  red: 0xff5a5f,
  blue: 0x4d8dff,
  green: 0x35c98a,
  purple: 0x9b6bff,
  orange: 0xff9838,
  margin: 0xff8c96,
  white: 0xffffff,
} as const;

/**
 * 棋盘主题色：纸面本身和直接画在纸面上的标记（格线、路径、范围圈、飘字描边…）随浅色 / 深色主题变化。
 * 塔、敌人、杂物等「物件」的颜色（上面的 C）不变。
 * B 是同一个对象，切换主题时就地改值；所以绘制代码要在画的时候读 B.xxx，不要把值存起来。
 * 取值见 specs/doodle-ui/spec.md §3。
 */
export type BoardTheme = 'light' | 'dark';

export interface BoardPalette {
  /** 纸面 */
  desk: number;
  /** 凹下去的格子（未开放的入口等） */
  paper2: number;
  /** 铅笔灰：次要线、空地上的装饰涂鸦 */
  grain: number;
  /** 棋盘格线 */
  grid: number;
  /** 棋盘墨线框 */
  edge: number;
  /** 排线阴影的颜色与浓度倍数 */
  shadow: number;
  shadowK: number;
  /** 未开放入口的叉 */
  pit: number;
  /** 直接画在纸面上的墨线（路径勾边、箭头、内圈范围、组合连线的底线…） */
  line: number;
  /** 路径纸带：底色与排线 */
  pathFill: number;
  pathHatch: number;
  /** 选中 / 射程（蓝）、可放置（绿）、不可放置（红）：与纸面、路径纸带的对比度都不低于 3:1 */
  select: number;
  ok: number;
  bad: number;
  /** 飘字 / 棋盘文字的深色描边 */
  textStroke: number;
  /** 红笔批注（伤害数字）的描边：比纸面亮一档的白 */
  textHalo: number;
  /** 画在纸面上的说明小字 */
  textInk: number;
  /** 标签 / 便签纸的底色：比纸面亮一档 */
  tag: number;
  /** 高亮整条进攻路线（玩家悬停 / 选中出生点）的折线色 */
  route: number;
  /** 路线折线 / 航点下面垫的一层衬底（保证在纸带排线上看得清） */
  routeHalo: number;
}

/** 方格草稿纸 */
const BOARD_LIGHT: BoardPalette = {
  desk: 0xfdfcf7,
  paper2: 0xf4f1e6,
  grain: 0x8e9bb3,
  grid: 0xb4c8e2,
  edge: 0x26262f,
  shadow: 0x26262f,
  shadowK: 1,
  pit: 0x8e9bb3,
  line: 0x26262f,
  pathFill: 0xfbf1d6,
  pathHatch: 0xc9b98f,
  // spec 的蓝 / 绿 / 红直接画在白纸上对比度不到 3:1（2.84 / 1.87 / 2.54），浅色纸面用同色相压深的一档
  select: 0x2f6fe6,
  ok: 0x12905a,
  bad: 0xe5383f,
  textStroke: 0x26262f,
  textHalo: 0xffffff,
  textInk: 0x26262f,
  tag: 0xffffff,
  route: 0x2f6fe6,
  routeHalo: 0xfdfcf7,
};

/**
 * 深色主题 = 台灯下的纸：压暗的暖色纸面，墨线仍是深色墨线（和 styles/tokens.css 的深色块一致）。
 * 标记色按浅色主题同样的办法压深：蓝 / 绿 / 红在纸面 #e9e1cd 上是 4.04 / 3.50 / 3.56，在路径纸带上是 3.70 / 3.20 / 3.26。
 */
const BOARD_DARK: BoardPalette = {
  desk: 0xe9e1cd,
  paper2: 0xddd4bd,
  grain: 0x85878c,
  grid: 0xc2b89e,
  edge: 0x2a2622,
  shadow: 0x2a2622,
  shadowK: 1,
  pit: 0x85878c,
  line: 0x2a2622,
  pathFill: 0xe7d7b2,
  pathHatch: 0xb9a577,
  select: 0x2d68cf,
  ok: 0x118751,
  bad: 0xda3439,
  textStroke: 0x2a2622,
  textHalo: 0xfbf6ea,
  textInk: 0x2a2622,
  tag: 0xf5efe0,
  route: 0x2d68cf,
  routeHalo: 0xe9e1cd,
};

export const B: BoardPalette = { ...BOARD_LIGHT };

let boardTheme: BoardTheme = 'light';
const boardThemeSubs = new Set<(t: BoardTheme) => void>();

export function getBoardTheme(): BoardTheme {
  return boardTheme;
}

/** 切换棋盘主题（由 src/ui/theme.ts 调用）；已挂载的棋盘会重画桌面 */
export function setBoardTheme(t: BoardTheme): void {
  if (t === boardTheme) return;
  boardTheme = t;
  Object.assign(B, t === 'dark' ? BOARD_DARK : BOARD_LIGHT);
  for (const fn of [...boardThemeSubs]) fn(t);
}

export function onBoardTheme(fn: (t: BoardTheme) => void): () => void {
  boardThemeSubs.add(fn);
  return () => boardThemeSubs.delete(fn);
}

export const ENEMY_COLOR: Record<EnemyId, number> = {
  crumb: 0xf497b6,
  crumbmini: 0xf497b6,
  inkdot: 0x2b3a67,
  paperclip: 0xa0aec0,
  plane: 0xffffff,
  paperball: 0xedede6,
  sticky: 0xfce38a,
  rubberband: 0xe8833a,
  whiteout: 0xf7f7f7,
  ant: 0x3a2e2e,
  invisink: 0x6c5b7b,
  tape: 0xc8b68e,
  moth: 0xb7a99a,
  goldbag: 0xf2c14e,
  boss_coffee: 0x6f4e37,
  boss_coffee_small: 0x6f4e37,
  boss_shredder: 0x4a4a4a,
  boss_inkbottle: 0x1f2a44,
  boss_alarm: 0xe63946,
};

export const TOWER_COLOR: Record<TowerId, number> = {
  wall: 0xb23a48,
  pencil: 0xf2c14e,
  stapler: 0x5c6b7a,
  glue: 0xf4f1e8,
  lamp: 0xf29e4c,
  compass: 0x8e9aaf,
  eraser: 0xf28aa0,
  ruler: 0x9bd1e5,
  pen: 0x2e4a7d,
  calculator: 0x4a5568,
  piggy: 0xf6a6b2,
  swatter: 0x7bc67e,
};

export const FONT = '"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif';

/** 手写体兜底（与 docs/design/doodle-preview.html 的 --hand 相同），后面接正文字体 */
const HAND_FALLBACK = `"Hannotate SC","HanziPen SC","Kaiti SC","KaiTi",${FONT}`;
let handCache = '';

/**
 * 棋盘上的手写体（数字、飘字、标签）：优先用界面的 CSS 变量 --font-hand（spec §2），
 * 没定义时退回样张里的那组字体。第一次调用时读取一次。
 */
export function handFont(): string {
  if (handCache) return handCache;
  let v = '';
  try {
    if (typeof document !== 'undefined') v = getComputedStyle(document.documentElement).getPropertyValue('--font-hand').trim();
  } catch {
    v = '';
  }
  // Phaser 用画布的 font 简写拼字体，变量里若带 var() 之类解析不了的内容就不用
  handCache = v && !/var\(|[;{}]/.test(v) ? v : HAND_FALLBACK;
  return handCache;
}

export function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}
