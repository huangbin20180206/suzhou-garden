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




import { markCasterBoxDirty } from './09-lights.js';

/* ⚠️ WALK_ROUTE（08d-tour）与 ENV（12-env）**不能静态 import**（2026-10-24 审核）：
   那两条各多出一个环 —— 16-actors → 12-env → 08-assemble → 16-actors，
   以及 16-actors → 08d-tour → 12-env → 08-assemble → 16-actors。
   现在没炸只因为两处都只在函数体里读；谁把读操作挪到顶层就是启动白屏（TDZ）。
   一律走 00-config 的延迟绑定：ENV 由 12-env 发布进 ENV_REF.env，
   WALK_ROUTE 由 08d-tour 发布进 HOOKS.walkRoute。 */


/* 2026-12-17 硬化：IK/姿态簇搬到 16c-actor-ik.js（纯搬家）。跨模块写入只走 setArmCtx；_poseQ/_SB/setS/armBase*Of/handBaseOf 直接读。 */

/* 2026-12-17 硬化批二：材质 / 服色 / 地面采样 / 落位收尾搬到 16d-actor-finish.js（纯搬家，函数体逐字节未改）。 */

import { allHorseCapsules, groomCars, groomOccupied, groomPath } from './16f-actor-groom.js';   // 批三十三：_gA/HORSE_AVOID/groomHorse/horseOffset/pushOutOfHorses 随 groomGoals/routeToHorse 改由 16l 导入，本文件不再用
export { allHorseCapsules, groomCars, groomOccupied, groomPath };   // 批二十七：绑定来自 16f-actor-groom.js，原样转出（probe/stable-regression-guard.mjs 的 nav.* 调用零改动）
import { ACTORS, addActorTime } from './16g-actor-swing.js';   // 批二十八：共享基座 + 秋千导演簇

import { buildActors, buildSeatedActors, DEFS, seatedDefs } from './16i-actor-roster.js';   // 批三十：人物名册装配（DEF_SHAPE/DEFS/seatedDefs/buildActors/buildSeatedActors + _built/_seatedBuilt）搬去 16i-actor-roster.js
export { buildActors, buildSeatedActors, DEFS, seatedDefs };   // 批三十：绑定来自 16i-actor-roster.js，原样转出（08-assemble.js 导入与 probe/_actor-sim/hooks.mjs 的 EXTRA 零改动）



import { VISIT_POLICY, VISIT, RITE } from './16n-actor-visit.js';   // 批三十五：到访导演状态与路线常量簇（VISIT_POLICY/VISIT/CARRY/TOUR/VISCAR/RITE + 全部迎送客/游园/礼仪航点表 259 行）原样搬去 16n-actor-visit.js
export { VISIT_POLICY, VISIT };   // 批三十五：公开导出面不变（定义在 16n；EXTRA 里的 VISIT/VISCAR/RITE 走 import 绑定转出）
import { actorFidgetUndo, actorFidgetApply, actorFidgetState } from './16o-actor-fidget.js';   // 批三十六：闲时小动作簇（FIDGET_ON/FIDGET_BONES/_fgState/fidgetBusy/fgAdd/actorFidgetUndo/actorFidgetApply/actorFidgetState 79 行）原样搬去 16o-actor-fidget.js
export { actorFidgetUndo, actorFidgetApply, actorFidgetState };   // 批三十六：公开导出面不变（定义在 16o；11-loop.js 仍从本模块导入这三个名字）
import { actorSwingKick, actorPose, actorTune, actorRig, actorWalk, actorVisit, actorState } from './16q-actor-probe.js';   // 批三十八：探针/调试导出簇（actorSwingKick/actorPose/actorTune/actorRig/actorWalk/actorVisit/actorState，99 行）原样搬去 16q-actor-probe.js
export { actorSwingKick, actorPose, actorTune, actorRig, actorWalk, actorVisit, actorState };   // 批三十八：公开导出面不变（定义在 16q；11-loop.js 仍从本模块导入这 7 个名字）

import { visitWeatherOK } from './16s-actor-stage.js';   // 批四十：到访舞台簇（visitWeatherOK/tickCarriage/driveTour/setGroomVisible/startVisit/避镜头/复位/走回去收尾/马夫当值/天变/tickVisit 共 19 个顶层声明 1206 行）原样搬去 16s-actor-stage.js（余部只剩 advance→tickVisit、pendingRevealOf→_avoidReveal、hooks EXTRA→visitWeatherOK）
export { visitWeatherOK };   // 批四十：公开导出面不变（定义在 16s；probe/_actor-sim/hooks.mjs 的 EXTRA 往本模块内存副本追加 __visitWeatherOK，需本文件作用域仍有该绑定）
import { advance, actorVisibleNow, pendingRevealOf } from './16v-actor-pose-tick.js';

/* 右手自然垂放时补半圈：绑定姿势的右手掌朝外（2026-10-29 老黄侧面截图），
   左手的 −90° 基准是对的，只翻右手。只在"没有端茶/抚琴/下棋/刷马/驾车"时生效，
   不碰那些已经反解过手位的动作。 */


/* ── 帧内零分配（2026-11-24 · 第 5 批 · 执行效率）──────────────────────────────
   advance() 每帧对**每个演员**都走一遍姿态层。原写法每个演员每帧新建 set / armBaseX / handBase
   等闭包、`['Left','Right']` 数组字面量、`sd + 'IndexProximal'` 这种拼接字符串（每次拼都是新串）、
   handBase 返回的新数组 —— 纯 node 取证（outputs/_diag/alloc-scan-2026-11-24.mjs，产品默认一场）
   advance 自身约 60KB/帧，触发频繁的新生代 GC（真机上就是帧时间里的毛刺）。
   这里把它们换成模块级只读表 + 复用的临时量；数学与写入顺序一字不改（重播基线逐帧一致为证）。
   ⚠️ 重入：这些临时量只在 advance() 的单个演员迭代里用，迭代内不会再进 advance()；
      _setA / _arm* 每轮迭代开头重设，不能在迭代之外读。 */


/* 挥手时手掌摊开的七个指节：[骨名（已带 Right 前缀）, 起, 止] */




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


/* ── 人物可见性（2026-11-07）─────────────────────────────────────────────────
   返回该角色此刻**应该**是 visible 还是隐藏；null = 本函数不管（交给别人）。
   规则见 advance() 里的调用点注释。要点：
     · 到访演员在本场戏没结束前恒可见（戏在演，人不能半路消失）；
     · 灯会 / 烟花开着 ⇒ 夜里也有人（老黄指定的豁免）；
     · 其余按 def.hours 时段（缺省白昼 6~18），再加老口径的恶劣天气门。
   ⚠️ 这是纯函数式判定，**不写任何状态** —— 写 visible 的收口在 advance() 里那一处，
      否则"谁写了 visible"又变成两处互相覆盖（同 08b WATCHERS 的教训）。 */

/* 到访戏在用的人：戏在演 ⇒ 恒可见（演出不能半路消失）；戏散场后按普通人物时段表走。
   ⚠️⚠️ 2026-11-07 首版把 guest/laborer 也放进来，结果 actor-replay-unit 报
      "单帧可见位移 62~66m"：resetVisit 明确写了 `guest.holder.visible = false` /
      `coach.holder.visible = false`（这两位**只在到访时出场**，复位后必须藏起来），
      而本函数在 idle 时按白昼时段给他们返回 true ⇒ 正好在"瞬移回原位"那一帧被显示出来，
      门禁把它算成一次可见的闪回。规矩：**他们俩的可见性只归 VISIT 状态机管，本函数不碰。 */

/* 只由到访/马厩状态机开/关的角色（本函数永远返回 null，不干预）
   ⚠️ groom 是常驻马夫，但它的显隐由 setGroomVisible() 那一套与"车夫退场"联动
      （见 resetVisit 的 setGroomVisible(true)）——昼夜门控再加一手就会两边打架。 */


/* 露天站位/坐位的人（细雨天收起；见 actorVisibleNow 末段）。 */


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



/* 走向一个"会动的目标"（原注释见 advance() 马夫段）。 */



/* 刷马的下一次间歇（原 advance() 里的 nextWait 闭包）：读 _nwA / _nwEv，刷马段开头写入。 */
















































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
