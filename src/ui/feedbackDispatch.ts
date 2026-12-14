import type { GameEvent } from '../core/types';
import { audio } from './audio';
import { hapticFor } from './eventFeedback';
import { haptics } from './haptics';

/**
 * 声音 + 震动的统一入口（GameScreen 对每个事件调一次）。
 * haptic = false：观看回放 / 旁观时不震（不是玩家自己的操作）。
 */
export function dispatchFeedback(ev: GameEvent, o: { haptic?: boolean } = {}): void {
  audio.onGameEvent(ev);
  if (o.haptic === false) return;
  const h = hapticFor(ev);
  if (h) haptics.play(h);
}
