// 11m-garden-full.js — 11-loop 的调试驱动面 __GARDEN_FULL（2026-12-25 批一百零四：自 11-loop.js 原样搬出）。
// 固定传入 ctx（含 getter 代理的活绑定），返回同一对象字面量；GARDEN_DEBUG 分流仍在 11-loop。
// 对象字面量 233 项按原顺序拆成三段（每段 ≤120 行，函数软限），Object.assign 合并结果与原对象逐键相同。
import { THREE } from '../vendor.js';
import { AA, QOS_CTL as QOS } from './11j-quality.js';
import { AMBIENT, ENV, LIGHTNING, LOTUS_DROPS, PRECIP, REEL, TIME_ANCHORS, applyEnv, effectiveWeather, festivalState, fireworksFinaleNow, fireworksState, lampVolState, lanternGroups, lightningStrikeNow, meteorState, realSeasonState, seasonDemoCaption, seasonDemoState, setAftermathApi, setEnv, setFestivalFreeze, setFireworksForce, setLampVol, setMeteorsForce, setRealSeason, settleEnv, startSeasonDemo, stopSeasonDemo, surfaceState, tickFestival, toggleFestival, toggleReel, toggleSeasonDemo, weatherAllowed, weatherMutexReason, wetApplied } from './12-env.js';
import { BAITS, KOI_ORBITS, baitsActive, dropBait } from './06g-koi.js';
import { CAM_FLY, DEMO, DEMO_STEPS, FIG_HAIR, FIG_PALETTE, GLB_LOTUS_STEM_H, GOOSE, HERO_POS, INTRO, PERCH_LIFT, TOUR, VIEWPOINTS, bootDone, bootDonePromise, captionEl, demoStart, demoStop, demoToggle, dragonflies, figures, flyTo, geese, gotoViewpoint, introActive, introCancel, introStart, koiGroup, macawSpots, macawState, macawWantPerch, perchShowOK, perchingDragonflies, smallBirdMeshRef, smallBirds, swimDucks, swimTurtles, tourPlan, tourStart, tourStop, updatePerchingDragonflies } from './08-assemble.js';
import { CAM_MIN_DIST, GPU_NAME, PROBE_DRIVEN, QOS_IMMUNE, SOFTWARE_GL, camera, controls, envBakeState, renderer, resetCamera, scene, skyMesh } from './02-scene.js';
import { CFG, HOOKS } from './00-config.js';
import { DIR_N, DIR_STEP, FORCE_TIERS, WIND_DIR, WIND_FORCE, forceBand, updateWindDir, updateWindForce, windClock, windGain } from './2b-wind.js';
import { FIXED_STEP, FIXED_STEP_POLICY } from './00b-fixedstep.js';
import { GUIDE, GUIDE_STEPS, guideNext, guideStart, guideStop } from './11h-guide.js';
import { MAT, WET_MATS, WIND, waterSurface } from './01-materials.js';
import { OFFLINE_URL, PRELOAD_MANIFEST, PRELOAD_TOTAL_BYTES, degradedList, aggregate as preloadAggregate, preloadConfig, setPreloadConfig, slowNotice } from './13-preload.js';
import { POND_PTS, POND_RADII, getRefractRT, insidePond, refractInfo } from './05-water.js';
import { actorFidgetState, actorPose, actorRig, actorState, actorStep, actorTune, actorVisit, actorWalk } from './16-actors.js';
import { blindsRoll, blindsRolled, setBlindsRoll } from './14-props.js';
import { casterBox, fitShadowCamera, refreshCasterBox, sun } from './09-lights.js';
import { composer, gradeSoftenState, setGradeSoftenConfig, setHFogEnabled } from './10-post.js';
import { horseLifeDebug, horseLifeState, stableTravel, travelCarriagePark, travelCarriagePlace, travelCarriageTied, travelCarriageVisible } from './15-stable.js';
import { lastRippleAge, rippleCapacity, ripplesActive, spawnRipple } from './06f-ripple.js';
import { perchingAnchors } from './06d-corridor.js';
import { setRevealStage } from './11g-reveal.js';
import { yuanqianOpen, yuanqianState } from './11f-yuanqian.js';

function _gardenPartA(ctx){
return {
scene, camera, renderer, composer, controls, THREE, ENV, setEnv, settleEnv, applyEnv,
                  MAT,   // 材质表：门禁要按材质身份断言（如冬季紫藤花穗 count=0），别让探针靠启发式猜
                  WIND, PRECIP, AMBIENT, weatherAllowed, effectiveWeather, weatherMutexReason, resetCamera,
                  /* T0：装配完成信号（2026-09-23）。⚠️ bootDone 是 08-assemble 的 `let` 活绑定，
                     必须用 getter 函数读 —— 直接写 `bootDone` 会在建这个对象时把 false 定格，
                     探针就永远等不到"已完成"。bootDonePromise 可直接 await。 */
                  bootDone: () => bootDone, bootDonePromise,
                  /* 执行效率批（2026-11-26）：当前开关 + 并行预编记录（?warm=par / ?precompile=1 时才有条目） */
                  perfFlags: () => ctx.PERF, animLodState: () => ({ frame: ctx._lodFrame, skips: ctx._lodSkips }), actorFidgets: actorFidgetState, precompileState: () => ctx.PRECOMPILE.runs.slice(),
                  /* 循环内错误账本（2026-10-30）：单帧兜错后 pageerror 不再是可靠信号，
                     门禁断言"零报错"改看这里：`__garden.loopErrors().count === 0`。 */
                  loopErrors: () => ({ count: ctx._loopErrCount, recent: ctx._loopErrs.slice(-3) }),
                  health: ctx.healthSnapshot,   // B3（2026-11-29）运行时健康摘要，零网络
                  /* 上下文恢复协调者状态（2026-11-28 · context-restore-guard 读）：on=false 即 ?ctxrestore=0 旧接线 */
                  ctxRestoreState: () => ({ on: ctx.CTX_ON, ...ctx.CTX.state() }),
                  /* 反射按需更新（2026-09-24）：把"水面是否活跃"暴露给门禁 ——
                     门禁必须先**断言**这个前提（晴 + 无涟漪）才能测"观景态降频"，
                     否则测到的可能是"有涟漪/在下雨"下的满速（那是正确行为）。 */
                  waterBusy: () => HOOKS.waterBusy ? HOOKS.waterBusy() : false,
                  /* 门禁用：强制折射/反射每帧刷新（见上方 _waterBusyForce 的说明）。
                     只在调试面上挂 —— 生产只读快照里没有它，线上没人能从控制台改。 */
                  setWaterBusy: (v) => { ctx._waterBusyForce = !!v; return ctx._waterBusyForce; },
                  ripplesActive,
                  lastRippleAge: () => lastRippleAge,   // 供门禁/诊断读"距最近一次起涟漪多久"
                  /* 风的调度器（2026-09-18）：门禁要断言"风向真的是 16 档之一、风力真的是四档之一"，
                     以及"档位保持时长够久"。靠读 uniform 反推不出档位号，必须显式暴露。
                     ⚠️ updateWindDir / updateWindForce 也要暴露：软渲染下一帧 8.4s，
                     靠墙钟等 30 秒的换向间隔根本等不到（而且模拟时间只走真实的 1/20）——
                     探针必须能**手动步进**状态机（本项目既定范式）。 */
                  WIND_DIR, WIND_FORCE, FORCE_TIERS, DIR_N, DIR_STEP,
                  forceBand, windGain, updateWindDir, updateWindForce,
                  flyTo, gotoViewpoint, VIEWPOINTS, HERO_POS, lanternGroups,
                  /* 人物（2026-09-18）：门禁要读各角色服色与步态。**必须显式暴露**——
                     靠 traverse 猜对象会漏（灯笼那次就踩过"引用没暴露 → found:false"）。 */
                  figures, FIG_PALETTE, FIG_HAIR,
                  /* 人物显隐按住（2026-11-07）：festival-lanterns-guard 的"灯会 draw calls
                     增量"判据要求两态只差灯会层，而昼夜人物门控会让夜里的人物在一个态出现、
                     另一态消失（实测把增量从 +10 推到 +109）。true = 所有人一律隐藏，
                     探针量完自己置回 false。产品路径不碰它。 */
                  pinPeopleHidden: (v) => { HOOKS.pinPeopleHidden = !!v; },
                  GLB_LOTUS_STEM_H,          // 杆高设计常量（wind-audit 断言"杆顶盖住花底"，防花悬空）
                  koiGroup, swimTurtles, swimDucks, KOI_ORBITS, insidePond, POND_RADII, POND_PTS,
                  /* 电闪雷鸣（2026-09-30）：门禁要断言"闪电网格先出现、照亮随之"的时序、
                     flash 归零、非 thunder 天气零触发 —— 显式暴露（本项目范式：不靠 traverse 猜）。
                     lightningStrikeNow() = 下一次 tick 立刻打一条闪电（探针定时用）。 */
                  lightning: () => ({ on: LIGHTNING.on, flash: LIGHTNING.flash, strikes: LIGHTNING.strikes,
                                      boltT: LIGHTNING.boltT, lastThunder: LIGHTNING.lastThunder,
                                      next: LIGHTNING.next, active: ENV.weather === 'thunder',
                                      boltVisible: !!(LIGHTNING._group && LIGHTNING._group.visible
                                                      && LIGHTNING._bolt && LIGHTNING._bolt.visible),
                                      skyFlash: skyMesh.material.uniforms.uFlash.value }),
                  setLightning: (v) => { LIGHTNING.on = !!v; },
                  /* 把闪电事件时钟按住在某个 tau 秒（null = 放行）：探针定格峰值帧用。
                     见 12-env 的 LIGHTNING.hold —— 必须是产品侧开关，页内重调 tick 无效。 */
                  setLightningHold: (t) => { LIGHTNING.hold = (t === null || t === undefined) ? null : +t; },
                  lightningStrikeNow,
                  thunderState: () => ctx.Snd.thunder(),
                  sndThunderNow: (sx, sz) => ctx.Snd.thunderNow(sx, sz),   // 批次 #27：按给定落点立刻打一声
                  perchingDragonflies, perchingAnchors, updatePerchingDragonflies,
                  /* 游弋蜻蜓（2026-10-02）：legibility-guard 要"整组一句柄可整体隐藏"地量
                     它在默认机位的像素贡献 —— 停栖的那组早已暴露，游弋的这组漏了
                     （探针 [..G.dragonflies] 直接 not iterable）。 */
                  dragonflies,
                  /* 大雁/小鸟（2026-09-30）：门禁要按季节数雁、按行为看小鸟，必须**显式暴露**
                     —— 靠 traverse 猜不到（体/翅都是无名的 Group）。 */
                  geese, GOOSE, smallBirds, smallBirdMeshRef,
                  perchShow: () => perchShowOK, PERCH_LIFT,
                  camFly: () => CAM_FLY.on,
                  camFlyState: () => ({ on: CAM_FLY.on, owner: CAM_FLY.owner, t: CAM_FLY.t, dur: CAM_FLY.dur }),
                  /* 本次飞行落位后要恢复的 OrbitControls 最小半径。暴露给门禁做**确定性**断言：
                     "gotoViewpoint 是否真的把机位自带的 minDist 交给了 flyTo" —— 这条一旦断，
                     近观机位会被静默弹回 9m（方位正确、行程走完、不报错，只有量落位距离才看得见）。 */
                  camFlyMinDist: () => CAM_FLY.minDist,
                  /* 阴影（2026-09-18）：门禁要断言「阴影视体真的罩住了园子」——
                     这是"阴影静默失效"类缺陷（盒外的地不做阴影测试 → 影子被切成一条亮缝，
                     不报错、不崩、只有量盒边界才看得见）。暴露量不是布尔值而是拟合结果。 */
                  fitShadowCamera, refreshCasterBox,
};
}
function _gardenPartB(ctx){
return {
casterBox,
                  shadowFit: () => sun.userData.fitInfo,
                  shadowCam: () => { const c = sun.shadow.camera;
                    return { left:c.left, right:c.right, top:c.top, bottom:c.bottom, near:c.near, far:c.far }; },
                  shadowCamObj: () => sun.shadow.camera,
                  sunLight: () => sun,
                  /* 湿地：门禁要断言"湿 ≠ 变成金属镜面"。给的是逐材质的干/湿对照，
                     不是布尔值 —— 判据（湿度提升幅度）得在探针里算。 */
                  wetMats: () => WET_MATS.map(m => ({ name: m.name || m.uuid.slice(0, 6),
                    rough: +m.roughness.toFixed(4), dryRough: m.userData.dryRough,
                    metal: +m.metalness.toFixed(4), dryMetal: m.userData.dryMetal })),
                  wetNow: () => wetApplied,
                  tourStart, tourStop, tourPlan, horseLifeState, horseLifeDebug, actorState, actorWalk, actorStep, actorPose,
                  actorRig, actorTune, actorVisit,
                  /* 马车版到访（2026-10-23）：探针要能读车/辕马状态、并手动摆位做 A/B */
                  stableTravel, travelCarriagePlace, travelCarriagePark, travelCarriageVisible, travelCarriageTied,
                  tourState: () => ({ on: TOUR.on, idx: TOUR.idx }),
                  tourCaption: () => { const el = captionEl(); return el ? el.querySelector('b').textContent : ''; },
                  /* 演示动线（2026-12-10 · `?demo=1`）：门禁/控制台要能读当前第几站、能起停。
                     与巡游分开暴露 —— 两套状态机各自独立（见 08d 的 DEMO_STEPS 注释）。 */
                  demoState: () => ({ on: DEMO.on, idx: DEMO.idx, total: DEMO_STEPS.length,
                                      title: DEMO.on ? (DEMO_STEPS[DEMO.idx] || {}).title || '' : '',
                                      waiting: !!DEMO.pending }),
                  demoStart, demoStop, demoToggle,
                  demoRevealSet: setRevealStage,
                  demoFrameState: () => !!(ctx._frameEl && ctx._frameEl.classList.contains('show')),
                  /* 园签（polish22）：yuanqian-guard 读挂没挂、代理是否都找得到原按钮，并能开指定卡 */
                  yuanqianState, yuanqianOpen,
                  qosState: () => QOS.state(), setQos: (lv) => QOS.apply(lv),
                  qualityState: () => QOS.state(), setQualityMode: (m) => QOS.setMode(m),
                  qosSample: (fps) => QOS.sample(fps),
                  /* polish20：锁档门的正例臂要真跑自适应 —— 只在调试面（__garden 本身就只在调试面暴露）。 */
                  qosFlush: () => QOS.flush(), qosLiftImmune: (v) => QOS.liftImmune(v),
                  hidden: () => ctx.pageHidden, gpuName: GPU_NAME, softwareGL: SOFTWARE_GL,
                  /* 固定步长仿真（2026-09-25）：门禁要在**低帧率**下验证“仿真速度不膨胀”，
                     但无头浏览器很难稳定造出 20fps ⇒ 暴露纯函数让它直接按指定 dt 步进。 */
                  simClock: () => ctx.simTime, stepSim: ctx.stepSim, windClockNow: () => windClock,
                  simState: () => ({ simTime: ctx.simTime, steps: ctx.simSteps, perStep: FIXED_STEP_POLICY.perStep, accum: ctx.simAccum, fixed: ctx.FIXED_DT, maxSteps: ctx.MAX_STEPS,
                                      snap: FIXED_STEP.snap, maxFrame: FIXED_STEP.maxFrame, dropped: ctx.simDropped }),
                  /* 涟漪容量：门禁要断言"暴雨+密集点击+鱼跃"不抢不到槽（2026-09-25 由 20 提到 64） */
                  rippleCapacity,
                  /* 渐进超采样（2026-09-26）：门禁要断言"静止升档/一动回落/性能档不上探/
                     QOS 降档后停手"，这些都不能靠像素差看出来，只能读状态。
                     ⚠️ aaSetEnabled 是**作者/环境开关**，不是"解除免疫"：QOS_IMMUNE 下调
                     setEnabled(true) 依然不升档（见 AA.setEnabled 注释）。 */
                  aaState: () => AA.state(), aaSetStep: (s) => AA.setStep(s),
                  aaSetEnabled: (v) => AA.setEnabled(v), aaEnabled: () => AA.state().allowed,
                  setGradeSoftenConfig: (c) => setGradeSoftenConfig(c),  gradeSoftenState: () => gradeSoftenState(),
                  /* PMREM 四时段缓存：门禁要断言"切时段时反射色变了但只烘一次" */
                  envBakeState,
                  probeDriven: PROBE_DRIVEN, qosImmune: QOS_IMMUNE,
                  queuePostcard: ctx.queuePostcard, postcardData: ctx.postcardData, toggleSound: ctx.toggleSound, sndState: () => ctx.Snd.on,
                  /* 长曝光明信片：门禁要能触发并量 uStarRot 是否归零（叠完忘复位=星星天天靠它转） */
                  longExposure: ctx.queueLongExposurePostcard, longExposureData: ctx.longExposureData,
                  postcardSeasons: ctx.takeSeasonsPostcard, postcardSeasonsData: ctx.seasonsPostcardData,
                  lxpConfig: () => ctx.PC.lxpConfig(), lxpStarRot: () => skyMesh.material.uniforms.uStarRot.value,
                  /* 音景（2026-09-19）：门禁要能读**分层计划**（纯函数，不依赖真的出声）
                     和**真实节点电平**（判"接上了"）。只给 sndState 一个布尔值守不住
                     "该响的时候没响"这类全静默失效。 */
                  sndPlan: (p) => ctx.Snd.plan(p || ENV.cur), sndLevels: () => ctx.Snd.levels(),
                  sndFootsteps: () => ctx.Snd.footsteps(), sndFootSplashes: () => ctx.Snd.footSplashes(),
                  /* 天气余韵 / 空气含水量（2026-11-24 · 批次 2）：surface() 读当前有效湿度 / 两档积雪 / 空气系数；
                     aftermath(true) 让 setEnv（api 路径）也带余韵 —— 默认关，门禁要的是各天气的稳态。 */
                  surface: () => surfaceState(), aftermath: (on) => setAftermathApi(on),
                  linger: () => ({ ...ENV.linger, hold: ENV.lingerHold, api: ENV.lingerApi }),
                  /* 余韵冻结（门禁自检开关，setLightningHold 同款）：true = tickLinger 跳过推进。
                     只给 afterrain-guard 的"连渲两次"自检用 —— 余韵活着时前后两帧本来就该不一样。 */
                  setLingerFreeze: (v) => { ENV.lingerFreeze = !!v; },
                  sndPondProximity: () => ctx.Snd.pondProximity(),
};
}
function _gardenPartC(ctx){
return {
sndPondPan: () => ctx.Snd.pondPan(),   // 批次 #24：水声当前左右（-1 全左 / +1 全右）
                  sndCtxState: () => ctx.Snd.ctxState(), sndBirds: () => ctx.Snd.species(),
                  sndChimes: () => ctx.Snd.chimes(),
                  sndChimeNow: () => ctx.Snd.chimeNow(),   // 批次 #26：门禁立刻敲一声
                  sndChimePan: () => ctx.Snd.chimePan(),   // 批次 #26：最近一声风铃的左右
                  /* 叶鼓声源（2026-12-07 · 花圃粉墙芭蕉纳入）：表 / 某处会选哪丛 / 立刻敲一记 / 最近一记的源与左右 / 计数 */
                  sndDrumSources: () => ctx.Snd.drumSources(), sndDrumSourceAt: (x, z) => ctx.Snd.drumSourceAt(x, z),
                  sndDrumNow: (k) => ctx.Snd.drumNow(k), sndDrumSpot: () => ctx.Snd.drumSpot(),
                  sndDrumPan: () => ctx.Snd.drumPan(), sndDrums: () => ctx.Snd.drums(),
                  sndPlops: () => ctx.Snd.plops(), sndPlopsByKind: () => ctx.Snd.plopsByKind(),
                  sndPlopPan: () => ctx.Snd.plopPan(),   // 批次 #25：最近一记点水声的左右
                  sndFrogPan: () => ctx.Snd.frogPan(),   // 批次 #27：蛙声当前左右（贴池岸）
                  sndThunderPan: () => ctx.Snd.thunderPan(),   // 批次 #27：最近一声雷的左右
                  sndVolume: () => ctx.Snd.volume, sndSetVolume: (v) => ctx.Snd.setVolume(v),
                  /* 首次引导（2026-09-19）：门禁要能读步序、翻页、收起，并验"非模态 + 首次交互即消失" */
                  guideState: () => ({ on: GUIDE.on, i: GUIDE.i, steps: GUIDE_STEPS.length }),
                  guideStart, guideNext, guideStop,
                  /* 水面真折射（P2-5）：门禁要能把折射贴图读出来验证「鱼真的被渲进了池底贴图、
                     且 UV 映射方向没反」—— 这两件事都只能靠读像素，状态/几何都看不出来。 */
                  refractInfo, refractRT: () => refractInfo().on ? getRefractRT() : null,
                  /* 晴午水面太阳波光（2026-09-21）：门禁/样张要能断言「正午晴天 uSunVis>0、
                     晨昏/夜/雨=0」—— 这是"白天水面白刺一片"静默缺陷的量测通道。 */
                  sunVisWater: () => (waterSurface && waterSurface.material.uniforms.uSunVis)
                                        ? waterSurface.material.uniforms.uSunVis.value : null,
                  REEL, toggleReel,   // 时光流转：门禁要能开关并读 hour 推进量
                  /* 开场运镜（2026-09-20）：门禁要能强制播/中途取消/读状态。
                     只给 active 一个布尔值守不住"飞到一半停了""落位没恢复 minDistance"——
                     intro-guard 要读段号/进度，并比对落位点与 VIEWPOINTS 的 overview 是否一致。 */
                  introStart, introCancel, introActive,
                  introState: () => ({ on: INTRO.on, seg: INTRO.seg, t: INTRO.t }),
                  camMinDist: () => CAM_MIN_DIST,
                  /* 水位（2026-10-04）：水禽门禁要判"整圈都贴着水面线"（浮空/沉底都读得出）——
                     探针拿不到 CFG（不是每个门都该去 import 一次配置），
                     按本项目范式在这里显式暴露真值，别让探针去猜。 */
                  waterY: () => CFG.water,
                  /* 偶得随机景色：门禁要能抽取并读回三轴结果；TIME_ANCHORS 用于验 hour 的 ±0.6h 抖动幅度 */
                  randomScene: () => HOOKS.randomScene(),
                  TIME_ANCHORS,
                  /* 丁达尔体积光（2026-09-21）：形态退化（球形弥散团 → 向下聚光锥）不报错、不崩，
                     只有读几何类型才拦得住；setLampVol 是阳性对照用的"只改 uLamp"后门。 */
                  lampVolState, setLampVol,
                  /* 氛围粒子：门禁断言"夏夜晴有萤火 / 暴雨有镜前雨" */
                  fireflyOpacity: () => ctx.fireflies.material.uniforms.uOpacity.value,
                  moteOpacity: () => ctx.fireflies.material.uniforms.uMoteOpacity.value,
                  lensLevel: () => ctx.lensWeather.level(),
                  clickRippleLast: () => ctx.lastClickRipple,
                  /* 涟漪声（批次 #22）：门禁要能按 kind/strength 三类分别触发一次，
                     验「点击有投石声、拖拽轻、鱼跃中、雨滴不叠声」。走**同一个** spawnRipple 入口，
                     不另开后门 —— 这样测的就是玩家真实经过的那条链路。 */
                  spawnRipple,
                  /* 拖拽划水（2026-11-10）：门禁断言"按住拖过水面会留下水痕" */
                  dragRippleLast: () => ctx.lastDragRipple,
                  /* 荷叶水珠（2026-11-10）：门禁断言"雨后叶盘上有水珠、会滚到盘沿落下" */
                  lotusDrops: () => LOTUS_DROPS,
                  /* 投喂（计划书 Phase 3 第 6 项）：门禁要断言"饵落水 / 鱼转向 / 不游上岸 /
                     散后归队"。**必须显式暴露** —— 靠 traverse 猜对象会漏（灯笼那次踩过）。 */
                  dropBait, baitsActive, BAITS,
                  /* 锦鲤跃水节奏（2026-09-26）：门禁要断言"破水事件频率落在水位内"，
                     并做**负例自检**（把 spread 改回旧的 18 ⇒ 频率必须飙红）。
                     **必须显式暴露权威开关**（铁律 3）—— 探针里改 f.userData.riseAt 会被
                     下一帧 11-loop 的自增覆盖，冻不住。 */
                  setKoiBreachConfig: ctx.setKoiBreachConfig, koiBreachConfig: ctx.koiBreachConfig,
                  /* 泳龟尾迹间隔（D2）：与锦鲤同套路，权威开关供门禁做负例自检。 */
                  setTurtleWake: ctx.setTurtleWake, turtleWakeConfig: ctx.turtleWakeConfig, resetTurtleWakeStats: ctx.resetTurtleWakeStats,
                  /* ── 资产预载（2026-09-27 · 高精资产批次）────────────────────────
                     探针要断言的是**"进度不撒谎"**：相邻两次更新间隔 ≥ coalesceMs、
                     只在整数百分比变化时更新、进度单调不减。必须在**页内**读，
                     所以把聚合状态与两个权威开关（配置 + 强制重置）一并暴露。
                     ⚠️ preloadReset 是权威开关而不是"再调一次产品函数"——
                        13-preload 的 items 是模块级 Map，在页内调 settle/report
                        只会被后续真实事件覆盖（项目老教训：探针自己骗自己）。 */
                  preloadState: () => ({
                    ...preloadAggregate(), degraded: degradedList(),
                    notice: slowNotice(), manifest: PRELOAD_MANIFEST,
                    totalBytes: PRELOAD_TOTAL_BYTES, offlineUrl: OFFLINE_URL,
                  }),
                  setPreloadConfig, preloadConfig,
                  /* 上元灯会（计划书 Phase 3 第 7 项）：门禁要断言"河灯/灯串的实例数与落点、
                     真光源没被加多、避开桥/汀步/立峰"—— 显式暴露，不靠 traverse 猜。
                     tickFestival 暴露是为了门禁做**负例自检**（冻结 t ⇒ 河灯不动 ⇒ 漂移判据必须报红）。 */
                  toggleFestival, festivalState, tickFestival, setFestivalFreeze,
                  /* 春节烟花（2026-10-05 · 冬季限定）：门禁要断言"冬季夜里有花 / 别的季节或
                     白天没有"、以及"绽放真的把庭院照亮了"，并要能**强制开关**做对照
                     ⇒ 显式暴露状态 + 产品侧权威开关（不在探针里重调产品函数）。 */
                  fireworksState, setFireworksForce, fireworksFinaleNow,
                  /* 流星雨（2026-10-10 · 四季 + 晴朗夜间）：门禁要断言"白天/雨雪雾没有、夜晴有、
                     四季都有、辐射点随季节变、且真的画进像素" ⇒ 同样显式暴露状态 + 权威开关。 */
                  meteorState, setMeteorsForce,
                  /* 金刚鹦鹉作息 + 动作（2026-10-05）：门禁要断言"夜里/雨雪天不在、
                     白天在、且栖停时有动作"，靠 traverse 猜不可判 ⇒ 显式暴露状态。 */
                  macawState, macawSpots, macawWantPerch,
                  /* 竹帘升降（2026-10-05）：门禁要断言"按钮按下后帘条真的变短、卷捆跟着走"。 */
                  blindState: () => ({ rolled: blindsRolled(), r: blindsRoll() }),
                  setBlindsRoll,
                  /* 四季自动演示：专项门禁用加速参数跑完整顺序，用户默认仍为 7s 飞行 + 3.5s 停留。 */
                  startSeasonDemo, stopSeasonDemo, toggleSeasonDemo, seasonDemoState, seasonDemoCaption,
                  /* 跟随真实节令（2026-12-07）：realSeason() 读节气 / 候 / 季节 / doy；setRealSeason(true|false) 开关（会写 localStorage）。 */
                  realSeason: realSeasonState, setRealSeason,
                  /* 高度雾总闸（2026-09-26）：uEnabled 是 pass 自己的 uniform、**刻意没进**
                     HFOG 共享表（它是"要不要开这层"、不是雾的形状参数）。不显式暴露的话，
                     门禁与诊断只能伸手去抠 heightFogPass 内部 —— 而抠 pass 正是本项目反对的
                     做法：探针里重调会被下一帧的参数覆盖。 */
                  setHFogEnabled
};
}
export function createGardenFull(ctx){
return Object.assign(_gardenPartA(ctx), _gardenPartB(ctx), _gardenPartC(ctx));
}
