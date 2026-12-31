// 16d-actor-finish.js · 人物「成形之后」的收尾簇（2026-12-20 工程治理硬化批，从 16-actors.js 纯搬家）
//
// 职责：GLB 人物的材质改造（染衣 / 滚边 / 命妇首饰 / 马夫腰带）、程序化替身隐藏、地面采样与落位收尾。
// 为什么单独一卷：16-actors.js 原来 6000+ 行把「导演/步态」和「材质/落地」混在一起；这一簇只被 loadActor 与 advance 调用，
// 不持有每帧状态（_actorBlobMat/_legWrapMat 只是材质缓存，_beltV/_rc/_hitP 只是复用的临时量），所以能整块搬出。
// 约定：函数体逐字节未改；导出只为 16-actors.js 的 loadActor/advance/actorTune 引用。不要在这里加导演状态。

import { THREE } from '../vendor.js';
import { makeSoftAlphaTex } from './15a-shared.js';
import { scene } from './02-scene.js';
import { figures } from './08b-figures.js';
import { HOOKS } from './00-config.js';
import { FLOOR_GRID_ON, sampleFloorNearFast } from './16c-actor-ik.js';
/* 隐藏程序化替身。near 给了就按**最近的那个**挑：
   poseName 不是唯一的（08b 里两个书童都叫 'child'、家里三个孩子都叫 'watchChild'），
   只按 poseName 取第一个会让"两个书童换掉一个、另一个留着"这种半残状态悄悄发生。 */
export function hideProcedural(poseName, near){
  /* 没有 poseName 就没有替身可换（低案抚琴那位是**新增**的人，不是替换某位程序化人物）。
     ⚠️ 必须在这里挡：`poseName === undefined` 会匹配上**所有没有 poseName 的人物**，
        过滤器一放开就会静默藏掉别人。 */
  if (!poseName) return;
  /* 必须过滤已替换项：同 poseName（如两个书童 'child' / 两位对弈者 'go'）会按先后各调一次，
     不排除已标记项会两次选中离得最近的那同一个低模，导致另一个低模一直留在画面里。 */
  const all = figures.filter(x => x.userData && x.userData.poseName === poseName && !x.userData.replacedByGLB);
  if (!all.length) return;
  let f = all[0];
  if (near){
    let best = Infinity;
    for (const c of all){
      const d = (c.position.x - near.x) ** 2 + (c.position.z - near.z) ** 2;
      if (d < best){ best = d; f = c; }
    }
  }
  /* 11-loop 每帧按 slot 写 visible ⇒ 不能只写 visible=false。
     h0=99 让"时段门"永远不成立，替身就不会再被放出来。 */
  if (f.userData.slot) f.userData.slot.h0 = 99;
  f.visible = false;
  f.userData.replacedByGLB = true;
}

/* ── 垂手（2026-10-25 修「胳膊横在身侧」）────────────────────────────────────────
   老黄黄框："主人的手摆动动作好像很怪异"。
   实测（outputs/_diag/actor-armdown-scan.mjs）：armDown 写的是**绕 Y**，而绑定姿势是
   A 姿势（手臂沿 ±X 张开）⇒ 绕 Y 等于沿胳膊轴原地拧，1.6rad 手只挪 4cm，等于全程空转；
   卷轴一放下（迎客时）手就从胸前**弹回 ±0.65m**，那一下就是"甩胳膊"。
   真正把手放下来的是**绕 X，且左右两只骨镜像反号**（actor-armdown-solve.mjs：左 −、右 +）。
   1.2rad ⇒ 腕心 (±0.28, 0.91, 0.23)：手落在身侧略前、与大腿齐 —— 直裰垂手的读法。
   系数取 1.5 是为了让 idle.armDown=0.80 用同一套权重语义（0.8×1.5=1.2rad）。 */
export const ARM_DOWN = 1.5;

/* ── 自然垂手（2026-10-27 第三版：上臂双轴 + 手腕三轴）─────────────────────
   老黄三轮反馈："手摊在身前" / "这叫自然下垂并随脚步轻微摆动？"。
   前两版都只绕 X 转，画面上仍然是"一只手整条前伸、掌心朝下"——
   实测（outputs/_diag/arm-2axis-2026-10-27.mjs、hand-sweep-2026-10-27.mjs）：
     · 只绕 X 时，客人走路的上臂只转了 8~21°，腕还在体侧 **0.40m**（应 0.24m）；
     · 腕的朝向由**手骨**决定：不转手骨时手指朝前（z≈0.7）、掌面朝下，
       正是"摊手"的样子；
     · 要把手放到大腿旁、掌心朝内，必须上臂**同时绕 X（收下）和 Z（内收）**，
       再把手腕三轴转过来（手指朝下、掌侧朝身体）。
   实测解（腕位是人物局部系，括号里是手指/掌侧方向）：
     客人 x=−0.55 z=±0.25 ⇒ 腕 (±0.245,0.825,0.202)，手指 (∓0.3,−0.95,0.11)，掌侧朝身体；
     文士 x=−0.30 z=±0.30 ⇒ 腕 (±0.25 ,0.836,0.125)，同样手指朝下。
   ⚠️ z 与 hy/hz **左右镜像**：这套骨架左右骨局部轴不对称，照抄会把另一只手的掌心翻到外面。
   ⚠️ 步行的前后摆仍只叠在上臂 X 上（±0.16rad）——Z 是"内收"，不参与摆。 */
export const RELAXED_ARM = {
  /* ⚠️ 2026-10-27：腕三轴归零（老黄："所有人的手部都是接反了"）。旧值 hx −1.5/hy 0.75/
     hz 1.5 是**没有腕骨基准滚转**时"把掌心拧到大腿侧"的补角；现在基准里已经有
     −90°/+90° 的前臂滚转（见 loadActor 的 HAND_ROLL），再叠这组角就把掌心又翻到
     朝外/朝上。归零后与书童（身份手）同一口径：手指顺前臂、掌心朝大腿。 */
  /* ⚠️⚠️ 2026-11-03 老黄："手掌的朝向反了，正常走路或站立时掌心朝自己身体"（同步检查主人
     ——两人都反）。实测四只手骨的世界轴（guest/scholar 与 laborer 模式完全不同）：
     HAND_ROLL 那圈 −90°/+90° 是按 laborer 的绑定点解的，fig-guest / fig-scholar 的
     绑定掌心本来就朝另一侧 ⇒ 垂手后掌心朝前外（老黄截图所见）。但**不能翻 HAND_ROLL
     基准**——捧卷/端茶/作揖/抚琴的全部反解手位都建立在它上面，翻基准全歪。
     修法：只在这条"垂手"通道里绕手指轴（Hand 局部 y）补半圈 π，掌心前外→后内贴大腿；
     Right 在 set() 里自动取 −hy（±π 同义，天然对称）。拇指侧随滚转翻到身后，垂手时不可见。 */
  guest:   { x: -0.55, z: 0.25, hx: 0, hy: Math.PI, hz: 0, ex: 0.06 },
  scholar: { x: -0.30, z: 0.30, hx: 0, hy: Math.PI, hz: 0, ex: 0.06 },
};
/* ── 坐姿手位（2026-11-09 老黄："坐姿穿模（主、客人都要确认和修复）"）─────────────
   ⚠️⚠️ 真因：**坐姿一直没有手臂角度**。sitW 只把髋骨沉下去（见 hipsDown 那段），
   两条胳膊继续按 RELAXED_ARM 的"站着手自然垂在大腿旁"摆 —— 人一坐，髋降 0.36m，
   垂着的手就整个插进坐面板里。逐顶点定位（outputs/_diag/seat-vert-map-20261109）：
     主人 174 个穿模顶点里，**手/手指 46 个**（左手 13 陷在靠背 z −0.28 那层、
     右手 17 陷在坐面 y +0.47 那层）+ 前臂 18 + 手指零碎若干；
     袍摆（Skirt*）一共只有 9 个，且都在前椅腿外沿。
   ⇒ 这一条是"端坐该有的手位"缺失，不是家具尺寸问题（实测扩椅子 0.74→0.80 后
      穿模 180→176，几乎不变：袍子和手把多出来的空间整个填满了，已回退）。
   做法：坐姿把手收到**大腿面上**（肘微屈、前臂搭在大腿、手落在膝盖后方），
   用独立一组角、按 st2 与 RELAXED_ARM 做**加权过渡**（坐下/起身时不会"啪"地跳手）。
   ⚠️ 这组数是**补偿量**（叠在 RELAXED_ARM 之上），不是绝对角 —— 这样站→坐→站
      的插值是连续的一维混合，不会在中间某帧两只手打架。
   ⚠️ 与 end 的手（捧卷/端茶/抚琴/对弈/端盏）互斥：那些通道在 st2 高时也会跑，
      所以本组只在"没在做事"时叠加（见 _sitArm 的使用点）。 */
export const SIT_ARM = {
  /* ⚠️ 2026-12-02 实拍+逐顶点扫参（outputs/_diag/sweep-hall-sit.mjs）：
     原 z +0.50 叠加在 RELAXED_ARM.z (+0.25/+0.30) 上是**内收进肋骨**而不是外展，
     导致手肘插进胸腹、手垂到座板 y 1.70 里（主客各 42/253 顶点穿座板，画面看似无臂）。
     改 z −0.20 外展绕开躯干（且留在扶手 ±0.38 内侧）、ex 0.92 前屈把双手轻置大腿上，
     手/肘穿座板顶点压到 ~0~4。举茶端盏另走 TEA_SIT_ARM 保持原屈肘幅度。 */
  x: -0.75, ex: 0.75, z: 0.08, hx: 0.05,
};
export const TEA_SIT_ARM = { x: -0.15, ex: 0.28, z: -0.12, hx: 0.12 };

/* 贴地软影的材质（全部人物共用一份，只建一次）。
   ⚠️ 用 map 不用 alphaMap：makeSoftAlphaTex 的渐变在 **alpha 通道**里，
      alphaMap 只读绿通道（白底全 1）⇒ 会变成一块实心黑方块（马厩那边踩过）。 */
let _actorBlobMat = null;
export function getActorBlobMat(){
  if (!_actorBlobMat){
    _actorBlobMat = new THREE.MeshBasicMaterial({
      map: makeSoftAlphaTex(), color: 0x000000,
      transparent: true, opacity: 0.18, depthWrite: false,
    });
  }
  return _actorBlobMat;
}

/* 绑腿材质（全部角色共用一份；色接近鞋的深褐黑，远看是裤脚/绑腿）。 */
let _legWrapMat = null;
export function getLegWrapMat(){
  if (!_legWrapMat){
    _legWrapMat = new THREE.MeshStandardMaterial({ color: 0x2A2723, roughness: 0.94, metalness: 0.0 });
  }
  return _legWrapMat;
}

/* ── 衣料染色（2026-10-25）──────────────────────────────────────────────────
   老黄："所有成人的着装都一样，包括两个孩子，而且特别素雅，不像能住得起这种大院的人家"。
   生成件是**单张贴图、整套衣服一个色相** ⇒ 直接乘 material.color 只能压暗、改不了色相
   （蓝衣乘暖褐仍是蓝的，这就是"抚琴人 tint 设成暖褐却还是蓝的"的原因）。
   这里改成在片元里**按色相带**重染：只动"饱和度高、且色相落在指定带内"的像素 ——
   皮肤（橙相、低饱和）、白发、白袜、腰带都不在带内，不会被误染。
   每个角色的参数写在 DEFS 的 `dye` 里，改衣服颜色只改那一行。 */
const DYED_DECL =
  'uniform float uDyeHue; uniform float uDyeW; uniform float uDyeShift;\n' +
  'uniform float uDyeSat; uniform float uDyeVal; uniform float uDyeAmt; uniform float uDyeVMax;\n' +
  'uniform float uDyePat;\n' +
  'uniform float uRectOn; uniform float uRectX1; uniform float uRectY1;\n' +
  'uniform float uRectX2; uniform float uRectY2; uniform float uRectHue; uniform float uRectSat;\n' +
  'vec3 dyeRgb2Hsv(vec3 c){\n' +
  '  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);\n' +
  '  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));\n' +
  '  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));\n' +
  '  float d = q.x - min(q.w, q.y);\n' +
  '  float e = 1.0e-10;\n' +
  '  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);\n' +
  '}\n' +
  'vec3 dyeHsv2Rgb(vec3 c){\n' +
  '  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);\n' +
  '  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);\n' +
  '  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);\n' +
  '}\n';
const DYED_BODY =
  'if (uDyeAmt > 0.001){\n' +
  '  vec3 dh_ = dyeRgb2Hsv(diffuseColor.rgb);\n' +
  '  float hd_ = abs(dh_.x - uDyeHue); hd_ = min(hd_, 1.0 - hd_);\n' +
  '  float band_ = 1.0 - smoothstep(uDyeW, uDyeW + 0.08, hd_);\n' +
  '  float sat_ = smoothstep(0.10, 0.26, dh_.y);\n' +
  /* 只染**暗部**：皮肤比衣料亮得多，而色相带在红相附近会绕回来（0.99±0.11 覆盖到 0.05），
     单靠色相挡不住脸 —— 实测孩子被染成绿脸。衣料 value≈0.3~0.5、皮肤≈0.7~0.85。 */
  '  float vmask_ = 1.0 - smoothstep(uDyeVMax - 0.10, uDyeVMax, dh_.z);\n' +
  '  vec3 t_ = dh_;\n' +
  '  t_.x = fract(t_.x + uDyeShift);\n' +
  '  t_.y = clamp(t_.y * uDyeSat, 0.0, 1.0);\n' +
  '  t_.z = clamp(t_.z * uDyeVal, 0.0, 1.0);\n' +
  '  diffuseColor.rgb = mix(diffuseColor.rgb, dyeHsv2Rgb(t_), band_ * sat_ * vmask_ * uDyeAmt);\n' +
  '}\n' +
  '  #ifdef USE_MAP\n' +
  '  /* UV 矩形选染（2026-11-03）：guest/scholar 的袍面 UV 实测**全部**挤在图集左下\n' +
  '     (0~0.0625)²（60%/100% 的袍面三角形，逐格统计），且袍面色相与脸重叠（同是暖褐/蓝紫）\n' +
  '     —— 色相带要么罩不住袍面（月白/绯从来没染上过），要么绕回罩住脸的暗部\n' +
  '     （scholar 绛紫带 0.96±0.14 绕回 0~0.10 = 肤色带 ⇒ 半张脸被染 = "阴阳脸"）。\n' +
  '     矩形通道整片重染：色相写死 uRectHue、饱和乘 uRectSat、**明度保留**（布纹/褶皱\n' +
  '     不丢），只碰矩形内的像素，脸/手/头发在矩形外天然免疫。织金暗纹（uDyePat）也搬\n' +
  '     进矩形——原来挂在 dye 带的 mask 上，带罩不住袍面时暗纹同样没上过。 */\n' +
  '  if (uRectOn > 0.5 && vMapUv.x >= uRectX1 && vMapUv.x <= uRectX2\n' +
  '      && vMapUv.y >= uRectY1 && vMapUv.y <= uRectY2){\n' +
  '    vec3 h_ = dyeRgb2Hsv(diffuseColor.rgb);\n' +
  '    h_.x = uRectHue;\n' +
  '    h_.y = clamp(h_.y * uRectSat, 0.0, 1.0);\n' +
  '    vec3 rc_ = dyeHsv2Rgb(h_);\n' +
  '    if (uDyePat > 0.001){\n' +
  '      float wp_ = 0.6 * sin(vMapUv.x * 110.0) * sin(vMapUv.y * 80.0)\n' +
  '                + 0.4 * sin((vMapUv.x + vMapUv.y * 0.7) * 160.0);\n' +
  '      rc_ *= 1.0 + uDyePat * 0.35 * wp_;\n' +
  '    }\n' +
  '    diffuseColor.rgb = rc_;\n' +
  '  }\n' +
  '  #endif\n';

/* ── GLB 人物丝绸化（2026-12-04 polish8d · 老黄："廉价感主要在人物服饰"）──────────────
   程序化人物 polish8 已换缎面（08b figSilk），但 GLB 主角（文士 / 仕女 / 宾客 / 孩童）还是
   tintMaterial 写死的 roughness 0.92 哑光 ⇒ 全身"毛毡 / 塑料"。
   做法：换成 MeshPhysicalMaterial（拷回贴图 / 法线 / 颜色，isMeshStandardMaterial 仍为真），
   sheen 承担掠射缎光；**片元里按"衣料掩膜"开关**：肤色（橙相、偏亮、低饱和）和发色（近黑）不吃 sheen、
   粗糙度保持原样 —— 只有衣料变缎，脸不会变成"丝绒脸"。掩膜在染色（dye）之后求，跟随重染后的颜色。
   仆役（laborer/groom 号衣）不换：棉布短打本来就该是哑光，这也是身份的分别。
   ⚠️ material.color 不动（figure-audit 判色）；不消耗任何随机数。逃生口 ?silk=0（与 08b 同一开关）。 */
export const GLB_SILK_ON = !(typeof location !== 'undefined' && /[?&]silk=0(?:&|#|$)/.test(location.search || ''));
export const GLB_SILK_SKIP = new Set(['laborer', 'groom']);
export function silkifyGlbMaterial(m){
  if (!m || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m;
  const p = new THREE.MeshPhysicalMaterial();
  for (const k of ['map', 'normalMap', 'normalScale', 'aoMap', 'aoMapIntensity', 'roughnessMap', 'metalnessMap',
                   'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity', 'alphaTest', 'side', 'vertexColors', 'name']){
    if (m[k] !== undefined && m[k] !== null){
      const v = m[k];
      p[k] = (v && typeof v.clone === 'function' && !v.isTexture) ? v.clone() : v;
    }
  }
  p.color.copy(m.color);
  p.sheen = 0.75; p.sheenRoughness = 0.42; p.sheenColor = new THREE.Color(0xFFF2DC);
  p.userData.glbSilk = true;
  return p;
}
const GLB_SILK_FRAG = `
  {
    vec3 sk_ = dyeRgb2Hsv(diffuseColor.rgb);
    float skin_ = (1.0 - smoothstep(0.10, 0.14, sk_.x)) * smoothstep(0.42, 0.55, sk_.z) * (1.0 - smoothstep(0.55, 0.70, sk_.y));
    float hair_ = 1.0 - smoothstep(0.10, 0.18, sk_.z);
    float cloth_ = clamp(1.0 - max(skin_, hair_), 0.0, 1.0);
    #ifdef USE_SHEEN
    material.sheenColor *= cloth_ * mix(vec3(1.0), diffuseColor.rgb * 1.6 + 0.25, 0.55);
    #endif
    material.roughness = mix(material.roughness, min(material.roughness, 0.64), cloth_);
  }`;
export function addGlbSilkMask(m){
  if (!m || !m.userData.glbSilk || m.userData.glbSilkMask) return;
  m.userData.glbSilkMask = true;
  const prevCB = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, rend){
    if (prevCB) prevCB.call(this, shader, rend);
    if (shader.fragmentShader.indexOf('vec3 dyeRgb2Hsv') < 0){
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + DYED_DECL.split('\n').filter(l => !/^uniform /.test(l)).join('\n'));
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + GLB_SILK_FRAG);
  };
  m.customProgramCacheKey = function (){ return (prevKey ? prevKey.call(this) : '') + '|glbsilk'; };
  m.needsUpdate = true;
}

export function dyeMaterial(m, dye, layerRange){
  if (!m || !dye) return;
  const U = {
    uDyeHue:   { value: dye.hue === undefined ? 0.6 : dye.hue },
    uDyeW:     { value: dye.w === undefined ? 0.16 : dye.w },
    uDyeShift: { value: dye.shift || 0 },
    uDyeSat:   { value: dye.sat === undefined ? 1 : dye.sat },
    uDyeVal:   { value: dye.val === undefined ? 1 : dye.val },
    uDyeAmt:   { value: dye.amt === undefined ? 1 : dye.amt },
    /* 只染比这个更暗的像素（HSV 的 value）。默认 0.66：衣料 0.3~0.5、皮肤 0.7~0.85，
       所以皮肤与白袜一律不染 —— 红相带绕回 0.05 时靠它挡脸（实测没这道闸孩子会绿脸）。 */
    uDyeVMax:  { value: dye.vMax === undefined ? 0.66 : dye.vMax },
    /* 织金暗纹幅度（0=关）。原来挂在 dye 带的 mask 上；矩形通道打开时暗纹改在矩形内
       生成（见 DYED_BODY 注释——带罩不住袍面的资产靠矩形通道）。 */
    uDyePat:   { value: dye.pat === undefined ? 0 : dye.pat },
    /* UV 矩形选染（dye.uvRect = [x1,y1,x2,y2] + rectHue/rectSat）。袍面 UV 与脸同色相
       的资产（guest/scholar）用它整片重染袍面；不配 uvRect 时 uRectOn=0 整段跳过。 */
    uRectOn:  { value: dye.uvRect ? 1 : 0 },
    uRectX1:  { value: dye.uvRect ? dye.uvRect[0] : 0 },
    uRectY1:  { value: dye.uvRect ? dye.uvRect[1] : 0 },
    uRectX2:  { value: dye.uvRect ? dye.uvRect[2] : 1 },
    uRectY2:  { value: dye.uvRect ? dye.uvRect[3] : 1 },
    uRectHue: { value: dye.rectHue === undefined ? 0.6 : dye.rectHue },
    uRectSat: { value: dye.rectSat === undefined ? 1 : dye.rectSat },
  };
  /* 供探针在页内做 A/B（改 vMax/hue 看脸与袍子分不分得开）—— 只读引用，不参与产品逻辑。 */
  m.userData.dyeU = U;
  const prevCB = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, rend){
    if (prevCB) prevCB.call(this, shader, rend);
    Object.assign(shader.uniforms, U);
    // 在 color_fragment 中染色 + 简单分层使衣领/腰带更明显
    // ⚠️ 这套 three 版本里贴图 UV 的 varying 是 vMapUv（不是 vUv），且只在 USE_MAP 时存在 ——
    //    第一版直接写 vUv.y，program 编译失败，人物整批渲染成半透明"幽灵"
    //    （控制台刷 WebGL: INVALID_OPERATION: program not valid）。
    const layeredCode = layerRange ? `
      #ifdef USE_MAP
      {
        // 服装分层简化版：用 uv.y 切出两段深色带
        float dy = vMapUv.y;
        // 腰带：大致在袍子中部。waistGold=金带銙（样稿），否则压暗近黑${layerRange.waistGold ? `
        if (dy > ${layerRange.waistStart} && dy < ${layerRange.waistEnd}) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${(layerRange.waistGoldColor || [0.80, 0.62, 0.22]).join(',')}), ${layerRange.waistGoldAmt === undefined ? 0.55 : layerRange.waistGoldAmt});
        }` : `
        if (dy > ${layerRange.waistStart} && dy < ${layerRange.waistEnd}) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05,0.05,0.05), ${layerRange.waistDark});
        }`}
        // 衣领：大致在袍子上部
        if (dy > ${layerRange.neckStart} && dy < ${layerRange.neckEnd}) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08,0.08,0.08), ${layerRange.neckDark});
        }
      }
      #endif
    ` : '';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + DYED_DECL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + DYED_BODY + layeredCode);
  };
  m.customProgramCacheKey = function (){ return (prevKey ? prevKey.call(this) : '') + '|dye-layers'; };
  m.needsUpdate = true;
}

/* ── 马夫的号衣（2026-10-29 老黄："马夫的衣服太破烂了，重新设计一套衣服"）──────────
   先查清"破烂"在哪：把 fig-laborer.glb 的 baseColor 直接取出来看
   （outputs/_diag/laborer-tex-1.jpg）——几何是**完整**的单网格（8464 面，没有洞、没有
   破损边），那张贴图却是一整幅**补丁拼贴**（土黄 / 灰蓝 / 砖红 / 米白混在一起）。
   UV 铺到人身上，就成了"打满补丁、一块深一块浅的破衣"。
   ⇒ 重新设计 = 换配色（不动网格、不动骨骼、不动动作）：
     · 只重染"衣料明度带"（vMax 0.50）：皮肤/白布比衣料亮，天然不染
       （与 dyeMaterial 的 uDyeVMax 同一条经验：这个项目靠它挡住"绿脸/蓝脸"）；
     · 色相与饱和度统一成号衣的深靛，**明度沿用贴图**（褶皱、织纹、法线贴图全保留）；
     · 明度先按 0.16~0.62 压成 0.88~1.15 的乘子 —— 补丁之间原来的明暗差（0.3~0.7）
       直接乘颜色会变成"深一块浅一块"，压一压才读成同一件衣服。
   另加一条**皮腰带**（程序化）：原贴图上那条白布带是"破布"读感的一半来源，
   换成深皮 + 铜扣，一眼就是"有主家的号衣"。 */
const LIVERY_DECL =
  'uniform vec3 uLivColor; uniform float uLivVMax; uniform float uLivAmt;\n' +
  'uniform vec3 uLivSkinColor; uniform float uLivSkinAmt;\n' +
  'varying float vLivSkin; varying float vLivY; varying float vLivTone;\n' +
  'vec3 livRgb2Hsv(vec3 c){\n' +
  '  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);\n' +
  '  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));\n' +
  '  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));\n' +
  '  float d = q.x - min(q.w, q.y);\n' +
  '  float e = 1.0e-10;\n' +
  '  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);\n' +
  '}\n';
/* 2026-10-29 二次修（老黄："人物颜色怎么从头到脚都是一个颜色了？"）：
   上一版的明度闸门 0.50 是**按 sRGB 直觉给的**，但 three 的 diffuseColor 在片元里
   已经是**线性**值 —— 贴图上 sRGB 0.55 的衣料线性只有 0.26，全在闸门内，
   于是连皮肤（sRGB 0.72 ⇒ 线性 0.48）一起被染成靛蓝，整个人一个颜色。
   现在三件事一起：
    ① 闸门改在 **sRGB** 上算（先把线性值压回 sRGB 再取 HSV），阈值给到 1.2
       （即"彩色衣料全染"，只留近白里布不染）；
    ② **脸与手按骨骼打标**（vLivSkin=1）—— 单纯靠颜色分不开皮肤和米色衣料
       （这个资产的贴图是补丁拼贴，肤色块和砖红块色相相邻），只有骨骼可靠；
    ③ 下裳（局部 y 低处）压深一档，让"号衣"有上身/下裳的层次，不再是一整团。 */
const LIVERY_BODY =
  'if (uLivAmt > 0.001){\n' +
  '  vec3 ls_ = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.4545));\n' +
  '  vec3 lh_ = livRgb2Hsv(ls_);\n' +
  '  float lvm_ = 1.0 - smoothstep(uLivVMax - 0.10, uLivVMax, lh_.z);\n' +
  /* 近白（纯白里布）几乎不染；**其余一律满染** ——
     上一版门槛 0.045~0.14 会让米色补丁只染一半，混出来是一块块"黄褐脏斑"
     （老黄截图里后背那块）。现在只有接近纯灰白（sat<0.025）的才保留。 */
  '  float lsa_ = smoothstep(0.0, 0.025, lh_.y);\n' +
  '  float lk_ = mix(0.86, 1.14, smoothstep(0.34, 0.82, lh_.z));\n' +
  '  lk_ *= mix(0.74, 1.0, smoothstep(0.50, 0.80, vLivY));\n' +
  '  vec3 lt_ = uLivColor * lk_;\n' +
  '  float lm_ = lvm_ * lsa_ * uLivAmt * (1.0 - clamp(vLivSkin, 0.0, 1.0));\n' +
  '  diffuseColor.rgb = mix(diffuseColor.rgb, lt_, lm_);\n' +
  '}\n' +
  /* ── 2026-11-02 老黄："马夫的脸和手依旧是那种泥土的颜色，不符合中国人的皮肤颜色特点" ──
     根因：这张 GLB 的脸/手 UV 落在**补丁拼贴**里一块土黄棕上（贴图原色 ≈ 泥土色），
     号衣只是"不染"它们，没有能力把它们改回肤色。这里按**骨骼掩膜过的肤色顶点**
     （aLivTone）做一次"保留明暗、换掉色相"的重映射：
       · 亮度取 sRGB 下的 luma（眼、眉、嘴的明暗结构全部保留）；
       · 暗部给 0.22 倍目标肤色，亮部给满色 —— 不是把一块布涂平，是让它读成"晒过的黄皮肤"；
       · 只有 aLivTone=1 的顶点参与（脸窗前半球 + 手；头发/头巾/衣服不受影响）。 */
  'if (uLivSkinAmt > 0.001){\n' +
  '  vec3 ss_ = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.4545));\n' +
  '  float sl_ = dot(ss_, vec3(0.299, 0.587, 0.114));\n' +
  '  vec3 skin_ = mix(uLivSkinColor * 0.22, uLivSkinColor, smoothstep(0.04, 0.60, sl_));\n' +
  '  diffuseColor.rgb = mix(diffuseColor.rgb, skin_, uLivSkinAmt * clamp(vLivTone, 0.0, 1.0));\n' +
  '}\n';
export function liveryMaterial(m, opt){
  if (!m) return;
  const U = {
    uLivColor: { value: new THREE.Color(opt.color === undefined ? 0x4A6488 : opt.color) },
    /* 1.2 = 不设明度上限（只靠 sRGB 饱和度挡近白）；调小可以只染暗部 */
    uLivVMax:  { value: opt.vMax === undefined ? 1.2 : opt.vMax },
    uLivAmt:   { value: opt.amt === undefined ? 1 : opt.amt },
    /* 肤色重映射目标（THREE.Color 会把 sRGB 十六进制换成线性工作色） */
    uLivSkinColor: { value: new THREE.Color(opt.skinColor === undefined ? 0xE2B488 : opt.skinColor) },
    uLivSkinAmt:   { value: opt.skinAmt === undefined ? 1 : opt.skinAmt },
    uLivToHolder: { value: opt.meshToHolder || new THREE.Matrix4() },
  };
  m.userData.livU = U;                     // 供探针页内 A/B（调 vMax 看脸变不变成蓝的）
  const prevCB = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (shader, rend){
    if (prevCB) prevCB.call(this, shader, rend);
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',
        '#include <common>\nattribute float aLivSkin;\nattribute float aLivTone;\nuniform mat4 uLivToHolder;\nvarying float vLivSkin;\nvarying float vLivY;\nvarying float vLivTone;\n')
      /* 量化顶点在节点变换后才是米制；分层也必须在归一化人物坐标内判断。 */
      .replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvLivSkin = aLivSkin;\nvLivTone = aLivTone;\nvLivY = (uLivToHolder * vec4(position, 1.0)).y;\n');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + LIVERY_DECL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + LIVERY_BODY);
  };
  m.customProgramCacheKey = function (){ return (prevKey ? prevKey.call(this) : '') + '|livery'; };
  m.needsUpdate = true;
}
/* 网格局部坐标 → 已归一化的 holder 坐标，供掩膜、蒙皮修复和号衣分层共用。 */
function actorMeshToHolder(inner, node){
  const holder = inner.parent || inner;
  holder.updateMatrixWorld(true);
  return new THREE.Matrix4().copy(holder.matrixWorld).invert().multiply(node.matrixWorld);
}

/* 批六十八：采样贴图某顶点处的颜色（3×3 平均，避开 UV 缝与噪点；无贴图数据返回 null）—— 原 markLiverySkin 内联箭头 samplePixel（原 L455 注释 + L456–480 定义，26 行）逐行搬出、逐令牌未改。
   状态全走形参（同名遮蔽）：sampleUV 是调用方复用的 Vector2（set 后交 tex.transformUv，与 GPU 同一套 UV 变换、包裹和翻转）；uv/tex/data/W/H 只读；i 为顶点序号。
   返回 { mx, sat, hue }（最大通道、饱和度、色相 0..1）或 null —— 抽样次序与 3×3 邻域钳位原样，不消耗随机数。 */
function liverySamplePixel(sampleUV, uv, tex, data, W, H, i){
  if (!data) return null;
  sampleUV.set(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
  if (tex) tex.transformUv(sampleUV);      // 含 KHR_texture_transform、重复方式与 flipY
  const px = Math.min(W - 1, Math.max(0, Math.round(sampleUV.x * (W - 1))));
  const py = Math.min(H - 1, Math.max(0, Math.round(sampleUV.y * (H - 1))));
  let r = 0, gg = 0, bb = 0, cnt = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
    const x = Math.min(W - 1, Math.max(0, px + dx)), y = Math.min(H - 1, Math.max(0, py + dy));
    const k = (y * W + x) * 4;
    r += data[k]; gg += data[k + 1]; bb += data[k + 2]; cnt++;
  }
  r /= cnt * 255; gg /= cnt * 255; bb /= cnt * 255;
  const mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb);
  const sat = mx > 0 ? (mx - mn) / mx : 0;
  const dd = mx - mn;
  let hue = 0;
  if (dd > 1e-6){
    if (mx === r) hue = ((gg - bb) / dd % 6 + 6) % 6;
    else if (mx === gg) hue = (bb - r) / dd + 2;
    else hue = (r - gg) / dd + 4;
    hue /= 6;
  }
  return { mx, sat, hue };
}

/* 给号衣做"脸与手不染"的逐顶点掩膜（写进 aLivSkin，1 = 保持原色）。
   ⚠️ 为什么不能只靠颜色：这个资产的 baseColor 是**补丁拼贴**，肤色的橙红块
      与砖红衣料块的色相相邻，纯像素判据必然误伤。骨骼是可靠的分区信号：
      面部挂在 Head，手挂在 Hand/指节上；再叠一层"该处贴图确实是肤色"的双保险，
      免得把帽子、头巾也放过（它们挂在 Head 但颜色不是肤色）。
   ⚠️ 采样走贴图自己的 transformUv，和 GPU 使用同一套 UV 变换、包裹和翻转。 */
export function markLiverySkin(inner){
  inner.updateMatrixWorld(true);
  inner.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const geo = o.geometry;
    const ps = geo.attributes.position, uv = geo.attributes.uv;
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    if (!ps || !si || !sw) return;
    const bones = o.skeleton.bones;
    const holder = inner.parent || inner;
    const toHolder = actorMeshToHolder(inner, o);
    const worldToHolder = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    o.userData.livMeshToHolder = toHolder;
    /* 顶点与骨骼关节统一转到 holder 局部的米制坐标，再使用距离阈值。 */
    const joint = new Map();
    const jointAt = (bi) => {
      if (joint.has(bi)) return joint.get(bi);
      const b = bones[bi];
      const v = b ? b.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(1e9, 1e9, 1e9);
      v.applyMatrix4(worldToHolder);
      joint.set(bi, v);
      return v;
    };
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const img = mat && mat.map && mat.map.image;
    const tex = mat && mat.map;
    if (tex && tex.matrixAutoUpdate) tex.updateMatrix();
    const sampleUV = new THREE.Vector2();
    let data = null, W = 0, H = 0;
    if (img && img.width){
      W = Math.min(512, img.width); H = Math.min(512, img.height);
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, W, H);
      data = g.getImageData(0, 0, W, H).data;
    }
    const isHead = (n) => /^Head$/.test(n);
    const isHand = (n) => /^(Left|Right)(Hand|Thumb\w*|Index\w*|Middle\w*|Ring\w*|Little\w*)$/.test(n);
    const arr = new Float32Array(ps.count);
    /* aLivTone：肤色重映射掩膜（1 = 按皮肤色重映射）。与 aLivSkin 分开记：
       aLivSkin 管"号衣不要染我"，aLivTone 管"请把我从补丁贴图的土黄色改回皮肤"。 */
    const toneArr = new Float32Array(ps.count);
    const p = new THREE.Vector3();
    let nSkin = 0, nTone = 0, nRejected = 0;
    /* 肤色像素判据（比 aLivSkin 的"贴图确实是皮肤"宽的**下半档**）：
       这块贴图的脸是一块橄榄土黄（实测平均 hue≈0.18、sat≈0.28、mx≈0.57），
       比园中程序化人物的 FIG_SKIN 暗且偏绿。只用来决定"要不要重映射"，
       不决定"要不要染色"。头发是深棕（mx<0.24）、头巾是绿（hue≈0.33）、
       白衣领是近灰白（sat<0.10），都被挡在外面。 */
    const skinPix = (c) => c && c.mx > 0.24 && c.hue < 0.22 && c.sat > 0.10;
    for (let i = 0; i < ps.count; i++){
      let bw = -1, bi = -1, bw2 = 0, bi2 = -1;
      for (let k = 0; k < 4; k++){
        const w = sw.getComponent(i, k);
        if (w > bw){ bw2 = bw; bi2 = bi; bw = w; bi = si.getComponent(i, k); }
        else if (w > bw2){ bw2 = w; bi2 = si.getComponent(i, k); }
      }
      const b = bones[bi];
      if (!b) continue;
      const head = isHead(b.name), hand = isHand(b.name);
      if (!head && !hand) continue;
      /* 手部有同类误绑：垂手时贴着手的**衣摆/裙片**被绑在腕/指骨上，
         颜色又和皮肤相近 ⇒ 只按"离手骨 6.5cm"会把一块布当手，重映射成裸胯。
         真手的第二根骨是同一只手的指骨/前臂骨；布片则挂着 Hips/Spine/腿骨。 */
      const cloth2 = bw2 > 0.15 && /^(Hips|Spine|Chest|UpperChest|Neck|Head|(Left|Right)(UpperLeg|LowerLeg|Foot))$/.test(bones[bi2]?.name || '');
      /* 几何闸门（这件资产的头巾/兜帽后摆垂到肩背，只按距离会把那一片也放过）：
         · 头骨关节 0.20m 内的"脸"—— **不再看贴图颜色**，整块保留原色
           （否则眼窝、下巴这些偏暗的贴图像素会被判成"不是皮肤"，脸上留下蓝斑）；
         · 头骨关节 0.20~0.26m 且高于颈线—— 仍要颜色像皮肤（管头巾边缘）；
         · 颈线以下（兜帽后摆）一律染；
         · 手/指节 0.09m 内且颜色像皮肤。 */
      p.fromBufferAttribute(ps, i).applyMatrix4(toHolder);
      const jp = jointAt(bi);
      const d = p.distanceTo(jp);
      let force = false;
      if (head){
        /* 0.17m 这个半径只罩住"脸"（下巴以内）；再大就会把衣领/肩线也当成脸 */
        if (d <= 0.17 && p.y > jp.y - 0.10) force = true;
        else if (!(d <= 0.26 && p.y > jp.y + 0.02)){ nRejected++; continue; }
      } else if (!hand || d > 0.065){ nRejected++; continue; }
      const c = liverySamplePixel(sampleUV, uv, tex, data, W, H, i);   // 批六十八：原内联 samplePixel(i) 调用；箭头已原样抽去同文件私有 liverySamplePixel
      if (force){
        arr[i] = 1; nSkin++;
        /* 重映射只取脸的**前半球**（holder 局部 +z 是正面），后脑/头顶那圈头发不碰；
           眼白(sat 低)/瞳仁(mx 低)/眉毛(mx 低)也自然留在外面。
           ⚠️ y 还要卡在**下颌线以上**（头骨关节 −2cm）：这件资产的上胸/衣襟有一片
           被误绑到 Head 骨、贴图又是土黄米色 ⇒ 不卡 y 会把整片前襟重映射成"裸胸"。
           实测那片顶点都在 dy<−0.02，且第二根骨是 Neck；脸/下颌在 dy≥−0.02。 */
        if (!c ? (p.y - jp.y >= -0.02)
               : (skinPix(c) && p.z - jp.z > -0.02 && p.y - jp.y >= -0.02)){ toneArr[i] = 1; nTone++; }
        continue;
      }
      if (!c){ arr[i] = 1; nSkin++; if ((hand && !cloth2) || (!hand && p.y - jp.y >= -0.02)){ toneArr[i] = 1; nTone++; } continue; }
      if (c.hue < 0.095 && c.sat > 0.15 && c.mx > 0.38 && !cloth2){ arr[i] = 1; nSkin++; }
      /* 手：还要过"这块贴图确实像皮肤"——垂手时白布内衬/袖口也贴在腕骨边上，
         颜色是近白（sat 低），不挡就会把一块白布重映射成肉色。 */
      if (hand){ if (!cloth2 && skinPix(c)){ toneArr[i] = 1; nTone++; } }
      else if (skinPix(c) && p.z - jp.z > -0.02){ toneArr[i] = 1; nTone++; }
    }
    geo.setAttribute('aLivSkin', new THREE.BufferAttribute(arr, 1));
    geo.setAttribute('aLivTone', new THREE.BufferAttribute(toneArr, 1));
    console.log('[actor] 号衣掩膜 ' + o.name + '：' + nSkin + '/' + ps.count +
                ' 顶点保持原色（几何闸门挡掉 ' + nRejected + '），' + nTone + ' 顶点重映射肤色');
  });
}
/* 腰带：跟着 Hips 骨走（每帧只搬到骨骼的世界位置，朝向沿用人物 —— 腰带本来就是水平的）。
   尺寸按 GLB 体形实测（outputs/_diag/body-size.mjs，按 1.70m 归一）：
   腰围 x ±0.205、z ±0.185（那个 ±0.34 是**垂着的手臂**，不是腰）。 */
export function makeGroomBelt(holder, color){
  const g = new THREE.Group();
  g.name = 'actorBelt';
  const leather = new THREE.MeshStandardMaterial({ color: color === undefined ? 0x4A3324 : color, roughness: 0.74, metalness: 0.05 });
  leather.side = THREE.DoubleSide;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.206, 0.202, 0.070, 22, 1, true), leather);
  band.scale.set(1, 1, 0.92);              // 前后压扁：人体是扁的
  band.castShadow = false; band.receiveShadow = true;
  g.add(band);
  const brass = new THREE.MeshStandardMaterial({ color: 0xB08A46, roughness: 0.42, metalness: 0.55 });
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.056, 0.020), brass);
  buckle.position.set(0, 0, 0.192);
  buckle.castShadow = false; buckle.receiveShadow = true;
  g.add(buckle);
  g.traverse(o => { if (o.isMesh){ o.userData.noMerge = true; } });
  g.userData.noMerge = true;
  holder.add(g);
  return g;
}
export function updateGroomBelt(a){
  const b = a.belt, hb = a.bones['Hips'];
  if (!b || !hb) return;
  hb.getWorldPosition(_beltV);
  const dx = _beltV.x - a.holder.position.x, dz = _beltV.z - a.holder.position.z;
  const cy = Math.cos(-a.yaw), sy = Math.sin(-a.yaw);
  b.position.set(dx * cy + dz * sy, _beltV.y - a.holder.position.y + 0.075, -dx * sy + dz * cy);
}
const _beltV = new THREE.Vector3();

export function tintMaterial(m, tint){
  if (!m) return;
  m.color = new THREE.Color(tint);
  m.roughness = 0.92;
  m.metalness = 0.0;
  m.envMapIntensity = 0.20;
  m.needsUpdate = true;
}

export function addMadamFinery(holder, bones){
  const gold = new THREE.MeshStandardMaterial({ color:0xC39A52, roughness:0.42, metalness:0.62 });
  const rose = new THREE.MeshStandardMaterial({ color:0xB84C63, roughness:0.48, metalness:0.12 });
  const jade = new THREE.MeshStandardMaterial({ color:0x73978B, roughness:0.38, metalness:0.18 });
  const ornament = (name, bone, specs) => {
    if (!bone) return;
    const group = new THREE.Group(); group.name = name; group.userData.noMerge = true;
    for (const [geo, mat, pos, scale] of specs){
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...pos); mesh.scale.set(...scale);
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noMerge = true;
      group.add(mesh);
    }
    bone.add(group);
  };
  /* 夫人独有：髻侧金簪与胭脂花玉珠，胸前小花钿；女仆保留素净发式与衣襟。 */
  const pin = new THREE.CylinderGeometry(0.004, 0.004, 0.20, 6).rotateZ(Math.PI / 2);
  const pearl = new THREE.SphereGeometry(0.018, 10, 8);
  const petal = new THREE.SphereGeometry(0.024, 10, 8);
  ornament('madamHairpin', bones.Head, [
    [pin, gold, [0.09, 0.235, 0.015], [1, 1, 1]],
    [petal, rose, [0.09, 0.255, 0.045], [1.15, 0.86, 0.42]],
    [petal, rose, [0.12, 0.225, 0.045], [0.86, 1.15, 0.42]],
    [petal, rose, [0.06, 0.225, 0.045], [0.86, 1.15, 0.42]],
    [pearl, jade, [0.09, 0.225, 0.065], [0.70, 0.70, 0.58]],
  ]);
  ornament('madamBrooch', bones.Chest, [
    [petal, gold, [0, 0.11, 0.115], [1.0, 0.82, 0.34]],
    [petal, rose, [0, 0.11, 0.126], [0.64, 0.64, 0.28]],
    [pearl, jade, [0, 0.11, 0.137], [0.42, 0.42, 0.35]],
  ]);
  holder.updateMatrixWorld(true);
}

/* G6 接线：预载清单要求 src 里出现**字面 URL** 的 settleAsset 调用，
   写成 def.url 变量不算（probe/preload-manifest-sync 的正则只认字面量）。
   所以这里显式按 id 分派，别改成通用变量。 */
export function settleActor(def, ok, err){
  if (def.id === 'scholar') HOOKS.settleAsset?.('assets/fig-scholar.glb', ok, err);
  else if (def.id === 'qin') HOOKS.settleAsset?.('assets/fig-scholar.glb', ok, err);
  else if (def.id === 'lady') HOOKS.settleAsset?.('assets/fig-lady.glb', ok, err);
  else if (def.id === 'madam' || def.id === 'maid') HOOKS.settleAsset?.('assets/fig-lady.glb', ok, err);
  else if (def.id === 'laborer') HOOKS.settleAsset?.('assets/fig-laborer.glb', ok, err);
  else if (def.id === 'groom') HOOKS.settleAsset?.('assets/fig-laborer.glb', ok, err);
  else if (def.id === 'child1' || def.id === 'child2') HOOKS.settleAsset?.('assets/fig-child.glb', ok, err);
  else if (def.id === 'guest') HOOKS.settleAsset?.('assets/fig-guest.glb', ok, err);
}

/* 脚下那个面：马厩院子/台基不是地形（groundHeight 给 −0.05，院子面 0.10），
   而 buildActors 跑在马厩 deferBootFirst **之前** ⇒ 求值期打射线常常打空。
   所以"点一次、失败就下次再点"：命中即冻结，最多试 40 次（0.25s 一次 = 10s）。 */
const _rc = new THREE.Raycaster();
const _down = new THREE.Vector3(0, -1, 0);
const _hitP = new THREE.Vector3();
/* 命中数组复用（2026-11-24 · 第 5 批）：intersectObject 的第三参数给了就往里 push、排序后原样返回，
   结果与默认新数组相同；命中点本身仍是 three 内部 clone 的（不改 three）。两个采样函数互不嵌套。 */
const _rcHits = [];
function rcFloorHits(){ _rcHits.length = 0; return _rc.intersectObject(scene, true, _rcHits); }
/* 半透明 / 不写深度的材质不算踏面（原 `[mat]` 包数组 + some 闭包的无分配版，判据逐字相同） */
function floorMatSkip(m){ return !!(m && (m.transparent || m.opacity < 0.9 || m.depthWrite === false)); }
export function sampleFloor(x, z){
  _rc.set(_hitP.set(x, 3.0, z), _down);
  _rc.far = 6.0;
  for (const h of rcFloorHits()){
    if (!h.object.isMesh) continue;
    /* 跳过：人物 GLB（actor_*）、程序化替身（userData.poseName）、马（horseXxx） */
    let p = h.object, skip = false;
    while (p){
      if ((p.name && (p.name.startsWith('actor_') || /^horse/i.test(p.name))) ||
          (p.userData && p.userData.poseName)) { skip = true; break; }
      p = p.parent;
    }
    if (skip) continue;
    return h.point.y;
  }
  return null;
}

/* followFloor 专用：踏面取「一步之内能迈上去的最高面」，没有才回落成「离当前高度最近」。
   为什么不能沿用 sampleFloor 的"第一个命中"：射线从高处往下打，在树下先撞到的是树冠、
   在廊下先撞到的是檐口（2.5~2.95m），而人其实在地上走 —— 第一个命中会让
   "走到树荫底下"整个人突然抬高两米（低通 18/s，看起来就是弹一下）。

   ⚠️ 为什么也不能只用"最近"（S3 踩到，S2 时是够用的）：S2 只往**下**走
      （堂前 → 拱桥 → 廊道 → 门），"最近"天然连续；S3 反着往**上**走时它必然失效 ——
      廊道是架高的，人站在下面草地上：头顶 0.42m 有廊面、脚边 0.1m 有草，
      "最近"永远选草 ⇒ 整段从廊道底下、桥底下穿过去（实测 floorY 读到 −0.99 = 桥下地面）。
   窗口 [当前−0.60, 当前+0.42]：42cm 是普通台阶上限、60cm 是下台阶上限。
   ⚠️ 别把上界放大到 +0.8：廊下檐口、桥栏杆都在 1.5~1.8m，开大了人会"踩上屋顶"。 */
/* ── 踏面射线不给植被场交（2026-10-30 第 0 周热修）────────────────────────────
   原来 sampleFloorNear 对整棵场景树 intersectObject(scene, true)：竹林/柳叶是
   InstancedMesh，raycast 逐实例×逐三角形试，每个走路的演员每帧一条射线把整片
   植被全试一遍 —— 而高度窗口（±0.42/0.60）本来就不会选树冠，纯开销。
   修法：>100 实例的 InstancedMesh 一律不试（汀步/栏杆这类小实例场照常参与，
   不用枚举"哪些能踩"，零漏踩风险）。 */
export function sampleFloorNear(x, z, nearY, stepUp){
  if (FLOOR_GRID_ON) return sampleFloorNearFast(scene, x, z, nearY, stepUp);
  _rc.set(_hitP.set(x, 3.6, z), _down);
  _rc.far = 7.0;
  let hi = null, near = null, nd = Infinity;
  const upLim = nearY + (stepUp || 0.42), loLim = nearY - 0.60;
  for (const h of rcFloorHits()){
    if (!h.object.isMesh) continue;
    if (h.object.isInstancedMesh && h.object.count > 100) continue;   // 植被场，见上
    /* 排除人物 GLB（actor_*）、程序化替身（userData.poseName）、真马（horseXxx） */
    let p = h.object, skip = false;
    while (p){
      if ((p.name && (p.name.startsWith('actor_') || /^horse/i.test(p.name))) ||
          (p.userData && p.userData.poseName)) { skip = true; break; }
      p = p.parent;
    }
    if (skip) continue;
    /* 水面 / 任何半透明层不算踏面 —— 否则在桥边会"选中最接近的水面"、人踩在水上走 */
    const hm = h.object.material;
    if (Array.isArray(hm) ? hm.some(floorMatSkip) : floorMatSkip(hm)) continue;
    const y = h.point.y;
    if (y >= loLim && y <= upLim && (hi === null || y > hi)) hi = y;
    const d = Math.abs(y - nearY);
    if (d < nd){ nd = d; near = y; }
  }
  return hi !== null ? hi : near;
}

/* 马夫/车夫这件生成模型的皮肤归属有两类错误（2026-10-28 老黄截图红框）：
   ① 袖口有一大片布挂到拇指/食指尖，手指一扣就把整片布拉起 0.6m，读作"拎着衣摆"；
   ② 腰腹也有顶点挂到上臂/前臂，抬臂时衣身跟着走。
   不改 GLB 文件，只在加载时按"顶点到骨骼线段的距离"修正归属：
     · 手指远处的腰带/衣料 ⇒ 脊柱/髋（布料留在腰上，不跟拳头走）；
     · 手臂远处的躯干 ⇒ 脊柱/髋（衣身不再被手臂带走）。
   逐顶点只改 skinIndex/skinWeight 的索引，不动位置、UV、实例矩阵，也不消耗随机数。 */
export function repairLaborerSkin(inner){
  inner.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const geo = o.geometry, ps = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    if (!ps || !si || !sw) return;
    const bones = o.skeleton.bones;
    const holder = inner.parent || inner;
    const toHolder = actorMeshToHolder(inner, o);
    const worldToHolder = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    const hips = bones.findIndex(b => b.name === 'Hips'), spine = bones.findIndex(b => b.name === 'Spine');
    if (hips < 0 || spine < 0) return;
    const segs = new Map();
    const segmentFor = (bi) => {
      if (segs.has(bi)) return segs.get(bi);
      const b = bones[bi];
      let child = b.children.find(x => x.isBone);
      if (!child && b.name.endsWith('UpperArm')) child = bones.find(x => x.name === b.name.replace('UpperArm', 'LowerArm'));
      if (!child && b.name.endsWith('LowerArm')) child = bones.find(x => x.name === b.name.replace('LowerArm', 'Hand'));
      const a = b.getWorldPosition(new THREE.Vector3());
      let c;
      if (child) c = child.getWorldPosition(new THREE.Vector3());
      else {
        /* 指尖没有子骨：沿"父骨 → 本骨"方向补 3.5cm，别把它当成"距离无限大"
           （否则真正的拇指尖也会被误判成衣服）。 */
        const p = b.parent && b.parent.isBone ? b.parent.getWorldPosition(new THREE.Vector3()) : a.clone().add(new THREE.Vector3(0, -0.035, 0));
        c = a.clone().add(a.clone().sub(p).normalize().multiplyScalar(0.035));
      }
      a.applyMatrix4(worldToHolder); c.applyMatrix4(worldToHolder);
      const s = { a, c }; segs.set(bi, s); return s;
    };
    const distanceToSegment = (p, s) => {
      const ab = s.c.clone().sub(s.a), ap = p.clone().sub(s.a);
      const u = Math.max(0, Math.min(1, ap.dot(ab) / Math.max(1e-8, ab.lengthSq())));
      return p.distanceTo(s.a.clone().addScaledVector(ab, u));
    };
    let changed = 0;
    for (let i = 0; i < ps.count; i++){
      const p = new THREE.Vector3().fromBufferAttribute(ps, i).applyMatrix4(toHolder);
      if (p.y > 1.20) continue;
      for (let k = 0; k < 4; k++){
        const bi = si.getComponent(i, k), b = bones[bi], w = sw.getComponent(i, k);
        if (!b || w < 0.05) continue;
        const finger = /^(Left|Right)(Thumb|Index|Middle)/.test(b.name);
        const arm = /^(Left|Right)(UpperArm|LowerArm)$/.test(b.name);
        if (!finger && !arm) continue;
        const d = distanceToSegment(p, segmentFor(bi));
        let target = -1;
        if (finger && d > 0.055){
          /* 腰带垂带被绑到了指尖：转回躯干，否则抬手时一条白布跟着拳头走。 */
          target = p.y > 0.98 ? spine : hips;
        } else if (arm && d > 0.12){
          target = p.y > 0.98 ? spine : hips;
        }
        if (target >= 0 && target !== bi){ si.setComponent(i, k, target); changed++; }
      }
    }
    if (changed){ si.needsUpdate = true; o.skeleton.update(); }
  });
}
