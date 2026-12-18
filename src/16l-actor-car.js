// 16l-actor-car.js — 2026-12-18 硬化批三十三：自 16-actors.js 原样搬出（逐行原文，10 个声明行只补 `export ` 前缀，函数体逐字节未改；_gGoal 保持私有）。
// 内容：马车到访的「摆位 / 站位」工具簇 ——
//   · MEET_HOST / MEET_GUEST：院门外石狮旁的两个见面点（主人西侧雌狮内 [-0.75, 23.60]、客人东侧雄狮内 [0.75, 24.35]）；
//     HOST_GREET_OUT_PTS / MEET_PAIR_PTS / 步行版到访的终点（giveRoute(guest, [...STABLE_ROAD_PTS, …, MEET_GUEST], …)）都接在这两点上。
//   · VISIT_SNOW：到访的残雪门槛（fast 0.05 / ground 0.5）—— visitWeatherOK 读它：石面要化净、地面化过半才开演。
//   · carPoint / carSeat：车局部点 → 世界（车的 +z 是车头方向）；setRide(a, P, local, sit)：让人物坐在车上/站在车夫位，
//     之后每帧由 tickCarriage 重写 ride（车动人也动）；同时复位 arrived/walkOff/moveW/moved 并写 sitTarget。
//   · routeToHorse(a, goal, h, speed)：给马夫换一条绕开马体的安全路线（groomPath 无解时清 route、置 walkOff 并等待重试；?trace 开关 __groomRouteTrace 时打日志）。
//   · _gGoal（私有复用对象）+ groomGoals(C)：马夫喂草/刷毛/待命/马嘴四个实时站位（相对马此刻位姿用 horseOffset 现算，再 pushOutOfHorses 推出）；返回 null 表示没有马。
//   · GUEST_ALIGHT：访客下车路线（东侧草地 → 绕开门口停着的车 → 石板路 → 院门外 MEET_GUEST）。
// 为什么切出去：这一簇只吃只读常量与纯工具（STABLE_ROAD_PTS ← 15-stable；groomHorse/groomPath/horseOffset/pushOutOfHorses/_gA/HORSE_AVOID ← 16f；giveRoute ← 16k），
//   只读写演员记录的公开字段（pos/yaw/ride/walkOff/arrived/moveW/moved/sitTarget/def.route）与传入车/马对象；_gGoal 只在本模块 groomGoals 内写、调用方取来即用；
//   依赖单向：本模块不 import 16-actors；16-actors 导入 MEET_HOST/MEET_GUEST/VISIT_SNOW/carPoint/carSeat/setRide/routeToHorse/groomGoals/GUEST_ALIGHT，全部调用点原文未动。
import { STABLE_ROAD_PTS } from './15-stable.js';
import { _gA, HORSE_AVOID, groomHorse, groomPath, horseOffset, pushOutOfHorses } from './16f-actor-groom.js';
import { giveRoute } from './16k-actor-pair.js';

export const MEET_HOST = [-0.75, 23.60];        // 主人在门外恭候（西侧、雌狮内侧）
export const MEET_GUEST = [0.75, 24.35];        // 客人下车后走到的位置（东侧、雄狮内侧）

/* 到访的残雪门槛（见 visitWeatherOK）：石面要化净、地面化过半 */
export const VISIT_SNOW = { fast: 0.05, ground: 0.5 };

/* 车局部点 → 世界（车的 +z 是车头方向） */
export function carPoint(P, lx, lz){
  const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
  return { x: P.x + lx * c + lz * s, z: P.z - lx * s + lz * c };
}
export function carSeat(P, local){
  const q = carPoint(P, local.x, local.z);
  return { x: q.x, y: P.y + (local.y || 0), z: q.z, yaw: P.yaw };
}
/* 让人物"坐在车上/站在车夫位"：之后每帧由 tickCarriage 重写 ride（车动人也动）。 */
export function setRide(a, P, local, sit){
  const q = carSeat(P, local);
  a.ride = q;
  a.pos.x = q.x; a.pos.z = q.z; a.y = q.y; a.yaw = q.yaw;
  a.arrived = false; a.walkOff = true; a.moveW = 0; a.moved = 0;
  a.sitTarget = sit ? 1 : 0;
}

export function routeToHorse(a, goal, h, speed){
  const from = [a.pos.x, a.pos.z];
  const pts = groomPath(from, goal, h || groomHorse());
  if (!pts){
    a.def.route = null; a.walkOff = true; a.arrived = false;
    if (window.__groomRouteTrace) console.warn('[groom-route] 无安全路径，等待重试', from, goal);
    return false;
  }
  giveRoute(a, pts, speed, 0);
  if (window.__groomRouteTrace) console.log('[groom-route] 安全路线 ' + JSON.stringify(pts));
  return true;
}

/* 四个"实时站位"（全部相对马此刻的位置）；没有马就是 null（退回原来站桩） */
const _gGoal = { feed: [0, 0], brush: [0, 0], idle: [0, 0], muzzle: [0, 0] };
export function groomGoals(C){
  const H = groomHorse();
  if (!H) return null;
  const p = horseOffset(H, C.feedFwd, C.feedLat, _gA);
  _gGoal.feed[0] = p.x; _gGoal.feed[1] = p.z;
  const b = horseOffset(H, C.brushFwd, C.brushLat, _gA);
  _gGoal.brush[0] = b.x; _gGoal.brush[1] = b.z;
  const i = horseOffset(H, C.standFwd, C.standLat, _gA);
  _gGoal.idle[0] = i.x; _gGoal.idle[1] = i.z;
  const m = horseOffset(H, C.muzzleFwd, 0, _gA);
  _gGoal.muzzle[0] = m.x; _gGoal.muzzle[1] = m.z;
  /* 站位若压在别的马身上，先推出来。原为每帧一个 fix 闭包 + pushOutOfHorses 每次新数组；
     现在 pushOutOfHorses 直接写回 pt（先读完两个分量再写，与原"取回再赋值"等价）。 */
  const gf = _gGoal.feed, gb = _gGoal.brush, gi = _gGoal.idle;
  pushOutOfHorses(gf[0], gf[1], H, HORSE_AVOID, gf);
  pushOutOfHorses(gb[0], gb[1], H, HORSE_AVOID, gb);
  pushOutOfHorses(gi[0], gi[1], H, HORSE_AVOID, gi);
  _gGoal.H = H;
  return _gGoal;
}

/* 给访客路线（马车版）：
   下车点在东侧草地 → 绕过停在门口的马车 → 并回石板路 → 门内。
   ⚠️ 不能直接用 STABLE_ROAD_PTS[0]=(40,4.2)：那一点正好被停着的车占住。 */
/* 2026-10-29：终点改到**院门外**（石狮旁的平台）——主人到那里迎他。
   原来最后一截 [0,23.55]→[0,20.90] 是穿月洞门走到门内，现在不进门了。 */
export const GUEST_ALIGHT = [[41.20, 4.20], [41.50, 5.40], [40.90, 6.60], [39.80, 8.60],
                      ...STABLE_ROAD_PTS.slice(1), MEET_GUEST];
