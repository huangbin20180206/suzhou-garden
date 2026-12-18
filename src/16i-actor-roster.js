// 16i-actor-roster.js — 2026-12-18 硬化批三十：自 16-actors.js 原样搬出（逐行原文，声明行只补 `export ` 前缀，函数体逐字节未改）。
// 内容：人物名册装配 —— `DEF_SHAPE`（makeDefShaper 生成的 def/idle 同形构造器）/ `DEFS`（DEFS_RAW 的全部常驻人物定义，启动期求值）/
//   `seatedDefs()`（石桌对弈两人 go1/go2：按 14-props 装配期填好的 SEAT_SPOTS 现算站位、往桌心挪 0.24、绸衣 dye/tint）/
//   `buildActors()` + `_built` 守卫（启动时把 DEFS 逐个交 loadActor）/ `buildSeatedActors()` + `_seatedBuilt` 守卫
//   （08-assemble 在 buildProps + 程序化对弈者建好之后再调，把 seatedDefs() 逐个交 loadActor）。
// 为什么切出去：整簇只被 08-assemble 的两次调用驱动，只吃 14-props 的 PROP_SPOTS/SEAT_SPOTS、16a 的 makeDefShaper、16e 的 DEFS_RAW、
//   16g 的 SIT、16h 的 loadActor；_built/_seatedBuilt 只在这两个守卫里读写，随簇走。依赖方向单向：本模块不 import 16-actors。
//   16-actors 导入 buildActors/buildSeatedActors/DEFS/seatedDefs 并原样转出（08-assemble.js 的 import 与 probe/_actor-sim/hooks.mjs 的 EXTRA 零改动）。
import { PROP_SPOTS, SEAT_SPOTS } from './14-props.js';
import { makeDefShaper } from './16a-actor-props.js';
import { DEFS_RAW } from './16e-actor-defs.js';
import { SIT } from './16g-actor-swing.js';
import { loadActor } from './16h-actor-load.js';

let _built = false;

/* def / idle 同形（2026-11-26 · 执行效率批）：见 16a makeDefShaper。defExtra = 运行期才写进 def 的键 +
   对弈两人（seatedDefs）独有的键；idleExtra = 对弈两人 idle 独有的键。漏了只会多一个 map（不错值），
   probe/perf-pure-unit.mjs 断言"全员 def / idle 各一个 map"兜底。 */
const DEF_SHAPE = makeDefShaper(DEFS_RAW,
  ['route', 'floorRay', 'followFloor', 'floorMax', 'stepUp', 'pose', 'fixedY', 'dye'],
  ['go', 'headDown', 'placeEvery']);
export const DEFS = DEF_SHAPE.all(DEFS_RAW);

/* 石桌对弈的两个人（坐 SEAT_SPOTS 的**对径一对** 0 / 2，与 08-assemble 里
   "i 与 i+2 夹角 180° 才是对弈"同一条口径）。
   ⚠️ **不能写进模块级 DEFS**：SEAT_SPOTS 是 14-props 的 makeStoneTableSet 在
      装配期填的（含 ±7cm 的 jr 抖动），模块求值那一刻还是空数组 ——
      提前读会得到 undefined、两个人静默不出现。所以在这里现算。
   hidePose 'go' + near：把该座位上的程序化对弈者按"最近的那个"换掉
   （同 poseName 有两位，只按名字取第一个会换错人）。 */
export function seatedDefs(){
  const out = [];
  /* 2026-10-27：原来的淡紫/淡蓝（0xBBA9C4 / 0xA7B7D2）乘在白模上读作"灰扑扑的粗布"。
     改成两身深色绸衣：靛青 / 松绿（深色才压得住"大户人家"的分量）。 */
  /* 2026-10-28 老黄："肤色、脸、头发、手掌和衣服一个颜色，黑黢黢的"。
     根因：tint 是**乘**在整张 1K 图集上的（tintMaterial 里 m.color）——
     深色 tint（0x3F5A7A/0x4E6B58）把脸、手、头发连同袍子一起压黑。
     修法：tint 只留近白（同 guest 的口径），袍色全部交给 dye —— dye 按
     "袍子蓝色相带"重染，肤色(hue≈0.07)/头发在带外、亮皮肤又被 uDyeVMax 挡住，
     天然不染（laborer 撤染那条注释同源）。 */
  /* 2026-10-28 老黄："对弈两人脸色还是偏黑" ⇒ 与主人同口径，tint 撤到**纯白**；
     袍色仍由 dye 重染（下两行），提白只抬肤色/头发。 */
  [[0, 'go1', 0xFFFFFF], [2, 'go2', 0xFFFFFF]].forEach(([si, id, tint]) => {
    const st = SEAT_SPOTS[si];
    if (!st) return;
    /* 往桌心挪 0.24m：坐在凳子的**最前沿**（真人在石凳上下棋也是这样），
       否则凳心到盘心 0.88m、手臂只有 0.49m，上身坐直之后手落不到盘上。
       ⚠️ 0.24 是"坐直"与"够得到"的折中：再大就坐到凳外（凳面半径 0.21）。 */
    const tb = PROP_SPOTS.stoneTable;
    const dx = tb.x - st.x, dz = tb.z - st.z;
    const dl = Math.hypot(dx, dz) || 1;
    const push = 0.24;
    out.push(DEF_SHAPE.one({
      id,
      url: 'assets/fig-scholar.glb',
      height: 1.72,
      hidePose: 'go',
      tint,
      spot: { x: +(st.x + dx / dl * push).toFixed(4), z: +(st.z + dz / dl * push).toFixed(4),
              y: st.y, yaw: st.yaw },
      /* 2026-10-27 老黄："给两人换成不同的衣服，现在这个衣服太素了"。
         袍子原色是蓝（hue≈0.58 的窄带），按色相带整体重染：一位石青偏绿、一位赭红。
         ⚠️ 2026-10-28 撤深 tint 后底色变亮一档，val 相应收（0.92/1.00），否则两件袍子发飘。 */
      /* ⚠️ 2026-12-04 polish8（老黄"服饰廉价"）：旧值 shift −0.24 把石青推到了 hue 0.34 的**正绿**、
         sat 1.20 ⇒ 截图里是一件荧光绿袍；赭红那位 sat 1.34 也近大红。富户衣料讲"沉"：
         石青取 hue≈0.47（−0.11）、赭红取 hue≈0.99（+0.41），饱和度收到 ~1.0、明度压一档 ——
         仍是两件彩衣（不回到 10-27 的"太素"），但从"戏服"变成"绸缎"。 */
      dye: si === 0
        ? { hue: 0.58, w: 0.13, shift: -0.11, sat: 0.98, val: 0.80 }
        : { hue: 0.58, w: 0.13, shift: 0.41, sat: 1.04, val: 0.82 },
      /* layerRange 删（2026-11-04 同 scholar 口径：碎岛图集上 UV 区间段误伤脸的 UV 岛） */
      pose: 'sit',
      fixedY: true,          // 凳面高度是绝对量，不跟地形
      route: null,
      /* 坐姿的两只手分别在 GO_ARM 里；这里只留下呼吸、低头看盘与"落子"的节奏 */
      idle: { breath: 0.008, head: 0.022, sway: 0.002, phase: si === 0 ? 1.1 : 3.9,
              go: id, headDown: SIT.headDown, placeEvery: [4.5, 9.0] },
    }));
  });
  return out;
}

/* 只在启动时调一次（08-assemble 在建完人物之后调）。
   ⚠️ 这里**只**装 DEFS 里那批：石桌对弈的两个人要等 14-props 的 buildProps
      （SEAT_SPOTS 在 makeStoneTableSet 里填）跑完，见 buildSeatedActors。 */
export function buildActors(){
  if (_built) return;
  _built = true;
  for (const def of DEFS) loadActor(def);
}

/* 石桌对弈的两个人：必须由 08-assemble 在 buildProps + 程序化对弈者建好**之后**调
   （① 座位坐标要真实落位；② 换人靠 hideProcedural 找 figures 里那两个 poseName='go'）。 */
let _seatedBuilt = false;
export function buildSeatedActors(){
  if (_seatedBuilt) return;
  _seatedBuilt = true;
  for (const def of seatedDefs()) loadActor(def);
}
