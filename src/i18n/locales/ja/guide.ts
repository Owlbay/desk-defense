import type { Dict } from '../../index';

// 名前空間 guide（ja）：ゲーム内「図鑑と遊び方」ページ（guide.*）と紹介ページ /about（guide.about.*）。
// 規約：`**文字**` は太字。.1 .2 .3… で終わる key はリストで、連番にすること（欠番不可）。
// タワー / 敵 / スキルなどの名前と説明はここには書かず、core の *_META（名前空間 data）から読み込む。
export default {
  // ───────────── 共通 ─────────────
  'guide.title': '図鑑と遊び方',
  'guide.menu.label': '図鑑 / 遊び方',
  'guide.menu.sub': 'タワー・敵・コツをいつでも確認',
  'guide.loading': '図鑑を読み込み中…',
  'guide.loadFail': '図鑑を読み込めませんでした',
  'guide.loadFail.hint': '通信環境を確認して、もう一度お試しください。',
  'guide.retry': '再試行',
  'guide.tabs.label': '図鑑のカテゴリ',
  'guide.search.label': '図鑑を検索',
  'guide.search.placeholder': 'タワー、敵、スキル、質問を検索…',
  'guide.search.clear': '検索をクリア',
  'guide.search.count': '{n} 件見つかりました',
  'guide.search.empty': '「{q}」に関する内容は見つかりませんでした',
  'guide.search.emptyHint': 'タワーや敵の名前など、別の言葉で試してみてください。',
  'guide.backToList': '一覧に戻る',
  'guide.toc': 'このページの目次',
  'guide.yes': '可',
  'guide.no': '不可',
  'guide.none': '—',
  'guide.wave': 'ウェーブ {n}',
  'guide.unlock.default': '最初から使用可能',
  'guide.unlock.campaign': 'キャンペーン {c}-{w}',
  'guide.about.link': 'ゲーム紹介ページ',

  'guide.tab.play': '遊び方',
  'guide.tab.tower': 'タワー',
  'guide.tab.enemy': '敵とボス',
  'guide.tab.affix': 'アフィックス',
  'guide.tab.skill': 'スキル / パーク / タレント',
  'guide.tab.combo': 'コンボとビルド',
  'guide.tab.ai': 'AI 参戦',
  'guide.tab.faq': 'よくある質問',

  // ───────────── 遊び方 · はじめに ─────────────
  'guide.play.start.title': 'はじめに',
  'guide.play.start.intro':
    'デスクディフェンスは**迷路型タワーディフェンス**です。タワーそのものが壁になり、置くたびに敵のルートが変わります。机の下端にある宿題ノートを守り、ライフが 0 にならないようにしましょう。',
  'guide.play.start.1':
    '**目標**：敵は上の入口から下の宿題ノートへ向かいます。1 体通すごとにライフが減ります（ほとんどは 1、テープロールは 2、ボスは 5～8）。キャンペーンはウェーブ 20 を耐えきれば勝利、エンドレスはどこまで耐えられるかを競います。',
  'guide.play.start.2':
    '**まず道づくり、それからタワー**：敵は常にその時点の最短ルートを進みます。5 ゴールドの本の壁で道を遠回りさせれば、どのタワーも攻撃できる回数が増えます。',
  'guide.play.start.3':
    '**完全にはふさげない**：タワーを置いたあとも、すべての入口から宿題ノートまで道がつながっている必要があります。盤面の敵を閉じ込めることもできません。',
  'guide.play.start.4':
    '**飛行する敵は迷路を無視**：紙飛行機と蛾は入口から宿題ノートへまっすぐ飛びます。鉛筆、デスクライト、定規、万年筆、ハエたたきで迎え撃ちましょう。',
  'guide.play.start.5':
    '**ゴールドの入手**：撃破の賞金、ウェーブクリア報酬（10 + 2 × ウェーブ数）、利息（ウェーブ終了ごとに所持ゴールドの 5%、ふつうでは上限 20）、早めに次のウェーブを呼んだ報酬、貯金箱。',
  'guide.play.start.6':
    '**タワーは成長する**：ダメージを与えると経験値がたまり、Lv9 までは無料で上がります。ゴールドを払ってすぐに強化することもでき、経験値バーがたまっているほど安く、満タンなら半額です。',
  'guide.play.start.7':
    '**置き間違えても損なし**：設置から 5 秒以内でまだ攻撃していなければ、全額で取り消せます。売却ではレベルに応じて投資したゴールドの 70%～25% が戻ります。',
  'guide.play.start.8':
    '**次のウェーブ予告を見る**：敵がどの入口から来るか、ボス・空襲・突撃・エリートがあるかが分かります。先回りして守りを固めましょう。',
  'guide.play.start.tips.title': '初心者向け 5 つのコツ',
  'guide.play.start.tips.1': 'タワーはルートの曲がり角や道と道の間に置きましょう。1 基で 2 本の道を攻撃できれば価値は 2 倍です。',
  'guide.play.start.tips.2':
    '急いでゴールドで強化せず、まずは経験値をためましょう。Lv9 で経験値が満タンなら、伝説への強化が半額になります。',
  'guide.play.start.tips.3': '毎回かならず対空を用意しましょう。迷路では飛行する敵を止められません。',
  'guide.play.start.tips.4': '余裕があるときは所持ゴールドを 400 前後に保ってから使うと、毎ウェーブ 20 ゴールドの利息がもらえます。',
  'guide.play.start.tips.5': 'ボスウェーブの前にスキルを温存しましょう。コーヒーのしみが分裂した直後の「大きな消しゴム」が一番お得です。',
  'guide.play.maze.title': '迷路の作り方',
  'guide.play.maze.intro':
    'いちばんお得なのは**蛇行迷路**です。壁の列で盤面をいくつかの通路に区切り、隙間を左右交互に空けます。下は幅10マスの例：壁がなければ敵は7マスで着きますが、この配置だと25マス（約×3.6）歩きます。',
  'guide.play.maze.1': '**壁を横一列、隙間は片端に**：1列すべてに本の壁（1マス5ゴールド）を置き、左端か右端に1マスだけ隙間を残します。',
  'guide.play.maze.2':
    '**次の列の隙間は反対側に**：壁の列の間は1行空けて通路にします。隙間を左右交互にすると、敵はどの通路も全幅を歩くことになります。',
  'guide.play.maze.3':
    '**通路の間にタワーを**：タワーも壁として道をふさげます。壁の列の中に置けば、敵は行きも帰りも射程を通るので、1基で2回攻撃できます。',
  'guide.play.maze.4':
    '**入口側から1列ずつ下へ**：ゴールドが足りなければまず1〜2列だけ。対戦中はウェーブ予告の横に「ルート Nマス（直線の×R）」が表示され、設置プレビューには「+Mマス」が出ます。',
  'guide.play.maze.5': '設定で「おすすめ迷路を表示」をオンにすると、現在のマップに合わせたおすすめの壁の位置が盤面にうっすら表示されます。',
  'guide.play.maze.legend': '**S** 入口 · **X** 宿題ノート · **#** 本の壁 · **T** タワー · **o** 敵のルート · **.** 空きマス',
  'guide.play.maze.why':
    '**なぜ隙間を交互にするの？** 2列の隙間が同じ側にあると、敵は隙間からまっすぐ抜けてしまい、壁がほぼ無駄になります。交互にすれば通路を端から端まで歩かせられ、間にあるタワーも2回攻撃できます。',

  // ───────────── 遊び方 · 操作 ─────────────
  'guide.play.controls.title': '操作',
  'guide.play.controls.intro':
    'パソコンではマウスとキーボード、スマホとタブレットではタッチで操作します。タッチ操作はすべて「1 回タップでプレビュー、同じ場所をもう 1 回タップで確定」なので、誤タップの心配はありません。',
  'guide.play.controls.col.action': '操作',
  'guide.play.controls.col.desktop': 'パソコン',
  'guide.play.controls.col.touch': 'スマホ / タブレット',
  'guide.play.controls.build.a': 'タワーを選ぶ',
  'guide.play.controls.build.d': 'タワーバーをクリック、または 1–9、0、-、= キー',
  'guide.play.controls.build.t': 'タワーバーをタップ',
  'guide.play.controls.place.a': 'タワーを置く',
  'guide.play.controls.place.d': 'カーソルを合わせると射程と新しいルートをプレビュー、クリックで設置。連続設置も可能',
  'guide.play.controls.place.t': 'マスをタップでプレビュー、同じマスをもう一度タップで確定',
  'guide.play.controls.cancel.a': 'キャンセル',
  'guide.play.controls.cancel.d': '右クリックまたは Esc',
  'guide.play.controls.cancel.t': '選択中のボタンをもう一度タップ、または盤面の外をタップ',
  'guide.play.controls.upgrade.a': '強化 / 売却',
  'guide.play.controls.upgrade.d': 'ボタン、または U / S',
  'guide.play.controls.upgrade.t': 'ボタン。売却は 2 回タップ',
  'guide.play.controls.skill.a': 'スキルを使う',
  'guide.play.controls.skill.d': 'Q W E R で照準モード、盤面をクリックで発動',
  'guide.play.controls.skill.t': 'スキルをタップ、盤面をタップでプレビュー、もう一度タップで確定',
  'guide.play.controls.wave.a': 'ウェーブ開始 / 早めに呼ぶ',
  'guide.play.controls.wave.d': 'Space',
  'guide.play.controls.wave.t': 'ウェーブ開始ボタンをタップ',
  'guide.play.controls.speed.a': '速度 1× / 2× / 3×',
  'guide.play.controls.speed.d': 'F',
  'guide.play.controls.speed.t': '速度ボタンをタップ',
  'guide.play.controls.pause.a': '一時停止',
  'guide.play.controls.pause.d': 'P',
  'guide.play.controls.pause.t': '右上の一時停止ボタンをタップ',
  'guide.play.controls.spec.a': '専門',
  'guide.play.controls.spec.d': 'タワーを選択して U（一番レベルの低い系統）、または情報パネルの専門ボタン',
  'guide.play.controls.spec.t': '情報パネルの専門ボタンをタップ',
  'guide.play.controls.note':
    'ほかのアプリやタブに切り替えると、ゲームは自動で一時停止します。ショートカットの一覧は「よくある質問」をご覧ください。',

  // ───────────── 遊び方 · モード ─────────────
  'guide.play.modes.title': 'モード',
  'guide.play.modes.intro':
    '3 つのモードとデイリーチャレンジがあります。エンドレスとデイリーチャレンジは最初から遊べます。キャンペーン第 1 章をクリアするとカスタムモードとほかのマップが解放されます。',
  'guide.play.modes.campaign.name': 'キャンペーン',
  'guide.play.modes.campaign.desc':
    '全 3 章。各章にマップが 1 つと、手作りの 20 ウェーブがあり、ふつうかむずかしいを選べます。残りライフに応じて星 1～3 個で評価され、星で永続タレントを購入できます。新しいタワーとスキルは進行に応じて解放されます。',
  'guide.play.modes.endless.name': 'エンドレス',
  'guide.play.modes.endless.desc':
    'クリア済みのマップでどこまでも戦い続けます。難易度はかんたん、ふつう、むずかしい、悪夢、そして魔境 I～X。10 ウェーブごとにボスが現れてパークを 1 つ選び、7 ウェーブごとに空襲、5 ウェーブごとに突撃が来ます。終了時にインクを獲得し、スコアはランキングに登録されます。',
  'guide.play.modes.daily.name': 'デイリーチャレンジ',
  'guide.play.modes.daily.desc': '毎日 1 つ、シード固定の机が用意されます。全員が同じマップ・同じルールで、その日のランキングを競います。',
  'guide.play.modes.custom.name': 'カスタム',
  'guide.play.modes.custom.desc':
    '難易度プリセットを元に、敵の HP・数・速度、利息、イベントの頻度など、すべての設定をスライダーで調整できます。共有コードを作って友だちに送りましょう。スコアはランキングに登録されません。',
  'guide.play.modes.maps.title': '3 つのマップ',
  'guide.play.modes.diff.title': 'エンドレスの難易度',
  'guide.play.modes.diff.col.name': '難易度',
  'guide.play.modes.diff.col.gold': '初期ゴールド',
  'guide.play.modes.diff.col.lives': 'ライフ',
  'guide.play.modes.diff.col.hp': '敵の HP',
  'guide.play.modes.diff.col.elite': 'エリート出現',
  'guide.play.modes.diff.col.interest': '利息の上限',
  'guide.play.modes.diff.eliteNever': '出現しない',
  'guide.play.modes.diff.abyss': '魔境 {n}',
  'guide.play.modes.diff.unlock':
    '解放条件：かんたんとふつうは最初から選べます。ふつうでウェーブ 30 まで耐えるとむずかしい、むずかしいのウェーブ 40 で悪夢、悪夢のウェーブ 35 で魔境 I が解放されます。以降は各段階の魔境でウェーブ 30 まで耐えると次の段階が解放されます。',
  'guide.play.modes.seed':
    '**シード**：同じシードなら、小物の配置、ウェーブ、イベントのタイムテーブルがすべて同じになります。一時停止メニュー、リザルト画面、ランキングからコピーでき、友だちに送れば同じ内容で遊べます。',
  'guide.play.modes.score': '**スコア** =（耐えたウェーブ数 × 100 + 撃破数 + 残りライフ × 50 + 残りゴールド × 0.1）× 難易度倍率。',

  // ───────────── 遊び方 · オートウェーブ ─────────────
  'guide.play.autowave.title': 'オートウェーブ',
  'guide.play.autowave.intro':
    'ウェーブの開始方法には手動とオートがあります。かんたんと、まだクリアしていない第 1 章は手動が初期設定で、それ以外はオートです。設定画面か開始画面で変更できます。ランキングは開始方法で分かれません。',
  'guide.play.autowave.1':
    '**手動**：毎ウェーブ、自分のタイミングで開始します。時間に追われることはありません。前のウェーブが終わる前に次を開始すると、5 + ウェーブ数 ゴールドの報酬がもらえます。',
  'guide.play.autowave.2':
    '**オート**：最初のウェーブは自分で開始します。その後は、ウェーブの敵がすべて出現するとカウントダウンが始まり（ふつうは 20 秒）、0 になると次のウェーブが自動で始まります。',
  'guide.play.autowave.3':
    'ボスウェーブの前はカウントダウンが ×1.5 になります。各ウェーブには制限時間（ふつうは 60 秒）もあり、これを超えても次のウェーブが始まります。',
  'guide.play.autowave.4':
    'カウントダウン中は早めに次のウェーブを呼べます。報酬 = 残り秒数 ×（1 + ウェーブ数 / 10）ゴールドで、後半ほどお得です。',
  'guide.play.autowave.5':
    '同時に進行できるのは最大 3 ウェーブです。上限に達するとカウントダウンは 0 で止まり、1 ウェーブ片付けると再開します。',
  'guide.play.autowave.6': 'パークの選択中はカウントダウンが止まります。残り 3 秒になるとウェーブ開始ボタンが点滅して知らせます。',

  // ───────────── 遊び方 · ランダムイベント ─────────────
  'guide.play.events.title': 'ランダムイベント',
  'guide.play.events.intro':
    '2～3 ウェーブごとに、机の上で何かが起こります。邪魔になるものもあれば、得をするものもあります。予告付きのイベントは事前に画面に表示されます。難易度が高いほどイベントは頻繁になり、悪いイベントも増えます。',
  'guide.play.events.tone.bad': 'マイナス',
  'guide.play.events.tone.good': 'プラス',
  'guide.play.events.tone.neutral': '中立',
  'guide.play.events.minWave': '最短でウェーブ {n} から',
  'guide.play.events.warn': '予告 {n} 秒',
  'guide.play.events.warnDrop': '予告時間は難易度による',
  'guide.play.events.crate.title': '補給箱の報酬（毎回ランダムに 3 つ）',
  'guide.play.events.tip':
    'コインと補給箱は**タップ（クリック）**して初めて手に入ります（パソコンではカーソルを合わせて Space でも可）。時間が経つと消えます。',

  // ───────────── 遊び方 · 動く戦場 ─────────────
  'guide.play.field.title': '動く戦場',
  'guide.play.field.intro': '敵が来る場所は 1 か所とは限りません。入口は増え、箱は空から降ってきます。迷路には余裕を持たせましょう。',
  'guide.play.field.1':
    '**机の端の入口**：北側のメイン入口は最初から開いています。側面の入口は決まったウェーブで開きます。まだ開いていない入口からも、宿題ノートへの道を残しておく必要があります。',
  'guide.play.field.2':
    '**隠し扉**：マップにあらかじめ用意された隠れた出現地点です。イベント「隠し扉」で開き、3 ウェーブ続きます。隠し扉のマスにタワーを置いておけば、その扉は開きません。',
  'guide.play.field.3':
    '**空中投下の箱**：予告の数秒後に着地し、新しい障害物と出現地点になります。その後 2～4 ウェーブの間、敵の 25%～40% がここから出てきます。',
  'guide.play.field.4':
    '**箱への対処**：着地後にタップして撤去する（40 + 5 × ウェーブ数 ゴールド）か、スキル「ガムテープ」で直接封じます（予告中でも可）。迷路の後半に落ちた箱は敵の近道になるので、優先して対処しましょう。',
  'guide.play.field.5':
    '**落下地点のルール**：箱が落ちるのは、宿題ノートから 7 マス以上離れ、周囲 1 マスにタワーがない空きマスだけです。迷路が詰まっているほど、落ちる場所は少なくなります。',
  'guide.play.field.6':
    '**出現パターン**：順番、ランダム、挟み撃ち（各入口に均等に分かれて同時に出現）、奇襲（1 つの入口から集団で突入）。次のウェーブ予告に書かれている内容がそのまま起こります。',
  'guide.play.field.7':
    '**特殊ウェーブ**（エンドレス）：7 ウェーブごとに空襲（約 60% が飛行する敵）、5 ウェーブごとに突撃（速い敵 ×2）、ウェーブ 12 以降は 8 ウェーブごとに挟み撃ちが起こることがあります。',

  // ───────────── 遊び方 · 進化 ─────────────
  'guide.play.evolve.title': '進化',
  'guide.play.evolve.intro': '攻撃タワーにはそれぞれ 5 つの形態があり、形態が変わるたびに見た目も変わります。',
  'guide.play.evolve.col.form': '形態',
  'guide.play.evolve.col.level': 'レベル',
  'guide.play.evolve.col.gain': '獲得',
  'guide.play.evolve.lv.1': 'Lv1–3',
  'guide.play.evolve.lv.2': 'Lv4–6',
  'guide.play.evolve.lv.3': 'Lv7–9',
  'guide.play.evolve.lv.4': 'Lv10',
  'guide.play.evolve.lv.5': '神話アビリティ Lv1 以上',
  'guide.play.evolve.gain.1': '基本能力',
  'guide.play.evolve.gain.2': '上質の特性',
  'guide.play.evolve.gain.3': '金箔の特性',
  'guide.play.evolve.gain.4': 'A / B の分岐能力から 1 つ選択。選んだあとは変更不可',
  'guide.play.evolve.gain.5': '自動発動する神話アビリティと新しい見た目',
  'guide.play.evolve.1': '1 レベルごとに、ダメージ ×1.15、攻撃間隔 ×0.97、射程 +0.06 マス。Lv10 のダメージは Lv1 の約 3.5 倍です。',
  'guide.play.evolve.2':
    '経験値で上がるのは Lv9 までです。**Lv10 にはゴールドの支払いと分岐の選択が必要**で、費用は設置コストの約 14 倍。経験値バーが満タンなら半額です。',
  'guide.play.evolve.3':
    '伝説のあとには 3 系統の**専門**があります：特性 1、特性 2、神話アビリティ。それぞれ 3 レベルで、好きな順にゴールドで取得します。特性の効果はレベルに応じて強化されます（×1 / ×1.5 / ×2）。',
  'guide.play.evolve.4':
    '**神話アビリティ**をレベル 1 にするとタワーが神話になり、アビリティが解放されて戦闘中に**自動発動**します。操作は不要で、レベル 2・3 でクールダウンが短くなります。',
  'guide.play.evolve.5':
    '専門 1 レベルごとに、ダメージ ×1.04、攻撃間隔 ×0.99、射程 +0.034。電卓と貯金箱はオーラまたは産出 +3.4% になります。取得するほど専門の価格は上がります。',
  'guide.play.evolve.6':
    'Lv10 以降の経験値は次の専門の割引になります（最大 −60%）。神話アビリティのクールダウンは戦闘中だけ進み、情報パネルの専門欄に表示されます。',

  // ───────────── タワー ─────────────
  'guide.tower.intro':
    'タワーは 12 種類：迷路を作る本の壁が 1 種、攻撃タワーが 9 種、強化タワーが 1 種、経済タワーが 1 種。どれかを開くと、各形態・数値・分岐を確認できます。',
  'guide.tower.cost': '設置コスト',
  'guide.tower.ground': '対地',
  'guide.tower.air': '対空',
  'guide.tower.unlock': 'キャンペーンで解放',
  'guide.tower.forms': '形態',
  'guide.tower.forms.wall': '3 つのレベル',
  'guide.tower.stats': '数値',
  'guide.tower.stats.note': '難易度ふつう、隣接ボーナスなし、強化効果なしのときの数値です。ゲーム内の表示と一致します。',
  'guide.tower.col.stat': 'ステータス',
  'guide.tower.col.level': 'Lv{n}',
  'guide.tower.col.branch': 'Lv10 · {b}',
  'guide.tower.traits': '特性',
  'guide.tower.trait.level': 'Lv{n} で解放',
  'guide.tower.trait.combo': '隣接コンボ',
  'guide.tower.branches': '伝説の分岐（Lv10 でどちらか 1 つ）',
  'guide.tower.branch': '分岐 {b}',
  'guide.tower.mythic': '神話 · {form}',
  'guide.tower.ability': '神話アビリティ（自動発動）',
  'guide.tower.ability.cd': 'クールダウン {n} 秒',
  'guide.tower.ability.charge': 'チャージ制：{n} ウェーブごとに 1 回分回復',
  'guide.tower.legendCost': '伝説への強化費用（割引前）：{n} ゴールド',
  'guide.tower.computeFail': 'このタワーの数値は現在読み込めません。',
  'guide.tower.targets': 'ターゲット設定：{list}。タワーを選択すると切り替えられます。',
  'guide.listSep': '、',

  // ───────────── 敵とボス ─────────────
  'guide.enemy.intro':
    '通常の敵が 12 種類、ボスが 4 体。数値は難易度ふつう・ウェーブ 1 の基本値で、HP、数、速度、アーマーはウェーブ数と難易度に応じて上がります。',
  'guide.enemy.section.normal': '通常の敵',
  'guide.enemy.section.boss': 'ボス',
  'guide.enemy.section.rules': 'ルール',
  'guide.enemy.hp': 'HP',
  'guide.enemy.speed': '速度',
  'guide.enemy.armor': 'アーマー',
  'guide.enemy.bounty': '賞金',
  'guide.enemy.lives': 'ライフ減少',
  'guide.enemy.first': 'エンドレス初登場',
  'guide.enemy.speedUnit': '{n} マス/秒',
  'guide.enemy.tag.flying': '飛行',
  'guide.enemy.tag.boss': 'ボス',
  'guide.enemy.tag.stealth': 'ステルス',
  'guide.enemy.tag.unstoppable': '妨害無効',
  'guide.enemy.tag.shield': 'シールド',
  'guide.enemy.tag.fast': '高速',
  'guide.enemy.tag.armored': 'アーマー',
  'guide.enemy.behavior': '行動',
  'guide.enemy.counter': '対策',
  'guide.enemy.bossCommon':
    '**ボス共通の耐性**：スロー効果は半減、スタンと拘束は最大 0.3 秒、ノックバックと即死は無効です。登場の 3 秒前に予告され、画面上部に専用の HP バーが表示されます。エンドレスでは 10 ウェーブごとに交代で 1 体、ウェーブ 50 からは 2 体ずつ、ウェーブ 100 からは 3 体ずつ現れます。',

  'guide.enemy.crumb.behavior': '最も基本的な敵。数が多い。',
  'guide.enemy.crumb.counter': 'どのタワーでも倒せます。鉛筆、ホッチキス、コンパスが特に有効です。',
  'guide.enemy.inkdot.behavior': '速度は消しカスのほぼ 2 倍で、HP はとても低い。突撃ウェーブでは群れで現れます。',
  'guide.enemy.inkdot.counter':
    'のりでスローをかけ、ルートを長くしましょう。ホッチキスとコンパスの範囲ダメージは狙いをつける必要がなく、速い敵にも安定します。',
  'guide.enemy.paperclip.behavior': 'アーマー 3 を持ち、受けるダメージは毎回アーマーの分だけ減ります。',
  'guide.enemy.paperclip.counter': 'デスクライト（アーマー無視）、消しゴム（アーマー削り）、万年筆のインク跡などの継続ダメージ。',
  'guide.enemy.plane.behavior': '飛行。迷路を通らず、入口から宿題ノートへまっすぐ飛びます。',
  'guide.enemy.plane.counter': '入口と宿題ノートを結ぶ直線の近くに、ハエたたき、鉛筆、デスクライト、定規を置きましょう。',
  'guide.enemy.paperball.behavior': '倒すと 3 つの紙きれに分裂します。',
  'guide.enemy.paperball.counter': '迷路の後半にも範囲ダメージ（ホッチキス、コンパス）を置いて、紙きれを片付けましょう。',
  'guide.enemy.sticky.behavior': 'HP と同じ量のシールドを持ちます。4 秒間ダメージを受けないと、シールドが急速に回復します。',
  'guide.enemy.sticky.counter':
    '消しゴムはシールドに 3 倍のダメージを与えます。攻撃を途切れさせず、シールド回復の隙を与えないようにしましょう。',
  'guide.enemy.rubberband.behavior': '4 秒ごとにルートに沿って 2 マス前へ跳ねます。ジャンプ中は攻撃が当たりません。',
  'guide.enemy.rubberband.counter': '長い迷路と途切れない攻撃で対処しましょう。スタンさせるとジャンプのタイマーがリセットされます。',
  'guide.enemy.whiteout.behavior': '1.5 マス以内のほかの敵の HP を、毎秒最大値の 4% 回復します。',
  'guide.enemy.whiteout.counter': '万年筆のインク跡で回復量が半減します。ターゲット設定を「最強」にして優先的に倒しましょう。',
  'guide.enemy.ant.behavior':
    '群れで素早く突っ込んできます。ライフは減りませんが、宿題ノートにたどり着いた 1 匹ごとに 5 ゴールド以上（または所持ゴールドの 3%）を盗まれます。',
  'guide.enemy.ant.counter': 'ホッチキスやコンパスなどの範囲ダメージ。貯金箱の B 分岐なら、アリにゴールドを盗まれなくなります。',
  'guide.enemy.invisink.behavior': 'ステルス。普段はターゲットにできず、タワーの 1.2 マス以内に近づくと姿を現します。',
  'guide.enemy.invisink.counter':
    'デスクライトは見破れます。ホッチキスとコンパスの範囲ダメージは狙いをつける必要がありません。スキルの修正ペンと虫めがねでも姿を暴けます。',
  'guide.enemy.tape.behavior': '高 HP でアーマー持ち、通すとライフが 2 減ります。さらにスロー、スタン、拘束、ノックバックが効きません。',
  'guide.enemy.tape.counter':
    'ダメージで押しきるしかありません。デスクライト、アーマーを削ったうえでのホッチキスと鉛筆、継続ダメージが有効です。',
  'guide.enemy.moth.behavior': '飛行。鉛筆と万年筆の弾を 25% の確率で回避します。デスクライトから受けるダメージは ×2。',
  'guide.enemy.moth.counter': 'デスクライト、ハエたたき（叩きつけは回避不可）、定規。',
  'guide.enemy.crumbmini.behavior': '丸めた紙が分裂してできた紙きれ。HP はとても低い。',
  'guide.enemy.crumbmini.counter': '範囲ダメージならなんでも。',
  'guide.enemy.boss_coffee.behavior':
    '8 秒ごとに、周囲 1.5 マス以内のタワーを 2 秒間麻痺させます。HP が半分になると、2 体の小さなコーヒーのしみに分裂します。',
  'guide.enemy.boss_coffee.counter':
    '火力を同じ区間に固めず、遠距離タワーはルートから 2 マス以上離して置きましょう。分裂直後は 2 体がくっついているので、「大きな消しゴム」の使いどころです。',
  'guide.enemy.boss_coffee_small.behavior': 'コーヒーのしみが分裂したもの。同じようにタワーを麻痺させます。',
  'guide.enemy.boss_coffee_small.counter': '分裂直後のくっついているうちに、範囲ダメージを当てましょう。',
  'guide.enemy.boss_shredder.behavior': 'アーマーが 6 もあり、5 秒ごとに後ろへ消しカスを 2 体吐き出します。',
  'guide.enemy.boss_shredder.counter':
    'デスクライトはアーマーを無視します。消しゴムで先にアーマーを削りましょう。万年筆などの継続ダメージもアーマーを無視します。後半に範囲ダメージを置いて消しカスを片付けましょう。',
  'guide.enemy.boss_inkbottle.behavior':
    '10 秒ごとに、2.5 マス以内の仲間にシールドを付与します。HP が 30% になると 5 秒間ステルスになります。',
  'guide.enemy.boss_inkbottle.counter':
    '消しゴムでシールドをはがしましょう。迷路の後半にデスクライトを置くか、虫めがねや修正ペンを温存してステルスに備えます。',
  'guide.enemy.boss_alarm.behavior':
    '12 秒ごとに、すべての敵を 3 秒間 50% 加速させます。スタン無効。通すとライフが 8 減ります。エンドレスにのみ登場します。',
  'guide.enemy.boss_alarm.counter':
    '迷路は十分な長さにしましょう。スローとデスクライトで集中攻撃し、凍結や緊急ロックなどの神話アビリティはピンチのときに自動発動します。',

  'guide.enemy.rules.armor':
    '**アーマー**：受けるダメージは毎回アーマーの分だけ減り、最低でも 1 は通ります。デスクライトの光線、すべての継続ダメージ、スキル「大きな消しゴム」はアーマーを無視します。',
  'guide.enemy.rules.shield':
    '**シールド**：HP より先にシールドが減ります。シールドにアーマーは適用されません。消しゴムはシールドに 3 倍のダメージを与えます。',
  'guide.enemy.rules.air':
    '**飛行**：宿題ノートへまっすぐ飛び、迷路は効きません。対空できるタワーは鉛筆、デスクライト、定規、万年筆、ハエたたきです。終業チャイムと修正ペンは飛行する敵には効きません。',
  'guide.enemy.rules.stealth':
    '**ステルス**：ターゲットにできません。いずれかのタワーの 1.2 マス以内、デスクライトの 1.5 マス以内に近づいたとき、範囲攻撃が当たったとき、修正ペンや虫めがねの範囲に入ったときに姿を現します。',
  'guide.enemy.rules.elite':
    '**エリート**：高難易度で出現します。HP ×2.5、賞金と経験値 ×2 で、アフィックスを 1～4 個持ちます。詳しくは「アフィックス」をご覧ください。',

  // ───────────── アフィックス ─────────────
  'guide.affix.intro':
    '高難易度では、通常の敵が一定の確率で**エリート**になります。HP ×2.5、体が大きくなり、賞金と経験値 ×2、頭上にアフィックスのアイコンが表示されます。エリート 1 体が持つアフィックスは、ふつうで最大 1 個、むずかしいと悪夢で 2 個、魔境で 3 個、魔境 V 以降は 4 個です。',
  'guide.affix.counter': '対策',
  'guide.affix.hard.counter': 'デスクライト、消しゴム、継続ダメージ。',
  'guide.affix.swift.counter': 'のり、終業チャイム、修正ペン。',
  'guide.affix.regen.counter': '万年筆のインク跡で回復が半減。一気に火力を集中させましょう。',
  'guide.affix.shield.counter': '消しゴムはシールドに 3 倍のダメージ。',
  'guide.affix.split.counter': 'ホッチキスやコンパスなどの範囲ダメージ。',
  'guide.affix.stealth.counter': 'デスクライト、範囲ダメージ、虫めがね、修正ペン。',
  'guide.affix.reflect.counter': '光線以外のダメージに切り替えましょう。',
  'guide.affix.unstoppable.counter': '妨害は効きません。ダメージで押しきるのみ。',
  'guide.affix.rally.counter': 'ターゲット設定を「最強」か「先頭」にして、優先的に倒しましょう。',
  'guide.affix.note.1': '「妨害無効」と「迅速」は同時に付きません。',
  'guide.affix.note.2': '次のウェーブ予告に、エリートの数とアフィックスが表示されます。',
  'guide.affix.note.3': '消しゴムの神話アビリティは、ボス以外のエリート 1 体のアフィックスをすべて消し去ります。',

  // ───────────── スキル / パーク / タレント ─────────────
  'guide.skill.section.skills': 'アクティブスキル',
  'guide.skill.section.perks': 'プレイ中のパーク',
  'guide.skill.section.talents': '永続タレント',
  'guide.skill.intro':
    'スキルは 3 つ持ち込めます（タレント「大きなランドセル」で 4 つ目が解放）。スキルにゴールドはかからず、クールダウンで管理されます。',
  'guide.skill.rules.1': '開始時はすべて使用可能です。クールダウンは**戦闘中だけ進み**、ウェーブの合間は進みません。',
  'guide.skill.rules.2': '「スキル」画面でインクを使って強化でき、最大 Lv3 です。1 レベルごとにクールダウン −8%、効果 +15%。',
  'guide.skill.rules.3': '難易度が高いほどクールダウンは長くなります（かんたん ×0.8、魔境 X で約 ×1.38）。',
  'guide.skill.rules.4': '大きな消しゴムと定規なぎ払いのダメージはウェーブ数に応じて上がるので、後半でも役立ちます。',
  'guide.skill.cd': 'クールダウン {n} 秒',
  'guide.skill.charge': 'チャージ制',
  'guide.perk.intro':
    'エンドレスとカスタムでは 10 ウェーブごとに 1 回、キャンペーンではウェーブ 10 のあとに 1 回選びます。3 つから 1 つを選び、50 ゴールドで引き直せます。同じパークは 1 プレイにつき 1 回しか取れません（重複可能なものを除く）。',
  'guide.perk.rarity.common': 'コモン',
  'guide.perk.rarity.rare': 'レア',
  'guide.perk.rarity.epic': 'エピック',
  'guide.perk.needsTower': 'タワーを 1 基指定する必要あり',
  'guide.talent.intro':
    'メインメニューの「カバン」で購入でき、効果は永続します。どのレベルも星かインクで購入できます。星はキャンペーンの評価（最大 18 個）、インクはエンドレスとカスタムのリザルトで手に入ります。',
  'guide.talent.max': '最大 Lv{n}',
  'guide.talent.price': '1 レベルにつき星 {star} 個またはインク {ink}',
  'guide.talent.tip':
    '星は 1 レベルで完結する大物（大きなランドセル、文房具コレクター、おみくじ）に優先して使い、複数レベルの小さな強化はインクで少しずつ埋めましょう。',
  'guide.talent.pure':
    '**ピュアモード**：エンドレスの開始時にすべてのタレントをオフにできます（デイリーチャレンジは常にピュア）。スコアは他のエンドレスと同じエンドレスランキングに登録されます。',

  // ───────────── コンボとビルド ─────────────
  'guide.combo.section.combos': 'コンボ',
  'guide.combo.section.wall': '本の壁ボーナス',
  'guide.combo.section.archetypes': '8 つのビルド',
  'guide.combo.intro': '決まった 2 種類のタワーを**上下左右に隣り合わせて**置くと発動します。追加のコストはかかりません。',
  'guide.combo.wall.1': 'Lv2 の本の壁は、隣接する攻撃タワーの射程を ×1.05 にします。',
  'guide.combo.wall.2': 'Lv3 の本の壁は、さらに隣接する攻撃タワーのダメージを +5% します。',
  'guide.combo.wall.3': '主力タワーを壁の列に埋め込めば、上下 2 本の道がどちらも射程に入ります。',
  'guide.combo.vuln':
    '**被ダメージ増加は重ねがけできる**：デスクライト B、万年筆 B、消しゴム A、スキルの虫めがねなどによる「被ダメージ増加」は加算され、防衛ライン全体が強くなります。',
  'guide.arch.core': '中心',
  'guide.arch.how': '戦い方',
  'guide.arch.weak': '弱点',
  'guide.arch.maze.name': '迷路ビルド · くねくね回廊',
  'guide.arch.maze.core': '本の壁、ホッチキス、コンパス、のり。対空を少し添えて。',
  'guide.arch.maze.how':
    '壁で机を往復する横道に区切り、ホッチキスとコンパスを壁の列に埋め込んで上下 2 本の道を同時に攻撃します。のりはホッチキスの隣に置きます。',
  'guide.arch.maze.weak': '空襲ウェーブ、側面の入口からの近道、スローが効かない妨害無効の敵。',
  'guide.arch.grow.name': '育成ビルド · 少数精鋭',
  'guide.arch.grow.core': '電卓（B 分岐）と主力タワー 3～4 基、スキルはひらめき。',
  'guide.arch.grow.how':
    '急いでゴールドを使わず、経験値でタワーを育てます。強化は毎回経験値バーが半分を超えるまで待ち、Lv9 で経験値が満タンになったら半額で伝説にします。',
  'guide.arch.grow.weak': '序盤の火力不足。タワーが少ないので、麻痺させられると一帯が沈黙します。',
  'guide.arch.armor.name': 'アーマー破壊ビルド · ボスキラー',
  'guide.arch.armor.core': '消しゴム、デスクライト B、万年筆 B、ホッチキス B。',
  'guide.arch.armor.how':
    '消しゴムを迷路の前半に置いて先にアーマーを削り、デスクライトと万年筆を隣接させてコンボを発動、被ダメージ増加を重ねてアーマーの高い敵を集中攻撃します。',
  'guide.arch.armor.weak': 'イベント「宿題チェック」、反射持ちのエリート。速い敵の群れには範囲ダメージの補強が必要です。',
  'guide.arch.eco.name': '経済ビルド · 苦あれば楽あり',
  'guide.arch.eco.core': '貯金箱 ×3 と電卓、利息の管理。',
  'guide.arch.eco.how': '貯金箱 3 つをすべて電卓に隣接させてコンボを発動。所持ゴールドで利息を上限までもらい、後半に一気に伝説を並べます。',
  'guide.arch.eco.weak': '序盤は火力に穴があく。アリは所持ゴールドの割合で盗む。高難易度では元を取るのに時間がかかります。',
  'guide.arch.air.name': '対空ビルド · 空を守る',
  'guide.arch.air.core': 'ハエたたき ×2～3、デスクライト、定規。',
  'guide.arch.air.how': '飛行ルートはすべて宿題ノートの上方で合流します。そこにハエたたきを左右 1 基ずつ置きましょう。',
  'guide.arch.air.weak': 'イベント「扇風機オン」。ハエたたきは対地攻撃ができないので、作りすぎると地上が手薄になります。',
  'guide.arch.rush.name': '速攻ビルド · 早めに呼ぶ',
  'guide.arch.rush.core': '鉛筆、ホッチキス、のりなどコスパの良い火力。',
  'guide.arch.rush.how': '火力が足りたら早めに次のウェーブを呼んで報酬を稼ぎます。オートウェーブでは後半ほど報酬が増えます。',
  'guide.arch.rush.weak':
    'ウェーブが重なると負担が一気に増え、1 回通しただけで稼いだ報酬が帳消しになります。ボスウェーブの前は欲張らないように。',
  'guide.arch.mythic.name': '神話アビリティビルド · 自動でピンチを救う',
  'guide.arch.mythic.core': '要となるタワー 1～2 基で、できるだけ早く神話アビリティを取得する。',
  'guide.arch.mythic.how':
    '神話アビリティはピンチのときに自動発動します：全体拘束、マップ全体のステルス看破、飛行する敵を地上に引きずり下ろす、短時間だけ敵を通してもライフが減らない、など。',
  'guide.arch.mythic.weak': '序盤の投資が非常に大きく、中盤は火力不足になります。',
  'guide.arch.line.name': '定規・コンパス直線ビルド · 遠距離貫通',
  'guide.arch.line.core': '定規、コンパス（隣接でコンボ発動）、金属定規のノックバック。',
  'guide.arch.line.how': '長い直線の道を残し、その延長線上に定規を置けば、1 発で 1 列まるごと貫通します。コンパスは曲がり角を守ります。',
  'guide.arch.line.weak': 'イベントで地形が変わると直線が途切れやすい。散らばった敵には効率が落ちます。',
  'guide.arch.prism.name': 'プリズム陣形ビルド · 集光',
  'guide.arch.prism.core': 'デスクライト ×3～4、後半はレーザーポインター（伝説 A）を核にして、目にやさしいライト（B）を 1 台。',
  'guide.arch.prism.how':
    'デスクライトを約 2 マス間隔でボスの進路沿いに並べます（中心距離 2.5 マス以内）。リンクグループでは主灯だけが発射し、残りの補助灯が光を集めるので、ビームは照射し続けて徐々に強まります。通常のリンクグループは最大 4 台、レーザーポインターがいるグループは台数無制限です。目にやさしいライトはグループ全体のビームにマークと脆弱を付与します。',
  'guide.arch.prism.weak':
    '小型の敵や速い敵の群れ（単体ビームで、ターゲットが変わると強化がリセット）。鎖の途中のライトにコーヒーがかかるとグループが切れる。イベント「デスクライト停電」。アフィックス「反射」はダメージ半減。',

  // ───────────── AI 参戦 ─────────────
  'guide.ai.intro':
    '大規模言語モデルにプレイヤーと同じようにこのゲームを遊ばせたり、あなたのプレイ中に軍師を務めてもらったりできます。AI の操作はすべて、あなたのクリックと同じ検証を通るので不正はできません。AI のスコアもランキングに載り、「AI 補助」の印とモデル名が付きます（スイッチひとつで非表示にできます）。',
  'guide.ai.modes.title': '2 つの役割',
  'guide.ai.modes.1': '**AI プレイヤー**：モデルが 1 プレイを最後まで自力で戦います。その考えと操作のひとつひとつを観戦できます。',
  'guide.ai.modes.2': '**AI 軍師**：プレイするのはあなた。モデルは盤面を見て助言だけを出し、助言はワンタップで実行できます。',
  'guide.ai.setup.title': '3 つの接続方法',
  'guide.ai.relay.name': '中継サービスまたは公式 Key',
  'guide.ai.relay.desc':
    'メインメニューから「AI 参戦」に入り、モデル欄で中継サービスを選んで、サービスのアドレスと API Key を貼り付けます。「モデル一覧を取得」でモデルを 1 つ選び、「接続テスト」を押してください。リクエストはあなたのブラウザから入力したアドレスへ直接送られ、当方のサーバーは経由しません。',
  'guide.ai.local.name': 'ローカルモデル',
  'guide.ai.local.desc':
    '自分のパソコンで Ollama または LM Studio を動かし、このサイトからのクロスオリジンアクセスを許可します（Ollama は OLLAMA_ORIGINS を設定、LM Studio は Enable CORS をオン）。その後、設定画面で対応するローカルサービスを選びます。',
  'guide.ai.bridge.name': 'ローカルブリッジ',
  'guide.ai.bridge.desc':
    'プロバイダーが Web ページからの直接アクセスを許可していない場合に使います。パソコンでブリッジを起動し（npm run agent:bridge）、Web ページからペアリングコードで接続すると、ブリッジが代わりにモデルを呼び出します。Key はあなたのパソコンにだけ残ります。',
  'guide.ai.demo': 'Key がなくても試せます。「オフラインデモ」を選ぶと、内蔵の戦略で一連の流れを体験できます。',
  'guide.ai.tips.title': 'よくある質問',
  'guide.ai.tips.1':
    '**接続できない**：多くの場合、プロバイダーがブラウザからのクロスオリジンアクセスを許可していません。ローカルブリッジに切り替えてください。',
  'guide.ai.tips.2':
    '**Key が拒否される**：Key が正しいか、利用枠が残っているかを確認してください。利用上限を設定した専用の Key をおすすめします。',
  'guide.ai.tips.3':
    '**AI の考えを見たい**：対戦中に「思考とリクエスト」パネルを開くと、各判断、ツール呼び出し、使用量が時系列で表示されます。これらの内容はあなたのブラウザ内にだけ保存されます。',
  'guide.ai.open': 'AI 参戦を開く',

  // ───────────── よくある質問 ─────────────
  'guide.faq.save.q': '進行状況はどこに保存されますか？消えることはありますか？',
  'guide.faq.save.a':
    '進行状況はすべて、お使いのブラウザ内に自動で保存されます。ログインは不要です。サイトデータの消去、プライベートモードの使用、設定の「セーブを削除」で進行状況は失われます。端末間での同期は行われません。',
  'guide.faq.offline.q': 'オフラインで遊べますか？インストール方法は？',
  'guide.faq.offline.a':
    '遊べます。オンラインで一度開くと、データが端末にキャッシュされます。iPhone と iPad では Safari の「共有」から「ホーム画面に追加」を、Android やパソコンの Chrome・Edge ではメニューかアドレスバーの「インストール」を選んでください。',
  'guide.faq.resume.q': '途中でやめてしまいました。続きから遊べますか？',
  'guide.faq.resume.a':
    '遊べます。ウェーブを 1 つ終えるたびに自動で保存されます。メインメニューで「つづきから」を選ぶと、直前のウェーブ終了時点から再開できます。',
  'guide.faq.place.q': 'ここにタワーを置けないのはなぜですか？',
  'guide.faq.place.a':
    'よくある原因：道を完全にふさいでしまう、敵を閉じ込めてしまう、そのマスに敵がいる、入口や小物のマスである、空中投下の箱の予告中である、ゴールドが足りない、そのタワーがキャンペーンでまだ解放されていない。貯金箱は最大 3 つまでです。',
  'guide.faq.air.q': 'タワーが飛行する敵を攻撃できないのはなぜですか？',
  'guide.faq.air.a':
    '対空できるのは鉛筆、デスクライト、定規、万年筆、ハエたたきだけです。飛行する敵は宿題ノートへまっすぐ飛ぶので、対空タワーは宿題ノートの上方に置きましょう。すべての飛行ルートがそこで合流します。',
  'guide.faq.idle.q': 'タワーが急に攻撃しなくなったのはなぜですか？',
  'guide.faq.idle.a':
    '麻痺している（ボスのコーヒーのしみ、またはイベント「コーヒーをこぼした」）、「デスクライト停電」が起きている、あるいはターゲットがステルス中、ジャンプ中の輪ゴム、射程外である可能性があります。',
  'guide.faq.cooldown.q': 'スキルのクールダウンが進まないのはなぜですか？',
  'guide.faq.cooldown.a': 'スキルと神話アビリティのクールダウンは戦闘中だけ進みます。ウェーブの合間の準備時間には進みません。',
  'guide.faq.branch.q': '伝説の分岐を選び間違えました。変更できますか？',
  'guide.faq.branch.a':
    'できません。変えるには売却して作り直すしかなく、Lv10 の返還率は 25% です。選ぶ前に、この図鑑で 2 つの分岐の説明を確認できます。',
  'guide.faq.autowave.q': 'オートウェーブが速すぎます。オフにできますか？',
  'guide.faq.autowave.a':
    'できます。設定でウェーブの開始方法を手動に変えるか、開始画面で直接切り替えてください。変更は次のプレイから反映されます。ランキングは開始方法で分かれません。',
  'guide.faq.friend.q': '友だちと同じ内容で遊ぶには？',
  'guide.faq.friend.a':
    'シードを友だちに送り、相手が開始画面で入力して同じマップを選びます。カスタムモードなら共有コードも使えば、ルールもまったく同じになります。',
  'guide.faq.perf.q': 'スマホが熱くなったり、動作が重くなったりしたら？',
  'guide.faq.perf.a': '設定で画質を「低」にして、3× 速度の使用を控えてください。',
  'guide.faq.lang.q': '言語と外観を切り替えるには？',
  'guide.faq.lang.a': 'メインメニューの「設定」から言語を切り替えられます。简体中文、繁體中文、English、日本語に対応しています。',
  'guide.faq.shortcuts.title': 'ショートカット一覧',
  'guide.faq.shortcuts.col.key': 'キー',
  'guide.faq.shortcuts.col.action': '機能',
  'guide.faq.shortcuts.build': '{name}を選択',
  'guide.faq.shortcuts.skills': '1～4 番目のスキル',
  'guide.faq.shortcuts.axis': '定規なぎ払いの横 / 縦を切り替え',
  'guide.faq.shortcuts.space': '次のウェーブを開始 / 早めに呼ぶ',
  'guide.faq.shortcuts.speed': '速度 1× / 2× / 3× を切り替え',
  'guide.faq.shortcuts.pause': '一時停止 / 再開',
  'guide.faq.shortcuts.upgrade': '選択中のタワーを強化（伝説以降：一番レベルの低い専門を取得）',
  'guide.faq.shortcuts.sell': '選択中のタワーを売却',
  'guide.faq.shortcuts.esc': '現在の操作をキャンセル',
  'guide.faq.shortcuts.key.space': 'Space',
  'guide.faq.shortcuts.key.rightClick': '右クリック',

  // ───────────── 紹介ページ /about ─────────────
  'guide.about.meta.title': 'デスクディフェンス Desk Defense · 文房具で迷路を作るタワーディフェンス',
  'guide.about.meta.desc':
    'デスクディフェンスは、無料で遊べるブラウザ向けの迷路タワーディフェンスです。鉛筆、ホッチキス、デスクライトで迷路を作り、消しカス、紙飛行機、コーヒーのしみに立ち向かいましょう。12 種類のタワー、5 つの形態、エンドレスの魔境、全体ランキングとデイリーチャレンジ。スマホでもパソコンでも、オフラインでも遊べます。',
  'guide.about.skip': '本文へスキップ',
  'guide.about.nav.label': 'ページナビゲーション',
  'guide.about.nav.features': '特徴',
  'guide.about.nav.towers': 'タワー',
  'guide.about.nav.how': '遊び方',
  'guide.about.nav.faq': 'よくある質問',
  'guide.about.lang.label': '言語',
  'guide.about.theme.label': '外観',
  'guide.about.theme.auto': 'システムに合わせる',
  'guide.about.theme.light': 'ライト',
  'guide.about.theme.dark': 'ダーク',
  'guide.about.brand': 'デスクディフェンス',
  'guide.about.hero.kicker': '無料 · ブラウザを開くだけで遊べる',
  'guide.about.hero.title': 'デスクディフェンス',
  'guide.about.hero.tagline': '文房具で迷路を作って、宿題ノートを守りぬこう。',
  'guide.about.hero.lead':
    '鉛筆、ホッチキス、のりボトル、デスクライトで防衛ラインを築き、消しカス、紙飛行機、コーヒーのしみに立ち向かいます。タワーはそのまま壁になる——敵がどう進むかは、あなたしだいです。',
  'guide.about.hero.play': 'ゲームを始める',
  'guide.about.hero.guide': '図鑑を見る',
  'guide.about.hero.note': 'ダウンロードも登録も不要。進行状況は端末に保存されます。',
  'guide.about.stats.towers': '種類のタワー',
  'guide.about.stats.forms': 'つの形態',
  'guide.about.stats.enemies': '種類の敵とボス',
  'guide.about.stats.events': '種類のランダムイベント',
  'guide.about.features.title': 'ゲームの特徴',
  'guide.about.feature.maze.title': '迷路タワーディフェンス',
  'guide.about.feature.maze.desc':
    '12 × 14 の盤面にタワーを自由に配置。タワーは道をふさぎます。5 ゴールドの本の壁で道を遠回りさせ、敵を射程の中でぐるぐる歩かせましょう。',
  'guide.about.feature.towers.title': '12 種類のタワー、5 つの形態',
  'guide.about.feature.towers.desc':
    'どのタワーも下書き、上質、金箔、伝説へと成長し、専門を取得して神話になります。伝説には A / B の 2 つの分岐があり、神話アビリティは自動発動、段階ごとに見た目も変わります。',
  'guide.about.feature.field.title': '動く戦場',
  'guide.about.feature.field.desc':
    '入口は増え、箱は空から降り、デスクライトは停電し、コーヒーはこぼれます。23 種類のランダムイベントで、毎回ちがう展開に。',
  'guide.about.feature.endless.title': 'エンドレスの魔境',
  'guide.about.feature.endless.desc':
    'キャンペーン全 3 章のあとはエンドレスモード。かんたん、ふつう、むずかしい、悪夢、そして魔境 I～X へ。ランダムなアフィックスを持つエリートを相手に、どのウェーブまで耐えられるでしょうか。',
  'guide.about.feature.online.title': '全体ランキングとデイリーチャレンジ',
  'guide.about.feature.online.desc':
    '毎日 1 つ、シード固定の机で全員が同じマップを競います。エンドレス・デイリー・キャンペーンの 3 つの全体ランキングがあり、スコアは自動で送信されます。',
  'guide.about.feature.ai.title': 'AI 参戦',
  'guide.about.feature.ai.desc':
    '自分の大規模言語モデルをつないで 1 プレイまるごと任せたり、あなたのプレイ中に軍師を務めてもらったり。中継サービス、ローカルモデル、ローカルブリッジに対応しています。',
  'guide.about.feature.pwa.title': 'マルチデバイスとオフライン',
  'guide.about.feature.pwa.desc':
    'パソコン、タブレット、スマホ、横向きでも縦向きでも遊べます。ホーム画面に追加すれば全画面で動き、通信がなくても遊べます。',
  'guide.about.towers.title': 'あなたの文房具たち',
  'guide.about.towers.lead': '1 本の鉛筆から始まり、やがて神話へ。',
  'guide.about.towers.evolution': '鉛筆タワーの 5 つの形態',
  'guide.about.enemies.title': 'こんな厄介者たちも',
  'guide.about.enemies.lead': '消しカスは群れで押し寄せ、紙飛行機は迷路を無視し、コーヒーのしみはタワーを麻痺させます。',
  'guide.about.how.title': '遊び方',
  'guide.about.how.1.title': '迷路を作る',
  'guide.about.how.1.desc': '敵は常に最短の道を進みます。本の壁とタワーで道を遠回りさせましょう。ただし完全にふさぐことはできません。',
  'guide.about.how.2.title': '全ウェーブを守りぬく',
  'guide.about.how.2.desc': '次のウェーブ予告を見て守りを固めましょう。スロー、アーマー破壊、対空、どれも欠かせません。',
  'guide.about.how.3.title': 'タワーを育てる',
  'guide.about.how.3.desc': 'タワーは敵を攻撃して経験値をため、たまっているほど強化が安くなります。伝説になるときに分岐を選びます。',
  'guide.about.how.4.title': 'より高い難易度に挑む',
  'guide.about.how.4.desc': '星とインクでタレントとスキルを解放し、エンドレスの魔境とランキングを目指しましょう。',
  'guide.about.board.alt': 'イメージ図：本の壁が敵のルートをジグザグに曲げている',
  'guide.about.board.caption': 'タワーは壁になる：ルートが長いほど、どのタワーもたくさん攻撃できます。',
  'guide.about.faq.title': 'よくある質問',
  'guide.about.faq.1.q': '料金や登録は必要ですか？',
  'guide.about.faq.1.a':
    '必要ありません。ゲームは完全無料で広告もなく、Web ページを開くだけで遊べます。進行状況はお使いのブラウザに保存されます。',
  'guide.about.faq.2.q': 'スマホで遊べますか？',
  'guide.about.faq.2.a':
    '遊べます。スマホ、タブレット、パソコンで同じ盤面を使い、タッチ操作にはすべてプレビューと確定があります。ホーム画面に追加すれば、全画面でもオフラインでも遊べます。',
  'guide.about.faq.3.q': '1 プレイはどのくらいかかりますか？',
  'guide.about.faq.3.a': 'キャンペーンは 1 章 20 ウェーブで、およそ 15～25 分です。途中でやめても自動で保存され、次回続きから遊べます。',
  'guide.about.faq.4.q': 'AI 参戦には何が必要ですか？',
  'guide.about.faq.4.a':
    'ご自身のモデルサービスが必要です。中継サービスや公式の API Key、ローカルの Ollama や LM Studio が使えます。Key がなくてもオフラインデモで体験できます。',
  'guide.about.faq.5.q': '対応言語は？',
  'guide.about.faq.5.a': '简体中文、繁體中文、English、日本語です。いつでも切り替えられます。',
  'guide.about.cta.title': '机の準備はできています',
  'guide.about.cta.lead': '第 1 章は十数分で遊べます。',
  'guide.about.footer.play': 'ゲームを始める',
  'guide.about.footer.guide': '図鑑と遊び方',
  'guide.about.footer.leaderboard': 'ランキング',
  'guide.about.footer.source': 'ソースコード（GitHub）',
  'guide.about.footer.community': 'LINUX DO コミュニティ',
  'guide.about.footer.label': 'フッターリンク',
  'guide.about.footer.note': 'デスクディフェンス Desk Defense、ブラウザで遊べるタワーディフェンスゲーム。',
  'guide.enemy.goldbag.behavior':
    'ルートをすばやく駆け抜け、2 秒攻撃されないと急速に回復します。倒すと硬貨を大量にばらまき（自動で回収）、逃すとライフは減りませんが大量のゴールドを盗まれます。',
  'guide.enemy.goldbag.counter':
    '集中砲火や大きな消しゴムなどの瞬間火力スキルで一気に倒しましょう。減速や拘束で攻撃を当て続け、回復の隙を与えないこと。',
  'guide.affix.golden.counter':
    '黄金エリートは頑丈ですが、倒すと硬貨を大量に落とします。優先して集中攻撃しましょう。硬貨は自動で回収されます。',
} satisfies Dict;
