// 窄屏断点一致性门禁（纯 node / 读文本 / <0.2s / 2026-12-12 · 复核补）
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────
// 「窄屏」这个判定散落在**六处**，每一处都必须同值，否则产品会自相矛盾：
//   index.html  4 条 @media (max-width:768px),(hover:none)   —— CSS 版式
//   src/main.js                    isNarrow()  的 matchMedia  —— 面板分组折叠
//   src/11h-guide.js guideTouchUI / _mqNarrow 的 matchMedia  —— 引导与触控 UI（批四十二从 11-loop 搬来；11-loop 余部仍有 _mqNarrow）
//   src/11c-ux.js                  速览条的窄屏定位 @media
//   probe/mobile-panel-guard.mjs   panelState() 的 matchMedia —— 门禁自己的口径
// 历史事故（2026-10-12）：断点从 520 抬到 768 时，CSS 改了、两处 JS 的 matchMedia
// 没跟上 ⇒ 在 521~767 且 hover:hover 的窄桌面窗口里，**CSS 判窄屏、JS 判桌面**，
// 引导会替用户把面板展开（本该折着）。门禁四个视口恰好都不落在那条带里 ⇒ **全绿**。
//
// 这类漂移与本项目别的"静默缺陷"同族：不报错、不崩、门禁全绿，只在某个视口宽度现形。
//
// ── 判据 ────────────────────────────────────────────────────────────────
//   B1 所有 `max-width:<N>px` 的窄屏断点必须是**同一个值**（当前 768）
//   B2 该值必须同时出现在 CSS（index.html）与 JS（main / 11-loop）两侧
//   B3 自检：把一处改成 520 喂进去，B1 必须报红（判据有牙）
//   B4 注释里"应一并改成 768"这种**过时待办**必须为零（改完了就把话说干净）
//      —— 只查"应一并改成/仍写死"这类明确的未完成表述，不碰正常叙述
//
// ⚠️ 边界：本门只管**窄屏断点这一个数**。340px 那种局部微调（字号档）不在此列，
//    它不参与"窄屏与否"的判定。
// 用法: node probe/breakpoint-sync.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};

/* 参与"窄屏判定"的文件（顺序即报错时的提示顺序）。340px 之类局部档不入列。 */
const NARROW_FILES = [
  'index.html',
  'src/main.js',
  'src/11l-hover.js',   // 批一百零四：悬停段（含 _mqNarrow 的 matchMedia）自 11-loop 搬入 11l-hover.js
  'src/11h-guide.js',
  'src/11c-ux.js',
  'probe/mobile-panel-guard.mjs',
];
/* 只认「窄屏断点」这一种写法：max-width 与 (hover:none) 同条出现，或 matchMedia 里带那个值。
   直接抓所有 `max-width:<N>px` 再过滤掉已知的**非窄屏档**（340 = 字号档）。 */
const NON_NARROW = new Set([340]);

export function scanBreakpoints(sources){
  const found = new Map();               // 文件 → Set(断点值)
  for (const [file, text] of Object.entries(sources)){
    /* ⚠️ 必须先剥注释：历史沿革里写着「旧条件 (max-width:520px)」，那是**叙述**
       不是生效的断点。第一版直接全文正则，权威值被算成了 520（注释比代码还多）。 */
    const code = String(text)
      .replace(/\/\*[\s\S]*?\*\//g, '')      // 块注释
      .replace(/^\s*\/\/.*$/gm, '');         // 行注释
    const vals = new Set();
    for (const m of code.matchAll(/max-width:(\d+)px/g)){
      const v = +m[1];
      if (!NON_NARROW.has(v)) vals.add(v);
    }
    if (vals.size) found.set(file, vals);
  }
  return found;
}

/* ── 真值：窄屏断点取 index.html 里出现最多的那个（CSS 是版式的权威）── */
function authorityValue(found){
  const counts = new Map();
  for (const [file, vals] of found){
    if (!file.endsWith('.html')) continue;       // 只看 CSS
    for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  }
  if (!counts.size) return null;
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function run(sources, { quiet = false } = {}){
  const found = scanBreakpoints(sources);
  const truth = authorityValue(found);

  /* B1 断点唯一 */
  const allVals = new Set();
  for (const vals of found.values()) for (const v of vals) allVals.add(v);
  const stray = [...allVals].filter(v => v !== truth);
  if (!quiet) check('B1 窄屏断点全仓同值', stray.length === 0,
    stray.length ? `权威值 ${truth}px，异值 ${stray.join(', ')}px` : `全部 ${truth}px（${found.size} 个文件）`);

  /* B2 CSS 与 JS 两侧都覆盖 */
  const cssHas = [...found].some(([f, v]) => f.endsWith('.html') && v.has(truth));
  /* 批一百零四：_mqNarrow 的 matchMedia 在 11l-hover.js（自 11-loop 搬出） */
  const jsHas = ['src/main.js', 'src/11l-hover.js'].every(f => found.get(f)?.has(truth));
  if (!quiet) check('B2 CSS 与 JS 两侧都钉了同一个断点', cssHas && jsHas,
    `CSS=${cssHas ? '✓' : '✗'}  main/11-loop=${jsHas ? '✓' : '✗'}`);

  /* B3 自检：造一个异值必须被抓到 */
  const mutated = { ...sources, 'src/main.js': String(sources['src/main.js']).replace(/max-width:768px/, 'max-width:520px') };
  const mb = scanBreakpoints(mutated);
  const mAll = new Set(); for (const v of mb.values()) for (const x of v) mAll.add(x);
  const selfOk = [...mAll].some(v => v !== authorityValue(mb));
  if (!quiet) check('B3 自检：改一处成 520px ⇒ B1 必须报红', selfOk, selfOk ? '报红 ✓ 有牙' : '**没抓到，判据失效**');

  /* B4 过时待办 */
  /* B4 过时待办：只抓**明确的"还没做"**表述。
     ⚠️ 别抓条件句：「两者只要有一个还停在 520px，本档就会红」是**正确的**
        门禁自述（它描述的是缺陷回归时的表现），不是待办。第一版把它也算进来，
        属于把"活的门禁注释"误判成"死账"。 */
  const staleRe = /(应一并改成|尚未接到|仍写死\s*[`'"]?\(max-width:\d+)/g;
  const stale = [];
  for (const [file, text] of Object.entries(sources)){
    for (const m of String(text).matchAll(staleRe)){
      const ln = String(text).slice(0, m.index).split('\n').length;
      stale.push(`${file}:${ln}「${m[0]}」`);
    }
  }
  if (!quiet) check('B4 注释里没有「应一并改成 768」这类过时待办', stale.length === 0,
    stale.length ? stale.join('；') : '零处');

  return results;
}

/* ── 主流程 ── */
const sources = {};
for (const f of NARROW_FILES) sources[f] = read(f);

console.log('[breakpoint-sync] 窄屏断点一致性');
run(sources);

/* 未在名单里、但含窄屏断点的文件，点出来供人工判断（不判红） */
const extra = [];
for (const f of fs.readdirSync(path.join(ROOT, 'src')).filter(x => x.endsWith('.js'))){
  const p = 'src/' + f;
  if (NARROW_FILES.includes(p)) continue;
  const t = read(p);
  if (/max-width:(\d+)px/.test(t) && /hover:none/.test(t)) extra.push(p);
}
if (extra.length) console.log(`  ⚠ 名单外还含窄屏媒体查询：${extra.join(', ')}（如属同一判定，请加进 NARROW_FILES）`);

const failed = results.filter(r => !r.ok).length;
console.log(`\n[breakpoint-sync] ${failed ? 'FAILED' : 'ALL PASS'}（${results.length} 项）`);
process.exit(failed ? 1 : 0);
