/**
 * "减少动态效果"的唯一判断：设置里的"减少动画"（html.reduce-motion）或系统偏好（prefers-reduced-motion）。
 * 界面动画（screens/motion.ts、hud/motion.ts）、弹窗进退场（modal.ts）、震动（haptics.ts）都问这里。
 * 棋盘渲染层有自己的一份（src/render/motion.ts readReducedMotion），判断条件相同。
 */
let mq: MediaQueryList | null | undefined;

export function reducedMotion(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    if (document.documentElement.classList.contains('reduce-motion')) return true;
    if (mq === undefined) mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    return !!mq?.matches;
  } catch {
    return false;
  }
}
