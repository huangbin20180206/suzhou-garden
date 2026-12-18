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
import { STABLE_ROAD_PTS, stableTravel, travelCarriagePlace, travelCarriagePark, travelCarriageVisible, travelCarriageTied } from './15-stable.js';
import { HOOKS, ENV_REF } from './00-config.js';
import { markArtLicense } from './art-license.js';
import { sunTimes } from './12h-solar.js';
import { ease01, makeTeaCup } from './16a-actor-props.js';
import { WALK_K, HOST_GREET_PTS } from './16e-actor-defs.js';
import { ACTORS, GAIT, approach, actorRef, turnToward, angDiff, startTrip } from './16g-actor-swing.js';
import { walkerPos, stepBlocked, yieldNow } from './16j-actor-route.js';
import { PAIR, SEAT, yawToOther, offsetPath, pathTable, pathAt, giveRoute, seatOne, drivePair } from './16k-actor-pair.js';
import { CHILD_WELL } from './16m-actor-pose.js';
import { MEET_GUEST, VISIT_SNOW, carPoint, carSeat, setRide, GUEST_ALIGHT } from './16l-actor-car.js';
import { VISIT_POLICY, VISIT, CARRY, buildTourPath, TOUR, VISCAR, HOST_GREET_OUT_PTS, MEET_PAIR_PTS, GUEST_BACK_PTS, HOST_PAVILION_PTS, ENTER_PTS, EXIT_PTS, ESCORT, RITE_PTS, RITE } from './16n-actor-visit.js';
import { _d2, homeOf, homingStart, homingTick } from './16p-actor-homing.js';
import { BOW, RITE_BOW_T, riteBowCurve, riteGroomStart, tickRiteBoy, tickRiteGroom, riteReset, riteSendBoys } from './16r-actor-rite.js';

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
function tickCarriage(dt){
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
  }
}

/* 游园：单列（主人领路、客人跟 0.95m），同一条弧长驱动，拐弯不会拉成一前一后 */
function driveTour(dt){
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

export function tickVisit(dt){
  const v = VISIT;
  const host = actorRef(v.hostId), guest = actorRef(v.guestId);
  if (!host || !guest) return;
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
      return;
    }
    /* 送客之后（主人回水榭听琴：topav/listen/wrap）客人已走，入夜由"听琴"那条规则接管（抚琴人随戏可见），不打断。 */
    const guestGone = v.phase === 'topav' || v.phase === 'listen' || v.phase === 'wrap' || v.hostAtQin;
    if (!guestGone && visitMustAbort()){
      v.abortT = (v.abortT || 0) + dt;
      if (v.abortT > VISIT_ABORT_HOLD){
        v.abortT = 0;
        resetVisit();
        return;
      }
    } else v.abortT = 0;
  }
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

  if (v.phase === 'idle'){
    /* 等条件：白昼 + 无雨雪 + 车/人都就位。不满足时客人不出现（老黄："下雨下雪不出现"）。 */
    v.t += dt;
    if (v.t < 1.2) return;
    if (!visitWeatherOK()) return;
    if (!stableTravel()) return;
    /* 本场礼仪开关：开演这一刻抄一份（步行版恒全关，见 VISIT_POLICY 注释） */
    const car = v.mode !== 'walk';
    v.rite = { porter: car && !!VISIT_POLICY.porter, tea: car && !!VISIT_POLICY.tea,
               groomTake: car && !!VISIT_POLICY.groomTake };
    if (v.mode === 'walk'){
      guest.holder.visible = true;
      guest.def.stepUp = 0.70;
      /* 2026-10-29：步行版也走到**院门外**与主人见面（终点同 MEET_GUEST） */
      giveRoute(guest, [...STABLE_ROAD_PTS, [0.60, 25.60], MEET_GUEST], 0.58 * WALK_K, 0.55, 1.20);
      v.phase = 'stow'; v.t = 0;
      return;
    }
    if (!startVisit()) return;
    v.phase = 'carIn'; v.t = 0;
    return;
  }
  if (v.phase === 'carIn'){
    /* 车到门口停稳 → 马夫系马 → 客人下车（全部在 VISCAR 里），出到这里才放客人走路 */
    if (VISCAR.state === 'alighted'){
      guest.ride = null;
      /* ⚠️ 必须在这里翻到 wait：送客阶段的"客人走到车边就上车"只在 wait 上触发
         （tickVisit 顶部那段）。少了这一行，客人下车后状态永远停在 alighted ⇒
         上车/倒车/离场全都不发生 ⇒ wrap 一直等 VISCAR==='gone'，整场戏卡死。 */
      VISCAR.state = 'wait'; VISCAR.t = 0;
      /* 2026-10-29 老黄："客人在下车的同时主人就从主堂门口走到院子的正门外
         （石狮子旁边）恭候客人" —— 不再等客人走到门内，两个人同时出发。 */
      v.phase = 'stow'; v.t = 0;
      guest.def.stepUp = 0.70;
      giveRoute(guest, GUEST_ALIGHT, 0.58 * WALK_K, 0.55, 1.20);
      /* 礼仪：门房小跑去门口迎客、奉茶书童去月台西侧候场（与客人走石板路同时）。
         2026-11-04 老黄"主人和红衣孩童一起到门口迎接"：主人**不再等门房通报**，
         这里就直接出迎（stow）——两人一前一后出门，门房的迎客揖在 tickRiteBoy
         里与主人的出迎并行演。 */
      riteSendBoys(v);
    }
    return;
  }
  /* ── 迎客段（2026-11-04 重排）──────────────────────────────────────────────
     旧 await/usher/announce（客人到门外 → 门房入内通报主人 → 回岗 → 主人才出迎）
     整段停用：主人与门房**同帧出发**（carIn→stow），门房的迎客揖走并行状态机
     tickRiteBoy（RITE.b）。省一趟"入内通报+回岗"约 30s，且门房终于见得到客人。 */
  if (v.phase === 'stow'){
    /* 先把卷轴放下再迈步：手里还捧着卷轴就走，会看到卷轴"粘在手上跟着飘"。
       0.55s 是 SCROLL "放下"那一段的时长量级（卷轴在这里线性收到 0）。 */
    v.t += dt;
    if (v.t > 0.55){
      v.phase = 'gwalk'; v.t = 0;
      host.walkOff = false;
      host.waitT = 0.25;              // 起步前站一下（"我从堂前出来"）
      /* 桥北踏步一级实测 0.69m（docs §6），超出默认"一步"窗口 0.42 ⇒ 上坡方向
         取面窗口会拒绝台阶顶、"最近面"回落到地面 ⇒ 人从台阶里穿过去、沿桥底
         洼地走（S5 探针实测 floorY 一路 −0.5~−1.0）。迎客上坡与 S5 送客回程
         同一条路，这里放宽到 1.35（月洞门槛 0.22 也比门内地面高 0.64）。 */
      host.def.stepUp = 1.35;
      host.def.floorMax = 2.45;
      giveRoute(host, HOST_GREET_OUT_PTS, 0.86 * WALK_K, 0.15, 2.45);
      /* 2026-11-04：迎客版不再"门房回岗后主人晚 1.6s"——主人与门房同帧出发，
         门房小跑在前（1.1×WALK_K vs 0.86×WALK_K），同走出迎线不追尾。 */
      /* 两书童随主人离席，跑向井边与仕女玩（2026-10-26 缺陷3；
         2026-10-27 重定路径 — 用户："两个小孩子是直接趟着池子边缘过去的"）。
         旧路 z≈−5.2/−5.8 在池的**左瓣下缘**（池局部 y≈−8.2，世界 z≈−5.2）穿过水面。
         新路先沿主人进堂的踏跺上台（与 ENTER_PTS 同一组已验证的点），
         沿月台前缘（z≈−7.2，铺地顶面 1.30）向西，过月台西端下到草地，
         再沿草地北缘绕到井边 —— 全程在岸上，最近点也离开水面 0.6m 以上。
         ⚠️ floorMax 必须给 1.70：月台铺地是 1.30，旧的 1.20 会把铺地当"屋顶"拒掉，
            采样回落到地形 ⇒ 人会贴着池岸走（这正是一条"看起来像趟水"的成因）。 */
      const c1 = actorRef('child1'), c2 = actorRef('child2');
      /* 上台第一级 0.31 比默认 stepUp 0.42 只差一点，但实测旧值下两童**上不去**：
         followFloor 的窗口拒绝台阶顶、floorY 回落到平台下的地面（y≈−0.5），
         人就贴着池岸/钻进月台肚子里走。必须和主人进堂时一样把 stepUp 放到 1.35。 */
      if (c1) c1.def.stepUp = 1.35;
      if (c2) c2.def.stepUp = 1.35;
      /* ⚠️ 2026-10-27 第三改（老黄："不从水缸上面跳过去了，改成穿模直接过了"）：
         月台上**西侧水缸**在 (−3.7,−7.4)、半径 0.48；上一版沿 z=−7.2/−7.25 直着往西，
         正好从缸心穿过（c1 在 x=−3.7 处离缸心只有 0.2m）—— 画面上就是"人穿缸而过"。
         现在从缸**北侧**绕：−1.9 处折向 z≈−8.3（铺地 −9.2~−6.6 之内、离堂前 0.8m），
         过了 x=−5.3 再折回 z≈−7.2。绕行段离缸心 1.5m 以上，两个孩子的横向错开 0.25m。 */
      if (c1 && !v.rite.porter) giveRoute(c1, [
        /* 起点必须读 def.spot（2026-11-07）：写死旧坐标会让"去井边再回来"落回旧位，
           DEFS 里改过的 spot 就白改了（这正是第三次穿模的机制 —— 孩子实际站在
           改之前的 (1.79,−5.01)，而 DEFS 已经是新值）。 */
        [c1.def.spot.x, c1.def.spot.z],
        [0.0, -5.95], [-0.45, -6.3], [-0.45, -7.2],
        [-1.95, -7.35], [-2.35, -8.30], [-5.35, -8.30], [-5.75, -7.25],
        [-7.0, -7.15], [-10.5, -7.05], [-12.2, -6.85],
        [-15.0, -6.75], [-17.5, -6.85], [-18.6, -6.9], CHILD_WELL.c1,
      ], 1.05, 0.15, 1.70);
      if (c2 && !v.rite.tea) giveRoute(c2, [
        /* 同 c1：起点读 spot，别写死（2026-11-07） */
        [c2.def.spot.x, c2.def.spot.z],
        [0.0, -5.85], [0.45, -6.4], [0.45, -7.25],
        [-1.75, -7.45], [-2.15, -8.55], [-5.15, -8.55], [-5.55, -7.35],
        [-7.2, -7.3], [-10.7, -7.1], [-12.4, -6.9],
        [-15.2, -6.8], [-17.7, -6.9], [-18.8, -6.95], CHILD_WELL.c2,
      ], 1.05, 0.20, 1.70);
    }
    return;
  }
  if (v.phase === 'gwalk'){
    /* 两个人各自走同一段时间；先到的原地等。
       主人先到 ⇒ 转身看着客人沿石板路走来（恭候的姿态）。
       客人先到门外 ⇒ 面朝月洞门站定等主人（旧 await 的转身逻辑挪到这里：
       迎客版主人不再等通报，客人的"等待朝向"跟着主相位走）。 */
    if (host.arrived && !guest.arrived) turnToward(host, yawToOther(host, guest), dt);
    if (guest.arrived && !host.arrived) turnToward(guest, Math.atan2(-guest.pos.x, 22.5 - guest.pos.z), dt);
    if (host.arrived && guest.arrived){
      v.phase = 'face'; v.t = 0;
      /* 并排进园要跨 0.22 的门槛（门外平台 −0.36 ⇒ 门槛 +0.22 = 0.58）
         ⇒ "一步"窗口放到 0.80，到堂前 'hall' 再收回 0.42。 */
      host.def.stepUp = guest.def.stepUp = 0.80;
    }
    return;
  }
  if (v.phase === 'face'){
    v.t += dt;
    const dh = turnToward(host, yawToOther(host, guest), dt);
    const dg = turnToward(guest, yawToOther(guest, host), dt);
    /* 至少站 1.2s 再行礼：走到就拜读起来像"撞上去" */
    if (v.t > 1.2 && dh < 0.10 && dg < 0.10){ v.phase = 'bow'; v.t = 0; }
    return;
  }
  if (v.phase === 'bow'){
    v.t += dt;
    const t1 = BOW.in, t2 = BOW.in + BOW.hold, t3 = t2 + BOW.out;
    if (v.t < t1) v.bowW = ease01(v.t / BOW.in);
    else if (v.t < t2) v.bowW = 1;
    else if (v.t < t3) v.bowW = 1 - ease01((v.t - t2) / BOW.out);
    else {
      v.bowW = 0; v.phase = 'line'; v.t = 0;
      /* 礼毕立刻各自挪到"并排线"的起点：主人靠内（lat −gap）、客人靠外（+gap）。
         起点只给一个点 ⇒ tickRoute 的 once 分支走到就 arrived（不用另写一套到位判定）。
         2026-10-29：并排线从**院门外**起步（穿月洞门），不再是门内的 PAIR.pts。 */
      v.ptsH = offsetPath(MEET_PAIR_PTS, -PAIR.gap);
      v.ptsG = offsetPath(MEET_PAIR_PTS, PAIR.gap);
      v.path = pathTable(MEET_PAIR_PTS);
      giveRoute(host, [v.ptsH[0]], PAIR.speed, 0.25, 2.45);
      giveRoute(guest, [v.ptsG[0]], PAIR.speed, 0.55, 2.45);
    }
    turnToward(host, yawToOther(host, guest), dt);     // 转身没转完也继续对上
    turnToward(guest, yawToOther(guest, host), dt);
    return;
  }
  if (v.phase === 'line'){
    /* 两人都站到各自那条线上才一起起步（谁先到谁站着等）—— 否则会出现
       "客人已经走出去 2m、主人才刚迈第一步"这种不合礼数的画面。 */
    if (host.arrived && guest.arrived){
      v.phase = 'pair'; v.t = 0; v.s = 0;
      host.pairDrive = guest.pairDrive = true;
      /* 已经在各自线的起点（s=0）上稳住，起步不用再等 */
      host.waitT = guest.waitT = 0;
    }
    return;
  }
  if (v.phase === 'pair'){
    drivePair(v, host, guest, v.path, -PAIR.gap, PAIR.gap, dt,
      () => { v.phase = 'hall'; v.t = 0; });
    return;
  }
  /* hall：到堂前站定，站一口气再进门（S4）。保持末段朝向（都朝着堂），不再互指。 */
  if (v.phase === 'hall'){
    v.t += dt;
    if (v.t < 2.0) return;
    v.phase = 'enter'; v.t = 0;
    /* 上台阶：把"一步"的窗口临时放到 0.70（最后一级 0.62）；floorMax 抬到 2.0
       （堂内地坪/铺地 1.24~1.30，1.20 的旧上限会把月台当屋顶拒掉）。 */
    host.def.stepUp = guest.def.stepUp = 0.70;
    giveRoute(host, ENTER_PTS.host, 0.52 * WALK_K, 0.3, 2.0);
    giveRoute(guest, ENTER_PTS.guest, 0.52 * WALK_K, 0.45, 2.0);
    return;
  }
  if (v.phase === 'enter'){
    /* ── 2026-11-07 老黄："主客人进入和离开主堂的时候要先弯腰鞠躬才对" ──────────
       奉茶童子（child2）候在月台西侧，主客从他面前经过上台阶进堂 —— 他必须躬身相迎；
       喝完茶出堂时再躬一次。复用 BOW 全套（与前两次作揖同一条曲线，别造第二套）。
       ⚠️ 只在礼仪开（v.rite.tea）且童子已在候场位时触发；`riteGreetIn` 记**这一趟是否已行过礼**，
          每趟只拜一次（进出各一次），否则每帧重置会把礼重复触发。 */
    if (v.rite.tea && !v.riteGreetIn){
      const b = actorRef('child2');
      /* ⚠️ 判据只认 b.arrived（已到候场位）——**不能**再要求 !b.riteBusy：
         riteSendBoys 把它置 true 之后，只有 offer 相位（奉茶礼毕）才清回 false，
         而 enter 发生在那之前 ⇒ 加了这条就永远不触发（2026-11-07 首版实测：
         Chest.rotation.x 全程 ±0.016 的呼吸摆幅，礼一次没行）。
         这里要防的是"童子还在路上"，那件事 b.arrived 已经表达清楚了。 */
      if (b && b.arrived){
        v.riteGreetIn = true; v.greetT = 0; v.greetWho = b;
      }
    }
    if (v.riteGreetIn && v.greetT !== undefined){
      const b = v.greetWho;
      v.greetT += dt;
      if (b){
        /* 躬身方向对着主客（主客在童子的东侧走上台阶 ⇒ 朝向由 yawToOther 现算，
           拜完回正朝东 —— 与站岗姿态一致，不留下"歪着脖子"的收尾） */
        const yawP = yawToOther(b, host);
        turnToward(b, yawP, dt);
        b.tieTarget = true;                       // 拱手手位（同两位作揖：只动肘腕）
        b.riteBowW = 0.72 * riteBowCurve(v.greetT);
        if (v.greetT > RITE_BOW_T){
          b.riteBowW = 0; b.tieTarget = false;
          turnToward(b, Math.PI / 2, dt);
          v.greetT = undefined; v.greetWho = null;
        }
      }
    }
    if (host.arrived && guest.arrived){ v.phase = 'seat'; v.t = 0; }
    return;
  }
  if (v.phase === 'seat'){
    let done = 0;
    for (const [a, sxy] of [[host, SEAT.host], [guest, SEAT.guest]]){
      if (seatOne(a, sxy, dt)) done++;
    }
    if (done === 2){
      v.phase = 'tea'; v.t = 0;
      /* 四改（老黄："为什么只有主人有茶，客人就没有茶？"）：客人也有一盏，与主人同款 */
      if (!guest.cup) guest.cup = makeTeaCup(guest.holder);
      const b = v.rite.tea ? actorRef('child2') : null;
      if (b){
        /* 礼仪·奉茶：书童端盏入堂（盏用 16a 的程序化茶盏，与主人那只同款） */
        v.phase = 'serve'; v.t = 0;
        if (!b.riteCup) b.riteCup = makeTeaCup(b.holder);
        b.riteCupOn = true;
        b.tieTarget = true;                       // 端盏：握缰那套只动肘腕的手位（两前臂抬平）
        b.def.stepUp = 0.70;                      // 月台 → 中开间门槛 +0.24 → 堂内地坪
        giveRoute(b, RITE_PTS.teaIn, 0.80, 0.25, 2.0);
      }
    }
    return;
  }
  /* ── 礼仪·奉茶（2026-10-31）────────────────────────────────────────────────
     serve  书童从月台西侧端盏入中开间，走到两把太师椅之间、椅前 0.60m（主左客右，到两人各 1.48m）
     offer  转身面向两人 → 俯身（BOW 时序、前俯 ×0.7）→ 礼到一半盏递出（书童手里的盏收起，
            主人那只盏在 'tea' 里举起来）→ 起身、退回候场位（与主人举盏并行）
     之后接原来的 'tea'（主人举盏）→ 'sit'。 */
  if (v.phase === 'serve'){
    const b = actorRef('child2');
    if (b.arrived){ v.phase = 'offer'; v.t = 0; v.rt = -1; }
    return;
  }
  if (v.phase === 'offer'){
    v.t += dt;
    const b = actorRef('child2');
    const d = turnToward(b, Math.PI, dt);
    if (v.rt < 0){
      if (v.t > 0.3 && d < 0.10) v.rt = 0;
    } else {
      v.rt += dt;
      b.riteBowW = 0.70 * riteBowCurve(v.rt);
      if (v.rt > BOW.in + BOW.hold * 0.5) b.riteCupOn = false;
      if (v.rt > RITE_BOW_T){
        b.riteBowW = 0; b.tieTarget = false;
        /* 退回候场位后仍面朝**东**（同 riteSendBoys，2026-11-07 统一成 +π/2） */
        giveRoute(b, RITE_PTS.teaBack, 0.80, 0.3, 2.0, Math.PI / 2);
        v.phase = 'tea'; v.t = 0;
      }
    }
    return;
  }
  if (v.phase === 'tea'){
    /* 主人举盏到胸前（TEA_ARM 的 lift 那一档，见 §3 第 7 条：这套骨架到不了嘴边），
       客人晚 0.6s 也举盏（2026-12-10 四改）。举 1.2s 到位、停 4.5s 再放下。 */
    v.t += dt;
    const w = v.t < 1.2 ? ease01(v.t / 1.2) : (v.t < 5.7 ? 1 : Math.max(0, 1 - (v.t - 5.7) / 1.0));
    host.offerW = 0.88 * w;
    /* 客人晚主人 0.6s 举盏（主人先请、客人随之），同一时刻放下 */
    const tg = v.t - 0.6;
    guest.offerW = tg <= 0 ? 0 : 0.88 * (tg < 1.2 ? ease01(tg / 1.2) : w);
    if (v.t > 6.7){ host.offerW = 0; guest.offerW = 0; v.phase = 'sit'; v.t = 0; }
    return;
  }
  /* ── 叙话 → 起身 → 出堂 → 游园（2026-10-23 改成"先喝茶谈事、再游园、再送客"）── */
  if (v.phase === 'sit'){
    v.t += dt;
    if (v.t > 10){
      v.phase = 'rise'; v.t = 0;
      host.sitTarget = guest.sitTarget = 0;
      /* 起身时把"脚底钉在地坪"交还给踏面采样：先写 floorY=地坪，
         否则 seatY 一清空、floorY 还停在椅面 1.755 ⇒ 人会被抬起来约 45cm。 */
      for (const a of [host, guest]){
        a.floorY = SEAT.floor; a.floorDone = true; a.seatY = undefined;
      }
      /* 出堂一路向下（唯一的上坎是门槛 +0.24，默认窗口 0.42 够），
         把 S4 进门临时放宽的 stepUp 收回。 */
      /* 2026-12-10：太师椅座面降到地坪 +0.415（见 04-buildings CHAIR_DROP），已落进默认 0.42 的
         "一步"窗口 ⇒ 起身滑出椅前这段若用 0.42，踏面采样会把座面当台阶、人被抬上椅面。
         起身段收到 0.30（堂内只有门槛 +0.24 要跨），出堂开走时再放回 0.42（见 'rise' 末尾）。 */
      host.def.stepUp = guest.def.stepUp = 0.30;
    }
    return;
  }
  if (v.phase === 'rise'){
    /* 边起边移（2026-11-03 老黄"站起来的时候从椅子面板中穿过"）：旧逻辑只降 sitW，
       人钉在椅心站直 —— 座面 1.75、地面 1.24，站姿髋高 ≈2.06 ⇒ 双腿正好横插在座面
       里，然后从椅子正上方直线走出去（第二段穿扶手/前缘）。起身的同一时间把人往
       椅前站定位（SEAT.frontZ）平移，臀部离座那一刻人已站到座面前缘之外；moved=0
       不播步态（与 seatOne 退半步同一套"滑移"做法）。**2.4 → 1.2 m/s（2026-11-07）**：
       2.4 是按"≈0.43s 内走完 1.05m"扣的，但 actor-replay-unit 的"出堂不跳位"红线是
       每 0.4s 采样帧位移 ≤0.5m ⇒ 2.4×0.4 = 0.96m，**这条滑移天然踩线**，以前只是
       采样点没恰好落在滑移帧上。本次改 child1 站位让整场时序漂了 0.4s，就正好踩上。
       降到 1.0m/s（0.4s = 0.40m，离 0.5 红线留 20% 余量）——
       仍然是一次利落的起身，不再赌采样相位。 */
    const pushFront = (a) => {
      const d = SEAT.frontZ - a.pos.z;
      if (d > 0.005){
        const k = Math.min(1, (1.0 * dt) / d);
        a.pos.z += d * k;
        a.moved = 0;
        a.moveW = approach(a.moveW, 0, dt / 0.3);
      }
    };
    pushFront(host); pushFront(guest);
    if (host.sitW <= 0.06 && guest.sitW <= 0.06){
      v.phase = 'exit'; v.t = 0;
      host.def.stepUp = guest.def.stepUp = 0.42;   // 已站到椅前 1m 外（SEAT.frontZ），座面不在采样范围内
      giveRoute(host, EXIT_PTS.host, 0.52 * WALK_K, 0.25, 2.0);
      giveRoute(guest, EXIT_PTS.guest, 0.52 * WALK_K, 0.45, 2.0);
    }
    return;
  }
  if (v.phase === 'exit'){
    /* 2026-11-07 老黄："离开主堂的时候要先弯腰鞠躬" —— 同 enter 那段，一趟一次。
       主客从堂里倒走出来、经过候场的奉茶童子面前，童子躬身恭送。 */
    if (v.rite.tea && !v.riteGreetOut){
      const b = actorRef('child2');
      /* 同 enter：只认 arrived，不查 riteBusy（理由见 enter 那段） */
      if (b && b.arrived){
        v.riteGreetOut = true; v.greetOutT = 0; v.greetOutWho = b;
      }
    }
    if (v.riteGreetOut && v.greetOutT !== undefined){
      const b = v.greetOutWho;
      v.greetOutT += dt;
      if (b){
        turnToward(b, yawToOther(b, host), dt);
        b.tieTarget = true;
        b.riteBowW = 0.72 * riteBowCurve(v.greetOutT);
        if (v.greetOutT > RITE_BOW_T){
          b.riteBowW = 0; b.tieTarget = false;
          turnToward(b, Math.PI / 2, dt);       // 回正朝东（站岗姿态）
          v.greetOutT = undefined; v.greetOutWho = null;
        }
      }
    }
    if (host.arrived && guest.arrived){
      if (v.mode === 'walk'){
        /* 旧版直接并排回门内再送客（保留给 ?visit=walk 的回归用） */
        v.phase = 'eline'; v.t = 0;
        v.eptsH = offsetPath(ESCORT.pts, ESCORT.hostLat);
        v.eptsG = offsetPath(ESCORT.pts, ESCORT.guestLat);
        v.epath = pathTable(ESCORT.pts);
        host.def.stepUp = guest.def.stepUp = 1.35;
        giveRoute(host, [v.eptsH[0]], PAIR.speed, 0.25, 2.45);
        giveRoute(guest, [v.eptsG[0]], PAIR.speed, 0.55, 2.45);
      } else {
        v.phase = 'tourgo'; v.t = 0;
      }
    }
    return;
  }
  /* 步行版的并排回门（?visit=walk 专用；马车版走下面的 tourgo/tour 单列游园）。
     ⚠️ 这两段是 S3 的既有实现，**不能因为加了游园分支就删** —— 删了以后
     walk 版会在 exit 之后停在 eline 上没有分支接手（2026-10-24 实测：
     相位链断在 300.7@eline，整场戏不往下走）。 */
  if (v.phase === 'eline'){
    if (host.arrived && guest.arrived){
      v.phase = 'epair'; v.t = 0; v.s = 0;
      host.pairDrive = guest.pairDrive = true;
      host.waitT = guest.waitT = 0;
    }
    return;
  }
  if (v.phase === 'epair'){
    drivePair(v, host, guest, v.epath, ESCORT.hostLat, ESCORT.guestLat, dt,
      () => { v.phase = 'eface'; v.t = 0; });
    return;
  }
  if (v.phase === 'tourgo'){
    if (v.t === 0){
      v.t = 1;                                // 只在进入本相位时安排一次入线
      v.tourPath = buildTourPath();
      v.tourS = TOUR.gap;
      host.def.stepUp = guest.def.stepUp = 1.35;   // 桥北/桥南各有一级 0.69m
      host.def.floorMax = guest.def.floorMax = 2.45;
      const startHost = pathAt(v.tourPath, TOUR.gap), startGuest = pathAt(v.tourPath, 0);
      giveRoute(host, [[startHost.x, startHost.z]], TOUR.speed, 0, 2.45);
      giveRoute(guest, [[startGuest.x, startGuest.z]], TOUR.speed, 0, 2.45);
      return;
    }
    if (!host.arrived || !guest.arrived) return;  // 两人先走到各自起点，再交给弧长驱动
    /* ⚠️⚠️ 2026-10-27 修（老黄截图 2/3"游园与送客的路线全是穿模"）：
       这里必须把 pairDrive 置 **true** —— 位置由 driveTour 按弧长直接写，
       而 tickRoute 在"没有路线"时第一件事就是 `a.moved = 0`（它跑在 tickVisit 之后）。
       踏面采样（advance 里）的节流条件是 `a.moved > 1e-4`，被清零 ⇒ **采样式彻底停摆**，
       floorY 从开演那一刻起冻住：
         · 游园段实测 floorY 全程 = −0.18（开演时脚下的草地高度），
           人从堂前一路"平移"到拱桥肚子里（桥面 2.10，人在 −0.18，差 2.3m），
           过桥面时整段从桥拱内部穿过去；
         · 走到桥南石台（1.302）时人还沉在 −0.18，就是截图 3 那种"半截身子埋进石台"。
       pairDrive = true 让 tickRoute 在函数**第一行**就 return（不碰 moved / moveW），
       于是 driveTour 写的位移与 moveW 都能活到采样块 —— 与并排段（S3）同一条口径。
       ⚠️ 游园结束时必须在 driveTour 里把它放回 false，否则后面的 hostback 给路线也走不动
          （tickRoute 永远早退）。 */
    host.pairDrive = guest.pairDrive = true;
    host.arrived = guest.arrived = false;
    host.walkOff = guest.walkOff = true;
    host.moveW = guest.moveW = 0;
    v.phase = 'tour'; v.t = 0;
    return;
  }
  if (v.phase === 'tour'){ driveTour(dt); return; }
  if (v.phase === 'eface'){
    host.def.stepUp = guest.def.stepUp = 0.42;       // 游园结束，收回上桥的宽窗口
    v.t += dt;
    const dh = turnToward(host, yawToOther(host, guest), dt);
    const dg = turnToward(guest, yawToOther(guest, host), dt);
    /* 至少站 1.2s 再行礼（同 S2 face：走到就拜读起来像"撞上去"） */
    if (v.t > 1.2 && dh < 0.10 && dg < 0.10){ v.phase = 'ebow'; v.t = 0; }
    return;
  }
  if (v.phase === 'ebow'){
    v.t += dt;
    const t1 = BOW.in, t2 = BOW.in + BOW.hold, t3 = t2 + BOW.out;
    if (v.t < t1) v.bowW = ease01(v.t / BOW.in);
    else if (v.t < t2) v.bowW = 1;
    else if (v.t < t3) v.bowW = 1 - ease01((v.t - t2) / BOW.out);
    else {
      v.bowW = 0; v.phase = 'wave'; v.t = 0; v.waveW = 0;
      /* 作完揖就开始挥手送别：主人在门外举右手，客人同帧沿石板路回马车。 */
      v.guestSent = true;
      guest.def.stepUp = 0.70;
      giveRoute(guest, GUEST_BACK_PTS, 0.58 * WALK_K, 0.45, 1.20);
    }
    turnToward(host, yawToOther(host, guest), dt);     // 转身没转完也继续对上
    turnToward(guest, yawToOther(guest, host), dt);
    return;
  }
  if (v.phase === 'wave'){
    /* 挥手送别（2026-10-29 老黄："作揖并挥手（右手举过头顶做再见的动作）送别客人"）：
       0.45s 举起来 → 摆 4 秒（WAVE.freq 5.2rad/s ≈ 0.83Hz，4 秒约 3.3 个来回）
       → 0.55s 放下。客人这时已经在往马车走，主人原地小幅转身目送。 */
    v.t += dt;
    v.waveW = v.t < 0.45 ? ease01(v.t / 0.45)
             : (v.t > 4.60 ? Math.max(0, 1 - (v.t - 4.60) / 0.55) : 1);
    if (guest.holder.visible && guest.pos) turnToward(host, yawToOther(host, guest), dt * 0.6);
    if (v.t > 5.15){
      v.waveW = 0;
      v.phase = 'topav'; v.t = 0;
      /* 回水榭：门外 → 月洞门 → 池南/假山东侧 → 廊道南端 → 水榭南门台阶（1.35 宽窗口） */
      host.def.stepUp = 1.35;
      host.def.floorMax = 2.45;
      giveRoute(host, HOST_PAVILION_PTS, 0.86 * WALK_K, 0.15, 2.45);
    }
    return;
  }
  if (v.phase === 'topav'){
    if (host.arrived){
      /* 已经站在抚琴人旁边：转身面向他，然后一直听（不再动） */
      v.phase = 'listen'; v.t = 0;
      v.hostAtQin = true;
      host.def.stepUp = 0.55;
      host.def.floorMax = 2.0;
    }
    return;
  }
  if (v.phase === 'listen'){
    v.t += dt;
    const q = actorRef('qin');
    if (q) turnToward(host, yawToOther(host, q), dt);
    /* 站在那儿听到马车离场；车走了就收尾（'done' 里他继续站着听，不再移动） */
    if (v.mode === 'walk' || VISCAR.state === 'gone'){
      v.phase = 'wrap'; v.t = 0; v.wrapWarned = 0;
    }
    return;
  }
  /* wrap：主人站到抚琴人旁边、马车已离开（或 walk 版无马车）才收尾 */
  if (v.phase === 'wrap'){
    if (v.hostAtQin && (v.mode === 'walk' || VISCAR.state === 'gone')){
      v.phase = 'done'; v.t = 0;
      return;
    }
    /* 超时兜底（2026-10-24）：这一相位只等 VISCAR.state === 'gone'，而那条链
       （客人走到车边 → 马夫走到车夫位 → 跨上车 → 倒车 → 调头 → 离场）任何一环卡住，
       整场戏就**永久停在 wrap**、再也不重播，而且画面上什么都不报。
       至少让它可诊断：每 30s 打一条 warn（带卡在哪一步）；超过 180s 且主人已坐好就强制收尾
       （resetVisit 会把车/人全部复位 ⇒ 下一场从干净状态重演，比永久卡死好）。 */
    v.t += dt;
    if (!v.wrapWarned || v.t - v.wrapWarned > 30){
      v.wrapWarned = v.t;
      console.warn('[visit] wrap 等待超时 ' + v.t.toFixed(0) + 's：hostAtQin=' + !!v.hostAtQin +
                   ' car=' + VISCAR.state + '/leg=' + (VISCAR.leg || '-') +
                   ' guestOn=' + !!VISCAR.guestOn + ' coachOn=' + !!VISCAR.coachOn +
                   ' guestArrived=' + !!guest.arrived);
    }
    if (v.t > 180 && (v.hostAtQin || v.t > 240)){
      /* 2026-10-30：240s 后不再要求 hostAtQin —— 主人自己卡死的场合也要能收尾
         （见 tickVisit 顶部的全场看门狗注释；这里把 wrap 自己的兜底补全）。 */
      console.warn('[visit] wrap 超 180s 仍未见到车离场 ⇒ 强制进入 done（复位后重演）');
      v.phase = 'done'; v.t = 0;
    }
    return;
  }
  /* done：这一场结束。冷却 45s 后复位重播（老黄："可重播"）。
     ⚠️ 刻意的"终态停留"没有了：复位由 resetVisit 做，条件不满足时下一场会停在 idle
        （客人不出现），满足时自动再演一遍。
     ⚠️ 冷却 8s 太短：整场戏约 9 分半，客人刚送走 8 秒又拉来一位，读起来像"卡带循环"，
        而且整场的收尾画面（主人坐回椅子、客人上车走远）只留 8 秒就复位。45s 是"一场结束
        歇一会儿"的量级，也给验收探针留出取终态的时间。 */
  if (v.phase === 'done'){
    v.t += dt;
    if (v.t > 45){
      if (VISIT_POLICY.walkback && homingStart()){ v.phase = 'homing'; v.t = 0; }
      else resetVisit();
    }
    return;
  }
  /* homing：走回原位（见 homingStart）。全员到位或超时 ⇒ homingFinish → resetVisit → idle */
  if (v.phase === 'homing'){
    v.t += dt;
    if (homingTick(dt)) homingFinish();
  }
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
