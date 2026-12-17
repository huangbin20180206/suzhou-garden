// 11-loop: from index.html inline 503..1363
import { THREE } from '../vendor.js';
import { createWalk } from './11a-walk.js';
import { createVista } from './11b-vista.js';
import { initUx, copyShareLink, shareUrl, applySharedView, currentSeal } from './11c-ux.js';
import { initYuanqian, yuanqianState, yuanqianOpen } from './11f-yuanqian.js';
import { LIFECYCLE, createTapTracker, RAIN_WIND, lensWindScreen, createHealth, parseHealthParam, parseMotesParam, sunMoteOpacity, VIEWER_OFF as VIEWER_OFF_SHARED, HINT_FORCE, fwWordSanitize, fwWordCount } from './00c-ux.js';
import { groundHeight as walkGroundHeight, insidePond as walkInsidePond } from './05-water.js';
/* 00c-spatial 的两个名字随音景搬进 11d-sound；保留裸 import 占住原求值位次（ESM 求值顺序不变）。 */
import './00c-spatial.js';
import { camera, renderer, GPU_TIER, GPU_TIER_FORCED, ACTIVE_QUALITY, QUALITY_PRESETS, pixelRatioForTier,
         QOS_IMMUNE, SOFTWARE_GL, PROBE_DRIVEN, scene, skyMesh, rainbowMesh, controls, SUPERSAMPLE, resetCamera, GPU_NAME, world, CAM_MIN_DIST, envBakeState, SHADOW_CAP } from './02-scene.js';
import { composer, gtaoPass, AO_ENABLED, collectAOSkip, bloom, setHFogEnabled, setGradeSoftenConfig, gradeSoftenState, gradePass } from './10-post.js';
import { WIND, waterNormalTex, waterSurface, MAT, WET_MATS } from './01-materials.js';
import { updateBreathEnv, tickFigureBreath } from './06n-breath.js';
import { natureGates, koiBreachRate, windNature, KOI_SWIM, koiSpeedMul, koiDepthBase, koiCruiseDepth, koiBreachWeight, koiPitchTarget, koiBeat, koiOrbitDir } from './12a-presets.js';   // soundPlan/footstepVoice 随音景移入 11d-sound
import { ENV, applyState, realSeasonBoot, setRealSeason, realSeasonState, timeLabelNow, ENV_SEASON, weatherTag, lanternGroups, hash21Lantern, applyPresence, REEL, advanceReel, mixInto, applyEnv, updateRainRipples, updatePrecip, updatePostRain, effectiveWeather, setEnv, settleEnv, PRECIP, weatherAllowed, weatherMutexReason, wetApplied, toggleReel, randomScene, tickLampVol, TIME_ANCHORS, lampVolState, setLampVol, toggleFestival, festivalState, tickFestival, setFestivalFreeze, SEASON_DEMO, startSeasonDemo, stopSeasonDemo, toggleSeasonDemo, advanceSeasonDemo, seasonDemoState, seasonDemoCaption, bindDropRipple, LOTUS_DROPS, updateAmbient, AMBIENT, fxGates, tickLinger, surfaceState, setAftermathApi, presenceRev, setShadowLapse, shadowLapseOn, lapseShadowTick } from './12-env.js';
import { sun, fitShadowCamera, refreshCasterBox, casterBox } from './09-lights.js';
/* 路灯摇曳要读 worldLights（2026-10-18）。方向单纯：12d-lantern 不 import 本模块 ⇒ 不成环。 */
import { worldLights } from './12d-lantern.js';
import { windClock, advanceWindClock, updateWind, WIND_DIR, WIND_FORCE, FORCE_TIERS, DIR_N, DIR_STEP, forceBand, windGain, updateWindDir, updateWindForce } from './2b-wind.js';
import { MIST, MIST_WHITE } from './06j-herbs.js';
import { tickFlowerGarden, GARDEN_BANANA } from './15f-flower-garden.js';
import { tickFarWater } from './07b-farwater.js';
import { perchingAnchors } from './06d-corridor.js';
import { assetFailures } from './06e-assets.js';
import { spawnRipple, updateRipples, ripplesActive, lastRippleAge, rippleCapacity, bindRippleSound, rippleInst } from './06f-ripple.js';
import { KOI_ORBITS, dropBait, updateBaits, nearestBait, baitsActive, BAITS, koiBehaviorOffset, koiStartleEnergy, KOI_BEHAVIOR } from './06g-koi.js';
/* 2026-10-05 拆分：氛围特效（雾团 / 香炉白烟 / 萤火虫 / 镜头天气层）已统一搬进 06b-atmos.js。 */
import { FOG_BANKS, CENSER_SMOKE, makeFireflies, makeLensWeather } from './06b-atmos.js';
import { koiGroup, dragonflies, updatePerchingDragonflies, perchShowOK, swimTurtles, swimDucks, figures, updateCamFly, updateTour, runDeferredBoot, flyTo, gotoViewpoint, VIEWPOINTS, HERO_POS, FIG_PALETTE, FIG_HAIR, GLB_LOTUS_STEM_H, perchingDragonflies, PERCH_LIFT, CAM_FLY, tourStart, tourStop, tourPlan, TOUR, captionEl, updateIntro, introMaybeAuto, introActive, introStart, introCancel, INTRO, bootDone, bootDonePromise, updateGooseFlock, updateSmallBirds, updateWatchers, geese, smallBirds, smallBirdMeshRef, GOOSE, updateMacaws, macawState, macawSpots, macawWantPerch, updateDemo, demoMaybeAuto, demoStart, demoStop, demoToggle, DEMO, DEMO_STEPS } from './08-assemble.js';
/* 电闪雷鸣（2026-09-30）：闪电事件/推进从 12-env 取用（另起一行 import 同一模块，
   ESM 单例 —— 只是避免改动那行很长的既有导入）。 */
import { tickLightning, LIGHTNING, lightningStrikeNow, tickFireworks, fireworksState, setFireworksForce, fireworksFinaleNow, tickMeteors, meteorState, setMeteorsForce, toggleFireworksScene } from './12-env.js';
/* 竹帘升降：状态与动画都住在 14-props（它拿着帘条子组与卷捆的引用），
   这里只负责每帧推进；UI 侧经 HOOKS.blind 转发（同音景/明信片的既有做法）。 */
import { updateBlinds, toggleBlinds, blindsRolled, blindsRoll, setBlindsRoll } from './14-props.js';
/* 马厩里那 6 匹真马的"生活"（2026-10-11 建 · 2026-10-19 换 Tinker 骨骼马）：
   老黄："低头吃草、撅嘴、摇尾巴、动前蹄、抬头晃脑袋和马鬃、冬天口鼻白气"。
   Tinker 走**真实骨骼**（454 根，见 15-stable 的 applyTinkerPose）；离线/失败时的
   程序化替身仍走着色器伪蒙皮，同一套状态机分支。白雾位置也在那边算（鼻骨世界坐标）。 */
import { tickStableLife, horseLifeState, horseLifeDebug, stableTravel, travelCarriagePlace, travelCarriagePark,
         travelCarriageVisible, travelCarriageTied } from './15-stable.js';
/* P1 半写实人物（2026-10-21）：加载成功后每帧只写骨骼的呼吸/转头。 */
import { tickActors, actorState, actorWalk, actorStep, actorPose, actorRig, actorTune, actorVisit, actorFidgetUndo, actorFidgetApply, actorFidgetState, prewarmActors, prewarmActorProps, actorSwingKick } from './16-actors.js';
/* 马夫"递草料"的摆臂（2026-10-11 · 老黄："人喂马"）：肩枢轴组住在 08-assemble（人物几何是
   那边建的），本模块每帧只推一个角度。 */
import { tickGroomFeed } from './08-assemble.js';
/* 叶鼓声源表（2026-12-07）：台基芭蕉坐标表。08c 早已经 08-assemble 求值完毕 ⇒ 这里多一条 import 不改 ESM 求值顺序。 */
import { TERRACE_BANANAS } from './08c-aquatic.js';
/* 人物动作层（2026-10-21 · 人物 P0）：作揖 / 抚琴 / 对弈 / 品茗 / 孩童小跳。
   直接从 08b 取（08-assemble 没有转出它，而本次只允许动 08b 与 11）；
   08b 不 import 11-loop ⇒ 不成环。逐帧只在下面 figures 循环里调一次，
   写的是 08b 新加的 pivot（肩/髋/跳），与循环里写 root 的那几行互不重叠。 */
import { tickFigureAction } from './08b-figures.js';
import { CFG, TAU, bootMark, BOOT, registry, HOOKS } from './00-config.js';
import { isDebugSurface, qosThresholds, qosTick, qosRecoverEnabled, QOS_RECOVER, estimateRefreshHz, perfFlags, transitionShadowDue, animLodEvery, animLodDue, animLodAccum } from './00a-quality.js';
import { FIXED_STEP, planFixedSteps, maxStepsFor, FIXED_STEP_POLICY, tickBySteps } from './00b-fixedstep.js';
/* 预载清单（13）只依赖 00-config 的 HOOKS，不 import 06/11/12 ⇒ 不会成环。
   依赖方向：00 → 13 ← 06（经 HOOKS 延迟绑定）。 */
import { preloadPhase, aggregate as preloadAggregate, describe as preloadDescribe, slowNotice, degradedList, PRELOAD_MANIFEST, PRELOAD_TOTAL_BYTES, setPreloadConfig, preloadConfig, OFFLINE_URL, enterBasic as preloadEnterBasic, assetUrl, ASSET_CDN, withCdnFallback } from './13-preload.js';
import { insidePond, POND_RADII, POND_PTS, renderRefraction, refractInfo, getRefractRT } from './05-water.js';
/* 音景工厂（2026-11-28 拆出）：放在 import 表末尾 —— 它只依赖已在上面求值过的纯叶子，不改求值顺序。 */
import { createSoundscape } from './11d-sound.js';
/* 明信片工厂（2026-11-28 拆出）：零 import 的叶子模块，追加在表尾不改求值顺序。 */
import { createPostcards } from './11e-postcard.js';
/* 上下文恢复协调者（2026-11-28）：零依赖纯内核；各所有者的恢复动作从 02/05/09 导入。 */
import { createCtxRestore, ctxRestoreHere, auditTextures } from './00d-ctx.js';
import { restoreEnvAfterContext } from './02-scene.js';
import { setFireworksWord } from './12b-sky.js';
import { invalidateShadowsAfterContext } from './09-lights.js';
import { invalidateWaterAfterContext } from './05-water.js';
/* ══════════════════════════════════════════════════════════════
   11 · 循环与自适应
   ══════════════════════════════════════════════════════════════ */
/* r184 起 Clock 已弃用；Timer 的 connect(document) 还会挂 Page Visibility ——
   切后台自动挂起计时，回前台不会出现"一帧跳 40 秒"的 dt（原来靠钳制值硬兜）。 */
const timer = new THREE.Timer();
timer.connect(document);

/* ══ 运行时健康摘要（2026-11-29 · polish4 B3）══
   `__garden.health()`（生产只读快照里也有）：启动分段（复用 BOOT.marks）、近 10 秒帧时间 p50/p95、
   长任务数、GL 上下文丢失/恢复次数、未捕获错误 / Promise 拒绝 / 循环内错误计数。
   **零网络**：只在本地读；`?health=log` 时每 10 秒 console.info 一行。纯逻辑在 00c-ux createHealth。
   监听全是只计数的被动旁路：不 preventDefault、不吞错（原错误照样进控制台与既有兜底）。 */
const HEALTH = createHealth({ now: () => performance.now() });
const HEALTH_MODE = (() => { try { return parseHealthParam(location.search); } catch { return ''; } })();
try {
  addEventListener('error', () => HEALTH.error('uncaught'));
  addEventListener('unhandledrejection', () => HEALTH.error('rejection'));
  const PO = globalThis.PerformanceObserver;      // eslint 全局表没有它；经 globalThis 取，老浏览器为 undefined
  if (PO && (PO.supportedEntryTypes || []).includes('longtask')){
    new PO((list) => { for (const e of list.getEntries()) HEALTH.longTask(e.duration); })
      .observe({ type: 'longtask', buffered: true });
  }
} catch { /* 老浏览器：缺哪项就少哪项计数，不影响开园 */ }
function healthSnapshot(windowSec = 10){
  const snap = HEALTH.snapshot(windowSec, { errors: { loop: _loopErrCount } });
  snap.boot = Object.fromEntries(BOOT.marks);
  snap.boot.bootDone = !!bootDone;
  return snap;
}
if (HEALTH_MODE === 'log'){
  setInterval(() => { try { console.info('[health]', JSON.stringify(healthSnapshot())); } catch { /* 只读 */ } }, 10000);
}
const statsEl = document.getElementById('stats');
let acc = 0, frames = 0, fps = 0, sndAcc = 0, viewYaw = 0;
const _v1 = new THREE.Vector3();
/* 每帧把相机朝向折算成 YXZ 的 yaw（水平）供 00c-spatial 用。
   camera.matrixWorld 在渲染帧里才是新鲜的；非走模式下 camera.lookAt(target) 之后
   再取一次，保证声音方位贴着视线而非上一帧。 */
function refreshViewYaw(){
  camera.getWorldDirection(_v1);
  viewYaw = Math.atan2(-_v1.x, -_v1.z);
}


/* 锦鲤"两遍走"的暂存（2026-10-27 复核 C1）：数组本体模块级复用，
   元素对象挂在每条鱼的 userData（d.base / d.peer）上持久复用 —— 每帧零新建。 */
const _koiBases = [], _koiPeers = [];

function onResize(){
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // resize 后基础倍率随面积/DPR 改变；沿 AA 的统一路径归零并保留当前 QOS 档，避免超预算。
  AA.setStep(0);
  renderer.setSize(w, h);
  composer.setSize(w, h);
}
addEventListener('resize', onResize);

/* ── WebGL 上下文丢失/恢复（2026-10-30 · 架构收口）──────────────────────────
   ⚠️ 此前**一行都没有**。浏览器会在显存耗尽时丢掉上下文（驱动重置、开太多标签页、
   或**跑完一整套 89 道门禁之后**的这台机器），而 three 的默认行为是：
     · `webglcontextlost` 之后所有 GL 调用静默失败；
     · **rAF 循环照常跑**（它不是 GL 调用）、`renderer.info` 的 draw calls 照常累加、
       stats 照常显示 27fps；
     · 画布停在**最后一次成功呈现的那一帧**或干脆全黑。
   2026-10-30 的真实观测：全量 verify 跑到第 26 道时 pageerror-guard 拍到一张全黑的
   正午截图（luma 16，正常 125），而同一次运行的 stats 显示 `27 fps / draw calls 856`；
   同一道门单独跑则 18/18 全绿。这正是"状态全对、计数全对、只有画面不动"的形状。
   ── 做了两件事 ──
   ① `webglcontextlost` ⇒ preventDefault（**不 preventDefault 浏览器永远不会再给回上下文**）
      + 置位 `_ctxLost`，循环改为跳过渲染但继续排程（保留状态，恢复后接着跑）；
   ② `webglcontextrestored` ⇒ 把 renderer/composer 的尺寸与像素比重新下发一遍
      （RT 与贴图由 three 自己重建；`setSize` 是让 composer 的 RT 按当前视口重建）。
   PMREM 离屏环境图由 02-scene 的资源缓存失效并按快照重烘，避免恢复后读到空纹理。
   2026-11-28 起水面反射/折射、阴影、后期 RT、CanvasTexture 清点统一由下方协调者（00d-ctx）逐类处理，
   门禁 probe/context-restore-guard.mjs 连续 3 次注入丢失/恢复，比对像素与 renderer.info 资源计数。 */
/* ── 2026-11-28（polish3）上下文恢复协调者（src/00d-ctx.js）─────────────────────────
   所有者清单与各自恢复动作见 00d-ctx 顶部表格：pmrem（02-scene 重烘）→ shadow（09 置 needsUpdate）
   → water（05 反射下一帧必刷、折射等新贴图再开）→ post（重新下发像素比与尺寸）→ canvas（清点源丢失贴图）。
   丢失期间 frameWork 只推仿真、不碰 GL（_ctxLost）。每个所有者 try/catch 隔离，错误记进
   CTX.state().errors 而不是循环报错。逃生口 ?ctxrestore=0：下面 else 分支 = 旧接线逐字保留。 */
const CTX = createCtxRestore();
const CTX_ON = ctxRestoreHere();
function _resizeAfterContext(){
  renderer.setPixelRatio(renderer.getPixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
}
const _ctxTexSeen = new Set();
function _collectTextures(){
  _ctxTexSeen.clear();
  const add = (v) => { if (v && v.isTexture) _ctxTexSeen.add(v); };
  const visitMat = (m) => {
    if (!m) return;
    for (const k in m){ const v = m[k]; if (v && v.isTexture) add(v); }
    if (m.uniforms) for (const k in m.uniforms){ const u = m.uniforms[k]; if (u) add(u.value); }
  };
  scene.traverse(o => { const m = o.material; if (Array.isArray(m)) m.forEach(visitMat); else visitMat(m); });
  add(scene.environment); add(scene.background);
  const out = auditTextures(_ctxTexSeen);
  _ctxTexSeen.clear();   // 不留引用：清点完即放手（多次恢复不累积）
  return out;
}
let _ctxLost = false;
try {
  renderer.domElement.addEventListener('webglcontextlost', () => HEALTH.ctxLost(), false);       // B3 健康计数（只计数）
  renderer.domElement.addEventListener('webglcontextrestored', () => HEALTH.ctxRestored(), false);
} catch { /* 同下 */ }
try {
  if (CTX_ON){
    CTX.register('pmrem', { onRestored: () => restoreEnvAfterContext().builds });
    CTX.register('shadow', { onRestored: () => { invalidateShadowsAfterContext(); } });
    CTX.register('water', { onRestored: () => invalidateWaterAfterContext() });
    CTX.register('post', { onRestored: () => { _resizeAfterContext(); return { pr: +renderer.getPixelRatio().toFixed(4) }; } });
    CTX.register('canvas', { onRestored: () => _collectTextures() });
    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      if (CTX.lost(e)) console.warn('[渲染] WebGL 上下文丢失（显存耗尽 / 驱动重置）。渲染暂停，仿真照推，等浏览器给回上下文后逐类恢复。');
      _ctxLost = true;
    }, false);
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      CTX.restored();
      _ctxLost = CTX.isPaused();
      const s = CTX.state();
      if (s.errors.length) console.warn('[渲染] 上下文恢复有所有者失败：', s.errors.slice(-3));
      else console.info('[渲染] WebGL 上下文已恢复（第 ' + s.restored + ' 次）。');
    }, false);
  } else {
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();                 // ← 必须：不拦就再也不会收到 restored
    _ctxLost = true;
    console.warn('[渲染] WebGL 上下文丢失（显存耗尽 / 驱动重置）。画面会停在最后一帧，' +
                 '等浏览器给回上下文后自动恢复。');
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    _ctxLost = false;
    try {
      renderer.setPixelRatio(renderer.getPixelRatio());
      renderer.setSize(innerWidth, innerHeight);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(innerWidth, innerHeight);
    } catch (err) { console.warn('[渲染] 上下文恢复后重设尺寸失败：', err); }
    console.info('[渲染] WebGL 上下文已恢复。');
  }, false);
  }
} catch (err) { console.warn('[渲染] 上下文丢失监听挂不上（不影响正常渲染）：', err); }

const _swimmerWorld = new THREE.Vector3();   // 鱼/龟起涟漪要世界坐标（holder 是 koiGroup 的子节点）

/* ══ 氛围粒子（2026-09-20）══
   萤火入 world（要参与世界坐标，且靠 userData.aoSkip 被 GTAO 排除表收走）；
   镜前雨雪挂相机（makeLensWeather 内部 scene.add(camera)，并自行登记 AUX_PASS_HIDDEN）。
   collectAOSkip 补收一次：08 body 末尾的首次收集早于本模块。 */
const fireflies = makeFireflies();
world.add(fireflies);
const MOTES_ON = (() => {
  let s = '';
  try { s = location.search; } catch { s = ''; }
  return parseMotesParam(s) && (!PROBE_DRIVEN || /[?&]motes=1(?:&|#|$)/.test(s));
})();
const lensWeather = makeLensWeather(camera);
const _lensWindOut = { x: 0, y: 0 }, _lensWindV2 = new THREE.Vector2();   // A-01 复用（帧内零分配）
collectAOSkip();
let frameT = 0;                                // 最近一帧的墙钟 t，供事件回调里的涟漪系统用

/* ── 点击水面：投石问路（2026-09-20）──
   pointerup 射线打水面网格；按下/松开位移 >6px 视为拖拽转视角，不起圈。
   开场运镜的让位在 pointerdown 捕获阶段（08 的 introCancel），到这里运镜已结束。
   点池子以外（水面网格包围盒延伸到岸边的部分）用 insidePond 再拦一道。 */
const _pondRay = new THREE.Raycaster();
const _pondNdc = new THREE.Vector2();
/* 荷叶水珠落水时的涟漪回调（2026-11-10）：12e 不 import 06f（会成环），由这里注入。 */
bindDropRipple(spawnRipple);
/* 最近一次「点击水面」判定结果（供门禁验证整条链路：手势过滤 → 射线 → 池域 → spawnRipple）。
   真实 pointerup 才写；拖拽/未命中水面也记 hit=false，便于区分"没点到"和"接线断了"。 */
let lastClickRipple = null;
/* ── 拖拽划水（2026-11-10）──
   按住拖动时沿轨迹留下水痕：每 70ms、且位移超过 ~0.35m 才起一圈**小**涟漪（2 环 / 强度 0.55，
   与点击那一下的 5 环 / 1.6 明显区分）。设计取舍：拖拽本身仍然是"转视角"（08d 的 look），
   这里不抢手势、只在水面上补痕迹 —— 所以"划过水面"和"转视角"可以同时发生。
   ⚠️ 判域口径与点击那条**逐字一致**：insidePond(世界 x, 世界 z − 3.0)（池心在世界 z=+3）。 */
let _dragAt = 0, _dragX = 0, _dragZ = 0;
let lastDragRipple = null;
/* 2026-11-29（polish4 · 移动端生命周期，?lifecycle=0 回旧行为）：
   旧版按下态只在 pointerup 清 —— pointercancel（系统手势 / 浏览器接管 / 切后台）后它残留，
   下一次（桌面悬停或另一根手指）的 pointermove 就会接着"划水"；第二根手指按下会覆盖第一根的起点，
   捏合时抬起其中一根就可能被误判成点按（投石 + 撒饵）。按下态抽到 00c-ux createTapTracker（纯逻辑、
   walk-input-unit 有单测）：记 pointerId、第二根手指按下即作废、抬起只认同一根、cancel / blur / 切后台 / pagehide 清。 */
const _pondTap = createTapTracker(LIFECYCLE.on);
renderer.domElement.addEventListener('pointerdown', (e)=>{ _pondTap.down(e); });
renderer.domElement.addEventListener('pointercancel', (e)=>{ _pondTap.cancel(e); });
addEventListener('blur', ()=>_pondTap.clear());
addEventListener('pagehide', ()=>_pondTap.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) _pondTap.clear(); });
renderer.domElement.addEventListener('pointerup', (e)=>{
  if (!waterSurface || !_pondTap.pressed) return;
  const tap = _pondTap.up(e);
  if (!tap) return;
  const moved = tap.moved;
  if (moved > 6 || introActive()) return;
  const r = renderer.domElement.getBoundingClientRect();
  _pondNdc.set(((e.clientX - r.left) / r.width) * 2 - 1,
               -((e.clientY - r.top) / r.height) * 2 + 1);
  _pondRay.setFromCamera(_pondNdc, camera);
  const hit = _pondRay.intersectObject(waterSurface, false)[0];
  /* ⚠️ 坐标系：insidePond 的多边形是**池心局部坐标**（池心在世界 z = +3），hit.point 是世界坐标。
     ⚠️ 2026-09-24 修：原来用 `waterSurface.worldToLocal(...)` 后读 `lp.z` —— 但水面 mesh 带
     `rotation.x = -π/2`，世界→局部之后**局部 z ≈ 0**（池形的 y 落在**局部 y** 上）⇒
     那等于在测 `(世界 x, 0)`，于是**岸边点击也被判"在池内"**（涟漪画到岸上，与雨滴那条同源）。
     改成与世界→池心的**唯一口径**一致：`insidePond(世界 x, 世界 z − 3)`
     （同 07-ground.js 的 `dz = z - 3.0`、06-vegetation 里 `z = 3 + sin(ang)*rad`）。 */
  let ok = false;
  if (hit) ok = insidePond(hit.point.x, hit.point.z - 3.0);
  /* 投喂（计划书 Phase 3 第 6 项）：**同一击**先出涟漪、饵落在涟漪中心 —— 与既有的
     "点水面出涟漪"共存而不是抢事件（计划书 v2.0 补注①），因此不需要新增手势，
     iPad 触摸也天然可用（pointer 事件本就覆盖触摸）。饵点由 dropBait 夹紧在池域内（防鱼上岸）。 */
  if (ok){ spawnRipple(hit.point.x, hit.point.z, frameT, 5, 1.6);
           dropBait(hit.point.x, hit.point.z, frameT);
           HOOKS.onPondClick?.(); }
  lastClickRipple = { at: performance.now(), hit: ok, bait: ok,
    x: hit ? hit.point.x : null, z: hit ? hit.point.z : null };
});

/* ══ 音景（程序化合成，零音频资产）══
   2026-11-28（polish3）整段移入 src/11d-sound.js（createSoundscape）：六层合成、纯函数 plan()、
   脚步/水声/风铃/雷声调度全在那边。这里仍在**原求值位置**建实例，依赖以参数注入；
   viewYaw 是本模块的可变 let ⇒ 传取值函数。 */
/* 叶鼓（雨打芭蕉）声源 = 园里每一丛芭蕉：台基两侧 8 株（08c）+ 花圃东北角粉墙芭蕉（15f，2026-12-07）。
   坐标从两处常量直接取，新增/挪动芭蕉只改源表、这里自动跟上。 */
const LEAF_DRUM_SPOTS = [
  ...TERRACE_BANANAS.map((b, i) => ({ x: b.x, z: b.z, name: 'terraceBanana' + i })),
  { x: GARDEN_BANANA.x, z: GARDEN_BANANA.z, name: 'gardenBanana' },
];
const Snd = createSoundscape({ ENV, WIND, surfaceState, bindRippleSound, assetUrl, withCdnFallback, ASSET_CDN,
  leafDrumSpots: LEAF_DRUM_SPOTS,
  getViewYaw: () => viewYaw });
export function toggleSound(){ return Snd.toggle(); }
/* 音量滑杆（P2-3）。⚠️ 这是面板上唯一一个"人工可调项"，且是媒体类通用控件 ——
   不违背「不给人造天气旋钮」的约定（风/雨/雪没有滑块，它们由调度器与天气驱动）。 */
(function bindSndVol(){
  const el = document.getElementById('sndVol');
  if (!el) return;
  el.addEventListener('input', ()=>{ Snd.setVolume(parseInt(el.value, 10) / 100); });
})();

/* ══ 明信片 ══ 实现见 src/11e-postcard.js（渲一帧再取像素、印章、装裱、长曝堆积、四季四联）。 */
export function queuePostcard(){ PC.takePostcard(); }

/* ── 把这两个回调登记给 12-env（明信片 / 音景按钮与 P / M 快捷键）──
   ⚠️ 必须走 HOOKS 而不是让 12-env 静态 import 本模块：12-env 被 2b-wind 依赖、
   本模块又依赖 2b-wind → 静态 import 成环，本模块 body 会在 2b-wind 求值完成前跑
   `animate()` / `window.__garden` → 启动期 TDZ（详见 00-config.js 的 HOOKS 注释）。
   登记动作放在模块顶层没问题：回调是用户点击时才触发的。 */
const WALK = createWalk({ camera, controls, world, canvas:renderer.domElement,
  groundHeight:walkGroundHeight, insidePond:walkInsidePond,
  stop:()=>{ introCancel(); tourStop(); stopSeasonDemo(); CAM_FLY.on=false; },
  /* 第 4 批：驻足卡开着时 Esc 只关卡（VISTA 在下一行才建 —— 这里是按键时才调用的闭包，不撞 TDZ） */
  escapeFirst:()=>VISTA.dismissIfOpen() });
/* 驻足点（11b-vista，2026-11-20）：走模式里按距离弹景点的"一句话导游"卡片。
   与 WALK 同处创建、同批登记：走 HOOKS 同款理由（11b 动态 import 08d 取坐标，
   若静态反 import 本模块会成环）。walkState 回调让 11b 自己判断激活态，
   setCamera 注入相机引用 —— 11b 不直接 import 02-scene，保持它可独立删除。 */
const VISTA = createVista({ walkState: () => WALK.state });
VISTA.setCamera(camera);
HOOKS.walk = () => { VISTA.reset(); WALK.start(); };
HOOKS.walkExit = () => WALK.end();
HOOKS.walkState = () => WALK.state;
HOOKS.walkMove = (dx, dz) => WALK.move(dx, dz);
HOOKS.walkFloor = (x, z, base) => WALK.floor(x, z, base);
HOOKS.walkTouch = (f, r) => WALK.setTouch(f, r);   // 触屏摇杆测试钩子（门禁无真触屏时验证行走数学）
HOOKS.walkBob = () => WALK.bobPhase();              // 批次 #23：门禁验"走动有起伏、站立不抖"
HOOKS.walkYaw = (yaw = 0) => WALK.setYaw(yaw);       // 批次 #24：测试钩子，强制走模式朝向
HOOKS.postcard = queuePostcard;
HOOKS.longExposure = queueLongExposurePostcard;
HOOKS.postcardSeasons = takeSeasonsPostcard;
HOOKS.sharePostcardImage = () => PC.sharePostcardImage();
HOOKS.postcardSeasonsData = seasonsPostcardData;
/* polish11 · HOT-3（2026-12-08）：12f 的 applyPresence 想省掉"每帧重写 visible"，
   但要先知道两件事，而这两件都只有本模块知道（12f 不能静态 import 10-post/11-loop，会成环）：
     · aoActive —— GTAO 是否真的在渲染（它每帧隐藏/还原一批对象，必须重申）；
     · warmDone —— 暖机分桶是否已结束（分桶期也在直接改 visible）。
   取成闭包而不是布尔：warmBoot / QOS 改档都在之后才发生。 */
let _warmDone = false;
HOOKS.aoActive = () => !!(gtaoPass && gtaoPass.enabled);
HOOKS.warmDone = () => _warmDone;
/* 音景开关落盘（第 4 批，11c-ux）：按钮 / M 键 / 选暴雨自动开 全走 HOOKS.sound ⇒ 只在这一处记。
   UX 在下面 initUx 才建 —— 这里是点击时才调的闭包，不撞 TDZ。 */
HOOKS.sound = () => { const on = toggleSound(); UX?.saveSound(); return on; };
HOOKS.footsteps = () => Snd.footsteps();   // 门禁读：脚步声实际触发次数（批次 #17）
HOOKS.soundState = () => Snd.on;
/* 竹帘卷起/放下（2026-10-05）：按钮与 C 键都走这里，状态由 14-props 自己维护 */
HOOKS.blind = toggleBlinds;
HOOKS.blindState = blindsRolled;
/* 烟花是否正在放（2026-11-07）：16-actors 的昼夜人物门控要读它 —— "夜里只有灯会和烟花
   才有人"。走 HOOKS 而不是让 16-actors 静态 import 12-env（那会成环，见 00-config 注释）。
   本模块已经从 12-env 静态 import 了 fireworksState，这里只是转发一层。 */
HOOKS.fireworksOn = () => !!(fireworksState && fireworksState().on);
/* 鱼趣（2026-10-06 老黄）：面板按钮"随机位置撒饵"经这个钩子转发到与水面上点击**同一个**
   dropBait（时间取 frameT —— 与 pointerdown 那条路径逐字一致，否则饵的存活/吸引相位会不同）。 */
HOOKS.feedBait = (x, z) => dropBait(x, z, frameT);
HOOKS.thunder = (ev) => Snd.playThunder(ev);   // 电闪雷鸣：闪电事件 → 排队雷鸣（12-env 调）
/* 反射按需更新：把"水面是否活跃"的判断放在这里（本模块已经 import 了 ENV / REEL / 涟漪状态），
   05-water 经 HOOKS 读 —— 它不能 import 06-vegetation / 12-env（会成环，见 05 的注释）。
   活跃 = 下雨 / 时光流转（时间快进）/（可选）刚刚起过涟漪。
   ⚠️ "锦鲤出水"默认**不**算活跃 —— 实测（outputs/_diag/water-busy-share.mjs，晴、1200 帧）：
     池里有活涟漪 100% ｜ 最近 1.5s 起过涟漪 ~98% ｜ **有锦鲤正在出水 76%**。
     11 条鱼轮流跳是常态，把"鱼跃"算进去 ⇒ 观景态只剩 ~24%，本特性的收益基本被吃掉。
     而鱼的倒影在墨绿水面上只是一个很小的暗斑 ⇒ 1/3 刷新率下几乎不可辨（**待真人观感确认**）。
     要回到计划书原文口径（鱼跃也满速）把下面开关置 true 即可。
   ⚠️ 判断源全部复用既有状态（`lastRippleAge` 由 updateRipples 每帧维护），不新增真值来源。 */
const REFLECT_FULL_ON_FISH = false;
/* ── 门禁实时模式（2026-12-11 · refract-guard 判据有牙度修复）────────────────
   05-water 的 renderRefraction 在「相机静止」时把贴图刷新节流到每 3 帧一次
   （REFRACT_STATIC_EVERY=3）。这在生产里是对的（静止画面看不出 3 帧延迟），
   但门禁是「读贴图 → 用**此刻**的鱼位置去对」—— 贴图可能落后最多 3 帧，
   软件渲染下 3 帧有几百毫秒，鱼已经游到别处 ⇒ 命中数随机掉到 7~8/11。
   05-water 的注释早就写明逃生口：「门禁把 waterBusy 打开时」就每帧刷。
   但 HOOKS.waterBusy 此前是**只读**的（门禁只能读、不能置位），这个逃生口一直没接上。
   现在加一个显式开关：门禁调 __garden.setWaterBusy(true) 期间强制每帧刷。
   ⚠️ 只影响「刷新频率」，不改任何像素参数 ⇒ 量到的仍是真实画面。 */
let _waterBusyForce = false;
HOOKS.waterBusy = () => _waterBusyForce
                    || (ENV.cur.rainAmount || 0) > 0.02
                    || REEL.on
                    || (REFLECT_FULL_ON_FISH && lastRippleAge < 1.5);
/* 偶得：抽完一幅景色，用巡游字幕条把结果亮一下（2.6s 自动隐） */
HOOKS.randomScene = ()=>{
  const r = randomScene();
  const el = captionEl();
  if (el){
    el.querySelector('b').textContent = '偶得';
    el.querySelector('span').textContent = r.label;
    el.classList.add('show');
    clearTimeout(HOOKS._randomCapTimer);
    HOOKS._randomCapTimer = setTimeout(()=>el.classList.remove('show'), 2600);
  }
  return r;
};
/* 明信片三件（普通 / 长曝 / 四季四联）已移入 src/11e-postcard.js（2026-11-28）。在原位置建实例；
   上面 HOOKS 登记的是本模块的提升函数包装，点击时才解引用 PC ⇒ 不撞 TDZ。
   windClock / waterSurface 是 export let 活绑定 ⇒ 传取值函数。 */
/* ── 大屏宣纸画框预览浮层（四季四联 / 28帧长曝光）── */
let _frameEl = null, _frameImg = null, _frameTitle = null, _frameSub = null;
function hideFramePreview(){
  if (_frameEl) _frameEl.classList.remove('show');
}
function showFramePreview(url, title, sub){
  if (PROBE_DRIVEN || !url) return;
  try {
    if (!_frameEl){
      _frameEl = document.createElement('div');
      _frameEl.id = 'demoFrame';
      _frameEl.setAttribute('role', 'dialog');
      _frameEl.setAttribute('aria-label', '宣纸留影预览');
      _frameEl.innerHTML = '<div class="df-card"><img alt="留影预览">' +
        '<div class="df-meta"><div><b></b><span></span></div>' +
        '<div class="df-tip">点击画面或按 Esc 收起</div></div></div>';
      _frameImg = _frameEl.querySelector('img');
      _frameTitle = _frameEl.querySelector('.df-meta b');
      _frameSub = _frameEl.querySelector('.df-meta span');
      _frameEl.addEventListener('click', hideFramePreview);
      addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && _frameEl && _frameEl.classList.contains('show')){
          e.preventDefault();
          e.stopImmediatePropagation();
          hideFramePreview();
        }
      }, true);
      document.body.appendChild(_frameEl);
    }
    _frameImg.src = url;
    _frameTitle.textContent = title || '远香堂 · 留影';
    _frameSub.textContent = sub ? ('　' + sub) : '';
    _frameEl.classList.add('show');
  } catch { /* 无 DOM 环境静默 */ }
}

const PC = createPostcards({ ENV, ENV_SEASON, MIST, WIND, advanceWindClock, getWindClock: () => windClock,
  composer, renderer, skyMesh, rainbowMesh, waterNormalTex, getWaterSurface: () => waterSurface,
  setEnv, settleEnv, timeLabelNow, weatherTag, applyState,
  getSeal: currentSeal,     // 闲章印文（2026-12-07）：URL ?seal= > localStorage > 「云根」，钤印时才读
  /* 反馈出口（2026-12-08 · polish11 T3.3）：11e 零 import，走注入。initUx 在下面才建 UX 并挂
     HOOKS.feedback，所以传**取值闭包**而不是此刻的函数引用（那时它还是 undefined）。 */
  feedback: (msg, kind) => HOOKS.feedback?.(msg, kind),
  onPreview: showFramePreview });
function postcardData(){ return PC.postcardData(); }
export function longExposureData(){ return PC.longExposureData(); }
export function queueLongExposurePostcard(){ PC.queueLongExposurePostcard(); }
export function seasonsLayout(){ return PC.seasonsLayout(); }
export function seasonsPostcardData(){ return PC.seasonsPostcardData(); }
export function takeSeasonsPostcard(){ PC.takeSeasonsPostcard(); }

/* ── 帧率自适应（P1-1 附带项 / 审计 P01·P07）──
   原实现只有「开机读一次 GPU 名字」的静态判档，而真机负载随时段/天气/镜头大幅波动
   （暴雨近景 + 6144² 阴影 vs 晴天全景），静态档位既救不了被误判的核显本，
   也管不住移动端越跑越烫。这里加一层带**滞回**的服务质量控制：

   · 采样源：animate 里 stats 已经算好的真实 fps（用 rawDt 记账，不受 dt 钳制污染）；
   · 降档：连续 6 个窗口（≈3s）fps < 目标×75% → 降一档；
     升档：连续 12 个窗口（≈6s）fps > 目标×96.5% → 升一档（升档门槛比降档严得多，
           因为"偶尔一帧快"不代表稳定，宁可慢一点升）；
   · 每次变档后冷却 10 个窗口（≈5s）只采样不动作 —— 否则会在阈值附近来回抖；
   · **降档后的回落路径（2026-12-10）**：已不在 L0 时，fps 连续 24 窗口（≈12s）严格高于
     down+5（60Hz 下 = 50，即 ≥51）也回升一档。原实现只有 ">58" 一条升档路，真机上稳定在
     45~55 的机器（软渲染/老显卡）降完就永远回不去 —— 实测 L4、fps 52 仍不升。
     降档判据一位不放松；回升是弱证据，所以窗口翻倍，且"升上去一分钟内又被打回"的档位
     记 5 分钟冷却，防止来回闪。`?qosrecover=0` 关回旧行为。详见 00a-quality.qosTick。
   · 4 档：L0 初始 / L1 关 AO / L2 分辨率 ×0.85 + 阴影 2048 / L3 分辨率 ×0.72 + 阴影 1024；
   · **软渲染（SwiftShader / llvmpipe）不参与自适应**：那不是真实设备，帧率不反映能力，
     而且无头探针全跑在它上面 —— 若让它自适应，回归断言（draw calls / 三角形 /
     后处理开关）就会随宿主机器负载漂移。这既是工程判断，也是测试稳定性要求。
   · 页签隐藏即停渲染（见 animate 顶部）：移动端长时间挂后台是发热与掉电主因。 */
/* AA 的反向句柄：QOS 需要在改档时让 AA 归零，而 AA 定义在 QOS 之后。
   用可空变量而不是直接引用后面的 const（会撞 TDZ），也不靠 typeof（对 TDZ 无效）。 */
/* 显示器刷新率（2026-10-31 · B3：QOS 阈值改相对值）。
   加载页阶段（主循环未起）收 rAF 间隔：那时帧间隔就是屏幕/浏览器给的节拍 ——
   30Hz 屏、低电量限帧在这里就是 30，后面不会被当成"GPU 吃力"。
   主循环首帧（startAfterWarm）收口：估计交给 00a-quality.estimateRefreshHz（第 10 百分位，
   暖机长帧不污染）；样本不足按 60。目标帧率 = min(刷新率, 60)，60Hz 下阈值恰为旧的 45/58。 */
const REFRESH = { samples: [], last: 0, sampling: true, hz: 60, measured: false };
/* 降档后的回落路径开关（2026-12-10）：默认开；`?qosrecover=0` 回到只认 fps > up 的旧行为。
   取值点在这里（与 REFRESH 同层），QOS 的 sample() 每个采样窗口读它。 */
const QOS_RECOVER_ON = qosRecoverEnabled((() => { try { return location.search; } catch { return ''; } })());
function refreshSampler(ts){
  if (!REFRESH.sampling) return;
  if (REFRESH.last) REFRESH.samples.push((ts - REFRESH.last) / 1000);
  REFRESH.last = ts;
  if (REFRESH.samples.length < 240) requestAnimationFrame(refreshSampler);
  else finishRefreshProbe();
}
requestAnimationFrame(refreshSampler);
function finishRefreshProbe(){
  if (!REFRESH.sampling) return REFRESH.hz;
  REFRESH.sampling = false;
  const hz = estimateRefreshHz(REFRESH.samples);
  if (hz > 0){ REFRESH.hz = hz; REFRESH.measured = true; }
  return REFRESH.hz;
}
let AA_HOOK = null;
/* 2026-11-02：拖动看园子的过程中不切 QOS 档。
   切档要重建画布与全部 RenderTarget，正按着鼠标时换分辨率，观感就是"顿一下 + 闪一下"，
   而用户此刻盯着看的正是这块画面。等松开手再降档，代价只是拖动期间多跑几帧。
   ⚠️ 光靠这一条不够：真正消掉黑框的是 QOS.flush()（把重建挪到帧首），这条只是少制造打断。 */
const _pointerIds = new Set();
let _pointerDown = false;
const _syncPointerLock = () => { _pointerDown = _pointerIds.size > 0; };
const _releasePointerLock = () => { _pointerIds.clear(); _pointerDown = false; };
renderer.domElement.addEventListener('pointerdown', e=>{ _pointerIds.add(e.pointerId); _syncPointerLock(); });
addEventListener('pointerup', e=>{ _pointerIds.delete(e.pointerId); _syncPointerLock(); });
addEventListener('pointercancel', e=>{ _pointerIds.delete(e.pointerId); _syncPointerLock(); });
addEventListener('blur', _releasePointerLock);   // 拖到一半切走窗口：别把 QOS 永久冻住
/* 2026-11-29（polish4）：pagehide 同口径释放（iOS 前进后退缓存偶有不发 blur）；?lifecycle=0 不挂 */
if (LIFECYCLE.on) addEventListener('pagehide', _releasePointerLock);
const QOS = (()=>{
  const P = ACTIVE_QUALITY;
  /* 平滑退化：先轻降倍率，再逐步关 AO / 降阴影。避免旧 L1→L2 一步同时砍掉
     分辨率与阴影导致“突然丑很多”。high 的 4K 预算只在 L0 全开，之后按帧率逐级回收。 */
  const shadowFor = n => [P.shadow, P.shadow, Math.min(P.shadow, 4096), 2048, 1024][n];
  const LEVELS = [1.00, 0.94, 0.86, 0.78, 0.72].map((scale, i) => ({
    scale, ao: P.ao && i < 2, shadow: shadowFor(i),
  }));
  const st = { level:0, active:!QOS_IMMUNE, low:0, high:0, cool:0, changes:0, fps:0,
               mode:'auto', locked:false,
               /* 回落路径（2026-12-10）的记账：maxLevel 供 qosTick 判是否已到谷底；
                  tick 是"已评估的采样窗口数"（≈0.5s/格）；recover 是连续处于回落带的窗口数；
                  boost 记录"最近一次升档到了哪一档、第几 tick"（用于失败记忆）；
                  failAt 是 {档位: 失败 tick}，5 分钟内不再对那一档做回落重试。 */
               maxLevel:LEVELS.length - 1, tick:0, recover:0, boost:null, failAt:{} };
  /* 自动降档只提示一次（polish11 · T3.5）。升档不提示 —— 那是恢复，不必打扰。 */
  let _qosTold = false;
  function syncQualityButtons(){
    document.querySelectorAll('[data-quality]').forEach(b=>{
      const on = b.dataset.quality === st.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyShadow(size){
    size = Math.min(size, SHADOW_CAP);   // 2026-10-30：与 09-lights 初始化同一条封顶（声明值=真实值）
    if (sun.shadow.mapSize.width === size) return;
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.shadowMap.needsUpdate = true;
  }
  function apply(level){
    const i = Math.max(0, Math.min(LEVELS.length - 1, level));
    const L = LEVELS[i];
    st.level = i;
    const s = pixelRatioForTier(GPU_TIER) * L.scale;
    renderer.setPixelRatio(s); renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(s); composer.setSize(innerWidth, innerHeight);
    if (gtaoPass) gtaoPass.enabled = L.ao;
    applyShadow(L.shadow);
    syncQualityButtons();
  }
  /* 2026-11-02 老黄报障：左键拖动视角出现黑框 / 黑屏闪烁，位置和大小无规律。
     真因：自适应降档走的是 sample() → apply() → renderer.setSize()/composer.setSize()，
     而 sample() 在 animate() 里**排在 composer.render() 之后**（stats 那一段）。
     画布 alpha 恒为 true（three r184 硬写），setSize 会把绘图缓冲换成一张空白的：
     这一帧已经画好的内容随之作废，浏览器合成出来的就是一块纯色 —— 也就是用户看到的黑框
     （#app canvas 的 CSS 底色 #0B0E12 正好把它染成黑色）。位置/大小无规律，是因为
     Chrome 按脏矩形分块重绘，只为其中一部分补了内容。
     修法：sample() 只记账（queue），真正的重建挪到**下一帧渲染之前**的 flush()，
     这样"换缓冲"和"画这一帧"发生在同一个 rAF 里，浏览器不可能合到半张空画布。
     用户手动切画质仍走 apply()（同步）—— 那是一次性动作，门禁也是在同步读状态。 */
  let pending = -1;
  /* polish20（2026-12-13）：探针语义下 QOS_IMMUNE 恒真 ⇒ sample() 第一行就 return，
     desktop-quality-guard 的「锁档后喂低 fps 不变档」断言因此**恒真**（锁不锁都不变）。
     给门禁一个**仅限调试面**的临时解除：只改 st.active 的推导，不碰 QOS_IMMUNE 本身，
     其余所有读 QOS_IMMUNE 的地方（换档软化、AA）不受影响。产品路径永远是 false。 */
  let _immuneLift = false;
  function liftImmune(v){
    _immuneLift = !!v;
    st.active = !(QOS_IMMUNE && !_immuneLift) && st.mode === 'auto';
    return st.active;
  }
  function queue(level){ pending = level; }
  function flush(){
    if (pending < 0) return;
    const i = pending; pending = -1;
    if (i !== st.level) apply(i);
  }
  function state(){
    const L = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, st.level))];
    return { ...st, tier:GPU_TIER, tierLabel:QUALITY_PRESETS[GPU_TIER].label,
             maxLevel:LEVELS.length - 1, baseScale:pixelRatioForTier(GPU_TIER),
             pixelRatioScale:L.scale,          // 当前 QOS 档的倍率（AA 需要叠加在它之上）
             pixelRatio:renderer.getPixelRatio(), pixelBudget:P.pixelBudget,
             presetShadow:P.shadow, presetAO:P.ao, shadow:sun.shadow.mapSize.width,
             ao:!!(gtaoPass && gtaoPass.enabled), software:SOFTWARE_GL,
             probeDriven:PROBE_DRIVEN, immune:QOS_IMMUNE };
  }
  /* QOS 改档后通知 AA 归零：否则 AA 停在高档而 QOS 刚降档，两者叠加会直接卡死。 */
  /* opts.persist（第 4 批）：默认 true = 旧行为（用户点画质按钮要记住）；省电降档传 false ——
     低电量是一时的，不能把"省电"落盘让下次开园也卡在低档。档位表一个没加，复用的就是这个入口。 */
  function setMode(mode, opts = {}){
    const m = ['auto','high','balanced','performance'].includes(mode) ? mode : 'auto';
    st.mode = m;
    st.locked = m !== 'auto';
    st.active = !(QOS_IMMUNE && !_immuneLift) && m === 'auto';
    st.low = st.high = st.cool = 0;
    /* 回落路径的计数属于"自动模式下的当前序列"：用户手动切档就清零。
       但 failAt（某档在这台机器上撑不住的记忆）**不清** —— 那是设备能力，不是本次会话的选择，
       清了等于让"手动切一下"成为绕过失败记忆的后门。 */
    st.recover = 0; st.boost = null;
    if (m === 'high') apply(0);
    else if (m === 'balanced') apply(Math.min(1, LEVELS.length - 1));
    else if (m === 'performance') apply(LEVELS.length - 1);
    else apply(st.level);
    if (!GPU_TIER_FORCED && opts.persist !== false){
      try { localStorage.setItem('garden.quality.v1', m); } catch {}
    }
    syncQualityButtons();
    /* 用户手动切档的回执（polish11 · T3.4）。只认 via:'ui'：省电降档（persist:false）与
       门禁的 setQualityMode 都不该报"画质"，那是别的台词 / 会污染读数。中文名与 #stats 同一套。 */
    if (opts.via === 'ui') HOOKS.feedback?.('画质：' + ({ auto:'自动', high:'高', balanced:'均衡', performance:'性能' }[m]));
    /* QOS 改档后通知 AA 归零：否则 AA 停在高档而 QOS 刚降档，两者叠加会直接卡死。
       ⚠️ 句柄必须在 QOS **之前**声明：AA 是后面才定义的 const，直接引用会撞 TDZ，
       而 `typeof AA` 对 TDZ 里的 const 同样抛 ReferenceError（防不住）。 */
    if (AA_HOOK) AA_HOOK.setStep(0);
    return state();
  }
  function sample(fps){
    if (!st.active) return;
    /* 手正按在画布上拖动时不切档（见上方 _pointerDown 处说明）。 */
    if (_pointerDown) return;
    st.fps = fps;
    /* 决策挪进纯函数 qosTick（00a-quality，可单测）。原实现在这里内联，
       "降完档永远升不回去"这类死区只能在真机上撞见 —— 抽出来后用假 fps 序列就能锁住。
       ?qosrecover=0 回旧行为：只认 fps > up 升档（qosTick 的 recover 参数为假）。 */
    const act = qosTick(st, fps, qosThresholds(REFRESH.hz), { recover:QOS_RECOVER_ON });
    if (act === 'down'){
      queue(st.level + 1); st.changes++;
      console.log('[QOS] 降档 → L' + (st.level + 1) + '（fps ' + fps + '）');
      if (!_qosTold){ _qosTold = true; HOOKS.feedback?.(VIEWER_OFF ? '帧率不足，已自动降到较低画质' : '画面有点卡，已调成更流畅的画质'); }   // V6：白话化；"画质"二字被 feedback-guard ③⑧ 断言，必须保留
    } else if (act === 'up' || act === 'recover'){
      queue(st.level - 1); st.changes++;
      console.log('[QOS] ' + (act === 'recover' ? '回落升档' : '升档') + ' → L' + (st.level - 1) + '（fps ' + fps + '）');
    }
  }
  function state(){
    const L = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, st.level))];
    return { ...st, tier:GPU_TIER, tierLabel:QUALITY_PRESETS[GPU_TIER].label,
             maxLevel:LEVELS.length - 1, baseScale:pixelRatioForTier(GPU_TIER),
             pixelRatioScale:L.scale,          // 当前 QOS 档的倍率（AA 需要叠加在它之上）
             pixelRatio:renderer.getPixelRatio(), pixelBudget:P.pixelBudget,
             presetShadow:P.shadow, presetAO:P.ao, shadow:sun.shadow.mapSize.width,
             ao:!!(gtaoPass && gtaoPass.enabled), software:SOFTWARE_GL,
             probeDriven:PROBE_DRIVEN, immune:QOS_IMMUNE,
             refreshHz:REFRESH.hz, refreshMeasured:REFRESH.measured,
             downFps:qosThresholds(REFRESH.hz).down, upFps:qosThresholds(REFRESH.hz).up,
             /* 回落路径的读数（2026-12-10）：门禁/控制台要能断言"降档后 fps 52 会回升"、
                "?qosrecover=0 时不会"。recoverFps = down+margin（60Hz 下 = 50）。 */
             recoverOn:QOS_RECOVER_ON, recoverFps:qosThresholds(REFRESH.hz).down + QOS_RECOVER.margin,
             recoverStreak:st.recover || 0, failAt:{ ...(st.failAt || {}) },
             pendingLevel:pending, immuneLifted:_immuneLift };
  }
  const saved = (()=>{ if (GPU_TIER_FORCED) return 'auto'; try { return localStorage.getItem('garden.quality.v1') || 'auto'; } catch { return 'auto'; } })();
  setMode(saved);
  function desiredAO(){ return LEVELS[st.level].ao; }
  /* polish12 · B3 / HOT-10（2026-12-08）：AA.tick 每帧要读 mode/level/倍率。如果调用 state()，
     每帧都会展开 st 并拼出一个新的大对象，产生垃圾回收压力。peek() 每次复用同一个对象，零分配；
     调用方只能当场读取，不许保存它的引用。公开的 state() 保持不变（门禁和 __garden 都在读它）。 */
  const _peek = { mode:'auto', level:0, pixelRatioScale:1 };
  function peek(){
    _peek.mode = st.mode; _peek.level = st.level;
    _peek.pixelRatioScale = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, st.level))].scale;
    return _peek;
  }
  return { sample, apply, flush, setMode, state, peek, desiredAO, liftImmune };
})();
HOOKS.setQuality = QOS.setMode;
HOOKS.qualityState = QOS.state;
/* 第 4 批交互体验接线（11c-ux）：音景偏好 / 省电降档 / 首访小红点 / 分享链接。放在 QOS 之后 ——
   省电降档要调 QOS.setMode。Snd 在更前面（音景段）已建好。 */
const UX = initUx({ Snd, QOS });
/* 园签（polish22）：一级面板，挂在 initUx 之后（佳境速览条要先在，园签开时用 CSS 把它收掉）。?panel=classic 不挂。 */
try { initYuanqian({ toggleShortcuts: UX && UX.toggleShortcuts }); } catch (e) { console.warn('[园签] 初始化失败，退回经典面板：', e); }
HOOKS.shareLink = () => copyShareLink(!!WALK.state.active);
HOOKS.shareUrl = () => shareUrl(!!WALK.state.active);   // 门禁 / 控制台读：当前景色的分享链接
HOOKS.applySharedView = applySharedView;               // 门禁 / 控制台：按 hash 字符串恢复
/* 演示动线（2026-12-10 · `?demo=1`）：08d 不反向 import 12-env，所以由这里注入两个回调。
   · demoSetEnv：把整站环境（季节/时辰/天气）一次写进去并立刻落位 —— 演示不能等 2.8s 过渡，
     否则 6 秒的停留里有近一半是"正在变色"。
   · demoVisitPhase：第 4 站要等主客坐下喝茶，08d 自己不 import 16-actors（同一条纪律）。 */
/* polish21（2026-12-13 · 12-24 分享）：演示站可再带 doy（指定日子）/ festival（上元灯会）/ fireworks（烟花 + 立刻彩蛋齐射）。
   演示开的烟花记在 _demoFw：换到不放烟花的站、或手动停演示时还回"自动"（force=null，产品缺省）。 */
let _demoFw = false, _demoMeteor = false;
/* ── 「造园推演」分层点亮控制器（线框骨架 → 素模白坯 → 赋彩生植 → 活水生风）── */
let _revealStage = 0, _revealSnap = null, _revealWaterVis = true, _revealFarObj = null, _revealFarVis = true;
let _revealSunShadow = true, _revealWireMat = null, _revealClayMat = null;
const _revealAuto = { on: false, t: 0, dur: 12, lastBeat: 0 };
const _REVEAL_STANDALONE_CAP = [
  ['一 · 几何骨架', '无现成场景贴图，建筑屋脊、斗拱、曲桥与太湖石全由代码算出的三维网格构成。'],
  ['二 · 素模白坯', '注入空间体块、日光阴影与环境光遮蔽，呈现建筑沙盘级比例与层次。'],
  ['三 · 赋彩生植', '粉墙黛瓦、书法匾联与竹柳荷花按程序化材质逐层着色铺开。'],
  ['四 · 活水生风', '实时池水倒影、顶点风场与游鱼飞鸟同时苏醒，静画化作活园。'],
];
function _isAlphaMat(mat){
  if (!mat) return false;
  if (Array.isArray(mat)) return mat.some(_isAlphaMat);
  return !!(mat.transparent || mat.alphaTest > 0);
}
function _isDescendantOf(obj, ancestor){
  for (let p = obj; p; p = p.parent) if (p === ancestor) return true;
  return false;
}
function _enforceRevealVisibility(){
  if (_revealStage < 1 || _revealStage > 3 || !_revealSnap) return;
  if (waterSurface) waterSurface.visible = false;
  if (_revealFarObj) _revealFarObj.visible = _revealStage === 3 ? _revealFarVis : false;
  if (_revealStage <= 2){
    for (const rec of _revealSnap){
      if (rec.alpha) rec.obj.visible = false;
    }
  }
}
function setRevealStage(stage){
  const next = (stage >= 1 && stage <= 3) ? stage : 0;
  if (next === _revealStage && (next === 0 || _revealSnap)) return _revealStage;
  if (next >= 1 && !_revealSnap){
    _revealFarObj = null;
    world.traverse(o => { if (o.name === 'farWater') _revealFarObj = o; });
    _revealFarVis = _revealFarObj ? _revealFarObj.visible : true;
    _revealWaterVis = waterSurface ? waterSurface.visible : true;
    _revealSunShadow = sun.castShadow;
    _revealSnap = [];
    world.traverse(o => {
      if (!o.isMesh || o === waterSurface || o === rippleInst) return;
      if (o.name === 'mistField' || o.name === 'censerSmoke') return;
      if (_revealFarObj && _isDescendantOf(o, _revealFarObj)) return;
      _revealSnap.push({ obj: o, mat: o.material, vis: o.visible, alpha: _isAlphaMat(o.material) });
    });
    if (!_revealWireMat) _revealWireMat = new THREE.MeshBasicMaterial({ color: 0x20424c, wireframe: true });
    if (!_revealClayMat) _revealClayMat = new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.86, metalness: 0.02 });
  }
  _revealStage = next;
  if (next === 0){
    if (_revealSnap){
      for (const rec of _revealSnap){
        rec.obj.material = rec.mat;
        rec.obj.visible = rec.vis;
      }
      _revealSnap = null;
    }
    if (waterSurface) waterSurface.visible = _revealWaterVis;
    if (_revealFarObj) _revealFarObj.visible = _revealFarVis;
    sun.castShadow = _revealSunShadow;
    applyPresence(ENV.cur);
    renderer.shadowMap.needsUpdate = true;
    return 0;
  }
  if (next === 1 || next === 2){
    const mat = next === 1 ? _revealWireMat : _revealClayMat;
    for (const rec of _revealSnap){
      if (rec.alpha){
        rec.obj.visible = false;
      } else {
        rec.obj.visible = rec.vis;
        rec.obj.material = mat;
      }
    }
    if (waterSurface) waterSurface.visible = false;
    if (_revealFarObj) _revealFarObj.visible = false;
    sun.castShadow = next === 2 ? _revealSunShadow : false;
    renderer.shadowMap.needsUpdate = true;
    return next;
  }
  /* next === 3：赋彩生植（暂隐水面，待第 4 拍活水落成） */
  for (const rec of _revealSnap){
    rec.obj.material = rec.mat;
    rec.obj.visible = rec.vis;
  }
  if (waterSurface) waterSurface.visible = false;
  if (_revealFarObj) _revealFarObj.visible = _revealFarVis;
  sun.castShadow = _revealSunShadow;
  applyPresence(ENV.cur);
  if (waterSurface) waterSurface.visible = false;
  renderer.shadowMap.needsUpdate = true;
  return 3;
}
function stopStandaloneReveal(){
  if (!_revealAuto.on) return;
  _revealAuto.on = false; _revealAuto.t = 0; _revealAuto.lastBeat = 0;
  setRevealStage(0);
  const el = captionEl();
  if (el && el.dataset.owner === 'reveal'){ el.classList.remove('show'); delete el.dataset.owner; }
}
function startStandaloneReveal(){
  if (_revealAuto.on){ stopStandaloneReveal(); return; }
  _revealAuto.on = true; _revealAuto.t = 0; _revealAuto.lastBeat = 1;
  setRevealStage(1);
  const el = captionEl();
  if (el){
    el.querySelector('b').textContent = _REVEAL_STANDALONE_CAP[0][0];
    el.querySelector('span').textContent = _REVEAL_STANDALONE_CAP[0][1];
    el.dataset.owner = 'reveal';
    el.classList.add('show');
  }
}
function tickStandaloneReveal(dt){
  if (!_revealAuto.on) return;
  _revealAuto.t += dt;
  const beat = Math.min(4, Math.floor((_revealAuto.t / _revealAuto.dur) * 4) + 1);
  if (beat !== _revealAuto.lastBeat){
    _revealAuto.lastBeat = beat;
    setRevealStage(beat === 4 ? 0 : beat);
    const el = captionEl();
    if (el){
      el.querySelector('b').textContent = _REVEAL_STANDALONE_CAP[beat - 1][0];
      el.querySelector('span').textContent = _REVEAL_STANDALONE_CAP[beat - 1][1];
      el.dataset.owner = 'reveal';
      el.classList.add('show');
    }
  }
  if (_revealAuto.t >= _revealAuto.dur + 2.2) stopStandaloneReveal();
}
HOOKS.demoRevealSet = setRevealStage;
/* 推演预热（2026-12-16 复核）：线框材质第一次画某份几何时，three 要现建它的边索引（全园数百万三角 ⇒ CPU 一次性尖峰），
   素模的 MeshStandard 变体（实例化 / 蒙皮 / 阴影）也要现编译。原来第一次发生在第 2 站起飞那一帧。
   这里借 overrideMaterial 往 4×4 离屏目标各画一遍（视锥外的几何留到真用时再建），开场站停稳后调用一次。?revealwarm=0 关。 */
let _revealWarm = false;
const REVEAL_WARM = (() => { try { return !/[?&]revealwarm=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
HOOKS.demoRevealPrewarm = () => {
  if (_revealWarm || PROBE_DRIVEN || !REVEAL_WARM) return;
  _revealWarm = true;
  if (!_revealWireMat) _revealWireMat = new THREE.MeshBasicMaterial({ color: 0x20424c, wireframe: true });
  if (!_revealClayMat) _revealClayMat = new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.86, metalness: 0.02 });
  const rt = new THREE.WebGLRenderTarget(4, 4);
  const prevRT = renderer.getRenderTarget(), prevOv = scene.overrideMaterial, prevAuto = renderer.shadowMap.autoUpdate;
  try {
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    scene.overrideMaterial = _revealWireMat; renderer.render(scene, camera);
    scene.overrideMaterial = _revealClayMat; renderer.render(scene, camera);
  } catch (e) { console.warn('[推演预热] 跳过：', e); }
  finally {
    scene.overrideMaterial = prevOv; renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = prevAuto; rt.dispose();
  }
};
/* 现场「观众出字」（F 键，2026-12-16 复核 · WOW）：请观众说一个词（1~4 字），讲者敲进去回车，下一发烟花就写它。
   中下 AI 认知的观众最大的疑问是"这是不是提前录好的视频"——当场出题、当场写在天上，是最直接的反证。 */
let _fwAskEl = null;
function fwAskClose(){ if (_fwAskEl){ _fwAskEl.classList.remove('show'); _fwAskEl.querySelector('input').blur(); } }
/* 先清洗并确认目标粒子可写，再切幕/开烟花；空值不应触发舞台副作用。 */
function fwAskSubmit(raw){
  if (fwWordCount(raw) > 4) return null;            // 超长不静默截断（输入框会提示当前字数）
  const w = fwWordSanitize(raw);
  if (!w) return null;
  const accepted = setFireworksWord(w);
  if (!accepted) return null;
  HOOKS.demoJumpFinale?.();
  /* 演示外（2026-12-17 复核）：原来直接 setFireworksForce(true)，白天/雨天会被 _fwOn 否决 —— 提示"下一发烟花"却什么都不放，
     force 还一直挂着，到夜里突然开放（假成功）。改为复用面板「烟花」一键开：缺夜补夜、雨雪补晴、飞看烟花机位。
     已经在放就不再切（toggle 在开着时会关掉）。 */
  if (!DEMO.on && !(fireworksState && fireworksState().on)) toggleFireworksScene();
  HOOKS.feedback?.('下一发烟花：' + accepted, 'done');
  return accepted;
}
function fwAskOpen(){
  if (PROBE_DRIVEN) return;
  try {
    if (!_fwAskEl){
      _fwAskEl = document.createElement('div'); _fwAskEl.id = 'fwAsk';
      _fwAskEl.setAttribute('role', 'dialog'); _fwAskEl.setAttribute('aria-label', '观众出字');
      _fwAskEl.innerHTML = '<b>请现场观众出一个词</b><input maxlength="8" autocomplete="off" spellcheck="false" aria-label="烟花写的字（1~4 字）"><small>1~4 个字 · 回车放烟花 · Esc 取消</small>';
      const inp = _fwAskEl.querySelector('input');
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();                       // 打字时别触发园子的快捷键（t/y/m/方向键…）
        if (e.isComposing || e.keyCode === 229) return;   // 中文输入法候选中的回车不算
        if (e.key === 'Escape'){ e.preventDefault(); fwAskClose(); }
        else if (e.key === 'Enter'){
          e.preventDefault();
          const w = fwAskSubmit(inp.value);
          if (w) fwAskClose();
          else {
            const n = fwWordCount(inp.value);
            const msg = n > 4 ? `至多 4 个字（现在 ${n} 个）` : '请输入 1~4 个字';
            inp.setCustomValidity(msg); HOOKS.feedback?.(msg, 'info');
          }
        }
      });
      const tip = _fwAskEl.querySelector('small');
      inp.addEventListener('input', () => {
        inp.setCustomValidity('');
        const n = fwWordCount(inp.value);
        tip.textContent = `${n}/4 字` + (n > 4 ? ' · 多了' : '') + ' · 回车放烟花 · Esc 取消';
      });
      inp.addEventListener('keyup', (e) => e.stopPropagation());
      document.body.appendChild(_fwAskEl);
    }
    const inp = _fwAskEl.querySelector('input');
    inp.value = '';
    _fwAskEl.querySelector('small').textContent = '1~4 个字 · 回车放烟花 · Esc 取消';
    _fwAskEl.classList.add('show');
    setTimeout(() => inp.focus(), 0);
  } catch { /* 无 DOM */ }
}
HOOKS.fwAsk = fwAskOpen;
HOOKS.demoShowFrame = (kind) => {
  if (PROBE_DRIVEN) return;
  const url = kind === 'long' ? longExposureData() : seasonsPostcardData();
  showFramePreview(url,
    kind === 'long' ? '长曝光 · 光阴留影' : '远香堂 · 四季四联',
    kind === 'long' ? '28 帧实时加性曝光 — 星轨、流萤与水纹凝于一纸' : '同一机位实时连拍 — 春夏秋冬并置一纸');
};
HOOKS.demoHideFrame = hideFramePreview;
HOOKS.demoBait = (x = 0, z = 3.0) => {
  try { spawnRipple(x, z, frameT, 5, 1.6); dropBait(x, z, frameT); } catch { /* */ }
};
HOOKS.demoSwingKick = () => { try { actorSwingKick(); } catch { /* */ } };
HOOKS.demoToggleWalk = () => {
  if (WALK.state.active) WALK.end();
  else { if (DEMO.on) demoStop(); VISTA.reset(); WALK.start(); }
};
let _soundArmDemo = false;
HOOKS.demoEnsureSound = () => {
  if (PROBE_DRIVEN) return;
  try { if (/[?&]sound=0(?:&|#|$)/.test(location.search)) return; } catch { /* */ }
  if (Snd.on && Snd.ctxState() === 'running') return;
  try {
    if (navigator.userActivation && navigator.userActivation.hasBeenActive){
      if (!Snd.on) HOOKS.sound?.();
      else if (Snd.ctxState() !== 'running'){ HOOKS.sound?.(); HOOKS.sound?.(); }
      if (Snd.on && Snd.ctxState() === 'running') return;
    }
  } catch { /* */ }
  if (_soundArmDemo) return;
  _soundArmDemo = true;
  const arm = (e) => {
    const onBtn = e.target && e.target.closest && e.target.closest('[data-act="sound"]');
    const isM = e.type === 'keydown' && (e.key === 'm' || e.key === 'M');
    removeEventListener('pointerup', arm, true);
    removeEventListener('keydown', arm, true);
    _soundArmDemo = false;
    if (onBtn || isM) return;
    if (!Snd.on) HOOKS.sound?.();
    else if (Snd.ctxState() !== 'running'){ HOOKS.sound?.(); HOOKS.sound?.(); }
    const b = document.querySelector('#env button[data-act="sound"]');
    if (b){ b.classList.toggle('on', !!Snd.on); b.setAttribute('aria-pressed', Snd.on ? 'true' : 'false'); }
  };
  addEventListener('pointerup', arm, true);
  addEventListener('keydown', arm, true);
};

HOOKS.demoSetEnv = (s) => {
  try {
    if (_demoFw && !s.fireworks){ setFireworksForce(null); _demoFw = false; }
    if (_demoMeteor && !s.meteor){ setMeteorsForce(null); _demoMeteor = false; }
    /* 一次 applyState（via 'demo'）：季节回执不弹（演示里一闪而过的"冬：暴雨不可用"是噪声），收灯会的策略同 api。
       顺序语义同旧的三次 setEnv：season → doy（给了 doy 以 doy 为准）→ time/hour → weather。 */
    const want = {};
    if (s.season) want.season = s.season;
    if (Number.isFinite(s.doy)) want.doy = s.doy;
    if (s.time) want.time = s.time;
    if (Number.isFinite(s.hour)) want.hour = s.hour;
    if (s.weather) want.weather = s.weather;
    if (Object.keys(want).length) applyState(want, { via: 'demo' });
    if (s.festival) toggleFestival(true);         // 灯会自己切夜、冬天拨到上元（2/20 望月）
    settleEnv();                                  // 立刻落位，不等插值
    if (s.fireworks){ setFireworksForce(true); fireworksFinaleNow(); _demoFw = true; }
    if (s.meteor){ setMeteorsForce(true); _demoMeteor = true; }
    /* 回读校验（2026-12-10）：天气/季节有互斥规则（见 12a 的 WEATHER_RULES）与非法值兜底
       （applyState 里 weatherAllowed 不合法 ⇒ 静默回 clear）。演示站配错时会**安静地**少一个效果，
       所以这里回读一次：对不上就在控制台喊一声，别让讲的人到现场才发现"雨没下"。
       （实测踩过：`weather:'rain'` 不是合法值 —— 表里叫 drizzle / storm，于是整站是晴的。） */
    if (s.weather && ENV.weather !== s.weather){
      console.warn('[demo] 天气没落地：要 ' + s.weather + '，实际 ' + ENV.weather +
                   '（互斥规则或非法值，见 12a-presets WEATHER_RULES）');
    }
  } catch (e) { console.warn('[demo] 环境切换失败：', e); }
};
/* 光阴流转（polish21）：演示站里按帧推进日子，短过渡（dur）让花木连续地长，不逐日跳。 */
HOOKS.demoSetDoy = (doy, dur = 0.25) => {
  try { setShadowLapse(true); applyState({ doy }, { via: 'demo', dur }); } catch { /* 拨不动不拦演示 */ }
};
HOOKS.demoSetHour = (hour, dur = 0.16) => {
  try { setShadowLapse(true); applyState({ hour }, { via: 'demo', dur }); } catch { /* */ }
};
/* 光阴流转一站走完 / 演示停下：关节流并补一张当前日子的阴影（polish22）。 */
HOOKS.demoLapseEnd = () => { try { setShadowLapse(false); } catch { /* 不拦 */ } };
/* 手动停演示：演示开的烟花 / 灯会 / 流星 / 推演 / 画框收掉（演完自然结束时保留终章的烟花，让画面停在高潮上）。 */
HOOKS.demoCleanup = () => {
  try {
    setRevealStage(0);
    hideFramePreview();
    if (_demoFw){ setFireworksForce(null); _demoFw = false; }
    if (_demoMeteor){ setMeteorsForce(null); _demoMeteor = false; }
    if (ENV.festival) toggleFestival(false);
  } catch { /* 收不动不拦 */ }
};
HOOKS.demoVisitPhase = () => {
  try { return actorVisit().phase || ''; } catch { return ''; }
};

/* ── 静止帧渐进超采样（2026-09-26）────────────────────────────────────────
   目标：把"1.5× SSAA 的干净边缘"和"1.25× 的流畅度"两者兼得 ——
   **相机不动时逐级把渲染倍率抬上去，一动立刻回落**。
   为什么不做 TAA：TAA 靠历史帧抗锯齿，而本场景里**枝叶、灯笼、水面每帧都在动**，
   历史帧必然拖影（这是 TAA 在场景里的主要难点）；渐进超采样没有历史帧，
   天然零鬼影，代价只是"动起来时边缘略软"——而那时画面本身在运动，没人盯着边缘看。
   三条硬约束（都来自实测教训）：
   ① **只认主相机**：onBeforeRender/controls 每帧被调多次的现象在水体那边已踩过；
   ② **QOS 降档后必须停**：QOS 已经在为帧率让路，AA 再加负载会把"降档救不回来"；
   ③ **改倍率必须走 QOS 的 apply 路径**：否则又出现两套分辨率逻辑互相覆盖。 */
const AA = (()=>{
  /* 抬到几档：1.00 / 1.18 / 1.36 —— 顶档 1.36 而不是 1.75：
     1.75 的像素面积是 3.06 倍，4K 屏上必然拖垮帧率；1.36 只多 1.85 倍，
     边缘改善已非常明显（SSAA 收益在 1.3 之后急剧递减）。 */
  const STEPS = [1.00, 1.18, 1.36];
  const RISE_FRAMES = 45;          // 静止多少帧后升一档（约 0.75s，太快会"看着在抖"）
  const MOVE_POS = 0.02, MOVE_ROT = 0.004;
  const st = { step:0, hold:0, lastPr:-1, enabled:true };
  /* 相机快照：live 在 cameraStill() 里（polish11 · HOT-1 改成预分配 Float64Array）。 */
  /* 像素预算上限（复刻 02-scene 的 pixelRatioForTier 内部那个式子的**后半**）。
     为什么必须在这里再 clamp 一次：pixelRatioForTier 算出来的 base 本身已经把
     `min(…, max(1, sqrt(pixelBudget/(w*h))))` 里的预算封顶算进去了，但 base**只是起点**——
     再乘 STEPS[s]（顶档 1.36）就又越过去了。实测 4K 屏 high 档：base=1.0247，×1.36=1.3943，
     像素面积 1.94×预算（8.29M×1.945≈16.1M vs 预算 8.71M）—— AA 与像素预算这条护栏脱钩。
     写法取"先按预算算出上限，再对乘出来的值取 min"：AA 只能把倍率**抬到**预算，
     绝不能抬过预算；QOS 降档（pixelRatioScale<1）时这个 min 天然不生效，语义无副作用。
     ⚠️ 上限地板与 02-scene **必须一致**（2026-09-28 两处一起从 1 改成 0.5）。
        原来那个 1 的意思是"宁可越预算也不缩到亚像素"，但它在屏幕大于预算时让 pixelBudget
        这条护栏**完全失效**（low 档 4K 屏实测 3.64× 预算）—— 改成 0.5 走现代游戏的
        resolution scaling（降内部分辨率 + 上采样），略软但不卡。详见 02-scene 的注释。
        ⚠️ 两处若不一致：base 已被压到 <1，AA 若还认为上限是 1，就能乘 1.36 又越界。 */
  function budgetCap(width = innerWidth, height = innerHeight){
    return Math.max(0.5, Math.sqrt(ACTIVE_QUALITY.pixelBudget / Math.max(1, width * height)));
  }
  /* 环境免疫 —— 与 QOS **同一个判据**，不是新概念。
     02-scene.js 同时导出了 PROBE_DRIVEN 和 QOS_IMMUNE，但 QOS 自己用的判据是
     `QOS_IMMUNE`（st.active = !QOS_IMMUNE，L532 / setMode L573），所以这里也用它：
     QOS_IMMUNE = SOFTWARE_GL || PROBE_DRIVEN，只用 PROBE_DRIVEN 会漏掉软渲染那一半。
     为什么 AA 也归它管：QOS 与 AA 是**同一个像素预算上的两个调节器**。QOS 在 QOS_IMMUNE 下
     把自己钉在 L0（st.active=false，sample() 直接 return），而 AA 此前没有任何免疫判据，
     于是探针里出现"QOS 不动、AA 自由升到 1.36"的自相矛盾局面（提交 4b3ec48 引入）。
     叠加的恶果不只是"探针里不好看"：AA 抬倍率会改 renderer/composer 的 pixelRatio，
     正是回归断言最怕的"自己会动的量"，和 02-scene 注释里钉死 QOS 免疫的理由同一条。
     ⚠️ 判据拆成**两个合取项**（作者开关 st.enabled ∧ 环境免疫），不揉进一个变量：
        这样 setEnabled(true) 也**无法**绕过环境免疫（否则免疫就是被一个开关随时关掉的假免疫）。 */
  function adaptiveAllowed(){ return st.enabled && !QOS_IMMUNE; }
  /* polish11 · HOT-1（2026-12-08）：快照改成模块内预分配的 Float64Array。
     旧写法每次调用新建一个 7 元数组（运动中每帧一次 ⇒ 60 次/s 的分配），
     而这里只做"与上一帧比大小"，递增序号/环写都行。语义与旧版逐位一致。 */
  const prev = new Float64Array(7);
  let hasPrev = false;
  function cameraStill(){
    const p = camera.position, q = camera.quaternion;
    if (!hasPrev){ prev[0]=p.x; prev[1]=p.y; prev[2]=p.z; prev[3]=q.x; prev[4]=q.y; prev[5]=q.z; prev[6]=q.w; hasPrev = true; return false; }
    const still = Math.abs(p.x-prev[0])<MOVE_POS && Math.abs(p.y-prev[1])<MOVE_POS
               && Math.abs(p.z-prev[2])<MOVE_POS && Math.abs(q.x-prev[3])<MOVE_ROT
               && Math.abs(q.y-prev[4])<MOVE_ROT && Math.abs(q.z-prev[5])<MOVE_ROT
               && Math.abs(q.w-prev[6])<MOVE_ROT;
    prev[0]=p.x; prev[1]=p.y; prev[2]=p.z; prev[3]=q.x; prev[4]=q.y; prev[5]=q.z; prev[6]=q.w;
    return still;
  }
  function tick(){
    /* 环境免疫（QOS_IMMUNE）与作者开关 st.enabled 任一为假 ⇒ 视同停用：
       立即归零、hold 清零、**不采样相机**（连 cameraStill() 都不调，免得白花算力、
       更重要的是别让 prev 快照在停用期间老化，一恢复就误判成"刚动过"）。 */
    if (!adaptiveAllowed()){
      if (st.step !== 0) setStep(0);
      st.hold = 0;
      return;
    }
    /* 画质锁定在"性能"（最低档）时不参与：那里本就是为了帧率牺牲一切。 */
    const q = QOS.peek();   // B3：每帧路径用零分配读法（state() 每次都新建对象）
    if (q.mode === 'performance'){ if (st.step !== 0) setStep(0); st.hold = 0; return; }
    /* QOS 已降档：说明机器吃力，此时加 AA 等于雪上加霜 —— 立即回落并停手。 */
    if (q.level >= 2){ if (st.step !== 0) setStep(0); st.hold = 0; return; }
    if (!cameraStill()){ if (st.step !== 0) setStep(0); st.hold = 0; return; }
    if (st.step >= STEPS.length - 1) return;
    if (++st.hold >= RISE_FRAMES) setStep(st.step + 1);
  }
  function setStep(step){
    const s = Math.max(0, Math.min(STEPS.length - 1, step));
    st.step = s;
    st.hold = 0;
    const pr = Math.min(pixelRatioForTier(GPU_TIER) * QOS.peek().pixelRatioScale * STEPS[s], budgetCap());
    if (Math.abs(pr - st.lastPr) < 1e-4) return;
    st.lastPr = pr;
    renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
  }
  function state(){
    return { step:st.step, scale:STEPS[st.step], maxScale:STEPS[STEPS.length-1],
             baseScale:pixelRatioForTier(GPU_TIER), pixelRatio:renderer.getPixelRatio(),
             mode:QOS.state().mode, qosLevel:QOS.state().level,
             /* 判据自身也要可读：门禁得能断言"探针里 AA 停用是因为 QOS_IMMUNE，
                而不是因为作者把开关关了" —— 否则 enabled=false 这个假免疫测不出来。 */
             enabled:st.enabled, allowed:adaptiveAllowed(), immune:QOS_IMMUNE,
             probeDriven:PROBE_DRIVEN, software:SOFTWARE_GL,
             /* budgetCap + qosScale 一起给，门禁才能**自己**复原"应有倍率"并断言
                pixelRatio === min(baseScale*qosScale*scale, budgetCap)（升档不得突破预算），
                而不是像旧断言那样无条件写死 pr === baseScale*scale（4K 上那条已经不成立）。 */
             qosScale:QOS.state().pixelRatioScale,
             budgetCap:budgetCap(), pixelBudget:ACTIVE_QUALITY.pixelBudget };
  }
  /* 作者/门禁侧开关。⚠️ 语义必须诚实：setEnabled(true) 在 QOS_IMMUNE 环境里**不会**
     重新让 AA 升档（那是环境免疫，不是作者能买回的），返回值给出实际是否生效。
     门禁要用它测 AA 的**三条真机约束**（静止升档 / 一动回落 / 与 QOS 联动）时，
     只能在 PROBE_DRIVEN=false 的环境里调 —— 这就是 aa-progressive-guard 的处境（见交付）。 */
  function setEnabled(v){
    st.enabled = !!v;
    if (!adaptiveAllowed()){ if (st.step !== 0) setStep(0); st.hold = 0; }
    return state();
  }
  return { tick, setStep, setEnabled, state, STEPS };
})();
AA_HOOK = AA;

/* ══ 锦鲤跃水间隔（2026-09-26 · "鱼游出水面会泛起涟漪的频率太过频繁"）══
   旋钮是下面鱼段里的 `d.riseAt = t + …`，但它**必须可被门禁从产品侧改回旧值**
   做负例自检（铁律 3：探针不能自己重调产品函数 —— 每帧会用自己参数再调一次，冻不住）。
   所以间隔参数收在这里，由 `setKoiBreachConfig()` 改写；鱼段每帧读同一份，探针改它就等于改产品。

   ⚠️ **必须物理放在模块作用域**（不是鱼循环体内）：曾误放在循环里，
      而 `__garden` 的暴露块在循环外 —— 模块体求值时那些 `const/function` 还在
      块级作用域里，直接 ReferenceError ⇒ 整个场景起不来（且报错点离病因很远）。

   ⚠️ 只影响**跃水节奏**，不碰落圈判据，也不碰投喂 / 点击 / 雨滴 / 泳龟任何一条链。 */
/* 2026-09-28 用户拍板"涟漪压到每 2 秒一圈"：floor 9→14、spread 48→78（中位 53s
   ⇒ 11 条 ≈ 12.5 次跃水/分），与泳龟链（~17.5 次/分）合计 ≈ 30 次/分 ＝ 每 2.0s 一圈
   （此前 48 次/分 ＝ 每 1.25s 一圈）。koi-ripple-guard 的水位区间随本值同步
   （事件 8~18 / 落圈 16~36，短间隔占比门槛按 26/(floor+spread)≈15% 重估为 25%）。 */
/* 2026-12-02 用户再问"游动过程中泛起涟漪的频率是不是太高"：是。实测稳态锦鲤 12.5 次冒头/分 × 每次两组圈
   （出水一组、入水一组，每组 3 圈）= 25 组/分，加泳龟 17.5 组/分 ⇒ 池面平均 1.4 秒就起一组圈。
   真实庭园池里 11 条锦鲤偶尔上浮唼水，安静时十来秒才见一处水纹。
   改为：floor 40 + spread 160（同鱼间隔 40~200s、均值 120s ⇒ 11 条 ≈ 5.5 次/分，约 11 秒一处），
   且每次冒头**只在背鳍破水那一刻起一组 2 圈**（下沉是缓缓没入，不再"砸"出第二组）。
   koi-ripple-guard 的水位区间随本值同步（事件 / 落圈 3~8 次/分，1:1）。 */
const KOI_BREACH = { floor: 40, spread: 160, on: true };
/** 产品侧权威开关：{floor, spread, on}。on=false ⇒ 锦鲤完全不再跃水（因而不落圈）。 */
function setKoiBreachConfig(v){
  if (v && typeof v === 'object'){
    if (Number.isFinite(v.floor))  KOI_BREACH.floor  = v.floor;
    if (Number.isFinite(v.spread)) KOI_BREACH.spread = v.spread;
    if (typeof v.on === 'boolean') KOI_BREACH.on = v.on;
  }
  return { ...KOI_BREACH };
}
const koiBreachConfig = () => ({ ...KOI_BREACH });

/* ══ 巡游速度整体系数（2026-09-28 用户拍板"放慢两成"）══════════════════════
   只作用于平时的轨道推进（乘在 d.speed 上）；不碰惊鱼加成（koiE 项仍在其上）、
   跃水节奏（riseAt 走仿真时钟，与巡游速度无关）与投喂吸引（按位置插值）。
   修好"互相躲每帧猛推"（见下面鱼段"两遍走"注释）之后，鱼群表观速度本来就
   回归巡游本身，再放慢两成 ⇒ 悠闲感。 */
const KOI_CRUISE_MUL = 0.8;
/* 摆尾支点：holder 局部 +x（鱼头方向）0.18m ⇒ 头部几乎不动、尾部摆幅最大（鱼体长 0.72m）。 */
const KOI_BODY_PIVOT = 0.18;

/* ══ 泳龟尾迹间隔（2026-09-27 · D2，与 KOI_BREACH 同套路）══════════════════════
   上一笔把锦鲤跃水节流（546344c）之后实测：**锦鲤链已降到 36 次/分，但龟链仍是 57.5 次/分**
   —— 龟只有 2 只，却贡献了水面 62% 的涟漪，合计 92.5 次/分（≈每 0.65s 一圈），
   仍是"持续不断"而不是"偶发"。用户选定 A：把龟拉回合理水位。
   原式 `t + 1.5 + rnd*1.2`（中位 2.1s × 2 只 = 57 次/分）⇒ 改 **floor 3 + spread 2.4**
   （中位 4.2s × 2 只 ≈ 29 次/分），水面合计 92.5 → **约 64**，与锦鲤链（36）同量级。
   ⚠️ 下界 3s 不能更短：龟是"贴着水面慢慢游"的活物，尾迹应当是**缓缓拖出**的，
      太密反而像机关水车；上界 5.4s 也不该更长，否则龟几乎不拖尾迹、又退回"滑行"。
   ⚠️ 只改**间隔**，不动尾迹的形态（仍是 spawnRipple(..., 2) 两圈）—— 这条链的"活物感"
      靠的是尾迹拖在龟身后，不是靠频率。 */
/* 2026-09-28 同上批（水面合计 ≈ 30 次/分）：floor 3→4.8、spread 2.4→4.1
   （中位 6.85s × 2 只 ≈ 17.5 次/分）。turtle-wake-guard 水位区间同步为 12~24 次/分。 */
const TURTLE_WAKE = { floor: 4.8, spread: 4.1, on: true };
/* 调度统计（2026-12-03）：软渲染下"落圈次数/分"被帧率压平（每只龟每帧至多一圈），
   turtle-wake-guard 的频率判据在 CI 上等于没有门。但**抽到的间隔**是产品自己的决定，
   与帧率无关 —— 记下来让门禁在任何帧率下都能判"节奏"。只写统计，不参与 sim 决策。 */
const TURTLE_WAKE_STATS = { n: 0, sum: 0 };
/** 权威重置（探针每次测量窗之前调，避免窗口之间互相污染）。 */
function resetTurtleWakeStats(){ TURTLE_WAKE_STATS.n = 0; TURTLE_WAKE_STATS.sum = 0; return { ...TURTLE_WAKE_STATS }; }
/** 产品侧权威开关：{floor, spread, on}。探针做负例自检必须走它（铁律 3）。 */
function setTurtleWake(v){
  if (v && typeof v === 'object'){
    if (Number.isFinite(v.floor))  TURTLE_WAKE.floor  = v.floor;
    if (Number.isFinite(v.spread)) TURTLE_WAKE.spread = v.spread;
    if (typeof v.on === 'boolean')  TURTLE_WAKE.on     = v.on;
  }
  return { ...TURTLE_WAKE };
}
const turtleWakeConfig = () => ({ ...TURTLE_WAKE,
  n: TURTLE_WAKE_STATS.n, sum: TURTLE_WAKE_STATS.sum });

/* 页签隐藏暂停渲染：rAF 仍排程（保持循环存活），但跳过这一帧的全部工作。
   仍调用 timer.update() 让 delta 归零，否则回到前台的第一次 getDelta 会带着
   几分钟的间隔（Timer 自身也挡了一道，这里是双保险）。 */
let pageHidden = false;
document.addEventListener('visibilitychange', () => {
  pageHidden = document.hidden;
  if (pageHidden) _releasePointerLock();
});
if (document.hidden) pageHidden = true;      // 启动即在后台（如后台标签打开链接）

/* ── 固定步长仿真（2026-09-25）────────────────────────────────────────────
   旧写法是 `dt = min(rawDt, 0.05)`：一帧不管多久都只推进 50ms。60fps 下看不出问题，
   掉到 20fps 时**每真实秒只走 0.05×20 = 1.0s**（刚好）；掉到 10fps 就只剩一半 ——
   风摆变慢、环境过渡变慢、鱼游得慢，用户会觉得"机器越差动画越卡"。
   正解是固定步长累加器：仿真按固定 1/60 步进，累加器消化真实帧间隔；
   一帧内可补多步（速度因此正确），但**补步总数有上限**（MAX_STEPS），
   否则切回标签页/断点调试后一帧补几百步会把相位、涟漪、鱼群一次性推穿。
   ⚠️ 渲染仍每帧一次（不插值）：本项目所有运动都是"按 dt 积分"，多帧补步与单帧大步
      在数学上等价，插值只会带来额外状态。 */
/* 2026-10-31 · B3 真固定步长：步数计算抽到 00b-fixedstep（纯函数，进 npm run unit）。
   相对旧版的两处行为变化：
   · 0.25 步吸附容差：60Hz 下 rAF 抖动不再造成"0 步 / 2 步"交替（旧版累加量差一点不到 1/60 就是 0 步）；
   · 上限按"每帧最多 100ms 仿真"表述（= 6 步，与旧 MAX_STEPS 同值），超出部分丢弃并记账（simState().dropped）。
   接口不变：stepSim(rawDt) 仍返回本帧推进秒数（整步 × FIXED_DT），simClock / simState 字段只增不减。 */
const FIXED_DT = FIXED_STEP.dt;
try {
  if (/[?&]perstep=0(&|$)/.test(location.search)) FIXED_STEP_POLICY.perStep = false;   // 排查用逃生口（默认已开，见 00b）
} catch { /* 非浏览器 */ }
const MAX_STEPS = maxStepsFor(FIXED_STEP);   // 一帧最多补 6 步 = 100ms 仿真；更长的间隔直接丢弃
let simAccum = 0, simTime = 0, simSteps = 0, simDropped = 0;
const _fxOut = {}, _ngOut = {}, _wnOut = {};          // fxGates / natureGates 的复用输出（帧内零分配，第 5 批）
/* 执行效率开关（2026-11-26，见 00a perfFlags）。探针/页面都从 location.search 读，与 ?perstep= 同一处取。 */
const PERF = perfFlags((() => { try { return location.search; } catch { return ''; } })());
/* 纯表演动画降频（2026-11-27，00a animLodEvery；?animlod=0 关）：视锥外 4 帧一更、>60m 2 帧一更。
   只给闭式/自带 dt 累计的视觉件（蜻蜓、小鸟、大雁）；人物、鱼、仿真一律不走这里。
   2026-11-28 复核不扩的：锦鲤（两遍走的同帧 cohesion、跃水穿越触发涟漪的时刻、投喂斜坡都与
   koi-orbit/koi-feed/koi-ripple 门禁耦合，11 条轻量算术，收益抵不过风险）；萤火（ShaderMaterial
   uTime 驱动，CPU 只写 uOpacity）；花瓣/落叶（跟相机的包围盒粒子，逐粒判视锥≈逐粒更新本身的代价）。 */
const _lodFr = new THREE.Frustum(), _lodM = new THREE.Matrix4(), _lodSph = new THREE.Sphere();
let _lodFrame = 0, _lodSkips = 0;
function animLodBegin(){
  _lodFrame++;
  _lodM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _lodFr.setFromProjectionMatrix(_lodM);
}
function animLodCheck(x, y, z, r, phase){
  if (!PERF.animLod) return true;
  _lodSph.center.set(x, y, z); _lodSph.radius = r;
  const due = animLodDue(animLodEvery(true, _lodFr.intersectsSphere(_lodSph), camera.position.distanceTo(_lodSph.center)), _lodFrame, phase);
  if (!due) _lodSkips++;
  return due;
}
let _transShadowN = 0, _transPresRev = -1;   // 环境过渡期阴影图节流的帧计数 / 上次见到的存在性版本号
/** 推进仿真时钟；返回本帧实际推进的秒数（供风钟等读数同源）。
    ⚠️ 风钟也在这里推进：仿真与风**必须共用同一条时间线** —— 拆成两条时，
       任何一处漏调都会让"风在吹但相位不走"这类现象出现，且不报错。 */
function stepSim(rawDt){
  const plan = planFixedSteps(simAccum, rawDt, FIXED_STEP);
  simAccum = plan.accum;
  simDropped += plan.dropped;
  const advanced = plan.steps * FIXED_DT;
  simTime += advanced; simSteps = plan.steps;
  advanceWindClock(advanced);         // 走 2b-wind 的推进函数：导入绑定只读，不能就地 +=
  return advanced;
}
/* 运行期错误账本（2026-10-30 第 0 周热修）：单帧兜错之后，子系统报错不再冒泡成
   pageerror —— 门禁（与 smoke）要从"只看 pageerror"迁到 `__garden.loopErrors()`
   才能继续看见循环内的病。账本记最近 20 条（满员挤最旧），count 单调累加。 */
const _loopErrs = [];
let _loopErrCount = 0;
function recordLoopError(err){
  const msg = String((err && (err.stack || err.message)) || err).slice(0, 400);
  _loopErrCount++;
  if (_loopErrs.length >= 20) _loopErrs.shift();
  _loopErrs.push(msg);
  /* 刷屏控制：第一条完整报，之后每 120 帧提醒一次计数（持续报错的子系统不刷屏） */
  if (_loopErrCount === 1 || _loopErrCount % 120 === 0){
    console.error(`[loop] 子系统报错 #${_loopErrCount}（画面继续，不再冻帧）：`, msg.split('\n')[0]);
  }
}
function animate(){
  requestAnimationFrame(animate);
  /* 单个子系统报错不再冻住画面（2026-10-30 第 0 周热修）：
     帧循环靠 animate 第一行的 requestAnimationFrame(animate) 自续，所以任何一处抛错
     循环本身不会停 —— 但抛错点**之后**的本体当帧全部跳过，且每帧都在同一处再抛：
     抛错点若在 composer.render() 之前（几乎总在），画布永远停在最后一次成功呈现的
     那一帧 ⇒ 用户看到的就是"画面冻死"，控制台只有一条报错，只能强刷。
     现在把本体挪进 frameWork()，这里只负责排帧 + 兜错：报错记进上面的账本，
     当帧丢的是出错那一个子系统，其余系统与渲染照常跑。
     ⚠️ 门禁断言"零报错"请改看 loopErrors()（pageerror 从此抓不到循环内的病）。 */
  try { frameWork(); }
  catch (err){ recordLoopError(err); }
}
function frameWork(){
  timer.update();                        // 先 update，getDelta/getElapsed 同帧多次调用值不变
  const rawDt = timer.getDelta();        // 真实帧间隔 —— 统计必须用它
  const dt = stepSim(rawDt);             // 仿真时间（固定步长累加；60fps 下与 rawDt 同值）
  const t = timer.getElapsed();
  frameT = t;
  if (pageHidden) return;                // 后台：不推进仿真、不渲染（发热主因）
  HEALTH.frame(rawDt * 1000);            // B3：可见帧的真实帧间隔（环形缓冲，零分配）
  /* 上下文丢失期间：状态照推（仿真/风/人物都不该冻住），但**不碰 GL**。
     见文件顶部 webglcontextlost 那段 —— 少了这一条，丢失后每帧仍是几百笔静默失败的
     GL 调用，控制台刷屏且恢复后状态错乱。 */
  if (_ctxLost) return;

  /* 风：风钟已由 stepSim 随仿真一起推进（同一时间线），这里只把相位刷进材质并跑调度。
     ⚠️ 必须吃**累加的 dt**，不能吃墙钟 t：软渲染一帧 8.4 秒，用墙钟会让所有相位每帧
     跳过 8.4 秒（枝叶瞬移、调度器一帧跨过整段过渡 / 一帧换一次档）。
     真机 60fps 下两者等价，缺陷只在低帧率现形 —— 与步态人物同一个坑（见 MEMORY 铁律）。 */
  WIND.uTime.value = windClock;         // 读仍走 live binding，与推进同源
  updateWind(windClock);
  /* 灯笼秋千摆（2026-09-17 用户："这个灯也应该晃动"）：
     灯笼是 Group（体 + 吊绳 + cap），**顶点位移风场管不到它**。
     每帧按"挂点为轴、整体轻摆"的秋千模型微摆 —— 摆幅与 WIND 的阵风强度联动，
     狂风下摇曳、微风不动；每盏独立相位（hash 自身 x/z 坐标），不"齐刷刷"。
     摆角上限 0.03 rad（~1.7°），吊绳 1m 下摆幅 ≈3cm，与"真实灯笼风里晃几厘米"一致。 */
  /* 灯笼单摆（2026-09-17 用户："这个灯也应该晃动" → 再修"连接处在动，不科学"）：
     lanternGroups 里存的是**原点落在挂点**的 pivot（见 makeLanterns），所以这里的
     rotation 就是真单摆：挂点位移恒为 0、绳下端随离支点的距离线性增大、
     灯笼中心在绳下端之下因而位移**略大于**绳下端 —— 正是用户要的三条。
     摆幅与 WIND 阵风联动：狂风摇曳、微风不动；每盏独立相位，不"齐刷刷"。
     摆角上限 0.045 rad（~2.6°）：游廊绳长 0.675m → 绳下端 2.3cm、灯笼中心（离支点 0.88m）3.1cm；
     堂前绳长 1.265m → 灯笼 5.1cm。都远小于灯笼与柱、栏的距离，不会穿模。 */
  /* 2026-09-19 老黄："狂风暴雨的场景下灯笼几乎没动"。
     旧式 `min(0.045, windGlobal*0.04 + windStrength*0.02)` 有两个毛病：
       ① **幅值太小**：暴雨台风档 windGlobal≈1 也只给到 0.04 rad（2.3°），
          堂前摆臂 1.47m → 位移 5cm；游廊摆臂 0.88m → 3cm。远距离看等于没动。
       ② **摆频固定 0.8 rad/s**（周期 7.9 秒）：又小又慢，肉眼直接判为"静止"。
     现在两件事一起改：幅值指数式放大到 0.16 rad（9.2°）、摆频随风力从 1.05 提到
     3.05 rad/s（周期 6.0s → 2.1s）——受迫摆动本来就是风越大摆得越快。
     ⚠️ 净空已量过（probe/_lantern-clearance.mjs）：最紧的一盏（游廊 x=13.2）
        水平净距 0.853m、摆臂 0.88m；0.16 rad 只走 0.140m，离撞柱差 6 倍，不会穿模。 */
  /* 阵风权重 0.35（不是 0.55）：风和日丽也会起阵风（峰值 0.7~1.1），全权重会把晴天的
     灯笼推到 4.5° —— 那已经不像"微风"。0.35 时晴天峰值 ≈3°，暴雨台风档仍吃满 0.16 rad。 */
  const windNorm = Math.min(1, WIND.uWindGlobal.value + WIND.uWindStrength.value * 0.35);
  const lanternSway = 0.005 + 0.155 * Math.pow(windNorm, 1.25);
  const swayOmega = 1.05 + 2.0 * windNorm;              // 摆频：微风慢摆、狂风快摆
  const wv = WIND.uWindVec.value;
  for (const pivot of lanternGroups){
    const h = hash21Lantern(pivot.position.x * 0.7, pivot.position.z * 0.7);
    /* 摆动方向**跟随全局风向**（2026-09-18·L1 风向调度器落地后必须同步）：
       单摆绕"水平面内垂直于风向的轴"摆，灯笼才会朝着风推的方向偏。
       原来 x/z 两条轴各自跑一个正弦 = 又一个小椭圆，而且风向转了灯笼还在原方向摆。
       推导：rotation.z 角 a 把绳下端推向 +x，故 rot.z = a·W.x；
             rotation.x 角 b 把绳下端推向 −z，故 rot.x = −a·W.z（W.y 即世界 z 分量）。 */
    const a = Math.sin(windClock * swayOmega + h * 6.28) * lanternSway;
    pivot.rotation.z = a * wv.x;
    pivot.rotation.x = -a * wv.y;
  }
  applyPresence(ENV.cur);      // 每帧重申存在性，否则会被 GTAO pass 的 visible 还原冲掉
  /* 时光流转：hour 自己走。必须放在 ENV.t 过渡分支**之前**并自己调 applyEnv ——
     那个分支只在 ENV.t<1 时推进画面，单改 ENV.hour 没人会重申（画面会静止不动）。 */
  if (REEL.on) advanceReel(dt);
  lapseShadowTick(dt);                          // 光阴流转期阴影 4Hz（未开时立即返回）
  // 水面涟漪（法线缓慢漂移）
  // 环境时序：3 秒缓动过渡（从当前实际画面出发，连点也不会跳）
  if (ENV.t < 1){
    ENV.t = Math.min(1, ENV.t + dt / ENV.dur);
    const e = ENV.t < 0.5 ? 2*ENV.t*ENV.t : 1 - Math.pow(-2*ENV.t + 2, 2) / 2;
    mixInto(ENV.cur, ENV.from, ENV.to, e);
    applyEnv(ENV.cur);
    /* 过渡中阴影图：旧版每帧强制重渲。光向在动时 applyEnv 自己会置 needsUpdate（>0.01 才算动）；
       这里只补"投影物集合变了 / 过渡末帧 / 每 6 帧兜底"三种（2026-11-26，见 00a transitionShadowDue；
       ?shadowtrans=all 回到每帧）。 */
    const pr = presenceRev();
    /* 光阴流转期（polish22）：日子每 0.1s 换一次、每次 0.2s 过渡 ⇒ done 每 0.2s 一次、6 帧兜底也在刷；
       改由 lapseShadowTick 按 4Hz 统一出图，只有投影物集合变了才立刻补。 */
    if (shadowLapseOn() ? pr !== _transPresRev
        : transitionShadowDue({ mode: PERF.shadowTrans, presenceChanged: pr !== _transPresRev,
                                done: ENV.t >= 1, frame: _transShadowN++ })){
      renderer.shadowMap.needsUpdate = true;
    }
    _transPresRev = pr;
  } else _transShadowN = 0;
  /* 天气余韵（2026-11-24 · 批次 2 · C）：必须在过渡块与流转**之后** —— 它们刚把 ENV.cur（预设直出）写好、
     applyEnv 按直出值写过一遍；这里推进余韵水位并经 applySurfaces 统一重写积雪 / 湿地 / 空气含水量。
     流转按本帧走过的游戏小时一起推进（REEL.speed × dt）。稳态（无过渡无流转）也每帧走：余韵就是稳态里在变的东西。 */
  tickLinger(dt, REEL.on ? REEL.speed * dt : 0);
  /* 路灯烛火摇曳（2026-10-18 · 老黄："石头灯要加灯光（带随机摇曳效果）"）：
     8 盏路灯各有确定性相位（布点序号派生，不吃随机流，保证门禁复现；2026-10-19 南门口一对撤掉）。
     双层正弦（11.3/27.7 rad/s 两档抖）+ 偶发下凹（pow12 只在波峰附近开口，
     烛火被风压一下的闪），合成钳在 [0.80, 1.12]，白天 lamp=0 时恒 0。
     ⚠️ 必须放在过渡块**之后**：过渡里 applyEnv 会按旧 flick 重写 intensity，
     这里按新 flick 再合成一次，以这里为准。 */
  for (const L of worldLights){
    const ph = L.userData.flickPh;
    if (!ph) continue;
    const f = 1 + 0.05 * Math.sin(simTime * 11.3 + ph[0])
              + 0.035 * Math.sin(simTime * 27.7 + ph[1])
              - 0.18 * Math.pow(Math.max(0, Math.sin(simTime * 0.63 + ph[2])), 12);
    L.userData.flick = Math.min(1.12, Math.max(0.80, f));
    L.intensity = L.userData.base * ENV.cur.lamp * L.userData.flick;
  }
  /* 电闪雷鸣（2026-09-30）：必须在 ENV 过渡块**之后**推进 —— 过渡里的 applyEnv 会覆写
     sun/amb/hemi/曝光，顺序反了闪光会被压掉。只在 weather==='thunder' 时真正触发。 */
  tickLightning(dt, simTime);
  /* 春节烟花（2026-10-05 · 冬季限定）：与闪电**同一个理由**排在 ENV 过渡块之后 ——
     它同样写 sun/amb/hemi 的强度与颜色，applyEnv 会覆写，顺序反了染光会被压掉。
     时钟自己按仿真 dt 累加（帧率无关；与闪电/雾/云不共用相位，互不干扰）。 */
  tickFireworks(dt);
  /* 流星雨（2026-10-10）：排在烟花之后 —— 它**不写任何灯**（只画天上的光痕），
     所以与闪电/烟花的顺序无关；放这里只为读起来与其它"天上效果"挨着。
     时钟同样按仿真 dt 自己累加（帧率无关，私有相位）。 */
  tickMeteors(dt);
  /* 马厩那 6 匹马的"生活"（2026-10-11）：低头吃草 / 摇尾 / 抬蹄 / 抬头抖颈 / 冬天口鼻白雾。
     ⚠️ 它只写**自己的**材质 uniform（着色器伪蒙皮）与自己的白雾实例矩阵 —— 不碰 root 的
     visible/position/rotation，也不写任何全局灯光（与闪电/烟花/流星同一条纪律）。 */
  updateBreathEnv();      // polish7：呵气可见度（苏州气候气温）+ 白气着雾色，人 / 马两路共用
  tickStableLife(dt);
  /* P1 半写实人物：只写骨骼（以绑定姿态为基准），不碰 root / 灯光 / 材质。 */
  /* 2026-11-24 · 第 5 批：经 tickBySteps 按策略调。2026-11-25 起默认开 = 每个固定步各调一次 tickActors(1/60)；
     ?perstep=0 ⇒ 旧口径 tickActors(simSteps×1/60) 一次（与原 tickActors(dt) 逐字相同），见 00b FIXED_STEP_POLICY。
     simSteps 即本帧 stepSim 推进的整步数；0 步的帧开启口径不调（tickActors(0) 本来也不推进）。
     ⚠️ 四份 legacy 重播基线锁的是"关"口径；产品默认口径由 carriage-walkback-perstep 基线锁。 */
  actorFidgetUndo();                     // 闲时小动作：先撤回上一帧的增量，advance 看到的骨骼与无小动作时逐位相同
  tickBySteps(simSteps, tickActors);
  actorFidgetApply(dt);
  /* 马夫递草料（2026-10-11）：只转他自己的肩枢轴组 —— 不碰 root、不写灯光。 */
  tickGroomFeed(dt);
  /* 看烟花的一家人（2026-10-05 · 老黄："大人带着孩童在左侧草皮上欣赏烟花，孩子们欢呼雀跃"）：
     动作全部写在 root 与人体之间的 pivot 层，只写 pivot（loop 写的 root.visible/position.y/
     rotation 一律不碰 —— 碰了就是两处互相覆盖）。门控在 pivot.visible 里，与烟花同口径。 */
  updateWatchers(dt, simTime);
  const rainNow = ENV.cur.rainAmount || 0;
  WIND.uRain.value = rainNow;                 // 雨打枝叶：与风无关的那部分抖动
  /* 风皱池面（2026-11-26 · 12a windNature ⑧）：风档大时池面跟柳条一起碎；晴 / 薄雾恒 0，低档关。 */
  const _wn = windNature(WIND.uWindGlobal.value, ENV.cur.windMul, ENV.season, ACTIVE_QUALITY.natureFx, _wnOut);
  const chopNow = _wn.chop;
  waterNormalTex.offset.x += dt * (0.014 + 0.22 * rainNow + 0.10 * chopNow);
  waterNormalTex.offset.y += dt * (0.009 + 0.17 * rainNow + 0.07 * chopNow);
  if (waterSurface){
    /* ⚠️ 这行与 WIND.uTime 是**同一个 uniform 对象**（水面 shader 直接引用了它，见
       makeWater 段 `shader.uniforms.uTime = WIND.uTime`）—— 写墙钟 t 会把上面刚写进去的
       windClock 覆盖掉，风的相位又回到"每帧跳 8.4 秒"。必须同源。 */
    waterSurface.material.uniforms.uTime.value = windClock;
    waterSurface.material.uniforms.uRain.value = Math.min(1, rainNow + chopNow);   // 雨点 + 风皱同一条高频扰动
  }
  /* 低空云雾：色随雾色、浓度随雾密度 —— 所以调环境那一处就够了，不用再来一遍。
     ⚠️ 相位吃 windClock（累加 dt），与枝叶/水面同源：吃墙钟会在低帧率下每帧跳
     一大段，"袅绕"变成"抽搐"（见 MEMORY 铁律）。 */
  {
    MIST.uTime.value = windClock;
    MIST.uColor.value.copy(scene.fog.color);
    /* 向白提足：雾本质是散射光，暮色的橙雾铺满水面会"脏"并拉出橙黑横条
       （2026-09-21 走查 F5），0.22→0.34 让雾读成暖灰而不是橘色缎带。 */
    MIST.uColor.value.lerp(MIST_WHITE, 0.34);
    /* 浓度跟着 fogDensity 走（正午 0.0052 → 暮 0.010；mist 底浓 1.8 × 时辰档
       mistMul 0.72~1.45 随时辰呼吸，见 12-env 的 applyWeatherTo 活雾注释）：
       同一套 0.0045~0.011 的量表，因此晨昏天然更"雾"，正午只是淡淡一层。
       整体基数 0.17+0.33·mt → 0.10+0.22·mt：片数减了，单片浓度也要再收，
       否则 20 片叠透仍把远池盖白。 */
    const mt = Math.max(0, Math.min(1, (scene.fog.density - 0.0045) / 0.0065));
    /* 下雨时压掉：暴雨里"雨幕"已经是主角，再叠雾会糊成一片灰汤 */
    MIST.uOpacity.value = (0.10 + 0.22 * mt) * (1 - 0.45 * Math.min(1, rainNow));
    /* 两团"半遮半掩"活雾（正堂 / 竹林）：淡入值随时辰由 ENV 参数驱动
       （applyWeatherTo 已按天气归零、mistMul 密度档已乘进 scene.fog）；
       漂移相位与雾色与雾絮场同源 —— 雾团与低层纱是一体的。 */
    FOG_BANKS.hall.uTime.value = FOG_BANKS.bamboo.uTime.value = windClock;
    FOG_BANKS.hall.uColor.value.copy(MIST.uColor.value);
    FOG_BANKS.bamboo.uColor.value.copy(MIST.uColor.value);
    FOG_BANKS.hall.uOpacity.value = ENV.cur.bankHall || 0;
    FOG_BANKS.bamboo.uOpacity.value = ENV.cur.bankBamboo || 0;
    /* 2026-09-29 增两团：桥洞烟雨 / 假山晨雾（同上套路，随时辰淡入） */
    FOG_BANKS.bridge.uTime.value = FOG_BANKS.rockery.uTime.value = windClock;
    FOG_BANKS.bridge.uColor.value.copy(MIST.uColor.value);
    FOG_BANKS.rockery.uColor.value.copy(MIST.uColor.value);
    FOG_BANKS.bridge.uOpacity.value = ENV.cur.bankBridge || 0;
    FOG_BANKS.rockery.uOpacity.value = ENV.cur.bankRockery || 0;
    /* 2026-11-22 增：池面晨雾（同上套路随时辰淡入，ENV.cur.bankPond 见 12a） */
    FOG_BANKS.pond.uTime.value = windClock;
    FOG_BANKS.pond.uColor.value.copy(MIST.uColor.value);
    FOG_BANKS.pond.uOpacity.value = ENV.cur.bankPond || 0;
  }
  // 云层缓慢漂移（天空球只有一张材质）
  /* ⚠️ B2 修复（2026-09-20）：云的 uTime 必须吃**累加仿真时钟** windClock，不能吃墙钟 t。
     与枝叶/水面/雾同一个坑：软渲染一帧 8.4s，墙钟每帧跳 8.4s → 云不是"飘"而是"瞬移"，
     探针低帧率下云影采样也不稳定。真机 60fps 两者等价。 */
  skyMesh.material.uniforms.uTime.value = windClock;
  /* 堂前香炉的袅袅白烟（2026-10-05 · 老黄："正堂前既然加了铜炉，是不是应该有袅袅白烟"）：
     与天空/云/雾**同一个仿真时钟**（相位跟风走；不用墙钟 —— 软渲染一帧 8.4s，用墙钟烟会"瞬移"）。
     ⚠️ 2026-10-05 老黄改口径："至于香炉，我也不知道古代的香炉遇到这种天气是不是防雨的，
        能不能继续在这种天气也能燃烧冒烟" ⇒ **暴雨/风雪里继续冒**（原来直接压到 0.06、几乎看不见）。
        理由与取舍写在这里：铜炉有**炉盖**、雨点打不进炉膛，香照燃；但雨会把烟**打散压矮**，
        所以不取晴天的原值，取 **0.22**（淡一半，仍能读出"炉上有一缕烟"）。
        判据用**参数**（rainAmount/snowAmount）而不是天气名 —— 与"大雁落地"同口径；
        snow 只算雪压不算雨打（snowAmount 计入但取同一档，雪花不会把烟打散到看不见）。
     放在这一行（而不是雾团那个 if 块里）是因为**雾团那段在条件分支里**（低档位不进），
     烟不该跟着一起消失。 */
  CENSER_SMOKE.uTime.value = windClock;
  /* 云影扫地（2026-11-22 · 美术批次 #11 第二轮：纹理网）──────────────────
     第一轮是 JS 端全局遮蔽度 —— 全屏增益漂移把 reel-guard 闲置噪声底顶穿
     （0.02 → 0.5）。改逐像素云影网（GradeShader 内采样，见 10-post）：
     网纹漂移只重排不明暗均值。死掉的 JS 端 FBM 已删（孤儿代码不留）。
     这里只写时间和幅度两只 uniform：T 吃 windClock（与天空云同钟），
     Amt = 0.18 x 门控（cloudAmount x (1-diskFade) x 白天度；流转时冻结为 0，
     见下注释）。 */
  {
    /* 门控搬进 12a fxGates ④（2026-11-23）：补 shadowK / diskFade / 太阳高度三条，并把 0.03 硬门槛
       换成软起 —— 原式暴雨（diskFade 0.85）仍开 0.027、薄雾/雪也开，日落后 −2°~−4° 还在扫，
       暮色里 0.0137→0 一帧切。 */
    const gate = fxGates(ENV.cur, _fxOut).cloudShade;   // 复用对象（第 5 批：每帧零分配）
    /* 时光流转时冻结（reel-guard 复盘保留结论）：流转 3s 走 1.2h，
       云影缓变在 24x 时间里是 strobe；冻结后流转帧的云影恒零，
       与闲置噪声底采样的静态前提一致。 */
    const amt = REEL.on ? 0 : gate;
    gradePass.uniforms.uCloudShadeT.value = windClock;
    gradePass.uniforms.uCloudShadeAmt.value = amt;
  }
  const _heavyPrecip = (ENV.cur.rainAmount || 0) > 0.5 || (ENV.cur.snowAmount || 0) > 0.5;
  CENSER_SMOKE.uAlpha.value = _heavyPrecip ? 0.22 : 0.40;
  // 彩虹独立层同钟（第七轮搬出天空球，呼吸的相位要跟天空动画一致）
  rainbowMesh.material.uniforms.uTime.value = windClock;

  // 锦鲤沿椭圆轨道游动（轨道经核算落在池内）
  const fishes = koiGroup.userData.fishes;
  /* ══ 两遍走（2026-09-28 修"抽搐/瞬间移位"，用户反馈第 4 轮）══════════════
     第一遍只推进轨道、算出全部**基准点** (bx,bz)；第二遍才算行为偏移并落位。
     为什么必须两遍：cohesion（防叠互推）原来拿**同伴上一帧的最终位置**（含同伴
     自己的行为偏移）当输入，而自己的基准点不含偏移 ⇒ 自激振荡：推开 → 渲染距离
     变大 → 下一帧判"不挤了" → 推力瞬间消失 → 弹回 → 再推……**每帧翻一次**。
     实测（outputs/_diag/fish-twitch-rec.mjs，12s 仿真）：最挤一对的两鱼距离在
     0.65↔1.5m 之间每帧跳，11 条鱼合计 5178 次单帧跳位（最大 ~1m/帧）＝用户看到
     的"抽搐/瞬间提速移位"；只关 cohesion 后跳位归 0，avoid/startle 无辜
     （只关它们：7917 / 5214，与基线同级）。改用"同伴 = 同帧**基准点**"后，
     推不推只由平滑推进的轨道位置决定、与偏移自身无关 ⇒ 回路断开，不抖。 */
  const bases = _koiBases; bases.length = 0;
  for (const f of fishes){
    const d = f.userData;
    /* 惊鱼加速：读取本鱼当前惊扰能量（0 起，上限约 1.6），乘进推进速度。
       只改"走得快一点"，不改轨道形状 ⇒ 惊散后仍回到原轨道，不会迷路。 */
    const koiE = koiStartleEnergy(f.position.x, f.position.z, t);
    /* 2026-12-02 游姿：① koiOrbitDir —— 奇数号轨道顺时针，相邻同心轨道对向而行（不再全池同向转盘）；
       ② koiSpeedMul —— "发力—滑行"交替（均值 1，平均周期不变）。d.smul 留给下面的摆尾用。 */
    d.smul = koiSpeedMul(t, d.phase);
    d.t += koiOrbitDir(d.orbit) * dt * d.speed * d.smul * (ENV.cur.koiSpeed || 1) * KOI_CRUISE_MUL * (1 + koiE * 0.5);   // 季节：冬季迟缓
    const o = KOI_ORBITS[d.orbit];
    /* 轨道半径慢摆：两段正弦合计仍 ≤ ±0.06（与 koi-orbit 门禁扫的 j ∈ [0.66, 1.06] 同界），但不再是单一正弦的规整呼吸。 */
    const j = d.jitter + (Math.sin(t * 0.35 + d.phase) * 0.62 + Math.sin(t * 0.83 + d.phase * 2.3) * 0.38) * 0.06;
    /* ⚠️ 锦鲤越岸穿模（2026-09-17 修）：holder 是 **koiGroup 的子节点**，
       f.position 是局部坐标，父组已经在世界 z=+3（= 池心，水面/池底/驳岸三处都是这个偏移）。
       原来这里又写了一次 `koiGroup.position.x/z`，等于把父组偏移叠加两遍 ——
       三条轨道整体南移 3m，右瓣在 z_local≈5.97 顶到岸线（岸 6.2）、贯穿轨道在收腰处
       z_local≈5.54 越过 4.1 的腰，鱼就骑到草皮上了。
       轨道参数 cx/cz 本来就是**池局部坐标**，直接写即可；世界坐标由父组给。
       （泳龟是 world 的直接子节点，没有父组偏移，所以下面那段必须保留 —— 别照抄删掉。） */
    /* 2026-10-27 复核 C1：base/peer 对象改成每条鱼一份持久复用（d.base / d.peer），
       不再每帧新建 —— 字段口径不变。 */
    const b = d.base || (d.base = { f, d, o, bx: 0, bz: 0 });
    b.o = o;
    b.bx = o.cx + Math.cos(d.t) * o.a * j;
    b.bz = o.cz + Math.sin(d.t) * o.b * j;
    bases.push(b);
  }
  /* cohesion 的"同伴位置"＝同帧**基准点**（不含任何行为偏移）—— 见上"两遍走"注释。
     2026-10-27 复核 C1：peer 数组与其元素对象都改为复用。 */
  let koiPeers = null;
  if (KOI_BEHAVIOR.cohesion){
    koiPeers = _koiPeers; koiPeers.length = 0;
    for (const b of bases){
      const p = b.peer || (b.peer = { x: 0, z: 0 });
      p.x = b.bx; p.z = b.bz;
      koiPeers.push(p);
    }
  }
  for (const { f, d, o, bx, bz } of bases){
    const fx0 = f.position.x, fz0 = f.position.z, fy0 = f.position.y;      // 本帧起点 = 上一帧末位置
    f.position.x = bx; f.position.z = bz;
    /* ── 行为偏移（避障 + 惊鱼 + 聚散）叠加在轨道点之上 ──
       ⚠️ 三条纪律：① 叠加在**基准轨道点**上，不是叠加在 f.position 上（否则逐帧累积漂移）；
       ② 偏移量自身有界（合计 ≤2.6m）且已在 06 内过 pondClamp；
       ③ 后面原有的 0.95×POND_RADII 夹紧与投喂路径**继续保留**，投喂优先、行为让位。
       无行为时偏移恒为 0 ⇒ 逐字等价于原公式（koi-orbit / koi-feed 门禁不受影响）。 */
    if (KOI_BEHAVIOR.avoid || KOI_BEHAVIOR.startle || KOI_BEHAVIOR.cohesion){
      const bo = koiBehaviorOffset(bx, bz, t, koiPeers);
      /* ── 二轮（2026-09-28）：给"生效偏移"加每鱼平滑趋近（帧率无关指数缓动，τ=0.25s）──
         互推的每帧振荡修掉后，避障层还剩一处天然不连续：汀步是 11 块相连的圆阵，
         鱼贴墙横穿时每换一块"最近石头"，推力的横向分量就翻一次向（90s 长录实测
         鱼#2 贴墙段 24 次单帧 0.1~0.26m 跳位 ＝ 用户看到的"中线鱼从右到左瞬移"）。
         低通把任何目标突变都摊成 ~0.25s 的滑动：回避行为不变，只是不再瞬移。
         ⚠️ 行为全关时走 else 清零平滑态 ⇒ 重新打开不会带着旧偏移跳一下。 */
      if (d.avox === undefined){ d.avox = 0; d.avoz = 0; }
      const kS = 1 - Math.exp(-dt / 0.25);
      d.avox += (bo.dx - d.avox) * kS;
      d.avoz += (bo.dz - d.avoz) * kS;
      f.position.x += d.avox; f.position.z += d.avoz;    // 字段是 dx/dz（已含池域夹紧）
    } else {
      d.avox = 0; d.avoz = 0;    // 行为全关：生效偏移清零，"无行为=逐字原公式"保持成立
    }
    /* 默认朝向 = 轨道切向（按本轨道方向）；真正的朝向由循环末尾"按实际位移对齐"决定，这里只给首帧 / 悬停时的初值。
       ⚠️ 2026-12-02 删掉了 `rotation.z = sin(t*4)*0.1`：模型前向是 +x，绕 z 是俯仰 ⇒ 鱼一直在点头。
       俯仰 / 侧倾 / 摆尾改在循环末尾按真实运动算（见"游姿"块）。 */
    if (d.head === undefined){
      const dir = koiOrbitDir(d.orbit);
      d.head = Math.atan2(-(o.b * Math.cos(d.t)) * dir, -(o.a * Math.sin(d.t)) * dir);
      d.pitch = 0; d.roll = 0; d.beat = d.phase; d.y0 = null;
      d.depthBase = koiDepthBase(d.phase, d.jitter);
    }

    /* ── 投喂吸引（计划书 Phase 3 第 6 项）────────────────────────────────
       有饵时把"轨道位置"按权重 `aw` 插值到饵点旁的一个**簇位**；饵到期后 aw 平滑回 0
       ⇒ 鱼沿插值路径滑回原轨道（d.t 一直在推进 ⇒ 回位即归队，不会"迷路"）。
       · 簇位绕饵缓慢公转（`t*0.5`）：鱼聚在饵边**打转抢食**，同时避免"到位后朝向退化"
         （位置与目标重合 ⇒ 方向向量为 0 ⇒ 朝向会突变成 0）。
       · 每条鱼的簇位半径/初相由 orbit+phase 定死 ⇒ 11 条不会叠在一点。
       · **无饵时 aw=0** ⇒ 下面的插值/朝向混合全被跳过，逐字等价于原公式
         （koi-orbit 门禁守的"鱼在各自轨道取值域内"因此不受影响）。 */
    const bait = nearestBait(f.position.x, f.position.z);
    if (d.aw === undefined){ d.aw = 0; d.baitAng = d.phase * 1.7; }
    const awTarget = bait ? 1 : 0;
    /* 斜坡：3.0s 靠拢（远者约 2m/s，够快但不瞬移）、2.5s 散开
       ⇒ 满足验收"3 秒内 ≥3 条转向"与"散开后 10 秒内恢复轨道"。 */
    d.aw += Math.sign(awTarget - d.aw) * dt / (awTarget > d.aw ? 3.0 : 2.5);
    d.aw = Math.max(0, Math.min(1, d.aw));
    if (d.aw > 0.001 && bait){
      const cr = 0.35 + 0.45 * (((d.orbit * 0.37) + d.phase) % 1);
      const ca = d.baitAng + t * 0.5;
      const cx = bait.lx + Math.cos(ca) * cr, cz = bait.lz + Math.sin(ca) * cr;
      f.position.x += (cx - f.position.x) * d.aw;
      f.position.z += (cz - f.position.z) * d.aw;
      /* 朝向不在这里定 —— 2026-09-29 起，鱼头统一由"本帧实际位移方向"决定
         （fx0/fz0 已在循环顶捕获，见循环末尾的朝向兜底块）：鱼食在身后时鱼会
         先调头、再朝前游到饵点，不再倒退着/侧滑着漂过去（老黄截图反馈）。 */
    }
    /* 半径夹紧：防"轨道点 → 饵点"的直线插值在葫芦形**收腰**处切出池外。
       阈值 0.95×POND_RADII（≈0.87× 岸线）远大于轨道半径 ⇒ 无饵时不触发（不扰动门禁）。 */
    const rr2 = Math.hypot(f.position.x, f.position.z);
    if (rr2 > 1e-6){
      let ang2 = Math.atan2(f.position.z, f.position.x); if (ang2 < 0) ang2 += TAU;
      const ri2 = Math.min(POND_RADII.length - 1, Math.floor(ang2 / TAU * POND_RADII.length));
      const cap = POND_RADII[ri2] * 0.95;
      if (rr2 > cap){ const k2 = cap / rr2; f.position.x *= k2; f.position.z *= k2; }
    }

    // 偶尔自深处上浮，背鳍破水唼一口再潜回（2026-12-02：从"水平升降 0.11m"改为"深度插值 + 抬头 / 低头"）
    let bw = 0;
    if (KOI_BREACH.on && !d.rising && t >= d.riseAt){ d.rising = true; d.riseT0 = t; d.breachRippled = false; }
    if (d.rising){
      const e = t - d.riseT0, rd = KOI_SWIM.breachDur;
      if (e >= rd){
        d.rising = false;
        /* ⚠️ 跃水**间隔**才是"涟漪泛得频繁"的真旋钮（2026-09-26 用户："鱼游出水面会泛起涟漪的频率太过频繁"）。
           一次跃水 = 上浮 + 破水 + 沉回，破水与入水**各**触发一次落圈（见下）⇒ 事件数 = 落圈数 ÷ 2。
           11 条鱼、间隔中位 18s ⇒ 事件 11/18×60 = 36.7 次/分、落圈 73 次/分；
           加两只泳龟的 1.5~2.7s 尾迹（56 次/分）⇒ 池面合计 **实测 120 次/分、平均每 0.5s 一圈**，
           池子长期有活涟漪，"偶发一记"读成了"持续不断"（见 spawnRipple 上方 REFLECT_FULL_ON_FISH 注释）。
           取 **floor 9s + spread 48（中位 33s）**：事件 11/33×60 = **20 次/分**、落圈 **40 次/分**，
           回到"每隔几秒偶有一条鱼破水"的合理水位，且不牺牲"游着游着忽然一条窜出水面"的生气。
           ⚠️ `Math.random()` 调用**次数仍为 1**、**位置仍在原处**（运行期效果，不吃布局流 rr()）——
             改的是系数不是流拓扑，全局 rnd 序列零漂移（layout-fingerprint 基线不动）。
           ⚠️ 下界 9s 保留：不能短到"鱼刚沉回去就又窜起来"（那才叫机械）。
           ⚠️ 初值 `riseAt`（06-vegetation 的 KOI_DRAW.rise = Math.random()*18 + 6）**未动**：
             它只决定开场多久起第一条鱼，与稳态频率无关。 */
        /* ÷ koiBreachRate（批次 2 · A）：冬季巡游 0.42 ⇒ 跃水频率 ×0.25（冷水鱼不跃）；夏 / 春 / 秋 = 1 逐字不变。
           Math.random() 调用次数与位置不变（全局流拓扑零漂移，同上）。 */
        d.riseAt = t + (KOI_BREACH.floor + Math.random() * KOI_BREACH.spread) / koiBreachRate(ENV.cur);
      } else {
        bw = koiBreachWeight(e, rd);          // 0→1→0：上浮 · 唼水 · 下潜
      }
    }
    /* 深度：巡游深度（每鱼一个基值 + 慢潜浮）与冒头深度按 bw 插值。水面在 CFG.water + 0.06。 */
    const cruiseD = koiCruiseDepth(t, d.phase, d.depthBase);
    const depth = cruiseD + (KOI_SWIM.breachDepth - cruiseD) * bw;
    f.position.y = CFG.water + 0.06 - depth;
    /* 深水压暗：每条鱼自己的材质（06g 挂载时已逐鱼克隆），越深越偏池水色 ⇒ 俯视也看得出"潜"。 */
    if (d.mats){
      const k = Math.max(0, Math.min(1, (depth - 0.10) / 0.30)) * 0.22;   // 最深处也只偏 22%：要看得出深浅，但鱼不能消失
      for (let mi = 0; mi < d.mats.length; mi++){
        const m = d.mats[mi], c0 = d.matC0[mi];
        m.color.setRGB(c0.r + (0.17 - c0.r) * k, c0.g + (0.29 - c0.g) * k, c0.b + (0.25 - c0.b) * k);
      }
    }
    /* ⚠️ 涟漪要由**破水与入水两次穿越**触发，不能"上浮到一半时来一圈"。
       原来只在 u≥0.5 触发一次，落回水里那一下是干的；而且鱼背的出水高度只有 ~0.12m，
       一圈乱起在"没看清它在干什么"的时刻，看起来就是凭空的圈。
       判据：**水面在 CFG.water+0.06（不是 CFG.water）**，用"鱼背高出水面"的符号变化判穿越。 */
    const emerged = f.position.y + (d.halfH || 0.12) - (CFG.water + 0.06);
    if (d.wasEmerged === undefined) d.wasEmerged = emerged > 0;
    if ((emerged > 0) !== d.wasEmerged){
      d.wasEmerged = emerged > 0;
      /* 2026-12-02：只在**破水**（由下而上穿越）且本次冒头尚未起过圈时起一组 2 圈；
         缓缓没入不再起第二组（旧版出水 3 圈 + 入水 3 圈）。koi-ripple-guard 计数口径同步为"破水 1:1"。
         ⚠️ f.position 是 **koiGroup 的局部坐标**（koiGroup 自己在 z=+3），统一取世界坐标。 */
      if (d.wasEmerged && !d.breachRippled){
        d.breachRippled = true;
        f.getWorldPosition(_swimmerWorld);
        spawnRipple(_swimmerWorld.x, _swimmerWorld.z, t, 2);
      }
    }

    /* ── 朝向兜底（2026-09-29 首修"鱼食撒在身后 → 鱼倒着/侧着游到饵点"）──
       上面的切向公式只是"沿轨道时的默认朝向"；一旦有别的力让鱼改道（投喂吸引、
       避障让位、惊鱼推离），实际位移方向就偏离切向 —— 鱼头若仍钉在切向上，
       就会出现"位置朝饵走、头朝别处"的倒游/侧游（老黄截图实锤；实测修复前
       鱼#0 趋饵全程中位夹角 174° = 完全倒着）。这里用本帧真实位移（帧起点→帧末）
       校正。切向公式保留作"位移进死区时"的默认朝向。
       ── 2026-09-30 三轮（老黄再报"投食时鱼还是会倒游"）：把"缓动"整个去掉 ──
       二轮只把死区从 3mm 收到 0.5mm、趋饵 τ 从 0.22 收到 0.10s，量化后仍然有
       **1.87s 连续倒游**（鱼#3）—— 根因是缓动的**稳态滞后**：鱼头朝一个每帧都在
       变的目标以 τ 缓动，位置先走、头后追，掉头时滞后最大。位置是物理算出来的、
       鱼头跟着已算出的位移走 ⇒ 二者天然同步 ⇒ **直接对齐**（最短角，无缓动），
       掉头时"甩尾感"由模型本身的柔性解决，不需要靠朝向滞后伪装。
       位移进死区（每帧 <0.5mm、几乎悬停）时保持现朝向，但趋饵时直接朝饵 ——
       围着饵低速打转至少是对着食物的，不会看着像"丢了方向"。 */
    const mdx = f.position.x - fx0, mdz = f.position.z - fz0;
    const md2 = mdx*mdx + mdz*mdz;
    const head0 = d.head;
    if (md2 > 2.5e-7){
      let dy = Math.atan2(-mdz, mdx) - d.head;
      while (dy >  Math.PI) dy -= 2*Math.PI;
      while (dy < -Math.PI) dy += 2*Math.PI;
      d.head += dy;                             // 直接对齐（见上方三轮注释）
    } else if (d.aw > 0.12 && bait){
      const ax = bait.lx - f.position.x, az = bait.lz - f.position.z;
      if (ax*ax + az*az > 1e-4){               // 位置与饵重合 → 方向退化，保持现朝向
        let dy = Math.atan2(-az, ax) - d.head;
        while (dy >  Math.PI) dy -= 2*Math.PI;
        while (dy < -Math.PI) dy += 2*Math.PI;
        d.head += dy;
      }
    }
    /* ── 游姿（2026-12-02）：俯仰 / 侧倾 / 摆尾都由**真实运动**推出，不再是与运动无关的点头正弦 ──
       欧拉序 YZX（06g 挂载时设）：先绕体轴 x 侧倾、再绕体侧 z 俯仰、最后绕世界 y 定航向。
       · 俯仰 = 沿实际速度方向抬头 / 低头（上浮抬头、下潜低头），τ=0.35s 平滑、限 ±19°；
       · 侧倾 = 转弯时向内微倾（航向角速度 × 0.25），限 ±7°；
       · 摆尾 = 内层模型绕"头后 0.18m"的支点左右摆（头稳尾摆），频率 / 幅度随发力—滑行变化。
         摆在**内层**而不是 holder 上：holder 的位置每帧用于"按位移定朝向"，摆它会把航向带抖。 */
    if (dt > 0){
      let dh = d.head - head0;
      while (dh >  Math.PI) dh -= 2*Math.PI;
      while (dh < -Math.PI) dh += 2*Math.PI;
      const vh = Math.sqrt(md2) / dt, vy = (f.position.y - fy0) / dt;
      const kP = 1 - Math.exp(-dt / 0.35);
      d.pitch += (koiPitchTarget(vy, vh) - d.pitch) * kP;
      const rollT = Math.max(-KOI_SWIM.rollMax, Math.min(KOI_SWIM.rollMax, (dh / dt) * 0.25));
      d.roll += (rollT - d.roll) * kP;
      const bt = koiBeat(d.smul * (1 + Math.min(1, d.aw || 0) * 0.3));
      d.beat += dt * TAU * bt.hz * (ENV.cur.koiSpeed || 1);
      d.beatAmp = (d.beatAmp ?? bt.amp) + (bt.amp - (d.beatAmp ?? bt.amp)) * (1 - Math.exp(-dt / 0.6));
    }
    f.rotation.y = d.head;
    f.rotation.z = d.pitch;
    f.rotation.x = d.roll;
    if (d.inner){
      const th = Math.sin(d.beat) * (d.beatAmp || 0), c = Math.cos(th), sn = Math.sin(th);
      /* 内层原本 position = -c2（模型中心归零）。绕 holder 局部支点 P=(px,0,0) 转 θ：
         pos = P − R(θ)(P + c2)。R 绕 y：(x,z) → (x c + z s, −x s + z c)。 */
      const px = KOI_BODY_PIVOT, qx = px + d.c2x, qz = d.c2z;
      d.inner.position.set(px - (qx * c + qz * sn), -d.c2y, -(-qx * sn + qz * c));
      d.inner.rotation.y = th;
    }
  }
  updateRipples(t);
  updateRainRipples(t);
  updateBaits(t);                        // 投喂：饵粒子下沉/淡出 + 饵点到期回收
  tickFestival(t);                       // 上元灯会：河灯随波漂移（非灯会态零成本直接 return）
  updatePrecip(dt, t);
  updatePostRain(dt, t);                 // 雨后痕迹：屋檐滴水 + 积水（雨还在下时零成本 return）
  updateAmbient(dt, t);                  // 环境小品：夜萤火虫 + 飘落花瓣/秋叶（门禁不满足时各自早退）
  tickFlowerGarden();                    // 马厩后花圃：按物候通道写生长量（值变了才写）
  tickFarWater(dt);                      // 远山飞瀑 / 河：流纹时间 + 天光；船沿河推进（07b）

  /* 蜻蜓：游弋航迹 + 高频振翅。
     ⚠️ 季节/天气把它藏起来时（dragonflyShow=0：冬季、暴雨、风雪）不必再算航迹 —— 原来照算不误。 */
  animLodBegin();
  for (let di = 0; di < dragonflies.length; di++){
    const d = dragonflies[di];
    if (!d.visible) continue;
    if (!animLodCheck(d.position.x, d.position.y, d.position.z, 1.5, di)) continue;   // 航迹是 t 的闭式，跳帧无累积误差
    const fl = d.userData.flight;
    const tt = t * fl.sp + fl.ph;
    d.position.set(
      fl.cx + Math.cos(tt) * fl.ax + Math.sin(tt * 2.7) * 0.9,
      fl.y0 + Math.sin(tt * 3.3 + 1.1) * 0.24,
      fl.cz + Math.sin(tt * 1.6) * fl.az + Math.cos(tt * 3.1) * 0.7
    );
    const dx = -Math.sin(tt) * fl.ax + Math.cos(tt * 2.7) * 2.43;
    const dz =  Math.cos(tt * 1.6) * fl.az * 1.6 - Math.sin(tt * 3.1) * 2.17;
      if (Math.abs(dx) + Math.abs(dz) > 0.01) d.rotation.y = Math.atan2(dx, dz);
      for (const w of d.userData.wings){
        w.rotation.z = w.userData.sx * Math.sin(t * 44 + w.userData.ph) * 0.55;
      }
  }
  /* 停栖蜻蜓：停在真实的花/叶锚点上，停一阵换一朵。
     ⚠️ 必须在这里调 —— 子代理留下了 updatePerchingDragonflies 却从未调用，
     两只蜻蜓 visible 恒为 false，等于没做。 */
  updatePerchingDragonflies(dt, windClock, perchShowOK);
  /* 大雁迁徙 + 鲜艳小鸟（2026-09-30）：与蜻蜓同类、同样每帧推进。
     ⚠️ 大雁的可见性由 12-env 的季节通道（gooseShow）写，这里只管飞行动画；
        小鸟全季节都在，不需要季节门控。 */
  updateGooseFlock(dt, t, animLodCheck);   // 2026-11-28：大雁同走降频（?animlod=0 关）
  updateSmallBirds(dt, t, animLodCheck);
  /* 金刚鹦鹉：白天栖峰顶（带张望/甩尾/抖翅/理羽/小跳），夜与雨雪天起飞离场 —— 2026-10-05 */
  updateMacaws(dt, t);
  updateBlinds(dt);                      // 竹帘卷起/放下（到位的帧零成本直接 return）

  // 乌龟缓游（同轨道，速度更慢）
  /* 2026-11-29（polish4）：泳龟 / 鸭并入视锥外 / 远处降频（同 363706a 小鸟、b52315e 大雁：不轮到攒 dt、
     轮到一次推进；起伏 / 张望 / 尾涡呼吸都是 t 的闭式）。耦合不破：泳龟这一帧到了留尾迹涟漪的时刻 ⇒
     强制轮到（animLodAccum force），涟漪的时刻与位置与每帧更新时相同。?animlod=0 每帧全更新（step ≡ dt）。 */
  for (let ti = 0; ti < swimTurtles.length; ti++){
    const tw = swimTurtles[ti];
    const d = tw.userData;
    const wakeDue = TURTLE_WAKE.on && tw.visible && t >= (d.wakeAt || 0);
    const step = animLodAccum(d, dt, animLodCheck(tw.position.x, tw.position.y, tw.position.z, 0.8, ti + 1), wakeDue);
    if (step === 0 && dt > 0) continue;
    d.t += step * d.speed * (ENV.cur.koiSpeed || 1);   // 季节：冬季迟缓
    const o = KOI_ORBITS[d.orbit];
    const j = d.jitter + Math.sin(t * 0.25 + d.phase) * 0.05;
    tw.position.x = koiGroup.position.x + o.cx + Math.cos(d.t) * o.a * j;
    tw.position.z = koiGroup.position.z + o.cz + Math.sin(d.t) * o.b * j;
    /* ⚠️ 吃水深度是量出来的：模型原点在**底面**（loadAssetOnce 把底部对齐到 y=0），
       而这只龟的"原点→壳顶" = 0.271m。原来的 -0.05 只把 18% 的身高压进水里，
       壳顶高出水面 0.18m —— 看起来是"趴在水面上滑行"。压到 0.12 后约 44% 没入水中。 */
    tw.position.y = CFG.water - 0.12 + Math.sin(t * 0.9 + d.phase) * 0.02;
    /* 乌龟是"壳贴着水面游"的（实测壳顶高出水面 0.15~0.20m），
       但原来一条尾迹都没有 —— 看起来像贴在水面上滑行。
       按自己的节奏留圈；季节把乌龟藏起来时（冬季 turtleShow=0）不要再留。 */
    if (wakeDue){
      spawnRipple(tw.position.x, tw.position.z, t, 2);
      const iv = TURTLE_WAKE.floor + Math.random() * TURTLE_WAKE.spread;
      d.wakeAt = t + iv;
      TURTLE_WAKE_STATS.n++; TURTLE_WAKE_STATS.sum += iv;   // 供门禁在低帧率下判节奏（见 739）
    }
    tw.rotation.y = Math.atan2(-(o.b * Math.cos(d.t)), -(o.a * Math.sin(d.t)));
  }

  /* 池中水禽（绿头鸭 / 鸳鸯，2026-10-04）：与泳龟同轨道、同季节系数，
     但**不落涟漪** —— 每只挂的是常驻尾涡圈（几何随鸭走，见 08 的装配注释）。
     水面涟漪事件额度是用户拍板过的（锦鲤链 + 泳龟链 ≈30 次/分），水禽不再加一条链。 */
  for (let di = 0; di < swimDucks.length; di++){
    const dk = swimDucks[di];
    const d = dk.userData;
    const step = animLodAccum(d, dt, animLodCheck(dk.position.x, dk.position.y, dk.position.z, 0.8, di + 3));   // 降频见上方泳龟注释
    if (step === 0 && dt > 0) continue;
    d.t += step * d.speed * (ENV.cur.koiSpeed || 1);
    const o = KOI_ORBITS[d.orbit];
    const j = d.jitter + Math.sin(t * 0.18 + d.phase) * 0.03;
    dk.position.x = koiGroup.position.x + o.cx + Math.cos(d.t) * o.a * j;
    dk.position.z = koiGroup.position.z + o.cz + Math.sin(d.t) * o.b * j;
    /* ⚠️ 几何原点 y=0 **就是水面线**（吃水约体高 45%，见 07-ground makeDuckGeo）。
       这里只加一点随水起伏 —— 幅度必须小，大了就读成"在水里上下窜"。 */
    dk.position.y = CFG.water + Math.sin(t * 1.15 + d.phase) * 0.011;
    /* 朝向取轨道切向，再叠一个很慢的左右张望（±0.16rad ≈ ±9°）：
       纯切向朝向有"编队感"，而真鸭子是一边沲一边偏头的。 */
    const head = Math.atan2(-(o.b * Math.cos(d.t)), -(o.a * Math.sin(d.t)));
    dk.rotation.y = head + d.yawOff + Math.sin(t * 0.31 + d.phase * 1.7) * 0.16;
    if (d.wake){                                   // 尾涡圈随划水节奏轻微呼吸（不扩散）
      const s = 1 + Math.sin(t * 0.9 + d.phase) * 0.07;
      d.wake.scale.set(s, 1, s);
    }
  }

  // 人物日程（第十四轮）：天气门禁 + 时段 + 散步缓行
  // ⚠️ 大事：**有效天气**取 effectiveWeather()（冬+storm=winterrain），不要只查 ENV.weather
  const effW = effectiveWeather();
  const goodWeather = effW !== 'storm' && effW !== 'snow' && effW !== 'winterrain';

  /* ── 氛围粒子驱动（2026-09-20）──
     萤火：夏 · 夜 · 晴/薄雾 才亮（雨夜虫不聚光，月光被云遮住也差点意思），uOpacity 平滑淡入淡出。
     镜前雨雪：强度直接跟解析后的 rainAmount / snowAmount —— 冬·狂风细雨（0.62）天然比夏雨（1.0）疏。
     风向向量传进去给雨丝倾斜用。 */
  {
    /* 2026-11-24（批次 2 · A）：判据收进 12a natureGates —— 加上夏细雨（= 梅雨，萤火盛期，×0.55）与雨后初晴；
       夜判据由 time==='night' 改为 starAmount 连续量（夜锚点 =1 ⇒ 门禁的"夏夜晴 0.9"不变）。 */
    const fireWant = natureGates(ENV.cur, ENV.season, effW, _ngOut).fireflies;   // 复用对象（第 5 批）
    const fu = fireflies.material.uniforms.uOpacity;
    fu.value += (fireWant - fu.value) * Math.min(1, dt * 1.6);
    /* 晨昏光尘（2026-12-01）：复用萤火粒子的第二路不透明度 uMoteOpacity，零新增 draw call。
       门禁（webdriver）默认关：晨/暮的像素门不该被新增的粒子改写；?motes=1 可在门禁下强开。 */
    const mu = fireflies.material.uniforms.uMoteOpacity;
    const moteWant = sunMoteOpacity({
      hour: ENV.hour, rain: rainNow, snow: ENV.cur.snowAmount || 0,
      fog: scene.fog ? scene.fog.density : 0, starAmount: ENV.cur.starAmount || 0, enabled: MOTES_ON,
    });
    mu.value += (moteWant - mu.value) * Math.min(1, dt * 1.4);
    fireflies.visible = fu.value > 0.01 || mu.value > 0.01;
    /* A-01（2026-11-29）：世界风 → 屏幕风（投到相机右向量上），?rainwind=0 回原样传世界向量。
       matrixWorld 第 0 列 = 相机右向量（世界）；此处是上一帧的相机矩阵，差一帧对雨丝倾向无感。 */
    const _wv = WIND.uWindVec.value, _me = camera.matrixWorld.elements;
    lensWindScreen(_wv.x, _wv.y, _me[0], _me[2], RAIN_WIND.on, _lensWindOut);
    _lensWindV2.set(_lensWindOut.x, _lensWindOut.y);
    lensWeather.update(dt, camera.aspect,
      Math.min(1, ENV.cur.rainAmount || 0),
      Math.min(1, ENV.cur.snowAmount || 0),
      _lensWindV2);
  }
  for (const f of figures){
    // 呼吸（衣袍微起伏）
    const b = Math.sin(t * 1.7 + f.userData.breathPhase) * 0.006;
    f.userData.robe.scale.set(1 + b, 1 + b * 0.45, 1 + b);
    // 时段门禁：晨读（7.5~12）/ 午茶（12~18）/ 夜步（18~23）；无时段 = 全天（旧样稿）
    const sl = f.userData.slot;
    let inSlot = !sl || (ENV.hour >= sl.h0 && ENV.hour < sl.h1);
    /* 2026-11-07 老黄："夜间人物应该都休息了，不出现；只有灯会和烟花的场景夜间才出现人物"。
       低模人物本来有 slot 时段（"夜步" 18~23 那一档仍会在夜里出现），但夜景下园子里
       站一排人仍然不合逻辑 ⇒ 夜里（starAmount ≥ 0.5 判夜，与 12-env 的夜色深度同源）
       一律收工，**除非**灯会或烟花正在放（那是老黄指定的例外）。
       ⚠️ 用 ENV.cur.starAmount 判"夜"而不是 ENV.time === 'night'：时段滑杆是连续量，
          21:42 这种非锚点时刻 time 仍是 'night' 但过渡中 starAmount 才真的代表暗到什么程度；
          反过来 18:30 天还没黑透，starAmount 也还没起来，人还在外面是合理的。 */
    const nightNow = (ENV.cur.starAmount || 0) >= 0.5;
    const festNow = !!ENV.festival || !!(HOOKS.fireworksOn && HOOKS.fireworksOn());
    if (nightNow && !festNow) inSlot = false;
    /* 探针逃生门（2026-11-07，同 16-actors 的 actorVisibleNow）：festival-lanterns-guard
       量"灯会 draw calls 增量"时要把人物在两态都按住，否则差值里混进一整队人。 */
    if (HOOKS.pinPeopleHidden) inSlot = false;
    f.visible = goodWeather && inSlot;
    /* 步态（2026-09-18）：原来散步**只有 position 平移**、姿态仍是站桩负手 —— 读起来是"滑行"。
       算一遍才发现更硬的问题：z 振幅 5.1m、ω = sp·TAU·2 = 1.382 rad/s → 周期 4.55s
       → 一个来回 10.2m / 4.55s = **2.24 m/s**（≈8km/h），是慢走（0.6~0.9）的两倍半，
       姿态再站桩，读作"滑行"是必然。所以 sp 0.11 → 0.027（均速 0.55 m/s，往返 18.5s）。
       步相按**走过的距离**推进（不是按时间）：掉头时不会出现倒退的步频。
       步幅 0.42m/步 → 0.55/0.42 ≈ 1.3 步每秒（78 步/分，正是缓行的步频）。
       人只有裙摆没有腿，走路感只能靠 起伏 + 左右摆 + 前倾 三件套。 */
    if (sl && sl.stroll && f.visible){
      const s2 = sl.stroll;
      /* ⚠️ 散步相位必须吃**累加仿真时间**（dt 序列），不能吃顶部的 `t`（timer 原始墙钟）。
         软渲染一帧 8.4s → `t` 每帧跳 8.4 → 人在两次采样之间瞬移 3.8m：探针"解算机位时人还在
         z=-3.48、快门时已跑到画面外（NDC y=0.93）且被 mergedStatic 挡住 0.60m"就是这个。
         锦鲤用的是 `d.t += dt` 累加、只有抖动项吃原始 `t` —— 这里统一成同一口径。
         真机 60fps 下 dt 累加 ≡ 墙钟，观感不变；软渲染下与风/水一样慢放，且探针可复现。 */
      f.userData.strollT = (f.userData.strollT || 0) + dt;
      const stt = f.userData.strollT;
      const ph = Math.sin(stt * s2.sp * TAU * 2 + f.userData.breathPhase);
      const nx = s2.a + (s2.b - s2.a) * 0.5 * (1 + Math.sin(stt * s2.sp * TAU + 1.7));
      const nz = s2.z0 + (0.5 + 0.5 * ph) * (s2.z1 - s2.z0);
      const lp = f.userData.lastPos;
      const ddx = lp ? nx - lp.x : 0, ddz = lp ? nz - lp.z : 0;
      const dist = Math.hypot(ddx, ddz);
      f.position.x = nx; f.position.z = nz;
      /* 2026-10-27 复核 C1：lastPos 对象复用，不再每帧新建。 */
      if (lp){ lp.x = nx; lp.z = nz; }
      else f.userData.lastPos = { x: nx, z: nz };
      /* 朝向必须跟着**行进方向**（模型正面 = +z → `atan2(dx, dz)`）。
         ⚠️ 日程里的 `yaw` 只管首帧：`D_SCHEDULES[2].yaw = π/2` 是"面朝 +x"，而人沿 z 轴来回走
         —— 那就是**侧着身子平移**。它和"相机解算漂移"是两个**互相独立**的缺陷
         （一个让样张空无一人、一个让动作不成立），共同点是都不报错、都不影响任何断言，只能看图发现。
         首帧直接定死朝向（否则会停在 π/2 上慢慢转过去，样张恰好拍成半转身）；
         之后按 dt 平滑，掉头时才不会瞬间翻 180°。 */
      if (dist > 1e-4){
        const want = Math.atan2(ddx, ddz);
        if (f.userData.strollDir == null){
          f.rotation.y = want; f.userData.strollDir = 1;
        } else {
          let d = want - f.rotation.y;
          d = Math.atan2(Math.sin(d), Math.cos(d));       // 归一到 (-π, π]，否则掉头瞬间翻 180°
          f.rotation.y += d * Math.min(1, dt * 4);
        }
      }
      f.userData.stepPhase = (f.userData.stepPhase || 0) + dist / 0.42 * Math.PI;
      const st = f.userData.stepPhase;
      /* ⚠️ 2026-10-04：脚底高度必须回到 `userData.baseY`，不能写死 0 ——
         人物不全站在 y=0 的平地上：草地上是 −0.14~−0.21，水榭台基顶面是 0.62。
         原来这里每帧把 y 清零/归到 0，08 里就算算对了落脚高度也会被当场抹掉
         （典型的"改了一处、被另一处每帧覆盖"）。 */
      f.position.y = (f.userData.baseY || 0) + Math.abs(Math.sin(st)) * 0.028;   // 迈步起伏
      f.rotation.x = 0.05;                             // 前进时躯干微前倾
      f.rotation.z = 0.03 + Math.sin(st) * 0.035;      // 左右轻摆（含原本的重心微偏 0.03）
    } else {
      /* ⚠️ 2026-10-05：`rotation.x` 不再写死 0 —— 观鱼人（前俯看水）/仕女（俯身汲水）要一个
         静态前倾角，而这条支路每帧都会把它清零（"改一处被另一处每帧覆盖"的老坑）。
         角度由 08 的 makeScholar 写进 `userData.leanX`；没给就是 0（其余角色逐字不变）。 */
      f.position.y = f.userData.baseY || 0;
      f.rotation.x = f.userData.leanX || 0;
      f.rotation.z = 0.03;
    }
    /* 动作层（2026-10-21）：作揖/抚琴/对弈/品茗/孩童小跳。
       ⚠️ 必须放在上面两段**之后**：它只写 08b 新加的 pivot（figSpine / figArmR,L / figHop），
       root 的 position.y / rotation.x / rotation.z / visible 仍由上面几行独占 ——
       两处写同一个量就是"谁后跑谁赢"，改完看不见效果也不报错（本项目的老坑）。
       角色不可见时函数内部直接 return，不推进相位：切回来是接着做，不瞬跳。 */
    tickFigureAction(f, dt);
  }
  /* polish7：人物呵气（冷天才有，节拍与上面衣袍呼吸同一条正弦）。只写自己的白气实例，不碰 root。 */
  tickFigureBreath(dt, figures);

  if (SEASON_DEMO.on) advanceSeasonDemo(dt);
  tickStandaloneReveal(dt);
  if (WALK.state.active){ WALK.update(dt); VISTA.update(); }
  else {
    updateCamFly(dt);
    updateTour(dt);
    updateDemo(dt);
    updateIntro(dt);
    controls.update();
    VISTA.hide();
  }
  _enforceRevealVisibility();
  afterIntroTick();   // V2/V4：放在分支外 —— 运镜中途进入步行也算"被打断"，不能漏判
  /* 自适应改档在这里落地（不是在上帧渲染完之后）：画布与 RT 的重建必须发生在
     本帧 composer.render() **之前**，否则浏览器会合成一张刚清空、还没画过的缓冲 ——
     那就是老黄 2026-11-02 报的"左键拖动出现黑框/黑屏闪烁"。 */
  QOS.flush();
  /* 相机一切就位后再判"是否静止"：自动运镜/巡游/四季演示的飞行都会被认成运动，
     于是升采样只发生在真正的静观时刻（这正是它最该生效的地方）。 */
  AA.tick();
  renderer.info.reset();
  tickLampVol(performance.now() * 0.001);   // 体散射/地面光斑的时间源
  /* 场景矩阵每帧只算一次（2026-11-26，PERF.matrixOnce，逃生口 ?matrix=auto）：
     composer 一帧里调 renderer.render 约 3 次（主 pass、水面反射、GTAO），加上后面的折射共 4 次，
     three 每次开头都 scene.updateMatrixWorld() 全场重算 —— 而从这里到折射渲完，没有任何代码再动变换
     （Reflector/折射相机 parent 为 null，three 仍会单独更新它们；主相机挂在 scene 下，这一次已算到）。
     所以先手动算一次、渲染期间关自动更新，结果逐像素相同。
     ⚠️ 必须 try/finally 还原：渲染抛错时若停在 false，之后所有移动都不再进矩阵（画面冻结且不报错）。 */
  const _mOnce = PERF.matrixOnce;
  if (_mOnce){ scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; }
  try { composer.render(); }
  finally { if (_mOnce) scene.matrixWorldAutoUpdate = true; }

  /* 音景每 0.25 秒跟一次环境值（setTargetAtTime 自己会平滑，不需要每帧） */
  sndAcc += dt;
  if (sndAcc >= 0.25){ sndAcc = 0; Snd.tick(ENV.cur); }
  /* 脚步声（批次 #17）：走模式里按实际步数触发 —— 每帧都调（不能放进
     0.25s 的音景节流里，否则步频被量化成 4Hz 的上限，快步时会丢步）。
     Snd 内部自带 on/ctx 守卫，音景没开就是空转一行判据。 */
  Snd.tickFootsteps(WALK.state.steps, camera.position.x, camera.position.z, WALK.state.active);
  /* 声音方位要贴**本帧**视线：composer.render() 之前已把相机摆好，这里取一次即可。 */
  refreshViewYaw();
  Snd.tickPondProximity(camera.position.x, camera.position.z, WALK.state.active, dt);

  /* 统计（每 0.5 秒刷新一次，避免频繁写 DOM）
     ⚠️ 必须用 rawDt：用被钳到 50ms 的 dt 记账，真实 10fps 会被显示成 20fps ——
     右下角这个数字是性能判断的依据，不能是安慰剂。 */
  acc += rawDt; frames++;
  if (acc >= 0.5){
    fps = Math.round(frames / acc);
    const info = renderer.info;
    /* 帧率自适应：把 stats 已算好的真实 fps 交给 QOS（软渲染下 QOS 自动免疫） */
    QOS.sample(fps);
    const q = QOS.state();
    /* ── 右下角这块文字：**操作提示给所有人，技术指标只给调试态**（2026-11-12）──
       老黄把项目发到 Cloudflare Pages 给朋友体验，截图里右下角挂着
       「fps / draw calls / triangles / geometries / textures」——那是给开发看的，
       普通访客看到只会觉得"这是半成品"。
       但整块删掉也不行：下面三行操作提示（复位视角 / 拖动缩放 / 双击聚焦）是**唯一**
       告诉用户"这个画面可以动"的常驻线索，删了更不知所措。
       判据复用 GARDEN_DEBUG（= isDebugSurface）：`?debug=1` / 被自动化驱动 / 本机打开
       （localhost 与 file://）时仍显示全量 —— 老黄本机调试体验一位不变；
       从公网访问 ⇒ 只留操作提示。
       ⚠️ 隐藏技术指标**不影响** QOS：QOS.sample(fps) 在上一行照常跑，
          只是不再把那一串数字写进 DOM。 */
    const techOnly = GARDEN_DEBUG
      ? `${fps} fps\n` +
        `draw calls  ${info.render.calls}\n` +
        `triangles   ${info.render.triangles.toLocaleString()}\n` +
        `geometries  ${info.memory.geometries}\n` +
        `textures    ${info.memory.textures}\n` +
        `${weatherTag()} · ${timeLabelNow()}${ENV_SEASON[ENV.season].label}\n` +
        `画质 ${q.mode === 'auto' ? '自动' : q.mode === 'high' ? '高' : q.mode === 'balanced' ? '均衡' : '性能'} · ${q.tierLabel}档 · ${q.ao ? 'GTAO' : '无 AO'} · 超采样 ${SUPERSAMPLE}x · QoS L${q.level}\n`
      : '';
    statsEl.textContent =
      techOnly +
      (guideTouchUI()
        /* 触屏档（2026-12-09 · polish15）：手机上既没滚轮也没右键，写桌面操作等于教人做不到的事。
           判据与引导文案同源（guideTouchUI 支持 ?touch=1/0 显式覆盖）。 */
        ? `单指拖动转视角 · 双指捏合推近拉远（可推到 1.6m）\n` +
          `双击任意物体＝聚焦到它 · 两指同向拖动＝平移（走到院角看细节）`
        : `按 0 复位视角 · 拖动旋转 / 滚轮缩放（可推到 1.6m）\n` +
          `双击任意物体＝聚焦到它 · 右键拖动＝平移（走到院角看细节）`);
    acc = 0; frames = 0;
  }

  /* 水面真折射（P2-5）：放在 composer.render() **之后** ——
     ① 阴影此时已按本帧更新过（折射 pass 关掉自动更新就不会每帧多重渲一张 6144² 阴影图，
        尤其在环境过渡期 needsUpdate 每帧都为 true）；
     ② 水面用的是**上一帧**的池底贴图 —— 鱼游得慢，一帧延迟肉眼无感。
     ⚠️ 在 composer 之前调会把 stats 的 draw call 记账顺序打乱（reset 在 composer 前）。
     矩阵同上（PERF.matrixOnce）：composer 前已算过，其间只有音景/统计文案，不动变换 ⇒ 不再全场重算。 */
  if (_mOnce) scene.matrixWorldAutoUpdate = false;
  try { renderRefraction(); }
  finally { if (_mOnce) scene.matrixWorldAutoUpdate = true; }
  _tickHover();
}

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
const WARM_STAGES = ['立屋架', '铺黛瓦', '叠山石', '引池水', '植花竹', '起烟云'];
const _warmRaf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

function collectWarmBuckets(){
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
const PRELOAD_SHARE = 45;   // 下载段占前 45%，暖编译占后 55%
const _ldTxt = () => document.querySelector('#loading .ld-text');
const _ldProg = () => document.querySelector('#loading .ld-prog');
const _ldNote = () => document.querySelector('#loading .ld-note');

/* 下载段：把 13-preload 的聚合进度画成 0→45%。
   采样合并由 preloadPhase 保证（≥250ms + 整数百分比去重），这里只负责渲染。
   ⚠️ silent（零等待分支）：不碰 DOM 任何一样 —— 让暖编译段从 45% 自己的第一桶起铺，
      避免"0 → 45 跳一下 → 45 → 51…"这种无信息量的抖动。
   ⚠️ 2026-12-11：silent 标记**在零等待分支里根本没被设上**（13-preload 第 460 行直接
      `return { settledEarly: true, promise: Promise.resolve(pre) }`，没有 `silent` 字段），
      所以这段 `if (a && a.silent) return` 在"零等待"路径上从来没生效过 —— 但也没有害处：
      零等待时 preloadPhase 根本不会调用 onTick，setPreloadUI 一次都不会被调。
      保留它只为防将来有人在零等待分支里补一次 onTick。 */
function setPreloadUI(a){
  if (a && a.silent) return;
  const prog = _ldProg();
  const pct = Math.min(PRELOAD_SHARE, Math.round(a.pct * PRELOAD_SHARE));
  if (prog) prog.style.width = pct + '%';
  const txt = _ldTxt();
  if (txt) txt.textContent = preloadDescribe(a);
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

/* 暖编译段：格式与文案**逐字不变**（loading-guard 依赖它）。done/total 仍是桶进度。 */
function setWarmUI(done, total){
  const txt = _ldTxt();
  const prog = _ldProg();
  const pct = Math.min(100, Math.round(PRELOAD_SHARE + (done / total) * (100 - PRELOAD_SHARE)));
  if (prog) prog.style.width = pct + '%';
  if (txt){
    const stage = WARM_STAGES[Math.min(WARM_STAGES.length - 1,
      Math.floor(done / total * WARM_STAGES.length))];
    txt.textContent = done >= total ? '即 将 开 园' : `营 造 中 · ${stage} ${pct}%`;
  }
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
const QWINDOW = 2500;                 // 淡入后可交互窗口
const QKEY = 'sg.basicEntered';        // localStorage 标记
const basicEntered = () => { try { return localStorage.getItem(QKEY) === '1'; } catch (e){ return false; } };
const markBasicEntered = () => { try { localStorage.setItem(QKEY, '1'); } catch (e){ /* 隐私模式 */ } };

let quickArmed = false, quickTimer = 0;
/* 武装：监听**第一次主动交互**。capture + passive 挂在 window 上，
   指针落在 loading 层任何子元素上都能收到。 */
function armQuickEntry(){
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

function showQuickEntry(){
  const btn = document.getElementById('ld-quick');
  /* 前提断言（铁律 4）：DOM 不在 / 已用过 / 已开园 => 什么都不做。
     尤其"已开园"：开园后再弹这个按钮是纯 bug（用户已拿到完整场景）。 */
  if (!btn || basicEntered()) return;
  if (document.getElementById('loading')?.classList.contains('done')) return;
  btn.hidden = false;
  void btn.offsetWidth;                       // 强制回流，保证 hidden->display 也吃到 transition
  btn.classList.add('show');
  clearTimeout(quickTimer);
  quickTimer = setTimeout(() => {
    btn.classList.remove('show');
    setTimeout(() => { btn.hidden = true; }, 400);
  }, QWINDOW);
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
function enterBasic(){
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
const PRECOMPILE = { runs: [] };
function renderableList(wantVisible){
  const out = [];
  const visChain = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };
  scene.traverse(o => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
    if (visChain(o) === wantVisible) out.push(o);
  });
  return out;
}
async function parallelPrecompile(label, list){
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

async function warmBoot(){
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
  if (PERF.warmPar){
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

function startAfterWarm(){
  finishRefreshProbe();                  // 加载页阶段的刷新率测量到此收口（主循环帧会被长帧/负载污染）
  animate();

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
      runDeferredBoot();
      /* 再让两帧渲完最后一批的编译，才收层（markBootDone 发信号时最后一帧还没渲染）。 */
      bootDonePromise.then(()=>{
        requestAnimationFrame(()=>{
          requestAnimationFrame(()=>{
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
            if (PERF.precompile){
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
            if (!VIEWER_OFF && introActive()) _afterIntroPending = true;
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
            _warmDone = true;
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

/* 暖机失败绝不允许拖死启动（加载页会永久卡住）：报警后按老路径直接进主循环 */
warmBoot().then(startAfterWarm, (err) => {
  console.warn('[暖机] 分帧编译失败，回退直接启动：', err);
  startAfterWarm();
});

// 供外部检查使用（smoke 测试与采集脚本都从这里驱动）
/* ⚠️ 名字带 __GARDEN_FULL：本块只是**构造**，最终挂到 window 上的是文件末尾那段
   GARDEN_DEBUG 分流（生产环境只挂只读快照）。不要在这里直接 window.__garden = ... */
const __GARDEN_FULL = { scene, camera, renderer, composer, controls, THREE, ENV, setEnv, settleEnv, applyEnv,
                  MAT,   // 材质表：门禁要按材质身份断言（如冬季紫藤花穗 count=0），别让探针靠启发式猜
                  WIND, PRECIP, AMBIENT, weatherAllowed, effectiveWeather, weatherMutexReason, resetCamera,
                  /* T0：装配完成信号（2026-09-23）。⚠️ bootDone 是 08-assemble 的 `let` 活绑定，
                     必须用 getter 函数读 —— 直接写 `bootDone` 会在建这个对象时把 false 定格，
                     探针就永远等不到"已完成"。bootDonePromise 可直接 await。 */
                  bootDone: () => bootDone, bootDonePromise,
                  /* 执行效率批（2026-11-26）：当前开关 + 并行预编记录（?warm=par / ?precompile=1 时才有条目） */
                  perfFlags: () => PERF, animLodState: () => ({ frame: _lodFrame, skips: _lodSkips }), actorFidgets: actorFidgetState, precompileState: () => PRECOMPILE.runs.slice(),
                  /* 循环内错误账本（2026-10-30）：单帧兜错后 pageerror 不再是可靠信号，
                     门禁断言"零报错"改看这里：`__garden.loopErrors().count === 0`。 */
                  loopErrors: () => ({ count: _loopErrCount, recent: _loopErrs.slice(-3) }),
                  health: healthSnapshot,   // B3（2026-11-29）运行时健康摘要，零网络
                  /* 上下文恢复协调者状态（2026-11-28 · context-restore-guard 读）：on=false 即 ?ctxrestore=0 旧接线 */
                  ctxRestoreState: () => ({ on: CTX_ON, ...CTX.state() }),
                  /* 反射按需更新（2026-09-24）：把"水面是否活跃"暴露给门禁 ——
                     门禁必须先**断言**这个前提（晴 + 无涟漪）才能测"观景态降频"，
                     否则测到的可能是"有涟漪/在下雨"下的满速（那是正确行为）。 */
                  waterBusy: () => HOOKS.waterBusy ? HOOKS.waterBusy() : false,
                  /* 门禁用：强制折射/反射每帧刷新（见上方 _waterBusyForce 的说明）。
                     只在调试面上挂 —— 生产只读快照里没有它，线上没人能从控制台改。 */
                  setWaterBusy: (v) => { _waterBusyForce = !!v; return _waterBusyForce; },
                  ripplesActive,
                  lastRippleAge: () => lastRippleAge,   // 供门禁/诊断读"距最近一次起涟漪多久"
                  /* 风的调度器（2026-09-18）：门禁要断言"风向真的是 16 档之一、风力真的是四档之一"，
                     以及"档位保持时长够久"。靠读 uniform 反推不出档位号，必须显式暴露。
                     ⚠️ updateWindDir / updateWindForce 也要暴露：软渲染下一帧 8.4s，
                     靠墙钟等 30 秒的换向间隔根本等不到（而且模拟时间只走真实的 1/20）——
                     探针必须能**手动步进**状态机（本项目既定范式）。 */
                  WIND_DIR, WIND_FORCE, FORCE_TIERS, DIR_N, DIR_STEP,
                  forceBand, windGain, updateWindDir, updateWindForce,
                  flyTo, gotoViewpoint, VIEWPOINTS, HERO_POS, lanternGroups,
                  /* 人物（2026-09-18）：门禁要读各角色服色与步态。**必须显式暴露**——
                     靠 traverse 猜对象会漏（灯笼那次就踩过"引用没暴露 → found:false"）。 */
                  figures, FIG_PALETTE, FIG_HAIR,
                  /* 人物显隐按住（2026-11-07）：festival-lanterns-guard 的"灯会 draw calls
                     增量"判据要求两态只差灯会层，而昼夜人物门控会让夜里的人物在一个态出现、
                     另一态消失（实测把增量从 +10 推到 +109）。true = 所有人一律隐藏，
                     探针量完自己置回 false。产品路径不碰它。 */
                  pinPeopleHidden: (v) => { HOOKS.pinPeopleHidden = !!v; },
                  GLB_LOTUS_STEM_H,          // 杆高设计常量（wind-audit 断言"杆顶盖住花底"，防花悬空）
                  koiGroup, swimTurtles, swimDucks, KOI_ORBITS, insidePond, POND_RADII, POND_PTS,
                  /* 电闪雷鸣（2026-09-30）：门禁要断言"闪电网格先出现、照亮随之"的时序、
                     flash 归零、非 thunder 天气零触发 —— 显式暴露（本项目范式：不靠 traverse 猜）。
                     lightningStrikeNow() = 下一次 tick 立刻打一条闪电（探针定时用）。 */
                  lightning: () => ({ on: LIGHTNING.on, flash: LIGHTNING.flash, strikes: LIGHTNING.strikes,
                                      boltT: LIGHTNING.boltT, lastThunder: LIGHTNING.lastThunder,
                                      next: LIGHTNING.next, active: ENV.weather === 'thunder',
                                      boltVisible: !!(LIGHTNING._group && LIGHTNING._group.visible
                                                      && LIGHTNING._bolt && LIGHTNING._bolt.visible),
                                      skyFlash: skyMesh.material.uniforms.uFlash.value }),
                  setLightning: (v) => { LIGHTNING.on = !!v; },
                  /* 把闪电事件时钟按住在某个 tau 秒（null = 放行）：探针定格峰值帧用。
                     见 12-env 的 LIGHTNING.hold —— 必须是产品侧开关，页内重调 tick 无效。 */
                  setLightningHold: (t) => { LIGHTNING.hold = (t === null || t === undefined) ? null : +t; },
                  lightningStrikeNow,
                  thunderState: () => Snd.thunder(),
                  sndThunderNow: (sx, sz) => Snd.thunderNow(sx, sz),   // 批次 #27：按给定落点立刻打一声
                  perchingDragonflies, perchingAnchors, updatePerchingDragonflies,
                  /* 游弋蜻蜓（2026-10-02）：legibility-guard 要"整组一句柄可整体隐藏"地量
                     它在默认机位的像素贡献 —— 停栖的那组早已暴露，游弋的这组漏了
                     （探针 [..G.dragonflies] 直接 not iterable）。 */
                  dragonflies,
                  /* 大雁/小鸟（2026-09-30）：门禁要按季节数雁、按行为看小鸟，必须**显式暴露**
                     —— 靠 traverse 猜不到（体/翅都是无名的 Group）。 */
                  geese, GOOSE, smallBirds, smallBirdMeshRef,
                  perchShow: () => perchShowOK, PERCH_LIFT,
                  camFly: () => CAM_FLY.on,
                  camFlyState: () => ({ on: CAM_FLY.on, owner: CAM_FLY.owner, t: CAM_FLY.t, dur: CAM_FLY.dur }),
                  /* 本次飞行落位后要恢复的 OrbitControls 最小半径。暴露给门禁做**确定性**断言：
                     "gotoViewpoint 是否真的把机位自带的 minDist 交给了 flyTo" —— 这条一旦断，
                     近观机位会被静默弹回 9m（方位正确、行程走完、不报错，只有量落位距离才看得见）。 */
                  camFlyMinDist: () => CAM_FLY.minDist,
                  /* 阴影（2026-09-18）：门禁要断言「阴影视体真的罩住了园子」——
                     这是"阴影静默失效"类缺陷（盒外的地不做阴影测试 → 影子被切成一条亮缝，
                     不报错、不崩、只有量盒边界才看得见）。暴露量不是布尔值而是拟合结果。 */
                  fitShadowCamera, refreshCasterBox, casterBox,
                  shadowFit: () => sun.userData.fitInfo,
                  shadowCam: () => { const c = sun.shadow.camera;
                    return { left:c.left, right:c.right, top:c.top, bottom:c.bottom, near:c.near, far:c.far }; },
                  shadowCamObj: () => sun.shadow.camera,
                  sunLight: () => sun,
                  /* 湿地：门禁要断言"湿 ≠ 变成金属镜面"。给的是逐材质的干/湿对照，
                     不是布尔值 —— 判据（湿度提升幅度）得在探针里算。 */
                  wetMats: () => WET_MATS.map(m => ({ name: m.name || m.uuid.slice(0, 6),
                    rough: +m.roughness.toFixed(4), dryRough: m.userData.dryRough,
                    metal: +m.metalness.toFixed(4), dryMetal: m.userData.dryMetal })),
                  wetNow: () => wetApplied,
                  tourStart, tourStop, tourPlan, horseLifeState, horseLifeDebug, actorState, actorWalk, actorStep, actorPose,
                  actorRig, actorTune, actorVisit,
                  /* 马车版到访（2026-10-23）：探针要能读车/辕马状态、并手动摆位做 A/B */
                  stableTravel, travelCarriagePlace, travelCarriagePark, travelCarriageVisible, travelCarriageTied,
                  tourState: () => ({ on: TOUR.on, idx: TOUR.idx }),
                  tourCaption: () => { const el = captionEl(); return el ? el.querySelector('b').textContent : ''; },
                  /* 演示动线（2026-12-10 · `?demo=1`）：门禁/控制台要能读当前第几站、能起停。
                     与巡游分开暴露 —— 两套状态机各自独立（见 08d 的 DEMO_STEPS 注释）。 */
                  demoState: () => ({ on: DEMO.on, idx: DEMO.idx, total: DEMO_STEPS.length,
                                      title: DEMO.on ? (DEMO_STEPS[DEMO.idx] || {}).title || '' : '',
                                      waiting: !!DEMO.pending }),
                  demoStart, demoStop, demoToggle,
                  demoRevealSet: setRevealStage,
                  demoFrameState: () => !!(_frameEl && _frameEl.classList.contains('show')),
                  /* 园签（polish22）：yuanqian-guard 读挂没挂、代理是否都找得到原按钮，并能开指定卡 */
                  yuanqianState, yuanqianOpen,
                  qosState: () => QOS.state(), setQos: (lv) => QOS.apply(lv),
                  qualityState: () => QOS.state(), setQualityMode: (m) => QOS.setMode(m),
                  qosSample: (fps) => QOS.sample(fps),
                  /* polish20：锁档门的正例臂要真跑自适应 —— 只在调试面（__garden 本身就只在调试面暴露）。 */
                  qosFlush: () => QOS.flush(), qosLiftImmune: (v) => QOS.liftImmune(v),
                  hidden: () => pageHidden, gpuName: GPU_NAME, softwareGL: SOFTWARE_GL,
                  /* 固定步长仿真（2026-09-25）：门禁要在**低帧率**下验证“仿真速度不膨胀”，
                     但无头浏览器很难稳定造出 20fps ⇒ 暴露纯函数让它直接按指定 dt 步进。 */
                  simClock: () => simTime, stepSim, windClockNow: () => windClock,
                  simState: () => ({ simTime, steps: simSteps, perStep: FIXED_STEP_POLICY.perStep, accum: simAccum, fixed: FIXED_DT, maxSteps: MAX_STEPS,
                                      snap: FIXED_STEP.snap, maxFrame: FIXED_STEP.maxFrame, dropped: simDropped }),
                  /* 涟漪容量：门禁要断言"暴雨+密集点击+鱼跃"不抢不到槽（2026-09-25 由 20 提到 64） */
                  rippleCapacity,
                  /* 渐进超采样（2026-09-26）：门禁要断言"静止升档/一动回落/性能档不上探/
                     QOS 降档后停手"，这些都不能靠像素差看出来，只能读状态。
                     ⚠️ aaSetEnabled 是**作者/环境开关**，不是"解除免疫"：QOS_IMMUNE 下调
                     setEnabled(true) 依然不升档（见 AA.setEnabled 注释）。 */
                  aaState: () => AA.state(), aaSetStep: (s) => AA.setStep(s),
                  aaSetEnabled: (v) => AA.setEnabled(v), aaEnabled: () => AA.state().allowed,
                  setGradeSoftenConfig: (c) => setGradeSoftenConfig(c),  gradeSoftenState: () => gradeSoftenState(),
                  /* PMREM 四时段缓存：门禁要断言"切时段时反射色变了但只烘一次" */
                  envBakeState,
                  probeDriven: PROBE_DRIVEN, qosImmune: QOS_IMMUNE,
                  queuePostcard, postcardData, toggleSound, sndState: () => Snd.on,
                  /* 长曝光明信片：门禁要能触发并量 uStarRot 是否归零（叠完忘复位=星星天天靠它转） */
                  longExposure: queueLongExposurePostcard, longExposureData,
                  postcardSeasons: takeSeasonsPostcard, postcardSeasonsData: seasonsPostcardData,
                  lxpConfig: () => PC.lxpConfig(), lxpStarRot: () => skyMesh.material.uniforms.uStarRot.value,
                  /* 音景（2026-09-19）：门禁要能读**分层计划**（纯函数，不依赖真的出声）
                     和**真实节点电平**（判"接上了"）。只给 sndState 一个布尔值守不住
                     "该响的时候没响"这类全静默失效。 */
                  sndPlan: (p) => Snd.plan(p || ENV.cur), sndLevels: () => Snd.levels(),
                  sndFootsteps: () => Snd.footsteps(), sndFootSplashes: () => Snd.footSplashes(),
                  /* 天气余韵 / 空气含水量（2026-11-24 · 批次 2）：surface() 读当前有效湿度 / 两档积雪 / 空气系数；
                     aftermath(true) 让 setEnv（api 路径）也带余韵 —— 默认关，门禁要的是各天气的稳态。 */
                  surface: () => surfaceState(), aftermath: (on) => setAftermathApi(on),
                  linger: () => ({ ...ENV.linger, hold: ENV.lingerHold, api: ENV.lingerApi }),
                  /* 余韵冻结（门禁自检开关，setLightningHold 同款）：true = tickLinger 跳过推进。
                     只给 afterrain-guard 的"连渲两次"自检用 —— 余韵活着时前后两帧本来就该不一样。 */
                  setLingerFreeze: (v) => { ENV.lingerFreeze = !!v; },
                  sndPondProximity: () => Snd.pondProximity(),
                  sndPondPan: () => Snd.pondPan(),   // 批次 #24：水声当前左右（-1 全左 / +1 全右）
                  sndCtxState: () => Snd.ctxState(), sndBirds: () => Snd.species(),
                  sndChimes: () => Snd.chimes(),
                  sndChimeNow: () => Snd.chimeNow(),   // 批次 #26：门禁立刻敲一声
                  sndChimePan: () => Snd.chimePan(),   // 批次 #26：最近一声风铃的左右
                  /* 叶鼓声源（2026-12-07 · 花圃粉墙芭蕉纳入）：表 / 某处会选哪丛 / 立刻敲一记 / 最近一记的源与左右 / 计数 */
                  sndDrumSources: () => Snd.drumSources(), sndDrumSourceAt: (x, z) => Snd.drumSourceAt(x, z),
                  sndDrumNow: (k) => Snd.drumNow(k), sndDrumSpot: () => Snd.drumSpot(),
                  sndDrumPan: () => Snd.drumPan(), sndDrums: () => Snd.drums(),
                  sndPlops: () => Snd.plops(), sndPlopsByKind: () => Snd.plopsByKind(),
                  sndPlopPan: () => Snd.plopPan(),   // 批次 #25：最近一记点水声的左右
                  sndFrogPan: () => Snd.frogPan(),   // 批次 #27：蛙声当前左右（贴池岸）
                  sndThunderPan: () => Snd.thunderPan(),   // 批次 #27：最近一声雷的左右
                  sndVolume: () => Snd.volume, sndSetVolume: (v) => Snd.setVolume(v),
                  /* 首次引导（2026-09-19）：门禁要能读步序、翻页、收起，并验"非模态 + 首次交互即消失" */
                  guideState: () => ({ on: GUIDE.on, i: GUIDE.i, steps: GUIDE_STEPS.length }),
                  guideStart, guideNext, guideStop,
                  /* 水面真折射（P2-5）：门禁要能把折射贴图读出来验证「鱼真的被渲进了池底贴图、
                     且 UV 映射方向没反」—— 这两件事都只能靠读像素，状态/几何都看不出来。 */
                  refractInfo, refractRT: () => refractInfo().on ? getRefractRT() : null,
                  /* 晴午水面太阳波光（2026-09-21）：门禁/样张要能断言「正午晴天 uSunVis>0、
                     晨昏/夜/雨=0」—— 这是"白天水面白刺一片"静默缺陷的量测通道。 */
                  sunVisWater: () => (waterSurface && waterSurface.material.uniforms.uSunVis)
                                        ? waterSurface.material.uniforms.uSunVis.value : null,
                  REEL, toggleReel,   // 时光流转：门禁要能开关并读 hour 推进量
                  /* 开场运镜（2026-09-20）：门禁要能强制播/中途取消/读状态。
                     只给 active 一个布尔值守不住"飞到一半停了""落位没恢复 minDistance"——
                     intro-guard 要读段号/进度，并比对落位点与 VIEWPOINTS 的 overview 是否一致。 */
                  introStart, introCancel, introActive,
                  introState: () => ({ on: INTRO.on, seg: INTRO.seg, t: INTRO.t }),
                  camMinDist: () => CAM_MIN_DIST,
                  /* 水位（2026-10-04）：水禽门禁要判"整圈都贴着水面线"（浮空/沉底都读得出）——
                     探针拿不到 CFG（不是每个门都该去 import 一次配置），
                     按本项目范式在这里显式暴露真值，别让探针去猜。 */
                  waterY: () => CFG.water,
                  /* 偶得随机景色：门禁要能抽取并读回三轴结果；TIME_ANCHORS 用于验 hour 的 ±0.6h 抖动幅度 */
                  randomScene: () => HOOKS.randomScene(),
                  TIME_ANCHORS,
                  /* 丁达尔体积光（2026-09-21）：形态退化（球形弥散团 → 向下聚光锥）不报错、不崩，
                     只有读几何类型才拦得住；setLampVol 是阳性对照用的"只改 uLamp"后门。 */
                  lampVolState, setLampVol,
                  /* 氛围粒子：门禁断言"夏夜晴有萤火 / 暴雨有镜前雨" */
                  fireflyOpacity: () => fireflies.material.uniforms.uOpacity.value,
                  moteOpacity: () => fireflies.material.uniforms.uMoteOpacity.value,
                  lensLevel: () => lensWeather.level(),
                  clickRippleLast: () => lastClickRipple,
                  /* 涟漪声（批次 #22）：门禁要能按 kind/strength 三类分别触发一次，
                     验「点击有投石声、拖拽轻、鱼跃中、雨滴不叠声」。走**同一个** spawnRipple 入口，
                     不另开后门 —— 这样测的就是玩家真实经过的那条链路。 */
                  spawnRipple,
                  /* 拖拽划水（2026-11-10）：门禁断言"按住拖过水面会留下水痕" */
                  dragRippleLast: () => lastDragRipple,
                  /* 荷叶水珠（2026-11-10）：门禁断言"雨后叶盘上有水珠、会滚到盘沿落下" */
                  lotusDrops: () => LOTUS_DROPS,
                  /* 投喂（计划书 Phase 3 第 6 项）：门禁要断言"饵落水 / 鱼转向 / 不游上岸 /
                     散后归队"。**必须显式暴露** —— 靠 traverse 猜对象会漏（灯笼那次踩过）。 */
                  dropBait, baitsActive, BAITS,
                  /* 锦鲤跃水节奏（2026-09-26）：门禁要断言"破水事件频率落在水位内"，
                     并做**负例自检**（把 spread 改回旧的 18 ⇒ 频率必须飙红）。
                     **必须显式暴露权威开关**（铁律 3）—— 探针里改 f.userData.riseAt 会被
                     下一帧 11-loop 的自增覆盖，冻不住。 */
                  setKoiBreachConfig, koiBreachConfig,
                  /* 泳龟尾迹间隔（D2）：与锦鲤同套路，权威开关供门禁做负例自检。 */
                  setTurtleWake, turtleWakeConfig, resetTurtleWakeStats,
                  /* ── 资产预载（2026-09-27 · 高精资产批次）────────────────────────
                     探针要断言的是**"进度不撒谎"**：相邻两次更新间隔 ≥ coalesceMs、
                     只在整数百分比变化时更新、进度单调不减。必须在**页内**读，
                     所以把聚合状态与两个权威开关（配置 + 强制重置）一并暴露。
                     ⚠️ preloadReset 是权威开关而不是"再调一次产品函数"——
                        13-preload 的 items 是模块级 Map，在页内调 settle/report
                        只会被后续真实事件覆盖（项目老教训：探针自己骗自己）。 */
                  preloadState: () => ({
                    ...preloadAggregate(), degraded: degradedList(),
                    notice: slowNotice(), manifest: PRELOAD_MANIFEST,
                    totalBytes: PRELOAD_TOTAL_BYTES, offlineUrl: OFFLINE_URL,
                  }),
                  setPreloadConfig, preloadConfig,
                  /* 上元灯会（计划书 Phase 3 第 7 项）：门禁要断言"河灯/灯串的实例数与落点、
                     真光源没被加多、避开桥/汀步/立峰"—— 显式暴露，不靠 traverse 猜。
                     tickFestival 暴露是为了门禁做**负例自检**（冻结 t ⇒ 河灯不动 ⇒ 漂移判据必须报红）。 */
                  toggleFestival, festivalState, tickFestival, setFestivalFreeze,
                  /* 春节烟花（2026-10-05 · 冬季限定）：门禁要断言"冬季夜里有花 / 别的季节或
                     白天没有"、以及"绽放真的把庭院照亮了"，并要能**强制开关**做对照
                     ⇒ 显式暴露状态 + 产品侧权威开关（不在探针里重调产品函数）。 */
                  fireworksState, setFireworksForce, fireworksFinaleNow,
                  /* 流星雨（2026-10-10 · 四季 + 晴朗夜间）：门禁要断言"白天/雨雪雾没有、夜晴有、
                     四季都有、辐射点随季节变、且真的画进像素" ⇒ 同样显式暴露状态 + 权威开关。 */
                  meteorState, setMeteorsForce,
                  /* 金刚鹦鹉作息 + 动作（2026-10-05）：门禁要断言"夜里/雨雪天不在、
                     白天在、且栖停时有动作"，靠 traverse 猜不可判 ⇒ 显式暴露状态。 */
                  macawState, macawSpots, macawWantPerch,
                  /* 竹帘升降（2026-10-05）：门禁要断言"按钮按下后帘条真的变短、卷捆跟着走"。 */
                  blindState: () => ({ rolled: blindsRolled(), r: blindsRoll() }),
                  setBlindsRoll,
                  /* 四季自动演示：专项门禁用加速参数跑完整顺序，用户默认仍为 7s 飞行 + 3.5s 停留。 */
                  startSeasonDemo, stopSeasonDemo, toggleSeasonDemo, seasonDemoState, seasonDemoCaption,
                  /* 跟随真实节令（2026-12-07）：realSeason() 读节气 / 候 / 季节 / doy；setRealSeason(true|false) 开关（会写 localStorage）。 */
                  realSeason: realSeasonState, setRealSeason,
                  /* 高度雾总闸（2026-09-26）：uEnabled 是 pass 自己的 uniform、**刻意没进**
                     HFOG 共享表（它是"要不要开这层"、不是雾的形状参数）。不显式暴露的话，
                     门禁与诊断只能伸手去抠 heightFogPass 内部 —— 而抠 pass 正是本项目反对的
                     做法：探针里重调会被下一帧的参数覆盖。 */
                  setHFogEnabled };

/* ── 生产环境收起调试接口（2026-10-30 · 架构收口）────────────────────────────
   `__garden` 现在挂着 100+ 个内部对象（scene / 材质表 / 导演状态 / 各种 setXxx 后门），
   它是**门禁与诊断的唯一驱动面**，不能删 —— 84 道浏览器门都靠它。但它也是：
     · 每个访问者都能在控制台改场景状态（含 setKoiBreachConfig 这类权威开关）；
     · 一个把内部实现暴露成事实标准的 API 面（改内部就得改它，谁都不敢动）。
   所以按"是不是在被人驱动"分流：
     · **在**被驱动（`navigator.webdriver` / `?debug=1` / localhost）⇒ 全量暴露，行为一位不变；
     · **不在** ⇒ 只留**只读快照**：版本号 + bootDone + loopErrors。够用户报障时说
       "它卡在营造中，loopErrors 有 3 条"，够不着任何改状态的后门。
   ⚠️ 判据用 `navigator.webdriver`（直接信号），不用 UA 猜 —— 与 QOS 免疫判据同一个理由
      （见 02-scene 的 PROBE_DRIVEN 注释：代理判据会随环境变化失效）。
   ⚠️ 本机 `file://` 打开时 `location.hostname` 为空，算 localhost —— 老黄本机始终全量。 */
const GARDEN_DEBUG = isDebugSurface({
  search: (() => { try { return location.search; } catch { return ''; } })(),
  webdriver: (() => { try { return navigator.webdriver === true; } catch { return false; } })(),
  hostname: (() => { try { return location.hostname; } catch { return ''; } })(),
});
if (GARDEN_DEBUG){
  window.__garden = __GARDEN_FULL;
} else {
  /* 只读快照：**每次读都现算**（getter），不是建对象时定格。
     `bootDone` 尤其必须这样 —— 它是个 `let` 活绑定，定格成 false 会让外部的
     "等它变 true"永远等不到（教训见 __GARDEN_FULL 里那段同名注释）。 */
  window.__garden = Object.freeze({
    version: 'suzhou-garden',
    bootDone: () => bootDone,
    bootDonePromise,
    loopErrors: () => ({ count: _loopErrCount, recent: _loopErrs.slice(-3) }),
    health: healthSnapshot,   // B3（2026-11-29）只读：启动分段 / 帧时间分位 / 长任务 / GL 丢失 / 错误计数
  });
  /* 让控制台里的探索者知道去哪找：不是错误，是一行提示 */
  console.info('[园林] 已开园。调试接口在生产模式下收起；本机打开或加 ?debug=1 可用。');
}

/* ══ 真机一键自测（2026-11-29 · polish5）：`?selftest=1[&min=N]` ══
   不带参数时只有这一次正则判断，src/00e-selftest.js **不加载**（动态 import）⇒ 零开销。
   拿的是 __GARDEN_FULL（生产只读快照里没有 setEnv / gotoViewpoint），但不挂到 window 上 ——
   自测不改变"生产模式收起调试接口"的口径。等 bootDonePromise 再开跑，免得把装配期算进帧时间。 */
{
  const _stSearch = (() => { try { return location.search; } catch { return ''; } })();
  if (/[?&]selftest=1(?:&|#|$)/.test(_stSearch)){
    bootDonePromise
      .then(() => import('./00e-selftest.js'))
      .then(m => { window.__selftest = m.startSelftest(__GARDEN_FULL, { search: _stSearch }); })
      .catch(e => console.warn('[selftest] 启动失败', e));
  }
}

/* ══ 首次引导（P2-7）══
   三步：转视角 → 换天时 → 巡游/留影。只在**第一次**进来时出现（localStorage 记账）。
   两条硬约束（都是被门禁逼出来的，别改）：
   ① **非模态**：容器 pointer-events:none，只有气泡自己接管点击 —— 否则挡住画布或
      挡住 #env 的按钮，pageerror-guard / smoke 的真实点击会直接超时。
   ② **首次交互即消失**：任何 pointerdown / wheel / keydown（落在 #guide 之外的）都收起。
      用户已经会用了就别再教，顺带保证引导层**不可能**卡在探针的点击路径上。
   ⚠️ 气泡的按钮刻意**不放进 #env**：smoke 的「aria-pressed 齐全 / 触控命中区 ≥44px」
      只查 `#env button`，放进去会立刻红。 */
/* polish14 · 小白视角总开关：?viewer=0 一键退回 polish13 的口径（文案 / 引导时机 / 邀请 toast 全部还原）。
   polish15 起判据统一在 00c-ux（VIEWER_OFF），这里只保留本地名以免动到下面大量引用。 */
const VIEWER_OFF = VIEWER_OFF_SHARED;
/* V3：引导三步改白话。为什么：小白读不懂「1.6m」「四根轴」这种工程口吻；
   触屏上没有鼠标，所以 textTouch 里绝不出现「右键」。旧文案原样留作 GUIDE_STEPS_OLD 给逃生口用。 */
const GUIDE_STEPS_NEW = [
  { sel:null,                   title:'壹 · 转一转',   text:'拖一拖转视角，滚轮推近拉远；双击某个东西，镜头就对准它；右键拖动可以平移。',
    textTouch:'拖一拖转视角，双指捏合推近拉远；双击某个东西，镜头就对准它。' },
  { sel:'#env .drawer-toggle',  title:'贰 · 换天时',   text:'点这里打开「游园设置」：换个时辰、季节、天气，园子跟着变。',
    textTouch:'点左下角写着「游园设置」的方印：换个时辰、季节、天气，园子跟着变。' },   // 必须含"方印"：mobile-panel-guard 断言触屏文案指明点哪里
  { sel:'button[data-act="tour"]', title:'叁 · 有人带', text:'点「巡游」，有人带你走一圈；「明信片」把这一刻存成一张画。',
    textTouch:'点开左下的方印，再点「巡游」，有人带你走一圈；「明信片」把这一刻存成一张画。' },
];
const GUIDE_STEPS_OLD = [
  { sel:null,                   title:'壹 · 转一转',   text:'按住画布拖动，绕着园子转；滚轮推近拉远（能一路推到 1.6m 看细节）；双击某个东西＝把镜头对准它；右键拖动＝平移，走到院角去。',
    textTouch:'单指拖动绕着园子转；两指捏合推近拉远（能一路推到 1.6m 看细节）；双击某个东西＝把镜头对准它；两指拖动＝平移，走到院角去。' },
  { sel:'#env .drawer-toggle',  title:'贰 · 换天时',   text:'这里展开四根轴：时段 / 季节 / 天气 / 时辰 —— 随便换，园子跟着变。',
    textTouch:'点一下左下角这枚方印，四根轴（时段 / 季节 / 天气 / 时辰）就在它上面展开 —— 随便换，园子跟着变。' },
  { sel:'button[data-act="tour"]', title:'叁 · 有人带', text:'「巡游」自动带你逛一圈并讲解；「明信片」把这一刻存成一张画。',
    textTouch:'点开左下的方印，面板里除了四根轴，还有「巡游」和「明信片」：一个带你逛一圈并讲解，一个把这一刻存成一张画。' },
];
const GUIDE_STEPS = VIEWER_OFF ? GUIDE_STEPS_OLD : GUIDE_STEPS_NEW;
/* V2/V4：开场运镜在播时先记一笔，等它结束（走完或被打断，两者最终都是 INTRO.on→false）再弹。
   为什么：原来引导和 5.4s 运镜同时出现，用户一边看飞行一边被要求读字，两头都没看进去。 */
let _afterIntroPending = false;
const POOL_INVITE_KEY = 'garden.poolInvite.v1';
function poolInviteOnce(){
  /* V4：只邀请一次（localStorage 记账）；自动化下不弹 —— feedback-guard 等门禁会数 toast，别给它们添噪声。
     `?hint=1` 强制放行（polish15），让这条也能被自动覆盖。 */
  if (VIEWER_OFF || (PROBE_DRIVEN && !HINT_FORCE)) return;
  try { if (localStorage.getItem(POOL_INVITE_KEY) === '1') return; localStorage.setItem(POOL_INVITE_KEY, '1'); } catch { return; }
  HOOKS.feedback?.('点一下池水试试', 'hint');
}
function afterIntroTick(){
  if (!_afterIntroPending || introActive()) return;
  _afterIntroPending = false;
  guideMaybeAuto();
  poolInviteOnce();
}
const GUIDE_KEY = 'garden.guided.v1';
/* ?guide=1 强制弹出：给门禁（以及想预览引导的人）一条绕过"自动化下不自动弹"的路。
   没有它，guide-guard 就只能测 `guideStart()`，测不到真实用户会走的那条自动弹路径。 */
const GUIDE_FORCE = (() => { try { return /[?&]guide=1/.test(location.search); } catch { return false; } })();
const GUIDE = { on:false, i:0, shownAt:0 };   // shownAt：本轮引导出现的时刻（静置期用，见 bindGuide）
/* ── 引导要不要按"触控口径"说话/动手？ ──
   判据与 CSS 那条窄屏/触控媒体查询**同一条件**（单一真值来源）：面板在
   `(max-width:768px)` 或 `(hover:none)` 时走的是"手机版式"（见 index.html 同名媒体查询），
   ⚠️ 2026-10-12：index.html 两条窄屏 @media 的断点由 520 抬到 768（补的是 521~767px 且
      hover:hover 那一带 —— 旧断点下该带落回桌面版式、按钮约 28px）。本表达式是那条媒体
      查询的**复制品**，必须同源同值，见 index.html:473-480 与 README:672。
   引导的文案与"要不要替用户把面板推开"必须按同一口径决定，否则手机上会出现
   "引导按桌面逻辑把面板推出来"这种自相矛盾。
   `?touch=1 / ?touch=0` 是本项目探针惯例的显式覆盖（同 ?guide=1 / ?tier=）。 */
function guideTouchUI(){
  try {
    if (/[?&]touch=1/.test(location.search)) return true;
    if (/[?&]touch=0/.test(location.search)) return false;
  } catch { /* 少见的 location 不可读，按媒体查询走 */ }
  try { return matchMedia('(max-width:768px), (hover:none)').matches; } catch { return false; }
}
function guideEl(){ return document.getElementById('guide'); }
function guideRender(){
  const el = guideEl(); if (!el) return;
  const step = GUIDE_STEPS[GUIDE.i]; if (!step) return;
  const ring = el.querySelector('.g-ring'), bub = el.querySelector('.g-bubble');
  const touchUI = guideTouchUI();
  /* 目标是抽屉里的按钮（如「巡游」）时，收起状态量不到矩形、光环会画在 0,0 ⇒ 必须先把面板打开。
     ⚠️ 但**触屏档不许代开**（老黄 2026-10-07："入场功能选项卡不要马上显示，点击那个小按钮
     再出现"）：手机上替用户推开一整块面板既挡掉半个画面，又抢走了他"点开"的动作 ——
     实测引导走到第 3 步时手机/平板上的面板就是这么自己弹出来的。
     所以触屏改把光环打在方印上、文案也改成"点这里"，让用户自己点；
     桌面（有鼠标）保持代开 —— 鼠标本来就是"指哪打哪"，那一步只有代开才量得到按钮矩形。 */
  let sel = step.sel;
  if (step.sel && step.sel.indexOf('data-act') >= 0){
    if (touchUI){
      sel = '#env .drawer-toggle';
    } else {
      const env = document.getElementById('env');
      if (env && !env.classList.contains('expanded')){
        const t = env.querySelector('.drawer-toggle');
        /* 走**真实点击**而不是 classList.add：抽屉的 setOpen 会把 aria-expanded 一起写上，
           直接改类会让"屏幕阅读器听到的"和"眼睛看到的"不一致（本门有一条判据守它）。 */
        if (t) t.click();
      }
    }
  }
  let r = null;
  if (sel){
    const t = document.querySelector(sel);
    if (t){ const b = t.getBoundingClientRect(); r = { left:b.left, top:b.top, width:b.width, height:b.height }; }
  }
  /* 量不到（元素隐藏 / 窄屏折叠）就退化成画布中心的圆，别画出一个 0×0 的光环 */
  if (r && r.width < 4) r = null;
  if (!r){ const w = 160; r = { left:innerWidth/2 - w/2, top:innerHeight/2 - w/2, width:w, height:w }; }
  const pad = 10;
  ring.style.left   = (r.left - pad) + 'px';
  ring.style.top    = (r.top  - pad) + 'px';
  ring.style.width  = (r.width  + pad * 2) + 'px';
  ring.style.height = (r.height + pad * 2) + 'px';
  /* 气泡放在**环的反侧**：三个目标的环都在屏幕下半部（或正中），气泡就一律去顶部，
     绝不压住左下角的 #env 锚点 —— 那正是探针第一个要点的元素。 */
  const upper = (r.top + r.height / 2) < innerHeight * 0.42;
  /* 2026-12-02 安全区：刘海 / 手势条机型上气泡不贴进去；无安全区时 max() 取 16px，与原值相同。 */
  bub.style.top    = upper ? 'auto' : 'max(16px, calc(env(safe-area-inset-top, 0px) + 8px))';
  bub.style.bottom = upper ? 'max(16px, calc(env(safe-area-inset-bottom, 0px) + 8px))' : 'auto';
  bub.querySelector('b').textContent = step.title;
  /* 触屏档用 textTouch：触屏只有"点"这一条路，所以文案得说"点一下方印"；
     桌面档保留默认文案（滚轮 / 拖动那些说法在触屏上是错的）。 */
  bub.querySelector('span').textContent =
    (touchUI && step.textTouch) ? step.textTouch : step.text;
  const next = bub.querySelector('button[data-g="next"]');
  next.textContent = GUIDE.i === GUIDE_STEPS.length - 1 ? '知道了' : '下一步';
  const dots = bub.querySelector('.g-dots');
  dots.innerHTML = '';
  for (let k = 0; k < GUIDE_STEPS.length; k++){
    const i = document.createElement('i');
    if (k === GUIDE.i) i.className = 'on';
    dots.appendChild(i);
  }
}
function guideStart(){
  const el = guideEl(); if (!el) return false;
  GUIDE.on = true; GUIDE.i = 0;
  GUIDE.shownAt = performance.now();   // 静置期起点（见 bindGuide 的 dismiss）
  el.classList.add('on');
  guideRender();
  return true;
}
function guideNext(){
  GUIDE.i++;
  if (GUIDE.i >= GUIDE_STEPS.length){ guideStop(); return false; }
  guideRender();
  return true;
}
function guideStop(){
  const el = guideEl(); if (!el) return false;
  GUIDE.on = false;
  el.classList.remove('on');
  try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* 隐私模式下写不了，静默 */ }
  return false;
}
function guideMaybeAuto(){
  /* ⚠️ 被自动化驱动时**不自动弹**（与 QOS 免疫同一条判据：`navigator.webdriver`）。
     这不是为了迁就测试 —— 气泡是固定压在画面上的一块深色面板，mist-guard /
     lamp-guard / reel-guard 这些**量像素**的门禁会把它当成画面的一部分采进去
     （实测：mist-guard 的 x=590 那一列正好落在气泡里，山−天从 −6.86 变 +23.27，假红）。
     引导本身仍可用：`guideStart()` / 三步翻页 / 收起全部照常，guide-guard 就走这条路。
     ⚠️ `?guide=1` 是唯一例外：门禁靠它验"真·自动弹"那条路径（见 GUIDE_FORCE）。 */
  if (PROBE_DRIVEN && !GUIDE_FORCE) return false;
  let done = false;
  try { done = localStorage.getItem(GUIDE_KEY) === '1'; } catch { /* 读不了就当没看过 */ }
  if (!done) guideStart();
  return GUIDE.on;
}
(function bindGuide(){
  const el = guideEl(); if (!el) return;
  const bub = el.querySelector('.g-bubble');
  bub.addEventListener('click', (e)=>{
    const b = e.target.closest('button[data-g]');
    if (!b) return;
    if (b.dataset.g === 'skip') guideStop(); else guideNext();
  });
  /* 首次交互即消失。⚠️ 落在气泡上的交互不算 —— 否则点「下一步」会自己把自己关掉。
     ⚠️⚠️ 2026-11-12 加"静置期"（GUIDE_HOLD_MS）：老黄把项目发朋友体验时反馈
     "加载完不知所措" —— 根因是这条 dismiss 监听的是 capture 阶段的 pointerdown：
     用户**任何**点击（哪怕只是想拖一下画面看看）都会当场把引导关掉，
     而他还没读到第一句在讲什么。引导一旦关掉就写 localStorage，之后再也不弹。
     这不是"用户已经会用了"，是"用户还没开始看就被拿走了"。
     现在的口径：引导出现后 **2.5 秒内**的交互不关闭它（让第一句至少被看见），
     2.5 秒之后恢复"首次交互即消失"（该行为是原来明确设计过的，不改）。
     点气泡上的「跳过 / 下一步」不受静置期限制 —— 那是用户的主动选择。
     ⚠️ 静置期只影响"关不关"，**不影响**底下画布的拖动：引导容器是
        pointer-events:none，只有气泡自己接管点击，所以这 2.5 秒里用户照样能转视角。 */
  const GUIDE_HOLD_MS = 2500;
  const dismiss = (e)=>{
    if (!GUIDE.on) return;
    if (e.target && e.target.closest && e.target.closest('#guide')) return;   // 气泡上不算
    /* 静置期：从**这一轮引导出现**算起不足 GUIDE_HOLD_MS 时不关。
       ⚠️ 用 GUIDE.shownAt（在 guideStart 里写）而不是在这里劫持 guideStart ——
          guideStart 在 2115 行就被拷进 __GARDEN_FULL 暴露给门禁了，
          在这里重赋值只会改到本地名，门禁拿到的仍是原函数，两边行为不一致。 */
    if (performance.now() - (GUIDE.shownAt || 0) < GUIDE_HOLD_MS) return;
    guideStop();
  };
  addEventListener('pointerdown', dismiss, true);
  addEventListener('wheel', dismiss, { passive:true, capture:true });
  addEventListener('keydown', dismiss, true);
  addEventListener('resize', ()=>{ if (GUIDE.on) guideRender(); });
})();

/* ── 悬停小字标签（2026-10-14 · 互动②）──
   鼠标划过物体时浮出小字提示（如「荷叶」「太湖石」「远香堂」「锦鲤」「石拱桥」）。
   非模态、pointer-events:none —— 不挡任何按钮的点击/命中区。
   仅 matchMedia('（hover:hover）') 且非窄屏时启用；触屏/手机版式不启用。
   Raycaster 节流（每 6 帧一次），不对全场景每帧射线。
   文案挂场景里现有的实体命名（VIEWPOINTS 的 label 与材质名同源）。 */
const _hoverEl = document.getElementById('hover-label');
const _hoverRay = new THREE.Raycaster();
const _hoverNdc = new THREE.Vector2();
let _hoverX = 0, _hoverY = 0;
let _hoverFrame = 0;
const _HOVER_INTERVAL = 6;
const _hoverTargets = [];
let _hoverTried = false;
/* 2026-10-27：鼠标没动就不必重算射线。原来每 6 帧无条件打一次，而这批目标里含
   mergeStatics 合并出来的大网格（材质兜底分支按 MAT.marble/lily/taihu… 认，
   合并网格沿用原材质 ⇒ 会被收进表），递归射线打在大几何上是毫秒级开销 ——
   鼠标停在画面上也照样每 6 帧烧一次。改成"移动才重算"，静止时零成本。 */
let _hoverDirty = true;
let _hoverObjs = null;      // 目标表对应的 obj 数组（重建表时才重算，别每次 map）
let _hoverLabels = new Map();   // obj → label（_labelOf 一次查祖先即可，不再逐目标 traverseAncestors）
let _hoverCamSig = null;        // 上次射线时的相机位姿（相机动了也要重算，否则运镜时标签不跟手）
/* 聚焦名字（polish11 · T3.7）：02-scene 的双击聚焦只拿到命中对象，中文名表在本模块
   （_hoverLabels 就是悬停提示用的"对象 → 中文标签"）。走 HOOKS 反问一次，
   比在 02-scene 里复制一份命名规则可靠；返回空串 = 没收录，调用方兜底「此处」。 */
HOOKS.focusLabel = (obj) => {
  for (let o = obj; o; o = o.parent){ const lb = _hoverLabels.get(o); if (lb) return lb; }
  return '';
};

/* 构建可拾取目标表：obj → label（2026-10-14 深夜扩面 · 用户真机反馈"只看到池水"）。
   根因有三，前两条都在旧版这 8 行里：
   ① 时机：表只在首帧建一次（_hoverTried 一次性闸），而立峰在 deferBootFirst 延迟批
     （11-loop 首帧后才 runDeferredBoot）、锦鲤是 GLB 异步挂载（06g onLoad）——
     首帧时 taihuHero 还不在 world、koiGroup 还是空 Group ⇒ traverse 什么都找不到。
   ② 覆盖：陆上物体（荷叶/荷花/石凳/桥/灯笼/马厩/远香堂/假山/树）根本不在表里。
   ③ 水面恒最近：raycast 按距离排序，水面永远在鱼/水下物之前 —— 旧版只看 hits[0]，
     指向水下任何东西的射线都会先撞水面、读成"池水"（命中判定处一并修）。
   修法：name 精确匹配 + 材质兜底匹配双通道挂标签（不硬编码坐标）；表在首帧先建兜底版，
   bootDonePromise 兑现后重建（延迟批与 GLB 都已进场）；命中判定改"按距离序找第一个
   有标签的命中"，水面不再是永久赢家。 */
function _buildHoverTargets(){
  _hoverTargets.length = 0;
  if (waterSurface) _hoverTargets.push({ obj: waterSurface, label: '池水' });
  if (koiGroup) _hoverTargets.push({ obj: koiGroup, label: '锦鲤' });
  for (const pivot of (lanternGroups||[])) _hoverTargets.push({ obj: pivot, label: '灯笼' });
  /* 用 scene.traverse 而非 world.traverse（2026-10-15）：折射克隆（KoiFish 等）挂在
     scene 下不在 world 里 —— 用 world 只建出"正主"表，克隆命中链全落空。 */
  scene.traverse(o => {
    if (o.name === 'taihuHero' || o.name === 'taihuCompanion') _hoverTargets.push({ obj: o, label: '太湖石' });
    else if (o.name === 'stoneLantern') _hoverTargets.push({ obj: o, label: '石灯笼' });
    /* ⚠️ 锦鲤的命中体是折射克隆：renderRefraction 把水下克隆挂在主 scene 下渲染 RT，
       它们的祖先链里没有 koiGroup ⇒ traverseAncestors 匹配不到 —— 必须按 mesh 自带名
       'KoiFish' 直挂（06g 的 GLB 节点名）。主树里的正主仍走 koiGroup 分支。 */
    else if (o.name === 'KoiFish') _hoverTargets.push({ obj: o, label: '锦鲤' });
    else if (o.name === 'taihuPeak' || o.name === 'taihuBoulder') _hoverTargets.push({ obj: o, label: '假山' });
    else if (o.name === 'bridgeBody') _hoverTargets.push({ obj: o, label: '石拱桥' });
    else if (o.name === 'plaque') _hoverTargets.push({ obj: o, label: '匾额「远香堂」' });
    else if (o.name === 'pavilionPlaque') _hoverTargets.push({ obj: o, label: '匾额「荷风四面」' });
    else if (o.name === 'propTableTop' || o.name === 'propTablePed' || o.name === 'propStool'
          || o.name === 'propQinStool') _hoverTargets.push({ obj: o, label: '石桌石凳' });
    else if (o.name === 'lotusStem' || o.name === 'lotusCalyx') _hoverTargets.push({ obj: o, label: '荷花' });
    /* 荷花系小件（茎/萼/瓣/蓬）会被 mergeStatics 并进合并网格而丢名 —— name 分支
       命中率有限，真正兜住它们的是材质匹配（lotus/lily/lotusPod 系都是单例）。 */
    else if (o.name === 'lotusBud') _hoverTargets.push({ obj: o, label: '荷花苞' });
    else if (o.name === 'podHouse' || o.name === 'podFace') _hoverTargets.push({ obj: o, label: '莲蓬' });
    else if (o.name && /^horse(Cheek|Muzzle|Ear|ManeTuft|Hoof|Saddle|Girth)$/.test(o.name))
      _hoverTargets.push({ obj: o, label: '马' });
    else if (o.name && /^carriage(Bed|Side|Back|Front|Canopy|Pole|Yoke|Shaft|Axle)/.test(o.name))
      _hoverTargets.push({ obj: o, label: '马车' });
    else if (o.name && !/^stableRoad/.test(o.name)
          && /^(stable|stall|hay|feed|fence|hitch|yard|trough|plinth|stableRoof|stableRidge|stableGable|stableBeam)/.test(o.name))
      _hoverTargets.push({ obj: o, label: '马厩' });
    else if (o.name === 'terraceLower' || o.name === 'terraceUpper') _hoverTargets.push({ obj: o, label: '远香堂' });
    else {
      /* 材质兜底（树系大多没有 group name）：柳/桃/梅/竹/芭蕉 ——
         材质是 01-materials 的模块级单例，比对 identity 零开销。 */
      const mk = o.material || null;
      if (mk === MAT.willowBark || mk === MAT.willowLeaf) _hoverTargets.push({ obj: o, label: '柳树' });
      else if (mk === MAT.peachLeaf || mk === MAT.peachBlossom || mk === MAT.peachFruit) _hoverTargets.push({ obj: o, label: '桃树' });
      else if (mk === MAT.plumTrunk || mk === MAT.plumLeaf || mk === MAT.plumBlossomRed
            || mk === MAT.plumBlossomYellow || mk === MAT.plumBud) _hoverTargets.push({ obj: o, label: '梅树' });
      else if (mk === MAT.bambooB && o.name === 'bambooBranch') _hoverTargets.push({ obj: o, label: '竹子' });
      else if (mk === MAT.banana) _hoverTargets.push({ obj: o, label: '芭蕉' });
      else if (mk === MAT.marble) _hoverTargets.push({ obj: o, label: '石拱桥' });   // 桥身独占材质（mergeStatics 并名后靠材质认）
      else if (mk === MAT.taihuLobe || mk === MAT.taihuLobeDark || mk === MAT.taihu || mk === MAT.taihuDark) _hoverTargets.push({ obj: o, label: '假山' });
      else if (mk === MAT.lotus) _hoverTargets.push({ obj: o, label: '荷花' });
      else if (mk === MAT.lily) _hoverTargets.push({ obj: o, label: '荷叶' });
      else if (mk === MAT.lotusPod || mk === MAT.lotusPodAged || mk === MAT.lotusPodDark
            || mk === MAT.lotusSeed) _hoverTargets.push({ obj: o, label: '莲蓬' });
    }
  });
  /* 表变了 ⇒ 派生缓存一起作废（obj 数组 + obj→label 映射 + 脏标记） */
  _hoverObjs = _hoverTargets.map(t => t.obj);
  _hoverLabels = new Map(_hoverTargets.map(t => [t.obj, t.label]));
  _hoverDirty = true;
}

/* matchMedia 每次调用都要按 query 字符串查一遍，而这里每帧要问两次 ——
   把 MediaQueryList **对象**缓存住即可：它的 .matches 会随视口/输入设备变化自动更新，
   所以缓存对象不会让判据变陈旧（缓存 .matches 才会）。 */
const _mqHover = (() => { try { return matchMedia('(hover:hover)'); } catch { return null; } })();
const _mqNarrow = (() => { try { return matchMedia('(max-width:768px)'); } catch { return null; } })();
function _hoverEnabled(){
  if (!_mqHover || !_mqNarrow) return false;
  return _mqHover.matches && !_mqNarrow.matches;
}

renderer.domElement.addEventListener('pointermove', (e)=>{
  _hoverX = e.clientX; _hoverY = e.clientY;
  const r = renderer.domElement.getBoundingClientRect();
  _hoverNdc.set(((e.clientX - r.left) / r.width) * 2 - 1,
               -((e.clientY - r.top) / r.height) * 2 + 1);
  _hoverDirty = true;                 // 鼠标动了才需要重算射线（见 _hoverDirty 注释）
  /* 拖拽划水：按住 + 命中水面 + 位移够 + 节流 70ms ⇒ 补一圈小涟漪（不抢转视角手势）。 */
  if (_pondTap.dragging(e) && waterSurface){
    const now = performance.now();
    if (now - _dragAt > 70){
      _pondRay.setFromCamera(_hoverNdc, camera);
      const h = _pondRay.intersectObject(waterSurface, false)[0];
      if (h && insidePond(h.point.x, h.point.z - 3.0)){
        const dx = h.point.x - _dragX, dz = h.point.z - _dragZ;
        if (_dragAt === 0 || dx * dx + dz * dz > 0.12){        // ~0.35m 一跳，避免原地抖动堆圈
          spawnRipple(h.point.x, h.point.z, frameT, 2, 0.55, 'drag');
          _dragX = h.point.x; _dragZ = h.point.z; _dragAt = now;
          lastDragRipple = { at: now, x: h.point.x, z: h.point.z };
        }
      }
    }
  }
});

function _labelOf(hit){
  /* 一次沿祖先链上溯，命中表里的第一个即可 —— 原来是"对每个目标各跑一遍
     traverseAncestors"，命中表有上百项时，一次悬停判定要跑上百次祖先遍历。 */
  let o = hit.object;
  while (o){
    const lb = _hoverLabels.get(o);
    if (lb !== undefined) return lb;
    o = o.parent;
  }
  return null;
}

function _tickHover(){
  if (!_hoverEl) return;
  if (!_hoverEnabled()){ _hoverEl.classList.remove('show'); return; }
  if (!_hoverTried){
    _buildHoverTargets(); _hoverTried = true;
    /* 延迟批（柳/竹/立峰）与 GLB（锦鲤/石灯笼 holder）都在首帧后才进场 ——
       bootDone 兑现后重建一次表，兜底版作废。幂等：重复 resolve 无副作用。 */
    import('./08-assemble.js').then(m => m.bootDonePromise).then(() => {
      _hoverTargets.length = 0;
      _buildHoverTargets();
      /* GLB 异步件（石灯笼 holder / 锦鲤）可能晚于 bootDone 才进场 —— 5s 后补建一次，
         覆盖"重建时机早于 GLB 回调"的窗口（石灯笼悬停空标签的根因）。 */
      return new Promise(r2 => setTimeout(r2, 5000));
    }).then(() => {
      _hoverTargets.length = 0;
      _buildHoverTargets();
    }).catch(() => {});
  }
  if (!_hoverTargets.length) return;
  /* 每 6 帧一次只是"上限"：真跑的条件是**鼠标动了**（或相机在动 —— 运镜/拖拽时
     屏幕上的像素在变，同一个 NDC 指向的物体也变了）。都没有就直接跳过。 */
  const camSig = camera.position.x + camera.position.y * 7.1 + camera.position.z * 13.7
               + camera.quaternion.x * 31.3 + camera.quaternion.y * 47.9 + camera.quaternion.z * 61.7;
  if (!_hoverDirty && camSig === _hoverCamSig) return;
  if (++_hoverFrame % _HOVER_INTERVAL !== 0) return;
  _hoverDirty = false; _hoverCamSig = camSig;
  _hoverRay.setFromCamera(_hoverNdc, camera);
  const objs = _hoverObjs || (_hoverObjs = _hoverTargets.map(t => t.obj));
  const hits = _hoverRay.intersectObjects(objs, true);
  if (!hits.length){ _hoverEl.classList.remove('show'); return; }
  /* 按**距离序**取第一个有标签的命中 —— 修"只看到池水"：水面（透明）在射线上的距离
     恒近于水下的一切（鱼/水草/莲蓬），旧版只看 hits[0] 就让池水成了永久赢家。
     现在水下命中可以透过水面被读到；而陆上小物体（荷叶/石凳）不会被更远的
     大物件抢走提示。上限 8 个命中足够覆盖"水+鱼+水草"的叠层。 */
  /* 盖面物让位（2026-10-15 复盘）：水面/荷叶在射线距离上恒近于鱼/莲蓬，"第一个有标签"
     仍会让它们永久赢 —— 与旧版只看 hits[0] 同病。规则：若首个命中是池水/荷叶，
     向后扫 1.2m 找更深的鱼/莲蓬/荷花命中；找不到才回落到盖面物标签。 */
  let label = null;
  const l0 = _labelOf(hits[0]);
  if (l0 === '池水' || l0 === '荷叶'){
    const d0 = hits[0].distance;
    for (let h = 1; h < hits.length && h < 12; h++){
      if (hits[h].distance - d0 > 1.2) break;
      const lb = _labelOf(hits[h]);
      if (lb && lb !== '池水' && lb !== '荷叶'){ label = lb; break; }
    }
    if (!label) label = l0;
  } else {
    for (let h = 0; h < hits.length && h < 8; h++){
      label = _labelOf(hits[h]);
      if (label) break;
    }
  }
  if (!label){ _hoverEl.classList.remove('show'); return; }
  _hoverEl.textContent = label;
  _hoverEl.style.left = (_hoverX + 14) + 'px';
  _hoverEl.style.top = (_hoverY - 10) + 'px';
  _hoverEl.classList.add('show');
}

if (!PROBE_DRIVEN){
  addEventListener('keydown', (e) => {
    if (e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.key === 'Escape' && _revealAuto.on){ e.preventDefault(); stopStandaloneReveal(); return; }
    if (e.key === 'i' || e.key === 'I'){
      e.preventDefault();
      if (DEMO.on) HOOKS.demoJumpReveal?.();
      else startStandaloneReveal();
    } else if (e.key === 'o' || e.key === 'O'){
      e.preventDefault();
      if (_frameEl && _frameEl.classList.contains('show')) hideFramePreview();
      else HOOKS.demoShowFrame?.('seasons');
    } else if (e.key === '['){
      e.preventDefault();
      if (_frameEl && _frameEl.classList.contains('show')) hideFramePreview();
      else HOOKS.demoShowFrame?.('long');
    } else if (e.key === 'f' || e.key === 'F'){
      e.preventDefault();
      fwAskOpen();
    } else if (e.key === ']'){
      e.preventDefault();
      HOOKS.demoToggleWalk?.();
    }
  });
}

/* ── PWA 离线注册（P1-3）──
   只在 http(s) 下注册（file:// 无 SW）；注册失败静默（离线能力是加分项，不是门禁）。 */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)){
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}
