// 16q-actor-probe.js — 2026-12-18 硬化批三十八：自 16-actors.js 原样搬出（逐行原文，函数体与注释逐字节未改；7 个 export function 原文已有 export）。
// 内容：探针 / 调试导出簇（只读共享状态、不改仿真逻辑）——
//   · actorSwingKick()：立刻让夫人到秋千第 5 站驻足、冷却清零（导演层未启用时无效果），返回 { on, st, theta }。
//   · actorPose(id, pose)：切站 / 跪坐 / 坐凳（kneel 与 sit 互斥，权重由 advance 平滑过渡）。
//   · actorTune()：返回坐姿/对弈/抚琴/秋千/棋步等可调参数对象（SIT/HALL_SIT/HALL_SIT_SCHOLAR/HALL_SIT_GUEST/SWING_SIT/GO_ARM/QIN_HAND/QIN_ARM/SIT_ARM/SEAT/GAIT），附 place(id,x,z) 把某人挪到指定站位。
//   · actorRig(id)：某个人物的骨骼表 / 绑定姿态 / holder / cup / scroll（THREE 对象，只限页内 evaluate）。
//   · actorWalk(id, on)：开关某人沿自家 route 行走（walkOff = !on）。
//   · actorVisit()：到访导演层现状（phase/t 主客与车夫位置、yaw、骑行/礼仪权重、车 VISCAR 状态与里程）。
//   · actorState()：全体人物快照（位置/朝向/骨骼数/步态权重/踏面/跪坐坐姿/杂役状态机/卷轴/笔）。
// 为什么切出去：这一簇只读 ACTORS/actorRef/各权重字段与 16n 的 VISIT/VISCAR/RITE、16m 的姿态表、16g 的 SWG/SWING_*、16k 的 SEAT、16d 的 SIT_ARM、15-stable 的 stableTravel、THREE 与 HOOKS，
//   不读写 16-actors 的任何模块私有变量；11-loop.js 仍从 16-actors 导入这 7 个名字（16-actors 先 import 再 export 转出，公开导出面不变）。
//   依赖单向：本模块不 import 16-actors。tickActors 与 actorStep 留在 16-actors（调本地 advance/addActorTime）。
import { THREE } from '../vendor.js';
import { HOOKS } from './00-config.js';
import { stableTravel } from './15-stable.js';
import { SIT_ARM } from './16d-actor-finish.js';
import { ACTORS, GAIT, SIT, actorRef, SWG, SWING_SIT, SWING_STOP, SWING_DIR_ON } from './16g-actor-swing.js';
import { SEAT } from './16k-actor-pair.js';
import { HALL_SIT, HALL_SIT_SCHOLAR, HALL_SIT_GUEST, GO_ARM, QIN_ARM, QIN_HAND } from './16m-actor-pose.js';
import { VISIT, VISCAR, RITE } from './16n-actor-visit.js';

/* 调试 / 截图：立刻让夫人到第 5 站驻足、冷却清零 ⇒ 下一步就去荡秋千（导演层未启用时无效果）。返回当前相位。 */
export function actorSwingKick(){
  const M = actorRef('madam');
  if (M && SWG.st === 'off'){ M.pos.x = SWING_STOP[0]; M.pos.z = SWING_STOP[1]; M.waitT = 3; SWG.cool = 0; }
  return { on: SWING_DIR_ON && !!HOOKS.swingSpec, st: SWG.st, theta: +SWG.theta.toFixed(3) };
}
/* 调试/探针用：a=on 走自家 route；b=指定 id 时只让那一个走 */
/* 探针用：切站 / 跪坐 / 坐凳（权重会平滑过渡，不会瞬移）。
   'sit' 与 'kneel' 互斥：切到其中一个就把另一个归零，否则两套腿角会叠加成怪姿势。 */
export function actorPose(id, pose){
  for (const a of ACTORS){
    if (id && a.def.id !== id) continue;
    a.kneelTarget = pose === 'kneel' ? 1 : 0;
    a.sitTarget   = pose === 'sit'   ? 1 : 0;
  }
}

/* 探针用：坐姿/对弈的参数对象（反解它们时要能改一改再看几何，不用改文件重跑）
   ⚠️ 2026-11-09 追加 SIT_ARM：坐姿手位的四个角是**扫出来的**（不是推出来的），
      扫参数必须能在页内改完立刻重测，否则每换一组都要重开浏览器（一次 40s）。 */
export function actorTune(){
  return { SIT, HALL_SIT, HALL_SIT_SCHOLAR, HALL_SIT_GUEST, SWING_SIT, GO_ARM, QIN_HAND, QIN_ARM, SIT_ARM, SEAT, GAIT,
           /* 探针用（2026-12-10）：把某人挪到指定站位（坐姿扫参数时不必重跑整场到访） */
           place: (id, x, z) => { const a = actorRef(id); if (a){ a.pos.x = x; a.pos.z = z; } } };
}

/* 探针用：某个人物的骨骼表与**绑定姿态**（只在页内用 —— 返回的是 THREE 对象，
   跨 evaluate 序列化不了）。抚琴的肩/肘角度是"手落到弦上"反解出来的，
   探针必须在同一个任务里按同一套公式（rest × Euler XYZ）复算，不能只读当前姿势。 */
export function actorRig(id){
  const a = ACTORS.find(x => x.def.id === id);
  return a ? { bones: a.bones, base: a.base, holder: a.holder,
               cup: a.cup, scroll: a.scroll } : null;
}

export function actorWalk(id, on){
  for (const a of ACTORS) if (!id || a.def.id === id) a.walkOff = !on;
}

/* 探针用：迎客序列的现状（S2 验收要断"到站/间距/朝向/作揖同时性/文士没端茶"）。
   与 actorState 分开，是因为导演层只有一组状态，不必塞进每个演员里。 */
export function actorVisit(){
  const one = (id) => {
    const a = actorRef(id);
    if (!a) return null;
    return { id, pos: [+a.pos.x.toFixed(3), +a.y.toFixed(3), +a.pos.z.toFixed(3)],
             yaw: +a.yaw.toFixed(3), arrived: !!a.arrived,
             floorY: a.floorY == null ? null : +a.floorY.toFixed(3),
             scrollW: +(a.scrollW || 0).toFixed(3), sipW: +(a.sipW || 0).toFixed(3),
             sitW: +a.sitW.toFixed(3), offerW: +(a.offerW || 0).toFixed(3),
             moveW: +(a.moveW || 0).toFixed(3),
             ride: !!a.ride, trip: !!a.trip,
             coachW: +(a.coachW || 0).toFixed(3), tieW: +(a.tieW || 0).toFixed(3),
             visible: !!a.holder.visible };
  };
  const V = stableTravel();
  return { phase: VISIT.phase, t: +VISIT.t.toFixed(2), bowW: +VISIT.bowW.toFixed(3),
           mode: VISIT.mode,
           rite: Object.assign({}, VISIT.rite), riteGroom: RITE.g,     // 礼仪三段：本场开关 + 接马子状态
           waveW: +(VISIT.waveW || 0).toFixed(3), hostAtQin: !!VISIT.hostAtQin,
           car: { state: VISCAR.state, s: +VISCAR.s.toFixed(2), leg: VISCAR.leg,
                  odo: +VISCAR.odo.toFixed(3),          // 累计里程：门禁守"跨段连续、无跳变"
                  tieOn: !!VISCAR.tieOn, guestOn: !!VISCAR.guestOn, coachOn: !!VISCAR.coachOn,
                  ready: !!V,
                  pos: V && V.car ? V.car.getWorldPosition(new THREE.Vector3()).toArray().map(n => +n.toFixed(3)) : null },
           host: one(VISIT.hostId), guest: one(VISIT.guestId), coach: one(VISIT.coachId) };
}

export function actorState(){
  return {
    n: ACTORS.length,
    actors: ACTORS.map(a => ({
      id: a.def.id,
      pos: a.holder.position.toArray().map(v => +v.toFixed(3)),
      yaw: +a.holder.rotation.y.toFixed(3),
      bones: Object.keys(a.bones).length,
      mode: !a.def.route || a.walkOff ? 'stand' : (a.waitT > 0 ? 'wait' : 'walk'),
      kneelW: +a.kneelW.toFixed(3),
      sitW: +a.sitW.toFixed(3),
      /* 探针用（2026-10-23 客人走路）：脚下踏面/是否走完，判断"悬空/到站"不必再猜 */
      floorY: a.floorY == null ? null : +a.floorY.toFixed(3),
      arrived: !!a.arrived, target: a.target,
      /* 探针用：对弈块到底跑没跑 —— goId 从 idle 取，placeT 只有进了那块才会动 */
      goId: (a.def.idle && a.def.idle.go) || null,
      placeT: +a.placeT.toFixed(2),
      teaT: +a.teaT.toFixed(2),
      sipW: +a.sipW.toFixed(3),
      brushT: +a.brushT.toFixed(2),
      brushW: +a.brushW.toFixed(3),
      chore: a.chore, hayHeld: !!a.hayHeld,      // 马夫杂役状态机（喂草行程排障用）
      scrollPhase: a.scrollPhase,
      scrollW: +a.scrollW.toFixed(3),
      moveW: +a.moveW.toFixed(3),
      floorY: a.floorY === null ? null : +a.floorY.toFixed(3),
      floorTries: a.floorTries,
      step: +a.step.toFixed(3),
    })),
  };
}
