// 16u-actor-visit-phases.js — 到访相位导演的多阶段 helper；顺序与命中即停语义在 16s 主调度。
import { STABLE_ROAD_PTS, stableTravel } from './15-stable.js';
import { ease01, makeTeaCup } from './16a-actor-props.js';
import { WALK_K } from './16e-actor-defs.js';
import { approach, actorRef, turnToward } from './16g-actor-swing.js';
import { PAIR, SEAT, yawToOther, offsetPath, pathTable, pathAt, giveRoute, seatOne, drivePair } from './16k-actor-pair.js';
import { CHILD_WELL } from './16m-actor-pose.js';
import { MEET_GUEST, GUEST_ALIGHT } from './16l-actor-car.js';
import { VISIT_POLICY, buildTourPath, TOUR, VISCAR, HOST_GREET_OUT_PTS, MEET_PAIR_PTS, GUEST_BACK_PTS, HOST_PAVILION_PTS, ENTER_PTS, EXIT_PTS, ESCORT, RITE_PTS } from './16n-actor-visit.js';
import { homingStart, homingTick } from './16p-actor-homing.js';
import { BOW, RITE_BOW_T, riteBowCurve, riteSendBoys } from './16r-actor-rite.js';
import { visitWeatherOK, driveTour } from './16t-actor-carriage.js';

let _visitHooks = null;
export function bindVisitPhaseHooks(hooks){ _visitHooks = hooks; }
function tickVisitOpening(dt, v, host, guest){
  if (v.phase === 'idle'){
    /* 等条件：白昼 + 无雨雪 + 车/人都就位。不满足时客人不出现（老黄："下雨下雪不出现"）。 */
    v.t += dt;
    if (v.t < 1.2) return true;
    if (!visitWeatherOK()) return true;
    if (!stableTravel()) return true;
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
      return true;
    }
    if (!_visitHooks.startVisit()) return true;
    v.phase = 'carIn'; v.t = 0;
    return true; }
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
    return true; }
  /* ── 迎客段（2026-11-04 重排）──────────────────────────────────────────────
     旧 await/usher/announce（客人到门外 → 门房入内通报主人 → 回岗 → 主人才出迎）
     整段停用：主人与门房**同帧出发**（carIn→stow），门房的迎客揖走并行状态机
     tickRiteBoy（RITE.b）。省一趟"入内通报+回岗"约 30s，且门房终于见得到客人。 */
}
function tickVisitGreeting(dt, v, host, guest){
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
    return true; }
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
    return true; }
  if (v.phase === 'face'){
    v.t += dt;
    const dh = turnToward(host, yawToOther(host, guest), dt);
    const dg = turnToward(guest, yawToOther(guest, host), dt);
    /* 至少站 1.2s 再行礼：走到就拜读起来像"撞上去" */
    if (v.t > 1.2 && dh < 0.10 && dg < 0.10){ v.phase = 'bow'; v.t = 0; }
    return true; }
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
    return true; }
}
function tickVisitHallArrival(dt, v, host, guest){
  if (v.phase === 'line'){
    /* 两人都站到各自那条线上才一起起步（谁先到谁站着等）—— 否则会出现
       "客人已经走出去 2m、主人才刚迈第一步"这种不合礼数的画面。 */
    if (host.arrived && guest.arrived){
      v.phase = 'pair'; v.t = 0; v.s = 0;
      host.pairDrive = guest.pairDrive = true;
      /* 已经在各自线的起点（s=0）上稳住，起步不用再等 */
      host.waitT = guest.waitT = 0;
    }
    return true; }
  if (v.phase === 'pair'){
    drivePair(v, host, guest, v.path, -PAIR.gap, PAIR.gap, dt,
      () => { v.phase = 'hall'; v.t = 0; });
    return true; }
  /* hall：到堂前站定，站一口气再进门（S4）。保持末段朝向（都朝着堂），不再互指。 */
  if (v.phase === 'hall'){
    v.t += dt;
    if (v.t < 2.0) return true;
    v.phase = 'enter'; v.t = 0;
    /* 上台阶：把"一步"的窗口临时放到 0.70（最后一级 0.62）；floorMax 抬到 2.0
       （堂内地坪/铺地 1.24~1.30，1.20 的旧上限会把月台当屋顶拒掉）。 */
    host.def.stepUp = guest.def.stepUp = 0.70;
    giveRoute(host, ENTER_PTS.host, 0.52 * WALK_K, 0.3, 2.0);
    giveRoute(guest, ENTER_PTS.guest, 0.52 * WALK_K, 0.45, 2.0);
    return true; }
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
    return true; }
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
    return true; }
  /* ── 礼仪·奉茶（2026-10-31）────────────────────────────────────────────────
     serve  书童从月台西侧端盏入中开间，走到两把太师椅之间、椅前 0.60m（主左客右，到两人各 1.48m）
     offer  转身面向两人 → 俯身（BOW 时序、前俯 ×0.7）→ 礼到一半盏递出（书童手里的盏收起，
            主人那只盏在 'tea' 里举起来）→ 起身、退回候场位（与主人举盏并行）
     之后接原来的 'tea'（主人举盏）→ 'sit'。 */
  if (v.phase === 'serve'){
    const b = actorRef('child2');
    if (b.arrived){ v.phase = 'offer'; v.t = 0; v.rt = -1; }
    return true; }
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
    return true; }
}
function tickVisitTeaDeparture(dt, v, host, guest){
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
    return true; }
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
    return true; }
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
    return true; }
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
    return true; }
  /* 步行版的并排回门（?visit=walk 专用；马车版走下面的 tourgo/tour 单列游园）。
     ⚠️ 这两段是 S3 的既有实现，**不能因为加了游园分支就删** —— 删了以后
     walk 版会在 exit 之后停在 eline 上没有分支接手（2026-10-24 实测：
     相位链断在 300.7@eline，整场戏不往下走）。 */
}
function tickVisitWalkReturn(dt, v, host, guest){
  if (v.phase === 'eline'){
    if (host.arrived && guest.arrived){
      v.phase = 'epair'; v.t = 0; v.s = 0;
      host.pairDrive = guest.pairDrive = true;
      host.waitT = guest.waitT = 0;
    }
    return true; }
  if (v.phase === 'epair'){
    drivePair(v, host, guest, v.epath, ESCORT.hostLat, ESCORT.guestLat, dt,
      () => { v.phase = 'eface'; v.t = 0; });
    return true; }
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
      return true;
    }
    if (!host.arrived || !guest.arrived) return true;  // 两人先走到各自起点，再交给弧长驱动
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
    return true; }
  if (v.phase === 'tour'){ driveTour(dt); return true; }
}
function tickVisitFarewell(dt, v, host, guest){
  if (v.phase === 'eface'){
    host.def.stepUp = guest.def.stepUp = 0.42;       // 游园结束，收回上桥的宽窗口
    v.t += dt;
    const dh = turnToward(host, yawToOther(host, guest), dt);
    const dg = turnToward(guest, yawToOther(guest, host), dt);
    /* 至少站 1.2s 再行礼（同 S2 face：走到就拜读起来像"撞上去"） */
    if (v.t > 1.2 && dh < 0.10 && dg < 0.10){ v.phase = 'ebow'; v.t = 0; }
    return true; }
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
    return true; }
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
    return true; }
  if (v.phase === 'topav'){
    if (host.arrived){
      /* 已经站在抚琴人旁边：转身面向他，然后一直听（不再动） */
      v.phase = 'listen'; v.t = 0;
      v.hostAtQin = true;
      host.def.stepUp = 0.55;
      host.def.floorMax = 2.0;
    }
    return true; }
  if (v.phase === 'listen'){
    v.t += dt;
    const q = actorRef('qin');
    if (q) turnToward(host, yawToOther(host, q), dt);
    /* 站在那儿听到马车离场；车走了就收尾（'done' 里他继续站着听，不再移动） */
    if (v.mode === 'walk' || VISCAR.state === 'gone'){
      v.phase = 'wrap'; v.t = 0; v.wrapWarned = 0;
    }
    return true; }
  /* wrap：主人站到抚琴人旁边、马车已离开（或 walk 版无马车）才收尾 */
  if (v.phase === 'wrap'){
    if (v.hostAtQin && (v.mode === 'walk' || VISCAR.state === 'gone')){
      v.phase = 'done'; v.t = 0;
      return true;
    }
    /* 超时兜底（2026-10-24）：这一相位只等 VISCAR.state === 'gone'，而那条链
       （客人走到车边 → 马夫走到车夫位 → 跨上车 → 倒车 → 调头 → 离场）任何一环卡住，
       整场戏就**永久停在 wrap**、再也不重播，而且画面上什么都不报。
       至少让它可诊断：每 30s 打一条 warn（带卡在哪一步）；超过 180s 且主人已坐好就强制收尾
       （_visitHooks.resetVisit 会把车/人全部复位 ⇒ 下一场从干净状态重演，比永久卡死好）。 */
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
    return true; }
  /* done：这一场结束。冷却 45s 后复位重播（老黄："可重播"）。
     ⚠️ 刻意的"终态停留"没有了：复位由 _visitHooks.resetVisit 做，条件不满足时下一场会停在 idle
        （客人不出现），满足时自动再演一遍。
     ⚠️ 冷却 8s 太短：整场戏约 9 分半，客人刚送走 8 秒又拉来一位，读起来像"卡带循环"，
        而且整场的收尾画面（主人坐回椅子、客人上车走远）只留 8 秒就复位。45s 是"一场结束
        歇一会儿"的量级，也给验收探针留出取终态的时间。 */
  if (v.phase === 'done'){
    v.t += dt;
    if (v.t > 45){
      if (VISIT_POLICY.walkback && homingStart()){ v.phase = 'homing'; v.t = 0; }
      else _visitHooks.resetVisit();
    }
    return true; }
  /* homing：走回原位（见 homingStart）。全员到位或超时 ⇒ _visitHooks.homingFinish → _visitHooks.resetVisit → idle */
  if (v.phase === 'homing'){
    v.t += dt;
    if (homingTick(dt)) _visitHooks.homingFinish();
  }
}
export function tickVisitPhase(dt, v, host, guest){
  if (tickVisitOpening(dt, v, host, guest)) return true;
  if (tickVisitGreeting(dt, v, host, guest)) return true;
  if (tickVisitHallArrival(dt, v, host, guest)) return true;
  if (tickVisitTeaDeparture(dt, v, host, guest)) return true;
  if (tickVisitWalkReturn(dt, v, host, guest)) return true;
  tickVisitFarewell(dt, v, host, guest);
  return true;
}
