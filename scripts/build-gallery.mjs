// 把 art/ 下的所有 SVG 内联进 art/gallery.html，方便直接用浏览器打开预览（无需服务器）。
// art/ 是 scripts/doodle-art.mjs 生成的涂鸦画法成品，art-src/ 是原图；总览页两者并排，原图可以用开关隐藏。
// 用法：node scripts/build-gallery.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(root, 'art');
const artSrc = join(root, 'art-src');

const list = (dir) =>
  existsSync(join(art, dir))
    ? readdirSync(join(art, dir))
        .filter((f) => f.endsWith('.svg'))
        .sort()
    : [];

// 内联多个 SVG 时，渐变 / 滤镜的 id 可能重名，给每个文件加前缀避免冲突
let uid = 0;
const inline = (dir, file, base = art) => {
  if (!existsSync(join(base, dir, file))) return null;
  const p = `s${uid++}_`;
  let svg = readFileSync(join(base, dir, file), 'utf8').replace(/<\?xml[^>]*>/, '');
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const defs = ids.filter((id) => new RegExp(`url\\(#${id}\\)|href="#${id}"`).test(svg));
  for (const id of defs) {
    svg = svg
      .replaceAll(`id="${id}"`, `id="${p}${id}"`)
      .replaceAll(`url(#${id})`, `url(#${p}${id})`)
      .replaceAll(`href="#${id}"`, `href="#${p}${id}"`);
  }
  return svg;
};

const TOWERS = [
  ['wall', '书本墙'],
  ['pencil', '铅笔'],
  ['stapler', '订书机'],
  ['glue', '胶水'],
  ['lamp', '台灯'],
  ['compass', '圆规'],
  ['eraser', '橡皮擦'],
  ['ruler', '尺子'],
  ['pen', '钢笔'],
  ['calculator', '计算器'],
  ['piggy', '存钱罐'],
  ['swatter', '苍蝇拍'],
];
const TIERS = [
  ['t1', 'T1 草稿'],
  ['t2', 'T2 精良'],
  ['t3', 'T3 镀金'],
  ['t4a', 'T4 传奇 A'],
  ['t4b', 'T4 传奇 B'],
  ['t5a', 'T5 神话 A'],
  ['t5b', 'T5 神话 B'],
];
const NAMES = {
  crumb: '橡皮屑',
  inkdot: '墨点',
  paperclip: '回形针',
  plane: '纸飞机',
  paperball: '纸团',
  sticky: '便利贴',
  rubberband: '橡皮筋',
  whiteout: '修正液',
  ant: '蚂蚁',
  invisink: '隐形墨水',
  tape: '胶带卷',
  moth: '飞蛾',
  boss_coffee: '咖啡渍',
  boss_shredder: '碎纸机',
  boss_inkbottle: '墨水瓶',
  boss_alarm: '闹钟',
  goldbag: '金币袋怪',
  hard: '坚硬',
  swift: '迅捷',
  regen: '再生',
  shield: '护盾',
  split: '分裂',
  stealth: '隐身',
  reflect: '反光',
  unstoppable: '免控',
  rally: '激励',
  golden: '金色',
  eraser_strike: '大橡皮',
  bell: '下课铃',
  whiteout_zone: '涂改液',
  caffeine: '咖啡因',
  ruler_sweep: '横扫尺',
  scholarship: '奖学金',
  relocate: '搬家',
  inspiration: '灵感闪现',
  magnifier: '放大镜',
  seal_tape: '封箱胶带',
  pencil_a: '弹幕',
  pencil_b: '调色盘',
  stapler_a: '连环钉',
  stapler_b: '拆解',
  glue_a: '封冻',
  glue_b: '熔胶海',
  lamp_a: '过载',
  lamp_b: '白昼',
  compass_a: '满圆',
  compass_b: '深钻',
  eraser_a: '全面修改',
  eraser_b: '擦除',
  ruler_a: '横扫千军',
  ruler_b: '精准测量',
  pen_a: '挥毫',
  pen_b: '不及格',
  calculator_a: '精算',
  calculator_b: '速算',
  piggy_a: '砸罐',
  piggy_b: '紧急锁门',
  swatter_a: '电网',
  swatter_b: '天网',
  lamp_outage: '台灯跳闸',
  fan: '风扇转起来',
  books_fall: '书本倒下',
  homework_check: '作业检查',
  coffee_spill: '咖啡打翻',
  reinforce: '敌军增援',
  coins: '掉落零花钱',
  inspiration_ev: '灵感闪现',
  nap: '午休铃',
  praise: '老师表扬',
  supply_crate: '补给箱',
  tidy: '桌面整理',
  wind: '窗外起风',
  tea_break: '茶歇时间',
  medic_squad: '急救小队',
  shield_supply: '护盾补给',
  frenzy: '狂暴',
  bounty: '赏金时刻',
  golden_elite: '金色精英',
  training: '加练',
};

const towerFiles = new Set(list('towers'));
const cell = (svg, label, src = null) =>
  `<figure><div class="pair">${svg ? `<div class="tile">${svg}</div>` : '<div class="tile missing">缺</div>'}${
    src ? `<div class="tile src">${src}</div>` : ''
  }</div><figcaption>${label}</figcaption></figure>`;

let towerRows = '';
for (const [id, name] of TOWERS) {
  const files = id === 'wall' ? ['l1', 'l2', 'l3'] : TIERS.map((t) => t[0]);
  const cells = files.map((t) => {
    const f = `${id}_${t}.svg`;
    const label = id === 'wall' ? `Lv${t[1]}` : TIERS.find((x) => x[0] === t)[1];
    return cell(towerFiles.has(f) ? inline('towers', f) : null, label, inline('towers', f, artSrc));
  });
  towerRows += `<div class="row"><h3>${name}<small>${id}</small></h3><div class="cells">${cells.join('')}</div></div>`;
}

const grid = (dir) =>
  list(dir)
    .map((f) => {
      const id = f.replace('.svg', '');
      return cell(inline(dir, f), `${NAMES[id] ?? id}<small>${id}</small>`, inline(dir, f, artSrc));
    })
    .join('');

// 小尺寸检查：每一类挑几张有代表性的（神话塔、Boss、图标），外加全部素材的 24px 总览
const SIZES = [48, 32, 24, 16];
const sized = (dir, id) => {
  const f = `${id}.svg`;
  if (!existsSync(join(art, dir, f))) return '';
  return `<figure><div class="tile sz">${SIZES.map((n) => `<span style="--s:${n}px">${inline(dir, f)}</span>`).join('')}</div><figcaption>${NAMES[id] ?? id}<small>${dir}/${id}</small></figcaption></figure>`;
};
const SIZE_SAMPLES = [
  ['towers', ['pencil_t1', 'pencil_t3', 'pencil_t5a', 'lamp_t4a', 'lamp_t5b', 'pen_t4b', 'calculator_t5a', 'piggy_t5b', 'wall_l2']],
  ['enemies', ['crumb', 'ant', 'paperclip', 'plane', 'moth', 'boss_coffee', 'boss_alarm', 'boss_shredder', 'boss_inkbottle']],
  ['affixes', ['hard', 'swift', 'stealth', 'rally']],
  ['abilities', ['pencil_a', 'glue_b', 'lamp_a', 'swatter_b']],
  ['events', ['coins', 'fan', 'nap', 'supply_crate']],
];
const all24 = ['towers', 'enemies', 'affixes', 'abilities', 'events']
  .map(
    (dir) =>
      `<div class="strip"><b>${dir}</b>${list(dir)
        .map((f) => `<span title="${dir}/${f}">${inline(dir, f)}</span>`)
        .join('')}</div>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>书桌防线 · 素材预览</title>
<style>
  :root { --bg:#f4f1e6; --ink:#26262f; --card:#fdfcf7; --line:#b4c8e2; --src:#f1e6d2 }
  * { box-sizing:border-box }
  body { margin:0; padding:24px 16px 48px; background:var(--bg); color:var(--ink);
         font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans SC",sans-serif }
  main { max-width:1500px; margin:0 auto }
  h1 { margin:0 0 4px; font-size:24px } h2 { margin:32px 0 12px; font-size:18px }
  h3 { margin:0; font-size:15px; min-width:96px } small { display:block; opacity:.55; font-weight:400; font-size:11px }
  .row { display:flex; gap:16px; align-items:center; padding:12px 0; border-top:1px solid var(--line); flex-wrap:wrap }
  .cells, .grid { display:flex; gap:12px; flex-wrap:wrap }
  figure { margin:0; text-align:center; font-size:12px }
  .pair { display:flex; gap:2px }
  .tile { width:104px; height:104px; background:var(--card); border-radius:10px; display:grid; place-items:center;
          box-shadow:inset 0 0 0 1px var(--line) }
  .tile svg { width:92px; height:92px }
  .tile.src { width:60px; height:104px; background:var(--src) } .tile.src svg { width:52px; height:52px }
  body.nosrc .tile.src { display:none }
  .tile.missing { color:#ff5a5f; font-weight:600 }
  .tile.sz { width:auto; height:auto; padding:8px 10px; display:flex; gap:10px; align-items:end }
  .tile.sz span { display:block; line-height:0 } .tile.sz svg { width:var(--s); height:var(--s) }
  .strip { display:flex; flex-wrap:wrap; gap:6px; align-items:center; padding:8px 10px; margin-bottom:6px; background:var(--card);
           border-radius:10px; box-shadow:inset 0 0 0 1px var(--line) }
  .strip b { min-width:72px; font-size:12px } .strip span { line-height:0 } .strip svg { width:24px; height:24px }
  label { cursor:pointer; user-select:none; margin-right:12px }
  body.path { --card:#fbf1d6 }
  body.dark { --bg:#161a28; --card:#1d2233; --line:#3a4568; --src:#2b2522; color:#eef1f8 }
</style></head><body><main>
<h1>书桌防线 · 素材预览</h1>
<p>由 <code>scripts/build-gallery.mjs</code> 生成。大图是 <code>art/</code> 里的涂鸦画法成品（<code>npm run art:doodle</code> 生成），旁边的小图是 <code>art-src/</code> 里的原图。
<label><input type="checkbox" checked onchange="document.body.classList.toggle('nosrc',!this.checked)"> 显示原图</label>
<label><input type="checkbox" onchange="document.body.classList.toggle('dark',this.checked)"> 深色背景对比</label></p>
<h2 id="towers">防御塔 · 形态</h2>${towerRows}
<h2 id="sizes">小尺寸检查（48 / 32 / 24 / 16 px）</h2>
${SIZE_SAMPLES.map(([dir, ids]) => `<div class="grid" style="margin-bottom:10px">${ids.map((id) => sized(dir, id)).join('')}</div>`).join('')}
<h2 id="all24">全部素材 · 24 px</h2>${all24}
<h2 id="enemies">敌人与 Boss</h2><div class="grid">${grid('enemies')}</div>
<h2 id="affixes">精英词缀</h2><div class="grid">${grid('affixes')}</div>
<h2 id="abilities">神话塔主动能力</h2><div class="grid">${grid('abilities')}</div>
<h2 id="events">随机事件</h2><div class="grid">${grid('events')}</div>
<script>
  // 截图 / 核对用：?dark 深色纸、?path 路径纸带色、?nosrc 隐藏原图
  const q = new URLSearchParams(location.search);
  for (const k of ['dark', 'nosrc', 'path']) if (q.has(k)) document.body.classList.add(k);
</script>
</main></body></html>`;

writeFileSync(join(art, 'gallery.html'), html);
console.log('wrote art/gallery.html');
