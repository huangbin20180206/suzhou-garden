// 08h-aquatic-fauna.js — 水生与飞禽（上半）：停栖蜻蜓群（PERCH_* 风摆参数 / makePerchingDragonfly / pickPerchAnchor / anchorVisible / anchorWorldPoint / updatePerchingDragonflies）
//   + 荷花费与泳龟·水禽的模块级数据表（lotusSpots / LR / lrr / GLB_LOTUS_STEM_H / swimTurtles / SWIM_TURTLE_DRAW / swimDucks / DUCK_ON / DUCK_KIND / duckRnd / DUCK_DRAW / DUCK_ORBITS）。
//   （2026-12-18 硬化批十七，从 08c-aquatic.js 原样搬出：原 L40–367 共 328 行原文逐字节未改，仅给 6 个声明补 export 前缀 + 文件尾补一行别名导出。）
//
// 为什么整簇搬：这 328 行全是「纯声明」—— 常量表、函数、以及三条**私有**种子流（蜻蜓停栖用 perchRnd，荷花 LR，
//   水禽 duckRnd）；顶层不求值任何几何、不碰全局 rnd/rr（铁律 1：顶层只留纯声明，见 08c-aquatic 文件头）。
//   ⚠️ LR / lrr 是有状态闭包，全模块只此一份：留在 08c-aquatic 的 buildAquatic 经门面 import 回来的是同一绑定、同一份流，
//   抽取次数与顺序一位不动（lotusSpots 的 12 株抽样、SWIM_TURTLE_DRAW 的 4×2 预抽都还在 buildAquatic 原地发生）。
// ⚠️ LR / lrr 是通用短名（01c-textures-flora 的 makeBlueWhiteTex / makePalaceSilkTex 各自在函数块里声明了同名局部 lrr，07-ground 也有一个），
//   若以原名导出，import-audit 的②会误判 01c「用到 lrr 但没 import」⇒ 这里仍以原名 const 留着，只在文件尾
//   `export { LR as LOTUS_RNG, lrr as AQUATIC_LRR };` 带前缀别名转出；08c 门面用 `LOTUS_RNG as LR` 拿回原名。
// 依赖方向：08h-aquatic-fauna → vendor / 00-config / 01-materials / 02-scene / 06d-corridor / 07-ground / 08e-birds；**不反向 import 08c-aquatic**（无环）。
// 调用方一律仍从 ./08c-aquatic.js 取；buildAquatic 仍住在 08c-aquatic 内、由 08-assemble 原位调用。
import { THREE } from '../vendor.js';
import { TAU, mulberry32 } from './00-config.js';
import { WIND } from './01-materials.js';
import { world } from './02-scene.js';
import { perchingAnchors } from './06d-corridor.js';
import { makeDragonfly } from './07-ground.js';
import { perchRnd, perchingDragonflies } from './08e-birds.js';

// 停栖蜻蜓：独立随机流（不消耗主 rnd —— 主场景布局一个数都不能挪）
const PERCH_WIND = { amp: 0.05, speed: 1.25, crownY: 0, maxDisp: 0.05 };   // 对齐 MAT.lotus 行
const PERCH_RIDE = { amp: 0.03, speed: 1.15, crownY: 0, maxDisp: 0.05 };   // 对齐 MAT.lily 行
export const PERCH_LIFT = 0.028;      // 身体半径 ~1.2cm：贴着锚点会陷进花/叶里
export let perchShowOK = false;       // 由 applyEnv 与飞行蜻蜓同口径写入（冬/暴雨/风雪 = false）
/* ⚠️ 写入必须走这个 setter：拆模块后 12-env 是**import** 本变量再赋值的，
   而 ESM 的导入绑定只读 → 直接写会抛 "Assignment to constant variable"
   （原单体里 §8 的 let 与 §12 的赋值同处一个词法世界，所以能写）。 */
export function setPerchShowOK(v){ perchShowOK = v; }
/* ⚠️ 权重必须按**锚点自己的世界高度**算，不能按 object.getWorldPosition()：
   InstancedMesh 的原点在 makeAquatic 组原点（y=0），'tip' 权重 (y-crownY)/2.5 会恒等于 0
   → ampEff=0 → 风再大也纹丝不动。原来就是这么写的，"同频漂移"其实一直是零。 */
function perchWindOffset(worldPt, kind, t){
  const origin = WIND.uWindOrigin.value, radius = WIND.uWindRadius.value;
  const wFall = Math.max(0, 1 - Math.hypot(worldPt.x - origin.x, worldPt.z - origin.z) / radius);
  const gust  = WIND.uWindGlobal.value + WIND.uWindStrength.value * wFall * wFall;
  const pk = kind === 'flower' ? PERCH_WIND : PERCH_RIDE;
  const wt  = Math.min(Math.max((worldPt.y - pk.crownY) / 2.5, 0), 1.6);
  const ampEff = pk.amp * wt * (0.16 + 2.8 * gust);
  const h1 = (Math.sin(worldPt.x * 12.9898 + worldPt.z * 78.233) * 43758.5453) % 1;
  const hx = worldPt.x * 0.42 + worldPt.z * 0.19 + WIND.uWindPhase.value + Math.abs(h1) * 6.28;
  const hz = worldPt.x * 0.15 + worldPt.z * 0.36 + WIND.uWindPhase.value * 1.7 + Math.abs(h1) * 5.1;
  /* ⚠️ 必须与 addWind 的 shader 块**同构**（沿风向 1.00 / 横向 0.16）：
     否则停栖蜻蜓会朝与花叶不同的方向漂 —— 蜻蜓就停在荷叶上，近景一眼就看出来。 */
  const Wv = WIND.uWindVec.value;
  const along = Math.sin(t * pk.speed + hx) * ampEff
              * (0.86 + 0.14 * Math.sin(t * 0.37 + Math.abs(h1) * 2.1));
  const cross = Math.cos(t * pk.speed * 0.61 + hz) * ampEff * 0.16;
  let dx = Wv.x * along - Wv.y * cross;
  let dz = Wv.y * along + Wv.x * cross;
  const dLen = Math.hypot(dx, dz);
  if (dLen > pk.maxDisp){ const k = pk.maxDisp / dLen; dx *= k; dz *= k; }   // 硬顶：不许漂出池
  return _perchV2.set(dx, 0, dz);
}
const _perchV2 = new THREE.Vector3();

export function makePerchingDragonfly(idx){
  const g = makeDragonfly();
  const state = {
    mode: 'perch',                       // perch | flight
    tPerch: 0, tFlight: 0,
    durPerch: 14 + perchRnd() * 12,      // ⚠️ 不初始化就永远不会起飞（0 >= undefined 恒假）
    durFlight: 2 + perchRnd() * 2,
    anchor: null, next: null,
    curve: null, curveLen: 1,
    wingT: perchRnd() * TAU,
    windPhase: perchRnd() * 10,
    restYaw: 0,
    lastFlowerId: -1,
  };
  /* 错峰：两只的初始停栖进度各掷各的（独立流），第二只再压一块固定错峰余量，
     避免两只同时起飞——"一起飞"看着像受惊，不像各自觅食。 */
  state.tPerch = perchRnd() * 3 - idx * 7;
  g.userData.perch = state;
  g.visible = false;                     // 首帧就位前先不画
  world.add(g);
  perchingDragonflies.push(g);
  return g;
}

/* 锚点所在的网格**现在画不画**：花瓣（MAT.lotus）与叶盘（MAT.lily）都受季节存在性通道
   管 visible（12f-season 的 SEASON_PRESENCE，阈值 p[key] > 0.03）。
   ⚠️ 必须逐级往上问——光团/实例挂在组下面，藏的可能是不带锚点的父组。 */
function anchorVisible(a){
  for (let o = a.object; o; o = o.parent) if (o.visible === false) return false;
  return true;
}
function pickPerchAnchor(excludeId){
  const cands = perchingAnchors.filter(a => a.kind !== 'flower' || a.instanceId !== excludeId);
  if (!cands.length) return null;
  /* 2026-11-10：优先停在**花**上。
     实测（outputs/_diag/perch-px-20261110.mjs，默认机位相机 (-20,17,32) fov46）：
     停在花上的那只 13~16px、正前方第一命中是自己；停在叶盘上的那只 0px —— 视线在 36.31m 处
     先撞上 35.93m 的另一片叶子，**整只被挡住**（叶盘贴水面 y≈0.15，俯角下必然被邻叶遮）。
     花有 1m 左右的花梗把落点抬出叶面，视线通畅。叶锚点保留作兜底：没有花可选时照样停叶。
     判据（>15px）一个字没动。
     ⚠️⚠️ 2026-11-10 同日补：优先停花必须**先过滤掉当前画不出来的锚点**。
       春/秋 lotusShow=0 ⇒ 花瓣网格被季节通道藏了，而 dragonflyShow 仍是 0.35（蜻蜓在飞）。
       不加这道过滤时"有花必停花"等于让两只蜻蜓 100% 悬在半空
       （实测 outputs/_diag/perch-season-20261110.mjs：春/秋两只 anchorMeshVisible=false；
        改前是 12 花 : 36 叶的随机，落花概率 25%，本次提交把它放大成了 100%）。
       过滤掉不可见的锚点后，春/秋自动落到仍可见的叶盘上。 */
  const shown = cands.filter(anchorVisible);
  const poolAll = shown.length ? shown : cands;        // 全都不可见时退回全集（冬/暴雨本就整组隐藏）
  const flowers = poolAll.filter(a => a.kind === 'flower');
  const pool = flowers.length ? flowers : poolAll;
  return pool[(perchRnd() * pool.length) | 0];
}
// 用实例几何当前矩阵求世界坐标锚点（停栖起点/终点都从这来）
/* ⚠️ local 已经是「InstancedMesh 局部（= makeAquatic 组）坐标」（addPerchingAnchor 里
   乘过 instanceMatrix），这里只需再乘一次 object.matrixWorld 就是世界坐标。 */
function anchorWorldPoint(anchor, out){
  return out.copy(anchor.local).applyMatrix4(anchor.object.matrixWorld);
}
export function updatePerchingDragonflies(dt, t, showOK){
  for (const g of perchingDragonflies){
    const s = g.userData.perch;
    g.visible = showOK;
    if (!showOK){
      // 冬/暴雨：与飞行蜻蜓同口径直接隐藏；重新出现时从停栖态重算，不残留半空位置
      s.mode = 'perch'; s.anchor = null; s.tPerch = 0;
      continue;
    }
    if (!s.anchor){
      s.anchor = pickPerchAnchor(s.lastFlowerId);
      if (!s.anchor){ g.visible = false; continue; }
      s.restYaw = perchRnd() * TAU;
      g.rotation.set(0, s.restYaw, 0);
    }
    if (s.mode === 'perch'){
      s.tPerch += dt;
      if (s.tPerch >= s.durPerch){
        s.next = pickPerchAnchor(s.anchor.kind === 'flower' ? s.anchor.instanceId : -1);
        if (s.next){
          const from = _perchV3.copy(g.position);
          const to = _perchV4;
          anchorWorldPoint(s.next, to);
          to.y += PERCH_LIFT;
          const lift = 0.9 + perchRnd() * 0.7;
          const ctrl1 = from.clone().lerp(to, 0.28); ctrl1.y += lift;
          const ctrl2 = from.clone().lerp(to, 0.72); ctrl2.y += lift * 0.85;
          s.curve = new THREE.CatmullRomCurve3([from.clone(), ctrl1, ctrl2, to.clone()]);
          s.curveLen = s.curve.getLength();
          s.mode = 'flight'; s.tFlight = 0;
          s.durFlight = 2 + perchRnd() * 2;                 // 2~4 秒
        } else {
          s.tPerch = 0;
        }
      }
    } else { // flight
      s.tFlight += dt;
      const u = Math.min(1, s.tFlight / s.durFlight);
      // ease-in-out：起飞缓加速、降落缓减速，弧线读作"掠过"而不是"弹道"
      const e = u * u * (3 - 2 * u);
      s.curve.getPointAt(e, g.position);
      const ahead = s.curve.getPointAt(Math.min(1, e + 0.02), _perchV5);
      g.rotation.y = Math.atan2(ahead.x - g.position.x, ahead.z - g.position.z);
      g.rotation.x = -Math.sin(u * Math.PI) * 0.18;         // 俯仰：起降机头姿态
      if (u >= 1){
        s.mode = 'perch';
        s.anchor = s.next; s.next = null;
        s.tPerch = 0;
        s.durPerch = 20 + perchRnd() * 15;                  // 20~35 秒
        s.lastFlowerId = s.anchor.kind === 'flower' ? s.anchor.instanceId : -1;
        g.rotation.x = 0;
        g.rotation.y = s.restYaw = perchRnd() * TAU;
      }
    }
    // 翅膀：停栖时慢速微振（偶发抖翅），飞行时全速
    s.wingT += dt * (s.mode === 'perch' ? 6 : 44);
    const wingAmp = s.mode === 'perch' ? 0.16 : 0.55;
    for (const w of g.userData.wings){
      w.rotation.z = w.userData.sx * Math.sin(s.wingT + w.userData.ph) * wingAmp;
    }
    /* 停栖：每帧从锚点**重新**算位置再叠风偏移。
       ⚠️ 原来是"锚点只在换锚时写一次，之后每帧 g.position.x += off.x" —— 偏移逐帧累加，
       一分钟能漂出 3 米，蜻蜓会自己走到岸上去。必须每帧回到锚点重算。 */
    if (s.mode === 'perch' && s.anchor){
      anchorWorldPoint(s.anchor, _perchV3);
      const off = perchWindOffset(_perchV3, s.anchor.kind, t);
      g.position.copy(_perchV3);
      g.position.y += PERCH_LIFT;
      g.position.x += off.x; g.position.z += off.z;
      g.rotation.set(0, s.restYaw, 0);
    }
  }
}
const _perchV3 = new THREE.Vector3(), _perchV4 = new THREE.Vector3(), _perchV5 = new THREE.Vector3();

// 荷花（Hyper3D 生成的荷花丛，池面散点）
/* ⚠️ 2026-09-22 晚（老黄 A+C 裁决）：摆放原走全局 rr/rnd，实测**每次刷新 12 株位置/朝向全漂移**
   （_rect-lotus-determinism.mjs：两次会话逐坐标比对全不同）—— 池面"白花苞时有时无"的根因。
   改本地流（固定种子）与加载时序解耦（makePeachTree 同法，§34）。
   ⚠️ 全局流**等量燃烧**：原每轮 rr,rnd,rr,rr 原顺序原参数消耗后弃用——
   全局流是一条有序流，多烧少烧都会让之后的莲蓬/水草/驳岸石/人物整体后移且不报错（§36.6）。 */
export const lotusSpots = [];
const LR = mulberry32(20260922);                     // 荷花专用流：种子固定，跨刷新确定
const lrr = (a, b) => a + LR() * (b - a);
/* ── 池边荷花：三轮沿革（谁再看这段代码先读这里）──
   ① 最初：AI 生成的 LotusPlant.glb ×12 株 —— 老黄近看三连："花瓣尖锐几何 /
      杆花歪斜拼接 / 暴雨里杆旋转变粗"。根因：GLB 是单网格+单贴图（1600 tri、
      native 高 1.918m、放大 2.0），花与叶全烘进几何，近看必穿帮。
      （"杆花歪斜"一半是我后来按实测花位硬插的补杆——那批杆在 0a41f69 前的版本里。）
   ② 2026-09-30 一轮：换成程序化大荷花（花瓣/花萼/杆）—— 老黄实测更糟四连：
      "荷花完全不像荷花""各种悬空、不认识的植物结构""睡莲又到草皮上"
      "居然没有荷叶了"（红框取证 + 隐藏实验定案，详见 06 的 makePondPads 注释）。
   ③ 2026-09-30 二轮：花/杆/萼整体撤下，只留叶盘并夹回池内 —— 池面干净了，
      但老黄随即判"荷花还是没有修好啊，之前有个版本有好多株树立的荷花，
      虽然有点假但是至少能看" ⇒ 用户要的是**树立在水面的荷花**（有杆有花挺出叶面），
      程序化那套给不了，纯叶盘又太空。
   ④ 2026-09-30 三轮（现行）：**GLB 荷花丛原样回归**（不补杆 —— "杆花歪斜"里那批
      补杆才是歪斜主因；"杆旋转变粗"也只在补的棱柱杆上，丛自带的茎没这毛病），
      同时保留 makePondPads 的叶盘（归池 + 提亮）与"近看穿帮"的已知取舍 ——
      用户原话："有点假但是至少能看"。 */
/* ── ⑤ 2026-09-30 四轮（同日）：杆必须补回来 ──
   GLB 回归当天老黄即反馈："荷花和荷叶都回来了，但是没有杆啊，荷花都浮在空中"
   —— 定案 ④ 的判断错了：**这套 GLB 的几何里根本没有茎**（花与叶分别烘进网格，
   0~1.7m 之间是空的），④ 以为"丛自带的茎没毛病"，实际一株都没有。所以从
   "池边荷花"存在起，杆一直是**补的**；老黄记忆里"能看"的那版 = GLB 丛 + 这批杆。
   补法沿用定案前的原方案（那版唯一被抱怨过的是 6 棱杆被风摆时"旋转变粗"，
   已在 0a41f69 附近改成 12 棱）：
     · 落点中心、竖直向上 —— 花烘在丛顶中心带，杆顶探进花簇即"托住"；
     · 高度 = GLB_LOTUS_STEM_H × s × rr —— 顶到"花底 ≈ 1.748×s"之上（见
       wind-audit 的杆高判据：常量必须覆盖花位下限，否则花悬空 —— 就是这次的病）；
     · 材质 MAT.lily（tip 风摆 5cm 硬顶），与 GLB 丛注入的风参数完全一致
       （12-env 的 seasonGLB.LotusPlant 注入同为 amp 0.030/tip/maxDisp 0.05）
       ⇒ 杆与花同频摆，杆顶不会从花心里脱出来。 */
/* 杆高系数独立成常量：杆在 mergeStatics 里被合并后**名字就丢了**，
   wind-audit.mjs 无法再从场景反查杆的顶点高度 —— 只能断言这个设计常量。 */
export const GLB_LOTUS_STEM_H = 1.78;

/* ⚠️⚠️ 金刚鹦鹉（Macaw.glb）不走 placeAssets —— 自己 holder，原因是**材质**：
   Rodin 生成的 GLB 里 metallicFactor=1（金属度拉满），而本场景低档位没有强环境反射
   ⇒ 全金属材质渲染成**黑块**（实测：假山顶只看到一个小黑点，glb-inspect.mjs 确认
   贴图/网格/19818 三角形都齐全，就是材质不对）。
   placeAssets 的第四参 overrideMat 会**整体替换材质**、连贴图一起丢，也不能用。
   ⇒ loadAssetOnce + 自建 holder，在回调里把 metalness/roughness 压到合理区间：
   保留一点金属微光、让漫反射主导，颜色回到贴图本色。
   size 按真实金刚鹦鹉体长 ~0.85m **放大到 1.1m** —— 实测 0.85m 在池边（10m 外）
   只有 ~10px 红点，达不到老黄要的"更显眼"（园林是氛围场景，尺寸略夸张可接受）。
   ⚠️ 落点见下方 MACAW_SPOTS（历届重选史都在注释里；2026-10-14 起 ③ 在西假山顶、①② 留东假山顶 —— 两座真山之间才飞得出"换峰"）；
   它与石上小鸟的落点（ROCK_SPOTS，山顶）已完全分离，不再需要"让开 0.7m"的偏移
   ——那条偏移是为避免鹦鹉挡住小鸟"脚底贴石面"的射线判定，新落点天然不重叠。 */
/* ⚠️⚠️ 第十轮重选落点（老黄："你把鹦鹉移到这个假山的顶部，顺便说一下，我只看到了
   2 只鹦鹉"）。诊断（outputs/_diag/macaw-vis-map.mjs，东假山 0.35m 网格射线实测）：
   旧三点 (9.0,4.68,16.75)/(9.25,4.47,16.5)/(8.25,3.87,16.5) 都在**山顶西侧背坡**：
   从池边（老黄平时站的地方）与默认机位看过去，山体本身把它们全挡了 ⇒ 默认机位
   一只都看不见，他自己转视角才看到 2 只（第三只被石体遮住）。
   新落点取**北坡（朝池子那一侧）的肩部** —— 那里被池北/池中桥/池东北三个锚点
   同时直视可见（实测 seenBy=3），高度 y≈3.8~3.9（山顶以下但在视线之上）。
   ⚠️ 第三只曾放在 (8.30,3.87,16.40)，距石上小鸟 #2 的落点 (8.25,3.87,16.50)
   只有 **0.11m** —— 鹦鹉的脚挡住了 birds-guard "小鸟脚底贴石面"那条判据的上打射线
   （实测 gap −0.27，门禁当场报红）。现沿坡面移到 (7.75,3.86,16.60)，与最近小鸟
   拉开 0.52m，射线不再命中鹦鹉（birds-guard 复跑 15/15）。
   ⚠️ 池西北/西岸两个方向被山挡是几何必然（山就在那儿），不强求。 */
/* ⚠️⚠️ 第十一轮：老黄"你把鹦鹉移到这个假山的顶部"（他指的是东假山）。
   上一轮的三点（北坡肩部 y≈3.8）虽然"从池边三锚点直视可见"是对的，但按字面
   要求还差着"顶部"——东假山真峰顶在 y≈5.0~5.2。
   ⚠️⚠️ **复核落点高度时必须把鹦鹉自身网格排除在射线之外**（macaw-vis-map 的教训）：
   它从空中往下打第一个命中就取 y，射线先打到鹦鹉自己的身体 ⇒ 报出的"石面 4.58"
   其实是鹦鹉腰高。真正石面要另跑一遍排除 metalness=0.25 的探针
   （outputs/_diag/macaw-gap.mjs）——真值是 3.88/3.79/3.82（与当前落点一致、
   gap=0，站得没问题）。
   重排后的分布（真实石面高，脚底 gap=0 由 macaw-gap 复核）：
     ① (9.70, 3.88, 14.65) 北坡肩 —— **五个池边锚点全部直视可见**（seenBy=5，
        全场唯一），是"任何角度都看得到一只"的保底；
     ②③ (10.05, 5.19, 11.85) / (10.75, 5.02, 11.85) 山脊北端岩尖 —— y 5.19/5.02
        都在山体最高点 5.09 上下 ⇒ 读作"站在假山顶上"，两只有 0.72m 高差不重叠。
        ⚠️ 这两只被池东北锚点直视可见（池北/桥方向的视线从 z=8→11.85 不经过山心
        z=16，几何上不被山挡）；若真机位下读作被挡，退回 ② (10.4, 5.10, 11.85)
        或整体降回北坡三点即可（改这一行就够）。
   ⚠️ 与石上小鸟的间距：最近的小鸟 #2 (9.25, 4.47, 16.50) 距峰顶第二只 4.7m，
   距北坡那只 2.2m —— 都远大于 0.6m 的安全线（0.11m 时曾让 birds-guard
   "小鸟脚底贴石面"的上打射线被鹦鹉脚挡住、报假红 gap −0.27）。 */
/* ⚠️⚠️ 2026-10-20 重排（老黄实拍："两座假山的顶上都会发生两只鹦鹉重叠成一只"）。
   —— 真因有**两个**，不是一个：
   ① **落点太近**：旧 ①(9.2,6.20,15.7) 与 ②(9.97,6.114,16.17) 世界上只差 0.9m，
      而且**几乎正对视线方向** ⇒ 投到默认机位上只差 **27px**（鹦鹉 1.1m 体长在
      默认机位约 46~60px 宽）⇒ 两只糊成一只"双头鹦鹉"。
      ⇒ 教训（第十五轮已写过、这轮又踩）：**峰顶选点要按屏幕间距筛，不能按世界间距** ——
        世界里沿视线方向的那一段，投到画面上等于 0。
   ② **飞到别人已经占着的落点**：换峰飞行的候选过滤只排除了"自己脚下那点"，
      没排除**别的鸟已经站着的那点** ⇒ 一只鸟飞到西峰、另一只正好在西峰 ⇒ 两只完全重叠。
      症状正是"两座假山的顶上都会重叠成一只"（东峰是 ①② 挨太近，西峰是飞过去叠上）。
   —— 本轮的解法：
      · 落点集从 3 个扩到 **4 个**（3 只鸟 + 1 个空位 ⇒ 换峰飞行永远有地方可去；
        这也是"飞到已占位置"能发生的根因：3 点 3 鸟，飞行=换座=必然重叠）。
      · 四个落点**两两屏幕间距 ≥75px**（默认机位 1400×800 实测投影）：
        ①(1202,418) ②(1101,397) ③(840,543) ④(794,605)；
        ①↔② 105px、③↔④ 77px、跨山 ≥360px。
      · 落点高度全部**探针实测**（下打射线取石面顶，probe/_tmp-macaw-spots.mjs，
        0.2m 网格扫两座山 + 投影筛屏距），不是手填。
   ⚠️ 旧落点史（东①② / 西③ 的历次重选理由）见上方注释，保留备查。 */
export const swimTurtles = [];
/* ── 预抽（2026-09-23 · T0）：同 makeKoiGroup 的理由 —— 这 4×2 次 rr() 不能留在异步回调里。
   泳龟在 `loadAssetOnce` 的 onLoad 里抽流，等于让"Turtle.glb 何时加载完"决定全局流的位置，
   而柳/竹/立峰是延迟批（首帧后才跑）⇒ 其后所有抽样整体漂移、不报错。
   顺序与原回调逐条一致：t → speed → jitter → phase。 */
export const SWIM_TURTLE_DRAW = [];

/* ══ 池中水禽：绿头鸭 ×2 + 鸳鸯 ×2（2026-10-04）══════════════════════════════
   与泳龟同一套做法（同轨道、每帧推进、挂 world、**进折射层**），两处**刻意不同**：
     ① **不 spawnRipple** —— 每只挂一个**常驻小尾涡圈**（几何随鸭平移），不占涟漪池配额。
        理由见 07-ground makeDuckGeo 头注释：水面涟漪额度是用户拍板过的 ≈30 次/分
        （锦鲤链 + 泳龟链各有一条门禁水位），水禽再挂第三条链会把水面推回"机关水车"。
     ② **独立种子流 duckRnd** —— 位置/速度全由私有 mulberry32 抽，一次全局流都不碰
        （铁律 1：鸭子若吃全局流，其后全园布局整体前移且**不报错**）。
   ⚠️⚠️ 折射层（2026-10-04 返工，这条是**被门禁抓出来的**）：
      第一版**不进层**，理由是"鸭浮在水上，写进去会让它从折射贴图里冒出来"。
      那是错的 —— refract-coverage 判据 ②（反扫"池内越水面的几何没打标记"）一跑就报：
      `duckBody 下探水面 0.26m 却不在层里`。鸭吃水约体高一半 ⇒ **它是半浸物**，
      按本项目自己的口径（"任何'半浸在水里却忘了打标记'的几何，都会在水面处被齐刷刷切断"）
      就该进层。不进层的实际效果不是"更干净"，而是
      **透过水面看到的不是鸭肚皮、而是池底**（水面是半透的，鱼正是这样被看见的）。
      "会冒出来"那条担心只对**出水部分**成立；而鸭出水部分由主通道完整绘制、自己占住那些像素，
      与汀步石那次的实测结论（进层只把俯视顶面写进池底贴图、画面变化在噪声内）是同一回事。
      ⚠️ 只给**本体**打标记，尾涡圈不打：环躺在 +0.014m，是**水面上的贴花**，
         写进"水下贴图"才是真错。
   ⚠️ 与小鸟/泳龟同口径不投影（castShadow=false）：移动投射物会在静态阴影盒里留下
      "冻结在半路的影子"，比没有影子更假。
   ⚠️ 四套羽色 = 四份几何（见 07-ground DUCK_PAL），不共用 —— 绿头/栗胸/橙帆羽/蓝翼镜
   （2026-10-05 起识别色从"白颈环"移到"背棱"：那圈白在俯视下读成了"白领"，鸭子被当成人，
      详见 07-ground DUCK_SCALE 上方）
      正是"一眼认出是什么鸟"的主体。 */
export const swimDucks = [];
/* ⚠️⚠️ 2026-10-05 **整层下线**（老黄："去掉池子里的鸳鸯"）。
   一次性把整层水禽（绿头鸭 ♂♀ + 鸳鸯 ♂♀）都撤了：它们在同一机位只有 12~14px，
   分辨不出种类、只读作"池子里几个点"，与草皮/假山小鸟是同一批量级。
   代码全保留（下面轨道 / 羽色 / 尾涡圈 / 折射层标记一字未动），恢复 = DUCK_ON 置 true。 */
const DUCK_ON = false;
export const DUCK_KIND = DUCK_ON ? ['mallardM', 'mallardF', 'mandarinM', 'mandarinF'] : [];
const duckRnd = mulberry32(20261006);
export const DUCK_DRAW = DUCK_KIND.map(() => ({
  t:       duckRnd() * TAU,
  /* 比泳龟（0.03~0.07 rad/s）更慢：鸭子是"浮着沲"而不是"游"。
     最慢的轨道 半轴 ~1.9~3.1 ⇒ 一圈约 4~8 分钟，是园林该有的悠闲。 */
  speed:   0.020 + duckRnd() * 0.022,
  jitter:  0.94 + duckRnd() * 0.06,
  phase:   duckRnd() * TAU,
  yawOff:  (duckRnd() - 0.5) * 0.6,
}));
/* 用哪条轨道。**不是随手 i % 7** —— 默认机位到 7 条椭圆的距离实测差得很远
   （最近的中位 36.4m，最远的 44.1m ≈ 屏幕上小三成）。第一版按顺序取 o0~o3，
   其中 o1 中位 **44.1m**，是全场最远的一只，还正好被桥挡住（探测：视线在
   40.4m 处撞 mergedStatic，鸭子 45.6m ⇒ 整只不可见）。
   ⇒ 取中位距离最短的四条：[o0 36.8m, o6 39.7m, o2 40.3m, o3 36.4m]。
   （距离表见 outputs/_diag/ducks-read.mjs 的"轨道体检"段；改轨道不动随机流，铁律 1 安全。） */
export const DUCK_ORBITS = [0, 6, 2, 3];
export { LR as LOTUS_RNG, lrr as AQUATIC_LRR };   // 通用短名只以带前缀的别名转出（见文件头说明）
