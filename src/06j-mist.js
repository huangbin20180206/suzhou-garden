// 06j-mist: 低空云雾 · mist field（从 06j-herbs.js 原样搬出 · 2026-12-18 工程治理第 5–8 周硬化批四）
// 纯搬家，被搬的 187 行逐字节未改（原 06j-herbs.js L658–844）：makeMistSpriteTex / MIST_WHITE / MIST / makeMistField。
// 为什么独立：这一簇（雾片贴图 + MIST uniforms + 34 片实例化雾场 shader）与草花水生无共享状态，
//   闭包只有 THREE、TAU、mulberry32、WIND、POND_RADII、fbm3 六个名字；搬出后 06j-herbs 844 → 656 行，
//   加上门面转出 3 行后为 659 行，仍降到软限 800 以内 ⇒ 从模块债台账销账（还债的第一笔）。
// ⚠️ MIST / MIST_WHITE 仍是可写对象：这里导出的就是原对象本身（mist-guard / 12-env / 11-loop 按属性改写），不要重建。
// 依赖方向：06j-mist → 00-config / 01-materials / 05-water / 06h-rock / vendor；不 import 06j-herbs、不 import 06-vegetation ⇒ 不成环。
import { THREE } from '../vendor.js';
import { TAU, mulberry32 } from './00-config.js';
import { WIND } from './01-materials.js';
import { POND_RADII } from './05-water.js';
import { fbm3 } from './06h-rock.js';

/* ══════════════════════════════════════════════════════════════
   低空云雾 · mist field（2026-09-19）
   ══════════════════════════════════════════════════════════════
   ⚠️ 为什么**不是**把 scene.fog 调浓：
   均匀指数雾没有**上边界**，调浓就全画面泛白 —— mist 预设的 fogMul 从 4.4
   一路退回 1.3，根因就是主厅立面在 40m 处被洗成灰白（见该预设注释）。
   而"远看烟雾袅绕 / 近看处处是景"是**两个相反方向**的要求，同一个 uniform
   做不到，必须拆成几何层：
     · 远看：水面与岸线之上有一层**会飘、有厚度**的东西 → 看得见体积；
     · 近看：相机贴近时它必须**消失**，近景细节才留得住。
   所以这里是显式几何 + 贴图，而不是改雾参数：
     · 一片云絮 = 一张永远面向相机的软椭圆（**球形 billboard**），但做得扁而宽 →
       读出来是贴着水面的一屡雾，不是一颗棉花糖球；
       ⚠️ 必须球形而非"绕 Y 轴柱状 billboard"：默认机位在 (−20,17,32) 俯视约 30°，
       柱面 billboard 在俯视下会退化成一条线，等于没有雾。
     · 漂移 = **有界漫游**（正弦，不是线性平移）：云絮永远在自己那一亩地里晃，
       不会一路飘进粉墙或飘出园子；并按 **WIND.uWindVec** 偏置 —— 风向转了，雾跟着走。
     · 近淡出 = 每个实例按"到相机的距离"淡入 → 近观自动清空，近距离 judged 景才有细节。
*/
export function makeMistSpriteTex(){
  const W = 192, H = 128;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++){
    for (let x = 0; x < W; x++){
      const u = x / (W - 1), v = y / (H - 1);
      const ex = (u - 0.5) * 2, ey = (v - 0.5) * 2;
      /* 椭圆：纵向压扁 1.55 → 横长竖向薄的一屡，不是圆饼 */
      const r = Math.min(1, Math.sqrt(ex * ex + ey * ey * 1.55));
      let a = 1 - r;
      a = a * a * (3 - 2 * a);                        // smoothstep 边缘
      /* fbm 打破规整椭圆 —— 边界必须不规则，否则一堆肥皂泡排排站 */
      const n = fbm3(u * 4.6, v * 4.6, 0.0, 7031, 4);
      a *= 0.30 + 1.05 * n;
      /* 底部略浓、顶部稀薄：雾贴水面实，往上散 */
      a *= 1.20 - 0.55 * v;
      const o = (y * W + x) * 4, b = Math.max(0, Math.min(1, a));
      d[o] = d[o + 1] = d[o + 2] = 255;               // 色在 shader 里乘 uColor，贴图只用 alpha
      d[o + 3] = (b * 255) | 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}

export const MIST_WHITE = new THREE.Color(0xffffff);
export const MIST = {
  uTime:    { value: 0 },
  uOpacity: { value: 0.20 },
  uColor:   { value: new THREE.Color(0xDCE0E2) },
  uMap:     { value: null },
  uNear:    { value: 6.0 },      // 相机 6m 以内：完全消失（近景不被糊）
  uNearEnd: { value: 16.0 },     // 到 16m 才完全显示 —— 中远景才有"袅绕"
  /* ⚠️ 与枝叶共用同一个 uniform 对象：L1 风向一转，雾的漂移方向跟着转，
     不需要在这里再赋值（写了反而容易被别处覆盖）。 */
  uWindVec: WIND.uWindVec,
};
/* 批五十一：makeMistField 的雾片实例数据生成（N_POND 水雾 + N_SCATTER 散雾的 base/par 缓冲、独立随机流 mr）
   原样抽成同文件私有 helper；返回 { N, geo, base, par }，随机消耗次序逐字节未变。 */
function mistInstances(){
const N_POND = 20, N_SCATTER = 22, N = N_POND + N_SCATTER;
/* ⚠️ 独立随机流：绝不能消耗全局 rnd —— 否则全园布局（牌匾、驳岸石、柳枝、
   人物日程）的序列整体后移，那是一次不动声色的全场改动。 */
const mr = mulberry32(20260919);
const geo = new THREE.PlaneGeometry(1, 1);
const base = new Float32Array(N * 3);
const par  = new Float32Array(N * 4);
for (let i = 0; i < N; i++){
  const overWater = i < N_POND;
  let pos, rad, hw, hh, ang, ki, R;
  if (overWater){
    /* 水面雾：围绕池塘半圆分布，随机半径 */
    ang = mr() * Math.PI;                  // 半圆分布，只在一侧
    ki  = Math.floor((ang / TAU) * POND_RADII.length) % POND_RADII.length;
    R   = POND_RADII[ki];
    rad = Math.sqrt(mr()) * R * 0.8;       // 水面雾化范围更集中
    hw  = 3.6 + mr() * 4.0;                // 半宽 3.6~7.6m（原 3.6~9.2）
    hh  = 0.6 + mr() * 1.0;                // 半高 0.6~1.6m（原 0.9~2.6）
    pos = {
      x: Math.cos(ang) * rad,
      y: 0.16 + mr() * 0.55 + hh * 0.3,   // 中心略抬：下缘没入水面
      z: 3 + Math.sin(ang) * rad           // 池心在世界 z = +3
    };
  } else {
    /* 散雾区：园子地面的随机分布，模拟晨雾 */
    /* 缩小子区域，避免雾飘到建筑内部 */
    const margin = 5.0;
    const minX = -15 + margin, maxX = 20 - margin;
    const minZ = -15 + margin, maxZ = 10 - margin;
    pos = {
      x: minX + mr() * (maxX - minX),
      y: 0.1 + mr() * 0.8,                 // 地面雾高度更低
      z: minZ + mr() * (maxZ - minZ)
    };
    /* 散布雾的大小和高度 */
    rad  = 3.0 + mr() * 5.0;
    hw   = 2.0 + mr() * 3.0;                // 半宽 2.0~5.0m
    hh   = 0.4 + mr() * 0.8;                // 半高 0.4~1.2m
  }
  base[i * 3 + 0] = pos.x;
  base[i * 3 + 1] = pos.y;
  base[i * 3 + 2] = pos.z;
  par[i * 4 + 0] = hw;
  par[i * 4 + 1] = hh;
  par[i * 4 + 2] = mr() * TAU;              // 相位：各吹各自的
  par[i * 4 + 3] = 0.20 + mr() * 0.22;      // 个体不透明度：片数砍了 1/3，单片再收一档（0.30~0.60 → 0.20~0.42）
}
  return { N, geo, base, par };
}

export function makeMistField(){
  /* 雾场扩大版：从今天才有。用户反馈"雾只在水面"，于是把雾扩展到园子各处。
     策略：
     1. 保留池塘水面雾区（N_POND），但减少数量，让水面雾更自然。
     2. 增加散雾区（N_SCATTER），让雾随机分布在园子地面（草坪、石板路边界）。
     3. 减少雾的浓度，让雾气更轻薄、弥漫。
     这样可以避免"雾只覆盖水面"的感觉。 */
  /* 32+32 → 20+22（2026-09-21 走查 F5）：默认机位 40m 外，32 片贴水 billboard
     沿视线层层叠透，远半池被累加成近乎不透明的"磨砂玻璃"，正午也像起了大雾。 */
  const { N, geo, base, par } = mistInstances();   // 批五十一：原内联 47 行实例数据段（L83–129）原样抽去同文件 mistInstances()
  geo.setAttribute('aBase',  new THREE.InstancedBufferAttribute(base, 3));
  geo.setAttribute('aParam', new THREE.InstancedBufferAttribute(par, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms: MIST,
    vertexShader: `
      attribute vec3 aBase;
      attribute vec4 aParam;
      uniform float uTime;
      uniform vec2  uWindVec;
      uniform float uNear;
      uniform float uNearEnd;
      varying vec2  vUv;
      varying float vAlpha;
      void main(){
        vUv = uv;
        float ph = aParam.z;
        vec3 c = aBase;
        vec2 w   = uWindVec;
        vec2 wvP = vec2(-w.y, w.x);
        c.xz += w   * (sin(uTime * 0.085 + ph * 1.7) * 2.1);
        c.xz += wvP * (sin(uTime * 0.061 + ph * 2.3) * 1.5);
        c.y  += sin(uTime * 0.050 + ph * 0.9) * 0.22;
        /* 球形 billboard：沿风向/垂直风向两个不同频率 → 小幅游走，不是直线往返 */
        vec3 toCam = cameraPosition - c;
        float dist = length(toCam);
        vec3 dir   = toCam / max(dist, 1e-4);
        vec3 cr    = cross(vec3(0.0, 1.0, 0.0), dir);
        float lr   = length(cr);
        /* lr→0 只在相机正上方：此时基向量退化，给个定值兜底（normalize 会出 NaN） */
        vec3 right = lr > 1e-4 ? cr / lr : vec3(1.0, 0.0, 0.0);
        vec3 upv   = normalize(cross(dir, right));
        vec3 pos = c + right * (position.x * aParam.x * 2.0)
                     + upv   * (position.y * aParam.y * 2.0);
        vAlpha = aParam.w * smoothstep(uNear, uNearEnd, dist);
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3  uColor;
      uniform float uOpacity;
      varying vec2  vUv;
      varying float vAlpha;
      void main(){
        float a = texture2D(uMap, vUv).a * vAlpha * uOpacity;
        if (a < 0.004) discard;
        /* 不写 tonemapping/colorspace —— 与水面 shader 同一约定：统一交给链尾 OutputPass */
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true,
    depthWrite:  false,      // 互相之间不遮挡、不写深度，否则排序穿帮
    depthTest:   true,       // 被建筑/山石正常遮挡，才有"绕在树后面"的层次
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,  // ⚠️ 水面反射的镜像相机里三角面会翻向背面
    fog: false,              // 它自己就是雾，别再被 scene.fog 吃一道
  });
  MIST.uMap.value = makeMistSpriteTex();

  const im = new THREE.InstancedMesh(geo, mat, N);
  const MI = new THREE.Matrix4();
  for (let i = 0; i < N; i++) im.setMatrixAt(i, MI);   // 单位矩阵：shader 不读 instanceMatrix，补上只为包围球/遍历不出现零矩阵
  im.instanceMatrix.needsUpdate = true;
  im.frustumCulled = false;                            // 实例位置在 shader 里算，CPU 侧包围球是错的
  /* ⚠️ 必须关掉拾取：figure / stele 那几个"视线是否被挡"的门禁是靠 Raycaster 数的，
     云絮一旦参与射线，人物会凭空变成"被 2 处以上遮挡"而假红。 */
  im.raycast = () => {};
  im.castShadow = false; im.receiveShadow = false;
  im.renderOrder = 6;
  im.name = 'mistField';
  im.userData.aoSkip = true;
  return im;
}
