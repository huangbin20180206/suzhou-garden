// 12q-env-reel.js — 12-env 的时光流转与偶得随机景（2026-12-25 批一百零五：自 12-env.js 原样搬出）。
// 依赖经 initEnvReel(ctx) / initEnvRandom(ctx) 注入（ctx 用 getter 读 12-env 活绑定），返回同名绑定供 12-env 转出。
import { TOUR, tourStop } from './08-assemble.js';
import { renderer } from './02-scene.js';
import { sun, fitShadowCamera } from './09-lights.js';
import { setLastFitPos } from './12n-env-math.js';
import { makeReelSampler, timeKeyNow, mixInto, weatherMutexReason } from './12a-presets.js';
import { ENV_TIME, ENV_WEATHER, ENV_SEASON, TIME_ANCHORS } from './12a-presets.js';
import { SOLAR, timeAnchorsFor } from './12h-solar.js';
import { SEASON_DOY } from './12g-phenology.js';
const envEl = document.getElementById('env');

export function initEnvReel(ctx){
/* ══ 时光流转（Showreel）：让 ENV.hour 自己走 ══
   按一下就什么都不用再点：晨 → 午 → 暮 → 夜 连续推进，日出日落、月起月落、灯笼点亮、
   星空浓淡、雾的厚薄全部跟着走 —— 它们本来就都由 hour 驱动，这里只是给它上发条。
   speed 单位「小时 / 秒」：0.4 → 一整天约 60 秒走完。 */
const REEL = { on:false, speed: 0.4 };
function toggleReel(){
  const next = !REEL.on;
  if (next) ctx.seasonDemoUserTakeover();
  REEL.on = next;
  if (!next && flushShadowFit()) renderer.shadowMap.needsUpdate = true;   // M7：停下时补齐最后一次
  const b = envEl && envEl.querySelector('button[data-act="reel"]');
  if (b){
    b.classList.toggle('on', REEL.on);
    b.setAttribute('aria-pressed', REEL.on ? 'true' : 'false');
    b.textContent = REEL.on ? '流转■' : '流转▸';
  }
  if (REEL.on && TOUR.on) tourStop();      // 两台马达别同时抢：巡游与流转互斥
  return REEL.on;
}
let reelUiAcc = 0, reelShadowAcc = 0, _reelMapKey = '';
const _reelSampler = makeReelSampler();
/* 把流转期间攒下的阴影拟合做掉（M7）：4Hz 节拍里调，停流转时也调一次，免得停在最后 0.25s 的旧影上 */
function flushShadowFit(){
  if (!sun.userData.fitDirty) return false;
  setLastFitPos();
  fitShadowCamera();
  sun.userData.fitDirty = false;
  return true;
}
function advanceReel(dt){
  ctx.ENV.hour = (ctx.ENV.hour + REEL.speed * dt) % 24;
  const key = timeKeyNow(ctx.ENV.hour, ctx.ENV.doy);
  if (key !== ctx.ENV.time){ ctx.ENV.time = key; ctx.syncEnvUI(); }   // 按钮高亮只在跨锚点时刷，不必每帧
  /* 2026-11-24 · 第 5 批：目标参数改由关键帧采样器给（12a makeReelSampler：每 3 游戏分钟一帧关键帧、帧间线性插值，
     急变格 / 跨午夜退回逐帧精确合成）—— 原来每帧 composeEnv(baseParamsAt(h)) 新建整套参数集。
     target 是采样器里同一个对象（就地改写）：下面 ENV.to / ENV.from 指向它与原来"每帧换新对象"等价 ——
     applyState / 灯会 / settleEnv 换目标时都另建新对象，不会就地改它。 */
  const target = _reelSampler.sample(ctx.ENV.hour);
  /* ⚠️ 2026-10-30（审查 M1）：流转中切季节 / 天气，原来这里每帧 `ENV.t = 1` 直接落位 ⇒ 2.8s 过渡被吞、
     06b 的"起风→压暗→落雨"因果链也被跳过。现在：有过渡在走就**只把过渡的终点换成新时辰的目标**，
     ENV.t 不动，由 11-loop 的过渡块照常插值并 applyEnv（那边过渡期每帧刷阴影）；过渡走完再接手落位。 */
  if (ctx.ENV.t < 1){
    ctx.ENV.to = target;
    ctx.syncEnvMap(target);                         // 跨锚点 / 天气类变了 ⇒ 排队，过渡落地那帧换
    reelUiTick(dt);                             // 2026-10-31：过渡期也刷滑杆读数（原先提前 return ⇒ 读数冻结约 2.8s）
    return;
  }
  if (key !== _reelMapKey){ _reelMapKey = key; ctx.syncEnvMap(target, true); }   // M2：流转跨时段也换反射
  /* ⚠️ from 与 to **都**传 target，不要 from 传 ENV.cur：mixInto 的 out 与 from
     若指向同一对象，非数值通道（Color / 数组）会边写边读被自己污染。
     from=to=target 且 e=1，等价于「直接落位到目标」，且零 clone。 */
  mixInto(ctx.ENV.cur, target, target, 1);
  ctx.ENV.from = target; ctx.ENV.to = target; ctx.ENV.t = 1;   // 状态保持一致，别让别的逻辑读到旧值
  ctx.shadowState.v = true;
  try { ctx.applyEnv(ctx.ENV.cur); } finally { ctx.shadowState.v = false; }
  /* 阴影节流到 4Hz：0.25s 内太阳只走 0.1 小时（≈1.5°），肉眼不察，
     但 shadowMap 从「每帧重渲」降到每 0.25s 一次 —— 流转时的帧率才有保障。
     ⚠️ 2026-10-29（M7）：applyEnv 流转时只记 fitDirty，拟合在这里随 4Hz 一起做。 */
  reelShadowAcc += dt;
  if (reelShadowAcc >= 0.25){ reelShadowAcc = 0; flushShadowFit(); renderer.shadowMap.needsUpdate = true; }
  reelUiTick(dt);
}
/* 滑杆 / 读数每帧写 DOM 太重，节流到 0.2s（滑杆 step=0.1，跟 60fps 也没意义）。
   落位分支与过渡分支都调：过渡期 hour 照走，读数不能停。 */
function reelUiTick(dt){
  reelUiAcc += dt;
  if (reelUiAcc >= 0.2){
    reelUiAcc = 0;
    const hs = document.getElementById('hourSlider');
    if (hs) hs.value = ctx.ENV.hour;
    const ro = document.getElementById('hourReadout');
    if (ro) ctx.placeHourTip(ctx.ENV.hour);
  }
}
return { REEL, toggleReel, advanceReel, flushShadowFit };
}

export function initEnvRandom(ctx){
/* ══ 偶得：随机一幅景色（2026-09-20）══
   "想继续点"的钩子：每按一下（或按 X）都值得截图。随机不是均匀抽——
   · 时段按出片率加权（暮的金光、夜的月与灯最出片；正午最平，权重最低）；
   · 季节均匀；
   · 天气先按所选季节过滤合法集（避免"抽雪得晴"的降级穿帮），再按时段调权
     （白天给阴/雨的戏剧性，夜里偏向晴与薄雾，保住月亮和萤火）；
   · 三连与当前完全相同就重抽；锚点时辰加 ±0.6h 抖动，同样是"暮"每次金光也深浅不同。
   返回 {label, time, season, weather, hour} 供 toast / 门禁使用。 */
const R_TIMES    = [['dusk',4],['night',4],['morning',2.5],['noon',1]];
const R_SEASONS  = ['spring','summer','autumn','winter'];
const R_W_BASE   = { clear:3, mist:2.4, storm:1.2, snow:1, afterrain:1.6, drizzle:1.5, snowclear:1.2 };
// 2026-10-30：细雨（按日期叫梅雨 / 春雨 / 冷雨）1.5、雪霁 1.2（仅冬季，由互斥矩阵过滤）。
// 阴霾暗沉 2026-09-28 收起（权重并入薄雾）；电闪雷鸣 2026-09-30 并入狂风暴雨（hidden）。
// 雨后初晴 1.6：比暴雨高一档 —— 合并后暴雨变成"带雷电的雨"，随机池里若雨太多、
// 难得抽到一次"雨停了太阳出来"的画面。
function rwPick(items){
  let total = 0;
  for (const [, w] of items) total += w;
  let r = Math.random() * total;
  for (const [v, w] of items){ if ((r -= w) <= 0) return v; }
  return items[items.length - 1][0];
}
function randomScene(){
  ctx.seasonDemoUserTakeover();
  if (ctx.REEL.on) ctx.toggleReel();                    // 流转中先停，否则马达立刻把灯会要设的时辰带走
  let time, season, weather, tries = 0;
  do {
    time = rwPick(R_TIMES);
    season = R_SEASONS[(Math.random() * R_SEASONS.length) | 0];
    const nightish = time === 'night';
    const pool = Object.keys(ENV_WEATHER)
      .filter(w => !ENV_WEATHER[w].hidden && weatherMutexReason(w, season) === null)
      .map(w => [w, (R_W_BASE[w] || 1) * (nightish ? (w === 'clear' || w === 'mist' ? 1.6 : 0.6) : 1)]);
    weather = rwPick(pool);
  } while (time === ctx.ENV.time && season === ctx.ENV.season && weather === ctx.ENV.weather && ++tries < 12);

  /* 2026-10-30（审查 M5）：走 applyState('random') —— 灯会 / 烟花 / 流星 / _nightPrev 一起收、PMREM 同步，
     与按钮同一条路。锚点随季节，所以先按目标季节的代表日算锚点再加 ±0.6h 抖动。 */
  const anchors = SOLAR.enabled ? timeAnchorsFor(SEASON_DOY[season]) : TIME_ANCHORS;
  const hour = (anchors[time] + (Math.random() * 1.2 - 0.6) + 24) % 24;
  ctx.applyState({ season, weather, time, hour }, { via: 'random' });
  /* ⚠️ 标签必须取**兜底后的目标态** ENV.to.weatherLabel，不能取 weatherTag()：
     后者读 ENV.cur（上一帧画面），本函数可能被连发调用（探针连抽两次），
     两次之间没有动画帧 → cur 还是旧景色，会返回"抽 A 报 B"的穿帮标签。 */
  const hs = document.getElementById('hourSlider');
  if (hs) hs.value = ctx.ENV.hour;
  const ro = document.getElementById('hourReadout');
  if (ro) ctx.placeHourTip(ctx.ENV.hour);
  return {
    time: ctx.ENV.time, season, weather: ctx.ENV.weather, hour: ctx.ENV.hour,
    label: `${ENV_SEASON[season].label} · ${ENV_TIME[time].label} · ${ctx.ENV.to.weatherLabel}`,
  };
}
return { randomScene };
}
