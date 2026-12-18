// 16f-actor-groom.js — 2026-12-18 硬化批二十七：自 16-actors.js 原 L1541–L1776 整块搬出（头注释 4 + import 2 + 空行 1 + 原文 236 行；其中 8 个声明行只补 `export ` 前缀，函数体逐字节未改）。
// 内容：马夫作业对象白马的现算位姿（horsePose / horseOffset）、通用马体胶囊（allHorseCapsules，复用池）、站位推出（pushOutOfHorses）、
//   马车障碍（groomCars）、占用判定（groomOccupied）与 44×43 网格寻路（groomPath）。GROOM_H 握住当前被按住的那匹马。
// 依赖：THREE（vendor）、horseLifeDebug / stableTravel（15-stable）；不 import 16-actors（依赖方向单向）。routeToHorse / groomGoals 仍留 16-actors。
import { THREE } from '../vendor.js';
import { horseLifeDebug, stableTravel } from './15-stable.js';

/* ══ 马夫的作业对象：院场里那匹**会走的白马**（2026-10-29 老黄）══════════════════
   "马夫喂马和刷毛还是会从马的身体中间穿过（穿模），你要设计一条线路让马夫正常行走，
    为了方便，你就让马夫去喂马厩最左边那匹白色的马，刷毛也刷这匹白色的马，但是这匹
    白马会左右（前后）移动，你要注意算法。"
   实测（outputs/_diag/meas-2026-10-29、stable2-2026-10-29）：
     · 这匹马 = HORSE_LIFE 里唯一带 gait 的一匹（role 'graze'，Camargue 白马），
       lane 0.75 ⇒ 沿自身朝向前后走 0~0.75m；
     · 马体现在世界 (36.0, 1.9)、朝 +x；马体长 1.9m（尾 −0.95 → 鼻端 +0.95）、
       最宽处半宽 0.295（按 z 切片的顶点剖面量的）。
   ⇒ 三条算法：
     ① 站位/朝向一律按**马此刻的世界位姿**现算（group.position 是马厩组的局部坐标，
        不能直接当世界坐标用）；
     ② 走线用胶囊避让：路线若从马体 1.9×0.42 的胶囊里穿过，就在旁边插一个绕行点；
     ③ 人在马边上就把马按住（holdHorse）—— 现实里人贴着马刷毛马不会走开，而且不按住
        的话马一迈步，按旧坐标算的站位立刻变成"站在马身里"（这就是老黄看到的穿模）。 */
export const HORSE_CAP = { half: 0.95, rad: 0.42 };
export const GROOM_H = { horse: null, held: false };
export function groomHorse(){
  if (GROOM_H.horse && GROOM_H.horse.group) return GROOM_H.horse;
  try {
    const l = horseLifeDebug();
    GROOM_H.horse = (l || []).find(h => h && h.gait && h.group) || null;
  } catch (e){ GROOM_H.horse = null; }
  return GROOM_H.horse;
}
const _hq = new THREE.Quaternion(), _hv = new THREE.Vector3(), _hf = new THREE.Vector3();
const _hPose = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };
export function horsePose(h){
  const g = h.group;
  g.getWorldPosition(_hv);
  g.getWorldQuaternion(_hq);
  _hf.set(0, 0, 1).applyQuaternion(_hq);
  _hPose.x = _hv.x; _hPose.y = _hv.y; _hPose.z = _hv.z;
  _hPose.fx = _hf.x; _hPose.fz = _hf.z;
  return _hPose;
}
/* 马身边的世界点：fwd 沿马头方向（+ = 鼻端更远），lat 沿马身**右手侧**
   （yaw=0 朝 +z 时右手是 −x ⇒ 要让开 +z 那一侧就传负值）。 */
export function horseOffset(h, fwd, lat, out){
  const P = horsePose(h);
  const rx = P.fz, rz = -P.fx;
  out.x = P.x + P.fx * fwd + rx * lat;
  out.z = P.z + P.fz * fwd + rz * lat;
  return out;
}
export const _gA = { x: 0, z: 0 }, _gB = { x: 0, z: 0 };
/* 点到线段最近距离（2D），最近点写进 out */
function segClosest(px, pz, ax, az, bx, bz, out){
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  out.x = ax + dx * t; out.z = az + dz * t;
  return Math.hypot(px - out.x, pz - out.z);
}
/* 线段（a→b）到"马体轴线"的最近距离；返回 {d, cx, cz}（cx/cz = 马体上的最近点）
   ⚠️ 2026-10-29：原来只对**目标马**做这件事，实测人从草料堆走回马身边时，
      那条直线正好横穿停在院里的两匹辕马 —— 人-马最近顶点 0~2mm（真的穿进去了，
      见 outputs/_diag/groom-clip-track-2026-10-29.log）。现在改成通用胶囊判据，
      对**场上所有马**都用它。 */
export const HORSE_AVOID = 0.30;          // 走线时与马体胶囊的额外净空（m）
/* 厩舍实体在世界 x≈35.3~44.7、z≈−6.4~−2.6（对应 15e 的 BX/BZ 与马厩朝向）。
   z>−2.6 是厩前院场，不能误当成整片墙，否则马夫会绕到房子背后。 */
const STABLE_BLOCK = [{ x0: 35.3, x1: 44.7, z0: -6.4, z1: -2.6 }];
function inStableBlock(x, z, pad){
  const p = pad || 0;
  for (const b of STABLE_BLOCK){
    if (x > b.x0 - p && x < b.x1 + p && z > b.z0 - p && z < b.z1 + p) return true;
  }
  return false;
}
/* 场上所有马的胶囊（skip = 要排掉的那一匹，通常传目标马） */
/* 2026-11-24 · 第 5 批：马夫每帧都要（tickRoute 逐步验占用 + groomGoals 三个站位各推一次），
   原来每次新建数组 + 每匹马一个对象。改为**复用池**：返回的数组与记录只在下一次调用前有效 ——
   全部调用方（tickRoute / pushOutOfHorses / groomPath）都是"取来即用、用完即弃"，其间不会再调本函数。 */
const _capsOut = [], _capsPool = [];
export function allHorseCapsules(skip){
  const out = _capsOut;
  out.length = 0;
  try {
    for (const h of (horseLifeDebug() || [])){
      if (!h || !h.group || h === skip || !h.group.visible) continue;
      const P = horsePose(h);
      const c = _capsPool[out.length] || (_capsPool[out.length] = { x: 0, z: 0, fx: 0, fz: 1, role: null });
      c.x = P.x; c.z = P.z; c.fx = P.fx; c.fz = P.fz; c.role = h.role;
      out.push(c);
    }
  } catch (e){ /* 马还没装好：空表 = 不避让（退回原来的直走） */ }
  return out;
}
/* 站位若落在"别的马"身上，就沿马身法线推到净空之外（最多四轮，两匹马并排也够） */
/* out：写回的 [x, z]（2026-11-24 起由调用方给，原来每次 return 新数组） */
export function pushOutOfHorses(x, z, skip, clear, out){
  const caps = allHorseCapsules(skip);
  let px = x, pz = z;
  for (let pass = 0; pass < 4; pass++){
    let moved = false;
    for (const C of caps){
      const d = segClosest(px, pz, C.x - C.fx * HORSE_CAP.half, C.z - C.fz * HORSE_CAP.half,
                           C.x + C.fx * HORSE_CAP.half, C.z + C.fz * HORSE_CAP.half, _gB);
      const need = HORSE_CAP.rad + clear;
      if (d >= need) continue;
      let nx = px - _gB.x, nz = pz - _gB.z;
      let nl = Math.hypot(nx, nz);
      if (nl < 1e-3){ nx = C.fz; nz = -C.fx; nl = 1; }   // 正落在轴线上：取马身法线
      nx /= nl; nz /= nl;
      px = _gB.x + nx * need;
      pz = _gB.z + nz * need;
      moved = true;
    }
    if (!moved) break;
  }
  out[0] = px; out[1] = pz;
  return out;
}
/* 活动马车与卸马车都进入障碍表；车体范围与 15d 的厢体一致（前沿不变、尾部向后延长）。 */
/* 2026-11-24 · 第 5 批：马夫走路时每帧调（tickRoute），原来每次 new Vector3 + Matrix4 + 数组。
   改为复用池（同 allHorseCapsules：结果只在下一次调用前有效，调用方都是即取即用）。 */
const _carsOut = [], _carsPool = [], _carsCenter = new THREE.Vector3();
function pushCarRec(car){
  if (!(car && car.visible && car.parent)) return;
  car.updateWorldMatrix(true, false);
  car.getWorldPosition(_carsCenter);
  const r = _carsPool[_carsOut.length] || (_carsPool[_carsOut.length] = { inverse: new THREE.Matrix4(), y: 0 });
  r.inverse.copy(car.matrixWorld).invert(); r.y = _carsCenter.y;
  _carsOut.push(r);
}
export function groomCars(){
  _carsOut.length = 0;
  const V = stableTravel();
  if (!V || !V.ready) return _carsOut;
  pushCarRec(V.car);
  const parked = V.parkedCars;
  if (parked) for (let i = 0; i < parked.length; i++) pushCarRec(parked[i]);
  return _carsOut;
}
const _gocV = new THREE.Vector3();       // groomOccupied 专用（一次寻路要调上千次，原每次 new）
export function groomOccupied(x, z, caps, cars, target){
  if (inStableBlock(x, z, 0.06)) return true;
  /* 不从围栏两端或厩舍背后绕出园外；允许在院门外沿围栏移动到门洞。 */
  if (x < 34.55 || x > 45.45 || z < -6.55) return true;
  /* 院墙外可从车门绕行，但不能穿过两侧围栏。坐标来自 makeStable 的围栏与门洞。 */
  if (z > -6.7 && z < 2.7 && (Math.abs(x - 34.4) < 0.20 || Math.abs(x - 45.6) < 0.20)) return true;
  if (Math.abs(z - 2.7) < 0.20 && x > 34.4 && x < 45.6 && (x < 38.4 || x > 41.6)) return true;
  for (const c of cars){
    const p = _gocV.set(x, c.y, z).applyMatrix4(c.inverse);
    if (Math.abs(p.x) < 1.02 && p.z > -2.01 && p.z < 1.08) return true;
  }
  for (const c of caps){
    const d = segClosest(x, z, c.x - c.fx * HORSE_CAP.half, c.z - c.fz * HORSE_CAP.half,
      c.x + c.fx * HORSE_CAP.half, c.z + c.fz * HORSE_CAP.half, _gB);
    /* 马体胶囊本身已比实测半宽 0.295m 大；另加 0.15m 给人物留空间。 */
    if (d < HORSE_CAP.rad + ((target && c.role === target.role) ? 0.04 : 0.15)) return true;
  }
  return false;
}
/* 小范围网格寻路：既检查马，也检查车厢、厩舍和围栏；无安全路径就等待重试。 */
export function groomPath(from, goal, target){
  const caps = allHorseCapsules(null), cars = groomCars(), step = 0.30;
  const x0 = 33.8, z0 = -7.2, nx = 44, nz = 43;
  const point = (ix, iz) => [x0 + ix * step, z0 + iz * step];
  const cell = p => [Math.max(0, Math.min(nx - 1, Math.round((p[0] - x0) / step))),
                     Math.max(0, Math.min(nz - 1, Math.round((p[1] - z0) / step)))];
  const total = nx * nz;
  const index = (x, z) => z * nx + x;
  const blocked = new Uint8Array(total), cost = new Float64Array(total), parent = new Int32Array(total);
  cost.fill(Infinity); parent.fill(-1);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++){
    const p = point(x, z); blocked[index(x, z)] = groomOccupied(p[0], p[1], caps, cars, target) ? 1 : 0;
  }
  if (groomOccupied(goal[0], goal[1], caps, cars, target) || groomOccupied(from[0], from[1], caps, cars, target)) return null;
  const clearSegment = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(d / 0.06));
    for (let j = 1; j <= n; j++){
      const t = j / n;
      if (groomOccupied(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, caps, cars, target)) return false;
    }
    return true;
  };
  /* 四舍五入的格点可能落进马身：在附近找能直达的最近安全格，不强行清空障碍。 */
  const safeCell = (p, isStart) => {
    const [bx, bz] = cell(p); let best = null, bestD = Infinity;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++){
      const x = bx + dx, z = bz + dz;
      if (x < 0 || x >= nx || z < 0 || z >= nz || blocked[index(x, z)]) continue;
      const q = point(x, z), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bestD && (isStart ? clearSegment(p, q) : clearSegment(q, p))){ best = [x, z]; bestD = d; }
    }
    return best;
  };
  const a = safeCell(from, true), b = safeCell(goal, false);
  if (!a || !b) return null;
  const [sx, sz] = a, [gx, gz] = b, start = index(sx, sz), end = index(gx, gz);
  const open = [{ i: start, f: 0 }]; cost[start] = 0;
  while (open.length){
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k].f < open[best].f) best = k;
    const cur = open.splice(best, 1)[0].i;
    if (cur === end) break;
    const cx = cur % nx, cz = Math.floor(cur / nx);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++){
      if (!dx && !dz) continue;
      const x = cx + dx, z = cz + dz;
      if (x < 0 || x >= nx || z < 0 || z >= nz) continue;
      const next = index(x, z);
      if (blocked[next] || (dx && dz && (blocked[index(cx + dx, cz)] || blocked[index(cx, cz + dz)]))) continue;
      if (!clearSegment(point(cx, cz), point(x, z))) continue;
      const c = cost[cur] + Math.hypot(dx, dz);
      if (c >= cost[next]) continue;
      cost[next] = c; parent[next] = cur;
      open.push({ i: next, f: c + Math.hypot(gx - x, gz - z) });
    }
  }
  if (start !== end && parent[end] < 0){
    if (window.__groomRouteTrace) console.log('[groom-path] 网格不可达', from, goal);
    return null;
  }
  const rev = [];
  for (let i = end; i !== start && i >= 0; i = parent[i]) rev.push(point(i % nx, Math.floor(i / nx)));
  rev.reverse();
  const raw = [from, point(sx, sz), ...rev, goal];
  if (!raw.slice(1).every((p, i) => clearSegment(raw[i], p))){
    if (window.__groomRouteTrace) console.log('[groom-path] 网格边经过障碍', raw);
    return null;
  }
  /* 用视线检查压缩路线：每次取最远的安全节点，不能抄近路穿过障碍边角。 */
  const path = [from];
  let i = 0;
  while (i < raw.length - 1){
    let j = raw.length - 1;
    while (j > i + 1 && !clearSegment(raw[i], raw[j])) j--;
    path.push(raw[j]); i = j;
  }
  return path;
}
