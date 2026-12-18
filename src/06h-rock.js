// 06h-rock: 太湖石族（W6 拆分，2026-10-12）
// 从 src/06-vegetation.js 搬出。门面约束（方案§3.2）：原文件 import 后 export，不写 export ... from。
//   2026-12-18 硬化批八：这四个确定性噪声与 surfaceNets / makeTaihuHeroGeo 已整簇搬去 06h-hero-stone.js（fbm3 仍经本文件门面转出）；
//   留在这里的峰群/卧石/驳岸石只用 fbm3；本文件 import 后 export 同一批绑定，调用方零改动。
// ⚠️ makeTaihuPeak 一并搬入：makeRockChain / makeRockery 都在调它，留在 06 就得 06h → 06
//    反向依赖，而 06 要门面 06h ⇒ 成环。
import { THREE } from '../vendor.js';
import { TAU, rr } from './00-config.js';
import { MAT } from './01-materials.js';
import { mesh } from './03-factory.js';

/* 硬化批八：hash3i / vnoise3 / fbm3 / segDist / surfaceNets / makeTaihuHeroGeo 的定义已搬去 06h-hero-stone.js（门面约束：import 后 export 同一批绑定，不写 export … from）。 */
import { makeTaihuHeroGeo, fbm3 } from './06h-hero-stone.js';
export { makeTaihuHeroGeo, fbm3 };

/* ── 卧石 / 点石（polish10，2026-12-07）──────────────────────────────
   旧做法：IcosahedronGeometry(r, 0) 非索引 60 顶点逐点乘 rr(lo,hi) ——
   同一个角点在 5 个三角里各抖各的 ⇒ 面与面之间裂开小缝，配 flatShading
   读成"二十面体纸模"，与旁边的太湖峰（80×56 段、贴图 + 腔体 AO）完全两种语言。
   新做法：
   ① **随机流一颗不多一颗不少**：仍按旧顶点数（60）调用调用方给的 rr，
      再把每个角点 5 次取值取平均，作为该角点的"体量系数" ⇒ 石形大势与旧版同源，
      全局 rr 序列不漂（布局指纹只改几何键，不改实例位置）。
   ② 细分到 1280 面的索引 icosphere（IcosahedronGeometry detail 7，642 顶点），先按 12 个角点系数做
      球面平滑插值（权重 ~ (dot+1)^6），再叠私有 fbm3 溶蚀起伏 + 一道横向层理，
      底部压平埋进土里 —— 不再有面缝，平滑法线。
   ③ 腔体 AO 不走顶点色（MAT.taihu 不开 vertexColors，且顶点色不在合批保留属性里）；
      明暗全靠几何本身 + taihu 贴图/法线贴图。
   逃生口：?boulder=ico ⇒ 完全回到旧二十面体。 */
export const BOULDER_LEGACY = typeof location !== 'undefined'
  && /[?&]boulder=ico(?:&|#|$)/.test(location.search || '');
const _ICO1 = new THREE.IcosahedronGeometry(1, 0);
const _ICO_CORNERS = (()=>{
  const p = _ICO1.attributes.position, out = [];
  for (let i = 0; i < p.count; i++){
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let hit = -1;
    for (let c = 0; c < out.length; c++){
      const o = out[c];
      if (Math.abs(o.x - x) + Math.abs(o.y - y) + Math.abs(o.z - z) < 1e-4){ hit = c; break; }
    }
    if (hit < 0){ hit = out.length; out.push({ x, y, z, sum: 0, n: 0, of: [] }); }
    out[hit].of.push(i);
  }
  return out;          // 12 个角点，每个记下它在非索引 60 顶点里的出现位置
})();
export const BOULDER_RAND_COUNT = _ICO1.attributes.position.count;   // 60：旧版每块石头吃 rr 的次数
let _sphereCache = null;
function _icoSphere(){
  if (_sphereCache) return _sphereCache;
  const src = new THREE.IcosahedronGeometry(1, 7).attributes.position;   // three 的 detail 是每边 n+1 段：7 ⇒ 20×8² = 1280 面
  const key = (x, y, z)=> Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4);
  const map = new Map(), pos = [], idx = [];
  for (let i = 0; i < src.count; i++){
    const x = src.getX(i), y = src.getY(i), z = src.getZ(i), k = key(x, y, z);
    let v = map.get(k);
    if (v === undefined){ v = pos.length / 3; map.set(k, v); pos.push(x, y, z); }
    idx.push(v);
  }
  _sphereCache = { pos: new Float32Array(pos), idx };
  return _sphereCache;
}
/* r：半径；draw：调用方的 rr(lo,hi)（只调 BOULDER_RAND_COUNT 次）；lo/hi：旧版系数区间；
   ySq：竖向压扁（旧版 0.7 / 0.6）；seed：私有噪声种子（不耗全局流） */
export function makeBoulderGeo(r, draw, lo, hi, ySq, seed){
  if (BOULDER_LEGACY){
    const geo = new THREE.IcosahedronGeometry(r, 0);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++){
      const n = draw(lo, hi);
      p.setXYZ(k, p.getX(k) * n, p.getY(k) * n * ySq, p.getZ(k) * n);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const vals = new Float32Array(BOULDER_RAND_COUNT);
  for (let k = 0; k < BOULDER_RAND_COUNT; k++) vals[k] = draw(lo, hi);
  const cf = _ICO_CORNERS.map(c => c.of.reduce((a, i)=> a + vals[i], 0) / c.of.length);
  const { pos: unit, idx } = _icoSphere();
  const n = unit.length / 3, pos = new Float32Array(unit.length), uv = new Float32Array(n * 2);
  const sd = (seed | 0) * 31 + 7;
  for (let v = 0; v < n; v++){
    const ux = unit[v * 3], uy = unit[v * 3 + 1], uz = unit[v * 3 + 2];
    // ① 角点系数球面插值（大势）
    let ws = 0, acc = 0;
    for (let c = 0; c < 12; c++){
      const C = _ICO_CORNERS[c], d = ux * C.x + uy * C.y + uz * C.z + 1;
      const w = d * d * d * d * d * d;
      ws += w; acc += w * cf[c];
    }
    let k = acc / ws;
    // ② 溶蚀起伏（中频圆钝 + 高频细皴，tanh 削尖）+ 一道层理
    const f1 = fbm3(ux * 1.6 + sd, uy * 1.6, uz * 1.6, sd, 3) - 0.5;
    const f2 = fbm3(ux * 4.2, uy * 4.2 + sd, uz * 4.2, sd + 5, 2) - 0.5;
    const bed = 0.035 * Math.sin(uy * 9.0 + f1 * 4.0 + sd);
    k *= 1 + Math.tanh((f1 * 0.42 + f2 * 0.12 + bed) * 1.6) * 0.6;
    let x = ux * k * r, y = uy * k * r * ySq, z = uz * k * r;
    // ③ 底部压平（埋脚）：低于 -0.55r·ySq 的部分收成平底，不悬空不露尖
    const floor = -0.55 * r * ySq;
    if (y < floor) y = floor + (y - floor) * 0.25;
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    // 贴图坐标：两组平面投影按法向混合的近似（石面贴图本身无方向性，接缝不可见）
    uv[v * 2] = (x + z * 0.6) / (r * 1.4) * 0.8;
    uv[v * 2 + 1] = (y + z * 0.4) / (r * 1.4) * 0.8;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* 焊合 + 溶蚀（polish10b）：把任意球形原型（Sphere / Icosahedron，索引或非索引）
   按位置焊成索引几何（消掉 UV 接缝与非索引面缝），再沿单位方向叠私有 fbm3 起伏、竖向压扁。
   全部确定性、不耗全局随机流；调用方若要保持旧的 rr 消耗量，自己在外面空转。 */
export function weldErodeStone(geo, { seed = 1, amp = 0.10, freq = 1.7, ySq = 0.71 } = {}){
  const src = geo.attributes.position;
  const ix = geo.index;
  const key = (x, y, z)=> Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4);
  const map = new Map(), pos = [], idx = [];
  const count = ix ? ix.count : src.count;
  for (let t = 0; t < count; t++){
    const i = ix ? ix.getX(t) : t;
    const x = src.getX(i), y = src.getY(i), z = src.getZ(i), k = key(x, y, z);
    let v = map.get(k);
    if (v === undefined){ v = pos.length / 3; map.set(k, v); pos.push(x, y, z); }
    idx.push(v);
  }
  // 去掉退化三角（极点焊合后两点重合）
  const clean = [];
  for (let t = 0; t < idx.length; t += 3){
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a !== b && b !== c && a !== c) clean.push(a, b, c);
  }
  const n = pos.length / 3, out = new Float32Array(pos.length), uv = new Float32Array(n * 2);
  const sd = (seed | 0) * 17 + 3;
  for (let v = 0; v < n; v++){
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const L = Math.hypot(x, y, z) || 1, ux = x / L, uy = y / L, uz = z / L;
    const f1 = fbm3(ux * freq + sd, uy * freq, uz * freq, sd, 3) - 0.5;
    const f2 = fbm3(ux * freq * 2.6, uy * freq * 2.6 + sd, uz * freq * 2.6, sd + 9, 2) - 0.5;
    const k = 1 + Math.tanh((f1 * 1.0 + f2 * 0.35) * 2.2) * amp;
    const X = x * k, Y = y * k * ySq, Z = z * k;
    out[v * 3] = X; out[v * 3 + 1] = Y; out[v * 3 + 2] = Z;
    uv[v * 2] = (X + Z * 0.6) * 0.55; uv[v * 2 + 1] = (Y + Z * 0.4) * 0.55;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(clean);
  g.computeVertexNormals();
  return g;
}

/* 特景假山：多根太湖石峰簇拥成景（主峰高、侧峰矮，缝隙即成"漏透"）
   ⚠️ 第十二轮（用户反馈）：南岸两座 makeRockery 主峰都是 h7.2/r0.66 完全一样。
   加 style 变体（0=云头主峰 / 1=横纹主峰 / 2=瘦漏主峰）：峰群的高/位/旋转/seed
   相位全部随 style 偏移，两座假山逐项可辨；另加 seed 相位让皱褶不同。 */
export function makeRockery(x, z, style = 0){
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // 基座土坡（加大：假山要有"坐"在土里的体量感，不是浮在草地上的石堆）
  // polish10：16×9 段压扁后剪影成折线；36×12 段（?boulder=ico 回旧）
  const mound = mesh(new THREE.SphereGeometry(3.6, BOULDER_LEGACY ? 16 : 36, BOULDER_LEGACY ? 9 : 12, 0, TAU, 0, Math.PI/2), MAT.grass, { cast:false });
  mound.scale.set(1, 0.24, 1);
  mound.position.y = -0.10;
  g.add(mound);

  // style 变体：主峰形态/身高/半径/朝向各异
  // style=0 「云头峰」瘦高展冠 h~7.5 主峰正面朝南
  // style=1 「横纹峰」敦厚叠层 h~6.2 主峰偏侧、更宽
  // style=2 「瘦漏峰」高瘦漏透 h~6.8 主峰纤细
  const peaks = style === 1 ? [
    { h: 6.1, r: 0.70, x: 0.18, z:-0.30, ry: 0.8, mat: MAT.taihu },
    { h: 5.0, r: 0.48, x: 1.35, z: 0.55, ry:-1.2, mat: MAT.taihuDark },
    { h: 3.8, r: 0.52, x:-1.10, z: 0.42, ry: 2.2, mat: MAT.taihu },
    { h: 4.6, r: 0.42, x:-0.20, z: 0.95, ry: 3.6, mat: MAT.taihu },
    { h: 2.9, r: 0.40, x: 0.75, z:-1.05, ry: 4.8, mat: MAT.taihuDark },
  ] : style === 2 ? [
    { h: 6.8, r: 0.30, x:-0.30, z: 0.10, ry: 1.2, mat: MAT.taihu },   // 纤细主峰
    { h: 4.9, r: 0.44, x: 1.10, z:-0.40, ry: 2.6, mat: MAT.taihuDark },
    { h: 5.5, r: 0.36, x:-0.95, z:-0.65, ry:-0.9, mat: MAT.taihu },
    { h: 3.6, r: 0.46, x: 0.55, z: 0.95, ry: 4.2, mat: MAT.taihu },
    { h: 4.1, r: 0.33, x: 0.10, z:-1.00, ry: 5.1, mat: MAT.taihuDark },
  ] : [   // style=0 云头峰
    { h: 7.4, r: 0.62, x: 0.00, z: 0.00, ry: 0.0, mat: MAT.taihu },
    { h: 5.2, r: 0.50, x: 1.18, z: 0.42, ry: 1.4, mat: MAT.taihu },
    { h: 4.0, r: 0.46, x:-0.92, z: 0.66, ry: 2.8, mat: MAT.taihuDark },
    { h: 6.0, r: 0.44, x:-0.20, z:-0.92, ry: 3.9, mat: MAT.taihu },
    { h: 3.2, r: 0.40, x: 0.85, z:-0.70, ry: 5.0, mat: MAT.taihu },
  ];
  const seedBase = style * 137 + 13;
  peaks.forEach((pk, pi)=>{
    const m = mesh(makeTaihuPeak(pk.h, pk.r, pi * 7 + seedBase),
                    pk.mat === MAT.taihuDark ? MAT.taihuLobeDark : MAT.taihuLobe, { name:'taihuPeak' });
    m.position.set(pk.x, 0.1, pk.z);
    m.rotation.y = pk.ry + style * 0.37;    // 每座假山整群再转一点，避免呈现同向
    g.add(m);
  });

  // 卧石点缀（两座假山用量不同，避免雷同）
  const nB = style === 1 ? 5 : 3;
  for (let i = 0; i < nB; i++){
    const r = rr(0.4, 0.7);
    const geo = makeBoulderGeo(r, rr, 0.82, 1.2, 0.7, seedBase + i * 11);
    // 旧版用 MAT.rock/rockDark（flatShading 灰石），与峰群的太湖石贴图不是一路；?boulder=ico 时照旧
    const m = mesh(geo, BOULDER_LEGACY ? (i % 2 === 0 ? MAT.rock : MAT.rockDark)
                                       : (i % 2 === 0 ? MAT.taihu : MAT.taihuDark), { name:'taihuBoulder' });
    m.position.set(rr(-2.2, 2.2), r * 0.45, rr(-2.0, 2.0));
    m.rotation.set(rr(-0.3,0.3), rr(0, TAU), rr(-0.3,0.3));
    g.add(m);
  }
  return g;
}

/* 假山连片：一串峰石沿池岸接到桥头 */
export function makeRockChain(points){
  const g = new THREE.Group();
  points.forEach((pt, i)=>{
    /* ⚠️ 这里试过用 SDF 立峰替换峰群（"统一石头语言"），实测**失败**并被回退：
       SDF 石头在 0.15m 网格 + 锥台并集下渲染成一排片状"墓碑"，体量、峰势全丢；
       draw calls 195→580、三角形 +70 万。结论：几何层换不动，语言统一改走
       **材质 + 腔体 AO**（见 makeTaihuPeak 里的 bakeCavity 与 MAT.taihuLobe）。 */
    const pk = mesh(makeTaihuPeak(pt.h, pt.r, i + 1),
                    i % 3 === 0 ? MAT.taihuLobeDark : MAT.taihuLobe, { name:'taihuPeak' });
    pk.position.set(pt.x, 0.05, pt.z);
    pk.rotation.y = rr(0, TAU);
    g.add(pk);
    for (let k = 0; k < 2; k++){
      const br = rr(0.32, 0.62);
      const bg = makeBoulderGeo(br, rr, 0.78, 1.28, 0.7, 500 + i * 7 + k);
      const bm = mesh(bg, MAT.taihu, { name:'taihuBoulder' });
      bm.position.set(pt.x + rr(-1.3, 1.3), br * 0.42, pt.z + rr(-1.3, 1.3));
      bm.rotation.set(rr(-0.3, 0.3), rr(0, TAU), rr(-0.3, 0.3));
      g.add(bm);
    }
  });
  return g;
}

/* 太湖石峰：瘦高、上端展如冠、轮廓扭曲起皱
   参考冠云峰（高 6.5m / 基座 0.8m，高宽比约 8:1）的"瘦漏透皱"造型 */
/* 太湖石峰：取「云头雨脚」经典造型 —— 下部收细如雨脚，上部展开如云头，
   配多频皱褶与深凹孔洞，对应赏石的瘦、漏、透、皱。云头即祥云，是冠云峰、瑞云峰等名石得名之由 */
export function makeTaihuPeak(height = 4.5, baseR = 0.42, seed = 0){
  // 分辨率必须撑得住下面的细节：皱褶最高到 sin(a*31)，一周只有 12 个采样点会直接走样。
  // 72×40 ≈ 5.8k 三角形/峰，十几块峰约 10 万面，可以接受。
  // 56 边可无走样地承载到 a*23 的谐波；80 段保证竖向皱褶有足够采样。
  const segs = 80, sides = 56;
  const verts = [], idx = [], uvs = [];
  const ph = seed * 1.7;                            // 每块石给不同相位，避免雷同

  // 半径剖面：雨脚（底细）→ 腰微收 → 云头（上展）→ 收尖
  const radiusAt = (t)=>{
    const foot  = 0.52 + 0.48 * Math.pow(Math.min(1, t / 0.26), 0.5);
    const waist = 1 - 0.16 * Math.sin(Math.PI * Math.min(1, t / 0.62));
    const crown = Math.pow(Math.max(0, t - 0.42) / 0.58, 1.05);
    const cap   = 1 - 0.78 * Math.pow(Math.max(0, t - 0.88) / 0.12, 1.6);   // 收成圆肩，不留尖
    return baseR * foot * waist * (1 + 1.25 * crown) * Math.max(0.04, cap);
  };

  // 孔洞（漏）—— 第十二轮增强：太湖石"漏透"是它区别于普通石头的气质，
  // 圆润化时不能把头砍掉。口径加大、深度加深、孔缘陡峭（锐利的洞穴口，
  // 光从一侧进来时另一侧看得到"透"的暗口）。
  const holes = [];
  for (let i = 0; i < 42; i++){
    holes.push({ a: rr(0, TAU), t: rr(0.10, 0.93), r: rr(0.20, 0.46), d: rr(0.58, 0.95) });
  }

  for (let i = 0; i <= segs; i++){
    const t = i / segs;
    const y = height * t;
    const r = radiusAt(t);
    const tw = t * 1.5 + ph;                       // 整体扭转
    for (let k = 0; k < sides; k++){
      const a = (k / sides) * TAU + tw;
      // 皱：越靠上越强
      // ⚠️ 第十二轮「圆润化」（用户反馈：太湖石尖锐突出形态太多）——
      //    原来 5 个谐波直接叠加，高频（a*23/a*17/a*12）峰值叠出大量刺突。
      //    两招：① 高频项振幅整体降档 ② tanh 饱和平滑 —— 尖刺压成圆钝凸起，
      //    低频大形（横脊/云头三瓣）保留，太湖石「瘦漏透皱」气质不丢。
      const wrinkleRaw = 1
        + (0.16 + 0.20 * t) * Math.sin(a * 3 + t * 9 + ph)      // 低频大形
        + (0.11 + 0.14 * t) * Math.cos(a * 5 - t * 6 + ph)      // 低频大形
        + (0.085 + 0.05 * t) * Math.sin(a * 8 + t * 14 + ph)    // 中频凹凸（形态主力：保皱）—— 原 0.062 不足，抬回
        + (0.050 + 0.06 * t) * Math.cos(a * 13 - t * 20 + ph)   // 中高频皴纹 —— 砍尖但留质
        + 0.020 * Math.sin(a * 19 + t * 31 + ph)                // 高频只剩很轻一点（原 0.046）
        + 0.008 * Math.cos(a * 25 - t * 37 + ph)                // 最高频几乎归零（原 0.032）
        // 竖向细纹：沟槽感（0.014→0.020 微抬，是"皱"的竖向笔触）
        + 0.020 * Math.sin(a * 19 + ph * 2.7) * (0.35 + 0.65 * Math.sin(t * 6.0 + ph));
      /* tanh 只压**尖刺峰值**：中频（8/13 谐波）在 ±0.15 附近仍在 tanh 线性带内，
         所以皴纹保留；真正被削的是高频叠加出来的尖点。 */
      const wrinkle = 1 + Math.tanh((wrinkleRaw - 1) * 1.15) * 0.72;
      // 云头：上部三瓣起伏
      const lobeAmt = Math.pow(Math.max(0, t - 0.5) / 0.5, 1.1);
      const lobe = 1 + lobeAmt * 0.24 * Math.cos(a * 3 + 0.9 + ph);
      // 孔洞凹陷
      let dimple = 0;
      for (const h of holes){
        let da = Math.abs(a - h.a) % TAU;
        if (da > Math.PI) da = TAU - da;
        const dt = (t - h.t) * 1.8;
        const dist = Math.sqrt(da * da + dt * dt);
        if (dist < h.r) dimple = Math.max(dimple, Math.pow(1 - dist / h.r, 1.25) * h.d);  // ^1.25 孔缘更陡
      }
      const rad = r * wrinkle * lobe * (1 - dimple);
      verts.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
      uvs.push((k / sides) * 2.5, t * 2.5);
    }
  }
  for (let i = 0; i < segs; i++){
    for (let k = 0; k < sides; k++){
      const a = i * sides + k, b = i * sides + (k + 1) % sides;
      const c = (i + 1) * sides + k, d = (i + 1) * sides + (k + 1) % sides;
      idx.push(a, c, b,  b, c, d);
    }
  }

  const topIdx = verts.length / 3;
  verts.push(0, height * 0.985, 0);          // 顶心略低于顶环 → 平缓圆顶而非尖突
  /* ⚠️ 顶心必须**同时** push 一个 uv。原来只 push 了 position ——
     整个几何体 position 4537 / uv 4536，顶扇那几个顶点采到越界的 uv；
     烘进合并几何后表现为两个 mergedStatic 各差 11 / 4 条 uv。
     这种错不报错、不 NaN，是"最难查"的一类，所以下面加了机器校验。 */
  uvs.push(1.25, 0.985 * 2.5);
  for (let k = 0; k < sides; k++){
    idx.push(segs * sides + k, topIdx, segs * sides + (k + 1) % sides);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  /* ── 腔体 AO（顶点色）──
     径向峰是星形曲面，"凹不凹"可以直接用**半径与邻域的差**判断：
     某点半径明显小于角向/竖向邻居的平均 → 它在沟里 / 孔里 → 压暗。
     这不是真 AO，但足以让峰群与 SDF 立峰共用同一套明暗语言（近景不再"融蜡"）。
     ⚠️ 数组必须在**顶心 push 之后**按最终顶点数分配 —— 我第一版把它写在顶心之前，
     于是 color 比 position 少 1 条，正好复现本文件顶部记过的那类错（"顶心漏 push uv"）。
     计数不一致不会报错、不 NaN，只会让合并校验告警/几何悄悄错位。 */
  const pcol = new Float32Array(verts.length);
  pcol.fill(1);
  const radOf = (ii, kk)=> Math.hypot(verts[(ii * sides + kk) * 3], verts[(ii * sides + kk) * 3 + 2]);
  for (let i = 0; i <= segs; i++){
    for (let k = 0; k < sides; k++){
      const r0 = radOf(i, k);
      const kp = (k + 1) % sides, km = (k - 1 + sides) % sides;
      const ip = Math.min(segs, i + 1), im = Math.max(0, i - 1);
      const avg = (radOf(i, kp) + radOf(i, km) + radOf(ip, k) + radOf(im, k)) * 0.25;
      const cav = Math.max(0, Math.min(1, (avg - r0) / (baseR * 0.45)));
      const shade = 1 - 0.42 * cav;
      const vi = i * sides + k;
      pcol[vi * 3] = shade; pcol[vi * 3 + 1] = shade; pcol[vi * 3 + 2] = shade;
    }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(pcol, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

