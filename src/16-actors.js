// 16-actors: 把 AI 生成的半写实人物接进场景（2026-10-21 · P1 / 2026-10-22 · P2 步态）
//
// 设计取舍（与 15-stable 的马同一套）：
//   · 每个实例**单独 parse 一份 GLB**，不用 clone —— clone 会共享 Skeleton，
//     多个人物会共用一套骨（vendor 里也没有 SkeletonUtils）。
//   · 加载成功才隐藏程序化替身；失败/离线时替身照常站着，场景不空。
//   · 不烘焙动画：走路由程序化步态驱动（同 08b 的 driveWalkers 一套口径 —— 0.42m/步），
//     骨骼只写四元数、root 只写 position.y / rotation.y。
//   · 动作只写骨骼四元数（以绑定姿态为基准），不改 mesh / 不改材质贴图。
//
// ── 裙摆（P2 更正 2026-10-22）─────────────────────────────────────────────────
// P1 的注释写着"裙摆权重挂在腿上，走动会撕，等补裙骨"。实测（outputs/_diag/
// actor-stride.mjs：大腿 ±0.38rad + 小腿 −0.18rad，两位人物前/侧各一张）**没有撕**：
// 长袍/长裙是锥面，跟着大腿摆、下摆随脚露出鞋面，读数正常。所以走路不必等裙骨；
// 幅度按 GAIT.amp=0.27 收着用（≈15.5°），比测试的 0.38 更保守。
// 真正需要裙骨的是**极大幅度**（抬腿/坐/跪），那些动作继续押后。

import { THREE } from '../vendor.js';
import { renderer } from './02-scene.js';
import { groundHeight } from './05-water.js';
import { markCasterBoxDirty } from './09-lights.js';
import { holdHorse } from './15-stable.js';
/* ⚠️ WALK_ROUTE（08d-tour）与 ENV（12-env）**不能静态 import**（2026-10-24 审核）：
   那两条各多出一个环 —— 16-actors → 12-env → 08-assemble → 16-actors，
   以及 16-actors → 08d-tour → 12-env → 08-assemble → 16-actors。
   现在没炸只因为两处都只在函数体里读；谁把读操作挪到顶层就是启动白屏（TDZ）。
   一律走 00-config 的延迟绑定：ENV 由 12-env 发布进 ENV_REF.env，
   WALK_ROUTE 由 08d-tour 发布进 HOOKS.walkRoute。 */
import { HOOKS, ENV_REF, LADY_SCHEDULE } from './00-config.js';
import { TEA_ARM, TEA_CUP_FWD, ease01, _cupV, BRUSH, _brV, _brQ2, SCROLL, _scL, _scX, _scF, _scQ, HAY_ARM, _hyE, _hyQ2, _hyY, _brE, _brQ, _brZ, _scR, _scC, _scY, _scZ, _scM, _scQ2, _hyF, _hyQ } from './16a-actor-props.js';
/* 2026-12-17 硬化：IK/姿态簇搬到 16c-actor-ik.js（纯搬家）。跨模块写入只走 setArmCtx；_poseQ/_SB/setS/armBase*Of/handBaseOf 直接读。 */
import { _poseQ, _SB, setS, setSetA, setArmCtx, armBaseXOf, armBaseZOf, handBaseOf, hallArmIK, fingerReset } from './16c-actor-ik.js';
/* 2026-12-17 硬化批二：材质 / 服色 / 地面采样 / 落位收尾搬到 16d-actor-finish.js（纯搬家，函数体逐字节未改）。 */
import { updateGroomBelt, sampleFloor, sampleFloorNear, ARM_DOWN, RELAXED_ARM, SIT_ARM, TEA_SIT_ARM } from './16d-actor-finish.js';
import { GROOM_H, horsePose, allHorseCapsules, groomCars, groomOccupied, groomPath } from './16f-actor-groom.js';   // 批三十三：_gA/HORSE_AVOID/groomHorse/horseOffset/pushOutOfHorses 随 groomGoals/routeToHorse 改由 16l 导入，本文件不再用
export { allHorseCapsules, groomCars, groomOccupied, groomPath };   // 批二十七：绑定来自 16f-actor-groom.js，原样转出（probe/stable-regression-guard.mjs 的 nav.* 调用零改动）
import { ACTORS, _t, STEP_LEN, GAIT, SIT, det, approach, turnToward, angDiff, SWG, SWING_SIT, tickSwingDirector, addActorTime } from './16g-actor-swing.js';   // 批二十八：共享基座 + 秋千导演簇
import { SIDES } from './16h-actor-load.js';   // 批二十九：GLB 人物装载 loadActor（256 行）+ SIDES 搬去 16h-actor-load.js
import { buildActors, buildSeatedActors, DEFS, seatedDefs } from './16i-actor-roster.js';   // 批三十：人物名册装配（DEF_SHAPE/DEFS/seatedDefs/buildActors/buildSeatedActors + _built/_seatedBuilt）搬去 16i-actor-roster.js
export { buildActors, buildSeatedActors, DEFS, seatedDefs };   // 批三十：绑定来自 16i-actor-roster.js，原样转出（08-assemble.js 导入与 probe/_actor-sim/hooks.mjs 的 EXTRA 零改动）
import { tickRoute } from './16j-actor-route.js';   // 批三十一：让行（YIELD/walkerPos/stepBlocked/yieldNow）+ 跟随 tickFollow + 航点巡游 tickRoute 搬去 16j-actor-route.js
import { KNEEL, HALL_SIT_SCHOLAR, HALL_SIT_GUEST, COACH_SIT, CARRIAGE_SIT, GO_ARM, QIN_ARM, QIN_HAND } from './16m-actor-pose.js';   // 批三十四：坐姿/对弈/抚琴/井边站位等姿态与手臂反解参数表（151 行纯数据）搬去 16m-actor-pose.js
import { routeToHorse, groomGoals } from './16l-actor-car.js';   // 批三十三：门外见面点/残雪门槛/马车摆位工具（carPoint/carSeat/setRide）/马夫作业（routeToHorse/groomGoals/GUEST_ALIGHT）搬去 16l-actor-car.js
import { VISIT_POLICY, VISIT, RITE } from './16n-actor-visit.js';   // 批三十五：到访导演状态与路线常量簇（VISIT_POLICY/VISIT/CARRY/TOUR/VISCAR/RITE + 全部迎送客/游园/礼仪航点表 259 行）原样搬去 16n-actor-visit.js
export { VISIT_POLICY };   // 批三十五：公开导出面不变（定义在 16n；EXTRA 里的 VISIT/VISCAR/RITE 走 import 绑定转出）
import { actorFidgetUndo, actorFidgetApply, actorFidgetState } from './16o-actor-fidget.js';   // 批三十六：闲时小动作簇（FIDGET_ON/FIDGET_BONES/_fgState/fidgetBusy/fgAdd/actorFidgetUndo/actorFidgetApply/actorFidgetState 79 行）原样搬去 16o-actor-fidget.js
export { actorFidgetUndo, actorFidgetApply, actorFidgetState };   // 批三十六：公开导出面不变（定义在 16o；11-loop.js 仍从本模块导入这三个名字）
import { actorSwingKick, actorPose, actorTune, actorRig, actorWalk, actorVisit, actorState } from './16q-actor-probe.js';   // 批三十八：探针/调试导出簇（actorSwingKick/actorPose/actorTune/actorRig/actorWalk/actorVisit/actorState，99 行）原样搬去 16q-actor-probe.js
export { actorSwingKick, actorPose, actorTune, actorRig, actorWalk, actorVisit, actorState };   // 批三十八：公开导出面不变（定义在 16q；11-loop.js 仍从本模块导入这 7 个名字）
import { BOW } from './16r-actor-rite.js';   // 批三十九：礼仪簇 + BOW 作揖参数表（222 行）原样搬去 16r-actor-rite.js（tickVisit/tickCarriage/resetVisit/advance 仍读 BOW/RITE_BOW_T 与各状态机）
import { tickVisit, _avoidReveal, visitWeatherOK } from './16s-actor-stage.js';   // 批四十：到访舞台簇（visitWeatherOK/tickCarriage/driveTour/setGroomVisible/startVisit/避镜头/复位/走回去收尾/马夫当值/天变/tickVisit 共 19 个顶层声明 1206 行）原样搬去 16s-actor-stage.js（余部只剩 advance→tickVisit、pendingRevealOf→_avoidReveal、hooks EXTRA→visitWeatherOK）
export { visitWeatherOK };   // 批四十：公开导出面不变（定义在 16s；probe/_actor-sim/hooks.mjs 的 EXTRA 往本模块内存副本追加 __visitWeatherOK，需本文件作用域仍有该绑定）

/* 右手自然垂放时补半圈：绑定姿势的右手掌朝外（2026-10-29 老黄侧面截图），
   左手的 −90° 基准是对的，只翻右手。只在"没有端茶/抚琴/下棋/刷马/驾车"时生效，
   不碰那些已经反解过手位的动作。 */
const _palmFixR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

/* ── 帧内零分配（2026-11-24 · 第 5 批 · 执行效率）──────────────────────────────
   advance() 每帧对**每个演员**都走一遍姿态层。原写法每个演员每帧新建 set / armBaseX / handBase
   等闭包、`['Left','Right']` 数组字面量、`sd + 'IndexProximal'` 这种拼接字符串（每次拼都是新串）、
   handBase 返回的新数组 —— 纯 node 取证（outputs/_diag/alloc-scan-2026-11-24.mjs，产品默认一场）
   advance 自身约 60KB/帧，触发频繁的新生代 GC（真机上就是帧时间里的毛刺）。
   这里把它们换成模块级只读表 + 复用的临时量；数学与写入顺序一字不改（重播基线逐帧一致为证）。
   ⚠️ 重入：这些临时量只在 advance() 的单个演员迭代里用，迭代内不会再进 advance()；
      _setA / _arm* 每轮迭代开头重设，不能在迭代之外读。 */
const _BN = (() => {          // _BN.Left.IndexProximal === 'LeftIndexProximal'（与原拼接逐字相同）
  const parts = ['UpperArm', 'LowerArm', 'Hand', 'IndexProximal', 'IndexIntermediate', 'MiddleProximal',
                 'MiddleIntermediate', 'ThumbProximal', 'ThumbIntermediate', 'ThumbDistal'];
  const o = {};
  for (const sd of SIDES){ o[sd] = {}; for (const n of parts) o[sd][n] = sd + n; }
  return o;
})();
const LEG_SCALE_BONES = ['LeftLowerLeg', 'RightLowerLeg', 'LeftFoot', 'RightFoot', 'LeftToes', 'RightToes'];
/* 挥手时手掌摊开的七个指节：[骨名（已带 Right 前缀）, 起, 止] */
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

/* ── 品茶（P2「喝茶」）────────────────────────────────────────────────────────
   讲学那位文士右手端一盏，每 8~14s 把盏举到胸前再放下。两组角是反解出来的
   （outputs/_diag/actor-tea-solve.mjs / actor-tea-lift.mjs，腕到目标 0.003m / 0.061m）。
   ⚠️ **没有做"就唇"**：这件资产的长袖把整只手包住了（出图里手是袖口里一团），
      盏贴掌心时连带袖子一起被吞掉、画面上完全看不见；而且嘴边目标离肩只有 0.25m，
      真解要靠把肘抬到肩上 21cm，读作"端碗往嘴里倒"。所以改成"举到胸前"的端茶姿态，
      盏摆到**腕前 9cm**（袖口之外）才露得出来 —— 与马厩那捆草料同一条经验：
      手里的小道具必须露在父几何轮廓之外。
   ⚠️ 茶盏**不挂在手骨上**：挂上去会被腕子拧歪（这套骨架只有屈伸、没有前臂旋前）。
      盏是 holder 的子节点，每帧按腕的位置摆一次、姿态恒竖直（盏里的水面才不斜）。 */

/* 茶盏（青白瓷，与石桌上那套同材质）：盏身 + 盏里那汪茶汤。原点在**盏底中心**。
   茶汤那圈深色只在这盏里用（2cm 的小圆片、永远在盏内），不登记天气角色。 */

/* 马刷：木背 + 鬃毛刷头 + 短柄。原点在**腕心**，局部 +Z = 前臂方向（朝马身）。 */
/* ── 挥别（2026-10-29 · 老黄："右手举过头顶做再见的动作"）────────────────────
   角度由页内扫描解出（outputs/_diag/wave-solve.mjs，口径与产品 set() 一致：
   bone = base × Euler(x,y,z,'XYZ')）：
     · 肩 sx −3.30 / sz +0.20、肘 0.25 ⇒ 腕落在人物局部 (−0.185, 1.78, −0.07)，
       比头骨(1.453) 高 0.33m、离头心 0.38m（不穿头，也确实是"举过头顶"）；
     · 摆动：肩 sz ±0.22 让手腕横摆 ±11.8cm、肘 y ±0.18 再添 ±6cm
       ⇒ 合起来约 ±13cm（20~40m 外看得出在摆手）；
     · 频率 5.2rad/s（0.83Hz）—— 24fps 下每帧 0.22rad，远低于"每帧 <0.8rad"的走样线。 */
const WAVE = { sx: -3.30, sz: 0.20, ex: 0.25, ampZ: 0.22, ampY: 0.18, hz: 0.15, freq: 5.2 };

/* 每帧：呼吸 + 缓慢转头/重心。只写骨骼，不碰 root 的 position/rotation。 */


/* ── 迎客导演层 ─────────────────────────────────────────────────────────────
   见 VISIT 的注释。这里只写 a.yaw（tickRoute 在 arrived/walkOff 时早退、不碰 yaw，
   所以两者不打架），以及 bowW —— 姿态块在同一帧里读它。 */



/* 2026-10-29：GUEST_BACK_PTS 取代旧的 GUEST_HOME2（旧表从门内出发；见文件上方的路线常量）。 */

/* ── 到访导演层的相位名（2026-10-30 · 架构收口）──────────────────────────────
   ⚠️ 这是一张**纯声明表**，不是重构：分派逻辑仍然是一串 `if (v.phase === 'x')`。
   收进来的唯一目的，是让"相位名"从散落各处的字符串字面量变成**可被检查的东西**：
     · 26 个分支 × 28 处赋值，此前全靠人工对齐 —— 拼错一个字母（`'wrap'` 写成
       `'warpp'`）= 那一相位**永不执行**，整场戏静默停在那里，无报错、无告警，
       只有盯 13 分钟的画面才看得见（正是本项目反复踩的"状态全对、门禁全绿"形状）。
     · 现在 `visit-carriage-guard` 有一条断言：所有出现在赋值右侧的相位名都必须
       在这张表里（见 probe/visit-carriage-guard.mjs 的 ①f）。
   表里顺序 = 正常主线的先后（不是强制的状态图，有几个相位可跳过/可重入：
   例如 `tour` 在 wrap 前可反复回到 eface，`done` 之后等 resetVisit 回 idle）。
   改相位机时：**先加名字进这张表，再写分支**。 */
export const VISIT_PHASES = Object.freeze([
  'idle',                                  // 等条件（白昼、无雨雪、车马就位）
  'carIn',                                 // 马车进场 → 停稳 → 系马 → 客人下车
  'stow',                                  // 主人放下卷轴即出迎（2026-11-04 迎客版：不等门房通报；
                                           //   门房的迎客揖在并行状态机 RITE.b / tickRiteBoy 里演）
  'gwalk', 'face', 'bow', 'line', 'pair',  // 走到位上 → 对视 → 作揖 → 并肩 → 同行
  'hall',                                  // 进厅
  'enter', 'seat',                         // 进堂 → 入座
  'serve', 'offer',                        // 礼仪·奉茶：书童端盏入堂 → 俯身奉茶（可关）
  'tea', 'sit',                            // 主人举盏 → 对坐
  'rise',                                  // 起身
  'exit', 'eline', 'epair',                // 出厅 → 排成一列 → 并肩
  'tourgo', 'tour',                        // 去巡游起点 → 巡游中（可重入）
  'eface', 'ebow', 'wave',                 // 院门外对视 → 作揖 → 挥手道别
  'topav',                                 // 走到马车旁
  'listen',                                // 回水榭听琴
  'wrap',                                  // 收尾（等客人上车驶离）
  'done',                                  // 收场，冷却 45s
  'homing',                                // 走回原位（VISIT_POLICY.walkback，可关）→ resetVisit → idle
]);


/* 一次完整更新（时钟由调用方推进）—— tickActors 与探针的 actorStep 共用同一份，
   避免探针里再抄一遍步态口径（抄一遍 = 改产品时两边悄悄分家）。 */
/* _avoidReveal.some(r => r.o === holder) 的无闭包版 */
function pendingRevealOf(holder){
  for (let i = 0; i < _avoidReveal.length; i++) if (_avoidReveal[i].o === holder) return true;
  return false;
}

/* ── 人物可见性（2026-11-07）─────────────────────────────────────────────────
   返回该角色此刻**应该**是 visible 还是隐藏；null = 本函数不管（交给别人）。
   规则见 advance() 里的调用点注释。要点：
     · 到访演员在本场戏没结束前恒可见（戏在演，人不能半路消失）；
     · 灯会 / 烟花开着 ⇒ 夜里也有人（老黄指定的豁免）；
     · 其余按 def.hours 时段（缺省白昼 6~18），再加老口径的恶劣天气门。
   ⚠️ 这是纯函数式判定，**不写任何状态** —— 写 visible 的收口在 advance() 里那一处，
      否则"谁写了 visible"又变成两处互相覆盖（同 08b WATCHERS 的教训）。 */
const DEFAULT_HOURS = [6.0, 18.0];
/* 到访戏在用的人：戏在演 ⇒ 恒可见（演出不能半路消失）；戏散场后按普通人物时段表走。
   ⚠️⚠️ 2026-11-07 首版把 guest/laborer 也放进来，结果 actor-replay-unit 报
      "单帧可见位移 62~66m"：resetVisit 明确写了 `guest.holder.visible = false` /
      `coach.holder.visible = false`（这两位**只在到访时出场**，复位后必须藏起来），
      而本函数在 idle 时按白昼时段给他们返回 true ⇒ 正好在"瞬移回原位"那一帧被显示出来，
      门禁把它算成一次可见的闪回。规矩：**他们俩的可见性只归 VISIT 状态机管，本函数不碰。 */
const VISIT_IDS = new Set(['scholar', 'child1', 'child2']);
/* 只由到访/马厩状态机开/关的角色（本函数永远返回 null，不干预）
   ⚠️ groom 是常驻马夫，但它的显隐由 setGroomVisible() 那一套与"车夫退场"联动
      （见 resetVisit 的 setGroomVisible(true)）——昼夜门控再加一手就会两边打架。 */
const VISIT_ONLY_IDS = new Set(['guest', 'laborer', 'groom']);
function actorVisibleNow(a){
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
/* 露天站位/坐位的人（细雨天收起；见 actorVisibleNow 末段）。 */
const OPEN_AIR_IDS = new Set(['scholar', 'lady', 'go1', 'go2', 'child1', 'child2']);

/* 暖机彩排帧专用（2026-12-08）：按当前时段把人物显隐一次摆好，让彩排帧编到的 program
   与 animate 首帧一致，避免首帧因人物显隐翻转再编一批。
   口径与 tick 里的显隐段完全一致（值变了才写、跳过延时复亮名单）；
   不推进 _t、不走路由，也不置 shadowMap.needsUpdate（彩排帧紧接着自己会置）。 */
export function prewarmActors(){
  let changed = false;
  for (const a of ACTORS){
    const vis = actorVisibleNow(a);
    if (vis === null || pendingRevealOf(a.holder)) continue;
    if (a.holder.visible !== vis){ a.holder.visible = vis; changed = true; }
  }
  if (changed) markCasterBoxDirty();
  return changed;
}

/* 暖机彩排帧专用（2026-12-08 · 第二步）：advance() 里没有懒建对象，首帧卡顿来自道具/blob
   首次 visible=true 和 castShadow 翻转引出的新 program。这里在彩排帧前把它们临时全开，
   让彩排帧的 composer.render 一并编到（不能用 renderer.compile，见 11-loop 暖机段注释）。
   ⚠️ 不调 advance()、不推进 _t、不碰 det()/随机数；返回 restore()，调用方须在 finally 里调，
   visible 与 castShadow 逐个原样还回。RITE.bucket 是 3071 行懒建的，暖机时可能为 null。
   renderer / camera 由 11-loop 传入（camera 目前只做接口预留）。
   ⚠️ 局限（2026-12-09 评审 #5）：只开道具自身 visible；当时段不在场的人物（holder 隐藏）下的道具
   仍编不到 ⇒ 实际收益小于"全部道具预编译"。刻意不临时开 holder：会让不在场人物进彩排帧、改阴影包围盒。 */
export function prewarmActorProps(rdr, cam){
  void cam;
  const objs = [];
  for (const a of ACTORS){
    for (const o of [a.blob, a.riteCup, a.cup, a.brush, a.scroll, a.hay, a.riteBucket]) if (o) objs.push(o);
  }
  if (RITE.bucket) objs.push(RITE.bucket);
  const savedVis = objs.map(o => o.visible);
  const savedCast = ACTORS.map(a => (a.meshes || []).map(m => m.castShadow));
  try {
    for (const o of objs) o.visible = true;
    for (const a of ACTORS) for (const m of (a.meshes || [])) m.castShadow = true;
    markCasterBoxDirty();
    if (rdr) rdr.shadowMap.needsUpdate = true;
  } catch (e){
    restore();
    throw e;
  }
  function restore(){
    for (let i = 0; i < objs.length; i++) objs[i].visible = savedVis[i];
    ACTORS.forEach((a, i) => (a.meshes || []).forEach((m, j) => { m.castShadow = savedCast[i][j]; }));
    markCasterBoxDirty();
    if (rdr) rdr.shadowMap.needsUpdate = true;
  }
  return restore;
}

/* 马夫杂役的三个小工具（2026-11-24 · 第 5 批）：原是 advance() 里每帧新建的闭包（捕获 a / dt / H3），
   改成模块函数，参数经 _grA / _grDt / _grH 传入 —— 只在马夫那一轮演员迭代里设、用，无嵌套。 */
let _grA = null, _grDt = 0, _grH = null;
function groomDistTo(g){ const a = _grA; return g ? Math.hypot(a.pos.x - g[0], a.pos.z - g[1]) : 0; }
function groomFaceTo(g){ const a = _grA; if (g) turnToward(a, Math.atan2(g[0] - a.pos.x, g[1] - a.pos.z), _grDt); }
/* 走向一个"会动的目标"（原注释见 advance() 马夫段）。 */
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

function skirtIdent(v){ return v; }
/* 刷马的下一次间歇（原 advance() 里的 nextWait 闭包）：读 _nwA / _nwEv，刷马段开头写入。 */
let _nwA = null, _nwEv = null;
function brushNextWait(){ const a = _nwA, ev = _nwEv; return ev[0] + (ev[1] - ev[0]) * det(a.brushN++ + a.phase * 11.3); }
function advance(dt){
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
    const vis = actorVisibleNow(a);
    const pendingReveal = pendingRevealOf(a.holder);
    if (vis !== null && !pendingReveal && a.holder.visible !== vis){
      a.holder.visible = vis;
      markCasterBoxDirty();
      renderer.shadowMap.needsUpdate = true;
    }
    tickRoute(a, dt);
    /* 上车/下车：一段纯插值的短程（1~1.3s），不走步态、不取踏面 ——
       走路时脚要踩地，而上下车是"跨上去/跳下来"，本来就是一气呵成。 */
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
    /* 马夫握缰 / 系马抬手的权重（只驱动肘腕，见下面的姿态块） */
    a.coachW = approach(a.coachW, a.ride && a.def.id === VISIT.coachId ? 1 : 0, dt / 0.5);
    a.tieW = approach(a.tieW, a.tieTarget ? 1 : 0, dt / 0.6);
    /* 院子/台基面：马厩是 deferBootFirst 建的，人物 GLB 可能先到 ⇒ 头几次射线只打得到地形。
       所以头 4 秒（16 次 ×0.25s）**持续采样取最高**，之后冻结：院子面一建出来就被采用。
       只接受 [−0.4, 0.8] 的命中，免得把马厩屋顶（2.9m）当成地面。
       （第一版"打中即冻结"踩过：第一个采样点打到的正是地形 0.052 ⇒ 人整体矮 5cm。） */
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
    /* 坐凳的人**坐的是凳子**，不是脚下那块地形：石桌四周是缓坡，跟着地形走会让
       同一条凳子上的两个人一个高一个低（go2 实测比 go1 低 8cm、沉到凳面以下）。
       fixedY = 钉在 spot.y（= 凳子所在的地面高，14-props 给的）。
       被马车载着 / 上下车过渡中：高度由 ride/trip 直接给，不取踏面（否则会被拉回地面）。 */
    const gy = (a.ride || a.trip) ? a.y
      : (a.seatY !== undefined ? a.seatY
      : (a.def.fixedY ? a.def.spot.y
      : (a.def.floorRay ? (a.floorY === null ? a.y : a.floorY) : groundHeight(a.pos.x, a.pos.z))));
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
    let hopY = 0, hopCrouch = 0, hopTuck = 0;
    const he = o.hopEvery;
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
    const ad = o.armDown || 0;
    /* 逐角色垂手系数：不同资产的绑定姿势不一样（客人本来就近垂手，用主人的角会抱手） */
    const ADK = a.def.armDownK || ARM_DOWN;
    /* 自然垂手的基准角（客人/文士；其余角色为 null ⇒ 走旧的"只绕 X"口径）。
       ⚠️ 必须定义在 `if (ad > 0.001)` **外面**：下面的捧卷/端茶/作揖都要从这个基准过渡，
          写在块里就会变成"块内可见"，那三段拿不到、手会在切换时弹回旧姿势。 */
    const relaxed = RELAXED_ARM[a.def.id] || null;
    setArmCtx(relaxed, ADK, ad);      // 原 _armRelaxed = relaxed; _armADK = ADK; _armAd = ad;（2026-12-17 搬到 16c）
    const armBaseX = armBaseXOf, armBaseZ = armBaseZOf, handBase = handBaseOf;   // 原为每帧闭包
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
    if (o.scroll && !visiting && w < 0.05){
      a.scrollT += dt;
      if (a.scrollPhase === 0 && a.scrollT >= a.scrollHold){
        a.scrollPhase = 1; a.scrollT = 0;
      } else if (a.scrollPhase === 1 && a.scrollT >= SCROLL.trans){
        a.scrollPhase = 2; a.scrollT = 0;
        a.teaT = 1e-4;                                   // 卷轴放下了，端盏
        a.teaWait = o.teaEvery[0] + (o.teaEvery[1] - o.teaEvery[0]) * det(a.teaN++ + a.phase * 5.1);
      } else if (a.scrollPhase === 2 && a.teaT <= 0 && a.scrollT > 0.1){
        a.scrollPhase = 3; a.scrollT = 0;                // 喝完，把卷轴捧回去
      } else if (a.scrollPhase === 3 && a.scrollT >= SCROLL.trans){
        a.scrollPhase = 0; a.scrollT = 0;
        a.scrollHold = SCROLL.hold[0] + (SCROLL.hold[1] - SCROLL.hold[0]) * det(a.scrollN++ + a.phase * 7.7);
      }
      const u2 = a.scrollT / SCROLL.trans;
      a.scrollW = a.scrollPhase === 0 ? 1
                : a.scrollPhase === 1 ? 1 - ease01(u2)
                : a.scrollPhase === 2 ? 0 : ease01(u2);
      if (a.scrollW > 0.001){
        const w2 = a.scrollW, L = SCROLL.L, Rr = SCROLL.R;
        /* 从"自然垂手"的基准过渡（含手腕角）—— 只过渡上臂会让手在收起/捧起时闪一下。 */
        const hbL = handBase('Left'), hbR = handBase('Right');
        const exB = relaxed ? relaxed.ex : 0;
        (_SB[0] = armBaseX() * (1 - w2) + L.sx * w2, _SB[1] = L.sy * w2, _SB[2] = armBaseZ('Left') * (1 - w2) + L.sz * w2, setS('LeftUpperArm'));
        (_SB[0] = armBaseX() * (1 - w2) + Rr.sx * w2, _SB[1] = Rr.sy * w2, _SB[2] = armBaseZ('Right') * (1 - w2) + Rr.sz * w2, setS('RightUpperArm'));
        (_SB[0] = L.ex * w2 + exB * (1 - w2), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
        (_SB[0] = Rr.ex * w2 + exB * (1 - w2), _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
        (_SB[0] = SCROLL.hx * w2 + hbL[0] * (1 - w2), _SB[1] = hbL[1] * (1 - w2), _SB[2] = hbL[2] * (1 - w2), setS('LeftHand'));
        (_SB[0] = SCROLL.hx * w2 + hbR[0] * (1 - w2), _SB[1] = hbR[1] * (1 - w2), _SB[2] = hbR[2] * (1 - w2), setS('RightHand'));
        /* 握木轴：食指/中指扣住、拇指内收（比端盏更实 —— 卷轴是有重量的） */
        for (const sd of SIDES){
          (_SB[0] = 0.85 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
          (_SB[0] = 0.85 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
          (_SB[0] = 0.62 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
          (_SB[0] = 0.62 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
          (_SB[0] = -0.55 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
          (_SB[0] = -0.48 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
          (_SB[0] = -0.30 * w2, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
        }
      }
    } else if (o.scroll){
      /* 迎客期间：卷轴**在 0.55s 内收掉**，不是"啪"一下消失 —— 这一步就发生在客人面前，
         直接归零会让手里的卷轴凭空不见。收完再回到"垂手"基线。 */
      a.scrollW = Math.max(0, a.scrollW - dt / 0.55);
      if (a.scrollW <= 1e-3){ a.scrollPhase = 0; a.scrollT = 0; }
    }
    /* 手持草料：只动**左肘**（肩保持垂手），手指松松地扣着草把 —— 见 HAY_ARM。
       马车版到访时马夫在驾车/系马，草把收起（否则一手草一手缰）。
       2026-10-28 杂役状态机：a.hayHeld（抓到草 → 喂完）才持把，去草料堆的路上空手。 */
    if (o.hay && a.hayHeld && a.coachW < 0.05 && a.tieW < 0.05){
      /* 递草的慢摆（2026-10-27 老黄："没有任何动作"）：前臂 ±0.10rad、约 5.7s 一个来回，
         草把跟着手腕上下 ~7cm —— 远看是"把草往马嘴前送一送"，不是端着一动不动。 */
      (_SB[0] = HAY_ARM.ex + 0.10 * Math.sin(_t * 1.1 + a.phase), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
      (_SB[0] = 0.70, _SB[1] = 0, _SB[2] = 0, setS('LeftIndexProximal'));
      (_SB[0] = 0.70, _SB[1] = 0, _SB[2] = 0, setS('LeftMiddleProximal'));
      (_SB[0] = 0.50, _SB[1] = 0, _SB[2] = 0, setS('LeftIndexIntermediate'));
      (_SB[0] = 0.50, _SB[1] = 0, _SB[2] = 0, setS('LeftMiddleIntermediate'));
      (_SB[0] = -0.45, _SB[1] = 0, _SB[2] = 0, setS('LeftThumbProximal'));
      (_SB[0] = -0.38, _SB[1] = 0, _SB[2] = 0, setS('LeftThumbIntermediate'));
      (_SB[0] = -0.24, _SB[1] = 0, _SB[2] = 0, setS('LeftThumbDistal'));
    }
    /* ── 车夫握缰 / 系马（2026-10-23）─────────────────────────────────────────
       这只 rig 的**肩不能转**（腰带有一批顶点贴着前臂骨，见 BRUSH 的注释），所以
       驾车与系马都只动**肘 + 腕 + 指**：两条前臂抬到略高于水平、手扣住缰绳。
       视觉距离 15~25m ⇒ 读的是"两条胳膊往前伸、在胸前抓着东西"，够。
       ⚠️ 权重取 max(coachW, tieW)：两种状态互斥，但过渡帧会有短暂重叠。 */
    const rein = Math.max(a.coachW || 0, a.tieW || 0);
    if (rein > 0.001){
      const cw = rein;
      /* ⚠️ 2026-11-02 老黄："马夫上车后怎么又变成蓝色恶魔了"。
         实测（outputs/_diag/coach-ab-20261102：把骨逐个归位做 A/B）：
         抬前臂到 −1.10/−1.22 rad 时，**整片袖口（贴图是米白内衬）被前臂骨带到
         腿上摊成一团**，深蓝上身 + 米白一大团 ⇒ 远看就是"蓝色怪物"。
         手臂归位到垂下后完全消失 ⇒ 真因是"抬得太高 + 这个模型的袖子绑得很低"。
         这段只有 15~25m 的观看距离，"两条胳膊往前伸、抓着东西"就够了，
         不需要把前臂抬到胸前 —— 收小 0.35~0.4 rad，手落在膝前。 */
      if (!a.riteBucket) (_SB[0] = -0.85 * cw, _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));   // 礼仪·接马：左手拎着水桶，只用右手牵缰
      (_SB[0] = -0.72 * cw, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = 0.34 * cw, _SB[1] = 0, _SB[2] = 0, setS('LeftHand'));
      (_SB[0] = 0.34 * cw, _SB[1] = 0, _SB[2] = 0, setS('RightHand'));
      for (const sd of SIDES){
        (_SB[0] = 0.95 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
        (_SB[0] = 0.95 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
        (_SB[0] = 0.70 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
        (_SB[0] = 0.70 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
        (_SB[0] = -0.60 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
        (_SB[0] = -0.52 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
        (_SB[0] = -0.34 * cw, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
      }
    }

    /* ── 品茶（P2「喝茶」）：端着 → 抬到唇边 → 放下 ────────────────────────────
       4.2s 一个来回（抬 1.3 / 停 1.6 / 落 1.3），间歇 8~14s。
       只在**喝茶那只手**上写（右手），左臂继续走 armDown —— 两只手都端起来就成了"捧"。
       ⚠️ 与"捧卷轴"互斥：文士双手都占着卷轴时不能端盏 ⇒ 只在卷轴放下的那一相
          （a.scrollPhase === 2）才跑这段；其余时候把 sip 归零（否则低头角会冻住）。 */
    /* 同理：走路时不端盏（否则右臂被 TEA_ARM 抬到胸前，摆臂消失）。 */
    if (o.tea && (!visiting || (a.offerW || 0) > 0.001) && w < 0.05){
      let sip = 0;
      if (visiting){
        /* 迎客到访（S4）：举盏的权重由导演层给（1.2s 举到位、停 4.5s、1s 放下），
           不走"自己口渴喝一口"那套循环 —— 客人还坐着，主人不该自己灌茶。 */
        sip = a.offerW || 0;
        a.sipW = sip;
        a.teaT = 0;
      } else {
      a.teaWait -= dt;
      if (a.teaWait <= 0 && a.teaT <= 0){
        a.teaT = 1e-4;
        a.teaWait = o.teaEvery[0] + (o.teaEvery[1] - o.teaEvery[0]) * det(a.teaN++ + a.phase * 5.1);
      }
      if (a.teaT > 0){
        a.teaT += dt;
        const u = Math.min(1, a.teaT / 4.2);
        sip = u < 0.31 ? ease01(u / 0.31) : (u < 0.69 ? 1 : 1 - ease01((u - 0.69) / 0.31));
        if (u >= 1) a.teaT = 0;
      }
      a.sipW = sip;
      }
      const A = TEA_ARM.hold, B = TEA_ARM.lift;
      /* 抬手权重：sip 0→0.35 是从"垂手"抬到胸前（hold），0.35→1 才是举到颌下（lift）。
         ⚠️ 2026-10-25：原来 sip=0 就直接写 hold ⇒ 他**一整天端着一只看不见的盏**，
         出图里读成"伸手/让路"（杯子 3.9cm，被袖口挡住）。现在手垂着，喝茶才抬。 */
      const r1 = Math.min(1, sip / 0.35);
      const r2 = Math.max(0, Math.min(1, (sip - 0.35) / 0.65));
      /* ⚠️⚠️ 2026-11-12 老黄真机截图："喝茶时坐姿穿模"（手臂插进身体/椅子）。
         根因：TEA_ARM 的 hold/lift 两组角是**站姿**解出来的（见 16a-actor-props 里
         那段求解注释），而 sf 是"坐着喝茶"——人已经坐下（髋降 0.36m），这两组绝对角
         把手臂抬到**站立时**的胸前高度，等于相对坐姿多抬了 0.36m ⇒ 插进身体。
         通用坐姿补偿 SIT_ARM（见上方注释）只叠在 relaxed 分支上，而本段在其后
         **绝对覆盖**右臂 ⇒ 补偿被整个冲掉。所以这里必须自己把 sl 带上。
         做法：与 SIT_ARM 同一套加权口径（x 前摆 / z 外展 / ex 屈肘），按 sl 乘进去。
         ⚠️ 只在"正在喝茶（r1>0）"时叠 —— r1=0 时 keep 的就是 relaxed 分支已经算好的
            坐姿手位，不能再加一遍（会叠加成两倍）。 */
      const bl = armBaseX() + SIT_ARM.x * st2;
      const bz = armBaseZ('Right') - SIT_ARM.z * st2;
      const hbR = handBase('Right');
      const exB = (relaxed ? relaxed.ex : 0) + SIT_ARM.ex * st2;
      /* 2026-12-02：坐姿休息起手从 SIT_ARM 出发（r1=0 时对齐双膝手位），避免 r1∈(0,1) 先回落穿座板；
         端起到位后（r1=1）走 TEA_SIT_ARM，站姿（st2=0）逐位等价。 */
      (_SB[0] = bl * (1 - r1) + (A.sx + (B.sx - A.sx) * r2 + TEA_SIT_ARM.x * st2) * r1, _SB[1] = 0, _SB[2] = bz * (1 - r1) + (A.sz + (B.sz - A.sz) * r2 - TEA_SIT_ARM.z * st2) * r1, setS('RightUpperArm'));
      (_SB[0] = exB * (1 - r1) + (A.ex + (B.ex - A.ex) * r2 + TEA_SIT_ARM.ex * st2) * r1, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = (hbR[0] + SIT_ARM.hx * st2) * (1 - r1) + (A.hx + (B.hx - A.hx) * r2 + TEA_SIT_ARM.hx * st2) * r1, _SB[1] = hbR[1] * (1 - r1), _SB[2] = hbR[2] * (1 - r1), setS('RightHand'));
      /* 指节：虚握盏身（食指/中指弯、拇指内收扣住盏沿） */
      const cu = 0.80 + 0.10 * sip;
      (_SB[0] = cu, _SB[1] = 0, _SB[2] = 0, setS('RightIndexProximal'));
      (_SB[0] = cu, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleProximal'));
      (_SB[0] = 0.55, _SB[1] = 0, _SB[2] = 0, setS('RightIndexIntermediate'));
      (_SB[0] = 0.55, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleIntermediate'));
      (_SB[0] = -0.55, _SB[1] = 0, _SB[2] = 0, setS('RightThumbProximal'));
      (_SB[0] = -0.50, _SB[1] = 0, _SB[2] = 0, setS('RightThumbIntermediate'));
      (_SB[0] = -0.33, _SB[1] = 0, _SB[2] = 0, setS('RightThumbDistal'));
    } else if (o.tea){
      a.sipW = 0; a.teaT = 0;      // 双手占着卷轴：不端盏、也不留上一杯的低头角
    }
    /* ── 马夫杂役状态机（2026-10-28）：拿草喂马的行程，与上面的刷马循环互补 ──────
       ⚠️ 配置在 **def.chores**（不是 o=idle——这层的 o 是 def.idle，第一版写成
          o.chores 恒 undefined，状态机静默不跑：与 GO_ARM 键名拼错同族的坑）。
       行走用 giveRoute（mode once），到站看 a.arrived —— 与迎客导演层同一套机制，
       探针快进走同一条路径。 */
    if (a.def.chores && !a.riteBusy){          // 礼仪·接马期间杂役暂停（由 tickRiteGroom 驱动）
      const C = a.def.chores;
      const G3 = groomGoals(C);              // 实时站位（null = 马还没装好 ⇒ 原地待着）
      const H3 = G3 ? G3.H : null;
      a.choreT -= dt;
      a.grabW = approach(a.grabW, a.chore === 'grab' ? 1 : 0, dt / 0.45);
      /* 人在马边上（≤1.95m）且不是在跑腿 ⇒ 把马按住（刷毛/喂草时马站着不动） */
      if (H3){
        const P3 = horsePose(H3);
        const near = Math.hypot(a.pos.x - P3.x, a.pos.z - P3.z) < 1.95 &&
                     a.chore !== 'toHay' && a.chore !== 'grab';
        if (near !== GROOM_H.held){ GROOM_H.held = near; holdHorse(H3, near); }
      }
      _grA = a; _grDt = dt; _grH = H3;                 // 原为三条每帧闭包（见 groomDistTo 注释）
      const distTo = groomDistTo, faceTo = groomFaceTo, goTo = groomGoTo;
      /* 走向一个"会动的目标"：目标漂开 >0.12m 才重新给一次路线（每帧重给会把路径
         反复从当前位置重建、把绕行点抖掉）。
         ⚠️ 2026-10-29 两个真 bug 都在这段：
         ① "走满 8s 就认了"是固定值 —— 从草料堆走回来 8m、0.55m/s 要 15s，
            于是走到半路就判"到了"，人一边"喂草"一边还在往前走；
         ② **只在目标点变化时才重算路线** —— 而辕马是"车开进来之后才停到院场里"的，
            算路线那一刻它们还在路上（实测 z≈10），等他走回来时马已经停在 z≈2.2，
            旧路线正好从马身中间穿过去。现在走动期间每 1.2s 按当前马位重算一次。 */
      if (a.chore === 'idle'){
        faceTo(G3 ? G3.muzzle : null);
        if (G3 && distTo(G3.idle) > 0.55 && a.brushW < 0.05 && a.moveW < 0.1) goTo(G3.idle, C.speed, 0.45);
        /* 开程要等刷马收工（brushT 归零、权重落定），否则他一边刷马一边迈步 */
        if (a.choreT <= 0 && a.brushT <= 0 && a.brushW < 0.05){
          a.chore = 'toHay';
          a.hayHeld = false;                       // 空手去拿草
          a._goalKey = null;
          /* 去草料堆也要绕开停在院里的马（原来是一条直给路线，正好从两匹辕马中间穿过去） */
          routeToHorse(a, C.hayPt, null, C.speed);
        }
      } else if (a.chore === 'toHay'){
        /* 车可能在半路开进来停住 ⇒ 走动期间也要按当前马位重算（同 goTo 的道理） */
        a._replanT = (a._replanT || 0) + dt;
        if (a._replanT > 1.2 && !a.arrived &&
            Math.hypot(C.hayPt[0] - a.pos.x, C.hayPt[1] - a.pos.z) > 0.6){
          a._replanT = 0;
          routeToHorse(a, C.hayPt, null, C.speed);
        }
        if (a.arrived){ a.chore = 'grab'; a.grabT = C.grabDur; }
      } else if (a.chore === 'grab'){
        a.grabT -= dt;                             // ⚠️ 抓草有自己的计时（choreT 是 idle/feed 的）
        turnToward(a, C.hayYaw, dt);               // 面向草堆再抓
        /* 左臂往堆里够 + 小幅扒拉（同喂草的慢摆口径），前俯由 grabW 抬升 lean */
        (_SB[0] = -0.62, _SB[1] = 0, _SB[2] = 0.18, setS('LeftUpperArm'));
        (_SB[0] = 0.40 + 0.10 * Math.sin(_t * 2.2), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
        if (a.grabT <= 0){                         // 抓完：草把入手，走回马嘴边
          a.chore = 'back';
          a.hayHeld = true;
          a._goalKey = null;
          if (!G3){ a.chore = 'idle'; a.hayHeld = false; }
        }
      } else if (a.chore === 'back'){
        /* 马可能在他去拿草这段时间里走了 —— 每帧对一次新站位，别按旧点硬走 */
        if (!G3){ a.chore = 'idle'; a.hayHeld = false; a.choreT = 2; }
        else if (goTo(G3.feed, C.speed, 0.30)){
          a.chore = 'feed';
          a.choreT = C.feed[0] + (C.feed[1] - C.feed[0]) * det(a.placeN++ + a.phase * 3.7);
        }
      } else if (a.chore === 'feed'){
        faceTo(G3 ? G3.muzzle : null);             // 面向**此刻**的马嘴递草
        if (a.choreT <= 0){                        // 喂完：收工回去站着等下一轮
          a.chore = 'idle';
          a.hayHeld = false;
          a._goalKey = null;
          a.choreT = C.wait[0] + (C.wait[1] - C.wait[0]) * det(a.stopN++ + a.phase * 5.9);
        }
      } else if (a.chore === 'toBrush'){
        if (!G3){ a.chore = 'idle'; }
        else if (goTo(G3.brush, C.speed, 0.26)){ a.chore = 'brush'; a.brushT = 1e-4; }
      } else if (a.chore === 'brush'){
        if (G3) turnToward(a, Math.atan2(horsePose(H3).x - a.pos.x, horsePose(H3).z - a.pos.z), dt);
        if (a.brushT <= 0){                        // 一轮刷完，退回看马的站位，不在马身边干站着
          a.chore = 'brushBack';
          a._goalKey = null;
        }
      } else if (a.chore === 'brushBack'){
        if (!G3 || goTo(G3.idle, C.speed, 0.30)){
          a.chore = 'idle';
          /* 刷完立刻轮到喂草。两侧各自计时会让"间歇较短的那一项"反复抢先
             （实测喂草整整 200 秒轮不到）⇒ 这里显式把下一个杂役让给喂草；
             喂完时 brushWait 早已减到负值，下一轮自然接刷马，形成交替。 */
          a.choreT = 0;
        }
      }
    }
    /* ── 刷马（P3）：站起来、抬前臂、来回刷 —— **只动肘/腕** ──────────────────
       · 只在站着（w<0.3）时开始，走路自然打断；
       · 一轮 9.2s：0.9s 抬 / 7.4s 刷 / 0.9s 收，间歇 7~12s（其间继续前俯看马吃草）；
       · 摆动**叠加在肘上**（腕反相做"手腕带一下"），上臂一动不动 ⇒ 腰带安全
         （实测：右肘/右腕骨上挂的顶点离骨轴 ≤0.132m、无一个 >0.14m 的越界顶点）；
       · 刷子每帧按"腕 + 前臂方向 10cm"重摆，朝向 = 前臂方向（刷面正对马身）。 */
    if (o.brush){
      const ev = o.brushEvery || BRUSH.every;
      _nwA = a; _nwEv = ev;
      const nextWait = brushNextWait;               // 原为每帧闭包
      if (a.brushT <= 0){
        a.brushWait -= dt;
        /* 被马车载着 / 在驾车 / 系马 / 拿草喂草的行程中不开新一轮刷马。
           刷马站位是**马此刻身侧**（groomGoals），不再写死坐标。 */
        if (a.brushWait <= 0 && w < 0.3 && !a.ride && rein < 0.05 && a.chore === 'idle' && !a.riteBusy){
          if (a.def.chores){
            const G4 = groomGoals(a.def.chores);
            if (G4){
              a.chore = 'toBrush';
              routeToHorse(a, G4.brush, G4.H, a.def.chores.speed);
            }
          } else a.brushT = 1e-4;
        }
      }
      let bw2 = 0;
      if (a.brushT > 0){
        a.brushT += dt;
        const u = Math.min(1, a.brushT / BRUSH.dur);
        bw2 = u < 0.10 ? ease01(u / 0.10) : (u < 0.90 ? 1 : 1 - ease01((u - 0.90) / 0.10));
        if (u >= 1){ a.brushT = 0; a.brushWait = nextWait(); }   // ⚠️ 收完必须重排间歇，否则会一轮接一轮
      }
      a.brushW = bw2;
      if (bw2 > 0.001){
        const st3 = Math.sin(a.brushT * 6.2832 * BRUSH.hz);
        (_SB[0] = BRUSH.elbow * bw2 - BRUSH.amp * st3 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
        (_SB[0] = BRUSH.wrist * bw2 + BRUSH.wAmp * st3 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightHand'));
        /* 握住刷柄：食指/中指弯、拇指内收（比端茶扣得更紧 —— 刷子要受力） */
        (_SB[0] = 0.95 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightIndexProximal'));
        (_SB[0] = 0.95 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleProximal'));
        (_SB[0] = 0.70 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightIndexIntermediate'));
        (_SB[0] = 0.70 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightMiddleIntermediate'));
        (_SB[0] = -0.62 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightThumbProximal'));
        (_SB[0] = -0.55 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightThumbIntermediate'));
        (_SB[0] = -0.36 * bw2, _SB[1] = 0, _SB[2] = 0, setS('RightThumbDistal'));
      }
    }
    /* ── 抚琴：两臂前伸下探到弦上（参数 QIN_ARM + QIN_HAND，反解口径见文件头）──────
       · 只在跪坐权重上来之后才伸手（过渡帧里手不会先去按空气）；
       · **拨弦叠在指节上、不叠在肘上**：肘一动整条手臂跟着上下摆 1~2cm，而指尖只离弦
         1.2cm ⇒ 会周期性地穿进弦里。改成食指/中指交替起点，手是稳的、只有指尖在动；
       · 左右手节奏不同（左手按弦慢、右手拨弦快），两个手不会像机器一样同步。 */
    if (o.qin && k > 0.2){
      const tt = _t + a.phase;
      for (const side of SIDES){
        const P = QIN_ARM[side], H = QIN_HAND[side];
        (_SB[0] = P.sx, _SB[1] = P.sy, _SB[2] = P.sz, setS(_BN[side].UpperArm));
        (_SB[0] = P.ex, _SB[1] = P.ey || 0, _SB[2] = P.ez || 0, setS(_BN[side].LowerArm));
        (_SB[0] = H.hx, _SB[1] = H.hy, _SB[2] = H.hz, setS(_BN[side].Hand));
        const osc = Math.sin(tt * P.rate * 6.2832);
        (_SB[0] = H.curl + P.pluck * Math.max(0, osc), _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexProximal));
        (_SB[0] = H.curl + P.pluck * Math.max(0, -osc), _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleProximal));
        (_SB[0] = H.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexIntermediate));
        (_SB[0] = H.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleIntermediate));
        (_SB[0] = H.thumb, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbProximal));
        (_SB[0] = H.thumb * 0.9, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbIntermediate));
        (_SB[0] = H.thumb * 0.6, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbDistal));
      }
    }
    /* ── 对弈：一只手落到盘面、每 4.5~9s 落一次子 ─────────────────────────────
       · 两只手的基准角在 GO_ARM 里**各自反解**（不镜像，理由同抚琴）；
       · "落子"只动肘/腕/指的一点点（手走 ~5cm），头跟着点一下 ——
         真人是手腕轻轻放下，不是整条手臂抬起来砸下去。 */
    if (o.go && st2 > 0.2){
      const A = GO_ARM[o.go] || GO_ARM.go1;
      a.placeWait -= dt;
      if (a.placeWait <= 0 && a.placeT <= 0){
        a.placeT = 1e-4;
        a.placeWait = o.placeEvery[0] + (o.placeEvery[1] - o.placeEvery[0]) * det(a.placeN++ + a.phase * 7.3);
      }
      let place = 0;
      if (a.placeT > 0){
        a.placeT += dt;
        const u = Math.min(1, a.placeT / 1.4);
        place = Math.sin(u * Math.PI);          // 0→1→0
        if (u >= 1) a.placeT = 0;
      }
      for (const side of SIDES){
        const P = A[side];
        if (!P) continue;
        const d = P.place ? place : 0;
        (_SB[0] = P.sx - 0.05 * d, _SB[1] = P.sy, _SB[2] = P.sz, setS(_BN[side].UpperArm));
        (_SB[0] = P.ex + 0.10 * d, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].LowerArm));
        (_SB[0] = P.hx - 0.20 * d, _SB[1] = P.hy, _SB[2] = P.hz, setS(_BN[side].Hand));
        (_SB[0] = P.curl - 0.18 * d, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexProximal));
        (_SB[0] = P.curl - 0.18 * d, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleProximal));
        (_SB[0] = P.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].IndexIntermediate));
        (_SB[0] = P.mid, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].MiddleIntermediate));
        (_SB[0] = P.thumb, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbProximal));
        (_SB[0] = P.thumb * 0.9, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbIntermediate));
        (_SB[0] = P.thumb * 0.6, _SB[1] = 0, _SB[2] = 0, setS(_BN[side].ThumbDistal));
      }
    }
    /* ── 作揖（S2）：两手在胸前合拢 + 躯干前俯 ─────────────────────────────────
       权重 = 导演层的 bowW（0→1→0，起落各 0.7s）。只对参与迎客的两个人生效。
       ⚠️ 手位用**线性插值**从"垂手基线"过渡到 BOW 的角：bowW 自己是 ease01，
          再叠非线性会读成"弹一下"。
       ⚠️ 躯干前俯不在这里写 —— 下面的 Chest/Spine/Head 是同一批骨的最后一次写入，
          这里再 set 一遍会被覆盖（本项目踩过"设了没生效"的坑）。 */
    const bw = (a.def.id === VISIT.hostId || a.def.id === VISIT.guestId) ? VISIT.bowW : 0;
    if (bw > 0.001){
      const L = BOW.L, Rr = BOW.R, wb = bw;
      const hbL = handBase('Left'), hbR = handBase('Right');
      const exB = relaxed ? relaxed.ex : 0;
      (_SB[0] = armBaseX() * (1 - wb) + L.sx * wb, _SB[1] = L.sy * wb, _SB[2] = armBaseZ('Left') * (1 - wb) + L.sz * wb, setS('LeftUpperArm'));
      (_SB[0] = armBaseX() * (1 - wb) + Rr.sx * wb, _SB[1] = Rr.sy * wb, _SB[2] = armBaseZ('Right') * (1 - wb) + Rr.sz * wb, setS('RightUpperArm'));
      (_SB[0] = BOW.ex * wb + exB * (1 - wb), _SB[1] = 0, _SB[2] = 0, setS('LeftLowerArm'));
      (_SB[0] = BOW.ex * wb + exB * (1 - wb), _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = BOW.hand * wb + hbL[0] * (1 - wb), _SB[1] = hbL[1] * (1 - wb), _SB[2] = hbL[2] * (1 - wb), setS('LeftHand'));
      (_SB[0] = BOW.hand * wb + hbR[0] * (1 - wb), _SB[1] = hbR[1] * (1 - wb), _SB[2] = hbR[2] * (1 - wb), setS('RightHand'));
      /* 手指并拢虚握：拱手读的是"两只袖子并在一起"，指节只做"收"不张开 */
      for (const sd of SIDES){
        (_SB[0] = BOW.curl * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexProximal));
        (_SB[0] = BOW.curl * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleProximal));
        (_SB[0] = BOW.mid * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].IndexIntermediate));
        (_SB[0] = BOW.mid * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].MiddleIntermediate));
        (_SB[0] = BOW.thumb * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbProximal));
        (_SB[0] = BOW.thumb * 0.9 * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbIntermediate));
        (_SB[0] = BOW.thumb * 0.6 * wb, _SB[1] = 0, _SB[2] = 0, setS(_BN[sd].ThumbDistal));
      }
    }
    /* ── 挥手送别：右手举过头顶、左右摆 ───────────────────────────────────────
       权重 = 导演层的 waveW（0→1→0）；只对主人生效（见 WAVE 注释的角度来历）。 */
    const ww = (a.def.id === VISIT.hostId) ? (VISIT.waveW || 0) : 0;
    if (ww > 0.001){
      const sw2 = Math.sin(_t * WAVE.freq) * ww;
      const hbR = handBase('Right');
      const exB = relaxed ? relaxed.ex : 0;
      (_SB[0] = armBaseX() * (1 - ww) + WAVE.sx * ww, _SB[1] = 0, _SB[2] = armBaseZ('Right') * (1 - ww) + (WAVE.sz + WAVE.ampZ * sw2) * ww, setS('RightUpperArm'));
      (_SB[0] = exB * (1 - ww) + (WAVE.ex + WAVE.ampY * sw2) * ww, _SB[1] = 0, _SB[2] = 0, setS('RightLowerArm'));
      (_SB[0] = hbR[0] * (1 - ww) + WAVE.hz * ww, _SB[1] = hbR[1] * (1 - ww), _SB[2] = hbR[2] * (1 - ww), setS('RightHand'));
      /* 手掌摊开（垂手基准是半握）：挥手要能看出是一只张开的手 */
      for (let i = 0; i < WAVE_FINGERS.length; i++){      // 表已提到模块级（原每帧新建 7 个数组 + 拼串）
        const f = WAVE_FINGERS[i];
        (_SB[0] = f[1] + (f[2] - f[1]) * ww, _SB[1] = 0, _SB[2] = 0, setS(f[0]));
      }
    }
    /* 自然垂放的右手：掌心转回身体一侧。只在右手**没有在做事**时覆盖；
       这些动作的手位都是按原基准反解的，不能一起翻（抚琴会变成手背压弦）。 */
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
    if (a.skirt.length){
      const twoSeg = !!a.skirt[0].b;
      /* 两种坐姿各自压缩裙长、径向撑开；互斥 ⇒ 两段的系数相乘就等于取其一。
         跪坐髋到地 0.46（裙长要压到 0.55）、坐凳 0.54（压到 0.60）。 */
      const sq = twoSeg ? Math.sqrt : skirtIdent;   // 原为每帧闭包；Math.sqrt 与恒等两选一，结果逐位相同
      /* 2026-10-27：走路时裙摆**跟着腿走**。
         原先 6 片共用同一个角度（整条裙子像钟摆前后晃），摆出去的那条腿会从裙下钻出来
         —— 实测客人走路时右小腿/鞋从袍摆缺口露出约 0.2m（outputs/_diag/pose-qa/guest-feet.png，
         放大后能看到一条肉色的小腿）。改成：每片按它所在的那一侧跟着**同侧腿**的相位摆，
         前片跟得多、后片跟得少；同时裙摆加长 5%、放宽 8%（长袍走路本来就会被腿撑开）。 */
      const lenE = (1 + (sq(KNEEL.skirtLen) - 1) * k) * (1 + (sq(cs.skirtLen) - 1) * st2) * (1 + 0.05 * w);
      /* ⚠️ 2026-10-29 第三次加大走路时的撑开量：0.22 → 0.30。
         量的结果（outputs/_diag/body-2026-10-29：160 帧走姿、511 个"腿 vs 裙摆"样本）：
         **60% 的样本里小腿比最近的裙摆点还靠后，最深 0.106m** —— 也就是老黄看到的
         "袍背小腿位置穿模、露出黑影"（那不是影子，是深色**绑腿/鞋**从袍面里顶出来）。
         腿摆是 ±amp·L（≈0.20m），裙摆原来只跟到 0.76×amp ⇒ 差出来的那 5~10cm 就是窗口。 */
      const radE = (1 + (KNEEL.skirtRad - 1) * k) * (1 + (cs.skirtRad - 1) * st2) * (1 + 0.30 * w);
      /* 下段的翻转方向：跪坐 0.96（几乎对折回去）、坐凳 1.00（回到竖直、垂在膝前）
         ⚠️ 2026-10-29 试过"走路时让下段只回摆三成（swap→0.30）"，量出来**没有差别**
            （CPU 蒙皮逐顶点：最深顶出 4.4cm → 3.9cm，属相位噪声），但它会让下摆真的
            荡起来、把袍背的开衩撕得更开（出图里那道黑缝更高）⇒ **撤回**，保持原口径。
            这一条的真因见上面对 sway 的注释：能加的力臂只有髋→膝那 0.4m，
            再往上加只能换"改裙骨权重 / 改抬腿幅度"，不是调系数能解决的。 */
      const swap = k + st2 > 1e-4 ? (k * KNEEL.kneeSwap + st2 * cs.kneeSwap) / (k + st2) : 1;
      for (const sk of a.skirt){
        const front = Math.cos(sk.ang);                       // 0° = 正前 ⇒ 1
        const legSw = Math.sin(sk.ang) >= 0 ? sw : -sw;        // 跟同侧的腿（Left=+amp·sw）
        /* ⚠️ 2026-10-28 老黄："主人走路时脚和长袍有穿模"。量出来的真因是**后片几乎不摆**：
           原式 (0.55 + 0.45·front) 在后片（front=−1）只剩 **0.10 倍** ⇒ 摆动 0.03rad，
           而腿在同一时刻往后摆 0.27rad、脚在髋下 0.85m 处要挪 0.23m ⇒ 后腿直接把袍面顶穿
           （出图里那只黑鞋是从蓝袍背面戳出来的）。改成 (0.78 + 0.22·front)：
           前片 1.0、后片 0.56，前后都跟着腿走；总系数 1.35 让摆幅略大于腿摆幅。
           ⚠️ 2026-10-29 老黄再报"袍背小腿位置穿模、黑影，右脚比左脚明显"。
              换了正确的量法（outputs/_diag/skirt-skin-2026-10-29：CPU 蒙皮逐顶点、按
              主导骨分"腿/裙摆"、按 (x,y) 分箱比 z）才看清：**残余只有 1 个顶点、4.4cm**
              （在鞋后跟那一角），并不是"一大块黑"。把它压到 3.9cm 靠的是这两处：
              后片权重 0.56→0.88（(0.94+0.06·front)）、总系数 1.35→1.44、走路径向
              1.22→1.30（见 radE）。再往上加没有意义 —— 两段裙的下段按 −th 回摆、
              能加的力臂只有髋→膝 0.4m，而脚同一时刻要走 0.24m（实测把下段改成只回摆
              三成也几乎不变）。要根治得改裙骨权重或抬腿幅度，不在这条式子上了。 */
        /* 侧片少跟（2026-10-30 第 0 周热修"裙摆不再侧翻"）：±号按 sin(ang) 分边 ⇒
           两片侧片互为**反相**，而 10-28 之后它们的跟随权重被提到 0.94（几乎全幅）——
           三片向前、一片向后的下摆每步拧一次，走起来读作"裙摆往一边翻"。
           修法只动侧片：系数乘 (1 − 0.45·(1−|front|))，前/后片（|front|≈1）**原样保留**
           （0.94±0.06·front 是 10-29 按袍背穿模实测定的数，不能动），侧片压到 0.55 倍
           —— 侧片本来只该给腿让位，不需要跟着腿前后荡。 */
        const panelW = (0.94 + 0.06 * front) * (1 - 0.45 * (1 - Math.abs(front)));
        const sway = w * a.amp * 1.44 * legSw * panelW;
        /* 跪坐：前襟整片前翻（0.55+0.55·front）。
           坐凳：前襟要**压在平放的大腿上**（1.0·front），后片只轻带一点（0.18）——
                 后片跟着前翻会让裙摆从凳子背后翘起来，读成"裙子掀了"。
           ⚠️ 2026-11-02 老黄："主客坐下后跟座椅穿模"。侧片（front≈0）原来只掀 0.18，
              坐进太师椅时两片侧摆笔直垂到座面以下，正好**穿过扶手与椅腿**（出图
              outputs/_diag/hall-sit/host-side.png：一片蓝布从扶手外侧垂到地面）。
              椅子内宽只有 0.52m，靠收窄裙摆救不回来（人坐下后袍宽本来就有 0.6+），
              只能让侧片也抬到大腿高度：补 0.45·(1−|front|)，侧片 0.18→0.63，
              前片仍是 1.18、后片仍是 0.18 —— 前襟压腿、后片贴椅背的口径都不变。
              ⚠️ 这个量走 `cs.sideLift`（只有 HALL_SIT 填），**不能写死常数**：
                 写死会让石桌对弈那两位的侧摆也一起抬起来（重播基线立刻报出差异）。 */
        const th = sway
          - k * KNEEL.lift * (0.55 + 0.55 * front)
          - st2 * cs.lift * (0.18 + 1.00 * Math.max(0, front) + (cs.sideLift || 0) * (1 - Math.abs(front)));
        const ba = a.bones[sk.a], ra = a.base[sk.a];
        if (ba && ra){
          q.setFromAxisAngle(sk.axis, th);
          ba.quaternion.copy(ra).multiply(q);
          ba.scale.set(radE, lenE, radE);
        }
        if (sk.b){
          const bb2 = a.bones[sk.b], rb = a.base[sk.b];
          if (bb2 && rb){
            q.setFromAxisAngle(sk.axis, -th * swap);
            bb2.quaternion.copy(rb).multiply(q);
            /* 2026-12-10 太师椅"袍摆穿座板"（seat-edge 边段实测：主人 1400+ 条、客人 700+ 条三角边
               横穿座板，几乎全是 Skirt*b 下段）：侧片/后片的下段从髋下**竖直垂穿座面**。真布料会被
               臀部压在座面上、堆在身后，所以坐太师椅时把侧/后片的下段按 hemTuck 收短
               （前片 front≥0.5 不收，仍盖过膝头垂到小腿；侧片收一半；后片全收）。只有 HALL_SIT 填，
               石桌鼓凳/车厢等其它坐姿不受影响（重播基线可证）。 */
            const tuckW = cs.hemTuck ? st2 * Math.min(1, Math.max(0, 0.5 - front)) : 0;
            const lenB = lenE * (1 - (1 - (cs.hemTuck || 1)) * tuckW);
            bb2.scale.set(radE, lenB, radE);
          }
        }
      }
    }
    /* 号衣腰带跟髋骨（同下面几件道具：先刷一次矩阵再摆） */
    if (a.belt) updateGroomBelt(a);
    /* 礼仪·奉茶：书童手里那只盏（同主人茶盏的摆法：腕 + 正前 TEA_CUP_FWD+5cm、上 7cm，姿态恒竖直） */
    if (a.riteCup){
      const wr = a.bones.RightHand;
      a.riteCup.visible = !!a.riteCupOn && !!wr;
      if (a.riteCupOn && wr){
        a.holder.updateMatrixWorld(true);
        wr.getWorldPosition(_cupV);
        const yw = a.holder.rotation.y;
        _cupV.x += Math.sin(yw) * (TEA_CUP_FWD + 0.05);
        _cupV.z += Math.cos(yw) * (TEA_CUP_FWD + 0.05);
        _cupV.y += 0.07;
        a.holder.worldToLocal(_cupV);
        a.riteCup.position.copy(_cupV);
      }
    }
    /* 礼仪·接马：左手拎桶（桶口在腕下 2cm）；放桶时从手里线性落到地上的放置点 */
    if (a.riteBucket){
      const wl = a.bones.LeftHand;
      if (wl){
        a.holder.updateMatrixWorld(true);
        wl.getWorldPosition(_cupV);
        _cupV.y -= 0.28;
        const u = a.riteBucketU || 0;
        if (u > 0 && RITE.bucketPt){
          _cupV.x += (RITE.bucketPt[0] - _cupV.x) * u;
          _cupV.z += (RITE.bucketPt[1] - _cupV.z) * u;
          _cupV.y += (RITE.bucketY - _cupV.y) * u;
        }
        a.riteBucket.position.copy(_cupV);
        a.riteBucket.rotation.y = a.yaw;
      }
    }
    /* 正堂端坐手臂 IK（见 hallArmIK）：只管主客在堂上坐着、手里没卷轴的时候
       ⚠️ 2026-12-10 复核修：原来还要求 `a.seatY !== undefined`，而 'sit'→'rise' 那一帧
          seatY 被清空（见 tickVisit 的 rise 分支）⇒ IK 一刀切断，手臂从 IK 姿态瞬跳回
          SIT_ARM 欧拉姿态，实测四只手腕同帧跳 6~8cm。而这个条件本来就是多余的：
          hallArmIK 的权重 `wt = st2` 已经在做"坐→站"的 slerp 淡出，seatY 只是把淡出掐死。
          （石桌对弈的 go1/go2 本来就靠 `!o.go` 排除，与 seatY 无关。） */
    a._hallIK = false;
    if ((a.def.id === 'scholar' || a.def.id === 'guest') && !a.ride && !a.trip && st2 > 1e-3
        && !(a.scrollW > 0.001) && !o.qin && !o.go){
      a.holder.updateMatrixWorld(true);
      const ow = a.offerW || 0, sipBusy = (a.sipW || 0) > 0.001 && ow < 1e-3;
      a._gripW = 0;
      a._hallIK = true;
      hallArmIK(a, 'Left', st2, 0);
      if (!sipBusy) hallArmIK(a, 'Right', Math.max(st2, ow > 1e-3 ? 1 : 0), ow > 1e-3 ? Math.min(1, ow / 0.88) : 0);
    }
    if (!a._hallIK && a._fingerTouched){
      fingerReset(a, 'Left'); fingerReset(a, 'Right');
      a._fingerTouched = false;
    }
    /* 茶盏跟手：位置 = 腕 + 人物正前方 9cm + 上 2cm（摆到袖口之外，否则被长袖吞掉），
       姿态恒竖直（盏里的水面不斜）。
       ⚠️ 必须先 updateMatrixWorld —— 上面刚写完骨骼四元数，矩阵还是上一帧的
          （不刷就会"盏比手慢一帧"，抬盏那段最明显）。 */
    if (a.cup){
      const wr = a.bones.RightHand;
      /* 捧卷轴时盏收起来（两种手位互斥；不收起会"两手捧着卷轴、腕上还挂着盏"） */
      /* 捧卷时盏收起来：手里不能同时有卷轴和茶盏；
         ⭐ 但**迎客举盏（S4）例外** —— 那时卷轴已经收进袖里（scrollW=0），
         手里只有盏，必须让它露出来，否则"奉茶"只有手没有盏。 */
      a.cup.visible = a.def.idle.tea ? (!o.scroll || a.scrollPhase === 2 || (a.offerW || 0) > 0.001)
        : (a.offerW || 0) > 0.001;                 // 客人没有自饮那套：盏只在堂上举盏时出现（四改）
      if (wr){
        a.holder.updateMatrixWorld(true);
        wr.getWorldPosition(_cupV);
        const yw = a.holder.rotation.y;
        /* 自己喝茶时盏贴近腕口（9cm）；**奉茶（offerW）时再往前 +5cm、往上 +5cm** ——
           否则盏正好落在袖口里，画面上只看到一截白袖子、读不出"端着一盏茶"
           （实测：world 手腕 (−1.26,1.944,−13.30) 与盏 (−1.27,1.96,−13.21) 只差 9cm）。
           这套骨架没有前臂旋前，掌心朝不了上，所以只能靠"把盏推离袖口"来让它露出来。 */
        const ow = a.offerW || 0;
        _cupV.x += Math.sin(yw) * (TEA_CUP_FWD + 0.05 * ow);
        _cupV.z += Math.cos(yw) * (TEA_CUP_FWD + 0.05 * ow);
        _cupV.y += 0.02 + 0.05 * ow;
        /* 堂上托盏（hallArmIK 写的 _gripPos）：盏底直接落在掌心上，不再"腕前推 14cm 悬空" */
        const gw = (a.seatY !== undefined && a._gripPos) ? (a._gripW || 0) : 0;
        if (gw > 1e-3) _cupV.lerp(a._gripPos, Math.min(1, gw / 0.5));
        a.holder.worldToLocal(_cupV);
        a.cup.position.copy(_cupV);
      }
    }
    /* 刷子跟手：位置 = 腕 + 前臂方向 10cm；朝向 = 前臂方向（局部 +Z 指出去）
       ⇒ 刷面正对马身、随肘/腕一起动。同一帧里刷完骨骼才摆，理由同茶盏。 */
    if (a.brush){
      const wr = a.bones.RightHand, el = a.bones.RightLowerArm;
      const show = a.brushW > 0.04 && !!wr && !!el;
      a.brush.visible = show;
      if (show){
        a.holder.updateMatrixWorld(true);
        wr.getWorldPosition(_brV);
        el.getWorldPosition(_brE);
        _brV.sub(_brE);
        if (_brV.lengthSq() < 1e-8) _brV.set(1, 0, 0);
        _brV.normalize();                        // 前臂方向（世界）
        wr.getWorldPosition(_brE).addScaledVector(_brV, BRUSH.fwd);
        a.holder.worldToLocal(_brE);
        a.brush.position.copy(_brE);
        a.holder.getWorldQuaternion(_brQ2).invert();
        _brQ.setFromUnitVectors(_brZ, _brV).premultiply(_brQ2);
        a.brush.quaternion.copy(_brQ);
      }
    }
    /* 卷轴跟手：位置 = 两腕中点，X 轴 = 左腕→右腕，法线 = 前上方（纸面上仰 24°）。
       与茶盏/马刷同一条：先刷骨骼矩阵、再摆道具（否则道具比手慢一帧）。
       宽度按**实测手距**缩放（反解出的两手相距 0.268m ≠ 目标 0.31m），
       这样两端木轴始终落在两只手掌心里。 */
    if (a.scroll){
      const wl = a.bones.LeftHand, wr2 = a.bones.RightHand;
      const show = a.scrollW > 0.04 && !!wl && !!wr2;
      a.scroll.visible = show;
      if (show){
        a.holder.updateMatrixWorld(true);
        wl.getWorldPosition(_scL);
        wr2.getWorldPosition(_scR);
        _scC.copy(_scL).add(_scR).multiplyScalar(0.5);
        _scX.copy(_scR).sub(_scL);
        const spanW = Math.max(0.02, _scX.length());
        _scX.multiplyScalar(1 / spanW);
        const yw2 = a.holder.rotation.y;
        _scF.set(Math.sin(yw2), 0, Math.cos(yw2));                 // 人物正前（世界）
        _scY.set(0, Math.cos(SCROLL.tilt), 0).addScaledVector(_scF, -Math.sin(SCROLL.tilt));
        _scY.addScaledVector(_scX, -_scX.dot(_scY)).normalize();   // 与 X 正交（纸面才不平）
        _scZ.crossVectors(_scX, _scY).normalize();
        a.holder.worldToLocal(_scC);
        a.scroll.position.copy(_scC);
        _scM.makeBasis(_scX, _scY, _scZ);
        _scQ.setFromRotationMatrix(_scM);
        a.holder.getWorldQuaternion(_scQ2).invert();
        a.scroll.quaternion.copy(_scQ).premultiply(_scQ2);
        a.scroll.scale.set(Math.min(SCROLL.fwdMax, Math.max(SCROLL.fwdMin, spanW / SCROLL.span)), 1, 1);
      }
    }
    /* 草把跟手：**竖直**立在左手里（位置 = 腕位 + 上 5cm，朝向 = 世界上方 + 轻靠向身体），
       不跟前臂方向 —— 垂手时前臂朝下，跟它走草把就朝地了。
       同茶盏/马刷/卷轴：先刷骨骼矩阵再摆道具。 */
    if (a.hay){
      const wl = a.bones.LeftHand;
      // ④ 马夫驾车时手握缰绳，不应再抱着草料（VISCAR 驾车段 + 任何 ride 状态）
      const driving = !!a.ride || (a.tieW && a.tieW > 0.05) || (a.coachW && a.coachW > 0.05);
      a.hay.visible = !!wl && !driving && a.hayHeld;
      if (wl){
        a.holder.updateMatrixWorld(true);
        wl.getWorldPosition(_hyE);
        const feeding = a.chore === 'feed';
        _hyE.y += feeding ? HAY_ARM.up : 0.05;
        const yw2 = a.holder.rotation.y;
        const out = feeding ? HAY_ARM.out : 0.10;
        _hyE.x += Math.sin(yw2) * out;
        _hyE.z += Math.cos(yw2) * out;
        a.holder.worldToLocal(_hyE);
        a.hay.position.copy(_hyE);
        _hyQ2.setFromAxisAngle(_hyY, yw2).invert();
        if (feeding){
          /* 喂草时草梢朝马嘴斜伸（略向下），不再竖着塞进马颈。
             站位/手位按实测口鼻定位，草梢停在嘴前；路上拿草仍保持竖直。 */
          _hyF.set(Math.sin(yw2) * 0.94, -0.34, Math.cos(yw2) * 0.94).normalize();
          _hyF.applyQuaternion(_hyQ2);
          a.hay.quaternion.setFromUnitVectors(_hyY, _hyF);
        } else {
          _hyF.set(Math.sin(yw2), 0, Math.cos(yw2));
          _hyQ.setFromAxisAngle(_hyF, -HAY_ARM.lean);
          a.hay.quaternion.copy(_hyQ2).multiply(_hyQ);
        }
      }
    }
  }
}

export function tickActors(dt){
  if (!ACTORS.length) return;
  /* 单步仍不超过 50ms，但不能丢掉同一帧剩下的时间，否则低帧率时人物比环境慢一半。 */
  let remaining = Math.min(Math.max(dt, 0), 0.1);
  while (remaining > 1e-6){
    const d = Math.min(remaining, 0.05);
    addActorTime(d);
    advance(d);
    remaining -= d;
  }
}

/* 探针用：把 sim 快进 seconds 秒（软件渲染只有 1~3fps，实时等 6s 只走了 0.2s 的 sim）。
   与 tickActors 走同一份 advance()，不吃随机数、不改环境。 */
export function actorStep(seconds, quantum){
  if (!ACTORS.length) return;
  const q = quantum || 1 / 60;
  let acc = Math.min(Math.max(seconds, 0), 30);
  while (acc > 1e-6){ const d = Math.min(q, acc); addActorTime(d); advance(d); acc -= d; }
}
