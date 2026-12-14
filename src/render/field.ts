import Phaser from 'phaser';

import type { EnemyId, GameEvent, Obstacle, PickupState, RandomEventState, WorldState } from '../core/types';
import { ui } from '../game/UiStore';
import { cellBounds } from './background';
import type { RenderCtx } from './ctx';
import { hatchEllipse } from './doodle';
import { enemyAsset } from './enemies';
import { BOARD_H, BOARD_W, CELL, DEPTH } from './layout';
import { B, C, handFont, hex } from './palette';
import { PartSet } from './parts';
import { dashed } from './towers';

/**
 * 动态战场（文档 09）的棋盘表现：
 *  - 下一波预告：对应出生点高亮，旁边显示将要出来的敌人小图标
 *  - 随机事件：预警框 + 倒计时、持续效果（风扇、起风、午休、作业检查、跳闸…）
 *  - 掉落物：硬币 / 补给箱（上下浮动、快过期时闪烁、收集时飞向左上角）
 *  - 地形变化：书本倒下的下落动画、杂物挪动的扬尘
 *  - 自动开波 3/2/1 秒的桌沿脉冲；神话能力的全局效果（白昼、金库锁门）
 */

interface Flyer {
  x: number;
  y: number;
  t: number;
  max: number;
  delay: number;
}

const COIN_TARGET = { x: 14, y: 12 };

/** 小敌人图标（预告） */
class MiniIcon {
  root: Phaser.GameObjects.Container;
  parts: PartSet;
  label: Phaser.GameObjects.Text;
  used = false;
  constructor(scene: Phaser.Scene, depth: number, res: number) {
    this.root = scene.add.container(0, 0).setDepth(depth).setVisible(false);
    this.parts = new PartSet(scene, this.root);
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: handFont(),
        fontSize: '10px',
        fontStyle: 'bold',
        color: hex(C.paper),
        stroke: hex(C.ink),
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5)
      .setDepth(depth + 0.05)
      .setVisible(false)
      .setResolution(res);
  }
  destroy(): void {
    this.parts.destroy();
    this.root.destroy();
    this.label.destroy();
  }
}

export class FieldLayer {
  private under: Phaser.GameObjects.Graphics;
  private boxG: Phaser.GameObjects.Graphics;
  private top: Phaser.GameObjects.Graphics;
  private pickG: Phaser.GameObjects.Graphics;
  private badgeG: Phaser.GameObjects.Graphics;
  private first = true;
  private texts: Phaser.GameObjects.Text[] = [];
  private textN = 0;
  private icons: MiniIcon[] = [];
  private iconN = 0;
  private stampIcons = new Map<string, MiniIcon>();
  private coins: Flyer[] = [];
  /** 暂不画进背景的障碍物（目前总是空的） */
  readonly hiddenObstacles = new Set<string>();
  private pickupBorn = new Map<number, number>();
  private pickupSeen = new Set<number>();
  private edgePulse = { t: 99, sec: 0 };
  /** 漏怪：出口纸页翻动 + 红色脉冲的进度（秒） */
  private leakT = 99;
  private leakBig = false;
  private startedFx = new Set<number>();
  private resolution = 1;
  /** 神话能力的全局效果（state.time 截止） */
  daylightUntil = 0;
  vaultUntil = 0;

  constructor(private ctx: RenderCtx) {
    const sc = ctx.scene;
    this.under = sc.add.graphics().setDepth(DEPTH.fieldUnder);
    this.boxG = sc.add.graphics().setDepth(DEPTH.box);
    this.pickG = sc.add.graphics().setDepth(DEPTH.pickup);
    this.badgeG = sc.add.graphics().setDepth(DEPTH.over);
    this.top = sc.add.graphics().setDepth(DEPTH.fieldTop);
  }

  setResolution(r: number): void {
    this.resolution = r;
    for (const t of this.texts) t.setResolution(r);
    for (const i of this.icons) i.label.setResolution(r);
  }

  // ───────────── 查询（输入用） ─────────────

  /** pos 为格坐标（浮点）；返回半径内最近的掉落物 */
  pickupAt(pos: { x: number; y: number }, radius: number): PickupState | null {
    const st = this.ctx.session.world.state;
    if (!st.pickups) return null;
    let best: PickupState | null = null,
      bd = radius;
    for (const p of st.pickups) {
      if (p.until <= st.time) continue;
      const d = Math.hypot(p.x - pos.x, p.y - pos.y);
      if (d <= bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** n 枚硬币从 (x,y)（像素）飞向左上角的金币栏 */
  flyCoins(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++)
      this.coins.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8, t: 0, max: 0.55 + i * 0.03, delay: i * 0.06 });
  }

  // ───────────── 事件 ─────────────

  /** 敌人漏过出口：纸页翻动、红色脉冲、飞出几张纸片 */
  /** lost：这一次扣掉的生命 */
  onLeak(lost: number): void {
    this.leakT = 0;
    this.leakBig = lost > 1;
    const st = this.ctx.session.world.state;
    const fx = this.ctx.fx;
    for (const e of st.grid.exits) {
      fx.cell(e.x * CELL, e.y * CELL, CELL, CELL, C.bad, 0.5, 0.45);
      if (lost > 0) fx.confettiOf((e.x + 0.5) * CELL, (e.y + 0.4) * CELL, C.bookPage, 3);
    }
  }

  handle(ev: GameEvent): void {
    const fx = this.ctx.fx;
    const P = (v: number) => v * CELL;
    switch (ev.type) {
      case 'pickup': {
        const x = P(ev.x),
          y = P(ev.y);
        if (ev.phase === 'spawn') {
          this.pickupBorn.set(ev.uid, this.ctx.vtime);
          fx.ring(x, y, 2, 18, ev.kind === 'coin' ? C.goldLight : C.wood, 0.35, 2);
        } else if (ev.phase === 'collect') {
          if (ev.kind === 'coin') {
            this.flyCoins(x, y, Math.max(1, Math.min(5, Math.ceil((ev.value ?? 5) / 5))));
            if (ev.value) fx.text(x, y - 12, `+${Math.round(ev.value)}`, 'gold');
            fx.sparkle(x, y, C.goldLight, 5, 14);
          } else {
            // 补给箱：箱盖弹开 + 纸屑
            fx.shatter(x, y, C.wood, 7, 5);
            fx.confetti(x, y - 4, this.ctx.quality === 'low' ? 8 : 16);
            fx.ring(x, y, 4, 30, C.goldLight, 0.4, 3, true);
          }
          this.pickupBorn.delete(ev.uid);
        } else {
          fx.dust(x, y + 4, 10, C.paper);
          this.pickupBorn.delete(ev.uid);
        }
        break;
      }
      case 'autoWave':
        this.edgePulse = { t: 0, sec: ev.secondsLeft };
        break;
      case 'randomEvent':
        if (ev.phase === 'start') this.eventStart(ev);
        else if (ev.phase === 'warn' && ev.area) {
          const a = ev.area;
          fx.cell(P(a.x), P(a.y), P(a.w), P(a.h), C.bad, 0.5, 0.35);
        }
        break;
      default:
        break;
    }
  }

  private eventStart(ev: Extract<GameEvent, { type: 'randomEvent' }>): void {
    if (this.startedFx.has(ev.uid)) return;
    this.startedFx.add(ev.uid);
    if (this.startedFx.size > 64) this.startedFx.clear();
    const fx = this.ctx.fx;
    const st = this.ctx.session.world.state;
    const P = (v: number) => v * CELL;
    const low = this.ctx.quality === 'low';
    const areaC = ev.area ? { x: P(ev.area.x + ev.area.w / 2), y: P(ev.area.y + ev.area.h / 2) } : null;
    switch (ev.id) {
      case 'nap':
        for (const e of st.enemies) if (!e.flying) fx.text(P(e.x), P(e.y) - 14, 'z', 'info');
        break;
      case 'coffee_spill':
        if (areaC) {
          const r = ev.area ? P(Math.max(ev.area.w, ev.area.h)) * 0.5 : CELL * 1.5;
          fx.ring(areaC.x, areaC.y, r * 0.2, r, C.coffee, 0.5, 8);
          fx.shatter(areaC.x, areaC.y, C.coffee, 10, 4);
          fx.disc(areaC.x, areaC.y, r, C.coffee, 0.5, false, 0.35);
        }
        break;
      case 'reinforce':
        if (st.spawners)
          for (const sp of st.spawners) {
            if (!sp.active) continue;
            const b = cellBounds(sp.cells);
            fx.ring(P(b.x + b.w / 2), P(b.y + b.h / 2), 4, CELL * 1.2, C.bad, 0.5, 4);
          }
        break;
      case 'lamp_outage':
        for (const t of st.towers.values()) if (t.id === 'lamp') fx.shatter(P(t.cx + 0.5), P(t.cy + 0.3), C.lampLight, 3, 3);
        break;
      // ── 怪物类事件 ──
      case 'shield_supply': {
        let n = 0;
        for (const e of st.enemies) {
          if (e.hidden || n++ > (low ? 12 : 30)) continue;
          fx.ring(P(e.x), P(e.y), CELL * 0.7, 6, C.cyan, 0.45, 3, true);
          if (!low) fx.sparkle(P(e.x), P(e.y) - 4, C.cyan, 2, 10);
        }
        break;
      }
      case 'goldbag':
        if (areaC) {
          const col = ev.id === 'goldbag' ? C.goldLight : C.whiteoutBlue;
          fx.ring(areaC.x, areaC.y, 4, CELL * 1.3, col, 0.55, 4, ev.id === 'goldbag');
          if (ev.id === 'goldbag') fx.sparkle(areaC.x, areaC.y - 6, C.goldLight, low ? 6 : 12, 26);
          else fx.plus(areaC.x, areaC.y - 10, C.whiteoutBlue);
        }
        break;
      case 'frenzy': {
        let n = 0;
        for (const e of st.enemies) {
          if (e.hidden || n++ > (low ? 12 : 30)) continue;
          fx.ring(P(e.x), P(e.y), 4, CELL * 0.55, C.alarmRed, 0.35, 3);
        }
        break;
      }
      case 'bounty':
        for (let i = 0; i < (low ? 5 : 12); i++) fx.sparkle(Math.random() * BOARD_W, Math.random() * BOARD_H, C.goldLight, 2, 12);
        fx.ring(BOARD_W / 2, BOARD_H / 2, 10, BOARD_H * 0.55, C.gold, 0.6, 4, true);
        break;
      default:
        break;
    }
  }

  /** 地形差异（由 Board 在背景重画前调用）：增减的杂物扬尘 */
  terrainDiff(added: Obstacle[], removed: Obstacle[]): void {
    const fx = this.ctx.fx;
    for (const o of removed) fx.dust((o.x + o.w / 2) * CELL, (o.y + o.h / 2) * CELL, Math.max(o.w, o.h) * CELL * 0.4, C.deskDark);
    for (const o of added) {
      const x = (o.x + o.w / 2) * CELL,
        y = (o.y + o.h / 2) * CELL;
      fx.dust(x, y, Math.max(o.w, o.h) * CELL * 0.45, C.paper);
      fx.ring(x, y, 4, Math.max(o.w, o.h) * CELL * 0.7, C.deskDark, 0.35, 3);
    }
  }

  // ───────────── 每帧 ─────────────

  sync(): void {
    const ctx = this.ctx;
    const st = ctx.session.world.state;
    const now = st.time;
    const rdt = ctx.rdt;
    const ug = this.under,
      bg = this.boxG,
      tg = this.top,
      pg = this.pickG;
    ug.clear();
    bg.clear();
    tg.clear();
    pg.clear();
    this.badgeG.clear();
    this.textN = 0;
    this.iconN = 0;
    for (const m of this.stampIcons.values()) m.used = false;

    this.drawSpawnerPreview(st);
    this.drawEvents(st);
    this.drawPickups(st);
    this.drawCoins(rdt);
    this.drawGlobal(st, now);
    this.drawEdgePulse(rdt);
    this.drawLeak(st, rdt);

    // 回收未使用的文字 / 图标
    for (let i = this.textN; i < this.texts.length; i++) if (this.texts[i].visible) this.texts[i].setVisible(false);
    for (let i = this.iconN; i < this.icons.length; i++) {
      const m = this.icons[i];
      if (m.root.visible) m.root.setVisible(false);
      if (m.label.visible) m.label.setVisible(false);
    }
    for (const [id, m] of this.stampIcons) {
      if (m.used) continue;
      m.destroy();
      this.stampIcons.delete(id);
    }
    this.first = false;
  }

  private text(x: number, y: number, str: string, color: number, size = 14, stroke: number = B.textStroke): void {
    let t = this.texts[this.textN];
    if (!t) {
      t = this.ctx.scene.add
        .text(0, 0, '', { fontFamily: handFont(), fontSize: '14px', fontStyle: 'bold' })
        .setOrigin(0.5)
        .setDepth(DEPTH.text - 2);
      t.setResolution(this.resolution);
      this.texts.push(t);
    }
    this.textN++;
    const key = `${str}|${color}|${size}|${stroke}`;
    if (t.getData('k') !== key) {
      t.setData('k', key);
      t.setStyle({
        fontFamily: handFont(),
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color: hex(color),
        stroke: hex(stroke),
        strokeThickness: 4,
      });
      t.setText(str);
    }
    t.setPosition(x, y).setVisible(true);
  }

  private icon(enemy: EnemyId, x: number, y: number, size: number, label: string, alpha = 1): void {
    if (!this.ctx.atlas.ready) return;
    let m = this.icons[this.iconN];
    if (!m) {
      m = new MiniIcon(this.ctx.scene, DEPTH.over + 0.2, this.resolution);
      this.icons.push(m);
    }
    this.iconN++;
    const { asset, mul } = enemyAsset(enemy);
    m.parts.bind(this.ctx.atlas, asset, mul * size);
    m.root.setPosition(x, y).setVisible(true).setAlpha(alpha);
    if (label) {
      if (m.label.text !== label) m.label.setText(label);
      m.label
        .setPosition(x + CELL * size * 0.32, y + CELL * size * 0.28)
        .setVisible(true)
        .setAlpha(alpha);
    } else m.label.setVisible(false);
  }

  /** 下一波：用到的出生点高亮 + 将要出来的敌人小图标 */
  private drawSpawnerPreview(st: WorldState): void {
    if (!st.spawners || !st.spawners.length) return;
    const show = st.phase === 'build' || (st.autoWave && st.autoWave.nextAt !== null);
    const groups = st.nextWave?.groups ?? [];
    const rt = performance.now() / 1000;
    // 出生点「呼吸」：慢吸慢呼；自动开波只剩 3 秒时越来越急
    const left = st.autoWave?.nextAt != null ? st.autoWave.nextAt - st.time : 99;
    const period = left < 3 ? 0.55 : 1.9;
    const bph = this.ctx.reduced ? 0.6 : (rt / period) % 1;
    const breath = this.ctx.reduced ? 0.6 : 0.5 - 0.5 * Math.cos(bph * Math.PI * 2);
    const g = this.under;
    for (const sp of st.spawners) {
      const b = cellBounds(sp.cells);
      const X = b.x * CELL,
        Y = b.y * CELL,
        W = b.w * CELL,
        H = b.h * CELL;
      if (!show || !sp.active) continue;
      const mine = groups.filter((q) => q.spawner === sp.id || q.spawner === '*');
      if (!mine.length) continue;
      // 出生点亮起
      const grow = breath * 2.5;
      g.fillStyle(C.bad, 0.08 + 0.14 * breath);
      g.fillRoundedRect(X + 2 - grow, Y + 2 - grow, W - 4 + grow * 2, H - 4 + grow * 2, 8);
      g.lineStyle(2.5, C.bad, 0.4 + 0.45 * breath);
      g.strokeRoundedRect(X + 2 - grow, Y + 2 - grow, W - 4 + grow * 2, H - 4 + grow * 2, 8);
      if (!this.ctx.reduced) {
        // 每次呼气向外吐出一圈淡淡的环
        const o = 3 + bph * 10;
        g.lineStyle(2, C.bad, 0.3 * (1 - bph));
        g.strokeRoundedRect(X - o, Y - o, W + o * 2, H + o * 2, 8 + o * 0.5);
      }
      // 图标放在出生点自身的格子上（这些格子不能建塔），不再画到相邻的可建造格上——
      // 之前画在入口内侧一格，会和建在那里的塔互相遮挡（见玩家反馈截图）。
      // 沿出生点的长边排开；放不下的用「+N」收尾。
      const horizontal = b.w >= b.h;
      const span = horizontal ? b.w : b.h; // 可用长度（格）
      const step = 0.9; // 图标间距（格）：图标 + 下方数量标签互不重叠
      const cap = Math.max(1, Math.floor((span - 0.1) / step));
      const n = Math.min(cap, mine.length);
      const more = mine.length - n;
      const slots = n + (more > 0 ? 1 : 0);
      const ox0 = horizontal ? b.x + b.w / 2 - ((slots - 1) * step) / 2 : b.x + b.w / 2;
      const oy0 = horizontal ? b.y + b.h / 2 - 0.08 : b.y + b.h / 2 - ((slots - 1) * step) / 2;
      const at = (i: number): { x: number; y: number } => ({
        x: (horizontal ? ox0 + step * i : ox0) * CELL,
        y: (horizontal ? oy0 : oy0 + step * i) * CELL,
      });
      const bg = this.badgeG;
      // 一条底板把同一出生点的图标收在一起，读起来像一个整体
      const p0 = at(0),
        p1 = at(slots - 1);
      // 白底 + 墨线的小标签（在纸面和路径纸带上都看得清）
      bg.fillStyle(C.white, 0.95);
      bg.fillRoundedRect(Math.min(p0.x, p1.x) - 15, Math.min(p0.y, p1.y) - 15, Math.abs(p1.x - p0.x) + 30, Math.abs(p1.y - p0.y) + 30, 14);
      bg.lineStyle(1.8, C.ink, 0.9);
      bg.strokeRoundedRect(
        Math.min(p0.x, p1.x) - 15,
        Math.min(p0.y, p1.y) - 15,
        Math.abs(p1.x - p0.x) + 30,
        Math.abs(p1.y - p0.y) + 30,
        14,
      );
      for (let i = 0; i < n; i++) {
        const q = mine[i];
        const { x, y } = at(i);
        bg.lineStyle(2, q.elite > 0 ? C.gold : C.bad, 0.95);
        bg.strokeCircle(x, y, 12);
        const cnt = q.spawner === '*' ? Math.ceil(q.count / Math.max(1, st.spawners.filter((s) => s.active).length)) : q.count;
        this.icon(q.enemy, x, y, 0.4, `×${cnt}`, 0.95);
      }
      if (more > 0) {
        const { x, y } = at(n);
        this.text(x, y, `+${more}`, C.ink, 12);
      }
    }
  }

  private drawEvents(st: WorldState): void {
    const evs = st.events;
    if (!evs || !evs.length) return;
    const now = st.time;
    const rt = performance.now() / 1000;
    const vt = this.ctx.vtime;
    const low = this.ctx.quality === 'low';
    const tg = this.top;
    for (const e of evs) {
      if (e.phase === 'warn') {
        if (e.area) this.warnArea(e, now, rt);
        continue;
      }
      if (e.phase !== 'active' || e.endsAt <= now) continue;
      const fade = Math.min(1, (e.endsAt - now) / 0.6, (now - e.startsAt) / 0.4 + 0.2);
      switch (e.id) {
        case 'nap': {
          // 地面敌人头顶的 Zzz
          let n = 0;
          for (const en of st.enemies) {
            if (en.flying || n++ > (low ? 15 : 40)) continue;
            const ph = (vt * 0.8 + en.uid * 0.29) % 1;
            const x = en.x * CELL + 6 + ph * 6,
              y = en.y * CELL - 14 - ph * 14;
            const s = 3 + ph * 2.5;
            const a = fade * (ph < 0.2 ? ph / 0.2 : 1 - (ph - 0.2) / 0.8);
            zGlyph(tg, x, y, s, a);
            if (!low) zGlyph(tg, x + s * 1.6, y - s * 1.8, s * 0.7, a * 0.8);
          }
          break;
        }
        case 'coffee_spill': {
          if (!e.area || st.zones.some((z) => z.kind === 'coffee')) break;
          const a = e.area;
          const X = a.x * CELL,
            Y = a.y * CELL;
          this.under.fillStyle(C.coffee, 0.4 * fade);
          this.under.fillRoundedRect(X + 3, Y + 3, a.w * CELL - 6, a.h * CELL - 6, 16);
          this.under.lineStyle(2, C.coffee, 0.7 * fade);
          this.under.strokeRoundedRect(X + 3, Y + 3, a.w * CELL - 6, a.h * CELL - 6, 16);
          break;
        }
        case 'lamp_outage': {
          for (const t of st.towers.values()) {
            if (t.id !== 'lamp') continue;
            const x = (t.cx + 0.5) * CELL,
              y = (t.cy + 0.5) * CELL;
            hatchEllipse(tg, x, y, CELL * 0.45, CELL * 0.45, { color: B.line, alpha: 0.55 * fade, gap: 4, width: 1.2 });
            // 小小的"断电"闪电
            const blink = Math.sin(rt * 9 + t.uid) > 0.2 ? 1 : 0.4;
            tg.lineStyle(2, C.goldLight, 0.9 * fade * blink);
            tg.beginPath();
            tg.moveTo(x + 10, y - 20);
            tg.lineTo(x + 5, y - 13);
            tg.lineTo(x + 10, y - 13);
            tg.lineTo(x + 5, y - 6);
            tg.strokePath();
          }
          break;
        }
        case 'frenzy': {
          // 速度线：敌人身后的红色拖尾
          let n = 0;
          for (const en of st.enemies) {
            if (en.hidden || n++ > (low ? 15 : 40)) continue;
            const x = en.x * CELL,
              y = en.y * CELL;
            const r = Math.max(6, en.radius * CELL) * (en.scale || 1);
            const bx = -Math.cos(en.angle),
              by = -Math.sin(en.angle);
            const px = -by,
              py = bx;
            for (let k = -1; k <= 1; k++) {
              const ph = (vt * 3 + k * 0.33 + en.uid * 0.21) % 1;
              const ox = x + bx * (r + 2 + ph * 8) + px * k * r * 0.5,
                oy = y + by * (r + 2 + ph * 8) + py * k * r * 0.5;
              tg.lineStyle(2, C.alarmRed, 0.7 * fade * (1 - ph));
              tg.lineBetween(ox, oy, ox + bx * 8, oy + by * 8);
            }
          }
          break;
        }
        case 'bounty': {
          if (!low && this.ctx.vdt > 0 && Math.random() < 0.12)
            this.ctx.fx.sparkle(Math.random() * BOARD_W, Math.random() * BOARD_H, C.gold, 1, 4);
          break;
        }
        default:
          break;
      }
    }
  }

  /** 预警框：红色闪烁 + 虚线 + 倒计时 */
  private warnArea(e: RandomEventState, now: number, rt: number): void {
    const a = e.area!;
    const X = a.x * CELL,
      Y = a.y * CELL,
      W = a.w * CELL,
      H = a.h * CELL;
    const left = Math.max(0, e.startsAt - now);
    const blink = 0.5 + 0.5 * Math.sin(rt * (left < 1.5 ? 14 : 7));
    const col = e.tone === 'good' ? C.teal : e.tone === 'neutral' ? C.lamp : C.bad;
    this.under.fillStyle(col, 0.1 + 0.16 * blink);
    this.under.fillRect(X, Y, W, H);
    const off = (rt * 24) % 12;
    dashed(this.top, X, Y, X + W, Y, col, 2.5, 7, 5, off, 0.95);
    dashed(this.top, X + W, Y, X + W, Y + H, col, 2.5, 7, 5, off, 0.95);
    dashed(this.top, X + W, Y + H, X, Y + H, col, 2.5, 7, 5, off, 0.95);
    dashed(this.top, X, Y + H, X, Y, col, 2.5, 7, 5, off, 0.95);
    if (e.startsAt > now) this.text(X + W / 2, Y + H / 2, String(Math.ceil(left)), C.paper, 18, col);
  }

  private drawPickups(st: WorldState): void {
    const ps = st.pickups;
    this.pickupSeen.clear();
    if (ps && ps.length) {
      const g = this.pickG;
      const now = st.time;
      const vt = this.ctx.vtime;
      const rt = performance.now() / 1000;
      const hov = ui.state.hoverPickup;
      for (const p of ps) {
        if (p.until <= now) continue;
        this.pickupSeen.add(p.uid);
        let born = this.pickupBorn.get(p.uid);
        if (born === undefined) {
          born = this.first ? vt - 1 : vt;
          this.pickupBorn.set(p.uid, born);
        }
        const age = vt - born;
        const pop = age < 0.3 ? Phaser.Math.Easing.Back.Out(Math.max(0, age / 0.3), 2.5) : 1;
        const left = p.until - now;
        const blinkA = left < 3 ? (Math.sin(rt * (left < 1.2 ? 22 : 12)) > 0 ? 1 : 0.35) : 1;
        const x = p.x * CELL,
          y = p.y * CELL;
        const bob = Math.sin(vt * 3 + p.uid) * 3;
        // 投影
        hatchEllipse(g, x, y + 9, Math.max(1, 18 * pop - Math.abs(bob)) / 2, 3.2 * pop, {
          color: B.shadow,
          alpha: 0.5 * blinkA * B.shadowK,
          gap: 3,
          width: 1.1,
        });
        if (p.kind === 'coin') drawCoin(g, x, y - 4 + bob, 9 * pop, blinkA, vt + p.uid);
        else drawCrate(g, x, y - 5 + bob, 13 * pop, blinkA, rt);
        if (hov === p.uid) {
          g.lineStyle(2.5, B.select, 1);
          g.strokeCircle(x, y - 4 + bob, (p.kind === 'coin' ? 14 : 19) + Math.sin(rt * 8) * 1.5);
        }
        if (this.ctx.quality === 'high' && this.ctx.vdt > 0 && Math.random() < 0.03)
          this.ctx.fx.sparkle(x + (Math.random() - 0.5) * 14, y - 8 + bob, C.goldLight, 1, 4);
      }
    }
    // 清理已消失的出生时间记录
    if (this.pickupBorn.size > this.pickupSeen.size + 8)
      for (const k of this.pickupBorn.keys()) if (!this.pickupSeen.has(k)) this.pickupBorn.delete(k);
    if (ui.state.hoverPickup !== null && !this.pickupSeen.has(ui.state.hoverPickup)) ui.set({ hoverPickup: null });
  }

  private drawCoins(rdt: number): void {
    const g = this.top;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (c.delay > 0) {
        c.delay -= rdt;
        drawCoin(g, c.x, c.y, 8, 1, c.t * 10);
        continue;
      }
      c.t += rdt;
      const p = Math.min(1, c.t / c.max);
      const e = p * p * (3 - 2 * p);
      const x = c.x + (COIN_TARGET.x - c.x) * e + Math.sin(p * Math.PI) * -30;
      const y = c.y + (COIN_TARGET.y - c.y) * e - Math.sin(p * Math.PI) * 40;
      drawCoin(g, x, y, 8 * (1 - p * 0.4), 1, c.t * 14);
      if (p >= 1) {
        this.ctx.fx.sparkle(COIN_TARGET.x, COIN_TARGET.y, C.goldLight, 2, 8);
        this.coins.splice(i, 1);
      }
    }
  }

  private drawGlobal(st: WorldState, now: number): void {
    const g = this.top;
    if (this.daylightUntil > now) {
      const k = Math.min(1, (this.daylightUntil - now) / 0.6);
      g.fillStyle(C.lampLight, (0.1 + 0.03 * Math.sin(this.ctx.vtime * 3)) * k);
      g.fillRoundedRect(0, 0, BOARD_W, BOARD_H, 12);
    }
    if (this.vaultUntil > now) {
      const k = Math.min(1, (this.vaultUntil - now) / 0.4);
      const pulse = 0.5 + 0.5 * Math.sin(this.ctx.vtime * 5);
      for (const e of st.grid.exits) {
        const X = e.x * CELL,
          Y = e.y * CELL;
        g.fillStyle(C.steel, 0.2 * k);
        g.fillRect(X, Y, CELL, CELL);
        g.lineStyle(3, C.gold, (0.5 + 0.4 * pulse) * k);
        g.strokeRect(X + 2, Y + 2, CELL - 4, CELL - 4);
      }
      if (st.grid.exits.length) {
        const ex = (st.grid.exits.reduce((s, e) => s + e.x + 0.5, 0) / st.grid.exits.length) * CELL;
        const ey = (st.grid.exits.reduce((s, e) => s + e.y + 0.5, 0) / st.grid.exits.length) * CELL;
        drawLock(g, ex, ey, 11, k);
      }
    }
  }

  /** 自动开波最后 3 秒：桌沿向内收拢的双层脉冲，最后 1 秒变红、更重 */
  private drawEdgePulse(rdt: number): void {
    const p = this.edgePulse;
    if (p.t > 0.8) return;
    p.t += rdt;
    const q = p.t / 0.8;
    if (q >= 1) return;
    const last = p.sec <= 1;
    const col = last ? C.bad : C.goldLight;
    const e = this.ctx.reduced ? 0 : 1 - (1 - q) * (1 - q) * (1 - q);
    const k = (1 - q) * (1 - q);
    const g = this.top;
    const w = (last ? 7 : 5) * (1 - 0.5 * e);
    const inset = w / 2 + e * (last ? 14 : 9);
    g.lineStyle(w, col, (last ? 0.7 : 0.5) * k);
    g.strokeRoundedRect(inset + 2, inset + 2, BOARD_W - inset * 2 - 4, BOARD_H - inset * 2 - 4, 4);
    // 外圈细线留在桌沿，稍晚淡出
    g.lineStyle(2, B.line, 0.35 * (1 - q));
    g.strokeRoundedRect(3.5, 3.5, BOARD_W - 7, BOARD_H - 7, 4);
    if (last) {
      g.fillStyle(C.bad, 0.07 * k);
      g.fillRect(0, 0, BOARD_W, BOARD_H);
    }
  }

  private drawLeak(st: WorldState, rdt: number): void {
    if (this.leakT > 0.7) return;
    this.leakT += rdt;
    const p = this.leakT / 0.7;
    if (p >= 1) return;
    const g = this.top;
    const k = (1 - p) * (1 - p);
    const red = this.ctx.reduced;
    for (const e of st.grid.exits) {
      const X = e.x * CELL,
        Y = e.y * CELL;
      // 红色脉冲：两圈先后向外扩散
      for (let i = 0; i < 2; i++) {
        const q = p * 1.4 - i * 0.25;
        if (q <= 0 || q >= 1) continue;
        const o = red ? 2 : q * (this.leakBig ? 16 : 10);
        g.lineStyle(3 * (1 - q) + 1, C.bad, 0.75 * (1 - q));
        g.strokeRoundedRect(X - o, Y - o, CELL + o * 2, CELL + o * 2, 6 + o * 0.5);
      }
      if (red) continue;
      // 纸页翻动：右上角的页角掀起来抖几下
      const f = Math.abs(Math.sin(p * Math.PI * 3)) * k * CELL * 0.42;
      if (f > 1) {
        const cx = X + CELL - 4,
          cy = Y + 4;
        g.fillStyle(C.ink, 0.18 * k);
        g.fillTriangle(cx - f, cy + 1, cx, cy + f + 1, cx - f * 0.75, cy + f * 0.8 + 1);
        g.fillStyle(C.bookPage, 0.95);
        g.fillTriangle(cx - f, cy, cx, cy + f, cx - f * 0.8, cy + f * 0.8);
        g.lineStyle(1.5, C.ink, 0.8);
        g.strokeTriangle(cx - f, cy, cx, cy + f, cx - f * 0.8, cy + f * 0.8);
      }
    }
  }

  destroy(): void {
    for (const m of this.icons) m.destroy();
    for (const m of this.stampIcons.values()) m.destroy();
    for (const t of this.texts) t.destroy();
    this.icons = [];
    this.stampIcons.clear();
    this.texts = [];
    this.under.destroy();
    this.boxG.destroy();
    this.top.destroy();
    this.pickG.destroy();
    this.badgeG.destroy();
  }
}

// ───────────── 绘制小件 ─────────────

function drawCoin(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, a: number, spin: number): void {
  if (r < 0.5) return;
  const sx = 0.35 + 0.65 * Math.abs(Math.cos(spin * 1.6));
  g.fillStyle(C.goldDark, a);
  g.fillEllipse(x, y + 1.2, r * 2 * sx, r * 2);
  g.fillStyle(C.gold, a);
  g.fillEllipse(x, y, r * 2 * sx, r * 2);
  g.fillStyle(C.goldLight, a);
  g.fillEllipse(x, y, r * 1.4 * sx, r * 1.4);
  g.lineStyle(1.8, C.ink, a);
  g.strokeEllipse(x, y, r * 2 * sx, r * 2);
  if (sx > 0.6) {
    // 方孔钱的小方孔
    g.fillStyle(C.goldDark, a);
    g.fillRect(x - r * 0.22, y - r * 0.22, r * 0.44, r * 0.44);
  }
  g.fillStyle(C.white, 0.6 * a);
  g.fillCircle(x - r * 0.35 * sx, y - r * 0.4, r * 0.18);
}

function drawCrate(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, a: number, rt: number): void {
  if (s < 1) return;
  const pulse = 0.5 + 0.5 * Math.sin(rt * 4);
  g.lineStyle(4, C.goldLight, (0.3 + 0.4 * pulse) * a);
  g.strokeRoundedRect(x - s - 3, y - s - 3, s * 2 + 6, s * 2 + 6, 6);
  g.fillStyle(C.wood, a);
  g.fillRoundedRect(x - s, y - s, s * 2, s * 2, 3);
  g.fillStyle(0xb85c45, a);
  g.fillRect(x - s, y - s * 0.15, s * 2, s * 0.3);
  g.fillRect(x - s * 0.15, y - s, s * 0.3, s * 2);
  g.lineStyle(2, C.ink, a);
  g.strokeRoundedRect(x - s, y - s, s * 2, s * 2, 3);
  g.lineStyle(1.2, C.ink, 0.6 * a);
  g.lineBetween(x - s, y - s, x + s, y + s);
  // 问号贴纸
  g.fillStyle(C.paper, a);
  g.fillCircle(x + s * 0.5, y - s * 0.5, s * 0.38);
  g.lineStyle(1.2, C.ink, a);
  g.strokeCircle(x + s * 0.5, y - s * 0.5, s * 0.38);
  g.lineStyle(1.6, C.magenta, a);
  g.beginPath();
  g.arc(x + s * 0.5, y - s * 0.58, s * 0.14, Math.PI, Math.PI * 2.4, false);
  g.strokePath();
  g.fillStyle(C.magenta, a);
  g.fillCircle(x + s * 0.5, y - s * 0.3, 1.1);
}

function zGlyph(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, a: number): void {
  if (a <= 0.02) return;
  g.lineStyle(3.2, C.ink, a * 0.8);
  g.beginPath();
  g.moveTo(x - s, y - s);
  g.lineTo(x + s, y - s);
  g.lineTo(x - s, y + s);
  g.lineTo(x + s, y + s);
  g.strokePath();
  g.lineStyle(1.8, C.paper, a);
  g.beginPath();
  g.moveTo(x - s, y - s);
  g.lineTo(x + s, y - s);
  g.lineTo(x - s, y + s);
  g.lineTo(x + s, y + s);
  g.strokePath();
}

function drawLock(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, a: number): void {
  g.lineStyle(3, C.ink, a);
  g.beginPath();
  g.arc(x, y - s * 0.4, s * 0.55, Math.PI, 0, false);
  g.strokePath();
  g.lineStyle(1.8, C.metal, a);
  g.beginPath();
  g.arc(x, y - s * 0.4, s * 0.55, Math.PI, 0, false);
  g.strokePath();
  g.fillStyle(C.gold, a);
  g.fillRoundedRect(x - s * 0.8, y - s * 0.4, s * 1.6, s * 1.2, 3);
  g.lineStyle(2, C.ink, a);
  g.strokeRoundedRect(x - s * 0.8, y - s * 0.4, s * 1.6, s * 1.2, 3);
  g.fillStyle(C.ink, a);
  g.fillCircle(x, y + s * 0.1, s * 0.16);
  g.fillRect(x - s * 0.06, y + s * 0.1, s * 0.12, s * 0.35);
}
