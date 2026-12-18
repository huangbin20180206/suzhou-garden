// main: 页面唯一的模块入口（2026-10-31 · 由 index.html 内联 <script type="module"> 逐行迁出）
/* ⚠️ 搬运纪律：本文件正文与原内联主模块**逐行一致**，只改了 import 路径（'./src/X' → './X'、
   './vendor.js' → '../vendor.js'）。import 语句的**顺序一条没动** —— ESM 按 import 出现顺序
   深度优先求值，这份顺序就是全站模块的求值顺序（TDZ / 环的前科见 00-config.js 的 HOOKS、ENV_REF 注释）。
   ⚠️ import 在求值期被提升：下面散在正文里的 import（2b-wind … 11-loop）同样先于本文件任何语句求值，
   抽屉接线与第二级看门狗在全部模块求值完之后执行；依赖失败兜底由 HTML 的先行经典脚本承担。
   ⚠️ 这里的具名导入大多"本文件不直接用"：原本就是为钉住求值顺序 + 让 ESM 链接期校验导出名而列，
   eslint 的 no-unused-vars 对本文件豁免（见 eslint.config.mjs）。 */
// three 与全部 addons 已用 esbuild 打包进同目录的 vendor.js（见 build-entry.js），
// 页面不依赖任何外部 CDN —— 大陆网络下 unpkg / jsDelivr 常不稳定
import { THREE, OrbitControls, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass, GLTFLoader, Reflector, mergeGeometries, GTAOPass, DRACOLoader, KTX2Loader, MeshoptDecoder } from '../vendor.js';
import { CFG, rnd, rr, pick, mulberry32, TAU, DEG, registry } from './00-config.js';
import { LIFECYCLE } from './00c-ux.js';
import { rockNormalTex, pavingTex, pavingNormalTex, groundTex, waterNormalTex, makePondBedTex, makePlaqueTex, makeSteleTex, makeInkWashTex, WATER_REFLECT_SHADER, waterSurface, setWaterSurface, auxPass, setAuxPass, BOOT, bootMark, SEASON_TINT_REGISTRY, registerSeasonTint, MAT, DISTANT_MATS, SNOW_COVER_MATS, WET_MATS, registerWeatherRoles, wetUniform, WIND, willowOrigins, addWind } from './01-materials.js';

// ═════════════════════════════════════════════════════════════
// 中式古典江南风格 · 抽屉式 UI 交互
// ☆ 默认**收起**：只有点左下角那枚方印才展开（触屏没有"悬停"，手机/平板只认点击，
//    点面板之外也收起）；桌面鼠标移开面板 300ms 后自动收起（见下面的 canHover 分支）。
// ⚠️ 旧注释写的"鼠标悬停即展开"**从来没有实现过**（mouseenter 只清收起计时器），
//    别再照着它去加悬停展开 —— 触屏上那会变成"点一下就自己弹出来"的观感问题。
// ═════════════════════════════════════════════════════════════
(function initDrawerUI() {
  const envEl = document.getElementById('env');
  const toggleEl = envEl ? envEl.querySelector('.drawer-toggle') : null;
  if (!envEl || !toggleEl) return;

  const setOpen = (on) => {
    envEl.classList.toggle('expanded', on);
    toggleEl.setAttribute('aria-expanded', on ? 'true' : 'false');
  };
  const isOpen = () => envEl.classList.contains('expanded');

  /* 点方印开关本身：切换开合。
     stopPropagation 防止这次点击被下面的"点面板外收起"当成外部点击而立刻关掉。 */
  toggleEl.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!isOpen());
  });

  /* ── 自动收起 ──
     旧版的 autoCollapse() 定义了却**从未被调用**（只挂了 mouseenter 清计时器，没挂 mouseleave），
     所以点开之后只能再点一次才关，跟"自动抽屉"的承诺不符。这里补齐两条路径：
       · 桌面（有 hover）：鼠标离开面板 300ms 后收起（留一点时间从容移到相邻按钮）；
       · 触屏（无 hover）：点面板之外 / 按 Esc 收起 —— 触屏没有"移开"这个动作，
         装 mouseleave 只会让刚点开的抽屉被合成事件误关。
     判断用 matchMedia，而不是 UA 嗅探。 */
  let hideTimer = 0;
  const canHover = matchMedia('(hover:hover)').matches;
  /* ⚠️ 拖动滑块时鼠标一定会移出面板边缘 —— 若不设防，"鼠标移开 300ms 收起"会在
     拖动中途把面板收掉（时辰滑杆就在面板里，这条必踩）。按下期间一律不自动收起。 */
  let pressing = false;
  envEl.addEventListener('pointerdown', () => { pressing = true; });
  /* 2026-11-29（polish4）：触屏拖滑杆被系统手势打断时只有 pointercancel、没有 pointerup ⇒ pressing 永真、
     面板再也不自动收起。cancel 只清按下态（不补收起判定）；?lifecycle=0 不挂。 */
  if (LIFECYCLE.on) addEventListener('pointercancel', () => { pressing = false; });
  addEventListener('pointerup', () => {
    pressing = false;
    /* 松手时若指针已经不在面板上（拖到外面才松的），补一次收起判定 */
    if (canHover && isOpen() && !envEl.matches(':hover')){
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setOpen(false), 300);
    }
  });

  if (canHover){
    envEl.addEventListener('mouseenter', () => { clearTimeout(hideTimer); });
    envEl.addEventListener('mouseleave', () => {
      if (pressing) return;                 // 正在拖滑块/按住按钮：别收
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setOpen(false), 300);
    });
  }
  /* 点面板之外：一律收起（pointerdown 比 click 更早，且能覆盖触屏） */
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !envEl.contains(e.target)) setOpen(false);
  });
  /* 键盘：Esc 收起（无障碍 + 快速退出） */
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) setOpen(false);
  });

  initDrawerFold(envEl, isOpen);   // 批七十一：原 L83–167「窄屏分组折叠」整段（注释 + FOLD_OFF + isNarrow/rowsOfGroup/allGroups + applyFold/syncFoldNav + 顶部标签 capture 点击 + resize + 初次 applyFold + MutationObserver，85 行）原样抽去同文件顶层私有 initDrawerFold

  setOpen(false);
})();

/* 批七十一：抽屉的「窄屏分组折叠」整段 —— 原 (function initDrawerUI(){ … })(); 内联段（原 L83–167，85 行）原样搬出、逐令牌未改。
   只在窄屏/触屏档（或 ?touch=1）且未带 ?fold=0 时给 body 挂 narrow-fold，把行按 data-group 折叠成只展开一组，
   顶部四标签在窄屏下变成「切换组」（capture 阶段拦在 12-env 跳转监听之前）。形参 envEl（抽屉面板节点）与 isOpen（面板是否展开）；
   其余全是浏览器全局（document/location/matchMedia/MutationObserver/addEventListener）；由 initDrawerUI 在原位置调用，时序不变。 */
function initDrawerFold(envEl, isOpen){
  /* ══ 窄屏分组折叠（2026-12-10 · polish17 · P0）══
     问题（实测证据）：375×812 下打开面板，52 个按钮 8 行全平铺，占 94% 宽 / 78% 屏面积。
     第一次来的人想换个天气，要在 52 个按钮里找；引导把他教会了，面对的还是一堵按钮墙。
     做法：窄屏/触屏档把行按 data-group 折叠，默认只展开第一组（环境 = 时段/季节/天气），
     顶部那四个标签（环境/景致/导览/留影）从"滚动跳转"变成"切换展开哪一组"。

     ⚠️ 三条硬约束（都是撞过的门禁，别绕过）：
     ① **桌面档一个字不动**：panel-groups-guard ⑧b 断言 1440 下 8 行行高恒为
        46/28/27/27/27/28/27/27。所以折叠只在 `body.narrow-fold` 下生效，而这个 class
        只在触屏档挂上 —— 桌面根本命中不到 CSS。
     ② **?fold=0 逃生**：整段行为可回退到"全展开 + 标签只跳转"（本项目的改动惯例）。
     ③ 折叠**不删节点**，只加 `.fold-on` class 让 CSS 决定 display ——
        DOM 结构不变，任何按 `#env .row` 数量断言的旧门禁都不受影响。

     为什么用 JS 的 class 而不是纯 CSS 媒体查询：面板高度会随折叠态变化，用户可能中途
     拖宽窗口；用 class 能在 resize 时精确重算，纯 CSS 做不到"窗口拉宽就恢复全展开"。 */
  const FOLD_OFF = (() => { try { return /[?&]fold=0(?:&|#|$)/.test(location.search); } catch { return false; } })();
  /* 与 guideTouchUI / 触屏 CSS 同源的判据（?touch=1/0 显式覆盖，保持全项目一套口径） */
  const isNarrow = () => {
    try {
      if (/[?&]touch=1/.test(location.search)) return true;
      if (/[?&]touch=0/.test(location.search)) return false;
    } catch { /* location 读不到就走媒体查询 */ }
    try { return matchMedia('(max-width:768px), (hover:none)').matches; } catch { return false; }
  };

  const rowsOfGroup = (g) => [...envEl.querySelectorAll(`.row[data-group="${g}"]`)];
  const allGroups = () => {
    /* 按面板里的实际顺序取，不写死 —— 以后加一个 data-group，折叠自动跟着走 */
    const seen = [];
    for (const r of envEl.querySelectorAll('.row[data-group]')){
      const g = r.dataset.group;
      if (!seen.includes(g)) seen.push(g);
    }
    return seen;
  };
  let foldGroup = 'env';        // 默认展开「环境」：时段/季节/天气 —— 最常改的三样

  function applyFold(){
    const narrow = isNarrow() && !FOLD_OFF;
    document.body.classList.toggle('narrow-fold', narrow);
    if (!narrow){
      /* 桌面：把每一组的 .fold-on 都清掉（CSS 在桌面根本不看它，但别留脏状态） */
      for (const r of envEl.querySelectorAll('.row[data-group]')) r.classList.remove('fold-on');
      return;
    }
    const groups = allGroups();
    if (!groups.includes(foldGroup)) foldGroup = groups[0] || 'env';
    for (const g of groups){
      const on = g === foldGroup;
      for (const r of rowsOfGroup(g)) r.classList.toggle('fold-on', on);
    }
    syncFoldNav();
  }
  /* 顶部四个标签：窄屏下亮出当前展开的那组；桌面下沿用 12-env 的"跳转"语义（那里已有 on 态） */
  function syncFoldNav(){
    const nav = document.getElementById('env-groups');
    if (!nav) return;
    for (const sp of nav.children){
      const on = document.body.classList.contains('narrow-fold') && sp.dataset.g === foldGroup;
      sp.classList.toggle('on', on);
      /* 窄屏下它不再是"跳到某组"而是"切换到某组" ⇒ aria 语义跟着改，读屏用户才不会被误导 */
      sp.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  /* 拦在 12-env 那个"跳转"监听之前：窄屏下这一下是切换，不是滚动。
     用 capture 阶段先拿到，命中就 stopPropagation —— 12-env 的 go() 根本不会跑。
     为什么不改 12-env：那是别人正在改的文件（本轮并行），而且"跳转"在桌面仍然是对的。 */
  document.addEventListener('click', (e) => {
    if (!document.body.classList.contains('narrow-fold')) return;
    const sp = e.target.closest && e.target.closest('#env-groups span[role="button"]');
    if (!sp || !envEl.contains(sp)) return;
    e.stopPropagation();
    e.preventDefault();
    foldGroup = sp.dataset.g;
    applyFold();
  }, true);

  addEventListener('resize', () => { if (isOpen()) applyFold(); });
  /* ⚠️ 初次也要算一次：`narrow-fold` 这个 class 决定 CSS 有没有效果，
     只在展开时才算会出现"第一次打开面板是全展开的、第二次才对"这种鬼状态。 */
  applyFold();
  /* 面板每次展开时重算：窄屏展开会启用滚动、行高由内容决定，得按新布局折叠一次 */
  new MutationObserver(() => { if (isOpen()) applyFold(); })
    .observe(envEl, { attributes: true, attributeFilter: ['class'] });
}

// 浮动入口复用导览按钮的接管、机位与字幕计时，产品交互不读取生产中收起的 __garden。
document.getElementById('see-lantern')?.addEventListener('click', () => {
  document.querySelector('#env [data-view="lantern"]')?.click();
});


// 依赖失败的首级兜底由 index.html 的先行经典脚本注册；本模块只负责开园后的长任务看门狗。
const bootFail = (msg) => window.__gardenBootFail?.(msg);

/* ── 启动看门狗 · 第二级（2026-10-30 第 0 周热修）──
   上面那个 15 秒兜底只护得住"主模块求值完成之前"：window.__garden 在 import 全部
   落地时就赋上了（11-loop 末尾），之后第一级就**解除武装** —— 而启动真正的大头
   （预载等待 preloadPhase / 暖机 10 桶 / 首帧 / 延迟装配 runDeferredBoot）全在那之后。
   任何一环挂死（实测案例：bootDonePromise 永不兑现，延迟装配没收尾），用户依旧
   盯着"营造中"看到天荒地老，第一级兜底却认为一切正常。
   这里补一只**拴在 bootDonePromise 上**的 120 秒看门狗：
     · 已开园（loading 层已收）就不弹卡 —— 延迟装配慢半拍不碍着用户看园子，
       只往控制台报一声（探测用）；
     · 120 秒还停在加载页才判"挂死"而不是"慢"：慢网有进度条播报和"先看基础版"
       快捷入口两条出路，轮不到看门狗接手。 */
{
  const __bootWd = setTimeout(() => {
    if (document.getElementById('loading')?.classList.contains('done')){
      console.error('[启动看门狗] 已开园但 bootDone 120s 未兑现（延迟装配没收尾），仅记录不弹卡');
      return;
    }
    bootFail('启动超时（120 秒仍未开园，装配阶段未完成）。'
           + '点下方"重试"重新加载；若反复失败，请按 F12 打开控制台，把红色报错发给开发者。');
  }, 120000);
  bootDonePromise.then(() => clearTimeout(__bootWd), () => { /* promise 不 reject，兜一手 */ });
}

import { windClock, DIR_N, DIR_STEP, WIND_DIR, updateWindDir, FORCE_TIERS, WIND_FORCE, forceBand, windGain, updateWindForce, gust, updateWind } from './2b-wind.js';

import { app, renderer, GPU_NAME, SOFTWARE_GL, PROBE_DRIVEN, QOS_IMMUNE, GPU_TIER, SUPERSAMPLE, RENDER_SCALE, scene, world, camera, controls, CAM_MIN_DIST, CAM_HOME, resetCamera, skyMesh, lumOf, ENV_BAKE_LUM } from './02-scene.js';
import { mesh, box, makeColumn, instancedBoxes, instancedGeo, makeCorrugatedSlab, DOUGONG_H, makeDougongGeo, makeChineseRoof, makeCeiling, makeQueTu, makeGuaLuo, makeJiangnanWindow, makeChangChuang, makeLatticePanel, makeWallRun, makeWallCap } from './03-factory.js';
import { makeYuanxiangHall, makeWaterPavilion, makeCorridor } from './04-buildings.js';
import { POND_PTS, insidePond, POND_RADII, makePond, makeBankRocks, makeArchBridge, makeSteppingStones } from './05-water.js';
import { makeReedBladeGeo, makeBamboo, makeWisteria, perchingAnchors, makeAquatic, KOI_ORBITS, rippleInst, spawnRipple, updateRipples, makeKoiGroup, assetFailures, loadAssetOnce, placeAssets, MIST_WHITE, MIST, makeMistField, makeTaihuHeroGeo, makeWillow, makeBananaPlant, makeLotusPod, makeRockChain, makeRockery, makeWaterGrass } from './06-vegetation.js';
import { makeGround, makePaving, makeWalls, makeDistantHills, makeDragonfly } from './07-ground.js';
import { runDeferredBoot, bootDonePromise, FIG_HAIR, FIG_PALETTE, figures, koiGroup, dragonflies, perchingDragonflies, PERCH_LIFT, perchShowOK, updatePerchingDragonflies, GLB_LOTUS_STEM_H, swimTurtles, HERO_POS, CAM_FLY, flyTo, updateCamFly, VIEWPOINTS, gotoViewpoint, TOUR, captionEl, showCaption, hideCaption, tourStop, tourStart, updateTour, tourUserTakeover } from './08-assemble.js';

import { sun, casterBox, casterBoxDirty, refreshCasterBox, fitShadowCamera, amb, fill, hemiLight } from './09-lights.js';

import { composer, AO_ENABLED, gtaoPass, bloom, gradePass } from './10-post.js';

import { lanternGroups, hash21Lantern, weatherMutexReason, weatherTag, effectiveWeather, ENV_SEASON, mixInto, timeLabelNow, applyEnv, applyPresence, wetApplied, ENV, setEnv, weatherAllowed, envEl, REEL, toggleReel, advanceReel, PRECIP, updatePrecip, updatePostRain, updateRainRipples } from './12-env.js';

import './11-loop.js';
