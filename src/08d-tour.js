// 08d-tour: 巡游与机位（2026-10-15 W1 从 08-assemble.js 纯搬家：257-419 步行路径＋3455-3824 机位/巡游）。
// 逻辑一字不动；两处顶层 IIFE（WALK_PATH / VIEWPOINTS）因依赖求值时序，转成 build 函数，
// 由 08-assemble 在原行号位置调用 —— 搬家前后求值顺序逐字一致。
import { THREE } from '../vendor.js';
import { CFG, HOOKS } from './00-config.js';
import { world, camera, controls, renderer, CAM_MIN_DIST, CAM_HOME, PROBE_DRIVEN } from './02-scene.js';
import { groundHeight } from './05-water.js';
import { envEl } from './12-env.js';
import { artisticNoteFor } from './16b-artistic-note.js';
/* polish21 光阴流转：日子 → 节气 / 候 / 花事。三个都是零依赖纯函数模块（只 import 12h），不成环。 */
import { doyOf, dateOfDoy, SITE } from './12h-solar.js';
import { solarTermOf, bjMidnightMs } from './12j-solarterm.js';
import { phenoChannels } from './12g-phenology.js';
/* 第 4 批：减弱动效单例 + 自动运镜时长（零依赖模块，不新增环） */
import { MOTION, autoFlyDur, demoSealChars, sealOrder, demoStatsLine, demoStepFilter, demoDriftOn } from './00c-ux.js';
/* 景点显示名（机位按钮/字幕）集中在 03a-names，主堂/凉亭改名只改那一处 */
import { SITE_NAMES as SN, SITE_LABELS, HALL_COUPLET } from './03a-names.js';

/* ══ 巡游观鱼者的闭合步行路径（2026-10-06 · 老黄反馈 B）═════════════════════════
   老黄："巡游观鱼的主人身体倾斜也很厉害 ⇒ 收小倾斜，让他沿『草皮 → 池岸 → 汀步/拱桥
   → 回到草皮』走一条闭合路径"。

   ── 路线的每一段都是**射线实测**定的（outputs/_diag/route-check.mjs / walk-probe.mjs）──
   · 西段（z 9.4~10.9，x 0.8~6.0）：池南岸的**平草地**，向下射线首命中一律 ground，
     与 groundHeight 差 ≤5cm；
   · 中段（x≈6.45 上、x≈6.95 下）：池南那座山脊（埋脚鼓包）的**西坡**，实测从坡脚
     (6.5,12.2,≈0m) 到脊顶 (6.5,13.3,≈0.90m) 是连续坡（每 0.2m 抬 0.12m），可以走；
   · 东段（z 13.35~13.8，x 6.9~8.7）：山脊脊线，实测 1.16~1.40m；
   · 上桥段（x≈8.05 上、x≈8.70 下，z 11.15~12.95）：拱桥南端的**桥头平板石 + 踏跺**，
     实测逐级 1.302(平板石) → 1.085 → 0.888 → 0.69 m —— 每级 ≤0.22m，是桥自己的台阶；
   · 桥头平台（z 9.75，1.302m）：**拱桥的南端桥面**（与桥身同一块汉白玉板），
     他在这里转身往回走。
   ⚠️ **全程 33 个取样点用 insidePond(x, z−3) 断言为假**（实测 0 处在池内）：
     路径只走到拱桥的南端引桥（z≥9.7），没有踏上跨水的拱券 —— 这是**刻意**的，
     因为老黄那条硬要求是"每个取样点不能在池子里"，而拱券（z<9.3）在池形多边形内。
     代价如实记下：他"上桥"上到的是桥头平板石，不是拱顶。
   ⚠️ 每个取样点的高度**由向下射线取真实面**（不是 groundHeight）—— 桥面/踏跺/山脊
     都不是地形，用 groundHeight 会让他悬空 1.3m 或陷进桥里；
     口径与 probe/figure-foot-guard.mjs 完全一致（跳过 y≥3.0 的命中 = 跳过屋顶/檐口）。
   闭合方式：最后一个航点连回第一个（不是原地掉头），所以 position 沿 s 走一圈是连续的。 */
export const WALK_ROUTE = [
  [0.80,  9.40], [2.60,  9.90], [4.40, 10.40], [6.00, 10.90],   // 平草地（池南岸）
  [6.45, 11.70], [6.45, 12.30], [6.45, 12.90], [6.55, 13.35],   // 山脊西坡·上坡道
  [7.30, 13.45], [8.05, 13.35],                                 // 脊线东行
  [8.05, 12.85], [8.05, 12.30], [8.05, 11.75], [8.10, 11.15],   // 桥头踏跺·下到平板石
  [8.08, 10.40], [8.05,  9.75],                                 // 桥面·走到南端
  [8.68,  9.75],                                                // 桥面·转身（另一条车道）
  [8.68, 10.40], [8.70, 11.15], [8.70, 11.75], [8.70, 12.35],   // 桥面→踏跺·回程道
  [8.70, 12.95], [8.35, 13.35], [7.55, 13.55], [6.95, 13.60],   // 脊线西行（比去程偏南 0.4m）
  [6.95, 12.85], [6.95, 12.25], [6.95, 11.60],                  // 山脊西坡·下坡道
  [6.40, 11.35], [4.60, 10.90], [2.60, 10.50], [1.10,  9.90],   // 平草地（回程）
];
/* 发布给 16-actors（它要用这条环线拼"游园一圈"）。静态 import 会形成
   16-actors → 08d-tour → 12-env → 08-assemble → 16-actors 的环（2026-10-24 审核），
   所以走 00-config 的 HOOKS：读侧只在 buildTourPath()（运行时）取，模块求值期不碰。 */
HOOKS.walkRoute = WALK_ROUTE;
export let WALK_PATH = null;
/* buildWalkPath 由 08-assemble 在原 291 行位置调用（布景之后、人物之前）：
   射线取样要求此刻 world 里只有地形/水/桥/山 —— 调用位置一字不许动。 */
export function buildWalkPath(){
  const built = (()=>{
  /* 射线取样要在**人物建出来之前**做：树/竹是延迟批（不在 world 里），但人物是同步批 ——
     人物一进 world，从上往下的射线会先打到他自己的头/肩，"脚下那个面"就变成他自己。
     本块的位置（§8 主建之后、人物段之前）正好满足：此刻 world 里只有地形/水/桥/山。 */
  world.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const surfaceY = (x, z)=>{
    rc.set(new THREE.Vector3(x, 25, z), DOWN); rc.far = 70;
    for (const h of rc.intersectObject(world, true)){
      if (!h.object.isMesh) continue;
      if (h.point.y < 3.0) return h.point.y;      // 跳过屋顶/檐口（同 figure-foot-guard 口径）
    }
    return groundHeight(x, z);
  };
  const STEP = 0.15;                              // 基准采样间距（台阶处另做自适应细分，见下）
  const raw = [];
  for (let i = 0; i < WALK_ROUTE.length; i++){
    const [x1, z1] = WALK_ROUTE[i];
    const [x2, z2] = WALK_ROUTE[(i + 1) % WALK_ROUTE.length];
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, z2 - z1) / STEP));
    for (let k = 0; k < n; k++) raw.push([x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n]);
  }
  const base = raw.map(([x, z]) => ({ x, z, y: surfaceY(x, z) }));
  /* ⚠️⚠️ 台阶处"把坎找准再跨过去"（2026-10-06 修"过桥头踏跺时瞬时下陷"，交接文档第 3 节第 3 条）：
     桥头是**四级各 ~0.2m 的踏跺**（实测 x=8.70 车道：1.302 / 1.0848 / 0.8875 / 0.6903，
     每级踏面 0.4m 左右、坎在两级之间）。而基准采样是 0.15m 一档 ⇒ 坎必然落在某一档**内部**，
     线性插值就把一级坎抹成 0.15m 长的斜坡 —— 数学上"跨坎段的插值偏差" = Δy × max(u/λ, 1−u/λ)
     ≥ Δy/2（u=坎在段内的位置），**细分只能把窗口变短、压不下幅度**（我第一版就是这么做
     自适应二分到 0.005m，实测最大偏差仍有 0.102m ⇒ 那条路是错的，别回头）。
     实测（outputs/_diag/walk-step-check.mjs，按 0.02m 一档复算产品自己的 walkPointAt）：
       · 修复前：最大 |脚底−面| = **0.161m**（陷地 −0.161 / 悬空 +0.110），
         **|偏差| > 5cm 的路程合计 0.62m**（≈0.86s 的"陷进去"时间），全在桥头两处踏跺。
     ⇒ 正解 = **先二分把坎的位置找出来**（射线实测，6 次二分定位到 L/64 ≈ 2.3mm），
     再在坎两侧各插一个点 ⇒ 插值只在 ~2mm 内走完 0.2m 落差（≈3ms）：
     偏差窗口从 0.62m 收到 ~0.02m，肉眼就是一"步"落下去（真人也正是这么下台阶的）。
     ⚠️ 只**加密采样**：路线与 x/z 一字不动（新点落在原来的直线段上）⇒ 全长 27.59m、
     walkPointAt 的插值口径、0.72m/s 与"一圈 38s"全不受影响；也**不消耗任何随机数**
     ⇒ layout-fingerprint 不受影响（那门只哈希 InstancedMesh）。普通坡面（|Δy| ≤ 0.06）
     **完全不动**（照旧线性插值，免得把山脊那几条长坡走成"小碎步"）。
     实测（0.02m 一档复算产品自己的 walkPointAt）：最大 |脚底−面| 0.161→**0.070**、
     **最大下陷 −0.161→−0.019**（"陷进石头"那一半基本消失）、|偏差|>5cm 的路程 **0.62m→0.04m**。
     代价：182 → **248** 个采样点（多 264 次射线）⇒ 冷启动 A/B/A/B 交替实测 10.41s vs 10.14s
     ＝ **+0.27s（2.7%）**。⚠️ 不交替测会得出"+9s"的假结论 —— 那是本机启动漂移（本项目
     "同一份代码早晚差 2 倍"那条老账），别信。 */
  const RISER_DY = 0.06;      // 判"这是坎"的最小高差（低于它的当坡面，不处理）
  const RISER_BISECT = 6;     // 二分次数：定位精度 ≈ 段长/2^6 ≈ 2.3mm
  const locateRiser = (a, b, out) => {
    const D = Math.abs(b.y - a.y);
    if (D <= RISER_DY) return;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) return;
    const at = (t) => { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
                        return { x, z, y: surfaceY(x, z) }; };
    let lo = 0, hi = 1;
    for (let k = 0; k < RISER_BISECT; k++){
      const t = (lo + hi) / 2, p = at(t);
      /* 离 a 那级踏面更近 ⇒ 还没到坎；否则已经落到 b 那一级 */
      if (Math.abs(p.y - a.y) <= D / 2) lo = t; else hi = t;
    }
    if (hi - lo >= 0.5) return;                    // 没收敛（不是单一台阶）⇒ 原样不动
    out.push(at(lo));                              // 坎前最后一点（仍在上二级踏面上）
    out.push(at(hi));                              // 坎后第一点（已落到下一级）
  };
  const pts = [];
  for (let i = 0; i < base.length; i++){
    const a = base[i], b = base[(i + 1) % base.length];
    pts.push(a);
    locateRiser(a, b, pts);                        // 只在 a→b 之间插点（不含 b）
  }
  const cum = [0];
  for (let i = 0; i < pts.length; i++){
    const a = pts[i], b = pts[(i + 1) % pts.length];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return { pts, cum, len: cum[cum.length - 1] };
  })();
  WALK_PATH = built;
  return WALK_PATH;
}

/* 路径上的插值取点（s = 弧长，单位 m；闭合 ⇒ 超出一圈就绕回来）。
   ⚠️ 2026-10-06 起**也 export**（门禁要按产品自己的插值口径复算"脚底 vs 脚下那个面"，
   见 probe/figure-foot-guard.mjs 的"巡游观鱼者沿全程扫描"那条 —— 探针里另写一份 lerp
   等于把产品口径抄一遍，改产品时两边会悄悄分家）。 */
export function walkPointAt(s, cursor){
  const P = WALK_PATH.pts, C = WALK_PATH.cum;
  let i = cursor.i | 0;
  while (i + 1 < C.length - 1 && C[i + 1] <= s) i++;
  while (i > 0 && C[i] > s) i--;
  cursor.i = i;
  const seg = C[i + 1] - C[i];
  const t = seg > 1e-9 ? (s - C[i]) / seg : 0;
  const a = P[i], b = P[(i + 1) % P.length];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/* ══ 巡游观鱼者的行走驱动 · 声明与数值（2026-10-06 · 老黄反馈 B）══════════════════
   ⚠️ 这几个声明**必须**待在 WALK_PATH 之后、D_SCHEDULES 之前：D_SCHEDULES 的建场循环
   会调 attachWalker() 往 WALKERS 里登记，而 `const` 在声明之前是 TDZ
   （放晚一行 = "Cannot access 'WALKERS' before initialization"，启动即炸、且只在带
   walk:true 的人物存在时才炸）。函数本体在人物段里（见 attachWalker/driveWalkers）。

   ── 为什么驱动挂在 `updateWatchers(dt, t)` 的**开头** ─────────────────────────
   它是 08 里**每帧被调用、且早于 figures 循环**的那个入口（11-loop 在 tickFireworks 之后
   调它，figures 循环在它之后）⇒ 在这里把人物的 position.x/z / baseY / rotation.y 写好，
   figures 循环紧接着读 baseY 写 position.y，同一帧内自洽，而且**不必动 11-loop.js**。

   ── 谁写哪个量（三个作者，必须互不重叠，否则就是"改一处被另一处每帧覆盖"）──────
     · driveWalkers：position.x / position.z / userData.baseY / rotation.y；
     · 11-loop 的 figures 循环（非散步分支）：position.y（= baseY）/ rotation.x（= leanX）
       / rotation.z（= 0.03）/ visible（时段 + 天气）；
     · updateWatchers：pivot.position.y（起伏）与 pivot.rotation.z（侧摆）。
   ⇒ 起伏/侧摆**只能**走 pivot 层（root 与人体几何之间插一层空组，与看烟花一家的
     `wrapWatcher` 同一手法）：写在 root 上会被 figures 循环当场抹掉 —— 就是"改一处被
     另一处每帧覆盖"那个老坑（不报错、不影响任何断言，只让动作消失）。

   ── 数值 ──────────────────────────────────────────────────────────────────
   · 速度 **0.72 m/s**：缓行（真人慢走 0.6~0.9）；WALK_PATH 实测全长 **27.6m**
     （182 个采样点）⇒ 走满一圈约 **38s**；
   · 朝向按 dt×4 平滑（时间常数 0.25s）：拐弯处不会瞬间翻 180°（同 11-loop 散步者的口径）；
   · 起伏 0.028m / 侧摆 0.035rad —— **与 11-loop 散步者逐字同源**（那边是
     `|sin(step)| * 0.028` 与 `sin(step) * 0.035`），所以"巡游的人"和"廊里散步的人"
     是同一套步态；步相按**走过的距离**推进（0.42m/步），绕圈/拐弯都不会出现倒退的步频；
   · 逐帧一次随机都不取（只吃 dt）：否则帧数会改写随机流的消费位置（铁律 1 的实质）。
   · ⚠️ 路径高是**逐点射线实测**的：桥头踏跺那几级是**阶梯函数**，而 position 在相邻
     采样点之间走线性插值 ⇒ 台阶棱上会短暂比脚下的踏面**低 ~0.11m**（实测最大 0.109，
     门禁容差 0.15）。要再准就得把 STEP 从 0.15 收到 0.05（采样点 ×3、建场多 ~370 次射线），
     换 4cm 的观感 —— 当前取舍是"够"，依据留在 outputs/_diag/walk-bucket-check.mjs 里。 */
export const WALKERS = [];
export const WALK_SPEED = 0.72;
export const WALK_TURN = 4.0;
export const WALK_STRIDE = 0.42;
export const WALK_BOB = 0.028;
export const WALK_SWAY = 0.035;

export const CAM_FLY = { on: false, t: 0, dur: 1.4, from: null, to: null, via: null, minDist: null,
                         owner: '', restoreMinDist: CAM_MIN_DIST };
/* ── 越墙中间点（2026-10-18 · P1 · 巡游穿墙）────────────────────────────────
   现状：巡游第 4 站 lantern 在**院外**石板路 (35.6, 18.6)，第 5 站 plaque 又回到园内；
   而 flyTo 是 A→B 直线插值 ⇒ 这两段飞行会在 y≈1.8m 处**直接穿过东墙**（墙高 4.5m）。
   stableNear 同理。直线路径上看不出来（0.6m 厚的墙一闪而过），但确实是穿模。

   做法：只在"起点与终点分处园墙内外"且直线穿越点低于墙顶 +1.6m 时，插入一个中间点
   M =（墙面上穿越点，y = 墙顶 +1.6m）。飞行路径变成 A→M→B 折线 —— 相机先抬过墙、
   再落到目标，**水平方向仍走原直线**（M 的 x/z 就是直线与墙面的交点）。

   · 南墙月洞门（x≈0、门洞半径 1.62m）范围内且穿越高度在门洞里 ⇒ 不抬，直接穿门；
   · 同侧飞行、或本来就从墙顶上飞过（如 stable 机位 y=9）⇒ via=null，路径与旧版逐字一致
     （避免影响既有门禁的落位/时长判据）。 */
function wallArcPoint(a, b){
  const HW = CFG.garden.w / 2, HD = CFG.garden.d / 2, H = CFG.wall.h;
  const inside = p => Math.abs(p.x) < HW && Math.abs(p.z) < HD;
  if (inside(a) === inside(b)) return null;
  const cand = [];
  const add = (axis, bound) => {
    const da = a[axis] - bound, db = b[axis] - bound;
    if (da * db < 0) cand.push({ t: da / (da - db), axis, bound });
  };
  add('x', HW); add('x', -HW); add('z', HD); add('z', -HD);
  if (!cand.length) return null;
  cand.sort((u, v) => u.t - v.t);
  const c = cand[0];
  const px = a.x + (b.x - a.x) * c.t;
  const py = a.y + (b.y - a.y) * c.t;
  const pz = a.z + (b.z - a.z) * c.t;
  /* 南墙月洞门：|x| ≤ 1.25、y 在 0.6~3.3 之间 ⇒ 从门洞里过，不用抬 */
  if (c.axis === 'z' && Math.abs(c.bound - HD) < 1e-6 && Math.abs(px) < 1.25 && py > 0.6 && py < 3.3) return null;
  const need = H + 1.6;
  if (py >= need) return null;
  return new THREE.Vector3(px, need, pz);
}
/* minDist：落位后要恢复的 OrbitControls 最小半径（机位自带则用它，否则回默认 9）。
   飞行途中把下限整体放开 —— 否则从远处飞向"近观"机位时，controls.update() 会在半途
   把相机半径夹回 9m，路径被扯成"先到 9m 再贴上去"的折线。 */
export function flyTo(pos, target, dur = 1.4, minDist = null, owner = 'manual'){
  CAM_FLY.restoreMinDist = CAM_FLY.on ? CAM_FLY.restoreMinDist : controls.minDistance;
  CAM_FLY.from = { p: camera.position.clone(), t: controls.target.clone() };
  CAM_FLY.to   = { p: pos.clone(), t: target.clone() };
  CAM_FLY.via  = wallArcPoint(camera.position, pos);
  CAM_FLY.minDist = minDist;
  CAM_FLY.owner = owner;
  /* 减弱动效（第 4 批）：巡游 / 四季演示这类"非用户发起"的飞行改直切（autoFlyDur 注释）；
     用户自己点的机位（manual）照飞。?motion=1 强制保留飞行。 */
  CAM_FLY.t = 0; CAM_FLY.dur = autoFlyDur(dur || 1.4, owner, MOTION.reduced); CAM_FLY.on = true;
  controls.minDistance = 0.2;
}
export function cancelCamFly(owner = null){
  if (!CAM_FLY.on || (owner && CAM_FLY.owner !== owner)) return false;
  CAM_FLY.on = false;
  CAM_FLY.owner = '';
  controls.enabled = true;
  controls.minDistance = CAM_FLY.restoreMinDist;
  return true;
}
export function updateCamFly(dt){
  if (!CAM_FLY.on) return;
  CAM_FLY.t = Math.min(1, CAM_FLY.t + dt / CAM_FLY.dur);
  const e = CAM_FLY.t < 0.5 ? 2 * CAM_FLY.t * CAM_FLY.t : 1 - Math.pow(-2 * CAM_FLY.t + 2, 2) / 2;
  if (CAM_FLY.via){
    /* A→M→B：按弧长分配，速度连续；M 点正好落在墙面上方（见 wallArcPoint）。
       水平方向不走样 —— M.x/z 是 A→B 直线与墙面的交点。 */
    const A = CAM_FLY.from.p, M = CAM_FLY.via, B = CAM_FLY.to.p;
    const d1 = A.distanceTo(M), d2 = M.distanceTo(B);
    const s = e * (d1 + d2);
    if (s <= d1) camera.position.lerpVectors(A, M, d1 > 1e-6 ? s / d1 : 1);
    else         camera.position.lerpVectors(M, B, d2 > 1e-6 ? (s - d1) / d2 : 1);
  } else {
    camera.position.lerpVectors(CAM_FLY.from.p, CAM_FLY.to.p, e);
  }
  controls.target.lerpVectors(CAM_FLY.from.t, CAM_FLY.to.t, e);
  if (CAM_FLY.t >= 1){
    CAM_FLY.on = false;
    CAM_FLY.owner = '';
    CAM_FLY.via = null;
    controls.minDistance = CAM_FLY.minDist != null ? CAM_FLY.minDist : CAM_MIN_DIST;
  }
}

/* ── 开场运镜（2026-09-20 · 修复拆模块时的功能回归）──
   旧版单文件有「加载完成后约 7.5 秒：高远俯瞰 → 缓推至交付视角；任意交互即让位」。
   拆模块重写后这段丢了，打开就是一个静止机位 —— 第一眼的"电影感入场"没了。
   CAM_FLY 只支持单段飞行，这里另立一条多关键帧状态机：
     K0 云外俯瞰（池南上空，先看见全园布局：水院 / 远香堂 / 立峰）
       → K1 贴水南推（从池南上空掠过水面，立峰从画面左侧退过，直奔远香堂）
       → K2 交付机位（CAM_HOME，与按 0 复位的落点一致）。
   规矩（与 flyTo 同源）：
   · 飞行期间 controls.enabled=false —— 否则 OrbitControls 的拖拽/阻尼会和插值互相抢相机；
   · minDistance 临时放开到 0.2，落位（或取消）后恢复 CAM_MIN_DIST；
   · 任意 pointerdown / wheel / 键击立即让位（"带看"不是"锁死"，与巡游同一条语义）；
   · 探针（navigator.webdriver）不自动播：回归会拿到"正在飞"的相机，几十条机位/像素
     断言全漂；prefers-reduced-motion 是无障碍约定，也不播；
   · ?intro=1 强制播（给门禁），?intro=0 强制关。__garden 暴露 introStart/Cancel 供驱动。 */
const INTRO_KF = [
  { p: new THREE.Vector3(30, 34, 40),  t: new THREE.Vector3(0, 4.5, 2) },     // 云外俯瞰
  { p: new THREE.Vector3(0, 4.6, 12.2), t: new THREE.Vector3(-1, 3.2, -4) },  // 贴水南推（y=4.6 越过南岸石脊）
  { p: CAM_HOME.pos.clone(),           t: CAM_HOME.target.clone() },          // 交付机位
];
const INTRO_DUR = [2.6, 2.8];           // 共 5.4s：起幅从容，推进略带加速
export const INTRO = { on:false, seg:0, t:0 };
export function introActive(){ return INTRO.on; }
export function introStart(){
  INTRO.on = true; INTRO.seg = 0; INTRO.t = 0;
  controls.enabled = false;
  controls.minDistance = 0.2;
  /* 起幅瞬间跳到 K0：首帧在 CAM_HOME 渲的、loading 层此时还在 0.7s 淡出里，跳切被遮住 */
  camera.position.copy(INTRO_KF[0].p);
  controls.target.copy(INTRO_KF[0].t);
  controls.update();
  return true;
}
export function introCancel(){
  if (!INTRO.on) return false;
  INTRO.on = false;
  controls.enabled = true;
  controls.minDistance = CAM_MIN_DIST;
  controls.update();
  return true;
}
export function updateIntro(dt){
  if (!INTRO.on) return;
  const a = INTRO_KF[INTRO.seg], b = INTRO_KF[INTRO.seg + 1];
  INTRO.t = Math.min(1, INTRO.t + dt / INTRO_DUR[INTRO.seg]);
  const e = INTRO.t < 0.5 ? 2 * INTRO.t * INTRO.t : 1 - Math.pow(-2 * INTRO.t + 2, 2) / 2;
  camera.position.lerpVectors(a.p, b.p, e);
  controls.target.lerpVectors(a.t, b.t, e);
  if (INTRO.t >= 1){
    INTRO.seg++; INTRO.t = 0;
    if (INTRO.seg >= INTRO_KF.length - 1){
      INTRO.on = false;
      controls.enabled = true;
      controls.minDistance = CAM_MIN_DIST;
    }
  }
}
const INTRO_FORCE = (()=>{ try { return /[?&]intro=1/.test(location.search); } catch { return false; } })();
const INTRO_OFF   = (()=>{ try { return /[?&]intro=0/.test(location.search); } catch { return false; } })();
export function introMaybeAuto(){
  if (INTRO_OFF) return false;
  if (PROBE_DRIVEN && !INTRO_FORCE) return false;
  /* 第 4 批：减弱动效统一读 MOTION（系统设置 + ?motion=0/1 覆盖），不再各自 matchMedia ——
     否则 ?motion=1 强开时只有这里还按系统设置跳过开场。 */
  if (MOTION.reduced && !INTRO_FORCE) return false;
  return introStart();
}
/* 任意交互即让位。pointerdown 用捕获阶段，保证与"点击水面涟漪"同时收到
   （涟漪的 pointerup 会读 introActive 决定要不要放弃这一击）。 */
renderer.domElement.addEventListener('pointerdown', introCancel, true);
renderer.domElement.addEventListener('wheel', introCancel, { passive:true, capture:true });
addEventListener('keydown', introCancel, true);
export let VIEWPOINTS = null;
/* buildViewpoints(heroPos) 由 08-assemble 在原 3561 行位置调用：
   HERO_POS 在 08 那边 3117 行同步算出，作为参数传进来（08d 不反向 import 08，避免成环）。
   此刻 world 里立峰尚未进场（延迟批）—— 与搬家前同一位置求值同理，hb 恒为 null，走 14m 兜底。 */
export function buildViewpoints(heroPos){
  const built = (()=>{
  const hp = heroPos || new THREE.Vector3(-4.7, 0, 8.0);
  const out = new THREE.Vector3(hp.x, 0, hp.z).normalize();
  const side = new THREE.Vector3(-out.z, 0, out.x);
  /* 机位距离**按包围盒与 FOV 反算**，不写死。手写距离的教训：6.4m 时立峰切顶、
     石刻小到读不出；11.5m 仍偏紧。构图要的是"石 + 座 + 碑 + 倒影"四样都在框里，
     那就用几何自己算：所需视高 /(2·tan(fov/2)) ×余量。 */
  let hb = null;
  world.traverse(o => { if (o.name === 'taihuHero') hb = o; });
  let dist = 14.0, camY = 1.45, aimY = 2.6;
  if (hb){
    const bb = new THREE.Box3().setFromObject(hb);
    const need = (bb.max.y - bb.min.y) * 0.72 + 2.6;                 // 石高（含水下）+ 底座与留白
    dist = (need / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))) * 1.5;
    camY = 1.35 + (dist - 12) * 0.10;                               // 越远越要抬一点，避免俯视水线
    aimY = bb.max.y * 0.46;
  }
  /* ⚠️⚠️ 2026-10-24 实测：机位必须抬到**荷花之上**。
     按上面公式算出的 camY=1.18m、dist=10.3m 时，相机是**站在池子里**的（x=−1.24, z=−1.95），
     正前方 1.8m 就是池心那丛荷花（`outputs/_diag/vp-visibility.mjs` 实测中心射线第一命中
     `LotusPlant@1.77m`，而石头在 10.5m 处）⇒ 整站看到的是一朵大荷花，立峰被挡掉一大半。
     抬高到 2.75m 后近处荷花落到画面下缘之外（E 试位出图确认），石头居中、莲花退成点缀。
     ⚠️ 别把这里退回"越低越自然"：机位在池中央，任何 1.2~1.9m 的高度都会被荷花挡住。 */
  camY = Math.max(camY, 2.75);
  aimY = Math.max(aimY, 1.70);
  return [
    { id:'hero', label:SITE_LABELS.heroVp,
      pos: new THREE.Vector3(hp.x - out.x * dist + side.x * dist * 0.20, camY,
                             hp.z - out.z * dist + side.z * dist * 0.20),
      target: new THREE.Vector3(hp.x, aimY, hp.z) },
    /* 「云根」近观：真正的位姿在**题名石装配的延迟批里**按实测几何回填
       （与立峰机位同源的"反算不写死"原则，见 heroStones 末尾那段）。
       这里先给一个同侧兜底值：机位从第一帧起就存在，选择器/巡游不会取到空。
       minDist 必须显式放开 —— 字心前 2.8m 远小于默认下限 9m，不放就会被弹回去。 */
    { id:'stele', label:SITE_LABELS.steleVp,
      pos: new THREE.Vector3(hp.x - out.x * 6, 1.6, hp.z - out.z * 6),
      target: new THREE.Vector3(hp.x, 1.0, hp.z),
      minDist: 2.2 },
    { id:'hall', label:SN.hall,
      pos: new THREE.Vector3(0.5, 4.6, 5.0), target: new THREE.Vector3(0, 3.6, -12.0) },
    { id:'pavilion', label:SN.pavilion,
      pos: new THREE.Vector3(5.6, 3.2, -1.2), target: new THREE.Vector3(14.0, 3.0, 6.4) },
    { id:'overview', label:'全园',
      pos: CAM_HOME.pos.clone(), target: CAM_HOME.target.clone() },
    /* ── 「看梅」两个机位（2026-10-08 · 老黄："我始终无法有效地观察到院子四个角落的细节，
          这两颗梅花树我就怎么都不能拉近镜头看到细节，你看这个问题怎么有效的解决一下"）──
       两株梅在**墙角**（红梅 NE (22.5,−16.5) / 腊梅 SW (−23.5,17)），而默认机位的注视点钉在园心
       且最近只能到 9m ⇒ 够不到角上。本机位站在**园内一侧**、离树 4.8m、平视花冠（y≈2.6），
       并自带 `minDist: 1.2` ⇒ 到了之后滚轮还能继续推到单朵花上。
       ⚠️ 坐标来自本文件自己的种植表（见上面 `[[22.5,-16.5,1.12,-0.717,'red'], …]`）——
          改种植点必须同步改这里，否则机位会对着一块空地。 */
    { id:'plumRed', label:'红梅',
      pos: new THREE.Vector3(18.63, 2.9, -13.66), target: new THREE.Vector3(22.5, 2.6, -16.5), minDist: 1.2 },
    { id:'plumYellow', label:'腊梅',
      pos: new THREE.Vector3(-19.61, 2.9, 14.19), target: new THREE.Vector3(-23.5, 2.6, 17.0), minDist: 1.2 },
    /* 「桂花」机位（2026-11-23 · 批次 #19；2026-11-24 机位挪 0.9m）：
       桂花在**东南墙角** (23.5, 17)，与腊梅 (-23.5,17) 南北镜像。站位在园内一侧、
       离树 4.0m、平视花冠（y≈2.8），minDist 1.2 ⇒ 到了还能推到单簇花上。
       ⚠️ 2026-11-24 挪位：原站位 (19.63,2.9,14.19) 落在东南垂柳 (19.4,12.0) 的
       冠幅里 —— 柳叶卡（PlaneGeometry 1×6=14 顶点，8602 实例）在镜头前 0.48m，
       5 线锥形 4 条被挡（viewpoint-visibility 红）。新站位 (20.04,2.9,15.0) 经
       outputs/_diag/osmanthus-reseat-20261124.mjs 实测：108 候选里 45 个干净，
       取离原机位最近的（0.91m，同侧构图基本不动，5 线首命中全 ≥3.1m）。
       ⚠️ 坐标必须与 08-assemble 的种植表 `[[23.5, 17, 1.10, -0.38]]` 同步 —— 改栽点要同步改这里，
          否则机位对着一块空地（梅那两条的同一教训）。 */
    { id:'osmanthus', label:'桂花',
      pos: new THREE.Vector3(20.04, 2.9, 15.0), target: new THREE.Vector3(23.5, 2.8, 17.0), minDist: 1.2 },
    /* 「马厩」机位（2026-10-09 建 · 2026-10-10 随马厩搬家与转向两次改）：马厩在**东墙外**
       (40, −2)，默认机位在园内朝北 ⇒ 完全看不到，所以必须给入口。
       ⚠️ 2026-10-10 转向后（yaw π ⇒ 院门朝南）改从**西南高处**看：pos(26, 9, 16) →
       target(40, 1.5, −1)。视线越过东墙的核算：与 x=30 的交点在 z≈11.1、高度
       9 + 0.586×(1.5−9) ≈ 6.85m > 墙顶 4.5m ⇒ 不贴墙拍砖，构图是"越墙看厩"。 */
    { id:'stable', label:'马厩',
      pos: new THREE.Vector3(26, 9, 16), target: new THREE.Vector3(40, 1.5, -1), minDist: 3.0 },
    /* 「厩内」近观机位（2026-10-10 老黄："马厩无法近距离观察，可以设置一个专门的观察机位吗？"）：
       站位在**院门外**，视线**正好从院门（栅栏正中 3.6m 的车门）穿进院场**——
       与门洞的交点在 x≈40.9（门洞 38.2~41.8 之内）⇒ 门框把院场框住，构图天然。
       minDist 1.2 ⇒ 进来之后还能一路推到马与马车跟前（默认下限是 1.6）。 */
    { id:'stableNear', label:'厩内',
      pos: new THREE.Vector3(38.5, 2.4, 8.0), target: new THREE.Vector3(42.5, 1.1, -1.0), minDist: 1.2 },
    /* 花圃机位（2026-12-14）：从马厩院南侧越过花墙入口看牡丹台与两侧花境。 */
    { id:'flowerGarden', label:'花圃',
      pos: new THREE.Vector3(44.0, 4.8, -6.0), target: new THREE.Vector3(40.0, 1.0, -13.0), minDist: 3.0 },
    /* 「流星雨」机位（2026-10-10）：这个机位是**必需品**，不是一个"更好看的角度"——
       本项目的相机**永远抬不起来**（OrbitControls 的 polar 夹在 9.9°~88.6°，相机只能在
       注视点之上或等高 ⇒ 不可能仰视），所以"天上的东西"只能靠**站位抬高 + 近乎水平**的
       视线才看得见：默认俯视机位（pitch −19.3°）画面里只有仰角 −42°~+4° 那条窄带。
       这里取 pos(0,14,24) → target(0,12.6,−18)：相机比注视点高 1.4m、相距 42m
       ⇒ polar ≈ 88.1°（在 88.56° 上限之内），视线只下俯 1.9° ⇒ 画面纵向覆盖约
       **仰角 −25°~+21°**；站得高（14m）则园墙（4.5m）与远山都压到地平线附近，
       于是这条带里**大部分是真的天空**，流星雨才有地方落（12b-sky 的出生点按 NDC
       反投影到这条带上、并要求落点是"真天空" y ≥ 26）。 */
    { id:'meteor', label:'流星雨',
      pos: new THREE.Vector3(0, 14, 24), target: new THREE.Vector3(0, 12.6, -18), minDist: 3.0 },
    /* 「看彩虹」机位（**2026-10-06 重挑**，取代 2026-10-01 的旧口径）：
       老黄要的是"雨后初晴 + 一道跨越全园的彩虹"，所以这是一个**一键情境机位**
       （面板「看彩虹」按钮，见 12-env 的 data-view 分支：先把场景设成 暮色·雨后初晴 再飞）。

       ⚠️⚠️ 旧机位 pos(2, 2.4, 12) 是**错的**（2026-10-06 实测定案，不再回退）：
         · 虹是 r=68m 的**世界空间大拱**（02-scene makeRainbowMesh，摆位常量 CAM_POS/
           CAM_AZ/DIST 按**默认机位**反解）。旧机位站的位置在拱的**圈内**
           （拱平面内半径 57m < 拱带内缘 65.4m）、离拱带只有 **42.9m** ⇒
           5.2m 宽的带子铺满画面上半（实测覆盖 15% 画面、峰值差 589/765、还贴边被切 3361px），
           亮度越过后处理 bloom 阈值 ⇒ **整幅糊成一片灰白**，谁都看不出那是彩虹
           （取证 outputs/_diag/rb-vp.mjs：出图判读"天空均匀灰白、没有彩虹"）。
         · 低机位**原理上**也看不到拱：拱顶只有 y=14m，而远山四层卡片是 renderOrder 0
           （虹 −1）⇒ **山后画、压住虹**；园内自身屋脊（远香堂 9.4m）再从下面挡一层。
           实测 y=7 的机位只剩一条贴山脊的细缝、y=12 更少 ⇒ 出图判读仍是"没有彩虹"。
         ⇒ **唯一能看到这条拱的高度是 ~17m（默认机位的高度）**：高于山脊线与屋脊线。

       ⇒ 本机位 = 沿用默认机位的取景规则、只把站位挪开一点（右 12m、靠前 5m），
          target 取"让拱顶落在画面 20% 处"的俯仰（与默认机位同一套反解）。
          实测（暮·雨后初晴·tier=high，口径同 afterrain-guard）：
            虹像素 3.44%（默认机位 2.76%）、峰值差 248/765（默认 248）、
            离拱带 65m（默认 70m）、**贴边 0px**（拱完整在画内）。
       ⚠️ 这个机位与 02-scene 拱的摆位常量**绑死**：动 CAM_POS/CAM_AZ/DIST/R/archTopY
          就要重挑（跑 outputs/_diag/rb-vp-sweep.mjs 扫候选位姿），
          afterrain-guard 的「看彩虹机位」两条判据会当场报红。 */
    { id:'rainbow', label:'看彩虹',
      /* ⚠️ 2026-10-11：拱整体抬高了 3m（02-scene 的 archTopY 14.0→17.0，老黄"位置再做的高一些"），
         这个机位**跟着抬同样 3m** —— "机位相对拱的位姿"逐字不变，取景与覆盖率就回到原值
         （不跟的话拱在画里变大，afterrain-guard 的覆盖判据 1~8% 当场报红：实测 11.99%）。
         机位是给那道拱配的，拱动了它就跟着动 —— 别改判据窗口。 */
      pos: new THREE.Vector3(-7.14, 20, 33.89),
      target: new THREE.Vector3(6.46, 10.22, -2.43),
      minDist: 2.0 },
    /* 春节烟花（2026-10-05 · 老黄要的"盛大场景"）：
       ⚠️ **这个机位是必需品，不是锦上添花** —— `OrbitControls.maxPolarAngle = 88.6°`
       （"限制俯仰，避免钻入地面"）⇒ **镜头永远抬不起来**（实测：我设的抬头机位被静默钳回
       (0,31.3,31.5)、爆点全落在 NDC.y 1.8~2.5 出框）。所以默认俯视机位**物理上**看不到
       天上的花，只能看到"庭院被染亮"那一半。
       这里给的是**合法位姿**（相机略高于注视点、polar 87.8° < 88.6°，不会被钳）：
       接近平视 ⇒ 画面仰角 −25°~+21°，而爆点空域（12-env FW_VOL：距离 90~150m、高 26~52m）
       正好落在仰角 15~21°。
       ⚠️ 2026-10-05 二改：机位要**同时框住三样** —— 天上的花、被彩光染亮的庭院、
       池南看烟花的一家人（西草坪 x≈−20.4 / z≈−11）。第一版正对北 (0,14,34)→(0,13,−18)：
       花在框里，但**一家人落在画面之外**（他们在 x=−20 那侧）⇒ 出图判读"基本看不到人物"。
       现在东移+南退、往西偏一点：从 (−13,12,26) 看 (−6,10.5,−18)
         · 一家人：约 38m、仰角 −18° ⇒ 画面**左下**（1.6m 的人 ≈ 24px）
         · 绽放空域（26~52m 高、z −72~−26）：仰角 ~20° ⇒ 画面**中上部**
       ⚠️ 为什么必须在 12m 高：maxPolarAngle=88.6° ⇒ 镜头**不能低于注视点去仰望**
       （本文件人物注释与 12-env 烟花注释都记了这条），所以"低机位抬头同时看人和花"物理上
       做不到，只能抬到 12m、用接近平视略俯的合法位姿把两者一起收进画面。 */
    { id:'fireworks', label:'看烟花',
      pos: new THREE.Vector3(-13, 12, 26),
      target: new THREE.Vector3(-6, 10.5, -18),
      minDist: 2.0 },
    /* ── 导览增补三站（2026-10-13 · P0-4③）──
       与 hero/stele 同一条路：锚点取项目里已存在的实体或轨道的实际落点，反算不写死；
       机位键走面板 data-view + 巡游 TOUR_ORDER + 字幕 TOUR_CAPTIONS。
       minDist 全部显式写齐（否则 OrbitControls.update() 会按 CAM_MIN_DIST 钳半径，
       README P2-1 已记过这一坑）；落位实测见 probe/_tmp-tour-visual.mjs 的落位表。 */
    /* 「观鱼」：锦鲤轨道（06g-koi.js:28-36）左瓣 cx=-7.5、右瓣 cx=+7.5，中点 (0,3)
       是三条贯穿轨道共用的一片水面。机位贴水 y=1.55、从南岸往北看，minDist 2.0。 */
    { id:'koi', label:'观鱼',
      pos: new THREE.Vector3(0.0, 1.55, 11.4),
      target: new THREE.Vector3(0.0, 0.15, 3.0),
      minDist: 2.0 },
    /* 「匾联」：远香堂匾额 04-buildings.js:374-378（plaque 4.6x1.35，落在堂前檐梁上）、
       前檐金柱对联同文件 :381-384。堂位 (0,0,-12.8)（本文件 :153）。

       ⚠️ 2026-10-18 改站（tour-guard 抓到）：旧站位 (0,2.2,-5.7) → (0,3.9,-7.5)
       是**仰视**，而本项目的 OrbitControls 夹住 polar ≤ 88.6° ⇒ 相机只能在注视点之上或等高，
       根本抬不起头。旧位姿飞行"落定"后会被 controls.update() 沿视线抬到 y≈3.83，
       匾额上沿（y=6.52）落到 31°，超出 23° 的半视角 ⇒ **匾被切掉上半截**（实测出图）。
       新站位把相机抬到匾下、注视点放在匾心略低处：相机在注视点之上 0.4m（polar≈86°，
       不再触发钳制），匾与两侧对联、堂内陈设同框；实测匾额完整、字口清楚。
       minDist 3.0 保持不变。 */
    { id:'plaque', label:'匾联',
      pos: new THREE.Vector3(0.0, 5.4, -3.0),
      target: new THREE.Vector3(0.0, 5.0, -8.9),
      minDist: 3.0 },
    /* 「石拱桥」（2026-11-26 前叫「曲桥」，名不副实，统一取 SITE_NAMES.bridge）：石拱桥本文件 :183-187（04-buildings makeArchBridge）落位 (8.4,0,4.6)、
       rotation.y=pi/2。机位在东北下游侧、不上桥（与 :267-272 的步行约定一致），
       连汀步入画；桥面倾角经 controls.minPolarAngle=0.055rad 折算后取 (1.8, 1.35, 12.6)。
       minDist 2.0。 */
    { id:'bridge', label:SN.bridge,
      pos: new THREE.Vector3(1.8, 1.35, 12.6),
      target: new THREE.Vector3(8.4, 0.65, 4.6),
      minDist: 2.0 },
    /* ── 导览再补两站（2026-10-17 · 方案见 research/tour-lantern-hero-plan.md）──
       石灯笼是新落地的实体、主峰换了 GLB（3639b6f），巡游里都还没有入口。
       两站同样走"锚点反算不写死"，站位与距离均在当前树上**实测**过（见各自注释）。 */
    /* 「石灯笼」：**2026-10-17 改站** —— 灯笼已由池北岸（原 (4.0,−3.8) 单盏）搬去院外
       石板路两侧成对摆（老黄："可以放在马厩到院子的这条石板路两侧，每一段距离放一对，
       毕竟还有晚上进出的需求"，见 15-stable 的 makeStableRoad ④）。
       站位取第 2 对与第 3 对之间、朝北看：近处两对石灯夹道、尽头是院门与补铺好的喇叭口
       （实测桩位：第 1 对 (37.7,9.9)/(40.8,10.4)、第 2 对 (33.8,20.0)/(36.4,21.7)）。
       minDist 1.6：与院门口那对石狮留出距离，别让人以为可以直接怼到灯上。 */
    { id:'lantern', label:'石灯笼',
      pos: new THREE.Vector3(35.6, 1.95, 18.6),
      target: new THREE.Vector3(40.0, 0.85, 6.0),
      minDist: 1.6 },
    /* 「主峰近观」：与 hero 互为远近两档 —— hero 是"石 + 座 + 碑 + 倒影"的构图中景
       （hb 在建模期恒为 null ⇒ 走 14m 兜底），这站推到 6.5m 读石皮。
       坐标与 hero/stele 同一条路：锚点复用本闭包内的 hp/out/side，不写死世界坐标。
       实测（2026-10-17·当前树）：taihuHero 包围盒 3.97 × 4.49 × 3.82、水上顶高 3.31m
       ⇒ 6.5m + fov 46° 的纵向视高 5.5m，峰体（含基座）在框内且留白 ≥1.1m，不切顶；
       侧偏 0.45 ⇒ 与 stele（正径向 −6m）方位错开，两站不同框。
       target y=1.9 取峰体中上段；minDist 1.6 显式写齐（不依赖 CAM_MIN_DIST 兜底）。 */
    { id:'heroPeak', label:'主峰近观',
      pos: new THREE.Vector3(hp.x - out.x * 6.5 + side.x * 6.5 * 0.45, 1.45,
                             hp.z - out.z * 6.5 + side.z * 6.5 * 0.45),
      target: new THREE.Vector3(hp.x, 1.9, hp.z),
      minDist: 1.6 },
  ];
  })();
  VIEWPOINTS = built;
  return VIEWPOINTS;
}
export function gotoViewpoint(id, dur = 1.4, owner = 'manual'){
  const v = VIEWPOINTS.find(x => x.id === id);
  /* ⚠️ 必须把机位自带的 minDist 交给 flyTo：近观机位离目标 2.86m，远小于默认下限 9m，
     不放开的话相机落位瞬间就被 controls.update() 沿**视线方向**推到 9m ——
     方位完全正确、行程走完、也不报错，只有量落位后的真实距离才看得出来（probe/stele-station）。 */
  if (v) flyTo(v.pos, v.target, dur, v.minDist || CAM_MIN_DIST, owner);
  return !!v;
}

/* ── P2-2 带字幕巡游 ──
   在既有 gotoViewpoint/flyTo 之上加一层"按序自动走 + 每站出字幕"：
   · 顺序见下方 TOUR_ORDER（2026-10-17 起 10 站），首站从当前画面飞过去（flyTo 语义不变）；
   · 每站停留 dwell（默认 6s，含 1.4s 飞行），字幕在飞行开始即出（边飞边读）；
   · 用户一接管（pointerdown/wheel/任意导览键/时辰滑杆）即停巡游并收字幕 —
     巡游是"带看"，不是"锁死"，接管权永远在用户手里；
   · __garden 暴露 tourStart/tourStop/tourState 供探针驱动与断言。 */
/* ── 演示动线（2026-12-10 · 为 12-24 分享做的 `?demo=1`）───────────────────────────
   为什么不是"再写一个巡游"：巡游（TOUR）的定位是"带看"，用户一碰就停（tourUserTakeover）。
   演示要的恰恰相反 —— **给讲的人一条不用动脑子的线**，所以它是独立的一套状态机，
   不碰 TOUR.on，也不会被 pointerdown 打断（讲的人可能要指着屏幕讲）。
   为什么不新建场景：项目已有 12 个机位 / 4 季 × 4 时 / 灯会 / 烟花 / 明信片。
   缺的从来不是素材，是**顺序**和**说什么**。所以这里只做一件事：
   把"哪一站、什么季节、什么时辰、什么天气、字幕写什么"排成表，然后照着走。

   ⚠️ 与巡游的两处刻意差异：
     ① **允许改环境**：每一站带 season/time/weather（巡游全部锁在同一个时刻里，因为它是"看景"）；
     ② **不会被用户操作打断**：讲的人随时可能腾出手点屏幕。要停只有两个办法 ——
        再按一次按钮 / 按 Esc（`?demo=1` 页面上给了提示）。
   ⚠️ 每站的 dwell 是"停稳之后停多久"，飞行时间另计（不占 dwell）—— 低帧机器上不会"还没飞到就切"。

   ⚠️ 为什么这些站这么排：开场先给"这是个完整的园子"的全景（第一印象），
     然后从池南的立峰起手（最出片的一件），一路顺水不跳池，
     中段进堂看人（主客喝茶是"活的"证据），然后**用四季/昼夜把它变成一个会变的园子**，
     最后落在"可以带走"的明信片上（给听众一个能动手的落点）。 */
export const DEMO = { on: false, idx: 0, wait: 0, pending: null };
const DEMO_RAIN_CHAIN = (() => { try { return !/[?&]demorain=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
/* polish22 · WOW①「今日」：开场字幕前缀按**观看当天**（北京日期）的节气与候 —— 分享那天打开，就说那天。
   只改字幕，不改场景日子（开场仍是夏日正午的全园）。?demotoday=0 关。 */
const DEMO_TODAY = (() => { try { return !/[?&]demotoday=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
export function demoTodayLine(now = Date.now()){
  try {
    const st = solarTermOf(now);
    return `今天 ${st.today.month}月${st.today.day}日，${st.name} · ${st.houLabel} ${st.houText}。`;
  } catch { return ''; }
}
const _CN_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];
function _cnIdx(n){ return _CN_NUM[n] || String(n); }
const REVEAL_CAPTIONS = [
  ['一 · 几何骨架', '无现成场景贴图，建筑屋脊、斗拱、曲桥与太湖石全由代码算出的三维网格构成。'],
  ['二 · 素模白坯', '注入空间体块、日光阴影与环境光遮蔽，呈现建筑沙盘级比例与层次。'],
  ['三 · 赋彩生植', '粉墙黛瓦、书法匾联与竹柳荷花按程序化材质逐层着色铺开。'],
  ['四 · 活水生风', '实时池水倒影、顶点风场与游鱼飞鸟同时苏醒，静画化作活园。'],
];
const _SHICHEN = [
  [23, '子时', '星河入夜'], [1, '丑时', '夜阑人静'], [3, '寅时', '晓色熹微'],
  [5, '卯时', '晨光初照'], [7, '辰时', '晓雾渐散'], [9, '巳时', '日影斜映粉墙'],
  [11, '午时', '日中影正'], [13, '未时', '树影移砖'], [15, '申时', '斜阳映水'],
  [17, '酉时', '夕照满池'], [19, '戌时', '满园初灯'], [21, '亥时', '灯火映波'],
];
export function dayLapseLabel(hour){
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  let branch = '子时', mood = '星河入夜';
  for (const [start, b, m] of _SHICHEN){
    if (start === 23 ? (h >= 23 || h < 1) : (h >= start && h < start + 2)){ branch = b; mood = m; break; }
  }
  return `${clock} · ${branch} · ${mood}`;
}
const _DEMO_RAW_STEPS = [
  { view: 'overview', season: 'summer', time: 'noon', weather: 'clear', dwell: 7.0, today: true,
    drift: { yaw: 0.018 },
    title: '开场 · 一池水院',
    text: '这是一座取意于拙政园的小园：一池水、一圈廊、堂在水北、峰在池南。' },
  { cam: { pos: [17, 11.5, 21], target: [0, 3.2, -3], minDist: 2.0 },
    season: 'summer', time: 'morning', weather: 'clear', reveal: { secs: 12 }, dwell: 2.5,
    drift: { yaw: 0.022 },
    title: '造园推演 · 从代码到人间',
    text: '从纯几何线框、宣纸素模到赋彩生植与活水生风 —— 整座园子皆由代码即时演算。' },
  { view: 'hero', season: 'summer', time: 'morning', weather: 'clear', dwell: 6.0,
    drift: { yaw: -0.016 },
    title: '立峰 · 云根',
    text: '古人不叠石，是"置"石 —— 一峰特立，配石矶底座，岸上题名"云根"。' },
  { view: 'koi', season: 'summer', time: 'noon', weather: 'clear', autoBait: true, dwell: 7.0,
    drift: { yaw: 0.012 },
    title: '观鱼 · 活水有灵',
    text: '自动撒下一捧鱼食 —— 锦鲤与泳龟并非循环动画，它们会立刻放弃原轨聚拢抢食。' },
  { view: 'hall', season: 'summer', time: 'noon', weather: 'clear', dwell: 9.0,
    drift: { yaw: 0.008 },
    title: '远香堂 · 主客奉茶',
    text: '主人在堂上待客：举盏、叙话、起身、同游。这一整段是自动演出的。',
    awaitVisit: ['tea', 'sit'] },
  { cam: { pos: [8, 13.5, 6], target: [24, 8.8, -28], minDist: 3.0 },
    season: 'summer', hour: 15.8, weather: 'clear', dwell: 7.5, vista: true,
    drift: { yaw: 0.010 },
    title: '远山飞瀑 · 扁舟烟波',
    text: '越过粉墙望去，双峰飞瀑汇入大河；福船鼓帆顺流，扁舟艄公随波撑篙。' },
  { view: 'overview', season: 'autumn', hour: 5.6, weather: 'clear',
    day: { from: 5.6, to: 22.8, secs: 12 }, dwell: 2.5,
    drift: { yaw: 0.012 },
    title: '一日光阴 · 朝暮轮转',
    text: '从拂晓到入夜浓缩成十二秒：日影扫过粉墙砖地，暮色四合时全园灯火与渔火齐亮。' },
  ...(DEMO_RAIN_CHAIN ? [
    { view: 'bridge', season: 'spring', time: 'dusk', weather: 'storm', dwell: 6.5,
      drift: { yaw: 0.010 },
      title: '春 · 一场雨',
      text: '先起风，再压暗，再落雨 —— 雨打荷叶，水面起涟漪，露天的人会自己回屋。天气是有因果的。' },
    { view: 'rainbow', season: 'spring', time: 'dusk', weather: 'afterrain', dwell: 7.0,
      drift: null,
      title: '雨过 · 天青',
      text: '雨停了，地面还湿、空气里还带着水；太阳在身后时，天边挂起一道虹。' },
  ] : [
    { view: 'bridge', season: 'spring', time: 'dusk', weather: 'drizzle', dwell: 6.0,
      drift: { yaw: 0.010 },
      title: '春 · 雨 · 石拱桥',
      text: '细雨时天光会变，水面起涟漪，露天的人会自己回屋。' },
  ]),
  { cam: { pos: [-14.5, 2.6, 6.5], target: [-19.8, 2.4, 4.2], minDist: 1.2 },
    doy: doyOf(2, 10), time: 'morning', weather: 'clear', dwell: 2.5,
    year: { from: doyOf(2, 10), days: 180, secs: 18, kind: 'peach' }, drift: null,
    title: '光阴 · 一树桃',
    text: '花苞、盛开、落英、新叶、青果、熟桃 —— 日子是按真实节气一天天走的。' },
  { cam: { pos: [39.5, 2.8, -6.8], target: [37.4, 1.45, -12.9], minDist: 2.0 },
    doy: doyOf(4, 20), hour: 15.0, weather: 'clear', swingKick: true, dwell: 6.5,
    drift: { yaw: 0.012 },
    title: '墙里秋千 · 花圃雅韵',
    text: '花圃深处，夫人与丫鬟并坐秋千架；粉墙漏窗作底，牡丹花境环绕左右。' },
  { cam: { pos: [40.0, 5.6, -7.5], target: [40.0, 0.3, -12.6], minDist: 1.2 },
    doy: doyOf(1, 25), time: 'noon', weather: 'clear', dwell: 2.5,
    year: { from: doyOf(1, 25), days: 360, secs: 24, kind: 'garden' }, drift: null,
    title: '光阴 · 花圃一年',
    text: '一畦一季：蜡梅、迎春、二月兰、牡丹、芍药、萱草、绣球、玉簪、秋海棠、菊、山茶……四季不空。' },
  { view: 'hero', season: 'summer', time: 'noon', weather: 'clear',
    seasonsPreview: true, dwell: 7.5, drift: null,
    title: '一纸四季 · 宣纸留影',
    text: '同一机位瞬间连拍春夏秋冬并置一纸 —— 随时可带走的数字园林文创。' },
  { view: 'meteor', season: 'autumn', time: 'night', weather: 'clear',
    meteor: true, dwell: 7.5, drift: null,
    title: '晴夜 · 流星雨',
    text: '秋夜天清，数道流星划破夜空 —— 四季晴夜各有不同的辐射点与天象。' },
  { view: 'fireworks', season: 'winter', time: 'night', weather: 'clear', festival: true, fireworks: true, dwell: 13.0,
    drift: null,
    title: '终章 · 上元灯火',
    text: '正月十五，满园灯火；第一发烟花会在夜空写出定制寄语。' },
  { view: 'fireworks', festival: true, fireworks: true, dwell: 10.0, credits: true, drift: null,
    title: '这座园子是怎么来的',
    text: '人定方向与审美，AI 写代码、建模、调光、写测试。程序化生成，无一张现成场景图；四季、昼夜、天气、节令都是算出来的。' },
];
export const DEMO_STEPS = demoStepFilter(_DEMO_RAW_STEPS).map((s, i) => s.credits ? s : { ...s, title: `${_cnIdx(i + 1)}、${s.title}` });
/* ── 光阴流转的字幕：日子 → 「3月5日 · 惊蛰 · 桃始华 · 桃花初绽」──
   节气按 SITE.year（2027）的北京日期算；花事从 12g 的花历通道里读（与画面上真正长出来的是同一组数）。 */
const PEACH_STAGE = (c) =>
  c.peachFruitShow > 0.05 ? (c.peachFruitRipe > 0.75 ? '水蜜桃熟' : c.peachFruitRipe > 0.2 ? '青桃泛红' : '青果渐大')
  : c.peachBlossomShow > 0.05 ? (c.peachBloomOpen < 0.6 && c.peachShow < 0.1 ? '花苞初绽' : c.peachBloomOpen >= 0.95 ? '桃花满枝' : '落英缤纷')
  : c.peachShow > 0.05 ? '新叶初展' : '枝上芽苞';
const GARDEN_NAMES = [['gardenWintersweet', '蜡梅'], ['gardenCamellia', '山茶'], ['gardenNarcissus', '水仙'], ['gardenJasmine', '迎春'],
  ['gardenOrycho', '二月兰'], ['gardenPeony', '牡丹'], ['gardenPaeonia', '芍药'], ['gardenHollyhock', '蜀葵'], ['gardenHydrangea', '绣球'],
  ['gardenDaylily', '萱草'], ['gardenHosta', '玉簪'], ['gardenBegonia', '秋海棠'], ['gardenMum', '菊'], ['gardenNandinaBerry', '南天竹果']];
export function yearLapseLabel(doy, kind = 'peach'){
  const { month, day } = dateOfDoy(doy);
  let term = '';
  try { const st = solarTermOf(bjMidnightMs(SITE.year, month, day) + 12 * 3600000); term = ` · ${st.name} · ${st.houText}`; } catch { /* 节气算不出就只写日子 */ }
  const c = phenoChannels(doy);
  let what;
  if (kind === 'garden'){
    const on = GARDEN_NAMES.filter(([k]) => (c[k] || 0) > 0.5).map(([, n]) => n);
    what = on.length ? on.slice(0, 4).join('、') : '书带草常绿';
  } else what = PEACH_STAGE(c);
  return `${month}月${day}日${term} · ${what}`;
}

const TOUR_CAPTIONS = {
  hero:     { title: '立峰 · 云根', text: '古人谓石为云之根 —— 池南水际一峰特置，配石矶底座与岸上题名「云根」。石上金刚鹦鹉是写意点景，并非江南本土鸟类。' },
  stele:    { title: '题名石 · 云根', text: '峰侧一块卧石半埋岸土，石面刻「云根」二字。云出石中，石即是根 —— 名字就写在石头上。' },
  /* 「观鱼」站（2026-10-13 · P0-4③ 增补）：锦鲤轨道中心的锚点取 06g-koi.js:29 左瓣 cx=-7.5/cz=0
     与右瓣 cx=7.5/cz=0 的中点 (0,3) —— 那是 11 条鱼 + 2 泳龟的 passages 一起经过的腰心。
     机位贴水（y=1.55，栏杆上沿视线），离注视点 8.4m；minDist 放开到 2.0（该处池宽裁得紧）。
     文案贴 06g 投喂的既有设定（点水面撒饵→鱼放弃轨道游来抢食）。 */
  koi:      { title: '观鱼', text: '池中锦鲤沿路线巡游，暖季还可见泳龟。按「鱼趣」向池中撒食，邻近的鱼会游来。' },
  /* 「匾联」站：前檐金柱的自拟题联与建模共用 HALL_COUPLET。 */
  plaque:   { title: '匾联', text: '檐下「' + SN.hall + '」匾额，前檐自拟题联：' + HALL_COUPLET.upper + '，' + HALL_COUPLET.lower + '。' },
  /* 「石拱桥」站：石拱桥在池东南跨水（04-buildings makeArchBridge，08-assemble 落位 (8.4,·,4.6)、
     rotation.y=π/2），桥心即拱顶。机位从**桥的东北上下游侧**取景，连同汀步（z≈5.6 线）一起入画。
     ⚠️ 这个站位刻意**不上桥**：巡游观鱼者的步行路径（实走到 z≥9.7 的南端引桥，见 :267-272 注释）
     用的就是"不上桥"这条约定，机位口径一致。minDist 2.0（桥心近水）。 */
  bridge:   { title: SN.bridge, text: '池东南石拱桥跨水，桥南接着一排汀步。拱顶起在水线上，绕桥走一圈，两侧水面各有一番景。' },
  /* 「石灯笼」站（2026-10-17 建、2026-10-18 改锚点）：anchor = 院外石板路第 2/3 对之间
     (35.6,·,18.6)（15-stable makeStableRoad ④ 的 10 盏布点）。旧文案里的池北岸
     (4.0,·,−3.8) 是搬迁前的锚点，已作废。
     文案贴既有设定：火袋四面开窗、火袋材质 lantern_glow 的 emissive 由模型自带
     （12d 灯火体系之外第一件自带发光的实体）⇒「入夜不必点烛」是事实，不是修辞。 */
  lantern:  { title: '石灯笼', text: '院外石板路旁的石灯笼是写意点景，形制不指认某个时代；入夜时火袋里的暖光由程序模拟。', note: '石灯笼在日本庭园里更常见；此处按江南园林的石灯意象放置，形制是写意的。' },
  /* 「主峰近观」站：与 hero 站互为远近两档。文案里的"水线与苔痕的层理"指 GLB 浅灰重导
     （3639b6f）后的石皮；"孔洞里存着雨"接 P0-4 的漏透率口径（±z 17.4% / +x 21.5%）。 */
  heroPeak: { title: '主峰近观', text: '贴近了看 —— 灰白的石皮上有水线与苔痕的层理，孔洞里存着雨。池南这一峰，越近越见骨。' },
  hall:     { title: SN.hall, text: '取意于拙政园远香堂的写意主厅，形制并非实景测绘复原；夏季可欣赏荷池对景。' },
  pavilion: { title: SN.pavilion, text: '借用荷风四面之名的写意水榭，位于池边；它不是实景中的湖心六角亭。' },
  overview: { title: '全园', text: '一池水院，建筑临水，假山作屏。园景取意于拙政园，并非对实景的逐处复原。' },
  stable:   { title: '马厩', text: '园墙外的马厩、马车和到访故事是写意叙事，不是拙政园实景；马的品种名来自资产标签。' },
  stableNear: { title: '厩内', text: '从院门近看写意马厩、马和马车；这些造型用于演绎到访故事，并非实景复原。' },
  flowerGarden: { title: '花圃', text: '马厩北侧的写意花圃：牡丹台居中、两侧花境随季节换色；花架秋千是叙事点景，并非拙政园实景。' },
  plumRed:  { title: '红梅', text: '切到约二月下旬的代表日，近看红梅；时段与允许的天气仍由你选择。' },
  plumYellow: { title: '腊梅', text: '切到约一月下旬的代表日，近看腊梅；时段与允许的天气仍由你选择。' },
  rainbow:  { title: '彩虹', text: '切到暮色与雨后初晴，观赏写意彩虹；彩虹位置为构图设计，不是实时天象计算。' },
  fireworks: { title: '烟花', text: '切至夜景欣赏烟花；节庆是可手动开启的演出，并非现场实况。' },
  meteor:   { title: '流星雨', text: '切至晴夜欣赏流星雨；方向借鉴四季流星雨，画面是演绎，并非当天的天象预报。' },
};
const SEASON_CAPTIONS = {
  spring: { title: '春 · 花信', text: '池边新芽渐长，桃花与紫藤相继点亮春景。' },
  summer: { title: '夏 · 荷风', text: '荷花渐盛，水榭临风，正是荷风四面时。' },
  autumn: { title: '秋 · 静水', text: '池岸渐有秋色，残荷与石峰映着一池静水。' },
  winter: { title: '冬 · 清景', text: '竹影与亭台收敛颜色，冬日园景更显清静。' },
};
/* 巡游清单（2026-10-13 · P0-4③ 增补）：
   原五站的顺序、机位、停留时长与字幕语义**一字不动**；新三站插在「题名石近观」与「远香堂」之间，
   让巡游从「题名石」接「观鱼 → 匾联 → 石拱桥」再收「远香堂 → 荷风四面 → 全园」，是一条顺水的带看线。
   不把梅 / 马厩 / 彩虹 / 流星雨 / 烟花这几个**情境机位**加进来：
     梅/马厩是**位置**机位（在园内的隐角，巡查幕上能看懂），但彩虹/流星雨/烟花是**场景**机位
     （要 雨后初晴 / 夜 / 夜 才有东西看）—— noon/summer/clear 的巡游里它们就是空景。 */
/* 2026-10-17 再补两站 ⇒ 10 站。顺序依据（地理顺水，不跳池）：
   hero(池南立峰) → stele(峰侧卧石) → koi(池腰 0,3) → lantern(院外石板路 35.6,18.6)
   → plaque(堂前 0,−5.7) → bridge(东南 8.4,4.6) → heroPeak(从桥上回望立峰近景)
   → hall → pavilion → overview。
   lantern 卡在 koi 与 plaque 之间：先出院门看一眼石灯，再折回堂前；
   ⚠️ 这两段飞行会**跨园墙**（墙高 4.5m），flyTo 的 wallArcPoint 会抬到墙顶 +1.6m，
      tour-guard 逐帧采样守"不穿墙"（2026-10-18 P1）。
   heroPeak 放在 bridge 之后、hall 之前：把"池南一峰"作为压轴大件收近景，再进远香堂。
   既有八站的相对顺序**一字未动**。 */
const TOUR_ORDER = ['hero', 'stele', 'koi', 'lantern', 'plaque', 'bridge', 'heroPeak', 'hall', 'pavilion', 'overview'];
/* 门禁用：把"巡游顺序 + 每站的字幕 + 对应机位"一次性交出去。
   tour-guard 需要逐站核对落位与字幕，而字幕标题与机位 label 并不总是同名
   （如 stele 的字幕叫「题名石 · 云根」、机位叫「云根近观」），所以由本模块给出映射，
   不让探针猜。 */
export function tourPlan(){
  return TOUR_ORDER.map(id => {
    const v = (VIEWPOINTS || []).find(x => x.id === id) || {};
    const c = TOUR_CAPTIONS[id] || {};
    return { id, label: v.label || '', title: c.title || '',
             pos: v.pos ? [v.pos.x, v.pos.y, v.pos.z] : null,
             target: v.target ? [v.target.x, v.target.y, v.target.z] : null };
  });
}
export const TOUR = { on: false, idx: 0, dwell: 6.0, wait: 0 };
let captionOwner = '';
export const captionEl = () => document.getElementById('caption');
/* ── 写意标注（2026-10-30 · 内容批次）────────────────────────────────────────
   有些件是**凭想象补的**（金刚鹦鹉产自中南美、三匹外国马种、石灯笼更近日本庭园），
   留着是对的（场景要生气），但没人回答过"它哪来的"。
   这里在字幕末尾补一行「写意处理：……」，**只在 `?notes=1` 时加** ——
   首次访问不该被考据说明打扰，懂行的人想看得自己开口要。
   文案的真值在 src/16b-artistic-note.js（那张表同时是可读的出处文档）。 */
let artisticNotesOn = null;
function showArtisticNotes(){
  if (artisticNotesOn === null){
    try { artisticNotesOn = /[?&]notes=1/.test(location.search); } catch { artisticNotesOn = false; }
  }
  return artisticNotesOn;
}
function setCaption(c, owner){
  const el = captionEl();
  if (!el || !c) return false;
  el.querySelector('b').textContent = c.title;
  let text = c.text;
  if (showArtisticNotes() && c.note) text += '\n写意处理：' + c.note;
  el.querySelector('span').textContent = text;
  captionOwner = owner;
  el.classList.add('show');
  return true;
}
export function showCaption(id, owner = 'manual'){
  /* 写意标注只在 `?notes=1` 时附在字幕末尾（见 setCaption 上方的说明）。
     注文案按机位 id 从 16b 那张表取；没登记就返回 null，不加也不兜底。 */
  const base = TOUR_CAPTIONS[id];
  if (!base) return setCaption(base, owner);
  const n = artisticNoteFor(id);
  return setCaption(n ? { ...base, note: n.text } : base, owner);
}
export function showSeasonCaption(season){
  return setCaption(SEASON_CAPTIONS[season], 'season-demo');
}
export function hideCaption(owner = null){
  if (owner && captionOwner && owner !== captionOwner) return false;
  const el = captionEl();
  captionOwner = '';
  if (el) el.classList.remove('show');
  return true;
}
export function tourStop(){
  TOUR.on = false; TOUR.wait = 0;
  cancelCamFly('tour');
  hideCaption('tour');
  syncTourBtn();
}
export function tourStart(){
  TOUR.on = true; TOUR.idx = 0; TOUR.wait = 0;
  stepTour();
}
function stepTour(){
  if (!TOUR.on) return;
  const id = TOUR_ORDER[TOUR.idx % TOUR_ORDER.length];
  showCaption(id, 'tour');
  gotoViewpoint(id, 1.4, 'tour');
  TOUR.wait = TOUR.dwell;      // 含飞行 1.4s：字幕边飞边读，站后纯停 ≈ dwell-1.4
  syncTourBtn();
}
function syncTourBtn(){
  const b = envEl && envEl.querySelector('button[data-act="tour"]');
  if (!b) return;
  b.classList.toggle('on', TOUR.on);
  b.setAttribute('aria-pressed', TOUR.on ? 'true' : 'false');
  b.textContent = TOUR.on ? '停■' : '巡游▸';
}
export function updateTour(dt){
  if (!TOUR.on) return;
  /* 飞行中不计时：等 CAM_FLY 落定再数停留，避免低帧机器上"还没飞到就切下一站" */
  if (CAM_FLY.on) return;
  TOUR.wait -= dt;
  if (TOUR.wait <= 0){ TOUR.idx++; stepTour(); }
}
/* 用户接管即停：拖拽/滚轮/触屏/导览按钮/键盘导览键 —— 但不明信片/音景按钮不截停。 */
export function tourUserTakeover(){
  if (TOUR.on) tourStop();
}

/* ── 演示动线的驱动（见 DEMO_STEPS 上方的长注释）──────────────────────────────
   `?demo=1` 才启动；启动时机由 11-loop 在收层之后调 demoMaybeAuto()。
   环境切换走 HOOKS.demoSetEnv（11-loop 注入 setEnv+settleEnv），本模块不静态 import 12-env
   —— 与 tourPlan / showCaption 同一条"08d 不反 import 12-env"的纪律，避免成环。 */
export function demoEnabled(){
  try { return /[?&]demo=1(?:&|#|$)/.test(location.search); } catch { return false; }
}
let _demoUserDrag = false;
const DEMO_DRIFT = demoDriftOn();
try {
  controls?.addEventListener?.('start', () => { _demoUserDrag = true; });
  controls?.addEventListener?.('end', () => { _demoUserDrag = false; });
} catch { /* node 单测无完整 controls */ }
const _Y_AXIS = new THREE.Vector3(0, 1, 0);
const _driftVec = new THREE.Vector3();

function demoBadge(on, text = ''){
  try {
    let el = document.getElementById('demoBadge');
    if (!on){ if (el) el.classList.remove('show'); return; }
    if (!el){
      el = document.createElement('div');
      el.id = 'demoBadge';
      document.body.appendChild(el);
    }
    el.innerHTML = text + '<i>←/→ 翻幕 · F 观众出字 · M 音景 · I 推演 · O 四联 · [ 长曝 · ] 步游</i>';
    el.classList.add('show');
  } catch { /* 无 DOM（node 单测） */ }
}

function demoApplyEnv(s){
  const fn = HOOKS.demoSetEnv;
  if (typeof fn === 'function') { try { fn(s); } catch { /* 环境切不动不拦演示 */ } }
}
/* 「观众出字」（F 键）：写完立刻跳到终章（若不在烟花站），下一发就是这几个字。 */
HOOKS.demoJumpFinale = () => {
  if (!DEMO.on) return;
  const cur = DEMO_STEPS[DEMO.idx];
  if (cur && cur.fireworks) return;
  const fi = DEMO_STEPS.findIndex(s => s.fireworks && !s.credits);
  if (fi >= 0){ DEMO.idx = fi; DEMO.pending = null; DEMO.awaitT = 0; demoStep(); }
};
HOOKS.demoJumpReveal = () => {
  if (!DEMO.on) return;
  const ri = DEMO_STEPS.findIndex(s => s.reveal);
  if (ri >= 0){ DEMO.idx = ri; DEMO.pending = null; DEMO.awaitT = 0; demoStep(); }
};
function demoStep(){
  if (!DEMO.on) return;
  const s = DEMO_STEPS[DEMO.idx];
  if (!s){ demoStop(true); return; }
  HOOKS.demoRevealSet?.(0);
  HOOKS.demoHideFrame?.();
  HOOKS.demoLapseEnd?.();                       // 翻站时上一站若在光阴流转中，先收尾（polish22）
  demoApplyEnv(s);
  if (s.swingKick) HOOKS.demoSwingKick?.();
  if (s.reveal) HOOKS.demoRevealSet?.(1);
  /* 字幕复用同一套（setCaption 是模块内的），owner 用 'demo' —— 与 tour/season 互不踩 */
  const initCap = s.reveal ? { title: REVEAL_CAPTIONS[0][0], text: REVEAL_CAPTIONS[0][1] }
    : s.day ? { title: s.title, text: dayLapseLabel(s.day.from) }
    : s.year ? { title: s.title, text: yearLapseLabel(s.year.from, s.year.kind) }
    : { title: s.title, text: (s.today && DEMO_TODAY ? demoTodayLine() : '') + s.text };
  setCaption(initCap, 'demo');
  demoCredits(!!s.credits);
  demoBadge(true, `第 ${DEMO.idx + 1} / ${DEMO_STEPS.length} 幕 · ${s.title}`);
  if (s.cam) flyTo(new THREE.Vector3(...s.cam.pos), new THREE.Vector3(...s.cam.target), 1.6, s.cam.minDist || CAM_MIN_DIST, 'demo');
  else if (s.view) gotoViewpoint(s.view, 1.4, 'demo');
  DEMO.year = s.year ? { t: 0, last: Math.round(s.year.from), label: '' } : null;
  DEMO.day = s.day ? { t: 0, from: s.day.from, to: s.day.to, secs: s.day.secs, lastH: -999, label: '' } : null;
  DEMO.reveal = s.reveal ? { t: 0, secs: s.reveal.secs, beat: 1 } : null;
  DEMO.bait = s.autoBait ? [{ at: 0.6, x: 0, z: 3.0, done: false }, { at: 2.4, x: -1.2, z: 3.4, done: false }] : null;
  DEMO.seasonsPreview = !!s.seasonsPreview;
  DEMO.seasonsShown = false;
  DEMO.stayT = 0;
  DEMO.driftPhase = 0;
  DEMO.wait = s.dwell;
  DEMO.pending = s.awaitVisit || null;
  /* 站号/总数写进按钮，讲的人一眼知道还剩几站 */
  const b = envEl && envEl.querySelector('button[data-act="tour"]');
  if (b) b.textContent = `演示 ${DEMO.idx + 1}/${DEMO_STEPS.length} ■`;
}
/* ⚠️ 2026-12-10 修：原版 demoStart 是 toggle（`if (DEMO.on) { demoStop(); return; }`），
   自动启动那次若被走到两遍就会"启动 → 自杀"。实测正是这样：`?demo=1` 开园后
   demoState 报 on:true / idx:0 / 七站一站没走（outputs/_diag/demo-check-20261210.mjs）。
   现在拆成两个语义：
     · demoStart()  —— **幂等启动**（自动启动用它；已在演就不重来，绝不反向停止）
     · demoToggle() —— 按钮/控制台用（按一次开、再按一次停） */
/* 片尾卡（polish21）：在字幕之上加一张"版心"——数字不写死（会过期），只讲做法。样式见 index.html #demoCredits。 */
function demoCredits(on){
  try {
    let el = document.getElementById('demoCredits');
    if (!on){ if (el) el.classList.remove('show'); return; }
    if (!el){
      el = document.createElement('div'); el.id = 'demoCredits';
      el.innerHTML = '<b>拙政 · 远香</b><span>一座用 AI 写出来的园子</span>' +
        '<i>Three.js 程序化建模 · 四季物候 · 二十四节气 · 人物与马的自动演出 · 上百道自动检查</i>';
      /* 2026-12-16 复核 · WOW：给中下 AI 认知的观众一个"量"的锚点（天数现算，其余为快照；?demostats=0 关） */
      const stats = demoStatsLine(Date.now());
      if (stats){ const q = document.createElement('q'); q.className = 'demo-stats'; q.textContent = stats; el.appendChild(q); }
      /* polish22 · WOW②：片尾钤一方朱印，印文取 `?fw=`（与烟花写的同一组字），缺省「拙政」。?demoseal=0 不钤（?seal= 已是明信片印文，不复用）。 */
      const seal = demoSealChars();
      if (seal.length){
        const u = document.createElement('u'); u.className = 'demo-seal n' + seal.length; u.setAttribute('aria-label', '印：' + seal.join(''));
        for (const ch of sealOrder(seal)){ const e = document.createElement('em'); e.textContent = ch; u.appendChild(e); }
        el.appendChild(u);
      }
      document.body.appendChild(el);
    }
    el.classList.add('show');
  } catch { /* 无 DOM（node 单测） */ }
}
/* 讲者控制（polish21）：`&hold=1` = 每站停住不自动走，翻页笔 / 方向键翻站（PageDown·→ 下一站，PageUp·← 上一站）。
   不带 hold 时翻页键同样可用（提前跳站）。 */
export function demoHold(){
  try { return /[?&]hold=1(?:&|#|$)/.test(location.search); } catch { return false; }
}
export function demoJump(d){
  if (!DEMO.on) return false;
  const n = Math.max(0, Math.min(DEMO_STEPS.length - 1, DEMO.idx + d));
  if (n === DEMO.idx) return false;
  DEMO.idx = n; DEMO.pending = null; DEMO.awaitT = 0;
  demoStep();
  return true;
}
let _demoKeys = false;
/* 讲者按键（Esc 停 / PageDown·→ 下一站 / PageUp·← 上一站）：原来只在 `?demo=1` 时挂；
   polish22 起面板「导赏」也能开演示，于是第一次开演时挂一次（只在演示进行中生效）。 */
function demoKeysOnce(){
  if (_demoKeys) return; _demoKeys = true;
  try {
    addEventListener('keydown', (e) => {
      const cinemaOn = DEMO.on || document.body.classList.contains('demo-on');
      if (!cinemaOn) return;
      if (e.key === 'Escape'){ e.preventDefault(); demoStop(); }
      else if (DEMO.on && (e.key === 'PageDown' || e.key === 'ArrowRight')){ e.preventDefault(); demoJump(1); }
      else if (DEMO.on && (e.key === 'PageUp' || e.key === 'ArrowLeft')){ e.preventDefault(); demoJump(-1); }
    });
  } catch { /* 无 window（node 单测）就不挂 */ }
}
export function demoStart(){
  if (DEMO.on) return;                     // 幂等：已在演就不动它
  demoKeysOnce();
  DEMO.on = true; DEMO.idx = 0; DEMO.wait = 0; DEMO.pending = null; DEMO.awaitT = 0;
  try { document.body.classList.add('demo-on'); } catch { /* node */ }
  if (TOUR.on) tourStop();                 // 与巡游互斥（两套都在飞相机会打架）
  HOOKS.demoEnsureSound?.();
  demoStep();
}
export function demoToggle(){
  if (DEMO.on) demoStop(); else demoStart();
}
export function demoStop(done = false){
  DEMO.on = false; DEMO.wait = 0; DEMO.pending = null;
  DEMO.year = null; DEMO.day = null; DEMO.reveal = null; DEMO.bait = null; DEMO.seasonsPreview = false;
  HOOKS.demoLapseEnd?.();
  HOOKS.demoRevealSet?.(0);
  HOOKS.demoHideFrame?.();
  /* 演完（done）：终章的烟花与片尾留在画面上，讲的人收尾时背景还亮着；手动停：全部收掉。 */
  if (!done){
    hideCaption('demo');
    demoCredits(false);
    demoBadge(false);
    try { document.body.classList.remove('demo-on'); } catch { /* node */ }
    try { HOOKS.demoCleanup?.(); } catch { /* 收不动不拦 */ }
  } else {
    demoBadge(true, '演毕 · 按 Esc 退出影院模式');
  }
  if (!done) cancelCamFly('demo');
  const b = envEl && envEl.querySelector('button[data-act="tour"]');
  if (b){
    b.textContent = b.classList.contains('on') ? '停■' : '巡游▸';
    b.classList.toggle('on', TOUR.on);
  }
}
/** 收层之后自动开演（只在 `?demo=1` 时）。 */
export function demoMaybeAuto(){
  if (!demoEnabled()) return false;
  /* Esc 停演示：步行模块的 Esc 只管步行态（11a:188），演示不在那条链上，单独挂一个。
     只在 `?demo=1` 时挂 —— 别人的页面上不凭空多一个键盘监听。 */
  demoKeysOnce();                          // 按键挂法与面板开演同一份（polish22 收拢）
  demoStart();
  return true;
}
export function updateDemo(dt){
  if (!DEMO.on) return;
  /* 飞行中不计时：与巡游同一条判据（低帧机器上"还没飞到就切下一站"） */
  if (CAM_FLY.on) return;
  const st = DEMO_STEPS[DEMO.idx];
  /* 停站电影呼吸运镜（不触发用户交互中断；仅在无用户拖拽且非减弱动效/无头探针下轻微摆动） */
  if (st && st.drift && st.drift.yaw && DEMO_DRIFT && !_demoUserDrag && !MOTION.reduced && !PROBE_DRIVEN){
    DEMO.driftPhase = (DEMO.driftPhase || 0) + dt * 0.35;
    const ang = st.drift.yaw * Math.cos(DEMO.driftPhase) * dt;
    _driftVec.copy(camera.position).sub(controls.target).applyAxisAngle(_Y_AXIS, ang);
    camera.position.copy(controls.target).add(_driftVec);
  }
  DEMO.stayT = (DEMO.stayT || 0) + dt;
  /* 造园推演预热（2026-12-16 复核）：线框要为每份几何现建边索引、素模要编译新着色器 —— 第一次切到第 1 拍会卡一下，
     恰好落在飞往推演机位的途中。改在开场站停稳 2 秒后、画面静止时离屏预热一次。?revealwarm=0 关。 */
  if (DEMO.idx === 0 && DEMO.stayT >= 2.0 && DEMO_STEPS.some(x => x.reveal)) HOOKS.demoRevealPrewarm?.();
  /* 自动撒饵（观鱼站） */
  if (DEMO.bait){
    for (const b of DEMO.bait){
      if (!b.done && DEMO.stayT >= b.at){ b.done = true; HOOKS.demoBait?.(b.x, b.z); }
    }
  }
  /* 四季四联宣纸画框自动弹出 */
  if (DEMO.seasonsPreview && !DEMO.seasonsShown && DEMO.stayT >= 0.8){
    DEMO.seasonsShown = true;
    HOOKS.demoShowFrame?.('seasons');
  }
  /* 依赖到访相位的站（第 5 站"看主客奉茶"）：等到那一刻再开始倒数。
     到访是随机开演的，所以这里给一个上限 —— 等不到也照常往下走，只是没有"活的"画面。 */
  if (DEMO.pending){
    const ph = HOOKS.demoVisitPhase ? HOOKS.demoVisitPhase() : '';
    if (DEMO.pending.includes(ph)) DEMO.pending = null;
    else {
      DEMO.wait = Math.min(DEMO.wait, 0.1);   // 卡住不倒计时
      DEMO.awaitT = (DEMO.awaitT || 0) + dt;
      if (DEMO.awaitT > 25){ DEMO.awaitT = 0; DEMO.pending = null; }   // 25s 等不到就放行
      return;
    }
  }
  DEMO.awaitT = 0;
  /* 造园推演：12 秒 4 拍逐层点亮（线框 → 素模 → 赋彩 → 活水），走完再停 dwell */
  const R = DEMO.reveal;
  if (st && st.reveal && R && R.t < R.secs){
    R.t = Math.min(R.secs, R.t + dt);
    const beat = Math.min(4, Math.floor((R.t / R.secs) * 4) + 1);
    if (beat !== R.beat){
      R.beat = beat;
      HOOKS.demoRevealSet?.(beat === 4 ? 0 : beat);
      const [ct, cx] = REVEAL_CAPTIONS[beat - 1];
      setCaption({ title: ct, text: cx }, 'demo');
    }
    return;
  }
  /* 一日光阴：12 秒走完 24 小时朝暮轮转 */
  const D = DEMO.day;
  if (st && st.day && D && D.t < D.secs){
    D.t = Math.min(D.secs, D.t + dt);
    const k = D.t / D.secs, e = k * k * (3 - 2 * k) * 0.2 + k * 0.8;
    const hour = D.from + e * (D.to - D.from);
    if (Math.abs(hour - D.lastH) >= 0.08 || D.t >= D.secs){
      D.lastH = hour;
      HOOKS.demoSetHour?.(hour, 0.16);
      const lab = dayLapseLabel(hour);
      if (lab !== D.label){ D.label = lab; setCaption({ title: st.title, text: lab }, 'demo'); }
    }
    if (D.t >= D.secs) HOOKS.demoLapseEnd?.();
    return;
  }
  /* 光阴流转：先把日子走完，再开始倒数 dwell */
  const Y = DEMO.year;
  if (st && st.year && Y && Y.t < Y.secs){
    Y.t = Math.min(Y.secs, Y.t + dt);
    const k = Y.t / st.year.secs, e = k * k * (3 - 2 * k) * 0.25 + k * 0.75;   // 头尾略缓
    const doy = Math.round(st.year.from + e * st.year.days);
    if (doy !== Y.last){
      Y.last = doy;
      HOOKS.demoSetDoy?.(((doy - 1) % 365 + 365) % 365 + 1, 0.2);
      const lab = yearLapseLabel(doy, st.year.kind);
      if (lab !== Y.label){ Y.label = lab; setCaption({ title: st.title, text: lab }, 'demo'); }
    }
    if (Y.t >= st.year.secs) HOOKS.demoLapseEnd?.();   // 日子走完：关阴影节流、补当日一张（polish22）
    return;
  }
  if (demoHold()) return;                       // 讲者控制：停在本站，等翻页
  DEMO.wait -= dt;
  if (DEMO.wait <= 0){ DEMO.idx++; demoStep(); }
}
