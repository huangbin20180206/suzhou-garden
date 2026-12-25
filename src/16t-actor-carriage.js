// 16t-actor-carriage.js — 到访马车子状态机与游园弧长驱动。
// 从 16s-actor-stage.js 原位搬出连续区段；共享 VISIT/VISCAR 与演员对象不复制，调用顺序保持。
import { groundHeight } from './05-water.js';
import { stableTravel, travelCarriagePlace, travelCarriageVisible, travelCarriageTied } from './15-stable.js';
import { ENV_REF } from './00-config.js';
import { markArtLicense } from './art-license.js';
import { sunTimes } from './12h-solar.js';
import { GAIT, approach, actorRef, turnToward, angDiff, startTrip } from './16g-actor-swing.js';
import { walkerPos, stepBlocked, yieldNow } from './16j-actor-route.js';
import { pathTable, pathAt, giveRoute } from './16k-actor-pair.js';
import { VISIT_SNOW, carPoint, carSeat, setRide } from './16l-actor-car.js';
import { VISIT, CARRY, TOUR, VISCAR, RITE } from './16n-actor-visit.js';
import { riteGroomStart } from './16r-actor-rite.js';
let _envRefWarned = false;      // ENV_REF.env 缺失只喊一次（否则每帧刷屏）
/* ── 马车到访 · 条件与摆位工具（2026-10-23）──────────────────────────────────
   条件：白昼（老黄："时辰只是白天（上午、正午和下午）"）+ 不下雨不下雪。
   天气切换有 2.8s 过渡：既检查目标天气，也检查当前雨雪量，避免雨刚开始或刚停时误开演。 */
export function visitWeatherOK(){
  const ENV = ENV_REF.env;              // 延迟绑定，见文件头 import 处
  /* 12-env 还没发布 ⇒ 条件不满足（不猜）。但**必须喊一声**：这个槽没填的话，
     整场到访会静默地永远停在 idle，画面上什么都不报（2026-10-24 就是靠新门禁抓到的）。 */
  if (!ENV){
    if (!_envRefWarned){ _envRefWarned = true; console.warn('[visit] ENV_REF.env 未发布（12-env 没注入）⇒ 到访不会开始'); }
    return false;
  }
  const h = ENV.hour;
  if (!(h >= 7.0 && h <= 18.0) || !Number.isFinite(ENV.doy)) return false;
  const { sunrise, sunset } = sunTimes(ENV.doy);
  if (h < sunrise || h > sunset) return false;  // 保留原定时段，并排除当地日出前、日落后
  const w = ENV.weather;
  if (w === 'storm' || w === 'snow' || w === 'thunder' || w === 'drizzle') return false;
  const c = ENV.cur;
  if (c && ((c.rainAmount || 0) > 0.05 || (c.snowAmount || 0) > 0.05)) return false;
  /* 积雪读**余韵后的有效值**（2026-11-24 · 批次 3）：批次 2 起雪停后积雪不再 3 秒跳光，
     而是 ENV.linger 慢慢化（屋顶 / 石面 snowF 3 分钟、地面 snowG 8 分钟；流转按 1.5 / 4 游戏小时）。
     旧判据只看预设直出的 c.snowCover ⇒ 银装素裹 → 晴，3 秒后 snowCover 已是 0，
     满园还白着客人就坐车来了（仿真：snowCover 0、linger.snowG 0.9 时旧判据放行）。
     规则：石面化净（snowF ≤ 0.05：客人、马车、主客走的都是石板路 / 台阶 / 桥面）
           且 地面化过半（snowG ≤ 0.5：草地还有残雪无妨，"雪后访友"本是雅事，但不在大雪刚停时）。
     从满雪静看：石面 180s 化净、地面 240s 过半 ⇒ 雪停约 4 分钟后才会开演；流转里约 2 游戏小时。
     有效值 = max(预设直出, 余韵水位)，与 12a lingerEff 同式（这里内联：12a 的依赖面比本模块大，
     而判据只需要两个数）。ENV.linger 缺省（仿真桩 / 12-env 旧版）⇒ 退化为原判据。 */
  const L = ENV.linger, s0 = c ? (c.snowCover || 0) : 0;
  const snowFast = Math.max(s0, L ? (L.snowF || 0) : 0), snowGround = Math.max(s0, L ? (L.snowG || 0) : 0);
  if (snowFast > VISIT_SNOW.fast || snowGround > VISIT_SNOW.ground) return false;
  return true;
}
/* ── 马车/马夫的子状态机 ─────────────────────────────────────────────────────
   与 VISIT.phase 并行：主人回堂与客人上车是两件事，串成一条会互相等。
   states: parked → drivein → stop → tiewalk → tie → alight → wait
           → board → driveout → gone */
function tickCarriageArrival(dt, S, guest, coach){
  if (S.state === 'drivein'){
    /* 远端 ~75m：用 arriveSpeed 开进来，最后 12m 平滑收到 CARRY.speed（硬切换到 1.1 会"一顿"） */
    const remain = S.path.total - S.s;
    const v = CARRY.speed + (CARRY.arriveSpeed - CARRY.speed) * Math.min(1, remain / 12);
    S.s = Math.min(S.path.total, S.s + v * dt);
    const q = pathAt(S.path, S.s);
    const P = travelCarriagePlace(q.x, q.z, q.yaw, S.s);
    S.last = P;
    if (P){ setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true); }
    /* 礼仪·马夫接马：车进最后 15m（≈收速段）时常驻马夫就迎上去 —— 停车位是定的
       （arrive 终点 + 末段朝向），按它现算辕马头侧的站位；车停稳时他差不多也到了。 */
    if (VISIT.rite.groomTake && RITE.g === 'off' && remain < 15 && actorRef('groom')){
      const qe = pathAt(S.path, S.path.total);
      riteGroomStart({ x: qe.x, z: qe.z, yaw: qe.yaw });
    }
    if (S.s >= S.path.total - 1e-6){ S.state = 'stop'; S.t = 0; }
    return;
  }
  if (S.state === 'stop'){
    S.t += dt;
    if (S.last) setRide(guest, S.last, CARRY.seat, true);       // 客人仍坐着
    if (!S.coachOff) setRide(coach, S.last, CARRY.coach, true);
    /* 礼仪·马夫接马：车夫**留在车夫位握缰**，等常驻马夫走到辕马头侧接过缰绳再下车
       （见 'take' 与 tickRiteGroom）。全关时这一段整个跳过，走下面原来的"车夫自己系马"。 */
    if (VISIT.rite.groomTake && actorRef('groom')){
      if (RITE.g === 'off') riteGroomStart(S.last);
      if (S.t > 0.8){ S.state = 'take'; S.t = 0; }
      return;
    }
    if (S.t > 0.8 && !S.coachOff){
      S.coachOff = true;
      /* ⚠️ 2026-10-27 真 bug（老黄："马夫依旧是缩成一团，也没有任何动作"）：
         马夫从车夫位下来时 startTrip 只把 ride 清掉，**sitTarget 仍是 1** ⇒
         他下地后一路以坐姿（髋沉、两腿折叠）走到拴马桩、站在那儿，眼看着就是"缩成一团"。
         下车这一刻把 sitTarget 归零（sitW 在 1s 的 trip 里按 2.2/s 自然站直）。 */
      coach.sitTarget = 0;
      const g = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
      g.y = groundHeight(g.x, g.z);
      startTrip(coach, { x: g.x, y: g.y, z: g.z,
                         yaw: Math.atan2(g.x - S.last.x, g.z - S.last.z) }, 1.0,
        () => {
          S.state = 'tiewalk';
          const t = carPoint(S.last, CARRY.coachTie.x, CARRY.coachTie.z);
          t.y = groundHeight(t.x, t.z);
          giveRoute(coach, [[t.x, t.z]], 0.55, 0.15);
          coach.def.followFloor = true;
          coach.def.floorMax = 1.2;
        });
    }
    return;
  }
  if (S.state === 'tiewalk'){
    if (coach.arrived){ S.state = 'tie'; S.t = 0; }
    return;
  }
  /* 礼仪·马夫接马（2026-10-31）：常驻马夫牵缰（RITE.g 'rein'）之后车夫才跳下车
     （同 'stop' 里那一套下车：清坐姿、1.0s 插值落到车夫位旁），站在车侧看着他拴马；
     马拴好（tickRiteGroom 置 tieOn）且车夫已落地 ⇒ 客人下车（'alight'，与原链同一段）。 */
  if (S.state === 'take'){
    S.t += dt;
    if (S.last) setRide(guest, S.last, CARRY.seat, true);       // 客人仍坐着
    if (!S.coachOff){
      if (RITE.g === 'tie' || RITE.g === 'bucket' || RITE.g === 'back' || RITE.g === 'done'){
        S.coachOff = true;
        coach.sitTarget = 0;
        const g = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
        g.y = groundHeight(g.x, g.z);
        startTrip(coach, { x: g.x, y: g.y, z: g.z,
                           yaw: Math.atan2(g.x - S.last.x, g.z - S.last.z) }, 1.0,
          () => { coach.def.followFloor = true; coach.def.floorMax = 1.2; });
      } else if (S.last) setRide(coach, S.last, CARRY.coach, true);
    } else if (!coach.trip && S.last){
      const hd = carPoint(S.last, -0.40, 2.10);
      turnToward(coach, Math.atan2(hd.x - coach.pos.x, hd.z - coach.pos.z), dt);
    }
    if (S.tieOn && S.coachOff && !coach.trip){ S.state = 'alight'; S.t = 0; S.alighting = false; }
    return;
  }
  if (S.state === 'tie'){
    S.t += dt;
    /* 面对马头；抬手（tieTarget）—— 抬手权重在演员块里驱动肘/腕 */
    if (S.last){
      const hd = carPoint(S.last, -0.40, 2.10);
      turnToward(coach, Math.atan2(hd.x - coach.pos.x, hd.z - coach.pos.z), dt);
    }
    coach.tieTarget = true;
    if (S.t > 2.4){
      travelCarriageTied(true);                 // 引绳出现（"系好了"的可读证据）
      S.tieOn = true;
      S.state = 'alight'; S.t = 0; S.alighting = false;
    }
    return;
  }
  if (S.state === 'alight'){
    S.t += dt;
    if (!S.alighting && S.last) setRide(guest, S.last, CARRY.seat, true);
    if (S.t < 0.35){ guest.sitTarget = 0; return; }
    if (!S.alighting){
      S.alighting = true;
      guest.sitTarget = 0;
      const g = carPoint(S.last, CARRY.side.x, CARRY.side.z);
      g.y = groundHeight(g.x, g.z);
      startTrip(guest, { x: g.x, y: g.y, z: g.z,
                         yaw: Math.atan2(g.x - S.last.x, g.z - S.last.z) }, 1.15, null);
    }
    if (!guest.trip){ S.alighting = false; guest.ride = null; S.state = 'alighted'; }
    return;
  }
}
function tickCarriageWait(dt, S, guest, coach){
  /* 2026-11-02：客人进园后的等待段。车夫**不再被藏起来**（见下面 tickVisit 的显隐块），
     这里补上他在场的动作：车侧站一会儿 → 走到辕马头侧抬手查缰/马具 → 走回车侧，
     18s 一轮；面朝马头点与 'tie' 段同一处。只用已验过的两个落点（车夫位旁 / 系马位），
     走线贴着车右侧，不穿车厢与马体。 */
  if (S.state === 'wait'){
    if (S.last && !coach.trip){
      const restPt = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
      const tiePt = carPoint(S.last, CARRY.coachTie.x, CARRY.coachTie.z);
      const hd = carPoint(S.last, -0.40, 2.10);
      if (!S.coachRest){
        S.coachRest = true;
        S.coachWaitT = 0; S.coachWaitLeg = 'rest';
        coach.def.followFloor = true; coach.def.floorMax = 1.2;
        if (Math.hypot(restPt.x - coach.pos.x, restPt.z - coach.pos.z) > 0.35){
          giveRoute(coach, [[restPt.x, restPt.z]], 0.50, 0.10);
        } else {
          coach.def.route = null; coach.walkOff = true; coach.arrived = true;
        }
      }
      if (coach.arrived){
        S.coachWaitT = (S.coachWaitT || 0) + dt;
        const faceHorse = () => turnToward(coach, Math.atan2(hd.x - coach.pos.x, hd.z - coach.pos.z), dt);
        if (S.coachWaitLeg === 'rest'){
          faceHorse();
          if (S.coachWaitT > 18){
            S.coachWaitLeg = 'toHorse'; S.coachWaitT = 0;
            giveRoute(coach, [[tiePt.x, tiePt.z]], 0.50, 0.10);
          }
        } else if (S.coachWaitLeg === 'toHorse'){
          if (coach.arrived){ S.coachWaitLeg = 'check'; S.coachWaitT = 0; }
        } else if (S.coachWaitLeg === 'check'){
          faceHorse();
          coach.tieTarget = true;                 // 抬手查缰/摸马具（车身侧的可读动作）
          if (S.coachWaitT > 4){
            coach.tieTarget = false;
            S.coachWaitLeg = 'toRest'; S.coachWaitT = 0;
            giveRoute(coach, [[restPt.x, restPt.z]], 0.50, 0.10);
          }
        } else if (S.coachWaitLeg === 'toRest'){
          if (coach.arrived){ S.coachWaitLeg = 'rest'; S.coachWaitT = 0; }
        }
      }
    }
    return;
  }
}
function tickCarriageBoard(dt, S, guest, coach){
  if (S.state === 'board'){
    S.t += dt;
    /* 解绳：先抬手放下（tieTarget=false），引绳收起 */
    if (coach.tieTarget || S.tieOn){ coach.tieTarget = false; travelCarriageTied(false); S.tieOn = false; }
    /* 客人从地面跨上车 */
    if (!S.boardStarted && !guest.trip){
      S.boardStarted = true;
      const seat = carSeat(S.last, CARRY.seat);
      /* ⚠️ sitTarget 要放在**回调**里：跨上去的 1.15s 里人还在抬腿，立刻切坐姿会读到"半蹲着飘"。
         ⚠️⚠️ 回调里**必须补 ride**（2026-10-24 修）：startTrip 一进来就把 ride 清空，
         而 trip 结束到 driveout 之间（等马夫走 1.41m + 跨上车，约 3.5s）没人再写它 ⇒
         下面"落地"分支看到 !ride && !trip 就把人按**地面高度**直接落下去：
         客人从座面（车基座 +0.615m）瞬沉到地面、还保持坐姿。 */
      startTrip(guest, { x: seat.x, y: seat.y, z: seat.z, yaw: seat.yaw }, 1.15,
        () => {
          S.guestOn = true;
          if (S.last) setRide(guest, S.last, CARRY.seat, true);
        });
    }
    /* 已上车的人每帧钉回座位（等价于 drivein 那几段的做法）：
       兜住"trip 刚结束、driveout 还没开始"的空窗，也让车若被挪动时人跟着走。 */
    if (S.guestOn && !guest.trip && S.last) setRide(guest, S.last, CARRY.seat, true);
    /* 马夫走到车夫位旁边再跨上去 */
    if (S.guestOn && !S.coachOn && !coach.trip && !S.coachWalk){
      S.coachWalk = true;
      const g = carPoint(S.last, CARRY.coachGround.x, CARRY.coachGround.z);
      g.y = groundHeight(g.x, g.z);
      giveRoute(coach, [[g.x, g.z]], 0.55, 0.1);
    }
    if (S.coachWalk && coach.arrived && !S.coachOn && !coach.trip){
      S.coachWalk = false;
      const box = carSeat(S.last, CARRY.coach);
      /* 马夫同理：没有这一句他跨上去了也会掉回地面（他同样开着 followFloor）。 */
      startTrip(coach, { x: box.x, y: box.y, z: box.z, yaw: box.yaw }, 0.9,
        () => {
          S.coachOn = true;
          if (S.last) setRide(coach, S.last, CARRY.coach, false);
        });
    }
    if (S.coachOn && !coach.trip && S.last) setRide(coach, S.last, CARRY.coach, false);
    if (S.guestOn && S.coachOn && !guest.trip && !coach.trip){
      S.odo = S.s;                          // 接续驶入终点的里程，车轮与马腿相位不跳
      S.state = 'driveout'; S.t = 0; S.leg = 'back'; S.legT = 0; S.s = 0;
    }
    return;
  }
}
function tickCarriageDriveout(dt, S, guest, coach){
  if (S.state === 'driveout'){
    S.t += dt;
    if (S.leg === 'back'){
      /* 倒车：车头仍朝院里（yaw π），位置向南退 3.4m。
         ⚠️ 里程走独立的 S.odo（**只增只减、绝不归零**）：旧写法把 S.s 直接当里程，
         而 S.s 是"本段走了多远"——调头结束时归零 ⇒ 车轮从 −6.2rad 一步跳到 0
         （约 2 圈），大辐条轮 15~25m 外也看得见；调头段又用它递增，同样在转折处跳。
         travelCarriagePlace 的 dist 同时驱动车轮转角与辕马四腿相位，必须连续。
         ⚠️⚠️ 2026-10-27 修（复核 A2）：进 back 段**不再硬设 yaw=π**。arrive 终点朝向是
         atan2(-0.9,-3.2) ≈ −2.868，硬切跳 15.7°。改为在倒车前 1m 内把车头从进站朝向
         平滑收到 π（0.27rad / 1.8s ≈ 0.15rad/s，远低于"转向"的读感阈值）。 */
      S.s = Math.min(3.4, S.s + CARRY.backSpeed * dt);
      S.odo -= CARRY.backSpeed * dt;          // 倒着走 ⇒ 里程递减（轮/腿反向）
      if (S.backYaw0 === null) S.backYaw0 = S.last ? S.last.yaw : Math.PI;
      const k = Math.min(1, S.s / 1.0);                    // 前 1m 倒车距离内完成收向
      const yaw = S.backYaw0 + angDiff(Math.PI, S.backYaw0) * k;
      const x = 40.0, z = 4.0 + S.s;
      const P = travelCarriagePlace(x, z, yaw, S.odo);
      S.last = P;
      setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true);
      if (S.s >= 3.4 - 1e-6){ S.leg = 'spin'; S.legT = 0; S.backYaw0 = null; }
      return;
    }
    if (S.leg === 'spin'){
      /* 原地调头（车马一起转，马跟着踏步）。
         ⚠️⚠️ 2026-10-27 修（复核 A2）：调头**不再收到 0**——离场首段朝向是
         atan2(1.3,1.2) ≈ 0.826，旧版收到 0 再切出去会一帧跳 47°。改为直接收到
         离场首段朝向（spin 开始时先建 outPath 取它的起点 yaw），
         1.15rad/s ⇒ 2.32rad 约 2.0s。 */
      S.legT += dt;
      if (!S.outPath) S.outPath = pathTable(CARRY.depart);
      const yawEnd = pathAt(S.outPath, 0).yaw;
      const yaw = Math.PI - Math.min(Math.PI - yawEnd, S.legT * CARRY.turnRate);
      S.odo += 0.55 * dt;                      // 原地踏步：让腿不是僵住的（里程接着累加）
      const P = travelCarriagePlace(40.0, 7.4, yaw, S.odo);
      S.last = P;
      setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true);
      if (S.legT * CARRY.turnRate >= Math.PI - yawEnd){
        S.leg = 'out'; S.legT = 0; S.s = 0;
      }
      return;
    }
    /* out：沿石板路向南走远，到终点连人带车隐去 */
    S.legT += dt;
    S.s = Math.min(S.outPath.total, S.s + CARRY.speed * dt);
    S.odo += CARRY.speed * dt;
    const q = pathAt(S.outPath, S.s);
    const P = travelCarriagePlace(q.x, q.z, q.yaw, S.odo);
    S.last = P;
    setRide(guest, P, CARRY.seat, true); setRide(coach, P, CARRY.coach, true);
    if (S.s >= S.outPath.total - 1e-6){
      S.state = 'gone';
      travelCarriageVisible(false);
      guest.holder.visible = false;
      coach.holder.visible = false;
      guest.ride = null; coach.ride = null;
      /* 车走了之后两人都进入隐藏态；清坐姿，避免 45s 后 resetVisit 把"坐着的人"
         直接放回马厩（resetVisit 里也有同样的清零，这里是双保险）。 */
      guest.sitTarget = 0; guest.sitW = 0;
      coach.sitTarget = 0; coach.sitW = 0; coach.offerW = 0;
    }
    return;
  }}
export function tickCarriage(dt){
  const V = stableTravel();
  if (!V) return;
  /* 写意艺术处理：到访马车（= 马厩 TRAVEL.car）。到访导演层接手时落一次标（只写 userData，幂等） */
  if (V.car && V.car.userData && V.car.userData.artLicenseId !== 'carriage') markArtLicense(V.car, 'carriage');
  const guest = actorRef(VISIT.guestId), coach = actorRef(VISIT.coachId);
  if (!guest || !coach) return;
  const S = VISCAR;
  /* 到站后保持位置和里程不变，继续更新仍有步态的辕马，直到腿缓回站姿。 */
  if (S.last && S.state !== 'drivein' && S.state !== 'driveout' && S.state !== 'parked' && S.state !== 'gone'
      && V.slots.some(s => s.life && s.life.gaitW > 0.003)){
    travelCarriagePlace(S.last.x, S.last.z, S.last.yaw, S.s);
  }
  if (S.state === 'drivein' || S.state === 'stop' || S.state === 'tiewalk' || S.state === 'take' || S.state === 'tie' || S.state === 'alight'){
    tickCarriageArrival(dt, S, guest, coach);
    return;
  }
  if (S.state === 'wait'){ tickCarriageWait(dt, S, guest, coach); return; }
  if (S.state === 'board'){ tickCarriageBoard(dt, S, guest, coach); return; }
  if (S.state === 'driveout') tickCarriageDriveout(dt, S, guest, coach);
}
/* 游园：单列（主人领路、客人跟 0.95m），同一条弧长驱动，拐弯不会拉成一前一后 */
export function driveTour(dt){
  const v = VISIT;
  const host = actorRef(v.hostId), guest = actorRef(v.guestId);
  if (!host || !guest) return;
  const P = v.tourPath;
  /* 让行（见 YIELD）：主人或随行的客人下一步撞进玩家 ⇒ 整列停（单列间距 TOUR.gap 不变） */
  const WP = walkerPos();
  if (WP){
    const s1 = Math.min(P.total, v.tourS + TOUR.speed * dt);
    const h1 = pathAt(P, s1), g1 = pathAt(P, Math.max(0, s1 - TOUR.gap));
    const hit = stepBlocked(WP, host.y, host.pos.x, host.pos.z, h1.x, h1.z)
             || stepBlocked(WP, guest.y, guest.pos.x, guest.pos.z, g1.x, g1.z);
    if (yieldNow(v, hit, dt)){
      for (const a of [host, guest]){ a.moved = 0; a.moveW = approach(a.moveW, 0, dt / 0.45); }
      return;
    }
  }
  v.tourS = Math.min(P.total, v.tourS + TOUR.speed * dt);
  const qh = pathAt(P, v.tourS);
  const qg = pathAt(P, Math.max(0, v.tourS - TOUR.gap));
  for (const [a, q] of [[host, qh], [guest, qg]]){
    a.pos.x = q.x; a.pos.z = q.z;
    const e = angDiff(q.yaw, a.yaw);
    const d = GAIT.turn * dt;
    a.yaw += Math.abs(e) <= d ? e : (e > 0 ? d : -d);
    a.moved = TOUR.speed * dt;
    a.step += a.moved;
    a.moveW = approach(a.moveW, 1, dt / 0.40);
  }
  if (v.tourS >= P.total - 1e-6){
    host.arrived = guest.arrived = true;
    host.moveW = guest.moveW = 0;
    host.def.stepUp = guest.def.stepUp = 0.42;   // 游园结束，收回上桥的宽窗口
    /* 位置交回 tickRoute（见 tourgo 的注释：不回 false 的话 hostback 给路线也走不动） */
    host.pairDrive = guest.pairDrive = false;
    v.phase = 'eface'; v.t = 0;
  }
}
/* 开演（条件满足时）：马车已在路上，客人在车里，马夫在车夫位。 */
/* ── 常驻男仆的显隐 ────────────────────────────────────────────────────────
   ⚠️ 2026-10-27 曾经"车夫上场就把常驻马夫收起来"，理由是两人共用同一件 GLB、
   穿着/头巾/身材一样，同框读作"两个马夫"。2026-11-02 老黄改定了人设：
   **常驻马厩的男仆 + 只赶车的车夫**，两人本来就该同时在场，靠号衣颜色/身高区分
   （见 DEFS 的 livery / height）。所以到访期间不再收起男仆，这个函数只留给复位用。 */
