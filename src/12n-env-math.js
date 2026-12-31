// 12n-env-math.js — 12-env 的纯 DOM/主题与数学底色（2026-12-25 批一百零三，12-env 叶模块，不反向 import 12-env）。
import { THREE } from '../vendor.js';
import { MOON_FADE_HI, waterSunGates, effectiveWeather, fxGates, natureGates } from './12a-presets.js';
import { mainLightDir } from './12h-solar.js';
import { waterSurface, MAT, HALL_GLOW, DISTANT_MATS } from './01-materials.js';
import { skyMesh, rainbowMesh, scene, lumOf, ENV_BAKE_LUM, renderer } from './02-scene.js';
import { dragonflies, setPerchShowOK, swimTurtles, geese, GOOSE } from './08-assemble.js';
import { sun, fitShadowCamera, amb, fill, FILL_HOME, hemiLight } from './09-lights.js';
import { bloom, gtaoPass, gradePass } from './10-post.js';
import { gust } from './2b-wind.js';
import { SEASON_TINT_MATS, seasonMixUniform, seasonMeshCache, applyPresence, applyGLBSeason, collectSeasonGLB, willowLeafInsts, bambooLeafInsts, snowTintUniform } from './12f-season.js';
import { _lampVol, _groundSplashMat, lanternMat, worldLights } from './12d-lantern.js';
import { bananaDryUniform } from './06m-banana.js';

export const MOON_LIGHT = new THREE.Color(0xC9D8F2);
const FEST_LOOK_LEGACY = (() => { try { return /[?&]festlook=legacy(?:&|#|$)/.test(typeof location !== 'undefined' ? location.search : ''); } catch { return false; } })();
const MOON_WATER_LEGACY = (() => { try { return /[?&]moonwater=legacy(?:&|#|$)/.test(typeof location !== 'undefined' ? location.search : ''); } catch { return false; } })();
const NIGHT_STONE_MATS = [MAT.taihuHero, MAT.taihuLobe, MAT.taihuLobeDark];
const FILL_NIGHT = new THREE.Vector3(-18, 16, 28);
function applyNightStoneRelief(p){
  if (FEST_LOOK_LEGACY){ fill.position.copy(FILL_HOME); return; }
  const nightK = Math.max(0, Math.min(1, p.starAmount || 0));
  const festK  = Math.max(0, Math.min(1, p.festivalShow || 0));
  const fk = Math.max(0, Math.min(1, (nightK - 0.20) / 0.65));
  fill.position.lerpVectors(FILL_HOME, FILL_NIGHT, fk * fk * (3 - 2 * fk));
  const boost  = 1 + nightK * 1.6 + festK * 1.0;
  for (const m of NIGHT_STONE_MATS){
    if (!m) continue;
    if (m.userData.baseEnvMapI === undefined) m.userData.baseEnvMapI = m.envMapIntensity;
    m.envMapIntensity = m.userData.baseEnvMapI * boost;
  }
}
export const SUN_LIGHT_D = 68;
export const _sunTrue = new THREE.Vector3();
export const _tmpV = new THREE.Vector3();
export const _sunArr = [0, 1, 0], _moonArr = [0, 1, 0];
export const _moonV = new THREE.Vector3();
export function setLastFitPos(){
  const lp = sun.userData.lastFitPos || (sun.userData.lastFitPos = [0, 0, 0]);
  lp[0] = sun.position.x; lp[1] = sun.position.y; lp[2] = sun.position.z;
}
const uiRoot = document.documentElement;
let uiLastDark = null;                 // 主题只跟时段轴有关：记住上次写过的值，别每帧重写 CSS
const HUD_HALO = typeof location === 'undefined' || new URLSearchParams(location.search).get('hudhalo') !== '0';
const DUSK_HUD_LEGACY = typeof location !== 'undefined' && new URLSearchParams(location.search).get('duskhud') === 'legacy';
let uiLastHudMode = null;
const UI_SH_LIGHT = HUD_HALO ? '0 1px 0 rgba(255,255,255,.82),0 0 8px rgba(246,244,236,.78),0 0 16px rgba(246,244,236,.42)' : '0 1px 0 rgba(255,255,255,.75)';
const UI_SH_DUSK  = HUD_HALO ? '0 1px 2px rgba(22,12,8,.92),0 0 5px rgba(26,15,10,.76),0 0 12px rgba(32,18,12,.45)' : '0 1px 2px rgba(22,12,8,.88)';
const UI_SH_DARK  = HUD_HALO ? '0 1px 3px rgba(0,0,0,.88),0 0 10px rgba(8,12,18,.68)' : '0 1px 3px rgba(0,0,0,.85)';

export function applyEnvUiTheme(env){
/* 界面主题直接由**时段轴**决定，不由渲染出来的颜色反推。
   走这条路之前试过两种"算亮度"的写法，都栽在同一件事上：天气会改天色。
     · 用雾色：天气的"天光压灰"把雾色抬到中灰（夜+银装素裹 #767b81，亮度 0.196）
     · 用天空色：同一个压灰把 skyTop 从 #0b1220 抬到 #71767d（亮度 0.178）
   两次都是"夜里的暗场景"被判成亮场，面板在夜景里闪回一块白疙瘩。
   昼夜本来就是时段轴的语义（夜里就是暗），它有确定答案、不被任何天气手段污染，
   也正好对应面板上"晨/午/暮/夜"那四个字。暮色仍算亮场（面板压在夕阳上依然读得清）。 */
const dark = (env.time === 'night');
// 亮场：近黑字 + 暖白衬底（对比度由衬底兜底）
// 暗场：暖白字 + 深衬底。字色不用纯白，夜里纯白会眩
/* ⚠️ applyEnv 在 2.8 秒过渡里是**逐帧**被调用的，而主题只跟"时段轴"这个离散量有关：
   9 条 CSS 变量 × 168 帧 = 1500 次重复 DOM 写。只在真正翻转时写一次。 */
if (dark !== uiLastDark){
uiLastDark = dark;
uiRoot.style.setProperty('--ui-fg',      dark ? '#f2efe6' : '#121417');
uiRoot.style.setProperty('--ui-fg-dim',  dark ? '#dcd8ce' : '#26292e');
uiRoot.style.setProperty('--ui-fg-hint', dark ? '#c4c0b6' : '#3a3e44');
uiRoot.style.setProperty('--ui-panel',   dark ? 'rgba(18,22,28,.62)' : 'rgba(246,246,243,.60)');
uiRoot.style.setProperty('--ui-bg',      dark ? 'rgba(52,58,68,.60)' : 'rgba(255,255,255,.50)');
uiRoot.style.setProperty('--ui-bd',      dark ? 'rgba(232,230,224,.45)' : 'rgba(40,40,40,.42)');
uiRoot.style.setProperty('--ui-sh',      dark ? UI_SH_DARK : UI_SH_LIGHT);
uiRoot.style.setProperty('--ui-on-bg',   dark ? 'rgba(240,236,226,.95)' : 'rgba(30,34,40,.92)');
uiRoot.style.setProperty('--ui-on-fg',   dark ? '#14171c' : '#ffffff');
/* ── polish11 · T1 面板表面令牌（index.html:root 里定义的白天值由 CSS 兜底）──
   只有 5+3 条，与上面那组按同一"翻身才写"的节流：夜↔昼各写一次，过渡帧不重写。
   暗色取"深玻璃"而不是纯黑：宣纸风格里纯黑会像挖了个洞（与既有 --ui-panel .62 同族）。 */
uiRoot.style.setProperty('--ui-surface',      dark ? 'rgba(22,26,32,.80)'  : 'rgba(246, 246, 243, .94)');
uiRoot.style.setProperty('--ui-surface-2',    dark ? 'rgba(38,44,54,.78)'  : 'rgba(246, 246, 243, .94)');
uiRoot.style.setProperty('--ui-line',         dark ? 'rgba(214,202,178,.34)' : 'rgba(96, 72, 48, .85)');
uiRoot.style.setProperty('--ui-line-soft',    dark ? 'rgba(214,202,178,.22)' : 'rgba(96, 72, 48, .55)');
uiRoot.style.setProperty('--ui-ink',          dark ? 'rgba(240,236,226,.94)' : 'rgba(30, 32, 28, .92)');
uiRoot.style.setProperty('--ui-ink-dim',      dark ? 'rgba(206,198,182,.80)' : 'rgba(96, 72, 48, .85)');
uiRoot.style.setProperty('--ui-bubble-bg',    dark ? 'rgba(240,236,226,.95)' : 'rgba(30, 32, 28, .92)');
uiRoot.style.setProperty('--ui-bubble-fg',    dark ? '#14171c' : '#F0E4C8');
uiRoot.style.setProperty('--ui-line-wash',    dark ? 'rgba(214,202,178,.14)' : 'rgba(96, 72, 48, .12)');
/* polish12 · A1：不透明淡字。夜间 #B8AE9C 对深玻璃 #161A20 = 7.96:1、对按钮底 #262C36 = 6.40:1；白天值同 index.html:root */
uiRoot.style.setProperty('--ui-ink-mute',     dark ? '#B8AE9C' : '#5E5446');
/* polish12 · A4 追加：hint 色条。夜里提亮一档，免得淡赭在深玻璃上发闷 */
uiRoot.style.setProperty('--ui-hint',         dark ? '#D6B58A' : '#C49A6C');
}
/* 批次六：浮字 HUD（#hud/#stats）在暮色下切暖浅字色 + 暖暗柔影，消除深檐口前的描边感；
   #env 抽屉面板仍保持亮宣纸语义令牌，theme-tokens-unit 断言区间一字未动。逃生口 ?duskhud=legacy */
const hudMode = dark ? 'night' : (!DUSK_HUD_LEGACY && env.time === 'dusk' ? 'dusk' : 'day');
if (hudMode !== uiLastHudMode){
  uiLastHudMode = hudMode;
  uiRoot.style.setProperty('--ui-fg', hudMode === 'night' ? '#f2efe6' : hudMode === 'dusk' ? '#fff8ec' : '#121417');
  uiRoot.style.setProperty('--ui-sh', hudMode === 'night' ? UI_SH_DARK : hudMode === 'dusk' ? UI_SH_DUSK : UI_SH_LIGHT);
}
}

export function applyEnvLightDirection(p, deps){
const { _lapseDefer, _shadowDefer } = deps;
  sun.color.copy(p.sunColor); sun.intensity = p.sunIntensity;
  /* ── 主光方向（2026-10-30 · 审查 M3/M4 重写）──
     _sunTrue = 真实太阳方向（p.sunPos，真实太阳模式下可在地平线下）：天空日轮 / 水面波光 / 彩虹认它；
     投影主光另算，分两段**球面插值**，全程连续、不再硬切：
       ① 太阳（钳到地平线上 3°）→ 夜间兜底方向（旧 night 预设的 [-34,52,-22]），权重 = 1 − 白天度；
       ② 再 → 月亮，权重 = mw（月光接管度，本身就是连续量）。
     旧写法 `if (mw > 0.01) sun.position.set(月向)` 在 0.01 处整片换阴影方向（M4），
     而旧模式下暮→夜的 sunPos 线性插值让主光在日落后反而升高（M3）。
     ⚠️ 用 slerp 不用 lerp：黄昏太阳在西、月亮在东，线性插值会掠过零向量、方向乱甩。 */
  _sunTrue.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
  if (_sunTrue.lengthSq() < 1e-9) _sunTrue.set(0, 1, 0);
  _sunTrue.normalize();
  const solarMode = (p.solar || 0) > 0.5;
  const sunArr = _sunArr; sunArr[0] = _sunTrue.x; sunArr[1] = _sunTrue.y; sunArr[2] = _sunTrue.z;   // 复用（mainLightDir 只读入参）
  let lightDir = mainLightDir(sunArr, p.dayK ?? 1, null, 0, solarMode);   // 先不算月亮（月光接管度在下面）
  sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
  /* ── 月亮 → 天空 / 池水 / 主光（2026-09-19 老黄需求）──
     ① 天空与水面只写 uniform：月轮本体在 sky shader 里（它会被平面反射渲进池面，
        所以"池中有月"是自动成立的，不需要另画一个倒影）；
     ② 主光跟着月亮走：夜里那盏"太阳灯"本来就是月光替身（night 预设 0xA8BEE0 / 0.26），
        复用同一盏 → 阴影方向与月光一致，也不多一张阴影贴图（省一次全场深度渲染）。
     ③ 月相（2026-10-30）：uMoonPhase = 被照亮比例（12h moonIllum，按日期或 ENV.moonPhase）；
        月光增益也乘它 —— 新月前后的蛾眉月照不亮园子。 */
  let mw = 0, illum = 1;
  if (p.moonPos){
    _moonV.set(p.moonPos[0], p.moonPos[1], p.moonPos[2]);
    if (_moonV.lengthSq() < 1e-6) _moonV.set(0, 1, 0);
    _moonV.normalize();
    /* 贴地平线时淡出：真实的月出/月落会被大气消光压暗并染红，这里只做压暗（染色会与
       黄昏的暖调打架）。窗口上沿走 MOON_FADE_HI（随 MOON_ARC.peakAlt 定，≈2.9°），
       下沿 0.0028 ≈ 0.16° —— 月亮一离地平线就迅速亮起来，"刚爬上来还很淡"。 */
    const alt = Math.max(0, Math.min(1, (_moonV.y - 0.0028) / MOON_FADE_HI));
    illum = Math.max(0, Math.min(1, p.moonIllum ?? 1));
    /* 月轮可见度：蛾眉月本身就细，亮度只轻压（下限 0.35），形状交给 uMoonPhase 切。 */
    const vis = (p.moonVis || 0) * alt * alt * (3 - 2 * alt) * (illum < 0.02 ? 0 : 0.35 + 0.65 * illum);
    const mu = skyMesh.material.uniforms;
    mu.uMoonDir.value.copy(_moonV);
    mu.uMoonAmount.value = vis;
    if (mu.uMoonPhase) mu.uMoonPhase.value = Math.max(0.02, illum);
    if (waterSurface){
      const wu = waterSurface.material.uniforms;
      const nk = Math.max(0, Math.min(1, p.starAmount || 0));
      const wMoon = MOON_WATER_LEGACY ? vis : vis * (nk * nk * (3 - 2 * nk));
      if (wu.uMoonDir){ wu.uMoonDir.value.copy(_moonV); wu.uMoonVis.value = wMoon; }
    }
    /* ── 晴午太阳波光 → 水面（2026-09-21）：与月光同构，但只补水面不补天空（日轮本就在
       sky shader / 平面反射里）。uSunVis = 白天度 × 日光系数 × 晴天：
       ① 白天度用 starAmount 判（夜 1 / 昼 0，日照越深越关，避免夜里把月亮当太阳打出白刺）；
       ② 日光系数 —— 2026-11-22 美术批次 #7 改造：旧版 noonC 只在仰角 0.52~0.72
          （≈31°~46°）起坡 ⇒ 晨暮太阳仰角 10~25° 时**整条金色波光带缺席**，
          水面白天只有正午那一小时有波光，晨光/夕照里池面死寂。
          新版两段式：正午段保持旧口径（0.52 起坡到 0.72 全亮，观感一字不动）；
          低仰角段 0.05~0.52 给 0.35 的**低档恒定值** —— 晨暮太阳斜挂时波光带
          低而长、亮度压到正午的三成半（物理上斜射的镜面反射更弱，观感上
          '金色长带'比'白刺一片'耐看得多）。雨后初晴 + 暮的组合由此第一次
          能看到'夕阳在湿水面拖金'——这正是全项目最上镜的一帧。
       ③ 晴天用 cloudAmount 判 —— 云一厚（>0.82）就关，阴雨雪/阴天整片不闪。
       ⚠️ 真实太阳模式下方向取**真实太阳**（_sunTrue），旧模式沿用主光方向（同旧行为）。 */
    if (waterSurface){
      const wu = waterSurface.material.uniforms;
      if (wu.uSunDir){
        const sd = solarMode ? _sunTrue : _tmpV.set(lightDir[0], lightDir[1], lightDir[2]);
        wu.uSunDir.value.copy(sd);
        /* 公式搬进 12a waterSunGates（2026-11-23，纯函数可单测）：uSunVis 口径一字不变；
           焦散另取 caustic（只正午段）—— 低仰角档是给波光的，焦散在晨暮该归零。 */
        const g = waterSunGates(sd.y, p);
        wu.uSunVis.value = g.sunVis;
        if (wu.uCausticVis) wu.uCausticVis.value = g.caustic;
      }
    }
    /* 主光交给月亮的前提是**真的入夜了**：starAmount 是现成的"夜色深度"通道。
       黄昏月亮虽已升起，但太阳还在西边压着 —— 那时把主光拽向东方会出现"夕阳还在、影子从东边来"的穿帮。
       0.45→0.85 这一段就是日落到月升的交接。 */
    const nightness = Math.max(0, Math.min(1, p.starAmount || 0));
    const ss = Math.max(0, Math.min(1, (nightness - 0.45) / 0.40));
    mw = vis * ss * ss * (3 - 2 * ss);
    if (mw > 0){
      _moonArr[0] = _moonV.x; _moonArr[1] = _moonV.y; _moonArr[2] = _moonV.z;
      lightDir = mainLightDir(sunArr, p.dayK ?? 1, _moonArr, mw, solarMode);
      sun.color.lerp(MOON_LIGHT, 0.75 * mw);
      sun.intensity = p.sunIntensity * (1 + 0.95 * mw * (0.4 + 0.6 * illum));
    }
  }
  /* 距离：真实太阳模式恒 68；旧模式白天保持 sunPos 原长（阴影拟合口径不变），月光接管时向 68 过渡。 */
  const baseLen = Math.hypot(p.sunPos[0], p.sunPos[1], p.sunPos[2]) || SUN_LIGHT_D;
  const LD = solarMode ? SUN_LIGHT_D : baseLen + (SUN_LIGHT_D - baseLen) * mw;
  sun.position.set(lightDir[0] * LD, lightDir[1] * LD, lightDir[2] * LD);
  /* 2026-10-29（审查 M8）：发布主光的最终基准（含月光增益），烟花按它乘系数；
     ENV.cur.sunIntensity 不含月光增益，不能当基准。 */
  sun.userData.envI = sun.intensity;
  /* ── 物体影子强度随天气（2026-09-28 用户："阴霾和薄雾不该有影子"）──
     sun.shadow.intensity 是 three r155+ 的公开通道（shader 端 mix(1.0, shadow, k)）：
     阴影深度图照常渲，只调"影子的存在感"⇒ 阴/雾切换零额外渲染成本。
     阴霾/薄雾 → 0（漫射光投不出边界清晰的硬影）；晴/暴雨/雪 → 1。缺键兜底 1
     （探针重放旧参数集、或未过天气层的路径都不会误关影子）。 */
  sun.shadow.intensity = (p.shadowK === undefined ? 1 : p.shadowK);
  /* 阴影视体自适应（2026-09-18 重写，见 fitShadowCamera 处的长注释）：
     旧写法是「固定 ±28/±24，再按 1/仰角 放大」—— 那个旋钮的理由是错的
     （ortho 视体的 XY 只需要罩住投射物**轮廓**，影长由 near/far 承担），
     而且固定盒本来就比园子轮廓小 8m，盒外的影子边界会被硬切成一条亮缝。
     现在改成把投射物包围盒的 8 个角投到光空间直接拟合，永远刚好罩住全场。
     只在光向真的动了才重算（静止时防抖，免得每帧刷新投影矩阵）。 */
  if (Math.abs(sun.position.x - (sun.userData.lastFitPos ? sun.userData.lastFitPos[0] : 1e9)) > 0.01 ||
      Math.abs(sun.position.y - (sun.userData.lastFitPos ? sun.userData.lastFitPos[1] : 1e9)) > 0.01 ||
      Math.abs(sun.position.z - (sun.userData.lastFitPos ? sun.userData.lastFitPos[2] : 1e9)) > 0.01){
    /* 2026-10-29（审查 M7）：流转中 advanceReel 每帧调本函数、光向每帧都超阈值 ⇒ 原来每帧
       全量重渲 6144² 阴影，它那边的 4Hz 节流形同虚设。流转时只记脏，拟合+重渲交给 advanceReel
       按 4Hz 做（不拟合就不重渲：shadow.matrix 只在阴影 pass 里更新，图与矩阵始终配套）。 */
    if (_shadowDefer || _lapseDefer){ sun.userData.fitDirty = true; }
    else {
      setLastFitPos();
      fitShadowCamera();
      renderer.shadowMap.needsUpdate = true;
      sun.userData.fitDirty = false;
    }
  }
  return { solarMode };
}

export function applyEnvLighting(p){
  amb.color.copy(p.ambColor);  amb.intensity = p.ambIntensity;
  fill.color.copy(p.fillColor); fill.intensity = p.fillIntensity;
  hemiLight.color.copy(p.hemiSky); hemiLight.groundColor.copy(p.hemiGround);
  hemiLight.intensity = p.hemiIntensity;
  scene.fog.color.copy(p.fogColor); scene.fog.density = p.fogDensity;
  /* 夜段雾色上限（交接遗留 #7）：雾色明度不许高于天光 ——
     否则"夜+浓雾"里被雾吞掉的远山会比天空还亮（fogGray 把夜雾往亮灰拉，
     scene 侧比值收敛到 1.05 后渲染实测仍是亮斑：ACES tone mapping 对暗部有
     toe 抬升，雾色在屏幕上被额外提亮，所以 scene 侧必须压到天空的 0.9 倍）。
     以地平线天光为参照、**仅暗环境启用（白天天空亮、比值恒满足不触发）**；
     ⚠️⚠️ 2026-10-03 把这句话的**后半句证伪了**，但仍**保持原行为不改**（见下）；
     multiplyScalar 保色相，夜里仍是蓝黑调。
     ── 2026-10-03 量证（未改行为，记录在此防重复研究）──────────────────────
     原注释写的"白天天空亮、比值恒满足不触发"**方向是错的**：
     正午 `skyHorizon` #DCE7EC(lum 0.898) 与 `fogColor` #DCE3E2(lum 0.884) 只差 **1.4%**，
     比值满足**不是因为雾色不会再亮，而是因为雾色本来就和天光几乎同值**。
     实测（`outputs/_diag/band-scan.mjs`，正午·夏·晴·默认机位 1400×800）：
       · 176m 处 Exp2 雾吃掉 **57%** ⇒ 最远那层远山被 57% 混进一个"与天空同值"的颜色；
       · 四层叠剪影的**后两层整体并进天空**（far 层 176~207 vs 天 193~206）；
       · 画面上幅 y 48~101 是一条「天 100% · 亮度 ≥200 · 园景 0%」的平白带；
       · 而默认机位可见的天空只有地平线以上 **0~3°**（俯角 19.3° + 半 FOV 22.5°）
         ⇒ 整片可见天幕都落在 horizon 色里，本来就没有梯度。
     ⇒ 曾**试行**把本条钳制扩到全天候（亮环境 0.90），实测**收益只有约 1 luma**：
       `hill-guard` 脊线对比 −7.21 → −8.00，远层亮度 −2~3（因为 `lumOf` 算的是**线性**
       空间亮度，0.90 的线性比只相当于约 0.955 的 sRGB 比，而 multiplyScalar 也发生在线性空间）。
       **但代价是打破了 mist-guard §1「白天不该被钳位误伤」这条明确的设计保证
       （它断言"正午 scene 雾色 = 参数雾色"，当场报红，且那条判据守的是真意图、不是坏判据）。**
       收益 1 luma vs 打破既有白天观感保证且**无法在真屏上验收** ⇒ **已回退**。
     ⇒ 真正的修法不在这一条（幅度不够），在**山体卡片环向覆盖**（最远一层 8 张 × 26~54m
       ≈ 320m 对周长 1106m 只有 29% 覆盖）或**天端配色**，两条都是需要真屏拍板的美术取舍。
       完整数据与两个选项见 README「P1-0」。 */
  const hLum = lumOf(p.skyHorizon);
  if (hLum < 0.30){
    const fLum = lumOf(scene.fog.color);
    /* ⚠️ 系数 0.90 → **0.86**（2026-09-27，修 night+mist 的既存红：山 64.07 vs 天 62.42）。
       为什么 0.90 不够：这条钳制的**参照 `hLum` 本身就是被 mist 抬起来的**
       （`ENV_WEATHER.mist` 的 fogGray=0.26 把 skyHorizon 往亮灰拉）⇒ 上限 `hLum*0.90`
       水涨船高，钳制等于没做。实测越界幅度虽只有 0.15（容差 1.5 之上的边缘），
       但方向是"剪影反白发亮"，一眼假，必须压下去。
       0.86 仍**只在暗环境**触发（`hLum < 0.30`），白天天光恒远大于雾色 ⇒ 不影响日景；
       且它同时压低了雾本身，夜+浓雾的"雾里看山"会更有层次（山更暗、雾仍淡）。
       ⚠️ 别为了让它变绿去动 probe/mist-guard.mjs 的容差 —— 那条容差 1.5 有注释交代
       （山体基础色 + 抗锯齿抖动），产品侧压暗才是正解。 */
    const fMax = Math.min(hLum * 0.86, 0.15);
    if (fLum > fMax) scene.fog.color.multiplyScalar(fMax / fLum);
  }
  /* 环境贴图强度随天光走（见 ENV_BAKE_LUM 处的说明）：否则夜景里的石材/木材/水面
     仍在反射白天的天空，明明白墙已经暗下去了。
     ⚠️ 2026-09-25：反射**色**由 setEnvPreset 按时段缓存贴图解决（见下），
        这里只负责把**强度**标量调对 —— 两者互补，不要删掉任何一边。 */
  const curLum = (lumOf(p.skyTop) + lumOf(p.skyHorizon)) * 0.5;
  if (scene.environmentIntensity !== undefined){
    scene.environmentIntensity = Math.max(0.08, Math.min(1.25, curLum / ENV_BAKE_LUM));
  }
  /* PMREM 按时段缓存（2026-09-25）：不在 applyEnv 里调用（它会每帧兜底触发），改为
     在 setEnv 的时段变化后一次性切换缓存。稳态零重烘，过渡期间也不重烘（过渡用缓存的旧贴图）。 */
  // setEnvPreset 已移到 setEnv() 中时段变化后调用
  /* 远山 albedo 跟天光走（见 DISTANT_MATS 处的说明）：四层远山是 MeshBasicMaterial，
     不吃任何光，不跟着天光压暗的话夜里会在夜空上发亮（山 35.4 vs 天 16.9 的实测）。
     与上面 environmentIntensity **同源同算**，山和它背后的天同步变暗。
     floor 0.06：留一丝轮廓，别纯黑成一块死斑（夜山仍应有极淡的剪影可读）。
     ⚠️ 每次都从 baseColor 重算，不要就地乘 —— 就地乘会逐帧累积衰减成纯黑。
     ⚠️ 2026-09-22 晚曾把"柱状远树"也挂进这张表；2026-09-23 该层整层删除，本表回到四层远山。 */
  const hillAmb = Math.max(0.06, Math.min(1.0, curLum / ENV_BAKE_LUM));
  for (const m of DISTANT_MATS){
    m.color.copy(m.userData.baseColor).multiplyScalar(hillAmb);
    /* F6：山脊向雾色垂直渐变的目标色由 ShaderMaterial 的 fogColor uniform
       承担，three 每帧按 scene.fog 自动刷新，这里不用手动同步。 */
  }
  /* 梅花自发光跟天光走（2026-10-24 · 扫图发现"冬季夜里整团自发光，像会亮的红树"）：
     原值是常量（花瓣 0.75 / 花苞 0.55，2026-10-07 为"冬季暗光里看得见花色"加的）。
     白天没问题；夜里环境亮度只剩 ~8% ⇒ 花比背景亮一个数量级，读作发光树。
     系数 = 0.33 + 0.67×amb：白天（amb≈1）逐字不变；夜里压到 ~0.38 倍
     （红 0.75→0.29、黄 0.75→0.29 —— 黄的发光色亮度本来就是红的两倍多，必须一起压）。
     ⚠️ 每帧从 base 重算（与 hillAmb 同款纪律，不就地乘，否则逐帧累积）；
     花苞/凋谢两份材质一起带。plum-guard 的缺陷态对照在同任务内设值即渲，不受本行影响。 */
  const plumK = 0.33 + 0.67 * Math.min(1, curLum / ENV_BAKE_LUM);
  for (const m of [MAT.plumBlossomRed, MAT.plumBlossomYellow, MAT.plumBud, MAT.plumWithered]){
    if (!m) continue;
    if (m.userData.plumBaseEI === undefined) m.userData.plumBaseEI = m.emissiveIntensity;
    m.emissiveIntensity = m.userData.plumBaseEI * plumK;
  }
  applyNightStoneRelief(p);
}

export function applyEnvSkyAndGrade(p, state){
  const su = skyMesh.material.uniforms;
  su.uTop.value.copy(p.skyTop);
  if (p.skyMid) su.uMid.value.copy(p.skyMid);
  su.uHorizon.value.copy(p.skyHorizon);
  su.uSunColor.value.copy(p.sunDisk);
  /* 日轮方向：真实太阳模式下取**真实**太阳（落山就到地平线下、天上不再挂"第二个月亮"，审查 L6/M3）；
     旧模式沿用主光方向（含月光替身，旧行为）。 */
  if (state.solarMode) su.uSunDir.value.copy(_sunTrue); else su.uSunDir.value.copy(sun.position).normalize();
  su.uCloudTint.value.copy(p.cloudTint);
  su.uCloudAmount.value = p.cloudAmount;
  // 阴天没有可见日轮 —— 阴霾给 diskFade=1 把天光里的日轮彻底抹掉，
  // 否则"阴天"的画面上会挂着一个亮太阳，一眼假
  su.uDiskFade.value = p.diskFade !== undefined ? p.diskFade : 0;
  /* 银河 / 余辉 / 星点门（2026-11-23 · 视觉打磨批次 1，见 12a fxGates 头注释 ①①b②）。
     走 applyEnv ⇒ 烟花 / 闪电收尾重跑 applyEnv 时一并复位，切天气随 mixInto 缓动。
     星点：云量越大越少（原式），2026-11-26 起再按空气含水量收（薄雾夜不再比晴夜星多）。 */
  const fx = fxGates(p);
  su.uStarAmount.value = fx.starPts;
  if (su.uMilkyWay) su.uMilkyWay.value = fx.milkyWay;
  if (su.uSunGlow) su.uSunGlow.value = fx.sunGlow;
  /* 七色彩虹（2026-09-30 雨后初晴 · 二轮）：虹心方向。
     ⚠️ **方位严格取太阳的反方向**（真实成因：背对太阳才看得到彩虹），但**仰角被抬起**
        到虹弧能落在天上 —— 因为物理上：正午（太阳仰角约 48°）反日点在地平线下同样角度，
        虹弧整体落到地平线以下 ⇒ **看不到**；而面板默认时段正是正午 ⇒ 用户一选这个场景
        永远看不到彩虹（实测反日点仰角恒为 −24°）。这是**明确的艺术性让步**：
        保方位（背对太阳）、抬仰角（保证可看）。targetElev = 0.62 − 太阳仰角×0.55
        （钳在 −0.25~0.45 rad ≈ −14°~26°），虹弧（42° 半径）便落在天上 20~60°。
     ⚠️ 太阳没升起来就没有虹（夜里/日出前）；夜里另按 uStarAmount 门控。
     ⚠️ **虹轴仰角定在 −15°~−24°**（2026-10-01 二次实测）：弧顶仰角 = 虹轴仰角 + 42°，
        所以 −15° ⇒ 弧顶 27°、−24° ⇒ 弧顶 18°。这是"虹落在园墙上方、不顶到画框
        上沿"的位置（改前是 −8°~−12° ⇒ 弧顶 30°~34° ⇒ 纵向 0%，虹顶压在画面顶端，
        老黄反馈"又高又远"）。
        真实成因是虹心恒与太阳反向、仰角 = −太阳仰角；正午太阳 47° 时虹心在地平线下
        47°、整条虹**物理上不可见** —— 抬到 −15°~−24° 是明确的艺术性让步
        （让彩虹在园林里看得见），别"修正"回物理值。
        第一版曾按物理取 target=0.62−太阳仰角×0.55，正午算出 9° ⇒ 弧顶 49°
        ⇒ **整条弧在画面外**。 */
  {
    /* ⚠️⚠️ 第九轮（2026-10-02，老黄："这个彩虹弧度太低了，角度不对，做得弧度再大一些，
       高一些；颜色过于鲜艳已经不真实了"）：虹的**几何本体**换成了 02-scene 里的
       **世界空间大拱**（那里有完整定案：球面环方案在默认机位 ±36° 窄视野里，矢高被
       几何锁死在 4~6°，"弧度太低"调参数原理上救不了 —— 前八轮一直在调错的东西）。
       ⇒ 方位（CAM_AZ）、弧窗（ARC_HALF/uArcAzOff）、虹轴仰角（target）这些
       **只有球面环才需要**的旋钮全部作废，本块只剩**强度通道**一条线：
         天气开关 × 时段乘子 rainbowMul × 白天门控 dayK × 夜间星量门控。
       ⚠️ rainbowMul（暮 2.20）是第八轮为"暮色暖背景同化暖色段"加的补偿，
       大拱几何下浓度整体降了一档（饱和 1.18 / 亮度 1.02），实测后可能要回落 ——
       先保留观察，别提前动。 */
    const sd = su.uSunDir.value;
    const sunElev = Math.asin(Math.max(-1, Math.min(1, sd.y)));
    const dayK = Math.max(0, Math.min(1, (sunElev - 0.02) / 0.12));
    const ru = rainbowMesh.material.uniforms;
    ru.uRainbow.value = (p.rainbow || 0) * (p.rainbowMul ?? 1) * dayK * (1 - Math.min(1, su.uStarAmount.value / 0.35));
  }
  renderer.toneMappingExposure = p.exposure;
  bloom.strength = p.bloomStrength;
  bloom.radius   = p.bloomRadius;
  bloom.threshold = p.bloomThreshold;
  if (gtaoPass) gtaoPass.blendIntensity = p.gtaoBlend;
  const gu = gradePass.uniforms;      // 写 pass 自己那份（模板是死的，见 composer 处的说明）
  gu.uContrast.value   = p.grade.contrast;
  gu.uSaturation.value = p.grade.saturation;
  gu.uWarmHi.value.copy(p.grade.warm);
  gu.uCoolLo.value.copy(p.grade.cool);
  gu.uSplit.value      = p.grade.split;
  gu.uVignette.value   = p.grade.vignette;
  lanternMat.emissiveIntensity = p.lamp * 1.15;
  if (lanternMat.userData.uLampS) lanternMat.userData.uLampS.value = p.lamp * 1.15;   // SSS 纸粒强度与发光同步
  /* 堂内暖光透窗（2026-11-22 · 美术批次 #10）：窗纸衬板随同一盏"夜灯"通道点亮。
     夜 1 ⇒ 0.55、暮 0.25 ⇒ 0.14、昼 0。与灯笼同步过渡（同吃 p.lamp，mixInto 缓动），
     灯会档一并亮。强度低于 bloom 阈值 ⇒ '透暖'不是'光晕'。 */
  /* 2026-11-23：再乘"太阳够低"（12a fxGates ⑤）—— 真实太阳模式下午按正午度混"暮"预设，lamp 从
     14:50（春，仰角 44°）就 >0.05，16:45 仰角 20° 已到 0.1375，大太阳下窗纸在发光。暮锚点（7°）值不变。 */
  MAT.latticeBack.emissiveIntensity = fx.hallWarm;
  MAT.palaceSilk.emissiveIntensity = fx.hallWarm * 1.5;   // polish8b 堂内宫灯：与窗纸透暖同通道（夜 0.83 / 暮 0.21 / 昼 0）
  /* polish8c 夜里灯火：窗纸 / 外屋衬板 / 堂内点光源同吃 fx.hallWarm（夜 0.55、暮 ≈0.14、昼 0）。 */
  MAT.winPaper.emissiveIntensity = fx.hallWarm * 0.95;
  MAT.latticeBackOut.emissiveIntensity = fx.hallWarm * 0.30;
  if (HALL_GLOW.light) HALL_GLOW.light.intensity = HALL_GLOW.base * (fx.hallWarm / 0.55);
  /* ⚠️ 自发光 3.4 → 1.15（2026-09-21 方案 n2 二轮·特写实测）：3.4 在 ACES+bloom
     下把灯身整体打成纯白，"宫灯"退化成光球，腰鼓轮廓/纸纹/顶珠全部淹没。
     1.15 仍在 bloom 阈值 0.90 之上 → 光晕照旧挂得住，但灯面保留纸纹明暗，
     远看是亮点、近看是灯笼。 */
  /* 灯笼点光 = lamp 通道的第二个消费端（第一个是自发光强度）。
     以前这里**没人接线**：worldLights 被填进去却从没被读过，于是那两盏灯
     白天也以固定强度亮着 —— 既浪费又不真实。现在按时段走：晨/午 lamp=0 → 全灭，
     暮 0.25 → 微亮，夜 1.0 → 全亮。
     ⚠️ 只调 intensity、绝不切 visible：Three 的材质 program 缓存 key 含"参与渲染的灯数"，
     隐藏一盏 = 灯数变化 = 全场材质重新编译（几百毫秒卡顿）。强度归零仍占一点 ALU，
     换来的是切换环境时零重编译 —— 这笔交换是值的。 */
  for (const L of worldLights) L.intensity = L.userData.base * p.lamp * (L.userData.flick ?? 1);
  if (_lampVol){ _lampVol.uniforms.uLamp.value = p.lamp; _lampVol.uniforms.uRain.value = p.rainAmount || 0; }  // 体积光锥 alpha/散射随灯与雨
  if (_groundSplashMat){ _groundSplashMat.uniforms.uLamp.value = p.lamp; _groundSplashMat.uniforms.uRain.value = p.rainAmount || 0; }
  // 核显档的水面用天空色近似反射，天空一变它也要跟着变
  if (waterSurface){
    const wu = waterSurface.material.uniforms;
    if (wu.uSkyTop)     wu.uSkyTop.value.copy(p.skyTop);
    if (wu.uSkyMid && p.skyMid) wu.uSkyMid.value.copy(p.skyMid);
    if (wu.uSkyHorizon) wu.uSkyHorizon.value.copy(p.skyHorizon);
  }
}

export function applyEnvSeasonWeather(p, deps){
const { ENV, applySurfaces } = deps;
  /* ── 季节：植被色调 / 存在性 / 动物行为 ── */
  seasonMixUniform.value = p.tintMix;
  /* 柳帘季节亮度：tint 是保明度换色，压不出"春芽发亮/夏翠深"的明度差 ——
     直接驱动叶帘材质底色。P3：通过参数集插值，避免季节切换瞬间跳变。 */
  MAT.willowLeaf.color.setScalar(p.willowLeafBrightness ?? (ENV.season === 'spring' ? 1.30 : 1.00));
  /* 竹叶春芽提亮（2026-09-16 用户反馈"春/夏竹叶无差别"）：seasonTint 换色是
     **保明度**的 —— 嫩绿 #8ecb58 的明度被 shader 拉回与本色一致（sLum/tLum≈0.42），
     春竹叶实际 = 本色 ×0.42 的暗绿，与夏几乎同色。与 willowLeaf 同一对策：
     copy 基色后乘季节亮度（春端点 1.35/1.25）。copy 基色防 applyEnv 逐帧调用累积。 */
  MAT.leaf.color.copy(MAT._leafBase); MAT.leafDeep.color.copy(MAT._leafDeepBase);
  MAT.leaf.color.multiplyScalar(p.bambooLeafBrightness ?? 1.0);
  MAT.leafDeep.color.multiplyScalar(p.bambooDeepLeafBrightness ?? 1.0);
  /* 芭蕉假茎冬季枯株：压掉环境反射 —— 否则 PMREM 里草地/天空的绿会把
     tint 的枯黄褐（0x9C8A58）洗回暗橄榄绿，萧瑟残株读不出来。P3：参数集插值。 */
  MAT.banana.envMapIntensity = p.bananaEnvMapIntensity ?? ((ENV.season === 'winter') ? 0.05 : 0.5);
  MAT.banana.roughness = p.bananaRoughness ?? ((ENV.season === 'winter') ? 0.96 : (MAT.banana.userData.dryRough || 0.7));
  /* 芭蕉冬态浓度（2026-12-03）：0 = 夏叶常绿、1 = 枯叶黄褐且叶尖下垂。
     由 12g 的 SEASON_MATERIAL_TARGETS 给端点、mixInto 过渡插值；
     uBananaDry 是 06m 里的模块级共享 uniform，冠层叶材质（GLB/替身）都引用同一对象。
     枯叶**不消失**（多年生草本：冬天枯叶仍挂在假茎上），所以这里只改外观不改显隐。 */
  bananaDryUniform.value = p.bananaDry ?? (ENV.season === 'winter' ? 1 : 0);
  for (const [mat] of SEASON_TINT_MATS){
    const u = mat.userData.seasonTint;
    const c = p[mat.userData.seasonKey];
    if (u && c) u.value.copy(c);
  }
  /* ⚠️ 2026-10-27 复核：这里原来连续调了**两次** collectSeasonGLB()（:349 与下方
     applyPresence 之后各一次），每次内部 2 个 world.traverse ⇒ 过渡期每帧 4 遍全园点名。
     两次之间没有任何代码读 seasonGLB ⇒ 第一次是纯重复，删掉。稳态后由 12f 的
     早退守卫兜住（见 collectSeasonGLB 的 _glbSettled），迟到资产走 onAssetAttached。 */
  if (window.__ENVDBG){
    const wl = seasonMeshCache.get(MAT.wisteria) || [];
    const visBefore = wl.map(o=>o.visible?1:0).join('');
    console.log('[ENVDBG] p.wisteriaShow=' + p.wisteriaShow + ' cacheLen=' + wl.length +
                ' visibleBefore=' + visBefore.slice(0,20) + ' label=' + p.weatherLabel);
  }
  applyPresence(p);
  collectSeasonGLB();
  applyGLBSeason(p);
  for (const it of willowLeafInsts) it.o.count = Math.max(0, Math.round(it.max * p.willowLeaf));
  /* 竹叶季节叶量：春稀（0.55，抽竿后刚长叶）→ 夏茂（1.0）→ 秋微落（0.85）→ 冬常绿稍疏（0.65） */
  for (const it of bambooLeafInsts) it.o.count = Math.max(0, Math.round(it.max * p.bambooLeaf));
  /* 蜻蜓：季节管"存不存在"，天气管"飞不飞"。
     暴雨/风雪里蜻蜓是停栖的，不该照常游弋 —— 这是之前漏掉的一层天气修正。 */
  {
    /* 2026-11-24（批次 2 · A）：判据收进 12a natureGates —— 旧 rain>0.4 放过了细雨（夏 0.342 / 春 0.304），
       且没有昼夜门（夏夜 21:30 七只游弋 + 两只停栖全在）。现：雨 >0.12 / 雪 / 大风 / 冬 / 白天度 ≤0.35 全收。 */
    const dfOn = natureGates(p, ENV.season, effectiveWeather()).dragonfly;
    for (const d of dragonflies) d.visible = dfOn;
    /* 停栖蜻蜓同口径。这里只写开关，位置在渲染循环里逐帧算（隐藏期间不更新，重现时从停栖态重算）。 */
    setPerchShowOK(dfOn);
    /* 大雁（2026-09-30）：按**季节**迁徙（春/秋 gooseShow=1，夏/冬 0 ⇒ 整队隐藏）。
       ⚠️⚠️ 2026-10-05 老黄："春秋季大雁在狂风暴雨场景依旧在天上飞，这个不合理" ⇒ 加**恶劣天气落地**：
       判据用**参数**而不是天气名（`rainAmount / snowAmount` 够大就不飞）—— 真雁遇狂风暴雨/风雪会落地
       避险；薄雾、雨后初晴（rain=0）照飞，小雨也照飞（原注释"雁在雨天照样飞"对小雨成立、对暴雨不成立）。
       ⚠️⚠️ 2026-10-02 第九轮：顺带按季节写**飞行方向**（老黄："从整个画面中从左到右
       （春季），从右到左（秋季）"）：春 +1（西→东 = 画面左→右）、秋 −1。
       dirSign 只在过渡期间（applyEnv 被调时）写 —— 但换季是 3s 过渡里发生的事，
       用户会看到"方向在 3 秒内翻转"，这正是期望的（南飞/北飞本来就是渐变的）。
       ⚠️ 立即生效：若用户正处在 gap 间隙（整队在画外），下一个波次就按新方向来，
       画面里读不出"方向突变"；不必为此中断当前波次。 */
    const fowlGrounded = (p.rainAmount || 0) > 0.5 || (p.snowAmount || 0) > 0.5;
    const gooseOn = p.gooseShow > 0.03 && !fowlGrounded;
    for (const g of geese) g.visible = gooseOn;
    GOOSE.dirSign = (ENV.season === 'autumn') ? -1 : 1;
  }
  for (const tw of swimTurtles) tw.visible = p.turtleShow > 0.03;
  /* ── 天气：风 / 积雪 / 湿地 ──
     ⚠️ 这里**不写** WIND.uWindStrength：applyEnv 只在过渡期间被调用，
     写在这里会立刻被每帧的 updateWind 覆盖（实测底值 2.2 → 0.153）。
     风力统一由 updateWind 每帧合成，这里只交代"阵风该有多猛"。 */
  gust.peakMul = p.gustMul !== undefined ? p.gustMul : 1;   // 狂风下随机阵风不再叠得很高
  if (p.snowTint) snowTintUniform.value.copy(p.snowTint);
  /* 积雪 / 湿地 / 空气含水量统一走 applySurfaces（批次 2 · B/C）：余韵水位与预设取大，
     稳态（无过渡、无流转）时由 tickLinger 每帧单独调它，不必整套 applyEnv。 */
  applySurfaces(p);
}
