// 16s-actor-stage.js — 2026-12-18 硬化批四十：自 16-actors.js 原样搬出（逐行原文，函数体与注释逐字节未改；只在 visitWeatherOK / _avoidReveal / tickVisit 三个声明行前加 export）。
// 内容：到访导演的「舞台簇」——把 16-actors 里散落的 19 个顶层本地声明收拢到一处（1206 行）：
//   · _envRefWarned / visitWeatherOK()：开演条件（白昼 + 无雨雪 + 天气过渡目标）。
//   · tickCarriage(dt)：马车/马夫并行子状态机（parked → drivein → stop → tiewalk → tie → alight → wait → board → driveout → gone）。
//   · driveTour(dt)：游园单列（主人领路、客人跟 0.95m）。
//   · setGroomVisible(v) / startVisit()：常驻男仆显隐 + 开演摆位。
//   · _avoidReveal / _AVOID_DIST / _AVOID_WAIT / _avV / avoidCameraReveal(o)：重播复位的避镜头名单（离镜头 <24m 先藏 0.9s 再亮回）。
//   · resetVisit(hostHome)：整场复位（人、车、马夫回原位，客人重新藏起来）。
//   · _homeSnap / homingFinish()：走回去失败者的兜底瞬移收尾。
//   · GROOM_HOURS / groomOnDuty(playing) / VISIT_ABORT_HOLD / visitMustAbort()：常驻马夫当值时段与到访中途天变提前收场。
//   · tickVisit(dt)：到访导演主相位机（611 行）。29 个相位名的声明表 VISIT_PHASES 仍留 16-actors.js（visit-carriage-guard / actor-replay-unit 从那里读表对账）。
// 为什么切出去：这簇只读写 VISIT/VISCAR/RITE 共享对象与人物实例上的权重字段，与 16-actors 余部（姿态/步态/advance/tickActors）只通过三个名字相连：
//   余部 advance→tickVisit、pendingRevealOf→_avoidReveal、probe/_actor-sim/hooks.mjs EXTRA→visitWeatherOK（经 16-actors 转出）。
//   搬出后 16-actors 2526 → 1314 行（≤1500 硬限）；本模块不 import 16-actors，依赖单向不成环。
// 依赖（只读）：vendor THREE；00-config ENV_REF/HOOKS；02-scene camera/renderer；05-water groundHeight；09-lights markCasterBoxDirty；12h-solar sunTimes；
//   art-license markArtLicense；15-stable 马车摆位工具；16a ease01/makeTeaCup；16e HOST_GREET_PTS/WALK_K；16g actorRef/startTrip/turnToward/angDiff/approach/GAIT/ACTORS；
//   16j walkerPos/stepBlocked/yieldNow；16k pathAt/giveRoute/pathTable/yawToOther/offsetPath/PAIR/SEAT/seatOne/drivePair；16l VISIT_SNOW/setRide/carPoint/carSeat/MEET_GUEST/GUEST_ALIGHT；
//   16m CHILD_WELL；16n VISIT/VISCAR/CARRY/RITE/TOUR/VISIT_POLICY/HOST_GREET_OUT_PTS/MEET_PAIR_PTS/ENTER_PTS/RITE_PTS/EXIT_PTS/ESCORT/buildTourPath/GUEST_BACK_PTS/HOST_PAVILION_PTS；
//   16p _d2/homeOf/homingStart/homingTick；16r riteGroomStart/riteReset/tickRiteGroom/tickRiteBoy/riteSendBoys/BOW/riteBowCurve/RITE_BOW_T。
import { THREE } from '../vendor.js';
import { renderer, camera } from './02-scene.js';
import { groundHeight } from './05-water.js';
import { markCasterBoxDirty } from './09-lights.js';
import { stableTravel, travelCarriagePlace, travelCarriagePark, travelCarriageVisible, travelCarriageTied } from './15-stable.js';
import { HOOKS, ENV_REF } from './00-config.js';
import { sunTimes } from './12h-solar.js';

import { WALK_K, HOST_GREET_PTS } from './16e-actor-defs.js';
import { ACTORS, actorRef, turnToward } from './16g-actor-swing.js';
import { pathTable, giveRoute } from './16k-actor-pair.js';

import { setRide } from './16l-actor-car.js';
import { VISIT, CARRY, VISCAR, RITE } from './16n-actor-visit.js';
import { _d2, homeOf } from './16p-actor-homing.js';
import { tickRiteBoy, tickRiteGroom, riteReset } from './16r-actor-rite.js';
import { visitWeatherOK, tickCarriage } from './16t-actor-carriage.js';
export { visitWeatherOK };
import { bindVisitPhaseHooks, tickVisitPhase } from './16u-actor-visit-phases.js';
function setGroomVisible(v){
  const gm = actorRef('groom');
  if (gm) gm.holder.visible = !!v;
}
function startVisit(){
  const V = stableTravel();
  const guest = actorRef(VISIT.guestId), coach = actorRef(VISIT.coachId), host = actorRef(VISIT.hostId);
  if (!V || !guest || !coach || !host) return false;
  const a0 = CARRY.arrive[0], a1 = CARRY.arrive[1];
  const yaw0 = Math.atan2(a1[0] - a0[0], a1[1] - a0[1]);
  const P = travelCarriagePlace(a0[0], a0[1], yaw0, 0);
  if (!P) return false;
  VISCAR.state = 'drivein'; VISCAR.s = 0; VISCAR.t = 0;
  VISCAR.path = pathTable(CARRY.arrive); VISCAR.last = P;
  VISCAR.alighting = false; VISCAR.coachOff = false; VISCAR.tieOn = false;
  VISCAR.boardStarted = false; VISCAR.guestOn = false; VISCAR.coachOn = false; VISCAR.coachWalk = false; VISCAR.coachRest = false;
  VISCAR.coachWaitT = 0; VISCAR.coachWaitLeg = '';
  VISCAR.leg = ''; VISCAR.outPath = null; VISCAR.odo = 0; VISCAR.backYaw0 = null;
  travelCarriageVisible(true);
  travelCarriageTied(false);
  guest.holder.visible = true;
  guest.def.route = null;
  guest.def.floorRay = true; guest.def.followFloor = true; guest.def.floorMax = 1.20;
  guest.def.stepUp = 0.42;
  guest.walkOff = true; guest.arrived = false; guest.trip = null; guest.tieW = 0;
  setRide(guest, P, CARRY.seat, true);
  coach.def.route = null; coach.walkOff = true; coach.arrived = false;
  coach.trip = null; coach.tieTarget = false; coach.tieW = 0; coach.coachW = 0;
  coach.holder.visible = true;
  setRide(coach, P, CARRY.coach, true);
  /* 2026-11-02：车夫与常驻男仆是两个不同的人设，常驻男仆不该在到访期间消失
     （他要继续喂马/刷马，接马礼仪也用他）。 */
  setGroomVisible(true);
  host.walkOff = true; host.arrived = false; host.trip = null;
  return true;
}
/* 复位（重播前）：把人、车、马夫都放回原位，客人重新藏起来等下一场。 */
/* 重播复位的"避镜头"名单（2026-10-30 第 0 周热修）：done 冷却 45s 后 resetVisit 把
   主人从水榭、马车从路上**瞬移**回起点 —— 镜头恰在近处时用户看到的就是"人/车闪现"。
   复位前量相机距离，近于 24m（约等于默认俯视全景的读屏下限，再远闪现缩成几个像素）
   的先藏起来，0.9s 后在起点"走开场"式地亮回来。探针快进走的是同一条 tickVisit 路径。 */
export const _avoidReveal = [];                       // { o, t }：藏起来等复亮的对象
const _AVOID_DIST = 24, _AVOID_WAIT = 0.9;
const _avV = new THREE.Vector3();
function avoidCameraReveal(o){
  /* 复位前调用：此刻对象还在"终态位置"，量它到相机的距离即可 */
  if (o.visible && camera.position.distanceTo(o.getWorldPosition(_avV)) < _AVOID_DIST){
    o.visible = false;
    _avoidReveal.push({ o, t: _AVOID_WAIT });
  }
}
function resetVisit(hostHome){
  const guest = actorRef(VISIT.guestId), coach = actorRef(VISIT.coachId), host = actorRef(VISIT.hostId);
  /* 避镜头（见上）：主人与马车在**移动前**先量、先藏。
     hostHome = 走回去已经到位（homingFinish 传入）⇒ 不藏，否则近景里会白闪 0.9s。 */
  if (host && !hostHome) avoidCameraReveal(host.holder);
  const V = stableTravel();
  const hideTravel = !!(V && V.ready && V.group && V.group.visible
    && camera.position.distanceTo(V.group.getWorldPosition(_avV)) < _AVOID_DIST);
  VISIT.age = 0;
  travelCarriagePark();
  travelCarriageVisible(true);
  if (hideTravel){
    /* 只隐藏被挪回原位的车、辕马和软影；马厩与其他马匹不能跟着闪没。 */
    for (const o of [V.car, V.blob, ...V.slots.map(s => s.group)]){
      if (!o || !o.visible) continue;
      o.visible = false;
      _avoidReveal.push({ o, t: _AVOID_WAIT });
    }
  }
  travelCarriageTied(false);
  VISCAR.state = 'parked'; VISCAR.t = 0; VISCAR.s = 0; VISCAR.last = null;
  VISCAR.alighting = false; VISCAR.coachOff = false; VISCAR.tieOn = false;
  VISCAR.boardStarted = false; VISCAR.guestOn = false; VISCAR.coachOn = false; VISCAR.coachWalk = false; VISCAR.coachRest = false;
  VISCAR.coachWaitT = 0; VISCAR.coachWaitLeg = '';
  VISCAR.leg = ''; VISCAR.outPath = null; VISCAR.odo = 0; VISCAR.backYaw0 = null;
  if (guest){
    guest.ride = null; guest.trip = null;
    guest.sitTarget = 0; guest.sitW = 0; guest.offerW = 0; guest.seatY = undefined;
    guest.def.route = null; guest.walkOff = true; guest.arrived = false; guest.moveW = 0;
    guest.pos.x = guest.def.spot.x; guest.pos.z = guest.def.spot.z;
    guest.y = groundHeight(guest.pos.x, guest.pos.z);
    guest.yaw = guest.def.spot.yaw;
    guest.floorY = null; guest.floorDone = false; guest.floorTries = 0;
    guest.holder.visible = false;
  }
  if (coach){
    coach.ride = null; coach.trip = null; coach.tieTarget = false;
    coach.tieW = 0; coach.coachW = 0;
    /* ⚠️ 2026-10-27 真 bug（老黄："马夫依旧是缩成一团，也没有任何动作"）：
       setRide(..., true) 把 sitTarget 置 1，复位时只清了 ride/trip ⇒ 马夫回到马厩
       仍保持坐姿（髋沉、两腿折叠）站在原地，像一团缩着的人，且刷马动作被坐姿盖掉。
       guest 那一支一直有清零（见上），coach 漏了同一行。 */
    coach.sitTarget = 0; coach.sitW = 0; coach.offerW = 0;
    coach.moveW = 0; coach.brushT = 0; coach.brushW = 0;
    coach.pos.x = coach.def.spot.x; coach.pos.z = coach.def.spot.z;
    coach.y = coach.def.spot.y !== undefined ? coach.def.spot.y : groundHeight(coach.pos.x, coach.pos.z);
    coach.yaw = coach.def.spot.yaw;
    coach.floorY = null; coach.floorDone = false; coach.floorTries = 0;
    coach.walkOff = true; coach.arrived = false; coach.def.route = null;
    /* 车夫只属于到访：复位后藏起来，马厩交给常驻 groom（否则同一件 GLB 的两个人
       会在 38,1.3 重叠，用户又看到"两个马夫"）。下一次 startCarVisit 会重新显示。 */
    coach.holder.visible = false;
    /* 车夫退场 ⇒ 常驻马夫回到马厩（场上始终只有一个马夫） */
    setGroomVisible(true);
  }
  /* 两书童：复位时回堂前各自的位子。
     ⚠️ 2026-10-27 必须加这一段：他们跑到井边后会**留在井边**，而下一场到访的
        路线仍从堂前开始 ⇒ 起手第一步就是从井边直线穿回堂前（横穿池塘）。
        用户看到的"两个小孩子趟着池子边缘过去"有很大概率就是第二场以后的重播。
        复位时把人放回原位、清掉旧路线与 stepUp，下一场由 stow 相位重新给路线。 */
  for (const id of ['child1', 'child2']){
    const c = actorRef(id);
    if (!c) continue;
    c.ride = null; c.trip = null;
    c.def.route = null; c.walkOff = true; c.arrived = false;
    c.target = 0; c.moveW = 0; c.moved = 0; c.step = 0;
    c.pos.x = c.def.spot.x; c.pos.z = c.def.spot.z;
    c.y = groundHeight(c.pos.x, c.pos.z);
    c.yaw = c.def.spot.yaw;
    c.floorY = null; c.floorDone = false; c.floorTries = 0; c.sampleT = 0;
    c.def.stepUp = 0.42; c.def.floorMax = 1.20;
  }
  if (host){
    host.ride = null; host.trip = null;
    /* 2026-11-04 与 scholar.spot 同值（台阶南扩后旧 −5.7 落在踏面/立面上，snap 0.65 的根） */
    host.pos.x = 1.2; host.pos.z = -5.05;
    host.y = groundHeight(host.pos.x, host.pos.z);
    host.yaw = 0.42;
    host.sitTarget = 0; host.sitW = 0; host.offerW = 0; host.moveW = 0; host.arrived = false;
    host.seatY = undefined;
    host.scrollW = 0; host.scrollPhase = 0; host.scrollT = 0; host.teaT = 0; host.sipW = 0;
    host.def.stepUp = 0.42; host.def.floorMax = 2.45;
    host.def.route = { pts: HOST_GREET_PTS, speed: 0.86 * WALK_K, pause: [0, 0], mode: 'once' };
    host.target = 1; host.walkOff = true; host.waitT = 0;
    host.floorY = null; host.floorDone = false; host.floorTries = 0;
    if (!_avoidReveal.some(r => r.o === host.holder)) host.holder.visible = true;
  }
  /* 并排 / 游园段的"位置归导演层"标记（2026-11-24 · 批次 3）：正常收尾时 drivePair / driveTour
     到终点自己清；但全场看门狗（1500s）在 pair / tour 中途 resetVisit 时它还是 true ⇒
     tickRoute 第一行就 return，下一场主人拿到出迎路线却**一步不动**，整场停在 gwalk，
     看门狗再复位也不清 ⇒ 永久卡死（仿真 outputs/_diag/visit-abort-20261124.mjs：
     pair / tour 中途复位后 2400s 内停在 gwalk、age 805；清掉后下一场 378s 到 done）。
     正常路径到这里时两者已是 false ⇒ 基线逐帧不变。 */
  if (host) host.pairDrive = false;
  if (guest) guest.pairDrive = false;
  riteReset();
  VISIT.phase = 'idle'; VISIT.t = 0; VISIT.bowW = 0;
  VISIT.tourS = 0; VISIT.guestSent = false; VISIT.hostAtQin = false; VISIT.waveW = 0;
}
/* ── 重播复位"走回去"（2026-10-31 · b4-walk）────────────────────────────────
   旧行为：done 冷却 45s 后 resetVisit 把主人（水榭抚琴人旁）、两书童（门内岗位 / 月台西侧 /
   井边）**瞬移**回堂前，只靠 avoidCameraReveal 挑"离镜头 ≥24m"来遮 —— 远景里仍看得见人闪回去。
   新行为（VISIT_POLICY.walkback，默认开）：
     · 冷却到点先给每位步行者找一条**已验过的原路**倒着走（WALKBACK.paths）：
         主人   水榭 → HOST_PAVILION_PTS 倒走到假山东侧 → HOST_GREET_PTS 倒走（廊道/拱桥/踏跺）→ 堂前；
         书童   本场最后那条路线倒走（门房岗位 / 井边），或奉茶候场路 RITE_PTS.teaSide 倒走 → 原位。
       起点离人 ≤ startTol、终点离原位 ≤ endTol 才算"找到"；
     · 走的条件：holder 可见 + 人在相机视锥里 + 离相机 ≤ seeMax + 路长 ≤ pathMax。
       走路复用 giveRoute/tickRoute（同一套步态、站住转身、followFloor 踏面射线），
       速度 ≤1.05m/s ⇒ 0.4s 一帧最多 0.42m（回归网断"单帧 ≤0.5m"）；到位后原地转回起始朝向；
     · 兜底瞬移：看不见 / 路太远 / 找不到路 / 超时（路长/速度 × slack + extra 秒）仍没到 ——
       这些人留在原地，等全员结束由 resetVisit 一次放回去（与旧行为同一处代码），
       近镜头的照旧走 avoidCameraReveal；每一次可见的瞬移都记进 VISIT.homeSnaps / homeLog。
     · 一个可走的人都没有 ⇒ 不进 homing，当帧 resetVisit（= 旧行为逐帧一致）。
   ⚠️ 全部新状态挂在 VISIT.home* 上，`?walkback=0` 时一个字段都不写 ⇒ 三份原基线逐帧不变。 */
const _homeSnap = [];
function homingFinish(){
  const v = VISIT, host = actorRef(v.hostId);
  for (const w of v.homeWalk)
    v.homeLog.push({ id: w.id, len: +w.len.toFixed(2), t: +w.t.toFixed(2), ok: w.ok });
  /* 兜底计数：resetVisit 前后对比，"前后都可见且挪了 >0.5m"的就是一次可见瞬移 */
  _homeSnap.length = 0;
  for (const a of ACTORS) if (a.holder.visible) _homeSnap.push([a, a.pos.x, a.pos.z]);
  const hostHome = host && _d2([host.pos.x, host.pos.z], homeOf(host).pt) < 0.5;
  for (const id of ['child1', 'child2']){
    const c = actorRef(id);
    if (c && _d2([c.pos.x, c.pos.z], homeOf(c).pt) > 0.5) avoidCameraReveal(c.holder);
  }
  const V = stableTravel(), car = V && V.ready && V.group && V.group.visible ? V.group : null;
  const cx = car ? car.position.x : 0, cz = car ? car.position.z : 0;
  resetVisit(hostHome);
  for (const [a, x, z] of _homeSnap){
    if (!a.holder.visible && !_avoidReveal.some(r => r.o === a.holder)) continue;
    const d = Math.hypot(a.pos.x - x, a.pos.z - z);
    if (d > 0.5){ v.homeSnaps++; v.homeLog.push({ id: a.def.id, snap: +d.toFixed(2) }); }
  }
  /* 车本该已驶离（隐藏）；wrap 超时强制收尾时车还在路上 ⇒ 也是一次可见瞬移 */
  if (car){
    const d = Math.hypot(car.position.x - cx, car.position.z - cz);
    if (d > 0.5){ v.homeSnaps++; v.homeLog.push({ id: 'carriage', snap: +d.toFixed(2) }); }
  }
  if (v.homeLog.length > 64) v.homeLog.splice(0, v.homeLog.length - 64);   // 产品里无限循环，只留最近的
  v.homeWalk = null;
}
function tickVisitMaintenance(dt, v){
  /* 复位避镜头的复亮计时（resetVisit 藏掉的主人/马车到点亮回来） */
  for (let i = _avoidReveal.length - 1; i >= 0; i--){
    const r = _avoidReveal[i];
    r.t -= dt;
    if (r.t <= 0){ r.o.visible = true; _avoidReveal.splice(i, 1); }
  }
  /* 全场看门狗（2026-10-30 第 0 周热修"等待超时会自动收尾"）：wrap 的 180s 强制
     收尾要求 hostAtQin —— 若主人自己卡在路上（航点被挡、踏面采样抖动），那个条件
     永远不成立，180s 兜底形同虚设，整场戏停在半路再也不重播。这里补全场闸：
     开场累计 1500s（仿真首场：礼仪全关 436.8s / 礼仪全开 512.8s；guard 快进 1280s 内到 done）仍未 done ⇒
     强制复位重播。每 60s 报一条卡在哪，可诊断。 */
  if (v.phase !== 'idle' && v.phase !== 'done' && v.phase !== 'homing'){
    v.age = (v.age || 0) + dt;
    if (v.age > 1500){
      console.warn('[visit] 全场 ' + v.age.toFixed(0) + 's 未收尾 ⇒ 强制复位重播（phase=' +
                   v.phase + ' car=' + VISCAR.state + '/' + (VISCAR.leg || '-') + '）');
      v.age = 0;
      resetVisit();
      return true;
    }
    /* 送客之后（主人回水榭听琴：topav/listen/wrap）客人已走，入夜由"听琴"那条规则接管（抚琴人随戏可见），不打断。 */
    const guestGone = v.phase === 'topav' || v.phase === 'listen' || v.phase === 'wrap' || v.hostAtQin;
    if (!guestGone && visitMustAbort()){
      v.abortT = (v.abortT || 0) + dt;
      if (v.abortT > VISIT_ABORT_HOLD){
        v.abortT = 0;
        resetVisit();
        return true;
      }
    } else v.abortT = 0;
  }
}
function tickVisitPrelude(dt, v, host, guest){
  tickCarriage(dt);
  if (RITE.g !== 'off' && RITE.g !== 'done') tickRiteGroom(dt);     // 礼仪·马夫接马（全关时恒 off）
  if (RITE.b !== 'off' && RITE.b !== 'done') tickRiteBoy(dt);       // 礼仪·门房迎客（2026-11-04，并行）
  else {
    /* 门房回到堂前侍立位（或关闭礼仪驻守原地）时：主客在堂前经过（pair/enter/exit/epair）
       转面面向主客中点（距离 < 9m 时跟随致礼），其余时刻正对台阶/主人方位（def.spot.yaw = 2.37），
       绝不背对主客。 */
    const c1 = actorRef('child1');
    if (c1 && !c1.riteBusy && c1.arrived &&
        Math.hypot(c1.pos.x - c1.def.spot.x, c1.pos.z - c1.def.spot.z) < 0.35){
      const mx = (host.pos.x + guest.pos.x) * 0.5, mz = (host.pos.z + guest.pos.z) * 0.5;
      const dist = Math.hypot(mx - c1.pos.x, mz - c1.pos.z);
      const courtyard = v.phase === 'pair' || v.phase === 'enter' || v.phase === 'exit' || v.phase === 'tourgo' || v.phase === 'tour' || v.phase === 'epair';
      const wantYaw = (courtyard && dist < 9.0) ? Math.atan2(mx - c1.pos.x, mz - c1.pos.z) : c1.def.spot.yaw;
      turnToward(c1, wantYaw, dt);
    }
  }
  /* ── 两个差事分开的"马厩人"（2026-11-02 老黄定的人设）────────────────────────
     老黄："马车到达后从车上下来一个新的马夫，但是瞬间就不见了" —— 真因就是下面这张
     白名单：'alight' 结束时车夫刚落地，状态一进 'alighted'/'wait' 他就不在名单里，
     同一帧被藏起来（客人在园里游玩的几分钟里，场上只剩常驻男仆）。
     现在人设拆清楚，两个人**正常同框**、各干各的：
       · 车夫（laborer）：只驾车。从进场到驶离**全程在场**（'alight'/'wait' 也不例外），
         客人下车后回车侧等，隔一会儿走到辕马头侧查缰/摸马具；上车段再回驾驶位。
       · 男仆（groom）：常驻马厩，喂马/刷马/接马牵缰，到访期间**一直可见**
         （以前为了"只留一个马夫"整段藏起，连喂马刷马都看不到）。
     两人靠号衣颜色（深靛 / 橄榄褐）区分，不再靠互相隐藏。 */
  {
    const coach = actorRef(VISIT.coachId), gm = actorRef('groom');
    if (coach && gm){
      const ST = VISCAR.state;
      /* 车已停进马厩院子（或正在离开的路上）就显示车夫；只在 'parked'（还没开演/已复位）
         与 'gone'（连人带车已隐去）藏他。 */
      const coachBusy = ST !== 'parked' && ST !== 'gone';
      coach.holder.visible = coachBusy;
      const playingNow = v.phase !== 'idle' && v.phase !== 'done' && v.phase !== 'homing';
      const gv = groomOnDuty(playingNow);
      if (gm.holder.visible !== gv){ gm.holder.visible = gv; markCasterBoxDirty(); renderer.shadowMap.needsUpdate = true; }
    }
  }
  /* 客人已走到马车边 → 开始上车（这一步与主人回堂并行，放在所有相位之前） */
  if (v.guestSent && VISCAR.state === 'wait' && guest.arrived && !guest.trip && !guest.ride){
    VISCAR.state = 'board'; VISCAR.t = 0;
    VISCAR.boardStarted = false; VISCAR.guestOn = false; VISCAR.coachOn = false;
    VISCAR.coachWalk = false;
    giveRoute(guest, [[guest.pos.x, guest.pos.z]], 0.3, 0);
  }

}
export function tickVisit(dt){
  const v = VISIT;
  const host = actorRef(v.hostId), guest = actorRef(v.guestId);
  if (!host || !guest) return;
  if (tickVisitMaintenance(dt, v)) return;
  tickVisitPrelude(dt, v, host, guest);
  bindVisitPhaseHooks({ startVisit, resetVisit, homingFinish });
  tickVisitPhase(dt, v, host, guest);
}
/* 常驻马夫的当值时段（2026-12-10）：旧逻辑在 tickVisit 里**每帧**写 groom 可见 ⇒ 凌晨 1 点、
   暴风雪里他也站在马厩院里。到访戏在演时恒可见（接马/牵缰是戏的一部分）；否则
   5:30~19:30 当值（马厩活计比园中人早起晚收），狂风暴雨/雷雨进屋。下雪照常（马要喂）。 */
const GROOM_HOURS = [5.5, 19.5];
function groomOnDuty(playing){
  if (playing) return true;
  const env = ENV_REF.env;
  if (!env) return true;
  if (HOOKS.pinPeopleHidden) return false;
  if (!(env.hour >= GROOM_HOURS[0] && env.hour < GROOM_HOURS[1])) return false;
  return !(env.weather === 'storm' || env.weather === 'thunder');
}
/* 到访中途"天变"（2026-12-10）：开演条件只在 idle 时查，一旦开演就演到底 ⇒ 下午开演、
   用户把时辰拖到半夜或换成暴风雪，客人/车夫仍在园里喝茶游园，凌晨 1 点也在。
   判据比开演宽（不因细雨或黄昏余晖打断）：天黑透（日落 +0.75h 之后、日出 −0.5h 之前）或
   狂风暴雨/雷雨/大雪/雨夹雪 ⇒ 连续 1.5s 后整场复位（客人与车隐去、主人回原位，走 resetVisit
   原有的避镜头延时复亮）。之后 idle 照常等条件满足再开演。 */
const VISIT_ABORT_HOLD = 1.5;
function visitMustAbort(){
  const env = ENV_REF.env;
  if (!env) return false;
  const w = env.weather;
  if (w === 'storm' || w === 'thunder' || w === 'snow' || w === 'winterrain') return true;
  const h = env.hour;
  if (!Number.isFinite(env.doy)) return false;
  const { sunrise, sunset } = sunTimes(env.doy);
  return h > sunset + 0.75 || h < sunrise - 0.5;
}
