// 12-env: from index.html inline 501..1876
import { THREE } from '../vendor.js';
/* ⚠️ 这里**不能** import 11-loop 的 queuePostcard / toggleSound（明信片、音景两个按钮）：
   12-env 被 2b-wind 依赖，2b-wind 又被 11-loop 依赖 → 静态 import 会构成
   2b-wind → 12-env → 11-loop → 2b-wind 的环，11-loop 的 body 会在 2b-wind 求值完成前
   跑 `animate()` / `window.__garden` → 启动期 TDZ（实测 "Cannot access 'windClock
   before initialization"，渲染循环每帧重复）。这两处都只在**事件回调**里调用，
   回调触发时所有模块早已就绪 → 走 00-config 的 HOOKS 延迟绑定（见该文件注释）。 */
import { MAT, waterSurface, DISTANT_MATS, SNOW_COVER_MATS, SNOW_HOOK } from './01-materials.js';
import { showCaption, hideCaption, tourUserTakeover, gotoViewpoint } from './08-assemble.js';

import { skyMesh, scene, renderer, setEnvPreset, PROBE_DRIVEN } from './02-scene.js';
import { gradePass } from './10-post.js';

import { TAU, HOOKS, ENV_REF } from './00-config.js';
import { applyEnvUiTheme, applyEnvLightDirection, applyEnvLighting, applyEnvSkyAndGrade, applyEnvSeasonWeather, _sunTrue, _sunArr, _moonArr, _moonV, _tmpV } from './12n-env-math.js';
import { installEnvAuxUi, initEnvUi } from './12o-env-ui.js';
import { initEnvControls, initEnvRealSeason } from './12p-env-controls.js';
import { initEnvReel, initEnvRandom } from './12q-env-reel.js';   // 批一百零五：reel/randomScene 段   // 批一百零五：seasonDemo/realSeason 控制段   // 批一百零四：面板组导航/按钮图标/音量滑杆填充 + syncEnvUI/placeHourTip
import { VIEWER_OFF } from './00c-ux.js';
import { spawnRipple, rainRippleActive } from './06f-ripple.js';
/* 2026-10-05 拆分：电闪雷鸣 + 春节烟花已搬进 12b-sky.js（那边**不能** import 本模块，故由本模块注入状态机）。
   ⚠️ 这里的 import 是**必须**的，不要图省事改写成 `export { ... } from './12b-sky.js'`：
   probe/import-audit.mjs（拆分守卫）判"用到别的模块的导出名就必须显式 import"，而
   `export ... from` 既不进本模块作用域、又被它当成一次使用 ⇒ 会报 8 条假红
   （实测：LIGHTNING / tickLightning / ... 全被报"用到但没 import"）。
   所以先 import 进作用域、再 export 出去 —— 语义等价，且守卫能看懂。 */
import { bindSkyEnv, LIGHTNING, tickLightning, lightningStrikeNow, FIREWORKS, setFireworksForce, fireworksState, fireworksFinaleNow, tickFireworks, METEORS, setMeteorsForce, meteorState, tickMeteors } from './12b-sky.js';
export { LIGHTNING, tickLightning, lightningStrikeNow,
         FIREWORKS, setFireworksForce, fireworksState, fireworksFinaleNow, tickFireworks,
         METEORS, setMeteorsForce, meteorState, tickMeteors };
/* 2026-10-05 拆分：上元灯会（河灯/灯串/挂灯）已搬进 12c-festival.js（那边**不能** import 本模块，故由本模块注入）。
   ⚠️ 灯会的"look 第 4 层"（applyFestivalTo）**不在**这里 —— 它只改参数集，已随合成规则归 12a-presets.js，
      因此 12a 不必反过来 import 12c（依赖方向保持单向：本模块 → 12a/12c/12d/12e）。 */
import { bindFestival, makeFestivalLights, collectFestivalHangAnchors, tickFestival, festivalState, setFestivalFreeze, toggleFestival, _hangInsts } from './12c-festival.js';
export { makeFestivalLights, collectFestivalHangAnchors, tickFestival, festivalState, setFestivalFreeze, toggleFestival };
/* 2026-10-05 拆分：夜间灯笼已搬进 12d-lantern.js（那边不需要注入，只 import 外部模块）。 */
import { makeLanterns, tickLampVol, lampVolState, setLampVol, lanternGroups, hash21Lantern, _lampVol, _groundSplashMat, worldLights } from './12d-lantern.js';
export { makeLanterns, tickLampVol, lampVolState, setLampVol, lanternGroups, hash21Lantern };
/* 2026-10-05 拆分：雨/雪粒子 + 雨后檐滴与积水已搬进 12e-precip.js（那边不能 import 本模块，故由本模块注入 ENV）。 */
import { bindPrecipEnv, PRECIP, updatePrecip, POSTRAIN, updatePostRain, LOTUS_DROPS, bindLotusDrops, bindDropRipple } from './12e-precip.js';
export { PRECIP, updatePrecip, POSTRAIN, updatePostRain, LOTUS_DROPS, bindLotusDrops, bindDropRipple };
import { bindAmbientEnv, AMBIENT, updateAmbient } from './12i-ambient.js';
export { AMBIENT, updateAmbient };
/* 芭蕉冬态浓度（2026-12-03）：uBananaDry 定义在 06m（冠层叶材质注入处），这里只写值。 */

/* 2026-10-05 拆分：环境三轴预设 + 合成规则已搬进 12a-presets.js（那边不能 import 本模块，故注入 ENV）。 */
import { bindPresetsEnv, ENV_WEATHER, ENV_TIME, cloneParams, resolveEnv, mixInto, timeKeyNow, syncTimeAnchors, TIME_ANCHORS, ENV_SEASON, weatherTag, effectiveWeather, weatherMutexReason, timeLabelNow, fxGates, lingerInit, lingerReset, lingerStep, lingerEff, airHumidity, aerialFromHumidity, SurfaceGate } from './12a-presets.js';
export { mixInto, TIME_ANCHORS, ENV_SEASON, weatherTag, effectiveWeather, weatherMutexReason, timeLabelNow, fxGates };
/* 2026-10-30：太阳 / 月相（12h）与花历 / 节令（12g）两个纯模块。 */
import { wrapDoy } from './12h-solar.js';
import { SEASON_DOY, festivalFor, resolveSeasonDoy } from './12g-phenology.js';
/* 2026-12-07：二十四节气与七十二候（12j，纯模块）——「跟随真实节令」开关与开场 HUD 的节气小字。 */
import { termSeasonOfDoy } from './12j-solarterm.js';
/* 2026-10-05 拆分：植被季节表现 + 存在性 + 积雪/湿地已搬进 12f-season.js（那边不能 import 本模块，故注入 ENV）。 */
import { bindSeasonEnv, applyPresence, collectSeasonCaches, onAssetAttached, snowUniform, snowFastUniform, installSnow, applyWetness, wetApplied, presenceRev, willowLeafInsts } from './12f-season.js';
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
/* 批一百零三：月光色/太阳距离/复用向量/setLastFitPos 已随 applyEnvLightDirection 搬入 12n-env-math.js，这里 import 回同一绑定。 */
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
  const state = applyEnvLightDirection(p, { _lapseDefer, _shadowDefer }); applyEnvLighting(p);
  applyEnvSkyAndGrade(p, state);
  applyEnvSeasonWeather(p, { ENV, applySurfaces }); applyEnvUiTheme(ENV);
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

/* 批一百零五：四季自动演示（SEASON_DEMO/start/stop/advance/…）原样搬入 12p-env-controls.js（initEnvControls 注入 ENV/applyState 等），这里解构返回值并 export 转出同一绑定。 */
const { SEASON_DEMO, stopSeasonDemo, startSeasonDemo, toggleSeasonDemo, advanceSeasonDemo, seasonDemoUserTakeover, seasonDemoState, seasonDemoCaption } = initEnvControls({ get ENV(){ return ENV; }, get REAL_SEASON(){ return REAL_SEASON; }, get applyState(){ return applyState; }, get settleEnv(){ return settleEnv; }, get REEL(){ return REEL; }, get toggleReel(){ return toggleReel; }, get syncEnvSoon(){ return syncEnvSoon; } });
const { setRealSeason, realSeasonState, realSeasonBoot } = initEnvRealSeason({ get ENV(){ return ENV; }, get REAL_SEASON(){ return REAL_SEASON; }, get applyState(){ return applyState; }, get settleEnv(){ return settleEnv; }, seasonDemoUserTakeover, get syncEnvSoon(){ return syncEnvSoon; } });
export { SEASON_DEMO, stopSeasonDemo, startSeasonDemo, toggleSeasonDemo, advanceSeasonDemo, seasonDemoUserTakeover, seasonDemoState, seasonDemoCaption, setRealSeason, realSeasonState, realSeasonBoot };
/* 批一百零四：placeHourTip/syncEnvUI 原样搬入 12o-env-ui.js（initEnvUi 注入 ENV/SEASON_DEMO，返回同函数） */
const { placeHourTip, syncEnvUI } = initEnvUi({
  get ENV(){ return ENV; }, get SEASON_DEMO(){ return SEASON_DEMO; },
  get CLOSE_VIEW_AFTER_PICK(){ return CLOSE_VIEW_AFTER_PICK; }, get REEL(){ return REEL; },
  get VIEWER_OFF_ENV(){ return VIEWER_OFF_ENV; },
  applyState, closeDrawerSoon, get randomScene(){ return randomScene; }, seasonDemoUserTakeover, showManualCaption,
  syncEnvSoon, get syncEnvUI(){ return syncEnvUI; },
  toggleFireworksScene, toggleMeteorScene, get toggleReel(){ return toggleReel; }, toggleSeasonDemo, weatherAllowed,
});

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

/* 批一百零四：面板组导航 / 按钮图标 / 音量滑杆填充 原样搬入 12o-env-ui.js，启动期一次性注册 */
installEnvAuxUi();


/* 批一百零四：按钮图标 原样搬入 12o-env-ui.js（installEnvAuxUi 统一注册） */


/* 批一百零五：时光流转（REEL/toggleReel/advanceReel/reelUiTick）原样搬入 12q-env-reel.js */
const { REEL, toggleReel, advanceReel, flushShadowFit } = initEnvReel({ get ENV(){ return ENV; }, seasonDemoUserTakeover, get syncEnvUI(){ return syncEnvUI; }, syncEnvMap, applyEnv, get placeHourTip(){ return placeHourTip; }, shadowState: { get v(){ return _shadowDefer; }, set v(x){ _shadowDefer = x; } } });
export { REEL, toggleReel, advanceReel };

/* 批一百零五：偶得随机景（randomScene）原样搬入 12q-env-reel.js */
const { randomScene } = initEnvRandom({ get ENV(){ return ENV; }, get REEL(){ return REEL; }, toggleReel, seasonDemoUserTakeover, applyState, get placeHourTip(){ return placeHourTip; } });
export { randomScene };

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
