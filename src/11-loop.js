// 11-loop: from index.html inline 503..1363
import { THREE } from '../vendor.js';
import { createWalk } from './11a-walk.js';
import { createVista } from './11b-vista.js';
import { initUx, copyShareLink, shareUrl, applySharedView, currentSeal } from './11c-ux.js';
import { initYuanqian } from './11f-yuanqian.js';
import { LIFECYCLE, createHealth, parseHealthParam, parseMotesParam } from './00c-ux.js';
import { groundHeight as walkGroundHeight, insidePond as walkInsidePond } from './05-water.js';
/* 00c-spatial 的两个名字随音景搬进 11d-sound；保留裸 import 占住原求值位次（ESM 求值顺序不变）。 */
import './00c-spatial.js';
import { camera, renderer, PROBE_DRIVEN, scene, skyMesh, rainbowMesh, controls, world } from './02-scene.js';
import { composer, gtaoPass, collectAOSkip } from './10-post.js';
import { WIND, waterNormalTex, waterSurface } from './01-materials.js';


import { ENV, applyState, timeLabelNow, ENV_SEASON, weatherTag, lanternGroups, applyPresence, REEL, advanceReel, updateRainRipples, updatePrecip, updatePostRain, setEnv, settleEnv, randomScene, toggleFestival, tickFestival, stopSeasonDemo, bindDropRipple, updateAmbient, surfaceState, setShadowLapse, lapseShadowTick } from './12-env.js';
/* 路灯摇曳要读 worldLights（2026-10-18）。方向单纯：12d-lantern 不 import 本模块 ⇒ 不成环。 */
/* 已搬去 11k-frame-stages.js：ACTIVE_QUALITY, updateBreathEnv, windNature, hash21Lantern, tickLinger, worldLights, updateWind, MIST_WHITE, FOG_BANKS, updateWatchers, tickLightning, tickFireworks, tickMeteors, tickStableLife, tickActors, actorFidgetUndo, actorFidgetApply, tickGroomFeed, tickBySteps → 本行导入已移除 */
import { windClock, advanceWindClock } from './2b-wind.js';
import { MIST } from './06j-herbs.js';
import { tickFlowerGarden, GARDEN_BANANA } from './15f-flower-garden.js';
import { tickFarWater } from './07b-farwater.js';
import { spawnRipple, updateRipples, lastRippleAge, bindRippleSound } from './06f-ripple.js';
import { dropBait, updateBaits } from './06g-koi.js';
/* 2026-10-05 拆分：氛围特效（雾团 / 香炉白烟 / 萤火虫 / 镜头天气层）已统一搬进 06b-atmos.js。 */
import { makeFireflies, makeLensWeather } from './06b-atmos.js';
import { koiGroup, CAM_FLY, tourStop, captionEl, introActive, introCancel, bootDone, bootDonePromise, demoStop, DEMO } from './08-assemble.js';
/* 电闪雷鸣（2026-09-30）：闪电事件/推进从 12-env 取用（另起一行 import 同一模块，
   ESM 单例 —— 只是避免改动那行很长的既有导入）。 */
import { fireworksState, setFireworksForce, fireworksFinaleNow, setMeteorsForce } from './12-env.js';
/* 竹帘升降：状态与动画都住在 14-props（它拿着帘条子组与卷捆的引用），
   这里只负责每帧推进；UI 侧经 HOOKS.blind 转发（同音景/明信片的既有做法）。 */
import { toggleBlinds, blindsRolled } from './14-props.js';
/* 马厩里那 6 匹真马的"生活"（2026-10-11 建 · 2026-10-19 换 Tinker 骨骼马）：
   老黄："低头吃草、撅嘴、摇尾巴、动前蹄、抬头晃脑袋和马鬃、冬天口鼻白气"。
   Tinker 走**真实骨骼**（454 根，见 15-stable 的 applyTinkerPose）；离线/失败时的
   程序化替身仍走着色器伪蒙皮，同一套状态机分支。白雾位置也在那边算（鼻骨世界坐标）。 */
/* P1 半写实人物（2026-10-21）：加载成功后每帧只写骨骼的呼吸/转头。 */
import { actorVisit, actorSwingKick } from './16-actors.js';
/* 马夫"递草料"的摆臂（2026-10-11 · 老黄："人喂马"）：肩枢轴组住在 08-assemble（人物几何是
   那边建的），本模块每帧只推一个角度。 */
/* 已搬去 11k-frame-stages.js：ACTIVE_QUALITY, updateBreathEnv, windNature, hash21Lantern, tickLinger, worldLights, updateWind, MIST_WHITE, FOG_BANKS, updateWatchers, tickLightning, tickFireworks, tickMeteors, tickStableLife, tickActors, actorFidgetUndo, actorFidgetApply, tickGroomFeed, tickBySteps → 本行导入已移除 */
/* 叶鼓声源表（2026-12-07）：台基芭蕉坐标表。08c 早已经 08-assemble 求值完毕 ⇒ 这里多一条 import 不改 ESM 求值顺序。 */
import { TERRACE_BANANAS } from './08c-aquatic.js';
/* 人物动作层（2026-10-21 · 人物 P0）：作揖 / 抚琴 / 对弈 / 品茗 / 孩童小跳。
   直接从 08b 取（08-assemble 没有转出它，而本次只允许动 08b 与 11）；
   08b 不 import 11-loop ⇒ 不成环。逐帧只在下面 figures 循环里调一次，
   写的是 08b 新加的 pivot（肩/髋/跳），与循环里写 root 的那几行互不重叠。 */
import { BOOT, HOOKS } from './00-config.js';
import { isDebugSurface, perfFlags, animLodEvery, animLodDue } from './00a-quality.js';
import { FIXED_STEP, planFixedSteps, maxStepsFor, FIXED_STEP_POLICY } from './00b-fixedstep.js';
/* 预载清单（13）只依赖 00-config 的 HOOKS，不 import 06/11/12 ⇒ 不会成环。
   依赖方向：00 → 13 ← 06（经 HOOKS 延迟绑定）。 */
import { assetUrl, ASSET_CDN, withCdnFallback } from './13-preload.js';
import { insidePond } from './05-water.js';
/* 音景工厂（2026-11-28 拆出）：放在 import 表末尾 —— 它只依赖已在上面求值过的纯叶子，不改求值顺序。 */
import { createSoundscape } from './11d-sound.js';
/* 明信片工厂（2026-11-28 拆出）：零 import 的叶子模块，追加在表尾不改求值顺序。 */
import { createFramePreviewApi, registerDemoHooks } from './11p-postcard-preview.js';
import { initPondPointer } from './11q-pond-pointer.js';
import { KOI_BREACH, KOI_CRUISE_MUL, KOI_BODY_PIVOT, TURTLE_WAKE, TURTLE_WAKE_STATS, resetTurtleWakeStats, setTurtleWake, turtleWakeConfig, setKoiBreachConfig, koiBreachConfig } from './11r-koi-tune.js';   // 批一百零八：锦鲤/泳龟节奏常量与权威开关原样搬出   // 批一百零七：点击水面/拖拽划水 pointer 链原样搬出   // 批一百零六：大屏留影浮层 + 明信片实例 + 演示动线 HOOKS（原 420-469 / 481-582 行）原样搬出
/* 上下文恢复协调者（2026-11-28）：零依赖纯内核；各所有者的恢复动作从 02/05/09 导入。 */
import { createCtxRestore, ctxRestoreHere, auditTextures } from './00d-ctx.js';
import { restoreEnvAfterContext } from './02-scene.js';
import { invalidateShadowsAfterContext } from './09-lights.js';
import { invalidateWaterAfterContext } from './05-water.js';
import { setRevealStage, stopStandaloneReveal, startStandaloneReveal, _enforceRevealVisibility, _revealAuto } from './11g-reveal.js';   // 批四十一：造园推演分层点亮控制器 + 独立推演 + 离屏预热（153 行）原样搬去 11g-reveal.js
import { fwAskOpen } from './11i-fwask.js';   // 批四十三：观众出字（F 键面板 + 提交，59 行）原样搬去 11i-fwask.js；HOOKS.fwAsk 仍在 11i 内挂接
import { QOS_CTL as QOS, AA, _releasePointerLock } from './11j-quality.js';   // 批四十四：帧率自适应 QOS（原 L469–687）+ 静止帧渐进超采样 AA（原 L801–915）共 334 行原样搬去 11j-quality.js；QOS 在新卷以 QOS_CTL 别名导出、此处导入即本地别名 QOS；HOOKS.setQuality/qualityState 与 initUx({Snd,QOS}) 仍留在本模块
import { tickFrameWindLantern, tickFrameEnvAtmos } from './11k-frame-stages.js';   // 批一百零二：frameWork 的帧阶段实现搬去 11k
import { tickKoiBases } from './11k-frame-stages.js';
import { tickKoiSwim } from './11k-frame-stages.js';
import { tickFrameFauna } from './11k-frame-stages.js';
import { tickFramePeople } from './11k-frame-stages.js';
import { tickFrameTransition, tickFrameCenserShade, tickFrameFinish } from './11k-frame-stages.js';
import { initHover } from './11l-hover.js';   // 批一百零四：悬停标签段原样搬出
import { createGardenFull } from './11m-garden-full.js';
import { setBootCtx, warmBoot, startAfterWarm, PRECOMPILE } from './11n-boot-warm.js';   // 批一百零五：暖机/首屏分段   // 批一百零四：__GARDEN_FULL 构造搬出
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
let viewYaw = 0;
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
let _precompiling = false;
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

/* 批一百零七：点击水面（投石问路）+ 拖拽划水 pointer 链原样搬入 11q-pond-pointer.js；_pondTap/_pondRay 返回给 11l 与门禁 */
const __POND_CTX = {
  get LIFECYCLE(){ return LIFECYCLE; },
  get renderer(){ return renderer; }, get camera(){ return camera; },
  get waterSurface(){ return waterSurface; }, get introActive(){ return introActive; },
  get insidePond(){ return insidePond; }, get spawnRipple(){ return spawnRipple; },
  get dropBait(){ return dropBait; }, get frameT(){ return frameT; },
  get HOOKS(){ return HOOKS; },
};
const { _pondTap, _pondRay, getLastClickRipple } = initPondPointer(__POND_CTX);
/* ── 拖拽划水（11l 悬停与 pointermove 用）：状态仍留在 11-loop，只被 11l 的 ctx 读写 ── */
let _dragAt = 0, _dragX = 0, _dragZ = 0;
let lastDragRipple = null;
/* 荷叶水珠落水时的涟漪回调（2026-11-10）：12e 不 import 06f（会成环），由这里注入。 */
bindDropRipple(spawnRipple);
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
export function seasonsLayout(){ return PC.seasonsLayout(); }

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
/* 批一百零六：大屏留影浮层 + 明信片实例 + 包装（原 420-469 行）原样搬入 11p-postcard-preview.js；ctx 用 getter 读活绑定 */
const __PREVIEW_CTX = {
  get PROBE_DRIVEN(){ return PROBE_DRIVEN; },
  get ENV(){ return ENV; }, get ENV_SEASON(){ return ENV_SEASON; }, get MIST(){ return MIST; },
  get WIND(){ return WIND; }, get advanceWindClock(){ return advanceWindClock; },
  get windClock(){ return windClock; }, get waterSurface(){ return waterSurface; },
  get composer(){ return composer; }, get renderer(){ return renderer; }, get skyMesh(){ return skyMesh; },
  get rainbowMesh(){ return rainbowMesh; }, get waterNormalTex(){ return waterNormalTex; },
  get setEnv(){ return setEnv; }, get settleEnv(){ return settleEnv; }, get timeLabelNow(){ return timeLabelNow; },
  get weatherTag(){ return weatherTag; }, get applyState(){ return applyState; },
  get currentSeal(){ return currentSeal; }, get HOOKS(){ return HOOKS; },
};
const { getFrameEl, showFramePreview, hideFramePreview, PC, postcardData, longExposureData, queueLongExposurePostcard, seasonsPostcardData, takeSeasonsPostcard } = createFramePreviewApi(__PREVIEW_CTX);
/* 明信片 HOOKS 登记（批一百零六：随 11p 实例化后移到这里，避免 TDZ） */
HOOKS.postcard = queuePostcard;
HOOKS.longExposure = queueLongExposurePostcard;
HOOKS.postcardSeasons = takeSeasonsPostcard;
HOOKS.sharePostcardImage = () => PC.sharePostcardImage();
HOOKS.postcardSeasonsData = seasonsPostcardData;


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
/* 批一百零六：演示动线 HOOKS（原 481-582 行）搬入 11p-postcard-preview.js；ctx 用 getter 读活绑定 */
registerDemoHooks({
  get PROBE_DRIVEN(){ return PROBE_DRIVEN; },
  get HOOKS(){ return HOOKS; },
  get longExposureData(){ return longExposureData; }, get seasonsPostcardData(){ return seasonsPostcardData; },
  showFramePreview, hideFramePreview,
  get spawnRipple(){ return spawnRipple; }, get dropBait(){ return dropBait; }, get frameT(){ return frameT; },
  get actorSwingKick(){ return actorSwingKick; },
  get WALK(){ return WALK; }, get DEMO(){ return DEMO; }, get demoStop(){ return demoStop; },
  get VISTA(){ return VISTA; }, get Snd(){ return Snd; },
  get applyState(){ return applyState; }, get toggleFestival(){ return toggleFestival; },
  get settleEnv(){ return settleEnv; }, get setFireworksForce(){ return setFireworksForce; },
  get fireworksFinaleNow(){ return fireworksFinaleNow; }, get setMeteorsForce(){ return setMeteorsForce; },
  get ENV(){ return ENV; }, get setShadowLapse(){ return setShadowLapse; },
  get setRevealStage(){ return setRevealStage; }, get actorVisit(){ return actorVisit; },
});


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
const _ngOut = {}, _wnOut = {};          // fxGates / natureGates 的复用输出（帧内零分配，第 5 批）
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
  const t = timer.getElapsed();
  frameT = t;
  if (pageHidden || _precompiling) return;                // 后台或延迟并行预编期间：不推进仿真、不渲染
  const dt = stepSim(rawDt);             // 仿真时间（固定步长累加；60fps 下与 rawDt 同值）
  HEALTH.frame(rawDt * 1000);            // B3：可见帧的真实帧间隔（环形缓冲，零分配）
  /* 上下文丢失期间：状态照推（仿真/风/人物都不该冻住），但**不碰 GL**。
     见文件顶部 webglcontextlost 那段 —— 少了这一条，丢失后每帧仍是几百笔静默失败的
     GL 调用，控制台刷屏且恢复后状态错乱。 */
  if (_ctxLost) return;

  /* 风：风钟已由 stepSim 随仿真一起推进（同一时间线），这里只把相位刷进材质并跑调度。
     ⚠️ 必须吃**累加的 dt**，不能吃墙钟 t：软渲染一帧 8.4 秒，用墙钟会让所有相位每帧
     跳过 8.4 秒（枝叶瞬移、调度器一帧跨过整段过渡 / 一帧换一次档）。
     真机 60fps 下两者等价，缺陷只在低帧率现形 —— 与步态人物同一个坑（见 MEMORY 铁律）。 */
  tickFrameWindLantern();
  applyPresence(ENV.cur);      // 每帧重申存在性，否则会被 GTAO pass 的 visible 还原冲掉
  /* 时光流转：hour 自己走。必须放在 ENV.t 过渡分支**之前**并自己调 applyEnv ——
     那个分支只在 ENV.t<1 时推进画面，单改 ENV.hour 没人会重申（画面会静止不动）。 */
  if (REEL.on) advanceReel(dt);
  lapseShadowTick(dt);                          // 光阴流转期阴影 4Hz（未开时立即返回）
  // 水面涟漪（法线缓慢漂移）
  // 环境时序：3 秒缓动过渡（从当前实际画面出发，连点也不会跳）
  tickFrameTransition(dt, PERF);
  /* 天气余韵（2026-11-24 · 批次 2 · C）：必须在过渡块与流转**之后** —— 它们刚把 ENV.cur（预设直出）写好、
     applyEnv 按直出值写过一遍；这里推进余韵水位并经 applySurfaces 统一重写积雪 / 湿地 / 空气含水量。
     流转按本帧走过的游戏小时一起推进（REEL.speed × dt）。稳态（无过渡无流转）也每帧走：余韵就是稳态里在变的东西。 */
  tickFrameEnvAtmos(dt, { steps: simSteps, time: simTime }, _wnOut);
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
  tickFrameCenserShade();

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
  const { bases, koiPeers } = tickKoiBases(dt, t, KOI_CRUISE_MUL, _koiBases, _koiPeers, fishes);
  tickKoiSwim(dt, t, bases, koiPeers, { breach: KOI_BREACH, bodyPivot: KOI_BODY_PIVOT, swimmerWorld: _swimmerWorld });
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
  tickFrameFauna(dt, t, { TURTLE_WAKE, TURTLE_WAKE_STATS, animLodBegin, animLodCheck });

  // 人物日程（第十四轮）：天气门禁 + 时段 + 散步缓行
  // ⚠️ 大事：**有效天气**取 effectiveWeather()（冬+storm=winterrain），不要只查 ENV.weather
  tickFramePeople(dt, t, { fireflies, lensWeather, motesOn: MOTES_ON, ngOut: _ngOut, lensWindOut: _lensWindOut, lensWindV2: _lensWindV2 });

  tickFrameFinish(dt, rawDt, { perf: PERF, snd: Snd, vista: VISTA, walk: WALK, gardenDebug: GARDEN_DEBUG, statsEl, refreshViewYaw, tickHover: _tickHover });
}

/* 批一百零五：暖机/首屏分段 + 快速入口整段（原 830-1266 行）原样搬入 11n-boot-warm.js（initBootWarm 注入 PERF/animate/_warmDone） */
setBootCtx({
  get PERF(){ return PERF; },
  get animate(){ return animate; },
  warmDone: { get v(){ return _warmDone; }, set v(x){ _warmDone = x; } },
  precompiling: { get v(){ return _precompiling; }, set v(x){ _precompiling = x; } },
});

/* 暖机失败绝不允许拖死启动（加载页会永久卡住）：报警后按老路径直接进主循环 */
warmBoot().then(startAfterWarm, (err) => {
  console.warn('[暖机] 分帧编译失败，回退直接启动：', err);
  startAfterWarm();
});

// 供外部检查使用（smoke 测试与采集脚本都从这里驱动）
/* ⚠️ 名字带 __GARDEN_FULL：本块只是**构造**，最终挂到 window 上的是文件末尾那段
   GARDEN_DEBUG 分流（生产环境只挂只读快照）。不要在这里直接 window.__garden = ... */
const __GF_CTX = {
  CTX, CTX_ON, FIXED_DT, MAX_STEPS, PC, PERF, PRECOMPILE, Snd,
  get _frameEl(){ return getFrameEl(); },
  get _lodFrame(){ return _lodFrame; }, get _lodSkips(){ return _lodSkips; },
  get _loopErrCount(){ return _loopErrCount; }, get _loopErrs(){ return _loopErrs; },
  get _waterBusyForce(){ return _waterBusyForce; }, set _waterBusyForce(v){ _waterBusyForce = v; },
  fireflies, healthSnapshot, koiBreachConfig,
  get lastClickRipple(){ return getLastClickRipple(); },
  get lastDragRipple(){ return lastDragRipple; },
  lensWeather, longExposureData, get pageHidden(){ return pageHidden; }, postcardData, queueLongExposurePostcard, queuePostcard,
  resetTurtleWakeStats, seasonsPostcardData, setKoiBreachConfig, setTurtleWake,
  get simAccum(){ return simAccum; }, get simDropped(){ return simDropped; },
  get simSteps(){ return simSteps; }, get simTime(){ return simTime; },
  stepSim, takeSeasonsPostcard, toggleSound, turtleWakeConfig,
};
const __GARDEN_FULL = createGardenFull(__GF_CTX);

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

/* ── 悬停小字标签（2026-10-14 · 互动②）──
   鼠标划过物体时浮出小字提示（如「荷叶」「太湖石」「远香堂」「锦鲤」「石拱桥」）。
   非模态、pointer-events:none —— 不挡任何按钮的点击/命中区。
   仅 matchMedia('（hover:hover）') 且非窄屏时启用；触屏/手机版式不启用。
   Raycaster 节流（每 6 帧一次），不对全场景每帧射线。
   文案挂场景里现有的实体命名（VIEWPOINTS 的 label 与材质名同源）。 */
/* 批一百零四：悬停小字标签整段（含 _buildHoverTargets/_hoverEnabled/pointermove/_labelOf/_tickHover）原样搬入 11l-hover.js；
   _tickHover 仍按原名字调用（frameWork 里），这里从 initHover 的返回值接回。 */
const { tickHover: _tickHover } = initHover({
  koiGroup, lanternGroups,
  get _dragAt(){ return _dragAt; }, set _dragAt(v){ _dragAt = v; },
  get _dragX(){ return _dragX; }, set _dragX(v){ _dragX = v; },
  get _dragZ(){ return _dragZ; }, set _dragZ(v){ _dragZ = v; },
  get frameT(){ return frameT; },
  _pondTap, _pondRay, insidePond, spawnRipple,
  lastDragRipple: { set v(x){ lastDragRipple = x; }, get v(){ return lastDragRipple; } },
});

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
      if (getFrameEl() && getFrameEl().classList.contains('show')) hideFramePreview();
      else HOOKS.demoShowFrame?.('seasons');
    } else if (e.key === '['){
      e.preventDefault();
      if (getFrameEl() && getFrameEl().classList.contains('show')) hideFramePreview();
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
