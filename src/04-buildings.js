// 04-buildings: from index.html inline 491..936
import { THREE } from '../vendor.js';
import { makeWisteria } from './06j-herbs.js';
import { mesh, box, makeQueTu, makeGuaLuo, makeLatticePanel, makeChangChuang, makeJiangnanWindow, makeChineseRoof, makeCeiling, instancedBoxes, instancedRoundRafters, DOUGONG_H, instancedGeo, makeDougongGeo, makeColumn, makeCorrugatedSlab } from './03-factory.js';
import { MAT, HALL_GLOW, makeInkWashTex, makePlaqueTex, makePlaqueMaterial, pavingTex, pavingNormalTex, registerWeatherRoles } from './01-materials.js';
import { bootMark } from './00-config.js';
/* 匾额文字取自景点名常量（主堂/凉亭以后改名只改 03a-names 一处） */
import { SITE_LABELS, HALL_COUPLET } from './03a-names.js';
import { groundHeight } from './05-water.js';
/* ══════════════════════════════════════════════════════════════
   4 · 建筑：远香堂 / 水榭 / 游廊
   ══════════════════════════════════════════════════════════════ */

/* 远香堂：面阔五开间、单檐歇山顶 */
/* ══ 厅堂陈设（2026-12-04 polish8b · 老黄"富庶、低调的奢华"）══════════════════════════
   旧版：一块 2.4m 方板 + 两根方腿当条案，案上只有文房 —— 读作"会议室长桌"。
   苏州厅堂的正位陈设是**翘头案 + 东瓶西镜**（案两端：东置瓷瓶、西置镜屏，取"平平静静"），
   案前八仙桌、两侧官帽椅；梁下悬宫灯。这里做：
     · 翘头案：案面两端上翘、牙板 + 牙头、四腿内收、两端挡板（实心起线）；面高不变（文房仍落在 furnY+1.00）；
     · 东青花梅瓶（素瓶不插枝）、西镜屏（铜镜 + 红木座）；
     · 屏风改座屏：边框 + 裙板 + 抱鼓墩，脚下透空（旧版一整块 2.9×2.6 实心板，从案下看去像一堵红墙）；
     · 两盏六角宫灯：红木框 + 绢面（夜里随窗纸透暖同通道点亮）+ 朱红流苏，挂在天花下；
   全部是静态网格，mergeStatics 会按材质并批。逃生口 ?furnish=0（回到旧条案、无宫灯/瓶/镜、椅无搭脑）。 */
const HALL_FURNISH_ON = !(typeof location !== 'undefined' && /[?&]furnish=0(?:&|#|$)/.test(location.search || ''));
export function makeHallFurnishing(furnY, zBack, colH){
  const g = new THREE.Group(); g.name = 'hallFurnishing';
  const Z = zBack + 2.35, TOP = furnY + 1.00;          // 案面上表面（与旧条案一致：0.94 + 0.12/2）
  const L = 2.4, Dd = 0.52, T = 0.06;
  /* ① 翘头案 */
  const top = mesh(box(L, T, Dd), MAT.woodRed, { name:'altarTable' });
  top.position.set(0, TOP - T / 2, Z); g.add(top);
  for (const e of [-1, 1]){
    const qt = new THREE.Shape();                        // 翘头：侧视一枚上卷的小三角弧
    qt.moveTo(0, 0); qt.lineTo(0.16, 0); qt.quadraticCurveTo(0.17, 0.05, 0.20, 0.09); qt.quadraticCurveTo(0.12, 0.05, 0, 0.03); qt.lineTo(0, 0);
    const qg = new THREE.ExtrudeGeometry(qt, { depth: Dd, bevelEnabled: false, curveSegments: 4 });
    qg.translate(0, 0, -Dd / 2);
    const q = mesh(qg, MAT.woodRed, { name:'altarQiaotou' });
    q.position.set(e * (L / 2 - 0.16), TOP, Z); q.scale.x = e; g.add(q);
  }
  const legH = TOP - T - furnY, lx = L / 2 - 0.22;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    const lg = mesh(box(0.065, legH, 0.065), MAT.woodDark, { name:'tableLeg' });
    lg.position.set(sx * lx, furnY + legH / 2, Z + sz * (Dd / 2 - 0.06)); lg.rotation.z = -sx * 0.025; g.add(lg);   // 腿微侧脚（收分）
  }
  for (const sz of [-1, 1]){                             // 前后牙板 + 两端牙头
    const ap = mesh(box(L - 0.30, 0.09, 0.025), MAT.woodRed, { name:'altarApron' });
    ap.position.set(0, TOP - T - 0.045, Z + sz * (Dd / 2 - 0.05)); g.add(ap);
    for (const sx of [-1, 1]){
      const ht = mesh(box(0.14, 0.06, 0.022), MAT.woodRed, { name:'altarYatou' });
      ht.position.set(sx * (lx - 0.10), TOP - T - 0.115, Z + sz * (Dd / 2 - 0.05)); ht.rotation.z = sx * 0.6; g.add(ht);
    }
  }
  for (const sx of [-1, 1]){                             // 两端挡板（腿间，下沿离地 0.12）+ 起线
    const ph = legH - 0.24;
    const pnl = mesh(box(0.02, ph, Dd - 0.16), MAT.woodDark, { name:'altarEndPanel' });
    pnl.position.set(sx * lx, furnY + 0.12 + ph / 2, Z); g.add(pnl);
    const bead = mesh(box(0.012, ph * 0.72, 0.012), MAT.woodRed, { name:'altarPanelBead' });
    bead.position.set(sx * (lx + 0.016), furnY + 0.12 + ph / 2, Z); g.add(bead);
  }
  /* ② 东瓶（+X 为东）：青花梅瓶 + 一枝梅 */
  /* 梅瓶轮廓：小口、丰肩、敛腹、撇足。控制点过 Catmull-Rom 取 40 点 —— 12 点直连时侧面一棱一棱（沙箱实拍"像多面体"）。 */
  const prof = new THREE.SplineCurve([
    new THREE.Vector2(0.060, 0.0), new THREE.Vector2(0.068, 0.025), new THREE.Vector2(0.078, 0.12), new THREE.Vector2(0.102, 0.25),
    new THREE.Vector2(0.118, 0.33), new THREE.Vector2(0.108, 0.385), new THREE.Vector2(0.060, 0.422), new THREE.Vector2(0.033, 0.44),
    new THREE.Vector2(0.035, 0.468)]).getPoints(40);
  const vase = new THREE.LatheGeometry([new THREE.Vector2(0, 0)].concat(prof, [new THREE.Vector2(0.026, 0.47), new THREE.Vector2(0.024, 0.45)]), 40);
  const vm = mesh(vase, MAT.qinghua, { name:'hallVase' });
  vm.position.set(0.86, TOP + 0.035, Z); g.add(vm);
  const stand = mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.035, 20), MAT.woodDark, { name:'hallVaseStand' });
  stand.position.set(0.86, TOP + 0.0175, Z); g.add(stand);
  /* 瓶中不插枝：首版插了一枝梅，可夏天梅花按物候不显示，只剩一根黑铁丝似的枯枝（沙箱实拍）。梅瓶本就以素瓶陈设为正。 */
  /* ③ 西镜：红木座屏 + 铜镜（金属度高、粗糙低 —— 映出堂内的暖色） */
  {
    const base = mesh(box(0.34, 0.05, 0.16), MAT.woodRed, { name:'hallMirrorBase' });
    base.position.set(-0.86, TOP + 0.025, Z); g.add(base);
    for (const e of [-1, 1]){
      const post = mesh(box(0.03, 0.42, 0.03), MAT.woodRed, { name:'hallMirrorPost' });
      post.position.set(-0.86 + e * 0.15, TOP + 0.26, Z); g.add(post);
    }
    const disc = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 32), MAT.brass, { name:'hallMirror' });
    disc.rotation.x = Math.PI / 2; disc.position.set(-0.86, TOP + 0.27, Z + 0.01); g.add(disc);
    const rim = mesh(new THREE.TorusGeometry(0.135, 0.012, 6, 32), MAT.woodRed, { name:'hallMirrorRim' });
    rim.position.set(-0.86, TOP + 0.27, Z + 0.01); g.add(rim);
  }
  /* ⑤ 堂内暖光（polish8c）：一盏无阴影点光源挂在两盏宫灯之间，替"宫灯照亮厅堂"。
     旧版入夜堂内全黑（只有灯罩自己亮），陈设、匾额、坐着的主客全看不见。
     强度由 12-env 按 fx.hallWarm 驱动（白天 0）；只这一盏，不投影（多一盏投影灯 = 多一张阴影图）。 */
  if (!HALL_GLOW.light){
    const L = new THREE.PointLight(0xFFB870, 0, 11, 2.0);
    L.name = 'hallWarmLight'; L.castShadow = false;
    L.position.set(0, furnY + colH - 0.9, Z + 1.6);
    g.add(L); HALL_GLOW.light = L;
  }
  /* ④ 六角宫灯 ×2：天花底 = furnY + colH + 0.44 */
  const ceilY = furnY + colH + 0.44;
  for (const sx of [-1, 1]){
    const lamp = new THREE.Group(); lamp.name = 'hallPalaceLantern';
    const R = 0.24, H = 0.52;
    const hexR = (r) => new THREE.CylinderGeometry(r, r, 1, 6, 1, true);
    const silk = mesh(hexR(R * 0.97), MAT.palaceSilk, { name:'palaceLanternSilk', cast:false });
    silk.scale.y = H; lamp.add(silk);
    for (let k = 0; k < 6; k++){                        // 六根立柱（红木）
      const a = k * Math.PI / 3;
      const post = mesh(box(0.028, H + 0.06, 0.028), MAT.woodRed, { name:'palaceLanternPost' });
      post.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); lamp.add(post);
    }
    for (const yy of [H / 2 + 0.03, -H / 2 - 0.03]){   // 上下框 + 檐（上大下小）
      const ring = mesh(new THREE.CylinderGeometry(R * (yy > 0 ? 1.16 : 1.06), R * (yy > 0 ? 1.04 : 1.10), 0.05, 6), MAT.woodRed, { name:'palaceLanternRing' });
      ring.position.y = yy; lamp.add(ring);
    }
    const crown = mesh(new THREE.CylinderGeometry(0.05, R * 0.9, 0.09, 6), MAT.woodRed, { name:'palaceLanternCrown' });
    crown.position.y = H / 2 + 0.10; lamp.add(crown);
    const knob = mesh(new THREE.SphereGeometry(0.035, 10, 6), MAT.brass, { name:'palaceLanternKnob' });
    knob.position.y = -H / 2 - 0.08; lamp.add(knob);
    const tg = new THREE.CylinderGeometry(0.012, 0.028, 0.26, 6);
    for (let k = 0; k < 6; k++){                        // 六角各垂一缕流苏
      const a = k * Math.PI / 3;
      const ts = mesh(tg, MAT.tassel, { name:'palaceLanternTassel', cast:false });
      ts.position.set(Math.cos(a) * R * 1.1, -H / 2 - 0.18, Math.sin(a) * R * 1.1); lamp.add(ts);
    }
    const hangTop = ceilY, lampY = ceilY - 1.15;
    const cord = mesh(new THREE.CylinderGeometry(0.008, 0.008, hangTop - (lampY + H / 2 + 0.14), 5), MAT.brass, { name:'palaceLanternHook', cast:false });
    cord.position.y = (hangTop - lampY + H / 2 + 0.14) / 2; lamp.add(cord);
    lamp.position.set(sx * 2.2, lampY, Z + 1.3);
    g.add(lamp);
  }
  return g;
}

export function makeYuanxiangHall(){
  const g = new THREE.Group();
  const W = 20, D = 8, H = 7;          // 面阔 / 进深 / 通高
  const bays = 5;

  /* ① 两级青石台基 */
  const p1 = mesh(box(W + 4.4, 0.62, D + 4.4), MAT.stone, { name:'terraceLower' });
  p1.position.y = 0.31; g.add(p1);
  const p2 = mesh(box(W + 3.0, 0.62, D + 3.0), MAT.stone, { name:'terraceUpper' });
  p2.position.y = 0.93; g.add(p2);
  // 台基压边
  const edge = mesh(box(W + 4.6, 0.1, D + 4.6), MAT.stoneDark);
  edge.position.y = 0.62; g.add(edge);

  /* ①b 须弥座线脚（2026-09-27 高精化第 5 件·④ 的最后一件）
     原来两级台基是**两个素面平板 + 一条压边**，近看光秃秃 —— 缺"这房子有等级"那道
     直接信号。真实江南台基（须弥座）自下而上是**叠涩五段**：圭角 → 下枭 → 下枋 →
     上枭 → 上枋，每段出挑递减、侧面带一道**凹进的束腰**。
     这里按同样逻辑加四道线脚，**但整体高度一寸不动**（台面仍在 y=1.24，柱础/踏跺/
     题名石全不受影响）—— 只在既有 1.24m 高度里"切"出线脚，不往上加。
       · 圭角：下枭出挑最大、压住基座底
       · 下枭 / 上枭：两段**凸出的圆角线脚**（叠涩的"枭"），出挑递减
       · 束腰：在两枭之间**凹进**一段（深色，读作阴影缝）—— 这道"凹"是关键，
         只凸不凹的话须弥座就只是一摞砖
     尺寸按出挑递减：+0.30 / +0.18 / −0.10（束腰内收）/ +0.06，都在 W+4.4 的外轮廓之内，
     不会把台基撑大。 */
  const T1 = W + 4.4, T2 = W + 3.0;      // 下级 / 上级台基外廓
  const moulding = (name, w, d, y, th, mat)=>{
    const m = mesh(box(w, th, d), mat, { name, cast:false });
    m.position.y = y; g.add(m); return m;
  };
  moulding('xumiGujiao0', T1 + 0.30, D + 4.4 + 0.30, 0.10, 0.20, MAT.stoneDark);  // 圭角（下枭，最大出挑）
  moulding('xumiGujiao1', T1 + 0.18, D + 4.4 + 0.18, 0.26, 0.12, MAT.stone);      // 下枭
  moulding('xumiShuyao',  T1 - 0.10, D + 4.4 - 0.10, 0.40, 0.16, MAT.stoneDark);   // 束腰（凹进）
  moulding('xumiGujiao2', T2 + 0.16, D + 3.0 + 0.16, 0.66, 0.12, MAT.stone);       // 上枭
  moulding('xumiShangfang', T2 + 0.06, D + 3.0 + 0.06, 0.78, 0.14, MAT.stone);     // 上枋（收在台面下）
  /* 角部圭角收头：须弥座四角有下凹的角线（真实做法是"杀角"），这里用四块深色小体
     暗示那道转折 —— 比纯方角更"有做工"，又不会在低机位露出破绽。 */
  for (const [sx, sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
    const c = mesh(box(0.55, 0.22, 0.55), MAT.stoneDark, { name:'xumiCorner', cast:false });
    c.position.set(sx * (T1 / 2 + 0.12), 0.13, sz * ((D + 4.4) / 2 + 0.12));
    g.add(c);
  }

  /* ② 踏跺（南侧）
     ⚠️ 2026-11-02 老黄："这个台阶太高，主客踏上去和走下来的时候实际画面看是跳上去跳下来的"。
     原做法是**两级**（各 0.31 高），而台面在 1.24 —— 从第二级 0.62 到台面还要再上
     **0.62m**（而且第二级整体缩在下层台基的轮廓里，等于"站在台子里往上跳"）。
     0.62m 是平地高差，人一步上不去；实测航点 ENTER_PTS 正好跨在 z −7.3 这一跳上
     （stepUp 临时开到 0.70 才勉强能"迈"上去，画面上就是弹跳）。
     改成 6 级 × 0.24（0.24 是"偏高但能自然迈步"的上限；真实石阶 0.15~0.18），
     从草地 −0.2 一路排到台面 1.24，最高一级与上层台基齐平、不再有跳变。 */
  const STEP_N = 6, STEP_RISE = 0.24, STEP_TREAD = 0.35;
  const zUpper = (D + 3.0) / 2;                 // 上层台基（台面 1.24）南边缘
  const groundY = -0.20;                        // 堂前草地实测
  for (let i = 0; i < STEP_N; i++){
    const topY = 1.24 - (STEP_N - 1 - i) * STEP_RISE;      // i=0 最南最低
    const h = topY - groundY;
    const st = mesh(box(4.6, h, STEP_TREAD), MAT.stone, { name:'step' });
    /* i 从南往北：最高一级紧贴上层台基边缘 */
    st.position.set(0, groundY + h / 2, zUpper + (STEP_N - 1 - i + 0.5) * STEP_TREAD);
    g.add(st);
  }

  /* ③ 柱网：檐柱 6 根（五开间）+ 金柱
     beamYCap = 柱顶标高 = 台基面(1.24) + 柱高。额枋贴它下沿，柱头栌斗/皿板也占这段
     （见 ④a）—— **额枋与屋顶的高度由这一个常量决定，柱身怎么调整都不会牵动屋面**。 */
  const colH = H - 2.35;
  const beamYCap = 1.24 + colH;
  const zFront = D/2 - 0.3, zBack = -D/2 + 0.3;
  const xs = [];
  for (let i = 0; i <= bays; i++) xs.push(-W/2 + (W/bays)*i);
  const colGeo = new THREE.CylinderGeometry(0.22, 0.26, colH, 10);
  const frontCols = [], backCols = [];
  xs.forEach(x=>{ frontCols.push({x, y:0, z:zFront}); backCols.push({x, y:0, z:zBack}); });
  const allCols = [...frontCols, ...backCols];
  // 金柱（内圈）—— ⚠️ 必须在建 InstancedMesh **之前** push 完：
  // 构造时的 count 就是实例缓冲的容量，之后再改 `count` 只会让 setMatrixAt 写到缓冲外，
  // 未初始化槽位是 0/NaN ⇒ refreshCasterBox 的包围盒变 NaN ⇒ 阴影视体全 null（shadow-cover 红）。
  [-W/2 + W/bays, W/2 - W/bays].forEach(x=>{
    allCols.push({x, y:0, z: zFront - D*0.34});
    allCols.push({x, y:0, z: zBack + D*0.34});
  });
  const colInst = new THREE.InstancedMesh(colGeo, MAT.wood, allCols.length);
  colInst.castShadow = colInst.receiveShadow = true;
  const cm = new THREE.Matrix4(), cp = new THREE.Vector3(), cq = new THREE.Quaternion(), cs = new THREE.Vector3(1,1,1);
  allCols.forEach((c, i)=>{ cp.set(c.x, 1.24 + colH/2, c.z); cm.compose(cp, cq, cs); colInst.setMatrixAt(i, cm); });
  colInst.instanceMatrix.needsUpdate = true;
  g.add(colInst);
  // 柱础
  const baseGeo = new THREE.CylinderGeometry(0.36, 0.4, 0.22, 10);
  const baseInst = new THREE.InstancedMesh(baseGeo, MAT.stoneDark, allCols.length);
  baseInst.receiveShadow = true;
  allCols.forEach((c, i)=>{ cp.set(c.x, 1.24 + 0.11, c.z); cm.compose(cp, cq, cs); baseInst.setMatrixAt(i, cm); });
  baseInst.instanceMatrix.needsUpdate = true;
  g.add(baseInst);

  /* ④a 柱头栌斗 + 皿板（2026-09-27 高精化第 3 件）
     原来柱身直接顶到额枋下沿，中间**没有任何过渡构件** —— 远看只是一根柱子插进一根梁，
     缺少"柱→枋"之间那层木头，读起来像积木而不是木构。
     真实江南做法是三段：柱头出**栌斗**（方斗，承柱头）→ 上承**皿板**（圆板过渡，
     斗与额枋之间那一层）→ 再托额枋。补上后近景能读出"柱头不是插进去的"。
     尺寸按柱径推：柱顶半径 0.22 ⇒ 斗方 0.62（斗口略出柱头一线，正好"吃"住柱头）；
     皿板 0.40/0.36 圆板、板厚 0.10。两件都是实例化 ⇒ 16 根柱共 2 个对象。
     ⚠️ **额枋与屋顶一寸没动**：斗高 0.26 + 板厚 0.10 = 0.36，柱身相应缩短 0.36，
     栌斗顶与皿板顶仍落在原柱顶标高 `beamYCap` ⇒ 不牵动 shadow-cover / 阴影视锥。 */
  const LU_DOU = 0.26, MIN_BAN = 0.10;
  const lDouGeo = new THREE.BoxGeometry(0.62, LU_DOU, 0.62);
  const lDouInst = new THREE.InstancedMesh(lDouGeo, MAT.woodRed, allCols.length);
  /* ⚠️ **不投影**（2026-09-27）：栌斗/皿板紧贴柱头、投影贡献几乎为零，却会进
     refreshCasterBox 的投射物集合把阴影盒撑大。同样的取舍见 08-assemble.js 末尾
     （"小尺寸构件在阴影里的贡献几乎不可见，关闭其投影以压低 shadow pass 的 draw call"）。 */
  lDouInst.castShadow = false; lDouInst.receiveShadow = true;
  allCols.forEach((c, i)=>{ cp.set(c.x, beamYCap - LU_DOU / 2, c.z); cm.compose(cp, cq, cs); lDouInst.setMatrixAt(i, cm); });
  lDouInst.instanceMatrix.needsUpdate = true;
  g.add(lDouInst);
  const minBanGeo = new THREE.CylinderGeometry(0.40, 0.36, MIN_BAN, 10);
  const minBanInst = new THREE.InstancedMesh(minBanGeo, MAT.woodRed, allCols.length);
  minBanInst.castShadow = false;            // 同栌斗：不进投射物集合
  minBanInst.receiveShadow = true;
  allCols.forEach((c, i)=>{ cp.set(c.x, beamYCap - LU_DOU + MIN_BAN / 2, c.z); cm.compose(cp, cq, cs); minBanInst.setMatrixAt(i, cm); });
  minBanInst.instanceMatrix.needsUpdate = true;
  g.add(minBanInst);
  // 柱身相应缩短，让出斗+板的高度（柱底仍在 1.24，柱顶降到栌斗底）
  /* ⚠️ **不 dispose 旧几何**：`makeYuanxiangHall` 返回的组会被 mergeStatics 读它的
     instanceMatrix/geometry，旧几何若在此处 dispose，一旦别处还持有引用就会渲染成空。
     直接换几何 + 让 GC 回收即可（一次性创建，无泄漏风险）。 */
  colInst.geometry = new THREE.CylinderGeometry(0.22, 0.26, colH - LU_DOU - MIN_BAN, 10);
  allCols.forEach((c, i)=>{ cp.set(c.x, 1.24 + (colH - LU_DOU - MIN_BAN) / 2, c.z); cm.compose(cp, cq, cs); colInst.setMatrixAt(i, cm); });
  colInst.instanceMatrix.needsUpdate = true;

  /* ④ 额枋（横向联系） */
  const beamY = 1.24 + colH;
  [zFront, zBack].forEach(z=>{
    const b = mesh(box(W + 0.6, 0.5, 0.32), MAT.woodRed, { name:'architrave' });
    b.position.set(0, beamY + 0.25, z); g.add(b);
  });
  // 端额枋：外侧面收在柱列线上（原来放在 ±(W/2+0.3)，外侧面到 ±10.46，
  // 在墙外露出一截无支撑的梁头）
  [-W/2 + 0.16, W/2 - 0.16].forEach(x=>{
    const b = mesh(box(0.32, 0.5, D + 0.6), MAT.woodRed);
    b.position.set(x, beamY + 0.25, 0); g.add(b);
  });

  /* ④b 雀替 + 挂落（小木作，紧贴额枋下缘）
     雀替是"梁柱交角"最直观的标志：每根檐柱两侧各一片，托在额枋下面。
     挂落挂在额枋前侧，是檐下的一道水平花边 —— 远看只是一条线，近看全是细节。 */
  {
    const fi = 1.45;                                   // 雀替高（从额枋下缘往下）
    // 檐柱列：与 xs 一致（五开间六柱）
    xs.forEach(x=>{
      { const q = makeQueTu(0.78, fi, MAT.woodRed);
        q.position.set(x - 0.39, beamY + 0.5 - fi, zFront + 0.30); g.add(q); }
      { const q = makeQueTu(0.78, fi, MAT.woodRed);
        q.scale.x = -1;
        q.position.set(x + 0.39, beamY + 0.5 - fi, zFront + 0.30); g.add(q); }
    });
    const gl = makeGuaLuo(W + 0.5, { depth: 0.34, step: 0.62 });
    gl.position.set(0, beamY + 0.5 - 0.20, zFront + 0.30);
    g.add(gl);
  }

  /* ⑤ 前檐：实心墙 + 中央大门（两扇敞开）+ 两侧长窗 */
  const doorW = 3.8, doorH = 3.5;
  // 前墙（带门洞）
  const fw = new THREE.Shape();
  fw.moveTo(-W/2, 0); fw.lineTo(W/2, 0); fw.lineTo(W/2, colH); fw.lineTo(-W/2, colH); fw.closePath();
  const dh = new THREE.Path();
  dh.moveTo(-doorW/2, 0); dh.lineTo(doorW/2, 0); dh.lineTo(doorW/2, doorH); dh.lineTo(-doorW/2, doorH); dh.closePath();
  fw.holes.push(dh);
  const frontWall = mesh(new THREE.ExtrudeGeometry(fw, { depth: 0.3, bevelEnabled: false }), MAT.wall, { name:'frontWall' });
  frontWall.position.set(0, 1.24, zFront - 0.15);
  g.add(frontWall);
  // 门槛石
  const sill = mesh(box(doorW + 0.6, 0.24, 0.56), MAT.stoneDark, { name:'doorSill' });
  sill.position.set(0, 1.24 + 0.12, zFront);
  g.add(sill);
  // 门框
  [-1, 1].forEach(sx=>{
    const jamb = mesh(box(0.22, doorH, 0.36), MAT.woodRed, { name:'doorJamb' });
    jamb.position.set(sx * (doorW/2 + 0.11), 1.24 + doorH/2, zFront);
    g.add(jamb);
  });
  const lintel = mesh(box(doorW + 0.46, 0.3, 0.36), MAT.woodRed, { name:'doorLintel' });
  lintel.position.set(0, 1.24 + doorH + 0.15, zFront);
  g.add(lintel);
  // 两扇门向内敞开
  [-1, 1].forEach(sx=>{
    const pivot = new THREE.Group();
    pivot.position.set(sx * (doorW/2 - 0.03), 1.24 + 0.12, zFront - 0.08);
    const leaf = makeLatticePanel(doorW/2 - 0.06, doorH - 0.24, 2, 5);
    leaf.position.set(-sx * (doorW/4), (doorH - 0.24)/2, 0);
    pivot.add(leaf);
    pivot.rotation.y = -sx * 1.18;          // 向室内敞开
    g.add(pivot);
  });
  // 前墙半窗（每侧两扇，下有槛墙）
  [-1, 1].forEach(sx=>{
    [4.1, 7.9].forEach((px)=>{   // 柱心之间（檐柱约在 ±2.2 / ±6 / ±9.8），长窗填满开间
      /* 正面：**落地长窗**（一间一樘，填满柱间、从台基直达额枋）。
         ⚠️ 原来是 4 樘半窗（窗顶 4.49、下面砌槛墙）—— 那是山墙/次间的做法，不是四面厅的形制。 */
      const win = makeChangChuang(3.45, 3.20, 5, 4);
      win.position.set(sx * px, 1.24 + 0.06 + 1.60, zFront + 0.34);
      g.add(win);
    });
  });
  // 室内屏风（正对大门，裱水墨山水）
  if (!HALL_FURNISH_ON){
    const screen = mesh(box(2.9, 2.6, 0.14), MAT.woodRed, { name:'screen' });
    screen.position.set(0, 1.24 + 1.52, zBack + 1.7);
    g.add(screen);
  } else {
    /* 座屏（polish8b）：外框顶 4.06 与旧板一致；画心衬板只在画心范围；画心下一道裙板；再下透空、两只抱鼓墩落地。 */
    const SZ = zBack + 1.7, F0 = 1.24;
    const fr = (w, h, x, y, nm, mat = MAT.woodRed, d = 0.12) => { const m = mesh(box(w, h, d), mat, { name: nm }); m.position.set(x, y, SZ); g.add(m); };
    fr(0.14, 2.60, -1.38, F0 + 0.22 + 1.30, 'screenStile'); fr(0.14, 2.60, 1.38, F0 + 0.22 + 1.30, 'screenStile');
    fr(2.90, 0.12, 0, F0 + 2.76, 'screenRail');                         // 上抹头（顶 4.06）
    fr(2.62, 0.08, 0, F0 + 0.80, 'screenRail');                         // 裙板下抹头
    fr(2.62, 0.08, 0, F0 + 0.80 + 0.44, 'screenRail');                  // 画心下抹头
    fr(2.62, 0.36, 0, F0 + 1.02, 'screenSkirt', MAT.woodDark, 0.05);     // 裙板（深一档）
    fr(2.62, 1.46, 0, F0 + 1.24 + 0.04 + 0.73 + 0.04, 'screenBacking', MAT.woodRed, 0.04);   // 画心衬板（背面不透）
    for (const sx of [-1, 1]){
      fr(0.16, 0.22, sx * 1.38, F0 + 0.11, 'screenFoot', MAT.woodDark, 0.62);                  // 墩子
      const drum = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 20), MAT.woodDark, { name:'screenDrum' });
      drum.rotation.z = Math.PI / 2; drum.position.set(sx * 1.38, F0 + 0.30, SZ); g.add(drum);  // 抱鼓
    }
  }
  const inkMat = new THREE.MeshStandardMaterial({ map: makeInkWashTex(), roughness:0.88, metalness:0.0 });
  const screenPanel = mesh(new THREE.PlaneGeometry(2.5, 1.9), inkMat, { name:'screenPanel' });
  screenPanel.position.set(0, 1.24 + 1.78, zBack + 1.78);   // 抬高，避开案几遮挡
  g.add(screenPanel);
  // 室内陈设：主位（条案 + 左右各一太师椅，面向大门）+ 陪位（两侧各二，相向而坐）
  const furnY = 1.24;
  if (HALL_FURNISH_ON) g.add(makeHallFurnishing(furnY, zBack, colH));
  else {
    const altar = mesh(box(2.4, 0.12, 0.52), MAT.woodRed, { name:'altarTable' });   // 条案
    altar.position.set(0, furnY + 0.94, zBack + 2.35);
    g.add(altar);
    [-1.0, 1.0].forEach(sx=>{
      const leg = mesh(box(0.1, 0.92, 0.1), MAT.woodDark, { name:'tableLeg' });
      leg.position.set(sx, furnY + 0.46, zBack + 2.35);
      g.add(leg);
    });
  }
  const makeChair = (x, z, ry)=>{
    const ch = new THREE.Group();
    /* ⚠️ 2026-11-02 老黄："主客人坐下后，跟座椅穿模了"。
       实测（outputs/_diag/hall-sit2-20261102）：主位髋 1.815、膝 1.701、大腿外侧到
       x −1.567，而**扶手内侧面在 −1.61、外沿 −1.64** —— 长袍下摆从髋部垂到地面
       （0.57m），侧向铺开就正好从扶手底下钻出去，画面上一大块蓝布穿过扶手和椅腿。
       原尺寸是照"瘦人坐硬板椅"捏的：坐面 0.64 宽、扶手 ±0.29，扶手离身体只有 3cm。
       改成坐面 0.74、扶手 ±0.35（太师椅本来就是宽大扶手椅）：扶手**内侧净空**从
       ±0.26 变成 ±0.32，每侧多 6cm，长袍的侧向铺展就能落进扶手之内。
       ⚠️⚠️ 2026-11-07 老黄第三次报（截图：袍子垂穿椅腿 + 压进坐面）。顶点级实测
       （outputs/_diag/chair-clip-attrib-20261107，椅子实体盒做点内判定）：
         · 主人 106 个顶点在**后椅腿**盒内、153 个在**坐面板**盒内；
         · 客人 261 个在前椅腿、238 个坐面 —— 全部来自**蒙皮袍摆**。
       先试过收裙摆（HALL_SIT.skirtLen 0.72→0.58、skirtRad 1.06→0.92，运行时
       scale 实测确认生效 0.92/0.762），穿插计数**一个没少** ⇒ 袍子基宽本来就大于
       椅子内宽，靠压缩救不回来（这正是 2026-11-02 那条注释已经说过的结论）。
       所以这一轮改**椅子本体**，两处让位：
         ① 坐面板厚度 0.09 → 0.05（上表面位置不变，只是底面抬高 4cm）：
            袍摆从髋后垂下来时贴的是坐板**底面**，板越厚压得越多；
         ② 后腿从 z −0.23 **往后**移到 −0.27（远离袍摆垂落通道），前腿从 +0.23 往外到 +0.27
          （同一条道理：客人腿长，袍摆跨过椅面前沿后落到前腿那一圈）。
       ⚠️ 第一版试过"后腿往椅心收 8cm"，实测反而更糟（穿后腿的顶点 106 → 209）：
          袍摆是从髋后**往下垂**，垂落通道在椅子后方，腿往里收正好堵在这条通道上。
          方向反了，记在这里免得下次再试。
       ⚠️ 坐板变薄只动底面（中心 y 从 0.47 调到 0.49，上表面仍是 1.755）——
          人坐的高度、膝的支点都不变。 */
    /* ⚠️⚠️ 2026-11-09 老黄第四次报（截图：主人坐姿穿模，客人也有）。
       前三次都在收裙摆、改腿位、扩椅子，**方向一直是错的** —— 这一轮用正确的量法
       （蒙皮顶点走 applyBoneTransform；旧探针直接乘 matrixWorld 拿到的是绑定姿态，
        数值全部不可信）把 174 个穿模顶点逐一定位到骨，真因完全不是袍摆：
         · 主人：**手/手指 46 个**（左手 13 个陷在靠背 z −0.28 那一层、右手 17 个
           陷在坐面 y +0.47 那一层）+ 大腿根 Hips 18 + 前臂 18 + 50 个刚性件；
             袍摆（Skirt*）一共只有 9 个，且都在前椅腿外沿 —— 那才是椅子该让的位。
         · 客人：只有 5 个（小腿 1.9cm），基本是干净的。
       ⇒ 这是"坐姿手位没有下过功夫"造成的，不是家具尺寸问题。
          实测扩椅子（坐面 0.74→0.80、靠背后移 3cm）后穿模数 180 → 176，**几乎不变**：
          袍子和手把多出来的空间整个填满了。所以椅子**保持原尺寸**（那 9 个袍摆顶点
          另按其位置单独处理，见 HALL_SIT 的 sideLift）。
       ⚠️ 改这里之前务必先跑 outputs/_diag/seat-vert-map-20261109.mjs 拿逐骨分布，
          别再用"乘 matrixWorld"那个错量法（它会给出完全不同的、假的结论）。 */
    /* ⚠️⚠️ 2026-12-10 老黄第六次报（"主堂喝茶时，主客人在椅子上坐着是穿模的"）——这次换了量法：
       逐**三角边**与椅件实体盒做 slab 相交（点内判定漏掉"整条边横穿 5~8cm 薄板"），并拍侧面图。
       真因两条，都不是袍子：
         ① 人坐在**座面前沿**：髋心离椅背 0.3m 以上，臀部从座板前缘往下沉（主人臀面比座面低 18cm、
            客人低 7cm），扶手横杆正好插进上身侧面；
         ② 座面对这两件人物资产**太高**：小腿 0.38、踝→趾 ~0.08，而原座面 0.515 ⇒ 臀部坐上座面时
            脚尖离地 13~23cm。前五轮都是在"脚要着地"与"屁股不进座板"之间二选一，只能互相折中。
       修法（椅 + 人一起改，见 16-actors 的 SEAT / HALL_SIT 同日注释）：
         · 座面整体降 CHAIR_DROP（0.10）：座面顶 0.515 → 0.415，椅腿随之变短，扶手同降；
           靠背顶 / 搭脑 / 背板心不动（高靠背仍是官帽椅的样子，只是靠背往下多出 0.10 接到座面）；
         · 人往后坐到座心偏后、背贴近靠背。 */
    const CHAIR_DROP = 0.10;
    const CW = 0.74;
    const seat = mesh(box(CW, 0.05, 0.58), MAT.woodRed, { name:'chairSeat' });
    seat.position.set(0, 0.49 - CHAIR_DROP, 0); ch.add(seat);
    const back = mesh(box(CW, 0.66 + CHAIR_DROP, 0.08), MAT.woodRed, { name:'chairBack' });
    back.position.set(0, 0.83 - CHAIR_DROP / 2, -0.25); ch.add(back);
    /* polish8b：官帽椅"搭脑"—— 靠背顶上一根两端出头、微微上翘的横梁，是这类椅子最可辨认的一笔。
       只加在靠背**顶上**（y 1.16 以上、z 与靠背同层），不碰坐面 / 扶手 / 腿的任何净空（穿模史见上）。 */
    if (HALL_FURNISH_ON){
      const rail = mesh(box(CW + 0.16, 0.05, 0.07), MAT.woodRed, { name:'chairCrest' });
      rail.position.set(0, 1.185, -0.25); ch.add(rail);
      for (const e of [-1, 1]){
        const tip = mesh(box(0.07, 0.05, 0.07), MAT.woodRed, { name:'chairCrestTip' });
        tip.position.set(e * (CW / 2 + 0.07), 1.205, -0.25); tip.rotation.z = e * 0.35; ch.add(tip);
      }
      const splat = mesh(box(0.26, 0.48, 0.012), MAT.woodDark, { name:'chairSplat' });   // 背板心：深一档的"瘿木"嵌板，只贴靠背**背面**
      splat.position.set(0, 0.85, -0.297); ch.add(splat);
    }
    [-0.32, 0.32].forEach(lx=>{
      [0.27, -0.27].forEach(lz=>{
        const lg = mesh(box(0.08, 0.47 - CHAIR_DROP, 0.08), MAT.woodDark, { name:'chairLeg' });
        lg.position.set(lx, (0.47 - CHAIR_DROP) / 2, lz); ch.add(lg);
      });
    });
    // 扶手
    /* ⚠️⚠️ 2026-11-09 老黄第五次报（坐姿穿模），这次终于量到真因：
       前四次全在动人物（收裙摆 / 挪腿 / 扩椅子），没一次动过**扶手**。
       逐顶点定位到骨之后才看清 —— 扶手是横在**手臂正旁边**的一道杠：
         x ±0.35（扶手内沿 ±0.32）、y 台基 +0.69~0.75、z −0.27~+0.23。
       人一坐下，上臂就在 x ±0.25 一带、肘的高度正好落在 +0.5~+0.7 ⇒
       手怎么摆都会被这道杠拦住：往下垂进坐面、往上撞扶手（实测把肘抬起来
       反而多出 90 个顶点顶进扶手内沿）。
       修法：**扶手往外 + 往上让**，不取消（取消会让太师椅失去它最像太师椅的部件）：
         x ±0.35 → ±0.41（内沿 ±0.32 → ±0.38，净空多 6cm）
         y +0.72 → +0.80（抬到上臂之上，手臂从它底下穿过）
       实测（outputs/_diag/seat-arm-sweep-20261109 + seat-clip2）：见提交说明。
       ⚠️ 别再把扶手往回改 —— 这是"人 vs 家具"里唯一还没让过位的一方。 */
    [-0.41, 0.41].forEach(lx=>{
      const arm = mesh(box(0.06, 0.06, 0.5), MAT.woodRed, { name:'chairArm' });
      arm.position.set(lx, 0.80 - CHAIR_DROP, -0.02); ch.add(arm);
    });
    ch.position.set(x, furnY, z);
    ch.rotation.y = ry;
    return ch;
  };
  // 主位：条案前左右各一，面向大门（+Z）（比 −13.6 后移 6cm，让就座者小腿与前袍完全落在座面前沿之外）
  g.add(makeChair(-1.35, zBack + 2.84, 0));
  g.add(makeChair( 1.35, zBack + 2.84, 0));
  // 陪位：两侧各二，侧对大门、相向而坐
  [-1, 1].forEach(sx=>{
    [1.6, 3.2].forEach(dz=>{
      g.add(makeChair(sx * 6.8, zBack + dz, -sx * Math.PI / 2));
    });
  });
  // 后檐墙（白粉墙）
  const backWall = mesh(box(W + 0.6, colH - 0.2, 0.28), MAT.wall, { name:'backWall' });
  backWall.position.set(0, 1.24 + (colH - 0.2)/2, zBack - 0.28);
  g.add(backWall);
  // 两侧山墙（实心白粉墙）+ 各开一扇长窗
  [-1, 1].forEach(sgn=>{
    const sw = mesh(box(0.3, colH - 0.2, D + 0.4), MAT.wall, { name:'sideWall' });
    sw.position.set(sgn*(W/2 + 0.02), 1.24 + (colH - 0.2)/2, 0);
    g.add(sw);
    // 山墙半窗（每侧两扇，下有槛墙）
    [-2.0, 2.0].forEach((off, oi)=>{
      const win = makeJiangnanWindow(1.9, 2.2, oi === 0 ? 'ice' : 'bujunjin');
      win.position.set(sgn * (W/2 + 0.34), 1.24 + 1.05 + 1.1, off);
      win.rotation.y = sgn * Math.PI/2;
      g.add(win);
    });
  });

  /* ⑥ 屋顶：单檐歇山顶 */
  const roofH = 3.0;
  const roof = makeChineseRoof({
    w: W + 4.6, d: D + 4.6, hRidge: roofH, ridgeLen: W, lift: 1.15,
    /* 瓦色分档（2026-11-22 · 美术批次 #9）：主堂用深黛 roofHall —— 瓦色深浅即等级
       （正厅最深），游廊/亭/马厩保持 MAT.roof 浅灰蓝。材质定义与积雪登记见 01-materials。 */
    mat: MAT.roofHall,
    /* ⚠️ ridgeLen 原来取 W−6：正脊只占面阔的 70%，收山宽 5.3m（≈0.84·D），
       于是两端坡比主坡缓得多（0.28 vs 0.48），不像歇山。
       让端坡与主坡同陡的收山宽 = 山花底高 / 主坡在山花处的坡度
       = (0.397·hRidge) / (3.31/D) ≈ 2.3m ⇒ 正脊半长 ≈ 面阔/2 —— 正是"正脊长≈面阔"的传统比例。 */
  });
  roof.position.y = 1.24 + colH + 0.5;
  g.add(roof);
  // 天花（望板）：封住屋顶下缘，消除透视穿视
  const hallCeil = makeCeiling(W + 0.4, D + 0.4, 1.24 + colH + 0.44);
  g.add(hallCeil);

  /* ⑦ 挑檐椽头：沿用原始的方块形制与高度。
     只有两处与原始不同 —— 长度从 2.3 收到 1.3：
     椽中心在 z=±(D+3.4)/2，而屋面边缘在 ±(D+4.6)/2，两者只差 0.6；
     2.3 长的椽外端会挑出檐口 0.55，在四角翼角起翘处看着像凭空伸出的横梁。
     收到 1.3 后只露一个椽头（2026-09-30 起再沿进深退 0.20，见下方长注释）。 */
  const zEave  = (D + 3.4) / 2;
  /* ── 檐口两排圆头的几何关系（2026-09-30 三轮实测收敛；改这里之前务必读完）──
     瓦当排：z = ±(D+4.6)/2 = ±6.3，中心高 = 檐口面 +0.006（03-factory 第 ⑥ 段）。
     椽头排（圆椽：长 1.3、半径 0.09）：原先 z = ±(D+3.4)/2 = ±5.7，外端挑到 6.35
     —— 与瓦当排**几乎同一个进深**，只是低了 0.31m。老黄截图指认"红头顶进蓝盘"。
     ⚠️ 三轮 A/B 澄清了两件事（别再凭"看着像穿模"去调下压量）：
       ① 三维上**从未相交**：探针量两排最近实例中心距 min 0.514m，而两圆头半径和
          只有 0.195m（净空 0.32m）⇒ 看到的是**仰视下的透视重叠**，不是网格互穿。
          所以"只调下压多少"永远修不好它。
       ② 让它读开的真正变量是**进深错位**，不是压得更低：
          只下压 0.10m（页内 A/B）→ 咬合照旧、椽头还显得挂得太低；
          只里收 0.20m       → 椽头沿屋面坡度被抬高，咬合反而加重到五六成；
          **里收 0.20 + 再下压 0.06** → 三臂里唯一读作"瓦当在上、椽头在下、
          中间一道连续檐口阴影缝"的一版（咬合 ≤一成，且不脱开、不吊脚）。
     最终取：z 退 0.20（外端落到 6.15，退到瓦当排之后）；高度基准仍取**檐口线**
     （hAt(x, ±zEave)）⇒"椽头沿檐口曲线逐根抬起"的翼角做法不变；下压 0.48。 */
  const zRaftInset = 0.20;                   // 椽头往里退：退到瓦当排之后（错开进深）
  const rafterDrop = 0.48;                   // 相对檐口线的高度基准（0.22 → 0.42 → 0.48）
  const nR = 34;
  const roofBaseY = 1.24 + colH + 0.5;
  const hAt = roof.userData.heightAt;        // 屋面高度场
  const rafters = [];
  for (let i = 0; i < nR; i++){
    const x = -W/2 - 1.9 + ((W + 3.8)/nR) * i;
    [1, -1].forEach(sgn=>{
      /* 高度基准 = 檐口线（与瓦当同一条线）：两排的垂直关系沿整条檐口恒定；
         沿 x 仍逐根跟随檐口曲线 ⇒ 翼角照旧抬起（真实翼角椽就是这么做的）。
         另：北檐（sgn<0）几何的"斜削"开在 +z 端，不转 180° 切口就朝内 ——
         加上 ry 之后两侧檐口都是"飞椽头朝外"，形制一致。 */
      rafters.push({ x, y: roofBaseY + hAt(x, zEave) - rafterDrop,
                     z: sgn * (zEave - zRaftInset), ry: sgn > 0 ? 0 : Math.PI });
    });
  }
  /* ⚠️ 2026-09-27（高精化 D1）：原来这里是 `instancedBoxes(..., [0.18,0.18,1.3])` ——
     截面是**纯方块**，一排贴在檐口读作"贴了排方块"。改为**圆截面 + 椽头斜削**
     （真实江南飞椽的做法）。半径 0.09 = 与原方块半宽 0.09 同量级，视觉占位不变。
     ⚠️ **只改远香堂这一处**：`instancedBoxes` 是共用函数（游廊/水榭的檐檩、吊坠也走它），
        那些位置的方块是对的（垫块/短构件本就不该是圆），所以新写了
        `instancedRoundRafters` 而没有改 `instancedBoxes`。 */
  const rAfter = instancedRoundRafters(rafters, MAT.woodDark, 0.09, 1.3);
  if (rAfter) g.add(rAfter);
  /* 檐檩：压在檐椽下的横梁。
     ⚠️ 不能做成一根通长直料 —— 屋面沿面宽是**翘曲**的：
     檐口线处 x=0 屋面在 6.46，x=±10 处已升到 7.15。直料两端必然脱离屋面约 0.8 米，
     看上去就是一根凭空悬着的主梁（缩短长度也救不了，因为它还是不跟曲线）。
     所以按 21 段逐段贴合屋面，段间高差不到 0.04，视觉上仍是一条连续的檩。 */
  const NP = 21;
  const purlinSegs = [];
  for (let i = 0; i < NP; i++){
    const x = -W/2 + (W/(NP-1)) * i;
    [1, -1].forEach(sgn=>{
      const z = sgn * zEave;
      purlinSegs.push({ x, y: roofBaseY + hAt(x, z) - 0.38, z });
    });
  }
  const purlinInst = instancedBoxes(purlinSegs, MAT.woodRed, [W/(NP-1) + 0.05, 0.3, 0.3]);
  if (purlinInst) g.add(purlinInst);
  // 檐下斗拱：每攒按自己的净空纵向拉伸 —— 底坐在额枋顶面，顶顶住屋面下缘。
  // 屋面在墙线处可以比额枋高出 0.7~1.1 米（越靠端间越高），
  // 固定高度的斗拱必然吊在中间；拉伸后它就成了名副其实的「额枋→屋面」连接件。
  const beamTop = beamY + 0.5;                 // 额枋顶面
  // 斗拱在水平面占 1.02×1.02（横拱/纵拱），而屋面是个斜面 —— 越靠近檐口越低。
  // 必须取「斗拱所跨范围内屋面最低的那一点」来定高，否则靠檐口一侧会穿出瓦面。
  const DG_HX = 0.52, DG_HZ = 0.52;
  const dg = [];
  for (let i = 0; i <= bays*2; i++){
    const x = -W/2 + (W/(bays*2))*i;
    [[zFront, 0], [zBack, Math.PI]].forEach(([z, ry])=>{
      let minH = Infinity;
      for (const sx of [x - DG_HX, x, x + DG_HX])
        for (const sz of [z - DG_HZ, z, z + DG_HZ])
          minH = Math.min(minH, hAt(sx, sz));
      const clearance = roofBaseY + minH - 0.05 - beamTop;
      dg.push({ x, y: beamTop, z, ry, sy: Math.max(1, clearance / DOUGONG_H) });
    });
  }
  const dgInst = instancedGeo(makeDougongGeo(), dg, MAT.woodRed);
  if (dgInst) g.add(dgInst);

  /* ⑧ 匾额「远香堂」+ 对联 */
  const plaqueW = 4.6, plaqueH = 1.35;
  const plaqueTex = makePlaqueTex(SITE_LABELS.hallPlaque);       // 主堂匾额（名字见 03a-names）
  const plaque = mesh(new THREE.PlaneGeometry(plaqueW, plaqueH),
    makePlaqueMaterial(plaqueTex),
    { name:'plaque' });
  plaque.position.set(0, beamY - 0.05, zFront + 0.19);
  g.add(plaque);
  // 自拟对联：面对堂门时右上联、左下联；两侧分别写，不复用同一串字。
  [[1, HALL_COUPLET.upper], [-1, HALL_COUPLET.lower]].forEach(([sgn, text])=>{
    const coupletTex = makePlaqueTex(text, true);
    const coupletMat = makePlaqueMaterial(coupletTex);
    const c = mesh(new THREE.PlaneGeometry(0.72, 2.9), coupletMat, { name:'couplet' });
    c.position.set(sgn*(W/bays)*0.5, 1.24 + colH*0.52, zFront + 0.17);
    g.add(c);
  });

  return g;
}

/* 荷风四面亭：临水四角卷棚歇山顶水榭 */
export function makeWaterPavilion(){
  const g = new THREE.Group();
  const W = 8, D = 7, colH = 3.5;

  /* 台基：前缘悬挑切入水面 */
  const base = mesh(box(W + 2.2, 0.9, D + 2.2), MAT.stone, { name:'pavilionBase' });
  base.position.set(0, 0.45 - 0.35, 0);
  g.add(base);
  const edge = mesh(box(W + 2.4, 0.12, D + 2.4), MAT.stoneDark);
  edge.position.set(0, 0.56, 0); g.add(edge);

  /* 四角柱 */
  const corners = [[-1,-1],[1,-1],[1,1],[-1,1]];
  corners.forEach(([sx, sz])=>{
    const c = makeColumn(colH, 0.22);
    c.position.set(sx*(W/2 - 0.35), 0.55 + colH/2, sz*(D/2 - 0.35));
    g.add(c);
    const cb = mesh(new THREE.CylinderGeometry(0.34,0.38,0.2,10), MAT.stoneDark);
    cb.position.set(sx*(W/2 - 0.35), 0.65, sz*(D/2 - 0.35));
    g.add(cb);
  });

  /* 额枋 */
  [1, -1].forEach(sz=>{
    const b = mesh(box(W - 0.2, 0.42, 0.26), MAT.woodRed);
    b.position.set(0, 0.55 + colH + 0.2, sz*(D/2 - 0.35)); g.add(b);
  });
  [1, -1].forEach(sx=>{
    const b = mesh(box(0.26, 0.42, D - 0.2), MAT.woodRed);
    b.position.set(sx*(W/2 - 0.35), 0.55 + colH + 0.2, 0); g.add(b);
  });

  /* 三面格窗（含不透明衬板）+ 上部墙板，面水一侧敞开 */
  const panelH = colH - 0.62;
  // 后墙（+Z 侧）
  const back = makeLatticePanel(W - 0.5, panelH, 4, 4, MAT.woodDark, MAT.latticeBackOut);
  back.position.set(0, 0.55 + 0.5 + panelH/2, D/2 - 0.35);
  g.add(back);
  // 左右侧
  /* 2026-10-29 老黄："最后返回凉亭站在抚琴人旁边听抚琴人弹奏" ——
     原先三面全是格窗 + 坐槛、只有临水一面敞开，从岸上根本走不进去（演出只能穿墙）。
     这里在南侧（组局部 −X ⇒ 世界 +Z，靠岸那一侧）开一道 1.10m 的**落地门洞**：
     两侧格窗各留 2.70m、坐槛同样断开，门洞里补一条门槛石；
     门外再补四级石阶（台面 0.62、门外地面约 −0.19，每级 0.16m）。 */
  const DOOR = 1.10;
  [1, -1].forEach(sx=>{
    if (sx === -1){
      const rest = (D - 0.5 - DOOR) / 2;
      for (const s of [1, -1]){
        const p = makeLatticePanel(rest, panelH, 4, 4, MAT.woodDark, MAT.latticeBackOut);
        p.position.set(-(W/2 - 0.35), 0.55 + 0.5 + panelH/2, s * (DOOR/2 + rest/2));
        p.rotation.y = -Math.PI/2;
        g.add(p);
      }
    } else {
      const s = makeLatticePanel(D - 0.5, panelH, 4, 4, MAT.woodDark, MAT.latticeBackOut);
      s.position.set(sx*(W/2 - 0.35), 0.55 + 0.5 + panelH/2, 0);
      s.rotation.y = sx * Math.PI/2;
      g.add(s);
    }
    // 格窗上方的墙板（到额枋）—— 南侧照旧通长，当门楣
    const band = mesh(box(0.26, colH - panelH - 0.52, D - 0.3), MAT.wall, { name:'pavBand' });
    band.position.set(sx*(W/2 - 0.35), 0.55 + 0.5 + panelH + (colH - panelH - 0.52)/2, 0);
    g.add(band);
  });
  const bandB = mesh(box(W - 0.5, colH - panelH - 0.52, 0.26), MAT.wall, { name:'pavBandBack' });
  bandB.position.set(0, 0.55 + 0.5 + panelH + (colH - panelH - 0.52)/2, D/2 - 0.35);
  g.add(bandB);
  // 坐槛（三面；南侧在门洞处断开）
  {
    const restSeat = (D - 0.8 - DOOR) / 2;
    for (const s of [1, -1]){
      const seat = mesh(box(0.5, 0.16, restSeat), MAT.wood);
      seat.position.set(-(W/2 - 0.35), 0.55 + 0.5, s * (DOOR/2 + restSeat/2));
      g.add(seat);
    }
    const seatN = mesh(box(0.5, 0.16, D - 0.8), MAT.wood);
    seatN.position.set((W/2 - 0.35), 0.55 + 0.5, 0); g.add(seatN);
  }
  const seatB = mesh(box(W - 0.8, 0.16, 0.5), MAT.wood);
  seatB.position.set(0, 0.55 + 0.5, D/2 - 0.35); g.add(seatB);
  /* 南门洞：门槛石 + 门外四级石阶。
     ⚠️ 台面 0.62、门外地面实测 −0.19 ⇒ 每级 0.16、踏面 0.26（1.04m 投影）。
     石阶盒高 1.0、中心按"顶面 − 0.5"放 ⇒ 底部埋进坡里，不会在草上悬空。 */
  {
    const sill = mesh(box(0.62, 0.10, DOOR + 0.16), MAT.stoneDark);
    sill.position.set(-(W/2 - 0.35), 0.62 + 0.05, 0);
    g.add(sill);
    const tops = [0.49, 0.33, 0.17, 0.01];
    tops.forEach((top, i)=>{
      const st = mesh(box(0.26, 1.0, 1.60), MAT.stone, { name: 'pavStep' + (i + 1) });
      st.position.set(-(W + 2.2) / 2 - 0.20 - i * 0.26, top - 0.5, 0);
      g.add(st);
    });
  }

  /* 四角歇山顶 */
  // 同上：正脊取面阔，端坡才与主坡同陡
  const roof = makeChineseRoof({ w: W + 3.2, d: D + 3.2, hRidge: 2.1, ridgeLen: W, lift: 0.9 });
  roof.position.y = 0.55 + colH + 0.42;
  g.add(roof);
  // 天花
  const pavCeil = makeCeiling(W - 0.2, D - 0.2, 0.55 + colH + 0.36);
  g.add(pavCeil);

  /* 匾额「荷风四面」（面水一侧，-Z 敞开面） */
  const tex = makePlaqueTex(SITE_LABELS.pavilionPlaque);           // 凉亭匾额（名字见 03a-names）
  const pl = mesh(new THREE.PlaneGeometry(3.2, 0.95),
    makePlaqueMaterial(tex), { name:'pavilionPlaque' });
  pl.position.set(0, 0.55 + colH - 0.3, -(D/2 - 0.26));
  pl.rotation.y = Math.PI;
  g.add(pl);

  return g;
}

/* 游廊：沿折线路径生成多段双坡顶廊道 */
export function makeCorridor(points, width = 3.0){
  const g = new THREE.Group();
  const colH = 2.9;
  const deckY = 0.16;                         // 廊面高于草地，形成可走廊道
  const deckTh = 0.22;
  const deckTop = deckY + deckTh / 2;
  for (let i = 0; i < points.length - 1; i++){
    const a = points[i], b = points[i+1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(-dz, dx);         // 绕 Y 轴朝向（局部 +X 对齐走向）
    const seg = new THREE.Group();
    const segCx = (a.x + b.x) / 2, segCz = (a.z + b.z) / 2;
    const cosA = Math.cos(ang), sinA = Math.sin(ang);
    const toWorld = (lx, ly, lz) => ({
      x: segCx + cosA * lx + sinA * lz,
      y: ly,
      z: segCz - sinA * lx + cosA * lz,
    });

    // 廊道铺面：青石板落地，避免廊柱/美人靠悬空在草地上
    /* ⚠️ 2026-12-09：这里原来写的是 `MAT.paving`，而 **MAT 里从来没有这个键** ——
       `mesh(geo, undefined)` 被 three 兜底成纯白 MeshBasicMaterial（不吃光照），
       白天混在强光里看不出来，入夜四段廊道变成四块发光白板（上元灯夜被老黄拍到）。
       ⇒ 就地按段建材质，不往 MAT 里加键：铺地贴图的 repeat 必须随廊段尺寸走，
         共享一个 MAT 键做不到（那样要么拉花、要么四段被迫同一比例）。
       同形状的静默失败已由 probe/mat-key-guard.mjs 钉住。 */
    const deckTex = pavingTex.clone();
    deckTex.needsUpdate = true;
    deckTex.repeat.set(len / 2.6, (width + 0.18) / 2.6);
    const deckNormal = pavingNormalTex.clone();
    deckNormal.needsUpdate = true;
    deckNormal.repeat.copy(deckTex.repeat);
    const deckMat = registerWeatherRoles(
      new THREE.MeshStandardMaterial({ map: deckTex, normalMap: deckNormal,
        roughness: 0.82, metalness: 0.02, envMapIntensity: 0.5 }), { snow: 1, wet: 1 });
    const deck = mesh(box(len + 0.18, deckTh, width + 0.18), deckMat, { name:'corridorDeck' });
    deck.position.set(0, deckY, 0);
    deck.receiveShadow = true;
    seg.add(deck);
    const deckEdge = mesh(box(len + 0.22, 0.08, 0.12), MAT.stoneDark, { name:'corridorDeckEdge' });
    deckEdge.position.set(0, deckY + deckTh / 2 - 0.03, width / 2 + 0.05);
    deckEdge.castShadow = false; deckEdge.receiveShadow = true;
    seg.add(deckEdge);
    const deckEdge2 = deckEdge.clone();
    deckEdge2.position.z = -(width / 2 + 0.05);
    seg.add(deckEdge2);

    // 双坡顶（两片斜面 + 檐口封边）：中间高、两侧低
    [-1, 1].forEach(sgn=>{
      const slope = mesh(makeCorrugatedSlab(len + 0.36, 0.16, width*0.66), MAT.roof, { name:'corridorRoof' });
      slope.position.set(0, deckTop + colH + 0.84, sgn*width*0.28);
      slope.rotation.x = sgn * 0.38;          // 外沿向下
      seg.add(slope);
      const fascia = mesh(box(len + 0.4, 0.22, 0.1), MAT.ridge, { name:'corridorFascia' });
      fascia.position.set(0, deckTop + colH + 0.44, sgn*(width*0.28 + 0.92));
      seg.add(fascia);
    });
    const ridge = mesh(box(len + 0.4, 0.2, 0.26), MAT.ridge);
    ridge.position.set(0, deckTop + colH + 1.28, 0); seg.add(ridge);
    // 天花（望板）
    const cCeil = mesh(box(len, 0.07, width), MAT.woodDark, { cast:false, name:'corridorCeiling' });
    cCeil.position.set(0, deckTop + colH + 0.34, 0); seg.add(cCeil);

    // 柱列（两侧，每 2.6 米一对）
    const n = Math.max(2, Math.round(len / 2.6));
    for (let k = 0; k <= n; k++){
      const t = k / n, px = -len/2 + len*t;
      [-1, 1].forEach(sgn=>{
        const pz = sgn * (width / 2 - 0.16);
        const w = toWorld(px, 0, pz);
        const gh = groundHeight(w.x, w.z);
        const footingH = Math.max(0.18, deckTop - gh + 0.08);
        const footing = mesh(box(0.42, footingH, 0.42), MAT.stoneDark, { name:'corridorFooting' });
        footing.position.set(px, gh + footingH / 2, pz);
        footing.castShadow = false; footing.receiveShadow = true;
        seg.add(footing);
        const base = mesh(box(0.34, 0.08, 0.34), MAT.stone, { name:'corridorColumnBase' });
        base.position.set(px, deckTop + 0.04, pz);
        base.castShadow = false; base.receiveShadow = true;
        seg.add(base);
        const c = makeColumn(colH, 0.16);
        c.position.set(px, deckTop + colH / 2, pz);
        seg.add(c);
      });
    }
    // 额枋
    [-1, 1].forEach(sgn=>{
      const b = mesh(box(len, 0.24, 0.18), MAT.woodRed);
      b.position.set(0, deckTop + colH + 0.22, sgn*(width/2 - 0.16));
      seg.add(b);
    });
    // 挂落（檐下花牙子，实例化）
    const drops = [];
    for (let k = 0; k < Math.floor(len/0.75); k++){
      drops.push({ x: -len/2 + 0.75*k + 0.4, y: deckTop + colH + 0.02, z: width/2 - 0.16, ry:0 });
      drops.push({ x: -len/2 + 0.75*k + 0.4, y: deckTop + colH + 0.02, z: -(width/2 - 0.16), ry:0 });
    }
    const dropInst = instancedBoxes(drops, MAT.woodDark, [0.14, 0.34, 0.12]);
    if (dropInst) seg.add(dropInst);
    // 美人靠（一侧座栏）
    const rail = mesh(box(len, 0.12, 0.42), MAT.wood, { name:'meirenkao' });
    rail.position.set(0, deckTop + 0.85, width/2 - 0.28); seg.add(rail);
    const railBack = mesh(box(len, 0.1, 0.14), MAT.wood);
    railBack.position.set(0, deckTop + 1.32, width/2 - 0.12); seg.add(railBack);

    seg.position.set(segCx, 0, segCz);
    seg.rotation.y = ang;
    g.add(seg);

    // 沿额枋垂挂紫藤
    const nW = Math.max(2, Math.round(len / 3.4));
    for (let k = 0; k < nW; k++){
      const px = -len/2 + len * ((k + 0.5) / nW);
      const w = makeWisteria(3);
      w.position.set(px, deckTop + colH + 0.26, width/2 - 0.16);
      seg.add(w);
    }
  }
  return g;
}

bootMark('§4 建筑');