/**
 * 引擎写进记录里的几种固定写法 → 当前语言。
 * 这些句子（跳过原因、效果摘要、连接失败原因）在 src/agent 里是固定的中文，不随界面语言变，也不发给模型；
 * 这里只负责显示。和 format.ts 分开放，是因为这里要引用 agent 代码（format.ts 会被不加载 agent 的页面引用）。
 */
import { bridgeErrorCode, parseEffect, parseSkipReason } from '../../agent';
import { t } from '../../i18n';

/**
 * 追踪记录里的门控跳过原因 → 当前语言。
 * 记录里存的是引擎写的固定中文句子（不随界面语言变，见 src/agent/gating.ts）；认不出的（别的版本写的）原样显示。
 */
export function skipText(raw: string): string {
  const r = parseSkipReason(raw);
  return r ? t(`agent.skip.${r.code}`, r.params) : raw;
}

/** 追踪记录里的 effect（「金币 80→50 · 塔 3→4」这类固定写法，见 engine.ts 的 effectSummary）→ 当前语言；认不出的片段原样显示 */
export function effectText(raw: string): string {
  return parseEffect(raw)
    .map((p) => {
      if (p.k === 'raw') return p.text;
      if (p.k === 'levels') return t('agent.trace.fx.levels', { delta: p.delta });
      if (p.k === 'queued') return t('agent.trace.fx.queued', { tick: p.tick });
      return t(`agent.trace.fx.${p.k}`, { from: p.from, to: p.to });
    })
    .join(' · ');
}

/** 连接桥接器失败的原因（src/agent/bridge.ts 里是固定写法，命令行工具也用）→ 当前语言；认不出的原样显示 */
export function bridgeErrorText(msg: string): string {
  const code = bridgeErrorCode(msg);
  return code ? t(`agent.setup.bridge.err.${code}`) : msg;
}
