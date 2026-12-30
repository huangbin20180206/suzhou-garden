// 15e-stable.js — 由 15-stable.js 按职责整块搬出（纯搬家，逐字节未改）。
// 2026-12-18 硬化批十一：院外两条花街路 + 路旁石灯笼桩位表 / 预建灯整簇（原 L18–762）已原样搬去 15i-stable-road.js；本文件原位门面转出，调用方零改动。
// 马厩本体与院外石板路：
//   · STABLE_ROAD_PTS / makeStableRoad（马厩→园门的花街铺地）
//   · makeStable（台基、硬山瓦顶、隔栏马位、前后院、栅栏、浴马槽等）
// 其余两条线（马、车）分别在上游 15b/15c/15d。
import { THREE } from '../vendor.js';
import { registerWeatherRoles, MAT } from './01-materials.js';
import { groundHeight } from './05-water.js';
import { mesh, box, makeColumn, makeLatticePanel } from './03-factory.js';
import { makeHorse } from './15c-horse-life.js';
import { makeTrough, makeCarriage, prepareTravelCarriage, makeLeadRope, TRAVEL } from './15d-carriage.js';
import { makeSoftAlphaTex } from './15a-shared.js';
import { markArtLicense } from './art-license.js';
/* 硬化批十一：院外两条路 / 灯位桩表 / 预建灯（原 L18–762）整簇已搬去 15i-stable-road.js；门面约束：import 后 export 同一批绑定，不写 export … from。 */
import { makeStableExitRoad, stableRoadLampSpots, prebuildStableRoadLamps, makeStableRoad, STABLE_ROAD_PTS, STABLE_EXIT_PTS } from './15i-stable-road.js';
export { makeStableExitRoad, stableRoadLampSpots, prebuildStableRoadLamps, makeStableRoad, STABLE_ROAD_PTS, STABLE_EXIT_PTS };

/* ── 马厩整组 ────────────────────────────────────────────────────────────────
   局部坐标：原点 = 场院中心；**−z 朝园子（正面/院门方向）**、+z 是厩身。
   调用：`makeStable(cx, cz, { yaw })`，组放在 (cx, 0, cz) 并绕 y 转 yaw。
   **组自身的 y = 0**，所有竖向位置都由 `gy()`（逐点实测地形高）现算 ⇒ 场地跟着草坡走。 */
/* ⚠️⚠️ 马的槽位（连同挂在槽位里的挽具）**必须 noMerge**（2026-10-10 补，真 bug）：
   `mergeStatics(root)` 在**延迟批结束时**跑，而马厩是在延迟批里建的 ⇒ 程序化替身的
   几何会被**烘进 mergedStatic**（applyMatrix4 烘世界矩阵后成为一个大网格），而
   mergeStatics 把源网格从场景图里摘掉、**几何却留在合并结果里**。
   于是 loadStableHorses 的 `slot.group.remove(h)` 只摘掉了一个空壳 —— 真马进来之后，
   场上是 **6 只程序化马 + 6 只真马叠在同一个位置**：
     · 两套马体互相穿插 → 腿/腹部的深度在相交处来回翻转（**镜头一动就"闪"**）；
     · 地板/草地上永远是**替身那批马腿的影子**（阴影图快照，见 loadStableHorses 末尾）；
     · 用户报的"马厩地板有光影在闪"正是这两条的合成。
   noMerge 是 mergeStatics 唯一的豁免口径（`if (o.userData.noMerge)`），逐网格判定、
   **不继承父级** ⇒ 必须遍历到每个 mesh 上打标。 */

function markStableNoMerge(root){ root.traverse(o => { if (o.isMesh) o.userData.noMerge = true; }); }

function makeStableBody(g, gy){
  /* ① 厩身：6 柱 5 间、正面敞开；进深 3.8、面阔 9.4、檐高 3.2 */
  const BX = 4.7, BZ0 = 0.6, BZ1 = 4.4, colH = 3.2;
  /* **低石明**（plinth）：只在厩身底下，顶面 = 该区最高草皮 + 0.12，厚 0.55（全埋）
     —— 这是"建在草皮上"的关键：不再给整个院子铺抬高的台基。 */
  /* **低石明**（plinth）：只在厩身底下。
     ⚠️ 2026-10-10 二轮（出图判读"建筑坐在抬高的石台板上、台板与草地交接生硬"）：
        ① 露出高度从 "最高草皮 + 0.12" 收到 **+0.04**（几乎与草面相平）；
        ② 厚度**按足迹地形落差自适应**（= 落差 + 0.12）⇒ 底面必定埋进最低处草皮之下，
           不会在坡下侧露出悬空缝；③ 于是台帮最多露出一圈 ~0.3m 的矮石脚
           （真实马厩就是这个做法），而不是一块抬高的板。 */
  let maxG = -1e9, minG = 1e9;
  for (let lx = -BX - 0.4; lx <= BX + 0.4; lx += 1.2)
    for (let lz = BZ0 - 0.3; lz <= BZ1 + 0.3; lz += 0.9){
      const y = gy(lx, lz);
      if (y > maxG) maxG = y;
      if (y < minG) minG = y;
    }
  const plinthTop = maxG + 0.04;
  const plinthH = (maxG - minG) + 0.12;
  /* ⚠️ 石明**只比厩身footprint大 0.12m**（2026-10-10 三轮：出图判读"建筑浮在一块抬高的
     石台板上"—— 上一版比 footprint 大 1.0m，于是顶面露出一圈 0.5m 宽的灰白围裙，
     读成"月台"而不是"矮石脚"）。现在只在墙根外露一圈 12cm 的石沿，
     厚度按落差自适应 ⇒ 坡下侧也不会有悬空缝。 */
  const plinth = mesh(box(BX * 2 + 0.24, plinthH, BZ1 - BZ0 + 0.24), MAT.stoneDark, { name: 'stablePlinth', cast: true, receive: true });
  plinth.position.set(0, plinthTop - plinthH / 2, (BZ0 + BZ1) / 2); g.add(plinth);
  /* 墙根一圈**土石散脚**（小石块 + 暗色土沿）：把"石明与草地"那条生硬直角边打散 ——
     出图判读两次都点这条（"草地像被矩形布尔切出来、边缘锐利"）。 */
  for (let i = 0; i < 26; i++){
    const a = (i / 26) * Math.PI * 2, rx = BX + 0.30 + (i % 3) * 0.16, rz = (BZ1 - BZ0) / 2 + 0.30 + (i % 2) * 0.14;
    const lx = Math.cos(a) * rx, lz = (BZ0 + BZ1) / 2 + Math.sin(a) * rz;
    const st = mesh(new THREE.SphereGeometry(0.10 + (i % 4) * 0.035, 6, 5), MAT.stoneDark, { name: 'plinthSkirt', cast: false });
    st.position.set(lx, gy(lx, lz) + 0.05, lz);
    st.scale.set(1.25, 0.6, 1.0);
    st.rotation.y = a;
    g.add(st);
  }
  const P0 = plinthTop;                       // 厩身从石明顶面起

  const colX = [-4.4, -2.64, -0.88, 0.88, 2.64, 4.4];
  for (const x of colX){
    const c = makeColumn(colH, 0.185);
    c.position.set(x, P0 + colH / 2, BZ0 + 0.18); g.add(c);
    const cb = mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.16, 10), MAT.stoneDark, { name: 'stableColBase' });
    cb.position.set(x, P0 + 0.08, BZ0 + 0.18); g.add(cb);
  }
  /* ⚠️ 墙高必须**顶到屋顶底下**（2026-10-10 修，老黄："马厩的地板会有光线在闪烁"）：
     原来写的是 `colH − 0.5`（墙顶 2.85），而屋顶下皮在那条线上是 **3.48** ⇒ 后墙与两山墙
     上方留了一条 **9.4m × 0.62m 的贯通洞口**；太阳从东/东南斜射进来，在地板上投出一条
     长亮带（还被两榀梁切成几段）—— 亮带边缘是阴影图的阶梯，**镜头一动就闪**。
     真实杂役房的墙是砌到檐口的（通风靠窗，不靠墙顶那道缝），所以把墙加到 `colH + 0.40`
     （顶到屋面线下、被梁枋挡住），洞口消失。 */
  const wallH = colH + 0.27;
  const backWall = mesh(box(BX * 2, wallH, 0.24), MAT.wall, { name: 'stableBackWall', cast: true });
  backWall.position.set(0, P0 + wallH / 2, BZ1); g.add(backWall);
  const vent = makeLatticePanel(3.4, 0.72, 5, 2, MAT.woodDark, MAT.latticeBackOut);
  vent.position.set(0, P0 + colH - 0.85, BZ1 - 0.14); g.add(vent);
  /* ⚠️⚠️ 通风窗**必须自己投影**（2026-10-10 修，老黄："这个马厩的地板会有光线在闪烁"）。
     `makeLatticePanel` 的衬板（"关着的门扇：纸/木板，**不透**"）默认是 `cast:false` ——
     视觉上不透，**阴影图里却是空的**：太阳从东边斜射进来，穿过这块"板"、只被格心的
     5×2 横竖棂挡住 ⇒ 厩内**石地板上被投出一格一格的亮斑**（真实的格子阴影）。
     它落在正对窗户那片石板上，边缘是 2048²/6144² 阴影图的阶梯，**镜头一动就闪** ——
     这就是老黄看到的现象。真马厩的冬天可是把窗堵上的：让它投影即修（衬板本来就是不透板）。 */
  vent.traverse(o => { if (o.isMesh) o.castShadow = true; });
  for (const sx of [-1, 1]){
    const sideWall = mesh(box(0.24, wallH, BZ1 - BZ0), MAT.wall, { name: 'stableSideWall', cast: true });
    sideWall.position.set(sx * BX, P0 + wallH / 2, (BZ0 + BZ1) / 2); g.add(sideWall);
  }
  for (const z of [BZ0 + 0.18, BZ1]){
    const beam = mesh(box(BX * 2 + 0.3, 0.30, 0.22), MAT.wood, { name: 'stableBeam', cast: true });
    beam.position.set(0, P0 + colH + 0.15, z); g.add(beam);
  }
  /* 屋顶：悬山（两坡 + 正脊）——马厩是杂役房，硬/悬山才对（歇山是厅堂形制） */
  const roofW = BX * 2 + 1.1, roofRun = 2.42, ridgeY = P0 + colH + 1.32;
  for (const sz of [-1, 1]){
    const slope = mesh(new THREE.BoxGeometry(roofW, 0.16, roofRun), MAT.roof, { name: 'stableRoof', cast: true });
    const ang = Math.atan2(1.32, roofRun);
    slope.rotation.x = sz * ang;
    slope.position.set(0, ridgeY - 0.66, (BZ0 + BZ1) / 2 + sz * roofRun / 2);
    g.add(slope);
  }
  /* 正脊：⚠️ 必须**压到两坡端头之下**（2026-10-10 修，老黄："马厩的地板会有光线在闪烁"）。
     两坡是 box 绕 X 转 ±ang 得到的，它们的**内端头**落在 (z=2.352 / 2.648, y=ridgeY−0.08)
     ⇒ 两坡之间在 z∈[2.35,2.65]、y∈[ridgeY−0.08, 脊底] 有一条 **0.30m×0.04m 的贯通缝**。
     原来脊木放在 ridgeY+0.06（底 = ridgeY−0.04）⇒ 缝**没被盖住**：太阳从缝里漏下来，
     在地板上投出一条 10.5m 长的亮带 —— 而这条缝只有 4cm 高，在 2048²/6144² 的阴影图里
     根本分辨不了 ⇒ **镜头一动亮带就忽隐忽现**（用户看到的"地板光线在闪烁"）。
     现在脊木下压 0.16、加深到 0.34（底 = ridgeY−0.27，比坡端头低 0.19）⇒ 彻底封住，
     顺带在屋内读成一根**脊檩**（真实木构本来就有）。 */
  const ridge = mesh(box(roofW, 0.34, 0.36), MAT.ridge, { name: 'stableRidge', cast: true });
  ridge.position.set(0, ridgeY - 0.10, (BZ0 + BZ1) / 2); g.add(ridge);
  const gabH = (BZ1 - BZ0) / 2;
  const gabSh = new THREE.Shape();
  gabSh.moveTo(-gabH, 0.20); gabSh.lineTo(gabH, 0.20);
  gabSh.lineTo(gabH, 0.27); gabSh.lineTo(0, 1.24); gabSh.lineTo(-gabH, 0.27); gabSh.closePath();
  const gabGeo = new THREE.ExtrudeGeometry(gabSh, { depth: 0.22, bevelEnabled: false });
  gabGeo.translate(0, 0, -0.11); gabGeo.rotateY(Math.PI / 2);
  for (const sx of [-1, 1]){
    const gab = mesh(gabGeo, MAT.wall, { name: 'stableGable', cast: true });
    gab.position.set(sx * BX, P0 + colH, (BZ0 + BZ1) / 2); g.add(gab);
  }
  return { BX, BZ0, BZ1, P0, plinthTop };
}

function makeStableHorseStalls(g, gy, { P0, BZ0, BZ1 }){
  /* **马的槽位**：每匹马都装在一个"槽位组"里（位置 + 朝向），组内先放**程序化替身**，
     真模型加载成功后原地换成真马（见本文件顶部的 loadStableHorses）。
     ⇒ 好处：无论真模型到没到，位置/朝向/落地只有一处真值；失败时画面不空。 */
  const horseSlots = [];
  const addHorseSlot = (lx, lz, y, yaw, colorMat, opts2 = {}) => {
    const grp = new THREE.Group();
    grp.position.set(lx, y, lz);
    grp.rotation.y = yaw;
    const ph = makeHorse(colorMat, opts2);          // 程序化替身（真模型到了就换掉）
    grp.add(ph);
    g.add(grp);
    /* `role`（2026-10-11）：这匹马"在干什么"—— 动作装置按角色给不同的行为
       （stall 厩内待着 / harnessed 辕里待发 / graze 低头吃草 / fed 受喂）。
       ⚠️ 只认角色，**不认坐标**：坐标改选址时会变，角色跟着语义走。
       `mark` / `decoSeed`（2026-10-11 补）：每匹的**花纹**（白斑/白袜/斑纹）与**补件种子**
       （鬃尾的确定性差异）—— 老黄："所有的马都是单一颜色的，这个在自然界也很难存在吧"。 */
    const slot = { group: grp, color: colorMat, holders: [ph], graze: opts2.graze || 0,
                   role: opts2.role || 'stall', mark: opts2.mark || null, decoSeed: opts2.decoSeed || 0,
                   /* 2026-10-21 步态：只给"会走动"的马配 lane；其余马保持原地。
                      home/groundY 是步态位移的唯一真值（组是 makeStable 的子节点 ⇒ 局部坐标）。 */
                   /* ⚠️ 用 gy 不用 yardY：yardY 在厩内马槽位（本函数之上）调用时还没声明 ⇒ TDZ。
                      gy 在 makeStable 开头就定义好了（同一个逐点地形高度）。 */
                   groundY: gy,
                   home: { x: lx, y, z: lz, yaw },
                   gait: opts2.gait || null };
    horseSlots.push(slot);
    return slot;
  };
  g.userData.horseSlots = horseSlots;

  /* ② 厩内 4 个隔栏马位 + 每栏一个石食槽；**只占 2 个**（老黄："4 个槽位只有两匹马"）*/
  const stallX = [-4.4, -2.2, 0, 2.2, 4.4];
  for (let i = 0; i < stallX.length; i++){
    const x = stallX[i];
    if (i > 0 && i < stallX.length - 1){
      const div = mesh(box(0.10, 1.25, BZ1 - BZ0 - 0.3), MAT.woodDark, { name: 'stallDivider', cast: true });
      div.position.set(x, P0 + 0.63, (BZ0 + BZ1) / 2 + 0.1); g.add(div);
    }
    if (i < stallX.length - 1){
      const cxm = (stallX[i] + stallX[i + 1]) / 2;
      const tr = makeTrough(1.5, 0.42, 0.32, MAT.stoneDark, MAT.straw, 0.10);
      tr.position.set(cxm, P0, BZ1 - 0.55); g.add(tr);
      const bar = mesh(box(2.0, 0.09, 0.09), MAT.wood, { name: 'stallBar', cast: true });
      bar.position.set(cxm, P0 + 1.02, BZ0 + 0.18); g.add(bar);
      for (const s of [-1, 1]){
        const st = mesh(box(0.08, 1.05, 0.08), MAT.woodDark, { name: 'stallBarPost' });
        st.position.set(cxm + s * 1.0, P0 + 0.53, BZ0 + 0.18); g.add(st);
      }
    }
  }
  /* **厩内 2 匹**（占第 1、3 栏；第 2、4 栏空着）—— 空槽位里放地上的干草，读作"空闲马位"
     ⚠️ 2026-10-19 撤掉：6 匹全数从场景中隐去。
        · 程序化 6 匹（makeHorse 的箱子拼装）出图读作"木雕涂漆"；
        · 场院那 4 匹（Tripo 扫描 Horse.glb）只有法线贴图、缺 baseColor 贴图，
          全部是同一种"灰色被光烤成棕"的样子，没有活感。
        老黄："没有活灵活现的感觉的话还不如不做"——这里整个 horse 子系统留下
        留着以备以后换好资产再用，本轮先把 `slot.group.visible = false` 撤下视觉。
        真模型那一份改在 loadStableHorses 调用前后不挂 holder 来彻底停掉 GPU/drawcall 占用。 */
  for (const [sx0, col, mk, sd] of [
    [(stallX[0] + stallX[1]) / 2, MAT.horseChestnut, { blaze: 1.0, socks: 0.9 }, 1],
    [(stallX[2] + stallX[3]) / 2, MAT.horseWhite,    { dapple: 0.9 }, 2]]){
    addHorseSlot(sx0, BZ1 - 1.5, P0, Math.PI, col, { mark: mk, decoSeed: sd });
  }
  for (const i of [1, 3]){                                                    // 空位：散一堆干草
    const cxm = (stallX[i] + stallX[i + 1]) / 2;
    const hay = mesh(new THREE.SphereGeometry(0.42, 8, 6), MAT.straw, { name: 'stallEmptyHay', cast: true });
    hay.position.set(cxm, P0 + 0.22, BZ1 - 1.4); hay.scale.set(1.2, 0.5, 1.0); g.add(hay);
  }
  return { horseSlots, addHorseSlot };
}

function makeStableCarriageYard(g, gy, yardY, addHorseSlot, yaw){
  /* ③a 两驾马车：A 套着两匹马**待发**（车头朝院门 = −z）、B **卸了马**（车辕抬起、支辕棍） */
  const carA = makeCarriage({ pair: true });     // 双马套车：中央辕杆 + 横轭
  /* 2026-10-23：这驾车要能被到访导演层"开出去"（见文件上方的 prepareTravelCarriage）。
     ⚠️ 必须在 `deferRoot.add(st)` / mergeStatics 之前做 —— 晚了车体已经被烘进 mergedStatic。 */
  prepareTravelCarriage(carA);
  const carAY = yardY(-3.0, -1.4);
  carA.position.set(-3.0, carAY, -1.4); carA.rotation.y = Math.PI;   // +z（辕）→ 局部 −z（院门）
  g.add(carA);
  const carB = makeCarriage({ detached: true });
  /* ⚠️ 2026-11-02 老黄截图：这驾停放的马车车厢右后角**插在马厩 4 号柱里**。
     厩身 6 柱的 local x = ±0.94 / ±2.82 / ±4.7（柱距 1.88），原位置 local x=3.0
     正好压在 2.82 那根柱子上（车厢半宽 0.72 ⇒ x 2.28~3.72 横跨柱子）。
     挪到两个开间的正中：local x = (0.94+2.82)/2 = 1.88，左右各留 0.16m 净空。 */
  const carBY = yardY(1.88, -0.9);
  carB.position.set(1.88, carBY, -0.9); carB.rotation.y = Math.PI;
  g.add(carB);
  TRAVEL.parkedCars = [carB];          // 马夫走线避让卸马停放的车
  /* ⚠️ 2026-10-11 补：**把车"坐"到坡上**（老黄这轮出图判读的头号出戏项："马车的一个木轮子
     明显悬空，没有接触到地面，一眼假"）。原因：原来只用"车心那一点的地形高"给 position.y，
     而院场是草坡 —— 两个轮子（车局部 ±0.62）各自脚下的高差 0.2m 量级 ⇒ 一侧轮子必然离地。
     做法：取**两个轮子各自脚下**的地形高，用它们的均值定位、用它们的差求**横滚角**
     （绕车局部 z 轴，即轮轴向）；轮距 1.24m ⇒ θ = Δh / 1.24。
     ⚠️ 符号：车局部 +x 那个轮子在**世界**里落在 +x 还是 −x，取决于车的世界偏航
     （= 组 yaw + 车自身 rotation.y）—— 这里两个车都是 π+π≡0 ⇒ +x 落 +x；仍按通用式算，
     免得以后改朝向时符号悄悄反过来。 */
  const seatCart = (car) => {
    const wy = yaw + car.rotation.y;
    const sgn = Math.cos(wy) >= 0 ? 1 : -1;          // 车局部 +x 映射到世界 +x(+1) 还是 −x(−1)
    const lx = car.position.x, lz = car.position.z;
    const gPos = gy(lx + 0.62, lz), gNeg = gy(lx - 0.62, lz);
    car.position.y = (gPos + gNeg) / 2;              // 两轮接地 ⇒ 车心取两者均值
    car.rotation.z = sgn * (gPos - gNeg) / 1.24;     // 横滚：把轮轴转成与坡面平行
  };
  seatCart(carA); seatCart(carB);
  /* 写意艺术处理（art-license 'carriage'）：makeCarriage 已打过；这里按登记表再显式落一次，
     便于从 15e 读出"套车待发 / 卸马停放"两驾都在表内（只写 userData，幂等）。 */
  markArtLicense(carA, 'carriage'); markArtLicense(carB, 'carriage');
  /* ③b 套在 A 辕里的两匹马（站在辕前、与车同向 = 面朝院门 −z）
     ⚠️ 2026-10-10 二轮（出图判读"车辕悬空、未套马"）：
        ① 马的横向位置**对准辕木**（辕在车中心 ±0.40 ⇒ 马就站在那两条线上）；
        ② 每匹加一条**挽带**（从辕木拉到马肚的短带）——"套着"这件事必须有个可见的连接件，
           否则两匹站着的马 + 两根伸着的辕只会读成"车与马各自摆着"。 */
  for (const sx of [-1, 1]){
    const hx = -3.0 + sx * 0.40;
    /* ⚠️⚠️ 落点按"**肩颈对准横轭**"反算（2026-10-27 复核 A3 重算）：轭在车局部 z=1.38
       （15d 的 pair 分支，2026-10-20 从 1.98 前移过一次，旧注释没跟上）⇒ 院局部
       z = −1.4 − 1.38 = −2.78；马朝 −z，肩颈在"马心 −0.55"处 ⇒ 马心要在 **−3.33**。
       旧值 −2.85 是按轭 1.98 算的，轭前移后没人同步马位 ⇒ 停车态轭落在马颈中段；
       而行驶态 travelOff.z=2.15（马心车局部 2.15）又与停车差 0.7 ⇒ 出发瞬间马向前蹦。
       现在两态统一为马心车局部 1.93（肩颈 1.38 正落轭下）；马臀（车局部 1.15）
       离车厢前壁（≈0.81）留 0.34m 缝，不再相撞。 */
    const hz = -3.33;
    const hy = yardY(hx, hz);
    const slot = addHorseSlot(hx, hz, hy, Math.PI, sx < 0 ? MAT.horseBlack : MAT.horseBay,
      { role: 'harnessed', decoSeed: sx < 0 ? 3 : 4, mark: sx < 0 ? null : { socks: 0.8 } });
    /* 挽具挂在**槽位组**里（跟着替身一起被换掉）：部件是按程序化马的脖径/腹径配的，
       换成真模型后尺寸对不上会穿模 —— 那时"套车"靠辕杆 + 横轭表达，一样成立。 */
    const girth = mesh(new THREE.TorusGeometry(0.235, 0.024, 4, 12), MAT.harness, { name: 'harnessGirth' });
    girth.position.set(0, 0.92, 0); girth.scale.set(1, 0.82, 1);
    slot.group.add(girth); slot.holders.push(girth);
    for (const t of [-1, 1]){
      const trace = mesh(box(0.05, 0.05, 0.62), MAT.harness, { name: 'harnessTrace', cast: false });
      trace.position.set(t * 0.18, 0.80, 0.55);
      trace.rotation.set(0.10, t * 0.08, 0);
      slot.group.add(trace); slot.holders.push(trace);
    }
    const collar = mesh(new THREE.TorusGeometry(0.185, 0.034, 4, 12), MAT.wood, { name: 'harnessCollar' });
    collar.position.set(0, 1.42, -0.42);
    collar.rotation.x = 0.42; collar.scale.set(1, 1.12, 1);
    slot.group.add(collar); slot.holders.push(collar);
  }
  /* ③c 卸下来的两匹：一匹**低头吃草**、一匹由马夫**递草料**（都在 B 车那一侧）
     ⚠️ fed 马要放在**栅栏以内**（栅栏在 z=−4.7），且把马头那侧留给马夫站 ——
        马朝 −z 低头时头在 −z 侧，马夫站在它头前 0.75m（见下面的 groom 落点）。 */
  /* ⚠️ 落点实测修正（2026-10-10 四轮）：吃草那匹原来在 local (4.5,−3.3) ⇒ 前半身伸进
     B 车（卸马那驾）的包围盒（x 重叠 0.19m / z 0.66m）—— 出图判读成"车轮压在马腹下"。
     退到 (4.6,−3.9) 完全分开。 */
  /* ⚠️ 2026-10-11（老黄："也看不到马低头吃草的动作"）：把头低的角度加足 ——
     graze 0.82→0.95（= 40.8°）、fed 0.52→0.80（= 34.4°）。上限仍守 bendHeadDown 的 45° 规矩。 */
  /* 2026-10-21：这匹灰马改成"会自己走几步" —— 朝院心（-x）走 1.25m 再退回来，
     停下的时段低头吃草、偶尔小跑。lane 是沿槽位朝向的前后行程，避免转身扫栅栏。 */
  addHorseSlot(4.6, -3.9, yardY(4.6, -3.9), -Math.PI / 2, MAT.horseGrey,
    { graze: 0.95, role: 'graze', decoSeed: 5, mark: { dapple: 1.0, blaze: 0.7 },
      gait: { lane: 0.75 } });
  /* ⚠️ 2026-11-02 老黄截图：这匹枣红马正好站在**拴马横杆**上（横杆高 gy+1.04，
     与马的胸腹同高），横杆东端直接插进马身。
     先试过把马挪到院子东侧，那里紧贴围栏（马脖穿过栅栏）—— 院子其实已排满，
     所以改成**整组横杆往东让 0.6m**（见下面的 RAIL_DX），马留在原地。 */
  addHorseSlot(1.5, -2.8, yardY(1.5, -2.8), Math.PI, MAT.horseBay,
    { graze: 0.80, role: 'fed', decoSeed: 6, mark: { blaze: 1.0, socks: 0.8 } });
  return { carA };
}

function makeStableYardProps(g, gy, yardY){
  /* ③d 院用杂物：石水槽、草料堆、两根拴马桩、草料篮
     ⚠️ 2026-10-11 老黄："为什么这个草料一定要这样放，不能全部放在围栏内吗？" ——
     水槽/草堆/拴马桩原来都贴着栅栏线（栅栏在 local x=−5.6）：草堆半径 0.71 从 −5.4 起
     ⇒ 有一小半杵到栅栏上、立柱与横杆直接穿过去（出图判读"草压栅栏线"）。
     现在整组往里收到 x≈−4.2~−4.9，**全部落在栅栏以内**，与栅栏留出 ≥0.5m 的余量。 */
  const wt = makeTrough(1.3, 0.6, 0.42, MAT.stoneDark, MAT.stone);
  wt.position.set(-4.85, yardY(-4.85, -0.6), -0.6); g.add(wt);
  /* 草料堆：从"4 个球堆叠（出图判读读作雪人/面团）"改成**码好的草捆 + 散草**——
     扁平长方体交替换向 + 几缕散落的草茎，这才读得出是草料。 */
  /* 草料堆移到院场西侧：原位置会被待发辕马占住，马夫无安全取草通道。
     新位置需与 16-actors 的 hayPt 同步，仍在围栏内并避开卸马车。 */
  const hayX = 4.70, hayZ = -1.50, hayY0 = yardY(hayX, hayZ);
  for (let i = 0; i < 3; i++){
    const bale = mesh(box(0.92, 0.34, 0.52), MAT.straw, { name: 'hayBale', cast: true });
    bale.position.set(hayX + (i === 2 ? 0.14 : 0), hayY0 + 0.18 + i * 0.35, hayZ + (i === 1 ? 0.07 : 0));
    bale.rotation.y = (i % 2) * 0.22;
    g.add(bale);
  }
  for (let i = 0; i < 6; i++){
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hayX - 0.40 + i * 0.16, hayY0 + 0.02, hayZ - 0.30),
      new THREE.Vector3(hayX - 0.36 + i * 0.16, hayY0 + 0.11, hayZ + 0.04),
      new THREE.Vector3(hayX - 0.43 + i * 0.16, hayY0 + 0.03, hayZ + 0.36),
    ]);
    g.add(mesh(new THREE.TubeGeometry(curve, 4, 0.017, 4, false), MAT.straw, { name: 'hayStraw', cast: false }));
  }
  for (const z of [-2.2, -0.4]){
    const post = mesh(new THREE.CylinderGeometry(0.085, 0.10, 1.35, 8), MAT.woodDark, { name: 'hitchPost', cast: true });
    post.position.set(-5.15, yardY(-5.15, z) + 0.66, z); g.add(post);
    const ring = mesh(new THREE.TorusGeometry(0.075, 0.018, 4, 8), MAT.harness, { name: 'hitchRing' });
    ring.position.set(-5.15, yardY(-5.15, z) + 1.03, z); ring.rotation.y = Math.PI / 2; g.add(ring);
  }
  const basket = mesh(new THREE.CylinderGeometry(0.30, 0.24, 0.34, 10, 1, true), MAT.bambooBlind,
    { name: 'feedBasket', cast: true });
  basket.position.set(2.6, yardY(2.6, -2.6) + 0.17, -2.6); basket.material.side = THREE.DoubleSide; g.add(basket);
  const basketHay = mesh(new THREE.SphereGeometry(0.24, 7, 5), MAT.straw, { name: 'feedBasketHay' });
  basketHay.position.set(2.6, yardY(2.6, -2.6) + 0.30, -2.6); basketHay.scale.set(1, 0.55, 1); g.add(basketHay);

  /* ③e 拴马桩 + 上马石（2026-10-19 · 老黄："马厩门口放拴马石和（上）下马石，
     造型和位置你来定，但是要放的合理和复合古代建筑基本布局"）
     ── 布局依据（北方/江南院门前的常见做法）──
     · **上马石**贴门洞两侧、紧挨栅栏外沿：一块两级踏步的整石，低步朝外（来客来向）、
       高步朝门；骑马人先踏低步、再上高步、借高步翻身上马。所以它必须**离门最近**。
     · **拴马桩**在上马石外侧、沿栅栏一字排开：石桩比人高半头，桩头有孔/环，
       缰绳系在环上；桩距按"一匹马横占 0.8~1.0m"留 1.1m 净距，不拴成糖葫芦。
     · 两件都落在**栅栏以外**（门洞 ±1.8 之外），不挡 3.6m 车门与马车进出。
     ── 局部坐标 ──
     · 上马石：lx = ±2.45（门洞边外 0.65m）、lz = −5.05（栅栏线 −4.7 外 0.35m）；
       低步 0.95×0.24×0.62、高步 0.62×0.30×0.44，顶面 0.54m（真实上马石 0.5~0.6m）。
     · 拴马桩：lx = ±3.55、lz = −5.15；方桩 0.16×1.30，底座 0.44×0.16、桩帽 + 球顶，
       总高约 1.62m；铁环（MAT.harness）朝门洞一侧，挂高 1.08m（缰绳高度）。
     · 全部逐点取 `gy()` 落地 —— 草坡有起伏，不采地形会有一角悬空。 */
  /* ③f 院内拴马横杆（2026-10-23 · 马车版到访的"马夫系马"需要一个真实可系的物件）：
     车停在院门外时，两匹辕马的头朝院门里、正好够到这道横杆（0.6~0.7m）。
     位置：世界 z≈0.9（院内、厩身前面那片空地），跨 x 38.6~41.4。 */
  {
    /* ⚠️ 2026-11-02：整组横杆往**东**让 0.6m（局部 x −0.6 = 世界 x +0.6，组是 yaw π）。
       原位置世界 x 38.55~41.45 与院子里的枣红马（x 38.19~38.81）重叠，
       横杆直接穿过马胸。让开之后东端到 42.05，仍不碰厩内停放的马车（42.28 起）。 */
    const RAIL_DX = -0.6;
    const railZ = -2.9, railY = gy(RAIL_DX, railZ) + 1.04;
    for (const lx of [-1.36, 1.36]){
      const post = mesh(box(0.12, 1.10, 0.12), MAT.woodDark, { name: 'hitchRailPost', cast: true });
      post.position.set(lx + RAIL_DX, gy(lx + RAIL_DX, railZ) + 0.55, railZ); g.add(post);
    }
    const bar = mesh(box(2.90, 0.10, 0.10), MAT.wood, { name: 'hitchRailBar', cast: true });
    bar.position.set(RAIL_DX, railY, railZ); g.add(bar);
    TRAVEL.hitchPoints = [];    // 系绳端点与横杆上的真实环共用，避免接到院子另一侧
    /* ⚠️ 环**不跟着**上面那 0.6m 走：系绳的松紧由 "辕马 ↔ 环" 的距离定，
       stable-regression-guard 的门是 <1.75m。环跟着挪 0.6 之后实测最远一根到 1.774，
       超门 2cm（这不是判据苛刻——两张缰绳拉到 1.8m 画面上就是"没系上"）。
       横杆现在是 39.15~42.05，原来的环位 39.38 / 40.62 仍在杆上 ⇒ 只挪杆不挪环。 */
    for (const lx of [-0.62, 0.62]){
      const ring = mesh(new THREE.TorusGeometry(0.070, 0.016, 4, 10), MAT.harness, { name: 'hitchRailRing' });
      ring.position.set(lx, railY - 0.07, railZ + 0.05);
      TRAVEL.hitchPoints.push(ring.position.clone());
      ring.rotation.y = Math.PI / 2; g.add(ring);
    }
  }

  {
    const mkHitch = (lx, lz) => {
      const y0 = gy(lx, lz);
      const base = mesh(box(0.44, 0.16, 0.44), MAT.stoneDark, { name: 'hitchBase', cast: true, receive: true });
      base.position.set(lx, y0 + 0.08, lz); g.add(base);
      const shaft = mesh(box(0.16, 1.30, 0.16), MAT.stoneDark, { name: 'hitchShaft', cast: true, receive: true });
      shaft.position.set(lx, y0 + 0.81, lz); g.add(shaft);
      const cap = mesh(box(0.28, 0.10, 0.28), MAT.stoneDark, { name: 'hitchCap', cast: true });
      cap.position.set(lx, y0 + 1.51, lz); g.add(cap);
      const knob = mesh(new THREE.SphereGeometry(0.11, 8, 6), MAT.stoneDark, { name: 'hitchKnob', cast: true });
      knob.position.set(lx, y0 + 1.62, lz); knob.scale.set(1, 0.8, 1); g.add(knob);
      const ring = mesh(new THREE.TorusGeometry(0.075, 0.018, 4, 10), MAT.harness, { name: 'hitchRing' });
      ring.position.set(lx + (lx > 0 ? -0.10 : 0.10), y0 + 1.08, lz);
      ring.rotation.y = Math.PI / 2; g.add(ring);
    };
    mkHitch(-3.55, -5.15); mkHitch(3.55, -5.15);
    const mkMount = (lx, lz) => {
      const y0 = gy(lx, lz);
      const low = mesh(box(0.95, 0.24, 0.62), MAT.stoneDark, { name: 'mountLow', cast: true, receive: true });
      low.position.set(lx, y0 + 0.12, lz - 0.10); g.add(low);
      const high = mesh(box(0.62, 0.30, 0.44), MAT.stoneDark, { name: 'mountHigh', cast: true, receive: true });
      high.position.set(lx, y0 + 0.39, lz + 0.14); g.add(high);
      /* 顶面被踩得发亮的薄石板：只比高步宽出 0.02，给"上马落脚处"一个可读的亮面 */
      const top = mesh(box(0.56, 0.035, 0.38), MAT.stone, { name: 'mountTop', cast: true, receive: true });
      top.position.set(lx, y0 + 0.557, lz + 0.14); g.add(top);
    };
    mkMount(-2.45, -5.05); mkMount(2.45, -5.05);
  }
}

function makeStableWear(g, gy){
  /* ⑤ 碾压草皮（老黄 2026-10-10："上马和下马处的草皮因为马匹和马车轮子的碾压应该是枯黄
     或者无草的状况"）：两层 —— 外圈**压黄的草**、内圈**露土的硬地**。
     ⚠️ 三条实现要点：① **逐顶点贴合地形**（在草坡上平板会一头翘一头埋）；
     ② **不规则边 + 径向柔和 alpha**（硬边多边形会被读成"贴图瑕疵"，与雨后水膜同款处理）；
     ③ 挂在**本组**里 ⇒ 随厩身一起转（改朝向不用重算）。 */
  /* ⚠️ 2026-10-27 复核（视觉清单②"雪地里的棕色坑"）：泥地补丁改用**专用**渐隐贴图
     —— 通用 makeSoftAlphaTex 外圈 20% 才渐隐，3m 大补丁的渐隐带只有 0.6m；中心 alpha=1
     与四周纯白形成最大反差，读作"雪里挖了个坑"。这里渐隐带拉长到 40% 起，边缘更融。
     同时两份泥地材质登记积雪（踩实的泥地深雪里同样落雪，活动留痕由渐隐带表达）。 */
  const wornAlpha = makeSoftAlphaTex([[0.00, 'rgba(255,255,255,1)'],
                                      [0.40, 'rgba(255,255,255,0.82)'],
                                      [0.72, 'rgba(255,255,255,0.32)'],
                                      [1.00, 'rgba(255,255,255,0)']]);
  /* lift：叠层贴片的抬升。wornBare 同心叠在 wornDry 上，同高 = 整圈共面 z-fight
     （zfight-scan 实测 55 处高差 0 —— 这才是马厩泥地闪烁的来源，2026-10-28 修）。 */
  const mkPatch = (lx, lz, r, mat, seed, lift = 0) => {
    const NA = 28, NR = 3;
    const pos = [], uv = [], idx = [];
    for (let ir = 0; ir <= NR; ir++){
      const t = ir / NR;
      for (let ia = 0; ia <= NA; ia++){
        const a = (ia / NA) * Math.PI * 2;
        /* 边沿带噪声（只有最外圈收放，内圈保持圆 ⇒ 不会出现自交的锯齿）*/
        const wob = 1 + (ir === NR ? 0.26 * Math.abs(Math.sin(a * 3 + seed)) - 0.13 : 0);
        const rad = r * t * wob;
        const qx = lx + Math.cos(a) * rad, qz = lz + Math.sin(a) * rad;
        pos.push(qx, gy(qx, qz) + 0.05 + lift, qz);
        uv.push(Math.cos(a) * t * 0.5 + 0.5, Math.sin(a) * t * 0.5 + 0.5);
      }
    }
    for (let ir = 0; ir < NR; ir++)
      for (let ia = 0; ia < NA; ia++){
        const a0 = ir * (NA + 1) + ia, b0 = a0 + NA + 1;
        /* ⚠️⚠️ 绕向 2026-10-10 修：原来写的是 (a0, b0, a0+1) —— 环点按 a 递增生成，
           而在 xz 平面上"a 递增"从 +y 往下看是**顺时针** ⇒ 法线朝下 ⇒ 从上看全被背面
           剔除，**六片草皮一片都看不见**（出图三轮都判"没有碾压痕迹"，而场景里明明有 6 个
           网格）。正解 = 反向绕：(a0, a0+1, b0) 法线才朝 +y。
           ⚠️ 同类检查：同批的石板路绕向是对的（它的 side 向量按切线旋转 90° 构造，
           叉积算出来 y 分量为正 ⇒ 一直可见），所以只有草皮这一处踩坑。 */
        idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    g.add(mesh(geo, mat, { name: 'yardWear', cast: false, receive: true }));
  };
  /* ⚠️ 2026-11-02 老黄："马厩前方这个角度看地面有一团深色阴影，换个角度又消失了"。
     那是这两层**院子磨损土斑**（马匹踩踏 / 车轮碾压出来的泥色地面，不是阴影）。
     消失的原因是它们与地面几乎共面（只高 5cm+lift 0~1.8cm）、又开着 depthWrite:false，
     从某些角度被地面在深度上抢先 ⇒ 时隐时现。修法用标准做法：polygonOffset 把贴花
     在深度上整体前推一档，几何高度不动（抬高会让人物/马蹄浮起来）。 */
  const wornDry = new THREE.MeshStandardMaterial({ color: 0x9B8B4E, roughness: 0.99, metalness: 0,
    transparent: true, depthWrite: false, alphaMap: wornAlpha,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const wornBare = new THREE.MeshStandardMaterial({ color: 0x6D5B45, roughness: 1.0, metalness: 0,
    transparent: true, depthWrite: false, alphaMap: wornAlpha,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  /* 踩实的泥地深雪里同样落雪（2026-10-27 复核·视觉清单②）——不登记的话雪天它就是
     一块被雪包围的亮棕色硬边补丁（eyes-2026-10-27b 的 S-vp-stableNear.png）。 */
  registerWeatherRoles(wornDry, { snow: 1 });
  registerWeatherRoles(wornBare, { snow: 1 });
  /* 上马位（A 车 + 两匹挽马脚下）= 碾压最重；停车位（B 车）= 次之；院门进出口 = 最轻 */
  mkPatch(-3.0, -2.1, 3.0, wornDry, 1.3, 0.000);  mkPatch(-3.0, -2.1, 2.1, wornBare, 1.3, 0.012);
  mkPatch( 3.0, -1.2, 2.2, wornDry, 2.7, 0.006);  mkPatch( 3.0, -1.2, 1.5, wornBare, 2.7, 0.018);
  mkPatch( 0.0, -4.1, 2.0, wornDry, 4.1, 0.003);  mkPatch( 0.0, -4.1, 1.3, wornBare, 4.1, 0.015);
}

function registerStableTravel(g, horseSlots, carA, { cx, cz, yaw, cy, sy }){
  /* 马夫站位（供 08-assemble 回填人物用）：站在**低头受喂那匹马的头前**、面朝局部 +z
     （也就是朝马嘴），栅栏（z=−4.7）**以内**。
     ⚠️ 2026-10-11：从 z=−4.35 收到 **−4.05**（老黄："马夫看不出来喂马的动作"）——
     实测马鼻端在 z≈−3.77、马夫伸手再往前 ~0.4m，原来两处相隔 1.0m 以上，
     出图判读"草离马嘴还差一点距离、人和马是摆拍式对峙"；收近后草捆正好抵在马嘴前。
     ⚠️⚠️ 2026-10-14 用户报"马夫和吃草的马穿模"—— 收到 −4.05 后马夫躯干与马头前伸段**重叠**
     （改前出图实测：马夫背影直接糊住马脸）。折中回退 **0.25m 到 −4.30**：仍是"伸手可及"的
     喂食距离（草捆抵在马嘴前 ~0.15m），但躯干不再插进马头。这是六条里**最小改动**的一条
     —— 只动一个数，不碰手臂角度、也不碰马的低头幅度。 */
  const groomLocal = [1.5, -4.30];
  /* ⚠️ 打 noMerge 必须放在**所有槽位内容都挂完之后**（挽具是在上面的循环里挂进 slot.group 的）——
     放在 addHorseSlot 里会漏掉挽具，那些件照样被烘进 mergedStatic 而永远摘不掉。 */
  for (const s of horseSlots) markStableNoMerge(s.group);
  /* ── 可行驶马车注册（2026-10-23）──────────────────────────────────────────
     两匹辕马（role='harnessed'）才是"拉车的那两匹"，其余四匹继续原地/吃草。
     travelOff 是"相对车心的车局部偏移"：原编成里马心在车心前方 1.45m、横向 ±0.4m
     （车局部 +x 与厩身局部的 +x 反向 —— 由 rotation π 决定，这里按 home 反算，不写死符号）。 */
  const travSlots = horseSlots.filter(s => s.role === 'harnessed');
  for (let i = 0; i < travSlots.length; i++){
    const s = travSlots[i];
    /* ⚠️ 2026-10-27 复核 A3：travelOff.z 2.15 → 1.93，与 parked 槽位统一（马肩颈正落
       横轭下，见上方 hz 注释）——旧值与 parked 差 0.7 ⇒ 出发瞬间马相对车向前蹦 0.7m。 */
    s.travelOff = { x: -3.0 - s.home.x, z: 1.93 };
    s.travelPh = i * 0.12;
    makeLeadRope(s);
  }
  const blobMat = new THREE.MeshBasicMaterial({ map: makeSoftAlphaTex(), color: 0x000000,
    transparent: true, opacity: 0.30, depthWrite: false });
  const travBlob = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.4), blobMat);
  travBlob.name = 'carriageBlobShadow';
  travBlob.rotation.x = -Math.PI / 2;
  /* 车心停在 local (−3,−1.4)：贴地软影用**局部**坐标挂在本组里（组 y=0 ⇒ 局部 y = 世界高） */
  travBlob.position.set(-3.0, groundHeight(cx + (-3.0) * cy + (-1.4) * sy,
                                          cz - (-3.0) * sy + (-1.4) * cy) + 0.10, -1.4);
  travBlob.rotation.y = Math.PI;
  travBlob.renderOrder = 2;
  travBlob.raycast = () => {};
  travBlob.userData.aoSkip = true;
  travBlob.userData.noMerge = true;
  g.add(travBlob);
  TRAVEL.ready = true;
  TRAVEL.group = g; TRAVEL.car = carA; TRAVEL.wheels = carA.userData.wheels || [];
  TRAVEL.slots = travSlots; TRAVEL.blob = travBlob;
  TRAVEL.cx = cx; TRAVEL.cz = cz; TRAVEL.stableYaw = yaw; TRAVEL.cy = cy; TRAVEL.sy = sy;
  return groomLocal;
}

export function makeStable(cx, cz, opts = {}){
  const g = new THREE.Group();
  const yaw = opts.yaw || 0;
  g.position.set(cx, 0, cz);
  g.rotation.y = yaw;

  /* 局部 (lx,lz) → 世界，再取该处地形高 —— 逐个物件落在**自己脚下**的草皮上 */
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const gy = (lx, lz) => groundHeight(cx + lx * cy + lz * sy, cz - lx * sy + lz * cy);

  const body = makeStableBody(g, gy);
  const { BX, plinthTop } = body;

  const { horseSlots, addHorseSlot } = makeStableHorseStalls(g, gy, body);

  /* ③ 院场（z ∈ [−4.5, 0.5]）：**草地**，物件逐点落在自己脚下的草皮上 */
  const yardY = (lx, lz) => gy(lx, lz);

  const { carA } = makeStableCarriageYard(g, gy, yardY, addHorseSlot, yaw);

  makeStableYardProps(g, gy, yardY);

  /* ④ 矮木栅围院：正面留 3.6m 车门（对准套车那驾）、两侧 + 后侧沿厩身 */
  const FW = BX + 0.9, FD = 4.7, postH = 1.2;
  const runFence = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 1.7));
    for (let i = 0; i <= n; i++){
      const k = i / n, lx = x0 + (x1 - x0) * k, lz = z0 + (z1 - z0) * k;
      const p = mesh(box(0.10, postH, 0.10), MAT.woodDark, { name: 'fencePost', cast: true });
      p.position.set(lx, yardY(lx, lz) + postH / 2, lz); g.add(p);
    }
    for (const y of [0.52, 0.98]){
      const r = mesh(box(len, 0.075, 0.06), MAT.wood, { name: 'fenceRail', cast: true });
      r.position.set((x0 + x1) / 2, yardY((x0 + x1) / 2, (z0 + z1) / 2) + y, (z0 + z1) / 2);
      r.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
      g.add(r);
    }
  };
  runFence(-FW, -FD, -1.8, -FD);          // 正面西段
  runFence(1.8, -FD, FW, -FD);            // 正面东段（中间 3.6m 车门）
  runFence(-FW, -FD, -FW, FD);            // 西侧
  runFence(FW, -FD, FW, FD);              // 东侧

  makeStableWear(g, gy);

  const groomLocal = registerStableTravel(g, horseSlots, carA, { cx, cz, yaw, cy, sy });

  g.userData.stable = {
    cx, cz, yaw, plinthTop,
    groom: { x: cx + groomLocal[0] * cy + groomLocal[1] * sy,
             y: 0, z: cz - groomLocal[0] * sy + groomLocal[1] * cy,
             /* ⚠️ 朝向**随厩身走**（原来 08 里硬写 π/2，是因为当时 yaw 固定 π/2；
                改朝向之后硬写的那份会跟厩身拧 90° ⇒ 从 makeStable 里暴露出来） */
             yaw },
    /* 院门中心（世界）—— 给院外石板路起头用（局部门在 (0, −FD)） */
    gate: { x: cx + (-FD) * sy, z: cz + (-FD) * cy },
    horses: 6,
  };
  g.userData.stable.groom.y = groundHeight(g.userData.stable.groom.x, g.userData.stable.groom.z);
  return g;
}

