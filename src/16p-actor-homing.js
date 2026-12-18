// 16p-actor-homing.js — 2026-12-18 硬化批三十七：自 16-actors.js 原样搬出（逐行原文，函数体与注释逐字节未改；只在 WALKBACK 声明行前加 export）。
// 内容：重播复位的"走回去"（2026-10-31 · b4-walk，VISIT_POLICY.walkback）——
//   · WALKBACK：回家步行参数（speed 按人设、seeMax 90、pathMax 70、startTol 1.2、endTol 2.0、slack 1.6、extra 10、turnMax 4、cap 150）。
//   · seenByCamera(a)：holder 可见 + 人在相机视锥里 + 离相机 ≤ seeMax（模块私有 _frus/_frusM/_seeV 复用）。
//   · _d2(p,q)：平面距离；homeOf(a)：每人的"家"与朝向；homePath(a)：挑第一条首尾对得上的已验原路倒序（主人 HOST_PAVILION_PTS.slice(9) 倒 + HOST_GREET_PTS.slice(0,18) 倒；书童 def.route 倒序 / child2 另可 RITE_PTS.teaSide 倒序），并返回 { pts, len }。
//   · homingStart()：对 [hostId, child1, child2] 逐个判定（不在乘车/赶路、有路且 ≥0.3m、可见且路长 ≤ pathMax）后 giveRoute 派回程，登记 VISIT.homeWalk。
//   · homingTick(dt)：推进每位步行者（到位转身 / 超时放弃），全员 done 返回 true。
// 为什么切出去：这一簇只吃 THREE.Frustum/Matrix4/Vector3、camera、VISIT、WALK_K/HOST_GREET_PTS、HOST_PAVILION_PTS/RITE_PTS、actorRef/turnToward、giveRoute 与 VISIT_POLICY 的既有状态，
//   不读写 16-actors 的模块私有变量；homingFinish（要调本地 resetVisit / avoidCameraReveal / stableTravel）留在 16-actors，只用 import 进来的 homingStart/homingTick/homeOf/_d2。
//   依赖单向：本模块不 import 16-actors。
import { THREE } from '../vendor.js';
import { camera } from './02-scene.js';
import { WALK_K, HOST_GREET_PTS } from './16e-actor-defs.js';
import { actorRef, turnToward } from './16g-actor-swing.js';
import { giveRoute } from './16k-actor-pair.js';
import { VISIT, HOST_PAVILION_PTS, RITE_PTS } from './16n-actor-visit.js';

export const WALKBACK = {
  /* child1 1.3×WALK_K 小跑（2026-11-04）：迎客版他的"家"在先生身边、最后位置在园门口，
     回家要走 45m+ 的出迎线倒序——旧速 1.05 走完要 ~78s，超 45s 冷却 ⇒ 每场结束都兜底
     瞬移 29m（基线门禁"不该有兜底瞬移"红）。孩童小跑回家不怪；主人仍用游园步速。 */
  speed: { scholar: 0.62 * WALK_K, child1: 1.3 * WALK_K, child2: 1.05 },   // 主人用游园步速
  seeMax: 90, pathMax: 70,
  startTol: 1.2, endTol: 2.0,
  slack: 1.6, extra: 10,          // 超时 = 路长 / 速度 × slack + extra
  turnMax: 4,                     // 到位后转回朝向最多等 4s
  cap: 150,                       // homing 总时长硬上限（任何人卡住也不拖过这个数）
};
const _frus = new THREE.Frustum(), _frusM = new THREE.Matrix4(), _seeV = new THREE.Vector3();
export function seenByCamera(a){
  if (!a.holder.visible) return false;
  camera.updateMatrixWorld();
  _frusM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frus.setFromProjectionMatrix(_frusM);
  _seeV.set(a.pos.x, a.y + a.def.height * 0.5, a.pos.z);
  return _frus.containsPoint(_seeV) && camera.position.distanceTo(_seeV) <= WALKBACK.seeMax;
}
export const _d2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export function homeOf(a){
  if (a.def.id === VISIT.hostId) return { pt: [1.2, -5.05], yaw: 0.42 };      // 与 scholar.spot 同值（2026-11-04 台阶南扩后从 −5.7 挪出）
  return { pt: [a.def.spot.x, a.def.spot.z], yaw: a.def.spot.yaw };
}
/* 候选原路（全部是本场里真走过、或礼仪段已验过的航点线），挑第一条首尾都对得上的 */
export function homePath(a){
  const cur = [a.pos.x, a.pos.z], home = homeOf(a).pt;
  const cands = [];
  if (a.def.id === VISIT.hostId){
    cands.push([...HOST_PAVILION_PTS.slice(9)].reverse().concat([...HOST_GREET_PTS.slice(0, 18)].reverse()));
  } else {
    if (a.def.route && a.def.route.pts.length > 1) cands.push([...a.def.route.pts].reverse());
    if (a.def.id === 'child2') cands.push([...RITE_PTS.teaSide].reverse());
  }
  for (const c of cands){
    if (_d2(cur, c[0]) > WALKBACK.startTol || _d2(c[c.length - 1], home) > WALKBACK.endTol) continue;
    const pts = [cur, ...c];
    if (_d2(pts[pts.length - 1], home) > 0.05) pts.push(home);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += _d2(pts[i], pts[i - 1]);
    return { pts, len };
  }
  return null;
}
export function homingStart(){
  const v = VISIT;
  v.homeLog = v.homeLog || []; v.homeSnaps = v.homeSnaps || 0;
  const walkers = [];
  for (const id of [v.hostId, 'child1', 'child2']){
    const a = actorRef(id);
    if (!a || a.ride || a.trip) continue;
    const P = homePath(a);
    if (!P || P.len < 0.3) continue;                      // 已在原位 / 没路 ⇒ 交给 resetVisit
    if (!seenByCamera(a) || P.len > WALKBACK.pathMax) continue;
    const sp = WALKBACK.speed[id] || 1.0;
    a.def.stepUp = 1.35;                                  // 拱桥 / 踏跺 / 水榭台阶（同 topav / riteSendBoys）
    a.sitTarget = 0;
    giveRoute(a, P.pts, sp, 0.4, id === v.hostId || id === 'child1' ? 2.45 : 1.70);
    walkers.push({ a, id, len: P.len, t: 0, limit: P.len / sp * WALKBACK.slack + WALKBACK.extra,
                   yaw: homeOf(a).yaw, turnT: 0, done: false, ok: false });
  }
  v.homeWalk = walkers;
  return walkers.length > 0;
}
/* 推进步行者；全员 done 返回 true */
export function homingTick(dt){
  const v = VISIT;
  let all = true;
  for (const w of v.homeWalk){
    if (w.done) continue;
    w.t += dt;
    if (w.a.arrived){
      w.turnT += dt;
      if (turnToward(w.a, w.yaw, dt) < 0.03 || w.turnT > WALKBACK.turnMax){ w.done = true; w.ok = true; continue; }
    } else if (w.t > w.limit || v.t > WALKBACK.cap){
      w.done = true;                                      // 卡住超时 ⇒ 留给 resetVisit 兜底
      w.a.def.route = null; w.a.walkOff = true;
      continue;
    }
    all = false;
  }
  return all;
}
