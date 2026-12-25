// 11r-koi-tune.js — 锦鲤跃水/巡游与泳龟尾迹的节奏常量 + 产品侧权威开关（2026-12-25 批一百零八：自 11-loop.js 原样搬出）。
// 零依赖；对象本体原地变更（set* 写字段），导入方拿到的是同一引用。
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
export const KOI_BREACH = { floor: 40, spread: 160, on: true };
/** 产品侧权威开关：{floor, spread, on}。on=false ⇒ 锦鲤完全不再跃水（因而不落圈）。 */
export function setKoiBreachConfig(v){
  if (v && typeof v === 'object'){
    if (Number.isFinite(v.floor))  KOI_BREACH.floor  = v.floor;
    if (Number.isFinite(v.spread)) KOI_BREACH.spread = v.spread;
    if (typeof v.on === 'boolean') KOI_BREACH.on = v.on;
  }
  return { ...KOI_BREACH };
}
export const koiBreachConfig = () => ({ ...KOI_BREACH });

/* ══ 巡游速度整体系数（2026-09-28 用户拍板"放慢两成"）══════════════════════
   只作用于平时的轨道推进（乘在 d.speed 上）；不碰惊鱼加成（koiE 项仍在其上）、
   跃水节奏（riseAt 走仿真时钟，与巡游速度无关）与投喂吸引（按位置插值）。
   修好"互相躲每帧猛推"（见下面鱼段"两遍走"注释）之后，鱼群表观速度本来就
   回归巡游本身，再放慢两成 ⇒ 悠闲感。 */
export const KOI_CRUISE_MUL = 0.8;
/* 摆尾支点：holder 局部 +x（鱼头方向）0.18m ⇒ 头部几乎不动、尾部摆幅最大（鱼体长 0.72m）。 */
export const KOI_BODY_PIVOT = 0.18;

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
export const TURTLE_WAKE = { floor: 4.8, spread: 4.1, on: true };
/* 调度统计（2026-12-03）：软渲染下"落圈次数/分"被帧率压平（每只龟每帧至多一圈），
   turtle-wake-guard 的频率判据在 CI 上等于没有门。但**抽到的间隔**是产品自己的决定，
   与帧率无关 —— 记下来让门禁在任何帧率下都能判"节奏"。只写统计，不参与 sim 决策。 */
export const TURTLE_WAKE_STATS = { n: 0, sum: 0 };
/** 权威重置（探针每次测量窗之前调，避免窗口之间互相污染）。 */
export function resetTurtleWakeStats(){ TURTLE_WAKE_STATS.n = 0; TURTLE_WAKE_STATS.sum = 0; return { ...TURTLE_WAKE_STATS }; }
/** 产品侧权威开关：{floor, spread, on}。探针做负例自检必须走它（铁律 3）。 */
export function setTurtleWake(v){
  if (v && typeof v === 'object'){
    if (Number.isFinite(v.floor))  TURTLE_WAKE.floor  = v.floor;
    if (Number.isFinite(v.spread)) TURTLE_WAKE.spread = v.spread;
    if (typeof v.on === 'boolean')  TURTLE_WAKE.on     = v.on;
  }
  return { ...TURTLE_WAKE };
}
export const turtleWakeConfig = () => ({ ...TURTLE_WAKE,
  n: TURTLE_WAKE_STATS.n, sum: TURTLE_WAKE_STATS.sum });
