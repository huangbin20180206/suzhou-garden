// 08l-figure-watchers.js — 2026-12-18 硬化批二十五：自 08b-figures.js 原 L1298–L1483 整块搬出（共 186 行，逐行原文未改，原文 export 原样保留）。
// 看烟花一家：FW_AIM（烟花空域中心，只抄 12-env FW_VOL 的中点常量、不 import）+ watchYaw + WATCHERS + wrapWatcher（root→pivot 空组，逐帧动画只写 pivot）+ buildWatchers（5 人：2 大人 3 孩童，建场各吃一次 WR()）/ updateWatchers(dt, t)（先 driveWalkers + setGoPiecesVisible 暴雨收棋，再按冬夜无雨雪门控驱动雀跃/微摆；逐帧零随机）。
// 依赖：THREE（vendor）、world（02-scene）、TAU（00-config）、ENV（12-env）、setGoPiecesVisible（14-props）；以及 08b 的 WR / makeScholar / makeChildScholar / driveWalkers（单向 import 08b，08b 不 import 本模块 ⇒ 不成环）。
// 调用方：08-assemble.js L605 import { buildWatchers, updateWatchers } from 本模块（原 ./08b-figures.js）；11-loop 经 08-assemble 转出，零改动。
import { THREE } from '../vendor.js';
import { world } from './02-scene.js';
import { TAU } from './00-config.js';
import { ENV } from './12-env.js';
import { setGoPiecesVisible } from './14-props.js';
import { WR, makeScholar, makeChildScholar, driveWalkers } from './08b-figures.js';

/* ══ 看烟花的人（2026-10-05 · 计划书 §6「人」批第二件，与 12-env 的「春节烟花（冬季限定）」配套）══
   老黄：「大人带着孩童在左侧草皮上欣赏烟花，孩子们欢呼雀跃」。
   2 大人 + 3 孩童，站在**画面左侧那块西草坪**上（默认俯视机位下 ndc.x ≈ −0.6~−0.8 那一片），
   面朝园子上空偏北的烟花空域。冬季夜里烟花亮起时才出现；孩子们原地雀跃。

   ── 落点怎么定的（三样都是射线实测，没有一个是手填的）─────────────────────────
   ① 位置：老黄给的两条反投影（ndc(−0.85,−0.35)→(−22.8,−7.6)、(−0.6,−0.35)→(−17,−4.8)）
      圈出的是西草坪，但**那一带不是空场**：古井 (−20.4,−6.1)、花街铺地 (−20.4,−3.5)
      （14-props 的 PROP_SPOTS.well / .lane）占着东北角，x=−15~−16 与 −17 那两条竖带
      还被默认机位**挡死**（outputs/_diag/watchers-map.mjs 的 0.5m 可见性地图：那一列 3/3 射线
      全被挡 ⇒ 人站进去等于没画）。所以往西挪到 x∈[−21.2,−19.3]、z∈[−12.0,−9.9]：
      地图上整块都是"地面 + 默认机位 0~1 处遮挡"，离古井最近 3.4m、离花街铺地北端 4.4m。
   ② 地面高：一律走 `groundHeight(x,z)`（与地面网格同一个函数，不手填、不与 07-ground 两处漂）；
      figure-foot-guard 会用向下射线复核"脚底就踩在它脚下那个面上"。
   ③ 朝向：由**烟花空域中心**算 atan2，不手填 yaw（见 FW_AIM）。

   ── 三条铁律（这个项目在这里各栽过一次，照抄既有做法）───────────────────────
   ① 逐帧动画全写在**新加的 pivot 层**上，不动 root 的 position.y / rotation.x / rotation.z /
      visible：那四个量 11-loop 的人物循环**每帧都在写**（`f.position.y = baseY`、
      `rotation.x = 0`、`rotation.z = 0.03`、`f.visible = goodWeather && inSlot`）。
      写在 root 上就是"两处互相覆盖"，而且谁后跑谁赢 —— 改完看不见效果、也不报错。
      ⚠️ 所以**不要**动 11-loop.js；本模块只导出 updateWatchers，由调用方接一行。
   ② 相位/朝向微差全部吃**本模块的私有流**（WR = mulberry32(20261009)，铁律 1）；
      而**逐帧**动画一次随机都不取（只吃 dt/t）—— 否则帧数会改写私有流的消费位置，
      延迟批（runDeferredBoot 里那些还要 jr() 的 job）布局整体前移且不报错。
   ③ 人物网格 noMerge：由 makeScholar / makeChildScholar 内部 `root.traverse(...)` 统一打，
      本块不碰 —— 少了它会被 mergeStatics 并进静态大网，之后再也动不了。 */
/* 烟花的绽放空域中心（= 12-env 的 FW_VOL { x:[−38,38], y:[26,52], z:[−72,−26] } 的中点）。
   ⚠️ 只抄这个**常量**、不 import 那边的 FW_VOL：12-env 被本模块 import，反向取值成环
   （见本文件顶部与 02-scene 的 world 那条注释）。12-env 那边留了"改 FW_VOL 要看这里"的锚点。 */
const FW_AIM = new THREE.Vector3(0, 39, -49);
/* 站位的朝向 = 从本人位置指向空域中心的水平方位（模型正面 = +z、rotation.y = ry ⇒
   前向量 = (sin ry, cos ry)，所以方位角就是 atan2(dx, dz)）。 */
const watchYaw = (x, z) => Math.atan2(FW_AIM.x - x, FW_AIM.z - z);

const WATCHERS = [];                 // 逐帧要驱动的（外面经 fig.userData.watcher 也读得到）
/* ⚠️ pivot 是插在 root 与人体几何之间的**一层空组**（见上面铁律 ①）。
   搬迁用 while 而不是 forEach：three 的 add() 会把节点从原父级摘掉，边遍历边改数组会漏节点。
   root.userData.robe（呼吸）与 headG 的引用都还在 —— 它们只是父级换了一层。 */
function wrapWatcher(root){
  const pivot = new THREE.Group();
  pivot.name = 'watcherPivot';
  pivot.visible = false;             // 未接 updateWatchers 之前不露面（默认季节/时辰本来也不该出现）
  while (root.children.length) pivot.add(root.children[0]);
  root.add(pivot);
  return pivot;
}
/* 一家人（服色全部避开绿族：站的是草坪，见 FIG_PALETTE 开头那段的血泪）。
   服色与时段的口径：5 人同档、必然同框 ⇒ 两两 ΔRGB 必须 ≥60（figure-audit 的 B 段），
   实际：plum↔navy 93 / ↔celadon 114 / ↔ochre 68 / ↔vermilion 85、navy↔celadon 131 /
   ↔ochre 138、celadon↔ochre 104、ochre↔vermilion 83（最小 68）。
   时段 18~23 与"夜步"（lily 18~23）重叠 ⇒ 再核一遍对他们：70.8 / 96.3 / 62.1 / 99.0 / 149.7
   （最小 62.1 是 celadon —— 余量确实不大，但**不去动那条判据**，如实记在这儿）。
   ⚠️ 站位的 x/z 是上面那份可见性地图里挑的实测点；微差只动朝向（各转 8~10°），
      因为"三个朝向各不相同才像一群人"（同 06 那批晨课三人的结论）。 */
/* buildWatchers 由 08-assemble 在原 3436 行位置调用：
   WATCH_SPOTS 构建的 WR 消耗顺序与搬家前逐字一致（WR 定义已随本模块搬入）。 */
export function buildWatchers(){
const WATCH_SPOTS = [
  { kind:'adult', skin:'plum',  x:-20.9, z:-11.4, s:1.02, yawOff:+0.10, pose:'point'   }, // 父亲：抬手指天
  { kind:'adult', skin:'navy',  x:-19.7, z:-11.9, s:0.97, yawOff:-0.13, pose:'observe' }, // 母亲：负手同看
  { kind:'child', skin:'celadon', x:-20.2, z: -9.9, s:0.92, yawOff:+0.16 },   // 孩童甲（举袖）
  { kind:'child', skin:'ochre',   x:-19.3, z:-10.6, s:0.86, yawOff:-0.19 },   // 孩童乙
  { kind:'child', skin:'vermilion', x:-21.1, z:-10.6, s:0.96, yawOff:+0.28 }, // 孩童丙（转身看的那位）
];
WATCH_SPOTS.forEach((sp, i) => {
  const yaw = watchYaw(sp.x, sp.z) + sp.yawOff;
  const root = sp.kind === 'adult'
    ? makeScholar({ x: sp.x, z: sp.z, yaw, s: sp.s, pose: sp.pose, skin: sp.skin })
    : makeChildScholar({ x: sp.x, z: sp.z, yaw, s: sp.s, skin: sp.skin, arms: 'up' });
  root.userData.skin = sp.skin;
  root.userData.poseName = sp.kind === 'adult' ? 'watchAdult' : 'watchChild';
  /* 时段 18~23：与"夜步"同一档（本项目"夜"的人物统一口径，锚点 21.5 落在里面）。
     ⚠️ 它**不是**这道门的主判据 —— 出现与否由 updateWatchers 里那扇"与 FIREWORKS 同口径"的
     门控决定（冬 + starAmount>0.5 + 无雨雪雷暴）。留着 slot 还有一层用：
     figure-audit 的"同框可区分"只判定 slot 重叠的对 —— 没 slot 等于把这 5 人从那条判据里摘出去。
     边界如实声明：本项目的"夜"跨午夜（19.5~次日 4.5），而 slot 是个不跨午夜的 [h0,h1) ——
     23 点后烟花还会放，看烟花的人按 18~23 收工（与"夜步"一致）。 */
  root.userData.slot = { h0: 18, h1: 23, stroll: null };
  const pivot = wrapWatcher(root);
  let head = null;
  root.traverse(o => { if (!head && o.isMesh && /^(scholar|child)Head$/.test(o.name)) head = o.parent; });
  const wd = {
    pivot, head, idx: i, kind: sp.kind, skin: sp.skin, yawOff: sp.yawOff,
    /* 相位/微差只在这里取一次随机（建场性质）；下面逐帧一个随机都不取。 */
    ph: WR() * TAU,
    hop:  sp.kind === 'child' ? (0.16 + WR() * 0.05) : 0,   // 跳多高（m）
    per:  sp.kind === 'child' ? (0.95 + WR() * 0.30) : 0,   // 一跳多久（s/跳）
    turnAmp: sp.kind === 'child' ? (0.22 + WR() * 0.26) : (0.06 + WR() * 0.06),
    turnW:   sp.kind === 'child' ? (0.55 + WR() * 0.45) : (0.30 + WR() * 0.20),
    /* 仰头：袍身没有下颌、颈也是立领，抬太多会把后脑勺露成"看星星的球"。
       14°~22° 是实测读得出"在往天上看"又不穿帮的区间（孩子的头大、角度给得更大）。 */
    tilt: sp.kind === 'child' ? -(0.30 + WR() * 0.12) : -(0.20 + WR() * 0.08),
    /* 可判定量（探针/门禁直接读 fig.userData.watcher 里这几个）：*/
    on: false, clock: 0, hopH: 0, air: 0, footUp: 0, latX: 0, lean: 0, turn: 0,
  };
  /* 建场即摆到"门关着"的姿态：万一这一帧 updateWatchers 还没被接上，画面里也只是
     "一家人抬头站着"，不会是一个低着头、y=0 的替身。 */
  if (head) head.rotation.x = wd.tilt;
  root.userData.watcher = wd;
  pivot.userData.noMerge = true;
  WATCHERS.push(root);
  world.add(root);
});
}  // buildWatchers
/* 逐帧驱动（由 11-loop 接一行调用；本模块**不动** 11-loop.js）。
   dt = 本帧仿真步长（与风/水/散步者同一口径：60fps 下 ≡ 墙钟，软渲染下慢放且可复现），
   t  = 计时器的仿真时间（这里只用来给成年人一点极慢的摆动，不参与雀跃的相位）。 */
export function updateWatchers(dt, t){
  /* ── 每帧入口的第 1 段：巡游观鱼者（老黄 B）───────────────────────────────
     ⚠️ 必须在本函数**开头**、且早于 11-loop 的 figures 循环（调用顺序见函数上方注释与
     上方 WALKERS 声明处那段"谁写哪个量"）。driveWalkers 只写 position.x/z、baseY、rotation.y，
     与 figures 循环写的 position.y/rotation.x/z 互补 —— 起伏与侧摆走 pivot 层。 */
  driveWalkers(dt);
  /* ── 每帧入口的第 2 段：狂风暴雨里把棋子（棋钵）收起来（老黄第 3 条前半）─────────
     口径与 12-env 里大雁落地那条判据（fowlGrounded）**逐字一致**：
       (rainAmount || 0) > 0.5 || (snowAmount || 0) > 0.5
     即"暴雨/大雪这一档才收，小雨照摆"（雁是"小雨照飞、暴雨落地"，同一条取舍）。
     ⚠️ 为什么门开在这里而不是 14-props：那边读不到 ENV（14-props ← 08 ← 12f ← 12-env，
     反向 import 成环），而本模块早就 import 了 ENV 与 12-env 的同一枚状态。
     ⚠️ 必须每帧重申：rainAmount 是连续量（滑杆/天气过渡逐帧在变），门就该逐帧跟一次 ——
     这也正是 applyPresence（存在性）那条注释里的教训。 */
  setGoPiecesVisible(!((ENV.cur.rainAmount || 0) > 0.5 || (ENV.cur.snowAmount || 0) > 0.5));
  /* ── 门控：与 12-env 的 FIREWORKS._fwOn() **同一口径**（冬 + 夜色深度 + 无雨雪雷暴 + 无明显降水）。
     自己读 ENV 算，而不是 import 那边的开关：_fwOn 没有导出，而 12-env 被本模块 import
     —— 反向取值成环（本文件里 02/05/06/14 的几处 import 注释都记着这条）。两处口径要一起改。 */
  const w = ENV.weather || '';
  const on = ENV.season === 'winter'
          && (ENV.cur.starAmount || 0) >= 0.5
          && w !== 'storm' && w !== 'thunder' && w !== 'snow'
          && (ENV.cur.rainAmount || 0) < 0.05;
  for (const f of WATCHERS){
    const d = f.userData.watcher;
    d.on = on;
    /* ⚠️ 挂在 pivot 上，不写 f.visible：11-loop 每帧都在写 f.visible（时段 + 天气）。 */
    d.pivot.visible = on;
    if (!on) continue;                     // 关着时不推进相位：切回来是接着跳，不会瞬跳
    d.clock += dt;
    const c = d.clock;
    if (d.kind === 'child'){
      /* ── 雀跃：一跳 = 一个周期 ──────────────────────────────────────────────
         uu ∈ [0,1) 是"这一跳"的相位；air = sin(π·uu) 是**离地量**（0 落地 → 1 腾空 → 0 落地）。
         ① 上下起伏：y = hop·air，起跳/落地那一相用**纵向压扁**做缓冲（2026-10-21 由
            "整体下移 3.5cm"改过来 —— 下移会把裙摆压到地面以下）。纯 sin 曲线在落地瞬间
            速度最大，看着像"被弹起来"，压一下才像蹲着蓄力。
            地面高度由 baseY 保证（root 不动），所以"跳起来"不会变成"悬空的人"。
         ② 换脚小跳：每跳换一次重心脚 footUp = 第几跳 % 2（0/1 交替）——
            落地缓冲那一相里，重心偏向踩地的那只脚：身体侧倾 + 横向让开 5cm。
            左一下右一下地跳，才是"雀跃"而不是"原地蹦"。（袍身只有裙摆没有腿，
            所以只能靠"重心侧倾 + 横向位移"表达换脚 —— 与散步者"起伏+左右摆+前倾"同一套手法。）
         ③ 转身看：yaw 慢摆 ±turnAmp（1.6~3.5s 半周期），孩子跳着跳着回头看一眼家人/身后。  */
      const u = c / d.per, hopIdx = Math.floor(u), uu = u - hopIdx;
      const air = Math.sin(Math.PI * uu);
      const crouch = Math.max(0, Math.cos(TAU * uu)) * 0.035;
      d.air = air;
      d.hopH = d.hop * air;
      d.footUp = hopIdx % 2;
      d.lean = (d.footUp ? 1 : -1) * 0.085 * (1 - air);
      d.latX = (d.footUp ? 1 : -1) * 0.05 * (1 - air);
      d.turn = d.turnAmp * Math.sin(c * d.turnW + d.ph);
      /* ⚠️ 2026-10-21：落地缓冲由"整体下移 3.5cm"改成**纵向压扁**。原来
         `y = hopH − crouch` 在起跳/落地那一相把裙摆压到地面以下（穿地 3.5cm，远处看不出、
         近景贴着草皮就露）。枢轴原点在脚底 ⇒ 压扁时脚底仍踩地，缓冲的读数不变（蹲一下）。
         下方 tickFigureAction 的孩童/书童小跳用的是同一手法。 */
      const sq = 1 - (crouch / 0.035) * 0.07;
      d.pivot.position.set(d.latX, d.hopH, 0);
      d.pivot.scale.set(1 + (1 - sq) * 0.6, sq, 1);
      d.pivot.rotation.set(0, d.turn, d.lean);
      /* 头：仰头看天 + 一点跟着转身的回望（头是球，y 向摆动比躯干更安全） */
      if (d.head){
        d.head.rotation.x = d.tilt - 0.06 * air;            // 跳到最高点再抬一点
        d.head.rotation.y = Math.sin(c * d.turnW * 0.9 + d.ph) * 0.22;
      }
    } else {
      /* ── 大人：脚不动（y ≡ 0），只有极慢的重心微摆 —— 大人是"看"，情绪由孩子承担。
         摆动幅度刻意压在 2cm / 2.5° 以内：超过就变成"也在蹦"，与孩子抢戏。 */
      d.turn = d.turnAmp * Math.sin(c * d.turnW + d.ph);
      d.latX = Math.sin(c * d.turnW * 0.8 + d.ph * 1.3) * 0.02;
      d.lean = Math.sin(c * d.turnW * 0.7 + d.ph * 0.7) * 0.025;
      d.hopH = 0; d.air = 0;
      d.pivot.position.set(d.latX, 0, 0);
      d.pivot.rotation.set(0, d.turn, d.lean);
      if (d.head) d.head.rotation.x = d.tilt + Math.sin(t * 0.5 + d.ph) * 0.02;
    }
  }
}
