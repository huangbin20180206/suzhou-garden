// 15i-stable-road.js — 院外两条花街路 + 路旁石灯笼桩位表 / 预建灯（2026-12-18 硬化批十一，从 15e-stable.js 原 L18–762 原样搬出，逐字节未改）。
//
// 为什么单独成文件：出园新路（makeStableExitRoad）、进园石板路（makeStableRoad）、两者共用的灯位桩表
//   （stableRoadLampSpots）与暖机前预建 8 盏真光源（prebuildStableRoadLamps）是一整簇 —— 后两者被两条路
//   与 08-assemble 的调用点共用同一份真值；搬出后 15e-stable.js 只留马厩整组 makeStable，退出模块债台账。
// 依赖方向：15e → 本模块 → vendor / 00-config / 01-materials / 05-water / 03-factory / 06-vegetation / 02-scene / 12d-lantern / 09-lights / art-license；
//   点表 STABLE_ROAD_PTS / STABLE_EXIT_PTS 仍从 15a-shared.js 取入并原样转出；不反向 import 15e / 15c / 15d，无环。
import { THREE, mergeGeometries } from '../vendor.js';
import { mulberry32 } from './00-config.js';
import { pavingNormalTex, registerWeatherRoles, MAT } from './01-materials.js';
import { groundHeight } from './05-water.js';
import { mesh, box } from './03-factory.js';
import { loadAssetOnce } from './06-vegetation.js';
import { ACTIVE_QUALITY, renderer, world } from './02-scene.js';
import { worldLights } from './12d-lantern.js';
import { markCasterBoxDirty } from './09-lights.js';

/* ── 石板路点表（2026-10-27 复核 B2 改为单份真值）────────────────────────────
   两张表的定义搬到了 15a-shared（15d 马车的贴地判别也要用，原来它手抄了一份 _ROAD_A/
   _ROAD_B，两份不同步就会浮空/陷地）。这里 import 后**转出**——本文件内部（makeStableRoad/
   makeStableExitRoad）与 15-stable 门面/16-actors 的引用路径都不变。 */
import { STABLE_ROAD_PTS, STABLE_EXIT_PTS } from './15a-shared.js';
import { markArtLicense } from './art-license.js';
export { STABLE_ROAD_PTS, STABLE_EXIT_PTS };
/* ── 出园新路（2026-10-25）──────────────────────────────────────────────────
   老黄："客人乘车离开还是在走去院子的石板路，这个不合理，做一条新路，朝向屏幕右下角，
   客人离开从马厩沿这条路离开，当马车走到屏幕边缘就消失，客人来访就反过来就行。"
   ⇒ 从马厩院门 (40,4.2) 起向**东南**铺一条同款花街铺地（默认机位朝北，东南就是屏幕右下），
   一路到 (85,46.8) —— 早出画了，马车在那里隐去，看不到"凭空消失"。
   与进园那条路共用同一个起点（院门），出门口立刻分岔。 */
/* STABLE_EXIT_PTS 定义在 15a-shared（见上），本文件 import 后转出。 */
/* ── 出园新路（2026-10-25）：与 makeStableRoad 同款铺法（垫层 + 三列错缝石板），
   但**不做院门口铺装、不做石灯笼、不做石狮** —— 这条路在墙外几十米外、还朝画面右下方
   一路出画，细节看不成，做了只是白烧 draw call。 */
export function makeStableExitRoad(){
  const g = new THREE.Group();
  g.name = 'stableExitRoad';
  const curve = new THREE.CatmullRomCurve3(STABLE_EXIT_PTS.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const HW = 0.86;                                  // 与进园那条同宽（单车道，够马车）
  const r2 = mulberry32(20261025);                  // 私有流：不碰全局 rnd()
  const jit = (a, b) => a + r2() * (b - a);
  const frameAt = (t) => {
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    return { p, tan: tan.clone().setY(0).normalize(), side };
  };
  /* ⚠️⚠️ 2026-10-27 修（老黄截图 1"石板路上有一片模糊的影子"）：出园新路与进园路
     **同起点 (40,4.2)、同半宽 0.86m** ⇒ 头 3~4m 两条路的石板与垫层**完全重合**
     （射线实测同一 xz 上 stableRoadBed / stableExitBed 相差 0.000~0.002m，
      stableExitSlab 与已合并的进园路石板相差 0.000m）⇒ 深度逐像素打架，
     画面上就是一串明暗交错、半透明的方块顺着路铺过去。
     做法：出园路在"进园路带内"的**段落不生成**（垫层丢扇区、石板按中心点跳过）⇒
     它变成从进园路东侧分出去的支路，接缝被进园路自己盖住。
     只跳几何、不动随机流（编号仍按原顺序抽），所以布局指纹不漂。 */
  const nearEntry = (x, z, pad) => {
    const P = STABLE_ROAD_PTS;
    for (let i = 0; i < P.length - 1; i++){
      const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < pad) return true;
    }
    return false;
  };
  /* ⚠️ pad 必须把**几何本身的半宽**算进去：只按"中心点距中线"判会漏掉伸进进园路的那半块
     （第一版用 HW+0.05，射线复测仍有 11 处叠层 —— 石板角 / 垫层内侧都还在里面）。
     取值 = 0.86(进园半宽) + 0.37(石板/垫层最大半径) + 0.05 ⇒ 出园路从两条路**自然分开**的
     那一小段（z≈7.0）才开始铺，接缝离进园路边 5cm，读作"出门口就分岔"。 */
  const PAD_ROAD = HW + 0.37 + 0.05;

  /* ① 垫层（勾缝底）—— 见同文件 stableExitBed（批四十六抽出） */
  stableExitBed(g, frameAt, nearEntry, PAD_ROAD, HW);

  /* ② 石板：三列错缝（同进园那条的读感，逐块抖动只在色调/长度上） */
  {
    const pos = [], col = [], idx = [];
    const L = curve.getLength();
    const laneW = (2 * HW) / 3;
    const pushSlab = (t0, t1, sA, sB, tone) => {
      const A2 = frameAt(t0), B2 = frameAt(t1);
      const corners = [
        A2.p.clone().addScaledVector(A2.side, sA),
        A2.p.clone().addScaledVector(A2.side, sB),
        B2.p.clone().addScaledVector(B2.side, sB),
        B2.p.clone().addScaledVector(B2.side, sA),
      ];
      /* 落在进园路带内的石板不生成（否则与进园路石板共面打架，见 nearEntry 的注释）。
         用四角均值判中心，跨接缝的那一块整体丢掉 ⇒ 边缘是干净的。 */
      {
        let cx = 0, cz = 0;
        for (const q of corners){ cx += q.x / 4; cz += q.z / 4; }
        if (nearEntry(cx, cz, PAD_ROAD)) return;
      }
      const base = pos.length / 3;
      for (const q of corners){
        const gy = groundHeight(q.x, q.z);
        pos.push(q.x, gy + 0.075, q.z);
        pos.push(q.x, gy + 0.008, q.z);
        col.push(tone, tone * 0.985, tone * 0.955, tone * 0.78, tone * 0.77, tone * 0.75);
      }
      idx.push(base + 0, base + 2, base + 4, base + 0, base + 4, base + 6);
      for (let k = 0; k < 4; k++){
        const a = base + k * 2, b = base + ((k + 1) % 4) * 2;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    };
    for (let lane = 0; lane < 3; lane++){
      const sA = -HW + lane * laneW + 0.012;
      const sB = sA + laneW - 0.024;
      let s = lane * 0.17;                          // 三条列错开起步 ⇒ 横缝不贯通
      while (s < L - 0.06){
        const len = jit(0.30, 0.46);
        const e = Math.min(L, s + len);
        if (e - s < 0.12) break;
        pushSlab(s / L, e / L, sA, sB, jit(0.58, 1.0));
        s = e + jit(0.015, 0.032);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xC9C3B4, vertexColors: true,
                                                 roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
    registerWeatherRoles(mat, { snow: 1, wet: 1 });
    g.add(mesh(geo, mat, { name: 'stableExitSlab', cast: false, receive: true }));
  }
  /* 写意艺术处理（art-license 'stable'）：整条出园路都只为马车进出而铺，组上打标即可。只写 userData。 */
  markArtLicense(g, 'stable');
  return g;
}

/* 出园新路 ① 垫层（勾缝底）—— 批四十六（2026-12-18）从 makeStableExitRoad 原样抽出成私有函数：
   只是把三个外层局部（frameAt / nearEntry / PAD_ROAD）与 HW 改为形参，余逐令牌未改；
   抽它是因为 makeStableExitRoad 121 行只超函数软限（120）一行，抽出后 97 行入限销账。 */
function stableExitBed(g, frameAt, nearEntry, padRoad, hw){
  const N = 140, pos = [], idx = [], mid = [];
  for (let i = 0; i <= N; i++){
    const { p, side } = frameAt(i / N);
    mid.push(p);
    for (const s of [1, -1]){
      const q = p.clone().addScaledVector(side, s * hw);
      /* 垫层抬升 0.045 → 0.030：它与进园路的垫层同厚、同色，在"接缝露出来的那几厘米"
         里会共面打架（旧版就是这样）。低 1.5cm 就不可能再与它同平面。 */
      pos.push(q.x, groundHeight(q.x, q.z) + 0.030, q.z);
    }
  }
  for (let i = 0; i < N; i++){
    const c0 = mid[i], c1 = mid[i + 1];
    if (nearEntry((c0.x + c1.x) / 2, (c0.z + c1.z) / 2, padRoad)) continue;
    const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9B958A, roughness: 0.98, metalness: 0.0 });
  registerWeatherRoles(mat, { snow: 1, wet: 1 });
  g.add(mesh(geo, mat, { name: 'stableExitBed', cast: false, receive: true }));
}

/* ── 路旁石灯笼的**桩位表**（2026-11-11 抽出，纯函数）───────────────────────────
   为什么单独提出来：桩位表原先只在 `makeStableRoad()` 的花括号块里算一次，于是
   "8 盏真光源"只能跟石板路一起、在**首帧之后的延迟批**里创建。而在 three.js 里
   **灯数会写进每个材质的着色器宏** —— 场景里 0 盏 PointLight → 8 盏，全场 program
   全部作废重编。实测（outputs/_diag/light-recompile2-20261111.mjs，冷缓存）：
     · 那一次重编落在**单帧 26.4s** 里，冷启动总时长 52.6s → 关掉这 8 盏 26.9s；
     · 暖机（warmBoot）完全覆盖不到它，因为马厩比暖机**更晚**建。
   修法是把**灯光**提到暖机之前建（见 `prebuildStableRoadLamps`），而石板路本身
   仍在延迟批里。两条路径必须用**同一份**桩位表，否则灯会跟模型错位 —— 故提到这里，
   成为两份调用方共用的单份真值。`curve` 由调用方传入（两条路径各自建自己的曲线，
   控制点表相同 ⇒ 桩位逐位一致）。 */
export function stableRoadLampSpots(curve){
  /* ⚠️ 2026-10-19：N=5 → 4（老黄："如果摆放位置有石头灯挡住了，就把这一组石头灯去掉"）。
     去掉的是**最后、最靠南门口那一对**（原 (3.6,23.7)/(2.6,26.7)）——
     石狮改摆到南门口之后，那一对正好挤在东侧幼狮与门槛之间的落位上。
     其余 4 对（8 盏）保持原间距与朝向，巡回第 2 对锚点不受影响。 */
  const N = 4, LR = curve.getLength();
  const OFF = 1.55;
  const spots = [];
  for (let i = 0; i < N; i++){
    /* ⚠️ 2026-10-19：末站从 LR−3 收到 **LR−9**。只把 N 从 5 改 4 是不够的 ——
       等分公式会把 4 对重新铺满整条路，最后一对仍然落在南门口（约 z=25.5），
       正好继续挡着石狮。收到 LR−9 ⇒ 最后一对停在 z≈25 以北 6m，门口留空。 */
    const d = 6.0 + (LR - 15.0) * (i / (N - 1));
    const p = curve.getPointAt(Math.min(0.999, d / LR));
    const tan = curve.getTangentAt(Math.min(0.999, d / LR));
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    for (const s of [1, -1]){
      const q = p.clone().addScaledVector(side, s * OFF);
      spots.push({ x: q.x, z: q.z, ry: Math.atan2(tan.x, tan.z) });
    }
  }
  return spots;
}

/* ── 路旁石灯笼的 **8 盏真光源**：提前到暖机之前建（2026-11-11）───────────────
   为什么必须提前 —— 这是本轮找到的启动瓶颈，之前一直没人定位到：

   three.js 把**灯光数量**写进每个材质的着色器编译宏（`NUM_POINT_LIGHTS` 等）。
   场景里 0 盏 PointLight → 8 盏，**全场每个 program 都作废、重编一遍**。
   原先这 8 盏是在 `makeStable()` 里建的（`08-assemble` 的「马厩」延迟批，
   `deferBootFirst`），而那已经**过了暖机**（warmBoot）—— 于是这轮重编谁也盖不住，
   落在首帧后的某一帧里同步阻塞。冷缓存实测（outputs/_diag/light-recompile2-20261111.mjs）：
     · 那一帧 **26.4s**，新增 61 个 program（含 physical/basic/normal/depth 全族）；
     · 关掉这 8 盏（0 盏）后：冷启动总时长 **52.6s → 26.9s**，最长帧 26.4s → 2.8s。
   也就是说：**冷启动有一半时间花在"凭空多出来的 8 盏灯"导致的全场重编上。**

   修法：把「建灯」与「建模型」拆开。灯在 08 body 里、`mergeStatics` 之后立刻建
   （见 08-assemble 的调用点），于是暖机扫场景时它们**已经在场** —— 暖机编出来的
   program 直接就是带 8 盏灯的版本，延迟批里的模型进场时零重编。
   灯的位置由 `stableRoadLampSpots()` 从同一份控制点表算出，与模型逐位一致。

   ⚠️ 灯的**父节点**变了（原来挂在 makeStable() 返回的组 `g` 上，现在挂 `world`）。
     这安全：那盏组本身在世界原点、不缩放，且外部没有任何代码按路径找这些灯 ——
     `worldLights` 数组是唯一权威引用面（12-env 按它发强度、11-loop 按它写摇曳、
     12c 按它报 roadLights 数）。`probe/lamp-guard.mjs` 也只在 scene 上按 name 数。

   ⚠️ 性能档（low）**一盏都不建**（2026-10-18 · 补 P1「10 盏常驻真光源没有低画质验收」）。
     实测（outputs/_diag/lowfps.mjs，1600×900 · ?tier=low · 夜间 · 同一帧位；当时是 10 盏）:
         正午（10 盏 intensity=0，但仍参与着色） 13.3 fps
         夜间 开 10 盏                            14.7 fps
         夜间 关 10 盏（visible=false）           22.7 fps
     即"常驻真光源"在性能档吃掉约 **8~11 fps（约 35~50%）** —— 白天强度为 0
     也照付 shader 前向光照循环的钱。所以性能档直接不建，只保留模型自带的
     火袋 emissive（灯仍然"亮着"，只是不往地面投光）。
     ⚠️ 这条判据必须在**建灯之前**求值，且与暖机看到的状态一致 —— 两条路径都走本函数，
        不会出现"暖机时 0 盏、延迟批时 8 盏"的错位。
   ⚠️ 灯数启动时定死、运行期只改 intensity（与廊灯同一条铁律，绝不 add/remove）。
     QOS 运行期把 mid/high 降到 low 时，已经建好的灯不会消失（改灯数会当场重编译，
     换来一次卡顿）；这是有意的取舍，见 11-loop QOS 段的口径。
   幂等：重复调用直接返回 false，不重复建灯（延迟批会再调一次以覆盖"08 没调到"的情形）。 */
export function prebuildStableRoadLamps(){
  if (worldLights.some(L => L.userData && L.userData.road)) return false;
  const curve = new THREE.CatmullRomCurve3(STABLE_ROAD_PTS.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const spots = stableRoadLampSpots(curve);
  const budget = ACTIVE_QUALITY.key === 'low' ? 0 : spots.length;
  for (let i = 0; i < budget; i++){
    const st = spots[i];
    const L = new THREE.PointLight(0xFFB45A, 0, 7, 2.0);
    L.position.set(st.x, groundHeight(st.x, st.z) + 0.68, st.z);
    L.castShadow = false;      // 点光阴影是 6 面立方体贴图，8 盏全开 = 每帧多渲 48 张深度图
    L.name = 'roadLamp';
    L.userData.base = 1.6;
    L.userData.road = true;
    L.userData.flick = 1;
    L.userData.flickPh = [i * 2.39, i * 1.73 + 1.1, i * 0.91 + 2.2];
    world.add(L);
    worldLights.push(L);
  }
  console.log('[路旁石灯笼] 真光源 ' + budget + ' 盏（暖机前预建）' +
    (budget ? '（PointLight，无阴影，lamp 通道 + 摇曳）'
            : '（性能档：只留火袋 emissive，省 8 盏前向光照）'));
  return true;
}

function stableRoadBed(g, frameAt, hw, groundFn, nrmTex){
  /* ① 垫层（勾缝底）：一条跟着地形走的深色窄带 */
  {
    const N = 200, pos = [], uv = [], idx = [];
    let acc = 0, prev = null;
    for (let i = 0; i <= N; i++){
      const { p, side } = frameAt(i / N);
      if (prev) acc += p.distanceTo(prev);
      prev = p.clone();
      for (const s of [1, -1]){
        const q = p.clone().addScaledVector(side, s * hw);
        pos.push(q.x, groundFn(q.x, q.z) + 0.045, q.z);
        uv.push(s * hw / 2.6, acc / 2.6);
      }
    }
    for (let i = 0; i < N; i++){ const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    /* ⚠️ 2026-10-20：垫层 0x6E675D → 0x8B8578（灰浆色）。原色太深，
       石板缝一露出来就读作"一条没填平的黑沟把路劈成两半"（近景判读原话）。 */
    const mat = new THREE.MeshStandardMaterial({ normalMap: nrmTex(), color: 0x9B958A,
                                                 roughness: 0.98, metalness: 0.0 });
    registerWeatherRoles(mat, { snow: 1, wet: 1 });
    g.add(mesh(geo, mat, { name: 'stableRoadBed', cast: false, receive: true }));
  }
}

function stableGateApronSlabs(g, apronW, groundFn, nrmTex, jit, Z0, Z1, W){
    /* 垫层（与 ① 同色同厚）：跟着宽度变化的一条窄带 */
    {
      const N = 26, pos = [], uv = [], idx = [];
      let acc = 0, prev = null;
      for (let i = 0; i <= N; i++){
        const z = Z0 + (Z1 - Z0) * (i / N);
        if (prev !== null) acc += Math.abs(z - prev);
        prev = z;
        const w = apronW(z);
        for (const s of [1, -1]){
          const x = 40.0 + s * w;
          pos.push(x, groundFn(x, z) + 0.045, z);
          uv.push(s * w / 2.6, acc / 2.6);
        }
      }
      for (let i = 0; i < N; i++){ const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ normalMap: nrmTex(), color: 0x9B958A,
                                                   roughness: 0.98, metalness: 0.0 });
      registerWeatherRoles(mat, { snow: 1, wet: 1 });
      g.add(mesh(geo, mat, { name: 'stableGateBed', cast: false, receive: true }));
    }
    /* 石板：横排 + 错半块。角序按"side × tan = +y"（side = −x ⇒ 角从大 x 排到小 x） */
    {
      const pos = [], col = [], idx = [];
      const pushQuad = (x0, x1, z0, z1, tone) => {   // x1 > x0
        const base = pos.length / 3;
        for (const [x, z] of [[x1, z0], [x0, z0], [x0, z1], [x1, z1]]){
          const gy = groundFn(x, z);
          pos.push(x, gy + 0.072, z);
          pos.push(x, gy + 0.008, z);
          col.push(tone, tone * 0.985, tone * 0.955, tone * 0.78, tone * 0.77, tone * 0.75);
        }
        idx.push(base + 0, base + 2, base + 4, base + 0, base + 4, base + 6);
        for (let k = 0; k < 4; k++){
          const a = base + k * 2, b = base + ((k + 1) % 4) * 2;
          idx.push(a, b, b + 1, a, b + 1, a + 1);
        }
      };
      const ROWS = 5, ZGAP = 0.022;
      for (let r = 0; r < ROWS; r++){
        const z0 = Z0 + (Z1 - Z0) * (r / ROWS);
        const z1 = Z0 + (Z1 - Z0) * ((r + 1) / ROWS) - ZGAP;
        const w = Math.min(apronW(z0), apronW(z1)) - 0.015;
        const n = Math.max(1, Math.round(w / 0.62));
        const cw = w / n;
        const off = (r % 2) * cw * 0.5;              // 错半块
        for (let k = -1; k <= n; k++){
          const a = -w + k * cw + off, b = a + cw;
          if (b <= -w || a >= w) continue;
          const sA = Math.max(a, -w), sB = Math.min(b, w);
          if (sB - sA < 0.16) continue;
          pushQuad(40.0 + sA + 0.010, 40.0 + sB - 0.010, z0, z1, jit(0.62, 1.0));
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ normalMap: nrmTex(), color: 0xAFA99C,
        vertexColors: true, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
      registerWeatherRoles(mat, { snow: 1, wet: 1 });
      g.add(mesh(geo, mat, { name: 'stableGateSlab', cast: true, receive: true }));
    }
}

function stableGateApronEdges(g, apronW, groundFn, jit, Z0, Z1){
    /* 门槛石：横贯门洞的一条长石 —— 把"门线"说清楚，也是下马处该有的东西 */
    {
      const sill = mesh(box(3.44, 0.17, 0.46), MAT.stoneDark, { name: 'stableGateSill', cast: true, receive: true });
      sill.position.set(40.0, groundFn(40.0, 2.44) + 0.075, 2.44);
      g.add(sill);
    }
    /* 路牙石：两侧各三块，与卵石镶边接上（"这条路是砌出来的"，不是"草地上贴了块板"） */
    {
      for (const s of [1, -1]){
        for (let i = 0; i < 3; i++){
          const z = 3.05 + i * 0.46;
          const w = apronW(z);
          const k = mesh(box(0.20, 0.20, 0.42), MAT.stoneDark, { name: 'stableGateKerb', cast: true, receive: true });
          k.position.set(40.0 + s * (w + 0.10), groundFn(40.0 + s * (w + 0.10), z) + 0.05, z);
          k.rotation.y = jit(-0.03, 0.03);
          g.add(k);
        }
      }
    }
    /* 卵石镶边：只沿**收口段**两侧（门洞区两侧是栅栏立柱，铺到那儿反而怪） */
    {
      const proto = new THREE.SphereGeometry(1, 6, 4);
      const parts = [];
      const step = 0.19;
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), PP = new THREE.Vector3();
      for (let z = Z0 + 0.5; z < Z1; z += step){
        const w = apronW(z);
        for (const s of [1, -1]){
          for (const row of [0.095, 0.225]){
            const qx = 40.0 + s * (w + row + jit(-0.02, 0.02)), qz = z + jit(-0.055, 0.055);
            const rr2 = jit(0.044, 0.092), tone = jit(0.46, 1.05);
            const gg = proto.clone();
            const cAttr = new Float32Array(gg.attributes.position.count * 3);
            for (let i = 0; i < cAttr.length; i += 3){
              const j2 = jit(-0.06, 0.06);
              cAttr[i] = tone + j2; cAttr[i + 1] = (tone + j2) * 0.99; cAttr[i + 2] = (tone + j2) * 0.95;
            }
            gg.setAttribute('color', new THREE.Float32BufferAttribute(cAttr, 3));
            PP.set(qx, groundFn(qx, qz) + rr2 * 0.34, qz);
            Q.setFromEuler(new THREE.Euler(0, jit(0, 6.28), 0));
            SC.set(rr2, rr2 * 0.5, rr2);
            M.compose(PP, Q, SC);
            gg.applyMatrix4(M);
            parts.push(gg);
          }
        }
      }
      const geo = mergeGeometries(parts, false);
      parts.forEach(x => x.dispose());
      proto.dispose();
      const mat = new THREE.MeshStandardMaterial({ color: 0x8E8B84, vertexColors: true,
                                                   roughness: 0.96, metalness: 0.0 });
      registerWeatherRoles(mat, { snow: 1, wet: 1 });
      g.add(mesh(geo, mat, { name: 'stableGatePebble', cast: false, receive: true }));
    }
}

function stableRoadApron(g, hw, groundFn, nrmTex, jit){
  /* ── ②b 院门口铺装（2026-10-20 重做）──────────────────────────────────────────
     现象（老黄："连接马厩和院子的那条石板路的两端……石板铺的太敷衍了"）：
     旧版这里是"一块块 1.8m×0.5m 的大板"扇形排开 —— 一块板比一张桌子还大，
     板与板之间留 3~7cm 的缝、底下是深色垫层 ⇒ 远看像**几张白纸板摊在草地上**。
     本轮改成**正��的"横排错缝"铺装**（苏州"乱石路"的常规做法）：
       · 沿 z 从门槛线 Z0=2.30 一路铺到路头 Z1=4.20，共 5 横排；
       · 每排按该处宽度（门口 3.6m → 路宽 1.72m）切成 1~3 块，板长 ~0.6m；
       · 相邻排**错半块**（砖缝错缝）⇒ 不会有贯通的直缝；
       · 缝宽 2cm，垫层是灰浆色 ⇒ 缝里露出的不再是"黑沟"；
       · 门口加一条**门槛石**（横贯门洞 3.5m），两侧加**路牙石**与卵石镶边接上。
     ⚠️ 顶面 +0.072（比主路石板 0.075 低 3mm）：与主路首尾重叠处由主路压住，不打架。 */
  {
    const Z0 = 2.30, Z1 = 4.45, W = 2.0;        // 门槛内缘 → 压过路头（与主路首排重叠，不露垫层）
    const W0 = 1.80, W1 = hw;          // 门洞半开口 → 路半宽
    const apronW = (z) => {
      if (z <= 2.95) return W0;
      const u = Math.min(1, (z - 2.95) / (Z1 - 2.95));
      return W0 + (W1 - W0) * (u * u * (3 - 2 * u));   // smoothstep：口部收得柔，不像被切了角
    };
    stableGateApronSlabs(g, apronW, groundFn, nrmTex, jit, Z0, Z1, W);
    stableGateApronEdges(g, apronW, groundFn, jit, Z0, Z1);
  }
}

function stableRoadPebbles(g, curve, frameAt, hw, groundFn, jit){
  /* ③ 两侧卵石镶边：**两排**低模鹅卵石（压扁的球）密排成带（第一版步长 0.30 太稀，
     近景判读"间隔点状、不成带"⇒ 收到 0.19 并铺两排），逐颗抖色调/大小。 */
  {
    const proto = new THREE.SphereGeometry(1, 6, 4);
    const parts = [];
    const L = curve.getLength(), step = 0.19;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), PP = new THREE.Vector3();
    for (let d = 0; d < L; d += step){
      const { p, tan, side } = frameAt(Math.min(0.999, d / L));
      for (const s of [1, -1]){
        for (const row of [0.095, 0.225]){           // 两排：紧贴石板边外侧 + 外面一排
                                             // ⚠️ 内排不能贴太近：卵石半径最大 0.092，靠到
                                             // hw+0.055 时它的内缘会压到石板上（近景判读"个别卵石
                                             // 与石板边重叠穿插"）。0.095 − 0.092 = +0.003 刚好在外。
          const q = p.clone().addScaledVector(side, s * (hw + row + jit(-0.02, 0.02)))
                            .addScaledVector(tan, jit(-0.055, 0.055));
          const r = jit(0.044, 0.092), tone = jit(0.46, 1.05);
          /* ⚠️ 2026-10-20（④c v2 门前平台落地后补）：路尾这段的卵石会正好落在平台
             石板上面 —— 出图读作"石板里嵌卵石"。落在平台矩形（|x|<2.0、z∈[23.10,24.55]，v3 平台南延后同步放大）
             内的卵石直接跳过；jit 已照常消耗 ⇒ 其余卵石的抖动序列不变、位置可复现。 */
          if (Math.abs(q.x) < 2.10 && q.z > 23.05 && q.z < 24.60) continue;
          const gg = proto.clone();
          const cAttr = new Float32Array(gg.attributes.position.count * 3);
          for (let i = 0; i < cAttr.length; i += 3){
            const j2 = jit(-0.06, 0.06);                 // 逐顶点微抖 ⇒ 不是一颗颗纯色球
            cAttr[i] = tone + j2; cAttr[i+1] = (tone + j2) * 0.99; cAttr[i+2] = (tone + j2) * 0.95;
          }
          gg.setAttribute('color', new THREE.Float32BufferAttribute(cAttr, 3));
          PP.set(q.x, groundFn(q.x, q.z) + r * 0.34, q.z);
          Q.setFromEuler(new THREE.Euler(0, jit(0, 6.28), 0));
          SC.set(r, r * 0.5, r);
          M.compose(PP, Q, SC);
          gg.applyMatrix4(M);                         // 合并前把世界变换烘进几何
          parts.push(gg);
        }
      }
    }
    const geo = mergeGeometries(parts, false);
    parts.forEach(x => x.dispose());
    proto.dispose();
    const mat = new THREE.MeshStandardMaterial({ color: 0x8E8B84, vertexColors: true,
                                                 roughness: 0.96, metalness: 0.0 });
    registerWeatherRoles(mat, { snow: 1, wet: 1 });
    g.add(mesh(geo, mat, { name: 'stableRoadPebble', cast: false, receive: true }));
  }
}

function stableRoadSurface(g, curve, frameAt, hw, groundFn, nrmTex, jit){
  let roadPavingMat = null;   // ④c 月洞门前补铺复用同一材质（见下）
  /* ② 石板：**四个角落在曲线的 t 网格上**（不是"切向矩形"）——
     切向矩形在弯道上会互相撞：每块都按自己那点的切线摆，弯内侧两块必然叠压/穿插
     （第一版就是这样，近景判读"弯段错位、角部相互压叠"）。改成"两条弧上的点 + 侧向偏移"
     以后，石板天然跟着弧走、相邻两块永远不重叠。
     错缝：左右两条各自**不同的相位与步长** ⇒ 横向接缝不齐。 */
  {
    const pos = [], col = [], idx = [], L = curve.getLength();
    const pushSlab = (t0, t1, sA, sB, tone) => {
      const A2 = frameAt(t0), B2 = frameAt(t1);
      /* ⚠️ 绕向：侧向量 side 与切向 tan 满足 side × tan = +y ⇒ 角按 (A·sA, A·sB, B·sB, B·sA)
         且 sA < sB 时，顶面法线朝上（写反了顶面就朝下、从上看全黑）。 */
      const corners = [
        A2.p.clone().addScaledVector(A2.side, sA),
        A2.p.clone().addScaledVector(A2.side, sB),
        B2.p.clone().addScaledVector(B2.side, sB),
        B2.p.clone().addScaledVector(B2.side, sA),
      ];
      const base = pos.length / 3;
      for (const q of corners){
        const gy = groundFn(q.x, q.z);
        pos.push(q.x, gy + 0.075, q.z);              // 顶（偶数索引）
        pos.push(q.x, gy + 0.008, q.z);              // 底（奇数索引）——几乎贴到草面，消除"浮着"的台阶
        /* 侧壁比顶面暗一档（0.78）：石板有厚度、有侧影 ⇒ 读作"石块"而不是"贴纸" */
        col.push(tone, tone * 0.985, tone * 0.955, tone * 0.78, tone * 0.77, tone * 0.75);
      }
      idx.push(base + 0, base + 2, base + 4, base + 0, base + 4, base + 6);   // 顶面
      for (let k = 0; k < 4; k++){
        const a = base + k * 2, b = base + ((k + 1) % 4) * 2;
        idx.push(a, b, b + 1, a, b + 1, a + 1);       // 四个侧面
      }
    };
    /* ⚠️⚠️ 2026-10-20 重做铺法：两条 0.83m 宽的大板 → **三条错缝的小板**。
       旧版每块 0.83m×0.55m，远看就是"几张白纸板铺在草上"（老黄："石板铺得太敷衍"）。
       现在：① **三列**（每列 ~0.57m），列内石板长 0.30~0.46m；② 相邻行**错半块**（砖缝错缝）；
       ③ 缝宽收到 1.5~3.2cm（旧的 3~7cm 露出的深色垫层读作"黑沟"）；
       ④ 材质基色 0xFFFFFF → 0xC9C3B4（石材灰；顶点色 0.58~1.0 再乘上去）——
          纯白 + 顶面高光 = "泡沫板"，石材灰才是石头。
       ⑤ 石板厚度 0.056 → 0.075m、侧壁更暗（0.88 → 0.78）⇒ 有份量，不是"贴纸"。
       ⚠️ 纵缝：两条列边固定在 ±0.02/±0.59/±1.16 附近，只有**最外沿**吃抖动
          （外沿内收 = "乱石"的不规则边；内侧整齐才像"一条路"）。 */
    const LANES = 3;
    const laneEdge = (k) => -hw + 0.02 + (2 * hw - 0.04) * (k / LANES);   // k=0..LANES
    for (let k = 0; k < LANES; k++){
      const inner = laneEdge(k) + (k > 0 ? 0.018 : 0);
      const outer = laneEdge(k + 1) - (k < LANES - 1 ? 0.018 : 0);
      const outerIsEdge = (k === 0 || k === LANES - 1);
      let d = jit(0.02, 0.26) + k * 0.13;            // 各列相位不同 ⇒ 横向接缝不齐（别在路头留空档）
      while (d < L - 0.30){
        const len = jit(0.30, 0.46);
        const t0 = d / L, t1 = Math.min(1, (d + len) / L);
        const jitter = outerIsEdge ? jit(0.0, 0.055) : jit(-0.012, 0.012);
        const a = (k === LANES - 1) ? outer + jitter : outer;   // 只有最外列的外沿吃抖动
        const b = (k === 0) ? inner - jitter : inner;
        const sA = Math.min(a, b), sB = Math.max(a, b);
        if (sB - sA > 0.16) pushSlab(t0, t1, sA + 0.008, sB - 0.008, jit(0.62, 1.0));
        d += len + jit(0.015, 0.032);                // 缝宽 1.5~3.2cm
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    /* ⚠️ 2026-10-20：基色 0xFFFFFF → 0xC9C3B4（石材灰）。纯白 + 顶点色高光 = "泡沫板"。 */
    const mat = new THREE.MeshStandardMaterial({ normalMap: nrmTex(), color: 0xAFA99C,
      vertexColors: true, roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
    registerWeatherRoles(mat, { snow: 1, wet: 1 });
    roadPavingMat = mat;
    /* ⚠️ **石板要投影**（cast:true）：阴影图的唯一一次渲染发生在延迟批之后的首帧，
       而本函数就在延迟批里跑 ⇒ 影子会正确落进那张图。不投影时近景判读是"纸片浮贴在地面上"，
       投影是"石块落在地上"最便宜的一步（近景图判读反复点到"缺接触阴影"）。 */
    g.add(mesh(geo, mat, { name: 'stableRoad', cast: true, receive: true }));
  }

  stableRoadPebbles(g, curve, frameAt, hw, groundFn, jit);
  return roadPavingMat;
}

function stableRoadLanterns(g, curve, groundFn){
  /* ── ④ 路旁石灯笼（2026-10-17 · 老黄："石灯笼可以放在马厩到院子的这条石板路两侧，
     每一段距离放一对，毕竟还有晚上进出的需求"）────────────────────────────────────
     原摆位（池北岸 (4.0,−3.8) 单独一盏，08c-aquatic 里）**撤掉**，资产改在这里复用到路上。
     桩位：沿曲线弧长等分 5 站、每站左右各一盏，横向 ±1.55m —— 卵石镶边最外缘约 1.18m
     （HW + 0.225 + 卵石半径 0.092），留 0.37m 净隙；灯笼底座半径 0.28m。
     首站从 6m 起、末站离路尾 3m：别怼在院门口（那儿留给石狮）与南门口。
     座石：每盏下垫一块方座（0.92×0.30×0.92，顶面比草皮高 0.04、其余埋进土里）——
     草坡有 ±0.1m 起伏，不垫的话 0.55m 宽的底座必然有一角悬空。
     ⚠️ 8 盏按**材质合并成 2 个网格**（石身 + 火袋，座石并进石身那个桶），不是 10 棵节点树。
     火袋 emissive 模型自带；真光源见下面 ④b（2026-10-18 起每盏一盏 PointLight；2026-10-19 南门口一对撤掉，10→8）。 */
  {
    /* 桩位表已抽成模块级纯函数 `stableRoadLampSpots`（灯与模型共用同一份真值，
       原因见那个函数上方的注释）。 */
    const spots = stableRoadLampSpots(curve);
    /* 给"看灯笼"入口留一个**稳定的锚点**：合并后的网格没有单盏位置可言，
       而手机端那个浮动按钮要飞到一个具体近前。锚点取第一对（离院门最近的一对）。 */
    const anchor = new THREE.Object3D();
    anchor.name = 'stoneLanternAnchor';
    anchor.position.set(spots[0].x, groundFn(spots[0].x, spots[0].z) + 0.70, spots[0].z);
    g.add(anchor);
    console.log('[路旁石灯笼] 桩位：' + spots.map(s => '(' + s.x.toFixed(1) + ',' + s.z.toFixed(1) + ')').join(' '));
    loadAssetOnce('assets/stone-lantern.glb', 1.05, (srcL)=>{
      const buckets = new Map();
      const push = (mat, geo) => {
        if (!buckets.has(mat.uuid)) buckets.set(mat.uuid, { mat, parts: [] });
        buckets.get(mat.uuid).parts.push(geo);
      };
      /* 先认材质身份：名字带 glow 的是火袋，另一个是石身（座石跟石身同材质、同桶） */
      let stoneMat = null;
      srcL.traverse(o => { if (o.isMesh && !/glow/i.test(o.material.name || '')) stoneMat = o.material; });
      if (!stoneMat) srcL.traverse(o => { if (o.isMesh) stoneMat = o.material; });
      const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(),
            S4 = new THREE.Vector3(1, 1, 1), P4 = new THREE.Vector3();
      for (const st of spots){
        const base = groundFn(st.x, st.z);
        const h = new THREE.Group();
        h.position.set(st.x, base - 0.010, st.z);
        h.rotation.y = st.ry;
        h.add(srcL.clone(true));
        h.updateMatrixWorld(true);
        h.traverse(o => {
          if (!o.isMesh) return;
          const gg = o.geometry.clone();
          gg.applyMatrix4(o.matrixWorld);
          push(o.material, gg);
        });
        /* 座石：0.30 厚、顶面比该点草皮高 0.04 ⇒ 底下 0.26m 埋进坡里，四个角都不悬空 */
        const padGeo = box(0.92, 0.30, 0.92);
        P4.set(st.x, base + 0.04 - 0.15, st.z);
        Q4.setFromEuler(new THREE.Euler(0, st.ry, 0));
        M4.compose(P4, Q4, S4);
        padGeo.applyMatrix4(M4);
        push(stoneMat, padGeo);
      }
      for (const { mat, parts } of buckets.values()){
        const geo = mergeGeometries(parts, false);
        parts.forEach(x => x.dispose());
        g.add(mesh(geo, mat, { name: 'roadLantern', cast: true, receive: true }));
      }
      console.log('[路旁石灯笼] ' + spots.length + ' 盏（含座石）· 合并成 ' + buckets.size + ' 个网格');
    });
    /* 8 盏真光源：**已提前到 `prebuildStableRoadLamps()` 建**（2026-11-11）。
       见该函数上方的注释 —— 灯数一变全场重编着色器，必须赶在暖机之前进场。
       这里只保留"为什么当初这么设计"的原始说明。 */
    console.log('[路旁石灯笼] 真光源由 prebuildStableRoadLamps 预建（roadLights=' +
      worldLights.filter(L => L.userData.road).length + ' 盏）');
  }
}

function stableRoadLanding(g, groundFn, roadPavingMat, jit){
  /* ── ④c 月洞门前铺装（2026-10-20 重做 v2）───────────────────────────────────────
     v1（同日早）仍歪：路尾 x=0.35 本身没对准门心（月洞门圆心 x=0），铺装中心又接着
     往东漂（0.35→0.55）⇒ 整组构图与门错位 35~55cm，加上错缝抖动 ⇒ 读作"乱"（老黄 09:06）。
     v2 三改：
       ① 路尾收到 (0,24.55)（上方 CP 表）—— 正对门心、与平台南沿齐平、末段转正不再斜插（v3）；
       ② 门前不再"顺着歪路收口"，改成**与门槛石同宽（4.0m）的矩形平台**，
          中轴 x=0 与月洞门圆心、门槛石严格同轴 ⇒ 从南来先见一方规整平台，再入洞门；
       ③ 石板**对缝不错缝**：每行 7 块等宽（奇数 ⇒ 正中一块压门心轴），行间接缝
          上下对齐 —— 最规整的铺法；两侧各压一条**通长条石**收边（替代 v1 的 4 块小路牙）。
      ⚠️⚠️ v3（2026-10-21 老黄红框："改成水平方向平铺的砖"）：v2 平台只有左半是
      矩形板、右半被斜插进来的路板切成菱形 ⇒ 框里一半方一半菱读作"乱"。
      本轮：① 路尾退到平台南沿外（上方 CP），斜板不再进框；② 平台改**顺砖丁顺砌**：
      长边沿 x（水平方向）平铺、丁顺错缝、砖 0.39×0.195、缝 1.2cm（4m 正好 10 块整铺）；
      ③ 平台南延 25cm（Z1 24.30→24.55）吞掉路-台接缝；④ 垫一块深色勾缝底
      （缝里露出的是勾缝灰不是草）。东西条石收边保留。 */
  {
    const Z0 = 23.10, Z1 = 24.55, W = 2.0;  // v3 南延 25cm 吞路-台接缝；W=半宽=门槛石半宽
    /* 勾缝底 v2：深色垫（缝里露灰不露草）。⚠️ v1 是整块平板（+0.055），地形西高东低 ⇒
       西侧直接盖住砖面。改成**逐顶点跟地形**的网格：内顶 gy+0.050（砖顶 gy+0.072 ⇒
       缝深 2.2cm），边缘一圈沉到 gy+0.008（不露黑边）。绕向保证法线朝上。 */
    {
      const NX = 8, NZ = 4, bp = [], bidx = [];
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++){
        const bx = -W - 0.01 + (W * 2 + 0.02) * (i / NX);
        const bz = Z0 - 0.01 + (Z1 - Z0 + 0.02) * (j / NZ);
        const edge = (i === 0 || j === 0 || i === NX || j === NZ);
        bp.push(bx, groundFn(bx, bz) + (edge ? 0.008 : 0.050), bz);
      }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++){
        const a = j * (NX + 1) + i;
        bidx.push(a, a + NX + 1, a + 1, a + 1, a + NX + 2, a + NX + 1);
      }
      const bgeo = new THREE.BufferGeometry();
      bgeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
      bgeo.setIndex(bidx); bgeo.computeVertexNormals();
      const bed = mesh(bgeo, new THREE.MeshStandardMaterial({ color: 0x6E675D,
        roughness: 0.98, metalness: 0.0, side: THREE.DoubleSide }), { name: 'gateLandingBed', cast: false, receive: true });
      registerWeatherRoles(bed.material, { snow: 1, wet: 1 });
      g.add(bed);
    }
    const pos = [], col = [], idx = [];
    const pushQuad = (x0, x1, z0, z1, tone) => {
      const base = pos.length / 3;
      for (const [x, z] of [[x1, z0], [x0, z0], [x0, z1], [x1, z1]]){
        const gy2 = groundFn(x, z);
        pos.push(x, gy2 + 0.072, z);
        pos.push(x, gy2 + 0.008, z);
        col.push(tone, tone * 0.985, tone * 0.955, tone * 0.78, tone * 0.77, tone * 0.75);
      }
      idx.push(base + 0, base + 2, base + 4, base + 0, base + 4, base + 6);
      for (let k = 0; k < 4; k++){
        const a = base + k * 2, b = base + ((k + 1) % 4) * 2;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    };
    /* 顺砖丁顺砌：砖长边沿 x（水平方向）平铺；奇数行错半砖；两端切砖补齐（≥14cm 才留）。 */
    const BL = 0.39, BGAP = 0.012;               // 砖长(沿x) × 缝宽（4.0m = 10×0.39 + 9×0.012，正好整铺）；砖深 = 行高 - 缝
    const ROWS = 7;                              // 1.45m 深 ≈ 7 行
    for (let r = 0; r < ROWS; r++){
      const z0 = Z0 + (Z1 - Z0) * (r / ROWS);
      const z1 = Z0 + (Z1 - Z0) * ((r + 1) / ROWS) - BGAP;
      const off = (r % 2) ? -(BL + BGAP) / 2 : 0; // 丁顺错缝（半砖错，两端对称切砖）
      for (let x = -W + off; x < W - 0.05; x += BL + BGAP){
        const a = Math.max(x + 0.006, -W + 0.006);
        const b = Math.min(x + BL - 0.006, W - 0.006);
        if (b - a >= 0.10) pushQuad(a, b, z0, z1, jit(0.62, 1.0));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    g.add(mesh(geo, roadPavingMat, { name: 'gateLanding', cast: true, receive: true }));
    /* 平台东西两沿各压一条**通长条石**（与门槛石同料收边）：
       中心在 ±(W+0.09)=±2.09、长 = 平台全长（Z1−Z0）；狮子（x=±2.55）在条石外 0.37m，互不相犯。 */
    for (const s of [1, -1]){
      const kx = s * (W + 0.09), kz = (Z0 + Z1) / 2;
      const k = mesh(box(0.18, 0.16, Z1 - Z0), MAT.stoneDark, { name: 'gateKerb', cast: true, receive: true });
      k.position.set(kx, groundFn(kx, kz) + 0.048, kz);
      g.add(k);
    }
  }
}

function stableRoadLions(g, groundFn){
  /* ── ⑤ 园墙南月洞门口石狮一对（2026-10-18 建 · 2026-10-19 改址 · 2026-10-20 挪近贴墙）──
     【当前桩位】x=±2.55、z=23.25（背贴墙，见下方 2026-10-20 注）；下文旧段落里的 z=23.9 是历史桩位。
     规矩（维基"石狮子"条）："从大门里出来时雄在左、雌在右"；雄右前爪踩绣球、雌左前爪抚幼狮。
     **2026-10-19 老黄："这对石狮子放到院子的门口啊"** —— 从马厩院门移到**园墙南月洞门**：
     洞门圆心 (0,22.5)、洞口半径 1.62、墙外皮 z=22.8；狮子站门外两侧 x=±2.55、z=23.9，
     面朝 +z（来客方向）。内缘到洞口净距 0.65m，整体在墙外（min.z≈23.48）。

     模型（2026-10-18 换真实照片扫描，见 13-preload 与 research/diy-lions/photoscan）：
     · 公 711648B / 母 643576B，主体高 1.076m，loadAssetOnce 归一化到 1.08m；
     · 朝向：Blender 里脸朝 −Y，glTF yup 导出后脸朝 **+z** ⇒ holder.rotation.y = 0
       （⚠️ 与旧 v7 手工模型相反 —— 旧资产脸朝 −z、rotation.y=π；换资产时必须一起改，
       否则两只狮子背对游客。实拍核对见 probe/lion-guard 的出图）。
     · 净空：包围盒半宽 0.30m（实测 0.557/2），狮身内缘到门洞边（±1.8m）留 0.15m；
       旧桩位 ±2.3 只剩 0.05m，视觉上像贴着门柱（2026-10-18 评审 P2）。
     · 母狮是同一扫描体的 X 镜像 + 胸前伏一只 0.20m 的幼狮（同一网格，见 build_lions.py）。
     · 拉不到时 required:false ⇒ 门口空着；probe/lion-guard 会报红（不许静默消失）。 */
  {
    /* 2026-10-19 改址：从马厩院门 → **园墙南月洞门**（老黄："这对石狮子放到院子的门口"）。
       洞门圆心 (0, 22.5)、洞口半径 1.62；狮子站门外两侧 x=±2.55、z=23.9，
       面朝 +z（来客方向）。内缘到洞口边净距 2.55−0.28−1.62 = **0.65m**；
       与原马厩门桩位无关（那处已空出，改放拴马桩/上马石，见 makeStable ④）。 */
    /* ⚠️⚠️ 2026-10-20 挪位（老黄 09:06："石狮子离开围墙太远了，贴近围墙才对"）：
       z=23.9 → **23.25**。狮身半深 ~0.42m ⇒ 后沿 min.z≈22.83，距墙外皮（22.8）仅 3cm，
       读作"背贴墙站"；前脸（z≈23.67）正压在门前平台（④c v2）前缘 ⇒ 迎客姿势。 */
    const spots = [
      { url: 'assets/stone-lion-male.glb', x: 2.55, z: 23.25, name: 'stoneLionMale' },
      { url: 'assets/stone-lion-female.glb', x: -2.55, z: 23.25, name: 'stoneLionFemale' },
    ];
    for (const st of spots){
      loadAssetOnce(st.url, 1.08, (src)=>{
        const h = new THREE.Group();
        h.name = st.name;
        h.position.set(st.x, groundFn(st.x, st.z) - 0.01, st.z);
        h.rotation.y = 0;                       // 扫描狮脸朝 +z（南）迎客，见上方注释
        h.add(src.clone(true));
        g.add(h);
        console.log('[门口石狮] ' + st.name + ' 落位 (' + st.x.toFixed(1) + ',' + st.z.toFixed(1) + ')');
      });
    }
  }
}

export function makeStableRoad(){
  const g = new THREE.Group();
  /* ⚠️⚠️ 2026-10-20 v2（老黄 09:06："到院子这个端口的还是太乱，再修的好看一些"）：
     上一版末点 (0.35,23.25) 仍**没对准门心**（月洞门圆心 x=0）—— 路歪 35cm 进门，
     门前的铺装中心又接着往东漂（0.35→0.55），整组构图与门错位 ⇒ 读作"乱"。
     本轮：路尾收到 **(0,24.55)**（与平台南沿齐平、正对门心 —— 末段转正南-北向，不再斜插进平台，见下方 ④c v3），门前铺装同步改为**中轴 x=0 的对称平台**
     （见下方 ④c）。 */
  const CP = STABLE_ROAD_PTS;
  const curve = new THREE.CatmullRomCurve3(CP.map(p => new THREE.Vector3(p[0], 0, p[1])));
  const HW = 0.86;                                 // 半宽 ⇒ 路宽 1.72m（单车道，够马车）
  const r2 = mulberry32(20261012);                 // 私有流
  const jit = (a, b) => a + r2() * (b - a);
  const frameAt = (t) => {                          // 位置 + 切向 + 侧向（xz 平面）
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t);
    const side = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    return { p, tan: tan.clone().setY(0).normalize(), side };
  };
  const nrmTex = () => { const n = pavingNormalTex.clone(); n.needsUpdate = true;
    n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(1, 1); return n; };

  stableRoadBed(g, frameAt, HW, groundHeight, nrmTex);   // 批八十七：原垫层段抽为同文件私有 helper
  const roadPavingMat = stableRoadSurface(g, curve, frameAt, HW, groundHeight, nrmTex, jit);
  stableRoadApron(g, HW, groundHeight, nrmTex, jit);   // 批八十九：院门口铺装抽成同文件 helper
  stableRoadLanterns(g, curve, groundHeight);
  stableRoadLanding(g, groundHeight, roadPavingMat, jit);
  stableRoadLions(g, groundHeight);
  /* 石板开投影之后，投射物集合变了 ⇒ 置脏让它进那张**静态**阴影图（11-loop 的收尾也会刷一次，
     这里显式做一道保险：本函数在延迟批里跑，顺序一旦被改动，石板就会"没有接触阴影"）。 */
  markCasterBoxDirty();
  renderer.shadowMap.needsUpdate = true;
  /* 写意艺术处理（art-license 'stable'）：只给"通马厩的路面"逐件打标 —— 石板路本身
     （stableRoadBed / stableRoad / stableRoadPebble）与马厩院门口铺装（stableGate*）。
     ⚠️ 不打在组 g 上：同组里还有园门外平台（gateLanding、gateLandingBed、gateKerb）、石灯笼、石狮，
        这些是园林实景该有的东西，artLicenseOf 沿祖先链查会把它们一起误标成"马厩"。只写 userData。 */
  for (const o of g.children) if (/^stable(Road|Gate)/.test(o.name)) markArtLicense(o, 'stable');
  return g;
}
