// 00a-quality：画质档位判定（**纯函数，零 DOM、零 three**，2026-10-30 第 0 周热修 · 架构收口）
//
// ── 为什么单独成文件 ──────────────────────────────────────────────────────
// 档位判定原来长在 `02-scene.js` 里，而那个文件顶层会 `new THREE.WebGLRenderer(...)`、
// 建场景、挂 DOM —— 于是这段"看 GPU 名字决定画质"的逻辑**在 node 里根本无法被测试**，
// 而它恰恰是"错了也没人知道"的那类：
//   · 判错成 high：手机/核显按 4K 预算 + 6144 阴影 + 1.25 超采样跑 ⇒ 发热降频反而更卡；
//   · 判错成 low：独显用户白白吃低画质，看得到但以为是"程序就这水平"；
//   · 两者都**不报错、不崩、门禁全绿**，只有换台机器才现形。
// 2026-10-30 那次修（手机落 mid / 独显正则扩到 RTX-RX 全系 / 未知不再默认 high）
// 就是在没有任何测试网的情况下摸黑改的。现在把它提成纯函数，进 `npm run unit`。
//
// ── 边界 ────────────────────────────────────────────────────────────────
// 本文件只放**判定**（输入 GPU 名 + UA + 触点数 → 输出 'low'|'mid'|'high'）。
// 档位对应的具体数值（预算/阴影/粒子）仍留在 02-scene 的 QUALITY_PRESETS —— 那里
// 是"当前档的数值真值"，与"怎么判出这个档"是两件事，混在一起就又回到不可测。

/* 低档：核显 / 软渲染。这两个词表来自实测的 UNMASKED_RENDERER_WEBGL 输出，
   加新词之前先确认真遇到过（别凭想象写 "Intel" 之外的猜测词）。 */
const LOW_RE = /Intel|Iris|UHD Graphics|HD Graphics|Radeon\(TM\) Graphics|Vega|llvmpipe|SwiftShader/i;

/* 高档：叫得出名字的独显。原来只认 GTX 10xx/20xx —— RTX 30/40/50 全靠"未知=high"蒙对，
   一改默认值（未知不再 high）就会把独显用户也降档，所以这里必须把全系列上。 */
const HIGH_RE = /Apple M[1-9]|GTX\s*\d{3,4}|RTX\s*\d{3,4}|Radeon RX\s*\d+/i;
/* Arc A/B 独显也带 Intel 厂商名，不能先被 LOW_RE 的 Intel 吞掉；
   只放行已知独显系列，Arc Graphics / 140V 等核显及软渲染仍走低档。 */
const INTEL_ARC_DISCRETE_RE = /\bIntel(?:\(R\))?\s+Arc(?:\(TM\))?\s+[AB]\d{3}\b/i;

/* 手机 / 平板：Adreno / Mali 在 GPU 名里哪个正则都不中，只能看 UA。
   ⚠️ iPadOS 13+ 的 UA **冒充 Macintosh**，所以还要靠 maxTouchPoints > 1 兜住
      （Mac 的触控板不会让这个值大于 1）。 */
export function isMobileUA(userAgent = '', maxTouchPoints = 0){
  const ua = String(userAgent || '');
  if (/Android|iPhone|Mobi/i.test(ua)) return true;
  return /Macintosh/.test(ua) && Number(maxTouchPoints) > 1;
}

/* 档位判定唯一入口。`gpuName` 是 `WEBGL_debug_renderer_info` 的 UNMASKED_RENDERER_WEBGL；
   取不到时传空串（→ 落到 mid，不再默认 high）。
   优先级：低档词表 → 移动端 → 独显词表 → 其余一律 mid。 */
export function pickTier({ gpuName = '', userAgent = '', maxTouchPoints = 0 } = {}){
  const gpu = String(gpuName || '');
  const arc = INTEL_ARC_DISCRETE_RE.test(gpu);
  if (/llvmpipe|SwiftShader/i.test(gpu) || (LOW_RE.test(gpu) && !arc)) return 'low';
  if (isMobileUA(userAgent, maxTouchPoints)) return 'mid';
  return arc || HIGH_RE.test(gpu) ? 'high' : 'mid';
}

export const MAX_RENDER_PIXEL_RATIO = 2;
/* 像素预算再加固定 2x 采样上限：保留超采样收益，不让高 DPR 小屏白白按 3x/4x 渲染。 */
export function pixelRatioLimit(width, height, pixelBudget){
  const area = Math.max(1, Number(width) * Number(height) || 0);
  const budget = Number.isFinite(pixelBudget) && pixelBudget > 0 ? pixelBudget : area;
  return Math.min(MAX_RENDER_PIXEL_RATIO, Math.max(0.5, Math.sqrt(budget / area)));
}
export function pixelRatioForBudget(deviceDpr, supersample, width, height, pixelBudget){
  const device = Number.isFinite(deviceDpr) && deviceDpr > 0 ? deviceDpr : 1;
  const sample = Number.isFinite(supersample) && supersample > 0 ? supersample : 1;
  return Math.min(Math.max(device, sample), pixelRatioLimit(width, height, pixelBudget));
}

/* ── 调试接口是否展开（2026-10-30 · 架构收口）───────────────────────────────
   `window.__garden` 挂着 100+ 个内部对象与后门（setXxx），是门禁的唯一驱动面，
   不能删；但线上不该让任何人从控制台改场景状态。
   判据：`?debug=1` 显式要求 / 被自动化驱动（navigator.webdriver）/ 本机打开。
   ⚠️ **本机一律算调试态**：localhost、127.0.0.1、`*.localhost`、以及 `file://`
      （hostname 为空）—— 老黄始终本机打开，他的体验一位不变。
   ⚠️ 提成纯函数是为了让**生产分支**有测试网：本机永远走不到那条分支，
      不抽出来就只能靠"读代码觉得对"（本项目最不信任的验证方式）。 */
export function isDebugSurface({ search = '', webdriver = false, hostname = '' } = {}){
  // 子串匹配会把 debug=10、nodebug=1、next=debug=1 也当成显式开关。
  if (new URLSearchParams(String(search)).get('debug') === '1') return true;
  if (webdriver === true) return true;
  const h = String(hostname || '');
  return h === '' || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.localhost');
}

/* ── 自适应画质（QOS）的相对阈值（2026-10-31 · B3）──────────────────────────
   原来写死"fps < 45 降档 / fps > 58 升档"：30Hz 屏（含 iOS 低电量限帧、部分笔记本省电模式）
   满帧也只有 30，于是被当成"GPU 吃力"一路降到最低档 —— 不报错、门禁全绿、只有那台机器现形。
   改成相对值：目标帧率 = min(刷新率, 60)，低于 75% 降档、高于 96.5% 升档。
   取整到整数 fps（采样本身就是 Math.round 过的整数），于是 60Hz 下恰为原来的 45 / 58，
   比较语义（fps < down / fps > up）也与原来逐位一致。
   高刷屏（120/144Hz）封顶 60：本项目不追求 60 以上，跑满 60 就不该被判"吃力"。 */
export const QOS_RATIO = Object.freeze({ down: 0.75, up: 0.965, cap: 60 });

export function qosThresholds(refreshHz){
  const hz = Number.isFinite(refreshHz) && refreshHz > 0 ? refreshHz : QOS_RATIO.cap;
  const target = Math.min(hz, QOS_RATIO.cap);
  return { target, down: Math.round(target * QOS_RATIO.down), up: Math.round(target * QOS_RATIO.up) };
}

/** 单个采样窗口的判定：'down'（计一次低）/ 'up'（计一次高）/ 'hold'。 */
export function qosVerdict(fps, th){
  if (fps < th.down) return 'down';
  if (fps > th.up) return 'up';
  return 'hold';
}

/* ── 降档后的回落路径（2026-12-10 · QOS 单向下台阶修复）────────────────────
   病因（真机取证）：软件渲染 / 老显卡稳定在 45~55fps。降档判据 <45 在降完之后不再触发，
   但升档判据 >58 又永远够不到 ⇒ 一路降到 L4 后永久卡死。实测 level=4、fps 回到 52
   仍不升、changes=4（四次降档全部用完）。用户感受：进来还行，过一会儿画面突然变糊，然后一直糊。

   修法（**降档判据一位不放松**，见 qosVerdict 保持原样）：
   已经不在 L0 时，另开一条"回落带"——fps 只要持续**严格高于** down+5
   （60Hz 下 down=45 ⇒ 门槛 50，整数 fps 即 ≥51）连续 QOS_RECOVER.windows 个采样窗口
   （≈12s）就回升一档。
   · 为什么不是 up-3（60Hz 下 55）：实测机器停在 **52**，55 也够不到 —— 死区只挪了两格，等于没修；
   · 为什么是 down+5：down 是"吃力"红线，踩线附近（46~49）还可能是抖动/采样噪声，
     留 5fps 滞回带，避免"降了又升、升了又降"；
   · 为什么是 12s（24 窗口）而不是原升档的 6s：这是**弱证据**（比原门槛低 8fps），
     宁可慢一倍，也不要在同一档位上来回跳 —— 每次跳都要重建画布，肉眼看得见。

   更关键的是**失败记忆**：回升一档后若很快又被降回，说明那一档在这台机器上真撑不住，
   记下来隔 QOS_RECOVER.retryGap（≈5min）才再试。否则会形成
   "回升 8s → 撑不住降回 → 冷却 → 再回升" 的无限闪烁，比一直糊更难受。
   原升档路径（fps > up 即 58、连续 12 窗口）一位不动 —— 强证据不受失败记忆限制。 */
export const QOS_RECOVER = Object.freeze({
  margin: 5,       // 回落门槛 = down + 5（60Hz 下 50）；严格大于
  windows: 24,     // 连续 24 个采样窗口（0.5s/格，≈12s，是原升档 12 窗口的两倍）
  failWindow: 120, // 升档后 120 窗口（≈60s）内又被打回 ⇒ 记为该档"在这台机器上撑不住"
  retryGap: 600,   // 失败后至少隔 600 窗口（≈5min）才再试
});

/** 回落带判据：调用方保证 level>0；fps 高于 down+margin 才算"够舒服"。 */
export function qosInRecoverBand(fps, th, margin = QOS_RECOVER.margin){
  return fps > th.down + margin;
}

/** 目标档是否还落在失败记忆的冷却里（tick 以采样窗口计，1 格≈0.5s）。 */
export function qosRecoverAllowed(targetLevel, tick, failAt = {}, retryGap = QOS_RECOVER.retryGap){
  const at = Number(failAt?.[targetLevel]);
  return !(Number.isFinite(at) && tick - at < retryGap);
}

/* 回落路径的逃生口：`?qosrecover=0` 回到 2026-12-10 之前的单向下台阶行为
   （升档只认 fps > up）。解析口径与 perfFlags 一致：只认确切参数名、值按 URL 解码、
   `#` 之后不参与；解析失败按"开"处理（新行为是默认）。 */
export function qosRecoverEnabled(search = ''){
  try { return new URLSearchParams(String(search || '').split('#')[0]).get('qosrecover') !== '0'; }
  catch { return true; }
}

/* QOS 单窗口推进（2026-12-10）：把"采样 → 计数 → 该不该变档"收成一个可单测的纯决策，
   11-loop 只负责把返回的动作变成 queue()/日志。st 是 11-loop 的 QOS 状态对象，本函数**原地**
   更新计数（与 animLodAccum 同一惯例：状态由调用方持有，函数只推进）。
   st 需要/会维护的字段：level、maxLevel、low、high、recover、cool、tick、boost、failAt。
   返回 'down'/'up'/'recover'/'hold'/'cool'；档位本身由调用方在下一帧 flush 时落地。 */
export function qosTick(st, fps, th, { recover = true } = {}){
  const maxLevel = Number.isFinite(st.maxLevel) ? st.maxLevel : 4;
  /* tick 按"被评估的采样窗口"计数：冷却期也推进（失败记忆的 5 分钟是墙钟语义，
     不该因为每次变档那 5 秒冷却而缩水）。 */
  st.tick = (st.tick || 0) + 1;
  if (st.cool > 0){ st.cool--; return 'cool'; }
  const v = qosVerdict(fps, th);
  if (v === 'down'){
    st.low++; st.high = 0; st.recover = 0;
  } else if (v === 'up'){
    st.high++; st.low = 0; st.recover = 0;
  } else if (recover && st.level > 0 && qosInRecoverBand(fps, th)){
    /* 回落带：不算"够快"（所以不动 high），只算"降过头了、该往回挪一格"。 */
    st.recover = (st.recover || 0) + 1; st.low = 0; st.high = 0;
  } else {
    st.low = 0; st.high = 0; st.recover = 0;
  }
  if (st.low >= 6 && st.level < maxLevel){
    /* 失败记忆：刚靠回落带（或常规升档）上来、一分钟内又被打回 ⇒ 这一档在这台机器上
       真撑不住，记下时刻。只影响回落带的重试节奏，常规升档（fps>up）完全不受限。 */
    if (st.boost && st.boost.level === st.level && st.tick - st.boost.tick < QOS_RECOVER.failWindow){
      (st.failAt || (st.failAt = {}))[st.level] = st.tick;
      st.boost = null;
    }
    st.low = 0; st.cool = 10;
    return 'down';
  }
  if (st.high >= 12 && st.level > 0){
    st.high = 0; st.cool = 10;
    st.boost = { level: st.level - 1, tick: st.tick };
    return 'up';
  }
  if (recover && st.recover >= QOS_RECOVER.windows && st.level > 0){
    const target = st.level - 1;
    st.recover = 0;
    if (qosRecoverAllowed(target, st.tick, st.failAt)){
      st.cool = 10;
      st.boost = { level: target, tick: st.tick };
      return 'recover';
    }
    /* 冷却中：本次判定作废、计数清零，下个窗口重新攒 —— 冷却期内每 12s 会白算一次
       （无副作用），但只有在 5 分钟失败记忆过期后才真正放行。 */
    return 'hold';
  }
  return 'hold';
}

/* 刷新率估计：加载页阶段（主循环还没起）收一串 rAF 间隔（秒）。
   取第 10 百分位间隔 —— 暖机编译帧只会把间隔拉长，低分位不受污染；
   丢掉 ≤2ms（同帧合并的回调）与 ≥250ms（后台/断点）的样本。
   样本不足 10 个（后台标签打开、rAF 被节流）返回 0，调用方按 60 处理。 */
export function estimateRefreshHz(intervals){
  const xs = (intervals || []).filter(x => Number.isFinite(x) && x > 0.002 && x < 0.25).sort((a, b) => a - b);
  if (xs.length < 10) return 0;
  const p10 = xs[Math.floor(xs.length * 0.1)];
  return Math.round(1 / p10);
}

/* ── 执行效率开关（2026-11-26 · 执行效率批）──────────────────────────────────────────
   本批里**行为可能与旧版不同**的优化都收在这里，一律可用 URL 关回 / 打开，纯函数进 npm run unit。
     · ?warm=seq      启动：分桶暖编译之前**不**并行预编（2026-12-10 起的旧行为逃生口）
     · ?precompile=1  切换：开园后空闲时并行预编"初始隐藏"的对象（雨/雪/萤火/镜前雨…）（默认关，见 11-loop）
     · ?shadowtrans=all  切换：环境过渡期每帧都重渲阴影图（旧行为）；缺省 = gated，见 transitionShadowDue
   前两项只改"着色器何时编译"、不改像素，但它们的收益只有真机能**量**（软渲染探针里没有并行编译）。 */
/* ── warmPar 默认开（2026-12-10 · 为 12-24 演示拍板）──────────────────────────────────
   上一条注释写着"先默认关，等 Kyle 本机量过再决定"——量了，就在演示机的同款显卡上：
     Intel Iris Xe（ANGLE/D3D11，非软渲染），1280×720，tier=high：
       默认（串行分桶）      50 537 ms
       ?warm=par            27 200 ms   −46%
       ?warm=par&precompile=1  25 121 ms   −50%
   开园前的空等从 50 秒砍到 27 秒，收益远大于任何画面改动 —— 演示时"点开就有"比什么都重要。
   ⚠️ 软渲染（SwiftShader/llvmpipe）没有并行编译，两条路一样慢；那里开它不亏也不赚
      （parallelPrecompile 在扩展缺失时退化成"发起 + 轮询"，不会更慢，见 11-loop 注释）。
   ⚠️ 逃生口：`?warm=seq` 回到串行分桶。若某台机器上并行预编反而更慢（驱动怪癖），用它关掉。 */
export function perfFlags(search = ''){
  /* 2026-12-02（质量体检 L-04）：原用正则取原文、不解码 ⇒ `?warm=%70ar` 不生效，与 B07 的
     "按参数名和值精确解析"口径不一致。改走 URLSearchParams：只认确切参数名、值按 URL 规则解码，
     重复参数取第一个（与旧正则相同）；`#` 之后是片段不参与。 */
  let q;
  try { q = new URLSearchParams(String(search || '').split('#')[0]); } catch { q = new URLSearchParams(''); }
  const get = (k) => q.get(k);
  return Object.freeze({
    warmPar: get('warm') !== 'seq',
    precompile: get('precompile') === '1',
    shadowTrans: get('shadowtrans') === 'all' ? 'all' : 'gated',
    /* 每帧场景矩阵只算一次（2026-11-26 · 场景打造批）：一帧里 renderer.render 被调约 4 次
       （主 pass、水面反射、GTAO 法线/深度、折射），每次开头都 scene.updateMatrixWorld() 全场重算。
       默认开：animate 在 composer.render() 前手动算一次，渲染期间关 scene.matrixWorldAutoUpdate。
       逃生口 ?matrix=auto 回到 three 的每次重算（结果逐像素相同，只是多算）。 */
    matrixOnce: get('matrix') !== 'auto',
    /* 2026-11-27 · 效率批：静态小件合成 InstancedMesh（?instancing=0 回逐个 Mesh）、
       视锥外/远处动画降频（?animlod=0 每帧全更新）、后期按档分级（?postfx=full 各档按高档后期）。 */
    instancing: get('instancing') !== '0',
    animLod: get('animlod') !== '0',
    postFull: get('postfx') === 'full',
  });
}
/* 模块顶层直接取当前页的开关（node 单测里无 location ⇒ 全缺省）。 */
export function perfFlagsHere(){
  try { return perfFlags(globalThis.location ? globalThis.location.search : ''); } catch { return perfFlags(''); }
}
/* 后期按画质档分级（2026-11-27）。高档 = 改前原值，逐项不动。
   mid：GTAO 内部 RT 0.5→0.375、采样 32→16、去噪 16→8；bloom 内部 mip 链降到 0.5。
   low：本来就无 AO（QUALITY_PRESETS.ao=false），只把 bloom 降到 0.5。
   bloom 是大半径模糊，降内部分辨率肉眼几乎不可辨；省的是 5 级 mip 的片元。 */
export const POST_PLAN_HIGH = Object.freeze({ aoScale: 0.5, aoSamples: 32, pdSamples: 16, bloomScale: 1 });
export function postPlan(tier = 'high', full = false){
  if (full || tier === 'high') return POST_PLAN_HIGH;
  if (tier === 'mid') return Object.freeze({ aoScale: 0.375, aoSamples: 16, pdSamples: 8, bloomScale: 0.5 });
  return Object.freeze({ aoScale: 0, aoSamples: 0, pdSamples: 0, bloomScale: 0.5 });
}
/* 动画降频（2026-11-27）：视锥外 / 远处的纯表演物件（鱼、鸟、花瓣、萤火…）不必每帧更新。
   返回"每几帧更新一次"：近处可见 1；远处可见 2；视锥外 4；关掉开关恒 1。
   只用于不回读进仿真的纯视觉动画 —— 人物主循环不走这里，重播基线不受影响。 */
export const ANIM_LOD_FAR = 60;
export function animLodEvery(enabled = true, inView = true, dist = 0, far = ANIM_LOD_FAR){
  if (!enabled) return 1;
  if (!inView) return 4;
  return dist > far ? 2 : 1;
}
export function animLodDue(every, frame, phase = 0){
  return every <= 1 || ((frame + phase) % every) === 0;
}
/* 攒 dt（2026-11-29 · polish4 泳龟/鸭）：不轮到的帧把 dt 攒进 state._lodAcc 并返回 0；轮到的帧返回
   "本帧 dt + 攒下的"并清零 —— 轮到时一次推进，总推进量与每帧更新逐帧之和相等（无漂移）。
   force=true（如泳龟这一帧该留尾迹涟漪）⇒ 视同轮到，耦合行为的时刻与位置不被降频推迟。 */
export function animLodAccum(state, dt, due, force = false){
  if (!due && !force){ state._lodAcc = (state._lodAcc || 0) + dt; return 0; }
  const step = dt + (state._lodAcc || 0);
  state._lodAcc = 0;
  return step;
}
/* 环境过渡（时段/季节/天气 3 秒缓动）期间要不要重渲阴影图。
   旧版：过渡中**每帧**强制重渲（6144² 的整场景深度 pass，高档位最贵的一笔之一）。
   但阴影图只取决于"光向 + 投影物集合"：
     · 光向动了 —— applyEnv 自己会在光向变化 >0.01 时置 needsUpdate（12-env，那条不经这里）；
     · 投影物集合变了 —— 12f applyPresence 的版本号 presenceRev 会变 ⇒ presenceChanged；
     · 过渡结束那一帧 —— done，保证终态与旧版逐像素一致；
     · 其余（风摆植被的影子、12-env 里未进版本号的零星显隐）—— 每 every 帧兜底一次（60fps 下 10Hz）。
   预期差异：仅过渡进行中的 3 秒里，风摆枝叶的影子从 60Hz 刷新降到 10Hz；终态与稳态不变。 */
export const TRANS_SHADOW_EVERY = 6;
export function transitionShadowDue({ mode = 'gated', presenceChanged = false, done = false, frame = 0, every = TRANS_SHADOW_EVERY } = {}){
  if (mode === 'all') return true;
  if (presenceChanged || done) return true;
  return every <= 1 || (frame % every) === 0;
}
