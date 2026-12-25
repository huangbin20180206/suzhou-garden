// 16v-actor-pose-tick.js — advance() per-actor motion/pose/props phases (2026-12-25 batch 101).
import { THREE } from '../vendor.js';
import { renderer } from './02-scene.js';
import { markCasterBoxDirty } from './09-lights.js';
import { groundHeight } from './05-water.js';
import { holdHorse } from './15-stable.js';
import { HOOKS, ENV_REF, LADY_SCHEDULE } from './00-config.js';
import { ease01, TEA_ARM, _cupV, BRUSH, _brV, _brQ2, SCROLL, _scL, _scX, _scF, _scQ, HAY_ARM, _hyE, _hyQ2, _hyY, _brE, _brQ, _brZ, _scR, _scC, _scY, _scZ, _scM, _scQ2, _hyF, _hyQ } from './16a-actor-props.js';
import { _poseQ, _SB, setS, setSetA, setArmCtx, armBaseXOf, armBaseZOf, handBaseOf } from './16c-actor-ik.js';
import { sampleFloor, sampleFloorNear, ARM_DOWN, RELAXED_ARM, SIT_ARM, TEA_SIT_ARM } from './16d-actor-finish.js';
import { GROOM_H, horsePose } from './16f-actor-groom.js';
import { ACTORS, _t, STEP_LEN, GAIT, SIT, SWG, SWING_SIT, det, approach, turnToward, angDiff, tickSwingDirector } from './16g-actor-swing.js';
import { SIDES } from './16h-actor-load.js';
import { KNEEL, HALL_SIT_SCHOLAR, HALL_SIT_GUEST, COACH_SIT, CARRIAGE_SIT, GO_ARM, QIN_ARM, QIN_HAND } from './16m-actor-pose.js';
import { routeToHorse, groomGoals } from './16l-actor-car.js';
import { VISIT } from './16n-actor-visit.js';
import { BOW } from './16r-actor-rite.js';
import { tickVisit, _avoidReveal } from './16s-actor-stage.js';
import { tickRoute } from './16j-actor-route.js';
import { advanceSkirt, advanceProps, advanceWavePose, advanceBowPose, advanceGoPose, advanceQinPose, advanceBrushPose, advanceChoresPose, advanceTeaHands, advanceReinHands, advanceHayHands, advanceScrollHands } from './16w-actor-pose-actions.js';
const DEFAULT_HOURS = [6.0, 18.0];
const VISIT_IDS = new Set(['scholar', 'child1', 'child2']);
const VISIT_ONLY_IDS = new Set(['guest', 'laborer', 'groom']);
const OPEN_AIR_IDS = new Set(['scholar', 'lady', 'go1', 'go2', 'child1', 'child2']);
const _palmFixR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

const _BN = (() => {          // _BN.Left.IndexProximal === 'LeftIndexProximal'（与原拼接逐字相同）
  const parts = ['UpperArm', 'LowerArm', 'Hand', 'IndexProximal', 'IndexIntermediate', 'MiddleProximal',
                 'MiddleIntermediate', 'ThumbProximal', 'ThumbIntermediate', 'ThumbDistal'];
  const o = {};
  for (const sd of SIDES){ o[sd] = {}; for (const n of parts) o[sd][n] = sd + n; }
  return o;
})();

const LEG_SCALE_BONES = ['LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot', 'LeftToes', 'RightToes'];

const WAVE_FINGERS = [['IndexProximal', 0.45, 0.10], ['MiddleProximal', 0.45, 0.10],
                      ['IndexIntermediate', 0.32, 0.05], ['MiddleIntermediate', 0.32, 0.05],
                      ['ThumbProximal', -0.32, -0.10], ['ThumbIntermediate', -0.26, -0.08],
                      ['ThumbDistal', -0.14, -0.05]].map(([n, from, to]) => ['Right' + n, from, to]);

function curSit(a){
  if (SWG.riding && (a.def.id === 'madam' || a.def.id === 'maid')) return SWING_SIT;
  if (a.def.id === VISIT.coachId) return COACH_SIT;
  /* ⚠️ 上下车的那段 trip 里 ride 已经被 startTrip 清掉，而 sitW 还在 0.8 左右 ——
     只认 ride 会在起跳瞬间把 drop 从 0.395 切回 HALL_SIT 的 0.12（整个人弹起 0.27m）。
     所以 trip 期间仍算"坐在车上"（客人一生只在车厢上下车用 trip）。 */
  if (a.def.id === VISIT.guestId && (a.ride || a.trip)) return CARRIAGE_SIT;
  if (a.def.id === 'scholar') return HALL_SIT_SCHOLAR;
  if (a.def.id === 'guest') return HALL_SIT_GUEST;
  return SIT;
}

const WAVE = { sx: -3.30, sz: 0.20, ex: 0.25, ampZ: 0.22, ampY: 0.18, hz: 0.15, freq: 5.2 };

export function pendingRevealOf(holder){
  for (let i = 0; i < _avoidReveal.length; i++) if (_avoidReveal[i].o === holder) return true;
  return false;
}

export function actorVisibleNow(a){
  const env = ENV_REF.env;
  if (!env) return null;                       // 12-env 还没发布 ⇒ 不猜，保持原状
  const def = a.def;
  /* 探针专用逃生门（2026-11-07）：festival-lanterns-guard 的"灯会 draw calls 增量"判据
     要求两态只差灯会层，而昼夜门控会让夜里的人物在一态出现、另一态消失
     （实测把增量从 +10 推到 +109）。探针置 HOOKS.pinPeopleHidden = true 后一律隐藏。
     ⚠️ 只给探针用，产品路径永不设置它。 */
  if (HOOKS.pinPeopleHidden) return false;
  if (VISIT_ONLY_IDS.has(def.id)) return null;
  /* ① 到访演员：戏在演（phase 不是 idle）⇒ 恒可见；散场后按普通人物处理。 */
  const playing = VISIT.phase !== 'idle' && VISIT.phase !== 'done' && VISIT.phase !== 'homing';
  if (VISIT_IDS.has(def.id) && playing) return true;
  /* 抚琴人是"听琴"这一幕的对手戏（2026-11-24 · 批次 3）：主人回水榭站到他身边（hostAtQin）
     之后若入夜，旧规则把抚琴人按白昼时段收走，主人仍面朝空凳"听琴"直到散场
     （仿真 outputs/_diag/visit-night-20261124.mjs listen 150：入夜帧 qin 隐藏、scholar 仍在 QIN_STAND）。
     戏在演且主人已在琴边 ⇒ 抚琴人随戏可见；散场（done）后与主人一同按时段收工。 */
  if (def.id === 'qin' && playing && VISIT.hostAtQin) return true;
  /* 花圃赏花（夫人 / 丫鬟）：季节 × 晴天 × 时辰，三条全满足才出来；灯会 / 烟花不豁免（夜里不去花圃）。 */
  if (def.gardenHours){
    const wins = def.gardenHours[env.season];
    if (!wins || env.weather !== 'clear') return false;
    return wins.some(([h0, h1]) => env.hour >= h0 && env.hour < h1);
  }
  /* ② 灯会 / 烟花：夜里的豁免。
     2026-12-10 复核：豁免只到 **23:00**（灯会/烟花是"夜游"，不是通宵）——原口径下凌晨 1 点、
     5 点灯会开着，对弈的人仍在石桌下棋、仕女仍在井边汲水。 */
  const festivalOn = (!!env.festival || (HOOKS.fireworksOn && HOOKS.fireworksOn()))
                     && (env.hour >= 17.0 && env.hour < 23.0);
  /* ③ 各人时段（def.hours 优先；lady 沿用 LADY_SCHEDULE；其余白昼 6~18） */
  let h0, h1;
  if (def.hours){ [h0, h1] = def.hours; }
  else if (def.id === 'lady'){ h0 = LADY_SCHEDULE.h0; h1 = LADY_SCHEDULE.h1; }
  else { [h0, h1] = DEFAULT_HOURS; }
  const { hour, weather } = env;
  const inHours = hour >= h0 && hour < h1;
  /* 过了时段但灯会/烟花开着 ⇒ 出来看热闹（这正是老黄要的那个例外） */
  if (!inHours && !festivalOn) return false;
  /* 恶劣天气：暴雨/大雪/雨夹雪时收工回家（沿用 lady 的原口径）。灯会/烟花不豁免这一条
     —— 雨里没人站在院子里看灯。 */
  if (weather === 'storm' || weather === 'snow' || weather === 'winterrain') return false;
  /* 2026-12-10 复核（老黄："再次复核不同场景下的人物出现状态"）：
     ① 「电闪雷鸣」(thunder) 漏在门外 —— 雷雨天全园人照旧站在草坪上/石桌边，与狂风暴雨同档收工；
     ② 「细雨」(drizzle) 时**露天**的人收起：草坪读书的先生、石桌对弈的两人、井边仕女、
        堂前草坪侍立的两童子。有顶的照旧：水榭抚琴人、马厩男仆（另有门控）、游廊夜步者（08b）。 */
  if (weather === 'thunder') return false;
  if (weather === 'drizzle' && OPEN_AIR_IDS.has(def.id)) return false;
  return true;
}

let _grA = null, _grDt = 0, _grH = null;

function groomDistTo(g){ const a = _grA; return g ? Math.hypot(a.pos.x - g[0], a.pos.z - g[1]) : 0; }

function groomFaceTo(g){ const a = _grA; if (g) turnToward(a, Math.atan2(g[0] - a.pos.x, g[1] - a.pos.z), _grDt); }

function groomGoTo(g, spd, tol){
  const a = _grA, dt = _grDt, H3 = _grH;
  if (!g) return false;
  a._goalT = (a._goalT || 0) + dt;
  a._replanT = (a._replanT || 0) + dt;
  const d0 = groomDistTo(g);
  if (d0 <= tol){ a._goalKey = null; a._goalT = 0; a.walkOff = true; return true; }
  /* 目标键：原来每帧拼一次 toFixed 串。键只是 g 两个坐标的函数 ⇒ 坐标没变就沿用上次的串（逐字相同）。 */
  if (g[0] !== a._goalG0 || g[1] !== a._goalG1 || a._goalKeyStr === undefined){
    a._goalG0 = g[0]; a._goalG1 = g[1]; a._goalKeyStr = g[0].toFixed(2) + ',' + g[1].toFixed(2);
  }
  const key = a._goalKeyStr;
  if (a._goalKey !== key || a._replanT > 1.2){
    const isNew = a._goalKey !== key;
    a._goalKey = key; a._replanT = 0;
    if (isNew){ a._goalT = 0; a._goalD = d0; }
    routeToHorse(a, g, H3, spd);
  }
  const budget = Math.max(6, (a._goalD || d0) / Math.max(0.15, spd) * 1.8 + 3);
  if (a._goalT > budget){
    a._goalKey = null; a._goalT = 0; a.walkOff = true;
    if (window.__groomRouteTrace) console.warn('[groom] 目标暂时不可达，等待重试：' + JSON.stringify(g));
    return false;
  }
  return false;
}


let _nwA = null, _nwEv = null;

function brushNextWait(){ const a = _nwA, ev = _nwEv; return ev[0] + (ev[1] - ev[0]) * det(a.brushN++ + a.phase * 11.3); }































function advanceArmPose(a, o, ad, ADK, relaxed, st2, p, w, SIT_ARM, setS, SIDES, _SB, _BN){
if (ad > 0.001){
      /* 绕 X；⚠️ **两只手都是负号**，不是镜像反号 —— 这一条实测过两遍：
         第一次按"镜像"给右臂写 +ad，结果右胳膊被抬到脸旁（左臂正常）；
         actor-right-arm-sign.mjs 按产品 set() 口径单扫右臂：x=−1.2 ⇒ 手 (−0.295,0.994,0.214)、
         x=+1.2 ⇒ (−0.369,1.475,−0.343)（抬起来了）。所以左右同为 −。 */
      /* 走路时手臂前后摆（2026-10-25 老黄："走路时手的位置和姿态像 gay"）：
         · 原来走路时两条胳膊**完全不动**、直挺挺垂着，这是被读成"扭捏"的主因；
         · 摆动的轴是 **X**（actor-swing-axis.mjs 实测：x 每 0.2rad 手前后走 5~6cm、
           上下只 2cm；绕 z 则是 3cm 前后 + 5cm 上下 = 张翅膀，第一版就栽在这）；
         · 左右**反号**：左 x 更负 = 手往前、右 x 更正 = 手往后 ⇒ 与腿交替；
         · 幅度 0.40rad，配 0.10~0.26rad 屈肘（摆到前面那只手更弯）+ 前臂内旋 ±0.12
           让掌心朝向身体 —— 直臂摆动像机器人，掌心朝外像"端着架子"。 */
      if (relaxed){
        /* 自然垂手（站与走共用同一组基准角）：手在大腿旁、掌心朝内；走路只叠前后摆。
           基准角由 arm-2axis / hand-sweep 两个探针实测解出（见 RELAXED_ARM 注释）。
           ⚠️ 2026-11-09 坐姿补偿（见 SIT_ARM 注释）：坐下时髋降了 0.36m 而手还按
              站着的高度垂着 ⇒ 整只手插进坐面板（实测主人 46 个手/指顶点、18 个前臂）。
              按 st2 把肘收起来、手放大腿上；stand→sit 是一维加权，不会跳。 */
        const sl = st2;
        const swing = Math.sin(p) * 0.16 * w;
        (_SB[0] = relaxed.x - swing + SIT_ARM.x * sl, _SB[1] = 0, _SB[2] = relaxed.z + SIT_ARM.z * sl, setS('LeftUpperArm'));
        /* ⚠️ 右臂的 x 是**反号**的（见上面"左右反号"那条实测：左 x 更负 = 手往前、
              右 x 更正 = 手往后）。
           ⚠️⚠️ 2026-11-09 这里两侧都取 +x 是**试出来的**，不是推出来的：按 −x 给右边
              虽然把手从背后救回来了，却把手臂甩进扶手（armL 上 90 个刚性件，
              rx −0.41~−0.35 正好是扶手内沿）。原因是这条臂的骨骼轴在左右两侧
              不是纯反号关系（RELAXED_ARM 的 z 是反号的、x 的正负与摆动同向）。
              最终两个符号组合的实测（out/_diag/seat-clip2-20261109）：
                +x / +x → 268、+x / −x → 268、−x / +x（本条）→ 最低。
              再动这两个符号之前，先把这三种组合重跑一遍，别凭"应该反号"直接改。 */
        (_SB[0] = relaxed.x + swing + SIT_ARM.x * sl, _SB[1] = 0, _SB[2] = -relaxed.z - SIT_ARM.z * sl, setS('RightUpperArm'));
        (_SB[0] = relaxed.ex + 0.05 * Math.max(0,  Math.sin(p)) * w + SIT_ARM.ex * sl, _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
        (_SB[0] = relaxed.ex + 0.05 * Math.max(0, -Math.sin(p)) * w + SIT_ARM.ex * sl, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
        (_SB[0] = relaxed.hx + SIT_ARM.hx * sl, _SB[1] = relaxed.hy, _SB[2] = relaxed.hz, setS('LeftHand'));
        (_SB[0] = relaxed.hx + SIT_ARM.hx * sl, _SB[1] = -relaxed.hy, _SB[2] = -relaxed.hz, setS('RightHand'));
        for (const sd of SIDES){
          (_SB[0] = 0.45, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
          (_SB[0] = 0.45, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
          (_SB[0] = 0.32, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
          (_SB[0] = 0.32, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
          (_SB[0] = -0.32, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
          (_SB[0] = -0.26, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
          (_SB[0] = -0.14, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
        }
      } else {
        const swing = Math.sin(p) * 0.40 * w;
        (_SB[0] = -ADK * ad - swing, _SB[1] = 0, _SB[2] = 0, setS('LeftUpperArm'));
        (_SB[0] = -ADK * ad + swing, _SB[1] = 0, _SB[2] = 0, setS('RightUpperArm'));
        if (w > 0.02){
          const bendL = 0.10 + 0.16 * Math.max(0, Math.sin(p)) * w;
          const bendR = 0.10 + 0.16 * Math.max(0, -Math.sin(p)) * w;
          (_SB[0] = bendL, _SB[1] = 0.12, _SB[2] = 0, setS('LeftLowerArm'));
          (_SB[0] = bendR, _SB[1] = -0.12, _SB[2] = 0, setS('RightLowerArm'));
        }
      }
    }
}

function advanceHopPose(a, dt, he, w, o, det){
  let hopY = 0, hopCrouch = 0, hopTuck = 0;
if (he && w < 0.2 && !a.riteBusy){        // 礼仪段当差时不蹦（作揖/端盏中途蹦一下不成体统）
      a.hopWait -= dt;
      if (a.hopWait <= 0 && a.hopT <= 0){
        a.hopT = 1e-4;
        a.hopDur = he[2] || 0.62;
        a.hopWait = he[0] + (he[1] - he[0]) * det(a.hopN++ + a.phase * 13.7);
      }
      if (a.hopT > 0){
        a.hopT += dt;
        const u = Math.min(1, a.hopT / a.hopDur);
        if (u < 0.32){
          const q1 = u / 0.32;
          hopCrouch = 0.30 * Math.sin(q1 * Math.PI * 0.5);      // 下蹲
        } else if (u < 0.78){
          const q1 = (u - 0.32) / 0.46;
          hopY = (o.hopH || 0.20) * Math.sin(q1 * Math.PI);      // 腾空抛物线
          hopTuck = 0.55 * Math.sin(q1 * Math.PI);               // 收起小腿
          hopCrouch = -0.10 * Math.sin(q1 * Math.PI);            // 起跳伸直
        } else {
          const q1 = (u - 0.78) / 0.22;
          hopCrouch = 0.22 * Math.sin(q1 * Math.PI);             // 落地缓冲
        }
        if (u >= 1) a.hopT = 0;
      }
    }
    return { hopY, hopCrouch, hopTuck };
}

function advanceGroundHeight(a, dt, gy){
if (!a.ride && !a.trip){
      /* 位置：先落地点，再叠步态起伏。groundHeight 是缓坡，直接跟即可。
         跟随型（走长路的人）收敛快一点，起伏路面上不至于"慢半拍"地悬空。
         ⚠️ 18/s 在**台阶**上留了 8.6cm 的瞬时悬空（S3 实测：拱桥/廊道那段每级 0.2m 的
            台阶，走上去的那 0.2s 里脚底一直比踏面低）⇒ 跟随型改 34/s（时间常数 29ms）。
         ⚠️ 但**超过 15cm 的高差要直接落上去**：门内那道门槛比园内草地低 0.42m、
            门口的 24cm 下槛又比堂内地坪高 0.18m，用平滑跟就会看到人"从地里升上来"
            （实测瞬时差 0.088 / 0.078 且要 0.1s 才收完）。15cm 以下的起伏仍走平滑
            （缓坡、砖缝这类小起伏不该一格格跳）。普通角色仍 8/s。 */
      const gapY = gy - a.y;
      if (a.def.followFloor && Math.abs(gapY) > 0.15) a.y = gy;
      else a.y += gapY * Math.min(1, dt * (a.def.followFloor ? 34 : 8));
    }
}

function advanceFloorSample(a, dt, sampleFloorNear, sampleFloor){
if (a.def.floorRay && !a.ride && !a.trip && (!a.floorDone || a.def.followFloor)){
      /* followFloor（走长路的人，2026-10-23 客人）：**边走边采样**，并把间隔从 0.25s 收到
         0.10s —— 0.25s 在 0.58m/s 下已经是 15cm 一格，起伏路面会看出"悬空/下陷"。
         站着不动（或已到站）时只在必要时补采一次，避免每帧打射线。 */
      if (!a.def.followFloor || a.moved > 1e-4
          || Math.hypot(a.pos.x - a._px, a.pos.z - a._pz) > 1e-4) a.sampleT -= dt;
      if (a.sampleT <= 0){
        a.sampleT = a.def.followFloor ? 0.10 : 0.25;
        const fy = a.def.followFloor
          ? sampleFloorNear(a.pos.x, a.pos.z, a.y, a.def.stepUp)
          : sampleFloor(a.pos.x, a.pos.z);
        const fyMax = a.def.floorMax !== undefined ? a.def.floorMax : 0.8;
        /* ⚠️ 下限不能再写死 −0.4（2026-10-23 踩到）：园子南门外那一段地面低到 −0.8，
           写死 −0.4 会把**合法路面**当成"屋顶"拒掉 ⇒ floorY 冻在上一格，
           人在下坡路上一路悬空（实测悬空 0.39m）。跟随型改用"相对当前高度"的窗口。 */
        const fyLo = a.def.followFloor ? a.y - 2.0 : -0.4;
        if (fy !== null && fy > fyLo && fy < fyMax){
          /* 老角色仍是"头 16 次取最高再冻结"：他们站在院子/台基上不动，
             取最高是为了等马厩台基建出来。跟随型直接取当前值。 */
          if (a.def.followFloor) a.floorY = fy;
          else if (a.floorY === null || fy > a.floorY + 0.004) a.floorY = fy;
        }
        if (!a.def.followFloor && ++a.floorTries >= 16) a.floorDone = true;
      }
    }
}

function advanceTrip(a, dt, ease01, angDiff){
if (a.trip){
      a.trip.t += dt;
      const u = Math.min(1, a.trip.t / a.trip.dur);
      const ee = ease01(u);
      const F = a.trip.from, T = a.trip.to;
      a.pos.x = F.x + (T.x - F.x) * ee;
      a.pos.z = F.z + (T.z - F.z) * ee;
      a.y = F.y + (T.y - F.y) * ee;
      a.yaw = F.yaw + angDiff(T.yaw, F.yaw) * ee;
      a.moved = 0; a.moveW = 0;
      if (u >= 1){
        const cb = a.trip.onDone;
        a.trip = null;
        if (cb) cb();
      }
    }
}

function advanceVisibility(a){
const vis = actorVisibleNow(a);
const pendingReveal = pendingRevealOf(a.holder);
if (vis !== null && !pendingReveal && a.holder.visible !== vis){
  a.holder.visible = vis;
  markCasterBoxDirty();
  renderer.shadowMap.needsUpdate = true;
}
}

function advanceLegPose(a, o, p, w, sw, hopCrouch, hopTuck, k, st2, b, h){
const cs = curSit(a); const legSym = -hopCrouch * 0.8 - GAIT.lead * w - KNEEL.thigh * k - cs.thigh * st2;   // 两条腿共用的对称分量
(_SB[0] = a.amp * sw * w + legSym, _SB[1] = 0, _SB[2] = 0, setS('LeftUpperLeg'));    // 步态异号（交替）
(_SB[0] = -a.amp * sw * w + legSym, _SB[1] = 0, _SB[2] = 0, setS('RightUpperLeg'));   // 对称分量同号（同向前屈）
/* 摆动期屈膝：L 腿大腿往前送是 cos p < 0（见 STEP_LEN 注释 ②），R 腿相反。 */
const kneeL = GAIT.knee * Math.pow(Math.max(0, -Math.cos(p)), 1.2) * w;
const kneeR = GAIT.knee * Math.pow(Math.max(0,  Math.cos(p)), 1.2) * w;
(_SB[0] = kneeL + Math.max(0, hopCrouch) * 1.8 + hopTuck + KNEEL.knee * k + cs.knee * st2, _SB[1] = 0, _SB[2] = 0, setS('LeftLowerLeg'));
(_SB[0] = kneeR + Math.max(0, hopCrouch) * 1.8 + hopTuck + KNEEL.knee * k + cs.knee * st2, _SB[1] = 0, _SB[2] = 0, setS('RightLowerLeg'));
(_SB[0] = -GAIT.foot * sw * w - 0.5 * kneeL + KNEEL.foot * k + cs.foot * st2, _SB[1] = 0, _SB[2] = 0, setS('LeftFoot'));
(_SB[0] = GAIT.foot * sw * w - 0.5 * kneeR + KNEEL.foot * k + cs.foot * st2, _SB[1] = 0, _SB[2] = 0, setS('RightFoot'));
(_SB[0] = 0.010 * w, _SB[1] = GAIT.hipYaw * sw * w, _SB[2] = GAIT.hipRoll * Math.cos(p) * w, setS('Hips'));

/* A 姿势 → 自然垂手（实测左 +Y / 右 -Y）。只对文士生效，仕女本来就是垂手。 */

  return { cs };
}

function advancePosePrelude(a, dt){
const o = a.def.idle;
const p = a.step / (a.def.stepLen || STEP_LEN) * Math.PI;      // 步态相位（按走过的距离推进）
const w = a.moveW;
/* 影子跟着人走（2026-10-27）：阴影图是静态只渲一次的，人一动影子就留在原地，
   画面上就是"每走一步都有一块影子拖在脚后"（老黄："右脚始终感觉有个拖影"）。
   做法：**在动的时候不投影**（改用贴地软影），停下时再烘一次、落到他现在的站位。
   ⚠️ 切换才烘（整场景 shadow pass 很贵），不是每帧；坐车/上下车期间也不投影 ——
      否则会在车厢里烘出一个人的影子。 */
const inMotion = w > 0.02 || !!a.ride || !!a.trip;
const castNow = !inMotion;
if (castNow !== a.shadowCast){
  a.shadowCast = castNow;
  for (const m of a.meshes) m.castShadow = castNow;
  markCasterBoxDirty();
  renderer.shadowMap.needsUpdate = true;
}
if (a.blob) a.blob.visible = w > 0.02 && !a.ride && !a.trip;
const sw = Math.sin(p);
/* 起伏：两腿并拢（sin p = 0）髋最高、张开（|sin p| = 1）最低，降幅按腿长几何 ⇒ 支撑脚贴地。 */
const sp2 = sw * sw;
const bob = -(a.legDrop || 0) * sp2 * w;

/* ── 孩子跳（可选）：站着的角色每隔 hopEvery 秒蹦一下 ───────────────────
   只做 **腿部 + 整身抛物线**：肩部不动（腰/衣摆被手骨误权重，抬臂会撕）。
   起跳相位用 hopT 归一化：0~0.32 下蹲蓄力、0.32~0.78 腾空、0.78~1 落地缓冲。 */
const he = o.hopEvery;
const hop = advanceHopPose(a, dt, he, w, o, det);
const hopY = hop.hopY, hopCrouch = hop.hopCrouch, hopTuck = hop.hopTuck;
a.holder.position.set(a.pos.x, a.y + bob + hopY - hopCrouch * 0.07, a.pos.z);
a.holder.rotation.y = a.yaw;
if (a.ride && a.ride.tilt !== undefined) a.holder.rotation.z = a.ride.tilt;   // 秋千：随坐板绕 z 摆（order ZYX，见 tickSwingDirector）

/* 跪坐权重 0→1 平滑过渡（换姿势不能"啪"一下跪下） */
if (a.kneelTarget > a.kneelW) a.kneelW = Math.min(a.kneelTarget, a.kneelW + dt * 2.2);
else if (a.kneelTarget < a.kneelW) a.kneelW = Math.max(a.kneelTarget, a.kneelW - dt * 2.2);
const k = a.kneelW;
if (a.sitTarget > a.sitW) a.sitW = Math.min(a.sitTarget, a.sitW + dt * 2.2);
else if (a.sitTarget < a.sitW) a.sitW = Math.max(a.sitTarget, a.sitW - dt * 2.2);
const st2 = a.sitW;

const b = Math.sin(_t * 1.05 + a.phase);
const h = Math.sin(_t * 0.31 + a.phase * 1.7);
setSetA(a);                   // 原 `_setA = a;`（2026-12-17 搬到 16c；必须在下面第一处 setS 之前）
/* 骨骼写入走 setS + 标量槽 _SB（2026-11-26，见 setS 注释；原 `const set = setBone` 别名已撤）。 */

/* ── 步态（w→0 时全部回零，站姿与 P1 逐字一致）────────────────────────
   屈膝相位：腿往前送的半程（cos>0）才弯；支撑期直着撑住重量。
   踝：跟落抬趾、趾离压趾，用 ±GAIT.foot 的小幅反向补偿。 */
/* 坐凳：大腿抬平（1.44rad）、小腿往下折、脚掌踏平。
   ⚠️⚠️ 这套骨架的**左右大腿局部 X 轴并没有镜像** —— actor-leg-axis.mjs 实测：
      两条腿都给 +0.3 时膝都往后 0.14m、给 −0.3 时都往前 0.10m。所以：
        · **步态**必须异号才能交替（Left +amp·sw / Right −amp·sw）；
        · **对称动作**（蹲 / 跪 / 坐）必须同号。写异号会让一条腿往前、另一条
          甩到身后：坐凳第一版右膝跑到身后 0.42m、右踝比髋还高 0.28m，
          裙下露出一大块深色裤腿，读作"背后挂着一块黑布"（v-east 出图）。 */
/* 蹲（hopCrouch）：大腿往前（负）+ 屈膝（正）。2026-12-10 前两项符号都反（大腿往后 + 反关节），
   蹲下去是"膝盖往后折"。现在与坐/跪同口径；整身下沉随之改为 0.07·crouch（几何反算）。 */

  return { o, p, w, inMotion, castNow, sw, sp2, bob, he, hop, hopY, hopCrouch, hopTuck, k, st2, b, h };
}

function advanceHandsPose(a, dt, o, p, w, st2, k){
const ad = o.armDown || 0;
/* 逐角色垂手系数：不同资产的绑定姿势不一样（客人本来就近垂手，用主人的角会抱手） */
const ADK = a.def.armDownK || ARM_DOWN;
/* 自然垂手的基准角（客人/文士；其余角色为 null ⇒ 走旧的"只绕 X"口径）。
   ⚠️ 必须定义在 `if (ad > 0.001)` **外面**：下面的捧卷/端茶/作揖都要从这个基准过渡，
      写在块里就会变成"块内可见"，那三段拿不到、手会在切换时弹回旧姿势。 */
const relaxed = RELAXED_ARM[a.def.id] || null;
setArmCtx(relaxed, ADK, ad);      // 原 _armRelaxed = relaxed; _armADK = ADK; _armAd = ad;（2026-12-17 搬到 16c）
const armBaseX = armBaseXOf, armBaseZ = armBaseZOf, handBase = handBaseOf;   // 原为每帧闭包
    advanceArmPose(a, o, ad, ADK, relaxed, st2, p, w, SIT_ARM, setS, SIDES, _SB, _BN);
/* ── 捧卷读（P2 最后一件）：两手抬到胸前、捧着卷轴读 ────────────────────
   相位：0 捧读(a.scrollHold 秒) → 1 放下(1s) → 2 喝茶(4.2s，复用 TEA_ARM)
         → 3 举起(1s) → 0
   权重 a.scrollW 在 0/2 相是纯粹的 1/0、中间两相各 1s 缓动 ⇒ 手不会瞬移，
   且放下之后茶盏才端起来（两种手位共用右臂，必须互斥）。
   与 armDown 的基线做加权过渡：w=0 时逐字等于"自然垂手"。 */
/* 到访期间（从客人走到门口起）：文士退出"捧卷 ↔ 端茶"的日常循环。
   否则他会在迎客路上一手卷轴一手茶盏（规划文档 §3 第 6 条点名的风险）。 */
const visiting = a.def.id === VISIT.hostId && VISIT.phase !== 'idle';
/* ⚠️ 2026-10-27 真 bug（老黄："走路姿势，手还是不对"）：捧卷只在**站定**时做。
   之前只判 !visiting ⇒ 文士在自己散步时**边走边捧卷**，走路臂姿被 SCROLL 的手位整个覆盖，
   画面上就是"两只手摊在身前、掌心朝下"（卷轴又被宽袖挡住看不见）。
   w>0.05 时走进下面的 else-if，卷轴 0.55s 收起、手臂回到步行摆臂。 */
    advanceScrollHands(a, dt, o, visiting, w, relaxed, armBaseX, armBaseZ, handBase, SCROLL, det, ease01, _SB, setS, SIDES, _BN);
/* 手持草料：只动**左肘**（肩保持垂手），手指松松地扣着草把 —— 见 HAY_ARM。
   马车版到访时马夫在驾车/系马，草把收起（否则一手草一手缰）。
   2026-10-28 杂役状态机：a.hayHeld（抓到草 → 喂完）才持把，去草料堆的路上空手。 */
    advanceHayHands(a, o, _SB, HAY_ARM, _t, setS);
/* ── 车夫握缰 / 系马（2026-10-23）─────────────────────────────────────────
   这只 rig 的**肩不能转**（腰带有一批顶点贴着前臂骨，见 BRUSH 的注释），所以
   驾车与系马都只动**肘 + 腕 + 指**：两条前臂抬到略高于水平、手扣住缰绳。
   视觉距离 15~25m ⇒ 读的是"两条胳膊往前伸、在胸前抓着东西"，够。
   ⚠️ 权重取 max(coachW, tieW)：两种状态互斥，但过渡帧会有短暂重叠。 */
const rein = Math.max(a.coachW || 0, a.tieW || 0);
    advanceReinHands(a, rein, _SB, setS, SIDES, _BN);

/* ── 品茶（P2「喝茶」）：端着 → 抬到唇边 → 放下 ────────────────────────────
   4.2s 一个来回（抬 1.3 / 停 1.6 / 落 1.3），间歇 8~14s。
   只在**喝茶那只手**上写（右手），左臂继续走 armDown —— 两只手都端起来就成了"捧"。
   ⚠️ 与"捧卷轴"互斥：文士双手都占着卷轴时不能端盏 ⇒ 只在卷轴放下的那一相
      （a.scrollPhase === 2）才跑这段；其余时候把 sip 归零（否则低头角会冻住）。 */
/* 同理：走路时不端盏（否则右臂被 TEA_ARM 抬到胸前，摆臂消失）。 */
    advanceTeaHands(a, dt, o, visiting, w, st2, relaxed, armBaseX, armBaseZ, handBase, det, ease01, TEA_ARM, SIT_ARM, TEA_SIT_ARM, _SB, setS);
/* ── 马夫杂役状态机（2026-10-28）：拿草喂马的行程，与上面的刷马循环互补 ──────
   ⚠️ 配置在 **def.chores**（不是 o=idle——这层的 o 是 def.idle，第一版写成
      o.chores 恒 undefined，状态机静默不跑：与 GO_ARM 键名拼错同族的坑）。
   行走用 giveRoute（mode once），到站看 a.arrived —— 与迎客导演层同一套机制，
   探针快进走同一条路径。 */
    advanceChoresPose(a, dt, o, groomGoals, approach, horsePose, GROOM_H, holdHorse, _grDt, _grH, groomDistTo, groomFaceTo, groomGoTo, routeToHorse, turnToward, _SB, setS, _t, det, { set a(v){ _grA = v; } });
/* ── 刷马（P3）：站起来、抬前臂、来回刷 —— **只动肘/腕** ──────────────────
   · 只在站着（w<0.3）时开始，走路自然打断；
   · 一轮 9.2s：0.9s 抬 / 7.4s 刷 / 0.9s 收，间歇 7~12s（其间继续前俯看马吃草）；
   · 摆动**叠加在肘上**（腕反相做"手腕带一下"），上臂一动不动 ⇒ 腰带安全
     （实测：右肘/右腕骨上挂的顶点离骨轴 ≤0.132m、无一个 >0.14m 的越界顶点）；
   · 刷子每帧按"腕 + 前臂方向 10cm"重摆，朝向 = 前臂方向（刷面正对马身）。 */
    advanceBrushPose(a, dt, o, w, rein, BRUSH, _nwEv, brushNextWait, groomGoals, routeToHorse, ease01, _SB, setS, { set a(v){ _nwA = v; }, set ev(v){ _nwEv = v; } });
/* ── 抚琴：两臂前伸下探到弦上（参数 QIN_ARM + QIN_HAND，反解口径见文件头）──────
   · 只在跪坐权重上来之后才伸手（过渡帧里手不会先去按空气）；
   · **拨弦叠在指节上、不叠在肘上**：肘一动整条手臂跟着上下摆 1~2cm，而指尖只离弦
     1.2cm ⇒ 会周期性地穿进弦里。改成食指/中指交替起点，手是稳的、只有指尖在动；
   · 左右手节奏不同（左手按弦慢、右手拨弦快），两个手不会像机器一样同步。 */
    advanceQinPose(a, o, k, _t, SIDES, QIN_ARM, QIN_HAND, _SB, setS, _BN);
/* ── 对弈：一只手落到盘面、每 4.5~9s 落一次子 ─────────────────────────────
   · 两只手的基准角在 GO_ARM 里**各自反解**（不镜像，理由同抚琴）；
   · "落子"只动肘/腕/指的一点点（手走 ~5cm），头跟着点一下 ——
     真人是手腕轻轻放下，不是整条手臂抬起来砸下去。 */
    advanceGoPose(a, dt, o, st2, GO_ARM, det, SIDES, _SB, setS, _BN);
/* ── 作揖（S2）：两手在胸前合拢 + 躯干前俯 ─────────────────────────────────
   权重 = 导演层的 bowW（0→1→0，起落各 0.7s）。只对参与迎客的两个人生效。
   ⚠️ 手位用**线性插值**从"垂手基线"过渡到 BOW 的角：bowW 自己是 ease01，
      再叠非线性会读成"弹一下"。
   ⚠️ 躯干前俯不在这里写 —— 下面的 Chest/Spine/Head 是同一批骨的最后一次写入，
      这里再 set 一遍会被覆盖（本项目踩过"设了没生效"的坑）。 */
const bw = (a.def.id === VISIT.hostId || a.def.id === VISIT.guestId) ? VISIT.bowW : 0;
    advanceBowPose(a, o, bw, relaxed, armBaseX, armBaseZ, handBase, BOW, _SB, setS, SIDES, _BN);
/* ── 挥手送别：右手举过头顶、左右摆 ───────────────────────────────────────
   权重 = 导演层的 waveW（0→1→0）；只对主人生效（见 WAVE 注释的角度来历）。 */
const ww = (a.def.id === VISIT.hostId) ? (VISIT.waveW || 0) : 0;
    advanceWavePose(a, o, ww, relaxed, armBaseX, armBaseZ, handBase, _t, WAVE, _SB, setS, WAVE_FINGERS);
/* 自然垂放的右手：掌心转回身体一侧。只在右手**没有在做事**时覆盖；
   这些动作的手位都是按原基准反解的，不能一起翻（抚琴会变成手背压弦）。 */
  return { relaxed, armBaseX, armBaseZ, handBase, bw, ww };
}

export function advance(dt){
  /* 记下"推进前的位置"：踏面采样的节流要判这一帧到底走没走。
     ⚠️ 不能只看 a.moved —— 各写入方语义不一（tickRoute 在"没有路线/已到站"时会把它清零，
     而游园段的位置是 tickVisit → driveTour 写的，清零点在写之后 ⇒ 采样会整段停摆，
     2026-10-27 的"游园穿模"就是这么来的）。这里直接用真实位移兜底。 */
  for (const a of ACTORS){ a._px = a.pos.x; a._pz = a.pos.z; }
  tickVisit(dt);
  tickSwingDirector(dt);
  const q = _poseQ;            // 裙骨段直接用；_poseE 由 setS 写
  for (const a of ACTORS){
    /* ── 人物可见性门控（2026-11-07 老黄："夜间人物应该都休息了，不出现；只有灯会和烟花
       的场景夜间才出现人物"）────────────────────────────────────────────────
       旧版只有 lady（井边仕女）一个人有时段门控，其余 10 位 GLB 人物**昼夜常驻**：
       夜景 21:42 的实拍里，园子里站着 11 个人在雪里聊天，逻辑上不成立。
       新规则（按优先级）：
         ① 到访演员（host/guest/laborer/groom + 两个童子在礼仪期）由 VISIT 状态机自己管
            —— 戏在演就必须看得见，不参与昼夜门控（否则客人会在半路消失）。
         ② 灯会（ENV.festival）或烟花（fireworksState().on）开着 ⇒ 夜里也有人看灯/看花，
            这是老黄指定的豁免。
         ③ 其余情况：按各人的 def.hours 时段表（缺省 = 白昼 6~18）决定，夜里收工回家。
       都走同一条"值变了才写"的路径，避免每帧无谓地翻 visible（会连带 shadowMap 重算）。 */
    /* 2026-11-10 · 避镜头延时复亮被昼夜门控抢回（事故记录 → 当日已修）：
       resetVisit 把主人藏进 _avoidReveal 等 0.9s 再亮，但复位后 phase 已是 idle ⇒
       这一位落到③白昼时段规则，同一帧就被写回 visible=true，等于"藏了 0 毫秒"，
       近景里仍旧闪现（actor-tick-unit「主人近镜头复位时先隐藏，再按延时恢复」长期红）。
       复亮的所有权归计时器：进了名单的对象，这一路不写它。 */
    advanceVisibility(a);
    tickRoute(a, dt);
    /* 上车/下车：一段纯插值的短程（1~1.3s），不走步态、不取踏面 ——
       走路时脚要踩地，而上下车是"跨上去/跳下来"，本来就是一气呵成。 */
        advanceTrip(a, dt, ease01, angDiff);
    /* 马夫握缰 / 系马抬手的权重（只驱动肘腕，见下面的姿态块） */
    a.coachW = approach(a.coachW, a.ride && a.def.id === VISIT.coachId ? 1 : 0, dt / 0.5);
    a.tieW = approach(a.tieW, a.tieTarget ? 1 : 0, dt / 0.6);
    /* 院子/台基面：马厩是 deferBootFirst 建的，人物 GLB 可能先到 ⇒ 头几次射线只打得到地形。
       所以头 4 秒（16 次 ×0.25s）**持续采样取最高**，之后冻结：院子面一建出来就被采用。
       只接受 [−0.4, 0.8] 的命中，免得把马厩屋顶（2.9m）当成地面。
       （第一版"打中即冻结"踩过：第一个采样点打到的正是地形 0.052 ⇒ 人整体矮 5cm。） */
        advanceFloorSample(a, dt, sampleFloorNear, sampleFloor);
    /* 坐凳的人**坐的是凳子**，不是脚下那块地形：石桌四周是缓坡，跟着地形走会让
       同一条凳子上的两个人一个高一个低（go2 实测比 go1 低 8cm、沉到凳面以下）。
       fixedY = 钉在 spot.y（= 凳子所在的地面高，14-props 给的）。
       被马车载着 / 上下车过渡中：高度由 ride/trip 直接给，不取踏面（否则会被拉回地面）。 */
    const gy = (a.ride || a.trip) ? a.y
      : (a.seatY !== undefined ? a.seatY
      : (a.def.fixedY ? a.def.spot.y
      : (a.def.floorRay ? (a.floorY === null ? a.y : a.floorY) : groundHeight(a.pos.x, a.pos.z))));
        advanceGroundHeight(a, dt, gy);
        const pre = advancePosePrelude(a, dt);
    const { o, p, w, sw, k, st2, b, h, hopCrouch, hopTuck } = pre;
    const { cs } = advanceLegPose(a, o, p, w, sw, hopCrouch, hopTuck, k, st2, b, h);
    const hands = advanceHandsPose(a, dt, o, p, w, st2, k);
    const { bw, ww } = hands;
    const rightBusy = o.qin || o.go || a.scrollW > 0.001 || (a.offerW || 0) > 0.001
      || (a.sipW || 0) > 0.001 || a.brushW > 0.05 || a.hayHeld
      || (a.coachW || 0) > 0.05 || (a.tieW || 0) > 0.05 || bw > 0.001 || ww > 0.001;
    if (!rightBusy && a.bones.RightHand && a.base.RightHand){
      a.bones.RightHand.quaternion.copy(a.base.RightHand).premultiply(_palmFixR);
    }
    /* lean / headDown：马夫"看着马吃草"那种前俯，只动躯干和头（手臂不动）。
       品茶时头跟着低一点（a.sipW 是抬盏的权重，0~1）—— 人把盏送到嘴边时一定会低头。
       刷马时**直起身来**（前俯按 1−brushW 收掉）、低头盯着刷子。
       作揖再叠一层前俯（BOW.lean）：这是"礼"的主体，手臂只是配合。 */
    const lean = (o.lean || 0) * (1 - a.brushW) * (1 - a.coachW) + BOW.lean * bw + 0.42 * a.grabW
               + 0.10 * a.brushW   // 刷马时整个人往前靠一点：只动小臂看不出动作，躯干跟随才读得出来
               + BOW.lean * (a.riteBowW || 0) + 0.42 * (a.riteStoopW || 0);   // 礼仪：门房/书童作揖前俯、马夫俯身放桶（全关时恒 +0）
    const hd = (o.headDown || 0) * (1 - a.brushW) * (1 - a.coachW) + (o.tea ? a.sipW * 0.12 : 0) + BRUSH.headDown * a.brushW
             + SCROLL.headDown * a.scrollW + BOW.head * bw + 0.22 * a.grabW
             + BOW.head * (a.riteBowW || 0) + 0.22 * (a.riteStoopW || 0);
    (_SB[0] = o.breath * b + 0.02 * w + lean + cs.lean * st2 * (a.def.sitLeanK || 1), _SB[1] = -GAIT.chestYaw * sw * w, _SB[2] = o.sway * Math.sin(_t * 0.7 + a.phase), setS('Chest'));
    (_SB[0] = o.breath * 0.5 * b + lean * 0.45, _SB[1] = -GAIT.chestYaw * 0.5 * sw * w, _SB[2] = 0, setS('Spine'));
    (_SB[0] = 0.012 * Math.sin(_t * 0.5 + a.phase) + hd, _SB[1] = o.head * h, _SB[2] = 0, setS('Head'));
    (_SB[0] = 0.008 * Math.sin(_t * 0.5 + a.phase + 0.7) + hd * 0.45, _SB[1] = 0.4 * o.head * h, _SB[2] = 0, setS('Neck'));

    /* ── 坐姿/裙骨（k=跪坐权重）────────────────────────────────────────────
       ① 髋骨沿自身"下"轴下沉（不动 holder —— 它原点在地面）；
       ② 小腿/脚/脚趾骨缩到 0.10：跪坐时鞋与裤脚会从袍摆下伸出来，收进袍里；
       ③ 裙摆：走路的摆动（世界横向轴）+ 跪坐时前襟前翻，长度压缩、径向撑开。
       ⚠️ 缩放**每帧无条件写**（k=0 时写 1），否则切回站姿时腿还是缩着的。 */
    const hb = a.bones['Hips'];
    if (hb && a.hipsRest){
      hb.position.copy(a.hipsRest).addScaledVector(a.hipsDown, KNEEL.drop * k + cs.drop * st2);
    }
    const legS = 1 - (1 - KNEEL.footScale) * k;
    for (const n of LEG_SCALE_BONES){
      const bb = a.bones[n];
      if (bb) bb.scale.setScalar(legS);
    }
    advanceSkirt(a, q, cs, k, st2, w, p, sw);
    advanceProps(a, dt, o, st2);

  }
}
