// 11n-boot-warm.js — 11-loop 的暖机/首屏分段与快速入口（2026-12-25 批一百零五：自 11-loop.js 原样搬出）。
// 依赖经 setBootCtx(ctx) 注入（ctx 用 getter 读 11-loop 活绑定）；全部函数/常量在模块顶层导出，供 11-loop 直接 import。
import { renderer, camera, scene, skyMesh, GPU_TIER, SUPERSAMPLE } from './02-scene.js';
import { composer, gtaoPass, AO_ENABLED, bloom } from './10-post.js';
import { waterSurface } from './01-materials.js';
import { QOS_CTL as QOS, finishRefreshProbe } from './11j-quality.js';
import { bootMark, BOOT, registry, HOOKS } from './00-config.js';
import { bootDonePromise, runDeferredBoot, introActive, demoMaybeAuto, introMaybeAuto } from './08-assemble.js';
import { prewarmActors, prewarmActorProps } from './16-actors.js';
import { describe as preloadDescribe, enterBasic as preloadEnterBasic, preloadPhase, slowNotice } from './13-preload.js';
import { assetFailures } from './06e-assets.js';
import { applySharedView } from './11c-ux.js';
import { realSeasonBoot } from './12-env.js';
import { renderRefraction } from './05-water.js';
import { VIEWER_OFF, guideMaybeAuto, poolInviteOnce, markAfterIntroPending } from './11h-guide.js';

let ctx;
/** 注入 11-loop 活绑定（getter 读取 PERF / _warmDone）。 */
export function setBootCtx(c){ ctx = c; }
/* ── 首帧那 5 秒怎么治（2026-09-20 · B3）────────────────────────
   病灶：启动分段里"首帧"一段独占 ~5s —— 57 个 shader program 的编译+链接全挤在
   第一次 render 里同步完成，主线程整段冻结，加载页只剩合成线程的滑条在动。

   试过的弯路：`compileAsync` 提前编 —— 当时实测**负优化**（program 63→101、首帧更慢 1.8s）。
   根因（2026-11-26 已查明，见下方"并行预编"）：调用时**渲染目标为 null**，three 按 null 目标定
   outputColorSpace（sRGB）与 toneMapping（ACES）两条宏；而生产帧的 RenderPass 画进 composer 的
   HalfFloat RT（线性、无色调映射）—— 色彩空间与色调映射开关不一致 ⇒ 几乎每个材质编两份。
   不是"compileAsync 本身慢"：把目标切到 composer.readBuffer 再编，宏即与生产帧对齐（?precompile=1）。

   最终方案（两步）：
   ① 减 program：风材质的 amp/speed/mode/maxDisp 从编译期常量降为 uniform，
      program 63→57（首段 5785→5016ms，-13%，见 01-materials.addWind）。
   ② 分帧暖编译（下面 warmBoot）：把全部可见对象按材质重量分 12 桶，逐帧揭示，
      走**真实 composer.render()**——灯/雾/阴影/色调映射与生产帧完全一致，
      program 宏严格对齐，绝不重编。编译总量不变，但每帧只卡 0.3~0.6s，
      帧间加载页进度文案/进度条照常推进，"死等 5 秒"变成"看得到进度的十几帧"。 */
export const WARM_STAGES = ['立屋架', '铺黛瓦', '叠山石', '引池水', '植花竹', '起烟云'];
export const _warmRaf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

export function collectWarmBuckets(){
  /* ── 装箱度量：按**渲染签名分组 + 轮转摊开"首现"**（2026-09-24 配平）─────────────
     为什么换掉原来的"材质重量"模型：实测（outputs/_diag/warm-buckets2.mjs）各桶权重都是 ~100，
     编译耗时却从 5ms 到 1943ms —— 权重几乎无预测力（r=0.199）。真正的成本是
     "该帧**首次编译的 program 数**"（r=0.940，全场 36~42 个 program）：program 编过一次，
     之后复用它的对象免费（这正是靠后的桶几乎不花时间的原因）。
     用什么当 program 的代理：**渲染签名**（材质类型 + 有无各类贴图 + side/transparent/alphaTest/
     vertexColors/flatShading + 是否实例化/投影/收影）。离线用真实 program 身份验证过
     （outputs/_diag/warm-scheme.mjs，同一页对比四种方案，判据是"每桶新增 program 数"）：
       现行重量贪心 [1,18,7,2,2,1,1,3,1,0] 最大 18
       材质 uuid   [1,11,3,4,5,5,3,3,1,0] 最大 11
       **签名       [1,7,7,6,3,2,4,1,3,2] 最大 7**   ← 采用
       oracle      [1,6,4,4,4,4,4,4,4,1] 最大 6
     签名数 34 ≈ program 数 36（几乎一一对应），所以按它摊开首现就能把最坏帧从 18 个 program
     压到 7 个。桶数仍 10、循环结构不变（加载页进度更新次数也不变）。
     ⚠️ 若将来某个桶又变重：先看是不是新增了"同签名但不同 program"的用法（如新的材质变体）。 */
  const sig = (o, m) => [
    m.type, !!m.map, !!m.normalMap, !!m.alphaMap, !!m.aoMap, !!m.roughnessMap, !!m.metalnessMap,
    !!m.emissiveMap, m.side, m.transparent ? 1 : 0, (m.alphaTest || 0) > 0 ? 1 : 0,
    m.vertexColors ? 1 : 0, m.flatShading ? 1 : 0,
    o.isInstancedMesh ? 1 : 0, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0,
  ].join(',');
  const items = [];
  scene.traverse(o => {
    if (!(o.isMesh || o.isPoints || o.isLine)) return;
    if (o.visible === false) return;             // 萤火虫/镜前雨等初始隐藏：用到时再编
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    items.push({ o, key: mats.filter(Boolean).map(m => sig(o, m)).join('+') });
  });
  const groups = new Map();
  for (const it of items){
    if (!groups.has(it.key)) groups.set(it.key, []);
    groups.get(it.key).push(it);
  }
  const N = 10;
  const buckets = Array.from({ length: N }, () => ({ list: [], firsts: 0 }));
  /* 天空独占第一桶（天空球 shader 是全场最重之一，且它只有一个对象） */
  const skyItem = items.find(it => it.o === skyMesh);
  if (skyItem){
    buckets[0].list.push(skyItem.o); buckets[0].firsts++;
    const g = groups.get(skyItem.key);
    g.splice(g.indexOf(skyItem), 1);
  }
  /* 组按大小降序，首现只摊到桶 1..N-1（桶 0 留给天空：它自己的 program 就 ~250ms，
     再塞别的首现会变成最重桶）；**余下对象塞进"首现最少"的桶**。
     ⚠️ 别改成"余下对象也轮转摊匀"：实测那样会让每桶新增 program 从最大 10 涨到 17
     （签名是 program 的**近似**，同签名的对象仍可能引入新 program；把它们摊开反而打乱了首现的摊布）。
     实测（outputs/_diag/warm-buckets-ab.mjs 连跑 3 轮，program 分布逐轮相同）：
       本方案           每桶新增 [5,10,4,3,4,3,2,5,4,0] 最大 10 ｜ 最重桶 1189ms
       余下对象也轮转   每桶新增 [5,17,6,1,0,4,1,3,2,1] 最大 17 ｜ 最重桶 2885ms
       原始重量贪心     每桶新增 [1,18,7,2,2,1,1,3,1,0] 最大 18 ｜ 最重桶 1751~1943ms */
  const order = [...groups.values()].filter(g => g.length).sort((a, b) => b.length - a.length);
  let rot = 0;
  for (const g of order){
    const b = buckets[1 + (rot++ % (N - 1))];
    b.list.push(g[0].o); b.firsts++;
    for (let k = 1; k < g.length; k++){
      let light = buckets[1];
      for (let j = 1; j < N; j++) if (buckets[j].firsts < light.firsts) light = buckets[j];
      light.list.push(g[k].o);
    }
  }
  return buckets.filter(b => b.list.length > 0).map(b => ({ list: b.list, w: b.firsts }));
}

/* ══ 两段进度合成（2026-09-27 · 高精资产预载）════════════════════════════
   下载段占前 PRELOAD_SHARE（45%），暖编译 10 桶占后 55% —— 合成一条单调不减的进度。
   ⚠️ 为什么不直接分两条：两条各自推进再相加会出现"下载占 45% 后卡住不动"的观感，
      而合成一条后，每一段的推进都在同一条 bar 上可见（这才是"下载好再开园"的感觉）。
   ⚠️ 文案红线：下载段的文案**不许带 %**（见 13-preload.describe 的说明），
      只有暖编译段才产出 `营 造 中 · <WARM_STAGES 值> <pct>%` —— 那是 loading-guard 认的格式。 */
const PRELOAD_SHARE = 45;   // 下载段占前 45%，暖编译占 45~86%，延迟装配与预编占 86~100%
const WARM_END = 86;
const DEFER_WARM_OFF = (() => { try { return /[?&]deferwarm=0(?:&|#|$)/.test(location.search || ''); } catch { return false; } })();
const _ldTxt = () => document.querySelector('#loading .ld-text');
const _ldProg = () => document.querySelector('#loading .ld-prog');
const _ldNote = () => document.querySelector('#loading .ld-note');
let _lastProgPct = -1;
function writeLoadProgress(pct, text){
  const p = Math.max(_lastProgPct, Math.min(100, Math.round(pct)));
  const prog = _ldProg();
  if (prog && p !== _lastProgPct){
    _lastProgPct = p;
    prog.style.width = p + '%';
  }
  const txt = _ldTxt();
  if (txt && text !== undefined && txt.textContent !== text) txt.textContent = text;
}

/* 下载段：把 13-preload 的聚合进度画成 0→45%。
   采样合并由 preloadPhase 保证（≥250ms + 整数百分比去重），这里只负责渲染。
   ⚠️ silent（零等待分支）：不碰 DOM 任何一样 —— 让暖编译段从 45% 自己的第一桶起铺，
      避免"0 → 45 跳一下 → 45 → 51…"这种无信息量的抖动。
   ⚠️ 2026-12-11：silent 标记**在零等待分支里根本没被设上**（13-preload 第 460 行直接
      `return { settledEarly: true, promise: Promise.resolve(pre) }`，没有 `silent` 字段），
      所以这段 `if (a && a.silent) return` 在"零等待"路径上从来没生效过 —— 但也没有害处：
      零等待时 preloadPhase 根本不会调用 onTick，setPreloadUI 一次都不会被调。
      保留它只为防将来有人在零等待分支里补一次 onTick。 */
export function setPreloadUI(a){
  if (a && a.silent) return;
  const pct = Math.min(PRELOAD_SHARE, Math.round(a.pct * PRELOAD_SHARE));
  writeLoadProgress(pct, preloadDescribe(a));
  const note = _ldNote();
  if (note){
    const s = a.notice || slowNotice();
    /* 慢网提示挂 .ld-note（常驻小字）而不是 .ld-text ——
       loading-guard 用 MutationObserver 记录 .ld-text 的 textContent 变更序列，
       把提示塞进去会被算进"文案序列"、干扰"收尾文案 == 即将开园"的判定。 */
    note.textContent = s ? s.text : '';
    note.classList.toggle('on', !!s);
  }
}

/* 暖编译段：格式与文案**逐字不变**（loading-guard 依赖它）。done/total 仍是桶进度。
   映射到 45%→86%，避免延迟批尚未装配/预编时提前谎报「100% 即 将 开 园」。 */
export function setWarmUI(done, total){
  const pct = Math.min(WARM_END, Math.round(PRELOAD_SHARE + (done / total) * (WARM_END - PRELOAD_SHARE)));
  const stage = WARM_STAGES[Math.min(WARM_STAGES.length - 1,
    Math.floor(done / total * WARM_STAGES.length))];
  writeLoadProgress(pct, `营 造 中 · ${stage} ${pct}%`);
}

function setDeferUI(pct, stage){
  if (document.getElementById('loading')?.classList.contains('done')) return;
  writeLoadProgress(pct, `营 造 中 · ${stage} ${pct}%`);
}

function setWarmDoneUI(){
  writeLoadProgress(100, '即 将 开 园');
}

function collectRenderablesUnder(root){
  const out = [];
  if (!root) return out;
  root.traverse(o => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
    for (let p = o; p && p !== root; p = p.parent) if (p.visible === false) return;
    out.push(o);
  });
  return out;
}

/* == 静默"先用基础版进入"（2026-09-27 · 用户拍板②）============================
   慢网/大资产时用户要等很久，唯一的出口就是"先看程序化替身"。
   刻意**不在进度条上放显眼按钮**（用户明确要求）：那会诱人跳过，
   精心做的"营造中"就白做了。所以规则是：
     · 只在用户**第一次主动动手**（pointerdown / wheel）之后才淡入 ——
       被动移动鼠标不算（那是"用户在读页面"，不是"用户不耐烦了"）；
     · 给 2.5s 可交互窗口，之后自己消失；
     · 记 localStorage 标记，之后**完全不再打扰**（连出现都不出现）。
   -- 点了之后跑的是**完整场景**，不是空场景 ---------------------------------
   这是本条最容易被做错的地方：若只是提前 `loading.classList.add('done')` 收层，
   用户会看到"一个能转但没内容的园子"—— 那不是"基础版"，那是"坏了"。
   正确做法是**让预载段不再等**：把还在飞的资产立刻结算掉（替身随即上场），
   然后照常走完整个 warmBoot -> 首帧流程。这样点完之后用户拿到的仍是
   满配程序化场景（柳/竹/立峰/远香堂/荷池…全在），只少了 4 个高模 GLB。 */
export const QKEY = 'sg.basicEntered';        // localStorage 标记
export const basicEntered = () => { try { return localStorage.getItem(QKEY) === '1'; } catch (e){ return false; } };
export const markBasicEntered = () => { try { localStorage.setItem(QKEY, '1'); } catch (e){ /* 隐私模式 */ } };

let quickArmed = false;
/* 武装：监听**第一次主动交互**。capture + passive 挂在 window 上，
   指针落在 loading 层任何子元素上都能收到。 */
export function armQuickEntry(){
  if (quickArmed || basicEntered()) return;
  quickArmed = true;
  const fire = () => { showQuickEntry(); cleanup(); };
  const cleanup = () => {
    window.removeEventListener('pointerdown', fire, true);
    window.removeEventListener('wheel', fire, { capture: true, passive: true });
  };
  window.addEventListener('pointerdown', fire, true);
  window.addEventListener('wheel', fire, { capture: true, passive: true });
}

export function showQuickEntry(){
  const btn = document.getElementById('ld-quick');
  /* 前提断言（铁律 4）：DOM 不在 / 已用过 / 已开园 => 什么都不做。
     尤其"已开园"：开园后再弹这个按钮是纯 bug（用户已拿到完整场景）。 */
  if (!btn || basicEntered()) return;
  if (document.getElementById('loading')?.classList.contains('done')) return;
  btn.hidden = false;
  void btn.offsetWidth;                       // 强制回流，保证 hidden->display 也吃到 transition
  btn.classList.add('show');
  /* 用户已主动表示想进入后，入口保持到其选择；默认未交互时仍静默。
     不设短时自动隐藏，避免用户错过唯一入口后长期困在加载页。 */
  btn.addEventListener('click', () => {
    btn.classList.remove('show');
    btn.hidden = true;
    enterBasic();
  }, { once: true });
}

/* 提前开园：让还在飞的资产**立刻结算成失败** -> 替身上场 -> 照常走完 warmBoot。
   **不跳步**：这里只结束**下载**的等待，暖编译 10 桶一个不少地跑完。
   少跑暖编译 => 首帧整批重编（实测 37->87 program，比不暖机更慢），
   也就是说"跳过下载"绝不能变成"跳过编译"，那会让页面更卡而不是更快。 */
export function enterBasic(){
  markBasicEntered();
  preloadEnterBasic?.();
}

/* ── 并行预编（2026-11-26 · 执行效率批 · 启动/场景切换；默认关，见 00a perfFlags）──────────────────
   为什么上面那条"compileAsync 负优化（program 63→101）"不再成立：当时 compileAsync 是在**渲染目标为 null**
   时调的。three@0.184 的 WebGLPrograms.getParameters 按"当前渲染目标"定两条宏 ——
   outputColorSpace（null ⇒ sRGB，RT ⇒ 线性）与 toneMapping（null ⇒ ACES，RT ⇒ 无）—— 而生产帧的
   RenderPass 画进 composer.readBuffer（HalfFloat RT）。宏不一致 ⇒ 几乎每个材质编两份，正是 63→101。
   这里先把渲染目标切到 composer.readBuffer 再 compile，宏与生产帧对齐；只交给 three 一个"假场景"
   （只有 traverse，列表由调用方挑），灯与雾仍取真场景（targetScene = scene），与真实渲染同口径。
   KHR_parallel_shader_compile 在时，compile 只发起编译不等结果，驱动在后台线程编；随后分桶帧/切换帧
   拿到的是已编好的 program。扩展不在时 compileAsync 退化成"发起 + 10ms 轮询"，不会更慢。
   ⚠️ 收益只有真 GPU 能量（无头 SwiftShader 没有并行编译），所以默认关；量法见交接文档。 */
export const PRECOMPILE = { runs: [] };
export function renderableList(wantVisible){
  const out = [];
  const visChain = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };
  scene.traverse(o => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
    if (visChain(o) === wantVisible) out.push(o);
  });
  return out;
}
export async function parallelPrecompile(label, list){
  const t0 = performance.now(), p0 = (renderer.info.programs || []).length;
  const fake = { traverse(f){ for (const o of list) f(o); }, traverseVisible(){} };
  const prevRT = renderer.getRenderTarget();
  /* ⚠️ 渲染目标必须**保持到 await 结束之后**（2026-11-27 修）。
     原写法把 setRenderTarget(prevRT) 放在 try/finally 的 finally 里 —— finally 在
     `await pending` **之前**就执行了，于是：compileAsync 用 KHR_parallel_shader_compile
     发起异步编译后立即返回 promise，此时目标已还原成 null，而编译在后台线程继续。
     three 决定 outputColorSpace / toneMapping 两条宏的时机在 **getParameters()**，
     那是在 compileAsync 内部同步遍历时就做完了 —— 所以多数 program 没问题；
     但 acquireProgram 在链接完成后的收尾里还会读一次当前目标状态 ⇒ 少数 program
     的宏与生产帧不一致，彩排帧仍要重编一遍（实测首帧 467→520~560ms，约 +12%）。
     把目标还原挪到 await 之后：编译全程目标都是 composer.readBuffer，宏稳定对齐。
     ⚠️ 万一 await 抛错，finally 仍负责还原（不能因为异常把目标留在半路）。 */
  let pending = null;
  try {
    renderer.setRenderTarget(composer.readBuffer);
    pending = renderer.compileAsync(fake, camera, scene);
    await pending;
  } finally { renderer.setRenderTarget(prevRT); }
  const rec = { label, objects: list.length, ms: +(performance.now() - t0).toFixed(1),
                programsBefore: p0, programsAfter: (renderer.info.programs || []).length,
                parallelExt: !!renderer.extensions.get('KHR_parallel_shader_compile') };
  PRECOMPILE.runs.push(rec);
  console.log(`[并行预编·${label}] ${rec.objects} 个对象 ${rec.ms}ms ｜ program ${p0} → ${rec.programsAfter}` +
              (rec.parallelExt ? '' : ' ｜ 无 KHR_parallel_shader_compile'));
  return rec;
}

export async function warmBoot(){
  /* ── 阶段 0：资产预载（2026-09-27 · 高精资产批次）────────────────────────
     4 个 GLB 在**模块求值期**就发起了（08-assemble/06 的 loadAssetOnce），本函数
     是在它们之后才被调用的 —— 所以这里不是"开始下载"，而是**等它们到位**，
     并把等待如实播报成 0→45% 的进度（1.1 MB 实测余量 9456/3220ms，本来就被
     暖编译窗口完全掩盖；10 MB 目标下不再能掩盖，这才必需）。
     ⚠️ preloadPhase 永不 reject：预载失败不是启动失败，降级继续开园才是正解。
     ⚠️ **零等待分支（用户拍板①）**：GLB 全部到位时 preloadPhase 同步返回（连一帧都不让），
        于是 collectWarmBuckets 的拍快照时刻与"加预载段之前"逐帧一致 ⇒ 本地/SW 预缓存档
        零行为变化。实测这把预载段代价从 +4.0% 压到 ~0（见 outputs/_diag/）。 */
  armQuickEntry();                                 // 静默入口：先武装，等用户第一次主动动手
  await preloadPhase(setPreloadUI).promise;
  /* ?warm=par：分桶之前先并行预编当前可见的全部对象（与 collectWarmBuckets 同一口径：visible 链上全为真）。
     分桶帧照旧走真实 composer.render() —— 宏没对上的零星 program 仍在那里补编，最坏退回旧行为。 */
  if (ctx.PERF.warmPar){
    try { await parallelPrecompile('暖机前', renderableList(true)); }
    catch (e){ console.warn('[并行预编] 失败，退回分桶暖编译：', e); }
  }

  const buckets = collectWarmBuckets();
  const saved = [];
  for (const b of buckets) for (const o of b.list) saved.push(o);
  /* 暖机期全部先隐藏（保持视锥剔除开启：禁用剔除会让 12 帧都过一遍全场景顶点，
     实测多烧 ~0.5s；家位视角外的少数材质，首转视角时再编，只是零星小卡顿）。 */
  for (const o of saved) o.userData.__warmVis = o.visible, o.visible = false;
  /* 分桶帧只编主 pass：阴影图与水面反射都是"全场景再渲一遍"的重 pass，
     12 桶各跑一次会多烧 ~1.4s —— 全部压到最后的"彩排帧"一次编齐。 */
  const prevAuto = renderer.shadowMap.autoUpdate;   // 生产态恒为 false
  const prevWaterHook = waterSurface ? waterSurface.onBeforeRender : undefined;
  const _warmNoop = () => {};   // ⚠️ 不能赋 null：three 只判 `!== undefined`，null 照样被当函数调用
  const _prevBloom = bloom.enabled;
  if (gtaoPass) gtaoPass.enabled = false;   // 分桶期不跑 bloom/GTAO（省全链/整场景法线），彩排帧统一开回
  const restore = () => {
    for (const o of saved){ o.visible = o.userData.__warmVis; delete o.userData.__warmVis; }
    renderer.shadowMap.autoUpdate = prevAuto;
    renderer.shadowMap.needsUpdate = true;
    bloom.enabled = _prevBloom;
    /* 暖机暂关 AO，结束时按当前 QOS 档还原：保存的性能模式和暖机期间的改档都不能被覆盖。 */
    if (gtaoPass) gtaoPass.enabled = QOS.desiredAO();
    if (waterSurface) waterSurface.onBeforeRender = prevWaterHook;
  };
  try {
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    if (waterSurface) waterSurface.onBeforeRender = _warmNoop;
    bloom.enabled = false;
    /* ⚠️ 2026-10-18 · P3：**第 1 桶必须让 shadow map 建出来**。
       分桶期 needsUpdate=false 是为了省掉 12 次整场景阴影 pass（注释见上方），
       但代价是：此刻 `sun.shadow.map` 还是 **null**，而 WebGL2 的材质着色器里
       shadowMap 声明成 `sampler2DShadow`；渲染器给空的 shadow uniform 绑的是默认
       RGBA 纹理 ⇒ 每一笔 drawElements 都报
       `GL_INVALID_OPERATION: Mismatch between texture format and sampler type`。
       实测（outputs/_diag/gl-warn-baseline/trace/ab/prog）：
         · 启动期 3713 次绘制报错，浏览器控制台截到 256 条后停止上报；
         · 报错的 program 全是 STANDARD 材质 + `sampler2DShadow` +
           `samplerCubeShadow`（gl-warn-prog.mjs 的宏组合）；
         · 修法只给**第一桶**开一次 needsUpdate：深度纹理一次性建好，多花一次当前可见
           集的阴影 pass（远小于"12 桶全开"的 +1.4s），GL 错误从 256 → 0。
       试过"提前分配一张带 DepthTexture 的 RenderTarget"，结果不行：three.js 在
       WebGL2 shadow 路径上把 `shadow.map.texture`（不是 depthTexture）绑给 uniform，
       那张 RGBA 颜色纹理与 sampler2DShadow 仍然对不上。开关 needsUpdate 才能
       走 WebGLShadowMap 的内部 createMap() 把 depthTexture 接好。 */
    for (let i = 0; i < buckets.length; i++){
      for (const o of buckets[i].list) o.visible = true;
      setWarmUI(i, buckets.length);
      await _warmRaf2();                         // 先让加载页把新进度画出来，再卡这一帧编译
      /* 必须走真实 composer 渲染（不能用 renderer.compile 预编）：program key 含
         灯组/阴影/输出色彩空间等渲染期状态，裸 compile 编出的 program 与 RenderPass
         宏组合对不上，彩排帧会整批重编（实测 37→87，比不暖机更慢）。 */
      if (i === 0) renderer.shadowMap.needsUpdate = true;   // 见上方 P3 注释
      composer.render(0.016);
      if (i === 0) renderer.shadowMap.needsUpdate = false;
    }
    /* 彩排帧：对象已全部揭示，走完整生产路径——后处理链 + 阴影图 + 水面反射 + 主 pass
       + 折射——剩余 program（bloom/GTAO/depth/反射/折射变体）一次编完，animate 首帧零编译。 */
    bloom.enabled = _prevBloom;
    /* ⚠️ 2026-12-12 复核修：原来这里硬写 `gtaoPass.enabled = true`。
       彩排帧要编 GTAO 的 program 是对的，但**编完必须回到当前 QOS 档**：
       否则「启动期就连降 4 档」的机器（核显 + 大屏，QOS 判据常在暖机前就跑完）
       会带着一个被强行打开的 AO 一路跑到 `restore()`；而 `restore()` 里那句
       `enabled = QOS.desiredAO()` 只在那次暖机能走到 finally 时生效，
       且此后 `st.level` 没再变化 ⇒ `apply()` 不再被调用 ⇒ **AO 永久开着**。
       实测证据（2026-12-12）：level=4（设计上 AO 必须关）而 aoActive()=true；
       手动 `setQos(4)` 一下立刻变 false —— 证明 apply() 是对的，漏的是这里。
       修法：彩排帧照常开（编 program），紧跟着按 QOS 当前档还原。 */
    if (gtaoPass) gtaoPass.enabled = true;
    if (waterSurface) waterSurface.onBeforeRender = prevWaterHook;
    /* 彩排帧前先按当前时段把人物显隐摆好（只写 holder.visible + 标脏阴影盒，不推进 _t），
       让彩排帧编到的 program 与 animate 首帧一致。?firstwarm=0 可关掉，用于对照。 */
    if (!/[?&]firstwarm=0(?:&|#|$)/.test(location.search)) prewarmActors();
    /* 2026-12-08：道具/blob/castShadow 临时全开，让彩排帧一并编到它们的 program；
       finally 里原样还回 visible 与 castShadow。?actorwarm=0 关掉，用于对照。 */
    const _propRestore = /[?&]actorwarm=0(?:&|#|$)/.test(location.search)
      ? null : prewarmActorProps(renderer, camera);
    try {
      renderer.shadowMap.needsUpdate = true;
      setWarmUI(buckets.length - 1, buckets.length);
      await _warmRaf2();
      composer.render(0.016);
      renderRefraction();
    } finally {
      if (_propRestore) _propRestore();
      /* 彩排帧编完就把 AO 交还给 QOS 当前档（见上方长注）。放在这里而不是只靠外层
         restore()：restore() 会一起还原 bloom/阴影/水钩子，任何一步抛异常都会让它
         半途而废；这一句只碰一个 bool，单独紧跟彩排帧最稳。幂等，多写一次无害。 */
      if (gtaoPass) gtaoPass.enabled = QOS.desiredAO();
    }
    setWarmUI(buckets.length, buckets.length);
    await _warmRaf2();
    bootMark('暖机');
  } finally {
    restore();
  }
}

export function startAfterWarm(){
  finishRefreshProbe();                  // 加载页阶段的刷新率测量到此收口（主循环帧会被长帧/负载污染）
  ctx.animate();

  /* 首帧（暖机后第一帧几乎零编译）渲染完成后：**先补装延迟批，再收加载层**。
     2026-11-02 老黄报障："资源加载完成后会卡在这个界面很长时间，画面无法响应，
     连界面上的按钮都无法点击"（截图里正停在首次引导气泡上）。
     取证（outputs/_diag/postboot-stall.mjs）：延迟批（立峰/马厩/柳/桃/梅/兰/竹 共 30 批）
     是**首帧之后**才创建的对象，材质从未进过暖机；它们第一次被渲染时要现场编译着色器 ——
     每张慢帧都伴随 +5~15 个 program，单帧最长 2.8s，合计约 9s 全程同步阻塞主线程。
     旧顺序是"先收加载层 → 再 runDeferredBoot"⇒ 用户正好盯着一个冻住的园子、
     按不动的引导按钮，而他并不知道后台在编着色器。
     改成"先补装、编译完再收层"：总时长不变（编译本来就要付），但这段阻塞发生在
     加载页背后（封面是合成线程动画，主线程被占住时它照样在动），
     用户看到的是"即将开园"多等一会儿，而不是一块点不动的画面。 */
  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      /* ⚠️ 这个刻度必须在**收层之前**打：warmboot-guard 用它量"首帧里编着色器"的耗时
         （判据：暖机 → 首帧 ≤ FIRST_BUDGET）。它量的是首帧，不是"用户能点动"的时刻。
         `[启动分段]` 这一行也必须在这里打印：延迟批会在后面几帧里追加自己的刻度
         （如"立峰几何"），晚打就会把"末刻度=首帧"这条门禁判据顶掉。 */
      bootMark('首帧');
      console.log('[启动分段] ' + BOOT.marks.map(([n, t]) => n + ' ' + t + 'ms').join(' → ') +
                  ' ｜ 合计 ' + (performance.now() - BOOT.t0).toFixed(0) + 'ms' +
                  (assetFailures ? ' ｜ 资产失败 ' + assetFailures + ' 个' : ''));
      setDeferUI(90, '植花竹');
      if (ctx.PERF.warmPar && !DEFER_WARM_OFF){
        HOOKS.precompileDefer = async (root) => {
          const list = collectRenderablesUnder(root);
          if (!list.length) return;
          setDeferUI(95, '起烟云');
          await _warmRaf2();
          ctx.precompiling.v = true;
          try { await parallelPrecompile('延迟装配', list); }
          finally { ctx.precompiling.v = false; }
        };
      } else {
        HOOKS.precompileDefer = null;
      }
      runDeferredBoot();
      /* 再让两帧渲完最后一批的编译，才收层（markBootDone 发信号时最后一帧还没渲染）。 */
      bootDonePromise.then(()=>{
        requestAnimationFrame(()=>{
          requestAnimationFrame(()=>{
            HOOKS.precompileDefer = null;
            setWarmDoneUI();
            document.getElementById('loading').classList.add('done');
            /* 开场运镜：loading 层淡出的 0.7s 正好遮住起幅跳切。探针/减弱动效默认不播（?intro=1 强制）。 */
            /* 第 4 批：带分享 hash 打开 ⇒ 先按链接落景（环境走 applyState、机位直接就位），
               用上了就不再放开场运镜 —— 收链接的人要看的是"那一幅画"，不是开场飞行。 */
            // 自测先于收层启动；固定采样中的机位/环境不再被开场或分享落景覆盖。
            /* 跟随真实节令（2026-12-07，默认关）：先按 URL / 存储落"今天"，分享链接若带季节随后接管（applyState ②'）。 */
            const selftest = /[?&]selftest=1(?:&|#|$)/.test(location.search);
            if (!selftest) realSeasonBoot();
            if (!selftest && !applySharedView(location.hash)) introMaybeAuto();
            /* ?precompile=1：开园后等主线程空下来，把"初始隐藏"的对象（雨/雪/萤火/镜前雨/烟花…）并行预编掉，
               让第一次切到雨/雪/夜/灯会时不再现场编译着色器（见 parallelPrecompile 注释）。 */
            if (ctx.PERF.precompile){
              const go = () => parallelPrecompile('隐藏对象', renderableList(false))
                .catch(e => console.warn('[并行预编] 隐藏对象失败（不影响运行）：', e));
              if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 4000 });
              else setTimeout(go, 1500);
            }
            /* 首次引导：首帧之后才弹（早于此时画布还是白的，教人转视角没有意义）。
               ⚠️ 探针每次都是全新的 localStorage → 引导**一定会**出现。它非模态且首次交互即消失，
                 所以不会挡住任何门禁的点击。 */
            /* V2：运镜在播 ⇒ 交给主循环的 afterIntroTick 等它结束再弹；没放运镜（自动化 / 减弱动效 /
               ?intro=0 / 分享链接）⇒ 照旧立刻弹，否则引导永远出不来。?viewer=0 走原路径。 */
            if (!VIEWER_OFF && introActive()) markAfterIntroPending();   // 批四十二：原 `_afterIntroPending = true;`（导入绑定只读，改走 11h 的写口）
            else { guideMaybeAuto(); poolInviteOnce(); }
            /* `?demo=1`：收层之后自动开演（见 08d 的 DEMO_STEPS）。放在引导之后 ——
               演示模式下引导会被 demoStart 里的字幕盖掉，先弹再盖看不出闪烁。 */
            demoMaybeAuto();
            /* 用户真正能动手的时刻（延迟批的着色器编译都在这之前付清）。
               ⚠️ 不往 BOOT.marks 里塞新刻度：warmboot-guard 断言"末刻度=首帧"，
                 那是对"暖机→首帧"这条链的契约，不该为了日志好看去改它。 */
            console.log('[启动分段·收层] ' + (performance.now() - BOOT.t0).toFixed(0) + 'ms');
            /* polish11 · HOT-3：从这一刻起"暖机分桶直接改 visible"这段已经彻底结束，
               12f 的存在性重写才允许在"无 GTAO + 无通道翻转"时整段省掉。
               （aoActive 同理走 HOOKS：12f 不能静态 import 本模块/10-post —— 会成环。） */
            ctx.warmDone.v = true;
            console.log('[远香堂] 场景就绪', {
              GPU档位: GPU_TIER, 超采样: SUPERSAMPLE, GTAO: AO_ENABLED,
              meshes: registry.meshes,
              drawCalls: renderer.info.render.calls,
              triangles: renderer.info.render.triangles,
            });
          });
        });
      });
    });
  });
}
