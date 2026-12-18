// 体量守卫门禁（纯 node / acorn 解析 / 约 1s / 2026-12-17 · 工程治理第 2–8 周"减脂 + 硬化"）
//
// ── 为什么要有这一门 ──────────────────────────────────────────────────────
// 体量是"敢改"的天花板：16-actors.js 曾长到 6080 行，一个 advance() 965 行，
// 谁改都得整读大文件、靠猜作用域。口头说"下次注意"没用 —— 只有门禁把现状钉住，
// 债务才既不会悄悄变大，也不会被当成已经还清。
//
// ── 判据（三档 + 冻结台账 + 到期）────────────────────────────────────────
//   软限：单个 src/*.js 模块 ≤ 800 行；单函数（带块体的声明/表达式/箭头）≤ 120 行。
//         超软限的现存条目登记在下方台账里，只许降不许升（记录值 = 冻结上限）。
//   硬限：单个模块 ≤ 1500 行。超硬限的条目必须带 owner 与 expires（UTC 到期日）；
//         到期后仍 > 1500 ⇒ 判红（和 probe/_quarantine.mjs 同一套"到期自动失效"口径）。
//   卫生：台账里已经降到限内/已消失的条目 ⇒ 不判红，但提示从台账删掉（销账）；
//         台账里有、磁盘上找不到的 ⇒ 判红（笔误或改名后没销账，防止台账变成摆设）。
//   口径：模块行数 = '\n' 个数（与 probe/gate-count-sync.mjs 的 srcLines 同口径）；
//         函数长度 = end.line − start.line + 1（含签名行；与 Acorn 的行号一致）。
//   匿名函数命名：同文件内按出现顺序 (anon#1)、(anon#2)…（确定性；在它前面插入新的
//         大匿名函数会改变序号 ⇒ 门会报"新债"，届时人工核对并改台账）。
//
// ── 自检（有牙）──────────────────────────────────────────────────────────
//   M1 新文件 900 行未入台账 ⇒ G2 红        M2 台账文件比冻结值多 1 行 ⇒ G2 红
//   M3 新函数 121 行未入台账 ⇒ G3 红        M4 台账函数比冻结值多 1 行 ⇒ G3 红
//   M5 硬限模块超冻结值 ⇒ G1 红             M6 硬限条目过期且仍 >1500 ⇒ G5 红
//   M7 台账残留（已降到限内/已消失）⇒ 不红并提示销账（阳性对照）
// 用法: node probe/module-size-guard.mjs            （打印台账摘要+结论）
//       node probe/module-size-guard.mjs --ledger  （按当前磁盘重新生成台账行，改完代码核对用）
//       node probe/module-size-guard.mjs --debt    （列出全部超限条目与余量）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SOFT_MODULE = 800, HARD_MODULE = 1500, SOFT_FUNCTION = 120;

/* ── 冻结台账（真值；2026-12-17 治理硬化批建账）────────────────────────────
   软限模块：超出 800 行的全部现存模块。值 = 冻结上限；只许减不许增。
   硬限模块：超出 1500 行的现存模块 = 台账里值 > 1500 的那些，到期日见 HARD_EXPIRES。 */
export const FROZEN_MODULES = Object.freeze({
  '16-actors.js': 1314,   // 2026-12-18 批四十：到访舞台簇 1206 行（19 个顶层声明 visitWeatherOK/tickCarriage/driveTour/setGroomVisible/startVisit/_avoidReveal/avoidCameraReveal/resetVisit/homingFinish/tickVisit/groomOnDuty/visitMustAbort 等）搬去 16s-actor-stage.js（2526→1314，≤1500 硬限销账；仍 >800 属软限，只降冻结值）
  '16s-actor-stage.js': 1244,   // 2026-12-18 批四十：新模块（16-actors 舞台簇 1206 行搬家 + 头注释 19 + import 18 + 空行 1）；纯搬家，函数体逐字节未改；只降冻结值
  '11-loop.js': 3103,   // 2026-12-18 批四十一：「造园推演」分层点亮控制器 + 独立推演 + 离屏预热 153 行（_revealAuto/_enforceRevealVisibility/setRevealStage/stopStandaloneReveal/startStandaloneReveal/tickStandaloneReveal/REVEAL_WARM 等）搬去 11g-reveal.js（3255→3103；仍 >1500 属硬限，只降冻结值）
  '12-env.js': 1879,
});

/* 硬限（>1500 行）条目的到期日：到期后仍超硬限即判红。 */
export const HARD_EXPIRES = '2027-03-31';

/* 超软限函数台账：键 = `文件 :: 函数名`，值 = 冻结上限（行）。只许减不许增。 */
export const FROZEN_FUNCTIONS = Object.freeze({
  '02-scene.js :: makeSkyMat': 259,
  '02-scene.js :: makeRainbowMesh': 176,
  '03-factory.js :: makeChineseRoof': 317,
  '04-buildings.js :: makeYuanxiangHall': 488,
  '04-buildings.js :: makeCorridor': 121,
  '05-water.js :: makePond': 176,
  '05-water.js :: makeArchBridge': 132,
  '06b-atmos.js :: makeLensWeather': 166,
  '06h-hero-stone.js :: makeTaihuHeroGeo': 438,   // 2026-12-18 批八：随搬家改归属键（函数体未改，冻结值不变）
  '06j-herbs.js :: makeBamboo': 174,
  '06j-herbs.js :: makeWisteria': 180,
  '06j-herbs.js :: makeAquatic': 164,
  '06j-mist.js :: makeMistField': 127,   // 2026-12-18 批四：随搬家改归属键（函数体未改，冻结值不变）
  '06k-willow.js :: makeWillow': 512,
  '06o-peach-tree.js :: makePeachTree': 773,   // 2026-12-18 批二十一：随搬家改归属键（函数体未改，冻结值不变）
  '06m-banana.js :: makeLotusPod': 161,
  '07-ground.js :: makeDistantHills': 155,
  '08i-hero-stale.js :: heroStones': 353,   // 2026-12-18 批十八：随搬家改归属键（函数体未改，冻结值不变）
  '08k-figure-dress.js :: figFaceTexture': 137,   // 2026-12-18 批二十四：随搬家改归属键（函数体未改，冻结值不变）
  '08m-figure-makers.js :: makeScholar': 422,   // 2026-12-18 批二十六：随搬家改归属键（函数体未改，冻结值不变）；08b-figures.js 已降到 795 行 ≤800 于模块台账销账
  '08b-figures.js :: makeSeatedScholar': 270,
  '08j-figure-acts.js :: tickFigureAction': 153,   // 2026-12-18 批二十三：随搬家改归属键（函数体未改，冻结值不变）
  '08c-aquatic.js :: buildAquatic': 683,
  '08c-aquatic.js :: separateLilyPads': 210,
  '08c-aquatic.js :: (anon#12)': 156,
  '08g-walk-cam.js :: buildViewpoints': 211,
  '08g-walk-cam.js :: (anon#8)': 207,
  '08e-birds.js :: birdStep': 123,
  '08f-macaw.js :: updateMacaws': 291,
  '09-lights.js :: mergeStatics': 195,
  '11-loop.js :: (anon#30)': 158,
  '11-loop.js :: frameWork': 781,
  '11a-walk.js :: createWalk': 269,
  '11b-vista.js :: createVista': 127,
  '11c-ux.js :: initSceneBar': 158,
  '11d-sound.js :: createSoundscape': 518,
  '11e-postcard.js :: createPostcards': 456,
  '12-env.js :: applyEnv': 431,
  '12a-presets.js :: applyWeatherTo': 135,
  '12b-sky.js :: tickFireworks': 122,
  '12d-lantern.js :: makeLanterns': 273,
  '12f-season.js :: installSnow': 124,
  '14-props.js :: makeStoneTableSet': 195,
  '15b-horse-rig.js :: applyTinkerPose': 126,
  '15k-horse-behavior.js :: tickStableLife': 153,   // 2026-12-18 批二十二：随搬家改归属键（函数体未改，冻结值不变）
  '15c-horse-life.js :: loadStableHorses': 255,
  '15c-horse-life.js :: (anon#18)': 236,   // 2026-12-18 批二十二：前移 369 行搬走、前面少了 3 个短匿名函数 ⇒ 序号 21→18（loadStableHorses 内 tinkerBuffer().then 回调，函数体与冻结值不变）
  '15c-horse-life.js :: (anon#19)': 233,   // 2026-12-18 批二十二：同上，序号 22→19（嵌套 parse 回调，函数体不变）
  '15d-carriage.js :: makeCarriage': 257,
  '15i-stable-road.js :: makeStableExitRoad': 121,
  '15i-stable-road.js :: makeStableRoad': 511,
  '15e-stable.js :: makeStable': 537,
  '15j-garden-flora.js :: huajieTex': 152,   // 2026-12-18 批十九：随搬家改归属键（函数体未改，冻结值不变）
  '15j-garden-flora.js :: (anon#7)': 150,   // 2026-12-18 批十九：huajieTex 内 g/S 回调，随搬家改归属键（函数体未改，冻结值不变）
  '15f-flower-garden.js :: makeFlowerGarden': 438,
  '16s-actor-stage.js :: tickCarriage': 278,   // 2026-12-18 批四十：随搬家改归属键（自 16-actors.js 原样搬出，函数体逐字节未改，冻结值不变）
  '16s-actor-stage.js :: tickVisit': 611,   // 2026-12-18 批四十：随搬家改归属键（自 16-actors.js 原样搬出，函数体逐字节未改，冻结值不变）
  '16-actors.js :: advance': 965,   // 2026-12-18 批二十七：同上
  '16d-actor-finish.js :: markLiverySkin': 132,
  '16d-actor-finish.js :: (anon#7)': 129,
  '16h-actor-load.js :: loadActor': 256,   // 2026-12-18 批二十九：16-actors 批二十九纯搬家（函数体逐字节未改，冻结值不变）
  '16h-actor-load.js :: (anon#1)': 246,   // 2026-12-18 批二十九：loadActor 内 loader.load 的 (gltf)=> 回调，随搬家改归属键与序号（原 16-actors 的 anon#2；函数体未改，冻结值不变）
  'main.js :: initDrawerUI': 148,
});

const FN_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

/* ── 纯函数：从一个模块源码里抽出块体函数的 { name, len } ─────────────────── */
export function functionsOf(file, src){
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  const out = [];
  let anon = 0;
  const label = (n, parent) => {
    if (n.id && n.id.name) return n.id.name;
    if (parent && parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
    if (parent && parent.type === 'AssignmentExpression'){
      const l = parent.left;
      if (l.type === 'Identifier') return l.name;
      if (l.type === 'MemberExpression' && !l.computed) return (l.object.name || '?') + '.' + l.property.name;
    }
    if (parent && (parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && !parent.computed){
      return String(parent.key.name || parent.key.value);
    }
    return '(anon#' + (++anon) + ')';
  };
  const walk = (n, parent) => {
    if (!n || typeof n.type !== 'string') return;
    let nextParent = parent;
    if (FN_TYPES.has(n.type) && n.body && n.body.type === 'BlockStatement'){
      out.push({ name: label(n, parent), len: n.loc.end.line - n.loc.start.line + 1, line: n.loc.start.line });
      nextParent = n;
    }
    for (const k of Object.keys(n)){
      if (k === 'loc' || k === 'start' || k === 'end' || k === 'type') continue;
      const v = n[k];
      if (Array.isArray(v)) for (const c of v) walk(c, nextParent);
      else if (v && typeof v.type === 'string') walk(v, nextParent);
    }
  };
  walk(ast, null);
  return out;
}

export function scanSrc(root = ROOT){
  const modules = {};
  const fns = {};
  for (const f of fs.readdirSync(path.join(root, 'src')).filter(x => x.endsWith('.js')).sort()){
    const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
    modules[f] = (src.match(/\n/g) || []).length;
    for (const fn of functionsOf(f, src)) if (fn.len > SOFT_FUNCTION) fns[f + ' :: ' + fn.name] = fn.len;
  }
  return { modules, fns };
}

/* ── 纯函数审账：返回 { results:[{id, ok, msg}], ... }，不碰磁盘、不读时钟参数以外的东西 ── */
export function audit(snapshot, ledger, now = new Date()){
  const { modules, fns } = snapshot;
  const L = { modules: ledger.modules, fns: ledger.fns, hardExpires: ledger.hardExpires };
  const results = [];
  const ck = (id, ok, msg) => results.push({ id, ok, msg });
  const isHard = n => n > HARD_MODULE;
  const F = L.modules, G = L.fns;

  /* G0 台账自洽：超硬限条目到期日可解析 */
  const expMs = Date.parse(L.hardExpires + 'T00:00:00Z');
  ck('G0 硬限到期日可解析', Number.isFinite(expMs), `HARD_EXPIRES=${L.hardExpires}`);

  /* G1 硬限冻结：超 1500 行的模块必须在台账、且不得超过冻结值 */
  const hardNew = Object.entries(modules).filter(([f, n]) => isHard(n) && !(f in F)).map(([f, n]) => `${f} ${n} 行`);
  const hardUp = Object.entries(modules).filter(([f, n]) => isHard(n) && f in F && n > F[f]).map(([f, n]) => `${f} ${n}>${F[f]}`);
  ck('G1 硬限（>1500 行）模块只许降不许升', hardNew.length === 0 && hardUp.length === 0,
    hardNew.length || hardUp.length ? [...hardNew.map(x => '新超硬限未入账：' + x), ...hardUp.map(x => '超冻结值：' + x)].join('；')
      : `${Object.entries(modules).filter(([, n]) => isHard(n)).length} 个硬限条目不增（最大 ${Math.max(...Object.values(modules))} 行）`);

  /* G2 软限冻结：超 800 行的模块必须在台账、且不得超过冻结值 */
  const softNew = Object.entries(modules).filter(([f, n]) => n > SOFT_MODULE && !(f in F)).map(([f, n]) => `${f} ${n} 行`);
  const softUp = Object.entries(modules).filter(([f, n]) => n > SOFT_MODULE && f in F && n > F[f]).map(([f, n]) => `${f} ${n}>${F[f]}`);
  ck('G2 软限（>800 行）模块：未入账的新债/超冻结值判红', softNew.length === 0 && softUp.length === 0,
    softNew.length || softUp.length ? [...softNew.map(x => '新超软限未入账：' + x), ...softUp.map(x => '超冻结值：' + x)].join('；')
      : `超软限 ${Object.entries(modules).filter(([, n]) => n > SOFT_MODULE).length} 个模块全部在台账内且未增长`);

  /* G3 函数软限（>120 行）：同上 */
  const fnNew = Object.entries(fns).filter(([k, n]) => !(k in G)).map(([k, n]) => `${k} ${n} 行`);
  const fnUp = Object.entries(fns).filter(([k, n]) => k in G && n > G[k]).map(([k, n]) => `${k} ${n}>${G[k]}`);
  ck('G3 函数软限（>120 行）：未入账的新债/超冻结值判红', fnNew.length === 0 && fnUp.length === 0,
    fnNew.length || fnUp.length ? [...fnNew.map(x => '新超软限函数未入账：' + x), ...fnUp.map(x => '超冻结值：' + x)].join('；')
      : `超软限 ${Object.keys(fns).length} 个函数全部在台账内且未增长`);

  /* G4 台账笔误：台账里有、磁盘上没有的模块 ⇒ 红（函数改名/搬家的旧键另见 G6 销账提示） */
  const ghostMods = Object.keys(F).filter(f => !(f in modules));
  ck('G4 台账里的模块都在磁盘上（改名/搬家后必须销账）', ghostMods.length === 0,
    ghostMods.length ? `台账有而磁盘无：${ghostMods.join(', ')}` : `${Object.keys(F).length} 条模块台账全部对得上`);

  /* G5 硬限到期：到期（UTC 00:00）起仍 >1500 行的硬限条目 ⇒ 红 */
  const expired = Object.entries(modules).filter(([f, n]) => isHard(n) && f in F && now.getTime() >= expMs).map(([f, n]) => `${f} ${n} 行`);
  ck(`G5 硬限到期（${L.hardExpires} UTC 00:00）后仍 >${HARD_MODULE} 行者判红`, expired.length === 0,
    expired.length ? `已到期仍超硬限：${expired.join('；')}（拆到 ≤${HARD_MODULE} 行或延期须走评审）` : (now.getTime() >= expMs ? '到期检查通过' : `未到期；硬限条目 ${Object.entries(modules).filter(([, n]) => isHard(n) && n > 0).length} 个待拆`));

  /* G6 销账提示（不判红：还了债是好事，只是别让台账留死数） */
  const paidFiles = Object.entries(F).filter(([f, c]) => !(f in modules) || modules[f] <= SOFT_MODULE).map(([f]) => f);
  const paidFns = Object.keys(G).filter(k => !(k in fns));
  return { results, paidFiles, paidFns, expired: now.getTime() >= expMs };
}

function fmtLedger(snapshot){
  const lines = [];
  lines.push('export const FROZEN_MODULES = Object.freeze({');
  for (const [f, n] of Object.entries(snapshot.modules).filter(([, n]) => n > SOFT_MODULE).sort((a, b) => b[1] - a[1])) lines.push(`  '${f}': ${n},`);
  lines.push('});', '', 'export const FROZEN_FUNCTIONS = Object.freeze({');
  for (const [k, n] of Object.entries(snapshot.fns).sort((a, b) => a[0].localeCompare(b[0]))) lines.push(`  '${k}': ${n},`);
  lines.push('});');
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)){
  const snapshot = scanSrc();
  if (process.argv.includes('--ledger')){ console.log(fmtLedger(snapshot)); process.exit(0); }
  console.log('[module-size-guard] 体量守卫（软限 模块≤800 / 函数≤120；硬限 模块≤1500）');
  if (process.argv.includes('--debt')){
    for (const [f, n] of Object.entries(snapshot.modules).filter(([, n]) => n > SOFT_MODULE).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(5)}  ${f}`);
    for (const [k, n] of Object.entries(snapshot.fns).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(5)}  ${k}`);
  }
  const now = process.env.SIZE_GUARD_NOW ? new Date(process.env.SIZE_GUARD_NOW) : new Date();
  const { results, paidFiles, paidFns } = audit(snapshot, { modules: FROZEN_MODULES, fns: FROZEN_FUNCTIONS, hardExpires: HARD_EXPIRES }, now);
  for (const r of results) console.log(`  ${r.ok ? '✓' : '✗'} ${r.id} — ${r.msg}`);
  if (paidFiles.length || paidFns.length){
    console.log(`  ℹ 可销账（已降到限内/已消失，从台账删掉即可）：${[...paidFiles, ...paidFns].join(', ')}`);
  }
  /* 自检：台上五条判据都要能被变异打红；销账提示不能误红 */
  const self = [];
  const base = { modules: { 'a.js': 100, 'big.js': 900 }, fns: {} };
  const led = { modules: { 'big.js': 900 }, fns: {}, hardExpires: '2027-03-31' };
  const okNow = new Date('2026-12-17T00:00:00Z');
  const t = (name, cond) => self.push({ name, ok: !!cond });
  t('阳性对照：合规快照全过', audit(base, led, okNow).results.every(r => r.ok));
  t('M1 新模块 900 行未入账 ⇒ G2 红', audit({ ...base, modules: { ...base.modules, 'new.js': 900 } }, led, okNow).results.find(r => r.id.startsWith('G2')).ok === false);
  t('M2 台账模块 901>900 ⇒ G2 红', audit({ ...base, modules: { ...base.modules, 'big.js': 901 } }, led, okNow).results.find(r => r.id.startsWith('G2')).ok === false);
  t('M3 新函数 121 行未入账 ⇒ G3 红', audit({ ...base, fns: { ...base.fns, 'a.js :: g': 121 } }, led, okNow).results.find(r => r.id.startsWith('G3')).ok === false);
  t('M4 台账函数 11>10…（超冻结值）⇒ G3 红', audit({ modules: base.modules, fns: { 'a.js :: f': 21 } }, { modules: { 'big.js': 900 }, fns: { 'a.js :: f': 20 }, hardExpires: '2027-03-31' }, okNow).results.find(r => r.id.startsWith('G3')).ok === false);
  t('M5 硬限模块 1600>冻结 1500 ⇒ G1 红', audit({ ...base, modules: { ...base.modules, 'huge.js': 1600 } }, { modules: { 'big.js': 900, 'huge.js': 1500 }, fns: {}, hardExpires: '2027-03-31' }, okNow).results.find(r => r.id.startsWith('G1')).ok === false);
  t('M6 硬限条目过期仍 1501 行 ⇒ G5 红', audit({ modules: { 'big.js': 1501 }, fns: {} }, { modules: { 'big.js': 1501 }, fns: {}, hardExpires: '2027-03-31' }, new Date('2027-04-01T00:00:00Z')).results.find(r => r.id.startsWith('G5')).ok === false);
  const shrunk = audit({ modules: { 'big.js': 500 }, fns: {} }, led, okNow);
  t('M7 已还清的台账条目 ⇒ 不红且进销账提示', shrunk.results.every(r => r.ok) && shrunk.paidFiles.includes('big.js'));
  for (const s of self) console.log(`  ${s.ok ? '✓' : '✗'} 自检·${s.name}`);
  const bad = [...results, ...self.map(s => ({ ok: s.ok }))].filter(r => !r.ok).length;
  console.log(`\n[module-size-guard] ${bad ? 'FAILED' : 'ALL PASS'}（${results.length} 项判据 + ${self.length} 项自检）`);
  process.exit(bad ? 1 : 0);
}
