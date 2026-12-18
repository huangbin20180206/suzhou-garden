// 16r-actor-rite.js — 2026-12-18 硬化批三十九：自 16-actors.js 原样搬出（逐行原文，函数体与注释逐字节未改；只在 8 个顶层声明行前加 export）。
// 内容：礼仪簇 + 作揖参数表 BOW——
//   · BOW：作揖的躯干前俯/抬头/三段时长（in 0.70 / hold 1.00 / out 0.70）、两臂五参数与手位（L/R/ex/hand/curl/mid/thumb）；tickVisit 的躬身与 advance 的作揖手位仍读它。
//   · RITE_BOW_T / riteBowCurve(t)：作揖曲线（ease01 进入 → 保持 → ease01 退出）。
//   · riteGroomStart(P)：车进最后 15m 时叫起常驻马夫接马（拎桶、走位、进 RITE.g = take）。
//   · tickRiteBoy(dt)：门房迎客并行状态机（RITE.b：go → bow → back → done）。
//   · tickRiteGroom(dt)：马夫接马并行状态机（RITE.g：take → rein → tie → bucket → back → done，驱动 riteBusy/riteStoopW/水桶显隐）。
//   · riteReset()：礼仪三段的复位（两书童道具/权重、马夫接马子状态与水桶）；全关场次整段跳过。
//   · riteSendBoys(v)：客人下车那一刻派两书童（门房小跑去门口迎客、奉茶的去月台西侧候场）。
// 为什么切出去：这一簇只读写共享对象 RITE/VISCAR/VISIT 的字段与人物实例上的权重字段，不碰 16-actors 的模块私有变量；
//   依赖只读：vendor 无、02-scene scene（造水桶）、05-water groundHeight、15-stable holdHorse/travelCarriageTied、16a BRUSH/ease01/makeWaterBucket、16e WALK_K、16f GROOM_H、
//   16g actorRef/turnToward、16k giveRoute/offsetPath/yawToOther、16l carPoint/groomGoals/routeToHorse、16n RITE/RITE_PTS/VISCAR/VISIT。
//   依赖单向：本模块不 import 16-actors。tickVisit/tickCarriage/resetVisit/advance 留 16-actors，按需 import 本模块的 8 个名字。
import { scene } from './02-scene.js';
import { groundHeight } from './05-water.js';
import { holdHorse, travelCarriageTied } from './15-stable.js';
import { BRUSH, ease01, makeWaterBucket } from './16a-actor-props.js';
import { WALK_K } from './16e-actor-defs.js';
import { GROOM_H } from './16f-actor-groom.js';
import { actorRef, turnToward } from './16g-actor-swing.js';
import { giveRoute, offsetPath, yawToOther } from './16k-actor-pair.js';
import { carPoint, groomGoals, routeToHorse } from './16l-actor-car.js';
import { RITE, RITE_PTS, VISCAR, VISIT } from './16n-actor-visit.js';

export const BOW = {
  lean: 0.62, head: 0.12,
  in: 0.70, hold: 1.00, out: 0.70,
  /* 手位（2026-10-23 二次反解：outputs/_diag/actor-bow-solve2..6.mjs）。
     ⚠️ 第一版是**站着**解的（手在胸前没错），但作揖时躯干还要前俯 0.62rad，
        整个上半身往前压 ⇒ 手跟着掉到胯部（实测只到脚上 0.94m，像"弯腰找东西"）。
     这次把前俯一起摆上，并把**两腕间距**也写进目标（第一版只约束"手在胸前"，
        解出的是"两手分开 37cm 举在脸旁"，读起来像举手）：五参数（左右肩 sx/sy + 肘）
        一起搜（outputs/_diag/actor-bow-solve7.mjs），结果是
       · 腕高 1.221m（相对脚底）、两腕间距 0.138m、身前 0.46m、高差 7mm；
       · 身前 0.46m 听着远，是因为躯干已经前俯 36°、胸口本身前移了 ~0.25m，
         实际是"手在胸前一个手掌之外"，宽袖刚好并在一起。 */
  L: { sx: -1.85, sy: -3.75, sz: -0.17 },
  R: { sx: -1.95, sy: 2.90, sz: -0.43 },
  ex: 1.30, hand: 0.30,
  curl: 0.75, mid: 0.55, thumb: -0.55,
};
/* ── 礼仪·马夫接马（2026-10-31）──────────────────────────────────────────────
   车进最后 15m 时由 'drivein' 叫起（'stop' 兜底）：常驻马夫放下手里的活（刷子按收工那 10% 收掉、草把放下），
   左手拎一只水桶，绕开院里的马（routeToHorse，同杂役的走线）走到右辕马肩外侧
   （车局部 0.95,1.95 —— 原来车夫系马站的那个已验过的位子）→
     rein 面向马头、右手抬起牵缰（复用握缰手位 tieW，左手仍拎桶）1.4s →
     tie  拴马 2.4s（与车夫系马同时长），到点引绳出现、VISCAR.tieOn ⇒ 客人可以下车 →
     bucket 转向放桶点、俯身（riteStoopW，同抓草的前俯 0.42）把桶放到右辕马口鼻外侧 2.2s →
     back 走回接马前的站位（白马旁的 idle 位；无马时回 def.spot）→ done，杂役接着跑。
   场上"只留一个马夫"的约定在这一段**有意放宽**：车夫坐在车上、常驻马夫在马头，
   两人同框只有约 10s（见 docs「礼仪三段」）。水桶留在原地，复位时收起。 */
export const RITE_BOW_T = BOW.in + BOW.hold + BOW.out;
export function riteBowCurve(t){
  const t1 = BOW.in, t2 = BOW.in + BOW.hold;
  if (t < t1) return ease01(t / BOW.in);
  if (t < t2) return 1;
  if (t < RITE_BOW_T) return 1 - ease01((t - t2) / BOW.out);
  return 0;
}
export function riteGroomStart(P){
  const gm = actorRef('groom');
  if (!gm || !P){ RITE.g = 'done'; return; }
  RITE.g = 'go'; RITE.gt = 0; RITE.replanAt = 0;
  gm.riteBusy = true;
  if (GROOM_H.held && GROOM_H.horse){ holdHorse(GROOM_H.horse, false); GROOM_H.held = false; }
  if (gm.brushT > 0) gm.brushT = Math.max(gm.brushT, BRUSH.dur * 0.9);   // 刷子按收工那一段收掉
  gm.hayHeld = false; gm.chore = 'idle'; gm._goalKey = null;
  const G = gm.def.chores ? groomGoals(gm.def.chores) : null;
  RITE.home = G ? [G.idle[0], G.idle[1]] : [gm.def.spot.x, gm.def.spot.z];
  if (!RITE.bucket) RITE.bucket = makeWaterBucket(scene);
  RITE.bucket.visible = true;
  RITE.bucketPt = null;
  gm.riteBucket = RITE.bucket; gm.riteBucketU = 0; gm.riteStoopW = 0;
  const t = carPoint(P, RITE_PTS.groomTie.x, RITE_PTS.groomTie.z);
  RITE.tiePt = [t.x, t.z];
  routeToHorse(gm, RITE.tiePt, null, 0.62);
}
/* 礼仪·门房迎客（2026-11-04）：与主相位并行的状态机（RITE.b，见 riteSendBoys）。
   go   门房小跑在路上（riteSendBoys 已 giveRoute）；到岗后等客人站定（guest.arrived）
   bow  客人站定 ⇒ 趋前到客人面前 1.1m，转正作揖（tieTarget 并手 + riteBowW 前俯，
        与 announce 同一套时序）——礼毕退回迎客位侧，面朝客人（恭送姿态）
   back 走回 greetBoy ⇒ done（守在门口侧位；riteBusy 解除）
   ⚠️ 迎客位在客人右前方（东侧），主人的出迎位在门内西侧（MEET_HOST）——门房不占
      主客相见的视线；趋前 1.1m 在 bowDist（1.2–1.5）下限之下，孩童揖短一点合礼。 */
export function tickRiteBoy(dt){
  const p = actorRef('child1'), guest = actorRef(VISIT.guestId);
  if (!p || !guest){ RITE.b = 'done'; return; }
  if (RITE.b === 'go'){
    if (p.arrived && guest.arrived){
      const dx = RITE_PTS.greetBoy[0] - guest.pos.x, dz = RITE_PTS.greetBoy[1] - guest.pos.z;
      const L = Math.hypot(dx, dz) || 1;
      giveRoute(p, [[guest.pos.x + dx / L * 1.1, guest.pos.z + dz / L * 1.1]], 0.9, 0, 1.2);
      RITE.b = 'bow'; RITE.bt = -1;          // −1 = 转正等待段（同 announce 的 v.rt 口径）
    }
    return;
  }
  if (RITE.b === 'bow'){
    const dp = turnToward(p, yawToOther(p, guest), dt);
    if (RITE.bt < 0){
      if (p.arrived && dp < 0.10) RITE.bt = 0;   // 转正后才开始拜
    } else {
      RITE.bt += dt;
      p.tieTarget = true;
      p.riteBowW = riteBowCurve(RITE.bt);
      if (RITE.bt > RITE_BOW_T){
        p.riteBowW = 0; p.tieTarget = false;
        /* 礼毕沿来路小跑回家（差事办完回主子身边侍立）。⚠️ 必须是**多点**路线：
           单点退场会把 def.route 覆盖成 [gb]，walkback 的"原路倒走"候选要求
           pts.length > 1 ⇒ 无路可倒 ⇒ 每场结束兜底瞬移 29m（2026-11-04 首跑实测）。
           沿 porterGreet 倒序走回 = 家正好是路线末点，到家后 walkback 自动跳过他。 */
        giveRoute(p, [[p.pos.x, p.pos.z], ...[...RITE_PTS.porterGreet].reverse()],
                  1.1 * WALK_K, 0, 2.45, p.def.spot.yaw);
        RITE.b = 'back';
      }
    }
    return;
  }
  if (RITE.b === 'back'){
    if (p.arrived){ RITE.b = 'done'; p.riteBusy = false; }
  }
}
export function tickRiteGroom(dt){
  const gm = actorRef('groom'), P = VISCAR.last;
  if (!gm || !P){ RITE.g = 'done'; return; }
  RITE.gt += dt;
  const faceTo = (x, z) => turnToward(gm, Math.atan2(x - gm.pos.x, z - gm.pos.z), dt);
  if (RITE.g === 'go'){
    /* 辕马还在往里开 ⇒ 每 1.5s 按马的当前位置重算一次绕行（同杂役 goTo 的道理） */
    if (!gm.arrived && RITE.gt - (RITE.replanAt || 0) > 1.5 &&
        Math.hypot(RITE.tiePt[0] - gm.pos.x, RITE.tiePt[1] - gm.pos.z) > 0.6){
      RITE.replanAt = RITE.gt;
      routeToHorse(gm, RITE.tiePt, null, 0.62);
    }
    /* 兜底 40s：路线被挡也不能让接马卡住整场（客人下车要等 tieOn） */
    if (gm.arrived && VISCAR.state !== 'take' && VISCAR.state !== 'stop'){
      /* 先到了：站在辕马头侧等车停稳（面朝车来的方向），停稳前不伸手 */
      faceTo(P.x, P.z);
      return;
    }
    if (gm.arrived || RITE.gt > 40){ RITE.g = 'rein'; RITE.gt = 0; gm.walkOff = true; gm.tieTarget = true; }
    return;
  }
  if (RITE.g === 'rein' || RITE.g === 'tie'){
    const hd = carPoint(P, -0.40, 2.10);
    faceTo(hd.x, hd.z);
    gm.tieTarget = true;
    if (RITE.g === 'rein' && RITE.gt > 1.4){ RITE.g = 'tie'; RITE.gt = 0; }
    else if (RITE.g === 'tie' && RITE.gt > 2.4){
      travelCarriageTied(true);                 // 引绳出现（"拴好了"的可读证据，同车夫系马）
      VISCAR.tieOn = true;
      gm.tieTarget = false;
      const b = carPoint(P, RITE_PTS.bucket.x, RITE_PTS.bucket.z);
      RITE.bucketPt = [b.x, b.z];
      RITE.bucketY = groundHeight(b.x, b.z);
      RITE.g = 'bucket'; RITE.gt = 0;
    }
    return;
  }
  if (RITE.g === 'bucket'){
    faceTo(RITE.bucketPt[0], RITE.bucketPt[1]);
    const t = RITE.gt;
    gm.riteStoopW = t < 0.6 ? ease01(t / 0.6) : (t < 1.6 ? 1 : Math.max(0, 1 - ease01((t - 1.6) / 0.6)));
    gm.riteBucketU = Math.max(0, Math.min(1, (t - 0.3) / 0.9));
    if (t > 2.2){
      gm.riteStoopW = 0;
      gm.riteBucket = null;                     // 桶留在地上（位置停在上一帧的落点）
      routeToHorse(gm, RITE.home, null, 0.55);
      RITE.g = 'back'; RITE.gt = 0;
    }
    return;
  }
  if (RITE.g === 'back'){
    if (gm.arrived || RITE.gt > 40){
      RITE.g = 'done';
      gm.riteBusy = false;
      gm.walkOff = true;
      gm.chore = 'idle'; gm.choreT = 2; gm._goalKey = null;
    }
  }
}
/* 礼仪三段的复位：两书童的身份/道具/权重、马夫接马的子状态与水桶。
   ⚠️ 全关的场次里这些字段从来没被写过 ⇒ 这里整段跳过（不碰任何进快照的字段）。 */
export function riteReset(){
  const r = VISIT.rite;
  if (!r.porter && !r.tea && !r.groomTake && RITE.g === 'off') return;
  for (const id of ['child1', 'child2']){
    const c = actorRef(id);
    if (!c) continue;
    c.riteBusy = false; c.riteBowW = 0; c.tieTarget = false; c.tieW = 0;
    c.riteCupOn = false;
    if (c.riteCup) c.riteCup.visible = false;
  }
  const gm = actorRef('groom');
  if (gm && RITE.g !== 'off'){
    if (RITE.g !== 'done'){ gm.walkOff = true; gm.def.route = null; gm.arrived = false; }
    gm.riteBusy = false; gm.riteBucket = null; gm.riteBucketU = 0; gm.riteStoopW = 0;
    gm.tieTarget = false; gm.chore = 'idle'; gm._goalKey = null;
  }
  if (RITE.bucket) RITE.bucket.visible = false;
  RITE.g = 'off'; RITE.gt = 0; RITE.bucketPt = null;
  RITE.b = 'off'; RITE.bt = 0;
  /* 2026-11-07 主客进出堂鞠躬的两个"本趟已行过礼"标记，散场必须清，
     否则下一场戏里童子一次都不拜（标记还是 true）。 */
  VISIT.riteGreetIn = VISIT.riteGreetOut = false;
  VISIT.greetT = VISIT.greetOutT = undefined;
  VISIT.greetWho = VISIT.greetOutWho = null;
}
/* 礼仪：客人下车那一刻把两位书童派出去（门房小跑去门口迎客、奉茶的去月台西侧候场） */
export function riteSendBoys(v){
  const p = v.rite.porter ? actorRef('child1') : null;
  if (p){
    p.riteBusy = true; p.def.stepUp = 1.35;
    /* 迎客版（2026-11-04）：1.1×WALK_K 小跑 ≈2.2m/s，快过新提速后的主人（1.68m/s）——
       两人同走出迎线，门房恒在前且间距越拉越大，不会追尾穿人。到岗后 faceAfter
       面朝客人来向（东南石板路）。RITE.b='go'：等客人站定再趋前作揖（见 tickRiteBoy）。 */
    const side = RITE_PTS.greetBoy;
    /* ⚠️⚠️ 2026-11-07 实测（outputs/_diag/gwalk-clash-20261107）：门房的 porterGreet 首段
       就是 HOST_GREET_PTS[1..]，**和主人走的是同一条线**；孩子只快 28% ⇒ 起步后
       两人最近距 **0.01m**（child1 在前、主人在后叠着走）。单纯提速/延迟出发都不解决
       —— 因为两个人共享同一条几何线，只要速度差不够大就会在某一点重合。
       修法：**给孩子一条横向偏移 0.9m 的平行线**（与 S3/S5 并排段用 offsetPath 的同一个做法，
       偏移量 0.9 = 两人身体半径和 0.46 的两倍，留足余量）。offsetPath 的 lat>0 = 行进方向
       右手侧；孩子往**右**偏（东侧靠墙那边是院门内空地，够走）。
       ⚠️ 偏移后终点也要跟着偏 —— 迎客位 greetBoy 是验过的点，最后一段单独接回去。 */
    const grPts = offsetPath(RITE_PTS.porterGreet, -0.9);
    /* ⚠️ offsetPath 会把首点也一起偏 0.9m（首点原本是 def.spot）。walkback 的"原路倒走"
       校验（homePath）要求 `路线倒序的尾点 === homeOf(def).pt`（误差 endTol 内），
       首点偏了 ⇒ 校验挂 ⇒ 孩子每场结束被兜底瞬移 29m（2026-11-07 实测：
       actor-replay-unit 报"单帧可见位移 66m"）。
       ⇒ 首点强制拉回 spot，让倒序尾点精确命中"家"。 */
    grPts[0] = [p.def.spot.x, p.def.spot.z];
    grPts[grPts.length - 1] = RITE_PTS.greetBoy;       // 末点回到验过的迎客位
    giveRoute(p, grPts, 1.25 * WALK_K, 0.2, 2.45,
              Math.atan2(1.30 - side[0], 24.40 - side[1]));
    RITE.b = 'go'; RITE.bt = 0;
  }
  const b = v.rite.tea ? actorRef('child2') : null;
  if (b){
    b.riteBusy = true; b.def.stepUp = 1.35;
    /* 候场位面朝**东**（2026-11-07 老黄第三次提："奉茶童子在门口的站立朝向还是不对，
       应该是面朝东面"）。旧注释写"面朝堂门"，但那条 atan2(0−side.x, −8.8−side.z) 算出来的
       是朝**西北**（实测 yaw ≈ −170.5°，几乎正对着墙），既不是堂门也不朝东。
       方位约定：+x = 东 ⇒ 面朝东 = yaw +π/2。与 DEFS 里 child2 的 spot.yaw 用同一个值。 */
    giveRoute(b, RITE_PTS.teaSide, 1.05, 0.6, 1.70, Math.PI / 2);
  }
}
