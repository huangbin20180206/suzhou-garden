// 14a-props-craft.js — 园林陈设的几何工厂（后半）：⑤ 香炉 / ⑥ 竹帘（卷放状态机 + 造帘）/ ⑦ 文房 / ⑧ 卷轴挂画 / ⑨ 古井 / ⑨b 取水木桶 / ⑨c 井上辘轳 / ⑩ 花街铺地
//   （2026-12-18 硬化批十六，从 14-props.js 原样搬出：原 L582–1130 共 549 行原文逐字节未改 + 原 L21–25 的私有抖动流 5 行。）
//
// 为什么整簇搬：这一半全是「纯几何工厂 + 竹帘的一只小状态机（cur/target 缓动）」—— 只吃 THREE / mergeGeometries / mesh / box / MAT / groundHeight
//   与私有抖动流 jr·TAU3，不碰落点表（PROP_SPOTS / SEAT_SPOTS / QIN_LOW / GO_PIECE_MESHES / STOOL_PROF）也不碰组装（buildProps）。
// ⚠️ 私有抖动流：`PR = mulberry32(20261005)` 与 `jr` 是**有状态闭包**，全模块只此一份 —— 留在 14-props 的 makeStoneTableSet /
//   makeFlowerStand / makeWaterVat 与搬来的 makeCenser / makeBambooBlind / makeFlowerLane 都走同一个 jr；调用次数与顺序一位不动。
//   `const jr` / `const TAU3` 只为让 14-props 经门面拿回同一绑定而补了 export（PR 仍私有）：留在 14-props 的 makeFlowerStand 也吃 TAU3，两边共用这一处定义。
// 依赖方向：14a-props-craft → vendor / 03-factory / 01-materials / 05-water / 00-config；**不反向 import 14-props**（无环）。
// 调用方一律仍从 ./14-props.js 取（08-assemble / 08b-figures / 11-loop / 16-actors / 16e-actor-defs / 探针动态 import）。
import { THREE, mergeGeometries } from '../vendor.js';
import { mesh, box, mergeIndexedParts, latheProfile } from './03-factory.js';
import { MAT } from './01-materials.js';
import { groundHeight } from './05-water.js';
import { mulberry32 } from './00-config.js';

/* 批次七：近景小件古典工艺开关（逃生口 ?propcraft=legacy 退回旧简模）。 */
export const PROP_CRAFT_HI = !/[?&]propcraft=legacy(?:&|$)/.test(typeof location !== 'undefined' ? location.search : '');

/* ── 批次七：零随机纯几何工厂（香炉 / 石桌 / 棋钵 / 茶具 / 荷花缸 / 古井 / 木桶 / 辘轳）──
   所有 LatheGeometry 轮廓均遵循：外壁自下而上（+r）、沿口向内（+y）、内壁自上而下（-r）、底面向内（+y）。 */
function makeCenserPlinthGeo(){
  const t1 = new THREE.CylinderGeometry(0.300, 0.315, 0.045, 8); t1.translate(0, 0.0225, 0);
  const t2 = new THREE.CylinderGeometry(0.255, 0.300, 0.043, 8); t2.translate(0, 0.0665, 0);
  const t3 = new THREE.CylinderGeometry(0.205, 0.210, 0.044, 8); t3.translate(0, 0.1100, 0);
  const t4 = new THREE.CylinderGeometry(0.250, 0.205, 0.028, 8); t4.translate(0, 0.1460, 0);
  const t5 = new THREE.CylinderGeometry(0.245, 0.250, 0.020, 8); t5.translate(0, 0.1700, 0);
  return mergeIndexedParts([t1, t2, t3, t4, t5]);
}
function makeCenserLegGeo(){
  return latheProfile([
    [0.000, -0.070], [0.038, -0.070], [0.036, -0.056], [0.025, -0.035],
    [0.023, -0.008], [0.031,  0.015], [0.035,  0.035], [0.032,  0.055],
    [0.028,  0.070], [0.000,  0.070],
  ], 14);
}
function makeCenserEarGeo(){
  /* 冲耳（XY 平面圆弧环 + 双根模塑承座），绕中轴外倾抬高置于盖沿外侧上方，±Z 正背面均可见清晰弯月镂空 */
  const loop = new THREE.TorusGeometry(0.046, 0.012, 10, 20, Math.PI * 1.12);
  loop.rotateZ(-0.06 * Math.PI);
  const cL = new THREE.CylinderGeometry(0.014, 0.018, 0.042, 10); cL.translate(-0.045, -0.016, 0);
  const cR = new THREE.CylinderGeometry(0.014, 0.018, 0.042, 10); cR.translate(0.045, -0.016, 0);
  return mergeIndexedParts([loop, cL, cR]);
}
function makeCenserLidGeo(){
  return latheProfile([
    [0.000, 0.000], [0.268, 0.000], [0.268, 0.016], [0.250, 0.028],
    [0.232, 0.042], [0.198, 0.068], [0.150, 0.095], [0.092, 0.112], [0.056, 0.118],
    [0.064, 0.124], [0.046, 0.132], [0.062, 0.145],
    [0.054, 0.158], [0.038, 0.175], [0.018, 0.191], [0.000, 0.198],
  ], 32);
}
export function makeStoneTableGeos(){
  const base = latheProfile([
    [0.000, 0.000], [0.410, 0.000], [0.410, 0.035], [0.390, 0.052],
    [0.340, 0.072], [0.320, 0.098], [0.280, 0.125], [0.000, 0.125],
  ], 28);
  const ped = latheProfile([
    [0.000, 0.120], [0.255, 0.120], [0.240, 0.155], [0.190, 0.215],
    [0.145, 0.320], [0.152, 0.435], [0.175, 0.485], [0.160, 0.515],
    [0.188, 0.560], [0.245, 0.625], [0.000, 0.625],
  ], 28);
  const top = latheProfile([
    [0.000, 0.620], [0.580, 0.620], [0.605, 0.635], [0.625, 0.658],
    [0.625, 0.708], [0.610, 0.720], [0.000, 0.720],
  ], 36);
  const apron = latheProfile([
    [0.605, 0.608], [0.638, 0.608], [0.642, 0.622], [0.636, 0.642],
    [0.616, 0.652], [0.605, 0.652],
  ], 36);
  return { base, ped, top, apron };
}
export function makeGoBowlGeos(){
  const bowl = latheProfile([
    [0.000, -0.031], [0.052, -0.031], [0.056, -0.025], [0.068, -0.012],
    [0.074,  0.004], [0.073,  0.019], [0.068,  0.031], [0.060,  0.031],
    [0.058,  0.022], [0.058,  0.004], [0.000,  0.004],
  ], 24);
  const lid = latheProfile([
    [0.000, -0.007], [0.072, -0.007], [0.076, -0.002], [0.074,  0.005],
    [0.056,  0.011], [0.024,  0.013], [0.014,  0.016], [0.000,  0.018],
  ], 24);
  return { bowl, lid };
}
export function makeTeaSetGeos(){
  const body = latheProfile([
    [0.000, -0.070], [0.052, -0.070], [0.055, -0.060], [0.074, -0.036],
    [0.086, -0.004], [0.082,  0.028], [0.062,  0.050], [0.038,  0.060],
    [0.036,  0.068], [0.039,  0.071], [0.030,  0.079], [0.012,  0.084],
    [0.013,  0.089], [0.000,  0.092],
  ], 24);
  const spout = new THREE.CylinderGeometry(0.010, 0.021, 0.105, 14);
  spout.rotateZ(Math.PI / 2 - 0.48);
  spout.translate(-0.088, 0.022, 0);
  const handle = new THREE.TorusGeometry(0.044, 0.009, 10, 18, Math.PI * 1.15);
  handle.rotateZ(-Math.PI * 0.58);
  handle.translate(0.076, 0.012, 0);
  const cup = latheProfile([
    [0.000, -0.024], [0.024, -0.024], [0.026, -0.018], [0.036, -0.004],
    [0.042,  0.014], [0.044,  0.024], [0.040,  0.024], [0.038,  0.014],
    [0.032, -0.004], [0.022, -0.016], [0.000, -0.016],
  ], 20);
  const saucer = latheProfile([
    [0.000, -0.004], [0.044, -0.004], [0.056,  0.001], [0.060,  0.008],
    [0.057,  0.009], [0.053,  0.004], [0.040,  0.002], [0.000,  0.002],
  ], 20);
  return { pot: mergeIndexedParts([body, spout, handle]), cup, saucer };
}
export function makeWaterVatGeos(){
  const body = latheProfile([
    [0.000, 0.000], [0.220, 0.000], [0.285, 0.035], [0.365, 0.115],
    [0.425, 0.255], [0.445, 0.395], [0.438, 0.465], [0.430, 0.482],
    [0.436, 0.496], [0.430, 0.512], [0.424, 0.558], [0.456, 0.598],
    [0.475, 0.614], [0.468, 0.620], [0.444, 0.620], [0.420, 0.602],
    [0.408, 0.555], [0.408, 0.480], [0.000, 0.480],
  ], 36);
  const outer = box(0.056, 0.096, 0.012);
  const inner = box(0.036, 0.066, 0.020);
  return { body, stud: mergeIndexedParts([outer, inner]) };
}

/* 私有抖动流：只用于"同一件陈设内部的细微不齐"（凳子方位微差、盆景枝叶错落）。
   用固定种子 ⇒ 每次刷新完全一致，且不消耗全局流。 */
const PR = mulberry32(20261005);
export const jr = (a) => (PR() - 0.5) * 2 * a;
export const TAU3 = Math.PI * 2 / 3;                 // 三弯腿的均分角（14-props 侧 makeFlowerStand 也用 → 经门面 import 回去）

/* ══════════════════════════════════════════════════════════════
   ⑤ 香炉（堂前中轴）
   ══════════════════════════════════════════════════════════════
   三足鼎式：石座 + 三足 + 炉身（口沿外撇）+ 双耳 + 鼎盖（带宝顶）。
   落点在堂前中轴地上，与匾额/对联成一条礼仪轴。 */
export function makeCenser(x, z, yaw = 0){
  const g = new THREE.Group();
  const y = groundHeight(x, z);
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  /* ⚠️ 石座必须**深色 + 矮**：原先是一截 0.30 高的 MAT.stone（0xB2B0A6，浅）圆柱，
     近景里就是"一根又亮又高的白墩子"，比上面那只铜炉还抢眼（2026-10-04 复核）。
     改成 stoneDark 的三叠束腰石座（总高 0.18）；座顶 0.18 ⇒ 三足站上去、bodyY 随之 0.30。 */
  if (PROP_CRAFT_HI){
    g.add(mesh(makeCenserPlinthGeo(), MAT.stoneDark, { name:'propCenserPed' }));
  } else {
    const pedLow = mesh(new THREE.CylinderGeometry(0.25, 0.31, 0.09, 8), MAT.stoneDark, { name:'propCenserPedLow' });
    pedLow.position.y = 0.045; g.add(pedLow);
    const pedWaist = mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.05, 8), MAT.stoneDark, { name:'propCenserPedWaist', cast:false });
    pedWaist.position.y = 0.115; g.add(pedWaist);
    const pedTop = mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.04, 8), MAT.stoneDark, { name:'propCenserPedTop', cast:false });
    pedTop.position.y = 0.16; g.add(pedTop);
  }

  /* bodyY 0.30 = 座顶 0.18 + 足高 0.14 − 0.02 重叠 ⇒ 足踩座、身坐足，中间不留缝 */
  const bodyY = 0.30;
  const bodyPts = PROP_CRAFT_HI
    ? [[0.000, 0.000], [0.132, 0.012], [0.194, 0.082], [0.218, 0.175],
       [0.228, 0.198], [0.220, 0.216], [0.222, 0.300], [0.232, 0.355],
       [0.268, 0.392], [0.268, 0.408], [0.242, 0.408], [0.216, 0.365], [0.000, 0.365]]
    : [[0.02, 0.00], [0.13, 0.01], [0.19, 0.08], [0.215, 0.19],
       [0.22, 0.30], [0.23, 0.36], [0.265, 0.40]];
  const body = mesh(latheProfile(bodyPts, PROP_CRAFT_HI ? 32 : 20), MAT.bronze, { name:'propCenserBody' });
  body.position.y = bodyY; g.add(body);
  /* 三足：向外微撇（旧简模圆柱 / 批次七三弯兽蹄足）。足高 0.14、中心 0.25 ⇒ 跨 0.18~0.32 */
  const legGeo = PROP_CRAFT_HI ? makeCenserLegGeo() : new THREE.CylinderGeometry(0.026, 0.034, 0.14, 8);
  for (let i = 0; i < 3; i++){
    const a = 0.5 + i * TAU3;
    const leg = mesh(legGeo, MAT.bronze, { name:'propCenserLeg' });
    leg.position.set(Math.cos(a) * 0.135, 0.25, Math.sin(a) * 0.135);
    leg.rotation.set(Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12);
    g.add(leg);
  }
  /* 双耳：批次七为镂空冲耳（面向堂前中轴 ±Z），旧版为方片 */
  const earGeo = PROP_CRAFT_HI ? makeCenserEarGeo() : box(0.028, 0.10, 0.062);
  for (const sx of [-1, 1]){
    const ear = mesh(earGeo, MAT.bronze, { name:'propCenserEar', cast:false });
    if (PROP_CRAFT_HI){
      ear.position.set(sx * 0.252, bodyY + 0.432, 0);
      ear.rotation.z = -sx * 0.24;
    } else {
      ear.position.set(sx * 0.20, bodyY + 0.445, 0);
      ear.rotation.z = -sx * 0.14;
    }
    g.add(ear);
  }
  /* 鼎盖 + 宝顶（总高 0.30 + 0.405 + 0.198 = 0.903 < 登记 top 0.92） */
  if (PROP_CRAFT_HI){
    const lid = mesh(makeCenserLidGeo(), MAT.bronze, { name:'propCenserLid' });
    lid.position.y = bodyY + 0.405; g.add(lid);
  } else {
    const lid = mesh(new THREE.CylinderGeometry(0.255, 0.268, 0.030, 20), MAT.bronze, { name:'propCenserLid' });
    lid.position.y = bodyY + 0.415; g.add(lid);
    const dome = mesh(new THREE.SphereGeometry(0.195, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.bronze, { name:'propCenserDome', cast:false });
    dome.scale.set(1, 0.62, 1);
    dome.position.y = bodyY + 0.428; g.add(dome);
    const knob = mesh(new THREE.SphereGeometry(0.045, 10, 8), MAT.bronze, { name:'propCenserKnob', cast:false });
    knob.position.y = bodyY + 0.565; g.add(knob);
  }
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑥ 竹帘（水榭 / 游廊檐下；夏季挂、冬撤）
   ══════════════════════════════════════════════════════════════
   局部坐标约定：帘面在 XY 平面内、法线朝 +Z；组按 yaw 转向。
   ⚠️ 季节显隐走 12-env 的 SEASON_PRESENCE（键 `blindShow`）—— 帘子的材质必须
   是**共享**的 MAT.bambooBlind，克隆一份就进不了登记表、冬天收不掉
   （莲子/莲蓬踩过三次的老坑，这是第四次重申）。
   帘用**竹篾条**排出来而不是一块平板贴图：条与条之间的缝在侧光下自成明暗，
   近看才像"帘"；条宽 0.042、间距 0.055（远看读成横条纹，近看是一条条竹篾）。 */
/* ── 竹帘升降（2026-10-05 · 老黄："右侧亭子里加的帘子…挡住了里面的人和景，
   是不是加一个帘子可以升起和放下的按钮或者其它什么方式就更加人性化了"）──
   ⚠️ 卷起**不是隐藏**：帘条子组按 Y 缩放（帘条本来就纵向通长，缩放即"变短"），
   底部那捆**卷捆**跟着贴到剩余帘尾 —— 读作"卷上去了"，而不是"消失了"。
   ⚠️ 卷捆是绕 Z 转 90° 放倒的圆柱（轴向 = 世界 X），所以"加粗"只能缩放它的
   **局部 X/Z**，缩放局部 Y 会把帘子卷成一根超出两侧的长棍。 */
const BLINDS = [];                            // { slats, roll, full }
/* 帘子的卷放状态：cur = 画面上实际的位置，target = 目标（0 全垂 / 1 卷起）。
   ── 默认**卷起**（2026-10-05 用户指着水榭那张截图："帘子挡住了里面的人和景"）──
   进页面先看见亭内，要遮阳再按 C / 点「放帘」。
   ⚠️ 默认值必须同时写进 cur：updateBlinds() 在 |target − cur| < 1e-3 时直接 return，
   只设 target 会出现"状态是卷起、画面上却垂着"的假象 —— 所以建帘时必须按 cur 摆一次。 */
const BLIND_ROLL0 = 1;
const _roll = { cur: BLIND_ROLL0, target: BLIND_ROLL0 };
export function setBlindsRoll(r){ _roll.target = Math.max(0, Math.min(1, r)); }
export function toggleBlinds(){
  _roll.target = _roll.target > 0.5 ? 0 : 1;
  return _roll.target > 0.5;
}
export function blindsRolled(){ return _roll.target > 0.5; }
export function blindsRoll(){ return +_roll.cur.toFixed(3); }
/* 把一幅帘摆到卷起程度 r（0 全垂、1 卷到剩一成）。几何上的取舍见上面那段注释。 */
function poseBlind(b, r){
  const sy = 1 - r * 0.90;                    // 只卷到剩一成：全收起会读成"帘子拆了"
  b.slats.scale.y = sy;
  b.roll.position.y = -b.full * sy + 0.02;
  const k = 1 + r * 1.1;
  b.roll.scale.set(k, 1, k);
}
export function updateBlinds(dt){
  const d = _roll.target - _roll.cur;
  if (Math.abs(d) < 1e-3) return;
  _roll.cur += d * Math.min(1, dt * 4.5);
  for (const b of BLINDS) poseBlind(b, _roll.cur);
}

export function makeBambooBlind(len, drop, { yaw = 0, rolled = 0.25 } = {}){
  const g = new THREE.Group();
  g.rotation.y = yaw;
  const n = Math.max(3, Math.round(len / 0.055));
  const full = drop * (1 - rolled * 0.5);     // 帘条通长（Y 缩放的基准）
  /* ⚠️⚠️ 帘条必须**先合并成一个几何**再建网格，而且必须 noMerge。
      本轮实测踩到的坑：43 根独立 Mesh ×5 幅 = 215 个网格，全被 mergeStatics
      并进静态大网（按名字一颗都找不到）⇒ 帘子的世界矩阵被烘死，升降**静默失效**
      （窗口里看不出任何异常，只是"按钮按了没反应"）。
      合并成 1 个网格 + noMerge = 每幅帘多 1 个 draw call（5 幅共 +5），换"真的能卷"。 */
  const slatGeos = [];
  for (let i = 0; i < n; i++){
    const x = -len / 2 + (i + 0.5) * (len / n);
    const gg = box(len / n * 0.80, full, 0.014);
    gg.translate(x, -full / 2, jr(0.006));
    slatGeos.push(gg);
  }
  const slats = mesh(mergeGeometries(slatGeos, false), MAT.bambooBlind, { name:'propBlindSlats', cast:false });
  slats.userData.noMerge = true;              // 要能卷 ⇒ 绝不进静态合并
  g.add(slats);
  /* 上轴（挂帘的横杆）+ 两端轴头 —— 这两件不参与升降，照旧交给 mergeStatics 省 draw call */
  const rod = mesh(new THREE.CylinderGeometry(0.028, 0.028, len + 0.12, 10), MAT.woodDark, { name:'propBlindRod' });
  rod.rotation.z = Math.PI / 2;
  rod.position.y = 0.02; g.add(rod);
  for (const sx of [-1, 1]){
    const cap = mesh(new THREE.SphereGeometry(0.040, 8, 6), MAT.wood, { name:'propBlindRodCap', cast:false });
    cap.position.set(sx * (len / 2 + 0.06), 0.02, 0); g.add(cap);
  }
  /* 卷起的那一捆（帘底）：把"可以卷、现在是垂下的"这件事说清楚；
     它要跟着帘尾走 ⇒ 同样 noMerge。 */
  const roll = mesh(new THREE.CylinderGeometry(0.055, 0.055, len, 10), MAT.bambooBlind, { name:'propBlindRoll', cast:false });
  roll.rotation.z = Math.PI / 2;
  roll.position.y = -full + 0.02;
  roll.userData.noMerge = true;
  g.add(roll);
  const b = { slats, roll, full };
  poseBlind(b, _roll.cur);                    // 建帘即按当前状态摆好（默认卷起，见 _roll 注释）
  BLINDS.push(b);
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑦ 文房（笔筒 / 笔架 / 砚 / 卷 + 笔）—— 摆在堂内**已有的**条案上
   ══════════════════════════════════════════════════════════════
   ⚠️ 条案是 04-buildings 里早就有的（altarTable，顶面 y=2.24、2.4×0.52）；
   本函数只做"案上的那几件"，y 由调用方给（= 案面高度），不吃 groundHeight。
   ⚠️ 2026-10-04 复核：原先那版（笔架 + 3 支横笔 + 砚 + 两轴粗瓷卷）在近景里只剩
   "两块白片"—— 粗瓷书卷半径 0.030（= 直径 6cm，比真卷粗一倍）读成白板，笔架又太小。
   现在把**笔筒**做成主角：一支青瓷筒 + 4 支笔头朝上的立笔。立笔的剪影（细杆 + 上端
   一个深色笔头）是"文房"最好认的信号，比任何平放的东西都强。 */
export function makeStationery(x, y, z, yaw = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  /* ① 笔筒 + 4 支立笔（笔头朝上）。⛔ 不做成一排插满 —— 4 支正好：再多就糊成一丛。 */
  const potH = 0.15;
  const pot = mesh(new THREE.CylinderGeometry(0.058, 0.050, potH, 14), MAT.celadon, { name:'propBrushPot', cast:false });
  pot.position.set(-0.40, potH / 2, 0.02); g.add(pot);
  const potRim = mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 14), MAT.celadon, { name:'propBrushPotRim', cast:false });
  potRim.position.set(-0.40, potH, 0.02); g.add(potRim);
  const LEAN = 0.17, shaftH = 0.235;         // 倾角越小越"立"，0.17rad ≈ 10°
  for (let k = 0; k < 4; k++){
    const ba = 0.6 + k * 1.5;
    const dx = Math.sin(LEAN) * Math.cos(ba), dz = Math.sin(LEAN) * Math.sin(ba);
    /* 立笔：轴心 = 筒口 + 沿倾斜方向推半个杆长。
       rotation.z 管 +X 倾、rotation.x 管 +Z 倾（XYZ 序下小角度的近似，够用）。 */
    const bx = -0.40 + 0.028 * Math.cos(ba), bz = 0.02 + 0.028 * Math.sin(ba);
    const shaft = mesh(new THREE.CylinderGeometry(0.0068, 0.0068, shaftH, 6), MAT.wood, { name:'propBrushStand', cast:false });
    shaft.position.set(bx + dx * shaftH / 2, potH + Math.cos(LEAN) * shaftH / 2 - 0.05, bz + dz * shaftH / 2);
    shaft.rotation.set(dz, 0, -dx);
    g.add(shaft);
    /* 笔头用 MAT.woodDark（暖深褐）而不是 MAT.rockDark（冷蓝灰 0x4A4C4E）：
       后者在近景里会被读成**箭头/矛尖**，不是笔毫（2026-10-04 出图复核）。
       并且要做**细长**（r 0.0105 / 长 0.070 ≈ 杆长的 1/4）：短而钝的锥体无论什么颜色
       都会读成箭镞，细长才会读成"一撮毫"。 */
    const head = mesh(new THREE.ConeGeometry(0.0105, 0.070, 8), MAT.woodDark, { name:'propBrushHead', cast:false });
    head.position.set(bx + dx * (shaftH + 0.033), potH + Math.cos(LEAN) * (shaftH + 0.033) - 0.05, bz + dz * (shaftH + 0.033));
    head.rotation.set(dz, 0, -dx);
    g.add(head);
  }

  /* ② 笔架（笔山）：五峰山形 + 一支搁在架前的笔。
     ⚠️ 两个坑（2026-10-04 出图复核，两次都翻车，记下来免得第三次再试）：
       ① 峰脊沿 X 排开时"山形"最好认；但笔按物理必须**横插进缺口**（轴垂直于脊）⇒
          笔轴正对观者，正面只看得到两个黑点，"架子上的两支笔"完全读不出；
       ② 把整座架子转 90° 让笔横过来 —— 山形反而没了（五个峰前后重叠，正面只见一个
          尖），而横过来的笔加尖头读成了**两支箭**。
     最终取舍：**架子保持沿 X（山形优先）**，笔另搁在架前的案面上、轴也沿 X。
     山形与笔各占一处、互不遮挡 —— 读得出 > 物理上"笔正好落在缺口里"。 */
  const peaks = [0.085, 0.115, 0.135, 0.110, 0.080];
  peaks.forEach((h, i) => {
    const p = mesh(new THREE.ConeGeometry(0.040, h, 6), MAT.stoneDark, { name:'propBrushPeak', cast:false });
    p.position.set(0.02 - 0.16 + i * 0.08, h / 2, 0.14);
    g.add(p);
  });
  const rack = mesh(box(0.44, 0.026, 0.11), MAT.woodDark, { name:'propBrushRack', cast:false });
  rack.position.set(0.02, 0.013, 0.14); g.add(rack);
  /* 搁在架前案面上的一支笔：轴沿 X ⇒ 正面是完整的一支（杆 + 毫） */
  const penShaft = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.30, 6), MAT.wood, { name:'propBrushLie', cast:false });
  penShaft.rotation.z = Math.PI / 2;
  penShaft.position.set(0.02, 0.008, -0.02); g.add(penShaft);
  const penHead = mesh(new THREE.ConeGeometry(0.0100, 0.078, 8), MAT.woodDark, { name:'propBrushLieHead', cast:false });
  penHead.rotation.z = -Math.PI / 2;                 // 尖朝 +X（由 +Y 经 Rz(−90°) 转到 +X）
  penHead.position.set(0.02 + 0.195, 0.008, -0.02); g.add(penHead);

  /* ③ 砚 + 墨：砚板 + 墨池凹窝（凹窝用一块更暗的小平板暗示，不做布尔）+ 墨锭搁在砚缘。
     x 给 0.40：笔架上那两支笔的头（x=0.20）与砚不能撞。 */
  const stone = mesh(box(0.24, 0.036, 0.17), MAT.rockDark, { name:'propInkstone', cast:false });
  stone.position.set(0.40, 0.018, 0.02); g.add(stone);
  const well = mesh(box(0.16, 0.012, 0.11), MAT.winCore, { name:'propInkstoneWell', cast:false });
  well.position.set(0.40, 0.042, 0.02); g.add(well);
  const stick = mesh(box(0.09, 0.013, 0.022), MAT.rockDark, { name:'propInkStick', cast:false });
  stick.rotation.y = 0.08;
  stick.position.set(0.40, 0.0495, 0.093); g.add(stick);

  /* ④ 书卷：细轴横放（半径 0.019 ≈ 真实卷径 4cm）。
     上一版用 0.030 的粗瓷筒，近景里就是"白板"—— 粗一倍直径，读感就完全不是卷了。
     x 给 −0.26：近侧轴头（−0.10）与笔架的座板（x≥−0.035）互不侵。 */
  const roll = mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.30, 10), MAT.porcelain, { name:'propScrollRoll', cast:false });
  roll.rotation.z = Math.PI / 2;
  roll.position.set(-0.26, 0.019, -0.15); g.add(roll);
  for (const sx of [-1, 1]){
    const knob = mesh(new THREE.SphereGeometry(0.026, 8, 6), MAT.woodDark, { name:'propScrollRollKnob', cast:false });
    knob.position.set(-0.26 + sx * 0.156, 0.019, -0.15); g.add(knob);
  }
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑧ 卷轴挂画（堂内墙面）
   ══════════════════════════════════════════════════════════════
   局部坐标：画心在 XY 平面内、**法线朝 +Z**（贴墙时给 yaw 让它朝室内）。
   ⚠️ "随季节换画"用**两套材质 + 存在性通道**实现（不是运行时换 map）：
     scrollCoolShow = 春/夏（青绿山水）／scrollWarmShow = 秋/冬（秋山雪意）。
     两套各自登记进 SEASON_PRESENCE，各自挂一份画心——这样复用了既有的
     "存在性每帧重申"机制（GTAO 每帧会把 visible 改回 true，必须重申），
     不必在 applyEnv 里新增一条特殊分支。
     两片画心错开 0.008m 防过渡期同时可见时 z-fighting。 */
/* 两套画心材质 MAT.scrollArtCool / MAT.scrollArtWarm 定义在 01-materials.js：
   它们同样登在 SEASON_PRESENCE 表里，必须在该表建起来之前就存在（理由同上，竹帘那条）。 */
export function makeHangingScroll(x, y, z, yaw = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  const W = 0.78, HART = 1.34, CTRIM = 0.26;
  /* 天头 / 地头（绫边）：上下各一段，比画心略宽 */
  const head = mesh(box(W + 0.10, CTRIM, 0.014), MAT.porcelain, { name:'propScrollHead', cast:false });
  head.position.set(0, HART / 2 + CTRIM / 2, 0.002); g.add(head);
  const foot = mesh(box(W + 0.10, CTRIM, 0.014), MAT.porcelain, { name:'propScrollFoot', cast:false });
  foot.position.set(0, -HART / 2 - CTRIM / 2, 0.002); g.add(foot);
  /* 两侧绫边 */
  for (const sx of [-1, 1]){
    const side = mesh(box(0.05, HART, 0.013), MAT.porcelain, { name:'propScrollSide', cast:false });
    side.position.set(sx * (W / 2 + 0.025), 0, 0.002); g.add(side);
  }
  /* 两套画心（季节存在性各挂一套） */
  const cool = mesh(new THREE.PlaneGeometry(W, HART), MAT.scrollArtCool, { name:'propScrollArtCool', cast:false });
  cool.position.z = 0.010; g.add(cool);
  const warm = mesh(new THREE.PlaneGeometry(W, HART), MAT.scrollArtWarm, { name:'propScrollArtWarm', cast:false });
  warm.position.z = 0.018; g.add(warm);
  /* 上下轴杆 + 轴头 */
  for (const sy of [1, -1]){
    const rod = mesh(new THREE.CylinderGeometry(0.024, 0.024, W + 0.20, 10), MAT.woodDark, { name:'propScrollRod' });
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, sy * (HART / 2 + CTRIM), 0.004);
    g.add(rod);
    for (const sx of [-1, 1]){
      const cap = mesh(new THREE.SphereGeometry(0.034, 8, 6), MAT.wood, { name:'propScrollRodCap', cast:false });
      cap.position.set(sx * (W / 2 + 0.10), sy * (HART / 2 + CTRIM), 0.004); g.add(cap);
    }
  }
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑨ 古井（井台 + 井圈石）—— 西草坪芭蕉丛西侧的静角
   ══════════════════════════════════════════════════════════════
   ⚠️ 尺度是**刻意克制**的（用户要求"不抢构图、不占视觉重心"）：
   井台外径 1.52m、井圈外径 0.72m、通高 0.42m —— 在 34~41m 外的默认机位下只占十几像素，
   是"有人住过"的痕迹，不是画面里的一件家具。凡是想把它做大/加井栏/加辘轳的，
   请先回到这条要求：旱船与六角亭已被用户明确砍掉，理由同一条。
   ⚠️ y 与 makeQinSet / makeWaterVat 同构：**显式给**（射线实测的地面高），不吃 groundHeight ——
   井台底面要比地面低 0.04 埋进草里，在坡上才不会露出缝。
   结构三层：两级八角矮台（下宽上窄）→ 一整块车出来的环形青石（井圈）→ 井口暗面 + 一汪井水
   （复用 MAT.winCore / MAT.vatWater，不新增材质桶）。
   ⚠️ 井圈那一段轮廓必须**从外壁绕到内壁**（不是一段圆筒）：LatheGeometry 只在轮廓两端开口，
   做成圆筒就从井口看进去会见穿堂。轮廓首尾都落在台面上 ⇒ 两个开口都被井台盖住。 */
/* 井的通高（地面 → 井圈顶）。**登记表与井上辘轳共用这一个常量**：
   reg('古井', …, WELL_TOP_H) 与 makeWellWindlass 的立柱/卷筒高度都从它推出来 ——
   井台尺寸一改，架子的相对关系跟着走，不会留下"表里 0.43、架子却按 0.30 架"的第二处真值。 */
export const WELL_TOP_H = 0.43;
export function makeWell(x, z, y, yaw = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  /* 井台：两级八角矮台。底面 −0.04 ⇒ 埋进草里（toFixed 掉的坡差全被它吸收） */
  if (PROP_CRAFT_HI){
    const p1 = new THREE.CylinderGeometry(0.740, 0.760, 0.080, 8); p1.translate(0, 0.000, 0);
    const p2 = new THREE.CylinderGeometry(0.700, 0.740, 0.020, 8); p2.translate(0, 0.050, 0);
    const p3 = new THREE.CylinderGeometry(0.600, 0.640, 0.080, 8); p3.translate(0, 0.060, 0);
    const p4 = new THREE.CylinderGeometry(0.565, 0.600, 0.015, 8); p4.translate(0, 0.1075, 0);
    g.add(mesh(mergeIndexedParts([p1, p2, p3, p4]), MAT.wellStone, { name:'propWellPlinth' }));
  } else {
    const plinthLow = mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.10, 8), MAT.wellStone, { name:'propWellPlinthLow' });
    plinthLow.position.y = 0.01; g.add(plinthLow);
    const plinthTop = mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.10, 8), MAT.wellStone, { name:'propWellPlinthTop' });
    plinthTop.position.y = 0.065; g.add(plinthTop);
  }

  /* 井圈石：整块青石车出来的环（外壁 → 圆顶 → 内壁），台面以上 0.115~0.42 */
  const R_OUT = 0.360, R_IN = 0.255, Y0 = 0.115, Y1 = 0.420;
  const wellPts = PROP_CRAFT_HI
    ? [[R_OUT + 0.028, Y0], [R_OUT + 0.022, Y0 + 0.032], [R_OUT + 0.006, Y0 + 0.052],
       [R_OUT + 0.016, Y0 + 0.082], [R_OUT + 0.016, Y1 - 0.105], [R_OUT + 0.024, Y1 - 0.072],
       [R_OUT + 0.004, Y1 - 0.044], [R_OUT + 0.012, Y1 - 0.018], [R_OUT - 0.038, Y1],
       [R_IN + 0.022, Y1], [R_IN, Y1 - 0.030], [R_IN, Y0]]
    : [[R_OUT, Y0], [R_OUT + 0.012, Y0 + 0.055], [R_OUT + 0.012, Y1 - 0.085],
       [R_OUT, Y1 - 0.018], [R_OUT - 0.042, Y1], [R_IN + 0.018, Y1],
       [R_IN, Y1 - 0.028], [R_IN, Y0]];
  const wellSeg = PROP_CRAFT_HI ? 32 : 20;
  g.add(mesh(latheProfile(wellPts, wellSeg), MAT.wellStone, { name:'propWellCurb' }));

  /* 井口：暗面 + 一汪井水 */
  const mouth = mesh(new THREE.CircleGeometry(R_IN - 0.004, wellSeg), MAT.winCore, { name:'propWellMouth', cast:false });
  mouth.rotation.x = -Math.PI / 2;
  mouth.position.y = Y0 + 0.045;
  g.add(mouth);
  const water = mesh(new THREE.CircleGeometry(R_IN - 0.022, wellSeg), MAT.vatWater, { name:'propWellWater', cast:false });
  water.rotation.x = -Math.PI / 2;
  water.position.y = Y0 + 0.050;
  g.add(water);
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑨b 取水木桶（2026-10-06 · 老黄反馈：井边地上要有一只桶，仕女手上也要提一只）
   ══════════════════════════════════════════════════════════════
   ⚠️ 木色**必须避开绿系**：井在西草坪上，草坪/池岸都是绿底 —— 与植被绿同族的道具
   放上去等于隐身（本项目的人物服色血泪见 08 的 FIG_PALETTE 注释）。
   这里直接用 MAT.wood(0x7C3F1D 暖棕) / MAT.woodDark(0x4A2610)：两者都已在
   SNOW_COVER_MATS / WET_MATS 里登记过（铁律 3），雨雪会照常打湿/积雪，不必新登记。
   ⚠️ 局部原点 = **桶底中心**、桶口朝 +Y、提梁在 +Y 侧 —— 08 里"挂在手上"就是
   把原点抬到 (手心 y − 提梁高)，不必再猜偏移。
   低多边形：桶身 12 棱柱（比圆筒更像木桶）、一道下箍 + 一道口箍、一根半圆提梁。 */
export const BUCKET_R = 0.095, BUCKET_H = 0.20;      // 桶口半径 / 桶高（可提的实物尺度）
export const BUCKET_HANDLE_H = BUCKET_H + BUCKET_R * 0.98;   // 提梁顶（= 手心应握的位置）
export function makeWoodBucket(s = 1){
  const g = new THREE.Group();
  const R = BUCKET_R, H = BUCKET_H;
  // 桶身：批次七为双壁厚唇车削实壁（免近景背面剔除穿帮）；旧版为 12 棱开口柱
  if (PROP_CRAFT_HI){
    const body = mesh(latheProfile([
      [0.000, 0.000], [R * 0.84, 0.000], [R, H - 0.006], [R - 0.003, H],
      [R - 0.011, H], [R * 0.84 - 0.011, 0.020], [0.000, 0.020],
    ], 20), MAT.wood, { name:'propBucketBody' });
    g.add(body);
    for (const sx of [-1, 1]){
      const ear = mesh(box(0.016, 0.036, 0.022), MAT.woodDark, { name:'propBucketEar', cast:false });
      ear.position.set(sx * (R - 0.002), H + 0.006, 0);
      g.add(ear);
    }
  } else {
    const body = mesh(new THREE.CylinderGeometry(R, R * 0.84, H, 12, 1, true), MAT.wood, { name:'propBucketBody' });
    body.position.y = H / 2;
    g.add(body);
  }
  const bottom = mesh(new THREE.CylinderGeometry(R * 0.84, R * 0.84, 0.018, PROP_CRAFT_HI ? 20 : 12), MAT.woodDark, { name:'propBucketBottom', cast:false });
  bottom.position.y = 0.009;
  g.add(bottom);
  /* 两道箍：半径略大于该高度处桶壁 */
  const hTube = PROP_CRAFT_HI ? 10 : 5, hSeg = PROP_CRAFT_HI ? 24 : 14;
  for (const [y, r] of [[H * 0.24, R * 0.905], [H * 0.80, R * 1.004]]){
    const hoop = mesh(new THREE.TorusGeometry(r, 0.010, hTube, hSeg), MAT.woodDark, { name:'propBucketHoop', cast:false });
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    g.add(hoop);
  }
  /* 提梁：半圆拱，拱顶 y = H + R·0.98 = BUCKET_HANDLE_H */
  const handle = mesh(new THREE.TorusGeometry(R * 0.98, 0.011, PROP_CRAFT_HI ? 10 : 5, PROP_CRAFT_HI ? 20 : 12, Math.PI), MAT.woodDark, { name:'propBucketHandle' });
  handle.position.y = H;
  g.add(handle);
  if (s !== 1) g.scale.setScalar(s);
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑨c 井上取水架子（辘轳 · 2026-10-06 · 老黄反馈）
   ══════════════════════════════════════════════════════════════
   两根立柱 + 横梁 + 卷筒 + 摇柄（+ 一段井绳），**贴着井沿跨在井口上方**。
   局部原点 = **井心、井的地面高**（组挂在 PROP_SPOTS.well 的 (x,z)/y 上）；
   卷筒轴沿**局部 X**，组按 yaw 转向 ⇒ 摇柄那一端朝向汲水的人（见 buildProps）。
   ⚠️ 所有高度**由井圈顶高 WELL_TOP_H 推出**，不手填绝对 y —— 井台/井圈尺寸一变，
      架子跟着走，不会出现"架子悬在井口上方 20cm"这种只有看图才发现的不一致。
   ⚠️ 卷筒底（rimY + 0.86 − 0.075 = rimY + 0.785）必须**高过人的头**吗？不必 ——
      汲水人站在井外 1.2m，架子跨在井口上；但**必须高过井圈顶**，否则卷筒压进井圈里。
      这里取 rimY + 0.86，离井圈顶 0.86m，绳子有地方卷。 */
export function makeWellWindlass(yaw = 0){
  const g = new THREE.Group();
  g.rotation.y = yaw;
  const rimY = WELL_TOP_H;                        // 井圈顶（相对井心地面）
  const POST_H = rimY + 1.15;                     // 柱顶
  const DRUM_Y = rimY + 0.86;                     // 卷筒轴心
  const PX = 0.52;                                // 立柱半跨（井圈外径 0.36 ⇒ 落在井台上）
  for (const sx of [-1, 1]){
    /* 柱：底端埋进井台 0.15m（坡地上不露缝），顶端到 POST_H */
    const post = mesh(box(0.085, POST_H + 0.15, 0.085), MAT.wood, { name:'propWindlassPost' });
    post.position.set(sx * PX, (POST_H - 0.15) / 2, 0);
    g.add(post);
    // 柱脚石礅垫（批次七）+ 斜撑
    if (PROP_CRAFT_HI){
      const shoe = mesh(box(0.14, 0.10, 0.14), MAT.wellStone, { name:'propWindlassShoe', cast:false });
      shoe.position.set(sx * PX, 0.16, 0);
      g.add(shoe);
    }
    const brace = mesh(box(0.055, PROP_CRAFT_HI ? 0.26 : 0.30, 0.055), MAT.woodDark, { name:'propWindlassBrace', cast:false });
    if (PROP_CRAFT_HI){
      /* 雀替八字撑：左 '/'（rotZ=-π/4）、右 '\'（rotZ=+π/4），两端分别埋入立柱内侧与横梁底面 */
      brace.position.set(sx * (PX - 0.115), POST_H - 0.072, 0);
      brace.rotation.z = sx * 0.785;
    } else {
      brace.position.set(sx * (PX - 0.10), 0.30, 0.10);
      brace.rotation.z = sx * 0.42;
      brace.rotation.x = -0.30;
    }
    g.add(brace);
  }
  const beam = mesh(box(PX * 2 + 0.16, 0.09, 0.11), MAT.woodDark, { name:'propWindlassBeam' });
  beam.position.y = POST_H + 0.045;
  g.add(beam);
  if (PROP_CRAFT_HI){
    /* 双坡遮雨披檐盖板（压在横梁顶上，峰高 POST_H + 0.14） */
    const sL = box(PX * 2 + 0.28, 0.030, 0.16); sL.rotateX(0.32); sL.translate(0, POST_H + 0.110, 0.068);
    const sR = box(PX * 2 + 0.28, 0.030, 0.16); sR.rotateX(-0.32); sR.translate(0, POST_H + 0.110, -0.068);
    const ridge = box(PX * 2 + 0.28, 0.028, 0.046); ridge.translate(0, POST_H + 0.126, 0);
    g.add(mesh(mergeIndexedParts([sL, sR, ridge]), MAT.woodDark, { name:'propWindlassCap', cast:false }));
  }
  const wSeg = PROP_CRAFT_HI ? 16 : 8, dSeg = PROP_CRAFT_HI ? 24 : 12;
  /* 轴：穿过两根立柱、两端各露出一截 */
  const axle = mesh(new THREE.CylinderGeometry(0.024, 0.024, PX * 2 + 0.30, wSeg), MAT.woodDark, { name:'propWindlassAxle', cast:false });
  axle.rotation.z = Math.PI / 2;
  axle.position.y = DRUM_Y;
  g.add(axle);
  /* 卷筒：躺平（轴沿局部 X）。半径 0.075 ⇒ 底面 rimY+0.785，高于井圈顶 */
  const drum = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.86, dSeg), MAT.wood, { name:'propWindlassDrum' });
  drum.rotation.z = Math.PI / 2;
  drum.position.y = DRUM_Y;
  g.add(drum);
  if (PROP_CRAFT_HI){
    const coils = [-0.045, -0.015, 0.015, 0.045].map(ox => {
      const c = new THREE.TorusGeometry(0.081, 0.011, 8, 20);
      c.rotateY(Math.PI / 2); c.translate(ox, DRUM_Y, 0); return c;
    });
    g.add(mesh(mergeIndexedParts(coils), MAT.woodDark, { name:'propWindlassCoil', cast:false }));
  }
  // 卷筒两端挡板（批次七斜边圆盘）
  const flangeGeo = PROP_CRAFT_HI
    ? latheProfile([[0.000, -0.014], [0.100, -0.014], [0.112, -0.005], [0.112, 0.005], [0.100, 0.014], [0.000, 0.014]], dSeg)
    : new THREE.CylinderGeometry(0.105, 0.105, 0.022, dSeg);
  for (const sx of [-1, 1]){
    const flange = mesh(flangeGeo, MAT.woodDark, { name:'propWindlassFlange', cast:false });
    flange.rotation.z = Math.PI / 2;
    flange.position.set(sx * 0.43, DRUM_Y, 0);
    g.add(flange);
  }
  /* 摇柄（局部 +X 端）：竖臂 + 横握把，装在轴头外侧 */
  const arm = mesh(box(0.045, 0.24, 0.045), MAT.woodDark, { name:'propWindlassArm', cast:false });
  arm.position.set(PX + 0.16, DRUM_Y - 0.10, 0);
  g.add(arm);
  const grip = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, wSeg), MAT.wood, { name:'propWindlassGrip' });
  grip.rotation.z = Math.PI / 2;
  grip.position.set(PX + 0.225, DRUM_Y - 0.21, 0);
  g.add(grip);
  /* 井绳：自卷筒垂到井口之下一点点 */
  const rope = mesh(new THREE.CylinderGeometry(0.013, 0.013, DRUM_Y - 0.16, wSeg), MAT.woodDark, { name:'propWindlassRope', cast:false });
  rope.position.y = (DRUM_Y + 0.16) / 2;
  g.add(rope);
  return g;
}

/* ══════════════════════════════════════════════════════════════
   ⑩ 花街铺地（卵石 + 瓦片镶边的一小段铺装）
   ══════════════════════════════════════════════════════════════
   ⚠️⚠️ 这一件与 ⑦⑧ 那些"摆在已有构件上"的陈设不同：它是**铺在草地上的**，而草地不是平面
   （实测这一段 3.9m 内的 terrain 起伏有 0.10m）。所以整段铺装**逐点采样 groundHeight**
   （26×10 网格）—— 拿一个常数 y 铺一块平板，必然一头翘起、一头陷下去。
   ⚠️ 边缘不另做裙边：面层在**边沿 0.10m 内下潜到地面以下 0.09m**（磨边沉进草里）⇒
   边缘自然消失在草皮里，既不露缝、也不出现一圈"路缘石"。地面上那 2.8cm 的高差是真实铺装
   本来就有的（花街铺地是砌在灰土上、比土面略高的），不是浮起来。
   ⚠️ 拼花：卵石两色交替成一圈**菱环**（每 0.95m 一个单元），四边压一行竖立的**瓦片**（青瓦）
   —— "卵石 + 瓦片"正是花街铺地最经典的一种做法。
   ⚠️ 不用 InstancedMesh（铁律 2）：layout-fingerprint 只哈希 InstancedMesh 的实例矩阵，
   凭空多一份实例网格就**必须重出基线**。这里 ~270 颗卵石 + ~108 片瓦按材质各并成**一个** Mesh，
   随 mergeStatics 并进静态大网 ⇒ 指纹一位不动。 */
export function makeFlowerLane(x, z, y, len, wid, yaw = 0){
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  /* 局部 (lx,lz) → 世界 (wx,wz)：绕 Y 轴 yaw 的标准旋转；
     gy() 把世界地面高换算回**组局部坐标**（组原点 y = 射线实测的落点地面高）。 */
  const wx0 = (lx, lz) => x + lx * cy + lz * sy;
  const wz0 = (lx, lz) => z - lx * sy + lz * cy;
  const gy = (lx, lz) => groundHeight(wx0(lx, lz), wz0(lx, lz)) - y;

  const LIFT = 0.028;        // 面层高出草地
  const EDGE = 0.10;         // 磨边宽（这一段之内面层下潜）
  const RAMP = 0.118;        // 下潜深度（= LIFT + 0.09 ⇒ 边沿落到地面以下 0.09m）
  const BW = 0.26;           // 卵石区距边沿的内缩（把瓦片镶边让出来）
  const inLen = len - 2 * BW, inWid = wid - 2 * BW;

  /* ── ① 面层（底灰）：PlaneGeometry 走 rotateX(−π/2) ⇒ 顶点天然是"XZ 平面 + 法线朝上 +
     索引绕序正确"，只把每个顶点的 y 换成该点地形高即可。
     ⚠️ 不手工拼 BufferGeometry：绕序写反 = 法线朝下 = 单面材质直接看不见，
     而"看不见"在这里只表现为"这条铺装好像没建成"，很难联想到是绕序。── */
  const NX = Math.max(8, Math.round(len / 0.15));
  const NZ = Math.max(6, Math.round(wid / 0.05));
  const surfGeo = new THREE.PlaneGeometry(len, wid, NX, NZ);
  surfGeo.rotateX(-Math.PI / 2);
  {
    const p = surfGeo.attributes.position;
    for (let i = 0; i < p.count; i++){
      const lx = p.getX(i), lz = p.getZ(i);
      const e = Math.min(len / 2 - Math.abs(lx), wid / 2 - Math.abs(lz));   // 到最近的边有多远
      const t = Math.min(1, Math.max(0, e / EDGE));
      p.setY(i, gy(lx, lz) + LIFT - RAMP * (1 - t));
    }
    p.needsUpdate = true;
    surfGeo.computeVertexNormals();
  }
  g.add(mesh(surfGeo, MAT.paveBed, { name:'propLaneBed', cast:false }));

  /* ── ② 卵石：隔行错半格的梅花点，两色按**菱环**交替（拼花）
     每颗 = 一份 IcosahedronGeometry(1,0)（20 面）克隆 + 烘进局部矩阵，最后按颜色各并成一个几何。── */
  const baseGeo = new THREE.IcosahedronGeometry(1, 0);
  const MOTIF = 0.95;                      // 拼花单元长（沿路）
  const warm = [], cool = [];
  const nU = Math.max(4, Math.round(inLen / 0.088));
  const nV = Math.max(3, Math.round(inWid / 0.088));
  const du = inLen / nU, dv = inWid / nV;
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
  for (let iv = 0; iv < nV; iv++){
    for (let iu = 0; iu < nU; iu++){
      const lx = -inLen / 2 + (iu + 0.5 + (iv % 2 ? 0.5 : 0)) * du;
      const lz = -inWid / 2 + (iv + 0.5) * dv;
      if (Math.abs(lx) > inLen / 2 - du * 0.3) continue;      // 错半格后越界的丢掉（保住直边）
      /* 菱环判定：把 (沿路, 横向) 归一化到各自的半对角，L1 距离落在 0.72~1.0 的带内 = 环 */
      const uu = ((lx % MOTIF) + MOTIF) % MOTIF - MOTIF / 2;
      const dd = Math.abs(uu) / 0.30 + Math.abs(lz) / 0.22;
      const isMotif = dd > 0.72 && dd < 1.0;
      const r = 0.030 + jr(0.006);
      _e.set(jr(0.10), jr(1.2), jr(0.10));
      _q.setFromEuler(_e);
      _v.set(lx, gy(lx, lz) + LIFT + r * 0.30, lz);
      _s.set(r * (1 + jr(0.14)), r * 0.72, r * (1 + jr(0.14)));   // 压扁 ⇒ 读作"嵌入灰里的卵石"而不是"一堆球"
      const m = new THREE.Matrix4().compose(_v, _q, _s);
      (isMotif ? warm : cool).push(baseGeo.clone().applyMatrix4(m));
    }
  }
  if (warm.length) g.add(mesh(mergeGeometries(warm, false), MAT.pebbleWarm, { name:'propLanePebbleWarm', cast:false }));
  if (cool.length) g.add(mesh(mergeGeometries(cool, false), MAT.pebbleCool, { name:'propLanePebbleCool', cast:false }));

  /* ── ③ 瓦片镶边：四边各压一排**侧立**的青瓦片。
     用 box 而不是半圆筒瓦：半圆筒（开口壳体）单面渲染时从侧面能看穿，而 box 四面都是正面。
     瓦片中心放在距边沿 0.165m 处（> EDGE=0.10）⇒ 整排都落在"已抬平"的面层上，不会一脚踩空。 */
  const IN = 0.165, STEP = 0.082;
  const tiles = [];
  const nLong = Math.max(2, Math.round((len - 2 * IN) / STEP));
  const nShort = Math.max(2, Math.round((wid - 2 * IN) / STEP));
  for (let i = 0; i < nLong; i++){
    const lx = -(len / 2 - IN) + 2 * (len / 2 - IN) * (i + 0.5) / nLong;
    tiles.push([lx, wid / 2 - IN, 0], [lx, -(wid / 2 - IN), 0]);
  }
  for (let i = 0; i < nShort; i++){
    const lz = -(wid / 2 - IN) + 2 * (wid / 2 - IN) * (i + 0.5) / nShort;
    tiles.push([len / 2 - IN, lz, Math.PI / 2], [-(len / 2 - IN), lz, Math.PI / 2]);
  }
  const tileGeos = [];
  for (const [lx, lz, ry] of tiles){
    const h = 0.046 + jr(0.010);
    _s.set(0.048, h, 0.105);                       // 沿边 0.048 / 高 h / 横向 0.105（横跨镶边带）
    _e.set(0, ry + jr(0.07), 0);
    _q.setFromEuler(_e);
    _v.set(lx, gy(lx, lz) + LIFT + h / 2 - 0.012, lz);   // 埋进面层 1.2cm ⇒ 不悬空
    tileGeos.push(box(1, 1, 1).applyMatrix4(new THREE.Matrix4().compose(_v, _q, _s)));
  }
  g.add(mesh(mergeGeometries(tileGeos, false), MAT.stoneDark, { name:'propLaneTile', cast:false }));
  return g;
}
