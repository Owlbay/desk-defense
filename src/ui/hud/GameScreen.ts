import type { BuildOption, Command, CommandResult, GameEvent, RunOptions } from '../../core/types';
import { Session } from '../../game/Session';
import { ui } from '../../game/UiStore';
import { t, tOr } from '../../i18n';
import { isAiAssisted } from '../../meta/aiAssist';
import { makeMidRun, replayAsync } from '../../meta/midrun';
import { recordWave, type Rewards, settleRun } from '../../meta/progress';
import { mountBoard } from '../../render';
import { holdBackground, onBackgroundTick } from '../../shared/bgclock';
import { createAiSlot, takeAiLaunch } from '../ai/launch';
import type { App, Route, Screen } from '../App';
import { audio } from '../audio';
import { h, isTypingTarget } from '../dom';
import { dispatchFeedback } from '../feedbackDispatch';
import { haptics } from '../haptics';
import { G } from '../icons';
import { closePop } from '../modal';
import { AiMenu } from './AiMenu';
import { BoardOverlay } from './BoardOverlay';
import { BuildBar } from './BuildBar';
import { BUILD_KEYS, type GameCtx } from './context';
import { GoldFx } from './GoldFx';
import { InfoPanel } from './InfoPanel';
import { MazeGuide } from './MazeGuide';
import { branchModal, gameOverView, loadingOverlay, pauseMenu, PerkModal } from './Modals';
import { replay } from './motion';
import { TopBar } from './TopBar';
import { Tutorial } from './Tutorial';
import { WavePanel } from './WavePanel';

/**
 * 观看回放（旁观模式）：同一套对局界面，只读。
 * Session 由回放控制条创建并驱动（按日志喂指令、跳转），界面不存档、不结算、不挂 AI、不自动拾取，
 * 玩家的操作（造塔、技能、开波、补给、增益……）一律拦下。
 */
export interface SpectateOptions {
  session: Session;
  /** 顶栏的暂停键：交给回放控制条（播放 / 暂停） */
  togglePause(): void;
  /** 回放里分出了胜负（结算大字已显示） */
  onGameOver?(won: boolean): void;
}

export interface SpectateScreen extends Screen {
  /** 回放里即将执行的指令：显示与对局时相同的反馈（补给箱选了什么等） */
  noteCommand(cmd: Command): void;
  /** 增益三选一：高亮回放里选中的那张卡（null 取消） */
  markPerk(id: string | null): void;
  /** 回放跳转完成：清掉跳转前的提示 */
  clearToasts(): void;
  /** 当前选中的塔（往前跳重建界面时保留选择） */
  readonly selected: number | null;
}

export function gameScreen(app: App, route: Route): Screen {
  if (route.name !== 'game') throw new Error('bad route');
  return buildGame(app, route.opts, route, null);
}

/** 回放用的只读对局界面（el 由调用方挂到容器里；destroy 不会释放传入的 Session） */
export function spectateScreen(app: App, opts: RunOptions, spec: SpectateOptions): SpectateScreen {
  return buildGame(app, opts, null, spec) as SpectateScreen;
}

function buildGame(app: App, opts: RunOptions, route: Extract<Route, { name: 'game' }> | null, spec: SpectateOptions | null): Screen {
  const userSeed = !!route?.userSeed;
  const resumeRun = route?.resume ?? null;

  const el = h('div.screen.game-screen');
  const game = h('div.game', { data: { layout: 'portrait', difficulty: opts.difficulty, mode: opts.mode } });
  if (spec) game.classList.add('is-spectate');
  el.appendChild(game);

  let session: Session;
  if (spec) session = spec.session;
  else {
    try {
      session = new Session(opts);
    } catch (e) {
      console.error(e);
      setTimeout(() => {
        app.toast(t('ui.game.cannotStart'), 'warn');
        if (resumeRun) app.store.update((p) => (p.midRun = null));
        app.go({ name: 'menu' });
      }, 0);
      return { el };
    }
  }
  const world = session.world;
  const dbg = (window as unknown as { __dd?: Record<string, unknown> }).__dd;
  if (dbg && !spec) dbg.session = session;

  const cleanups: (() => void)[] = [];
  let destroyed = false;
  let ended = false;

  // ───────────── 布局 ─────────────
  const boardHost = h('div.board-host');
  const overlay = new BoardOverlay();
  const boardWrap = h('div.g-board', null, boardHost, overlay.el);
  const modals = h('div.g-modals');

  let branchEl: HTMLElement | null = null;
  let pauseEl: HTMLElement | null = null;
  let gameOverEl: HTMLElement | null = null;

  /** 旁观模式：拦下玩家操作，提示「回放只能观看」（不连续刷屏） */
  let refusedAt = -Infinity;
  const refuse = (): CommandResult => {
    const reason = t('ui.replay.readOnly');
    const now = performance.now();
    if (now - refusedAt > 2500) {
      refusedAt = now;
      overlay.toast(reason, 'info');
    }
    return { ok: false, code: 'replayReadOnly', reason };
  };

  const ctx: GameCtx = {
    app,
    session,
    world,
    opts,
    root: game,
    cmd(c: Command) {
      if (spec) return refuse();
      const r = session.command(c);
      if (!r.ok) {
        // 操作被拒：错误音 + 短震 + 提示原因；金币不足时金币栏抖一下
        audio.play('error');
        haptics.play('error');
        if (r.code === 'noGold') denyGold();
        // 原因码优先按当前界面语言重译（AI 在 zh-CN 下执行指令时 reason 是中文）；带参数的原因无法重译则退回原文
        const msg = r.code ? tOr(`core.reason.${r.code}`, r.reason ?? '') : r.reason;
        if (msg && !/\{\w+\}/.test(msg)) overlay.toast(msg, 'warn');
        else if (r.reason) overlay.toast(r.reason, 'warn');
      }
      dirty = true;
      return r;
    },
    toast: (text, tone) => overlay.toast(text, tone),
    openBranch(uid) {
      if (branchEl) return;
      if (spec) {
        refuse();
        return;
      }
      branchEl = branchModal(ctx, uid, () => (branchEl = null));
      if (branchEl) modals.appendChild(branchEl);
    },
    landscape: () => game.dataset.layout === 'landscape',
  };

  const topBar = new TopBar(ctx, () => openPause());
  const buildBar = new BuildBar(ctx);
  const info = new InfoPanel(ctx);
  info.onBuild = (id) => buildBar.pick(id);
  const wavePanel = new WavePanel(ctx);
  /** 「传奇在望」等需要选塔的增益：等待玩家点塔 */
  let perkPending: string | null = null;
  const perkModal = new PerkModal(
    ctx,
    (card) => {
      if (spec) {
        refuse();
        return;
      }
      perkPending = card.id;
      ui.set({ build: null, selected: null, pending: null });
      perkHint.hidden = false;
      dirty = true;
    },
    () => perkPending !== null,
  );
  modals.appendChild(perkModal.el);

  topBar.el.classList.add('g-top');
  buildBar.el.classList.add('g-build');
  info.el.classList.add('g-info');
  wavePanel.el.classList.add('g-wave');
  const side = h('div.side', null, topBar.el, buildBar.el, info.el, wavePanel.el);
  // 金币飞入顶栏的特效层（不接收输入）
  const goldFx = new GoldFx(
    boardHost,
    () => topBar.goldIcon,
    (n) => topBar.goldArrive(n),
  );
  game.append(boardWrap, side, goldFx.el, modals);
  // AI 助手：每局一个 AI 插槽（任何模式都能中途启用 / 停用）。公平性标记随中途存档恢复
  // 旁观模式不挂 AI（也不能取走「AI 参战」页面留下的开局请求）
  const aiSlot = spec ? null : createAiSlot({ app, session, opts, game, modals }, { assist: resumeRun?.aiAssist });
  let aiMenu: AiMenu | null = null;
  if (aiSlot) {
    const slot = aiSlot;
    ctx.aiAssist = slot.assist;
    cleanups.push(() => slot.destroy());
    // AI 参战（文档 10）：从「AI 参战」页面开的局，由同一个插槽以「AI 参战」方式挂上（从第 1 波开始）
    const aiLaunch = takeAiLaunch();
    if (aiLaunch) slot.attach(aiLaunch, { dedicated: true });
    // 顶栏的 AI 按钮（快捷键 I）与「AI 协助」标记
    const menu = new AiMenu(ctx, slot, modals, () => tutorial.ack('tip-ai'));
    topBar.el.insertBefore(menu.badge, topBar.pauseBtn);
    topBar.el.insertBefore(menu.btn, topBar.pauseBtn);
    menu.mount(game);
    cleanups.push(() => menu.destroy());
    aiMenu = menu;
  }
  const dedicatedAi = aiSlot?.dedicated ?? false;

  // 横竖屏切换
  const applyLayout = () => {
    const r = game.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const lay = r.width / r.height > 1.1 ? 'landscape' : 'portrait';
    if (game.dataset.layout !== lay) game.dataset.layout = lay;
    // 矮 / 窄的横屏（横置手机、小平板、放大后的小窗口）：紧凑三栏布局，见 responsive.css「紧凑横屏」
    const compact = lay === 'landscape' && (r.height <= 680 || r.width < 900);
    if (compact !== (game.dataset.compact !== undefined)) {
      if (compact) game.dataset.compact = '';
      else delete game.dataset.compact;
    }
  };
  const ro = new ResizeObserver(() => {
    applyLayout();
    goldFx.invalidate();
  });
  ro.observe(game);
  ro.observe(boardWrap);
  ro.observe(topBar.el);
  cleanups.push(() => ro.disconnect());

  // 增益选塔提示
  const perkHintText = h('span', null, t('ui.game.perkPickTower'));
  const perkHint = h(
    'div.board-hint',
    null,
    h('span.gi', { html: G.target }),
    perkHintText,
    h(
      'button.btn.small',
      {
        onclick: () => {
          audio.play('click');
          perkPending = null;
          perkHint.hidden = true;
          ui.set({ perkTargeting: null, selected: null });
        },
      },
      t('ui.game.perkSwap'),
    ),
  );
  const perkSwapBtn = perkHint.lastElementChild as HTMLElement;
  perkHint.hidden = true;
  overlay.hintBox.appendChild(perkHint);

  // ───────────── 新手引导 ─────────────
  // 推荐迷宫（第一章摆迷宫教学的幽灵墙 + 设置「显示推荐迷宫」）
  const mazeGuide = new MazeGuide(ctx);
  cleanups.push(() => mazeGuide.destroy());
  const tutorial = new Tutorial(
    ctx,
    {
      build: (id) => buildBar.buttonFor(id),
      start: () => wavePanel.startBtn,
      info: () => (ui.state.selected !== null ? info.el : null),
      board: () => boardWrap,
      // 没有正在显示的事件横幅 / 小图标时不画提示圈
      events: () => overlay.eventsEl(),
      ai: () => aiMenu?.btn ?? null,
    },
    mazeGuide,
  );

  // 补给箱三选一（不暂停）
  overlay.onCrate = (option, name) => {
    if (spec) {
      refuse();
      return;
    }
    const r = ctx.cmd({ type: 'chooseCrate', option });
    if (r.ok) {
      autoCollect(); // 排队的下一个补给箱
      audio.play('crateOpen');
      overlay.toast(t('ui.game.crateGot', { name }), 'good');
    }
  };

  // ───────────── 暂停 / 生命周期 ─────────────
  function openPause(): void {
    if (spec) {
      spec.togglePause();
      return;
    }
    if (pauseEl || ended || destroyed) return;
    session.togglePause(true);
    pauseEl = makePause();
    modals.appendChild(pauseEl);
  }

  function makePause(): HTMLElement {
    return pauseMenu(ctx, {
      resume: () => resume(),
      restart: () => {
        audio.play('click');
        app.go({ name: 'game', opts: restartOpts(), userSeed });
      },
      quit: () => {
        audio.play('click');
        app.go({ name: 'menu' });
      },
    });
  }

  function resume(): void {
    audio.play('click');
    closePop(pauseEl);
    pauseEl = null;
    session.setAutoPaused(false);
    session.togglePause(false);
  }

  const restartOpts = (): RunOptions => {
    const o: RunOptions = JSON.parse(JSON.stringify(opts));
    if (!userSeed) delete o.seed;
    return o;
  };

  // ───────────── 后台模式 ─────────────
  // 设置里开了「后台模式」且当前是 AI 在操作（AI 玩家 / 替我玩 / AI 对战）：切到后台不暂停，
  // 由后台时钟（Worker 心跳，不受浏览器后台节流）推进对局和 AI 轮询；标签页标题显示进度。
  const bgEligible = (): boolean =>
    !!aiSlot && !!app.store.get().settings.bgPlay && aiSlot.role === 'player' && !aiSlot.loading && !ended && !destroyed;
  let bg: { release: () => void; off: () => void; startWave: number; title: string } | null = null;
  let bgTitleAt = 0;
  const bgTitle = (): string => {
    const st = world.state;
    if (st.phase === 'won' || st.phase === 'lost') return t('ui.bg.titleOver', { wave: st.wave });
    return t('ui.bg.title', { wave: st.wave, lives: Math.max(0, Math.round(st.lives)) });
  };
  const stopBg = (): void => {
    if (!bg) return;
    const b = bg;
    bg = null;
    b.off();
    b.release();
    document.title = b.title;
    const n = world.state.wave - b.startWave;
    if (!destroyed && n > 0) overlay.toast(t('ui.bg.back', { n }), 'good');
  };
  const startBg = (): void => {
    if (bg) return;
    const release = holdBackground();
    const off = onBackgroundTick((dt) => {
      if (!document.hidden) return; // 前台由棋盘的渲染循环推进
      if (!bgEligible()) {
        // AI 被摘下 / 对局结束：照旧暂停
        if (!ended && !destroyed) {
          stopBg();
          session.setAutoPaused(true);
          openPause();
        } else if (bg) {
          document.title = bgTitle();
        }
        return;
      }
      session.update(dt);
      const t0 = performance.now();
      if (t0 - bgTitleAt > 500) {
        bgTitleAt = t0;
        document.title = bgTitle();
      }
    });
    bg = { release, off, startWave: world.state.wave, title: document.title };
    document.title = bgTitle();
  };
  cleanups.push(() => {
    if (bg) {
      bg.off();
      bg.release();
      document.title = bg.title;
      bg = null;
    }
  });

  const onVis = () => {
    if (document.hidden && !ended && !destroyed) {
      if (bgEligible()) {
        startBg();
        return;
      }
      session.setAutoPaused(true);
      openPause();
    } else if (!document.hidden) {
      stopBg();
    }
  };
  // 旁观模式：切后台由回放控制条处理（它知道是否正在跳转）
  if (!spec) {
    document.addEventListener('visibilitychange', onVis);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVis));
  }

  // ───────────── 事件 ─────────────
  let dirty = true;

  /** 金币不够：金币栏左右抖一下（和漏怪时生命格的抖动是同一个 .hurt） */
  function denyGold(): void {
    const box = topBar.goldIcon.closest<HTMLElement>('.stat');
    if (box) replay(box, 'hurt', 520);
  }

  /**
   * 自动拾取：硬币掉下来就收，补给箱自动打开（三选一仍由玩家挑；同一时间只开一个）。
   * 走和点击一样的 collect 指令（进回放日志），回放与全服校验不受影响。续玩重放存档期间（live = false）不发指令。
   */
  let live = false;
  let collectQueued = false;
  const autoCollect = (): void => {
    if (collectQueued) return;
    collectQueued = true;
    queueMicrotask(() => {
      collectQueued = false;
      if (!live || destroyed || ended) return;
      const s = world.state;
      for (const pk of [...s.pickups]) {
        if (pk.kind === 'crate' && s.crateChoice) continue;
        session.command({ type: 'collect', uid: pk.uid });
        dirty = true;
      }
    });
  };

  /**
   * 游戏事件的界面处理。四路反馈的对照表见 src/ui/eventFeedback.ts：
   * 声音 + 震动在 dispatchFeedback 里一次发完，棋盘特效由 Board 自己订阅（src/render/events.ts），这里只管界面。
   */
  const onEvent = (ev: GameEvent) => {
    // 震动只给玩家自己的对局：读档重放、观看回放、AI 在替玩家操作时不震
    dispatchFeedback(ev, { haptic: live && !spec && aiSlot?.role !== 'player' });
    if (!spec) tutorial.onEvent(ev);
    if (ev.type === 'pickup' && ev.phase === 'spawn') autoCollect();
    switch (ev.type) {
      case 'toast':
        // Boss 来袭已由开波卡片、血条和棋盘红字交代，这里不再弹第四遍
        if (ev.key === 'core.toast.bossIncoming') break;
        overlay.toast(ev.key ? tOr(ev.key, ev.text, ev.params) : ev.text, ev.tone);
        break;
      case 'waveStart':
        overlay.banner(ev.wave, ev.tags, world.state.totalWaves);
        break;
      case 'waveEnd': {
        // 「第 N 波 ✓」由棋盘上的盖章说，提示条只报这一波的收入
        const parts: string[] = [];
        const gain = ev.bonus + ev.interest + ev.piggy;
        if (gain > 0) parts.push(t('ui.game.goldGain', { n: Math.round(gain) }));
        if (ev.interest > 0) parts.push(t('ui.game.interest', { n: Math.round(ev.interest) }));
        if (parts.length) overlay.toast(parts.join(' '), 'good');
        // AI 参战局不存档；对局中启用过 AI 的局照常存档，并带上公平性标记
        if (aiSlot && !dedicatedAi && !ended && world.state.phase !== 'won' && world.state.phase !== 'lost') {
          const assist = aiSlot.assist;
          app.store.update((p) => {
            recordWave(p, opts, ev.wave);
            p.midRun = makeMidRun(world, assist);
          });
        }
        break;
      }
      case 'death':
        // 击杀掉落的金币随 death 事件给出：小硬币从敌人位置飞进金币栏
        if (ev.gold > 0) goldFx.push(ev.gold, ev.x, ev.y);
        break;
      case 'gold':
        // 其他收入：有位置的（拾取、存钱罐…）飞过去，没有位置的直接在金币栏冒「+N」
        if (ev.amount > 0) goldFx.push(ev.amount, ev.x, ev.y);
        break;
      // ── 文档 09：动态战场 ──
      case 'randomEvent':
        overlay.randomEvent(ev);
        break;
      case 'terrainChanged':
        overlay.toast(t('ui.game.terrainChanged'), 'info');
        break;
      case 'autoWave':
        wavePanel.onCountdown(ev.secondsLeft);
        break;
      // 文档 11：传奇专精的提示由核心的 toast 事件给出（specUp / evolveMythic）
      case 'sell':
        if (ui.state.selected === ev.uid) ui.set({ selected: null });
        break;
      case 'levelUp':
        if (ev.tierChanged) {
          const ti = world.getTowerInfo(ev.uid);
          if (ti) overlay.toast(t('ui.game.evolvedTier', { name: ti.name, tier: ti.tierName }), 'good');
        }
        break;
      case 'perkChosen':
        perkPending = null;
        perkHint.hidden = true;
        ui.set({ perkTargeting: null });
        break;
      case 'gameOver':
        onGameOver(ev.won, ev.wave, ev.score);
        break;
    }
    dirty = true;
  };
  cleanups.push(session.on(onEvent));
  cleanups.push(
    session.onChange(() => {
      wavePanel.syncSpeed();
      game.classList.toggle('is-paused', session.paused || session.autoPaused);
    }),
  );
  /** 选中了哪座塔：变化时出一声 select（增益选塔流程自己有提示音，不重复） */
  let lastSelected: number | null = null;
  cleanups.push(
    ui.subscribe(() => {
      const sel = ui.state.selected;
      if (sel !== lastSelected) {
        lastSelected = sel;
        if (sel !== null && perkPending === null && !ended) audio.play('select');
      }
      buildBar.syncSelected();
      perkHint.hidden = !ui.state.perkTargeting && perkPending === null;
      if (perkPending !== null && ui.state.selected !== null && !branchEl) pickPerkTower(perkPending, ui.state.selected);
      dirty = true;
    }),
  );

  function pickPerkTower(perkId: string, uid: number): void {
    const tw = world.state.towers.get(uid);
    if (!tw || tw.id === 'wall' || tw.level < 7 || tw.level >= 10) {
      audio.play('error');
      overlay.toast(t('ui.game.perkNeedTower'), 'warn');
      ui.set({ selected: null });
      return;
    }
    audio.play('select');
    branchEl = branchModal(
      ctx,
      uid,
      (done) => {
        branchEl = null;
        if (!done) ui.set({ selected: null });
      },
      { perkId },
    );
    if (branchEl) modals.appendChild(branchEl);
  }

  /** 结算界面按新语言重建（AI 对局的报告卡片由 AI 模块自己处理） */
  let rebuildGameOver: (() => void) | null = null;

  function onGameOver(won: boolean, wave: number, score: number): void {
    if (ended) return;
    ended = true;
    tutorial.hide();
    branchEl?.remove();
    branchEl = null;
    const st = world.state;
    const wavesSurvived = won ? wave : Math.max(0, wave - 1);
    if (spec || !aiSlot) {
      // 旁观模式：只显示胜负大字，结果卡片由回放控制条给出（不结算、不存档）
      ui.clear();
      overlay.bigText(
        won ? t('ui.game.victory') : t('ui.game.defeat'),
        won ? t('ui.game.victorySub') : t('ui.game.defeatSub'),
        won ? 'win' : 'lose',
      );
      spec?.onGameOver?.(won);
      return;
    }
    // 对局中启用的 AI：马上停掉（照常结算）；AI 参战局稍后换成 AI 报告卡片
    aiMenu?.end();
    if (!dedicatedAi) aiSlot.gameOver({ won, wave, wavesSurvived, score }, { again: () => {}, menu: () => {} });
    let rewards: Rewards = { stars: 0, starsBest: 0, ink: 0, rank: 0, newRecord: false };
    const slot = aiSlot;
    if (!slot.noSettle)
      app.store.update((p) => {
        rewards = settleRun(p, opts, {
          won,
          wavesSurvived,
          score,
          kills: st.stats.kills,
          lives: st.lives,
          maxLives: st.maxLives,
          seed: st.seed,
          perks: st.perks.slice(),
          autoWave: st.autoWave ? !!st.autoWave.enabled : undefined,
          // 用过「让 AI 替我玩」：本地排行榜条目打上 AI 协助标记（进度 / 星星 / 墨水照常发放）
          aiAssisted: isAiAssisted(slot.assist),
        });
      });
    ui.clear();
    overlay.bigText(
      won ? t('ui.game.victory') : t('ui.game.defeat'),
      won ? t('ui.game.victorySub') : t('ui.game.defeatSub'),
      won ? 'win' : 'lose',
    );
    setTimeout(() => {
      if (destroyed) return;
      pauseEl?.remove();
      pauseEl = null;
      if (dedicatedAi) {
        // AI 参战局：换成 AI 报告卡片（没有「提交到全服榜」，只能进 AI 榜）
        gameOverEl = slot.gameOver(
          { won, wave, wavesSurvived, score },
          {
            again: () => (audio.play('select'), app.go({ name: 'game', opts: restartOpts(), userSeed })),
            menu: () => (audio.play('click'), app.go({ name: 'menu' })),
          },
        );
        if (gameOverEl) {
          modals.appendChild(gameOverEl);
          return;
        }
      }
      const view = () =>
        gameOverView(
          ctx,
          { won, wave, wavesSurvived, score, st, rewards },
          {
            again: () => {
              audio.play('select');
              app.go({ name: 'game', opts: restartOpts(), userSeed });
            },
            changeDifficulty: () => {
              audio.play('click');
              app.go({ name: opts.mode });
            },
            menu: () => {
              audio.play('click');
              app.go({ name: 'menu' });
            },
          },
        );
      rebuildGameOver = () => {
        const next = view();
        gameOverEl?.replaceWith(next);
        gameOverEl = next;
      };
      gameOverEl = view();
      modals.appendChild(gameOverEl);
    }, 1400);
  }

  // ───────────── 键盘 ─────────────
  const BUILD_KEY_INDEX: Record<string, number> = Object.fromEntries(BUILD_KEYS.map((k, i) => [k, i]));
  /** 按物理键兜底（不同键盘布局 / 小键盘 / Shift+= 输入 '+'） */
  const BUILD_CODE_INDEX: Record<string, number> = { Minus: 10, NumpadSubtract: 10, Equal: 11, NumpadAdd: 11 };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Shift') ui.set({ shift: true });
    if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('.confirm-overlay')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (gameOverEl) return;
    if (pauseEl) {
      if (k === 'Escape' || k === 'p') {
        e.preventDefault();
        resume();
      }
      return;
    }
    if (branchEl) {
      if (k === 'Escape') {
        e.preventDefault();
        branchEl.click(); // 触发遮罩点击 → 关闭
      }
      return;
    }
    if (perkModal.isOpen) {
      if (k === 'p') openPause();
      return;
    }
    const buildIdx = BUILD_KEY_INDEX[k] ?? (k === '+' ? 11 : BUILD_CODE_INDEX[e.code]);
    if (buildIdx !== undefined) {
      e.preventDefault();
      buildBar.pickIndex(buildIdx);
      return;
    }
    switch (k) {
      case ' ':
        e.preventDefault();
        if (e.repeat) break;
        // 电脑：悬停在掉落物上按空格收集（文档 09 §3.3）
        if (ui.state.hoverPickup !== null && world.state.pickups.some((pk) => pk.uid === ui.state.hoverPickup)) {
          ctx.cmd({ type: 'collect', uid: ui.state.hoverPickup });
          break;
        }
        wavePanel.start();
        break;
      case 'f':
        wavePanel.cycleSpeed();
        break;
      case 'p':
        openPause();
        break;
      case 'Escape':
        ui.clear();
        break;
      case 'u':
        if (ui.state.selected !== null) info.upgrade();
        break;
      case 's':
      case 'Delete':
      case 'Backspace':
        if (ui.state.selected !== null) {
          e.preventDefault();
          info.sell(true);
        }
        break;
      case 'b':
        if (ui.state.selected !== null) info.placeAgain();
        break;
      case 'i':
        if (e.repeat) break;
        e.preventDefault();
        aiMenu?.toggle();
        break;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Shift') ui.set({ shift: false });
  };
  // 旁观模式的按键（播放 / 暂停 / 跳转 / 退出）由回放控制条处理
  if (!spec) {
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    cleanups.push(() => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    });
  }

  // ───────────── HUD 刷新 ─────────────
  let raf = 0;
  let frame = 0;
  let lastPerkTarget: string | null = null;
  const tick = () => {
    const st = world.state;
    topBar.update(st);
    overlay.update(st);
    perkModal.update(st);
    info.tickFast(st);
    wavePanel.tickFast(st);
    goldFx.flush();
    mazeGuide.tick();
    if (dirty || frame % 6 === 0) {
      dirty = false;
      mazeGuide.setHint(!spec && !!app.store.get().settings.mazeHint);
      const opts2 = world.getBuildOptions();
      buildBar.update(opts2);
      wavePanel.update(st);
      const sel = ui.state.selected;
      // next：面板要显示「当前 → 升级后」
      const ti = sel !== null ? world.getTowerInfo(sel, { next: true }) : null;
      // 结束后不再清：AI 报告上打开的回放与这里共用 ui 选择（选的是回放里的塔）
      if (sel !== null && !ti && !ended) ui.set({ selected: null });
      const bo: BuildOption | null = ui.state.build ? (opts2.find((o) => o.id === ui.state.build) ?? null) : null;
      info.update(ti, bo);
      game.classList.toggle('has-selection', !!ti);
      const targeting = ui.state.perkTargeting ?? perkPending;
      if (targeting !== lastPerkTarget) {
        lastPerkTarget = targeting;
        perkHint.hidden = !targeting;
      }
      if (perkPending !== null && st.phase !== 'perk') {
        perkPending = null;
        perkHint.hidden = true;
      }
      // 结束状态兜底（事件丢失时）
      if (!ended && (st.phase === 'won' || st.phase === 'lost')) onGameOver(st.phase === 'won', st.wave, st.score);
    }
    frame++;
  };
  const loop = () => {
    if (destroyed) return;
    tick();
    raf = requestAnimationFrame(loop);
  };

  // ───────────── 启动 ─────────────
  let board: { destroy(): void } | null = null;
  const begin = () => {
    if (destroyed) return;
    // 旁观模式不自动拾取：回放日志里已经有原局的拾取指令
    live = !spec;
    autoCollect(); // 续玩时存档里还留着的掉落物
    ui.clear();
    ui.set({ perkTargeting: null, hover: null });
    applyLayout();
    tick(); // 先填好 HUD，让棋盘容器在挂载前就是最终尺寸
    try {
      board = mountBoard(boardHost, session);
    } catch (e) {
      console.error(e);
      overlay.toast(t('ui.game.boardFailed'), 'warn');
    }
    applyLayout();
    raf = requestAnimationFrame(loop);
    if (spec) return;
    tutorial.start();
    // 配乐：开局 / 续玩从布防曲开始；之后由 audio.onGameEvent 按波次 / Boss / 结算切换
    audio.setMusicState('build');
    if (resumeRun) overlay.toast(t('ui.game.resumed', { wave: world.state.wave }), 'good');
  };

  if (resumeRun) {
    const run = resumeRun;
    const ld = loadingOverlay(t('ui.game.resuming'));
    modals.appendChild(ld.el);
    replayAsync(world, run, (p) => ld.set(p))
      .then(() => {
        closePop(ld.el);
        begin();
      })
      .catch((e) => {
        console.error(e);
        ld.el.remove();
        app.store.update((p) => (p.midRun = null));
        app.toast(t('ui.game.resumeFailed'), 'warn');
        app.go({ name: 'menu' });
      });
  } else {
    // 开新局即放弃旧的中途存档
    if (!spec && !dedicatedAi && app.store.get().midRun) app.store.update((p) => (p.midRun = null));
    requestAnimationFrame(begin);
  }

  /** 切换语言：就地刷新 HUD 文字，不重开对局 */
  const onLocale = (): boolean => {
    topBar.relabel();
    aiMenu?.relabel();
    buildBar.relabel();
    overlay.relabel();
    perkHintText.textContent = t('ui.game.perkPickTower');
    perkSwapBtn.textContent = t('ui.game.perkSwap');
    // 打开着的暂停菜单自己订阅了语言变化（停留在原来的子页面），这里不重建
    rebuildGameOver?.();
    dirty = true;
    tick();
    return true;
  };

  const screen: Screen = {
    el,
    onLocaleChange: onLocale,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      tutorial.destroy();
      for (const c of cleanups) {
        try {
          c();
        } catch {
          /* ignore */
        }
      }
      try {
        board?.destroy();
      } catch (e) {
        console.error(e);
      }
      if (!spec) session.dispose();
      ui.clear();
      ui.set({ hover: null, shift: false });
    },
  };
  if (!spec) return screen;
  const extra: Omit<SpectateScreen, keyof Screen> = {
    noteCommand(c: Command): void {
      if (destroyed) return;
      if (c.type === 'chooseCrate') {
        // 与对局时点选补给相同的提示
        const o = world.state.crateChoice?.options.find((x) => x.id === c.option);
        if (o) {
          audio.play('crateOpen');
          overlay.toast(t('ui.game.crateGot', { name: o.name }), 'good');
        }
      } else if (c.type === 'choosePerk') perkModal.mark(null);
      dirty = true;
    },
    markPerk(id: string | null): void {
      perkModal.mark(id);
    },
    clearToasts(): void {
      overlay.clearToasts();
    },
    get selected(): number | null {
      return ui.state.selected;
    },
  };
  return Object.defineProperties(screen, Object.getOwnPropertyDescriptors(extra)) as SpectateScreen;
}
