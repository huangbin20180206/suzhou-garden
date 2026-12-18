// 04a-hall-furnishing: 厅堂陈设（远香堂正位翘头案 + 东瓶西镜 + 座屏 + 六角宫灯）
//   2026-12-18 硬化批七：从 04-buildings.js 原 L15–128 整簇原样搬出（114 行，注释与函数体逐字节未改；
//   仅 HALL_FURNISH_ON 的 const 前补 export）。为什么单独成文件：陈设只吃 THREE / mesh / box / MAT / HALL_GLOW，
//   与建筑主体（台基、柱梁、屋顶、匾额）互不依赖；04-buildings.js 超过 800 行软限，整簇搬出后退出债务台账。
//   逃生口 ?furnish=0 仍由 HALL_FURNISH_ON 判定，04-buildings 只读引入。
import { THREE } from '../vendor.js';
import { mesh, box } from './03-factory.js';
import { MAT, HALL_GLOW } from './01-materials.js';

/* ══ 厅堂陈设（2026-12-04 polish8b · 老黄"富庶、低调的奢华"）══════════════════════════
   旧版：一块 2.4m 方板 + 两根方腿当条案，案上只有文房 —— 读作"会议室长桌"。
   苏州厅堂的正位陈设是**翘头案 + 东瓶西镜**（案两端：东置瓷瓶、西置镜屏，取"平平静静"），
   案前八仙桌、两侧官帽椅；梁下悬宫灯。这里做：
     · 翘头案：案面两端上翘、牙板 + 牙头、四腿内收、两端挡板（实心起线）；面高不变（文房仍落在 furnY+1.00）；
     · 东青花梅瓶（素瓶不插枝）、西镜屏（铜镜 + 红木座）；
     · 屏风改座屏：边框 + 裙板 + 抱鼓墩，脚下透空（旧版一整块 2.9×2.6 实心板，从案下看去像一堵红墙）；
     · 两盏六角宫灯：红木框 + 绢面（夜里随窗纸透暖同通道点亮）+ 朱红流苏，挂在天花下；
   全部是静态网格，mergeStatics 会按材质并批。逃生口 ?furnish=0（回到旧条案、无宫灯/瓶/镜、椅无搭脑）。 */
export const HALL_FURNISH_ON = !(typeof location !== 'undefined' && /[?&]furnish=0(?:&|#|$)/.test(location.search || ''));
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
