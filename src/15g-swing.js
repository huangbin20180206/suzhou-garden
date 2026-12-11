// 15g-swing.js — 花圃秋千（2026-12-11 · polish19 · 老黄："夫人和丫鬟赏花累后可以荡秋千休息玩耍"）。
//
// ── 位置：花圃西侧、W 花境东缘与曲径之间（架心 x 37.0，z −12.9）──
//   · 动线：夫人赏花路线 GARDEN_WALK 的第 5 站 [40.35,−12.9] 正东西对着它，离开曲径往西 2.7m 即到，
//     不过任何花境，丫鬟跟着走也不穿花；荡完回到同一站接着往牡丹台走。
//   · 审美："墙里秋千墙外道"（苏轼《蝶恋花》）—— 秋千架在北墙粉墙前、牡丹台西侧，从马厩一侧（南）看是
//     侧影：人随绳摆起，背后是粉墙漏窗与花境，正是画里"秋千"的取景；架子不挡牡丹台、不挡曲径。
//   · 摆动方向沿 x（东西），人面朝东（朝曲径与牡丹台）。从南面看是正侧影，摆幅读得最清楚。
//
// ── 形制：苏式"秋千架" ── 两端各一副人字腿（深色木），上架一根朱漆横梁（两端出头微翘），
//   两根彩绳（深胭脂色丝绳）吊一块双人坐板。尺度：梁高 2.75m、绳长 2.25m（坐板面离地 ≈0.50m）、
//   坐板 1.24×0.30m —— 两人并坐各占 0.62m。
//
// ── 实现约束 ──
//   · 不吃全局 rnd()/rr()：本模块零随机。
//   · 摆动部分（绳 + 坐板）挂在 pivot 组上，userData.noMerge（mergeStatics 不得把它烘死）；不投影
//     （阴影图是静态只烘一次的，会动的东西投影会留下"拖影"，与人物同一条规矩）。架子静态、可合并、投影。
//   · 与人物的耦合走 HOOKS（不 import 16-actors，不进模块环）：
//       HOOKS.swingSpec   —— 架心/绳长/坐位，人物导演层据此算落座位姿；
//       HOOKS.setSwingAngle(θ) —— 导演层每帧写摆角（弧度，绕 z；θ>0 ⇒ 坐板往 +x 摆）。
//     仿真（probe/_actor-sim）不装配本模块 ⇒ HOOKS.swingSpec 不存在 ⇒ 导演层不启用，重播基线逐帧不变。
//   · ?swing=0 ⇒ 不建秋千、不启用荡秋千（逃生口）。
import { THREE } from '../vendor.js';
import { HOOKS } from './00-config.js';
import { MAT, registerWeatherRoles } from './01-materials.js';
import { groundHeight } from './05-water.js';

export const SWING_ON = (() => {
  try { return !/[?&]swing=0\b/.test(location.search); } catch { return true; }
})();

/* 世界坐标。seat[i] = 第 i 位（0 夫人 / 1 丫鬟）在坐板上的 z 偏移：人面朝 +x 时右手是 +z，
   丫鬟平日跟在夫人右后方（def.follow.side > 0），这里同样坐在夫人右手边。 */
export const SWING = Object.freeze({
  x: 37.0, z: -12.9,
  beamH: 2.75, rope: 2.25, halfSpan: 0.95, splay: 0.55,
  boardW: 1.24, boardD: 0.30, boardT: 0.05,
  seat: [-0.30, 0.30],
  /* 花木让位：以架心为中心的椭圆（x 半轴 1.55 / z 半轴 1.25）内的花境植株不显示（见 15f plantSpecies）。
     覆盖摆幅（坐板最远 ±0.92m）+ 人物上下秋千的站位（架心东 0.62m）。 */
  clear: { rx: 1.55, rz: 1.25 },
});
export function inSwingClear(x, z){
  if (!SWING_ON) return false;
  const u = (x - SWING.x) / SWING.clear.rx, v = (z - SWING.z) / SWING.clear.rz;
  return u * u + v * v < 1;
}

let _pivot = null;
const _swingTick = { theta: 0 };

export function makeSwing(){
  const g = new THREE.Group(); g.name = 'gardenSwing';
  if (!SWING_ON) return g;
  const S = SWING;
  const g0 = groundHeight(S.x, S.z);
  const beamY = g0 + S.beamH;
  /* ① 人字腿：每端两根，底脚沿 x 张开 ±splay，顶端交于梁下。腿埋进地面 0.12。 */
  const legs = [];
  for (const sz of [-1, 1]){
    const z = S.z + sz * S.halfSpan;
    for (const sx of [-1, 1]){
      const bx = S.x + sx * S.splay, by = groundHeight(bx, z) - 0.12;
      const tx = S.x, ty = beamY - 0.04;
      const L = Math.hypot(tx - bx, ty - by);
      const geo = new THREE.CylinderGeometry(0.052, 0.068, L, 10);
      const m = new THREE.Mesh(geo, MAT.woodDark);
      m.position.set((bx + tx) / 2, (by + ty) / 2, z);
      m.rotation.z = Math.atan2(-(tx - bx), ty - by);
      m.castShadow = true; m.receiveShadow = true; m.name = 'swingLeg';
      legs.push(m);
    }
    /* 腿间横撑（离地 0.9m）：人字腿的拉杆，也让架子读成"木作"而不是两根竿 */
    const yb = groundHeight(S.x, z) + 0.9;
    const half = S.splay * (1 - (0.9 + 0.12) / (S.beamH + 0.08));
    const brace = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.06, 0.06, 0.06), MAT.woodDark);
    brace.position.set(S.x, yb, z); brace.castShadow = true; brace.name = 'swingBrace';
    legs.push(brace);
  }
  for (const m of legs) g.add(m);
  /* ② 朱漆横梁：两端各出头 0.22，端头上翘一小截（卷杀意思） */
  const beamLen = S.halfSpan * 2 + 0.44;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, beamLen), MAT.woodRed);
  beam.position.set(S.x, beamY + 0.02, S.z); beam.castShadow = true; beam.receiveShadow = true; beam.name = 'swingBeam';
  g.add(beam);
  for (const sz of [-1, 1]){
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.16), MAT.woodRed);
    cap.position.set(S.x, beamY + 0.10, S.z + sz * (beamLen / 2 - 0.06));
    cap.rotation.x = sz * 0.35; cap.castShadow = true; cap.name = 'swingBeamCap';
    g.add(cap);
  }
  /* ③ 摆动件：pivot 在梁下皮，绳 + 坐板挂在它上面 */
  const pivot = new THREE.Group();
  pivot.name = 'swingPivot';
  pivot.position.set(S.x, beamY - 0.04, S.z);
  pivot.userData.noMerge = true;
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8C2F2A, roughness: 0.78 });
  ropeMat.name = 'swingRope';
  registerWeatherRoles(ropeMat, { wet: 1 });
  const ropeLen = S.rope - S.boardT;
  for (const sz of [-1, 1]){
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, ropeLen, 6), ropeMat);
    r.position.set(0, -ropeLen / 2, sz * (S.boardW / 2 - 0.05));
    r.castShadow = false; r.name = 'swingRope'; r.userData.noMerge = true;
    pivot.add(r);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(S.boardD, S.boardT, S.boardW), MAT.wood);
  board.position.set(0, -S.rope + S.boardT / 2, 0);
  board.castShadow = false; board.receiveShadow = true; board.name = 'swingBoard'; board.userData.noMerge = true;
  pivot.add(board);
  g.add(pivot);
  _pivot = pivot;
  /* 给人物导演层的规格（世界坐标）：pivotY = 转轴高度；boardTop = 坐板面相对转轴的局部 y */
  HOOKS.swingSpec = Object.freeze({
    x: S.x, z: S.z, pivotY: pivot.position.y, boardTop: -S.rope + S.boardT,
    rope: S.rope, seat: S.seat, ground: g0,
  });
  HOOKS.setSwingAngle = setSwingAngle;
  return g;
}

/** 摆角（弧度）。值变了才写（与 tickFlowerGarden 同口径，静止时不动矩阵）。 */
export function setSwingAngle(theta){
  if (!_pivot) return;
  const t = +theta || 0;
  if (Math.abs(t - _swingTick.theta) < 1e-5) return;
  _swingTick.theta = t;
  _pivot.rotation.z = t;
}
