// 12-env: from index.html inline 501..1876
import { THREE } from '../vendor.js';
/* ⚠️ 这里**不能** import 11-loop 的 queuePostcard / toggleSound（明信片、音景两个按钮）：
   12-env 被 2b-wind 依赖，2b-wind 又被 11-loop 依赖 → 静态 import 会构成
   2b-wind → 12-env → 11-loop → 2b-wind 的环，11-loop 的 body 会在 2b-wind 求值完成前
   跑 `animate()` / `window.__garden` → 启动期 TDZ（实测 "Cannot access 'windClock
   before initialization"，渲染循环每帧重复）。这两处都只在**事件回调**里调用，
   回调触发时所有模块早已就绪 → 走 00-config 的 HOOKS 延迟绑定（见该文件注释）。 */
import { MAT, HALL_GLOW, waterSurface, DISTANT_MATS, SNOW_COVER_MATS, SNOW_HOOK } from './01-materials.js';
import { dragonflies, setPerchShowOK, swimTurtles, tourUserTakeover, TOUR, tourStop, tourStart,
         gotoViewpoint, showCaption, showSeasonCaption, hideCaption, VIEWPOINTS,
         cancelCamFly, CAM_FLY, introActive, introCancel, geese, GOOSE } from './08-assemble.js';
import { sun, fitShadowCamera, amb, fill, hemiLight } from './09-lights.js';
import { skyMesh, rainbowMesh, scene, lumOf, ENV_BAKE_LUM, resetCamera, camera, renderer, setEnvPreset, PROBE_DRIVEN } from './02-scene.js';
import { bloom, gtaoPass, gradePass } from './10-post.js';
import { gust } from './2b-wind.js';
import { TAU, HOOKS, ENV_REF } from './00-config.js';
import { VIEWER_OFF } from './00c-ux.js';
import { spawnRipple, rainRippleActive } from './06f-ripple.js';
/* 2026-10-05 拆分：电闪雷鸣 + 春节烟花已搬进 12b-sky.js（那边**不能** import 本模块，故由本模块注入状态机）。
   ⚠️ 这里的 import 是**必须**的，不要图省事改写成 `export { ... } from './12b-sky.js'`：
   probe/import-audit.mjs（拆分守卫）判"用到别的模块的导出名就必须显式 import"，而
   `export ... from` 既不进本模块作用域、又被它当成一次使用 ⇒ 会报 8 条假红
   （实测：LIGHTNING / tickLightning / ... 全被报"用到但没 import"）。
   所以先 import 进作用域、再 export 出去 —— 语义等价，且守卫能看懂。 */
import { bindSkyEnv, LIGHTNING, tickLightning, lightningStrikeNow,
         FIREWORKS, setFireworksForce, fireworksState, fireworksFinaleNow, tickFireworks,
         METEORS, setMeteorsForce, meteorState, tickMeteors } from './12b-sky.js';
export { LIGHTNING, tickLightning, lightningStrikeNow,
         FIREWORKS, setFireworksForce, fireworksState, fireworksFinaleNow, tickFireworks,
         METEORS, setMeteorsForce, meteorState, tickMeteors };
/* 2026-10-05 拆分：上元灯会（河灯/灯串/挂灯）已搬进 12c-festival.js（那边**不能** import 本模块，故由本模块注入）。
   ⚠️ 灯会的"look 第 4 层"（applyFestivalTo）**不在**这里 —— 它只改参数集，已随合成规则归 12a-presets.js，
      因此 12a 不必反过来 import 12c（依赖方向保持单向：本模块 → 12a/12c/12d/12e）。 */
import { bindFestival, makeFestivalLights, collectFestivalHangAnchors, tickFestival, festivalState,
         setFestivalFreeze, toggleFestival, _hangInsts } from './12c-festival.js';
export { makeFestivalLights, collectFestivalHangAnchors, tickFestival, festivalState, setFestivalFreeze, toggleFestival };
/* 2026-10-05 拆分：夜间灯笼已搬进 12d-lantern.js（那边不需要注入，只 import 外部模块）。 */
import { makeLanterns, tickLampVol, lampVolState, setLampVol, lanternGroups, hash21Lantern,
         lanternMat, _lampVol, _groundSplashMat, worldLights } from './12d-lantern.js';
export { makeLanterns, tickLampVol, lampVolState, setLampVol, lanternGroups, hash21Lantern };
/* 2026-10-05 拆分：雨/雪粒子 + 雨后檐滴与积水已搬进 12e-precip.js（那边不能 import 本模块，故由本模块注入 ENV）。 */
import { bindPrecipEnv, PRECIP, updatePrecip, POSTRAIN, updatePostRain,
         LOTUS_DROPS, bindLotusDrops, bindDropRipple } from './12e-precip.js';
export { PRECIP, updatePrecip, POSTRAIN, updatePostRain, LOTUS_DROPS, bindLotusDrops, bindDropRipple };
import { bindAmbientEnv, AMBIENT, updateAmbient } from './12i-ambient.js';
export { AMBIENT, updateAmbient };
/* 芭蕉冬态浓度（2026-12-03）：uBananaDry 定义在 06m（冠层叶材质注入处），这里只写值。 */
import { bananaDryUniform } from './06m-banana.js';
/* 2026-10-05 拆分：环境三轴预设 + 合成规则已搬进 12a-presets.js（那边不能 import 本模块，故注入 ENV）。 */
import { bindPresetsEnv, ENV_WEATHER, ENV_TIME, cloneParams, resolveEnv, mixInto,
         timeKeyNow, syncTimeAnchors, fmtHour, MOON_FADE_HI, TIME_ANCHORS, ENV_SEASON,
         weatherTag, effectiveWeather, weatherMutexReason, timeLabelNow, fxGates, waterSunGates,
         natureGates, lingerInit, lingerReset, lingerStep, lingerEff, airHumidity, aerialFromHumidity,
         makeReelSampler, SurfaceGate } from './12a-presets.js';
export { mixInto, TIME_ANCHORS, ENV_SEASON, weatherTag, effectiveWeather, weatherMutexReason, timeLabelNow, fxGates };
/* 2026-10-30：太阳 / 月相（12h）与花历 / 节令（12g）两个纯模块。 */
import { SOLAR, wrapDoy, timeAnchorsFor, mainLightDir } from './12h-solar.js';
import { SEASON_DOY, PLUM_VIEW_DOY, festivalFor, resolveSeasonDoy } from './12g-phenology.js';
/* 2026-12-07：二十四节气与七十二候（12j，纯模块）——「跟随真实节令」开关与开场 HUD 的节气小字。 */
import { solarTermOf, solarTermLabel, termSeasonOfDoy, parseRealSeasonParam } from './12j-solarterm.js';
/* 2026-10-05 拆分：植被季节表现 + 存在性 + 积雪/湿地已搬进 12f-season.js（那边不能 import 本模块，故注入 ENV）。 */
import { bindSeasonEnv, SEASON_TINT_MATS, seasonMixUniform, seasonMeshCache, applyPresence,
         collectSeasonCaches, onAssetAttached, applyGLBSeason, collectSeasonGLB, willowLeafInsts,
         bambooLeafInsts, snowUniform, snowFastUniform, snowTintUniform, installSnow, applyWetness, wetApplied, presenceRev } from './12f-season.js';
export { applyPresence, collectSeasonCaches, onAssetAttached, wetApplied, presenceRev };
/* ══════════════════════════════════════════════════════════════
   12 · 环境时序系统（ENV）
   ══════════════════════════════════════════════════════════════
   三个正交轴（时段 / 季节 / 天气）各自只写自己的预设表，最终参数由「组合规则」合成，
   而不是为 4×4×4 = 64 种组合各写一套 —— 这是这套系统不失控的关键。
   三根轴已全部接入（2-1 时段 / 2-2 季节 / 2-3 天气），合成位置就在 resolveEnv()。 */

/* ══ 夜间灯笼（灯罩纸纹 / 5 盏灯笼 / 体积光 / 地面光斑）⇒ 已移入 12d-lantern.js（2026-10-05 拆分）══
   原 42~419 行整块搬走（纯搬家，除 4 个声明补 export 前缀外逐字未改）；对外的 import / 转出在
   文件顶部那一处。applyEnv 里要用的 _lampVol / _groundSplashMat / lanternMat / worldLights
   都从那边 import 回来 —— 灯会那边（12c）拿到的 worldLights 也是同一个数组。 */

/* ══ 环境三轴预设（时段/季节/天气）+ 合成规则 ⇒ 已移入 12a-presets.js（2026-10-05 拆分）══════
   原 54~658 行整块搬走（纯搬家，除 10 个声明补 export 前缀外逐字未改）；对外的 import / 转出在
   文件顶部那一处。⚠️ 那边的 ENV 是注入的，且必须在下面 `ENV.cur = resolveEnv()` **之前**注入。 */

/* ── 把参数落到渲染对象上 ── */
const uiRoot = document.documentElement;
let uiLastDark = null;                 // 主题只跟时段轴有关：记住上次写过的值，别每帧重写 CSS
/* 月光色：冷白偏蓝（日光是 5600K 的白里透黄，月光本质是反射的日光 + 大气散射，
   实测照片的月夜高光大约落在 #C9D8F2 一带 —— 用纯白会失去"月夜"的冷调）。 */
const MOON_LIGHT = new THREE.Color(0xC9D8F2);
const _moonV = new THREE.Vector3();
const _sunTrue = new THREE.Vector3(), _tmpV = new THREE.Vector3();
/* 过渡 / 流转期间 applyEnv 每帧都走：太阳 / 月亮方向的入参数组与阴影拟合位置改成复用（第 5 批：帧内零分配） */
const _sunArr = [0, 1, 0], _moonArr = [0, 1, 0];
function setLastFitPos(){
  const lp = sun.userData.lastFitPos || (sun.userData.lastFitPos = [0, 0, 0]);
  lp[0] = sun.position.x; lp[1] = sun.position.y; lp[2] = sun.position.z;
}
const SUN_LIGHT_D = 68;                                      // 主光离原点的距离（旧月光分支同值）
let _shadowDefer = false;              // 仅 advanceReel 调 applyEnv 期间为 true（见 M7 注释）
/* 光阴流转节流（polish22）：演示⑧⑨站每 0.1s 拨一天，太阳随 doy 移位 ⇒ applyEnv 原来几乎每帧
   拟合 + 重渲 6144² 阴影。开着时与流转同口径：只记 fitDirty，由 lapseShadowTick 按 4Hz 统一做。
   ?lapseshadow=all 退回旧行为（每帧）。 */
let _lapseDefer = false, _lapseAcc = 0;
const LAPSE_SHADOW_ALL = (() => { try { return new URLSearchParams(location.search).get('lapseshadow') === 'all'; } catch { return false; } })();
export function setShadowLapse(on){
  const next = !!on && !LAPSE_SHADOW_ALL;
  if (next === _lapseDefer) return;
  const was = _lapseDefer;
  _lapseDefer = next; _lapseAcc = 0;
  if (was && !_lapseDefer){ flushShadowFit(); renderer.shadowMap.needsUpdate = true; }   // 收尾：别停在旧影上
}
export function shadowLapseOn(){ return _lapseDefer; }
export function lapseShadowTick(dt){
  if (!_lapseDefer) return false;
  _lapseAcc += dt;
  if (_lapseAcc < 0.25) return false;
  _lapseAcc = 0; flushShadowFit(); renderer.shadowMap.needsUpdate = true;
  return true;
}
/* ══ 地表与空气的统一写口（2026-11-24 · 视觉打磨批次 2 · B / C）══════════════════════════════════
   积雪 / 湿地 / 空气含水量这三件事都要"预设直出值 ∨ 余韵水位"，且稳态里余韵还在走 ——
   applyEnv 只在过渡 / 流转期间被调，所以单独成一个写口：applyEnv 末尾调一次，11-loop 每帧 tickLinger 之后再调一次。
   全部从 p（ENV.cur，预设直出）与 ENV.linger 现算、**不就地累乘** ⇒ 幂等，一帧调几次都一样。
   默认（夏晴午、无余韵）：snow 0 / wet 0 / fogK 1 / horizonMix 0 / satK 1 / hillHazeK 1 / reflHaze 0 ⇒ 与改前逐值相同。 */
const _horizonTmp = new THREE.Color();
export function surfaceState(p = ENV.cur){
  const e = lingerEff(ENV.linger, p);
  const dayK = Math.max(0, Math.min(1, p.dayK ?? (1 - (p.starAmount || 0))));
  const air = aerialFromHumidity(airHumidity(p, e.wetExcess), dayK);
  return { ...e, air };
}
export function applySurfaces(p){
  const st = surfaceState(p);
  _surfLast = st;
  _surfGate.sync(ENV.linger, p, surfaceSinkCount());   // 记下这次写入的输入（见 tickLinger 的门）
  snowUniform.value     = st.snowGround;
  snowFastUniform.value = st.snowFast;     // 屋顶 / 石面（12f 的 uSnowFastK 材质）先化
  applyWetness(st.wet);
  const a = st.air;
  scene.fog.density = p.fogDensity * a.fogK;
  /* 地平线：往（已天气去色的）雾色发白。夜里 horizonMix=0 ⇒ 不碰夜空"山≤天"那条钳制的参照。 */
  const su = skyMesh.material.uniforms;
  su.uHorizon.value.copy(a.horizonMix > 0 ? _horizonTmp.copy(p.skyHorizon).lerp(p.fogColor, a.horizonMix) : p.skyHorizon);
  gradePass.uniforms.uSaturation.value = p.grade.saturation * a.satK;
  for (const m of DISTANT_MATS){
    const u = m.uniforms && m.uniforms.uHaze;
    if (!u) continue;
    if (m.userData.baseHaze === undefined) m.userData.baseHaze = u.value;
    u.value = Math.min(0.92, m.userData.baseHaze * a.hillHazeK);
  }
  if (waterSurface && waterSurface.material.uniforms.uReflHaze) waterSurface.material.uniforms.uReflHaze.value = a.reflHaze;
  return st;
}
/* 余韵每帧推进（11-loop 在过渡块 / 流转之后调）：dHours = 本帧流转走过的游戏小时（流转快进时余韵也快进）。
   lingerHold（换季 / 偶得 / 演示）期间水位贴着预设走，过渡落地即解除。 */
/* 2026-11-24 · 第 5 批 · 慢更新分流：余韵水位照旧每帧推进（它是积分量，不能跳帧），但地表三项的现算与写入
   只在输入真的变了时做（12a SurfaceGate：余韵生效值变化 >1e-3 或落回终值、其余输入任何变化、写口新就绪）。
   稳态（无余韵、无过渡）每帧省掉 4 个新对象 + 远山四材质循环 + 天空 / 调色 / 水面 uniform 写。
   applyEnv 末尾的 applySurfaces 不经门且会 sync（过渡 / 流转 / 拖滑杆 / setEnv 都走 applyEnv ⇒ 立即刷新）。
   返回值：与原来一样是 surfaceState（门挡住时返回上次写入的那份，内容等价）。 */
const _surfGate = new SurfaceGate();
let _surfLast = null;
function surfaceSinkCount(){
  let n = 0;
  for (const m of DISTANT_MATS) if (m.uniforms && m.uniforms.uHaze) n++;
  if (waterSurface && waterSurface.material.uniforms.uReflHaze) n += 16;
  return n;
}
export function tickLinger(dt, dHours = 0){
  /* 冻结（门禁自检）：跳过推进，水位定格。⚠️ 与 lingerHold 不同 —— Hold 是"贴着预设走"
     （会 reset 改写水位），Freeze 是"什么都不做"（水位保持自检开始那一刻的值）。 */
  if (!ENV.lingerFreeze){
    if (ENV.lingerHold){
      lingerReset(ENV.linger, ENV.cur);
      if (ENV.t >= 1) ENV.lingerHold = false;
    } else lingerStep(ENV.linger, ENV.cur, dt, dHours);
  }
  if (_surfLast && !_surfGate.dirty(ENV.linger, ENV.cur, surfaceSinkCount())) return _surfLast;
  return applySurfaces(ENV.cur);
}
/* 门禁 / 诊断读：地表门跳过 / 执行了多少帧 */
export function surfaceGateStats(){ return { runs: _surfGate.runs, skips: _surfGate.skips }; }
/* 控制台 / 门禁开关：api 路径（setEnv）是否带余韵。无参只读。 */
export function setAftermathApi(on){
  if (typeof on === 'boolean') ENV.lingerApi = on;
  return ENV.lingerApi;
}

export function applyEnv(p){
  sun.color.copy(p.sunColor); sun.intensity = p.sunIntensity;
  /* ── 主光方向（2026-10-30 · 审查 M3/M4 重写）──
     _sunTrue = 真实太阳方向（p.sunPos，真实太阳模式下可在地平线下）：天空日轮 / 水面波光 / 彩虹认它；
     投影主光另算，分两段**球面插值**，全程连续、不再硬切：
       ① 太阳（钳到地平线上 3°）→ 夜间兜底方向（旧 night 预设的 [-34,52,-22]），权重 = 1 − 白天度；
       ② 再 → 月亮，权重 = mw（月光接管度，本身就是连续量）。
     旧写法 `if (mw > 0.01) sun.position.set(月向)` 在 0.01 处整片换阴影方向（M4），
     而旧模式下暮→夜的 sunPos 线性插值让主光在日落后反而升高（M3）。
     ⚠️ 用 slerp 不用 lerp：黄昏太阳在西、月亮在东，线性插值会掠过零向量、方向乱甩。 */
  _sunTrue.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
  if (_sunTrue.lengthSq() < 1e-9) _sunTrue.set(0, 1, 0);
  _sunTrue.normalize();
  const solarMode = (p.solar || 0) > 0.5;
  const sunArr = _sunArr; sunArr[0] = _sunTrue.x; sunArr[1] = _sunTrue.y; sunArr[2] = _sunTrue.z;   // 复用（mainLightDir 只读入参）
  let lightDir = mainLightDir(sunArr, p.dayK ?? 1, null, 0, solarMode);   // 先不算月亮（月光接管度在下面）
  sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
  /* ── 月亮 → 天空 / 池水 / 主光（2026-09-19 老黄需求）──
     ① 天空与水面只写 uniform：月轮本体在 sky shader 里（它会被平面反射渲进池面，
        所以"池中有月"是自动成立的，不需要另画一个倒影）；
     ② 主光跟着月亮走：夜里那盏"太阳灯"本来就是月光替身（night 预设 0xA8BEE0 / 0.26），
        复用同一盏 → 阴影方向与月光一致，也不多一张阴影贴图（省一次全场深度渲染）。
     ③ 月相（2026-10-30）：uMoonPhase = 被照亮比例（12h moonIllum，按日期或 ENV.moonPhase）；
        月光增益也乘它 —— 新月前后的蛾眉月照不亮园子。 */
  let mw = 0, illum = 1;
  if (p.moonPos){
    _moonV.set(p.moonPos[0], p.moonPos[1], p.moonPos[2]);
    if (_moonV.lengthSq() < 1e-6) _moonV.set(0, 1, 0);
    _moonV.normalize();
    /* 贴地平线时淡出：真实的月出/月落会被大气消光压暗并染红，这里只做压暗（染色会与
       黄昏的暖调打架）。窗口上沿走 MOON_FADE_HI（随 MOON_ARC.peakAlt 定，≈2.9°），
       下沿 0.0028 ≈ 0.16° —— 月亮一离地平线就迅速亮起来，"刚爬上来还很淡"。 */
    const alt = Math.max(0, Math.min(1, (_moonV.y - 0.0028) / MOON_FADE_HI));
    illum = Math.max(0, Math.min(1, p.moonIllum ?? 1));
    /* 月轮可见度：蛾眉月本身就细，亮度只轻压（下限 0.35），形状交给 uMoonPhase 切。 */
    const vis = (p.moonVis || 0) * alt * alt * (3 - 2 * alt) * (illum < 0.02 ? 0 : 0.35 + 0.65 * illum);
    const mu = skyMesh.material.uniforms;
    mu.uMoonDir.value.copy(_moonV);
    mu.uMoonAmount.value = vis;
    if (mu.uMoonPhase) mu.uMoonPhase.value = Math.max(0.02, illum);
    if (waterSurface){
      const wu = waterSurface.material.uniforms;
      if (wu.uMoonDir){ wu.uMoonDir.value.copy(_moonV); wu.uMoonVis.value = vis; }
    }
    /* ── 晴午太阳波光 → 水面（2026-09-21）：与月光同构，但只补水面不补天空（日轮本就在
       sky shader / 平面反射里）。uSunVis = 白天度 × 日光系数 × 晴天：
       ① 白天度用 starAmount 判（夜 1 / 昼 0，日照越深越关，避免夜里把月亮当太阳打出白刺）；
       ② 日光系数 —— 2026-11-22 美术批次 #7 改造：旧版 noonC 只在仰角 0.52~0.72
          （≈31°~46°）起坡 ⇒ 晨暮太阳仰角 10~25° 时**整条金色波光带缺席**，
          水面白天只有正午那一小时有波光，晨光/夕照里池面死寂。
          新版两段式：正午段保持旧口径（0.52 起坡到 0.72 全亮，观感一字不动）；
          低仰角段 0.05~0.52 给 0.35 的**低档恒定值** —— 晨暮太阳斜挂时波光带
          低而长、亮度压到正午的三成半（物理上斜射的镜面反射更弱，观感上
          '金色长带'比'白刺一片'耐看得多）。雨后初晴 + 暮的组合由此第一次
          能看到'夕阳在湿水面拖金'——这正是全项目最上镜的一帧。
       ③ 晴天用 cloudAmount 判 —— 云一厚（>0.82）就关，阴雨雪/阴天整片不闪。
       ⚠️ 真实太阳模式下方向取**真实太阳**（_sunTrue），旧模式沿用主光方向（同旧行为）。 */
    if (waterSurface){
      const wu = waterSurface.material.uniforms;
      if (wu.uSunDir){
        const sd = solarMode ? _sunTrue : _tmpV.set(lightDir[0], lightDir[1], lightDir[2]);
        wu.uSunDir.value.copy(sd);
        /* 公式搬进 12a waterSunGates（2026-11-23，纯函数可单测）：uSunVis 口径一字不变；
           焦散另取 caustic（只正午段）—— 低仰角档是给波光的，焦散在晨暮该归零。 */
        const g = waterSunGates(sd.y, p);
        wu.uSunVis.value = g.sunVis;
        if (wu.uCausticVis) wu.uCausticVis.value = g.caustic;
      }
    }
    /* 主光交给月亮的前提是**真的入夜了**：starAmount 是现成的"夜色深度"通道。
       黄昏月亮虽已升起，但太阳还在西边压着 —— 那时把主光拽向东方会出现"夕阳还在、影子从东边来"的穿帮。
       0.45→0.85 这一段就是日落到月升的交接。 */
    const nightness = Math.max(0, Math.min(1, p.starAmount || 0));
    const ss = Math.max(0, Math.min(1, (nightness - 0.45) / 0.40));
    mw = vis * ss * ss * (3 - 2 * ss);
    if (mw > 0){
      _moonArr[0] = _moonV.x; _moonArr[1] = _moonV.y; _moonArr[2] = _moonV.z;
      lightDir = mainLightDir(sunArr, p.dayK ?? 1, _moonArr, mw, solarMode);
      sun.color.lerp(MOON_LIGHT, 0.75 * mw);
      sun.intensity = p.sunIntensity * (1 + 0.95 * mw * (0.4 + 0.6 * illum));
    }
  }
  /* 距离：真实太阳模式恒 68；旧模式白天保持 sunPos 原长（阴影拟合口径不变），月光接管时向 68 过渡。 */
  const baseLen = Math.hypot(p.sunPos[0], p.sunPos[1], p.sunPos[2]) || SUN_LIGHT_D;
  const LD = solarMode ? SUN_LIGHT_D : baseLen + (SUN_LIGHT_D - baseLen) * mw;
  sun.position.set(lightDir[0] * LD, lightDir[1] * LD, lightDir[2] * LD);
  /* 2026-10-29（审查 M8）：发布主光的最终基准（含月光增益），烟花按它乘系数；
     ENV.cur.sunIntensity 不含月光增益，不能当基准。 */
  sun.userData.envI = sun.intensity;
  /* ── 物体影子强度随天气（2026-09-28 用户："阴霾和薄雾不该有影子"）──
     sun.shadow.intensity 是 three r155+ 的公开通道（shader 端 mix(1.0, shadow, k)）：
     阴影深度图照常渲，只调"影子的存在感"⇒ 阴/雾切换零额外渲染成本。
     阴霾/薄雾 → 0（漫射光投不出边界清晰的硬影）；晴/暴雨/雪 → 1。缺键兜底 1
     （探针重放旧参数集、或未过天气层的路径都不会误关影子）。 */
  sun.shadow.intensity = (p.shadowK === undefined ? 1 : p.shadowK);
  /* 阴影视体自适应（2026-09-18 重写，见 fitShadowCamera 处的长注释）：
     旧写法是「固定 ±28/±24，再按 1/仰角 放大」—— 那个旋钮的理由是错的
     （ortho 视体的 XY 只需要罩住投射物**轮廓**，影长由 near/far 承担），
     而且固定盒本来就比园子轮廓小 8m，盒外的影子边界会被硬切成一条亮缝。
     现在改成把投射物包围盒的 8 个角投到光空间直接拟合，永远刚好罩住全场。
     只在光向真的动了才重算（静止时防抖，免得每帧刷新投影矩阵）。 */
  if (Math.abs(sun.position.x - (sun.userData.lastFitPos ? sun.userData.lastFitPos[0] : 1e9)) > 0.01 ||
      Math.abs(sun.position.y - (sun.userData.lastFitPos ? sun.userData.lastFitPos[1] : 1e9)) > 0.01 ||
      Math.abs(sun.position.z - (sun.userData.lastFitPos ? sun.userData.lastFitPos[2] : 1e9)) > 0.01){
    /* 2026-10-29（审查 M7）：流转中 advanceReel 每帧调本函数、光向每帧都超阈值 ⇒ 原来每帧
       全量重渲 6144² 阴影，它那边的 4Hz 节流形同虚设。流转时只记脏，拟合+重渲交给 advanceReel
       按 4Hz 做（不拟合就不重渲：shadow.matrix 只在阴影 pass 里更新，图与矩阵始终配套）。 */
    if (_shadowDefer || _lapseDefer){ sun.userData.fitDirty = true; }
    else {
      setLastFitPos();
      fitShadowCamera();
      renderer.shadowMap.needsUpdate = true;
      sun.userData.fitDirty = false;
    }
  }
  amb.color.copy(p.ambColor);  amb.intensity = p.ambIntensity;
  fill.color.copy(p.fillColor); fill.intensity = p.fillIntensity;
  hemiLight.color.copy(p.hemiSky); hemiLight.groundColor.copy(p.hemiGround);
  hemiLight.intensity = p.hemiIntensity;

  scene.fog.color.copy(p.fogColor); scene.fog.density = p.fogDensity;
  /* 夜段雾色上限（交接遗留 #7）：雾色明度不许高于天光 ——
     否则"夜+浓雾"里被雾吞掉的远山会比天空还亮（fogGray 把夜雾往亮灰拉，
     scene 侧比值收敛到 1.05 后渲染实测仍是亮斑：ACES tone mapping 对暗部有
     toe 抬升，雾色在屏幕上被额外提亮，所以 scene 侧必须压到天空的 0.9 倍）。
     以地平线天光为参照、**仅暗环境启用（白天天空亮、比值恒满足不触发）**；
     ⚠️⚠️ 2026-10-03 把这句话的**后半句证伪了**，但仍**保持原行为不改**（见下）；
     multiplyScalar 保色相，夜里仍是蓝黑调。

     ── 2026-10-03 量证（未改行为，记录在此防重复研究）──────────────────────
     原注释写的"白天天空亮、比值恒满足不触发"**方向是错的**：
     正午 `skyHorizon` #DCE7EC(lum 0.898) 与 `fogColor` #DCE3E2(lum 0.884) 只差 **1.4%**，
     比值满足**不是因为雾色不会再亮，而是因为雾色本来就和天光几乎同值**。
     实测（`outputs/_diag/band-scan.mjs`，正午·夏·晴·默认机位 1400×800）：
       · 176m 处 Exp2 雾吃掉 **57%** ⇒ 最远那层远山被 57% 混进一个"与天空同值"的颜色；
       · 四层叠剪影的**后两层整体并进天空**（far 层 176~207 vs 天 193~206）；
       · 画面上幅 y 48~101 是一条「天 100% · 亮度 ≥200 · 园景 0%」的平白带；
       · 而默认机位可见的天空只有地平线以上 **0~3°**（俯角 19.3° + 半 FOV 22.5°）
         ⇒ 整片可见天幕都落在 horizon 色里，本来就没有梯度。
     ⇒ 曾**试行**把本条钳制扩到全天候（亮环境 0.90），实测**收益只有约 1 luma**：
       `hill-guard` 脊线对比 −7.21 → −8.00，远层亮度 −2~3（因为 `lumOf` 算的是**线性**
       空间亮度，0.90 的线性比只相当于约 0.955 的 sRGB 比，而 multiplyScalar 也发生在线性空间）。
       **但代价是打破了 mist-guard §1「白天不该被钳位误伤」这条明确的设计保证
       （它断言"正午 scene 雾色 = 参数雾色"，当场报红，且那条判据守的是真意图、不是坏判据）。**
       收益 1 luma vs 打破既有白天观感保证且**无法在真屏上验收** ⇒ **已回退**。
     ⇒ 真正的修法不在这一条（幅度不够），在**山体卡片环向覆盖**（最远一层 8 张 × 26~54m
       ≈ 320m 对周长 1106m 只有 29% 覆盖）或**天端配色**，两条都是需要真屏拍板的美术取舍。
       完整数据与两个选项见 README「P1-0」。 */
  const hLum = lumOf(p.skyHorizon);
  if (hLum < 0.30){
    const fLum = lumOf(scene.fog.color);
    /* ⚠️ 系数 0.90 → **0.86**（2026-09-27，修 night+mist 的既存红：山 64.07 vs 天 62.42）。
       为什么 0.90 不够：这条钳制的**参照 `hLum` 本身就是被 mist 抬起来的**
       （`ENV_WEATHER.mist` 的 fogGray=0.26 把 skyHorizon 往亮灰拉）⇒ 上限 `hLum*0.90`
       水涨船高，钳制等于没做。实测越界幅度虽只有 0.15（容差 1.5 之上的边缘），
       但方向是"剪影反白发亮"，一眼假，必须压下去。
       0.86 仍**只在暗环境**触发（`hLum < 0.30`），白天天光恒远大于雾色 ⇒ 不影响日景；
       且它同时压低了雾本身，夜+浓雾的"雾里看山"会更有层次（山更暗、雾仍淡）。
       ⚠️ 别为了让它变绿去动 probe/mist-guard.mjs 的容差 —— 那条容差 1.5 有注释交代
       （山体基础色 + 抗锯齿抖动），产品侧压暗才是正解。 */
    const fMax = Math.min(hLum * 0.86, 0.15);
    if (fLum > fMax) scene.fog.color.multiplyScalar(fMax / fLum);
  }
  /* 环境贴图强度随天光走（见 ENV_BAKE_LUM 处的说明）：否则夜景里的石材/木材/水面
     仍在反射白天的天空，明明白墙已经暗下去了。
     ⚠️ 2026-09-25：反射**色**由 setEnvPreset 按时段缓存贴图解决（见下），
        这里只负责把**强度**标量调对 —— 两者互补，不要删掉任何一边。 */
  const curLum = (lumOf(p.skyTop) + lumOf(p.skyHorizon)) * 0.5;
  if (scene.environmentIntensity !== undefined){
    scene.environmentIntensity = Math.max(0.08, Math.min(1.25, curLum / ENV_BAKE_LUM));
  }
  /* PMREM 按时段缓存（2026-09-25）：不在 applyEnv 里调用（它会每帧兜底触发），改为
     在 setEnv 的时段变化后一次性切换缓存。稳态零重烘，过渡期间也不重烘（过渡用缓存的旧贴图）。 */
  // setEnvPreset 已移到 setEnv() 中时段变化后调用
  /* 远山 albedo 跟天光走（见 DISTANT_MATS 处的说明）：四层远山是 MeshBasicMaterial，
     不吃任何光，不跟着天光压暗的话夜里会在夜空上发亮（山 35.4 vs 天 16.9 的实测）。
     与上面 environmentIntensity **同源同算**，山和它背后的天同步变暗。
     floor 0.06：留一丝轮廓，别纯黑成一块死斑（夜山仍应有极淡的剪影可读）。
     ⚠️ 每次都从 baseColor 重算，不要就地乘 —— 就地乘会逐帧累积衰减成纯黑。
     ⚠️ 2026-09-22 晚曾把"柱状远树"也挂进这张表；2026-09-23 该层整层删除，本表回到四层远山。 */
  const hillAmb = Math.max(0.06, Math.min(1.0, curLum / ENV_BAKE_LUM));
  for (const m of DISTANT_MATS){
    m.color.copy(m.userData.baseColor).multiplyScalar(hillAmb);
    /* F6：山脊向雾色垂直渐变的目标色由 ShaderMaterial 的 fogColor uniform
       承担，three 每帧按 scene.fog 自动刷新，这里不用手动同步。 */
  }
  /* 梅花自发光跟天光走（2026-10-24 · 扫图发现"冬季夜里整团自发光，像会亮的红树"）：
     原值是常量（花瓣 0.75 / 花苞 0.55，2026-10-07 为"冬季暗光里看得见花色"加的）。
     白天没问题；夜里环境亮度只剩 ~8% ⇒ 花比背景亮一个数量级，读作发光树。
     系数 = 0.33 + 0.67×amb：白天（amb≈1）逐字不变；夜里压到 ~0.38 倍
     （红 0.75→0.29、黄 0.75→0.29 —— 黄的发光色亮度本来就是红的两倍多，必须一起压）。
     ⚠️ 每帧从 base 重算（与 hillAmb 同款纪律，不就地乘，否则逐帧累积）；
     花苞/凋谢两份材质一起带。plum-guard 的缺陷态对照在同任务内设值即渲，不受本行影响。 */
  const plumK = 0.33 + 0.67 * Math.min(1, curLum / ENV_BAKE_LUM);
  for (const m of [MAT.plumBlossomRed, MAT.plumBlossomYellow, MAT.plumBud, MAT.plumWithered]){
    if (!m) continue;
    if (m.userData.plumBaseEI === undefined) m.userData.plumBaseEI = m.emissiveIntensity;
    m.emissiveIntensity = m.userData.plumBaseEI * plumK;
  }

  const su = skyMesh.material.uniforms;
  su.uTop.value.copy(p.skyTop);
  if (p.skyMid) su.uMid.value.copy(p.skyMid);
  su.uHorizon.value.copy(p.skyHorizon);
  su.uSunColor.value.copy(p.sunDisk);
  /* 日轮方向：真实太阳模式下取**真实**太阳（落山就到地平线下、天上不再挂"第二个月亮"，审查 L6/M3）；
     旧模式沿用主光方向（含月光替身，旧行为）。 */
  if (solarMode) su.uSunDir.value.copy(_sunTrue); else su.uSunDir.value.copy(sun.position).normalize();
  su.uCloudTint.value.copy(p.cloudTint);
  su.uCloudAmount.value = p.cloudAmount;
  // 阴天没有可见日轮 —— 阴霾给 diskFade=1 把天光里的日轮彻底抹掉，
  // 否则"阴天"的画面上会挂着一个亮太阳，一眼假
  su.uDiskFade.value = p.diskFade !== undefined ? p.diskFade : 0;
  /* 银河 / 余辉 / 星点门（2026-11-23 · 视觉打磨批次 1，见 12a fxGates 头注释 ①①b②）。
     走 applyEnv ⇒ 烟花 / 闪电收尾重跑 applyEnv 时一并复位，切天气随 mixInto 缓动。
     星点：云量越大越少（原式），2026-11-26 起再按空气含水量收（薄雾夜不再比晴夜星多）。 */
  const fx = fxGates(p);
  su.uStarAmount.value = fx.starPts;
  if (su.uMilkyWay) su.uMilkyWay.value = fx.milkyWay;
  if (su.uSunGlow) su.uSunGlow.value = fx.sunGlow;
  /* 七色彩虹（2026-09-30 雨后初晴 · 二轮）：虹心方向。
     ⚠️ **方位严格取太阳的反方向**（真实成因：背对太阳才看得到彩虹），但**仰角被抬起**
        到虹弧能落在天上 —— 因为物理上：正午（太阳仰角约 48°）反日点在地平线下同样角度，
        虹弧整体落到地平线以下 ⇒ **看不到**；而面板默认时段正是正午 ⇒ 用户一选这个场景
        永远看不到彩虹（实测反日点仰角恒为 −24°）。这是**明确的艺术性让步**：
        保方位（背对太阳）、抬仰角（保证可看）。targetElev = 0.62 − 太阳仰角×0.55
        （钳在 −0.25~0.45 rad ≈ −14°~26°），虹弧（42° 半径）便落在天上 20~60°。
     ⚠️ 太阳没升起来就没有虹（夜里/日出前）；夜里另按 uStarAmount 门控。
     ⚠️ **虹轴仰角定在 −15°~−24°**（2026-10-01 二次实测）：弧顶仰角 = 虹轴仰角 + 42°，
        所以 −15° ⇒ 弧顶 27°、−24° ⇒ 弧顶 18°。这是"虹落在园墙上方、不顶到画框
        上沿"的位置（改前是 −8°~−12° ⇒ 弧顶 30°~34° ⇒ 纵向 0%，虹顶压在画面顶端，
        老黄反馈"又高又远"）。
        真实成因是虹心恒与太阳反向、仰角 = −太阳仰角；正午太阳 47° 时虹心在地平线下
        47°、整条虹**物理上不可见** —— 抬到 −15°~−24° 是明确的艺术性让步
        （让彩虹在园林里看得见），别"修正"回物理值。
        第一版曾按物理取 target=0.62−太阳仰角×0.55，正午算出 9° ⇒ 弧顶 49°
        ⇒ **整条弧在画面外**。 */
  {
    /* ⚠️⚠️ 第九轮（2026-10-02，老黄："这个彩虹弧度太低了，角度不对，做得弧度再大一些，
       高一些；颜色过于鲜艳已经不真实了"）：虹的**几何本体**换成了 02-scene 里的
       **世界空间大拱**（那里有完整定案：球面环方案在默认机位 ±36° 窄视野里，矢高被
       几何锁死在 4~6°，"弧度太低"调参数原理上救不了 —— 前八轮一直在调错的东西）。
       ⇒ 方位（CAM_AZ）、弧窗（ARC_HALF/uArcAzOff）、虹轴仰角（target）这些
       **只有球面环才需要**的旋钮全部作废，本块只剩**强度通道**一条线：
         天气开关 × 时段乘子 rainbowMul × 白天门控 dayK × 夜间星量门控。
       ⚠️ rainbowMul（暮 2.20）是第八轮为"暮色暖背景同化暖色段"加的补偿，
       大拱几何下浓度整体降了一档（饱和 1.18 / 亮度 1.02），实测后可能要回落 ——
       先保留观察，别提前动。 */
    const sd = su.uSunDir.value;
    const sunElev = Math.asin(Math.max(-1, Math.min(1, sd.y)));
    const dayK = Math.max(0, Math.min(1, (sunElev - 0.02) / 0.12));
    const ru = rainbowMesh.material.uniforms;
    ru.uRainbow.value = (p.rainbow || 0) * (p.rainbowMul ?? 1) * dayK * (1 - Math.min(1, su.uStarAmount.value / 0.35));
  }

  renderer.toneMappingExposure = p.exposure;
  bloom.strength = p.bloomStrength;
  bloom.radius   = p.bloomRadius;
  bloom.threshold = p.bloomThreshold;
  if (gtaoPass) gtaoPass.blendIntensity = p.gtaoBlend;

  const gu = gradePass.uniforms;      // 写 pass 自己那份（模板是死的，见 composer 处的说明）
  gu.uContrast.value   = p.grade.contrast;
  gu.uSaturation.value = p.grade.saturation;
  gu.uWarmHi.value.copy(p.grade.warm);
  gu.uCoolLo.value.copy(p.grade.cool);
  gu.uSplit.value      = p.grade.split;
  gu.uVignette.value   = p.grade.vignette;

  lanternMat.emissiveIntensity = p.lamp * 1.15;
  if (lanternMat.userData.uLampS) lanternMat.userData.uLampS.value = p.lamp * 1.15;   // SSS 纸粒强度与发光同步
  /* 堂内暖光透窗（2026-11-22 · 美术批次 #10）：窗纸衬板随同一盏"夜灯"通道点亮。
     夜 1 ⇒ 0.55、暮 0.25 ⇒ 0.14、昼 0。与灯笼同步过渡（同吃 p.lamp，mixInto 缓动），
     灯会档一并亮。强度低于 bloom 阈值 ⇒ '透暖'不是'光晕'。 */
  /* 2026-11-23：再乘"太阳够低"（12a fxGates ⑤）—— 真实太阳模式下午按正午度混"暮"预设，lamp 从
     14:50（春，仰角 44°）就 >0.05，16:45 仰角 20° 已到 0.1375，大太阳下窗纸在发光。暮锚点（7°）值不变。 */
  MAT.latticeBack.emissiveIntensity = fx.hallWarm;
  MAT.palaceSilk.emissiveIntensity = fx.hallWarm * 1.5;   // polish8b 堂内宫灯：与窗纸透暖同通道（夜 0.83 / 暮 0.21 / 昼 0）
  /* polish8c 夜里灯火：窗纸 / 外屋衬板 / 堂内点光源同吃 fx.hallWarm（夜 0.55、暮 ≈0.14、昼 0）。 */
  MAT.winPaper.emissiveIntensity = fx.hallWarm * 0.95;
  MAT.latticeBackOut.emissiveIntensity = fx.hallWarm * 0.30;
  if (HALL_GLOW.light) HALL_GLOW.light.intensity = HALL_GLOW.base * (fx.hallWarm / 0.55);
  /* ⚠️ 自发光 3.4 → 1.15（2026-09-21 方案 n2 二轮·特写实测）：3.4 在 ACES+bloom
     下把灯身整体打成纯白，"宫灯"退化成光球，腰鼓轮廓/纸纹/顶珠全部淹没。
     1.15 仍在 bloom 阈值 0.90 之上 → 光晕照旧挂得住，但灯面保留纸纹明暗，
     远看是亮点、近看是灯笼。 */
  /* 灯笼点光 = lamp 通道的第二个消费端（第一个是自发光强度）。
     以前这里**没人接线**：worldLights 被填进去却从没被读过，于是那两盏灯
     白天也以固定强度亮着 —— 既浪费又不真实。现在按时段走：晨/午 lamp=0 → 全灭，
     暮 0.25 → 微亮，夜 1.0 → 全亮。
     ⚠️ 只调 intensity、绝不切 visible：Three 的材质 program 缓存 key 含"参与渲染的灯数"，
     隐藏一盏 = 灯数变化 = 全场材质重新编译（几百毫秒卡顿）。强度归零仍占一点 ALU，
     换来的是切换环境时零重编译 —— 这笔交换是值的。 */
  for (const L of worldLights) L.intensity = L.userData.base * p.lamp * (L.userData.flick ?? 1);
  if (_lampVol){ _lampVol.uniforms.uLamp.value = p.lamp; _lampVol.uniforms.uRain.value = p.rainAmount || 0; }  // 体积光锥 alpha/散射随灯与雨
  if (_groundSplashMat){ _groundSplashMat.uniforms.uLamp.value = p.lamp; _groundSplashMat.uniforms.uRain.value = p.rainAmount || 0; }

  // 核显档的水面用天空色近似反射，天空一变它也要跟着变
  if (waterSurface){
    const wu = waterSurface.material.uniforms;
    if (wu.uSkyTop)     wu.uSkyTop.value.copy(p.skyTop);
    if (wu.uSkyMid && p.skyMid) wu.uSkyMid.value.copy(p.skyMid);
    if (wu.uSkyHorizon) wu.uSkyHorizon.value.copy(p.skyHorizon);
  }

  /* ── 季节：植被色调 / 存在性 / 动物行为 ── */
  seasonMixUniform.value = p.tintMix;
  /* 柳帘季节亮度：tint 是保明度换色，压不出"春芽发亮/夏翠深"的明度差 ——
     直接驱动叶帘材质底色。P3：通过参数集插值，避免季节切换瞬间跳变。 */
  MAT.willowLeaf.color.setScalar(p.willowLeafBrightness ?? (ENV.season === 'spring' ? 1.30 : 1.00));
  /* 竹叶春芽提亮（2026-09-16 用户反馈"春/夏竹叶无差别"）：seasonTint 换色是
     **保明度**的 —— 嫩绿 #8ecb58 的明度被 shader 拉回与本色一致（sLum/tLum≈0.42），
     春竹叶实际 = 本色 ×0.42 的暗绿，与夏几乎同色。与 willowLeaf 同一对策：
     copy 基色后乘季节亮度（春端点 1.35/1.25）。copy 基色防 applyEnv 逐帧调用累积。 */
  MAT.leaf.color.copy(MAT._leafBase); MAT.leafDeep.color.copy(MAT._leafDeepBase);
  MAT.leaf.color.multiplyScalar(p.bambooLeafBrightness ?? 1.0);
  MAT.leafDeep.color.multiplyScalar(p.bambooDeepLeafBrightness ?? 1.0);
  /* 芭蕉假茎冬季枯株：压掉环境反射 —— 否则 PMREM 里草地/天空的绿会把
     tint 的枯黄褐（0x9C8A58）洗回暗橄榄绿，萧瑟残株读不出来。P3：参数集插值。 */
  MAT.banana.envMapIntensity = p.bananaEnvMapIntensity ?? ((ENV.season === 'winter') ? 0.05 : 0.5);
  MAT.banana.roughness = p.bananaRoughness ?? ((ENV.season === 'winter') ? 0.96 : (MAT.banana.userData.dryRough || 0.7));
  /* 芭蕉冬态浓度（2026-12-03）：0 = 夏叶常绿、1 = 枯叶黄褐且叶尖下垂。
     由 12g 的 SEASON_MATERIAL_TARGETS 给端点、mixInto 过渡插值；
     uBananaDry 是 06m 里的模块级共享 uniform，冠层叶材质（GLB/替身）都引用同一对象。
     枯叶**不消失**（多年生草本：冬天枯叶仍挂在假茎上），所以这里只改外观不改显隐。 */
  bananaDryUniform.value = p.bananaDry ?? (ENV.season === 'winter' ? 1 : 0);
  for (const [mat] of SEASON_TINT_MATS){
    const u = mat.userData.seasonTint;
    const c = p[mat.userData.seasonKey];
    if (u && c) u.value.copy(c);
  }
  /* ⚠️ 2026-10-27 复核：这里原来连续调了**两次** collectSeasonGLB()（:349 与下方
     applyPresence 之后各一次），每次内部 2 个 world.traverse ⇒ 过渡期每帧 4 遍全园点名。
     两次之间没有任何代码读 seasonGLB ⇒ 第一次是纯重复，删掉。稳态后由 12f 的
     早退守卫兜住（见 collectSeasonGLB 的 _glbSettled），迟到资产走 onAssetAttached。 */
  if (window.__ENVDBG){
    const wl = seasonMeshCache.get(MAT.wisteria) || [];
    const visBefore = wl.map(o=>o.visible?1:0).join('');
    console.log('[ENVDBG] p.wisteriaShow=' + p.wisteriaShow + ' cacheLen=' + wl.length +
                ' visibleBefore=' + visBefore.slice(0,20) + ' label=' + p.weatherLabel);
  }
  applyPresence(p);
  collectSeasonGLB();
  applyGLBSeason(p);
  for (const it of willowLeafInsts) it.o.count = Math.max(0, Math.round(it.max * p.willowLeaf));
  /* 竹叶季节叶量：春稀（0.55，抽竿后刚长叶）→ 夏茂（1.0）→ 秋微落（0.85）→ 冬常绿稍疏（0.65） */
  for (const it of bambooLeafInsts) it.o.count = Math.max(0, Math.round(it.max * p.bambooLeaf));
  /* 蜻蜓：季节管"存不存在"，天气管"飞不飞"。
     暴雨/风雪里蜻蜓是停栖的，不该照常游弋 —— 这是之前漏掉的一层天气修正。 */
  {
    /* 2026-11-24（批次 2 · A）：判据收进 12a natureGates —— 旧 rain>0.4 放过了细雨（夏 0.342 / 春 0.304），
       且没有昼夜门（夏夜 21:30 七只游弋 + 两只停栖全在）。现：雨 >0.12 / 雪 / 大风 / 冬 / 白天度 ≤0.35 全收。 */
    const dfOn = natureGates(p, ENV.season, effectiveWeather()).dragonfly;
    for (const d of dragonflies) d.visible = dfOn;
    /* 停栖蜻蜓同口径。这里只写开关，位置在渲染循环里逐帧算（隐藏期间不更新，重现时从停栖态重算）。 */
    setPerchShowOK(dfOn);
    /* 大雁（2026-09-30）：按**季节**迁徙（春/秋 gooseShow=1，夏/冬 0 ⇒ 整队隐藏）。
       ⚠️⚠️ 2026-10-05 老黄："春秋季大雁在狂风暴雨场景依旧在天上飞，这个不合理" ⇒ 加**恶劣天气落地**：
       判据用**参数**而不是天气名（`rainAmount / snowAmount` 够大就不飞）—— 真雁遇狂风暴雨/风雪会落地
       避险；薄雾、雨后初晴（rain=0）照飞，小雨也照飞（原注释"雁在雨天照样飞"对小雨成立、对暴雨不成立）。
       ⚠️⚠️ 2026-10-02 第九轮：顺带按季节写**飞行方向**（老黄："从整个画面中从左到右
       （春季），从右到左（秋季）"）：春 +1（西→东 = 画面左→右）、秋 −1。
       dirSign 只在过渡期间（applyEnv 被调时）写 —— 但换季是 3s 过渡里发生的事，
       用户会看到"方向在 3 秒内翻转"，这正是期望的（南飞/北飞本来就是渐变的）。
       ⚠️ 立即生效：若用户正处在 gap 间隙（整队在画外），下一个波次就按新方向来，
       画面里读不出"方向突变"；不必为此中断当前波次。 */
    const fowlGrounded = (p.rainAmount || 0) > 0.5 || (p.snowAmount || 0) > 0.5;
    const gooseOn = p.gooseShow > 0.03 && !fowlGrounded;
    for (const g of geese) g.visible = gooseOn;
    GOOSE.dirSign = (ENV.season === 'autumn') ? -1 : 1;
  }
  for (const tw of swimTurtles) tw.visible = p.turtleShow > 0.03;

  /* ── 天气：风 / 积雪 / 湿地 ──
     ⚠️ 这里**不写** WIND.uWindStrength：applyEnv 只在过渡期间被调用，
     写在这里会立刻被每帧的 updateWind 覆盖（实测底值 2.2 → 0.153）。
     风力统一由 updateWind 每帧合成，这里只交代"阵风该有多猛"。 */
  gust.peakMul = p.gustMul !== undefined ? p.gustMul : 1;   // 狂风下随机阵风不再叠得很高
  if (p.snowTint) snowTintUniform.value.copy(p.snowTint);
  /* 积雪 / 湿地 / 空气含水量统一走 applySurfaces（批次 2 · B/C）：余韵水位与预设取大，
     稳态（无过渡、无流转）时由 tickLinger 每帧单独调它，不必整套 applyEnv。 */
  applySurfaces(p);

  /* 界面主题直接由**时段轴**决定，不由渲染出来的颜色反推。
     走这条路之前试过两种"算亮度"的写法，都栽在同一件事上：天气会改天色。
       · 用雾色：天气的"天光压灰"把雾色抬到中灰（夜+银装素裹 #767b81，亮度 0.196）
       · 用天空色：同一个压灰把 skyTop 从 #0b1220 抬到 #71767d（亮度 0.178）
     两次都是"夜里的暗场景"被判成亮场，面板在夜景里闪回一块白疙瘩。
     昼夜本来就是时段轴的语义（夜里就是暗），它有确定答案、不被任何天气手段污染，
     也正好对应面板上"晨/午/暮/夜"那四个字。暮色仍算亮场（面板压在夕阳上依然读得清）。 */
  const dark = (ENV.time === 'night');
  // 亮场：近黑字 + 暖白衬底（对比度由衬底兜底）
  // 暗场：暖白字 + 深衬底。字色不用纯白，夜里纯白会眩
  /* ⚠️ applyEnv 在 2.8 秒过渡里是**逐帧**被调用的，而主题只跟"时段轴"这个离散量有关：
     9 条 CSS 变量 × 168 帧 = 1500 次重复 DOM 写。只在真正翻转时写一次。 */
  if (dark !== uiLastDark){
  uiLastDark = dark;
  uiRoot.style.setProperty('--ui-fg',      dark ? '#f2efe6' : '#121417');
  uiRoot.style.setProperty('--ui-fg-dim',  dark ? '#dcd8ce' : '#26292e');
  uiRoot.style.setProperty('--ui-fg-hint', dark ? '#c4c0b6' : '#3a3e44');
  uiRoot.style.setProperty('--ui-panel',   dark ? 'rgba(18,22,28,.62)' : 'rgba(246,246,243,.60)');
  uiRoot.style.setProperty('--ui-bg',      dark ? 'rgba(52,58,68,.60)' : 'rgba(255,255,255,.50)');
  uiRoot.style.setProperty('--ui-bd',      dark ? 'rgba(232,230,224,.45)' : 'rgba(40,40,40,.42)');
  uiRoot.style.setProperty('--ui-sh',      dark ? '0 1px 3px rgba(0,0,0,.85)' : '0 1px 0 rgba(255,255,255,.75)');
  uiRoot.style.setProperty('--ui-on-bg',   dark ? 'rgba(240,236,226,.95)' : 'rgba(30,34,40,.92)');
  uiRoot.style.setProperty('--ui-on-fg',   dark ? '#14171c' : '#ffffff');
  /* ── polish11 · T1 面板表面令牌（index.html:root 里定义的白天值由 CSS 兜底）──
     只有 5+3 条，与上面那组按同一"翻身才写"的节流：夜↔昼各写一次，过渡帧不重写。
     暗色取"深玻璃"而不是纯黑：宣纸风格里纯黑会像挖了个洞（与既有 --ui-panel .62 同族）。 */
  uiRoot.style.setProperty('--ui-surface',      dark ? 'rgba(22,26,32,.80)'  : 'rgba(246, 246, 243, .94)');
  uiRoot.style.setProperty('--ui-surface-2',    dark ? 'rgba(38,44,54,.78)'  : 'rgba(246, 246, 243, .94)');
  uiRoot.style.setProperty('--ui-line',         dark ? 'rgba(214,202,178,.34)' : 'rgba(96, 72, 48, .85)');
  uiRoot.style.setProperty('--ui-line-soft',    dark ? 'rgba(214,202,178,.22)' : 'rgba(96, 72, 48, .55)');
  uiRoot.style.setProperty('--ui-ink',          dark ? 'rgba(240,236,226,.94)' : 'rgba(30, 32, 28, .92)');
  uiRoot.style.setProperty('--ui-ink-dim',      dark ? 'rgba(206,198,182,.80)' : 'rgba(96, 72, 48, .85)');
  uiRoot.style.setProperty('--ui-bubble-bg',    dark ? 'rgba(240,236,226,.95)' : 'rgba(30, 32, 28, .92)');
  uiRoot.style.setProperty('--ui-bubble-fg',    dark ? '#14171c' : '#F0E4C8');
  uiRoot.style.setProperty('--ui-line-wash',    dark ? 'rgba(214,202,178,.14)' : 'rgba(96, 72, 48, .12)');
  /* polish12 · A1：不透明淡字。夜间 #B8AE9C 对深玻璃 #161A20 = 7.96:1、对按钮底 #262C36 = 6.40:1；白天值同 index.html:root */
  uiRoot.style.setProperty('--ui-ink-mute',     dark ? '#B8AE9C' : '#5E5446');
  /* polish12 · A4 追加：hint 色条。夜里提亮一档，免得淡赭在深玻璃上发闷 */
  uiRoot.style.setProperty('--ui-hint',         dark ? '#D6B58A' : '#C49A6C');
  }
  /* PMREM 排队的那张在过渡落地那一帧换上（见 syncEnvMap）：反射与光照同步到位。 */
  if (_envMapPending && ENV.t >= 1) flushEnvMap();
  /* polish12 · A5：过渡期给 #env 挂 .transitioning（细线呼吸）。
     为什么放这里：applyEnv 过渡期每帧都被调、落地那帧（含 snap 的 903 行）也会调，读 ENV.t 不必碰 11-loop；
     只在 t 跨越 1 时写类 ⇒ 不每帧写 DOM。 */
  const _tr = ENV.t < 1;
  if (_tr !== _envTrans){ _envTrans = _tr; document.getElementById('env')?.classList.toggle('transitioning', _tr); }
}
let _envTrans = false;

/* ══ 植被季节表现 + 存在性 + 积雪/湿地 ⇒ 已移入 12f-season.js（2026-10-05 拆分）════════════
   原 403~780 行整块搬走（纯搬家，除 11 个声明补 export 前缀外逐字未改）；对外的 import / 转出在
   文件顶部那一处。applyEnv 里要用的 SEASON_TINT_MATS / seasonMixUniform / seasonMeshCache /
   snowUniform / snowTintUniform / willowLeafInsts / bambooLeafInsts 都从那边 import 回来。 */

/* ══ 四季自动演示（2026-09-25 · 计划书 Phase 3 第 8 项）══════════════════════
   与 REEL 的时辰流转不同：这里只推进 season，并复用导览机位与字幕。
   默认不自动播放，只由按钮启动；任意手动操作立即停止并恢复控制权。 */
const SEASON_DEMO_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_DEMO_SHOTS = ['hall', 'pavilion', 'hero', 'overview'];
export const SEASON_DEMO = { on: false, phase: 'idle', idx: 0, hold: 0,
                             flyDur: 7, holdDur: 3.5, history: [] };
function syncSeasonDemoBtn(){
  const b = envEl && envEl.querySelector('[data-act="season-demo"]');
  if (!b) return;
  b.classList.toggle('on', SEASON_DEMO.on);
  b.setAttribute('aria-pressed', SEASON_DEMO.on ? 'true' : 'false');
  b.textContent = SEASON_DEMO.on ? '四季停■' : '四季▸';
}
function stopTourForDemo(){ if (TOUR.on) tourStop(); }
export function stopSeasonDemo(reason = 'manual'){
  if (!SEASON_DEMO.on) return false;
  SEASON_DEMO.on = false; SEASON_DEMO.phase = 'idle'; SEASON_DEMO.hold = 0;
  cancelCamFly('season-demo');
  hideCaption('season-demo');
  syncSeasonDemoBtn();
  return true;
}
function enterSeasonDemo(i, flyDur = SEASON_DEMO.flyDur){
  const idx = ((i % SEASON_DEMO_ORDER.length) + SEASON_DEMO_ORDER.length) % SEASON_DEMO_ORDER.length;
  const season = SEASON_DEMO_ORDER[idx];
  SEASON_DEMO.idx = idx; SEASON_DEMO.phase = 'flying';
  SEASON_DEMO.history.push(season);
  applyState({ season }, { via: 'demo' });
  showSeasonCaption(season);
  gotoViewpoint(SEASON_DEMO_SHOTS[idx], flyDur, 'season-demo');
  syncSeasonDemoBtn();
}
export function startSeasonDemo(opts = {}){
  const flyDur = Number.isFinite(opts.flyDur) ? Math.max(0.01, opts.flyDur) : SEASON_DEMO.flyDur;
  const holdDur = Number.isFinite(opts.holdDur) ? Math.max(0, opts.holdDur) : SEASON_DEMO.holdDur;
  SEASON_DEMO.flyDur = flyDur; SEASON_DEMO.holdDur = holdDur;
  if (REEL.on) toggleReel();
  stopTourForDemo();
  if (introActive()) introCancel();
  cancelCamFly();
  if (envEl.classList.contains('expanded')){
    const toggle = envEl.querySelector('.drawer-toggle');
    if (toggle) toggle.click();
  }
  SEASON_DEMO.on = true; SEASON_DEMO.history = []; SEASON_DEMO.hold = holdDur;
  enterSeasonDemo(0, flyDur);
  return true;
}
export function toggleSeasonDemo(){ return SEASON_DEMO.on ? (stopSeasonDemo('button'), false) : startSeasonDemo(); }
export function advanceSeasonDemo(dt){
  if (!SEASON_DEMO.on) return;
  if (CAM_FLY.on && CAM_FLY.owner === 'season-demo') return;
  if (SEASON_DEMO.phase === 'flying') SEASON_DEMO.phase = 'holding';
  SEASON_DEMO.hold -= dt;
  if (SEASON_DEMO.hold <= 0) enterSeasonDemo(SEASON_DEMO.idx + 1, SEASON_DEMO.flyDur);
}
/* polish12 · A4：被接管时说一句，否则用户不知道演示为什么停了 */
export function seasonDemoUserTakeover(){ if (SEASON_DEMO.on) HOOKS.feedback?.('已停止四季演示'); stopSeasonDemo('user'); }
export function seasonDemoState(){
  return { ...SEASON_DEMO, history: SEASON_DEMO.history.slice() };
}
export function seasonDemoCaption(){
  const el = document.getElementById('caption');
  return { shown: !!(el && el.classList.contains('show')),
           title: el && el.querySelector('b') ? el.querySelector('b').textContent : '',
           text: el && el.querySelector('span') ? el.querySelector('span').textContent : '',
           season: ENV.season };
}

/* ══ 状态机与过渡 ══ */
/* ══ 切换过渡时长（2026-10-14 Chief 派单："切时辰/天气时画面用 2~3 秒平滑过渡过去，
   不许一下跳变"）═════════════════════════════════════════════════════════
   过渡机制**本来就在**：setEnv 每次换轴都 ENV.from=当前实际画面 → ENV.to=resolveEnv()、
   ENV.t=0，11-loop 每帧 mixInto(ENV.cur, from, to, e) 逐通道插值（数字/Color/数组/grade），
   e 走 smoothstep-in-out。所以光照/雾/雨量/snowAmount 这些**连续参数**一直是平滑的 ——
   显式化为命名常量是为了：① 让"2~3 秒"成为可指认、可教唆、可断言的量（探针可读 ENV.dur）；
   ② 与 06b-atmos 的"下雨因果链"共用同一条时间轴（雨延迟 0.45×dur 起步，见那边 update）。
   ⚠️ 别改成 <2：因果链（起风→天暗→落雨）要在这条轴上排布，太短会挤成同时。 */
export const ENV_TRANS_DUR = 2.8;               // 秒；区间 2~3 的中间值
export const ENV = {
  time:'noon', season:'summer', weather:'clear',
  festival:false,                                 // 上元灯会（第 4 层开关，见 makeFestivalLights 一段）
  hour:12.5,                                   // 连续时辰（0~24）：按钮切时段只是对齐到锚点
  /* 2026-10-30：季节按钮背后的**年内日序**（花历 / 太阳轨迹 / 月相都读它）。面板上季节仍是 4 档，
     按季节按钮 = 把 doy 对齐到该季代表日（12g SEASON_DOY，夏 = 7/10）；看梅机位、节令挂钩会拨到别的日子。 */
  doy:SEASON_DOY.summer,
  moonPhase:null,                              // null = 按日期算月相；0..1 = 指定月龄（0 朔 / 0.5 望）
  festivalName:'',                             // 节令挂钩命中时的名字（"上元灯会·正月十五"等），字幕 / 探针读
  cur:null, from:null, to:null, t:1, dur:ENV_TRANS_DUR,   // dur = 过渡时长（秒，见上）
};
/* 时段锚点随季节：先按初始 doy 落一次（12a 的 TIME_ANCHORS 就地改写），再对齐初始 hour。 */
syncTimeAnchors(ENV.doy);
ENV.hour = TIME_ANCHORS[ENV.time];
/* 拆分（2026-10-05）：三轴预设与合成规则在 12a-presets.js，它在函数体里**只读** ENV。
   ⚠️ 必须注入在下一行 `ENV.cur = resolveEnv()` **之前** —— 那一行一路会读 ENV.weather。 */
bindPresetsEnv(ENV);
ENV.cur  = resolveEnv();          // 必须走组合规则：季节通道也要在参数集里
ENV.from = cloneParams(ENV.cur);
ENV.to   = cloneParams(ENV.cur);
/* 天气余韵水位（2026-11-24 · 批次 2 · C，纯逻辑在 12a lingerStep）：不进 ENV.cur ——
   cur 每帧被 mixInto / 流转就地重写，水位要的是"上一帧的自己"。读侧一律经 surfaceState()。 */
ENV.linger = lingerInit(ENV.cur);
ENV.lingerApi = false;             // api 路径默认不带余韵（门禁要稳态），__garden.aftermath(true) 打开
ENV.lingerHold = false;            // true = 本次过渡期间水位贴着预设走（换季 / 偶得 / 演示：时间跳了，不带余韵）
ENV.lingerFreeze = false;          // true = tickLinger 跳过推进（门禁自检冻结用，产品路径恒 false）
/* 余韵冻结（门禁自检用，见 setLingerFreeze）：tickLinger 跳过 lingerStep ⇒ 水位定格，
   "同状态连渲两次"才真的是同状态。产品路径永远 false —— 余韵本来就是要随时间化的，
   冻住它拍照和冻住钟表一个性质：只许门禁在自检的那几帧里用。 */
/* 发布给 2b-wind（它只在函数体里读 windMul，但若直接 import 本模块会成环 → 见 00-config
   的 ENV_REF 注释）。放在 ENV.cur 就位之后、applyEnv 之前：后续任何风力计算都拿得到。
   ⚠️ 发布的是**参数集 ENV.cur**，不是状态机 ENV —— windMul 挂在参数集上，发布错了对象会
   被读侧的 `|| 1` 静默兜底成晴天（2026-09-20 修）。ENV.cur 全程只在这里创建一次，之后由
   11-loop 的 mixInto(ENV.cur, from, to, t) **就地改写**、对象身份不变 → 发布一次即可，
   读到的恒为当前值。 */
ENV_REF.cur = ENV.cur;
/* 同时把**状态机 ENV 本身**发布出去（2026-10-24）：16-actors 的到访要读 hour/weather/season，
   若它静态 import 本模块就会形成 16-actors → 12-env → 08-assemble → 16-actors 的环。
   ⚠️ 两个槽口径不同：cur = 参数集（windMul/rainAmount…），env = 状态机（hour/weather…）。 */
ENV_REF.env = ENV;

/* 拆分（2026-10-05）：把环境状态机注入 12b-sky（电闪雷鸣 / 春节烟花在那边）。
   ⚠️ 必须在 body 里、且早于 11-loop 的 animate —— 那两个 tick 都从 animate 里调。
   ⚠️ 不作兜底：没注入的话那边读到 null 会立刻崩，好过静默退化成「永不闪电 / 永不放烟花」。 */
bindSkyEnv(ENV, () => applyEnv(ENV.cur));   // 第二参：烟花闪完把灯交还环境系统（审查 M8）

/* 拆分（2026-10-05）：把灯会那套代码要的东西注入 12c-festival.js（ENV / willowLeafInsts /
   worldLights / syncEnvUI / resolveEnv / cloneParams）。⚠️ 必须在这里调用：ENV 与 willowLeafInsts
   都已建好（前者在本行上方几行，后者在 const willowLeafInsts = [] 处），而灯会的任何函数都在
   更晚的 initEnvScene / collectSeasonCaches 里才被调用；⚠️ 不作兜底 —— 没注入那边读 null 立刻崩。 */
bindFestival(ENV, { syncEnvUI, resolveEnv, cloneParams, willowLeafInsts, worldLights, applyState, festivalFor });

/* 拆分（2026-10-05）：把环境状态机注入 12e-precip（雨雪粒子读 ENV.cur 的雨量/风、檐滴积水读 wetness）。
   ⚠️ 注入的是**状态机 ENV**、不是 ENV.cur —— 后者会被 mixInto 就地改写、setEnv 时又会换引用，
   传错对象会让读侧静默读到旧雨量（"雨一直下 / 雨永远不下"这类无声故障）。所以宁愿不要兜底：
   没注入那边读 null 立刻崩 —— 本轮第一版正是漏了这行，靠它立刻炸出来
   （`Cannot read properties of null (reading 'cur') at updatePrecip`），比无声故障好查得多。 */
bindPrecipEnv(ENV);

/* 环境小品（2026-11-23）：萤火虫读夜色/季节/雨雪、花瓣读花期 —— 同上，注入状态机 ENV 本体 */
bindAmbientEnv(ENV);

/* 拆分（2026-10-05）：把环境状态机注入 12f-season（onAssetAttached 要按 ENV.cur 重刷一次季节）。
   与其它注入一样不做兜底：没注入那边读 null 立刻崩，好过静默不换季。 */
bindSeasonEnv(ENV);

/* ══ 环境状态的唯一入口 applyState(next, {via})（2026-10-30 · 审查 S3 / M1 / M2 / M5 / L1 / L5）══════════
   旧状况：setEnv、时辰滑杆、advanceReel、randomScene、toggleFestival、两个夜景开关**各自**改 ENV.*、
   各自补 from/to/t、各自记不记得 syncEnvUI / PMREM / 收场景 —— M1（流转吞过渡）、M2（PMREM 只在按钮路径切）、
   M5（偶得不收灯会烟花）、L5（_nightPrev 不清）全是"某条路漏了一步"。
   现在所有入口都只说"想要什么"，由这里按固定顺序做完：
     ① 校验（非法键丢弃并留痕，状态机不被污染）
     ② 收场景（按 via 的策略：灯会 / 烟花 / 流星 / 两个夜景共用的 _nightPrev）
     ③ 写状态（季节 → doy 对齐代表日；doy 变了 → 时段锚点重算；时段 → hour 对齐锚点；hour → 时段标签）
     ④ 天气互斥归一（只改目标，不瞬切）
     ⑤ 构造过渡（from = 当前实际画面，to = resolveEnv()，t = 0）
     ⑥ PMREM：按"时段 × 天气大类"排队，过渡落地那一帧才换（见 syncEnvMap）
     ⑦ 阴影：存在性 / 光向都可能变 ⇒ 标脏（过渡期间 11-loop 每帧刷，落地后补一次）
     ⑧ UI 同步
   next 可含：time / hour / season / doy / weather / festival / moonPhase。
   via（谁发起的，决定②的策略）：
     'ui' / 'key' / 'slider' / 'random'  —— 用户换场景：灯会、烟花、流星一起收（2026-10-11 定的规矩）
     'api' / 'demo'                      —— 控制台 / 外部脚本 / 四季演示：只收灯会（setEnv 的旧语义）
     'scene' / 'festival'                —— 景按钮自己发起的切夜 / 切晴：什么都不收（否则自己收自己）
   ⚠️ 流转（REEL）不走这里：它每帧只推进 hour，见 advanceReel（那边也不再吞别的过渡）。 */
/* 余韵按发起方（批次 2 · C）：用户在面板 / 键盘 / 滑杆 / 景按钮上换天气 ⇒ 有余韵；偶得 / 四季演示 = 换一幕 ⇒ 不带。
   'api'（控制台 / 外部脚本 / **全部浏览器门禁**的 setEnv）默认**不带**：门禁的语义是"设到某个天气的稳态再量"
   （postrain-guard 的"晴天不该有积水"就是 afterrain → clear 紧接着量），带余韵会把上一个天气的湿 / 雪拖进来。
   控制台要看余韵：__garden.aftermath(true) 打开 api 路径（ENV.lingerApi），或直接点面板按钮。 */
const LINGER_VIA = { ui: true, key: true, slider: true, scene: true, festival: true, api: true };
const SCENE_POLICY = { ui: 'all', key: 'all', slider: 'all', random: 'all',
                       api: 'festival', demo: 'festival', scene: 'none', festival: 'none', real: 'festival' };
/* ══ 跟随真实节令（2026-12-07）══════════════════════════════════════════════
   默认**关**（门禁 / 基线 / 默认画面一位不变）。开 = 按今天（北京日期）的 doy 定场景日子，
   季节按节气四立为界（12j termSeasonOfDoy），花历细项随 doy 连续取值（12g 本来就是按旬的曲线）；
   同时左上 HUD 副题下出一行「大雪 · 一候 鹖鴠不鸣」。
   入口：季节行的「节令」复选框（存 localStorage 'garden.realSeason.v1'）/ URL ?season=real（?season=off 关）。
   ?jieqiDate=YYYY-MM-DD 把"今天"钉到某天（截图 / 复现用，不入存储）。
   via 'real' 是它自己发起的落景；REAL_TAKEOVER_VIA 里的发起方换季 = 用户接管 ⇒ 退出（见 applyState ②'）。 */
export const REAL_SEASON = { on: false, date: null, st: null, key: 'garden.realSeason.v1', timer: 0 };
const REAL_TAKEOVER_VIA = { ui: true, key: true, demo: true, random: true };
export function applyState(next = {}, opts = {}){
  const via = opts.via || 'api';
  /* ① 校验 —— 必须用 Object.hasOwn：继承来的键（constructor / __proto__ …）都是真值，
     当成合法值写进 ENV 会让 resolveEnv 在 ENV_TIME['constructor'].label 上炸（实测前科）。 */
  const want = {};
  const bad = (k, v) => console.warn('[ENV] 非法切换被忽略：', k, '=', v);
  for (const k of Object.keys(next)){
    const v = next[k];
    if (k === 'time' || k === 'season' || k === 'weather'){
      const table = k === 'time' ? ENV_TIME : k === 'season' ? ENV_SEASON : ENV_WEATHER;
      if (typeof v === 'string' && Object.hasOwn(table, v)) want[k] = v; else bad(k, v);
    } else if (k === 'hour'){
      if (Number.isFinite(v)) want.hour = ((v % 24) + 24) % 24; else bad(k, v);
    } else if (k === 'doy'){
      if (Number.isFinite(v)) want.doy = wrapDoy(v); else bad(k, v);
    } else if (k === 'festival'){
      want.festival = !!v;
    } else if (k === 'moonPhase'){
      if (v === null || Number.isFinite(v)) want.moonPhase = v; else bad(k, v);
    } else bad(k, v);
  }
  const touchesScene = ('time' in want) || ('hour' in want) || ('season' in want) || ('doy' in want) || ('weather' in want);
  /* ② 收场景 —— 必须在"同值早退"**之前**：在灯会里再点一次「夜」也算重新选场景（2026-10-06 老黄）。 */
  const policy = SCENE_POLICY[via] || 'festival';
  if (touchesScene && policy !== 'none'){
    if (ENV.festival && !('festival' in want)) toggleFestival(false);
    if (policy === 'all'){
      setFireworksForce(null);
      setMeteorsForce(null);
      _nightPrev = null;                       // L5：换场景 ⇒ 两个夜景的"进来之前"作废
      if (!ENV.festival) ENV.festivalName = '';
    }
  }
  /* ②' 跟随真实节令（2026-12-07）：用户在面板 / 键盘 / 偶得 / 四季演示 / 分享链接里**自己换季**
     = 接管 ⇒ 本次会话退出节令模式（复选框取消勾选；不写 localStorage —— 下次开园仍按存的偏好）。
     'api'（控制台 / 门禁 / 看梅机位 / 明信片四季格）不算接管：节令关着时它们与旧行为完全一致。 */
  if (REAL_SEASON.on && via !== 'real' && REAL_TAKEOVER_VIA[via] && (('season' in want) || ('doy' in want))){
    setRealSeason(false, { persist: false, apply: false });
  }
  /* ③ 写状态 */
  const before = { time: ENV.time, hour: ENV.hour, season: ENV.season, doy: ENV.doy, weather: ENV.weather,
                   festival: ENV.festival, moonPhase: ENV.moonPhase };
  const wasAnchored = Math.abs(_hourDiff(ENV.hour, TIME_ANCHORS[ENV.time])) < 0.05;
  const hasSeason = 'season' in want;
  const hasDoy = 'doy' in want;
  if (hasSeason || hasDoy){
    // P2：显式 doy 是权威；season+doy 冲突时以 doy 对应季节为准，避免场景被错误季节参数污染。
    /* 「跟随真实节令」开着时 doy → 季节按四立（12j），关着照旧按气象季 —— 默认行为一位不变。 */
    const norm = resolveSeasonDoy(hasSeason ? want.season : ENV.season, hasDoy ? want.doy : undefined,
                                  REAL_SEASON.on ? termSeasonOfDoy : undefined);
    ENV.season = norm.season;
    ENV.doy = norm.doy;
  }
  if (ENV.doy !== before.doy) syncTimeAnchors(ENV.doy);
  if ('weather' in want) ENV.weather = want.weather;
  if ('moonPhase' in want) ENV.moonPhase = want.moonPhase;
  if ('festival' in want) ENV.festival = want.festival;
  if ('time' in want){
    ENV.time = want.time;
    ENV.hour = ('hour' in want) ? want.hour : TIME_ANCHORS[want.time];   // 时段按钮 = 把连续时辰对齐到锚点
  } else if ('hour' in want){
    ENV.hour = want.hour;
    ENV.time = timeKeyNow(ENV.hour, ENV.doy);   // 按钮高亮 / UI 主题跟随太阳高度
  } else if (ENV.doy !== before.doy){
    /* 换季：原来正落在锚点上（按过时段按钮）⇒ 跟着新季节的锚点走（夏"晨"5:53 → 冬"晨"7:52，
       时段的"性格"不变）；用户拖到自定义时刻 ⇒ 时刻不动，只按新季节的太阳重判标签。 */
    if (wasAnchored) ENV.hour = TIME_ANCHORS[ENV.time];
    else ENV.time = timeKeyNow(ENV.hour, ENV.doy);
  }
  /* ④ 天气互斥（UI 置灰只是提示，不是保证 —— 键盘 / 控制台 / 偶得都能绕过按钮） */
  if (!weatherAllowed(ENV.weather)) ENV.weather = 'clear';
  /* 同值早退 —— 但时段按钮在 hour 偏离锚点时**不算同值**（L1：拖到 5:10 再点"晨"应该回到锚点）。 */
  const changed = ENV.time !== before.time || Math.abs(_hourDiff(ENV.hour, before.hour)) > 1e-6
    || ENV.season !== before.season || ENV.doy !== before.doy || ENV.weather !== before.weather
    || ENV.festival !== before.festival || ENV.moonPhase !== before.moonPhase;
  if (!changed){ syncEnvUI(); return false; }
  /* ⑤' 天气余韵（批次 2 · C）：换季 / 换日序 / 偶得 / 四季演示 = 时间跳了几个月或换了一幕 ⇒ 本次过渡里水位贴着预设走；
     只拨时辰（按钮 / 键盘 / 滑杆）⇒ 按跳过的游戏小时把余韵推进（暴雨刚停、拨到 3 小时后 ⇒ 地面已干）。 */
  ENV.lingerHold = ENV.season !== before.season || ENV.doy !== before.doy || !LINGER_VIA[via]
                 || (via === 'api' && !ENV.lingerApi);
  const jumpHr = _hourDiff(ENV.hour, before.hour);
  /* ⑤ 过渡：从「当前实际画面」出发，连点也不会跳 */
  ENV.from = cloneParams(ENV.cur);
  ENV.to   = resolveEnv();
  if (!ENV.lingerHold && Math.abs(jumpHr) > 1e-6) lingerStep(ENV.linger, ENV.to, 0, jumpHr, true);   // 朝新目标推进"跳过的小时"
  ENV.t    = 0;
  ENV.dur  = Number.isFinite(opts.dur) ? Math.max(0.05, opts.dur) : ENV_TRANS_DUR;
  /* ⑥ PMREM（M2）⑦ 阴影 */
  syncEnvMap(ENV.to);
  renderer.shadowMap.needsUpdate = true;
  /* ⑧ UI */
  syncEnvUI();
  /* ⑨ 季节回执（polish11 · T3）：换季会让部分天气按钮变灰（如冬季的暴雨/雪霁），
     而灰按钮在触屏上点了**毫无反应**（只有原生 title，hover 又不存在）⇒ 这里主动说一声。
     只在本季确实有被禁的天气时提示，文案按实际被禁项拼；非换季路径（只拨时辰等）不触发。 */
  /* polish21：演示的光阴流转一秒跨好几个季节，回执会刷屏 ⇒ via 'demo' 不说。 */
  if ((hasSeason || hasDoy) && ENV.season !== before.season && via !== 'demo'){
    const off = Object.keys(ENV_WEATHER)
      .filter(w => !ENV_WEATHER[w].hidden && weatherMutexReason(w, ENV.season) !== null)
      .map(w => ENV_WEATHER[w].weatherLabel);
    if (off.length) HOOKS.feedback?.(`${ENV_SEASON[ENV.season]?.label || ENV.season}：${off.join(' / ')}不可用`);
  }
  return true;
}
const _hourDiff = (a, b) => { let d = (a - b) % 24; if (d > 12) d -= 24; if (d < -12) d += 24; return d; };

/* 兼容入口：外部脚本 / 控制台 / 门禁一直在用 setEnv(axis, val)。语义 = applyState 的 'api' 策略
   （只收灯会，不动烟花流星 —— 与旧 setEnv 完全一致）。 */
export function setEnv(axis, val){
  if (axis !== 'time' && axis !== 'season' && axis !== 'weather'){
    console.warn('[ENV] 非法切换被忽略：', axis, '=', val);
    return;
  }
  applyState({ [axis]: val }, { via: 'api' });
}

/* 立刻落位（2026-11-16）：把正在走的过渡直接推到终点，不走 2.8s 插值。
   用途是四季四联明信片 —— 四张画必须"同一机位、同一时辰、只换季节"。
   若让过渡自己走完，拍完第一张到第二张之间风、云、水、柳都在动，
   四联拼起来就不是"同一刻的四季"，而是"四段不同时刻的录像截帧"。
   做法与 advanceReel 的落位分支同源：from/to 都传 target（out 与 from 若同对象，
   非数值通道会边写边读被自己污染），e=1 等价直接落位，且零 clone。 */
export function settleEnv(){
  lingerReset(ENV.linger, ENV.cur);           // 余韵也落位（批次 2 · C）：即便过渡已走完，"立刻落位"也不该带着上一幕的雪 / 湿
  if (ENV.t >= 1) return false;              // 已经在终点：什么都不用做
  mixInto(ENV.cur, ENV.to, ENV.to, 1);
  ENV.from = ENV.to; ENV.t = 1;
  lingerReset(ENV.linger, ENV.cur);           // 明信片"同一刻的四季"：不许带上一张的雪 / 湿（批次 2 · C）
  renderer.shadowMap.needsUpdate = true;
  applyEnv(ENV.cur);                          // ENV.t>=1 ⇒ applyEnv 里顺带把排队的环境贴图换掉
  return true;
}

/* ── PMREM 环境贴图（审查 M2）──
   旧：只有"按时段按钮"这一条路切贴图，键 = 时段名，烘焙用的却是叠过天气去色的天色 ⇒
       第一次在雪天切到夜，之后所有晴夜都复用一张灰雪夜（不可复现，依赖切换历史）；滑杆 / 流转 /
       偶得 / 灯会都绕过它；而且在过渡第一帧就同步烘焙并切换，反射色先于光照跳变。
   新：键 = 时段 × 天气大类（晴 / 晴+积雪 / 阴雨 / 雪），**每条入口**（applyState、流转跨锚点）都经这里；
       只排队，不立即切 —— 过渡落地那一帧（applyEnv 里 ENV.t >= 1）才换，反射与光照同步到位。 */
let _envMapPending = null, _envMapKey = '';
function weatherClass(p){
  const w = ENV.weather;
  if (w === 'snow' || (p && (p.snowAmount || 0) > 0.5)) return 'snow';
  if (w === 'storm' || w === 'thunder' || w === 'overcast' || w === 'drizzle' || w === 'mist') return 'overcast';
  return (p && (p.snowCover || 0) > 0.5) ? 'clear+snow' : 'clear';
}
function syncEnvMap(p, now = false){
  if (!p || !p.skyTop) return;
  const key = ENV.time + '|' + weatherClass(p);
  if (key === _envMapKey && !_envMapPending) return;
  _envMapPending = { key, skyTop: p.skyTop.getHex(), skyMid: (p.skyMid || p.skyTop).getHex(),
                     skyHorizon: p.skyHorizon.getHex(), sunDisk: p.sunDisk.getHex(),
                     ground: (p.snowCover || 0) > 0.5 ? 0xD6DADF : 0x5F7B45,     // 积雪时地面反照是白的
                     sunPos: p.sunPos.slice() };
  if (now || ENV.t >= 1) flushEnvMap();
}
function flushEnvMap(){
  if (!_envMapPending) return;
  setEnvPreset(_envMapPending);
  _envMapKey = _envMapPending.key;
  _envMapPending = null;
}

/* 天气互斥：银装素裹 / 雪霁只在冬季合法；非冬季若被置成它，自动降级回"风和日丽"。
   "狂风暴雨在冬季渲染为风雪"不是降级 —— 它是合法组合，由 effectiveWeather() 决定表现。 */
export function weatherAllowed(weather){
  return weatherMutexReason(weather, ENV.season) === null;
}
export const envEl = document.getElementById('env');
/* P2-2：巡游期间用户在画布上的任何手动操作都算接管 → 停巡游。
   start 系事件（手按下/滚轮即停），不赌 change/end，低延迟。 */
renderer.domElement.addEventListener('pointerdown', tourUserTakeover);
renderer.domElement.addEventListener('wheel', tourUserTakeover, { passive: true });
renderer.domElement.addEventListener('pointerdown', seasonDemoUserTakeover, true);
renderer.domElement.addEventListener('wheel', seasonDemoUserTakeover, { passive: true, capture: true });
addEventListener('keydown', (e) => {
  if (!SEASON_DEMO.on || e.key.toLowerCase() === 'y') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  seasonDemoUserTakeover();
}, true);
envEl.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && b.dataset.act !== 'season-demo') seasonDemoUserTakeover();
}, true);
/* 合并时段条的读数气泡：钉在滑块圆球正上方（--r = hour/24，CSS 端 calc 定位） */
function placeHourTip(hour){
  const tip = document.getElementById('hourReadout');
  const track = document.getElementById('timeTrack');
  if (!tip || !track) return;
  const r = Math.max(0, Math.min(24, hour)) / 24;
  track.style.setProperty('--r', r.toFixed(4));
  tip.textContent = fmtHour(hour);
}
function syncEnvUI(){
  envEl.querySelectorAll('button').forEach(b=>{
    /* 动作按钮（明信片/音景/巡游/时光流转）无 data-axis：不参与环境轴状态同步 ——
       否则 ENV[undefined]===undefined 恒真，它们初始就被错误点亮 .on 高亮。
       ⚠️ 这里**必须**补齐 aria-pressed（不能跳过 data-act 的那几个）：
       smoke 断言「所有 env 按钮 aria-pressed 齐全」，动作按钮的初始属性正是靠
       这里补上的，漏一个就红。开关类（音景/巡游/流转/灯会）的真实按下态由各自的
       toggle* 维护；环境轴切换时本函数会把普通动作按钮归零，而灯会是与时段正交的第 4 层，
       必须继续保留自身状态。 */
    if (b.dataset.act === 'festival'){
      b.setAttribute('aria-pressed', ENV.festival ? 'true' : 'false');
      return;
    }
    /* 「看烟花」两档开关（2026-10-06）：按下态 = 画面里**真的在放**（fireworksState().on），
       不是内部标志 —— 用户自己改天气/换季时它会自动灭，按钮永不说谎。 */
    if (b.dataset.act === 'fireworks'){
      const on = !!(fireworksState && fireworksState().on);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    /* 「看流星雨」两档开关（2026-10-10）：同款 —— 按下态 = 画面里**真的在放**
       （meteorState().on 是门控结果：夜色够深 + 天气晴/雨后初晴）⇒ 用户自己换天气时按钮自动灭。 */
    if (b.dataset.act === 'meteor'){
      const on = !!(meteorState && meteorState().on);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    if (b.dataset.act === 'blind'){
      const up = !!HOOKS.blindState?.();
      b.classList.toggle('on', up);
      b.setAttribute('aria-pressed', up ? 'true' : 'false');
      /* ⚠️ 2026-10-06 老黄："陈设这一行所有按钮名称全部改为两个字：珠帘-灯会-烟花-彩虹-鱼趣"
         ⇒ 标签**不再随状态改写**（原来这里是 up ? '放帘' : '卷帘'），恒定显示"珠帘"，
         卷/放两态由 .on 高亮 + aria-pressed + title 表达（与其它按钮同格式）。 */
      return;
    }
    if (b.dataset.act === 'sound'){
      const on = !!HOOKS.soundState?.();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    if (b.dataset.act === 'season-demo'){
      b.setAttribute('aria-pressed', SEASON_DEMO.on ? 'true' : 'false');
      return;
    }
    if (b.dataset.quality){
      const q = HOOKS.qualityState?.();
      const on = (q?.mode || 'auto') === b.dataset.quality;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      return;
    }
    if (!b.dataset.axis){ b.setAttribute('aria-pressed', 'false'); return; }
    const axis = b.dataset.axis, v = b.dataset.v;
    b.classList.toggle('on', ENV[axis] === v);
    /* aria-pressed（P1-8）：所有 env 按钮都是 toggle 语义，选中态对读屏可感知 */
    b.setAttribute('aria-pressed', b.classList.contains('on') ? 'true' : 'false');
    if (axis === 'weather'){
      const why = weatherMutexReason(v, ENV.season);
      /* polish12 · A4 修：不用原生 disabled（Chromium 153 下 disabled 按钮收不到真实 pointer/click，原因提示发不出）。
         改用 aria-disabled：读屏仍知不可用；tabindex=-1 保持原 Tab 顺序不变（取舍：键盘不停留灰钮，键盘路径由快捷键 1697 行给原因）。 */
      b.disabled = false;
      if (why){ b.setAttribute('aria-disabled', 'true'); b.setAttribute('tabindex', '-1'); }
      else { b.removeAttribute('aria-disabled'); b.removeAttribute('tabindex'); }
      b.title = why || '';                       // 悬停给出原因（原生 tooltip，零成本）
    }
  });
  /* 滑杆跟 ENV.hour 对齐（时段按钮把 hour 拉回锚点时，滑杆位置同步走） */
  const hs = document.getElementById('hourSlider');
  if (hs && Math.abs(parseFloat(hs.value) - ENV.hour) > 0.05){
    hs.value = ENV.hour;
    placeHourTip(ENV.hour);
  }
  /* 2026-09-29 合并时段条：读数气泡 = 拖动提示，钉在滑块正上方跟随移动
     （老黄："拖动的时候具体时间要跟随进度条，提示用户拖到的时间点"）
     ⚠️⚠️ 2026-10-06（第 6 条反馈）：气泡的**位置**改由 CSS 一处负责 ——
       `left: calc((100% - var(--thumb)) * var(--r) + var(--thumb)/2)`
       （球径 = CSS 变量 --thumb，桌面 18px、触屏档 26px，与 thumb 同值）。
       旧的这里写的是 `tip.style.left = ratio*100 + '%'`，那是"占整条百分比"，
       与"圆球中心"差半个球径，越靠右偏得越多（实测 21.5 时偏 11px，老黄截图里
       气泡就是压在圆球右边）。inline 样式优先级最高，会把上面那条 CSS 公式整个盖掉，
       所以这里必须先把它清掉、只负责写入 CSS 变量 --r（与 placeHourTip 同一套口径）。 */
  const tip = document.getElementById('hourReadout');
  if (tip){
    if (tip.style.left) tip.style.removeProperty('left');   // 清掉旧口径留下的 inline left（幂等）
    const tr = document.getElementById('timeTrack');
    if (tr) tr.style.setProperty('--r', (Math.max(0, Math.min(24, ENV.hour)) / 24).toFixed(4));
    tip.textContent = fmtHour(ENV.hour);
  }
}
/* ══ 三个"景"按钮：灯会 / 烟花 / 流星雨 —— 每个都是**独立开关**，互不联动，可任意叠加 ══
   （2026-10-11 · 老黄："我只点'灯会'按钮，系统会自动帮我把'灯会'+'烟花'联动，这个不合理，
     两个应该是可以单独成景，也可以同时起作用"）

   为什么以前会"联动"：那**不是**按钮互相调用，而是烟花自己有一条"冬·夜·晴 ⇒ 自动放"的门控，
   而灯会会把时段切到夜里 ⇒ 只要季节是冬、天气是晴，点灯会就顺带把烟花点着了。
   （同一个毛病的另一处：晴夜会自动下流星 ⇒ 点「看烟花」也会顺带带出流星。）
   ⇒ 改法：**两条自动门控都撤掉**（见 12b-sky 的 _fwOn / _mtOn），"要放"只认用户那次点击；
     环境条件降级成**否决**（白天/雨雪里放不了）。

   三个按钮统一的四件套（设计口径，改这里之前先读）：
     ① **一钮一景**：点它 = 只开这一个景；三个可以同时亮（灯会+烟花+流星雨都行）。
     ② **按钮态不说谎**：按下态由"画面里真的在发生"推导（火花的 on / 流星的 on / ENV.festival）——
        用户自己把天气改成暴雨、或切到白天，按钮会自动灭。
     ③ **缺条件就顺手补上，并记住你的原值**：点「烟花」/「流星雨」时若当前不是夜 ⇒ 切夜；
        天气会否决它（烟花怕雨雪雷暴、流星要晴）⇒ 切晴。**只补它真正需要的那两样**；
        两个夜景共用一份"进来之前"的记录（`_nightPrev`），关掉时只还回"被我改过、
        而且你没再动过"的那一轴，且**最后一个关的景才还**（见下面 _nightLeave 的交叉保护）。
     ④ **季节一律不动**（连烟花也不再把你切到冬天）⇒ 三个景在任何季节都能自由组合。
   ⚠️ 与灯会**可同时存在** ⇒ 景开关里的切夜 / 切晴走 applyState 的 'scene' 策略（不收任何景）。
   ⚠️ 任何环境轴切换都会把 setFireworksForce 复位成 null（= 关），
      否则"开过一次"会一直挂在那儿（面板层与滑杆各做一次，见下面那两处）。 */
/* ⚠️ 有几个"按钮态读的是下一帧才翻面的量"（烟花是否在放由门控决定，setEnv 只改 ENV 目标，
   applyEnv/tickFireworks 下一帧才跑）⇒ 立刻 syncEnvUI 读到的是旧值，按钮会"该灭不灭/该亮不亮"
   （实测：点开烟花后 aria-pressed 仍是 false；换成暴雨后烟花已灭、按钮还亮着）。
   统一用这个延迟同步把状态对齐 —— 面板层唯一的异步点，其余 UI 都是同帧落位。 */
function syncEnvSoon(){ for (const ms of [120, 400, 900]) setTimeout(() => syncEnvUI(), ms); }
/* ── 三个景共用的一套小工具（2026-10-11）──────────────────────────────────
   ① `_otherSceneOn(self)`：**交叉保护**。关掉一个景时，"把时段/天气还回原值"只能在
      **没有别的景在场**时做 —— 否则会连坐：正午点「流星雨」（它切夜）、再点「烟花」，
      然后关掉流星雨 ⇒ 若它把时段还回正午，还开着的烟花会被"白天"否决，用户看到的是
      "关一个景，另一个景也没了"。判据只看**画面里真的在发生的另外两个景**（与按钮态同源）。
   ② `_nightPrev`：**两个夜景（烟花/流星雨）共用的一份"进来之前的环境"**。
      为什么必须共用：两个景都会切夜/切晴，各记一份的话——先关的那个会把夜还回去（连坐），
      而且第二个景进来时"白天是什么"已经被前一个景改掉了，它记不到真原值。
      规矩：**第一个开的景记下"进来之前"，最后一个关的景负责还**；只还"被改过"的那一轴，
      且只在它还是我们设的那个值时才还（用户自己改过就以他的为准）。
      灯会（12c 的 toggleFestival）另有一份自己的记录（时段 + 21.5 锚点），语义不冲突：
      **它在场时我们不还时段**（夜里本来就该亮着灯）。 */
function _otherSceneOn(self){
  if (self !== 'fw' && fireworksState && fireworksState().on) return true;
  if (self !== 'mt' && meteorState && meteorState().on) return true;
  return false;
}
let _nightPrev = null;                       // { time, weather, setTime, setWeather }
function _nightEnter(){
  if (!_nightPrev) _nightPrev = { time: ENV.time, hour: ENV.hour, weather: ENV.weather, doy: ENV.doy,
                                  setTime: false, setWeather: false, setDoy: 0 };
  return _nightPrev;
}
function _nightLeave(self){
  const p = _nightPrev;
  if (!p) return;
  if (_otherSceneOn(self)) return;           // 还有别的景在场 ⇒ 谁都别还（交叉保护）
  const back = {};
  if (p.setWeather && ENV.weather === 'clear') back.weather = p.weather;
  if (p.setTime && ENV.time === 'night' && !ENV.festival){ back.time = p.time; back.hour = p.hour; }
  if (p.setDoy && ENV.doy === p.setDoy && !ENV.festival) back.doy = p.doy;   // 节令挂钩拨过的日子也还回去
  if (Object.keys(back).length) applyState(back, { via: 'scene' });
  if (!ENV.festival) ENV.festivalName = '';
  _nightPrev = null;
}
let manualCaptionTimer = 0;
function showManualCaption(id){
  clearTimeout(manualCaptionTimer);
  if (!showCaption(id, 'manual')){ hideCaption('manual'); manualCaptionTimer = 0; return; }
  manualCaptionTimer = setTimeout(() => { hideCaption('manual'); manualCaptionTimer = 0; }, 6000);
}
export function toggleFireworksScene(){
  const on = !!(fireworksState && fireworksState().on);
  if (on){                                       // 关
    setFireworksForce(false);                    // 先明确压掉（"还回场景"改不动门控）
    _nightLeave('fw');
  } else {                                       // 开
    const p = _nightEnter(), w = ENV.weather || '', want = {};
    if (ENV.time !== 'night'){ p.setTime = true; want.time = 'night'; }
    /* 细雨（drizzle）也会否决烟花（rainAmount ≥ 0.05）⇒ 一并补晴。 */
    if (w === 'storm' || w === 'thunder' || w === 'snow' || w === 'drizzle'){ p.setWeather = true; want.weather = 'clear'; }
    /* 节令挂钩（审查 B4/B5）：冬天开烟花 ⇒ 日子拨到除夕（朔月无月，天幕最暗、花最亮）；
       其它季节照放、不拨日子（老黄要的"自由组合"不变，季节一律不动）。灯会在场时不拨（它有自己的节日）。 */
    const fest = festivalFor('fireworks', ENV.season);
    if (fest && !ENV.festival && ENV.doy !== fest.doy){ want.doy = fest.doy; p.setDoy = fest.doy; ENV.festivalName = fest.label; }
    if (Object.keys(want).length) applyState(want, { via: 'scene' });
    setFireworksForce(true);                     // ← 权威开关：现在只有它能让烟花出现
    gotoViewpoint('fireworks');                  // 这个机位是**必需品**（默认俯视机位看不到天上的花）
    showManualCaption('fireworks');
  }
  syncEnvUI();
  syncEnvSoon();          // 烟花是否在放由门控下一帧才翻面（见 syncEnvSoon 注释）
}
/* 「看流星雨」开关（2026-10-10 · 老黄："再加一个比较吸引人的场景 -- 流星雨，四季都有，
   晴朗的夜间设计一场壮丽的流星雨"）。**与烟花完全对称**（同一套四件套 + 同一份 _nightPrev），
   只有一处不同：流星要的是"**晴**"（雨后初晴也算），所以它补天气的条件与烟花不同。 */
export function toggleMeteorScene(){
  const on = !!(meteorState && meteorState().on);
  if (on){                                       // 关
    setMeteorsForce(false);
    _nightLeave('mt');
  } else {                                       // 开
    const p = _nightEnter(), w = ENV.weather || '', want = {};
    if (ENV.time !== 'night'){ p.setTime = true; want.time = 'night'; }
    /* 雪霁（雪后放晴）也是晴空 ⇒ 不改天气（12b 的 _mtOn 同口径放行）。 */
    if (w !== 'clear' && w !== 'afterrain' && w !== 'snowclear'){ p.setWeather = true; want.weather = 'clear'; }
    if (Object.keys(want).length) applyState(want, { via: 'scene' });
    setMeteorsForce(true);                       // ← 权威开关（不再"晴夜自动"）
    gotoViewpoint('meteor');
    showManualCaption('meteor');
  }
  syncEnvUI();
  syncEnvSoon();
}
/* polish14 逃生口（polish15 起判据统一在 00c-ux，见 VIEWER_OFF）；12 不反向 import 11，故从这里取。 */
const VIEWER_OFF_ENV = VIEWER_OFF;

/* ── polish16：点「导览」机位后收起控制面板（总开关）────────────────────────
   为什么（2026-12-10 老黄验收）：821px 宽窗口点「全园」之后相机飞过去了，面板却还开着，
   压在画面中部一大块 —— 用户得再点一次左下角方印才看得见景。机位按钮的本意是"我要看这个景"，
   此刻面板唯一的作用就是挡视线，所以选完机位顺手收起它。
   · 只收**已经展开**的面板，绝不代开：触屏档的既有约定（老黄 2026-10-07「入场功能选项卡
     不要马上显示，点击那个小按钮再出现」）管的是"替用户推开面板"，收起不在其列 ——
     触屏没有"鼠标移开自动收起"这条路，用户点完机位帮他收掉，正是把画面让出来。
   · 延时 220ms 收起，不在点击同一帧抽走（那会让人觉得"点了没反应"）：220ms ≈ 面板
     入场动画时长（index.html 的 .22s），此时相机已经开始飞行，观感是"面板让位给镜头"。
   · 逃生口 `?closeview=0` 退回旧行为。反方向 `?closeview=1` 在门禁（webdriver）下强开，
     供取证用（与 `?hint=1` 同一思路）。
   · 为什么门禁下默认不生效：season-demo-guard 等门是"点开面板 → 点一个 data-view 机位 →
     再点下一个"，面板被自动收走会让第二次 page.click 因元素不可见而卡到超时。
     与本项目"webdriver 下不主动改 UI"同口径（首访小红点 / 引导自动弹都这么做）。 */
const CLOSE_VIEW_AFTER_PICK = (() => {
  let p = null;
  try { p = new URLSearchParams(location.search).get('closeview'); } catch { /* 无 location：走默认 */ }
  if (p === '0') return false;
  if (p === '1') return true;
  return !PROBE_DRIVEN;
})();
/* 收起面板走**真实点击**而不是 classList.remove：开合 + aria-expanded 的唯一实现是
   main.js 的 initDrawerUI，直接改类会让读屏听到的和眼睛看到的不一致（mobile-panel-guard 守这条）。 */
let _closeViewTimer = 0;
function closeDrawerSoon(){
  if (!envEl || !envEl.classList.contains('expanded')) return;   // 只收不代开（触屏约定）
  clearTimeout(_closeViewTimer);
  _closeViewTimer = setTimeout(() => {
    _closeViewTimer = 0;
    /* 延时期间面板可能已被用户自己收掉 ⇒ 到时再确认一次"仍然展开" */
    if (envEl.classList.contains('expanded')) envEl.querySelector('.drawer-toggle')?.click();
  }, 220);
}
/* 延时窗口里用户又动了面板（点方印 / 点任何面板内控件）= 他还在用面板，取消这次预定收起，
   别把面板从他手底下抽走。导览按钮自己的 pointerdown 早于 click，不会取消它自己排的那次。
   总开关关掉时连这个监听都不挂（`?closeview=0` 下行为与改动前逐字一致）。
   ⚠️ 2026-12-10 补：**键盘操作不产生 pointerdown**。用 Tab 把焦点移到面板里的按钮、
   Enter/Space 激活，只派发 click —— 只挂 pointerdown 时这条取消路径对键盘用户完全失效，
   面板会在 220ms 后从键盘用户手底下收走（runtime-edge-guard 的「键盘 Enter/Space
   继续面板操作取消待收起」两条就是这么红的）。所以 click 也要取消。
   ⚠️ 顺序：本监听必须在下面那个 click 处理器**之前**注册，才能先清掉计时器再走按钮自己的逻辑。 */
if (CLOSE_VIEW_AFTER_PICK) envEl?.addEventListener('pointerdown', () => {
  if (_closeViewTimer){ clearTimeout(_closeViewTimer); _closeViewTimer = 0; }
}, true);
if (CLOSE_VIEW_AFTER_PICK) envEl?.addEventListener('click', () => {
  if (_closeViewTimer){ clearTimeout(_closeViewTimer); _closeViewTimer = 0; }
}, true);
envEl.addEventListener('click', (e)=>{
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  /* polish12 · A4：灰天气按钮（aria-disabled）点击/回车/空格 ⇒ 不切天气，只说原因 */
  /* polish14 · V6：原因后补一句出路（只说"不行"小白会卡住）；?viewer=0 退回只说原因 */
  if (b.getAttribute('aria-disabled') === 'true'){ if (b.title) HOOKS.feedback?.(b.title + (VIEWER_OFF_ENV ? '' : '，试试别的天气'), 'hint'); return; }
  /* polish11 · T3 接口：B 线在 QOS.setMode(mode, opts) 里按 opts.via === 'ui' 决定要不要 toast
     「画质：均衡」。不传这一项，那条反馈永远不出现（且可选链会静默吞掉，不报错）。 */
  if (b.dataset.quality){ HOOKS.setQuality?.(b.dataset.quality, { via: 'ui' }); return; }
  /* 动作按钮（明信片/音景）没有 data-axis，先于环境轴处理，避免落进 setEnv 的非法告警 */
  if (b.dataset.act === 'walk'){ HOOKS.walk?.(); return; }
  /* 复制链接（第 4 批）：排在"导览类按钮先退步行"之前 —— 步行中复制的就是步行视角，不该被这一下踢出步行 */
  if (b.dataset.act === 'share'){ HOOKS.shareLink?.(); return; }
  if (b.dataset.view || ['tour','season-demo','random'].includes(b.dataset.act)) HOOKS.walkExit?.();
  if (b.dataset.act === 'shot'){ HOOKS.postcard?.(); return; }
  if (b.dataset.act === 'long'){ HOOKS.longExposure?.(); return; }
  if (b.dataset.act === 'seasons'){ HOOKS.postcardSeasons?.(); return; }   // 四季四联（同一机位连拍春夏秋冬）
  /* polish16：分享这张画。与「明信片」同一条生成路径，只是分流到 share / 剪贴板而不是下载 */
  if (b.dataset.act === 'shareimg'){ HOOKS.sharePostcardImage?.(); return; }
  if (b.dataset.act === 'sound'){ HOOKS.sound?.(); syncEnvUI(); return; }
  if (b.dataset.act === 'reel'){ toggleReel(); return; }   // 时光流转（按钮态由 toggleReel 自己同步）
  if (b.dataset.act === 'random'){ seasonDemoUserTakeover(); HOOKS.randomScene ? HOOKS.randomScene() : randomScene(); return; }
  if (b.dataset.act === 'festival'){ toggleFestival(); return; }   // 上元灯会：一键开关（按钮态由 toggleFestival 自己同步）
  if (b.dataset.act === 'fireworks'){ toggleFireworksScene(); return; }   // 看烟花：两档开关（2026-10-06 由 data-view 改成 data-act）
  if (b.dataset.act === 'meteor'){ toggleMeteorScene(); return; }         // 看流星雨：两档开关（2026-10-10）
  if (b.dataset.act === 'blind'){ HOOKS.blind?.(); syncEnvUI(); return; }   // 珠帘卷起/放下（状态在 14-props）
  /* 鱼趣（2026-10-06 老黄："功能和鼠标点击池水投入鱼食效果一样，只不过鼠标点击是用户主动选择
     位置，但这个按钮是鱼食掉落在池塘中的随机位置"）：与"点池水撒饵"走**同一个产品函数**
     （11-loop 在 pointerdown 里调 dropBait），这里经 HOOKS.feedBait 转发；位置取池内随机点 ——
     池心世界 (0, 3)、半径 1.6~3.6 稳稳在池里（dropBait 自己还会按岸线 0.95 夹紧，越界也安全）。
     运行期交互用 Math.random 是允许的（铁律 1 的"运行期效果"一档，与涟漪/音景同族）。 */
  if (b.dataset.act === 'fish'){
    const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 2.0;
    HOOKS.feedBait?.(Math.cos(a) * r, 3.0 + Math.sin(a) * r);
    /* 回执（polish11 · T3）：点水面撒饵本来就有 toast（11-loop 的 pointerdown 分支），
       按钮这条路一直没有 ⇒ 触屏用户点了毫无动静。契约 HOOKS.feedback(msg, kind)，
       kind 缺省 'info'；11c-ux 未接线时可选链静默跳过（两条并行线不互相阻塞）。 */
    HOOKS.feedback?.('投饵惊鲤 · 水波漾开，锦鲤循声而来');   // polish12 · A4：与点水面那条（11c-ux）同文案
    return;
  }
  if (b.dataset.act === 'season-demo'){ toggleSeasonDemo(); return; }
  /* P2-2 巡游开关：巡游中按任意导览/环境按钮都先停巡游（接管语义），再执行本意 */
  if (b.dataset.act === 'tour'){ seasonDemoUserTakeover(); TOUR.on ? tourStop() : tourStart(); return; }
  if (b.dataset.view || b.dataset.axis) seasonDemoUserTakeover();
  if (TOUR.on && (b.dataset.view || b.dataset.axis)){ tourStop(); HOOKS.feedback?.('已停止巡游'); }   // polish12 · A4
  if (REEL.on && b.dataset.axis === 'time'){ toggleReel(); HOOKS.feedback?.('已停止时光流转'); }   // 手动选时段 = 接管，停时光流转
  if (b.dataset.view){
    /* ⚠️ 「看烟花」已改成 data-act 的两档开关（2026-10-06，见 toggleFireworksScene）——
       这里原来那段"点 data-view='fireworks' 就设 冬·夜·晴 再飞"的代码已随之删除，
       别再往 data-view 里加烟花逻辑。 */
    /* 同理（2026-10-06）：「看彩虹」也必须是**一键成立**的 —— 虹只在 **雨后初晴 + 白天** 出现
       （夜里按 uStarAmount 门控自动消失；其它天气为 0）。默认状态是 夏·正午，用户点它本意是
       "我要看那道拱"，不是"我只想挪相机" ⇒ 先把时段与天气设好再飞。
       季节**不动**（虹与季节无关，别顺手改）；时段取**暮色**（ENV_TIME 的 rainbowMul 在暮色
       最大、且 afterrain-guard 的参照实测都在暮色）。 */
    if (b.dataset.view === 'rainbow'){
      applyState({ time: 'dusk', weather: 'afterrain' }, { via: 'ui' });   // 换场景 ⇒ 三个景一起收（applyState 负责）
      HOOKS.feedback?.('看彩虹 · 已换到暮色雨后初晴');   // polish12 · A4：替用户改了时段天气，要说出来
    }
    /* ── 「红梅」「腊梅」同理（2026-10-08 · 老黄："这两颗梅花树我就怎么都不能拉近镜头看到细节"）──
       梅是**冬季开花**（plumBlossomShow 冬 1.0 / 夏 0），默认状态是夏 ⇒ 飞过去只会看到一株
       长满绿叶的树（实测留档图判读"没拍到梅花，中央是一团深绿色叶球"）。
       机位的名字承诺了"看梅"，就必须把那个体验所需的状态设好 ——
       ⇒ 只把**季节**设成冬（花就在），**天气/时段不动**（他可能就是想在"银装素裹"或夜里看梅，
         替他改天气反而会毁掉他要的场景）。 */
    if (b.dataset.view === 'plumRed' || b.dataset.view === 'plumYellow'){
      /* 2026-10-30 花历：腊梅深冬（1/22）开、红梅早春（2/25）开，季节按钮仍落在"冬"，只是 doy 各取花期。 */
      applyState({ season: 'winter', doy: PLUM_VIEW_DOY[b.dataset.view] }, { via: 'api' });
      HOOKS.feedback?.('看梅 · 已换到冬季花期');   // polish12 · A4
    }
    // 人工选机位接管开场：updateIntro 排在飞行之后，否则下一帧会覆盖刚选择的镜头。
    introCancel();
    /* polish16：选完机位收起面板，把画面让给镜头（细节见 closeDrawerSoon / CLOSE_VIEW_AFTER_PICK 的注释）。
       延时 220ms 在相机飞行开始之后才收，用户先看到"镜头动了"再看到"面板让开"，不会觉得点了没反应。
       ⚠️ 前面必须 `typeof` 判一手：probe/runtime-edge-unit.mjs 会把本段源码**切片**进一个只定义了
       b / introCancel / gotoViewpoint / showManualCaption 的裸 VM 里执行，裸引用新标识符会 ReferenceError。 */
    if (typeof CLOSE_VIEW_AFTER_PICK !== 'undefined' && CLOSE_VIEW_AFTER_PICK && typeof closeDrawerSoon === 'function') closeDrawerSoon();
    gotoViewpoint(b.dataset.view); showManualCaption(b.dataset.view); return;
  }
  /* 选"狂风暴雨"自动开启音景 —— 合并后暴雨带闪电，而闪电的核心观感之一就是雷鸣，
     没有声音等于没做一半。浏览器要求音频必须由用户手势创建，这次点击正好是手势。
     （雨后初晴不需要：它的彩虹是视觉，不需要开音景。） */
  if (b.dataset.axis === 'weather' && b.dataset.v === 'storm' && !HOOKS.soundState?.()){
    HOOKS.sound?.(); HOOKS.feedback?.('暴雨带雷声 · 已自动打开音景');   // polish12 · A4
  }
  /* ⚠️ 换场景 ⇒ 三个"景"一起收：灯会收起 / 烟花与流星雨都结束
     （2026-10-06 定的规矩，2026-10-11 起对三个景一视同仁：**切任何环境轴 = 结束当前的景**）。
     为什么要显式做一次：setEnv 内部只在"真的改了轴"时收灯会，**同值点击**这里也要收。 */
  /* applyState 的 'ui' 策略 = 同值点击也照收（收场景在同值早退之前）。 */
  applyState({ [b.dataset.axis]: b.dataset.v }, { via: 'ui' });
  syncEnvSoon();          // 换天气可能让门控翻面（烟花/流星）⇒ 按钮态延后对齐
});
/* polish12 · A4：原 pointerdown 提示已并入上面的 click 拦截（aria-disabled 方案），此处删除。 */

/* ── 时辰滑杆 ──
   拖动 = 直接操纵时间轴：目标由「锚点插值 + 季节天气叠加」合成，从当前画面
   短过渡过去（0.45s 跟手）；松手把过渡节奏还给 2.8s 的默认值。 */
const hourSlider = document.getElementById('hourSlider');
hourSlider.addEventListener('input', ()=>{
  /* 拖时辰 = 换场景 ⇒ 灯会收起、烟花/流星雨一起结束（applyState 'slider' 策略）；0.45s 短过渡跟手。 */
  tourUserTakeover();   // P2-2：拖时辰 = 接管，停巡游
  seasonDemoUserTakeover();
  if (REEL.on) toggleReel();   // 手动拖时辰 = 接管，停时光流转
  applyState({ hour: parseFloat(hourSlider.value) }, { via: 'slider', dur: 0.45 });
  placeHourTip(ENV.hour);
  syncEnvSoon();                           // 拖时辰可能让烟花的门控翻面 ⇒ 按钮态延后对齐
});
hourSlider.addEventListener('change', ()=>{ ENV.dur = ENV_TRANS_DUR; });
/* 快捷键提示开关（2026-10-06 老黄："多一个快捷按钮的复选框，选中就出现选择键的提示，
   不选中就不显示快捷键，默认情况下不显示"）：body.show-keys 控制所有 .hint
   （#hourReadout 时辰气泡除外，它不是快捷键），选择存 localStorage。 */
{
  const sk = document.getElementById('showKeys');
  if (sk){
    const apply = (v) => { document.body.classList.toggle('show-keys', !!v); sk.checked = !!v; };
    let saved = '0';
    try { saved = localStorage.getItem('garden.showKeys') || '0'; } catch (e) { /* 隐私模式：忽略 */ }
    apply(saved === '1');
    sk.addEventListener('change', () => {
      apply(sk.checked);
      try { localStorage.setItem('garden.showKeys', sk.checked ? '1' : '0'); } catch (e) { /* 同上 */ }
    });
  }
}

/* ══ 面板组导航（polish11 · T2）════════════════════════════════════════════════
   4 枚「环境 / 景致 / 导览 / 留影」，点了把面板滚到该组第一行。
   ⚠️ 三条硬约束（都是被门禁逼出来的，改前先读）：
   ① **不进内容流**：节点 append 到 `#env`（48×48 的 fixed 锚点），不是 `.drawer-content`。
      进内容流会让 390×844 的 `scrollH-clientH` 从 0 变成 +26 ⇒ mobile-panel-guard
      「一屏放得下（≤2px）」直接红（该档只有 13px 余量，且注释里写明"别再往回收"）。
   ② **必须在 `#env` 内**：main.js 的"点面板外收起"判据是 `!envEl.contains(e.target)`；
      挂到 body 上一点导航就把面板关了。
   ③ **不许挡住门禁的点击点**：mobile-panel-guard 在「面板顶边 -20px、视口中心 x」处点一下
      验收起。导航高 26px、贴面板顶 6px ⇒ 纵向正好覆盖那一点 ⇒ 横向必须避开：
      宽度上限 180px、左缘对齐面板左缘（见 index.html 的 #env-groups 注释）。
   节点用 `<span role="button">` 而不是 `<button>`：smoke 断言 `#env button` 全员 aria-pressed，
   panel-icons-guard 数 `[data-ic]` —— span 两条都不进（也不给 aria-pressed，它不是开关）。 */
{
  const host = document.getElementById('env');
  const panel = document.getElementById('drawer-content');
  const GROUPS = [
    ['env', '环境'], ['scene', '景致'], ['view', '导览'], ['out', '留影'],
  ];
  if (host && panel && !document.getElementById('env-groups')){
    const nav = document.createElement('nav');
    nav.id = 'env-groups';
    nav.setAttribute('role', 'tablist');
    nav.setAttribute('aria-label', '面板分组跳转');
    for (const [key, label] of GROUPS){
      const sp = document.createElement('span');
      sp.setAttribute('role', 'button');
      sp.setAttribute('tabindex', '0');
      sp.dataset.g = key;
      sp.textContent = label;
      nav.appendChild(sp);
    }
    /* 导航贴在面板顶边之上 6px：#env 是 48px 的锚点、面板向上弹出，
       所以 left 对齐面板左缘、bottom = (env 底 - 面板顶) + 6。展开会改面板高度
       （窄屏滚动区高度随内容），所以每次展开与 resize 都重量一次。 */
    const place = () => {
      /* ⚠️ 必须读**布局值**，不能读 getBoundingClientRect()：面板入场有
         `transform:translateY(10px) scale(.985)`，rect 给的是缩放/位移过的盒子
         （实测过渡期算出的 bottom 比末态小 12px，导航下沿压进面板 6px、盖住「时段」行）。
         offsetLeft / offsetHeight / getComputedStyle(...).bottom 都是已用值，不吃 transform。
         #env 是 fixed 的包含块，面板 bottom:calc(100% + 10px)（窄屏 +12px）——
         getComputedStyle 会把这个 calc 直接给成 px，两种版式不用分支。 */
      const pb = parseFloat(getComputedStyle(panel).bottom) || 58;
      nav.style.left = Math.max(0, panel.offsetLeft) + 'px';
      nav.style.bottom = Math.round(pb + panel.offsetHeight + 6) + 'px';
    };
    const go = (sp) => {
      const row = document.querySelector(`#env .row[data-group="${sp.dataset.g}"]`);
      if (!row) return;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      row.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      for (const el of nav.children) el.classList.remove('on');
      sp.classList.add('on');
      clearTimeout(go.timer);
      go.timer = setTimeout(() => sp.classList.remove('on'), 1200);
    };
    nav.addEventListener('click', (e) => {
      const sp = e.target.closest('span[role="button"]');
      if (sp) go(sp);
    });
    nav.addEventListener('keydown', (e) => {
      /* span 不是原生按钮 ⇒ Enter/Space 必须自己接（无障碍键盘可达） */
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const sp = e.target.closest('span[role="button"]');
      if (!sp) return;
      e.preventDefault();
      go(sp);
    });
    host.appendChild(nav);
    /* 面板每次展开后重量一次：展开态才有 rect（收起态也有，但窄屏展开会启用滚动、
       高度可能被 max-height 夹住，place 两者都覆盖）。用 MutationObserver 而不是
       改 main.js 的 setOpen —— 那是别的文件的写域。 */
    new MutationObserver(() => { if (host.classList.contains('expanded')) place(); })
      .observe(host, { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', () => { if (host.classList.contains('expanded')) place(); });
  }
}

/* 跟随真实节令（说明见 REAL_SEASON 定义处）：开关、落景、HUD 小字、跨日刷新。 */
function realSeasonNow(){ return REAL_SEASON.date || new Date(); }
function syncRealSeasonUI(){
  const cb = document.getElementById('realSeason');
  if (cb) cb.checked = REAL_SEASON.on;
  document.body.classList.toggle('real-season', REAL_SEASON.on);
  const el = document.getElementById('hud-jieqi');
  if (el) el.textContent = REAL_SEASON.on && REAL_SEASON.st ? solarTermLabel(REAL_SEASON.st) : '';
}
/* 按"今天"落景：season 由 applyState 在节令模式下按四立从 doy 反推（REAL_SEASON.on 必须先置 true）。 */
function applyRealSeason(opts = {}){
  if (!REAL_SEASON.on) return false;
  REAL_SEASON.st = solarTermOf(realSeasonNow());
  const changed = applyState({ doy: REAL_SEASON.st.doy }, { via: 'real', dur: opts.dur });
  if (opts.settle) settleEnv();
  syncRealSeasonUI();
  return changed;
}
export function setRealSeason(on, opts = {}){
  REAL_SEASON.on = !!on;
  if (opts.persist !== false){ try { localStorage.setItem(REAL_SEASON.key, on ? '1' : '0'); } catch { /* 隐私模式 */ } }
  clearInterval(REAL_SEASON.timer); REAL_SEASON.timer = 0;
  if (REAL_SEASON.on){
    if (opts.apply !== false) applyRealSeason(opts);
    /* 跨日（页面开过夜）：十分钟看一次日期，换日了才落景（同一天 applyState 同值早退，零开销）。 */
    if (!REAL_SEASON.date) REAL_SEASON.timer = setInterval(() => {
      const st = solarTermOf(new Date());
      if (!REAL_SEASON.st || st.doy !== REAL_SEASON.st.doy) applyRealSeason();
    }, 600000);
  } else if (opts.apply !== false){
    /* 关 = 回到当前季节的代表日（与按一下该季按钮同一画面），不留一个"非代表日"的半状态。 */
    applyState({ season: ENV.season }, { via: 'api' });
  }
  syncRealSeasonUI();
  return REAL_SEASON.on;
}
export const realSeasonState = () => ({ on: REAL_SEASON.on, pinned: !!REAL_SEASON.date,
  term: REAL_SEASON.st && REAL_SEASON.st.name, hou: REAL_SEASON.st && REAL_SEASON.st.hou,
  label: REAL_SEASON.st ? solarTermLabel(REAL_SEASON.st) : '', season: ENV.season, doy: ENV.doy });
/* 开园时调用（11-loop 收层后、分享链接落景之前）：URL 优先，其次 localStorage。分享链接若带季节会随后接管。 */
export function realSeasonBoot(){
  let p = { on: null, date: null };
  try { p = parseRealSeasonParam(location.search); } catch { /* 无 location */ }
  REAL_SEASON.date = p.date;
  let on = p.on;
  if (on === null){ try { on = localStorage.getItem(REAL_SEASON.key) === '1'; } catch { on = false; } }
  if (on) setRealSeason(true, { persist: p.on !== null, settle: true, dur: 0.05 });
  else {
    if (p.on === false){ try { localStorage.setItem(REAL_SEASON.key, '0'); } catch { /* 隐私模式 */ } }   // ?season=off 也记住
    syncRealSeasonUI();
  }
  return REAL_SEASON.on;
}
{
  const cb = document.getElementById('realSeason');
  if (cb) cb.addEventListener('change', () => {
    seasonDemoUserTakeover();
    setRealSeason(cb.checked);
    syncEnvSoon();
  });
}

/* ══ 按钮图标（2026-10-06 老黄："所有按钮都学灯会一样，文字+中式小图标来呈现，形成统一的格式
      和布景"）═══════════════════════════════════════════════════════════════════════
   一张表 + 一遍遍历把 `data-ic` 打到每个按钮上，图标由 CSS 的 ::before 画出来（见 index.html）。
   ⚠️ **不改 DOM 结构、不加子元素** ⇒ 按钮的 textContent 仍是纯标签文字，
      各探针按文字认按钮的口径（panel-check2 / _ui-click-diag 等）一位不变。
   图标统一取"淡墨印记"一族的几何/花卉符号（与既有的 ▸ ✦ ▽ 同风格），不用彩色 emoji。
   ⚠️ 图标字形**不许和按钮标签里已有的字符重复**：`巡游▸`/`流转▸`/`长曝▽` 这些标签自带一个
      状态指示符，若图标也用同一个字形，就成了"▸ 巡游▸"这种叠字（2026-10-07 上色后更明显：
      前面是彩色 ◈、后面还跟着一个墨色 ▸）。
      ⇒ act:tour 用 ◈（不是标签里出现过的字符）；act:random 原用 ✦ 而标签「偶得✦」也带 ✦，
      留档图上照样读成"重复的四角星"（✷ 与 ✦ 在 11px 下看不出差别）⇒ **把标签的 ✦ 去掉**
      （它只是装饰，不是状态），改成与邻居一致的两字名「偶得」，星形只留给彩色图标。
      门禁 probe/panel-icons-guard.mjs 有一条专门守"textContent 含 data-ic 字形即报红"。 */
{
  const ICON = {
    'season:spring': '❀', 'season:summer': '☀', 'season:autumn': '❦', 'season:winter': '❄',
    'weather:clear': '☼', 'weather:storm': '☂', 'weather:afterrain': '◠', 'weather:snow': '❄', 'weather:mist': '≋',
    'weather:drizzle': '⁘', 'weather:snowclear': '✳',
    'act:blind': '⌇', 'act:festival': '◍', 'act:fireworks': '✺', 'act:fish': '◔', 'act:meteor': '☄',
    'quality:auto': 'Ａ', 'quality:high': 'Ｈ', 'quality:balanced': 'Ｂ', 'quality:performance': 'Ｐ',
    'view:rainbow': '◠', 'view:hero': '▲', 'view:stele': '◆', 'view:hall': '⌂', 'view:pavilion': '◇', 'view:overview': '◎',
    'view:plumRed': '✿', 'view:plumYellow': '✽', 'view:stable': '❖', 'view:stableNear': '⌂',
    'act:season-demo': '❁', 'act:tour': '◈', 'act:reel': '◔', 'act:random': '✷',
    'act:shot': '▤', 'act:long': '✧', 'act:sound': '♪', 'act:seasons': '▦',   // 四联：2×2 格栅，与标签文字不重复
  };
  for (const b of envEl.querySelectorAll('button')){
    const d = b.dataset;
    const key = d.axis ? d.axis + ':' + d.v
              : d.act ? 'act:' + d.act
              : d.view ? 'view:' + d.view
              : d.quality ? 'quality:' + d.quality : '';
    if (key && ICON[key]) b.dataset.ic = ICON[key];
  }
}

/* ── 留影行的音量滑杆（#sndVol）：与时段条共用"已过段暖色填充"的同一套视觉 ──
   2026-10-06 老黄第 6 条反馈要求两个滑杆视觉统一（一致性），而"已过段"是纯 CSS
   用 `background-size: calc(... var(--r) ...)` 裁出来的 ⇒ 需要一个 --r。
   时段条的 --r 由 placeHourTip/syncEnvUI 写；音量滑杆没有别的写入方（11-loop 只把
   它的值送进 Snd.setVolume），所以在这里补一个**只写 CSS 变量**的监听器。
   ⚠️ 与 11-loop 的 input 监听器互不干扰（同一个 input 可以挂多个 input 监听），
      本监听器不改 value、不碰音量，只重算填充比例。 */
const sndVol = document.getElementById('sndVol');
function syncSndVolFill(){
  if (!sndVol) return;
  const max = parseFloat(sndVol.max) || 100;
  const v = Math.max(0, Math.min(max, parseFloat(sndVol.value) || 0));
  sndVol.style.setProperty('--r', (v / max).toFixed(4));
}
if (sndVol){
  sndVol.addEventListener('input', syncSndVolFill);
  syncSndVolFill();                  // 初始态（value=100 ⇒ 整条暖色）
}

/* ══ 时光流转（Showreel）：让 ENV.hour 自己走 ══
   按一下就什么都不用再点：晨 → 午 → 暮 → 夜 连续推进，日出日落、月起月落、灯笼点亮、
   星空浓淡、雾的厚薄全部跟着走 —— 它们本来就都由 hour 驱动，这里只是给它上发条。
   speed 单位「小时 / 秒」：0.4 → 一整天约 60 秒走完。 */
export const REEL = { on:false, speed: 0.4 };
export function toggleReel(){
  const next = !REEL.on;
  if (next) seasonDemoUserTakeover();
  REEL.on = next;
  if (!next && flushShadowFit()) renderer.shadowMap.needsUpdate = true;   // M7：停下时补齐最后一次
  const b = envEl && envEl.querySelector('button[data-act="reel"]');
  if (b){
    b.classList.toggle('on', REEL.on);
    b.setAttribute('aria-pressed', REEL.on ? 'true' : 'false');
    b.textContent = REEL.on ? '流转■' : '流转▸';
  }
  if (REEL.on && TOUR.on) tourStop();      // 两台马达别同时抢：巡游与流转互斥
  return REEL.on;
}
let reelUiAcc = 0, reelShadowAcc = 0, _reelMapKey = '';
const _reelSampler = makeReelSampler();
/* 把流转期间攒下的阴影拟合做掉（M7）：4Hz 节拍里调，停流转时也调一次，免得停在最后 0.25s 的旧影上 */
function flushShadowFit(){
  if (!sun.userData.fitDirty) return false;
  setLastFitPos();
  fitShadowCamera();
  sun.userData.fitDirty = false;
  return true;
}
export function advanceReel(dt){
  ENV.hour = (ENV.hour + REEL.speed * dt) % 24;
  const key = timeKeyNow(ENV.hour, ENV.doy);
  if (key !== ENV.time){ ENV.time = key; syncEnvUI(); }   // 按钮高亮只在跨锚点时刷，不必每帧
  /* 2026-11-24 · 第 5 批：目标参数改由关键帧采样器给（12a makeReelSampler：每 3 游戏分钟一帧关键帧、帧间线性插值，
     急变格 / 跨午夜退回逐帧精确合成）—— 原来每帧 composeEnv(baseParamsAt(h)) 新建整套参数集。
     target 是采样器里同一个对象（就地改写）：下面 ENV.to / ENV.from 指向它与原来"每帧换新对象"等价 ——
     applyState / 灯会 / settleEnv 换目标时都另建新对象，不会就地改它。 */
  const target = _reelSampler.sample(ENV.hour);
  /* ⚠️ 2026-10-30（审查 M1）：流转中切季节 / 天气，原来这里每帧 `ENV.t = 1` 直接落位 ⇒ 2.8s 过渡被吞、
     06b 的"起风→压暗→落雨"因果链也被跳过。现在：有过渡在走就**只把过渡的终点换成新时辰的目标**，
     ENV.t 不动，由 11-loop 的过渡块照常插值并 applyEnv（那边过渡期每帧刷阴影）；过渡走完再接手落位。 */
  if (ENV.t < 1){
    ENV.to = target;
    syncEnvMap(target);                         // 跨锚点 / 天气类变了 ⇒ 排队，过渡落地那帧换
    reelUiTick(dt);                             // 2026-10-31：过渡期也刷滑杆读数（原先提前 return ⇒ 读数冻结约 2.8s）
    return;
  }
  if (key !== _reelMapKey){ _reelMapKey = key; syncEnvMap(target, true); }   // M2：流转跨时段也换反射
  /* ⚠️ from 与 to **都**传 target，不要 from 传 ENV.cur：mixInto 的 out 与 from
     若指向同一对象，非数值通道（Color / 数组）会边写边读被自己污染。
     from=to=target 且 e=1，等价于「直接落位到目标」，且零 clone。 */
  mixInto(ENV.cur, target, target, 1);
  ENV.from = target; ENV.to = target; ENV.t = 1;   // 状态保持一致，别让别的逻辑读到旧值
  _shadowDefer = true;
  try { applyEnv(ENV.cur); } finally { _shadowDefer = false; }
  /* 阴影节流到 4Hz：0.25s 内太阳只走 0.1 小时（≈1.5°），肉眼不察，
     但 shadowMap 从「每帧重渲」降到每 0.25s 一次 —— 流转时的帧率才有保障。
     ⚠️ 2026-10-29（M7）：applyEnv 流转时只记 fitDirty，拟合在这里随 4Hz 一起做。 */
  reelShadowAcc += dt;
  if (reelShadowAcc >= 0.25){ reelShadowAcc = 0; flushShadowFit(); renderer.shadowMap.needsUpdate = true; }
  reelUiTick(dt);
}
/* 滑杆 / 读数每帧写 DOM 太重，节流到 0.2s（滑杆 step=0.1，跟 60fps 也没意义）。
   落位分支与过渡分支都调：过渡期 hour 照走，读数不能停。 */
function reelUiTick(dt){
  reelUiAcc += dt;
  if (reelUiAcc >= 0.2){
    reelUiAcc = 0;
    const hs = document.getElementById('hourSlider');
    if (hs) hs.value = ENV.hour;
    const ro = document.getElementById('hourReadout');
    if (ro) placeHourTip(ENV.hour);
  }
}

/* ══ 偶得：随机一幅景色（2026-09-20）══
   "想继续点"的钩子：每按一下（或按 X）都值得截图。随机不是均匀抽——
   · 时段按出片率加权（暮的金光、夜的月与灯最出片；正午最平，权重最低）；
   · 季节均匀；
   · 天气先按所选季节过滤合法集（避免"抽雪得晴"的降级穿帮），再按时段调权
     （白天给阴/雨的戏剧性，夜里偏向晴与薄雾，保住月亮和萤火）；
   · 三连与当前完全相同就重抽；锚点时辰加 ±0.6h 抖动，同样是"暮"每次金光也深浅不同。
   返回 {label, time, season, weather, hour} 供 toast / 门禁使用。 */
const R_TIMES    = [['dusk',4],['night',4],['morning',2.5],['noon',1]];
const R_SEASONS  = ['spring','summer','autumn','winter'];
const R_W_BASE   = { clear:3, mist:2.4, storm:1.2, snow:1, afterrain:1.6, drizzle:1.5, snowclear:1.2 };
// 2026-10-30：细雨（按日期叫梅雨 / 春雨 / 冷雨）1.5、雪霁 1.2（仅冬季，由互斥矩阵过滤）。
// 阴霾暗沉 2026-09-28 收起（权重并入薄雾）；电闪雷鸣 2026-09-30 并入狂风暴雨（hidden）。
// 雨后初晴 1.6：比暴雨高一档 —— 合并后暴雨变成"带雷电的雨"，随机池里若雨太多、
// 难得抽到一次"雨停了太阳出来"的画面。
function rwPick(items){
  let total = 0;
  for (const [, w] of items) total += w;
  let r = Math.random() * total;
  for (const [v, w] of items){ if ((r -= w) <= 0) return v; }
  return items[items.length - 1][0];
}
export function randomScene(){
  seasonDemoUserTakeover();
  if (REEL.on) toggleReel();                    // 流转中先停，否则马达立刻把灯会要设的时辰带走
  let time, season, weather, tries = 0;
  do {
    time = rwPick(R_TIMES);
    season = R_SEASONS[(Math.random() * R_SEASONS.length) | 0];
    const nightish = time === 'night';
    const pool = Object.keys(ENV_WEATHER)
      .filter(w => !ENV_WEATHER[w].hidden && weatherMutexReason(w, season) === null)
      .map(w => [w, (R_W_BASE[w] || 1) * (nightish ? (w === 'clear' || w === 'mist' ? 1.6 : 0.6) : 1)]);
    weather = rwPick(pool);
  } while (time === ENV.time && season === ENV.season && weather === ENV.weather && ++tries < 12);

  /* 2026-10-30（审查 M5）：走 applyState('random') —— 灯会 / 烟花 / 流星 / _nightPrev 一起收、PMREM 同步，
     与按钮同一条路。锚点随季节，所以先按目标季节的代表日算锚点再加 ±0.6h 抖动。 */
  const anchors = SOLAR.enabled ? timeAnchorsFor(SEASON_DOY[season]) : TIME_ANCHORS;
  const hour = (anchors[time] + (Math.random() * 1.2 - 0.6) + 24) % 24;
  applyState({ season, weather, time, hour }, { via: 'random' });
  /* ⚠️ 标签必须取**兜底后的目标态** ENV.to.weatherLabel，不能取 weatherTag()：
     后者读 ENV.cur（上一帧画面），本函数可能被连发调用（探针连抽两次），
     两次之间没有动画帧 → cur 还是旧景色，会返回"抽 A 报 B"的穿帮标签。 */
  const hs = document.getElementById('hourSlider');
  if (hs) hs.value = ENV.hour;
  const ro = document.getElementById('hourReadout');
  if (ro) placeHourTip(ENV.hour);
  return {
    time: ENV.time, season, weather: ENV.weather, hour: ENV.hour,
    label: `${ENV_SEASON[season].label} · ${ENV_TIME[time].label} · ${ENV.to.weatherLabel}`,
  };
}
addEventListener('keydown', (e)=>{
  /* 别抢浏览器/编辑器快捷键：Ctrl+S、Cmd+R 之类必须原样放行；
     输入框里打字、输入法组合中、长按重复，也都不该切天气。 */
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
  const el = e.target;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
  if (['0','Home','t','T','y','Y','x','X','z','Z'].includes(e.key)) HOOKS.walkExit?.();
  if (e.key === '0' || e.key === 'Home'){ tourUserTakeover(); seasonDemoUserTakeover(); resetCamera(); return; }   // 视角复位
  if (e.key === 'p' || e.key === 'P'){ HOOKS.postcard?.(); return; }     // 明信片
  if (e.key === 't' || e.key === 'T'){ seasonDemoUserTakeover(); TOUR.on ? tourStop() : tourStart(); return; }  // P2-2 巡游开关
  if (e.key === 'y' || e.key === 'Y'){ toggleSeasonDemo(); return; }
  /* 时光流转用 L：R 已经是「冬」，QWER 四键被季节占满，别抢。 */
  if (e.key === 'l' || e.key === 'L'){ toggleReel(); return; }
  /* 偶得随机景色：X（离右手位近，且未被占用） */
  if (e.key === 'x' || e.key === 'X'){ HOOKS.randomScene ? HOOKS.randomScene() : randomScene(); return; }
  if (e.key === 'z' || e.key === 'Z'){                                // 导览：巡览下一个机位
    tourUserTakeover();                                               // P2-2：巡游中按 Z = 接管，先停再走
    seasonDemoUserTakeover();
    const ids = VIEWPOINTS.map(v => v.id);
    const cur = VIEWPOINTS.findIndex(v => Math.abs(v.pos.x - camera.position.x) < 0.6
                                       && Math.abs(v.pos.z - camera.position.z) < 0.6);
    const nid = ids[(cur + 1 + ids.length) % ids.length];
    gotoViewpoint(nid); showManualCaption(nid);
    return;
  }
  if (e.key === 'm' || e.key === 'M'){                                // 音景开关（按钮态同步）
    HOOKS.sound?.();
    syncEnvUI();
    return;
  }
  /* 竹帘卷起/放下：C（Curtain，2026-10-05 老黄要的"升起和放下"） */
  if (e.key === 'c' || e.key === 'C'){ HOOKS.blind?.(); syncEnvUI(); return; }
/* 2026-10-06 陈设行四键（老黄："所有按钮全部配置快捷键，但平时都隐藏"）：
   D 灯会 / V 烟花 / B 彩虹 / N 鱼趣。均与按钮走**同一条分支**（直接派发 click），
   避免"快捷方式与按钮两条实现"这种日后会分家的写法。 */
if (e.key === 'd' || e.key === 'D'){ document.querySelector('[data-act="festival"]')?.click(); return; }
if (e.key === 'v' || e.key === 'V'){ document.querySelector('[data-act="fireworks"]')?.click(); return; }
if (e.key === 'b' || e.key === 'B'){ document.querySelector('[data-view="rainbow"]')?.click(); return; }
if (e.key === 'n' || e.key === 'N'){ document.querySelector('[data-act="fish"]')?.click(); return; }
/* 2026-10-06 补齐剩余快捷键（老黄："所有按钮全部配置快捷键"）：
   ⚠️ 数字 **1~4 已被「时段」占用**（下面 time 的 map），别拿来当机位键。
   ⇒ 5~9 = 导览五个机位（顺序与面板/VIEWPOINTS 一致：立峰/云根近观/远香堂/荷风四面/全园）；
     Shift+1~4（键盘上是 ! @ # $）= 画质四档（自动/高/均衡/性能）。
   两条都走"派发 click"这同一条路径，不另写一套实现。 */
if (e.key >= '5' && e.key <= '9'){
  const id = ['hero', 'stele', 'hall', 'pavilion', 'overview'][+e.key - 5];
  document.querySelector('[data-view="' + id + '"]')?.click(); return;
}
/* 2026-10-08 两个看梅机位：`,` 红梅 / `.` 腊梅
   （5~9 已给前五个机位、0/Home 是复位 ⇒ 取右手边这两个相邻键）。 */
if (e.key === ',' || e.key === '<'){ document.querySelector('[data-view="plumRed"]')?.click(); return; }
if (e.key === '.' || e.key === '>'){ document.querySelector('[data-view="plumYellow"]')?.click(); return; }
/* 2026-10-09 马厩机位：`/`（接着 `.` 往右一个键，与"机位键在右手边一排"的约定一致）。
   ⚠️ 用 e.key === '/' 判 —— 中文输入法/不同键盘布局下 e.key 仍稳定为 '/'。 */
if (e.key === '/'){ document.querySelector('[data-view="stable"]')?.click(); return; }
/* 2026-10-10 厩内近观：`'`（`/` 的右邻；`;` 已给流星雨 ⇒ 再用它右邻，保持"机位/场景键
   在右手边一排"的约定）。 */
if (e.key === "'" || e.key === '"'){ document.querySelector('[data-view="stableNear"]')?.click(); return; }
/* 2026-10-10 流星雨：`;`（接着 `/` 往右一个键，与"机位/场景键在右手边一排"的约定一致）。 */
if (e.key === ';' || e.key === ':'){ document.querySelector('[data-act="meteor"]')?.click(); return; }
if (e.key === '!' || e.key === '@' || e.key === '#' || e.key === '$'){
  /* polish12 · A3：带 {via:'ui'}，跟点面板按钮（1172 行）走同一条路。
     为什么：不带 via 时 setQuality 当成程序内部调用，不出回执，用户按了 Shift+数字看不到任何反应。 */
  HOOKS.setQuality?.(['auto', 'high', 'balanced', 'performance']['!@#$'.indexOf(e.key)], { via: 'ui' }); return;
}
  const map  = { '1':'morning', '2':'noon', '3':'dusk', '4':'night' };
  const smap = { q:'spring', w:'summer', e:'autumn', r:'winter' };
  /* 2026-09-28：'阴霾暗沉'从菜单收起（老黄："和薄雾感官上太一致，保留薄雾"）——
     d 键空出；预设数据保留（mist-guard 仍可直调 setEnv 测试雾管线），想恢复一条线的事。 */
  /* 2026-09-30：'电闪雷鸣'并入'狂风暴雨'（老黄："这两个场景可以合并，空出一个格子"）
     ⇒ h 键空出，'j' 改为新场景「雨后初晴」。 */
  /* 2026-10-30：H = 细雨（梅雨 / 春雨 / 冷雨，按日期叫）、K = 雪霁（仅冬季）。
     面板按钮要等 index.html 加 data-axis="weather" data-v="drizzle" / "snowclear"，syncEnvUI 与图标表已就位。 */
  const wmap = { a:'clear', s:'storm', j:'afterrain', f:'snow', g:'mist', h:'drizzle', k:'snowclear' };
  const hit = map[e.key] || smap[e.key.toLowerCase()] || wmap[e.key.toLowerCase()];
  if (!hit) return;
  seasonDemoUserTakeover();
  if (map[e.key])  applyState({ time: hit }, { via: 'key' });
  else if (smap[e.key.toLowerCase()]) applyState({ season: hit }, { via: 'key' });
  else if (weatherAllowed(hit)){
    if (hit === 'storm' && !HOOKS.soundState?.()){ HOOKS.sound?.(); HOOKS.feedback?.('暴雨带雷声 · 已自动打开音景'); }   // 同点击：选暴雨自动开音景（它带雷声）
    applyState({ weather: hit }, { via: 'key' });
  } else HOOKS.feedback?.(weatherMutexReason(hit, ENV.season) || '此季不宜此天气', 'hint');   // polish12 · A4：键盘按到非法组合也说原因
});

/* ── 装配阶段收尾（2026-09-20 · 拆模块时从本模块顶层移出）──
   这四件事都必须在 08 把 world 组装完（且 mergeStatics 之后）才做：
     · makeLanterns  往 world 挂灯笼（动态单摆，必须留在合并之外）
     · syncEnvUI     把当前时段/季节/天气同步到面板按钮
     · applyEnv      首帧前按当前环境套一遍（它会写 08 的 perchShowOK —— 08 body 未跑就写必 TDZ）
     · installSnow   首帧渲染前装雪（onBeforeCompile，编译期才读 snowBoost，所以与下方
                     SNOW_BOOST 赋值块的先后无所谓）
   ⚠️ 相对顺序与本文件原顶层完全一致（灯笼 → UI → applyEnv → installSnow），只是整体推后到
   world 就绪之后。由 08 的 body 末尾调用。 */
/* ══ 电闪雷鸣 + 春节烟花 ⇒ 已移入 12b-sky.js（2026-10-05 拆分，纯搬家、逻辑一字未改）═══════
   原 2658~3304 行整块搬走；对外的转出写在文件顶部的 import 那一处（守卫要求显式 import），
   11-loop 与各门禁的 import 路径不用改。拆它的理由是长度：12-env 曾 3851 行，混着
   「天上事件」与「时段/季节/天气状态机 + 灯会 + 面板 UI」，改一处很难看清周围还有什么。
   恢复/搬家前先读 12b-sky.js 头部那四条纪律。 */

export function initEnvScene(){
  makeLanterns();
  makeFestivalLights();               // 河灯/烛焰/灯串（须在 collectSeasonCaches 前；桃树挂灯由延迟批后置显隐）
  collectSeasonCaches();             // 同步建的物件（紫藤叶/苇/荷盘…）不能等延迟批
  syncEnvUI();
  applyEnv(ENV.cur);
  syncEnvMap(ENV.cur, true);         // M2：开机就按"时段 × 天气大类"烘一张，之后回到同态复用同一张（可复现）
  installSnow(SNOW_COVER_MATS);      // 必须在**首帧渲染之前**装上：注入才进得了编译好的程序
  /* 挂上补装器：此后任何**晚注册**的雪材质（deferBoot 的立峰·云根就比这里晚）会立刻被装雪，
     不必再赌"它的注册是否早于装配收尾"—— 赌输不报错、不崩、状态全对，只是那块东西冬天
     不积雪（2026-09-20 实测竹竿与题名石刻都栽在这里）。installSnow 自带守卫 → 幂等。 */
  SNOW_HOOK.install = (m) => installSnow([m]);
}

/* 薄叶面（竹叶、芭蕉叶）法线接近水平，如果按"朝上程度"判积雪，它们永远挂不住雪 ——
   而"雪压竹叶"恰恰是冬景里最该有的一笔。给这些材质一个逐材质加成：
   upness 的下限放宽到"只要不是明显朝下就算"，其余材质仍走原来的严格判据。 */
/* ⚠️ 竹叶用的是 **MAT.leaf**，这份加成原来只写给了竹竿/芭蕉/水草 ——
   于是"雪压竹叶"从来没生效过（叶材质既不在雪表里、也没有 boost）。 */
const SNOW_BOOST = new Map([[MAT.bambooA, 0.85], [MAT.bambooB, 0.85], [MAT.banana, 0.60],
                            [MAT.leaf, 0.70], [MAT.leafDeep, 0.55],
                            [MAT.willowLeaf, 0.55],
                            [MAT.reed, 0.45], [MAT.lily, 0.35], [MAT.lotus, 0.35],
                            [MAT.bark, 0.25], [MAT.trunk, 0.25],
                            [MAT.osmanthusLeaf, 0.30]]);   // 桂叶革质：挂雪比梅叶稍多（批次 #19）
for (const [mat, boost] of SNOW_BOOST){
  mat.userData.snowBoost = { value: boost };
}
/* 平顶面：雪要盖成"一整片"，不要斑驳（2026-10-25 老黄总览图里正堂/游廊屋面像霉斑）。
   只登记"朝上、面积大、该被雪整片盖住"的三种瓦构件；地面/石头/植被继续走原来的斑驳版 ——
   那些面上的斑驳是对的（雪被风刮、被踩、被屋檐滴水打穿）。
   ⚠️ 与 snowBoost 同一条路：必须在 installSnow 之前写进 userData，着色器编译时才读得到。 */
const SNOW_FLAT = new Map([[MAT.roof, 1.0], [MAT.roofHall, 1.0], [MAT.ridge, 1.0], [MAT.wallCap, 1.0]]);
for (const [mat, flat] of SNOW_FLAT){
  mat.userData.snowFlat = { value: flat };
}
/* 先化的面（2026-11-24 · 批次 2 · C）：雪停后瓦面 / 屋脊 / 墙帽（屋顶受日、底下有室内余温）与石材（吸热、比土快）
   先化，草地 / 铺地 / 植被后化。与 snowFlat 同一条路：installSnow 之前写进 userData，编译时读。 */
const SNOW_FAST = [MAT.roof, MAT.roofHall, MAT.ridge, MAT.wallCap,
                   MAT.stone, MAT.stoneDark, MAT.marble, MAT.rock, MAT.rockDark, MAT.rockSmooth, MAT.rockSmoothDark,
                   MAT.taihu, MAT.taihuDark, MAT.taihuHero, MAT.taihuLobe, MAT.taihuLobeDark, MAT.riverStone];
for (const mat of SNOW_FAST){
  if (mat) mat.userData.snowFastK = { value: 1 };
}

/* ══ 天气表现 · 二 · 雨 / 雪 + 雨后檐滴与积水 ⇒ 已移入 12e-precip.js（2026-10-05 拆分）═══════
   原 1848~2337 行整块搬走（纯搬家，除 PRECIP_INDOOR 补 export 前缀外逐字未改）；
   对外的 import / 转出写在文件顶部那一处。注意 PRECIP_INDOOR 仍被下面的积雪覆盖层
   （installSnow 的 uInLo/uInHi）借用，所以要从那边 import 回来。
   雨打水面的涟漪（updateRainRipples）**留在本文件**：它复用鱼跃涟漪池，属水面而不是天气。 */

/* 雨打水面：复用鱼跃涟漪的池子，按雨量把雨痕铺满池面。
   只有雨要，雪落在水里不出圈。 */
let rainRippleAt = 0;
export function updateRainRipples(t){
  const rain = ENV.cur.rainAmount || 0;
  if (rain < 0.05) return;
  if (t < rainRippleAt) return;
  /* 间隔随雨量缩放（细雨 ~0.9s、暴雨 ~0.17s），每次泼一小簇 2~4 圈：
     一轮实测（俯视终拍）仍是"中低密度"——14 槽上限下暴雨约 14 圈/s 生成、
     寿命 1.9s → 池子长期饱和在 14 圈，雨面才读得出"雨打水面"。
     圈径也随 strength 打散（0.7~1.3 随机），避免等径同心圆重演"声呐感"。
     夜间不跳过（旧版 ENV.time==='night' 直接 return）：夜暴雨里水面
     闪动的雨痕恰是气氛点 —— 强度 0.75 压低，别在墨水上闪成白环。 */
  const interval = 0.17 + (1 - rain) * 0.73;
  rainRippleAt = t + interval * (0.7 + Math.random() * 0.6);
  const cluster = 2 + Math.floor(Math.random() * (2 + Math.round(rain * 2)));
  const night = ENV.time === 'night';
  for (let k = 0; k < cluster; k++){
    /* 雨滴配额随容量同比放大：64 槽时留 3/4 给点击与鱼跃（上限 44），
       否则暴雨会把池子占满 —— 表现是"点了没反应"，且不报错。
       ⚠️ 这个数字必须与 06-vegetation 的 RIPPLE_N 一起看，改容量就要改这里。 */
    if (rainRippleActive >= 44) break;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random());
    const strength = (night ? 0.75 : 1.0) * (0.7 + Math.random() * 0.6);
    spawnRipple(Math.cos(a) * 12.5 * r, 3.0 + Math.sin(a) * 6.4 * r, t,
      rain > 0.8 ? 3 : 2, strength, 'rain');
  }
}
