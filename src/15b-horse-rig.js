// 15b-horse-rig.js — 由 15-stable.js 按职责整块搬出（纯搬家，逐字节未改）。
// 2026-12-18 硬化批十：尾部「补零件 + 上花纹 + 伪蒙皮」整簇（原 L493–964）已原样搬去 15h-horse-skin.js；本文件原位门面转出，调用方零改动。
// 马的模型层：
//   · 资产路径/高度常量（Tinker 骨骼件 + Rodin 无骨骼件）
//   · 贴图与材质、逐顶点花纹(markCoatPoints)、瘦颈
//   · 姿态驱动（applyTinkerPose / applyRodinPose）
//   · 补件与锚点量测、伪蒙皮权重/枢轴/着色烘焙、installHorseRig
// 本文件只做「几何与材质」，不含行为状态机（那在 15c）。
import { THREE } from '../vendor.js';
import { createGLTFLoaderWithDecoders } from './06e-assets.js';
import { markArtLicense } from './art-license.js';
/* ── 真马模型（2026-10-10 · 老黄："你至少去网站上帮我下个 3d 的马吧，哪怕低模的也行，
      然后再帮我绘制几种典型的马的颜色"）─────────────────────────────────────────
   资产来路（全部记在案，便于复核/换源）：
     · 先试了下 three.js 官方示例那匹 `Horse.glb`（CC0 系、984 面）—— 实测它的 **15 个形变帧
       全是奔跑姿态、没有站姿**，不能当马厩里的站马（outputs/_diag/horse/morph/sheet*.png）。
     · 免费 CC0 库里带站姿的（Quaternius Farm/Animated Animal Pack）下载页要登录、拿不到直链。
     ⇒ 最终用 **AI 生成**（Rodin Gen-2.5-Medium，prompt 明确"四蹄落地、安静站立"），
       再转 GLB（`assets/HorseRodin.glb` → 减面后落到 `assets/Horse.glb`）。
     · 该模型**没有贴图**（单材质纯色）⇒ "绘制几种典型的马的颜色"就是逐匹给材质上色
       （六色表见 01-materials 的 horse* 系列），不需要改贴图。
   ⚠️ 2026-10-19：本段是 **Rodin 灰模**的历史说明。现行资产已换成 Tinker 骨骼马
      （见下方 TINKER_GLB 与 applyTinkerPose），"低头吃草"等动作由真实骨骼完成；
      Rodin 件只作为 horseSrcOnce 的离线回退保留在 research/diy-horses/。
   ⚠️ 失败必须留替身：加载不成（离线/404）就保留下面的**程序化马**（项目既有约定：
      芭蕉/荷花都这么做），否则马厩会变成空厩。 */
export const HORSE_GLB = 'research/diy-horses/horse-rodin-fallback.glb';   // 旧 Rodin 灰模（仅 horseSrcOnce 回退用）
/* 模型自带的朝向修正：生成模型的"正面"不一定朝 +z（本项目程序化马的头朝 +z）。
   实测（outputs/_diag/horse-view.html 五视图 + 坐标轴参考线：front/back/right/top 四视图
   一致指向"头朝 +z"）⇒ 与程序化马同向，**不用转**。 */
/* 真马的总高（蹄底→耳尖）。⚠️ 别按"肩高"归一：模型包围盒的 Y 就是**总高**，
   而马厩里所有配件都是照程序化替身配的（替身耳尖 ~1.74m、体长 ~1.9m），
   归一成 1.5（= 肩高）会让真马比柱子/横轭/马车**小一大圈**。取 1.75 ⇒ 体长 ~1.94m，
   与替身逐项对齐（槽位、横轭 1.60、挽带 0.92、车厢前沿）。 */
export const HORSE_TOTAL_H = 1.75;

/* ══ 真马 · Tinker（2026-10-19）════════════════════════════════════════════════
   老黄："这个可是有真实模型的，实在不行，你帮我换成带毛发的模型吧" + 六类动作清单：
   低头吃草 / 撅嘴嚼 / 摇尾巴 / 动前蹄 / 抬头晃脑袋与鬃毛 / 冬天口鼻冒白气。

   资产：**BlenderKit「Draft horse. Tinker, gypsy vanner breed」**（作者 Irena Aidlin Moonin，
   Royalty Free，免 key）。1.6MB GLB：Rigify **454 根骨骼**、7 个蒙皮网格
   （Horse_LP 7724 面 / 鬃 80 / 尾 180 / 眼 2×480 / 牙 2×1728）、3 张 1k WebP
   （baseColor / normal / roughness）。**无预烘动画**，所以动作全部在运行时按骨骼推。
   ⚠️ 原 Rodin `Horse.glb`（静态灰模）保留在磁盘作回退，不再预载。
   ⚠️ 本件是 Draco 压缩：解码器走 gstatic（与 06e-assets 同一条路径）；离线拉不到时
      required:false ⇒ 保留程序化替身，不会空厩。

   ── 骨骼轴（2026-10-19 实测：outputs/_diag/tinker-bones.mjs，六组侧视截图）──
     · DEF-neck001..004 局部 X **正 = 低头**（四节分配 0.34/0.28/0.22/0.16）
     · DEF-head 局部 X 点头、局部 Z 左右晃头（Y 是滚转，不用）
     · DEF-jaw / DEF-jaw001 局部 X 张嘴（嚼）
     · DEF-tail001..005 局部 Z 甩尾（五节权重 0.45/0.25/0.15/0.10/0.05）
     · DEF-upper_armL/R 局部 X 正 = 抬前蹄；forearm 反向弯、forefoot 回收
     · DEF-earL/R 局部 Z 抖耳；DEF-noseL/R 局部 X 扩鼻（白气同步）
     · DEF-mane_base/top01..06 鬃毛次级摆动
   ⚠️ three.js 的 GLTFLoader 会把节点名里的 `.` 去掉（DEF-neck.001 → DEF-neck001），
      骨骼名一律按**去掉点号**的写法取（见 tinker-bones.mjs 的实测名单）。 */
export const TINKER_GLB = 'assets/HorseTinker.glb';
/* 写意艺术处理：Tinker 回退马（BlenderKit 低模，吉普赛挽马/品种不明，非明清江南马种）——
   15c 的 Tinker 路径每匹 parse 出 gltf.scene 后调用（只写 userData，见 art-license.js 'foreignHorse'）。 */
export function markTinkerHorse(root){ return markArtLicense(root, 'foreignHorse'); }
/* ══ 驱动骨**真值表**（2026-10-19 · probe/_tmp-horse-diag6/diag8.mjs 逐骨实测）═════
   ⚠️⚠️ 上一版是按"DEF-* 命名"猜的，结果**六项动作里只有摇尾/抬蹄真的动了**，
   其余四项（低头吃草/撅嘴嚼/抬头晃头/抖鬃毛）打的是**另一条链** ⇒ 完全空转，
   马就一直是"站桩"（老黄说的"僵尸马"）。
   根因：这套 Rigify 导出件里有**两条平行的骨链**，而**皮肤分开挂在两条链上**：
     · ORG 链：torso→spine_fk→ORG-spine→ORG-neck001..004→ORG-head→{ORG-skull, jaw, ear*, nose*}
     · DEF 链：root→DEF-spine001..006→DEF-neck001..004→DEF-head
   实测皮肤归属（Horse_LP 4432 顶点）：头骨 547→DEF-skull；下颌 219→jaw；
   脖皮 141→DEF-neck001/002；前蹄 112→f_hoofL；上臂/前臂/蹄趾→DEF-upper_arm/DEF-forearm/DEF-f_toe。
   ⇒ **低头必须转 ORG-neck**（转 DEF-neck 只有 141 个脖皮顶点跟着动，头不动）；
     DEF-neck 与 ORG-neck 是同角度的两条副本 ⇒ **同号同权重**驱动，否则脖皮会与头撕开。
   方向（实测，probe/_tmp-horse-diag8.mjs）：
     · ORG-neck X **正 = 低头**（+0.64rad ⇒ 口鼻降 0.37m）；ORG-head X 正 = 点低头、Z 正 = 摇
     · jaw X 正 = 张嘴、负 = 合嘴；DEF-jaw X 正 = 下齿张得更开
     · tail001..005 / DEF-tail001..005 Z 正 = 甩尾
     · ORG-upper_arm/forearm/forefoot/f_toe + f_hoof 带动整条前腿（DEF 链只带得上臂/前臂） */
export const TINKER_BONE_GROUPS = {
  neckORG: ['ORG-neck001','ORG-neck002','ORG-neck003','ORG-neck004'],
  neckDEF: ['DEF-neck001','DEF-neck002','DEF-neck003','DEF-neck004'],
  head:    ['ORG-head'],
  jaw:     ['jaw'],
  jawTeeth:['DEF-jaw'],
  earL:    ['earL'], earR: ['earR'],
  earLDEF: ['DEF-earL'], earRDEF: ['DEF-earR'],
  nose:    ['noseL','noseR','DEF-noseL','DEF-noseR'],
  /* ⚠️⚠️ 2026-10-20 实测定论（接长尾时踩到）：GLB 文件里的骨名**带点**（Blender Rigify
     风格：'ORG-tail.001'/'DEF-tail.001'，可在 GLB JSON 里直接查到），但 three.js
     GLTFLoader 挂名时走 PropertyBinding.sanitizeNodeName —— 把 '.' 一律**删掉**
     （'ORG-tail.001' → 'ORG-tail001'，vendor.js 的 createUniqueName 一段可证）。
     ⇒ 本表必须用**不带点**的名字；照 GLB JSON 抄带点名会全部查空
     （实测 console 报 [马·Tinker] 缺骨骼 tail.001,... —— 2026-10-20 当天改错过一次）。 */
  tail:    ['tail001','tail002','tail003','tail004','tail005'],
  tailDEF: ['DEF-tail001','DEF-tail002','DEF-tail003','DEF-tail004','DEF-tail005'],
};
export const TINKER_MANE_BONES = (() => {
  const out = [];
  for (let i = 1; i <= 6; i++){
    const p = String(i).padStart(2, '0');
    out.push('mane_base' + p, 'mane_top' + p, 'DEF-mane_base' + p, 'DEF-mane_top' + p);
  }
  return out;
})();
export const TINKER_LEG_BONES = (s) => ([
  'DEF-upper_arm' + s, 'DEF-upper_arm' + s + '001', 'DEF-forearm' + s, 'DEF-forearm' + s + '001',
  'DEF-forefoot' + s, 'DEF-forefoot' + s + '001', 'DEF-f_toe' + s,
  'ORG-upper_arm' + s, 'ORG-forearm' + s, 'ORG-forefoot' + s, 'ORG-f_toe' + s, 'f_hoof' + s,
]);
/* 后腿：2026-10-21 接入步态时补。Rigify 的后腿链是
   thigh → thigh.001 → lower_leg → lower_leg.001 → hind_foot → hind_foot.001 → r_toe → r_hoof，
   与皮肤分层（DEF 带主体、ORG 带骨骼驱动）同前腿，两条链都要转、同号同权重，否则会撕开。
   ⚠️ 名字同样不带点（GLTFLoader 会删 '.'）：'DEF-thigh.L' → 'DEF-thighL'。 */
export const TINKER_HIND_LEG_BONES = (s) => ([
  'DEF-thigh' + s, 'DEF-thigh' + s + '001', 'DEF-lower_leg' + s, 'DEF-lower_leg' + s + '001',
  'DEF-hind_foot' + s, 'DEF-hind_foot' + s + '001', 'DEF-r_hoof' + s,
  'ORG-thigh' + s, 'ORG-lower_leg' + s, 'ORG-hind_foot' + s, 'r_hoof' + s,
]);
export const TINKER_ANIM_BONES = (() => {
  const out = [];
  const g = TINKER_BONE_GROUPS;
  for (const k of Object.keys(g)) out.push(...g[k]);
  out.push(...TINKER_MANE_BONES);
  out.push(...TINKER_LEG_BONES('L'), ...TINKER_LEG_BONES('R'));
  out.push(...TINKER_HIND_LEG_BONES('L'), ...TINKER_HIND_LEG_BONES('R'));
  return out;
})();
export let _tinkerBuf = null, _tinkerLoader = null;
export function tinkerBuffer(){
  if (!_tinkerBuf){
    _tinkerBuf = fetch(TINKER_GLB).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
    _tinkerBuf.catch(() => { _tinkerBuf = null; });
  }
  return _tinkerBuf;
}
export function tinkerLoader(){
  /* 2026-10-30：改走带解码器的工厂。原来这里裸 new —— 当时 Tinker 导出件确实没有 Draco，
     所以不挂解码器是**当时的事实**而不是规矩。但它意味着这批资产一旦改压缩格式
     （本批就是 meshopt），马会**静默消失**（解压抛错 → 被 catch 吞掉 → 零报错）。 */
  if (!_tinkerLoader) _tinkerLoader = createGLTFLoaderWithDecoders();
  return _tinkerLoader;
}
/* ⚠️⚠️ 预载握手（2026-10-19 · 踩过一次）：13-preload 的 PRELOAD_MANIFEST 会**等每个 GLB
   回报 settleAsset** 才放行；马匹 GLB 的下载在本模块里由 `tinkerBuffer()` 发起，如果只在
   延迟批里调用，预载段会一直等一个永远不来的 settled ⇒ 进度条卡在 9.3/10.8MB、
   页面永远到不了 done（实测 120s 超时）。旧 Rodin 路径的 horseSrcOnce 就是在这里
   settle 的，换成 Tinker 时这条握手必须一起搬过来。
   所以：模块求值期就发起 fetch，并在完成/失败时回报 settle + 进度。 */
/* ⚠️ 2026-10-28：模块求值期的 fetch+settle 已删 —— HorseTinker.glb 移出 PRELOAD_MANIFEST
   （预载不再等它），下载改为**懒加载**：只有 loadStableHorses 走 Tinker 路径（HORSE_MODEL
   ≠ 'rodin'）时才在延迟批里调 tinkerBuffer() 发起 fetch。默认 rodin 三匹 ⇒ 1.96MB 少下。
   若将来把 HORSE_MODEL 改回 'tinker'：该分支自带 tinkerBuffer().then，无需恢复这段。 */
/* 逐匹上色：
   2026-10-20 老黄纠偏（"马的整体外形还要再调整，颜色太深了，跟我们常见的马完全不一样"）：
   根因：原模型自带大块黑白斑块贴图，与 tint 相乘后黑斑死黑、读作烤焦罗威纳犬斑块。
   去掉黑花斑贴图，改用 horseCoatMaps() 的均匀各向异性毛流图与法线图，
   还原纯正、干净的中国传统名马毛色（枣红、纯黑、青白、栗色）。
   眼材质保留深褐，鬃毛保持深色自然对比。 */
/* ── 马身毛发：**程序细毛法线 + 顶点色标记**（2026-10-21 材质隔离实验定稿）────────
   ⚠️⚠️ 老黄四条差评里"毛发像蜡像""配色夸张难看"的**实测根因**（probe/_tmp-mat-iso-2020.mjs
      同机位五种配置对照）：
       ① 原样（模型自带 albedo 图集 + 模型自带法线）⇒ 灰马一身**霉斑**、蜡质感；
       ② **去掉 albedo 图集**（纯 tint）⇒ 立刻干净 ⇒ **霉斑全是那张 UV 图集造成的**
          （那张图不是毛发照片，是各部件在 UV 空间里各画各的颜色：深灰的腿、浅灰的身、
            粉的口鼻 —— 一乘 tint 就成了大块深浅不一的斑块）；
       ③ 再去掉法线 ⇒ 纯色泥塑（干净但没毛）；
       ④ 换成**程序细毛法线** ⇒ 立刻是"有毛的马"；
       ⑤ 同上但强度减半 ⇒ 更自然。
   ⇒ 定稿：**丢掉模型 albedo**（改用顶点色做"黑腿/黑口鼻"这类标记），
     法线换成程序细毛（高频、低强度），roughness 0.70（非全哑光）。
   ⚠️ 教训：不是"贴图越真实越好"，而是**这张模型贴图本身不适合直接乘色** ——
      换成"程序毛流 + 顶点色标记"反而更像真马。 */
export let _furNormal = null;
export function furNormalMap(){
  if (_furNormal) return _furNormal;
  const S = 512;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(S, S);
  /* 各向异性细毛：横向密、纵向疏 ⇒ 条纹沿 y（毛流方向） */
  const gx = 128, gy = 12;
  const g = new Float32Array(gx * gy);
  let seed = 20261021;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
  const at = (x, y) => {
    const fx = (x / S) * gx, ix = Math.floor(fx), tx = fx - ix;
    const fy = (y / S) * gy, iy = Math.floor(fy), ty = fy - iy;
    const a = g[(iy % gy) * gx + (ix % gx)], b = g[(iy % gy) * gx + ((ix + 1) % gx)];
    const c = g[((iy + 1) % gy) * gx + (ix % gx)], d = g[((iy + 1) % gy) * gx + ((ix + 1) % gx)];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  const K = 3.0;                                   // 强度：K3 ≈ 细绒毛，K8 就开始"搓衣板"
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){
    const o = (y * S + x) * 4;
    const nx = -(at(x + 1, y) - at(x - 1, y)) * K;
    const ny = -(at(x, y + 1) - at(x, y - 1)) * K;
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
    img.data[o] = (nx * inv * 0.5 + 0.5) * 255;
    img.data[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
    img.data[o + 2] = (inv * 0.5 + 0.5) * 255;
    img.data[o + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(20, 20);
  t.colorSpace = THREE.NoColorSpace;               // 法线是数据贴图，不能标 sRGB
  t.anisotropy = 8;
  t.needsUpdate = true;
  _furNormal = t;
  return t;
}

/* 顶点色标记：黑腿（真马"黑点"）+ 暗口鼻。色值 = 乘在材质色上的系数。 */
export function markCoatPoints(src){
  const geo = src.geometry;
  if (geo.getAttribute('color')) return;           // 已有就别覆盖
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const h = Math.max(1e-4, bb.max.y - bb.min.y);
  const n = pos.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++){
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = (y - bb.min.y) / h;                  // 0 蹄 → 1 耳
    /* 腿：下 34% 压到 0.45，34%~52% 平滑回到 1（腿毛天然更黑） */
    let f = t < 0.34 ? 0.45 : t < 0.52 ? 0.45 + 0.55 * (t - 0.34) / 0.18 : 1;
    /* 口鼻：最前 + 最低的一小片再压一档（真马口鼻偏深） */
    if (z > bb.max.z - h * 0.10 && t < 0.45) f = Math.min(f, 0.62);
    /* 鼻孔：口鼻两侧各一团深色（2026-10-21 蓝框：马嘴长而窄、无鼻孔 ⇒ 读作"狗/海豹"）。
       zmax=0.457（实测）；鼻孔中心 (±0.038, 1.32, zmax-0.037)，椭球半径 (0.028,0.035,0.06)。 */
    if (y > 1.15 && z > bb.max.z - 0.12){
      const dx = (Math.abs(x) - 0.038) / 0.028, dy = (y - 1.32) / 0.035, dz = (z - (bb.max.z - 0.037)) / 0.06;
      const dd = dx * dx + dy * dy + dz * dz;
      if (dd < 1) f = Math.min(f, 0.38 + 0.62 * dd);
    }
    arr[i * 3] = f; arr[i * 3 + 1] = f; arr[i * 3 + 2] = f;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

/* ⚠️ 2026-10-21（老黄："脖子太厚太短，整个马看起来像一条巨型猎犬"）：
   Tinker 是 Irish Cob 重型马，颈粗短、头大。骏马要颈细长、头小。
   ⚠️ 不能用"骨缩放"——缩放颈链会把子骨（头）的位置也缩进去，反而把脖子**缩短**
   （门禁①就因此从 -0.473 掉到 -0.239）。正解：**只瘦几何顶点**（X 方向压、
   Y/Z 不动）⇒ 颈变细但长度不变。 */
export function slimNeck(src){
  /* ⚠️ v2（2026-10-21 蓝框：马嘴长而窄、无鼻孔、颈侧面厚 ⇒ "巨型猎犬"）：
     ① 颈 X 压 0.78（v1 已有）；② 吻端**加宽**回 ~1.0（头 0.90 × 吻 1.12：
     真马吻端宽钝、有鼻翼，窄长吻 = 狗）；③ Z 不动（颈中心线支点没法定准，
     对称 X 缩放对支点误差免疫，Z 缩放会平移整个头）。全程 smoothstep 羽化，无硬缝。 */
  const geo = src.geometry;
  const pos = geo.attributes.position;
  const n = pos.count;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++){
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let sx = 1 - 0.22 * ss(0.95, 1.08, y) * (1 - ss(1.30, 1.44, y));   // 颈 0.78
    sx *= 1 - 0.10 * ss(1.30, 1.46, y);                                // 头 0.90
    sx *= 1 + 0.12 * ss(0.30, 0.42, z) * ss(1.15, 1.28, y) * (1 - ss(1.40, 1.50, y)); // 吻端钝化
    pos.setX(i, x * sx);
  }
  pos.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

export function tinkerMaterial(m, tint, meshName){
  const c = m.clone();
  /* ⚠️⚠️ 2026-10-20 修两处实打实的缺陷（老黄："颜色太深了，跟我们常见的马完全不一样"）：
     ① horseCoatMaps() 返回的键是 **color / rough / normal**（15-stable.js 1142 行），
        而这里原来写的是 coat.map / coat.normalMap / coat.roughnessMap —— 三个全是 undefined。
        结果 c.map = undefined ⇒ 马身**一张贴图都没有**，只剩一层纯色 + 法线贴图缺失 ⇒
        出图判读"又深又平、不像真马"。必须逐字对上。
     ② 尾巴网格（mesh 名 Tail，材质 horse_body_unique_Tail）**不匹配** Horse_LP/eye/mane 任一条
        ⇒ 落进 else 被刷成纯白。真马尾应与身体同色系（深一档），否则读作"粘了团白棉花"。 */
  const isCoat = /Horse_LP/i.test(m.name || '');
  const isMane  = /mane/i.test(m.name || '') || /BSurface/i.test(meshName || '');
  const isTail  = /tail/i.test(meshName || '') || /tail/i.test(m.name || '');
  if (isCoat){
    /* ⚠️⚠️ 2026-10-21 定稿（老黄："毛发像蜡像""配色夸张难看"）：
       ① **丢掉模型自带的 albedo**（那张 UV 图集是霉斑元凶，见 furNormalMap 上方注释）；
       ② 法线换成**程序细毛**（模型自带法线是"融化蜡块"元凶）；
       ③ roughness 1.0 → 0.70（全哑光也是蜡像主因）；
       ④ **顶点色**做黑腿/暗口鼻标记（代替图集里那些画好的部件颜色）；
       ⑤ 颜色由 tint 决定（干净的单色毛），不再有花斑。 */
    c.map = null;
    c.normalMap = furNormalMap();
    c.normalScale.set(0.30, 0.30);
    c.roughness = 0.70;
    c.envMapIntensity = 0.34;
    c.color.copy(tint);
    c.vertexColors = true;
  }
  else if (/eye/i.test(meshName || '')) c.color.set(0x2a1c14);
  else if (isMane || isTail){
    /* 鬃/尾：跟体毛同色系、比体毛深一档（真马鬃尾与体毛同源）；
       材质保留模型自带的毛发贴图（它的深浅就是毛流），只压暗一档。 */
    c.color.copy(tint).multiplyScalar(0.45);
  }
  else c.color.set(0xFFFFFF);
  c.metalness = 0.0;
  if (!isCoat) c.roughness = Math.max(0.72, c.roughness || 0.88);   // 马身另有 roughness（见上）
  if (!isCoat) c.envMapIntensity = 0.28;
  if (c.clearcoat !== undefined) c.clearcoat = 0.0;
  c.needsUpdate = true;
  return c;
}
export const _tq = new THREE.Quaternion(), _te = new THREE.Euler(), _tid = new THREE.Quaternion();
export const _tv = new THREE.Vector3();
export function tinkerBone(bones, rest, name, x, y, z){
  const b = bones[name]; if (!b) return;
  _te.set(x, y, z, 'XYZ'); _tq.setFromEuler(_te);
  b.quaternion.copy(rest[name] || _tid).multiply(_tq);
}
/* 把"概念上的姿态角"翻译成骨骼旋转。headPitch 正 = 低头（与旧伪蒙皮同号）。
   ⚠️ 骨名按上面的**真值表**取（ORG 链带动头/下颌/耳/鼻，DEF 链带动脖皮/上臂），
   方向也按实测：ORG-neck X 正 = 低头、ORG-head X 正 = 低头 Z 正 = 摇、jaw X 正 = 张嘴。 */
export const TINKER_JAW_CLOSE = 0.46;   // 静息合嘴：模型出厂是"微张"，露上下齿 → 读作龇牙僵尸脸
/* ── 帧内零分配（2026-11-24 · 第 5 批）：6 匹马每帧各走一遍下面的姿态函数，原写法每次拼
   'DEF-forearm' + s、'tail' + padStart(…) 之类的骨名（约百个新串 / 马 / 帧），外加 nw / tw 数组、
   legVal 闭包与它返回的新数组。骨名预先用**同样的表达式**拼好存表，数值与写入顺序不变。 */
const TK_NECK_W = [0.20, 0.24, 0.28, 0.28];
const TK_TAIL_W = [0.45, 0.25, 0.15, 0.10, 0.05];
const TK_NECK = [1, 2, 3, 4].map(n => ['ORG-neck00' + n, 'DEF-neck00' + n]);
const TK_TAIL = [1, 2, 3, 4, 5].map(i => { const p = String(i).padStart(3, '0'); return ['tail' + p, 'DEF-tail' + p]; });
const TK_MANE = [1, 2, 3, 4, 5, 6].map(i => { const p = String(i).padStart(2, '0');
  return ['mane_base' + p, 'mane_top' + p, 'DEF-mane_base' + p, 'DEF-mane_top' + p]; });
const TK_LEG = {};
for (const s of ['L', 'R']) TK_LEG[s] = {
  uArm: 'DEF-upper_arm' + s, uArm1: 'DEF-upper_arm' + s + '001', fArm: 'DEF-forearm' + s, fArm1: 'DEF-forearm' + s + '001',
  fFoot: 'DEF-forefoot' + s, fFoot1: 'DEF-forefoot' + s + '001', fToe: 'DEF-f_toe' + s,
  oUArm: 'ORG-upper_arm' + s, oFArm: 'ORG-forearm' + s, oFFoot: 'ORG-forefoot' + s, oFToe: 'ORG-f_toe' + s, fHoof: 'f_hoof' + s,
  thigh: 'DEF-thigh' + s, thigh1: 'DEF-thigh' + s + '001', lLeg: 'DEF-lower_leg' + s, lLeg1: 'DEF-lower_leg' + s + '001',
  hFoot: 'DEF-hind_foot' + s, hFoot1: 'DEF-hind_foot' + s + '001', rHoofD: 'DEF-r_hoof' + s,
  oThigh: 'ORG-thigh' + s, oLLeg: 'ORG-lower_leg' + s, oHFoot: 'ORG-hind_foot' + s, rHoof: 'r_hoof' + s,
  gF: 'F' + s, gH: 'H' + s,
};
const TK_SIDES = ['L', 'R'];
const TK_ZERO3 = [0, 0, 0];
/* 批五十：applyTinkerPose 的 ⑤ 四肢（旧 leg[0..3] 抬蹄通道 + 新 h.gaitLegs 步态通道，两套同走 DEF/ORG 骨）
   原样抽成同文件私有 helper；gait/gW 只在本段内用，形参 leg/h/B/R 与模块级 TK_* 绑定不变。 */
function tinkerLegs(h, leg, B, R){
const gait = (h.gaitW > 0.001 && h.gaitLegs) ? h.gaitLegs : null;
const gW = gait ? h.gaitW : 0;
/* 原 legVal(k) 闭包返回新数组 [a0·gW, a1·gW, a2·gW]；现在就地读 gait[k]（缺省 TK_ZERO3）再乘 gW，乘法与顺序相同。 */
if (!gait) {
  const lift = Math.max(leg[0], leg[1]);
  for (const s of TK_SIDES){
    const N = TK_LEG[s];
    const on = (s === 'L') ? (leg[0] >= leg[1] && leg[0] > 0.01) : (leg[1] > 0.01);
    const aU = on ? lift * 1.35 : 0, aF = on ? -lift * 1.05 : 0, aT = on ? lift * 0.55 : 0;
    tinkerBone(B, R, N.uArm, aU, 0, 0);
    tinkerBone(B, R, N.uArm1, aU * 0.5, 0, 0);
    tinkerBone(B, R, N.fArm, aF, 0, 0);
    tinkerBone(B, R, N.fArm1, aF * 0.5, 0, 0);
    tinkerBone(B, R, N.fFoot, aT, 0, 0);
    tinkerBone(B, R, N.fFoot1, aT * 0.5, 0, 0);
    tinkerBone(B, R, N.fToe, aT, 0, 0);
    tinkerBone(B, R, N.oUArm, aU, 0, 0);
    tinkerBone(B, R, N.oFArm, aF, 0, 0);
    tinkerBone(B, R, N.oFFoot, aT, 0, 0);
    tinkerBone(B, R, N.oFToe, aT, 0, 0);
    tinkerBone(B, R, N.fHoof, aT, 0, 0);
  }
} else {
  for (const s of TK_SIDES){
    const N = TK_LEG[s];
    /* 前腿：+X = 向前/抬起（2026-10-19 实测）。 */
    const gf = gait[N.gF] || TK_ZERO3;
    const u = gf[0] * gW, l = gf[1] * gW, f = gf[2] * gW;
    const aU = u * 1.20, aF = -l * 1.00, aT = f * 0.55;
    tinkerBone(B, R, N.uArm, aU, 0, 0);
    tinkerBone(B, R, N.uArm1, aU * 0.5, 0, 0);
    tinkerBone(B, R, N.fArm, aF, 0, 0);
    tinkerBone(B, R, N.fArm1, aF * 0.5, 0, 0);
    tinkerBone(B, R, N.fFoot, aT, 0, 0);
    tinkerBone(B, R, N.fFoot1, aT * 0.5, 0, 0);
    tinkerBone(B, R, N.fToe, aT, 0, 0);
    tinkerBone(B, R, N.oUArm, aU, 0, 0);
    tinkerBone(B, R, N.oFArm, aF, 0, 0);
    tinkerBone(B, R, N.oFFoot, aT, 0, 0);
    tinkerBone(B, R, N.oFToe, aT, 0, 0);
    tinkerBone(B, R, N.fHoof, aT, 0, 0);
    /* 后腿：+X = 向后/抬起（2026-10-21 Blender 实测）⇒ 向前要用 -X；
       折腿/抬蹄用 +X（与"向后"同向，但叠加在负的前摆上仍是抬腿）。 */
    const gh = gait[N.gH] || TK_ZERO3;
    const hu = gh[0] * gW, hl = gh[1] * gW, hf = gh[2] * gW;
    const bU = -hu * 1.10, bF = hl * 0.90, bT = hf * 0.50;
    tinkerBone(B, R, N.thigh, bU, 0, 0);
    tinkerBone(B, R, N.thigh1, bU * 0.5, 0, 0);
    tinkerBone(B, R, N.lLeg, bF, 0, 0);
    tinkerBone(B, R, N.lLeg1, bF * 0.5, 0, 0);
    tinkerBone(B, R, N.hFoot, bT, 0, 0);
    tinkerBone(B, R, N.hFoot1, bT * 0.5, 0, 0);
    tinkerBone(B, R, N.rHoofD, bT, 0, 0);
    tinkerBone(B, R, N.oThigh, bU, 0, 0);
    tinkerBone(B, R, N.oLLeg, bF, 0, 0);
    tinkerBone(B, R, N.oHFoot, bT, 0, 0);
    tinkerBone(B, R, N.rHoof, bT, 0, 0);
  }
}
}
export function applyTinkerPose(h, headPitch, headYaw, tailYaw, leg, dt){
  const B = h.anim.bones, R = h.anim.rest;
  /* ① 颈：低头量（rad）。ORG 链带头，DEF 链带脖皮 —— 两条同号同权重。
     ⚠️ 2026-10-21 步态：走/跑时要把"低头吃草"渐隐掉，否则一匹马低着头走路。
     h.grazeW 由 tickStableLife 逐帧趋近（吃草 1 / 走动 0），这里只按权重乘进去。 */
  const gw = (h.grazeW == null) ? 1 : h.grazeW;
  let hp = headPitch * 1.9;
  if (h.role === 'graze') hp += 0.95 * gw; else if (h.role === 'fed') hp += 0.66 * gw;
  /* 颈的分配：越靠上（靠头）弯得越多 ⇒ 脖子是"弧"不是"折"（下段权重小、末两节大）。 */
  const nw = TK_NECK_W;
  for (let i = 0; i < 4; i++){
    const a = hp * nw[i];
    tinkerBone(B, R, TK_NECK[i][0], a, 0, 0);
    tinkerBone(B, R, TK_NECK[i][1], a, 0, 0);
  }
  /* ② 头：点/摇（ORG-head：X 正 = 低头、Z = 摇） */
  tinkerBone(B, R, 'ORG-head', headPitch * 0.55, 0, headYaw * 1.15);
  /* ③ 下颌：静息合嘴 + 吃草时轻嚼。'jaw' 带嘴皮，'DEF-jaw' 带下齿网格。
     ⚠️ 幅度 0.055+0.05 ⇒ 只摆 0.1rad（≈6°），近景读作"嘴没动" ⇒ 加到 0.085+0.065
     （≈9°，门禁 horse-motion-guard 的"下颌角摆动 ≥0.05rad"也随之更稳）。 */
  const chew = (h.role === 'graze' || h.role === 'fed')
    ? (0.085 + 0.065 * Math.sin(_stT * 5.4 + h.phase)) * gw
      + 0.008 * Math.sin(_stT * 0.9 + h.phase) * (1 - gw)
    : 0.008 * Math.sin(_stT * 0.9 + h.phase);
  tinkerBone(B, R, 'jaw', -TINKER_JAW_CLOSE + chew, 0, 0);
  tinkerBone(B, R, 'DEF-jaw', -TINKER_JAW_CLOSE + chew, 0, 0);
  /* ④ 尾：尾网格主骨是纯名 tail001..005，体上尾根是 DEF-tail001..005 —— 两条都转。 */
  const tw = TK_TAIL_W;
  for (let i = 1; i <= 5; i++){
    const a = tailYaw * tw[i - 1], nm = TK_TAIL[i - 1];
    tinkerBone(B, R, nm[0], 0, 0, a);
    tinkerBone(B, R, nm[1], 0, 0, a);
  }
  /* ⑤ 四肢。两套通道：
     · 旧：leg[0..3] 是"抬蹄量"（原地点一下），前腿只用 0/1；
     · 新：h.gaitLegs 是 { FL,FR,HL,HR } → [前摆角, 抬腿/折腿量, 蹄角]，由
       tickStableLife 的步态生成器逐帧算（2026-10-21 接入"会走/会跑"）。
     两套都走同一组 DEF/ORG 骨；**DEF 与 ORG 同号同权重**，否则皮肤和骨头会撕开。 */
  tinkerLegs(h, leg, B, R);   // 批五十：原内联 59 行四肢段（L381–439）原样抽去同文件 tinkerLegs(h, leg, B, R)
  /* ⑥ 耳朵：耳皮挂纯名 earL/earR（耳尖是它的子骨 earL001）⇒ 转父骨即可。 */
  const earFlick = h.flickT > 0 ? 0.30 * Math.sin(Math.PI * Math.min(1, 1 - h.flickT / 0.9)) : 0;
  tinkerBone(B, R, 'earL', 0, 0, earFlick);
  tinkerBone(B, R, 'earR', 0, 0, -earFlick);
  tinkerBone(B, R, 'DEF-earL', 0, 0, earFlick * 0.6);
  tinkerBone(B, R, 'DEF-earR', 0, 0, -earFlick * 0.6);
  /* ⑦ 鼻孔：鼻皮挂纯名 noseL/noseR，DEF-noseL/R 也带着一点。 */
  h.flare = Math.max(0, (h.flare || 0) - dt * 1.3);
  tinkerBone(B, R, 'noseL', h.flare, 0, 0);
  tinkerBone(B, R, 'noseR', h.flare, 0, 0);
  tinkerBone(B, R, 'DEF-noseL', h.flare, 0, 0);
  tinkerBone(B, R, 'DEF-noseR', h.flare, 0, 0);
  /* ⑧ 鬃毛：次级摆动。⚠️ 这匹马的鬃是**独立网格**（BSurfaceMesh001，63 顶点），
     其中 33 个顶点挂在 **DEF-neck001..004** 上（⇒ 抬头/低头时鬃自然跟着甩），
     只有 9 个顶点挂纯名 mane_base02..06 ⇒ 靠它做"次级摆动"能动的肉很少。
     ⇒ 幅度给到 0.05rad（原来 0.022 几乎看不出），相位逐节错开，读作"鬃毛一颤一颤"。 */
  for (let i = 1; i <= 6; i++){
    const nm = TK_MANE[i - 1];
    const sway = 0.05 * Math.sin(_stT * 1.6 + h.phase + i * 0.7);
    tinkerBone(B, R, nm[0], 0, 0, sway);
    tinkerBone(B, R, nm[1], 0, 0, sway * 1.2);
    tinkerBone(B, R, nm[2], 0, 0, sway);
    tinkerBone(B, R, nm[3], 0, 0, sway * 1.2);
  }
  h.lastHP = headPitch; h.lastHY = headYaw; h.lastTY = tailYaw;
  /* 诊断快照：原 leg.slice() 每帧新数组；改成拷进这匹马自己的一份（leg 长度恒 4，读法不变） */
  const ll = h.lastLeg || (h.lastLeg = [0, 0, 0, 0]);
  for (let i = 0; i < leg.length; i++) ll[i] = leg[i];
}
/* ── 低头（吃草/就食）：把"颈+头"绕颈根的 X 轴向下转 ────────────────────────
   ⚠️ 真模型是**静态单网格**（无骨骼），所以只能在**几何**上做。参数是
     outputs/_diag/horse-view.html?graze=1 六格侧视对照实测出来的：
       · 25° = 微微低头（"就着马夫手里的草料"）；35° = 明显的低头吃草；45° 略过头；
       · **63° 以上立刻读成"脖子被压扁/折断"**（环状管在急转处自交）——所以上限锁 45°。
     枢轴 (y0.04, z0.13) 是"颈在胸口上的根"（模型局部坐标，包围盒 y∈[−0.451,0.451]）；
     权重 = z 门 × y 门，**y 门是为了不碰前腿**（腿在 y<0.05）。 */
/* 保留：换回 Tinker 骨骼马时的低头烘焙路径。已导出、被 src/15c-horse-life.js 引用，
   故不再需要 eslint-disable-next-line no-unused-vars（2026-11-14 清理过期指令）。 */
export function bendHeadDown(geo, deg){
  const th = deg * Math.PI / 180, p = geo.attributes.position;
  const PY = 0.04, PZ = 0.13;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++){
    const y = p.getY(i), z = p.getZ(i);
    const w = sm(0.13, 0.30, z) * sm(0.06, 0.20, y);
    if (w <= 0) continue;
    const dy = y - PY, dz = z - PZ, a = th * w;
    p.setY(i, PY + dy * Math.cos(a) - dz * Math.sin(a));
    p.setZ(i, PZ + dy * Math.sin(a) + dz * Math.cos(a));
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
}
/* 硬化批十：给真马「补零件 + 上花纹」到伪蒙皮安装（原 L493–964）整簇已搬去 15h-horse-skin.js；门面约束：import 后 export 同一批绑定，不写 export … from。 */
import { taperedTube, snapAnchor, sideSurfacePoint, lowestSurfacePoint, HORSE_ANCHOR_APPROX, decorateHorseGeometry, horseWeights, horsePivots, bakeHorseShading, installHorseRig } from './15h-horse-skin.js';
export { taperedTube, snapAnchor, sideSurfacePoint, lowestSurfacePoint, HORSE_ANCHOR_APPROX, decorateHorseGeometry, horseWeights, horsePivots, bakeHorseShading, installHorseRig };

/* ── Rodin 马的姿态：同一个"角度语义"写进伪蒙皮 uniform ─────────────────────
   口径与 applyTinkerPose 保持一致（这样 tickStableLife 只算一份角度，两条路通用）：
     · 头：+ = 低头；吃草那两匹额外加基角（graze 0.95 / fed 0.66）× grazeW
     · 尾：tailYaw 原样（shader 里 rigRY 绕竖轴 = 左右甩）
     · 腿：伪蒙皮的 rigRX **正 = 蹄子向后**，而 gaitPose 的 u 是"前为正"⇒ 取负号
   ⚠️ 伪蒙皮做不出屈膝，整条腿绕肩/髋摆；15~25m 观感距离够用（旧 Tripo 马同款）。 */
export function applyRodinPose(h, headPitch, headYaw, tailYaw, leg){
  const rig = h.mat && h.mat.userData && h.mat.userData.rig;
  if (!rig) return;
  const gw = (h.grazeW == null) ? 1 : h.grazeW;
  let hp = headPitch * 1.9;
  if (h.role === 'graze') hp += 0.95 * gw; else if (h.role === 'fed') hp += 0.66 * gw;
  rig.head.x = hp;
  rig.head.y = headYaw * 1.15;
  rig.tail.x = tailYaw;
  /* 咀嚼：口径与 Tinker 路径同源（吃草/受喂那两匹 5~9°，其余只有底噪） */
  const chew = (h.role === 'graze' || h.role === 'fed')
    ? (0.085 + 0.065 * Math.sin(_stT * 5.4 + h.phase)) * gw
      + 0.008 * Math.sin(_stT * 0.9 + h.phase) * (1 - gw)
    : 0.008 * Math.sin(_stT * 0.9 + h.phase);
  rig.jaw.x = chew;
  const gait = (h.gaitW > 0.001 && h.gaitLegs) ? h.gaitLegs : null;
  if (gait){
    const g = h.gaitW, k = (n) => -((gait[n] ? gait[n][0] : 0) * g);
    rig.leg.set(k('FL'), k('FR'), k('HL'), k('HR'));
  } else {
    /* 静止时偶尔抬前蹄：leg[0]=左前 leg[1]=右前（与 Tinker 路径同口径） */
    rig.leg.set(-(leg[0] || 0) * 1.2, -(leg[1] || 0) * 1.2, 0, 0);
  }
}

/* ── 每匹马的"生活"状态（装完 rig 后登记；tickStableLife 每帧推）────────────── */

export let _stT = 0;

/* 仿真时钟：拆分前是本文件的 `let _stT`（15b 读、15c 写）。
   模块导出是只读绑定，写只能走这个函数 —— 与原 `_stT += Math.min(Math.max(dt,0),0.1)` 逐字一致。 */
export function advanceStableTime(dt){
  _stT += Math.min(Math.max(dt, 0), 0.1);
  return _stT;
}
