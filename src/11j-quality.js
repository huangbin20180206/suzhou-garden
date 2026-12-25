// 11j-quality.js — 2026-12-18 硬化批四十四：自 11-loop.js 原样搬出（逐行原文，函数体与注释逐字节未改；只在 QOS / AA / finishRefreshProbe / _releasePointerLock 四个声明行前加 export）。
// 内容：同一块像素预算上的两个调节器 —— 原 11-loop.js L469–687（219 行）+ L801–915（115 行）共 334 行：
//   · 显示器刷新率采样 REFRESH / refreshSampler / finishRefreshProbe（startAfterWarm 收口时余部仍调 finishRefreshProbe()）；QOS_RECOVER_ON（?qosrecover=0 回落开关）；
//   · AA_HOOK 反向句柄与指针按下记账（_pointerIds / _pointerDown / _syncPointerLock / _releasePointerLock：拖动画布时不切档；blur/pagehide 释放；11-loop 的 visibilitychange 监听仍调 _releasePointerLock()）；
//   · QOS：带滞回的帧率自适应（sample → qosTick 纯函数决策 → queue；flush 在帧首渲染前 apply：renderer/composer 倍率、gtaoPass.enabled、sun.shadow 尺寸、画质按钮同步；setMode 持久化 + 用户回执 + AA 归零；软渲染/探针免疫）；
//   · AA：静止帧渐进超采样（1.00/1.18/1.36，预算封顶 budgetCap，环境免疫 QOS_IMMUNE，QOS 降档或性能档立即回落；setEnabled 为门禁/作者开关；与 QOS 共用 QOS.peek() 零分配读法）。
// 为什么切出去：这两段只经四个名字与 11-loop 余部相连 —— 余部调 QOS.setMode/state/sample/flush/desiredAO/peek（initUx、__garden、帧循环）、AA.tick/setStep/setEnabled/state（帧循环、onResize、__garden）、finishRefreshProbe()、_releasePointerLock()；不反向 import 11-loop，无环。
// 依赖只读：00-config HOOKS；00a-quality qosThresholds/qosTick/qosRecoverEnabled/QOS_RECOVER/estimateRefreshHz；00c-ux LIFECYCLE；02-scene renderer/camera/GPU_TIER/GPU_TIER_FORCED/ACTIVE_QUALITY/QUALITY_PRESETS/pixelRatioForTier/SHADOW_CAP/QOS_IMMUNE/SOFTWARE_GL/PROBE_DRIVEN；09-lights sun；10-post composer/gtaoPass；11h-guide VIEWER_OFF。
// 时序：本模块由 11-loop import 后在 11-loop 体之前求值；顶层副作用只有原有的 rAF 采样起跑（refreshSampler）与 QOS 末行 setMode(saved)（读 localStorage / 写初值），都只读上面这些已完成求值的依赖。
import { HOOKS } from './00-config.js';
import { qosThresholds, qosTick, qosRecoverEnabled, QOS_RECOVER, estimateRefreshHz } from './00a-quality.js';
import { LIFECYCLE } from './00c-ux.js';
import { renderer, camera, GPU_TIER, GPU_TIER_FORCED, ACTIVE_QUALITY, QUALITY_PRESETS, pixelRatioForTier, SHADOW_CAP, QOS_IMMUNE, SOFTWARE_GL, PROBE_DRIVEN } from './02-scene.js';
import { sun } from './09-lights.js';
import { composer, gtaoPass } from './10-post.js';
import { VIEWER_OFF } from './11h-guide.js';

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
export function finishRefreshProbe(){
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
export const _releasePointerLock = () => { _pointerIds.clear(); _pointerDown = false; };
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
  const controls = makeQosControls(P, LEVELS, st, state);
  function queue(level){ pending = level; }
  function flush(){
    if (pending < 0) return;
    const i = pending; pending = -1;
    if (i !== st.level) controls.apply(i);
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
             pendingLevel:pending, immuneLifted:controls.immuneLifted() };
  }
  const saved = (()=>{ if (GPU_TIER_FORCED) return 'auto'; try { return localStorage.getItem('garden.quality.v1') || 'auto'; } catch { return 'auto'; } })();
  controls.setMode(saved);
  /* polish12 · B3 / HOT-10（2026-12-08）：AA.tick 每帧要读 mode/level/倍率。如果调用 state()，
     每帧都会展开 st 并拼出一个新的大对象，产生垃圾回收压力。peek() 每次复用同一个对象，零分配；
     调用方只能当场读取，不许保存它的引用。公开的 state() 保持不变（门禁和 __garden 都在读它）。 */
  const _peek = { mode:'auto', level:0, pixelRatioScale:1 };
  function peek(){
    _peek.mode = st.mode; _peek.level = st.level;
    _peek.pixelRatioScale = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, st.level))].scale;
    return _peek;
  }
  return { sample, apply:controls.apply, flush, setMode:controls.setMode, state, peek, desiredAO:controls.desiredAO, liftImmune:controls.liftImmune };
})();

function makeQosControls(P, LEVELS, st, readState){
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
    return readState();
  }
  function desiredAO(){ return LEVELS[st.level].ao; }
  return { apply, setMode, desiredAO, liftImmune, immuneLifted:() => _immuneLift };
}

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
export const AA = (()=>{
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

export { QOS as QOS_CTL };   // 批四十四：QOS 以别名再导出（见头注释：避免导出名扫描与 11c-ux 的 QOS 形参 / 00e-selftest 的模板串文本撞名）；本模块内仍叫 QOS
