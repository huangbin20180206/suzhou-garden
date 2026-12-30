// 11k-frame-stages.js — frameWork() 的纯帧阶段实现（2026-12-25 批一百零二）。
// 单向依赖叶子：只 import 上游模块，不 import 11-loop.js。
import { WIND, waterNormalTex, waterSurface } from './01-materials.js';
import { ENV, REEL, tickLinger, tickLightning, tickFireworks, tickMeteors, hash21Lantern, lanternGroups, effectiveWeather, mixInto, applyEnv, presenceRev, shadowLapseOn, fxGates, tickLampVol, SEASON_DEMO, advanceSeasonDemo, timeLabelNow, weatherTag, ENV_SEASON } from './12-env.js';
import { updateWind, windClock } from './2b-wind.js';
import { ACTIVE_QUALITY, scene, skyMesh, camera, renderer, rainbowMesh, controls, SUPERSAMPLE } from './02-scene.js';
import { FOG_BANKS, CENSER_SMOKE } from './06b-atmos.js';
import { MIST, MIST_WHITE } from './06j-herbs.js';
import { tickActors, actorFidgetUndo, actorFidgetApply } from './16-actors.js';
import { tickBySteps } from './00b-fixedstep.js';
import { tickGroomFeed, updateWatchers, dragonflies, perchShowOK, swimTurtles, swimDucks, koiGroup, updatePerchingDragonflies, updateGooseFlock, updateSmallBirds, updateMacaws, figures, updateCamFly, updateTour, updateDemo, updateIntro } from './08-assemble.js';
import { tickStableLife } from './15-stable.js';
import { updateBreathEnv, tickFigureBreath } from './06n-breath.js';
import { windNature, koiOrbitDir, koiSpeedMul, KOI_SWIM, koiBeat, koiBreachRate, koiBreachWeight, koiCruiseDepth, koiDepthBase, koiPitchTarget, natureGates } from './12a-presets.js';
import { worldLights } from './12d-lantern.js';
import { KOI_ORBITS, KOI_BEHAVIOR, koiStartleEnergy, koiBehaviorOffset, nearestBait } from './06g-koi.js';
import { CFG, TAU, HOOKS } from './00-config.js';
import { POND_RADII, renderRefraction } from './05-water.js';
import { spawnRipple } from './06f-ripple.js';
import { animLodAccum, transitionShadowDue } from './00a-quality.js';
import { updateBlinds } from './14-props.js';
import { tickFigureAction } from './08b-figures.js';
import { RAIN_WIND, sunMoteOpacity, lensWindScreen } from './00c-ux.js';
import { gradePass, composer } from './10-post.js';
import { QOS_CTL as QOS, AA } from './11j-quality.js';
import { _enforceRevealVisibility, tickStandaloneReveal } from './11g-reveal.js';
import { afterIntroTick, guideTouchUI } from './11h-guide.js';
import { TURTLE_WAKE, TURTLE_WAKE_STATS } from './11r-koi-tune.js';

const MIST_SOFT = (() => { try { return !/[?&]mistsoft=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
export function tickFrameWindLantern(){
WIND.uTime.value = windClock;         // 读仍走 live binding，与推进同源
updateWind(windClock);
/* 灯笼秋千摆（2026-09-17 用户："这个灯也应该晃动"）：
   灯笼是 Group（体 + 吊绳 + cap），**顶点位移风场管不到它**。
   每帧按"挂点为轴、整体轻摆"的秋千模型微摆 —— 摆幅与 WIND 的阵风强度联动，
   狂风下摇曳、微风不动；每盏独立相位（hash 自身 x/z 坐标），不"齐刷刷"。
   摆角上限 0.03 rad（~1.7°），吊绳 1m 下摆幅 ≈3cm，与"真实灯笼风里晃几厘米"一致。 */
/* 灯笼单摆（2026-09-17 用户："这个灯也应该晃动" → 再修"连接处在动，不科学"）：
   lanternGroups 里存的是**原点落在挂点**的 pivot（见 makeLanterns），所以这里的
   rotation 就是真单摆：挂点位移恒为 0、绳下端随离支点的距离线性增大、
   灯笼中心在绳下端之下因而位移**略大于**绳下端 —— 正是用户要的三条。
   摆幅与 WIND 阵风联动：狂风摇曳、微风不动；每盏独立相位，不"齐刷刷"。
   摆角上限 0.045 rad（~2.6°）：游廊绳长 0.675m → 绳下端 2.3cm、灯笼中心（离支点 0.88m）3.1cm；
   堂前绳长 1.265m → 灯笼 5.1cm。都远小于灯笼与柱、栏的距离，不会穿模。 */
/* 2026-09-19 老黄："狂风暴雨的场景下灯笼几乎没动"。
   旧式 `min(0.045, windGlobal*0.04 + windStrength*0.02)` 有两个毛病：
     ① **幅值太小**：暴雨台风档 windGlobal≈1 也只给到 0.04 rad（2.3°），
        堂前摆臂 1.47m → 位移 5cm；游廊摆臂 0.88m → 3cm。远距离看等于没动。
     ② **摆频固定 0.8 rad/s**（周期 7.9 秒）：又小又慢，肉眼直接判为"静止"。
   现在两件事一起改：幅值指数式放大到 0.16 rad（9.2°）、摆频随风力从 1.05 提到
   3.05 rad/s（周期 6.0s → 2.1s）——受迫摆动本来就是风越大摆得越快。
   ⚠️ 净空已量过（probe/_lantern-clearance.mjs）：最紧的一盏（游廊 x=13.2）
      水平净距 0.853m、摆臂 0.88m；0.16 rad 只走 0.140m，离撞柱差 6 倍，不会穿模。 */
/* 阵风权重 0.35（不是 0.55）：风和日丽也会起阵风（峰值 0.7~1.1），全权重会把晴天的
   灯笼推到 4.5° —— 那已经不像"微风"。0.35 时晴天峰值 ≈3°，暴雨台风档仍吃满 0.16 rad。 */
const windNorm = Math.min(1, WIND.uWindGlobal.value + WIND.uWindStrength.value * 0.35);
const lanternSway = 0.005 + 0.155 * Math.pow(windNorm, 1.25);
const swayOmega = 1.05 + 2.0 * windNorm;              // 摆频：微风慢摆、狂风快摆
const wv = WIND.uWindVec.value;
for (const pivot of lanternGroups){
  const h = hash21Lantern(pivot.position.x * 0.7, pivot.position.z * 0.7);
  /* 摆动方向**跟随全局风向**（2026-09-18·L1 风向调度器落地后必须同步）：
     单摆绕"水平面内垂直于风向的轴"摆，灯笼才会朝着风推的方向偏。
     原来 x/z 两条轴各自跑一个正弦 = 又一个小椭圆，而且风向转了灯笼还在原方向摆。
     推导：rotation.z 角 a 把绳下端推向 +x，故 rot.z = a·W.x；
           rotation.x 角 b 把绳下端推向 −z，故 rot.x = −a·W.z（W.y 即世界 z 分量）。 */
  const a = Math.sin(windClock * swayOmega + h * 6.28) * lanternSway;
  pivot.rotation.z = a * wv.x;
  pivot.rotation.x = -a * wv.y;
}
}

export function tickFrameEnvAtmos(dt, simState, wnOut){
tickLinger(dt, REEL.on ? REEL.speed * dt : 0);
/* 路灯烛火摇曳（2026-10-18 · 老黄："石头灯要加灯光（带随机摇曳效果）"）：
   8 盏路灯各有确定性相位（布点序号派生，不吃随机流，保证门禁复现；2026-10-19 南门口一对撤掉）。
   双层正弦（11.3/27.7 rad/s 两档抖）+ 偶发下凹（pow12 只在波峰附近开口，
   烛火被风压一下的闪），合成钳在 [0.80, 1.12]，白天 lamp=0 时恒 0。
   ⚠️ 必须放在过渡块**之后**：过渡里 applyEnv 会按旧 flick 重写 intensity，
   这里按新 flick 再合成一次，以这里为准。 */
for (const L of worldLights){
  const ph = L.userData.flickPh;
  if (!ph) continue;
  const f = 1 + 0.05 * Math.sin(simState.time * 11.3 + ph[0])
            + 0.035 * Math.sin(simState.time * 27.7 + ph[1])
            - 0.18 * Math.pow(Math.max(0, Math.sin(simState.time * 0.63 + ph[2])), 12);
  L.userData.flick = Math.min(1.12, Math.max(0.80, f));
  L.intensity = L.userData.base * ENV.cur.lamp * L.userData.flick;
}
/* 电闪雷鸣（2026-09-30）：必须在 ENV 过渡块**之后**推进 —— 过渡里的 applyEnv 会覆写
   sun/amb/hemi/曝光，顺序反了闪光会被压掉。只在 weather==='thunder' 时真正触发。 */
tickLightning(dt, simState.time);
/* 春节烟花（2026-10-05 · 冬季限定）：与闪电**同一个理由**排在 ENV 过渡块之后 ——
   它同样写 sun/amb/hemi 的强度与颜色，applyEnv 会覆写，顺序反了染光会被压掉。
   时钟自己按仿真 dt 累加（帧率无关；与闪电/雾/云不共用相位，互不干扰）。 */
tickFireworks(dt);
/* 流星雨（2026-10-10）：排在烟花之后 —— 它**不写任何灯**（只画天上的光痕），
   所以与闪电/烟花的顺序无关；放这里只为读起来与其它"天上效果"挨着。
   时钟同样按仿真 dt 自己累加（帧率无关，私有相位）。 */
tickMeteors(dt);
/* 马厩那 6 匹马的"生活"（2026-10-11）：低头吃草 / 摇尾 / 抬蹄 / 抬头抖颈 / 冬天口鼻白雾。
   ⚠️ 它只写**自己的**材质 uniform（着色器伪蒙皮）与自己的白雾实例矩阵 —— 不碰 root 的
   visible/position/rotation，也不写任何全局灯光（与闪电/烟花/流星同一条纪律）。 */
updateBreathEnv();      // polish7：呵气可见度（苏州气候气温）+ 白气着雾色，人 / 马两路共用
tickStableLife(dt);
/* P1 半写实人物：只写骨骼（以绑定姿态为基准），不碰 root / 灯光 / 材质。 */
/* 2026-11-24 · 第 5 批：经 tickBySteps 按策略调。2026-11-25 起默认开 = 每个固定步各调一次 tickActors(1/60)；
   ?perstep=0 ⇒ 旧口径 tickActors(simState.steps×1/60) 一次（与原 tickActors(dt) 逐字相同），见 00b FIXED_STEP_POLICY。
   simState.steps 即本帧 stepSim 推进的整步数；0 步的帧开启口径不调（tickActors(0) 本来也不推进）。
   ⚠️ 四份 legacy 重播基线锁的是"关"口径；产品默认口径由 carriage-walkback-perstep 基线锁。 */
actorFidgetUndo();                     // 闲时小动作：先撤回上一帧的增量，advance 看到的骨骼与无小动作时逐位相同
tickBySteps(simState.steps, tickActors);
actorFidgetApply(dt);
/* 马夫递草料（2026-10-11）：只转他自己的肩枢轴组 —— 不碰 root、不写灯光。 */
tickGroomFeed(dt);
/* 看烟花的一家人（2026-10-05 · 老黄："大人带着孩童在左侧草皮上欣赏烟花，孩子们欢呼雀跃"）：
   动作全部写在 root 与人体之间的 pivot 层，只写 pivot（loop 写的 root.visible/position.y/
   rotation 一律不碰 —— 碰了就是两处互相覆盖）。门控在 pivot.visible 里，与烟花同口径。 */
updateWatchers(dt, simState.time);
const rainNow = ENV.cur.rainAmount || 0;
WIND.uRain.value = rainNow;                 // 雨打枝叶：与风无关的那部分抖动
/* 风皱池面（2026-11-26 · 12a windNature ⑧）：风档大时池面跟柳条一起碎；晴 / 薄雾恒 0，低档关。 */
const _wn = windNature(WIND.uWindGlobal.value, ENV.cur.windMul, ENV.season, ACTIVE_QUALITY.natureFx, wnOut);
const chopNow = _wn.chop;
waterNormalTex.offset.x += dt * (0.014 + 0.22 * rainNow + 0.10 * chopNow);
waterNormalTex.offset.y += dt * (0.009 + 0.17 * rainNow + 0.07 * chopNow);
if (waterSurface){
  /* ⚠️ 这行与 WIND.uTime 是**同一个 uniform 对象**（水面 shader 直接引用了它，见
     makeWater 段 `shader.uniforms.uTime = WIND.uTime`）—— 写墙钟 t 会把上面刚写进去的
     windClock 覆盖掉，风的相位又回到"每帧跳 8.4 秒"。必须同源。 */
  waterSurface.material.uniforms.uTime.value = windClock;
  waterSurface.material.uniforms.uRain.value = Math.min(1, rainNow + chopNow);   // 雨点 + 风皱同一条高频扰动
}
/* 低空云雾：色随雾色、浓度随雾密度 —— 所以调环境那一处就够了，不用再来一遍。
   ⚠️ 相位吃 windClock（累加 dt），与枝叶/水面同源：吃墙钟会在低帧率下每帧跳
   一大段，"袅绕"变成"抽搐"（见 MEMORY 铁律）。 */
{
  MIST.uTime.value = windClock;
  MIST.uColor.value.copy(scene.fog.color);
  /* 向白提足：雾本质是散射光，暮色的橙雾铺满水面会"脏"并拉出橙黑横条
     （2026-09-21 走查 F5），0.22→0.34 让雾读成暖灰而不是橘色缎带。 */
  const mf = MIST_SOFT ? Math.min(1, ((ENV.cur.bankHall || 0) + (ENV.cur.bankBamboo || 0) + (ENV.cur.bankRockery || 0)) / 0.24) : 1;
  MIST.uColor.value.lerp(MIST_WHITE, 0.10 + 0.24 * mf);
  /* 浓度跟着 fogDensity 走（正午 0.0052 → 暮 0.010；mist 底浓 1.8 × 时辰档
     mistMul 0.72~1.45 随时辰呼吸，见 12-env 的 applyWeatherTo 活雾注释）：
     同一套 0.0045~0.011 的量表，因此晨昏天然更"雾"，正午只是淡淡一层。
     整体基数 0.17+0.33·mt → 0.10+0.22·mt：片数减了，单片浓度也要再收，
     否则 20 片叠透仍把远池盖白。 */
  const mt = Math.max(0, Math.min(1, (scene.fog.density - 0.0045) / 0.0065));
  /* 下雨时压掉：暴雨里"雨幕"已经是主角，再叠雾会糊成一片灰汤 */
  MIST.uOpacity.value = (0.10 + 0.22 * mt) * (0.38 + 0.62 * mf) * (1 - 0.45 * Math.min(1, rainNow));
  /* 两团"半遮半掩"活雾（正堂 / 竹林）：淡入值随时辰由 ENV 参数驱动
     （applyWeatherTo 已按天气归零、mistMul 密度档已乘进 scene.fog）；
     漂移相位与雾色与雾絮场同源 —— 雾团与低层纱是一体的。 */
  FOG_BANKS.hall.uTime.value = FOG_BANKS.bamboo.uTime.value = windClock;
  FOG_BANKS.hall.uColor.value.copy(MIST.uColor.value);
  FOG_BANKS.bamboo.uColor.value.copy(MIST.uColor.value);
  FOG_BANKS.hall.uOpacity.value = ENV.cur.bankHall || 0;
  FOG_BANKS.bamboo.uOpacity.value = ENV.cur.bankBamboo || 0;
  /* 2026-09-29 增两团：桥洞烟雨 / 假山晨雾（同上套路，随时辰淡入） */
  FOG_BANKS.bridge.uTime.value = FOG_BANKS.rockery.uTime.value = windClock;
  FOG_BANKS.bridge.uColor.value.copy(MIST.uColor.value);
  FOG_BANKS.rockery.uColor.value.copy(MIST.uColor.value);
  FOG_BANKS.bridge.uOpacity.value = ENV.cur.bankBridge || 0;
  FOG_BANKS.rockery.uOpacity.value = ENV.cur.bankRockery || 0;
  /* 2026-11-22 增：池面晨雾（同上套路随时辰淡入，ENV.cur.bankPond 见 12a） */
  FOG_BANKS.pond.uTime.value = windClock;
  FOG_BANKS.pond.uColor.value.copy(MIST.uColor.value);
  FOG_BANKS.pond.uOpacity.value = ENV.cur.bankPond || 0;
}
// 云层缓慢漂移（天空球只有一张材质）
/* ⚠️ B2 修复（2026-09-20）：云的 uTime 必须吃**累加仿真时钟** windClock，不能吃墙钟 t。
   与枝叶/水面/雾同一个坑：软渲染一帧 8.4s，墙钟每帧跳 8.4s → 云不是"飘"而是"瞬移"，
   探针低帧率下云影采样也不稳定。真机 60fps 两者等价。 */
skyMesh.material.uniforms.uTime.value = windClock;
}

export function tickKoiBases(dt, t, koiCruiseMul, koiBases, koiPeersArr, fishes){
const bases = koiBases; bases.length = 0;
for (const f of fishes){
  const d = f.userData;
  /* 惊鱼加速：读取本鱼当前惊扰能量（0 起，上限约 1.6），乘进推进速度。
     只改"走得快一点"，不改轨道形状 ⇒ 惊散后仍回到原轨道，不会迷路。 */
  const koiE = koiStartleEnergy(f.position.x, f.position.z, t);
  /* 2026-12-02 游姿：① koiOrbitDir —— 奇数号轨道顺时针，相邻同心轨道对向而行（不再全池同向转盘）；
     ② koiSpeedMul —— "发力—滑行"交替（均值 1，平均周期不变）。d.smul 留给下面的摆尾用。 */
  d.smul = koiSpeedMul(t, d.phase);
  d.t += koiOrbitDir(d.orbit) * dt * d.speed * d.smul * (ENV.cur.koiSpeed || 1) * koiCruiseMul * (1 + koiE * 0.5);   // 季节：冬季迟缓
  const o = KOI_ORBITS[d.orbit];
  /* 轨道半径慢摆：两段正弦合计仍 ≤ ±0.06（与 koi-orbit 门禁扫的 j ∈ [0.66, 1.06] 同界），但不再是单一正弦的规整呼吸。 */
  const j = d.jitter + (Math.sin(t * 0.35 + d.phase) * 0.62 + Math.sin(t * 0.83 + d.phase * 2.3) * 0.38) * 0.06;
  /* ⚠️ 锦鲤越岸穿模（2026-09-17 修）：holder 是 **koiGroup 的子节点**，
     f.position 是局部坐标，父组已经在世界 z=+3（= 池心，水面/池底/驳岸三处都是这个偏移）。
     原来这里又写了一次 `koiGroup.position.x/z`，等于把父组偏移叠加两遍 ——
     三条轨道整体南移 3m，右瓣在 z_local≈5.97 顶到岸线（岸 6.2）、贯穿轨道在收腰处
     z_local≈5.54 越过 4.1 的腰，鱼就骑到草皮上了。
     轨道参数 cx/cz 本来就是**池局部坐标**，直接写即可；世界坐标由父组给。
     （泳龟是 world 的直接子节点，没有父组偏移，所以下面那段必须保留 —— 别照抄删掉。） */
  /* 2026-10-27 复核 C1：base/peer 对象改成每条鱼一份持久复用（d.base / d.peer），
     不再每帧新建 —— 字段口径不变。 */
  const b = d.base || (d.base = { f, d, o, bx: 0, bz: 0 });
  b.o = o;
  b.bx = o.cx + Math.cos(d.t) * o.a * j;
  b.bz = o.cz + Math.sin(d.t) * o.b * j;
  bases.push(b);
}
/* cohesion 的"同伴位置"＝同帧**基准点**（不含任何行为偏移）—— 见上"两遍走"注释。
   2026-10-27 复核 C1：peer 数组与其元素对象都改为复用。 */
let koiPeers = null;
if (KOI_BEHAVIOR.cohesion){
  koiPeers = koiPeersArr; koiPeers.length = 0;
  for (const b of bases){
    const p = b.peer || (b.peer = { x: 0, z: 0 });
    p.x = b.bx; p.z = b.bz;
    koiPeers.push(p);
  }
}
return { bases, koiPeers };
}

function koiSwimDrift(f, d, o, bx, bz, dt, t, koiPeers, K){
/* ── 行为偏移（避障 + 惊鱼 + 聚散）叠加在轨道点之上 ──
   ⚠️ 三条纪律：① 叠加在**基准轨道点**上，不是叠加在 f.position 上（否则逐帧累积漂移）；
   ② 偏移量自身有界（合计 ≤2.6m）且已在 06 内过 pondClamp；
   ③ 后面原有的 0.95×POND_RADII 夹紧与投喂路径**继续保留**，投喂优先、行为让位。
   无行为时偏移恒为 0 ⇒ 逐字等价于原公式（koi-orbit / koi-feed 门禁不受影响）。 */
if (KOI_BEHAVIOR.avoid || KOI_BEHAVIOR.startle || KOI_BEHAVIOR.cohesion){
  const bo = koiBehaviorOffset(bx, bz, t, koiPeers);
  /* ── 二轮（2026-09-28）：给"生效偏移"加每鱼平滑趋近（帧率无关指数缓动，τ=0.25s）──
     互推的每帧振荡修掉后，避障层还剩一处天然不连续：汀步是 11 块相连的圆阵，
     鱼贴墙横穿时每换一块"最近石头"，推力的横向分量就翻一次向（90s 长录实测
     鱼#2 贴墙段 24 次单帧 0.1~0.26m 跳位 ＝ 用户看到的"中线鱼从右到左瞬移"）。
     低通把任何目标突变都摊成 ~0.25s 的滑动：回避行为不变，只是不再瞬移。
     ⚠️ 行为全关时走 else 清零平滑态 ⇒ 重新打开不会带着旧偏移跳一下。 */
  if (d.avox === undefined){ d.avox = 0; d.avoz = 0; }
  const kS = 1 - Math.exp(-dt / 0.25);
  d.avox += (bo.dx - d.avox) * kS;
  d.avoz += (bo.dz - d.avoz) * kS;
  f.position.x += d.avox; f.position.z += d.avoz;    // 字段是 dx/dz（已含池域夹紧）
} else {
  d.avox = 0; d.avoz = 0;    // 行为全关：生效偏移清零，"无行为=逐字原公式"保持成立
}
/* 默认朝向 = 轨道切向（按本轨道方向）；真正的朝向由循环末尾"按实际位移对齐"决定，这里只给首帧 / 悬停时的初值。
   ⚠️ 2026-12-02 删掉了 `rotation.z = sin(t*4)*0.1`：模型前向是 +x，绕 z 是俯仰 ⇒ 鱼一直在点头。
   俯仰 / 侧倾 / 摆尾改在循环末尾按真实运动算（见"游姿"块）。 */
if (d.head === undefined){
  const dir = koiOrbitDir(d.orbit);
  d.head = Math.atan2(-(o.b * Math.cos(d.t)) * dir, -(o.a * Math.sin(d.t)) * dir);
  d.pitch = 0; d.roll = 0; d.beat = d.phase; d.y0 = null;
  d.depthBase = koiDepthBase(d.phase, d.jitter);
}

/* ── 投喂吸引（计划书 Phase 3 第 6 项）────────────────────────────────
   有饵时把"轨道位置"按权重 `aw` 插值到饵点旁的一个**簇位**；饵到期后 aw 平滑回 0
   ⇒ 鱼沿插值路径滑回原轨道（d.t 一直在推进 ⇒ 回位即归队，不会"迷路"）。
   · 簇位绕饵缓慢公转（`t*0.5`）：鱼聚在饵边**打转抢食**，同时避免"到位后朝向退化"
     （位置与目标重合 ⇒ 方向向量为 0 ⇒ 朝向会突变成 0）。
   · 每条鱼的簇位半径/初相由 orbit+phase 定死 ⇒ 11 条不会叠在一点。
   · **无饵时 aw=0** ⇒ 下面的插值/朝向混合全被跳过，逐字等价于原公式
     （koi-orbit 门禁守的"鱼在各自轨道取值域内"因此不受影响）。 */
const bait = nearestBait(f.position.x, f.position.z);
if (d.aw === undefined){ d.aw = 0; d.baitAng = d.phase * 1.7; }
const awTarget = bait ? 1 : 0;
/* 斜坡：3.0s 靠拢（远者约 2m/s，够快但不瞬移）、2.5s 散开
   ⇒ 满足验收"3 秒内 ≥3 条转向"与"散开后 10 秒内恢复轨道"。 */
d.aw += Math.sign(awTarget - d.aw) * dt / (awTarget > d.aw ? 3.0 : 2.5);
d.aw = Math.max(0, Math.min(1, d.aw));
if (d.aw > 0.001 && bait){
  const cr = 0.35 + 0.45 * (((d.orbit * 0.37) + d.phase) % 1);
  const ca = d.baitAng + t * 0.5;
  const cx = bait.lx + Math.cos(ca) * cr, cz = bait.lz + Math.sin(ca) * cr;
  f.position.x += (cx - f.position.x) * d.aw;
  f.position.z += (cz - f.position.z) * d.aw;
  /* 朝向不在这里定 —— 2026-09-29 起，鱼头统一由"本帧实际位移方向"决定
     （fx0/fz0 已在循环顶捕获，见循环末尾的朝向兜底块）：鱼食在身后时鱼会
     先调头、再朝前游到饵点，不再倒退着/侧滑着漂过去（老黄截图反馈）。 */
}
/* 半径夹紧：防"轨道点 → 饵点"的直线插值在葫芦形**收腰**处切出池外。
   阈值 0.95×POND_RADII（≈0.87× 岸线）远大于轨道半径 ⇒ 无饵时不触发（不扰动门禁）。 */
const rr2 = Math.hypot(f.position.x, f.position.z);
if (rr2 > 1e-6){
  let ang2 = Math.atan2(f.position.z, f.position.x); if (ang2 < 0) ang2 += TAU;
  const ri2 = Math.min(POND_RADII.length - 1, Math.floor(ang2 / TAU * POND_RADII.length));
  const cap = POND_RADII[ri2] * 0.95;
  if (rr2 > cap){ const k2 = cap / rr2; f.position.x *= k2; f.position.z *= k2; }
}
  return bait;
}

function koiSwimDepth(f, d, dt, t, bait, K){
let bw = 0;
if (K.breach.on && !d.rising && t >= d.riseAt){ d.rising = true; d.riseT0 = t; d.breachRippled = false; }
if (d.rising){
  const e = t - d.riseT0, rd = KOI_SWIM.breachDur;
  if (e >= rd){
    d.rising = false;
    /* ⚠️ 跃水**间隔**才是"涟漪泛得频繁"的真旋钮（2026-09-26 用户："鱼游出水面会泛起涟漪的频率太过频繁"）。
       一次跃水 = 上浮 + 破水 + 沉回，破水与入水**各**触发一次落圈（见下）⇒ 事件数 = 落圈数 ÷ 2。
       11 条鱼、间隔中位 18s ⇒ 事件 11/18×60 = 36.7 次/分、落圈 73 次/分；
       加两只泳龟的 1.5~2.7s 尾迹（56 次/分）⇒ 池面合计 **实测 120 次/分、平均每 0.5s 一圈**，
       池子长期有活涟漪，"偶发一记"读成了"持续不断"（见 spawnRipple 上方 REFLECT_FULL_ON_FISH 注释）。
       取 **floor 9s + spread 48（中位 33s）**：事件 11/33×60 = **20 次/分**、落圈 **40 次/分**，
       回到"每隔几秒偶有一条鱼破水"的合理水位，且不牺牲"游着游着忽然一条窜出水面"的生气。
       ⚠️ `Math.random()` 调用**次数仍为 1**、**位置仍在原处**（运行期效果，不吃布局流 rr()）——
         改的是系数不是流拓扑，全局 rnd 序列零漂移（layout-fingerprint 基线不动）。
       ⚠️ 下界 9s 保留：不能短到"鱼刚沉回去就又窜起来"（那才叫机械）。
       ⚠️ 初值 `riseAt`（06-vegetation 的 KOI_DRAW.rise = Math.random()*18 + 6）**未动**：
         它只决定开场多久起第一条鱼，与稳态频率无关。 */
    /* ÷ koiBreachRate（批次 2 · A）：冬季巡游 0.42 ⇒ 跃水频率 ×0.25（冷水鱼不跃）；夏 / 春 / 秋 = 1 逐字不变。
       Math.random() 调用次数与位置不变（全局流拓扑零漂移，同上）。 */
    d.riseAt = t + (K.breach.floor + Math.random() * K.breach.spread) / koiBreachRate(ENV.cur);
  } else {
    bw = koiBreachWeight(e, rd);          // 0→1→0：上浮 · 唼水 · 下潜
  }
}
/* 深度：巡游深度（每鱼一个基值 + 慢潜浮）与冒头深度按 bw 插值。水面在 CFG.water + 0.06。 */
const cruiseD = koiCruiseDepth(t, d.phase, d.depthBase);
const depth = cruiseD + (KOI_SWIM.breachDepth - cruiseD) * bw;
f.position.y = CFG.water + 0.06 - depth;
/* 深水压暗：每条鱼自己的材质（06g 挂载时已逐鱼克隆），越深越偏池水色 ⇒ 俯视也看得出"潜"。 */
if (d.mats){
  const k = Math.max(0, Math.min(1, (depth - 0.10) / 0.30)) * 0.22;   // 最深处也只偏 22%：要看得出深浅，但鱼不能消失
  for (let mi = 0; mi < d.mats.length; mi++){
    const m = d.mats[mi], c0 = d.matC0[mi];
    m.color.setRGB(c0.r + (0.17 - c0.r) * k, c0.g + (0.29 - c0.g) * k, c0.b + (0.25 - c0.b) * k);
  }
}
/* ⚠️ 涟漪要由**破水与入水两次穿越**触发，不能"上浮到一半时来一圈"。
   原来只在 u≥0.5 触发一次，落回水里那一下是干的；而且鱼背的出水高度只有 ~0.12m，
   一圈乱起在"没看清它在干什么"的时刻，看起来就是凭空的圈。
   判据：**水面在 CFG.water+0.06（不是 CFG.water）**，用"鱼背高出水面"的符号变化判穿越。 */
const emerged = f.position.y + (d.halfH || 0.12) - (CFG.water + 0.06);
if (d.wasEmerged === undefined) d.wasEmerged = emerged > 0;
if ((emerged > 0) !== d.wasEmerged){
  d.wasEmerged = emerged > 0;
  /* 2026-12-02：只在**破水**（由下而上穿越）且本次冒头尚未起过圈时起一组 2 圈；
     缓缓没入不再起第二组（旧版出水 3 圈 + 入水 3 圈）。koi-ripple-guard 计数口径同步为"破水 1:1"。
     ⚠️ f.position 是 **koiGroup 的局部坐标**（koiGroup 自己在 z=+3），统一取世界坐标。 */
  if (d.wasEmerged && !d.breachRippled){
    d.breachRippled = true;
    f.getWorldPosition(K.swimmerWorld);
    spawnRipple(K.swimmerWorld.x, K.swimmerWorld.z, t, 2);
  }
}
}

function koiSwimPose(f, d, dt, t, fx0, fz0, fy0, bait, K){
/* ── 朝向兜底（2026-09-29 首修"鱼食撒在身后 → 鱼倒着/侧着游到饵点"）──
   上面的切向公式只是"沿轨道时的默认朝向"；一旦有别的力让鱼改道（投喂吸引、
   避障让位、惊鱼推离），实际位移方向就偏离切向 —— 鱼头若仍钉在切向上，
   就会出现"位置朝饵走、头朝别处"的倒游/侧游（老黄截图实锤；实测修复前
   鱼#0 趋饵全程中位夹角 174° = 完全倒着）。这里用本帧真实位移（帧起点→帧末）
   校正。切向公式保留作"位移进死区时"的默认朝向。
   ── 2026-09-30 三轮（老黄再报"投食时鱼还是会倒游"）：把"缓动"整个去掉 ──
   二轮只把死区从 3mm 收到 0.5mm、趋饵 τ 从 0.22 收到 0.10s，量化后仍然有
   **1.87s 连续倒游**（鱼#3）—— 根因是缓动的**稳态滞后**：鱼头朝一个每帧都在
   变的目标以 τ 缓动，位置先走、头后追，掉头时滞后最大。位置是物理算出来的、
   鱼头跟着已算出的位移走 ⇒ 二者天然同步 ⇒ **直接对齐**（最短角，无缓动），
   掉头时"甩尾感"由模型本身的柔性解决，不需要靠朝向滞后伪装。
   位移进死区（每帧 <0.5mm、几乎悬停）时保持现朝向，但趋饵时直接朝饵 ——
   围着饵低速打转至少是对着食物的，不会看着像"丢了方向"。 */
const mdx = f.position.x - fx0, mdz = f.position.z - fz0;
const md2 = mdx*mdx + mdz*mdz;
const head0 = d.head;
if (md2 > 2.5e-7){
  let dy = Math.atan2(-mdz, mdx) - d.head;
  while (dy >  Math.PI) dy -= 2*Math.PI;
  while (dy < -Math.PI) dy += 2*Math.PI;
  d.head += dy;                             // 直接对齐（见上方三轮注释）
} else if (d.aw > 0.12 && bait){
  const ax = bait.lx - f.position.x, az = bait.lz - f.position.z;
  if (ax*ax + az*az > 1e-4){               // 位置与饵重合 → 方向退化，保持现朝向
    let dy = Math.atan2(-az, ax) - d.head;
    while (dy >  Math.PI) dy -= 2*Math.PI;
    while (dy < -Math.PI) dy += 2*Math.PI;
    d.head += dy;
  }
}
/* ── 游姿（2026-12-02）：俯仰 / 侧倾 / 摆尾都由**真实运动**推出，不再是与运动无关的点头正弦 ──
   欧拉序 YZX（06g 挂载时设）：先绕体轴 x 侧倾、再绕体侧 z 俯仰、最后绕世界 y 定航向。
   · 俯仰 = 沿实际速度方向抬头 / 低头（上浮抬头、下潜低头），τ=0.35s 平滑、限 ±19°；
   · 侧倾 = 转弯时向内微倾（航向角速度 × 0.25），限 ±7°；
   · 摆尾 = 内层模型绕"头后 0.18m"的支点左右摆（头稳尾摆），频率 / 幅度随发力—滑行变化。
     摆在**内层**而不是 holder 上：holder 的位置每帧用于"按位移定朝向"，摆它会把航向带抖。 */
if (dt > 0){
  let dh = d.head - head0;
  while (dh >  Math.PI) dh -= 2*Math.PI;
  while (dh < -Math.PI) dh += 2*Math.PI;
  const vh = Math.sqrt(md2) / dt, vy = (f.position.y - fy0) / dt;
  const kP = 1 - Math.exp(-dt / 0.35);
  d.pitch += (koiPitchTarget(vy, vh) - d.pitch) * kP;
  const rollT = Math.max(-KOI_SWIM.rollMax, Math.min(KOI_SWIM.rollMax, (dh / dt) * 0.25));
  d.roll += (rollT - d.roll) * kP;
  const bt = koiBeat(d.smul * (1 + Math.min(1, d.aw || 0) * 0.3));
  d.beat += dt * TAU * bt.hz * (ENV.cur.koiSpeed || 1);
  d.beatAmp = (d.beatAmp ?? bt.amp) + (bt.amp - (d.beatAmp ?? bt.amp)) * (1 - Math.exp(-dt / 0.6));
}
f.rotation.y = d.head;
f.rotation.z = d.pitch;
f.rotation.x = d.roll;
if (d.inner){
  const th = Math.sin(d.beat) * (d.beatAmp || 0), c = Math.cos(th), sn = Math.sin(th);
  /* 内层原本 position = -c2（模型中心归零）。绕 holder 局部支点 P=(px,0,0) 转 θ：
     pos = P − R(θ)(P + c2)。R 绕 y：(x,z) → (x c + z s, −x s + z c)。 */
  const px = K.bodyPivot, qx = px + d.c2x, qz = d.c2z;
  d.inner.position.set(px - (qx * c + qz * sn), -d.c2y, -(-qx * sn + qz * c));
  d.inner.rotation.y = th;
}
}

export function tickKoiSwim(dt, t, bases, koiPeers, K){
  for (const { f, d, o, bx, bz } of bases){
    const fx0 = f.position.x, fz0 = f.position.z, fy0 = f.position.y;
    f.position.x = bx; f.position.z = bz;
    const bait = koiSwimDrift(f, d, o, bx, bz, dt, t, koiPeers, K);
    koiSwimDepth(f, d, dt, t, bait, K);
    koiSwimPose(f, d, dt, t, fx0, fz0, fy0, bait, K);
  }
}

export function tickFrameFauna(dt, t, ctx){
const { animLodBegin, animLodCheck } = ctx;
animLodBegin();
for (let di = 0; di < dragonflies.length; di++){
  const d = dragonflies[di];
  if (!d.visible) continue;
  if (!animLodCheck(d.position.x, d.position.y, d.position.z, 1.5, di)) continue;   // 航迹是 t 的闭式，跳帧无累积误差
  const fl = d.userData.flight;
  const tt = t * fl.sp + fl.ph;
  d.position.set(
    fl.cx + Math.cos(tt) * fl.ax + Math.sin(tt * 2.7) * 0.9,
    fl.y0 + Math.sin(tt * 3.3 + 1.1) * 0.24,
    fl.cz + Math.sin(tt * 1.6) * fl.az + Math.cos(tt * 3.1) * 0.7
  );
  const dx = -Math.sin(tt) * fl.ax + Math.cos(tt * 2.7) * 2.43;
  const dz =  Math.cos(tt * 1.6) * fl.az * 1.6 - Math.sin(tt * 3.1) * 2.17;
    if (Math.abs(dx) + Math.abs(dz) > 0.01) d.rotation.y = Math.atan2(dx, dz);
    for (const w of d.userData.wings){
      w.rotation.z = w.userData.sx * Math.sin(t * 44 + w.userData.ph) * 0.55;
    }
}
/* 停栖蜻蜓：停在真实的花/叶锚点上，停一阵换一朵。
   ⚠️ 必须在这里调 —— 子代理留下了 updatePerchingDragonflies 却从未调用，
   两只蜻蜓 visible 恒为 false，等于没做。 */
updatePerchingDragonflies(dt, windClock, perchShowOK);
/* 大雁迁徙 + 鲜艳小鸟（2026-09-30）：与蜻蜓同类、同样每帧推进。
   ⚠️ 大雁的可见性由 12-env 的季节通道（gooseShow）写，这里只管飞行动画；
      小鸟全季节都在，不需要季节门控。 */
updateGooseFlock(dt, t, animLodCheck);   // 2026-11-28：大雁同走降频（?animlod=0 关）
updateSmallBirds(dt, t, animLodCheck);
/* 金刚鹦鹉：白天栖峰顶（带张望/甩尾/抖翅/理羽/小跳），夜与雨雪天起飞离场 —— 2026-10-05 */
updateMacaws(dt, t);
updateBlinds(dt);                      // 竹帘卷起/放下（到位的帧零成本直接 return）

// 乌龟缓游（同轨道，速度更慢）
/* 2026-11-29（polish4）：泳龟 / 鸭并入视锥外 / 远处降频（同 363706a 小鸟、b52315e 大雁：不轮到攒 dt、
   轮到一次推进；起伏 / 张望 / 尾涡呼吸都是 t 的闭式）。耦合不破：泳龟这一帧到了留尾迹涟漪的时刻 ⇒
   强制轮到（animLodAccum force），涟漪的时刻与位置与每帧更新时相同。?animlod=0 每帧全更新（step ≡ dt）。 */
for (let ti = 0; ti < swimTurtles.length; ti++){
  const tw = swimTurtles[ti];
  const d = tw.userData;
  const wakeDue = TURTLE_WAKE.on && tw.visible && t >= (d.wakeAt || 0);
  const step = animLodAccum(d, dt, animLodCheck(tw.position.x, tw.position.y, tw.position.z, 0.8, ti + 1), wakeDue);
  if (step === 0 && dt > 0) continue;
  d.t += step * d.speed * (ENV.cur.koiSpeed || 1);   // 季节：冬季迟缓
  const o = KOI_ORBITS[d.orbit];
  const j = d.jitter + Math.sin(t * 0.25 + d.phase) * 0.05;
  tw.position.x = koiGroup.position.x + o.cx + Math.cos(d.t) * o.a * j;
  tw.position.z = koiGroup.position.z + o.cz + Math.sin(d.t) * o.b * j;
  /* ⚠️ 吃水深度是量出来的：模型原点在**底面**（loadAssetOnce 把底部对齐到 y=0），
     而这只龟的"原点→壳顶" = 0.271m。原来的 -0.05 只把 18% 的身高压进水里，
     壳顶高出水面 0.18m —— 看起来是"趴在水面上滑行"。压到 0.12 后约 44% 没入水中。 */
  tw.position.y = CFG.water - 0.12 + Math.sin(t * 0.9 + d.phase) * 0.02;
  /* 乌龟是"壳贴着水面游"的（实测壳顶高出水面 0.15~0.20m），
     但原来一条尾迹都没有 —— 看起来像贴在水面上滑行。
     按自己的节奏留圈；季节把乌龟藏起来时（冬季 turtleShow=0）不要再留。 */
  if (wakeDue){
    spawnRipple(tw.position.x, tw.position.z, t, 2);
    const iv = TURTLE_WAKE.floor + Math.random() * TURTLE_WAKE.spread;
    d.wakeAt = t + iv;
    TURTLE_WAKE_STATS.n++; TURTLE_WAKE_STATS.sum += iv;   // 供门禁在低帧率下判节奏（见 739）
  }
  tw.rotation.y = Math.atan2(-(o.b * Math.cos(d.t)), -(o.a * Math.sin(d.t)));
}

/* 池中水禽（绿头鸭 / 鸳鸯，2026-10-04）：与泳龟同轨道、同季节系数，
   但**不落涟漪** —— 每只挂的是常驻尾涡圈（几何随鸭走，见 08 的装配注释）。
   水面涟漪事件额度是用户拍板过的（锦鲤链 + 泳龟链 ≈30 次/分），水禽不再加一条链。 */
for (let di = 0; di < swimDucks.length; di++){
  const dk = swimDucks[di];
  const d = dk.userData;
  const step = animLodAccum(d, dt, animLodCheck(dk.position.x, dk.position.y, dk.position.z, 0.8, di + 3));   // 降频见上方泳龟注释
  if (step === 0 && dt > 0) continue;
  d.t += step * d.speed * (ENV.cur.koiSpeed || 1);
  const o = KOI_ORBITS[d.orbit];
  const j = d.jitter + Math.sin(t * 0.18 + d.phase) * 0.03;
  dk.position.x = koiGroup.position.x + o.cx + Math.cos(d.t) * o.a * j;
  dk.position.z = koiGroup.position.z + o.cz + Math.sin(d.t) * o.b * j;
  /* ⚠️ 几何原点 y=0 **就是水面线**（吃水约体高 45%，见 07-ground makeDuckGeo）。
     这里只加一点随水起伏 —— 幅度必须小，大了就读成"在水里上下窜"。 */
  dk.position.y = CFG.water + Math.sin(t * 1.15 + d.phase) * 0.011;
  /* 朝向取轨道切向，再叠一个很慢的左右张望（±0.16rad ≈ ±9°）：
     纯切向朝向有"编队感"，而真鸭子是一边沲一边偏头的。 */
  const head = Math.atan2(-(o.b * Math.cos(d.t)), -(o.a * Math.sin(d.t)));
  dk.rotation.y = head + d.yawOff + Math.sin(t * 0.31 + d.phase * 1.7) * 0.16;
  if (d.wake){                                   // 尾涡圈随划水节奏轻微呼吸（不扩散）
    const s = 1 + Math.sin(t * 0.9 + d.phase) * 0.07;
    d.wake.scale.set(s, 1, s);
  }
}
}

export function tickFramePeople(dt, t, ctx){
const { fireflies, lensWeather, motesOn: MOTES_ON, ngOut: _ngOut, lensWindOut: _lensWindOut, lensWindV2: _lensWindV2 } = ctx;
const rainNow = ENV.cur.rainAmount || 0;
const effW = effectiveWeather();
const goodWeather = effW !== 'storm' && effW !== 'snow' && effW !== 'winterrain';

/* ── 氛围粒子驱动（2026-09-20）──
   萤火：夏 · 夜 · 晴/薄雾 才亮（雨夜虫不聚光，月光被云遮住也差点意思），uOpacity 平滑淡入淡出。
   镜前雨雪：强度直接跟解析后的 rainAmount / snowAmount —— 冬·狂风细雨（0.62）天然比夏雨（1.0）疏。
   风向向量传进去给雨丝倾斜用。 */
{
  /* 2026-11-24（批次 2 · A）：判据收进 12a natureGates —— 加上夏细雨（= 梅雨，萤火盛期，×0.55）与雨后初晴；
     夜判据由 time==='night' 改为 starAmount 连续量（夜锚点 =1 ⇒ 门禁的"夏夜晴 0.9"不变）。 */
  const fireWant = natureGates(ENV.cur, ENV.season, effW, _ngOut).fireflies;   // 复用对象（第 5 批）
  const fu = fireflies.material.uniforms.uOpacity;
  fu.value += (fireWant - fu.value) * Math.min(1, dt * 1.6);
  /* 晨昏光尘（2026-12-01）：复用萤火粒子的第二路不透明度 uMoteOpacity，零新增 draw call。
     门禁（webdriver）默认关：晨/暮的像素门不该被新增的粒子改写；?motes=1 可在门禁下强开。 */
  const mu = fireflies.material.uniforms.uMoteOpacity;
  const moteWant = sunMoteOpacity({
    hour: ENV.hour, rain: rainNow, snow: ENV.cur.snowAmount || 0,
    fog: scene.fog ? scene.fog.density : 0, starAmount: ENV.cur.starAmount || 0, enabled: MOTES_ON,
  });
  mu.value += (moteWant - mu.value) * Math.min(1, dt * 1.4);
  fireflies.visible = fu.value > 0.01 || mu.value > 0.01;
  /* A-01（2026-11-29）：世界风 → 屏幕风（投到相机右向量上），?rainwind=0 回原样传世界向量。
     matrixWorld 第 0 列 = 相机右向量（世界）；此处是上一帧的相机矩阵，差一帧对雨丝倾向无感。 */
  const _wv = WIND.uWindVec.value, _me = camera.matrixWorld.elements;
  lensWindScreen(_wv.x, _wv.y, _me[0], _me[2], RAIN_WIND.on, _lensWindOut);
  _lensWindV2.set(_lensWindOut.x, _lensWindOut.y);
  lensWeather.update(dt, camera.aspect,
    Math.min(1, ENV.cur.rainAmount || 0),
    Math.min(1, ENV.cur.snowAmount || 0),
    _lensWindV2);
}
tickFrameFigures(dt, t, goodWeather, ctx);
}

function tickFrameFigures(dt, t, goodWeather, ctx){
for (const f of figures){
  // 呼吸（衣袍微起伏）
  const b = Math.sin(t * 1.7 + f.userData.breathPhase) * 0.006;
  f.userData.robe.scale.set(1 + b, 1 + b * 0.45, 1 + b);
  // 时段门禁：晨读（7.5~12）/ 午茶（12~18）/ 夜步（18~23）；无时段 = 全天（旧样稿）
  const sl = f.userData.slot;
  let inSlot = !sl || (ENV.hour >= sl.h0 && ENV.hour < sl.h1);
  /* 2026-11-07 老黄："夜间人物应该都休息了，不出现；只有灯会和烟花的场景夜间才出现人物"。
     低模人物本来有 slot 时段（"夜步" 18~23 那一档仍会在夜里出现），但夜景下园子里
     站一排人仍然不合逻辑 ⇒ 夜里（starAmount ≥ 0.5 判夜，与 12-env 的夜色深度同源）
     一律收工，**除非**灯会或烟花正在放（那是老黄指定的例外）。
     ⚠️ 用 ENV.cur.starAmount 判"夜"而不是 ENV.time === 'night'：时段滑杆是连续量，
        21:42 这种非锚点时刻 time 仍是 'night' 但过渡中 starAmount 才真的代表暗到什么程度；
        反过来 18:30 天还没黑透，starAmount 也还没起来，人还在外面是合理的。 */
  const nightNow = (ENV.cur.starAmount || 0) >= 0.5;
  const festNow = !!ENV.festival || !!(HOOKS.fireworksOn && HOOKS.fireworksOn());
  if (nightNow && !festNow) inSlot = false;
  /* 探针逃生门（2026-11-07，同 16-actors 的 actorVisibleNow）：festival-lanterns-guard
     量"灯会 draw calls 增量"时要把人物在两态都按住，否则差值里混进一整队人。 */
  if (HOOKS.pinPeopleHidden) inSlot = false;
  f.visible = goodWeather && inSlot;
  /* 步态（2026-09-18）：原来散步**只有 position 平移**、姿态仍是站桩负手 —— 读起来是"滑行"。
     算一遍才发现更硬的问题：z 振幅 5.1m、ω = sp·TAU·2 = 1.382 rad/s → 周期 4.55s
     → 一个来回 10.2m / 4.55s = **2.24 m/s**（≈8km/h），是慢走（0.6~0.9）的两倍半，
     姿态再站桩，读作"滑行"是必然。所以 sp 0.11 → 0.027（均速 0.55 m/s，往返 18.5s）。
     步相按**走过的距离**推进（不是按时间）：掉头时不会出现倒退的步频。
     步幅 0.42m/步 → 0.55/0.42 ≈ 1.3 步每秒（78 步/分，正是缓行的步频）。
     人只有裙摆没有腿，走路感只能靠 起伏 + 左右摆 + 前倾 三件套。 */
  if (sl && sl.stroll && f.visible){
    const s2 = sl.stroll;
    /* ⚠️ 散步相位必须吃**累加仿真时间**（dt 序列），不能吃顶部的 `t`（timer 原始墙钟）。
       软渲染一帧 8.4s → `t` 每帧跳 8.4 → 人在两次采样之间瞬移 3.8m：探针"解算机位时人还在
       z=-3.48、快门时已跑到画面外（NDC y=0.93）且被 mergedStatic 挡住 0.60m"就是这个。
       锦鲤用的是 `d.t += dt` 累加、只有抖动项吃原始 `t` —— 这里统一成同一口径。
       真机 60fps 下 dt 累加 ≡ 墙钟，观感不变；软渲染下与风/水一样慢放，且探针可复现。 */
    f.userData.strollT = (f.userData.strollT || 0) + dt;
    const stt = f.userData.strollT;
    const ph = Math.sin(stt * s2.sp * TAU * 2 + f.userData.breathPhase);
    const nx = s2.a + (s2.b - s2.a) * 0.5 * (1 + Math.sin(stt * s2.sp * TAU + 1.7));
    const nz = s2.z0 + (0.5 + 0.5 * ph) * (s2.z1 - s2.z0);
    const lp = f.userData.lastPos;
    const ddx = lp ? nx - lp.x : 0, ddz = lp ? nz - lp.z : 0;
    const dist = Math.hypot(ddx, ddz);
    f.position.x = nx; f.position.z = nz;
    /* 2026-10-27 复核 C1：lastPos 对象复用，不再每帧新建。 */
    if (lp){ lp.x = nx; lp.z = nz; }
    else f.userData.lastPos = { x: nx, z: nz };
    /* 朝向必须跟着**行进方向**（模型正面 = +z → `atan2(dx, dz)`）。
       ⚠️ 日程里的 `yaw` 只管首帧：`D_SCHEDULES[2].yaw = π/2` 是"面朝 +x"，而人沿 z 轴来回走
       —— 那就是**侧着身子平移**。它和"相机解算漂移"是两个**互相独立**的缺陷
       （一个让样张空无一人、一个让动作不成立），共同点是都不报错、都不影响任何断言，只能看图发现。
       首帧直接定死朝向（否则会停在 π/2 上慢慢转过去，样张恰好拍成半转身）；
       之后按 dt 平滑，掉头时才不会瞬间翻 180°。 */
    if (dist > 1e-4){
      const want = Math.atan2(ddx, ddz);
      if (f.userData.strollDir == null){
        f.rotation.y = want; f.userData.strollDir = 1;
      } else {
        let d = want - f.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));       // 归一到 (-π, π]，否则掉头瞬间翻 180°
        f.rotation.y += d * Math.min(1, dt * 4);
      }
    }
    f.userData.stepPhase = (f.userData.stepPhase || 0) + dist / 0.42 * Math.PI;
    const st = f.userData.stepPhase;
    /* ⚠️ 2026-10-04：脚底高度必须回到 `userData.baseY`，不能写死 0 ——
       人物不全站在 y=0 的平地上：草地上是 −0.14~−0.21，水榭台基顶面是 0.62。
       原来这里每帧把 y 清零/归到 0，08 里就算算对了落脚高度也会被当场抹掉
       （典型的"改了一处、被另一处每帧覆盖"）。 */
    f.position.y = (f.userData.baseY || 0) + Math.abs(Math.sin(st)) * 0.028;   // 迈步起伏
    f.rotation.x = 0.05;                             // 前进时躯干微前倾
    f.rotation.z = 0.03 + Math.sin(st) * 0.035;      // 左右轻摆（含原本的重心微偏 0.03）
  } else {
    /* ⚠️ 2026-10-05：`rotation.x` 不再写死 0 —— 观鱼人（前俯看水）/仕女（俯身汲水）要一个
       静态前倾角，而这条支路每帧都会把它清零（"改一处被另一处每帧覆盖"的老坑）。
       角度由 08 的 makeScholar 写进 `userData.leanX`；没给就是 0（其余角色逐字不变）。 */
    f.position.y = f.userData.baseY || 0;
    f.rotation.x = f.userData.leanX || 0;
    f.rotation.z = 0.03;
  }
  /* 动作层（2026-10-21）：作揖/抚琴/对弈/品茗/孩童小跳。
     ⚠️ 必须放在上面两段**之后**：它只写 08b 新加的 pivot（figSpine / figArmR,L / figHop），
     root 的 position.y / rotation.x / rotation.z / visible 仍由上面几行独占 ——
     两处写同一个量就是"谁后跑谁赢"，改完看不见效果也不报错（本项目的老坑）。
     角色不可见时函数内部直接 return，不推进相位：切回来是接着做，不瞬跳。 */
  tickFigureAction(f, dt);
}
/* polish7：人物呵气（冷天才有，节拍与上面衣袍呼吸同一条正弦）。只写自己的白气实例，不碰 root。 */
tickFigureBreath(dt, figures);
}

let _transShadowN = 0, _transPresRev = -1;   // 环境过渡期阴影图节流状态（批一百零二随阶段迁入 11k）
export function tickFrameTransition(dt, perf){
if (ENV.t < 1){
  ENV.t = Math.min(1, ENV.t + dt / ENV.dur);
  const e = ENV.t < 0.5 ? 2*ENV.t*ENV.t : 1 - Math.pow(-2*ENV.t + 2, 2) / 2;
  mixInto(ENV.cur, ENV.from, ENV.to, e);
  applyEnv(ENV.cur);
  /* 过渡中阴影图：旧版每帧强制重渲。光向在动时 applyEnv 自己会置 needsUpdate（>0.01 才算动）；
     这里只补"投影物集合变了 / 过渡末帧 / 每 6 帧兜底"三种（2026-11-26，见 00a transitionShadowDue；
     ?shadowtrans=all 回到每帧）。 */
  const pr = presenceRev();
  /* 光阴流转期（polish22）：日子每 0.1s 换一次、每次 0.2s 过渡 ⇒ done 每 0.2s 一次、6 帧兜底也在刷；
     改由 lapseShadowTick 按 4Hz 统一出图，只有投影物集合变了才立刻补。 */
  if (shadowLapseOn() ? pr !== _transPresRev
      : transitionShadowDue({ mode: perf.shadowTrans, presenceChanged: pr !== _transPresRev,
                              done: ENV.t >= 1, frame: _transShadowN++ })){
    renderer.shadowMap.needsUpdate = true;
  }
  _transPresRev = pr;
} else _transShadowN = 0;
}

const _fxOut = {};
export function tickFrameCenserShade(){
CENSER_SMOKE.uTime.value = windClock;
/* 云影扫地（2026-11-22 · 美术批次 #11 第二轮：纹理网）──────────────────
   第一轮是 JS 端全局遮蔽度 —— 全屏增益漂移把 reel-guard 闲置噪声底顶穿
   （0.02 → 0.5）。改逐像素云影网（GradeShader 内采样，见 10-post）：
   网纹漂移只重排不明暗均值。死掉的 JS 端 FBM 已删（孤儿代码不留）。
   这里只写时间和幅度两只 uniform：T 吃 windClock（与天空云同钟），
   Amt = 0.18 x 门控（cloudAmount x (1-diskFade) x 白天度；流转时冻结为 0，
   见下注释）。 */
{
  /* 门控搬进 12a fxGates ④（2026-11-23）：补 shadowK / diskFade / 太阳高度三条，并把 0.03 硬门槛
     换成软起 —— 原式暴雨（diskFade 0.85）仍开 0.027、薄雾/雪也开，日落后 −2°~−4° 还在扫，
     暮色里 0.0137→0 一帧切。 */
  const gate = fxGates(ENV.cur, _fxOut).cloudShade;   // 复用对象（第 5 批：每帧零分配）
  /* 时光流转时冻结（reel-guard 复盘保留结论）：流转 3s 走 1.2h，
     云影缓变在 24x 时间里是 strobe；冻结后流转帧的云影恒零，
     与闲置噪声底采样的静态前提一致。 */
  const amt = REEL.on ? 0 : gate;
  gradePass.uniforms.uCloudShadeT.value = windClock;
  gradePass.uniforms.uCloudShadeAmt.value = amt;
}
const _heavyPrecip = (ENV.cur.rainAmount || 0) > 0.5 || (ENV.cur.snowAmount || 0) > 0.5;
CENSER_SMOKE.uAlpha.value = _heavyPrecip ? 0.22 : 0.40;
// 彩虹独立层同钟（第七轮搬出天空球，呼吸的相位要跟天空动画一致）
rainbowMesh.material.uniforms.uTime.value = windClock;
}

let acc = 0, frames = 0, fps = 0, sndAcc = 0;
export function tickFrameFinish(dt, rawDt, ctx){
const { perf: PERF, snd: Snd, vista: VISTA, walk: WALK, gardenDebug: GARDEN_DEBUG, statsEl, refreshViewYaw, tickHover: _tickHover } = ctx;
if (SEASON_DEMO.on) advanceSeasonDemo(dt);
tickStandaloneReveal(dt);
if (WALK.state.active){ WALK.update(dt); VISTA.update(); }
else {
  updateCamFly(dt);
  updateTour(dt);
  updateDemo(dt);
  updateIntro(dt);
  controls.update();
  VISTA.hide();
}
_enforceRevealVisibility();
afterIntroTick();   // V2/V4：放在分支外 —— 运镜中途进入步行也算"被打断"，不能漏判
/* 自适应改档在这里落地（不是在上帧渲染完之后）：画布与 RT 的重建必须发生在
   本帧 composer.render() **之前**，否则浏览器会合成一张刚清空、还没画过的缓冲 ——
   那就是老黄 2026-11-02 报的"左键拖动出现黑框/黑屏闪烁"。 */
QOS.flush();
/* 相机一切就位后再判"是否静止"：自动运镜/巡游/四季演示的飞行都会被认成运动，
   于是升采样只发生在真正的静观时刻（这正是它最该生效的地方）。 */
AA.tick();
renderer.info.reset();
tickLampVol(performance.now() * 0.001);   // 体散射/地面光斑的时间源
/* 场景矩阵每帧只算一次（2026-11-26，PERF.matrixOnce，逃生口 ?matrix=auto）：
   composer 一帧里调 renderer.render 约 3 次（主 pass、水面反射、GTAO），加上后面的折射共 4 次，
   three 每次开头都 scene.updateMatrixWorld() 全场重算 —— 而从这里到折射渲完，没有任何代码再动变换
   （Reflector/折射相机 parent 为 null，three 仍会单独更新它们；主相机挂在 scene 下，这一次已算到）。
   所以先手动算一次、渲染期间关自动更新，结果逐像素相同。
   ⚠️ 必须 try/finally 还原：渲染抛错时若停在 false，之后所有移动都不再进矩阵（画面冻结且不报错）。 */
const _mOnce = PERF.matrixOnce;
if (_mOnce){ scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; }
try { composer.render(); }
finally { if (_mOnce) scene.matrixWorldAutoUpdate = true; }

/* 音景每 0.25 秒跟一次环境值（setTargetAtTime 自己会平滑，不需要每帧） */
sndAcc += dt;
if (sndAcc >= 0.25){ sndAcc = 0; Snd.tick(ENV.cur); }
/* 脚步声（批次 #17）：走模式里按实际步数触发 —— 每帧都调（不能放进
   0.25s 的音景节流里，否则步频被量化成 4Hz 的上限，快步时会丢步）。
   Snd 内部自带 on/ctx 守卫，音景没开就是空转一行判据。 */
Snd.tickFootsteps(WALK.state.steps, camera.position.x, camera.position.z, WALK.state.active);
/* 声音方位要贴**本帧**视线：composer.render() 之前已把相机摆好，这里取一次即可。 */
refreshViewYaw();
Snd.tickPondProximity(camera.position.x, camera.position.z, WALK.state.active, dt);

/* 统计（每 0.5 秒刷新一次，避免频繁写 DOM）
   ⚠️ 必须用 rawDt：用被钳到 50ms 的 dt 记账，真实 10fps 会被显示成 20fps ——
   右下角这个数字是性能判断的依据，不能是安慰剂。 */
acc += rawDt; frames++;
if (acc >= 0.5){
  fps = Math.round(frames / acc);
  const info = renderer.info;
  /* 帧率自适应：把 stats 已算好的真实 fps 交给 QOS（软渲染下 QOS 自动免疫） */
  QOS.sample(fps);
  const q = QOS.state();
  /* ── 右下角这块文字：**操作提示给所有人，技术指标只给调试态**（2026-11-12）──
     老黄把项目发到 Cloudflare Pages 给朋友体验，截图里右下角挂着
     「fps / draw calls / triangles / geometries / textures」——那是给开发看的，
     普通访客看到只会觉得"这是半成品"。
     但整块删掉也不行：下面三行操作提示（复位视角 / 拖动缩放 / 双击聚焦）是**唯一**
     告诉用户"这个画面可以动"的常驻线索，删了更不知所措。
     判据复用 GARDEN_DEBUG（= isDebugSurface）：`?debug=1` / 被自动化驱动 / 本机打开
     （localhost 与 file://）时仍显示全量 —— 老黄本机调试体验一位不变；
     从公网访问 ⇒ 只留操作提示。
     ⚠️ 隐藏技术指标**不影响** QOS：QOS.sample(fps) 在上一行照常跑，
        只是不再把那一串数字写进 DOM。 */
  const techOnly = GARDEN_DEBUG
    ? `${fps} fps\n` +
      `draw calls  ${info.render.calls}\n` +
      `triangles   ${info.render.triangles.toLocaleString()}\n` +
      `geometries  ${info.memory.geometries}\n` +
      `textures    ${info.memory.textures}\n` +
      `${weatherTag()} · ${timeLabelNow()}${ENV_SEASON[ENV.season].label}\n` +
      `画质 ${q.mode === 'auto' ? '自动' : q.mode === 'high' ? '高' : q.mode === 'balanced' ? '均衡' : '性能'} · ${q.tierLabel}档 · ${q.ao ? 'GTAO' : '无 AO'} · 超采样 ${SUPERSAMPLE}x · QoS L${q.level}\n`
    : '';
  statsEl.textContent =
    techOnly +
    (guideTouchUI()
      /* 触屏档（2026-12-09 · polish15）：手机上既没滚轮也没右键，写桌面操作等于教人做不到的事。
         判据与引导文案同源（guideTouchUI 支持 ?touch=1/0 显式覆盖）。 */
      ? `单指拖动转视角 · 双指捏合推近拉远（可推到 1.6m）\n` +
        `双击任意物体＝聚焦到它 · 两指同向拖动＝平移（走到院角看细节）`
      : `按 0 复位视角 · 拖动旋转 / 滚轮缩放（可推到 1.6m）\n` +
        `双击任意物体＝聚焦到它 · 右键拖动＝平移（走到院角看细节）`);
  acc = 0; frames = 0;
}

/* 水面真折射（P2-5）：放在 composer.render() **之后** ——
   ① 阴影此时已按本帧更新过（折射 pass 关掉自动更新就不会每帧多重渲一张 6144² 阴影图，
      尤其在环境过渡期 needsUpdate 每帧都为 true）；
   ② 水面用的是**上一帧**的池底贴图 —— 鱼游得慢，一帧延迟肉眼无感。
   ⚠️ 在 composer 之前调会把 stats 的 draw call 记账顺序打乱（reset 在 composer 前）。
   矩阵同上（PERF.matrixOnce）：composer 前已算过，其间只有音景/统计文案，不动变换 ⇒ 不再全场重算。 */
if (_mOnce) scene.matrixWorldAutoUpdate = false;
try { renderRefraction(); }
finally { if (_mOnce) scene.matrixWorldAutoUpdate = true; }
_tickHover();
}
