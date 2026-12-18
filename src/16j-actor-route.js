// 16j-actor-route.js — 2026-12-18 硬化批三十一：自 16-actors.js 原样搬出（逐行原文，4 个声明行只补 `export ` 前缀，函数体逐字节未改）。
// 内容：演员「两条腿」的公共走路层 ——
//   ① 给第一人称玩家让行：`YIELD` 阈值 / `walkerPos()`（读 HOOKS.walkState，走模式下 camera 就是玩家的眼睛）/ `stepBlocked()`（下一步是否撞进玩家）/
//      `yieldNow()`（让行计时 holder.yieldT，满 YIELD.max 秒放行；不挡时清零）。只看 HOOKS.walkState：仿真/门禁没登记它 ⇒ 恒不让行，基线逐帧不变。
//   ② `tickFollow(a, dt)`：丫鬟随夫人 —— 目标点 = 主人身后 back、右侧 side（按主人朝向），走法/turn-gate/步态相位与 tickRoute 同口径；主人隐藏时丫鬟同隐。
//   ③ `tickRoute(a, dt)`：多航点巡游（pingpong / once 两种收尾）—— 并排/乘车/上下车/秋千占用时整个让开；到岗转身 faceTo；让行；马夫作业时被车马胶囊挡住就停下并重新规划；站住转身（|Δyaw| > TURN_GATE 不平移）。
// 为什么切出去：这一层只读写演员记录上的公开字段（pos/yaw/moved/step/moveW/route/target/waitT/arrived/walkOff/yieldT…）与只读导入，不持有任何模块私有状态；
//   它吃 00-config 的 HOOKS、02-scene 的 camera、16f 的车马胶囊/占用查询（groomOccupied 等）、16g 的步态常量与共享基座（GAIT/TURN_GATE/det/approach/actorRef/turnToward/swingOwns）。
//   依赖单向：本模块不 import 16-actors。16-actors 导入 tickRoute（advance 里每帧调）与 walkerPos/stepBlocked/yieldNow（drivePair、driveTour 里让行用），tickFollow/YIELD 仅本模块内用。
import { HOOKS } from './00-config.js';
import { camera } from './02-scene.js';
import { allHorseCapsules, groomCars, groomHorse, groomOccupied } from './16f-actor-groom.js';
import { GAIT, TURN_GATE, det, approach, actorRef, turnToward, swingOwns } from './16g-actor-swing.js';

/* ── 给第一人称玩家让行（2026-11-24 · 批次 3）──────────────────────────────────
   步行模式（11a-walk）下相机就是玩家的眼睛，但人物不知道玩家在哪：玩家只要站在到访路线上，
   主人 / 客人就**从相机里穿过去**（人物挂在 scene 而不在 world，走模式的碰撞射线也打不到人）。
   仿真 outputs/_diag/walk-block-20261124.mjs：玩家站 (0,21.2) ⇒ 主人出迎时离相机 0.006m；
   站 (5,19.8) ⇒ 游园时主人 0.07m、客人 0.09m；步行版站开机点旁 (0.6,25.6) ⇒ 客人 0.04m。
   规则：走模式开着、玩家脚下与人物同一层（高差 < YIELD.dy）、人物**下一步**会走进玩家
   YIELD.r 之内且比这一步更近 ⇒ 这一步不走（站住等，moveW 回落）；远离玩家的步子照走
   （玩家从背后追上不挡他）。
   上限 YIELD.max 秒：玩家一直站着不让，人物仍会继续走（演出不能因玩家不动而永远停住；
   8s 足够玩家看清"他在等我"并让开）。走出 YIELD.r 后计时清零，下次再遇到重新让。
   只看 HOOKS.walkState —— 仿真 / 门禁没登记它 ⇒ 恒不让行，基线逐帧不变。 */
const YIELD = { r: 0.75, dy: 1.0, max: 8 };
export function walkerPos(){
  const ws = HOOKS.walkState && HOOKS.walkState();
  return ws && ws.active ? camera.position : null;     // 走模式下 camera 就是玩家的眼睛（11a-walk 独占它）
}
/* (x,z)→(nx,nz) 这一步是否撞进玩家；P = walkerPos()，y = 人物脚下高度 */
export function stepBlocked(P, y, x, z, nx, nz){
  if (!P || Math.abs(P.y - 1.65 - y) > YIELD.dy) return false;
  const dn = Math.hypot(nx - P.x, nz - P.z);
  return dn < YIELD.r && dn < Math.hypot(x - P.x, z - P.z);
}
/* 本步要不要让：blocked 时累计 holder.yieldT，满 max 后放行；不 blocked 时清零 */
export function yieldNow(o, blocked, dt){
  if (!blocked){ o.yieldT = 0; return false; }
  o.yieldT = (o.yieldT || 0) + dt;
  return o.yieldT <= YIELD.max;
}

/* 走路：多航点 + 两种收尾（2026-10-23 为"客人到访"扩的）。
   - mode 缺省 = 'pingpong'：到端点停 dwell 后掉头（十几位原有角色都是这个行为，逐字不变）
   - mode = 'once'：沿航点一路走到底，到终点置 `a.arrived = true` 并停下（给导演层判断用）
   ⚠️ 两点时仍走老的 `1 - target` 分支，保证"仕女/书童"这类既有路线一位不差。
   ⚠️ 转身是"站住转"（|Δyaw| > TURN_GATE 时不平移），不是边走边拧 ——
      真实的人转身时脚是原地倒步，边走边转在长袍上会看出膝盖朝侧面。 */
/* 跟随（丫鬟随夫人，2026-12-02）：目标点 = 主人身后 back、右侧 side（按主人朝向）。
   离目标 >0.18m 就走过去（速度随距离加，最多主人步速的 1.3 倍）；到位后站住、慢慢转向主人的朝向
   ——主人停下赏花时，丫鬟也停在她右后方，一起看同一处。主人隐藏时丫鬟同隐（可见性同一套门控）。
   走法与 tickRoute 同口径：大角度先原地转身，再边走边修正，步态相位按走过的距离推进。 */
function tickFollow(a, dt){
  const L = actorRef(a.def.follow.id);
  a.moved = 0;
  if (!L){ a.moveW = approach(a.moveW, 0, dt / 0.45); return; }
  const fx = Math.sin(L.yaw), fz = Math.cos(L.yaw);          // 主人朝向（yaw = atan2(dx,dz)）
  const rx = -fz, rz = fx;                                    // 主人右手方向
  const { back, side } = a.def.follow;
  const tx = L.pos.x - fx * back + rx * side, tz = L.pos.z - fz * back + rz * side;
  const dx = tx - a.pos.x, dz = tz - a.pos.z, dist = Math.hypot(dx, dz);
  /* 隐藏中（时段外）直接贴到目标点：再出现时不会从远处"滑"过来 */
  if (!a.holder.visible){ a.pos.x = tx; a.pos.z = tz; a.yaw = L.yaw; a.moveW = 0; return; }
  if (dist < 0.18){
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    turnToward(a, L.yaw, dt);
    return;
  }
  let dy = Math.atan2(dx, dz) - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const dTurn = GAIT.turn * dt;
  if (Math.abs(dy) > TURN_GATE){
    a.yaw += dy > 0 ? dTurn : -dTurn;
    a.step += dt * 0.17;
    a.moveW = approach(a.moveW, 0.32, dt / 0.3);
    return;
  }
  a.yaw += Math.max(-dTurn, Math.min(dTurn, dy));
  const base = (L.def.route ? L.def.route.speed : 0.9);
  const v = Math.min(base * 1.3, Math.max(base * 0.6, dist * 1.2)) * (1 - 0.5 * (Math.abs(dy) / TURN_GATE));
  const k = Math.min(1, (v * dt) / dist);
  a.pos.x += dx * k; a.pos.z += dz * k;
  a.moved = v * dt;
  a.step += a.moved;
  a.moveW = approach(a.moveW, 1, dt / 0.40);
}

export function tickRoute(a, dt){
  /* 并排段由导演层按弧长直接摆位（见 tickVisit 的 pair 相）——
     这里必须**整个让开**：tickRoute 是会写 moveW 的，两边都写就会一直打架。
     被马车载着 / 上下车过渡中同理：位置由 tickCarriage / trip 通道写。 */
  if (a.pairDrive) return;
  if (a.ride || a.trip){
    a.moved = 0;
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return;
  }
  if (swingOwns(a, dt)) return;
  if (a.def.follow){ tickFollow(a, dt); return; }
  const r = a.def.route;
  a.moved = 0;
  if (!r || a.walkOff || a.arrived){
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    /* 到岗转身（2026-11-03 老黄"绿衣孩童在门口面朝东"）：giveRoute 的 faceAfter
       给"到岗后该面朝哪"——差役站在岗上背对主客/面朝墙，读作失礼。转到位即停。 */
    if (a.arrived && a.faceTo !== undefined) turnToward(a, a.faceTo, dt);
    return;
  }
  if (a.waitT > 0){
    a.waitT -= dt;
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return;
  }
  const last = r.pts.length - 1;
  const t = r.pts[a.target];
  const dx = t[0] - a.pos.x, dz = t[1] - a.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05){
    if (r.mode === 'once' && a.target >= last){
      a.arrived = true;
      a.sampleT = 0;                 // 到站补采一次脚下踏面，别带着"上一格"的高度站住
      a.moveW = approach(a.moveW, 0, dt / 0.45);
      return;
    }
    if (r.pts.length === 2){
      a.target = 1 - a.target;
    } else if (r.mode === 'once'){
      a.target++;
    } else {
      /* 多航点往复：端点处翻向，中间点按当前方向继续 */
      if (a.target >= last) a.dir = -1;
      else if (a.target <= 0) a.dir = 1;
      a.target += (a.dir || 1);
    }
    a.waitT = r.pause[0] + (r.pause[1] - r.pause[0]) * det(a.stopN++);
    a.moveW = approach(a.moveW, 0, dt / 0.45);
    return;
  }
  let dy = Math.atan2(dx, dz) - a.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  const dTurn = GAIT.turn * dt;
  if (Math.abs(dy) > TURN_GATE){
    a.yaw += dy > 0 ? dTurn : -dTurn;
    a.step += dt * 0.17;                       // 原地倒步：让脚小碎步跟上
    a.moveW = approach(a.moveW, 0.32, dt / 0.3);
    return;
  }
  a.yaw += Math.max(-dTurn, Math.min(dTurn, dy));
  const v = r.speed * (1 - 0.5 * (Math.abs(dy) / TURN_GATE));
  const k = Math.min(1, (v * dt) / dist);
  const WP = walkerPos();
  if (WP && yieldNow(a, stepBlocked(WP, a.y, a.pos.x, a.pos.z, a.pos.x + dx * k, a.pos.z + dz * k), dt)){
    a.moveW = approach(a.moveW, 0, dt / 0.45);      // 给玩家让行：站住等（见 YIELD）
    return;
  }
  if (a.def.id === 'groom' && a.def.chores){
    /* 路线计算后车马还会动；每步再验当前位置，前方被占用就停下并重新规划。 */
    const caps = allHorseCapsules(null), cars = groomCars(), target = groomHorse();
    const nx = a.pos.x + dx * k, nz = a.pos.z + dz * k;
    if (groomOccupied(nx, nz, caps, cars, target) && !groomOccupied(a.pos.x, a.pos.z, caps, cars, target)){
      a.def.route = null; a.walkOff = true; a.arrived = false; a._goalKey = null; a._replanT = 1.3;
      a.moveW = approach(a.moveW, 0, dt / 0.45);
      return;
    }
  }
  a.pos.x += dx * k; a.pos.z += dz * k;
  a.moved = v * dt;
  a.step += a.moved;
  a.moveW = approach(a.moveW, 1, dt / 0.40);
}
