// 01a-surface.js — 材质库的前段：水面反射 / 辅助 pass / 高度雾 / 季节色调登记 / 远山材质（2026-12-18 硬化批十五，从 01-materials.js 原 L9–412 原样搬出，404 行逐字节未改）。
//
// 为什么单独成文件：这一簇是「全局渲染状态的登记处 + shader uniform 表」—— 水面反射 WATER_REFLECT_SHADER 的 230 行 uniform/GLSL、
//   水面与辅助 pass 的单例开关（waterSurface / auxPass / AUX_PASS_HIDDEN）、HFOG 高度雾 uniform 登记表（10-post 每帧从这里读指针）、
//   季节色调登记表 SEASON_TINT_REGISTRY / registerSeasonTint（材质创建时登记）、以及远山专用 ShaderMaterial 工厂 makeDistantMat。
//   它们只吃 THREE / CFG / waterNormalTex 与启动计时 BOOT·bootMark，不读 MAT 表 —— 放在 MAT 之前与搬家前的求值时点完全一致。
// 依赖方向：01a-surface → vendor / 00-config / 01b-textures（只借只读贴图）；不反向 import 01-materials。调用方一律仍从 01-materials.js 取。
// 门面约束：01-materials.js 原位 import 后 export 同一批 13 个绑定（不写 export … from）。
import { THREE } from '../vendor.js';
import { CFG, BOOT, bootMark } from './00-config.js';
import { waterNormalTex } from './01b-textures.js';

const MOON_RIPPLE_V1 = typeof location !== 'undefined' && new URLSearchParams(location.search).get('moonripple') === 'v1';
const GROUND_RIM_SOFT = typeof location === 'undefined' || new URLSearchParams(location.search).get('groundedge') !== 'legacy';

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
    fogColor:      { value: new THREE.Color(CFG.fog.color) },
    fogDensity:    { value: CFG.fog.density },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorld;
    #include <fog_pars_vertex>
    void main(){
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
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
    #include <fog_pars_fragment>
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
        ${MOON_RIPPLE_V1 ? `
        vec3 m1 = texture2D(tNormal, vWorld.xz * vec2(0.22, 0.95) + vec2(uTime * 0.022, -uTime * 0.018)).xyz * 2.0 - 1.0;
        vec3 m2 = texture2D(tNormal, vWorld.xz * vec2(0.45, 1.65) + vec2(-uTime * 0.029, uTime * 0.021)).xyz * 2.0 - 1.0;
        vec2 mXZ = nrm.xz * 0.12 + m1.xy * 0.45 + m2.xy * 0.30;
        vec3 nM = normalize(vec3(mXZ.x, 0.78, mXZ.y));
        vec3 R = reflect(-V, nM);
        float ms = max(dot(normalize(R), normalize(uMoonDir)), 0.0);
        float glit = pow(ms, 72.0) * 0.95 + pow(ms, 14.0) * 0.16;
        ` : `
        vec2 mp1 = vWorld.xz * vec2(0.27, 0.83) + vec2(uTime * 0.021, -uTime * 0.017);
        vec3 m1 = texture2D(tNormal, mp1).xyz * 2.0 - 1.0;
        vec2 rotXZ = mat2(0.80, -0.60, 0.60, 0.80) * vWorld.xz;
        vec2 mp2 = rotXZ * vec2(0.51, 1.37) + m1.xy * 0.06 + vec2(-uTime * 0.027, uTime * 0.019);
        vec3 m2 = texture2D(tNormal, mp2).xyz * 2.0 - 1.0;
        vec2 mXZ = nrm.xz * 0.14 + m1.xy * 0.42 + m2.xy * 0.34;
        vec3 nM = normalize(vec3(mXZ.x, 0.84, mXZ.y));
        vec3 R = reflect(-V, nM);
        float ms = max(dot(normalize(R), normalize(uMoonDir)), 0.0);
        float glit = pow(ms, 110.0) * 1.05 + pow(ms, 28.0) * 0.14;
        `}
        col += uMoonColor * glit * uMoonVis * (0.45 + 0.55 * fres);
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
      #include <fog_fragment>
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

/* 批次六：外围远景草皮地平线柔化溶雾（逃生口 ?groundedge=legacy）。
   ground 尺寸 104×79m（|x|≤52, |z|≤39.5），花圃到 x1=47.4、马厩到 x=44.5；
   噪声幅值 |grN| ≤ 0.65，故 |x|≤47.45 与 |z|≤33.35 范围内 grRim 恒为 0（园内/花圃/马厩零改动），
   外沿指针共享天球 uHorizon（随昼夜/天气/季节实时同步），100% 溶入地平带消除纸片硬边。 */
export function installGroundRimFade(mat, horizonUni){
  if (!GROUND_RIM_SOFT || !mat || mat.userData.groundRimFade) return mat;
  mat.userData.groundRimFade = true;
  const prevCB = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (shader, renderer){
    if (prevCB) prevCB.call(this, shader, renderer);
    shader.uniforms.uRimHorizon = horizonUni || { value: new THREE.Color(CFG.fog.color) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGroundXZ = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundXZ;\nuniform vec3 uRimHorizon;')
      .replace('#include <fog_fragment>',
        '#include <fog_fragment>\n' +
        '#ifdef USE_FOG\n' +
        '  float grN = sin(vGroundXZ.x * 0.23 + vGroundXZ.y * 0.17) * 0.40 + cos(vGroundXZ.x * 0.11 - vGroundXZ.y * 0.29) * 0.25;\n' +
        '  float grX = smoothstep(48.1, 51.3, abs(vGroundXZ.x) + grN);\n' +
        '  float grZ = smoothstep(34.0, 38.8, abs(vGroundXZ.y) + grN);\n' +
        '  float grRim = clamp(max(grX, grZ), 0.0, 1.0);\n' +
        '  gl_FragColor.rgb = mix(gl_FragColor.rgb, uRimHorizon, pow(grRim, 1.25));\n' +
        '#endif');
  };
  mat.customProgramCacheKey = function (){ return (prevKey ? prevKey.call(this) : '') + '|grim'; };
  return mat;
}
