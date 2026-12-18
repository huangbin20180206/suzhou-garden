// 16k-actor-pair.js — 2026-12-18 硬化批三十二：自 16-actors.js 原样搬出（逐行原文，9 个声明行只补 `export ` 前缀，函数体逐字节未改）。
// 内容：迎客/入座导演层复用的「并排与路径」簇 ——
//   · PAIR：并排同行 S3 常量（speed = 0.62 * WALK_K、gap 0.45 ⇒ 两人中心距 0.90m、pts = HOST_GREET_PTS 反向）；偏移必须用航点自身法线算，不能按世界 x 加。
//   · SEAT：入座 S4 常量（椅子朝 +z、host/guest 椅心 ±1.35 @ z −13.6、frontZ 站定位、floor 实测 1.24）—— 主人/客人/送客后坐回都读它，actorTune 也原样返回给探针。
//   · yawToOther：两点朝向；offsetPath(pts, lat)：按航点自身法线平移出等距线（端点段用单侧切线）。
//   · pathTable(pts) / pathAt(P, s)：弧长参数化表与取点（点/法线/切线朝向）；pairPointAt（私有）在转角附近让并排偏移法线渐变。
//   · giveRoute(a, pts, …)：给演员换一条 once 新路线（必须一起复位 arrived/target/walkOff/waitT/sampleT；faceTo 直接写入 a.faceTo；floorMax 跟着路走）。
//   · seatOne(a, sxy, dt)：S4/S5 复用「转身 → 退半步 → 落座」，返回是否已坐稳（钉 floorY/seatY 到 SEAT.floor）。
//   · drivePair(v, host, guest, P, latH, latG, dt, onDone)：S3/S5 共用并排驱动 —— 同一条弧长 s 驱动两人，转角一起站住转，让行（walkerPos/stepBlocked/yieldNow）整列停，到终点清 pairDrive 并回调 onDone。
// 为什么切出去：这一簇只吃只读常量与共享基座（16a ease01；16e WALK_K/HOST_GREET_PTS；16g GAIT/angDiff/approach；16j walkerPos/stepBlocked/yieldNow），
//   只读写演员记录上的公开字段（route/target/waitT/arrived/walkOff/faceTo/yaw/moved/step/moveW/sitTarget/sitW/pos…）与对象 v（s/pairDrive），不持有任何模块私有状态。
//   依赖单向：本模块不 import 16-actors；16-actors 导入 PAIR/SEAT/yawToOther/offsetPath/pathTable/pathAt/giveRoute/seatOne/drivePair（tickVisit 等调用点原文未动）；pairPointAt 仅本模块内用。
import { ease01 } from './16a-actor-props.js';
import { WALK_K, HOST_GREET_PTS } from './16e-actor-defs.js';
import { GAIT, angDiff, approach } from './16g-actor-swing.js';
import { walkerPos, stepBlocked, yieldNow } from './16j-actor-route.js';

/* ── 并排同行（S3 · 2026-10-23）──────────────────────────────────────────────
   航点 = **S2 路线的反向**（同一条线已经逐点验过能走，见 docs §6），两人各按
   法线方向偏 ±gap 走各自的那条：主人靠内侧（园内一侧，z 更小/x 更小）。
   ⚠️ **偏移必须用航点自身的法线算，不能按世界 x 加**：拱桥那一段路沿 z 走、
      桥面中心 x=8.3、两侧栏杆在 6.95/9.85 —— 按世界 x 加会让"并排"变成"一前一后"
      （实测：按世界 x 加时过桥那一段两人纵向错开 0.9m，读作"主人在前面领路"）。
   ⚠️ gap 0.45 ⇒ 两人中心距 0.90m。再宽就出桥面（2.9m 宽减去两侧栏杆各 0.5m），
      再窄两条长袍下摆会互相穿（下摆半宽 ≈0.35m）。 */
export const PAIR = {
  speed: 0.62 * WALK_K, gap: 0.45,
  pts: [...HOST_GREET_PTS].reverse(),
};

/* ── 入座（S4 · 2026-10-23）──────────────────────────────────────────────────
   两把太师椅实测（outputs/_diag/hall-seat-layers.mjs，按 04-buildings 的
   makeChair(±1.35, zBack+2.9) + hall.position.z = −12.8 算，再用射线复核座面 1.75）：
     · 椅心 (±1.35, −13.6)、座面顶 1.75（地面 1.24 + 座厚 0.09/2 + 座高 0.47）；
     · 椅子朝 +z（面向堂门）⇒ "落座"是人朝 +z、椅子在**身后**，退半步坐下去。
   堂前 → 椅子的台阶（同一份日志）：
     草地 −0.2 → 踏跺一级 0.31（z −6.0~−6.4）→ 二级 0.62（z −6.8~−7.2）→
     月台/堂内地面 1.24（其上还有一层 1.30 的铺地砖）。
   ⚠️ 最后一级 0.62 超过默认"一步"窗口 0.42 ⇒ 这一段把 stepUp 临时放到 0.70，
      站到地上立刻收回 0.42（否则椅面 1.75 会被当成台阶、"坐"变成"站到椅子上"）。
   ⚠️ 月台踏跺只有 4.6m 宽（x ±2.3）、堂门只开中间一开间 ⇒ 进门时收到 x ±0.45
      再往两边分椅；直接按 ±1.35 走会擦到门框。 */
export const SEAT = {
  yaw: 0,                       // 椅子朝 +z（面向堂门），坐的人也是 +z
  host: [-1.35, -13.6],
  guest: [1.35, -13.6],
  frontZ: -12.55,               // 站定（还没转身）的位置
  /* ⚠️ 2026-10-29：实测椅心那块真实地面是 **1.24**（射线，outputs/_diag/body-2026-10-29）。
     原来写 1.30（把门槛/铺地砖那一层的高）⇒ 坐着的人整体离地 6cm、脚也踩不到地。
     "入座时脚底必须压回这里"的口径不变，只是数值改成实测值。 */
  floor: 1.24,
};

export const yawToOther = (a, b) => Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);

/* 把一条航点线按**自身法线**平移 lat 米（lat>0 = 行进方向右手侧）。
   取前后相邻点算切线 ⇒ 弯道上的偏移线仍是"等距线"，两人不会在转角处并到一起。
   端点段只有单侧相邻点，直接用该段切线（航点线本身就是直的，够用）。 */
export function offsetPath(pts, lat){
  const out = [];
  for (let i = 0; i < pts.length; i++){
    const p = pts[i];
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const o = pts[Math.max(i - 1, 0)];
    let dx = q[0] - o[0], dz = q[1] - o[1];
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    out.push([p[0] - dz * lat, p[1] + dx * lat]);   // 法线 = (−dz, dx)
  }
  return out;
}

/* 并排线的参数化表（弧长 → 点 / 法线 / 切线朝向）。
   为什么 S3 不走 tickRoute 的"逐航点追"：两个人各追各的点，转角的 TURN_GATE 停顿
   与外线更长这两件事会累积成纵向错位（实测间距从 0.9m 漂到 2.8m，"并排"变成"领路"）。
   改成**同一条弧长 s 驱动两个人**：s 相同 ⇒ 永远并肩，间距恒等于 2×gap。 */
export function pathTable(pts){
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, total: cum[cum.length - 1] };
}
export function pathAt(P, s){
  s = Math.max(0, Math.min(P.total, s));
  let i = 1;
  while (i < P.cum.length - 1 && P.cum[i] < s) i++;
  const a = P.pts[i - 1], b = P.pts[i];
  const L = (P.cum[i] - P.cum[i - 1]) || 1;
  const u = (s - P.cum[i - 1]) / L;
  const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
  return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u,
           nx: -dz, nz: dx, yaw: Math.atan2(dx, dz) };
}

/* 并肩偏移在转角附近渐变方向：路径中心仍走原线，两人的间距仍为 2×gap。 */
function pairPointAt(P, s){
  const q = pathAt(P, s);
  for (let i = 1; i < P.pts.length - 1; i++){
    const l0 = P.cum[i] - P.cum[i - 1], l1 = P.cum[i + 1] - P.cum[i];
    const span = Math.min(0.6, l0 / 2, l1 / 2);
    if (span <= 1e-6 || Math.abs(s - P.cum[i]) > span) continue;
    const p = P.pts[i - 1], c = P.pts[i], n = P.pts[i + 1];
    const a0 = Math.atan2((c[0] - p[0]) / l0, -(c[1] - p[1]) / l0);
    const a1 = Math.atan2((n[0] - c[0]) / l1, -(n[1] - c[1]) / l1);
    const u = ease01((s - (P.cum[i] - span)) / (2 * span));
    const a = a0 + angDiff(a1, a0) * u;
    q.nx = Math.cos(a); q.nz = Math.sin(a);
    break;
  }
  return q;
}

/* 给一位演员**换一条新路线**（导演层用）。
   ⚠️ 必须一起复位 arrived / target / walkOff / waitT —— 少一个就会出现
      "到了新路线的起点却永远站着"（tickRoute 见 arrived 直接早退）。
   ⚠️ floorMax 也要跟着路走：客人原本只走地面（1.20），并排要过 2.10m 的拱桥。 */
export function giveRoute(a, pts, speed, waitT, floorMax, faceAfter){
  a.def.route = { pts, speed, pause: [0, 0], mode: 'once' };
  /* ⚠️ 2026-11-09 老黄："奉茶童子在送茶完毕和送客阶段站姿朝向不对"。
     真因：faceAfter 以前只写进 route.faceAfter，而 tickRoute 到岗转身读的是
     **a.faceTo** —— 两个名字，全项目没有任何一处把前者搬到后者，
     所以每次传进来的"到岗朝东"其实一次都没生效，他停在了走路的末朝向。
     （这正是 2026-11-03 那条"绿衣孩童在门口面朝东"没治好的原因。）
     修法：直接写 a.faceTo，route 里不再留一份死字段。 */
  a.faceTo = faceAfter;          // undefined = 到岗不转身（保持走上来的朝向）
  a.target = pts.length > 1 ? 1 : 0;
  a.arrived = false;
  a.walkOff = false;
  a.waitT = waitT;
  a.sampleT = 0;
  if (floorMax !== undefined){ a.def.floorMax = floorMax; a.def.followFloor = true; }
}

/* S4/S5 复用：单个人物的"转身 → 退半步 → 落座"，返回"是否已坐稳"。
   从 'seat' 相位里原样提出（S5 送客后主人要坐回同一把椅子）——
   两处各写一份迟早分家（本项目"两处公式不一致"的 bug 出过 41.7rad/s 那次）。 */
export function seatOne(a, sxy, dt){
  /* ① 先转成"背对椅子"（椅子朝 +z ⇒ 人朝 +z、椅子在身后 / −z） */
  const e = angDiff(SEAT.yaw, a.yaw);
  if (Math.abs(e) > 0.10){
    const d = GAIT.turn * dt;
    a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
    a.moved = 0;
    a.step += dt * 0.17;
    a.moveW = approach(a.moveW, 0.28, dt / 0.3);
    return false;
  }
  const dx = sxy[0] - a.pos.x, dz = sxy[1] - a.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.02){
    const k = Math.min(1, (0.55 * dt) / dist);
    a.pos.x += dx * k; a.pos.z += dz * k;      // 退半步：不迈步，只往后退
    a.moved = 0;
    a.moveW = approach(a.moveW, 0, dt / 0.3);
  }
  /* ② 离座面 0.22m 以内才开始落座（sitW 自己 2.2/s 缓动 ≈0.45s）。
     同时把脚底高度钉回**堂内地坪**：floorRay 在椅心向上取最高面会命中椅面 1.755，
     不钉住的话整副人物是"站在椅子上再坐"，屁股/脚都悬空（2026-10-29 截图）。 */
  if (dist < 0.22){
    a.sitTarget = 1;
    a.seatY = SEAT.floor;
    a.floorY = SEAT.floor;      // 报告/兜底也保持地坪，不再显示椅面 1.755
  }
  return a.sitW >= 0.98 && dist < 0.06;
}

/* S3/S5 复用：并排段的驱动（同一条弧长 s 驱动两个人，位置 = 中心线 ± 法线×lat）。
   S3 'pair'（门→堂）与 S5 'epair'（堂→门）共用；latH/latG 由调用方给
   （S5 的偏移号与 S3 相反，理由见 ESCORT 注释）。 */
export function drivePair(v, host, guest, P, latH, latG, dt, onDone){
  const eh = angDiff(pathAt(P, v.s).yaw, host.yaw);
  const eg = angDiff(pathAt(P, v.s).yaw, guest.yaw);
  /* 转角处两人**一起站住转**（同一条切线 ⇒ 同时转完、转完仍并肩），
     s 这时不推进 —— 若各转各的，先转完那个会先走出去，队形立刻散掉。 */
  if (Math.abs(eh) > 0.12 || Math.abs(eg) > 0.12){
    for (const [a, e] of [[host, eh], [guest, eg]]){
      const d = GAIT.turn * dt;
      a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
      a.step += dt * 0.17;                       // 原地倒步
      a.moveW = approach(a.moveW, 0.32, dt / 0.3);
      a.moved = 0;
    }
    return;
  }
  /* 让行（见 YIELD）：两人任一下一步撞进玩家 ⇒ 弧长不推进，两人一起站住（队形不散） */
  const WP = walkerPos();
  if (WP){
    const s1 = Math.min(P.total, v.s + PAIR.speed * dt), q1 = pairPointAt(P, s1);
    let hit = false;
    for (const [a, lat] of [[host, latH], [guest, latG]])
      hit = hit || stepBlocked(WP, a.y, a.pos.x, a.pos.z, q1.x + q1.nx * lat, q1.z + q1.nz * lat);
    if (yieldNow(v, hit, dt)){
      for (const a of [host, guest]){ a.moved = 0; a.moveW = approach(a.moveW, 0, dt / 0.45); }
      return;
    }
  }
  v.s = Math.min(P.total, v.s + PAIR.speed * dt);
  const q = pairPointAt(P, v.s);
  for (const [a, lat] of [[host, latH], [guest, latG]]){
    a.pos.x = q.x + q.nx * lat;
    a.pos.z = q.z + q.nz * lat;
    const e = angDiff(q.yaw, a.yaw);
    const d = GAIT.turn * dt;
    a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
    a.moved = PAIR.speed * dt;
    a.step += a.moved;
    a.moveW = approach(a.moveW, 1, dt / 0.40);
  }
  if (v.s >= P.total - 1e-6){
    for (const a of [host, guest]){ a.arrived = true; a.pairDrive = false; a.moveW = 0; }
    onDone();
  }
}
