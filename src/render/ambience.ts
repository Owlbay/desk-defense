import type Phaser from 'phaser';

import type { RenderCtx } from './ctx';
import { BOARD_H, BOARD_W, DEPTH } from './layout';
import { B } from './palette';
import { TEX } from './sprites';

const MOTES = 6;

/**
 * 纸面氛围：几粒慢慢飘过的铅笔屑 / 橡皮屑（Image，几乎不花 CPU；仅高画质且未减弱动效）。
 * 涂鸦风不用渐变和模糊（specs/doodle-ui/spec.md §2），原来的暗角和暖色灯光已去掉。
 */
export class Ambience {
  private motes: Phaser.GameObjects.Image[] = [];
  private t = 0;

  constructor(private ctx: RenderCtx) {
    const sc = ctx.scene;
    for (let i = 0; i < MOTES; i++)
      this.motes.push(
        sc.add
          .image(0, 0, TEX.disc)
          .setVisible(false)
          .setDepth(DEPTH.fx - 1),
      );
  }

  sync(): void {
    const ctx = this.ctx;
    this.t += ctx.reduced ? 0 : ctx.rdt;
    const t = this.t;
    const motes = ctx.quality === 'high' && !ctx.reduced;
    for (let i = 0; i < MOTES; i++) {
      const m = this.motes[i];
      if (!motes) {
        if (m.visible) m.setVisible(false);
        continue;
      }
      // 位置由时间直接算出（无状态）：缓慢斜向漂移 + 左右摆动，越界回绕
      const sp = 3 + (i % 3) * 1.6;
      const x = (((i * 0.37 + t * sp * 0.004) % 1) + 1) % 1;
      const y = (((i * 0.61 - t * sp * 0.0025) % 1) + 1) % 1;
      const tw = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 2.1);
      const d = 2 + (i % 2) * 1.2;
      m.setVisible(true)
        .setTint(B.grain)
        .setPosition(x * BOARD_W + Math.sin(t * 0.5 + i) * 10, y * BOARD_H)
        .setDisplaySize(d, d)
        .setAlpha(0.15 + 0.3 * tw);
    }
  }

  destroy(): void {
    for (const m of this.motes) m.destroy();
    this.motes = [];
  }
}
