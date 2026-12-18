// 15h-horse-skin.js — 马的模型层·皮肤簇（2026-12-18 硬化批十，从 15b-horse-rig.js 原 L493–964 原样搬出，逐字节未改）。
//
// 为什么单独成文件：给真马「补零件 + 上花纹」到着色器伪蒙皮的整簇自成一体 ——
//   taperedTube / snapAnchor / sideSurfacePoint / lowestSurfacePoint / HORSE_ANCHOR_APPROX /
//   decorateHorseGeometry / horseWeights / horsePivots / bakeHorseShading / installHorseRig。
//   只依赖 THREE / mergeGeometries / mulberry32；搬出后 15b-horse-rig.js 1006 → 537 行，退出模块债台账。
// 依赖方向：15b → 本模块 → vendor / 00-config；不反向 import 15b / 15c，无环。
import { THREE, mergeGeometries } from '../vendor.js';
import { mulberry32 } from './00-config.js';

/* ══ 给真马"补零件 + 上花纹"（2026-10-11 · 老黄："我看到的马依旧没有眼睛，没有嘴巴，
   没有鬃毛，没有灵活的尾巴……而且所有的马都是单一颜色的，这个在自然界也很难存在吧"）
   ══════════════════════════════════════════════════════════════════════════════
   先把事实摆清（outputs/_diag/glb-stat.mjs 实测）：`assets/Horse.glb` 是 Tripo 生成的
   **单网格 6049 顶点 / 5609 三角**低模，材质只有一个 baseColorFactor（**纯色**），
   文件里唯一那张图叫 `model_Normal_Bake`、**没有任何材质引用它**（571KB，占整个文件 72%）
   ⇒ 想要眼睛/鬃毛/尾巴/花纹，**只能自己补**（不换资产的前提下）。

   ── 两条做法（都很关键）────────────────────────────────────────────────────
   ① **补件并进马的同一份几何**（不是挂在组上）：这样 horseWeights 的部位门、
      bakeHorseShading 的明暗、bendHeadDown 的低头、installHorseRig 的伪蒙皮
      **全都自动照顾到它** —— 鬃毛跟着脖子一起低下去、尾巴跟着尾根一起甩。
   ② **上色从"单色乘子"改成"逐顶点烘绝对颜色"**：原来顶点色是"乘在材质色上的明暗系数"，
      而乘子**只能压暗、不能提亮** ⇒ **白斑/白袜这种"比底色亮"的花纹根本做不出来**
      （黑马配白袜在数学上就不可能）。现在把最终颜色（底色 × 明暗 × 花纹 × 鬃尾蹄口鼻）
      直接烘进 color 属性、材质色置白 ⇒ 白斑白袜、深鬃深尾都能成立。
   ⚠️ 三条纪律：① 只用**私有随机流**、且确定性；② 锚点**实测**（眼睛/鼻孔先在网格里
      找"那一小片最近顶点"取质心）——手填坐标换模型就静默错位；③ 颜色用 THREE.Color
      直接写（它已经在工作空间=线性），别自己再转一次。 */

/** 锥形管：沿折线放圈、半径逐点给（补件的基本积木：发丝/尾巴）。 */
export function taperedTube(pts, radii, radial = 5){
  const pos = [], nrm = [], uv = [], idx = [];
  const N = pts.length, up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++){
    const tan = pts[Math.min(i + 1, N - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
    let n1 = new THREE.Vector3().crossVectors(tan, up);
    if (n1.lengthSq() < 1e-8) n1 = new THREE.Vector3(1, 0, 0);
    n1.normalize();
    const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
    for (let k = 0; k < radial; k++){
      const a = (k / radial) * Math.PI * 2;
      const d = n1.clone().multiplyScalar(Math.cos(a)).addScaledVector(n2, Math.sin(a));
      pos.push(pts[i].x + d.x * radii[i], pts[i].y + d.y * radii[i], pts[i].z + d.z * radii[i]);
      nrm.push(d.x, d.y, d.z);
      uv.push(k / radial, i / Math.max(1, N - 1));
    }
  }
  for (let i = 0; i < N - 1; i++)
    for (let k = 0; k < radial; k++){
      const k2 = (k + 1) % radial;
      idx.push(i * radial + k, (i + 1) * radial + k, i * radial + k2,
               i * radial + k2, (i + 1) * radial + k, (i + 1) * radial + k2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** 把一个近似锚点"吸"到真实表面上：取**最近的 n 个顶点求质心**。
    ⚠️⚠️ n 必须小（一般取 1~3）！取 36 个顶点的质心会在**凸面上落到曲面内侧** ——
    本轮实测：眼睛/鼻孔按 36 点质心放 ⇒ 小球整颗**埋进头里**、出图判读"完全没有眼睛、
    没有鼻孔、没有嘴"（而代码明明建了）。取"最近的那一个顶点"就必定落在网格表面上。
    ⚠️ 但"最近顶点"对**侧面凸起件**仍不够用（见 sideSurfacePoint）：低模上离目标最近的顶点
    常常落在**鼻梁/顶面**上，于是侧面件的 |x| 只落到 0.035、而那一带的侧面其实在 0.079 ⇒ 照旧埋进去。 */
export function snapAnchor(geo, p, n = 1){
  const pos = geo.attributes.position, cand = [];
  for (let i = 0; i < pos.count; i++){
    const dx = pos.getX(i) - p[0], dy = pos.getY(i) - p[1], dz = pos.getZ(i) - p[2];
    cand.push([dx * dx + dy * dy + dz * dz, i]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  let sx = 0, sy = 0, sz = 0;
  const k = Math.min(n, cand.length);
  for (let i = 0; i < k; i++){ const j = cand[i][1]; sx += pos.getX(j); sy += pos.getY(j); sz += pos.getZ(j); }
  return [sx / k, sy / k, sz / k];
}

/** 取"**侧表面点**"：在 |y−ty|<dy 且 |z−tz|<dz 的顶点里挑 **|x| 最大**的那个（= 那一带最外侧的面）。
    眼睛/鼻孔这类"贴在头侧"的件必须用它 —— 这就是上面那条坑的正解。 */
export function sideSurfacePoint(geo, ty, tz, dy = 0.05, dz = 0.05){
  const p = geo.attributes.position;
  let best = null, bx = -1;
  for (let i = 0; i < p.count; i++){
    if (Math.abs(p.getY(i) - ty) > dy || Math.abs(p.getZ(i) - tz) > dz) continue;
    const ax = Math.abs(p.getX(i));
    if (ax > bx){ bx = ax; best = [ax, p.getY(i), p.getZ(i)]; }
  }
  return best || [0.06, ty, tz];
}

/** 取"**最下缘点**"：在 |x|<dx 且 |z−tz|<dz 的顶点里挑 y 最小的（口鼻下缘 = 嘴的位置）。 */
export function lowestSurfacePoint(geo, tz, dz = 0.035, dx = 0.030){
  const p = geo.attributes.position;
  let best = null, by = 1e9;
  for (let i = 0; i < p.count; i++){
    if (Math.abs(p.getX(i)) > dx || Math.abs(p.getZ(i) - tz) > dz) continue;
    if (p.getY(i) < by){ by = p.getY(i); best = [0, p.getY(i), p.getZ(i)]; }
  }
  return best || [0, 0.15, tz];
}

/* 补件的**近似锚点**（模型局部、头朝 +z）。
   ⚠️⚠️ 这些数是**量出来的**（outputs/_diag/horse-landmarks.mjs 直接读 GLB 的 POSITION，
      逐 z 切片给"顶面 y / |x|max"）—— 手填错了整整两轮（第一轮眼睛埋进头里、
      第二轮"突兀的黑球位置偏"），量完才看清这只模型的真实姿态：
        颈脊线（顶面 y）：z0.02→0.234 · z0.12→0.322 · z0.22→0.383 · z0.32→0.414 · z0.42→0.445
        头：z∈[0.30,0.52]；**口鼻在最低最前**（z≈0.50、y≈0.13~0.18、|x|≤0.038）
        ——它是"头略低"的站姿，脸从枕部 (z0.42,y0.45) 斜向前下方。 */
export const HORSE_ANCHOR_APPROX = {
  eye:     [0.065, 0.350, 0.435],                 // 头侧、枕后稍前（会吸附到表面）
  nostril: [0.030, 0.178, 0.492],                 // 口鼻端侧面偏上
  mouth:   [0.000, 0.146, 0.503],                 // 口鼻端下缘
  crest:   [[0, 0.239, 0.025], [0, 0.322, 0.125], [0, 0.383, 0.225],
            [0, 0.414, 0.325], [0, 0.445, 0.415]], // 颈脊 → 枕（鬃毛贴在它上）
};

/** 补件：鬃毛 + 尾巴 + 眼睛 + 鼻孔 + 嘴。返回 { geometry, anchor }（anchor 给上色用）。 */
export function decorateHorseGeometry(srcGeo, seed = 1){
  const r = mulberry32(20261012 + seed * 7919);        // 私有流：确定性（同一匹每次一样）
  const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
  const parts = [];
  const ANCH = {};
  /* ⚠️ 三个锚点各用**合适的查询**，不能一律"最近顶点"（本轮踩坑两次）：
       眼/鼻 ⇒ 侧面最外点；嘴 ⇒ 口鼻下缘最低点。
     ⚠️⚠️ 窗口必须**收紧**：第一版给 dy/dz = 0.05 ⇒ 眼睛的查询把**面颊**（z≈0.37 处 |x|≈0.10）
        当成了"头侧最外点"、眼位整体后移埋进腮里。收紧到 ±0.03 才是"眼睛那一小块"的局部侧面。 */
  ANCH.eye     = sideSurfacePoint(geo, HORSE_ANCHOR_APPROX.eye[1], HORSE_ANCHOR_APPROX.eye[2], 0.030, 0.030);
  ANCH.nostril = sideSurfacePoint(geo, HORSE_ANCHOR_APPROX.nostril[1], HORSE_ANCHOR_APPROX.nostril[2], 0.025, 0.022);
  ANCH.mouth   = lowestSurfacePoint(geo, HORSE_ANCHOR_APPROX.mouth[2], 0.040, 0.032);
  ANCH.crestTop = snapAnchor(geo, [0, HORSE_ANCHOR_APPROX.crest[2][1], HORSE_ANCHOR_APPROX.crest[2][2]], 1);

  /* ① 鬃毛：沿颈脊向下垂的**有厚度毛束**。
     ⚠️⚠️ 2026-10-16 修（老黄红框⑤："鬃尾发片"）——
       旧版虽然用了圆管，但 11 绺都从同一条 x=0 的脊线、沿同一个方向下垂，
       侧面看成了一排贴在一起的窄片；根因不是颜色，而是**没有横向层次和弯曲**。
       改成 9 绺、每绺独立的 x 偏移/长度/弯曲，根部加粗、尖端收细，
       让它读成一束有体积的散毛。r() 只来自本函数的私有流，不碰全局布局随机数。 */
  const crestCurve = new THREE.CatmullRomCurve3(
    HORSE_ANCHOR_APPROX.crest.map(c => new THREE.Vector3(c[0], c[1], c[2])));
  const down = new THREE.Vector3(0, -0.88, -0.48).normalize();
  const maneSide = new THREE.Vector3(0.72, -0.34, 0.08).normalize();
  for (let i = 0; i < 9; i++){
    const u = i / 8;
    const p0 = crestCurve.getPointAt(u);
    const side = (i - 4) * 0.004 + (r() - 0.5) * 0.010;
    const len = 0.105 + 0.040 * r();
    const bend = (r() - 0.5) * 0.030;
    const root = p0.clone().addScaledVector(maneSide, side);
    const p1 = root.clone().addScaledVector(down, len * 0.45)
      .addScaledVector(maneSide, bend * 0.45);
    const p2 = root.clone().addScaledVector(down, len)
      .addScaledVector(maneSide, bend)
      .add(new THREE.Vector3(0, 0, -0.010 - 0.008 * r()));
    parts.push(taperedTube([root, p1, p2], [0.022, 0.014, 0.003], 6).toNonIndexed());
  }

  /* ② 尾巴：**尾根埋进臀内 4cm 再往外长**（否则出图判读"尾巴生硬地插进臀部、下半截悬空脱节"），
     主要**向下垂**（真马尾巴接近垂直，不是斜向后 40°），主干粗、散毛贴拢 ⇒ 读作"一束"而不是"几根带子"。
     ⚠️⚠️ 2026-10-16 修（老黄红框④："马尾巴和后腿这里多出来的是什么"）——
       上一版渲出来是**一块扁平板**，读作"马屁股后面插了块木板"。三处成因一起改：
         ① 散毛只 4 根、横向发散 sin(a)*0.30 被 normalize 之后的 y/z 分量压得几乎为 0
            ⇒ 7 根全挤在同一个垂直平面里 = 平板；横向系数 0.30 → **0.52**、根数 4 → **7**；
         ② 垂向不够：back 的 z 分量 −0.44 让尾巴"斜着往后戳"，改成 **−0.34**（更贴垂直）；
         ③ 主干太细（0.038 起）在 15m 外只剩一条线 ⇒ 加到 **0.042** 起、径向段数 6 → 7。
       改后尾束横向铺开约 0.27m、垂长约 0.65m，侧看是"一束垂毛"、后看是"一片散开"。
       ⚠️ 本段用私有流 r()（bare 调用，不带区间参数）；增删 r() 的调用次数只影响尾巴自身的确定性，
          碰不到全局 rnd ⇒ 不漂布局指纹。 */
  const tailRoot = snapAnchor(geo, [0, 0.230, -0.445], 1);
  ANCH.tailRoot = tailRoot;
  const back = new THREE.Vector3(0, -0.93, -0.34).normalize();
  const rootIn = new THREE.Vector3(tailRoot[0], tailRoot[1] + 0.030, tailRoot[2] + 0.045);
  {
    const pts = [rootIn.clone(), rootIn.clone().addScaledVector(back, 0.08),
      rootIn.clone().addScaledVector(back, 0.20), rootIn.clone().addScaledVector(back, 0.33)];
    parts.push(taperedTube(pts, [0.042, 0.034, 0.027, 0.014], 7).toNonIndexed());
  }
  for (let i = 0; i < 7; i++){
    const a = (i / 6 - 0.5) * 0.95;
    const dir = new THREE.Vector3(Math.sin(a) * 0.52, back.y, back.z).normalize();
    const len = 0.30 + 0.06 * r();
    const p0 = rootIn.clone().addScaledVector(back, 0.12);
    const pts = [p0.clone(), p0.clone().addScaledVector(dir, len * 0.5), p0.clone().addScaledVector(dir, len)];
    parts.push(taperedTube(pts, [0.018, 0.014, 0.004], 6).toNonIndexed());
  }

  /* ③ 眼睛 ④ 鼻孔 —— ⚠️⚠️ 2026-10-16 定案：**不再加几何**，改由顶点色画（见 bakeHorseShading ⑦）。
     为什么推翻了前面所有"加/缩/沉一颗球"的做法：
       读 assets/Horse.glb 证实这匹模型 **1 mesh / 1 material / 无 baseColorTexture（只有法线图）**
       ⇒ 它**根本没画眼睛**，而低模头壳上**没有眼窝**这种结构来接住一颗球。
       于是球心无论怎么摆（贴表面 / 外推 / 内沉），那颗球都必然**有一半露在体外**：
       实测（probe/_tmp-horse-darkclust.mjs 对合并几何做近黑顶点聚类）——
       鼻孔球那一簇的质心离马体最近的非黑顶点 **0.060 局部 = 11.7cm 世界**，
       出图就是一粒**悬在口鼻前面的黑豆**（老黄红框①"是贴片还是悬空的"、②"休息的马两个悬空的点"）。
       而**烘进顶点色的暗斑**画在**马体原有顶点**上 ⇒ 从构造上就不可能悬空、不可能凸出，
       且零新增三角形、零新增 draw call。低模上一块深色斑就是马眼，远看完全够用。
       ⇒ 眼睛/鼻孔的**形状与颜色全交给 bakeHorseShading ⑦**，本函数不再产出这两件。
     （历史留档：0.030/+0.006 金鱼突眼 → 0.019/+0.004 悬空球 → 0.017/−0.004 仍是球 ——
      三次都在"加几何"这条路上打转，根因是**这颗球本来就不该存在**。） */

  /* ⑤ 嘴：仍是**一根细长方体**（3cm 高的一线），因为它落在口鼻**最下缘的棱**上，
     那里顶点太稀，纯靠顶点色画不出一条连贯的嘴线。薄片贴着下缘走 ⇒ 不会像球那样凸出。 */
  {
    const g = new THREE.BoxGeometry(0.066, 0.013, 0.020).toNonIndexed();
    g.translate(ANCH.mouth[0], ANCH.mouth[1] + 0.006, ANCH.mouth[2]);   // 抬一点 ⇒ 恰好切在口鼻下缘
    parts.push(g);
  }

  const merged = mergeGeometries([geo, ...parts], false);
  if (!merged) throw new Error('马补件合并失败（属性集不一致？）');
  merged.computeBoundingBox();
  return { geometry: merged, anchor: ANCH };
}

/* ── 马的"部位权重"（2026-10-11）· 一份区域划分，同时供两件事用 ─────────────────
   ① **逐部位上色**（治"白膜"：鬃/尾/四肢/蹄要能看出是**另一块颜色**，而不是通体一色）；
   ② **逐部位动作**（低头吃草 / 摇尾 / 抬蹄 / 抬头抖颈）—— 真马是单网格无骨骼，
      只能靠"区域权重 + 绕枢轴旋转"。
   分界怎么定的：把 6049 个顶点投影成侧影图实测出来的（outputs/_diag/horse-shape.mjs），
   模型局部包围盒 x∈[−0.14,0.14] y∈[−0.451,0.451] z∈[−0.5,0.5]，**头朝 +z**：
     · 头颈： z>0.13 且 y>0.06（沿用 bendHeadDown 那套门，枢轴 (y0.04, z0.13)）
     · 尾：   z<−0.42（后躯最末端）——⚠️ 不能只看 z：后腿在 z≈−0.35..−0.20，会混进来
     · 四条腿：y<−0.10（腹下线以下；实测**腹底在 y≈−0.12**，所以这条门不会啃到肚子）
                且 |x|>0.045（腿长在两侧，肚子是中间那一片）
     · 蹄：   y<−0.40（腿的最下段）
   ⚠️ 所有门都是**平滑门**（smoothstep）而不是硬阈值 —— 硬切会在关节处留一条折痕。 */
export function horseWeights(geo){
  const p = geo.attributes.position, N = p.count;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const w = { head: new Float32Array(N), tail: new Float32Array(N),
              legF: new Float32Array(N), legH: new Float32Array(N),
              hoof: new Float32Array(N), mane: new Float32Array(N), muzzle: new Float32Array(N) };
  for (let i = 0; i < N; i++){
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    /* ⚠️⚠️ 2026-10-16 修（老黄红框②："休息的马怎么还有两个悬空的点"）——
       头部门的 y 阈值原来是 sm(0.06, 0.20, y)：**口鼻一带（y≈0.13~0.19）只拿到 0.4~0.55 权重**。
       而装饰补件（嘴盒 y≈0.128、鼻孔球 y≈0.185）正是长在口鼻上的 ⇒ 低头时它们**只转一半**。
       吃草/受喂那两匹 graze 0.80~0.95（≈34~41°），补件落后 ~15cm 悬在半空 ——
       就是出图里"马嘴前面飘着两颗黑豆"。阈值下压到 sm(0.00, 0.12, y)：
       口鼻（y≥0.12）拿满权重 1，整颗头连嘴带鼻一起转，不再有落后件。
       ⚠️ 不影响躯干/腿：z 门 sm(0.13, 0.30, z) 先把颈以前的顶点挡在外面了。 */
    w.head[i]   = sm(0.13, 0.30, z) * sm(0.00, 0.12, y);
    /* ⚠️ 2026-10-11 修：y 门原来是 sm(0.16,0.02,y) —— 而侧影实测（outputs/_diag/horse-shape.mjs）
       尾根落在 **y≈0.17~0.26** 那一带 ⇒ 旧门在 y>0.16 处权重为 0，**尾巴上半截根本不跟着转**，
       摇尾只剩根部一小块在动，远看就是"尾巴没动"。放宽到 sm(0.36,0.08,y)，
       并补一道 |x| 窄门（尾巴很细，别把后躯带进来）。 */
    w.tail[i]   = sm(-0.36, -0.44, z) * sm(0.36, 0.08, y) * sm(0.16, 0.07, Math.abs(x));
    const down  = sm(-0.10, -0.18, y);            // 腹下线以下
    const side  = sm(0.02, 0.055, Math.abs(x));   // 两侧（中间是肚子）
    w.legF[i]   = down * side * sm(0.02, 0.16, z);   // 前腿：z 大的一侧
    w.legH[i]   = down * side * sm(-0.02, -0.18, z); // 后腿：z 小的一侧
    w.hoof[i]   = sm(-0.36, -0.43, y);
    /* 鬃：颈背那条脊线 —— 头颈区里"靠上、靠中"的一窄条（|x| 小 + y 高）
       ⚠️ 2026-10-11 补：光靠"y 高"抓不到**鬐甲那头**的鬃（那里 y 只有 0.14~0.26），
       而程序化补的鬃毛是从鬐甲一路铺到枕的 ⇒ 再过一道"离颈脊折线多近"的门，
       两式取大：这样整条鬃（含我刚补的发绺）都吃得到深色，脖子本体表面也不会被刷成一片黑。 */
    let dCrest = 1e9;
    for (let s = 0; s < HORSE_ANCHOR_APPROX.crest.length - 1; s++){
      const a = HORSE_ANCHOR_APPROX.crest[s], b = HORSE_ANCHOR_APPROX.crest[s + 1];
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const apx = x - a[0], apy = y - a[1], apz = z - a[2];
      const L = abx * abx + aby * aby + abz * abz;
      const u = L > 1e-9 ? Math.min(1, Math.max(0, (apx * abx + apy * aby + apz * abz) / L)) : 0;
      const dx2 = apx - abx * u, dy2 = apy - aby * u, dz2 = apz - abz * u;
      const d2 = dx2 * dx2 + dy2 * dy2 + dz2 * dz2;
      if (d2 < dCrest) dCrest = d2;
    }
    dCrest = Math.sqrt(dCrest);
    w.mane[i]   = Math.max(w.head[i] * sm(0.22, 0.34, y) * sm(0.055, 0.02, Math.abs(x)),
                           sm(0.15, 0.055, dCrest) * sm(0.062, 0.028, Math.abs(x)));
    /* 口鼻：头的最前端一小圈（鼻口本来就近黑）*/
    w.muzzle[i] = sm(0.40, 0.47, z) * sm(0.30, 0.22, y);
  }
  return w;
}
/* 各部位的**枢轴**（模型局部坐标）：绕它转才像关节，绕原点转会把部件甩出去。
   腿的枢轴由该部位的顶点质心现算（不同模型不用手填）。
   ⚠️ 2026-10-11：**尾枢轴必须改成"尾根"**，不能再取尾部质心 —— 补了那条长尾巴之后，
      质心会落到尾巴中段，绕它转就成了"螺旋桨自转"而不是"从尾根甩尾"。
      做法：在尾部区域里取 z 最大（最靠身体）的那一片顶点的均值。 */
export function horsePivots(geo, w){
  const p = geo.attributes.position;
  const ctr = (arr, thr) => { let sx = 0, sy = 0, sz = 0, n = 0;
    for (let i = 0; i < p.count; i++){ if (arr[i] > thr){ sx += p.getX(i); sy += p.getY(i); sz += p.getZ(i); n++; } }
    return n ? [sx / n, sy / n, sz / n, n] : [0, 0, 0, 0]; };
  const [fx, , fz, fn] = ctr(w.legF, 0.5), [hx, , hz, hn] = ctr(w.legH, 0.5);
  let zRoot = -1e9, nTail = 0;
  for (let i = 0; i < p.count; i++){ if (w.tail[i] > 0.5){ nTail++; if (p.getZ(i) > zRoot) zRoot = p.getZ(i); } }
  let ty = 0, tz = -0.44, tn = 0;                       // 尾根那一片（z 最大的 3cm 内）的均值
  if (nTail){
    for (let i = 0; i < p.count; i++)
      if (w.tail[i] > 0.5 && p.getZ(i) > zRoot - 0.03){ ty += p.getY(i); tz += 0; tn++; }
    tz = Math.min(-0.36, zRoot); ty = tn ? ty / tn : 0.20;
  }
  return {
    neck: [0, 0.04, 0.13],                                  // 颈根（bendHeadDown 同款）
    tail: [0, ty, tz],                                      // 尾根（尾区域最靠身体的那一片）
    legF: [fn ? fx : 0.10, -0.06, fn ? fz : 0.20],          // 前腿：肩，落在腹线略上
    legH: [hn ? hx : 0.10, -0.06, hn ? hz : -0.28],         // 后腿：胯
  };
}
/* ── 逐顶点烘**绝对颜色**（2026-10-10 起，2026-10-11 改成绝对色 + 花纹）──────────
   真马是**单网格、无贴图**（GLB 里那张图是没人引用的 normal-bake）⇒ 颜色只能自己烘。
   ⚠️⚠️ 为什么必须是"绝对色"而不是"乘子"：早期版本把顶点色当**乘在材质色上的明暗系数**，
      而乘子**只能压暗、不能提亮** ⇒ **白斑/白袜这种"比底色亮"的花纹在数学上做不出来**
      （黑马配白袜不可能）。现在把最终颜色直接写进 color 属性、材质色置白 ⇒ 花纹成立。
   叠加顺序（每一步都写清为什么）：
     ① 高度明暗（背亮腹暗、蹄压一档）
     ② 鬃 / 尾 / 口鼻压深（典型马色本来就是"浅身 + 深鬃尾"）
     ③ **白袜**（膝下）—— 必须在④之前，否则白袜会被蹄的压深盖掉（真马是"白腿 + 黑蹄"）
     ④ 蹄压深
     ⑤ **白斑**（额到鼻梁的窄条）
     ⑥ **斑纹/兔褐**（确定性位置噪声，破除"平涂塑料感"）
     ⑦ 眼睛 / 鼻孔 / 嘴：离补件的**实测锚点**近的直接压成近黑
   ⚠️ 上限 1.0（超过会把浅色推过 bloom 阈值糊成白片 —— 本项目在"高画质白屏"上吃过亏）。 */
export function bakeHorseShading(geo, w, opts = {}){
  const p = geo.attributes.position;
  const W = w || horseWeights(geo);
  const base = (opts.base instanceof THREE.Color) ? opts.base.clone() : new THREE.Color(opts.base || 0x7A4423);
  const mark = opts.mark || {};
  const ANCH = opts.anchor || null;
  const WHITE = new THREE.Color(0xEFE9DE), EYEC = new THREE.Color(0x140F0C), NOSEC = new THREE.Color(0x2A1E19);
  let ymin = 1e9, ymax = -1e9;
  for (let i = 0; i < p.count; i++){ const y = p.getY(i); if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
  const span = Math.max(1e-6, ymax - ymin);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const d2 = (ax, ay, az, x, y, z) => { const dx = x - ax, dy = y - ay, dz = z - az; return dx * dx + dy * dy + dz * dz; };
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++){
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    c.copy(base);
    const t = (y - ymin) / span;                      // 0 = 蹄底、1 = 头顶
    c.multiplyScalar(0.55 + 0.45 * sm(0.06, 0.55, t));// ① 背亮腹暗
    if (W.mane[i]   > 0) c.multiplyScalar(1 - 0.52 * W.mane[i]);   // ② 鬃
    if (W.tail[i]   > 0) c.multiplyScalar(1 - 0.58 * W.tail[i]);   //    尾
    if (W.muzzle[i] > 0) c.multiplyScalar(1 - 0.18 * W.muzzle[i]); //    口鼻
    /* ③ 白袜：膝下（腿的部位权重 × 高度） */
    if (mark.socks){
      const lg = Math.max(W.legF[i], W.legH[i]);
      if (lg > 0) c.lerp(WHITE, 0.92 * mark.socks * lg * sm(-0.15, -0.28, y));
    }
    if (W.hoof[i] > 0) c.multiplyScalar(1 - 0.62 * W.hoof[i]);     // ④ 蹄（白袜之下的蹄仍要读到"蹄"）
    /* ⑤ 白斑：额头→鼻梁的一条窄带（宽 ±0.02 模型单位 ≈ 8cm 实宽） */
    if (mark.blaze){
      const bz = sm(0.27, 0.37, z) * sm(0.060, 0.020, Math.abs(x)) * sm(0.255, 0.300, y);
      if (bz > 0) c.lerp(WHITE, 0.94 * mark.blaze * bz);
    }
    /* ⑥ 斑纹（确定性，无随机流）：把平涂感打碎。所有马都给一个底噪（真马毛色本来就有微妙
       深浅），青灰/白马再叠加更强的一档。 */
    {
      const dd = mark.dapple === undefined ? 0.55 : Math.max(0.55, mark.dapple);
      const n = Math.sin(x * 57.1 + y * 31.7 + z * 43.3) * Math.sin(x * 23.9 - z * 67.3 + y * 11.3);
      c.multiplyScalar(1 + 0.17 * dd * n);
    }
    /* ⑦ 眼睛 / 鼻孔 / 嘴 —— ⚠️⚠️ 2026-10-16 起这三样**只靠顶点色**（几何侧的眼/鼻球已删，
       见 decorateHorseGeometry ③④ 的根因记录：那颗球无论怎么摆都必然凸出/悬空）。
       画在**马体原有顶点**上 ⇒ 构造上不可能悬空。
       两个细节：
         · **软边**（线性淡出）而不是硬圆 —— 硬边在低模上读作"贴了一张圆纸片"；
         · 眼睛按**沿头轴拉长**算距离（马眼是横条不是圆点），z 半径放大 1.5 倍；
           鼻孔稍窄一点（1.25 倍）。 */
    if (ANCH){
      const dEye = (ax) => { const dx = x - ax, dy = y - ANCH.eye[1], dz = (z - ANCH.eye[2]) / 1.5;
        return dx * dx + dy * dy + dz * dz; };
      const dNos = (ax) => { const dx = x - ax, dy = y - ANCH.nostril[1], dz = (z - ANCH.nostril[2]) / 1.25;
        return dx * dx + dy * dy + dz * dz; };
      const e = Math.min(dEye(ANCH.eye[0]), dEye(-ANCH.eye[0]));
      const nz = Math.min(dNos(ANCH.nostril[0]), dNos(-ANCH.nostril[0]));
      const m = d2(ANCH.mouth[0], ANCH.mouth[1], ANCH.mouth[2], x, y, z);
      const RE = 0.045, RN = 0.032, RM = 0.040;
      if (e < RE * RE) c.lerp(EYEC, 0.97 * Math.min(1, (1 - Math.sqrt(e) / RE) * 2.4));
      else if (nz < RN * RN) c.lerp(NOSEC, 0.90 * Math.min(1, (1 - Math.sqrt(nz) / RN) * 2.2));
      else if (m < RM * RM) c.lerp(NOSEC, 0.88 * Math.min(1, (1 - Math.sqrt(m) / RM) * 2.0));
    }
    col[i*3]     = Math.min(1, Math.max(0, c.r));
    col[i*3 + 1] = Math.min(1, Math.max(0, c.g));
    col[i*3 + 2] = Math.min(1, Math.max(0, c.b));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/* ── 马的动作装置（2026-10-11 · 老黄："马低头吃草、尾巴摇晃一副悠闲的神态；辕里那两匹
      偶尔抬蹄、仰天抖颈；冬天口鼻喷白雾"）─────────────────────────────────────
   真模型**没有骨骼**（1 mesh / 无 skin / 无 animation —— 文件头那一节是实测），动作只有两条路：
     · CPU 逐顶点改写（6049 顶点 × 6 匹 × 每帧）—— 每帧毫秒级，犯不上；
     · **着色器伪蒙皮**：把 horseWeights 的六块区域烘成顶点属性，在顶点着色器里绕各自枢轴旋转，
       每匹马一套 uniform。CPU 每帧只写几个角度 ⇒ 成本≈0。
   本节用后者；六块 = 头颈 / 尾 / 前左腿 / 前右腿 / 后左腿 / 后右腿（左右按顶点 x 符号分）。
   ⚠️ 影子不动，而且是**有意**的：阴影图是静态只渲一次的（shadowMap.autoUpdate=false，见 09-lights）
      ⇒ 不会出现"影子里是另一个姿势"那种矛盾（近处小物件才看得出，马在 15~25m 外）。
   ⚠️ 三条纪律：① 只用**私有随机流**（可复现，且不碰全局 rnd/rr）；
   ② 所有角度**连续**（慢正弦 + 光滑包络），绝不用高频正弦直接打姿态 —— 这正是 2026-10-05
      "鹦鹉抽搐"的教训（每帧相位超过 ~0.8rad 就走样成乱抖）；③ 幅度按"远看读得出"给：
      15~25m 外 1° ≈ 4~7mm，所以姿态角都在 5° 以上。 */
export function installHorseRig(mat, geo, W, piv, nose, frontLiftScale = 1){
  const P = { head: piv.neck, tail: piv.tail, legF: piv.legF, legH: piv.legH,
              jaw: piv.jaw || [0, 1.2, 0.8] };
  mat.userData.frontLiftScale = frontLiftScale;
  mat.userData.rig = { head: new THREE.Vector2(0, 0), tail: new THREE.Vector2(0, 0),
                       leg: new THREE.Vector4(0, 0, 0, 0), jaw: new THREE.Vector2(0, 0) };
  const N = geo.attributes.position.count, pos = geo.attributes.position;
  const A = new Float32Array(N * 4), B = new Float32Array(N * 2);
  const J = W.jaw ? new Float32Array(N) : null;
  for (let i = 0; i < N; i++){
    const x = pos.getX(i), L = x < 0 ? 1 : 0, R = x < 0 ? 0 : 1;
    A[i*4] = W.head[i]; A[i*4+1] = W.tail[i];
    A[i*4+2] = W.legF[i] * L; A[i*4+3] = W.legF[i] * R;
    B[i*2] = W.legH[i] * L;  B[i*2+1] = W.legH[i] * R;
    if (J) J[i] = W.jaw[i];
  }
  geo.setAttribute('aRigA', new THREE.BufferAttribute(A, 4));
  geo.setAttribute('aRigB', new THREE.BufferAttribute(B, 2));
  /* 下颌（Rodin 件没有下颌骨，只能靠这一层权重开合；旧 Tripo 马没有，是这次补的） */
  geo.setAttribute('aRigJaw', new THREE.BufferAttribute(J || new Float32Array(N), 1));
  mat.onBeforeCompile = (sh) => {
    /* ⚠️ uniform 的 value 直接指向 mat.userData.rig 里那几个向量 —— 于是每帧改
       `rig.head.x` 就等于改 uniform（不必去找 shader 对象；onBeforeCompile 只跑一次）。 */
    sh.uniforms.uHeadAng = { value: mat.userData.rig.head };
    sh.uniforms.uTailAng = { value: mat.userData.rig.tail };
    sh.uniforms.uLegAng  = { value: mat.userData.rig.leg };
    sh.uniforms.uPivHead = { value: P.head };
    sh.uniforms.uPivTail = { value: P.tail };
    sh.uniforms.uPivLegF = { value: P.legF };
    sh.uniforms.uPivLegH = { value: P.legH };
    sh.uniforms.uJawAng  = { value: mat.userData.rig.jaw };
    sh.uniforms.uPivJaw  = { value: P.jaw };
    sh.uniforms.uFrontLiftScale = { value: frontLiftScale };
    /* 口鼻去粉（2026-10-27 老黄："白马的嘴唇不应该是这种粉红"）：模型贴图在唇鼻处
       本来就带一块饱和的粉红，白光下最扎眼。做法＝**按模型局部坐标**圈出口鼻那一小块，
       把颜色向同明度的灰压过去（只动色相/饱和、不动明暗 ⇒ 不会出现"一块脏斑"）。
       局部坐标必须走 varying 传进片元：position 在顶点着色器里。 */
    sh.uniforms.uMuzzle = { value: new THREE.Vector3(0, nose ? nose[1] : 1.25, nose ? nose[2] : 0.44) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aRigA;
        attribute vec2 aRigB;
        attribute float aRigJaw;
        varying vec3 vHorseLocal;
        uniform vec2 uHeadAng; uniform vec2 uTailAng; uniform vec4 uLegAng; uniform vec2 uJawAng;
        uniform float uFrontLiftScale;
        uniform vec3 uPivHead; uniform vec3 uPivTail; uniform vec3 uPivLegF; uniform vec3 uPivLegH; uniform vec3 uPivJaw;
        vec3 rigRX(vec3 p, vec3 pv, float a){ float c = cos(a), s = sin(a); vec3 d = p - pv;
          return vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c) + pv; }
        vec3 rigRY(vec3 p, vec3 pv, float a){ float c = cos(a), s = sin(a); vec3 d = p - pv;
          return vec3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c) + pv; }
      `)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3( position );
        vHorseLocal = position;
        /* 下颌先开合，再套头颈旋转（顺序反了的话，低头时下巴会被拉离鼻子） */
        if (aRigJaw > 0.002) transformed = mix(transformed, rigRX(transformed, uPivJaw, uJawAng.x), aRigJaw);
        if (aRigA.x > 0.002){ vec3 q = rigRX(transformed, uPivHead, uHeadAng.x); q = rigRY(q, uPivHead, uHeadAng.y); transformed = mix(transformed, q, aRigA.x); }
        if (aRigA.y > 0.002){ vec3 q = rigRY(transformed, uPivTail, uTailAng.x); q = rigRX(q, uPivTail, uTailAng.y); transformed = mix(transformed, q, aRigA.y); }
        /* 只压低前蹄的竖直位移：同相位下高度严格乘系数，前后摆与后腿保持不变。 */
        if (aRigA.z > 0.002){ vec3 q = rigRX(transformed, uPivLegF, uLegAng.x); q.y = mix(transformed.y, q.y, uFrontLiftScale); transformed = mix(transformed, q, aRigA.z); }
        if (aRigA.w > 0.002){ vec3 q = rigRX(transformed, uPivLegF, uLegAng.y); q.y = mix(transformed.y, q.y, uFrontLiftScale); transformed = mix(transformed, q, aRigA.w); }
        if (aRigB.x > 0.002) transformed = mix(transformed, rigRX(transformed, uPivLegH, uLegAng.z), aRigB.x);
        if (aRigB.y > 0.002) transformed = mix(transformed, rigRX(transformed, uPivLegH, uLegAng.w), aRigB.y);
      `);
    /* 片元：口鼻去粉（见 uMuzzle 的注释）。用 map_fragment 之后改 diffuseColor，
       贴图与顶点色都已经乘进去了，压的是最终颜色。 */
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vHorseLocal;
        uniform vec3 uMuzzle;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float mz = smoothstep(uMuzzle.z - 0.16, uMuzzle.z - 0.03, vHorseLocal.z);
          float my = 1.0 - smoothstep(uMuzzle.y + 0.02, uMuzzle.y + 0.20, vHorseLocal.y);
          float mm = mz * my;
          if (mm > 0.01){
            float ml = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(ml * 1.02, ml * 0.95, ml * 0.93), 0.85 * mm);
          }
        }`);
  };
  mat.needsUpdate = true;
}
