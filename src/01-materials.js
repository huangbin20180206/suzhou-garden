// 01-materials: from index.html inline 131..1020
import { THREE } from '../vendor.js';
import { CFG, mulberry32, registry, BOOT, bootMark } from './00-config.js';
/* ══════════════════════════════════════════════════════════════
   1 · 材质库（命名角色，全局复用）
   ══════════════════════════════════════════════════════════════ */
import { makeRoofTileTex, makePavingTex, makeGroundTex, makeDuckWakeTex, makePondBedTex, makePlaqueTex, makePlaqueMaterial, makeBlueWhiteTex, makePalaceSilkTex, makeLampGlowTex, makeSteleTex, makeLotusPetalTex, makeInkWashTex, makeGoBoardTex, makeRockHoleTex, rockHoleTex, rockNormalTex, makeWaterNormalTex, roofTileTex, pavingTex, makeNormalMapFrom, roofNormalTex, pavingNormalTex, groundTex, waterNormalTex, makeWillowCurtainTex, makePeachPetalTex, makePlumPetalTex, makePlumBarkTex } from './01b-textures.js';
export { makeRoofTileTex, makePavingTex, makeGroundTex, makeDuckWakeTex, makePondBedTex, makePlaqueTex, makePlaqueMaterial, makeSteleTex, makeInkWashTex, makeGoBoardTex, makeRockHoleTex, rockHoleTex, rockNormalTex, makeWaterNormalTex, roofTileTex, pavingTex, makeNormalMapFrom, roofNormalTex, pavingNormalTex, groundTex, waterNormalTex, makeWillowCurtainTex, makePeachPetalTex, makePlumPetalTex };   // 先 import 再 export：别写成 export { X } from …（探针 import-audit 会误报"用到 X 但没 import"）
export const WATER_REFLECT_SHADER = {
  uniforms: {
    color:         { value: null },       // Reflector 会用 options.color 覆盖
    tDiffuse:      { value: null },       // 反射贴图
    textureMatrix: { value: null },
    tNormal:       { value: waterNormalTex },
    uTime:         { value: 0 },
    uCenter:       { value: new THREE.Vector2(0, 3.0) },   // 池心（世界 XZ）
    uPondAx:       { value: 15.7 },                         // 近似椭圆池形
    uPondAz:       { value: 9.4 },
    uAbsorb:       { value: new THREE.Vector3(0.72, 0.30, 0.24) },  // 红先被吸收 → 深水偏青（2026-10-28 全档下调：深水区不再黑成沥青）
    uShallow:      { value: 0.95 },
    uDeep:         { value: 1.58 },   // 2026-10-28：1.80→1.58，深水光程缩短 ⇒ 中心区透得出池底
    uSkyTop:       { value: new THREE.Color(0xA8BDD4) },   // 低档位用：天空三停近似反射
    uSkyMid:       { value: new THREE.Color(0xBFD2E6) },
    uSkyHorizon:   { value: new THREE.Color(0xE6E2D8) },
    uReflMix:      { value: 1.0 },                          // 1=真实平面反射，0=天空近似
    /* 空气含水量蒙在倒影上（2026-11-24 · 批次 2 · B，12a aerialFromHumidity().reflHaze）：薄雾 / 暴雨里倒影
       往地平线色压一层、对比收窄。晴 / 雨后 / 雪 / 雪霁恒 0 ⇒ 下面 mix(..., 0.0) 逐位等于原式。 */
    uReflHaze:     { value: 0.0 },
    uRain:         { value: 0.0 },                          // 降雨强度（0=不改变水面）
    /* 月（2026-09-19）：镜面方向命中月亮 → 池面拉出一条随波纹抖动的光带。
       平面反射贴图分辨率有限 + 菲涅尔会把月轮压得很淡，单靠镜像渲不出"池心那道月光"，
       所以显式补一条（物理上就是粗糙水面把月亮摊成一条竖直光带）。 */
    uMoonDir:      { value: new THREE.Vector3(0, 1, 0) },
    uMoonVis:      { value: 0.0 },
    uMoonColor:    { value: new THREE.Color(0xF4F7FF) },
    /* 晴午太阳波光（2026-09-21）：与月光带同构 —— 视线经波纹法线反射，命中太阳就打
       一串高光；太阳更小而亮 → 指数收得更紧。uSunVis 只在"接近正午 × 晴天"时非 0
       （晨昏/阴雨雪/夜=0），见 applyEnv。常亮则白天水面总是白刺一片。 */
    uSunDir:       { value: new THREE.Vector3(0, 1, 0) },
    uSunVis:       { value: 0.0 },
    /* 池底焦散门（2026-11-23 拆出）：9d67ccc 给 uSunVis 加了晨暮低档 0.35 后，焦散跟着在晨暮开 ——
       焦散单独吃"只取正午段"的门（12a waterSunGates().caustic），波光仍吃 uSunVis。 */
    uCausticVis:   { value: 0.0 },
    uSunColor:     { value: new THREE.Color(0xFFF6E2) },
    /* 水面真折射（P2-5）：水面下另是一张「俯视的池底」贴图 —— 由一架只看水下层的
       正交相机单独渲出来（见 05-water 的折射段），水面再按波纹把采样 UV 掰弯后取它。
       ⚠️ uRefractOn=0 时下面整段折射逻辑被 if 跳过，与本功能加入之前逐字相同。 */
    uRefract:      { value: null },
    uRefractOn:    { value: 0.0 },
    uPondMin:      { value: new THREE.Vector2(-16.4, -6.8) },   // 折射贴图覆盖的世界 XZ 包围盒
    uPondSize:     { value: new THREE.Vector2(32.2, 19.6) },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorld;
    void main(){
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform float uTime;
    uniform vec2  uCenter;
    uniform float uPondAx, uPondAz, uShallow, uDeep;
    uniform vec3  uAbsorb;
    uniform vec3  uSkyTop, uSkyMid, uSkyHorizon;
    uniform float uReflMix;
    uniform float uReflHaze;
    uniform float uRain;
    uniform vec3  uMoonDir, uMoonColor;
    uniform float uMoonVis;
    uniform vec3  uSunDir, uSunColor;
    uniform float uSunVis, uCausticVis;
    uniform sampler2D uRefract;
    uniform float uRefractOn;
    uniform vec2  uPondMin, uPondSize;
    varying vec4 vUv;
    varying vec3 vWorld;
    void main(){
      vec3 nrm = texture2D(tNormal, vWorld.xz * 0.055 + vec2(uTime * 0.013, uTime * 0.009)).xyz * 2.0 - 1.0;
      /* 雨点打水：只靠几十个涟漪环是看不出"整片池子在挨雨"的。
         这里给法线叠一层高频扰动（靠时间推进 + 两套不同频率的缩放），
         池面会整片细碎地闪动起来 —— 这才是大雨落在水上的样子。 */
      if (uRain > 0.001){
        vec3 rp1 = texture2D(tNormal, vWorld.xz * 0.55 + vec2(uTime * 0.30, -uTime * 0.23)).xyz * 2.0 - 1.0;
        vec3 rp2 = texture2D(tNormal, vWorld.xz * 0.92 - vec2(uTime * 0.41, uTime * 0.34)).xyz * 2.0 - 1.0;
        nrm.xz += (rp1.xz + rp2.xz) * (0.42 * uRain);
      }
      /* 法线纵向分量 0.86→0.78：水面再"活"一点，波纹把远岸那条反射亮带掰碎，
         否则低档位假反射在远池糊成一整条均匀奶白带（2026-09-21 走查 F1）。 */
      nrm = normalize(vec3(nrm.x * 0.62, 0.78, nrm.y * 0.62));
      vec3 V = normalize(cameraPosition - vWorld);
      /* 菲涅尔改为 Schlick 近似（2026-09-25）：F = F0 + (1 - F0)·(1 - cosθ)^5。
         旧式 pow(1-cos, 2.6) 指数偏小 ⇒ 中等入射角就迅速逼近上限，
         近岸与远岸的反射差别被压平（俯视时也"泛白"）。
         Schlick 的五次方让反射集中在**掠射角**：正上方俯视约 0.02（看清水底），
         平视掠射升到上限，物理与观感都对。
         F0 = 0.02（水对空气），上限 0.68 保留：园林池水不是镜子，
         掠射时也只反射六七成天光，否则低档位的假天空会把远半池盖成一片灰白。
         ⚠️ 这段是 GLSL、位于 JS 模板字符串内：注释里**不能出现反引号**，否则字符串提前结束。 */
      float cosI = clamp(dot(V, nrm), 0.0, 1.0);
      float fres = clamp(0.02 + 0.98 * pow(1.0 - cosI, 5.0), 0.0, 0.68);
      /* 水面折射：原来只是把反射采样偏移一个固定量（0.045），
         那只做出"水在晃"，做不出"透过水看到的池底被水面掰弯"。
         折射的强弱本质取决于**视线与水面的夹角**：越接近斜掠越明显。
         这里按 1-cos(入射角) 收紧偏移量 —— 低头俯视时几乎不变形（看得清池底），
         平视池面时明显变形（水下扭曲）。偏移量压着 0.11 以内，
         避免把反射拉花成一片糊。 */
      vec4 uv = vUv;
      uv.xy += nrm.xz * uv.w * (0.045 + 0.065 * (1.0 - cosI));
      /* ⚠️ texture2DProj 内部做的是 xy / w，w 在"反射平面附近"理论上会跨过 0。
         这里夹一下是**预防性**的（w 正常时与原式逐位相同）；2026-10-31 实测那次
         整页黑屏的真凶不是这一行（见下面 gl_FragColor 前的兜底注释）。 */
      vec3 refl = texture2DProj(tDiffuse, vec4(uv.xy, 0.0, max(uv.w, 1e-4))).rgb;
      /* 低档位（核显）不走真实平面反射：Reflector 每帧要把整个场景再渲一遍，
         实测核显上关掉它 33fps → 59fps。这里用天空双色按视线方向近似反射 ——
         水面仍有法线扰动、菲涅尔与水深吸收，只是反射来自天空而非镜像渲染。 */
      /* 低档位假反射（核显不开平面反射）：
         旧值 horizon*0.74 / top*0.88 实测在正午把远半池染成 RGB≈(180,185,180) 的
         奶白"毛玻璃"——真实池水哪怕映着天光，也先被水体自身吸收成深青灰，且池北
         半边映的是建筑/树（暗），不是整片天。压到 0.40/0.52 并混入水色，
         掠射时读起来是"暗下去的天光倒影"而不是白板（2026-09-21 走查 F1）。 */
      /* 三停与天空球同源（F4）：反射光从地平线到天顶也过中腰色，
         暮色里橙/蓝不再在池面上减出紫脏色。 */
      float upv = clamp(-V.y, 0.0, 1.0);
      vec3 fakeH = uSkyHorizon * 0.40 + color * 0.22;
      vec3 fakeM = uSkyMid     * 0.46 + color * 0.19;
      vec3 fakeT = uSkyTop     * 0.52 + color * 0.16;
      vec3 skyFake = mix(fakeH, fakeM, smoothstep(0.0, 0.45, upv));
      skyFake = mix(skyFake, fakeT, smoothstep(0.40, 1.0, upv));
      refl = mix(skyFake, refl, uReflMix);
      /* 湿空气里的倒影：远处物体先被水汽蒙成天光色，倒影对比随之收窄（0.55 = 倒影本身比天暗那一档，同上 fakeH 的口径）。 */
      refl = mix(refl, uSkyHorizon * 0.55, uReflHaze);

      // 水体吸收：水柱越厚、视线越斜 → 光程越长 → 越不透明、越偏青。
      // 这一步是「看得见水下」与「深不见底」的分界；靠一个固定 alpha 是做不出来的。
      vec2 lp = vWorld.xz - uCenter;
      float pu = length(vec2(lp.x / uPondAx, lp.y / uPondAz));
      float depth = uShallow + (uDeep - uShallow) * sqrt(max(0.0, 1.0 - pu * pu));
      /* ⚠️ 这里原来是 clamp(dot(-V, up), 0.10, 1.0) —— **符号反了**。
         V 是"从水面指向相机"，俯视时 V≈+y，dot(-V,up) = −1 → 被 clamp 到 0.10；
         斜掠时 dot(-V,up)≈0 → 也被 clamp 到 0.10。也就是说**任何视角 cosT 都等于 0.10**，
         光程 depth/0.1 = 18 倍 → 吸收项 exp(−0.38×18) ≈ 0 → alpha 顶到 0.92~0.97，
         池面永远不透明，只剩固定的 base color(0x1C2E29) —— 看起来就是一块黑板。
         实测（正俯视取像素）：池水 RGB ≈ (30,48,46)，与 base color 几乎一致，池底完全没透出来。
         物理上光程 = depth / |cos(视线与法线夹角)|，所以取绝对值。 */
      float cosT = clamp(abs(dot(V, vec3(0.0, 1.0, 0.0))), 0.10, 1.0);
      vec3 absorb = exp(-uAbsorb * (depth / cosT));
      float body = clamp(1.0 - absorb.g, 0.06, 0.92);

      /* 真折射（P2-5）：采样一张「从水面上方俯视渲出来的池底」，采样点被波纹法线
         掰弯 —— 这才是"透过水面看到水底在晃"，而不是把反射图平移一下装样子。
         ⚠️ 贴图坐标与世界 XZ 是**几何对齐**（折射相机正交朝下、up 朝 +z，
            所以贴图 u 反着世界 x、v 正着世界 z），不靠投影矩阵算。
         偏移量随视角倾斜放大（cosI 越小 = 越斜 = 扭曲越大），与上面反射那行同源；
         量级压在 ~0.4m 以内，否则池底被拉花成一片糊。 */
      vec3 under = color;
      if (uRefractOn > 0.5){
        vec2 ruv = vec2(uPondMin.x + uPondSize.x - vWorld.x, vWorld.z - uPondMin.y) / uPondSize;
        ruv += nrm.xz * (0.004 + 0.020 * (1.0 - cosI));
        under = texture2D(uRefract, clamp(ruv, 0.002, 0.998)).rgb;
        under *= (0.62 + 0.42 * absorb);   // 水深吸收同样压一遍池底：光程越长越暗、越偏青
                                           // （2026-10-28：下限 0.45→0.62 —— 旧值把池底压到
                                           //  原亮度一半以下，浅水区也黑成"墨绿沥青"）
        /* ── 池底焦散（2026-11-21 · 美术批次 #5）─────────────────────────────
           真实浅水池最有辨识度的特征：阳光被水面波纹聚焦/散焦，池底晃出网状明暗。
           旧版池底是纯静态贴图，"活"全靠折射 UV 掰弯 —— 但掰弯只挪像素，不改明暗，
           读久了就是"池底在水里晃但没被照亮"。
           做法：同一张 waterNormalTex 在折射坐标系上再采两次（不同尺度/速度），
           把两次的亮度相乘 —— 法线纹理的波峰相遇处亮、波谷暗，天然就是焦散网的形状；
           再被 nrm.xz 偏移跟池底一起晃。**零新资源零新 uniform**：
             · 强度门 = uCausticVis（白天 × 接近正午 × 晴天，12-env 已算好；2026-11-23 起与
               波光的 uSunVis 分开 —— 后者有晨暮低档）—— 焦散本来
               就是"太阳几乎在头顶 + 无云"时的现象，晨/暮/阴/雨/夜自动归零；
             · 空间衰减 = body（水体不透明的深水区看不见池底，焦散一并没入）。
           幅度 0.30 上限：高于此浅水区会越过 bloom 阈值打花（月轮 0.90 的老教训）。 */
        float c1 = texture2D(tNormal, ruv * 9.0  + vec2(uTime * 0.021,  uTime * 0.017)).g;
        float c2 = texture2D(tNormal, ruv * 13.0 - vec2(uTime * 0.013,  uTime * 0.024)).g;
        float caustic = (c1 * c2 * 4.0 - 1.0);
        under += vec3(0.96, 0.94, 0.86) * max(caustic, 0.0) * 0.30 * uCausticVis * body;
      }
      vec3 base = mix(color, under, uRefractOn * body);

      vec3 col = mix(base, refl, fres);
      /* 月光带：R 是视线经波纹法线反射后的方向，命中月亮就在该点加上高光。
         两个指数项分工：pow(...,110) 是**镜面像**那一小团（波纹把它抖碎成一片闪点），
         pow(...,16) 是向外扩散的整条光带 —— 真实池面看月亮就是"近处一团碎银、远处拖成一条"。
         ⚠️ 只加不替：平面反射里本来也有月亮（sky 在镜像渲染里），这里是补强不是替换，
         uReflMix=0 的低档位（没有真实反射）也能看到月光。 */
      if (uMoonVis > 0.001){
        vec3 R = reflect(-V, nrm);
        float ms = max(dot(normalize(R), normalize(uMoonDir)), 0.0);
        float glit = pow(ms, 110.0) * 0.95 + pow(ms, 16.0) * 0.11;
        col += uMoonColor * glit * uMoonVis * (0.40 + 0.60 * fres);
      }
      /* 晴午太阳波光：与月光带同构 —— 视线经波纹法线反射，命中太阳就打一串闪点。
         太阳比月亮更小、更亮、更锐 → 指数收得比月光紧（220 vs 110），且只加不替
         （平面反射里的日轮是另一回事）。uSunVis 由 applyEnv 每帧写，
         只在「接近正午 × 晴天」非 0，晨昏/阴雨雪/夜都是 0，不会白天白刺一片。 */
      if (uSunVis > 0.001){
        vec3 R = reflect(-V, nrm);
        float ss = max(dot(normalize(R), normalize(uSunDir)), 0.0);
        float glit = pow(ss, 220.0) * 1.85 + pow(ss, 24.0) * 0.18;
        col += uSunColor * glit * uSunVis * (0.30 + 0.70 * fres);
      }
      /* 折射开着时水面要更"盖得住"：池底已经被采进贴图里了，再让 framebuffer 里
         那张**没被掰弯的**锐利池底透 30% 出来，等于一份清晰叠一份扭曲，看起来是重影。 */
      float alpha = mix(mix(body, 0.94, uRefractOn), 0.97, fres);
      /* ══════════════════════════════════════════════════════════════════════
         「?tier=high 整页黑屏」的边界兜底（2026-10-31 实测定案，代价为零）
         ── 现象 ── index.html?tier=high 整页几乎全黑，只剩最右一条 111px 有画面；
                     tier=low / mid 正常。
         ── 证据链（outputs/_diag/tier-high-strip-cause*.mjs，逐轮对照） ──
           ① 逐 pass 手工复演 composer：轮到最后那次「泛光加色合成」时，读缓冲
              从整幅（0..1749）塌成右带（1639..1749）；关掉泛光 pass 或把它改成
              写另一张缓冲即恢复。
           ② 泛光内部：bright 输出只有 ~3 个坏 texel，经 5 级模糊扩散后
              mip4 60% 坏、mip0 93.6% 坏 ⇒ 加色合成把整张读缓冲抹成 NaN，
              Output 把 NaN 渲成透明黑（画面上就是"全黑"）。
           ③ 源头不在后处理：场景渲染本身全幅只有 9~14 个非有限像素；
              逐图层隐藏对照，只有隐藏 waterSurface 才归零。
              关 uReflMix / uRefractOn 都不减少 ⇒ 不是水面自己的算式。
           ④ 真正的来源是**反射贴图**：Reflector 渲出的 1024² 里约 5 个坏 texel，
              水面把它采进来 ⇒ 水面像素变 NaN ⇒ 上面那条扩散链。
         ── 为什么在这里兜底而不是继续往上游挖 ──
            水面是这张反射贴图的**唯一消费者**；非有限值无论来自镜像渲染里的哪一件
            物件，都只能经这里进入主画面。兜底只改坏像素（正常像素逐位不变），
            退路用的是本来就已经算好的天空近似反射，所以观感不会突兀。
            ⚠️ 上游那 5 个坏 texel 仍未定位（它们不单独显示、只污染反射图）——
               属于"镜像视角才出现"的缺陷，记在交接文档里继续查。
         ══════════════════════════════════════════════════════════════════════ */
      if (!(col.r == col.r) || !(col.g == col.g) || !(col.b == col.b) ||
          col.r > 6.0e4 || col.g > 6.0e4 || col.b > 6.0e4) col = skyFake;
      gl_FragColor = vec4(col, alpha);
    }`,
};
export let waterSurface = null;
export function setWaterSurface(v){ waterSurface = v; }
export function getWaterSurface(){ return waterSurface; }
/* 辅助 pass（GTAO 的法线/深度）期间：不刷新平面反射、不重渲阴影 —— 见 GTAO wrapper 处的说明 */
export let auxPass = false;
export function setAuxPass(v){ auxPass = v; }
export function getAuxPass(){ return auxPass; }
/* 辅助 pass（GTAO 的法线/深度）期间需要**整体隐藏**的对象名单（GTAO wrapper 逐帧存/还原 visible）。
   aoSkipped 只遍历 world 且只认材质身份；挂在相机下的镜头粒子（镜前雨帘/雪粒）
   不在 world 里、材质也不在 AO_SKIP_MATS 里 —— 它们若进法线 pass，会被 override
   材质画成一批贴镜头的纯色方块污染 AO。制造者把对象 push 进这里即可。 */
export const AUX_PASS_HIDDEN = [];

/* ══════════════════════════════════════════════════════════════
   高度雾 uniform 登记表（2026-09-26）
   ══════════════════════════════════════════════════════════════
   为什么**不是**把 scene.fog 调浓（这条已被项目证伪过两次，别再走一遍）：
     FogExp2 是**均匀介质**，没有上边界。实测 density 0.0052 时整条 3~10m 近景带
     的雾占比只有 0.02%→0.27%（<0.3/255），近景在数值上就是"干的"；而要让它
     在 10m 处到 5% 就得 density=0.0226（4.4×），那时 80m 远山 96%、176m 100% ——
     2026-09-19 mist 预设的 fogMul 正是为此从 4.4 一路退回 1.3（见 06-vegetation.js 顶部）。
     结论：**近景要浓**与**远景不能糊**在 Exp2 里是同一个自由度的两个互斥目标。
   高度雾是唯一能给"浓度"一个**上边界**的形态：贴水面/地面那一层浓，柱顶与远山不受影响。
   ⚠️ 与 scene.fog **并存、不替换** —— 远处的大气透视仍由 Exp2 负责（mist-guard 守的就是它），
      本层只负责 10~30m 的近中景分层。
   ⚠️ uniform 放本模块而不是 10-post：ShaderPass 会 clone uniforms，写模板是写给一份没人用的
      对象（GradeShader 处踩过这个坑）⇒ 集中登记在这里、10-post import 它再把指针接回去。
   ⚠️ uColor **不在这条同步链上**：12-env/11-loop 只刷 scene.fog.color 与 MIST.uColor，
      不会碰 HFOG。所以 10-post 的 render wrapper 每帧从 scene.fog.color 抄一份 ——
      scene.fog.color 就是那条链的**权威出口**。（这里曾写"刷新的地方在已有同步链上"，
      那是错的：后果是夜里高度雾仍用白天的雾色，而近中景恰恰是夜里最需要层次的地方。） */
export const HFOG = {
  uColor:     { value: new THREE.Color(CFG.fog.color) },
  /* 贴地浓、离地渐隐的两个高度（米）。上沿 2.6m 是量出来的：实测中近景（3~25m）里
     ≤2m 的像素占 26%（pavilion 视角）~69%（hero 视角），上沿压到 2.6~3m 才吃得下
     pavilion 视角的中景。 */
  uTop:       { value: 2.6 },
  /* 沿视线的积分步数：越大越平滑也越贵。8 步在 944×590 上够用（见 10-post 的降级说明）。 */
  uSteps:     { value: 8 },
  /* 浓度总闸。⚠️ **近景上限是硬约束**：6d07a9c「近景水面清透」要求 3~10m 总衰减
     ≤5%（≈12.8/255），实测当前水位 0.67/255。所以 2026-09-26 加浓度时**没有乘这个总闸** ——
     乘它会把近景按同比例一起放大（暮/夜的下带当时已是 2.5~3.06，×3 就是 7~9，直接破预算）。
     加浓度的旋钮是 uFarGain（只管 10~30m 段），uNearGain 继续锁死。 */
  uDensity:   { value: 0.030 },
  uNearGain:  { value: 0.20 },   // 0~10m 段系数（刻意压低，保护刚做出来的清透）—— 不动
  /* 10~30m 段系数："层次"真正起作用的地方。第一版给 1.0 时全图差只有 0.11~1.06/255、
     两张并排图肉眼看不出（门禁 21/21 全绿但观感没达标 —— 指标达标 ≠ 看得出），
     故提到 3.0：只放大中景，近景一分不动。 */
  uFarGain:   { value: 3.00 },
  uFarEnd:    { value: 30.0 },
};
/* 档位降级：核显（GPU_TIER low）跳过高成本的 16 步档，统一走 8 步。
   写在 uniform 里而不是 10-post 的 if 里，是为了让门禁能直接断言"步数与档位相符"。 */
export function setHFogQuality(steps){ HFOG.uSteps.value = steps; }
/* 启动分段计时的实现已上移到 00-config.js —— 必须比本文件的贴图段更早。
   这里只做转出，index.html 的 `from './src/01-materials.js'` 导入路径不变。 */
export { BOOT, bootMark };

/* 季节色调登记表 —— 材质在**创建时**就登记，这样克隆体（如地面的 MAT.grass.clone()）
   也能拿到季节注入；否则最大的一块可见面（草地）会完全不受季节影响。 */
export const SEASON_TINT_REGISTRY = [];
export function registerSeasonTint(mat, key){ SEASON_TINT_REGISTRY.push([mat, key]); return mat; }

/* ── 远山专用材质（2026-09-21 走查 F6 二轮；2026-09-30 三轮重做）──────────────
   F6 一轮把锯齿折线换成高斯峰轮廓，但平涂色块与天空之间仍是一条硬切线，
   于是加了"山脊溶进雾色"的垂直渐变。**2026-09-30 实测发现那一版的渐变方向反了**：
   旧式 `mix(uColor, fogColor, uTopFade * h)` 而 h 随高度增大 ⇒ 越到峰顶越白。
   可现实里近地气厚水汽多、峰顶出雾颜色最实 —— 方向反了正好把最该有对比的
   脊线化掉。正午抬头实测：山 198.7 / 紧邻天空 218.2，**只差 19.5**，
   四层又被距离雾洗掉 15%~57%、不透明度只有 0.45~0.72 ⇒ 相邻层亮度差
   0.56~4.14、层内标准差 2.5~8.2。四张近乎同色的剪纸 + 一片素色天 = "没画完的背景板"。

   三轮修法（三件事都做，缺一件都还是剪纸）：
     ① **谷底沉雾、脊线留实**（uHaze，方向纠正）：山脚按近地气厚溶进雾色，
        往上在 0~0.62 高度内线性收回，峰顶拿到 100% 山色 ⇒ 脊线自己就咬得住天。
        代价：山脚比峰顶白。这正是真实远山的样子，也是江南景最标志性的那层"山腰云带"。
     ② **层内明暗**（uRelief + 绕园一周连续的噪声）：竖向拉长的 value noise
        读作阳坡/阴坡的沟壑，不再是平涂。坐标用 (cosθ, sinθ) 而不是 atan 本身 ——
        直接对 atan 取噪声会在正南/正北留一条竖直接缝，绕园时会看见。
     ③ **层间拉开**：靠不透明度与底色（见 MAT 里的四行），不靠"溶进雾色"。

   接口刻意伪装成 BasicMaterial：暴露可写的 .color 与 userData.baseColor，
   applyEnv 那段「山色跟天光压暗」的代码零改动。渐变直接用 three 每帧
   刷新的 fogColor uniform（雾色随时段自动变：夜里深蓝、暮色暖灰）。
   ⚠️ ShaderMaterial 开 fog:true 时，uniforms 里**必须自带 fogColor/fogDensity**：
   refreshFogUniforms 会直接 uniforms.fogColor.value.copy(...)，缺了就在暖机
   首帧抛 undefined.value（2026-09-21 实测暖机回退）。 */
export function makeDistantMat(hex, opacity, haze, relief, freqPerM, opts = {}){
  /* opts.map（2026-09-22 加，为当时的"柱状树林"做的可裁剪剪影）：可选的 alpha 裁形贴图。
     传了就在 fragment 里按 alpha<0.5 裁形。
     ⚠️ 2026-09-23："柱状树林"整层已删除，**现在没有任何调用点传 opts** ——
        四层远山脊不传 opts → `${opts.map ? … : ''}` 展开为空串，那段分支是死代码。
        这个能力本身留着（通用、零成本），但别误以为还有谁在用。 */
  const uniforms = {
    uColor:     { value: new THREE.Color(hex) },
    uOpacity:   { value: opacity },
    uHaze:      { value: haze },
    uRelief:    { value: relief },
    uFreqPerM:  { value: freqPerM },
    fogColor:   { value: new THREE.Color(CFG.fog.color) },
    fogDensity: { value: CFG.fog.density },
    ...(opts.map ? { uMap: { value: opts.map } } : {}),
  };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, fog:true,
    vertexShader:`
      varying vec2 vHillUv;
      varying vec3 vWPos;
      #include <fog_pars_vertex>
      void main(){
        vHillUv = uv;
        /* 卡片已被 mergeStatics 烘成世界坐标（modelMatrix 是单位阵），
           但仍走 modelMatrix 正规写法：将来若给远山组加个整体位移也不会错。 */
        vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uHaze;
      uniform float uRelief;
      uniform float uFreqPerM;
      ${opts.map ? 'uniform sampler2D uMap;' : ''}
      varying vec2 vHillUv;
      varying vec3 vWPos;
      #include <fog_pars_fragment>

      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float vn(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
                   mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      void main(){
        ${opts.map ? 'if (texture2D(uMap, vHillUv).a < 0.5) discard;' : ''}
        /* ① 谷底沉雾、脊线留实（方向纠正，见文件头）。0.55 是 2026-11-05 定的：
           参考水墨远山效果图加厚"山脚云带"——低于它山脚溶雾的区间从 0.62 收到 0.55，
           云带升高变厚，山读作"从云里长出来"；峰顶照旧拿到 100% 山色。 */
        float hz = uHaze * (1.0 - smoothstep(0.0, 0.55, vHillUv.y));
        vec3 col = mix(uColor, fogColor, hz);

        /* ② 层内明暗：三倍频噪声读作沟壑；山脚权重低（那里本来就白），山腰权重高
           —— 正好是真实远山"谷白腰暗脊实"的分布。

           ⚠️ **噪声坐标必须按"角分辨率"给，不能用固定的世界尺度**（第二轮实测踩到）：
           四层卡片半径 78/104/138/176m，而卡片自身宽度 w 是 26~54m 的**绝对米数**，
           与半径无关 ⇒ 远层的卡片在**角度上**只跨了近层的 1/2~1/3。
           第一版把 (cosθ,sinθ) 乘固定系数 8.0，等于"每弧度 8 个噪声周期"，
           远层卡片横跨的周期数就少 2~3 倍 ⇒ 一张卡片里噪声几乎是常数
           （决定性证据：把 uRelief 从 0.62 拉到 **3.0**，远层标准差只从 3.11 动到 2.62，
           近层却从 23.5 动到 26.6 —— 远层对 relief 几乎无响应 = 噪声没在变）。
           修法：噪声频率正比于半径（uFreqPerM = k / r），让每层卡片横跨**同样多的
           噪声周期** ⇒ 屏幕上的"每像素明暗变化量"四层一致，层内明暗才拉得平。 */
        float ang = atan(vWPos.z, vWPos.x);
        float r = max(length(vWPos.xz), 1.0);
        /* 沿卡片自身的水平方向取弧长（w 由 UV.x 归一化 ⇒ 乘 w 才是米），
           竖向用世界高度。两者都换算成"每米多少个噪声周期"。 */
        vec2 q = vec2(cos(ang), sin(ang)) * (r * uFreqPerM) + vec2(0.0, vWPos.y * uFreqPerM * 0.28);
        float n = vn(q) * 0.60 + vn(q * 2.7 + 11.3) * 0.27 + vn(q * 6.1 + 41.7) * 0.13;
        col *= 1.0 + (n - 0.5) * uRelief * (0.40 + 0.60 * smoothstep(0.0, 0.45, vHillUv.y));

        gl_FragColor = vec4(col, uOpacity);
        #include <fog_fragment>
      }`,
  });
  m.color = uniforms.uColor.value;            // 伪装 BasicMaterial 的 .color 接口
  return m;
}

/* ⚠️ 2026-09-23：原 makeTreeSilhouetteTex()（"柱状树林"的树形剪影 alpha 贴图）**已随该层
   一并删除** —— 它唯一的使用者是 MAT.distantTree，而那一层因"堂前池面那棵不知名的白色
   树形剪影"被整层下线（来龙去脉见 07-ground.js 的 makeDistantHills 顶部说明）。
   留这条注记是为了让后来者知道它是**故意删掉的**，不是漏删。 */

/* 卷轴画心（MAT.scrollArtCool / scrollArtWarm）共用的一张水墨底纹。
   ⚠️ 必须传**私有**随机流：本调用是模块级的，哪怕只多抽一次全局 rr()，其后所有抽样
   （含延迟批的柳/竹/立峰/桃）都会整体前移 ⇒ 全园布局漂且不报错（layout-fingerprint 报警）。 */
const _inkTex = makeInkWashTex(mulberry32(20261006));

const LAMP_GLOW_TEX = makeLampGlowTex();
/* polish8c 堂内暖光：04 建堂时把室内点光源登记到这里，12-env 按 fx.hallWarm 驱动（避免 12-env 反向 import 04）。 */
export const HALL_GLOW = { light: null, base: 9.0 };
export const MAT = {
  // —— 建筑 ——
  wall:     new THREE.MeshStandardMaterial({ color:0xE2DCCF, roughness:0.95, metalness:0.0,  envMapIntensity:0.35 }),   // 纸筋石灰（polish8：略回暖，冷灰白读作"新刷乳胶漆"）
  wallCap:  new THREE.MeshStandardMaterial({ map:roofTileTex, normalMap:roofNormalTex, normalScale:new THREE.Vector2(0.9,0.9), color:0x6C7783, roughness:0.72, metalness:0.06, envMapIntensity:0.7 }),
  roof:     new THREE.MeshStandardMaterial({ map:roofTileTex, normalMap:roofNormalTex, normalScale:new THREE.Vector2(1.1,1.1), color:0x8B95A1, roughness:0.66, metalness:0.08, envMapIntensity:0.85, side:THREE.DoubleSide }),
  /* 主堂黛瓦（2026-11-22 · 美术批次 #9）：全园原一色 8B95A1 ⇒ 主堂与游廊/马厩/亭
     不分主次。真园子里瓦色深浅就是等级语言（正厅最深）。此材质只给**主堂坡顶**：
     其余建筑维持 MAT.roof。⚠️ SNOW_FLAT（12-env 积雪表）按材质身份认"整片盖雪"
     —— 本材质也要登记 1.0，否则主堂屋面雪回斑驳版（老黄拍过'霉斑'）。
     0x5F6B79 ≈ 原色明度 × 0.68：黛意出来了，夜里仍读得出是瓦不是墨。 */
  roofHall: new THREE.MeshStandardMaterial({ map:roofTileTex, normalMap:roofNormalTex, normalScale:new THREE.Vector2(1.1,1.1), color:0x5F6B79, roughness:0.66, metalness:0.08, envMapIntensity:0.85, side:THREE.DoubleSide }),
  ridge:    new THREE.MeshStandardMaterial({ color:0x3C444F, roughness:0.6,  metalness:0.12, envMapIntensity:0.9 }),
  // 博风板：歇山/悬山山面沿屋面边缘的封檐板。用 DoubleSide —— 它是一条很薄的闭合板条，
  // 与其在代码里赌四个侧面的绕序，不如两面都画（薄板没有性能意义）
  gableBoard: new THREE.MeshStandardMaterial({ color:0x5A2E14, roughness:0.52, metalness:0.0,
                                               envMapIntensity:0.5, side:THREE.DoubleSide }),
  wood:     new THREE.MeshStandardMaterial({ color:0x6E3519, roughness:0.48, metalness:0.0,  envMapIntensity:0.7 }),   // 栗壳漆（polish8：0.66 哑光 → 0.48 退光漆面，颜色压半档更沉）
  woodDark: new THREE.MeshStandardMaterial({ color:0x42210E, roughness:0.58, metalness:0.0,  envMapIntensity:0.55 }),
  woodRed:  new THREE.MeshStandardMaterial({ color:0x7A3014, roughness:0.42, metalness:0.0,  envMapIntensity:0.75 }),  // 朱栗漆：比旧色少一分"新刷油漆"的火气
  // —— 石作 ——
  stone:    new THREE.MeshStandardMaterial({ color:0xB2B0A6, roughness:0.84, metalness:0.03, envMapIntensity:0.45 }),
  stoneDark:new THREE.MeshStandardMaterial({ color:0x8E8D87, roughness:0.9,  metalness:0.02, envMapIntensity:0.45 }),
  marble:   new THREE.MeshStandardMaterial({ color:0x9A9A90, roughness:0.78, metalness:0.04, envMapIntensity:0.5 }),
  rock:     new THREE.MeshStandardMaterial({ color:0x8E8E88, roughness:0.9, metalness:0.02, envMapIntensity:0.5, flatShading:true }),
  rockDark: new THREE.MeshStandardMaterial({ color:0x4A4C4E, roughness:0.78, metalness:0.12, envMapIntensity:0.7, flatShading:true }),
  rockSmooth: new THREE.MeshStandardMaterial({ color:0x9C9C95, roughness:0.86, metalness:0.03, envMapIntensity:0.6 }),
  rockSmoothDark: new THREE.MeshStandardMaterial({ color:0x585C5E, roughness:0.78, metalness:0.1, envMapIntensity:0.75 }),
  // 太湖石用平滑法线：真实太湖石是溶蚀形成的曲面，棱角分明的多面体反而是「低模感」的来源。
  // 皱褶与孔洞由几何本身提供，不靠 flatShading。
  taihu:    new THREE.MeshStandardMaterial({ map:rockHoleTex, normalMap:rockNormalTex,
                                             normalScale:new THREE.Vector2(1.6, 1.6),
                                             color:0xC2C0B8, roughness:0.9, metalness:0.02,
                                             envMapIntensity:0.55, flatShading:false }),
  taihuDark: new THREE.MeshStandardMaterial({ map:rockHoleTex, normalMap:rockNormalTex,
                                              normalScale:new THREE.Vector2(1.5, 1.5),
                                              color:0x7A7C78, roughness:0.84, metalness:0.06,
                                              envMapIntensity:0.65, flatShading:false }),
  /* 特置立峰：几何自带顶点 AO / 风化色斑 / 水线渍带（全部烘在顶点色里），
     所以必须开 vertexColors。贴图与法线沿用太湖石那一套，只把基础色提到
     风化石灰岩的暖白（0xC2C0B8 偏冷灰绿，近景读起来像"脏水泥"）。
     ⚠️ 顶点色不在 mergeStatics 的保留属性里 —— 用本材质的网格必须 noMerge。 */
  taihuHero: new THREE.MeshStandardMaterial({ map:rockHoleTex, normalMap:rockNormalTex,
                                              normalScale:new THREE.Vector2(0.85, 0.85),
                                              color:0xEFE9DC, roughness:0.90, metalness:0.02,
                                              envMapIntensity:0.50, flatShading:false,
                                              vertexColors:true }),
  /* 峰群用的 SDF 石头材质（与立峰同源、明度低一档）—— 同样吃顶点色 AO */
  taihuLobe: new THREE.MeshStandardMaterial({ map:rockHoleTex, normalMap:rockNormalTex,
                                              normalScale:new THREE.Vector2(0.95, 0.95),
                                              color:0xD2CEC2, roughness:0.90, metalness:0.02,
                                              envMapIntensity:0.5, flatShading:false, vertexColors:true }),
  taihuLobeDark: new THREE.MeshStandardMaterial({ map:rockHoleTex, normalMap:rockNormalTex,
                                              normalScale:new THREE.Vector2(0.95, 0.95),
                                              color:0x9EA098, roughness:0.88, metalness:0.05,
                                              envMapIntensity:0.6, flatShading:false, vertexColors:true }),
  winCore:  new THREE.MeshStandardMaterial({ color:0x3A3A38, roughness:0.9, metalness:0.0, envMapIntensity:0.2 }),
  /* polish8c：窗纸（只用在远香堂的长窗 / 山墙窗）夜里随 fx.hallWarm 从里面透出暖光 ——
     旧版只有门扇衬板会亮，入夜远香堂整面长窗是黑的，只剩门缝一道亮（沙箱夜景实拍）。 */
  winPaper: new THREE.MeshStandardMaterial({ color:0xD9D3C4, roughness:0.96, metalness:0.0, envMapIntensity:0.08, side: THREE.DoubleSide,
    emissive:0xFFC27A, emissiveMap: LAMP_GLOW_TEX, emissiveIntensity:0.0 }),
  lotusPod: new THREE.MeshStandardMaterial({ color:0xBDD270, roughness:0.82, metalness:0.0, envMapIntensity:0.4 }),  // 新蓬黄绿、比叶亮一档（验收：旧色比叶暗，明暗逻辑反了）
  lotusPodAged: new THREE.MeshStandardMaterial({ color:0xB49A58, roughness:0.85, metalness:0.0, envMapIntensity:0.35 }), // 老蓬：黄褐（三成概率）
  lotusPodDark: new THREE.MeshStandardMaterial({ color:0x3A4A20, roughness:0.9, metalness:0.0, envMapIntensity:0.2 }), // 籽孔凹窝：压得更深（孔感靠明暗对比）
  /* ⚠️ 莲子必须有**共享**材质并登进 SEASON_PRESENCE。
     原来每次 makeLotusPod 都 new 一个局部材质 —— 局部材质永远进不了登记表，
     于是冬季杆(MAT.lily)与莲蓬头(MAT.lotusPod)都藏了，只剩 5×9 颗绿色小球悬在水面上，
     正是用户报的"冬季水面上的小绿点"。这是"多材质构件必须整套登记"的第 4 次复现
     （前三次：紫藤、莲蓬、灯笼）。 */
  lotusSeed: new THREE.MeshStandardMaterial({ color:0xC6CA86, roughness:0.65, metalness:0.0, envMapIntensity:0.5 }),  // 莲子浅黄绿：与深凹窝拉满明暗（籽孔特征）
  bananaFruit: new THREE.MeshStandardMaterial({ color:0xFFFFFF, roughness:0.55, metalness:0.0, envMapIntensity:0.5 }),  // 白底：instanceColor 驱动青→黄熟度渐变
  bananaBud:   new THREE.MeshStandardMaterial({ color:0x5C2244, roughness:0.5, metalness:0.0, envMapIntensity:0.4 }),  // 束末蕉蕾（紫红卵形）
  riverStone: new THREE.MeshStandardMaterial({ color:0x9A9A92, roughness:0.88, metalness:0.02, envMapIntensity:0.5 }),
  // —— 水 ——
  // 水面材质改由 Reflector + WATER_REFLECT_SHADER 提供（见 makePond）
  // —— 植被 ——
  grass:    new THREE.MeshStandardMaterial({ map:groundTex, color:0xFFFFFF, roughness:0.96, metalness:0.0, envMapIntensity:0.4 }),
  bambooA:  new THREE.MeshStandardMaterial({ color:0xA8C46A, roughness:0.72, envMapIntensity:0.45 }),
  bambooB:  new THREE.MeshStandardMaterial({ color:0x7FA84C, roughness:0.74, envMapIntensity:0.45 }),
  leaf:     new THREE.MeshStandardMaterial({ color:0x4E8C36, roughness:0.82, envMapIntensity:0.4, side:THREE.DoubleSide }),
  leafDeep: new THREE.MeshStandardMaterial({ color:0x3A6B2C, roughness:0.84, envMapIntensity:0.35, side:THREE.DoubleSide }),
  /* 竹叶/柳叶基色快照：applyEnv 每帧 copy 基色再乘季节系数（防累积），
     春提亮逻辑见 applyEnv 处注释 */
  _leafBase: null, _leafDeepBase: null,
  willow:   new THREE.MeshStandardMaterial({ color:0x6E8F42, roughness:0.85, envMapIntensity:0.35, side:THREE.DoubleSide }),
  /* 柳叶帘幕飘带（2026-09-15 重塑）：alpha 叶纹贴图 + instanceColor 内外明暗。
    裸枝骨架仍走 MAT.willow —— 冬季叶幕收尽后留下的是一身裸枝，这正是冬柳该有的样子 */
  willowLeaf: new THREE.MeshStandardMaterial({ map:makeWillowCurtainTex(), color:0xFFFFFF, roughness:0.85, metalness:0.0, envMapIntensity:1.0, side:THREE.DoubleSide, alphaTest:0.42,
    emissive:0x16240b }),  // 垂帘背光面在顶光下 N·L≈0 会读成黑 —— 用极低自发光抬暗部（验收"发闷发黑"）
  /* 柳树专用枝干色：MAT.bark 的深棕在逆天空下读作"黑铁丝"（三轮验收同一条批评）。
     真实柳枝皮是灰绿褐，明度高一档，天际线对比立刻软化 */
  willowBark: new THREE.MeshStandardMaterial({ color:0x6B5E42, roughness:0.95, metalness:0.0, envMapIntensity:0.3, flatShading:true }),
  /* ⚠️ 2026-09-22：MAT.trunk 全场只有桃树在用（唯一引用在 06 的 makePeachTree）。
     旧色 0x3B2A1E 比 MAT.bark(0x4A3628) 还深 —— 柳树当年正是因为"深棕在逆天空下读作黑铁丝"
     才另起了 willowBark(0x6B5E42)，而桃树一直用着更深的那个：稀疏的桃枝衬在灰天空前
     就是一丛黑铁丝。抬到与 willowBark 同档，并加 flatShading 出低模棱面（与柳同法）。 */
  trunk:    new THREE.MeshStandardMaterial({ color:0x6B5B45, roughness:0.95, envMapIntensity:0.25, flatShading:true }),
  banana:   new THREE.MeshStandardMaterial({ color:0x4F9440, roughness:0.7, envMapIntensity:0.5, side:THREE.DoubleSide }),
  /* 紫藤花（重建）：白底 + instanceColor 逐朵上色（基部深紫→梢端淡紫渐变）。
     "塑料感"三来源全数拆除：①平面圆盘花冠→蝶形旗瓣+下唇 ②roughness 0.78 镜面反光→0.93
     ③整枝裹成花肠→真·总状花序（下垂花穗+互生小花+穗间露茎） */
  /* 紫藤花（重建）：白底 + instanceColor 逐朵上色（基部深紫→梢端淡紫渐变）。
     "塑料感"三来源全数拆除：①平面圆盘花冠→蝶形旗瓣+下唇 ②roughness 0.78 镜面反光→0.93
     ③整枝裹成花肠→真·总状花序（下垂花穗+互生小花+穗间露茎） */
  wisteria: new THREE.MeshStandardMaterial({ color:0xFFFFFF, roughness:0.93, metalness:0.0, envMapIntensity:0.15, side:THREE.DoubleSide }),
  /* 紫藤叶（重建 · 2026-09-17 用户"紫藤叶和花是什么鬼"）：
     旧版 MAT.wisteriaLeaf 基色 0xFFFFFF + 走 tinLeaf 季节通道 —— 季节通道按亮度
     归一化把深绿染成近白，渲染出来是一堆"大白纸片"（用户实拍判语）。
     改成**独立深绿基色 + 不走 tinLeaf**（下面登记表里删掉 wisteriaLeaf），
     冬季随 wisteriaShow 落尽（落叶藤本）的逻辑保留（见 6841 行 wisteriaShow 通道）。 */
  wisteriaLeaf: new THREE.MeshStandardMaterial({ color:0x5E7A3A, roughness:0.9, metalness:0.0, envMapIntensity:0.4, side:THREE.DoubleSide }),
  /* 桃花（2026-09-21）：桃是落叶小乔木，四季生命周期靠 12-env 的季节显隐通道控制：
       peachLeaf（叶冠，走 tinLeaf 季节色 → 秋叶转黄，冬 peachShow=0 落尽裸枝）；
       peachBlossom（花，春开 · 粉白纸质瓣）；peachFruit（果，夏秋红晕蜜桃）；
       peachPetal（落花铺地，春末夏初在地面留一层粉瓣 —— 花落田埂的唯美感）。
     花瓣/Blossom 共用裸色 0xFFFFFF 底 + instanceColor 上色（桃区别于红梅的大红）。 */
  /* ⚠️ 叶基色 0x5E9638 → 0x6BA340（2026-09-22）：盛夏 tintMix=0（季节色原样透传），
     0x5E9638 在强日照的草坪/竹丛旁边读成**一团发黑的绿**（老黄样张判语：像塑料片）。
     提一档明度，仍比竹叶深，保住"桃叶比竹叶沉"的层次。 */
  peachLeaf: new THREE.MeshStandardMaterial({ color:0x6BA340, roughness:0.86, metalness:0.0, envMapIntensity:0.35, side:THREE.DoubleSide }),
  peachBlossom: new THREE.MeshStandardMaterial({ map:makePeachPetalTex(), color:0xFFFFFF, roughness:0.9, metalness:0.0, envMapIntensity:0.2, side:THREE.DoubleSide, alphaTest:0.42 }),
  /* 梅（2026-10-06 · 老黄："院内布景是否也讲究梅兰竹菊…一株腊梅一株红梅"）：复用桃花瓣白底贴图。
     ⚠️⚠️ 底色必须是**白**（2026-10-06 二轮修色，老黄："梅花颜色也不对"）：实例色
     （blossomA→blossomB 区间）会与材质 color **相乘**，multiply 走线性空间 —— 底色再给彩色
     （旧值 0xE04A6E / 0xE8C24A）等于把颜色**平方**，出图读作锈红/橙褐。
     这与下面果材质"基色必须是白"是**同一个坑**。⇒ 色相全交给实例色，材质只留白底 +
     一点与色相同调的自发光（雪地暗光里也读得出色）。
     ⚠️ 必须是**共享材质**并登进 SEASON_PRESENCE（铁律：进表的名字一律定义在本文件，
     否则 12f 建表时拿到 undefined、整类静默不显隐 —— 竹帘/卷轴踩过）。 */
  /* ── 梅花花瓣（2026-10-07 · 老黄："从这个角度看两株梅花，根本看不出颜色，甚至连有花都看不出来"）──
     ⚠️ **alphaTest 0.42 → 0.10**：花瓣是"薄片 + 贴图"，远处单朵只有 2px，mip 平均 alpha 低于
        0.42 ⇒ **整朵被 alpha 测试丢掉**（实测默认机位：藏起全部 800 朵，画面变化 **0 像素**；
        0.10 时同一测法得到 100+ 像素）。这是"远看根本没有花"的直接原因，不是颜色问题。
     ⚠️ **emissive 加强到 0x8A1A24 / 0x8A6C00 @0.9**：冬季（银装素裹）太阳只有 0.45 倍、
        没有硬影，梅花在这种暗光下只剩灰调 —— 实测同一次 A/B：只降 alphaTest 时被改变的
        像素里"偏红"的只占 5%（读作灰点），补上这层自发光后 81~88% 偏红（这才读得出"红梅"）。
        自发光取**与花色同色相**的暗红/暗黄，只把背光面托起来一点 —— 花瓣本来就是透光的，
        近看不会变成"发光贴片"。 */
  plumBlossomRed: new THREE.MeshStandardMaterial({ map:makePlumPetalTex(), color:0xFFFFFF, roughness:0.86, metalness:0.0, envMapIntensity:0.25, side:THREE.DoubleSide, alphaTest:0.10, emissive:0x9A1620, emissiveIntensity:0.75, vertexColors:true }),
  /* ⚠️ 腊梅自发光要跟着"调黄"：0x96700A 是**琥珀金**（R 比 G 高约 0.15），暗处会把花往金色拉 ⇒
     换成 0x8F8200（R≈G 的正黄）。红梅那份不动。 */
  plumBlossomYellow: new THREE.MeshStandardMaterial({ map:makePlumPetalTex(), color:0xFFFFFF, roughness:0.86, metalness:0.0, envMapIntensity:0.25, side:THREE.DoubleSide, alphaTest:0.10, emissive:0x8F8200, emissiveIntensity:0.75, vertexColors:true }),
  /* 桂花专用的花材质（2026-11-23 · 批次 #19）：**不能复用 plumBlossomYellow** ——
     那份已被腊梅占用（SEASON_PRESENCE 的 plumYellowShow 通道冬 1.0），
     共用会让"秋天开桂"与"冬天开腊梅"绑死成同一棵树同生同灭。
     贴图/几何沿用梅的花（3m 外同量级可读），只换自发光：金桂是暖金 0x9A6A0C。 */
  osmanthusFlower: new THREE.MeshStandardMaterial({ map:makePlumPetalTex(), color:0xFFFFFF, roughness:0.86, metalness:0.0, envMapIntensity:0.25, side:THREE.DoubleSide, alphaTest:0.10, emissive:0x9A6A0C, emissiveIntensity:0.70, vertexColors:true }),
  /* ── 梅花**花苞**材质（2026-10-08 · 老黄："30% 左右的苞（嫩黄色）"）────────────────────
     ⚠️ **不能复用花瓣材质**：它带花瓣形 alpha 贴图（套在球面上会被 alpha 裁破）+ alphaTest 0.10。
     这里不要贴图、不要 alphaTest：颜色交给**实例色**（每株的嫩色），萼片的深色靠顶点色。
     自发光取暖褐一档 @0.6（苞比花闷，不能像花那样亮）。
     ⚠️ 必须登进 12f 的 SEASON_PRESENCE（键 `plumBlossomShow`），否则夏天花谢了苞还挂着。 */
  plumBud: new THREE.MeshStandardMaterial({ color:0xFFFFFF, roughness:0.42, metalness:0.0, envMapIntensity:0.35, emissive:0x3A2A08, emissiveIntensity:0.55, vertexColors:true }),
  /* ── 梅花的**凋谢**材质（2026-10-08 · 老黄给的真实梅资料："花瓣失去张力向下卷曲…颜色略微变暗，
        花心和雄蕊暴露"）────────────────────────────────────────────────────────────
     ⚠️ 凋谢花必须**换一份材质**：花瓣材质带**红色自发光 @0.75**，实例色再往枯黄压也会被这层
        红自发光盖住 ⇒ 结果是"凋谢花照样鲜红"（2.6m 处实测判读原话："看不出是枯萎花还是背光"）。
     这份材质：自发光降到 0.18 的暗褐（只留一点环境感）、roughness 提到 0.95（干、不反光）、
     基色白 ⇒ 颜色完全由实例色决定（= 花色往枯黄/枯褐压过的值）。沿用花瓣贴图（残瓣的形状）。
     ⚠️ 同样要登进 12f 的 SEASON_PRESENCE + 距离放大名单。 */
  plumWithered: new THREE.MeshStandardMaterial({ map:makePlumPetalTex(), color:0xFFFFFF, roughness:0.95, metalness:0.0, envMapIntensity:0.18, side:THREE.DoubleSide, alphaTest:0.10, emissive:0x2A1A06, emissiveIntensity:0.18, vertexColors:true }),
  /* ⚠️ `vertexColors:true` 是给**花蕊**用的：makePlumFlowerGeo 给花瓣写 (1,1,1)、花蕊写暖褐
     (0.34,0.26,0.12) ⇒ 花色仍由实例色决定，而花心被压深 ⇒ 远看是"五瓣 + 深心"的梅花。
     （桃的花没有顶点色、桃的材质也没开这个开关，不受影响。） */
  /* 梅的干/枝：比桃的 MAT.trunk（0x6B5B45）更冷更暗的灰褐 —— 远看轮廓与色调与桃分开。
  /* 梅的干/枝：老黄 2026-10-09 二轮："枝干的颜色不要这种黑褐色，要那种最常见的树干的
     灰褐色，并布有不规则的裂纹和树疤"。⇒ 0x4A423C（近黑褐）→ **0x6E6559**（最常见树干
     灰褐，与桃 0x6B5B45 同档明度但更冷更灰 —— 远看轮廓与桃仍分得开）。
     ⚠️ 2026-10-09（老黄："主干和主枝条太过光滑像不锈钢一样光滑还带着光泽感，没有
        树干该有的纹理和树疤"）：① envMapIntensity 0.25 的环境反射 + 纯色光滑表面 =
        "不锈钢光泽" ⇒ 压到 0.12；② makePlumBarkTex 同时做 map（近白底出明暗变化，
        色相仍由 color 主导）与 bumpMap；③ bumpScale 0.006 → **0.022**（第一版 6mm
        在 2.7m 外只有 1~2 像素、多模态判"光滑塑料"—— 22mm 的沟脊才在近景读得出，
        参考图老梅干皮裂本就有 3~5mm，这里是园子"放大保可读"的既有约定）；④
        roughness 0.92 → 0.97（磨砂面，不再有镜面高光）。 */
  plumTrunk: new THREE.MeshStandardMaterial({ color:0x6E6559, roughness:0.97, metalness:0.0, envMapIntensity:0.12,
    map: makePlumBarkTex(), bumpMap: makePlumBarkTex(), bumpScale: 0.022 }),
  /* 梅的叶：比 MAT.peachLeaf（0x6BA340）更墨绿更冷 —— 夏季远看也不与桃同色。
     ⚠️ 要跟 peachShow 一起登记进 12f 的 SEASON_PRESENCE（冬落尽裸枝）。 */
  plumLeaf: new THREE.MeshStandardMaterial({ color:0x3F6B2E, roughness:0.88, metalness:0.0, envMapIntensity:0.3, side:THREE.DoubleSide }),
  /* ── 桂花（2026-11-23 · 批次 #19）──────────────────────────────────────
     撞上了物候层的空转：12g 的 osmanthus 花期（9 下~10 中）早就在算，
     注释写着"园中暂无桂树：数据先行" —— 数据算出来没人消费。
     桂花是**常绿**小乔木（不像梅那样冬天落光）：叶革质厚、深绿微亮；
     干比梅灰、裂浅。花小、簇生叶腋、米黄到金 —— 复用梅的花几何（五瓣平展
     与桂花的四裂小花在 3m 外同量级可读），只换色与密度。
     ⚠️ osmanthusLeaf 刻意**不进 SEASON_PRESENCE**：常绿树冬天不落叶。 */
  osmanthusTrunk: new THREE.MeshStandardMaterial({ color:0x6A6259, roughness:0.94, metalness:0.0, envMapIntensity:0.15,
    map: makePlumBarkTex(), bumpMap: makePlumBarkTex(), bumpScale: 0.014 }),
  osmanthusLeaf: new THREE.MeshStandardMaterial({ color:0x2E5C2A, roughness:0.62, metalness:0.0, envMapIntensity:0.45,
    side:THREE.DoubleSide }),      // 革质叶：比梅叶更低的 roughness（有油亮感）
  /* ⚠️ 果基色必须是**白**：实例色（frA→frB 的蜜桃黄→粉晕）会与材质 color 相乘，
     而 multiply 走的是线性空间 —— 基色 0xE08050 再乘一个橙红实例色 = 把颜色**平方**，
     出来的是一颗高饱和深红（用户截图里读作"圣女果"）。
     塑料感另有两个来源：roughness 0.5（果面不该有这么强的镜面）+ envMapIntensity 0.7。 */
  peachFruit: new THREE.MeshStandardMaterial({ color:0xFFFFFF, roughness:0.62, metalness:0.0, envMapIntensity:0.35 }),
  /* 青梅（2026-12-13 polish21）：只挂红梅；青 → 黄梅的颜色由 06l installFruitStages 的 uRipe 驱动，实例色只给深浅。
     ⚠️ 要登进 12f SEASON_PRESENCE（plumFruitShow，按 count 截前缀）与 09-lights 的 INSTANCE_MERGE_SKIP_MATS。 */
  plumFruit: new THREE.MeshStandardMaterial({ color:0xFFFFFF, roughness:0.55, metalness:0.0, envMapIntensity:0.35 }),
  peachPetal: new THREE.MeshStandardMaterial({ map:makePeachPetalTex(), color:0xFFFFFF, roughness:0.92, metalness:0.0, envMapIntensity:0.2, side:THREE.DoubleSide, alphaTest:0.45 }),
  lily:     new THREE.MeshStandardMaterial({ color:0x3E7A34, roughness:0.7,  envMapIntensity:0.5, side:THREE.DoubleSide }),
  /* ── 程序化荷花的杆 + 萼（2026-11-08 新增，专治"光杆/光秃绿锥"）──────────────
     病根：杆和萼原来用 MAT.lily —— 那是**叶盘**的材质，由 lilyShow 管。而花头
     （花瓣/花心/莲蓬）走 lotusShow / lotusPodShow。两个通道各自独立：
       春 lily=0.56 但 lotus=0 ⇒ **杆和萼显示、花没有** = 池面一排光杆 + 绿锥；
       秋 lily=1.00 但 lotus=0、pod=0.51 ⇒ 荷花光杆 + 莲蓬杆混着来。
     这与 01-materials 里 lotusSeed 那条是同一族问题（"多材质构件必须整套登记"），
     也跟 06j 里"光秃绿锥"那次同源。但那次是整块撤掉，这次是**换材质**：
     杆/萼本来就该跟花同生共死 ⇒ 给它们一个只属于这套荷花的材质。
     ⚠️ 颜色与原 MAT.lily 一致（0x3E7A34）：同一片水面上的荷叶与荷杆没有色差。
     ⚠️ 风摆参数另行 addWind（见下方 969 行附近），与 MAT.lily 同档。 */
  lotusStem: new THREE.MeshStandardMaterial({ color:0x3E7A34, roughness:0.72, metalness:0.0, envMapIntensity:0.45 }),
  /* 2026-10-14：加瓣面贴图（渐变+脉络，见 01b makeLotusPetalTex）—— color 仍留作 tint 基准。 */
  lotus:    new THREE.MeshStandardMaterial({ color:0xFFFFFF, map:makeLotusPetalTex(), roughness:0.62, envMapIntensity:0.55, side:THREE.DoubleSide }),
  reed:     new THREE.MeshStandardMaterial({ color:0x3F6B34, roughness:0.86, envMapIntensity:0.3, side:THREE.DoubleSide }),
  // —— 装饰 ——
  gauze:    new THREE.MeshPhysicalMaterial({ color:0xF4F0E4, roughness:0.55, metalness:0.0,
                                             transparent:true, opacity:0.2, side:THREE.DoubleSide, depthWrite:false }),
  /* 2026-11-22 · 美术批次 #10：夜里**堂内暖光透窗**。旧版夜档四面厅的窗纸死黑，
     夜景主画面缺了'园子有人住'的那口暖。emissive 基色 0xFFC98A（烛暖），
     intensity 由 applyEnv 按 p.lamp 驱动（夜 1 ⇒ 0.55、暮 0.25 ⇒ 0.14、昼 0）——
     复用灯笼已有的'夜亮昼熄'通道，零新 uniform。共用本材质的构件（主堂门扇/堂侧墙
     /马厩透气窗）一起透光，语义统一（灯会档 lamp 同样点亮）。
     ⚠️ 强度压在 bloom 阈值 0.90 之下：0.55×暖色峰值≈0.42 ⇒ 窗纸是'透暖'不是'打光晕'。 */
  /* polish8b 厅堂陈设：青花（釉面清漆层 = clearcoat，瓷器"玉质"的高光来自釉层而非胎体）；
     宫灯绢（emissive 由 12-env 随 fx.hallWarm 点亮，与窗纸透暖同一通道）；铜活（灯钩/瓶座包边）。 */
  /* ⚠️ 首版 clearcoat 1.0 + envMapIntensity 0.9：堂内看去整只瓶被天光反射刷成一片淡青，青花全淹（沙箱实拍）。
     釉光要"一道高光"，不是"一层镜面" ⇒ clearcoat 0.45、环境反射减半。 */
  qinghua: new THREE.MeshPhysicalMaterial({ map: makeBlueWhiteTex(), color:0xFFFFFF, roughness:0.42, metalness:0.0,
    clearcoat:0.45, clearcoatRoughness:0.10, envMapIntensity:0.42 }),
  palaceSilk: (() => { const t = makePalaceSilkTex(); return new THREE.MeshStandardMaterial({ map:t, emissiveMap:t, emissive:0xFFB45A,
    emissiveIntensity:0, color:0xFFFFFF, roughness:0.85, metalness:0.0, envMapIntensity:0.3, side:THREE.DoubleSide }); })(),
  brass: new THREE.MeshStandardMaterial({ color:0xB08D4A, roughness:0.38, metalness:0.9, envMapIntensity:0.9 }),
  tassel: new THREE.MeshStandardMaterial({ color:0x8E1C18, roughness:0.8, metalness:0.0, envMapIntensity:0.3 }),
  latticeBack: new THREE.MeshStandardMaterial({ color:0xE6DFCC, roughness:0.92, metalness:0.0, envMapIntensity:0.25,
                                                emissive:0xFFC98A, emissiveMap: LAMP_GLOW_TEX, emissiveIntensity:0.0 }),
  /* polish8c：水榭 / 马厩的格窗衬板另用一份 —— 它们里面没有点灯，旧版与远香堂同强度发光，
     夜里成了几块过曝的白灯箱。只留三成"邻屋余光"。 */
  latticeBackOut: new THREE.MeshStandardMaterial({ color:0xE6DFCC, roughness:0.92, metalness:0.0, envMapIntensity:0.25,
                                                emissive:0xFFC98A, emissiveMap: LAMP_GLOW_TEX, emissiveIntensity:0.0 }),
  bark:     new THREE.MeshStandardMaterial({ color:0x4A3628, roughness:0.95, metalness:0.0, envMapIntensity:0.25, flatShading:true }),
  gold:     new THREE.MeshStandardMaterial({ color:0xC9A227, roughness:0.34, metalness:0.86, emissive:0x2A1E00, envMapIntensity:1.2 }),
  // 远山：四层递远递淡。fog:true 让它们按距离融进雾色（=天光色），
  // 这才是真正的空气透视；原先 fog:false + 自定颜色，导致远山像贴上去的灰剪纸。
  /* 2026-09-30 三轮重做（正午抬头实测：相邻层亮度差只有 0.56~4.14、层内标准差
     2.5~8.2、脊线与天只差 19.5 ⇒ 四张同色剪纸）。五处一起改，缺一处都还是剪纸：
       · 底色拉开成一条真正的明度坡（近深远浅，但**每层都明确低于天空**）。
         旧值 0x76817F/0x8D9899/0xA6AFAF/0xBCC3C2 相邻只差 18~22 明度，而远层
         又被 Exp2 雾吃掉 40%(r138)~57%(r176) ⇒ 三、四层直接并进天空，实测
         层2/层3 只差 0.37 lum、山比天只暗 2.3 —— 那就是"白纸片"。
       · 不透明度抬高（0.72/0.62/0.55/0.45 → 0.95/0.90/0.84/0.76）。旧值让每层
         都掺进 5%~28% 的天空，层间对比被天空吃掉；抬到接近不透明后，"远"全部
         交给距离雾负责，近层才是真的近层。
       · uHaze 是**谷底**沉雾量（不是旧版那种从脚到顶的溶雾），越远越多：近层谷底
         0.30 只虚化山脚、峰顶全实；远层 0.46 让整条山腰泡进雾里 —— 空气透视
         仍然成立，但脊线不会被自己洗掉。
       · uRelief（层内明暗）四层**给到同一量级**：远层的对比被距离雾按 (1-fogFactor)
         压缩（近层剩 85%、远层只剩 43%），远层本来就更吃亏，不能再"越远越弱"。
         ⚠️ 这里我走过一次弯路：先按"越远越弱"给（0.34/0.30/0.25/0.20），实测远层
         标准差几乎不动（4.6/4.0），一度判成"噪声没生效"。**决定性对照否掉了这个结论**：
         只改 uRelief 0→3.0 做逐像素 A/B，四层平均差 9.2/6.4/2.3/4.0（远层确实在变），
         且 CPU 复算噪声 n ∈ [0.11, 0.85]、标准差 0.15 —— 噪声一直是活的。
         真正的原因是**距离雾把明暗对比压扁了**，所以要补偿的是幅度，不是频率。
       · uFreqPerM（噪声空间频率）按半径给：卡片宽度是绝对米数（26~54m），与半径无关
         ⇒ 远层卡片在角度上只跨了近层的 1/2~1/3。0.075 ≈ 每张卡（~40m）3 个周期。
     ⚠️ 上一版的注释（"uTopFade 二轮，各档收约 1/3"）描述的是**已被本次推翻的**
        方向：那版把溶雾乘在高度上，越到峰顶越白，正好化掉脊线。 */
  /* 2026-11-06 定稿（近浓）：haze 0.44/0.56 → 0.26/0.40。
     haze 是"山脚中低段溶进雾色的比例"（hz = uHaze*(1-smoothstep(0,0.55,y))），峰顶不受影响。
     ⚠️ A/B 实测定案：haze 在 mist-guard 的采样点上**像素级中性**——pow 0.30 时
     0.26 与 0.44 两版整门禁跑出的 山/天 均 61.02/58.91 vs 61.03/58.91 逐位一致
     （浓雾下山体像素本来就是雾色，混不混雾白看不出差别）。所以压它只影响
     白天中低段的"浓墨"观感，不碰夜空"山≤天"门禁（那门的真凶是 pow，见 07-ground）。 */
  distantNear: makeDistantMat(0x36423F, 0.95, 0.26, 0.62, 0.075),
  distantDeep: makeDistantMat(0x60737A, 0.90, 0.40, 0.62, 0.075),
  distant:     makeDistantMat(0x7A8F9C, 0.84, 0.60, 0.95, 0.075),
  /* ⚠️ 2026-10-03 V-1：最远层的固有色**不动**。实测压 10% 脊线只暗 0.04 lum、
     压 25% 也只暗 1.9 lum —— 远层脊线的颜色 **九成来自距离雾**（176m Exp2），
     固有色只占一成，这条路走不通还把"层间色阶"的余量从 5.86 吃到 2.88。
     真正的杠杆是正午 `fogColor`（12-env 的时段预设），见那边注释。 */
  distantFar:  makeDistantMat(0x93A3AB, 0.76, 0.62, 1.25, 0.075),
  /* ⚠️ 2026-09-23：原 distantTree（"柱状树林"的树形剪影广告牌材质）**已整层删除** ——
     它被修过三轮（矩形→树形、改深灰绿、降不透明度、并进 DISTANT_MATS 跟天光）都断不了根：
     只要这层还在，堂前池北岸就会立着一棵淡色树形剪影（并被 Reflector 镜像进水里）。
     老黄第 3 次指认后明确要求"完全隐藏或者直接删除"，于是连材质带贴图一起下线。
     来龙去脉见 07-ground.js 的 makeDistantHills 顶部说明；这里留注记以示**故意删除**。 */
  /* ── 陈设（物）—— ⚠️⚠️ 这三份**必须定义在本模块**，不能挪回 14-props ──
     竹帘与两幅卷轴画的季节显隐走 12-env 的 SEASON_PRESENCE，而那张表是在 12-env 的
     **模块求值期**就把材质抓进去的（`['blindShow',[MAT.bambooBlind]]` 这样的字面量）。
     import 图里 12-env **先于** 14-props 求值（08-assemble 第 5 行 import 12-env、
     第 19 行才 import 14-props），所以原先这三份写在 14-props 里时，建表那一刻取到的
     全是 undefined —— 表里记的是"没有材质"：collectSeasonCaches 建的 presence 表键是
     undefined，`presence.has(o.material)` 永远匹配不上，applyPresence 对它们彻底落空。
     症状是**静默的**（不报错、不崩、状态全对）：竹帘"春未挂/冬撤下"、卷轴"随季换画"
     全部失效 —— 实测四季 blindShow 春 0 / 冬 0，帘子却年年挂着（用户截图指认的那一幅）。
     规则：凡要在 SEASON_PRESENCE 里登记名字的材质，一律定义在 01-materials.js。
     （同族第 4 次 —— 紫藤花穗、莲蓬、莲子，加上本地这三份，根因都是
      "材质没有在**所有引用方**之前存在"，而症状一律是静默的。） */
  bambooBlind: new THREE.MeshStandardMaterial({
    // 竹篾本色（暖黄），比 bambooA/B 的鲜绿更"干燥"—— 帘子是砍下来的竹，不该是活的绿。
    color: 0xC7A96B, roughness: 0.74, metalness: 0.0, envMapIntensity: 0.55 }),
  // 卷轴画心两套（同一张底纹、两种色调）：春/夏 = 青绿山水，秋/冬 = 秋山雪意。
  // 用**存在性通道**换画而不是运行时换 map —— 复用"存在性每帧重申"机制，不必在 applyEnv 里加分支。
  scrollArtCool: new THREE.MeshStandardMaterial({ map: _inkTex, color: 0xBFD2D8, roughness: 0.90, metalness: 0.0 }),
  scrollArtWarm: new THREE.MeshStandardMaterial({ map: _inkTex, color: 0xD8C39A, roughness: 0.90, metalness: 0.0 }),
  /* ── 马厩 / 马 / 马车（2026-10-09 · 老黄："院子外围设计一个马厩，停 4 匹马、2 驾双轮马车、
        一个马夫在喂草料/梳理毛皮"）──
     马是**程序化低模**（与点景人物、水禽同一路数，零外部资产）：靠**毛色差异**读成 4 匹不同的马 ——
     骝（栗）/ 骊（黑）/ 骕（白），鬃、尾、蹄统一深褐（真实马也多是"深鬃浅身"）。 */
  horseChestnut: new THREE.MeshStandardMaterial({ color: 0x7A4423, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.35 }),
  horseBlack:    new THREE.MeshStandardMaterial({ color: 0x302A26, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.35 }),
  /* ⚠️ 2026-10-10 压暗：0xD9D3C6 太亮 —— 真马是单网格无贴图，夜里这匹读成
     "白膜/没渲染"（老黄原话："还有一匹马好像是白膜，连颜色都没渲染"）。
     改成偏灰的白（青灰白），并降 envMapIntensity ⇒ 离 bloom 阈值远一点。 */
  horseWhite:    new THREE.MeshStandardMaterial({ color: 0xBFB6A4, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.28 }),
  /* 老黄 2026-10-10："帮我绘制几种典型的马的颜色" ⇒ 把**典型毛色**凑齐六种
     （后面换真马模型时也按这张表逐匹上色）：
       骝/枣红 bay（红棕身、黑鬃尾黑腿）、栗 chestnut（均匀棕）、黑 black、白 white、
       青灰 grey（灰白带暗斑的"青马"）、兔褐 dun（灰棕）。鬃尾蹄统一用 horseMane。 */
  horseBay:      new THREE.MeshStandardMaterial({ color: 0x8B4A1F, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.35 }),
  horseGrey:     new THREE.MeshStandardMaterial({ color: 0x918C84, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.35 }),
  horseDun:      new THREE.MeshStandardMaterial({ color: 0xA98A5E, roughness: 0.87, metalness: 0.0, envMapIntensity: 0.35 }),
  horseMane:     new THREE.MeshStandardMaterial({ color: 0x2E241C, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.30 }),
  straw:         new THREE.MeshStandardMaterial({ color: 0xC7B173, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.30 }),
  harness:       new THREE.MeshStandardMaterial({ color: 0x53341E, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.35 }),
};
Object.values(MAT).forEach(m => registry.mats++);

/* ══ 表面细节（2026-12-04 polish8 · "低模拼凑感"的材质侧解法）══════════════════════════
   老黄："大量低模几何体拼凑，看起来不真实、廉价"。几何是一方面，另一半是**每块面都是一个
   均匀的颜色和均匀的粗糙度** —— 真实的粉墙有返潮水渍、雨痕；漆木有包浆与磨亮处；石作有斑驳。
   做法：着色器里按**世界坐标**取三维值噪声（不依赖 UV —— 本项目的盒子/拉伸体 UV 各不相同，
   世界坐标取样保证同一面墙跨构件连续、无接缝、无平铺重复），调制 diffuse 与 roughness：
     · plaster（粉墙）：大尺度斑驳 ±5% + 墙根 0.9m 内返潮（偏灰绿、暗）+ 竖向雨痕；
     · lacquer（漆木）：顺纹细木理 + 包浆磨亮（亮一分、哑一分）；
     · stone（石作）：三层斑驳 + 冷暖微变 + 近地 1.2m 内的苔渍。
   ⚠️ 注入共享材质（不克隆：季节/雪/湿表按材质同一性认领）；雪/湿以链式 prevCB 叠在本钩子之后，
      本钩子必须在 12f installSnow 之前挂上（本文件模块体求值即挂，满足）。
   ⚠️ 逃生口 ?surface=0。片元成本：每像素 3~5 次值噪声（约 40 ALU），只落在墙/木/石上。 */
const SURFACE_ON = !(typeof location !== 'undefined' && /[?&]surface=0(?:&|#|$)/.test(location.search || ''));
export const SURFACE_GLSL_NOISE = `
float sdH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sdN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sdH(i), sdH(i + vec3(1,0,0)), f.x), mix(sdH(i + vec3(0,1,0)), sdH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sdH(i + vec3(0,0,1)), sdH(i + vec3(1,0,1)), f.x), mix(sdH(i + vec3(0,1,1)), sdH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
export const SURFACE_KINDS = Object.freeze({
  plaster: `
    float sdM = sdN(vSdW * 0.55) * 0.6 + sdN(vSdW * 2.3) * 0.4;
    float sdDamp = (1.0 - smoothstep(0.05, 0.9, vSdW.y)) * (0.55 + 0.45 * sdN(vec3(vSdW.x * 2.6, vSdW.y * 0.7, vSdW.z * 2.6)));
    float sdStreak = pow(sdN(vec3(vSdW.x * 6.0, vSdW.y * 0.22, vSdW.z * 6.0)), 3.0);
    sdCol = (0.95 + 0.10 * sdM) * mix(vec3(1.0), vec3(0.80, 0.83, 0.78), sdDamp * 0.5) * (1.0 - 0.10 * sdStreak);
    sdRough = 0.96 + 0.08 * sdM - 0.10 * sdDamp;`,
  lacquer: `
    float sdG = sdN(vec3(vSdW.x * 38.0, vSdW.y * 1.4, vSdW.z * 38.0)) * 0.7 + sdN(vSdW * 9.0) * 0.3;
    float sdWear = smoothstep(0.58, 0.86, sdN(vSdW * 1.6));
    sdCol = vec3(0.93 + 0.11 * sdG) * mix(vec3(1.0), vec3(1.10, 1.06, 1.02), sdWear);
    sdRough = 0.88 + 0.16 * sdG + 0.28 * sdWear;`,
  stone: `
    float sdM = sdN(vSdW * 1.3) * 0.55 + sdN(vSdW * 6.0) * 0.3 + sdN(vSdW * 24.0) * 0.15;
    float sdLich = smoothstep(0.62, 0.8, sdN(vSdW * 3.1 + 7.0)) * (1.0 - smoothstep(0.0, 1.2, vSdW.y));
    sdCol = (0.80 + 0.30 * sdM) * mix(vec3(1.0, 0.985, 0.955), vec3(0.955, 0.98, 1.0), sdN(vSdW * 0.35))
          * mix(vec3(1.0), vec3(0.78, 0.82, 0.72), sdLich * 0.6);   // 近地苔渍：低处石作才有
    sdRough = 0.9 + 0.2 * sdM;`,
  /* polish10c：树皮。竖向拉长的值噪声 ⇒ 纵向沟脊（老干皮裂），再叠一层中尺度斑驳与地衣淡斑。
     只调 diffuse/roughness，不动法线 —— 法线由几何平滑给出（见下方 BARK_FLAT 注释）。 */
  bark: `
    float sdF = sdN(vec3(vSdW.x * 26.0, vSdW.y * 2.4, vSdW.z * 26.0)) * 0.7 + sdN(vec3(vSdW.x * 60.0, vSdW.y * 6.0, vSdW.z * 60.0)) * 0.3;
    float sdFur = smoothstep(0.30, 0.78, sdF);
    float sdK = sdN(vSdW * 4.2);
    float sdLich = smoothstep(0.66, 0.82, sdN(vSdW * 2.7 + 3.0));
    sdCol = (0.74 + 0.36 * sdFur) * (0.93 + 0.12 * sdK) * mix(vec3(1.0), vec3(0.92, 0.98, 0.90), sdLich * 0.5);
    sdRough = 1.0 + 0.05 * (1.0 - sdFur);`,
});
export function installSurfaceDetail(mat, kind){
  if (!SURFACE_ON || !mat || mat.userData.surfaceDetail) return false;
  const body = SURFACE_KINDS[kind];
  if (!body) throw new Error('installSurfaceDetail: unknown kind ' + kind);
  mat.userData.surfaceDetail = kind;
  const prevCB = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r){
    if (prevCB) prevCB.call(this, sh, r);
    sh.vertexShader = 'varying vec3 vSdW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 sdP = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        sdP = batchingMatrix * sdP;
      #endif
      #ifdef USE_INSTANCING
        sdP = instanceMatrix * sdP;
      #endif
      vSdW = (modelMatrix * sdP).xyz;`);
    sh.fragmentShader = 'varying vec3 vSdW;\n' + SURFACE_GLSL_NOISE + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 sdCol = vec3(1.0); float sdRough = 1.0;
        ${body}
        diffuseColor.rgb *= sdCol;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * sdRough, 0.04, 1.0);`);
  };
  mat.customProgramCacheKey = function (){ return (prevKey ? prevKey.call(this) : '') + '|sd-' + kind; };
  mat.needsUpdate = true;
  return true;
}
for (const m of [MAT.wall]) installSurfaceDetail(m, 'plaster');
for (const m of [MAT.wood, MAT.woodDark, MAT.woodRed, MAT.gableBoard]) installSurfaceDetail(m, 'lacquer');
for (const m of [MAT.stone, MAT.stoneDark, MAT.marble]) installSurfaceDetail(m, 'stone');
/* polish10c（2026-12-07）：桃干（MAT.trunk）、柳干（MAT.willowBark）、通用枝骨（MAT.bark）原为 flatShading
   "低模棱面"——8 边管 + 平面着色，近景是一根根多棱铅笔，正是"低模拼凑感"的来源之一。
   改平滑着色 + 程序化树皮（上面的 bark 片元，世界坐标取样，不依赖 UV，不新建贴图 ⇒ 不吃共享随机流）。
   梅（plumTrunk）已有自己的皮裂贴图，不动。逃生口 ?bark=flat ⇒ 完全回旧。 */
export const BARK_FLAT = typeof location !== 'undefined' && /[?&]bark=flat(?:&|#|$)/.test(location.search || '');
if (!BARK_FLAT){
  for (const m of [MAT.trunk, MAT.willowBark, MAT.bark]){
    m.flatShading = false; m.needsUpdate = true;
    installSurfaceDetail(m, 'bark');
  }
}

/* ══ 花按距离放大（2026-10-08 · 解决"疏枝点花 vs 远处看得见"的硬冲突）═════════════════════
   冲突：本项目的花是**夸张尺寸**。要"像真实梅那样疏枝点花"，单朵必须小到 ~0.10m；
   可 0.10m 的花在 60m 外只有 1.7px，整株读不出颜色（老黄 2026-10-07 的原话是
   "根本看不出颜色，甚至连有花都看不出来"）。两者在固定尺寸下不可兼得。
   ⇒ 顶点着色器里**按到相机的距离缩放**：≤12m 保持 1.0（真实尺寸，近看疏朗点花），
     ≥50m 放大到 2.6 倍（0.10→0.26m ≈ 4.4px，远看仍有花色）。中间的过渡是线性的，
     走位时看不出"花在变大"（12~50m 之间才有变化，且相机本身在动）。
   ⚠️ 用 onBeforeCompile **注入共享材质**（不能克隆：12f 的季节存在性表按材质**同一性**认领，
      克隆会让"冬梅开/夏梅不开"整条通道失效）。副作用：兰草的花葶也复用同一份材质，
      距离放大同样作用在它身上 —— 那朵花只有 2cm，放大到 4cm 仍不可辨，无碍。
   ⚠️ 缩放作用于 `transformed`（**实例局部**位置）：instanceMatrix 的平移在校验之后才乘，
      所以是"以每朵花自己为原点放大"，不会让花沿冠心方向位移。 */
export function installBlossomDistanceScale(){
  for (const m of [MAT.plumBlossomRed, MAT.plumBlossomYellow, MAT.plumBud, MAT.plumWithered]){
    if (m.userData.blossomScale) continue;
    m.userData.blossomScale = true;
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        /* ⚠️ 必须走 USE_INSTANCING 分支：同一份材质也被**非实例网格**用（兰草的花葶），
           那种 program 里没有 instanceMatrix —— 不判会 GLSL 编译失败，而症状是"天空/某层不画"
           （本项目踩过：报 undeclared identifier 时页面照常显示）。 */
        #ifdef USE_INSTANCING
          vec4 _bp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        #else
          vec4 _bp = vec4(0.0, 0.0, 0.0, 1.0);
        #endif
        float _bd = -(modelViewMatrix * _bp).z;
        float _bk = clamp((_bd - 12.0) / 38.0, 0.0, 1.0);
        transformed *= mix(1.0, 2.6, _bk);
      `);
    };
    m.needsUpdate = true;
  }
}
installBlossomDistanceScale();
/* 竹叶基色快照（applyEnv 春提亮用，见该处注释） */
MAT._leafBase = new THREE.Color(0x4E8C36);
MAT._leafDeepBase = new THREE.Color(0x3A6B2C);
/* 远景固有色快照（applyEnv 夜段压暗用，见该处注释）。
   ⚠️ 这四层远山是 **MeshBasicMaterial —— 不吃任何光**，固有色写死的是白天的灰绿
   （0x76817F → 0xBCC3C2，越远越淡）。白天没问题（它本来就该是那个亮度），
   但夜里灯光全暗、雾色被钳到 0.011 时，山还挂着白天的颜色 → 实测「山 35.4 vs 天 16.9」，
   剪影在夜空上发亮（README P1-2 的真身，probe/mist-guard 抓到）。
   物理上远景山只被天光漫射照明（没有直射、没有材质细节），所以正确做法是把它的 albedo
   乘以「当前天光 / 白天基准」—— 与 environmentIntensity 同源同算，保证山和它背后
   那片天空同步变暗。
   ⚠️ 2026-09-22 晚曾把"柱状远树"也并进这张表；2026-09-23 该层整层删除，本表回到四层远山。
   ⚠️ probe/mist-guard 的"山/天像素"判据用的是**显式四元素数组**（MAT.distant / distantNear /
      distantDeep / distantFar），与本表一致。 */
export const DISTANT_MATS = [MAT.distantNear, MAT.distantDeep, MAT.distant, MAT.distantFar];
DISTANT_MATS.forEach(m => { m.userData.baseColor = m.color.clone(); });

/* ── 天气材质登记表 ──
   积雪（snowCover）：只登记「雪真的会积在上面」的实体面 —— 地面 / 铺地 / 石 / 砖 / 木 /
   屋面 / 植被。刻意不含水面、池底、天空、远景山、窗纸 —— 雪落在水里不会白，落在远景山上
   会变成一片白剪影，两个都是明显的假。
   湿地（wetness）：粗糙度 → 变光、metalness 略微上抬，让天空与树在石板上留下反射。 */
export const SNOW_COVER_MATS = [
  MAT.grass, MAT.reed, MAT.lily, MAT.lotus, MAT.wisteria, MAT.banana,
  MAT.wall, MAT.wallCap, MAT.roof, MAT.ridge,
  MAT.wood, MAT.woodDark, MAT.woodRed,
  MAT.stone, MAT.stoneDark, MAT.marble, MAT.rock, MAT.rockDark,
  MAT.rockSmooth, MAT.rockSmoothDark, MAT.taihu, MAT.taihuDark, MAT.taihuHero,
  MAT.taihuLobe, MAT.taihuLobeDark,
  MAT.riverStone, MAT.bark, MAT.trunk,
  MAT.osmanthusLeaf,        // 桂（批次 #19）：常绿叶上积雪，冬景最上镜
];
export const WET_MATS = [MAT.grass, MAT.wall, MAT.wallCap, MAT.roof, MAT.ridge,
                  MAT.stone, MAT.stoneDark, MAT.marble, MAT.riverStone,
                  MAT.rockSmooth, MAT.rockSmoothDark, MAT.taihu, MAT.taihuDark, MAT.taihuHero,
                  MAT.taihuLobe, MAT.taihuLobeDark,
                  MAT.wood, MAT.woodDark, MAT.woodRed];
for (const m of WET_MATS){ m.userData.dryRough = m.roughness; m.userData.dryMetal = m.metalness; }
/* ── 天气角色登记 ──
   SNOW_COVER_MATS / WET_MATS 是**手工维护的数组**，材质必须在创建时登记。
   两条路的容错度不一样，这正是缺陷的来源：
     · 湿（applyWetness）每帧遍历整张 WET_MATS → **晚注册也生效**；
     · 雪（installSnow）只认"装雪那一刻"的数组内容（onBeforeCompile 只在那一刻挂上）
       → 晚注册的材质进了名单却收不到注入。故下面用 SNOW_HOOK 做了晚注册补装。
   ⚠️ 实测教训（同一形状：看名字该有、实际没有，且不报错不崩、状态全对）：
     · 地面是 MAT.grass.clone()、铺地是独立材质 —— 都不在表里，于是**最大的一块可见面
       （草地）与主步道既不积雪也不打湿**；
     · 竹竿（bambooA/bambooB）只配了 SNOW_BOOST 加成、没进雪表 —— 那个加成从来没被用上。 */
/* 破环插槽：装雪器由 12-env 在装配收尾时注册进来（01 不能 import 12，会成环）。
   见下 registerWeatherRoles 里的**晚注册补装**说明。 */
export const SNOW_HOOK = { install: null };

export function registerWeatherRoles(mat, { snow = 0, wet = 0 } = {}){
  if (snow && SNOW_COVER_MATS.indexOf(mat) < 0){
    SNOW_COVER_MATS.push(mat);
    /* ⚠️ 进名单 ≠ 生效。雪是 installSnow(SNOW_COVER_MATS) 在装配收尾**一次性**注入的
       （onBeforeCompile 只在那一刻挂上），此后才 push 进来的材质——deferBoot 的立峰·云根
       就是——名单里有它、着色器里没它：冬天那块石头不积雪，且不报错不崩，状态全对。
       所以名单一更新就立刻补装一次（installSnow 自带 snowInstalled 守卫，幂等）。 */
    if (SNOW_HOOK.install) SNOW_HOOK.install(mat);
  }
  if (wet && WET_MATS.indexOf(mat) < 0){
    WET_MATS.push(mat);
    /* 湿这边没有这个问题：applyWetness 每帧都遍历整张 WET_MATS，晚注册自然生效。 */
    mat.userData.dryRough = mat.roughness;
    mat.userData.dryMetal = mat.metalness;
  }
  return mat;
}
// 竹叶用的是 MAT.leaf，而薄叶面的积雪加成原来只写给了竹竿材质 —— 叶材质本身也要进雪表
registerWeatherRoles(MAT.leaf,     { snow: 1 });
registerWeatherRoles(MAT.leafDeep, { snow: 1 });
registerWeatherRoles(MAT.willowLeaf, { snow: 1 });   // 雪压柳帘
/* 马厩新增材质（2026-10-09）：马的背/草料堆/马车木件都该落雪、都能打湿
   （⚠️ 必须在 SNOW_COVER_MATS 声明**之后**调用 —— registerWeatherRoles 里读那张表，
      在它之前调会撞 TDZ，症状是启动即炸）。 */
for (const m of [MAT.horseChestnut, MAT.horseBlack, MAT.horseWhite, MAT.horseBay, MAT.horseGrey, MAT.horseDun,
                 MAT.horseMane, MAT.straw, MAT.harness])
  registerWeatherRoles(m, { snow: 1, wet: 1 });
/* 竹帘也是户外陈设：雪要积在竹篾上、雨要把它打亮（同 14-props 的 porcelain/celadon 那一批）。
   ⚠️ 登记**只能在这里**、不能塞进上面的 MAT 字面量：registerWeatherRoles 会碰 SNOW_COVER_MATS，
   而那张表声明在 MAT **之后** ⇒ 写在字面量里是 TDZ，启动即炸（本轮实测踩到：
   "Cannot access 'SNOW_COVER_MATS' before initialization"）。 */
registerWeatherRoles(MAT.bambooBlind, { snow: 1, wet: 1 });
/* ⚠️ 竹竿此前**只配了 SNOW_BOOST 加成、没进雪表**（2026-09-20 补）：
   加成只是 shader 里的 uniform，材质不在表里就压根不会被注入 —— 竹竿那个 0.85
   （SNOW_BOOST 全表最高档，显然是想让雪压在竹竿上）从来没生效过。
   进了表，这个加成第一次真正派上用场；「竹竿竖直、加了也没效果」是错觉：
   0.85 的 boost 把 upness 判据放宽到"只要不是明显朝下就算"。 */
registerWeatherRoles(MAT.bambooA, { snow: 1 });
registerWeatherRoles(MAT.bambooB, { snow: 1 });
export const wetUniform = { value: 0 };

// 植被材质登记季节色调通道
/* ⚠️ wisteriaLeaf 已**移除**出 tinLeaf 通道（2026-09-17）：
   白基色 + tinLeaf 亮度归一化 = 渲染成近白纸片（用户判语"大白纸片"）。
   改为独立深绿基色 0x5E7A3A，季节深浅由 wisteriaShow 通道的**显隐**控制
   （落叶藤本：冬藏），不再有"染白"问题。 */
[['grass','tinGrass'],['bambooA','tinBamboo'],['bambooB','tinBamboo'],
 ['leaf','tinLeaf'],['leafDeep','tinLeaf'],['reed','tinReed'],
 ['willow','tinWillow'],['willowLeaf','tinWillow'],['trunk','tinTrunk'],['lily','tinLily'],
 ['lotus','tinLotus'],['wisteria','tinWisteria'],['banana','tinBanana'],['peachLeaf','tinLeaf']]
 .forEach(([k, key]) => registerSeasonTint(MAT[k], key));

/* 风摆动：注入顶点位移，用于竹叶 / 柳条 / 水草（风场与调度见 addWind / updateWind） */
/* ── 风场 ──
   一场阵风以一个风源（柳树）为中心，强度随到风源的距离衰减。
   相位取顶点的世界坐标，所以邻近枝叶同步摆、远处的不同步 —— 看起来才像风在"走"。
   所有风材质共享同一组 uniform 对象，每帧只需更新一次 */
export const WIND = {
  uTime:         { value: 0 },
  uWindOrigin:   { value: new THREE.Vector3(0, -999, 0) },
  uWindRadius:   { value: 17.0 },
  uWindStrength: { value: 0.0 },      // 局部阵风强度（按风源平方衰减）
  uWindGlobal:   { value: 0.0 },      // **全园均匀**的天气底值风：不乘衰减
  uWindPhase:    { value: 0.0 },
  /* 风**推**的方向：水平单位向量，x 分量对应世界 x、y 分量对应世界 z。
     由 L1 风向调度器（updateWindDir）按 16 档写入。位移合成必须在风向坐标系里做，
     否则 x/z 各自独立振荡会合成出椭圆 —— 那就是"植物在打转"的来源。 */
  uWindVec:      { value: new THREE.Vector2(0, -1) },
  uRain:         { value: 0.0 },      // 降雨强度：雨点砸在叶片上也会让枝叶抖，与风无关
};
export const willowOrigins = [];             // 由柳树摆放处登记，作为风源候选

/* 风摆权重按模式分三种 —— 第一种是之前的 bug 所在：
   柳条几何是从 y=0 向下垂到 y=-1 的，若统一用 max(position.y,0) 加权，
   柳条与柳叶的权重恒为 0，风再大也不动。
   · base  ：以基部为支点，越高摆得越厉害（竹叶、水草）—— 读**局部**坐标 position.y，
             要求几何体自己就以 y=0 为根部（程序化生成的植被都是这样）
   · crown ：以树冠为支点，**越低**摆得越厉害（垂柳的枝条与叶片都是垂挂的）
   · tip   ：方向同 base（越高越摆），但锚在**世界坐标**的基准高度 crownY 上。
             给「局部坐标不以 0 为根」的资产用：GLB 叶片（芭蕉）的原点由 GLB 决定，
             局部 y 可能是任意区间，套 base 会得到乱权重；水生植物同理 ——
             它们的世界根部是水面 y=0，但睡莲叶盘中心在 0.075、荷花瓣在 0.5~1.1，
             用 crown 会让高处的花权重被 clamp 成 0（"荷花一动不动"，用户实测）。 */
export function addWind(mat, amp = 0.09, speed = 1.4, mode = 'base', crownY = 5.2, maxDisp = 0, flutter = 1){
  /* 每材质**私有**的风参数 uniform（2026-09-20 首帧优化）：
     旧版把 amp/speed/mode/maxDisp/flutter 烘成 GLSL 常量并写进 customProgramCacheKey，
     13 种植被被编译成 11+ 份几乎相同的 STANDARD 大 program（实测首帧 5.8s 的主因之一）。
     常量降为 uniform 后所有风材质共享**同一个 program**，差异只在 uniform 值。
     审计口径（原 key 里的 amp/speed/mode/…）挪到 userData.windParams，探针从那里读。 */
  mat.userData.windParams = { amp, speed, mode, crownY, maxDisp, flutter };
  mat.userData.windU = {
    uWAmp:    { value: amp },
    uWSpeed:  { value: speed },
    uWFlutter:{ value: flutter },
    uWMaxDisp:{ value: maxDisp },
    uWCrownY: { value: crownY },
    /* 0=base（根部固定）· 1=crown（垂挂，越低越摆）· 2=tip（锚世界高度，越高越摆） */
    uWMode:   { value: mode === 'crown' ? 1 : mode === 'tip' ? 2 : 0 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, WIND, mat.userData.windU);
    mat.userData.shader = shader;
    shader.vertexShader = `
      uniform float uTime;
      uniform vec3  uWindOrigin;
      uniform float uWindRadius;
      uniform float uWindStrength;
      uniform float uWindGlobal;
      uniform float uWindPhase;
      uniform vec2  uWindVec;
      uniform float uRain;
      uniform float uWAmp;
      uniform float uWSpeed;
      uniform float uWFlutter;
      uniform float uWMaxDisp;
      uniform float uWCrownY;
      uniform float uWMode;
      /* 相位 hash：three r184 未内置 hash，自声明（与项目 snowHash 同型） */
      float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    ` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 wPos = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
       #else
         vec3 wPos = (modelMatrix * vec4(position, 1.0)).xyz;
       #endif
       float wFall = max(0.0, 1.0 - distance(wPos, uWindOrigin) / uWindRadius);
       /* 天气底值风是**独立一项**，不能塞进 uWindStrength：底值风没有风源，
          一旦乘上 wFall（风源挂在柳树上，或退化成 (0,-999,0) 的哨兵）就被衰减成 0。
          实测暴风时 wFall 在池中/竹林/柳树三处**全是 0**，有效风 = 0 ——
          表现就是"狂风暴雨里一片叶子都不动"。只有阵风该按距离衰减。 */
       float gust  = uWindGlobal + uWindStrength * wFall * wFall;
       /* 相位去同步（第十六轮修复"轮胎旋转"，本轮再由 L3 彻底接管）：
          更早的公式 X 用 sin、Z 用 cos、共用同一个 ph —— 整树相位几乎一致，
          在 (x,z) 平面合成椭圆轨道，狂风里像轮胎在同步打转（用户实测）。
          现在用世界坐标的 hash 给**每片叶/条一个独立相位**，邻片不同步，
          保证每片叶的摆动**不同时**发生；
          至于"轨迹是圆是线"——已交给下面的风向坐标系合成负责，
          这里只管相位（谁什么时候摆），不管几何形状。
       ⚠️ 相位 hash 必须取 **per-instance 锚点**，不能取逐顶点 wPos：
          浅 V 杯形叶（makeLeafVolumeGeo）左右缘只相距 ~6cm，而 hash21
          在该尺度上剧烈振荡 → 同一片叶的左右缘相位差达弧度，V 杯被异步
          拍开合，狂风里读作"叶片变粗、成了阔叶"（2026-09-17 用户反馈）。
          锚点取 instanceMatrix 的平移列：整片叶共享一个相位，叶片整体
          摆动而不是展宽；非实例化网格（藤管/水草）回退逐顶点。 */
       #ifdef USE_INSTANCING
         vec3 wAnchor = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
       #else
         vec3 wAnchor = wPos;
       #endif
       float h1 = hash21(wAnchor.xz * 3.7);
       float hx = wAnchor.x * 0.42 + wAnchor.z * 0.19 + uWindPhase + h1 * 6.28;
       float hz = wAnchor.x * 0.15 + wAnchor.z * 0.36 + uWindPhase * 1.7 + h1 * 5.1;
       /* 摆幅权重：mode 改 uniform 运行时分流（旧版是三份 shader 变体） */
       float wCrownW = clamp((uWCrownY - wPos.y) / 2.5, 0.0, 1.6);
       float wTipW   = clamp((wPos.y - uWCrownY) / 2.5, 0.0, 1.6);
       float wBaseW  = clamp(position.y, 0.0, 1.6);
       float wt = uWMode > 1.5 ? wTipW : (uWMode > 0.5 ? wCrownW : wBaseW);
       float ampEff = uWAmp * wt * (0.16 + 2.8 * gust);
       /* ── 位移合成：在**风向坐标系**里做，再投影回世界 xz ──
          Wv = 风推的方向（全局，由 L1 按 16 档转向），Pv = 其水平法向。
          旧公式让 x 与 z 各自跑不同频率的正弦、再叠一层每株自己的慢变风向 aDir ——
          两者近频正交，合成轨迹是个**胖椭圆**，眼睛读作"绕圈"
          （用户实测："非常明显的规律性旋转运动及轨迹"）。
          现在沿风向是唯一的大分量（1.00），横向硬压到 0.16：轨迹从"面"压回"线"。
          aDir 一并删除 —— 全局风向已经由 L1 真实转向，每株再各自乱摆等于
          "每棵树头顶的天气都不一样"，那是噪声不是风。 */
       vec2 Wv = uWindVec;
       vec2 Pv = vec2(-Wv.y, Wv.x);
       float along = sin(uTime * uWSpeed + hx) * ampEff
                   * (0.86 + 0.14 * sin(uTime * 0.37 + h1 * 2.1));
       float cross = cos(uTime * (uWSpeed * 0.61) + hz) * ampEff * 0.16;
       /* 高频抖动：起风时"枝叶翻飞" + 下雨时"雨点砸在叶片上"。同样压进风向坐标系，
          横向抖幅只有沿向的 0.26 —— 旧版 6.3 / 7.1 rad/s 只差 13%，
          两个近频正交分量合成出**每秒一圈**的快速小圈，是"打转"最刺眼的那一层。
          flutter 是**刚度标度**：叶片 1.0，硬质假茎只需 0.3（茎不该像叶子一样扑腾）。 */
       float tremble = gust * 0.55 + uRain * 0.85;
       along += sin(uTime * 6.3 + hx * 2.3) * ampEff * tremble * uWFlutter;
       cross += cos(uTime * 4.1 + hz * 1.9) * ampEff * tremble * (uWFlutter * 0.26);
       vec2 wdv = Wv * along + Pv * cross;
       float dx = wdv.x, dz = wdv.y;
       /* 位移硬上限（米）：给水生/大叶植物用 —— "晃动只在池子里，不要穿模到岸边"。
          uWMaxDisp=0 表示不设上限；旧版是编译期分支，现在运行时判断（顶点着色器，零负担）。 */
       if (uWMaxDisp > 0.0){
         float dLen = sqrt(dx * dx + dz * dz);
         if (dLen > uWMaxDisp){ float kLim = uWMaxDisp / dLen; dx *= kLim; dz *= kLim; }
       }
       transformed.x += dx;
       transformed.z += dz;`
    );
  };
  /* program 缓存 key：风参数已全部降为 uniform，与具体数值无关 —— 所有风材质共用一份 program。
     'wind|v2' 前缀留给探针做"是否进风场"判定；amp/speed/mode 等审计口径读 userData.windParams。 */
  mat.customProgramCacheKey = () => 'wind|v2';
  return mat;
}
addWind(MAT.leaf,   0.13, 1.35, 'base');    // 竹叶
addWind(MAT.willow, 0.14, 0.95, 'crown');   // 柳条：0.30→0.24→0.14，狂风摆幅 ~0.2m 不再"摇呼啦圈"
addWind(MAT.willowLeaf, 0.07, 0.95, 'crown');   // 叶帘飘带：0.26→0.20→0.11→0.07（用户两轮"杂乱/摇呼啦圈"）
addWind(MAT.wisteria, 0.05, 1.15, 'crown', 3.2);  // 花穗轻摆：0.08→0.05（用户"非常杂乱"）
addWind(MAT.wisteriaLeaf, 0.045, 1.05, 'crown', 3.2);  // 羽状复叶卡：0.07→0.045，与花穗同频但更轻
addWind(MAT.peachLeaf, 0.05, 1.0, 'crown');            // 桃叶冠轻摆（同柳叶的 crown 支点）
/* ── 梅树入风场（2026-11-22 · 美术批次 #8）─────────────────────────────────
   梅整族此前不在表里：狂风暴雨时柳/荷/桃全在摆，墙角两株梅纹丝不动，
   同框出戏（与"荷花为啥不动"同款病）。接风只接**叶与干**：
   · plumLeaf 用 crown 支点（同桃叶）：梅叶聚在小枝端头，越靠枝梢越摆；
   · plumTrunk 幅度压到 0.02：主干只是"被风推得微微晃"，不是树干弯腰；
   · ⚠️ blossom 族（plumBlossomRed/Yellow/Bud/Withered）**刻意不接**：
     installBlossomDistanceScale 已占用它们的 onBeforeCompile（距离放大），
     addWind 会整个覆盖掉 ⇒ 远处梅花缩回 1.0，冬景最上镜的两株梅直接"消失"。
     花瓣纸薄贴在枝上，叶/干摆动已足够读出"梅树在风里活"。
   摆幅对齐桃叶档（0.05/0.045）：梅树形比桃小一号，过大就成"摇呼啦圈"。 */
addWind(MAT.plumLeaf, 0.045, 1.05, 'crown');            // 梅叶：枝梢轻摆
addWind(MAT.plumTrunk, 0.02, 0.55, 'base');            // 梅干：根部锚定，整体微晃
/* 桂（2026-11-23 · 批次 #19）：常绿密冠、革质厚叶 —— 摆幅比梅**小**（叶重、冠密、
   不像梅那样疏枝细梢），但比梅干活跃：叶冠是主体，风过时整团微动。
   ⚠️ osmanthusFlower **不接**：它和梅的花族一样会被 installBlossomDistanceScale
   占用 onBeforeCompile（addWind 会覆盖 ⇒ 远处花缩回 1.0）。花贴在叶腋上，
   叶动花随（同一棵树，视觉上足够）。 */
addWind(MAT.osmanthusLeaf,   0.038, 1.10, 'crown');   // 桂叶冠：比梅叶(0.045)略轻
addWind(MAT.osmanthusTrunk,  0.018, 0.50, 'base');    // 桂干：比梅干(0.02)更稳
addWind(MAT.reed,   0.15, 1.10, 'base');    // 水草
/* ⚠️ 荷叶 / 荷花 / 芭蕉 此前不在风场表里 —— 狂风暴雨里柳枝疯摆而池面/芭蕉纹丝不动，
   同框对比出戏（用户反馈）。
   ⚠️ 睡莲/荷叶/荷花**改用 tip 模式**（2026-09-17 用户："荷花和荷叶为啥不会随风晃动"）：
   原来给 lily 挂 crownY=0.6、lotus 挂 crownY=0.8，而荷花瓣在 y=0.48~1.08 ——
   crown 权重是 (crownY - y)/2.5，y 一旦高过 crownY 就被 clamp 成 0：
   **越高的花越是一动不动**，正好和真实相反。实测花瓣 y=1.08 处权重恒为 0，
   荷叶 0.075 处仅 0.21，狂风里整池死水。
   现在锚在水面（crownY=0，即 CFG.water）：叶盘 0.075→权重 0.03（贴水几乎不动）、
   荷花瓣 0.48→0.19、1.08→0.43，杆顶 1.14→0.46。
   幅度反算（ampEff = amp × wt × (0.16 + 2.8 × gust)，storm gust≈0.75 → 乘数 2.26）：
   荷叶 0.03×0.03×2.26≈0.002m（静止感）、荷花瓣 0.05×0.43×2.26≈0.049m（5cm 轻摆）、
   杆顶同量级 —— 全部远小于池心到岸石的距离，**不会甩到岸上草皮/石头里**。 */
addWind(MAT.lily,  0.030, 1.15, 'tip', 0.0, 0.05);   // 睡莲浮叶/荷杆/莲蓬茎：贴水轻漾，位移硬顶 5cm
addWind(MAT.lotus, 0.050, 1.25, 'tip', 0.0, 0.05);   // 荷花瓣/花蕾：越高越摆，位移硬顶 5cm
/* 程序化荷花的杆+萼（2026-11-08）：参数与 MAT.lily 那行**逐字相同**——
   杆本来就该和叶盘同频摆，换材质只是为了显隐能跟花走（见上面的 lotusStem 注释）。 */
addWind(MAT.lotusStem, 0.030, 1.15, 'tip', 0.0, 0.05);
/* 芭蕉（2026-09-17 用户："芭蕉树应该是叶子晃动，现在的晃动有问题"）：
   病根是**动错了对象、且权重反了** —— MAT.banana 只挂在假茎上、且用 crown 模式，
   权重 (3.6 - y)/2.5 在假茎根部 y=0 时 = 1.44（最大）、顶端 y=2.8 时只有 0.32：
   假茎从**土里**开始像钟摆一样甩，而真正的叶子（GLB 资产）材质不在风场表里、
   压根没动过。现在拆开：假茎是硬质草茎，只留 base 模式的极小幅度（顶端 ~7cm 微弯、
   根部权重 0 钉死在地），叶片的摆动在 makeBananaPlant 里给 GLB 材质单独注入。 */
/* flutter 0.30：假茎是硬质草茎，沿风向弯可以，像叶片一样高频扑腾就假了。
   第 7 参就是刚度标度，见 addWind 里 tremble 那两行。 */
addWind(MAT.banana, 0.025, 0.95, 'base', 5.2, 0, 0.30);  // 假茎：根部固定、顶端微弯，不再整根钟摆
/* 01-materials 模块体到此结束：上面的刻度把「贴图 → MAT/风场表」切开，
   下面 index.html 那一段（drawer/相机/渲染器/天空 PMREM）由 '渲染器' 与本节刻度夹住。 */
bootMark('材质库·风场表');
