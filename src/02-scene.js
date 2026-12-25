// 02-scene: from index.html inline 615..854
import { THREE, OrbitControls } from '../vendor.js';
import { CFG, bootMark, HOOKS } from './00-config.js';
import { pickTier } from './00a-quality.js';
import { createEnvCache } from './02a-env-cache.js';
import { ctxRestoreHere } from './00d-ctx.js';   // 2026-11-28：上下文恢复由 11-loop 的协调者统一调度（?ctxrestore=0 回旧接线）
/* ══════════════════════════════════════════════════════════════
   2 · 渲染器 / 相机 / 控制器   ══════════════════════════════════════════════════════════════ */
export const app = document.getElementById('app');
export const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
/* ── 快速设备档位 ──
   双显卡笔记本上，浏览器默认常常跑在核显上（实测 Intel Iris Xe 只有 22.6fps，
   而同一场景在 RTX 4060 上是 54.3fps）。场景是按独显设计的，核显上根本没法看。
   这里读一次 GPU 名字决定初始画质；*运行期自适应**见第 11 节的 QOS（帧率滞回升降档）。 */
export const GPU_NAME = (()=>{
  try {
    const gl = renderer.getContext();
    const d  = gl.getExtension('WEBGL_debug_renderer_info');
    return d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : '';
  } catch { return ''; }
})();
/* ── 阴影贴图上限（2026-10-30 第 0 周热修）──
   GPU 纹理最大边长。high 档要 6144，一批 GPU 的上限是 4096 —— 旧写法靠驱动悄悄钳
   （声明 6144、实际分配 4096），QOS 的 applyShadow 看 mapSize.width 就再也不会改档。
   显式封顶让"声明值 = 真实值"：09-lights 的初始化与 11-loop QOS 的降档都用它。 */
export const SHADOW_CAP = (() => { try { return renderer.capabilities.maxTextureSize || 4096; } catch { return 4096; } })();
/* 软渲染（无头探针 / 无 GPU 的虚拟机）：帧率不反映真实设备能力，
   QOS 自适应必须对它免疫，否则回归条件会随机器负载漂移（见 QOS 段说明）。 */
export const SOFTWARE_GL = /SwiftShader|llvmpipe|Software|Mesa OffScreen|Microsoft Basic/i.test(GPU_NAME);
/* ── "当前这次运行不是真人在用" 的直接信号 ──
   2026-09-18 新增。原来判"要不要跑运行期自适应（QOS）"只看 `SOFTWARE_GL`，
   但那是 *代理判据**：它代理的是"无头探针"，而探针换到真 GPU 之后（实测 66× 提速，
   见 PITFALLS §1）`SOFTWARE_GL` 为 false → 自适应被激活，没 12 帧就自己降到 L1，
   而它会在跑的过程中改 `scale` / 阴影尺寸 —— 正是回归断言最怕的"自己会动"的量。
   代理判据会随环境变化失效（这次就是），所以换成直接判据：**被自动化驱动**。
   实测 Playwright（无论有无 GPU 参数）下 `navigator.webdriver === true`。 */
export const PROBE_DRIVEN = (() => { try { return navigator.webdriver === true; } catch { return false; } })();
export const QOS_IMMUNE = SOFTWARE_GL || PROBE_DRIVEN;
/* Tier 档位支持 `?tier=high` 覆盖（诊断/探针验证写实档用）：headless SwiftShader 会被
   误判成 low，从而跳过体积光锥等高写实效果 —— 探针带 ?tier=high 即可拍到它们。
   2026-09-25：mid 从“能解析但等同 high”改成真正独立的均衡档。 */
export const GPU_TIER_FORCED = (() => { try { return /[?&]tier=(low|mid|high)/.exec(location.search)?.[1] || null; } catch { return null; } })();
/* 档位判定本身挪到 00a-quality.js（纯函数、可在 node 里单测）：
   这两条正则此前只活在本文件顶层，而本文件要 new WebGLRenderer ⇒ 它们**测不到**。
   改错的方向两边都静默（判高 ⇒ 手机发热更卡；判低 ⇒ 独显白吃低画质），
   2026-10-30 那次修就是在没有测试网的情况下改的。现在进 `npm run unit`。 */
const autoTier = pickTier({
  gpuName: GPU_NAME,
  userAgent: (() => { try { return navigator.userAgent; } catch { return ''; } })(),
  maxTouchPoints: (() => { try { return navigator.maxTouchPoints; } catch { return 0; } })(),
});
export const GPU_TIER = GPU_TIER_FORCED || autoTier;

/* 电脑画质单一真值：分辨率、阴影、AO、反射、折射与粒子预算都从这里派生。
   mid 是真正的均衡档：4096 阴影 + 半分辨率 GTAO + 768 反射；high 才开放 4K 与 6144 阴影。 */
export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({ key:'low', label:'性能', pixelBudget:1920*1080*1.10, supersample:1.00,
                       shadow:2048, ao:false, reflection:0, refraction:384,
                       rain:5000, snow:1200, lensWeather:60, fireflies:34, volume:false, natureFx:false }),
  mid: Object.freeze({ key:'mid', label:'均衡', pixelBudget:2560*1440*1.05, supersample:1.10,
                       shadow:4096, ao:true, reflection:768, refraction:768,
                       rain:10000, snow:1800, lensWeather:85, fireflies:48, volume:true, natureFx:true }),
  high: Object.freeze({ key:'high', label:'高', pixelBudget:3840*2160*1.05, supersample:1.25,
                       shadow:6144, ao:true, reflection:1024, refraction:768,
                       rain:14000, snow:2400, lensWeather:110, fireflies:62, volume:true, natureFx:true }),
  /* natureFx（2026-11-26 · 场景打造批）：风皱池面 / 阵风落叶这类“生动性”细节（12a windNature）。
     本身零新增绘制，但低档（性能）按约定一律关，保持最朴素的画面。 */
});
export const ACTIVE_QUALITY = QUALITY_PRESETS[GPU_TIER];
export function pixelRatioForTier(tier = GPU_TIER, width = innerWidth, height = innerHeight){
  const q = QUALITY_PRESETS[tier] || ACTIVE_QUALITY;
  /* ⚠️ 2026-09-28：下限从 **1** 改成 **0.5**。
     原来写 `Math.max(1, …)`，意思是"永远不低于 1:1 原生像素 —— 宁可清楚也不降采样"。
     那个取舍**在屏幕大于预算时会反过来咬人**：它让 pixelBudget 这条护栏**完全失效**。
     实测（low 档、预算 1920×1080×1.10 ≈ 228 万像素）：
        1080p 屏 → 1.05×（正常，护栏生效）
        1440p 屏 → **1.62× 预算**
        4K  屏 → **3.64× 预算**（840 万像素 vs 预算 228 万）
     即"核显 + 外接大屏"会白白多算 3.6 倍像素 ⇒ 卡顿。而 `autoTier` 正好把 Intel Iris Xe
     判成 low，外接 4K 显示器又很常见 ⇒ 这个组合是**可达的**，不是理论边界。
     改成 0.5 就是现代游戏通行的 **resolution scaling（降内部分辨率 + 上采样）**：
     预算说"这台机器只吃得起这么多像素"，那就按预算渲染、由浏览器放大呈现 —— 略软，
     但不卡。0.5 是硬下限（最多 2× 上采样），避免极端屏（8K）糊到不可辨。
     ⚠️ **1080p 及以下完全不受影响**：那里 sqrt(预算/屏面积) 本来就 > 1（low 1.05 /
     mid 1.37 / high 2.05），地板根本轮不到 ⇒ 绝大多数用户的画面与行为**零变化**。
     ⚠️ `11-loop.js` 的 AA `budgetCap()` 必须用**同一个**下限 —— 两处不一致会让 AA
        把倍率抬回预算之上（base 已被压到 <1，再乘 1.36 就又能越界）。 */
  return Math.min(Math.max(devicePixelRatio, q.supersample),
                 Math.max(0.5, Math.sqrt(q.pixelBudget / Math.max(1, width * height))));
}

/* 超采样抗锯齿（SSAA）：按高于画布的分辨率渲染，由浏览器呈现时降采样。
   对竹林叶片、窗棂、瓦垄这类高频细节的提升比任何后期 AA 都直接。 */
export const SUPERSAMPLE = ACTIVE_QUALITY.supersample;
export const RENDER_SCALE = pixelRatioForTier(GPU_TIER);
renderer.setPixelRatio(RENDER_SCALE);
bootMark('渲染器');
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;   // 原 1.05 在 ACES 下把粉墙/石材推到纯白
renderer.shadowMap.enabled = true;
/* r184 已弃用 PCFSoftShadowMap（内部自动回落为 PCF），显式声明避免每帧 console 警告 */
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;      // 手动 reset，以便统计整帧（含后处理）开销
app.appendChild(renderer.domElement);

export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(CFG.fog.color, CFG.fog.density);

/* 园林世界的根容器。
   ⚠️ 它 *必须**住在模块图这一层（而不是 08-assemble 里）：6-vegetation 的装配函数要把
   植被挂进 world，若 world 定义在 08，06 就得 import 08 —— 而 08 的模块体又要读 06 的
   rippleInst / perchingAnchors 等 *模块级常量* → 成环，06 的 body 被推迟到 08 之后，
   08 的 body 读到的全是 TDZ（实测 "Cannot access 'rippleInst' before initialization"）。
   放在 scene 旁边，依赖方向就单纯了：02 → 06 → 08。
   `scene.add(world)` 仍留在 08（保持与原先一致的挂载时机）。 */
export const world = new THREE.Group();

export const camera = new THREE.PerspectiveCamera(46, innerWidth/innerHeight, 0.5, 900);
camera.position.set(-20, 17, 32);

export const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.62;
controls.panSpeed = 0.7;
controls.zoomSpeed = 0.85;
/* 默认最小机位距离。⚠️ OrbitControls.update() 每帧都会把相机半径夹在 [minDistance, maxDistance]，
   而渲染循环里 updateCamFly() 之后紧跟 controls.update() —— 所以"近观"机位（字心前 2.8m）
   必须先把这个下限放开，否则镜头一到位就被弹回下限（近观白做）。
   做法：机位可自带 minDist；飞行途中整体放开、落位后再按目标机位恢复。
   ⚠️⚠️ 2026-10-08：**9 → 1.6**（老黄："我始终无法有效地观察到院子四个角落的细节，这两颗梅花树
   我就怎么都不能拉近镜头看到细节"）。原值 9 的含义是"别把自己推到园心水面上/钻到房子里面"，
   代价却是**任何地方最近只能看 9m**——0.1m 的花在 9m 外只有 13px，"看细节"这件事根本不成立。
   现在放开到 1.6m：四角/花/碑/窗格都能推近看；俯仰仍被 [9.9°, 88.6°] 夹住（抬不起头、
   也钻不到地下），`0`/`Home` 一键复位。近观机位仍可用自带 minDist 单独收紧。 */
export const CAM_MIN_DIST = 1.6;
controls.minDistance = CAM_MIN_DIST;
controls.maxDistance = 170;
export const CAM_MIN_POLAR = Math.PI * 0.055;
export const CAM_MAX_POLAR = Math.PI * 0.492;
controls.maxPolarAngle = CAM_MAX_POLAR;   // 限制俯仰，避免钻入地面
controls.minPolarAngle = CAM_MIN_POLAR;
controls.target.set(0, 3.5, -1);
/* 视角边界与复位（审计 F03）：极角原本就限住了，但**目标点可以任意平移** ——
   能把视点拖到园子外/地下而且回不来，也没有回初始机位的入口。
   这里给目标点一个园子范围，并保留初始机位供 0 键复位。 */
export const CAM_HOME = { pos: camera.position.clone(), target: controls.target.clone() };
controls.addEventListener('change', ()=>{
  const t = controls.target;
  /* ⚠️ 2026-10-09 扩范围（2026-10-10 随马厩搬家再扩一次）：原来 z 只夹到 ±28、x 只到 ±34
     —— 那是"园墙内 + 一点余量"。现在**东墙外有马厩场院**（cx=40 / cz=−2、转 90°；
     实测世界包围盒 x∈[35.2, **45.1**]、z∈[−7.7, 4.1]）⇒ 旧范围（x≤40）会把
     **东侧那半座厩（含 x=42.9 的两匹马）**的注视点静默夹回 40：① 机位 target 被改、
     镜头看向园墙而不是厩身；② **用户双击靠东的马/马车永远推不近**。
     ⇒ 放宽到 x∈[−46,52] / z∈[−30,38]（含两处场院 + 各留 ~7m 余量）；
        仍是"防拖到天外/地下"的护栏。 */
  t.x = Math.max(-46, Math.min(52, t.x));
  t.z = Math.max(-30, Math.min(38, t.z));
  t.y = Math.max(0.2, Math.min(16, t.y));
});
/* ── 双击聚焦（2026-10-08 · 老黄："始终无法有效地观察到院子四个角落的细节…这两颗梅花树
      我就怎么都不能拉近镜头看到细节，你看这个问题怎么有效的解决一下"）────────────────
   根因不止一个（三个叠在一起，缺一都会"到不了角上"）：
     ① 注视点默认钉在园心、**最近只能到 9m** ⇒ 就算对准了角，也只能在 20m 外看；
     ② 想把注视点挪到墙角得**右键/双指平移**，而面板提示里从来没写过平移；
     ③ 于是"四角细节"实际上没有入口。
   这里补上最直接的一条：**双击画面里的任何东西 → 注视点落到它上面**（相机不动，只改写 target），
   之后滚轮就能一路推近到 1.6m。配合下面把 minDistance 放到 1.6，四角与花都能看细节。
   ⚠️ 只对 `world` 里的物体做射线：天空球/彩虹层挂在 scene 上（不在 world 里）⇒ 天然排除
      （若被天空命中会把注视点甩到 400m 外）。⭐ 项目铁律：Raycaster **不检查父级 .visible**，
      所以这里自己沿父链查一遍，别把已隐藏季节件的点位当焦点。 */
const _pickRay = new THREE.Raycaster(), _pickNdc = new THREE.Vector2();
renderer.domElement.addEventListener('dblclick', (e) => {
  const rect = renderer.domElement.getBoundingClientRect();
  _pickNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1,
               -((e.clientY - rect.top) / rect.height) * 2 + 1);
  _pickRay.setFromCamera(_pickNdc, camera);
  const hits = _pickRay.intersectObjects(world.children, true);
  for (const h of hits){
    if (h.distance > 220) break;                      // 远山/天幕不进焦点
    let vis = true;                                   // 沿父链复核可见性（Raycaster 自己不看）
    for (let o = h.object; o; o = o.parent) if (o.visible === false){ vis = false; break; }
    if (!vis) continue;
    controls.target.set(h.point.x, Math.max(0.4, Math.min(16, h.point.y)), h.point.z);
    controls.update();
    /* 聚焦回执（polish11 · T3.7）：只走 feedback，不去写 #hover-label ——
       11-loop 的 _tickHover 每 6 帧就重写它的 textContent/left/top/show（鼠标一动就覆盖），
       在事件里闪一下只会被下一帧抹掉，白写。中文名反问 HOOKS.focusLabel（悬停同一张表，
       在 11-loop 里）；问不到就兜底「此处」，绝不把内部英文对象名显示给用户。 */
    let nm = '';
    try { nm = HOOKS.focusLabel?.(h.object) || ''; } catch {}
    try { HOOKS.feedback?.('已聚焦：' + (nm || '此处')); } catch {}
    return;
  }
}, { passive: true });
export function resetCamera(){
  const damping = controls.dampingFactor;
  try {
    // update() 会推进私有的旋转/平移惯性；先耗尽再落位，避免复位后镜头仍漂移。
    controls.dampingFactor = 1; controls.update();
    camera.position.copy(CAM_HOME.pos);
    controls.target.copy(CAM_HOME.target);
    controls.minDistance = CAM_MIN_DIST;     // 复位时一并收回近观敞开的下限
    controls.minPolarAngle = CAM_MIN_POLAR; controls.maxPolarAngle = CAM_MAX_POLAR;
    controls.update();
  } finally { controls.dampingFactor = damping; }
}

/* 渐变天空球（三停：地平线 → 中腰 → 天顶） */
const SKY_FRAGMENT_SHADER = `varying vec3 vDir;
      uniform vec3 uTop, uMid, uHorizon, uSunColor, uSunDir;
      uniform float uTime;
      uniform vec3  uCloudTint;
      uniform float uCloudAmount, uStarAmount, uDiskFade, uStarRot, uMilkyWay, uSunGlow;
      uniform vec3  uMoonDir, uMoonColor;
      uniform float uMoonAmount, uMoonPhase;
      uniform float uFlash;

      // 便宜的 value-noise FBM —— 给天空一层有体积感的云，
      // 原来的天空是均匀平色，占了画面 30~40% 面积却毫无信息。
      float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
                   mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++){ v += a * vnoise(p); p *= 2.03; a *= 0.5; }
        return v;
      }

      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        /* 三停渐变（2026-09-21 走查 F4，二轮按实测机位修正）：
           默认俯视机位画面最顶端 h≈0.53 —— 天顶（h>0.70）根本不在视野里，
           旧锚点下整片可见天幕都是 horizon 色，暮色就成了芒果黄大幕。
           先做一次非线性重映射 hh：地平线贴死 0，离开地平线后中腰迅速接管，
           这样低仰角也能看到灰青；天顶段仍保留足够纵深。 */
        float hh = pow(clamp((h - 0.50) / 0.50, 0.0, 1.0), 0.72);
        /* 第一段必须极陡：实测默认俯视机位画面顶端 hh≈0.14，暖色只能贴地平线
           几度，再往上立刻交给中性中腰 —— 否则低视角下整片天都是 horizon 色。 */
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.18, hh));
        col = mix(col, uTop, smoothstep(0.45, 0.95, hh));

        float s = clamp(dot(d, normalize(uSunDir)), 0.0, 1.0);
        /* 宽光晕收窄（pow 7→10、0.16→0.10）：暖橙只该贴着太阳方向，
           旧值在低视角把整圈地平线都烘暖 —— 橙色必须来自 preset 里已压灰的
           horizon，而不是这一项全方位补橙。 */
        col += uSunColor * (pow(s, 620.0) * 0.55 + pow(s, 10.0) * 0.10) * (1.0 - uDiskFade);

        /* ── 方位余辉（2026-11-21 · 美术批次 #1）─────────────────────────────
           旧项的 pow(s,10) 仰角半径只有 ~10°：太阳一离开画面（俯视机位全天只有
           4° 仰角带，晨暮太阳仰角 15~20°）s 就塌到 0，整片可见天幕读不出
           "那边有个太阳"——暮色实测与阴天不可区分（天带 RGB 106,102,97 均匀灰）。
           补一条**只按水平方位**的宽晕：把视线与太阳都压到地平面再点乘，
           半功率方位角 ≈ 60°（pow 2.6），亮度上限 0.22 —— 够把朝日侧天幕
           烘出"余辉聚过去"的层次，又不越 bloom 阈值；高度上再乘
           smoothstep(0.0,0.35,hh) 压住天顶（余辉是地平线现象，不该爬到头顶）。
           ⚠️ 同吃 (1.0-uDiskFade)：阴/雨/雪天上没有太阳，此项一并熄灭。 */
        vec2 sunAz = normalize(uSunDir.xz + vec2(1e-5, 0.0));
        float az = max(dot(normalize(d.xz + vec2(1e-5, 0.0)), sunAz), 0.0);
        /* × uSunGlow（2026-11-23 · 视觉打磨批次 1）：本项只看方位，太阳落到地平线下照样亮 ——
           晴夜（真实太阳 −50°）实测峰值 0.22×lum(夜 sunDisk)≈0.17，夜天地平线线性亮度才 0.02~0.07，
           太阳方位那半边夜空被烘亮。门控 = 白天度 dayK：仰角 ≥4° 恒 1（白天一字不变）、
           日落 0.78、民用晨昏（−5°）0.22、−9° 归零。见 12a fxGates ②。 */
        col += uSunColor * (pow(az, 2.6) * 0.22 * smoothstep(0.0, 0.35, hh)) * (1.0 - uDiskFade) * uSunGlow;

        // 云：把视线方向投影到天空平面做 FBM，两层叠出絮状结构。
        float cloudCover = 0.0;
        if (d.y > 0.015){
          vec2 cp = d.xz / max(d.y, 0.06) * 0.52 + vec2(uTime * 0.0035, uTime * 0.0019);
          float f  = fbm(cp * 1.55);
          float f2 = fbm(cp * 4.10 + 7.3);
          float cloud = smoothstep(0.50, 0.88, f * 0.74 + f2 * 0.36);
          cloud *= smoothstep(0.015, 0.28, d.y);           // 地平线附近淡出，避免硬边
          cloudCover = cloud * uCloudAmount;
          /* ── 云受光方向（2026-11-21 · 美术批次 #3）─────────────────────────
             旧式把 uCloudTint 一色平铺 ⇒ 云有形状没光照，暮色里云底与云顶同色，
             读成"贴在幕布上的棉花"。受光方向物理上是"云顶朝日亮、云底背日暗"，
             这里用**云采样平面上的方位点乘**近似：cp 空间里朝太阳的那一侧云更亮。
             azg 是视线方位与太阳方位的点乘（sunAz 已在上方算好）：
               朝日侧（azg→1）：云色往 uSunColor 暖光抬 0.34×cloudCover 的量
               背日侧（azg→0）：云色保持 uCloudTint（preset 已按暮云压灰）
             f2 是高频 FBM——把它当"云的碎明暗"用：边缘（f2 低）受光更明显、
             云芯（f2 高）保持底色，絮状感更立体。幅度上限 0.34：高于此
             暮云会越过 bloom 阈值糊成光团（月轮亮度的历史教训）。
             ⚠️ 同吃 (1.0-uDiskFade)：阴雨天云由 uFlash 另行照亮，此路熄灭。 */
          float azg = max(dot(normalize(d.xz + vec2(1e-5, 0.0)), sunAz), 0.0);
          /* × uSunGlow（2026-11-23）：只按方位点乘、不看太阳高度 ⇒ 真实太阳模式的晴夜，地平线下 −50° 的
             太阳仍按方位把云缘染成夜 sunDisk 的冷白。入夜归零，白天 uSunGlow=1 一字不变。 */
          vec3 litTint = uCloudTint + uSunColor * (pow(azg, 2.0) * 0.34 * (1.0 - f2) * (1.0 - uDiskFade) * uSunGlow);
          col = mix(col, litTint, cloudCover);
        }

        /* 电闪（2026-09-30 电闪雷鸣）：云层最先被照亮（uFlash × cloudCover 的强项），
           天幕整体也跟着泛白 —— 这就是"空中电闪"在天上读出来的那一层。
           ⚠️ 放在云之后、星之前：闪的是云与天，不是星星。
           ⚠️ 常数项 0.30 → 0.62（2026-09-30 实测修正）：默认机位是俯视的，
           可见天空只有画面上端约 4°（d.y ≲ 0.065），而云层被
           smoothstep(0.015, 0.28, d.y) 压到 ≈0 ⇒ 旧式里"云响应最强"这一项
           **在看得见的那条天带上一点也没参与**，闪电读不出"天幕泛白"。
           常数项抬到 0.62 让低仰角也吃得到，云权重留给仰视/巡游时的天空。 */
        col += vec3(0.80, 0.88, 1.00) * uFlash * (0.62 + 0.95 * cloudCover);

        // 星：夜间才有。方向量化后取伪随机亮点，加一点闪烁。
        if (uStarAmount > 0.001 && d.y > 0.0){
          vec3 rd = d;
          if (uStarRot > 1e-4){
            /* 长曝光星轨：uStarRot 就是累计方位角。平时为 0 走原样（星野静止），
               长曝合成时按帧累加一个微角 → 同一颗星在不同帧被画到不同量化格，
               加性叠加后读成一段圆弧。 */
            float ca = cos(uStarRot), sa = sin(uStarRot);
            rd = vec3(rd.x * ca - rd.z * sa, rd.y, rd.x * sa + rd.z * ca);
          }
          vec3 sp = floor(rd * 240.0);
          /* hash 输入必须收缩到 [0,2) 量级（2026-09-21 探针实测）：旧版
             sp.xy + sp.z*31.7 的量级到 3.7e6，在 mediump(fp16,上限 65504) 下
             sin() 参数溢出成 NaN → fract(NaN)=NaN → step(0.9982,NaN)=0，
             整片星空静默消失（探针 readPixels 顶部 45% 亮像素数为 0）。
             fract() 收缩后输入有界，fp16/fp32 都安全。 */
          vec2 hp = vec2(fract(sp.x * 0.1571), fract(sp.y * 0.1571)) + fract(sp.z * 0.0628);
          float hs = hash21(hp);                       // 星等随机数（原名 h，与外层天顶高度 h 重名，顺手正名）
          float h2 = hash21(hp + 7.31);                // 第二随机数：频率/包络相位错开用
          /* ── 闪烁（2026-09-22 老黄："给繁星增加随机闪烁效果"）──
             旧式单 sin：全星共用一个 2.1 rad/s 频率、只差相位、幅度只到 ±25% ——
             读起来是整片星空"一起呼吸"，而且暗到 50% 还是亮的，看不出在闪。
             现在三件事各管一头，全部由逐星 hash 驱动（每颗星互不相干）：
               ① 频率 fq：3.2~9.4 rad/s ≈ 0.5~1.5Hz，肉眼舒服的星闪速度；
               ② 双频（快载波 × 慢包络）→ 包络不规则；单 sin 是匀速明暗，像呼吸不像星闪；
               ③ 幅度 0.78±0.45（0.33~1.23），且被包络逐时刻缩放（有效幅度 ±4.5%~±45%）——
                  同一颗星时而几乎不闪、时而明暗剧烈，这才是"随机"。
             均值刻意保持 ≈0.78（与旧版 0.75 同档）：整体星野亮度不变，只把"稳定"换成"闪烁"，
             否则改完天会变暗、把 09-21 那轮星空密度调校一并推翻。
             ⚠️ 成本：2 次 hash21 + 3 次 sin，仍在 uStarAmount>0.001 分支内 —— 软渲染回退档
                只在夜里走这段，不新增分支、不新增 uniform。 */
          float fq  = 3.2 + 6.2 * h2;
          float ph  = hs * 63.0 + h2 * 41.0;
          float env = 0.55 + 0.45 * sin(uTime * fq * 0.23 + h2 * 23.0);
          float tw  = 0.78 + 0.45 * sin(uTime * fq + ph) * env;
          /* 双档星等（2026-09-21 星空修复后走查）：旧式单档 0.18% 密度在暗夜
             天空里只有十几颗小点，读不出"星空"。step(0.9965)=0.35% 普通星 +
             其中 top 0.1% 提为亮星（×1.0 vs ×0.55），拉开一等星与六等星的层次。 */
          vec3 starCol = vec3(0.85, 0.90, 1.0) * (0.55 + 0.45 * step(0.9990, hs)) * uStarAmount * tw;
          col += starCol * step(0.9965, hs) * smoothstep(0.0, 0.22, d.y);
        }

        /* ── 银河（2026-11-22 · 美术批次 #15）─────────────────────────────────
           星野只有离散星点、没有银河带 —— 晴夜天幕缺"那条淡淡的星河"。
           一条倾斜大圆带：band = exp(-(dot(d,n)/w)^2)，w=0.075（半宽 ~4.3°）。
           ⚠️ 带宽 0.16 → 0.075（二轮）：0.16 的半宽 ~9° 在默认机位那条 4° 高的
           可见天带里等于**铺满**，亮度全被摊平成背景 —— 实测天幕逐块亮度图
           看不出带（全 #）。收窄后带在画面里有明确走向，同样的总亮度读得出"带"。
           带内 fbm 打碎成云絮明暗（与天空云同源函数，零新噪声代码）。
           亮度 0.06：夜空门"星闪摆幅"判据以星点邻域均值为分母，银河常量项
           会抬高 mean 压低比值 —— 0.10 时判据贴边（0.70 vs >0.7），0.06 留余量。
           同吃 uStarAmount（阴/雨/雪/白天=0）与地平线淡出。
           ⚠️ 2026-11-23 更正：上一句不成立 —— uStarAmount 只按云量×0.85 打折，薄雾夜（云 0.30）
           还剩 0.745、暴雨夜 0.15、雪夜 0.20，银河挂在雾里。改吃独立的 uMilkyWay（12a fxGates ①，
           再按 diskFade 收：雾/雨/雪 = 0）。星点仍吃 uStarAmount（2026-11-26 起 uStarAmount 另按空气含水量收，
           薄雾夜 0.745→0.224，晴类夜不变，见 12a fxGates ①b）。 */
        if (uMilkyWay > 0.001 && d.y > 0.0){
          vec3 mn = normalize(vec3(0.55, 0.42, 0.72));
          float band = exp(-pow(dot(d, mn) / 0.075, 2.0));
          float cl2 = fbm(d.xz / max(d.y, 0.08) * 0.35 + 11.0);
          vec3 mwCol = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.92, 0.80), cl2);
          /* 云絮对比 0.25+0.75x → 0.45+0.55x：带内明暗差更大，"絮状"才读得出，
             也让带缘与带芯有层次（平涂的带在暗夜里就是一条灰线）。 */
          col += mwCol * band * (0.45 + 0.55 * cl2) * 0.06 * uMilkyWay
               * smoothstep(0.0, 0.25, d.y);
        }

        /* ── 月 ──
           放在云之后：月亮要"隔着薄云"也能看见（纯按云覆盖整块抹掉会让它时有时无），
           所以只按云量衰减不抠除。三件事让它读起来是月亮而不是灯/太阳：
             ① 月海斑：月面局部坐标上的 FBM —— 满月的暗斑是它最可辨识的特征，
                纯白盘子会被当成第二个太阳；
             ② 边缘略暗（limb darkening）：球体的明暗过渡，平盘没有这个就还是"贴纸"；
             ③ 大气光晕：一大一小两个指数项，隔着薄云的月夜就是这个样子。
           视半径 R=0.026 rad（约 1.5°，真实月轮 0.26°）—— 不放这么大在画面里
           只有几个像素，读不出"那是个月亮"，月海暗斑也没有像素承载。 */
        if (uMoonAmount > 0.001){
          vec3 md = normalize(uMoonDir);
          float ca = dot(d, md);
          float ang = acos(clamp(ca, -1.0, 1.0));
          float R = 0.026;
          vec3 mt = normalize(cross(md, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));
          vec3 mb = cross(md, mt);
          vec2 mc = vec2(dot(d, mt), dot(d, mb)) / R;
          float disk = 1.0 - smoothstep(R * 0.84, R * 1.08, ang);
          /* 相位（uMoonPhase=1 为满月）：用一条偏移的"明暗界线"把月轮切掉一块。
             phase<1 时圆缺随相位线性推进，0.5 上下弦、0.25 月牙。 */
          float ph = 1.0;
          if (uMoonPhase < 0.999){
            float off = (1.0 - uMoonPhase) * 2.0;               // 0(满) → 2(无)
            ph = smoothstep(-0.06, 0.06, mc.x + off);
          }
          float maria = fbm(mc * 1.15 + 3.7);
          /* 月盘亮度（2026-09-21 对拍实测，四次收敛）：像素扫描发现上一版
             峰值 sRGB 244（线性≈0.90），月盘整体落在 bloom 软膝（threshold
             0.86、膝区下沿≈0.43）内，被夜 bloom（radius 0.62）糊成半径 150px
             的光团。surf 收到 0.28~0.62、再乘 0.90：蓝通道峰值≈0.56，
             只有亮缘轻微沾膝，月盘靠月海明暗（0.28↔0.62）成立而非过曝。 */
          float surf = mix(0.28, 0.62, smoothstep(0.33, 0.71, maria));
          surf *= 1.0 - 0.20 * smoothstep(0.62, 1.0, length(mc));   // 边缘略暗
          float mvis = uMoonAmount * (1.0 - 0.55 * cloudCover);
          col += uMoonColor * disk * ph * surf * mvis * 0.90;
          /* 辉光（像素扫描驱动）：上一版 pow150 外晕半衰角仍有 2.2°，叠加 bloom
             后 72px 处天空被提亮近 3 倍。只保留紧贴月轮的窄冕（pow 900，
             半衰角 0.85°），外晕几乎归零 —— 月周天空不再洗白。 */
          float glow = pow(max(ca, 0.0), 900.0) * 0.16 + pow(max(ca, 0.0), 350.0) * 0.010;
          col += uMoonColor * glow * mvis * 0.38;
        }

        /* 彩虹已搬出天空球（2026-10-02 第七轮，见下方 makeRainbowMesh）：
           挂在天空球上时整条可见天带都被四层远山卡片挡在背后，强度怎么调
           都只从山缝里漏几个灰阶。现在虹是独立透明层、画在山前。 */

        gl_FragColor = vec4(col, 1.0);
      }`;

function makeSkyMat(top, mid, horizon, sunCol, sunDirIn){
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{
      uTop:{value:new THREE.Color(top)}, uMid:{value:new THREE.Color(mid)},
      uHorizon:{value:new THREE.Color(horizon)},
      uSunColor:{value:new THREE.Color(sunCol)}, uSunDir:{value:sunDirIn.clone().normalize()},
      uTime:{value:0},
      uCloudTint:{value:new THREE.Color(0xFFFBF3)},   // 云的颜色（黄昏会转暖）
      uCloudAmount:{value:0.88},                       // 云量（阴天→1，晴→低值）
      uStarAmount:{value:0.0},                         // 星（仅夜间）
      /* 2026-11-23（视觉打磨批次 1，门控算法见 12a fxGates）：
         uMilkyWay = 银河专用量（星量之上再按 diskFade 收：雾/雨/雪夜归零，星点不动）；
         uSunGlow  = 方位余辉 / 云受光的"太阳还在地平线附近"门（白天 1，入夜 0）。 */
      uMilkyWay:{value:0.0},
      uSunGlow:{value:1.0},
      /* 长曝光星轨（2026-09-21）：平时 0 = 星野静止；长曝合成时逐帧累加方位角，
         星点随帧走成圆弧（见 11-loop 的 queueLongExposurePostcard）。 */
      uStarRot:{value:0.0},
      uDiskFade:{value:0.0},                           // 1 = 抹掉日轮（阴/雨/雪：天上有云，看不到日头）
      /* 月（2026-09-19 老黄：晴夜该有月亮，随辰起落）：方向与可见度由 applyEnv 按 *时辰**
         写入，uMoonAmount=0 即天上无月（阴/雨/雪/白天）。uMoonPhase 保留成通道：
         1 = 满月；想换弯月只改这一个数（0.5 左右是上下弦，0.35 是月牙）。 */
      uMoonDir:{value:new THREE.Vector3(0,1,0)},
      uMoonAmount:{value:0.0},
      uMoonColor:{value:new THREE.Color(0xF4F7FF)},
      uMoonPhase:{value:1.0},
      /* 电闪（2026-09-30 电闪雷鸣）：0=无闪；由 12-env 的 tickLightning 每帧写。
         云层响应最强（空中电闪读得出来）、整片天幕同时泛白。 */
      uFlash:{value:0.0},
      /* ⚠️⚠️ 彩虹已搬出天空球（2026-10-02 第七轮）：挂在天空球上时它被四层远山
         卡片（仰角 −10°~+21°、不透明 0.76~0.95）挡在背后 —— 默认俯视机位的整条
         可见天带都在山后面，强度怎么调都只从山缝里漏几个灰阶（取证见
         outputs/_diag/rb-intensity.mjs + rainbow-natural.png，多模态判"极淡"）。
         现在虹是**独立透明层 rainbowMesh**（见下方 makeRainbowMesh），虹 renderOrder=−1
         **小于**远山卡片 0 ⇒ 虹先画、山后画 ⇒ 读作"山前挂虹"的**反面**：虹画在山**后**。
         ⚠️ 2026-10-06 定案：这个"山压虹"是**要的**（弧带伸进山剪影就在山脊处自然收口，
         老黄要的"右端藏到山脚、不要硬切"就是靠它），**别去把它翻过来** —— 翻过来虹像素
         多 12 倍、亮度越过 bloom 阈值、整幅糊成灰白（取证 outputs/_diag/rb-mask.mjs；
         详见 07-ground 里 renderOrder 那段与 08-assemble 的「看彩虹」机位注释）。
         近景园景（写深度的不透明网格）照常按深度挡虹。本材质只留天空本体。 */
    },
    vertexShader:`varying vec3 vDir;
      void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: SKY_FRAGMENT_SHADER,
  });
}
export const skyMesh = new THREE.Mesh(
  new THREE.SphereGeometry(420, 48, 28),
  makeSkyMat(0xA8BDD4, 0xBFD2E6, 0xE7E9E3, 0xFFF3D8, new THREE.Vector3(...CFG.sun.pos))
);
skyMesh.frustumCulled = false;
scene.add(skyMesh);
bootMark('天空球');

/* ══ 彩虹独立层（2026-10-02 第七轮独立 · 第九轮改成**世界空间大拱**）══════════════
   第七轮从天空球搬出来的原因：挂在 r=420 天空球上时，整条默认机位可见的天带都躺在
   四层远山卡片（r=78~176、仰角 −10°~+21°、不透明 0.76~0.95）**背后** ——
   强度 0.46~2.6 七轮取证全都只从山缝里漏几个灰阶。
   ⚠️⚠️ 第九轮再改"几何本体"（老黄："弧度太低了，角度不对，做得弧度再大一些，高一些"）：
   **球面环方案在原理上调不出弧度**。默认机位水平视野只有 ±36°，画框里装得下的环上
   一段（方位 ±32°）其仰角差被几何锁死在 **4~6°**（矢高上限 ~5°、屏幕占比 <10%）——
   这就是"弧度太低"的定量真相，与强度/饱和度无关；前八轮调的是错的东西。
   ⇒ 放弃"球面上的环"，直接摆一条**世界空间的圆弧带几何**（像立一道彩虹拱门）：
       · 圆半径 R=68m、圆心角 94°、矢高 22m ⇒ 默认机位画面上弓起约 38% 高度，
         拱顶落在画面上部 ~14%、两脚垂到地下（y≈−5m）由地面/园景自然遮住
         ⇒ "从园中升起的拱"，不再依赖 shader 端的遮罩技巧；
       · 径向带宽 7.5m（= 原 42° 环上 6.3° 角宽在 68m 半径处的弧长），内外缘各 12% 羽化；
       · 颜色第九轮再调自然：饱和乘子 1.45→1.18、亮度 1.15→1.02（老黄："颜色过于鲜艳
         已经不真实了"）；
       · 摆位常量见下（CAM_POS/CAM_AZ/DIST），改前先跑 outputs/_diag/rb-arch-calib.mjs
         量 NDC 落位，别凭感觉拧。
   次虹（51° 外虹）第八轮已撤（老黄："后面那个太淡"，读成"白雾/脏污带"），本层为单虹。
   depthTest 开着 ⇒ 近景园景（写深度的不透明网格）照常把虹挡住。
   ⚠️ PMREM 环境烘焙用独立小场景（envBakeScene），虹层不会被烘进环境贴图。 */
function makeRainbowMesh(){
  /* 摆位常量（默认机位实测：位置 (−20,17,32)、水平朝向 az=−1.03 rad、俯视 −19.3°、
     垂直 fov 46° ⇒ 水平 fov 72°）。 */
  const CAM_POS = new THREE.Vector3(-20, 17, 32);
  const CAM_AZ  = -1.03;                     // 视线水平方向 rad（dir = (cos, 0, sin)）
  const DIST    = 70;                         // 拱平面中心离机位的水平距离
  /* ⚠️⚠️ 第十一轮三次修（老黄第十二次实拍：黑边仍在 + "彩虹做得窄一些"）：
     一、真因升级：**几何拱带被近景遮挡时，fragment discard 也救不了**——
        虹 mesh 是 r≈78m 的世界几何（不再是球壳），它横跨园子上空，会被堂、游廊、
        假山这些**不透明物**按深度裁掉一部分。被裁处正好在带中央 ⇒ 整条虹被切成
        "若干段贴在天上的彩带 + 段与段之间是被挡住的背景"，而**带被裁断口的边缘
        像素**按 alpha 与底图混合，底图是灰山/黑瓦（luma 极低）⇒ 那些断口读成一圈
        **黑边**。第十轮的"亮度×1.35 + alpha<0.012 discard"治不了它（实测正午暗像素
        仍有 12908）。
        真正的解法：**alpha 与底图无关地给虹一个"自发光地板"** —— 用
        `gl_FragColor = vec4(col, a)` 时 col 会被底图拉暗；改成把虹色直接按
        **max(底图, 虹色)** 的方式合成（premultiplied 且 a=1 的"实心带"）不行
        （会失去薄纱感），折中做法：**虹带的 alpha 提上去 + 亮度再抬**，让断口
        边缘的暗化带缩到 1~2px；同时把羽化带从 9% 收到 5%（羽化越宽，断口过渡
        越长、黑边越粗）。⚠️ 下面用 `blendDst = OneMinusSrcAlpha`（premultiplied）
        并把 col 预乘 alpha —— 这样"被裁断口"处合成的是纯虹色而不是"虹×底图"。
     二、宽度：老黄要的"窄" = **跨度**（第十轮已把带宽 BAND 收到 2.6m，但他仍说
        "太宽"，且他的原话是"这个彩虹做得窄一些"——指的是整条彩虹在画面上横跨的
        幅度）。T0/T1 55~128°（跨度 79%）→ **62~112°**（跨度约 60%，实测换算见
        a7ec086 的表：62~118° → 61.4%）。门禁那条"≥70% 画面宽"是老黄**更早**定的
        底线，现在被本轮反馈推翻 ⇒ 门禁同步降到 55%。
  */
  const R       = 68;                         // 拱圆半径
  /* ⚠️⚠️ 第十五轮（2026-10-06 老黄实拍："彩虹的右侧结束位置太直接、是一条直线（硬切），
     长度再延伸一些把它'藏'到山脚下就不突兀了"）：
     右端（T1，屏幕上偏右那一端；局部 +x 在屏幕左侧，T1>90° 时 lx=cosT1·R<0 ⇒ 屏幕右）
     的圆心角 **112° → 118°**（+6°）。左端 T0=62° 一个字没动。
     依据（outputs/_diag/rb-right-end.mjs 实测，默认机位·暮色·雨后初晴·?tier=high）：
       · 沿弧的屏幕位移速率（几何 + 实测同号）：Δx% = +1.01/度（向右）、Δy% = +0.70/度（向下）；
         112° 端实测落位 x=74.9%、y=24.1%（世界 y=+8.6m，悬在天上 ⇒ 就是那条"硬切直线"）；
         118° 端推算落位 x≈81.0%、y≈28.3%。
       · 同机位"可见远山"掩膜（藏山↔有山差分）逐列实测：x=80% 列山体占 y 16.8%~29.9%、
         x=78% 列占 15.8%~29.6%、x=85% 列占 10.4%~30.6% ⇒ 118° 端（28.3%）整点落在
         **山体可见区内**（离山体下缘 29.6~30.6% 还有 ~1.5% 余量），不再是悬在天上的切口。
       · 为什么"落进山体"就等于"被藏住"：远山四层是半透明卡片（uOpacity 0.95/0.90/0.84/0.76），
         而虹 mesh 的 renderOrder=−1 < 山卡片 0 ⇒ 透明趟里**虹先画、山后画** ⇒ 山压虹
         （⚠️ 这是**要的行为**，2026-10-06 定案：翻过来会让虹像素多 12 倍并顶爆 bloom，
         见 07-ground 的 renderOrder 长注释与 outputs/_diag/rb-mask.mjs）。所以弧带一旦伸进
         山剪影，就被山按 0.76~0.95 的不透明度盖住 —— 可见部分在**山脊轮廓**处自然收住
         （有机边缘），而不是自己切一条直线。
       · 门禁余量：跨度 74.6−17.1=57.5% → 推算 ~63.7%~65%（afterrain-guard 上限 72%）；
         带宽 BAND、亮度 uBright、alpha uAlphaC、羽化边**全部未动**（老黄要求①：不许变粗/变淡/
         变一片彩霞）；几何其余常量（R / DIST / archTopY / T0）也未动。
       · T1=120° 时端点在 x≈83.0%、y≈29.7% —— 已顶到山体下缘（29.9%），再长就要露到
         近景/地面之外，所以取 118° 留 ~1.5% 余量。 */
  const T0 = 62, T1 = 118;                    // 圆心角范围（度，90° = 拱顶）⇒ 跨度约 64% 画面宽
  const BAND    = 2.6;                        // 径向带半宽（m）
  const SEG_T = 128, SEG_S = 5;
  /* 局部系：x 横向、y 竖直、圆心在局部原点。世界位置 = C + right·x + up·y */
  const dirH = new THREE.Vector3(Math.cos(CAM_AZ), 0, Math.sin(CAM_AZ));
  const right = new THREE.Vector3().crossVectors(dirH, new THREE.Vector3(0, 1, 0)).negate();
  /* 圆心世界：水平在机位前方 DIST，竖直让拱顶落在 y≈17.0。
     ⚠️ 第十三轮：13.3 时拱顶压在远山尖上被切一截；15.6 时拱顶**贴死画面上沿**
     （afterrain-guard「拱顶 y=0%」报红——第七轮记过的"贴顶"老坑）。⇒ 当时取中值 14.0。
     ⚠️⚠️ 2026-10-11（老黄实拍："彩虹的位置再做的高（向上）一些"）：用**页内参数扫描**
     （outputs/_diag/rb-raise-scan.mjs：把 rainbowMesh 沿 Y 平移 Δ，冻结帧 开虹↔关虹，
     取**带芯** bbox —— 低阈值 bbox 会被 bloom 晕圈撑到画面上沿、把拱顶读成 0%，那是老坑）
     实测默认机位（1200×700）：
        Δy=0 → 拱顶 9.7% 跨度 61.5% 带芯 5609px
        Δy=1 → 7.9% / 60.6% / 9104        Δy=2 → 5.7% / 34.8% / 16251
        Δy=3 → **3.0% / 49.9% / 23637（未贴边）**   Δy=4 → 0% / 53.8% / 35786 ⚠️贴顶
     ⇒ 取 **17.0（+3.0m）**：拱顶从 9.7% 抬到 3~5% 区间（"更高但没贴顶"），
       跨度 49.9%（门禁要 45~72%）、带芯 2.8% 画面（门禁要 1~8%）都在窗内。
       再往上（+4 起）拱顶就贴到画面上沿了 —— 那是老黄第七轮明确否掉的样子，别再抬。 */
  const archTopY = 17.0;
  const C = new THREE.Vector3(
    CAM_POS.x + dirH.x * DIST,
    archTopY - R,
    CAM_POS.z + dirH.z * DIST);
  const pos = [], tArr = [], idx = [];
  for (let i = 0; i <= SEG_T; i++){
    const th = (T0 + (T1 - T0) * i / SEG_T) * Math.PI / 180;
    for (let j = 0; j <= SEG_S; j++){
      const s = -1 + 2 * j / SEG_S;                 // -1 内缘 → +1 外缘
      const rr2 = R + s * BAND;
      const lx = Math.cos(th) * rr2, ly = Math.sin(th) * rr2;
      pos.push(C.x + right.x * lx, C.y + ly, C.z + right.z * lx);
      tArr.push((s + 1) * 0.5);                      // 0 内缘(紫) → 1 外缘(红)
    }
  }
  for (let i = 0; i < SEG_T; i++) for (let j = 0; j < SEG_S; j++){
    const a = i * (SEG_S + 1) + j, b = a + 1, c = a + SEG_S + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aT', new THREE.Float32BufferAttribute(tArr, 1));
  geo.setIndex(idx);
  const mat = rainbowArchMaterial();   // 批六十二：原 L592–667（76 行虹带 ShaderMaterial）原样抽去同文件私有 rainbowArchMaterial
  const m = new THREE.Mesh(geo, mat);
  /* ⚠️ 虹 −1 **小于** 远山卡片的 0 ⇒ 虹**先画**、山后画 ⇒ **山压虹**（有意，别翻；
     理由与取证见 07-ground 的 renderOrder 长注释 / 08-assemble 的「看彩虹」机位注释）。 */
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}
export const rainbowMesh = makeRainbowMesh();

/* 批六十二：makeRainbowMesh 的虹带材质（原 L592–667 共 76 行 `const mat = new THREE.ShaderMaterial({ … });`）原样抽出的同文件私有件，保持原缩进逐令牌未改：
   uniforms 四枚（uRainbow 由 12-env applyEnv 写、uTime 由 11-loop 每帧推、uBright:2.10 / uAlphaC:0.75 第十四轮扫描定值）；
   vertexShader 传 aT→vT，fragmentShader 七色内紫外红 + 饱和度 1.10 + 径向羽化 5% + alpha<0.012 discard；
   customProgramCacheKey 'rainbow-arch-v12'（改 shader 源必须换键）、DoubleSide、transparent、depthWrite:false、depthTest:true、fog:false。
   本件不读 makeRainbowMesh 的任何局部量（只用模块级 THREE）；调用点在原声明处，返回同一个 mat 供 new THREE.Mesh(geo, mat) 使用。 */
function rainbowArchMaterial(){
  const mat = new THREE.ShaderMaterial({
    uniforms:{
      uRainbow:{value:0.0},                    // 由 12-env applyEnv 写（×时段乘子 rainbowMul）
      uTime:{value:0},                         // 呼吸相位，由 11-loop 每帧推（与天空球同钟）
      /* 亮度乘子与 alpha 上限（2026-10-03 第十四轮参数扫描定值，见
         outputs/_diag/rb-edge2.mjs / rb-dark-scan.mjs）：暗像素（开虹后比关虹暗 18 灰阶
         以上 = 老黄说的"黑边"）**主要由亮度驱动（饱和度在临界处也有一票）** ——
         晨 b1.35→暗1968 / b1.6→暗0 / b1.9→暗0；暮任何 b 都暗 0（暖背景）；
         noon 最难（背景最亮）：b1.35 暗 6072 → b1.9 a0.62 暗 504。
         取 **b=2.10 / a=0.75**：晨暮暗=0，正午暗 0 —— 上一版 b=1.9 时正午仍有
         ~3900（压线过门禁上限 4000，其实肉眼就是黑边 ⇒ 老黄实拍"还是没有改掉"）。
         机制（第十四轮 outputs/_diag/rb-edge2.mjs 扫「亮度 × 饱和度」重测）：
         正午天空接近中性、且比虹带每一段都亮，而 alpha 混合是**按比例替换**背景，
         只要带段 luma 低于背景就必然读成压暗 —— 光调 alpha 消不掉，必须把带整体
         提到背景之上（抬 uBright）+ 收一点段间色差（降饱和 1.25→1.10，否则
         红/蓝两端的极端色又会掉回背景之下）。
         ⚠️⚠️ 上限不由"暗像素"给，而由**后处理 bloom** 给：uBright 拉到 3.2 时
         虹带亮度越过 bloom 阈值、整幅被晕开，afterrain-guard 的「跨度 45~72% /
         拱顶 3~25% / 受影响天空 <50%」当场三条全爆（实测 87.3% / 0% / 71.6%）。
         dusk 复刻门禁口径的实测扫描：b1.9→跨度 63.8 / 天空 34.9；b2.10→66.9 / 42.4；
         b2.25→71.5 / 46.7；b2.55→77.1 / 57.5；b3.20→87.3 / 71.6。
         ⇒ 2.10 是"正午暗=0"与"dusk 不触发 bloom"的交集，两侧都留了余量。
         ⚠️ a 不是越大越好：0.88 时暗像素反而回升（带更厚 ⇒ 盖住更多亮背景、
         蓝紫段自身 luma 低于亮天空）⇒ 取 0.75。
         ⚠️ 换 screen-premultiplied 混合也能到暗 0，但要多改 blending 与缓存键、
         回归面更大；本轮取**只调参数**的最小改动。 */
      uBright:{value:2.10},
      uAlphaC:{value:0.75},
    },
    vertexShader:`attribute float aT;
      varying float vT;
      void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader:`varying float vT;
      uniform float uRainbow;
      uniform float uTime;
      uniform float uBright;
      uniform float uAlphaC;
      void main(){
        vec3 col = vec3(0.0);
        float alpha = 0.0;
        if (uRainbow > 0.001){
          /* 呼吸：极缓慢（周期≈40s），与天空球共用 uTime（11-loop 每帧推） */
          float breathe = 0.88 + 0.12 * sin(uTime * 0.157);
          float t = clamp(vT, 0.0, 1.0);                     // 0 内缘(紫) → 1 外缘(红)
          /* 七色（内→外：紫 靛 蓝 绿 黄 橙 红），每色占 1/7 略作重叠。
             ⚠️ 蓝紫两档整体提亮一档（第十一轮）：它们 luma 低于灰色远山卡片
             （蓝 0.39 / 紫 0.31 vs 灰山 ≈0.47），按 alpha 混入灰山时**内侧压暗**
             ⇒ 沿彩虹下缘读成一圈"黑边"。真实的蓝紫段靠"比暗背景亮"才看得见，
             这里让它在灰山上也站得住。 */
          vec3 sp = vec3(0.50, 0.34, 0.80);                  // 紫（提亮）
          sp = mix(sp, vec3(0.22, 0.42, 0.80), smoothstep(0.00, 0.16, t));   // 靛
          sp = mix(sp, vec3(0.24, 0.52, 0.86), smoothstep(0.14, 0.31, t));   // 蓝（提亮）
          sp = mix(sp, vec3(0.20, 0.66, 0.40), smoothstep(0.29, 0.46, t));   // 绿
          sp = mix(sp, vec3(0.93, 0.88, 0.28), smoothstep(0.43, 0.60, t));   // 黄
          sp = mix(sp, vec3(0.95, 0.58, 0.16), smoothstep(0.57, 0.74, t));   // 橙
          sp = mix(sp, vec3(0.93, 0.22, 0.16), smoothstep(0.71, 0.90, t));   // 红
          vec3 spSat = mix(vec3(dot(sp, vec3(0.299, 0.587, 0.114))), sp, 1.10);   // 第十四轮 1.25→1.10（正午黑边，见上方 uBright 注释）
          col = spSat * uBright;
          /* 径向羽化：内外缘各渐隐（硬边会读成"贴图"）。带宽 5.2m，羽化 9% → 5%
             （第十一轮）：羽化带越宽，被遮挡物的暗化过渡段越长、黑边越粗。 */
          float edge = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.95, 1.0, t));
          alpha = uRainbow * breathe * edge * uAlphaC;
        }
        if (alpha < 0.012) discard;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }`,
    /* ⚠️ ShaderMaterial 必须给 customProgramCacheKey：three 用它决定复用哪份编译
       产物。缺了它，程序在"某个 uniform 组合"下编好后会被别的组合复用 ⇒ 值停在
       旧 uniform 上（黑屏/黑块类故障的经典来源）。 */
    customProgramCacheKey: () => 'rainbow-arch-v12',   // 第十四轮 shader 源变了（饱和度字面量 1.25→1.10）⇒ 必须换键，否则会复用旧编译产物
    side: THREE.DoubleSide,    // 拱带是单层片：默认机位正面看得到，走近侧看也不消失
    transparent: true,
    depthWrite: false,
    depthTest: true,          // 近景园景（写深度的不透明网格）照常挡虹；山不写深度（见 07-ground）
    fog: false,
  });
  return mat;
}
/* ⚠️ 视觉层不参与任何射线判定（雾团 2026-09-28 显式 raycast=()=>{} 的同款先例）：
   这层半径 300m 的球壳罩住全场，不关 raycast 会把所有朝天的射线先拦下 ——
   mist-guard 找"山脊上方的天空"（认定半径 420 的天空球）整批 0 列就是它挡的
   （2026-10-02 实测）；将来任何"视线是否被挡"类判定（点景人物 / 交互拾取）
   也一样会被它劫持。 */
rainbowMesh.raycast = () => {};
/* ⚠️⚠️ 天空视觉层必须显式排除在 GTAO 之外（2026-10-04 定案，老黄报"进门首个画面
   就是这个大黑框"）——
   GTAO 的法线+深度 pre-pass 是**用 override 材质把整个场景再画一遍**：虹网格在那一遍里
   走的是 GTAO 的法线材质，**自己的 shader 根本不会执行**（`if (alpha<0.012) discard`
   形同不存在）。于是它进了 AO 的深度缓冲，那片 AO 被算成 ≈0 再乘回画面 ⇒
   天上一条**实心黑拱**（probe/sky-layer-guard.mjs 实测：负例态天上暗像素 16.5% ↔ 修后 0；
   同一缺陷在"关 AO / AO 期间藏虹"两臂上分别掉到 0.47%）。
   取证脚本 outputs/_diag/blackband3/4/5.mjs。
   ⚠️ **只在开了 AO 的档位（均衡/高）看得见** —— 低画质档 `AO_ENABLED=false`，
   所以核显/low 档跑的无头探针**永远复现不出来**：这正是"我这边全绿、老黄一进游戏
   就是黑框"的原因。凡新增"挂在天上的大视觉层"（球壳/卡片/拱带），
   一律照此打 userData.aoSkip（若挂在 world 之外，见 10-post collectAOSkip 的第 ② 步）。 */
rainbowMesh.userData.aoSkip = true;
scene.add(rainbowMesh);

/* ── 环境贴图（PMREM）：按时段**按需烘焙 + 缓存**（2026-09-25）────────────────
   旧实现只在启动时按"白天渐变天空 + 地面色"烘一张，之后永不重烘，
   只用 environmentIntensity 缩放：夜里/阴天材质反射的仍是**白天的蓝天**（实测恒为 1.0）。
   这是一个真实的"合理性"缺陷：水面与石材的反射色随时段是错的。
   现在改成：每个时段首次被切到时烘一次并缓存，之后直接复用 ⇒
     · 反射色随时段正确（夜是月光冷色、暮是暖橙）；
     · 稳态零重烘（切季节/天气不会触发烘焙）；
     · 烘焙发生在**过渡刚结束**时，而不是过渡中每帧，避免卡顿被写进动画。
   烘焙参数由 12-env 在时段切换收尾时注入（避免 02 → 12 的反向依赖）。 */
const ENV_BAKE = createEnvCache({ createGenerator:() => new THREE.PMREMGenerator(renderer), makeScene:envBakeScene });
function envBakeScene(preset){
  const p = preset || { skyTop:0xA8BDD4, skyMid:0xBFD2E6, skyHorizon:0xE7E9E3,
                        sunDisk:0xFFF3D8, ground:0x5F7B45, sunPos:CFG.sun.pos };
  const es = new THREE.Scene();
  const s = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 20),
    makeSkyMat(p.skyTop, p.skyMid, p.skyHorizon, p.sunDisk, new THREE.Vector3(...p.sunPos)));
  es.add(s);
  const g = new THREE.Mesh(new THREE.CircleGeometry(14, 28).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color:p.ground }));
  g.position.y = -3.2; es.add(g);
  return { es, dispose(){
    s.geometry.dispose(); s.material.dispose();
    g.geometry.dispose(); g.material.dispose();
  } };
}
/* 开机先烘当前时段（保证首帧就有正确的环境反射，而不是"第一帧是白天的"）。 */
scene.environment = ENV_BAKE.textureFor(null);
scene.environmentIntensity = 1.0;
/** 由 12-env 调用：按预设烘（或复用缓存）并设为当前环境贴图。 */
export function setEnvPreset(preset){
  scene.environment = ENV_BAKE.textureFor(preset);
  return ENV_BAKE.state().builds;
}
export const envBakeState = () => ENV_BAKE.state();
// Three 会重建 GL 句柄，却不会重画旧离屏纹理的像素；恢复事件中必须重烘当前环境。
/* 2026-11-28（polish3）：恢复动作导出给 11-loop 的上下文协调者（00d-ctx，所有者 pmrem）统一按序调度；
   逃生口 ?ctxrestore=0 时仍按旧接线自己挂监听（行为与 2026-11-27 逐字一致）。 */
export function restoreEnvAfterContext(){ scene.environment = ENV_BAKE.restore(); return ENV_BAKE.state(); }
if (!ctxRestoreHere()) renderer.domElement.addEventListener('webglcontextrestored', () => { scene.environment = ENV_BAKE.restore(); });
/* 环境贴图只按**当前天光亮度 / 烘焙时天光亮度**缩放：这是廉价的连续调节，
   缓存负责"反射色对不对"，这个标量负责"整体亮度对不对"，两者互补。 */
export const lumOf = (c)=> 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
export const ENV_BAKE_LUM = (lumOf(new THREE.Color(0xA8BDD4)) + lumOf(new THREE.Color(0xE6E2D8))) * 0.5;
/* 天空球 + PMREM 烘焙（fromScene 同步走一遍 GPU 并编译天空 shader）是这一段的大头，
   单独钉一个刻度 —— 否则它会和下面 §3~§7 的函数声明混在同一帧 400ms 里看不出来。 */
bootMark('天空·PMREM');
