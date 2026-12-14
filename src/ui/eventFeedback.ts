import type { GameEvent } from '../core/types';
import type { Sfx } from './audio';
import type { Haptic } from './haptics';

/**
 * 游戏事件 → 反馈 对照表（声音 / 棋盘 / 界面 / 震动）。
 *
 * 一个核心事件（GameEvent）最多有四路反馈，各在一处实现：
 *   声音  sfxFor()            → audio.play（合成器，src/ui/audio.ts；配乐状态切换也在 audio.onGameEvent）
 *   震动  hapticFor()         → haptics.play（src/ui/haptics.ts）
 *   棋盘  EventFx.handle()    → src/render/events.ts（Phaser 画布里的粒子、飘字、镜头）
 *   界面  GameScreen onEvent  → src/ui/hud/GameScreen.ts（横幅、提示、金币飞入；顶栏 / 血条按状态自己刷新）
 *
 * 分发：GameScreen 订阅会话事件后先调 dispatchFeedback()（声音 + 震动，src/ui/feedbackDispatch.ts），再处理界面；
 * 棋盘层在 Board.ts 里自己订阅同一个事件流（渲染层不依赖界面层，所以没有并进同一个函数）。
 *
 * 下面的 EVENT_FEEDBACK 是给人看的总表，也是测试的依据（tests/ui/eventFeedback.test.ts）：
 *   - 每个事件类型都必须有一行（类型检查保证：少写一行编译不过）；
 *   - sound / haptic 两列为 true 的，sfxFor / hapticFor 必须真的有返回，反之亦然。
 * 新增事件或改反馈时，先改这张表（连同注释），再改对应的实现。
 *
 * 不是核心事件的玩家操作（没有 GameEvent，各自在界面代码里触发）：
 *   选中塔          声音 select（GameScreen 监听选中变化）｜棋盘 蓝色虚线选中圈 + 射程圈｜界面 信息面板冒出｜震动 —
 *   选中塔栏的格子  声音 select；买不起时 error｜棋盘 放置预览｜界面 格子变蓝、图标线条跳动；买不起时提示 + 金币栏抖｜震动 买不起 error
 *   操作被拒        声音 error｜棋盘 —｜界面 提示原因；金币不足时金币栏抖一下｜震动 error
 *   （建造 / 升级 / 出售成功走下面的 place / levelUp / sell 事件）
 */
/** 一行 = 一个事件有没有这一路反馈；具体内容写在每行上面的注释里（"—" = 故意不做） */
export interface FeedbackRow {
  sound: boolean;
  board: boolean;
  ui: boolean;
  haptic: boolean;
}

export const EVENT_FEEDBACK: Record<GameEvent['type'], FeedbackRow> = {
  // ── 玩家操作 ──

  // 声音：place
  // 棋盘：落地灰尘 + 两圈线，塔身压扁回弹
  // 界面：金币栏数字跳动（变少）
  // 震动：tap
  place: { sound: true, board: true, ui: true, haptic: true },

  // 声音：sell
  // 棋盘：塔折叠缩小 + 硬币迸出
  // 界面：取消选中；退款飞进金币栏
  // 震动：tap
  sell: { sound: true, board: true, ui: true, haptic: true },

  // 声音：upgrade（手动）/ levelXp（经验升级）/ tierUp（进阶）
  // 棋盘：「LvN」飘字 + 星点 + 一圈线
  // 界面：进阶时提示「进化为…」；信息面板等级点、按钮鼓一下
  // 震动：success（手动升级或进阶；经验自动升级不震）
  levelUp: { sound: true, board: true, ui: true, haptic: true },

  // 声音：—
  // 棋盘：塔滑到新位置 + 一圈线
  // 界面：—
  // 震动：—
  towerMoved: { sound: false, board: true, ui: false, haptic: false },

  // 声音：evolveStar / mythic
  // 棋盘：塔身进化演出
  // 界面：信息面板扫光（神话两次）
  // 震动：success
  evolve: { sound: true, board: true, ui: true, haptic: true },

  // 声音：ability
  // 棋盘：各能力自己的特效
  // 界面：—
  // 震动：—
  towerAbility: { sound: true, board: true, ui: false, haptic: false },

  // 声音：perkOffer
  // 棋盘：—
  // 界面：增益三选一弹窗
  // 震动：—
  perkOffer: { sound: true, board: false, ui: true, haptic: false },

  // 声音：perk
  // 棋盘：—
  // 界面：弹窗退场
  // 震动：success
  perkChosen: { sound: true, board: false, ui: true, haptic: true },

  // 声音：coin / crateOpen（拾取时）
  // 棋盘：掉落物出现 / 收起
  // 界面：金币飞入；补给箱三选一卡片
  // 震动：—
  pickup: { sound: true, board: true, ui: true, haptic: false },

  // ── 战斗（高频，不震） ──

  // 声音：fire（按塔区分）
  // 棋盘：塔开火动作
  // 界面：—
  // 震动：—
  fire: { sound: true, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：光束
  // 界面：—
  // 震动：—
  beam: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：辅灯连到主灯的细光线
  // 界面：—
  // 震动：—
  prismLink: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：一圈扩散的线
  // 界面：—
  // 震动：—
  pulse: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：扇形 / 一道笔画
  // 界面：—
  // 震动：—
  sweep: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：苍蝇拍拍下
  // 界面：—
  // 震动：—
  swat: { sound: false, board: true, ui: false, haptic: false },

  // 声音：zap
  // 棋盘：连锁闪电
  // 界面：—
  // 震动：—
  chain: { sound: true, board: true, ui: false, haptic: false },

  // 声音：hit
  // 棋盘：红笔伤害数字 + 放射短线；暴击更大并定格
  // 界面：Boss 血条掉血
  // 震动：—
  hit: { sound: true, board: true, ui: true, haptic: false },

  // 声音：—
  // 棋盘：「免疫」飘字
  // 界面：—
  // 震动：—
  immune: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：「闪避」飘字
  // 界面：—
  // 震动：—
  dodge: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：绿色加号
  // 界面：—
  // 震动：—
  heal: { sound: false, board: true, ui: false, haptic: false },

  // 声音：death；Boss 是 bossDeath
  // 棋盘：碎裂 + 纸屑 +「+金币」；Boss 连环爆裂、震屏、白闪
  // 界面：金币飞进金币栏；Boss 血条退场
  // 震动：heavy（只有 Boss）
  death: { sound: true, board: true, ui: true, haptic: true },

  // 声音：—
  // 棋盘：一小团灰尘
  // 界面：—
  // 震动：—
  split: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：咖啡渍盖住塔
  // 界面：—
  // 震动：—
  towerDisabled: { sound: false, board: true, ui: false, haptic: false },

  // 声音：—
  // 棋盘：各技能自己的特效 + 震屏
  // 界面：—
  // 震动：—
  bossSkill: { sound: false, board: true, ui: false, haptic: false },

  // ── 波次 ──

  // 声音：waveStart；Boss 波是 bossWarn（三声警报）+ 配乐切到 Boss 曲
  // 棋盘：出生点红圈
  // 界面：开波横幅；Boss 波红色骷髅横幅 + 红色排线色带；顶栏波次翻牌
  // 震动：—
  waveStart: { sound: true, board: true, ui: true, haptic: false },

  // 声音：bossSpawn（只有 Boss：低音砸下 + 咆哮）
  // 棋盘：Boss：红笔「BOSS!」批注 + 两圈红线 + 沉重一震 + 镜头轻推
  // 界面：Boss 血条拍进顶部 + 提示「Boss 来袭：名字」（核心发的 toast 事件）
  // 震动：heavy（只有 Boss）
  spawn: { sound: true, board: true, ui: true, haptic: true },

  // 声音：waveEnd + 配乐回到布防曲
  // 棋盘：棋盘中间盖章「第 N 波 ✓」（绿色手写，不挡操作）
  // 界面：提示：本波奖励 / 利息
  // 震动：—
  waveEnd: { sound: true, board: true, ui: true, haptic: false },

  // 声音：countdown（3 / 2 / 1）
  // 棋盘：出生点倒计时
  // 界面：开波按钮倒计时环跳一下
  // 震动：—
  autoWave: { sound: true, board: true, ui: true, haptic: false },

  // 声音：leak
  // 棋盘：出口作业本翻页 + 红色脉冲 +「-N♥」+ 轻微震屏
  // 界面：顶栏生命格左右抖、红心跳一下
  // 震动：warn（真的扣了生命才震）
  leak: { sound: true, board: true, ui: true, haptic: true },

  // 声音：coins（只有利息 / 存钱罐 / 提前开波奖励）
  // 棋盘：有位置的收支飘字（击杀金币由 death 显示）
  // 界面：金币飞入 / 金币栏冒「+N」
  // 震动：—
  gold: { sound: true, board: true, ui: true, haptic: false },

  // 声音：win / lose + 结算短乐句
  // 棋盘：—
  // 界面：胜负盖章横幅 → 结算弹窗
  // 震动：end
  gameOver: { sound: true, board: false, ui: true, haptic: true },

  // ── 动态战场 ──

  // 声音：eventWarn / eventStart（按好坏区分）
  // 棋盘：事件区域标记
  // 界面：事件横幅 → 缩进状态栏
  // 震动：—
  randomEvent: { sound: true, board: true, ui: true, haptic: false },

  // 声音：—
  // 棋盘：底板重画 + 轻微震屏
  // 界面：提示「地形变了」
  // 震动：—
  terrainChanged: { sound: false, board: true, ui: true, haptic: false },

  // ── 纯界面 ──

  // 声音：—
  // 棋盘：—
  // 界面：棋盘上方的提示条
  // 震动：—
  toast: { sound: false, board: false, ui: true, haptic: false },
};

/** 事件 → 音效（null = 不出声）。variant 给按类型区分音色的音效用（开火的塔、事件好坏、倒计时秒数） */
export function sfxFor(ev: GameEvent): { sfx: Sfx; variant?: string } | null {
  switch (ev.type) {
    case 'place':
      return { sfx: 'place' };
    case 'sell':
      return { sfx: 'sell' };
    case 'levelUp':
      return { sfx: ev.tierChanged ? 'tierUp' : ev.byXp ? 'levelXp' : 'upgrade' };
    case 'fire':
      return { sfx: 'fire', variant: ev.tower };
    case 'hit':
      return { sfx: 'hit' };
    case 'death':
      return { sfx: ev.boss ? 'bossDeath' : 'death' };
    case 'leak':
      return { sfx: 'leak' };
    case 'spawn':
      return ev.boss ? { sfx: 'bossSpawn' } : null;
    case 'waveStart':
      return { sfx: ev.tags.includes('boss') ? 'bossWarn' : 'waveStart' };
    case 'waveEnd':
      return { sfx: 'waveEnd' };
    case 'perkOffer':
      return { sfx: 'perkOffer' };
    case 'perkChosen':
      return { sfx: 'perk' };
    case 'gameOver':
      return { sfx: ev.won ? 'win' : 'lose' };
    case 'gold':
      return ev.reason === 'interest' || ev.reason === 'piggy' || ev.reason === 'early' ? { sfx: 'coins' } : null;
    case 'randomEvent':
      if (ev.phase === 'warn') return { sfx: 'eventWarn', variant: ev.tone };
      if (ev.phase === 'start') return { sfx: 'eventStart', variant: ev.tone };
      return null;
    case 'pickup':
      return ev.phase === 'collect' ? { sfx: ev.kind === 'coin' ? 'coin' : 'crateOpen' } : null;
    case 'autoWave':
      return { sfx: 'countdown', variant: String(ev.secondsLeft) };
    case 'evolve':
      return { sfx: ev.mythic ? 'mythic' : 'evolveStar' };
    case 'towerAbility':
      return { sfx: 'ability' };
    case 'chain':
      return { sfx: 'zap' };
    default:
      return null;
  }
}

/** 事件 → 震动（null = 不震）。只给少数关键时刻，战斗中的高频事件一律不震 */
export function hapticFor(ev: GameEvent): Haptic | null {
  switch (ev.type) {
    case 'place':
    case 'sell':
      return 'tap';
    case 'levelUp':
      return ev.tierChanged || !ev.byXp ? 'success' : null;
    case 'evolve':
    case 'perkChosen':
      return 'success';
    case 'leak':
      return ev.lost > 0 ? 'warn' : null;
    case 'spawn':
      return ev.boss ? 'heavy' : null;
    case 'death':
      return ev.boss ? 'heavy' : null;
    case 'gameOver':
      return 'end';
    default:
      return null;
  }
}
