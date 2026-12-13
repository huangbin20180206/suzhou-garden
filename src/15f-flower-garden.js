// 15f-flower-garden.js — 马厩背后的四季花圃（2026-12-02 建 · 2026-12-03 按苏式重做）。
//
// 2026-12-03 老黄看了第一版冬景："这个审美跟你的智力和气质不是很符合"。第一版的毛病：
//   田字四畦 + 黑土 + 灰砖畦沿 + 十字砖路 + 竹篱 = 菜园 / 市政花坛；花按网格插；冬天只剩四块裸土；中心石头是个团块。
// 重做依据苏州宅园的花木做法（"以墙为纸、以石为绘"）：
//   · 北面一堵粉墙黛瓦（带三扇漏窗）作底，两端各折回一小段 —— 花木是画在墙上的；
//   · 墙前正中一座**叠石牡丹台**（湖石勾边的不规则高台，苏州园林常见），春天牡丹，平时芍药叶 / 书带草；
//   · 两侧与前方是**自然式花境**：不规则的一团团，湖石半埋勾边，花从中心向边缘渐稀，不排行列；
//   · 地被用**书带草**（沿阶草）镶边，四季常绿 —— 冬天也不露黑土；
//   · 一条**冰裂纹**石板曲径从马厩后墙下蜿蜒到牡丹台前，台前一方花街小场（瓦片侧立海棠纹、碎卵石填心、正中一朵梅）、两只石鼓凳；
//   · 骨架常绿 / 冬景：南天竹（冬挂红果）、山茶（冬春红花）、蜡梅（深冬黄花、枝条先于叶）、水仙（台脚）。
//
// ── 尺度：跟着马厩走 ──
//   马厩场院世界 x∈[32,48]，厩身后墙 z=−6.4。花圃同面阔 14.8m（x 32.6~47.4），进深到北墙 z=−17.6（约 9.7m），
//   ≈ 厩身占地的 4 倍。西距园东墙外皮（30.6）2m。
//
// ── 四季（花历曲线在 12g PHENO 的 garden*，代表日 春 4/12 · 夏 7/10 · 秋 10/12 · 冬 1/22）──
//   春：牡丹（台上）+ 二月兰（花境，紫蓝）；
//   夏：萱草（橙）、绣球（蓝 / 白）、墙下蜀葵；
//   秋：菊（各团分色）；南天竹叶转红；
//   冬：蜡梅（黄）、山茶（红）、南天竹红果、水仙（白）。书带草与山茶、南天竹四季常绿。
//
// ── 实现约束（不变）──
//   · 随机全走私有流 mulberry32：不吃全局 rnd()（布局指纹不漂）。不调 06h 的 makeTaihuPeak（它吃全局 rr）。
//   · 每个品种两张 InstancedMesh（叶 + 花），花头逐实例颜色；生长量走材质 uniform uGrow，值变了才写；≈0 时隐藏。
//   · 湖石 / 墙 / 台 / 路都是静态网格，各自合并成一张。
import { THREE, mergeGeometries } from '../vendor.js';
import { mulberry32, ENV_REF } from './00-config.js';
import { MAT, addWind, registerWeatherRoles } from './01-materials.js';
import { makeWallRun, makeWallCap } from './03-factory.js';
import { SITE_LABELS } from './03a-names.js';
import { groundHeight } from './05-water.js';
import { fbm3 } from './06h-rock.js';
import { inSwingClear } from './15g-swing.js';

/* 范围、北墙、牡丹台、曲径（世界坐标；南 = +z 一侧靠马厩） */
export const FG = Object.freeze({
  x0: 32.6, x1: 47.4, zS: -7.9, wallZ: -17.6, cx: 40.0,
  wallH: 2.5, returnLen: 2.2,
  terrace: { x: 40.0, z: -16.15, rx: 2.7, rz: 1.05, h: 0.55 },
  plaza: { x: 40.0, z: -14.25, r: 1.0 },
  path: [[40.0, -7.6], [39.2, -9.0], [39.4, -10.4], [40.6, -11.6], [40.4, -12.9], [40.0, -13.6]],
  pathW: 1.05,
});
/* 花境团块：中心、半径、扭转相位（轮廓 = 椭圆 × 低频起伏，见 blobR） */
export const DRIFTS = Object.freeze([
  { id: 'W',  x: 35.4, z: -13.4, rx: 2.1, rz: 2.1, ph: 0.7 },
  { id: 'E',  x: 44.7, z: -12.6, rx: 2.3, rz: 2.3, ph: 2.1 },
  { id: 'SW', x: 35.9, z: -9.5,  rx: 1.7, rz: 1.05, ph: 4.0 },
  { id: 'SE', x: 43.9, z: -9.3,  rx: 1.9, rz: 1.15, ph: 5.2 },
  { id: 'NW', x: 34.4, z: -16.5, rx: 1.4, rz: 0.75, ph: 1.3 },
  { id: 'NE', x: 45.6, z: -16.5, rx: 1.4, rz: 0.75, ph: 3.3 },
]);

/* 品种表：ch = ENV.cur 上的物候通道；leafCh 缺省 ⇒ 叶随花通道（"换季摆花"），'always' ⇒ 常绿。 */
const SPECIES = {
  orycho:   { ch: 'gardenOrycho',   leaf: 0x56803C, head: 'small', hr: 0.034, h: [0.24, 0.36], lr: 0.11, blades: 6,
              cols: [0x8C7CC8, 0x9A86D4, 0x7E70BE, 0xA597DA, 0xB8AEE0], perHead: 4 },
  peony:    { ch: 'gardenPeony',    leafCh: 'gardenPeonyLeaf', leaf: 0x4C7A36, head: 'peony', hr: 0.10, h: [0.55, 0.75], lr: 0.32, blades: 9, mound: true,
              cols: [0xB3264E, 0xE88AA6, 0xF3ECE2, 0x8A3A80, 0xD24A6A], perHead: 3 },
  daylily:  { ch: 'gardenDaylily',  leaf: 0x5A8A3A, head: 'trumpet', hr: 0.050, h: [0.55, 0.80], lr: 0.20, blades: 8,
              cols: [0xE8742A, 0xF08C2E, 0xE0602A, 0xF2A13A], perHead: 3 },
  hydrangea:{ ch: 'gardenHydrangea', leafCh: 'gardenHydrangeaLeaf', leaf: 0x3F7032, head: 'mop',   hr: 0.13, h: [0.75, 1.0], lr: 0.42, blades: 0, shrub: true,
              cols: [0x7FA3D8, 0x9AB6E2, 0x6E8FCC, 0xE8ECF2, 0xB7A4D6], perHead: 7 },
  hollyhock:{ ch: 'gardenHollyhock',leaf: 0x4E8034, head: 'cup',   hr: 0.060, h: [1.35, 1.80], lr: 0.18, blades: 7,
              cols: [0xE0789A, 0xA81E44, 0xF2E8E0, 0xD85C84], perHead: 6, spike: true },
  mum:      { ch: 'gardenMum',      leaf: 0x48723A, head: 'pom',   hr: 0.048, h: [0.40, 0.62], lr: 0.16, blades: 8,
              cols: null, perHead: 4 },
  narcissus:{ ch: 'gardenNarcissus',leaf: 0x5E8A48, head: 'small', hr: 0.032, h: [0.24, 0.32], lr: 0.08, blades: 5,
              cols: [0xF6F2E4, 0xFBF6EA], perHead: 3 },
  camellia: { ch: 'gardenCamellia', leafCh: 'always', leaf: 0x2F5A2C, head: 'cup', hr: 0.050, h: [1.0, 1.35], lr: 0.55, shrub: true,
              cols: [0xB81E2E, 0xD04A5E, 0xC22838], perHead: 16 },
  nandina:  { ch: 'gardenNandinaBerry', leafCh: 'always', leaf: 0x4A6A30, head: 'berry', hr: 0.022, h: [0.85, 1.15], lr: 0.30, shrub: true, canes: true,
              cols: [0xC0201E, 0xD8302A, 0xA81818], perHead: 18 },
  wintersweet:{ ch: 'gardenWintersweet', leafCh: 'gardenWintersweetLeaf', leaf: 0x557A34, head: 'small', hr: 0.030, h: [1.5, 1.9], lr: 0.65, shrub: true, twigs: true,
              cols: [0xF2CE4A, 0xE8C040, 0xF6D860], perHead: 60 },
};
/* 花圃补档（2026-12-13 polish21 · 老黄："花圃四季更迭，常绿常彩"）：补齐 2 中 ~ 3 中、5 月、8 下 ~ 9 月三段空档。
   迎春（牡丹台两端，绿枝黄花）/ 芍药（W·E 两团，牡丹之后）/ 玉簪（北墙下墙阴，白花）/ 秋海棠（SW·SE 两团，粉）。
   ⚠️ ?garden2=0 不建（逃生口）；随机走独立流 prng2（不碰 prng ⇒ 原有每一株位置 / 颜色逐字不变）。 */
SPECIES.jasmine = { ch: 'gardenJasmine', leafCh: 'gardenJasmineLeaf', leaf: 0x5E8A3A, head: 'small', hr: 0.024, h: [0.75, 0.95], lr: 0.62, shrub: true, twigs: true, twigCol: 0x4E7A36,
                    cols: [0xF6D23A, 0xF0C82E, 0xF8DC52], perHead: 70 };
SPECIES.paeonia = { ch: 'gardenPaeonia', leafCh: 'gardenPaeoniaLeaf', leaf: 0x4F7E38, head: 'peony', hr: 0.078, h: [0.50, 0.70], lr: 0.26, blades: 9, mound: true,
                    cols: [0xF0A8BC, 0xFBF1EC, 0xC8345A, 0xF4C4D2], perHead: 3 };
SPECIES.hosta =   { ch: 'gardenHosta', leafCh: 'gardenHostaLeaf', leaf: 0x5A8C48, head: 'trumpet', hr: 0.050, h: [0.60, 0.85], lr: 0.30, blades: 8, mound: true, spike: true,
                    cols: [0xFBFAF4, 0xF2F0FA, 0xF8F6EA], perHead: 7 };
SPECIES.begonia = { ch: 'gardenBegonia', leafCh: 'gardenBegoniaLeaf', leaf: 0x4C7A3E, head: 'cup', hr: 0.046, h: [0.40, 0.55], lr: 0.18, blades: 7, mound: true,
                    cols: [0xF07898, 0xE45C84, 0xF4A0BA, 0xEA6E92], perHead: 12 };
export const GARDEN2_ON = (() => { try { return !/[?&]garden2=0\b/.test(location.search); } catch { return true; } })();
/* 菊：各团分色（宅园菊花讲究"一团一色"，不做彩虹混种） */
const MUM_BY_DRIFT = { W: [0xE8B923, 0xF0C840], SW: [0xF2EEE0, 0xE6E1CF], SE: [0xA45AA8, 0xC07AB8] };

const gy = (x, z) => groundHeight(x, z);
/* 花境轮廓：归一化半径 ≤ 1 即在团内 */
function blobR(d, x, z){
  const dx = (x - d.x) / d.rx, dz = (z - d.z) / d.rz;
  const a = Math.atan2(dz, dx);
  const k = 1 + 0.16 * Math.sin(2 * a + d.ph) + 0.09 * Math.sin(3 * a + 2.1 * d.ph);
  return Math.hypot(dx, dz) / k;
}
function blobEdge(d, a){
  const k = 1 + 0.16 * Math.sin(2 * a + d.ph) + 0.09 * Math.sin(3 * a + 2.1 * d.ph);
  return [d.x + Math.cos(a) * d.rx * k, d.z + Math.sin(a) * d.rz * k];
}
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/* 团内撒点：抖动网格 + 向边缘渐稀（中心满、外缘 25% 处开始稀到 0） */
function scatterDrift(d, step, prng, inner = 0.92){
  const out = [];
  for (let x = d.x - d.rx * 1.3; x < d.x + d.rx * 1.3; x += step){
    for (let z = d.z - d.rz * 1.3; z < d.z + d.rz * 1.3; z += step){
      const px = x + (prng() - 0.5) * step * 0.9, pz = z + (prng() - 0.5) * step * 0.9;
      const r = blobR(d, px, pz);
      if (r > inner) continue;
      if (prng() > 1 - ss(0.62 * inner, inner, r)) continue;
      out.push([px, pz]);
    }
  }
  return out;
}
/* 牡丹台台面轮廓（同 blob 写法） */
const TER = { x: FG.terrace.x, z: FG.terrace.z, rx: FG.terrace.rx, rz: FG.terrace.rz, ph: 0.4 };

/* ── 几何 ── */
function headGeo(kind){
  if (kind === 'peony'){
    /* 两圈花瓣（每瓣一只压扁的半球）+ 花心：远看是重瓣的团花，不再是一粒圆点 */
    const parts = [];
    for (const [n, r, tilt, y] of [[6, 0.55, 0.9, 0.05], [5, 0.28, 0.5, 0.18]]){
      for (let i = 0; i < n; i++){
        const p = new THREE.SphereGeometry(0.42, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
        p.scale(1, 0.45, 0.75);
        p.rotateZ(-tilt);
        p.translate(r, y, 0);
        p.rotateY(i / n * Math.PI * 2 + (r < 0.4 ? 0.5 : 0));
        parts.push(p.toNonIndexed());
      }
    }
    const c = new THREE.IcosahedronGeometry(0.22, 0); c.translate(0, 0.22, 0); parts.push(c);
    for (const p of parts) p.deleteAttribute('uv');
    const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
  }
  if (kind === 'mop'){ const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++){ const s = 1 + 0.10 * Math.sin(p.getX(i) * 9) * Math.sin(p.getZ(i) * 8); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.78, p.getZ(i) * s); }
    g.computeVertexNormals(); return g; }
  if (kind === 'cup'){ const g = new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(1, 0.62, 1); return g; }
  if (kind === 'pom'){ const g = new THREE.IcosahedronGeometry(1, 1); g.scale(1, 0.72, 1); return g; }
  if (kind === 'trumpet'){ const g = new THREE.ConeGeometry(1, 1.5, 6, 1, true); g.rotateX(Math.PI); g.translate(0, 0.75, 0); return g; }
  if (kind === 'berry'){ return new THREE.IcosahedronGeometry(1, 0); }
  const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.6, 1); return g;
}
/* 草本叶丛：n 片弯垂的窄叶（叶尖外翻），根部 y=0，高 1、半径 1（实例里缩放） */
function bladeClump(n, bend = 0.45, bw = 0.16){
  const parts = [];
  for (let i = 0; i < n; i++){
    const p = new THREE.PlaneGeometry(bw, 1, 1, 4);
    p.translate(0, 0.5, 0);
    const pos = p.attributes.position;
    for (let k = 0; k < pos.count; k++){
      const y = pos.getY(k);
      pos.setX(k, pos.getX(k) * (1 - y * 0.85));
      pos.setZ(k, bend * y * y);                       // 外翻
      pos.setY(k, y * (1 - 0.25 * y * bend));
    }
    p.rotateY(i / n * Math.PI * 2 + (i % 2) * 0.3);
    const lean = 0.25 + 0.25 * ((i * 7) % 3) / 2;
    p.scale(1, 1 - lean * 0.2, 1);
    parts.push(p.toNonIndexed());
  }
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
/* 灌木冠：5 团压扁的多面球叠成一丘（不是一颗光滑绿球） */
function shrubMound(){
  const parts = [], pr = mulberry32(31);
  for (let i = 0; i < 6; i++){
    const g = new THREE.IcosahedronGeometry(0.55 + pr() * 0.2, 1);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++){ const s = 0.85 + 0.3 * fbm3(p.getX(k) * 3, p.getY(k) * 3, p.getZ(k) * 3, 7 + i, 2); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); }
    const a = i / 6 * Math.PI * 2;
    g.translate(Math.cos(a) * 0.42 * (i ? 1 : 0), 0.55 + pr() * 0.45, Math.sin(a) * 0.42 * (i ? 1 : 0));
    parts.push(g);
  }
  const g = mergeGeometries(parts); g.scale(1, 0.9, 1); g.computeVertexNormals(); return g;
}
/* 枝条（蜡梅冬天先花后叶，枝要看得见）/ 竹状茎（南天竹）：几根从根部扇出的细枝，局部高 1 */
/* 蜡梅的分叉骨架（2026-12-12 复核修）。
   ⚠️ 为什么要有它：花头原来按 `a=随机整圈 / lean∈[0.3,0.7] / t∈[0.3,1]` 独立撒一个圆锥面，
   而枝是**固定 9 根、朝均等分布的 9 个方向**——两个随机流互不知情，于是实测 60 团花里
   26 团离最近的枝 >0.5m、最远 0.95m。冬季叶落尽（gardenWintersweetLeaf=0）后，
   这些花就只剩"悬在枝丛外的空中"一种读法。老黄 2026-12-12 圈出来的就是它。
   ⇒ 现在花头**从这张骨架挑一根枝、沿枝取一点**，天然贴着枝。
   ⚠️ 骨架必须与 twigGeo 用**同一个私有流**（mulberry32(41)）与同一套抽数顺序：
     先建骨架、再拿去画几何，两处不可能再各算各的。 */
function wintersweetSkeleton(){
  const pr = mulberry32(41), n = 9, branches = [];
  for (let i = 0; i < n; i++){
    const a = i / n * Math.PI * 2 + pr() * 0.5, lean = 0.30 + pr() * 0.35;
    const L = 0.8 + pr() * 0.25;
    branches.push({ a, lean, L });
  }
  return branches;
}
/* 枝上一点：dir(a,lean) 是几何里 rotateZ(lean) 再 rotateY(a) 之后的方向（单位向量）。
   返回世界偏移（未乘叶高缩放 h*0.9，调用方自己乘，和几何的 _s.set(h*0.9,h,h*0.9) 对齐）。 */
function branchPoint(br, t){
  const sl = Math.sin(br.lean), cl = Math.cos(br.lean);
  const lx = sl * br.L * t, ly = cl * br.L * t;
  return { x: Math.cos(br.a) * lx, y: ly, z: -Math.sin(br.a) * lx };
}
function twigGeo(canes){
  const parts = [], pr = mulberry32(canes ? 52 : 41);
  const n = canes ? 7 : 9;
  for (let i = 0; i < n; i++){
    const a = i / n * Math.PI * 2 + pr() * 0.5, lean = canes ? 0.10 + pr() * 0.12 : 0.30 + pr() * 0.35;
    const L = canes ? 0.85 + pr() * 0.2 : 0.8 + pr() * 0.25;
    const c = new THREE.CylinderGeometry(canes ? 0.012 : 0.008, canes ? 0.016 : 0.018, L, 4, 1, true);
    c.translate(0, L / 2, 0);
    c.rotateZ(lean); c.rotateY(a);
    parts.push(c.toNonIndexed());
    if (!canes){                                       // 蜡梅：每枝两根小侧枝
      for (const t of [0.45, 0.7]){
        const s = new THREE.CylinderGeometry(0.004, 0.008, L * 0.4, 3, 1, true);
        s.translate(0, L * 0.2, 0); s.rotateZ(lean + 0.6 * (pr() > 0.5 ? 1 : -1)); s.rotateY(a);
        const tip = new THREE.Vector3(0, L * t, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), lean).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
        s.translate(tip.x, tip.y, tip.z);
        parts.push(s.toNonIndexed());
      }
    }
  }
  for (const p of parts) p.deleteAttribute('uv');
  return mergeGeometries(parts);
}
/* 湖石块：球面网格按"脊状"fbm 推出起伏（|n| 折出棱线，读成石而不是卵石），
   上下各削一刀出"叠石层面"（台沿石要能叠、要平着压在土上），水平方向按种子拉长 1~1.45 倍；
   最后拆成非索引三角再算法线 ⇒ 每个面一块平光，皴面硬朗。 */
function stoneGeo(seed){
  const g = new THREE.SphereGeometry(1, 12, 9);
  const p = g.attributes.position;
  const stretch = 1 + 0.45 * ((seed * 0.618) % 1);
  for (let k = 0; k < p.count; k++){
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const n = fbm3(x * 1.6 + seed, y * 2.1, z * 1.6, 300 + seed, 4);       // 约 0~1
    const ridge = 1 - Math.abs(n * 2 - 1);                                     // 脊：中值处折起
    const s = 0.70 + 0.30 * n + 0.22 * ridge;
    let yy = y * s * 0.78;
    yy = Math.min(yy, 0.50 + 0.08 * n);                                        // 顶面削平（叠石层面）
    yy = Math.max(yy, -0.42);                                                  // 底面贴地
    p.setXYZ(k, x * s * stretch, yy, z * s);
  }
  const f = g.toNonIndexed();
  f.computeVertexNormals();
  return f;
}

/* 生长量 uniform（同第一版）：在 addWind 的着色器之上再缩放 */
function growMat(base, amp){
  const m = base;
  addWind(m, amp, 1.6, 'base');
  const prev = m.onBeforeCompile;
  m.userData.uGrow = { value: 0 };
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.uGrow = m.userData.uGrow;
    sh.vertexShader = 'uniform float uGrow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= uGrow;');
  };
  /* 键要保留 addWind 的 'wind|' 前缀：wind-audit / _coverage-audit 都以
     `customProgramCacheKey().indexOf('wind|')===0` 判"材质是否在风场里"（v1.3.0 修）。
     后接 '|fgGrow'：本材质多一个 uGrow 注入，不能与普通风材质共用 program。 */
  m.customProgramCacheKey = () => 'wind|v2|fgGrow';
  return m;
}

/* 阴影随生长量缩放（2026-12-04 polish6 · 复核 P2）：投影的灌木叶（绣球 / 蜡梅 / 南天竹等）主材质吃 uGrow，
   默认深度材质不吃 ⇒ 生长到一半（或秋冬端点停在中间值）时影子仍是满冠。与 06m S 弯茎同法：
   深度材质注入同一个 uGrow uniform 对象，program 全园共用一个键。风摆不进深度（幅度 ≤6cm，影子看不出）。 */
function growDepthMat(uGrow){
  const m = new THREE.MeshDepthMaterial();   // 与 sStemDepthMat 同：不指定 packing，随渲染器阴影管线默认
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrow = uGrow;
    sh.vertexShader = 'uniform float uGrow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed *= uGrow;');
  };
  m.customProgramCacheKey = () => 'fg-grow-depth';
  return m;
}

/* 蜀葵的花茎（2026-12-12 复核修）。
   ⚠️ 为什么要有它：spike 分支把 6 朵花按 y = h*(0.42…0.98) 竖着排（h 1.35~1.80 ⇒ 跨度 0.57~1.14m），
   而叶用的是 bladeClump —— **只有叶片、没有茎**，且叶实例贴地（实测 y −0.26~−0.16）。
   实测 30 朵花里 19 朵离最近的叶 >0.5m、最远 1.15m ⇒ 一串花悬在空气里，底下什么都没有。
   夏季实拍确认：白/粉球竖着飘在白墙前，下面直接是草地。
   ⇒ 给每株加一根从地面直上到花顶的细茎，花**贴着这根茎**排。
   蜀葵本来就是"高杆串花"的形态，这根茎它本来就应该有。 */
function stalkGeo(){
  const c = new THREE.CylinderGeometry(0.010, 0.016, 1, 4, 1, true);
  c.translate(0, 0.5, 0);                 // 底部在原点，向上长 1 个单位（实例缩放 = h*1.02）
  const g = c.toNonIndexed(); g.deleteAttribute('uv');
  return g;
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _Y = new THREE.Vector3(0, 1, 0);
/* 蜡梅骨架只建一次（与 twigGeo 共用 mulberry32(41)）—— 花与枝必须对得上，见 wintersweetSkeleton 注释。 */
const WINTERSWEET_BRANCHES = wintersweetSkeleton();

/* 一个品种：roots = [[x,z,(baseY)], …]（baseY 缺省取地形；牡丹台上的给台面高） */
function plantSpecies(key, roots, prng, colsFor){
  const sp = SPECIES[key];
  const leafMat = growMat(new THREE.MeshStandardMaterial({ color: sp.leaf, roughness: 0.86, side: THREE.DoubleSide }), sp.shrub ? 0.02 : 0.05);
  const headMat = growMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide }), sp.shrub ? 0.02 : 0.06);
  const leafGeo = sp.shrub ? (sp.canes ? bladeClumpTop() : shrubMound()) : sp.mound ? shrubMound() : bladeClump(sp.blades || 6, sp.bend ?? 0.45, sp.bw ?? 0.16);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, roots.length);
  const heads = new THREE.InstancedMesh(headGeo(sp.head), headMat, roots.length * sp.perHead);
  let twigs = null;
  if (sp.twigs || sp.canes || sp.spike){
    const tm = new THREE.MeshStandardMaterial({ color: sp.twigCol ?? (sp.canes ? 0x6B5A34 : sp.spike ? sp.leaf : 0x4A3626), roughness: 0.9 });
    /* spike（蜀葵）：用直茎几何；其余沿用 twigGeo（分叉枝 / 南天竹茎）。 */
    twigs = new THREE.InstancedMesh(sp.spike ? stalkGeo() : twigGeo(!!sp.canes), tm, roots.length);
    twigs.castShadow = true; twigs.receiveShadow = true;
  }
  leaves.castShadow = !!sp.shrub; leaves.receiveShadow = true;
  if (leaves.castShadow) leaves.customDepthMaterial = growDepthMat(leafMat.userData.uGrow);
  heads.castShadow = false; heads.receiveShadow = false;
  let hi = 0;
  roots.forEach(([x, z, by], i) => {
    const y = (by !== undefined ? by : gy(x, z)) + 0.01;
    /* 秋千让位（2026-12-11 · 15g SWING.clear）：随机照抽、实例照占，只把这一株缩成 0 ——
       私有流的抽数与实例序号一位不变，其余每一株的位置 / 颜色逐字不变。 */
    const clr = inSwingClear(x, z), hi0 = hi;
    const h = sp.h[0] + (sp.h[1] - sp.h[0]) * prng();
    const yaw = prng() * Math.PI * 2;
    _q.setFromAxisAngle(_Y, yaw);
    const lr = sp.lr * (0.8 + prng() * 0.4);
    if (sp.shrub){
      if (sp.canes) _s.set(lr, h, lr);                         // 南天竹：叶在茎顶（见 bladeClumpTop）
      else if (sp.twigs) _s.set(lr * 0.9, h * 0.42, lr * 0.9);  // 蜡梅：叶冠贴着枝
      else _s.set(lr, h * 0.62, lr);
      leaves.setMatrixAt(i, _m4.compose(_p.set(x, y + (sp.twigs ? h * 0.38 : 0), z), _q, _s));
      if (twigs) twigs.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _s.set(h * 0.9, h, h * 0.9)));
    } else {
      if (sp.mound) _s.set(lr * 0.75, h * 0.42, lr * 0.75);   // 牡丹：阔叶一丘，花开在叶上
      else _s.set(lr, h * (sp.spike ? 0.55 : 0.8), lr);
      leaves.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _s));
      /* 蜀葵的直茎：从地面直上到花顶（h*1.0），花串就挂在这根茎上（见 stalkGeo 注释）。 */
      if (twigs && sp.spike) twigs.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _s.set(h, h, h)));
    }
    const pal = colsFor ? colsFor(x, z) : sp.cols;
    for (let k = 0; k < sp.perHead; k++){
      let hx, hy, hz;
      if (sp.twigs){                                           // 蜡梅花：**贴真实枝**散布（见 wintersweetSkeleton）
        /* 抽数个数与旧实现完全一致（3 次/花）：a/t/lean 三个随机数照抽，铁律 1 不破；
           只把它们的**含义**从"圆锥面上的独立一点"改成"挑一根枝 + 沿枝的位置 + 侧向抖动"，
           于是花落在枝上而不是枝外的空气里。 */
        const br = WINTERSWEET_BRANCHES[(prng() * WINTERSWEET_BRANCHES.length) | 0];
        const t = 0.25 + prng() * 0.75;
        const j = (prng() - 0.5) * 0.12;                       // 侧向小抖动（≈花梗），别让一团花挤在一条线上
        const bp = branchPoint(br, t);
        const k = h * 0.9;                                     // 与几何缩放 _s.set(h*0.9,h,h*0.9) 同比例
        hx = x + bp.x * k + Math.cos(br.a) * j; hz = z + bp.z * k - Math.sin(br.a) * j;
        hy = y + bp.y * k;
      } else if (sp.canes){                                    // 南天竹果：茎顶垂成一串串
        const c = k % 6, a = c / 6 * Math.PI * 2 + yaw, rr0 = lr * 0.45;
        hx = x + Math.cos(a) * rr0 + (prng() - 0.5) * 0.06; hz = z + Math.sin(a) * rr0 + (prng() - 0.5) * 0.06;
        hy = y + h * (0.86 + prng() * 0.08);
      } else if (sp.shrub){
        const a = prng() * Math.PI * 2, e = 0.25 + prng() * 1.0;
        hx = x + Math.cos(a) * lr * 0.9 * Math.cos(e * 0.55); hz = z + Math.sin(a) * lr * 0.9 * Math.cos(e * 0.55);
        hy = y + h * 0.62 * (0.55 + 0.5 * Math.sin(e));
      } else if (sp.spike){
        hx = x + (prng() - 0.5) * 0.05; hz = z + (prng() - 0.5) * 0.05;
        hy = y + h * (0.42 + 0.56 * (k / Math.max(1, sp.perHead - 1)));
      } else {
        const a = prng() * Math.PI * 2, r = lr * (0.15 + prng() * 0.75);
        hx = x + Math.cos(a) * r; hz = z + Math.sin(a) * r;
        hy = y + h * (0.72 + prng() * 0.28);
      }
      const hr = sp.hr * (0.78 + prng() * 0.45) * (sp.spike ? 1 - 0.35 * (k / sp.perHead) : 1);
      _q.setFromAxisAngle(_Y, prng() * Math.PI * 2);
      heads.setMatrixAt(hi, _m4.compose(_p.set(hx, hy, hz), _q, _s.set(hr, hr, hr)));
      heads.setColorAt(hi, _c.setHex(pal[(prng() * pal.length) | 0]));
      hi++;
    }
    if (clr){
      _s.set(0, 0, 0); _q.identity();
      leaves.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _s));
      if (twigs) twigs.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _s));
      for (let j = hi0; j < hi; j++) heads.setMatrixAt(j, _m4.compose(_p.set(x, y, z), _q, _s));
    }
  });
  for (const m of [leaves, heads, twigs]) if (m){ m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  leaves.name = 'fg_' + key + '_leaf'; heads.name = 'fg_' + key + '_head'; if (twigs) twigs.name = 'fg_' + key + '_twig';
  return { key, ch: sp.ch, leafCh: sp.leafCh || null, leaves, heads, twigs, shrub: !!sp.shrub, grow: -1 };
}
/* 南天竹叶：羽状小叶团在茎顶（局部 y 0.55~1） */
function bladeClumpTop(){
  const parts = [], pr = mulberry32(63);
  for (let i = 0; i < 7; i++){
    const g = new THREE.IcosahedronGeometry(0.30, 0);
    g.scale(1, 0.45, 1);
    const a = i / 7 * Math.PI * 2;
    g.translate(Math.cos(a) * 0.38, 0.62 + pr() * 0.3, Math.sin(a) * 0.38);
    parts.push(g);
  }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

/* ── 硬质景观 ── */
function canvasTex(draw, size = 256){
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/* 冰裂纹：随机点的 Voronoi 胞（逐像素最近点，2 次最近差小于阈值即缝）。可平铺：点集在 3×3 周期里取。 */
function iceCrackTex(){
  return canvasTex((g, S) => {
    const pr = mulberry32(1203), N = 26, pts = [];
    for (let i = 0; i < N; i++) pts.push([pr() * S, pr() * S, 150 + pr() * 40]);
    const img = g.createImageData(S, S), d = img.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){
      let b1 = 1e9, b2 = 1e9, c = 0;
      for (const [px, py, tone] of pts){
        for (let oy = -S; oy <= S; oy += S) for (let ox = -S; ox <= S; ox += S){
          const dd = (x - px - ox) ** 2 + (y - py - oy) ** 2;
          if (dd < b1){ b2 = b1; b1 = dd; c = tone; } else if (dd < b2) b2 = dd;
        }
      }
      const edge = Math.sqrt(b2) - Math.sqrt(b1) < 2.2;
      const n = ((x * 13 + y * 7) % 11) - 5;
      const v = edge ? 78 : c + n;
      const o = (y * S + x) * 4;
      d[o] = v - 4; d[o + 1] = v - 2; d[o + 2] = v - 6; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}
/* ── 台前小场：苏式"花街"铺地（2026-12-07）──────────────────────────────
   做法照苏州园林的花街：望砖 / 小青瓦**侧立**嵌出纹样骨线，碎卵石（白黄一色、青黑一色）竖插填心。
   · 主纹 海棠纹：四瓣海棠（四段外凸弧、瓣间收尖）按方格错落相切，瓣与瓣之间的空当填深色卵石，
     空当正中再嵌一枚小方胜（瓦片围成的小菱，填浅色），与粉墙东窗的海棠纹呼应。
   · 正中 一朵五瓣梅：双圈瓦线围成圆光，内嵌梅花（瓣填青黑卵石、花心黄石），呼应西窗冰裂梅花。
   · 外缘 一圈望砖侧立的砖细边（两道瓦线夹一圈径向立砖）。外形是圆角八角（plazaOutline），
     贴图与网格共用同一条轮廓函数，边框线才能正好压在网格边上。
   · 整块小场只贴一次（UV = 局部米 / 直径 + 0.5，不平铺），所以纹样正中就是小场正中。
   · 起伏感直接"烘"进颜色：每颗卵石底下一抹阴影、左上一点高光，瓦线也压一道亮脊。
     **不另做 normal/bump 贴图**：多 new 一张 Texture 就多吃两次 Math.random（Texture 与 Source
     各生成一个 uuid），花圃是 deferBootFirst、跑在竹子等延迟批之前，可能让后面仍吃共享流的残留
     排布错位（layout-fingerprint 的已知口子）。保持"一张 CanvasTexture + 一个材质 + 一份几何"不变。
   · 随机只走私有流 mulberry32(1207)；512² 即 2m/512 ≈ 4mm 一像素，卵石 1~3cm 足够读清。 */
const PLAZA_A = 0.94, PLAZA_RC = 0.99, PLAZA_P = 24;   // 八角内切半径 / 圆角限幅（× r）/ 软最小指数
/** 小场轮廓半径（局部，× FG.plaza.r）：正八角（平边朝正东西南北，石鼓凳正对平边）与圆取软最小 ⇒ 圆角八角。 */
function plazaOutline(th){
  const sec = Math.PI / 4;
  const ph = ((th + sec / 2) % sec + sec) % sec - sec / 2;
  const oct = PLAZA_A / Math.cos(ph);
  return Math.pow(oct ** -PLAZA_P + PLAZA_RC ** -PLAZA_P, -1 / PLAZA_P);
}
function huajieTex(r){
  return canvasTex((g, S) => {
    const pr = mulberry32(1207);
    const M = S / (2 * r);                                       // 像素 / 米
    const P = (X, Z) => [S / 2 + X * M, S / 2 - Z * M];          // 局部米 → 像素（与 plazaPatch 的 UV + flipY 对上：+Z 朝图上方）
    const TILE = '#4c5052', TILE_HI = 'rgba(150,156,158,0.55)';
    const LIGHT = [[190, 184, 168], [204, 196, 178], [180, 170, 148], [196, 186, 160]];   // 白黄卵石
    const DARK  = [[78, 78, 76], [64, 66, 68], [92, 90, 84], [58, 58, 56]];              // 青黑卵石
    const WARM  = [[118, 96, 82], [104, 86, 76], [132, 108, 90]];                        // 梅瓣：青黑里略带赭
    const GOLD  = [[198, 168, 104], [186, 150, 88]];                                     // 梅心黄石
    const outlinePath = (k, fresh = true) => {
      if (fresh) g.beginPath();
      for (let i = 0; i <= 128; i++){
        const th = i / 128 * Math.PI * 2, R = plazaOutline(th) * r * k;
        const [px, py] = P(Math.cos(th) * R, Math.sin(th) * R);
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.closePath();
    };
    /* 瓣圆（圆心偏 dd、半径 rh）与偏 h 角的分界射线的外交点 ⇒ 该瓣外包络弧的半张角（海棠瓣、梅瓣共用） */
    const lobeHalf = (dd, rh, h) => {
      const ch = Math.cos(h), t = dd * ch + Math.sqrt(Math.max(0, dd * dd * ch * ch - dd * dd + rh * rh));
      return Math.atan2(t * Math.sin(h), t * ch - dd);
    };
    /* 多瓣外轮廓：n 个瓣圆绕 (cx,cz) 均布，从 a0 起逆时针（世界系）逐瓣画外包络弧。
       像素系 y 朝下 ⇒ 角度取负、anticlockwise=true 才是世界系的逆时针。 */
    const lobes = (cx, cz, n, dd, rh, a0) => () => {
      const half = lobeHalf(dd, rh, Math.PI / n);
      g.beginPath();
      for (let k = 0; k < n; k++){
        const a = a0 + k * 2 * Math.PI / n, [px, py] = P(cx + Math.cos(a) * dd, cz + Math.sin(a) * dd);
        g.arc(px, py, rh * M, -a + half, -a - half, true);
      }
      g.closePath();
    };
    /* 碎卵石：每种石色先画一张可平铺的小样（TS 像素见方，梅花用的两张更小，抖动网格竖插，长轴随一条缓变的"流"场摆向，
       每颗一影一底一光），各区域再用 createPattern 一次填满。
       ⚠️ 性能：最初逐区域逐颗画，全图 5.6 万颗 × 3 次 fill，2D 画布实测 4s 量级（2 核负载下）；
       改成四张小样共约 3.5 千颗，降一个数量级。也别把几千颗并进一条 Path2D 再 fill ——
       Skia 上多子路径大 path 反而更慢（实测 3 万颗 9s vs 逐颗 0.2s）。
       大小样边长 0.625m 与海棠格 0.40m 不成整数比，重复不会跟纹样对齐成格。 */
    const sprite = (pal, step, rMin, rMax, TS, mortar = '#8b877b') => {
      const cv = document.createElement('canvas'); cv.width = cv.height = TS;
      const q = cv.getContext('2d');
      q.fillStyle = mortar; q.fillRect(0, 0, TS, TS);              // 灰浆底（深色区灰浆也压暗，否则青黑卵石读成灰）
      const ell = (x, y, a, b, rot, style) => {
        q.fillStyle = style;
        /* 跨边的石子在对边补画一份 ⇒ 小样四边无缝 */
        for (const ox of [-TS, 0, TS]) for (const oy of [-TS, 0, TS]){
          if (x + ox < -a || x + ox > TS + a || y + oy < -a || y + oy > TS + a) continue;
          q.beginPath(); q.ellipse(x + ox, y + oy, a, b, rot, 0, Math.PI * 2); q.fill();
        }
      };
      for (let y = 0; y < TS; y += step) for (let x = 0; x < TS; x += step){
        const px = x + (pr() - 0.5) * step * 0.9, py = y + (pr() - 0.5) * step * 0.9;
        const r0 = rMin + pr() * (rMax - rMin), ry = r0 * (0.5 + pr() * 0.2);
        const rot = 0.6 * Math.sin(px / TS * 2 * Math.PI) + 0.5 * Math.cos(py / TS * 2 * Math.PI) + (pr() - 0.5) * 1.4;
        const c = pal[(pr() * pal.length) | 0], j = ((pr() - 0.5) * 18) | 0;
        ell(px + r0 * 0.22, py + r0 * 0.3, r0, ry, rot, 'rgba(40,38,34,0.45)');
        ell(px, py, r0, ry, rot, `rgb(${c[0] + j},${c[1] + j},${c[2] + j})`);
        ell(px - r0 * 0.25, py - ry * 0.3, r0 * 0.5, ry * 0.45, rot, 'rgba(255,252,240,0.22)');
      }
      return g.createPattern(cv, 'repeat');
    };
    const PEB = {
      light: sprite(LIGHT, 0.016 * M, 0.008 * M, 0.012 * M, 160),
      dark:  sprite(DARK,  0.017 * M, 0.008 * M, 0.012 * M, 160, '#5f5d57'),
      warm:  sprite(WARM,  0.014 * M, 0.007 * M, 0.010 * M, 64, '#7a6a5e'),   // 梅瓣 / 花心区域小，小样也小
      gold:  sprite(GOLD,  0.011 * M, 0.004 * M, 0.007 * M, 48),
    };
    /* 在某条闭合路径里填卵石：路径按当前坐标建好后再平移，只挪图案不挪路径 ⇒ 每块区域石子错开 */
    const fillIn = (pathFn, pat) => {
      g.save(); pathFn();
      g.translate(pr() * 160, pr() * 160); g.fillStyle = pat; g.fill();
      g.restore();
    };
    /* 瓦线：侧立瓦一片约 4~5cm，片间一丝缝（虚线），上面压一道亮脊 */
    const tile = (pathFn, w) => {
      g.save(); g.lineCap = 'butt'; g.lineJoin = 'round';
      pathFn(); g.strokeStyle = TILE; g.lineWidth = w;
      g.setLineDash([0.045 * M, 0.004 * M]); g.lineDashOffset = pr() * 20; g.stroke();
      g.translate(-0.5, -0.6); pathFn(); g.strokeStyle = TILE_HI; g.lineWidth = w * 0.3; g.stroke();
      g.restore();
    };
    const W = 0.016 * M;                                         // 瓦线宽 ≈ 1.6cm

    /* ① 底：场外一圈压成瓦色（看不见，防 mip 渗色）；场内先铺满深色卵石（海棠之间的空当） */
    const kIn = 1 - 0.075 / r, kOut = 1 - 0.012 / r;             // 砖细边内外两道瓦线
    g.fillStyle = TILE; g.fillRect(0, 0, S, S);
    fillIn(() => outlinePath(kIn), PEB.dark);
    g.save(); outlinePath(kIn); g.clip();                        // 海棠 / 梅花一律裁在砖细边以内（纹样被边框切断，正是实做）

    /* ② 海棠纹：方格周期 CELL，四瓣沿轴（半圆瓣、瓣间尖朝斜角）；相邻海棠瓣尖相切 */
    const CELL = 0.40, d = CELL * 0.25, rho = CELL * 0.25;       // d + rho = CELL/2 ⇒ 瓣尖正好相切
    const begonia = (cx, cz) => lobes(cx, cz, 4, d, rho, 0);
    const fang = (cx, cz, s) => () => {                          // 方胜：小菱
      g.beginPath();
      [[s, 0], [0, s], [-s, 0], [0, -s]].forEach(([u, v], i) => { const [px, py] = P(cx + u, cz + v); i ? g.lineTo(px, py) : g.moveTo(px, py); });
      g.closePath();
    };
    const N = Math.ceil(r / CELL) + 1;
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++){
      const cx = i * CELL, cz = j * CELL;
      const dc = Math.hypot(cx, cz);
      if (dc < 0.2 || dc > r * PLAZA_RC + CELL * 0.75) continue;   // 正中留给梅花；场外的格子不画（省时）
      fillIn(begonia(cx, cz), PEB.light);
      tile(begonia(cx, cz), W);
      /* 空当方胜：落在四朵海棠的公共角上 */
      const fx = cx + CELL / 2, fz = cz + CELL / 2;
      fillIn(fang(fx, fz, 0.06), PEB.light);
      tile(fang(fx, fz, 0.06), W * 0.8);
    }

    /* ③ 正中圆光 + 五瓣梅：双圈瓦线夹一带深色卵石，圈内浅底，梅瓣青黑带赭、花心黄石 */
    const circ = (R, cx = 0, cz = 0) => () => { const [px, py] = P(cx, cz); g.beginPath(); g.arc(px, py, R * M, 0, Math.PI * 2); };
    const RO = 0.36, RI = 0.31;
    fillIn(circ(RO), PEB.dark);
    fillIn(circ(RI), PEB.light);
    tile(circ(RO), W); tile(circ(RI), W);
    const PET_D = 0.13, PET_R = 0.095;
    /* 一瓣朝北（−Z，牡丹台方向）：从曲径由南走来的人看，梅花是正的 */
    const PET_A0 = -Math.PI / 2, plum = lobes(0, 0, 5, PET_D, PET_R, PET_A0);
    fillIn(plum, PEB.warm);
    /* 瓣与瓣之间压一道短瓦线（梅瓣分明） */
    for (let k = 0; k < 5; k++){
      const a = PET_A0 + (k + 0.5) * 2 * Math.PI / 5;
      tile(() => { const [x0, y0] = P(Math.cos(a) * 0.06, Math.sin(a) * 0.06), [x1, y1] = P(Math.cos(a) * 0.15, Math.sin(a) * 0.15); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); }, W * 0.7);
    }
    tile(plum, W);
    fillIn(circ(0.055), PEB.gold);
    tile(circ(0.055), W * 0.8);

    g.restore();                                                 // 结束砖细边以内的裁切

    /* ④ 外缘砖细边：两道瓦线夹一圈径向侧立望砖（约 2.4cm 一块，深浅略差），砖缝见灰浆；
       外道瓦线以外到网格边约 1.2cm 保持瓦色收口 */
    g.save(); outlinePath(kOut); outlinePath(kIn, false); g.clip('evenodd');
    g.fillStyle = '#8b877b'; g.fillRect(0, 0, S, S);
    const nBrick = Math.round(2 * Math.PI * r * PLAZA_A / 0.024);
    g.lineCap = 'butt';
    for (let i = 0; i < nBrick; i++){
      const th = (i + 0.5) / nBrick * Math.PI * 2, R = plazaOutline(th) * r;
      const [x0, y0] = P(Math.cos(th) * R * kIn * 0.99, Math.sin(th) * R * kIn * 0.99);
      const [x1, y1] = P(Math.cos(th) * R * kOut * 1.01, Math.sin(th) * R * kOut * 1.01);
      const v = 84 + ((pr() * 22) | 0);
      g.strokeStyle = `rgb(${v - 6},${v},${v + 4})`; g.lineWidth = 0.019 * M;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.restore();
    tile(() => outlinePath(kIn), W); tile(() => outlinePath(kOut), W);
  }, 512);
}
/* 曲径：Catmull-Rom 中线 → 贴地带（逐顶点取地形 + lift），UV 按米 */
function pathRibbon(pts, w, lift, mat){
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const L = curve.getLength(), n = Math.max(8, Math.ceil(L / 0.2));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++){
    const u = i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const nx = -t.z, nz = t.x;
    /* 宽度轻微起伏（石板路不是等宽带子） */
    const ww = w * (1 + 0.08 * Math.sin(u * 17.3));
    for (const s of [-1, 1]){
      const x = p.x + nx * ww / 2 * s, z = p.z + nz * ww / 2 * s;
      pos.push(x, gy(x, z) + lift, z);
      uv.push(x * 0.85, z * 0.85);
    }
    if (i < n){ const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  /* 绕序可能朝下：法线 y<0 就翻 */
  if (g.attributes.normal.getY(0) < 0){ for (let i = 0; i < idx.length; i += 3){ const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  return { mesh: m, curve };
}
/* 台前小场网格：圆角八角（plazaOutline），扇形 + 5 道同心环，逐顶点贴地 + lift
   （原 CircleGeometry 只有圆心与边缘 36 点贴地，中间是直面；环数加密后起伏地面上不悬空、不穿插）。
   UV 按局部米 / 直径 + 0.5：整块只贴一次花街纹样，场心 = 图心。 */
function plazaPatch(cx, cz, r, lift, mat){
  const nS = 96, nR = 5, pos = [cx, gy(cx, cz) + lift, cz], uv = [0.5, 0.5], idx = [];
  for (let k = 1; k <= nR; k++) for (let i = 0; i < nS; i++){
    const th = i / nS * Math.PI * 2, R = plazaOutline(th) * r * k / nR;
    const X = Math.cos(th) * R, Z = Math.sin(th) * R, x = cx + X, z = cz + Z;
    pos.push(x, gy(x, z) + lift, z);
    uv.push(X / (2 * r) + 0.5, Z / (2 * r) + 0.5);
  }
  const at = (k, i) => 1 + (k - 1) * nS + ((i % nS) + nS) % nS;
  for (let i = 0; i < nS; i++){
    idx.push(0, at(1, i + 1), at(1, i));
    for (let k = 1; k < nR; k++){
      const a = at(k, i), b = at(k, i + 1), c = at(k + 1, i), e = at(k + 1, i + 1);
      idx.push(a, b, c, b, e, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  /* 绕序朝下就翻（同 pathRibbon / terraceTop）。⚠️ 翻了 UV 不动：贴图看的是 X/Z，不看绕序 */
  if (g.attributes.normal.getY(0) < 0){ for (let i = 0; i < idx.length; i += 3){ const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  return m;
}
/* 牡丹台台面：blob 轮廓的平顶（扇形三角化），顶高 = 台下最高地面 + h */
function terraceTop(topY, mat){
  const n = 48, pos = [TER.x, topY, TER.z], idx = [];
  for (let i = 0; i <= n; i++){
    const [x, z] = blobEdge(TER, i / n * Math.PI * 2);
    pos.push(x, topY, z);
    if (i < n) idx.push(0, i + 2, i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0){ for (let i = 0; i < idx.length; i += 3){ const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  return m;
}

/** 建花圃（08-assemble 的延迟批「花圃」调用）。返回组；userData.species 供 tick 与探针读。 */
export function makeFlowerGarden(){
  const g = new THREE.Group(); g.name = 'flowerGarden';
  const prng = mulberry32(20261203);

  /* ① 北墙：粉墙黛瓦 + 三扇漏窗，两端各折回 returnLen。墙脚埋进最低处地面以下。 */
  {
    const len = FG.x1 - FG.x0;
    let lo = 1e9, hi = -1e9;
    for (let x = FG.x0; x <= FG.x1; x += 0.5){ const y = gy(x, FG.wallZ); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const H = FG.wallH + (hi - lo) + 0.15, base = lo - 0.15;
    /* 三扇漏窗式样各异（苏州园林"一墙之上漏窗不重样"，2026-12-06）：
       西 六角窗·冰裂梅花；中 方窗·万字不断头；东 圆窗·海棠纹。 */
    const wy = (hi - base) + 1.45;
    const holes = [
      { x: -4.6, y: wy, r: 0.50, n: 6, rot: 0, pat: 'iceplum' },
      { x: 0,    y: wy, r: 0.56, n: 4, rot: Math.PI / 4, pat: 'wan' },
      { type: 'circle', x: 4.6, cy: wy, r: 0.48, pat: 'haitang' },
    ];
    const north = makeWallRun({ len, h: H, t: 0.32, holes });
    north.position.set(FG.cx, base, FG.wallZ); north.name = 'fgWall';
    g.add(north);
    const bars = [];
    const BW = 0.032, BD = 0.07;
    const seg = (cx, cy, x1, y1, x2, y2) => {
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
      if (L < 0.02) return;
      const b = new THREE.BoxGeometry(L + BW * 0.6, BW, BD);
      b.rotateZ(Math.atan2(dy, dx)); b.translate(cx + (x1 + x2) / 2, cy + (y1 + y2) / 2, 0);
      bars.push(b);
    };
    const arc = (cx, cy, ox, oy, r, a0, span) => {
      const t = new THREE.TorusGeometry(r, BW * 0.55, 4, Math.max(6, Math.round(span * 7)), span);
      t.rotateZ(a0); t.translate(cx + ox, cy + oy, 0);
      bars.push(t);
    };
    /* 线段按圆 R 截断（从 p 指向 q，q 在圆外时截到圆上） */
    const toRim = (px, py, qx, qy, R) => {
      const dx = qx - px, dy = qy - py;
      const A = dx * dx + dy * dy, B = 2 * (px * dx + py * dy), C = px * px + py * py - R * R;
      const t = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);
      return [px + dx * Math.min(1, t), py + dy * Math.min(1, t)];
    };
    const polyRim = (hd, inset) => {                 // 多边形窗内框（窗套）
      const r = hd.r - inset;
      for (let i = 0; i < hd.n; i++){
        const a0 = hd.rot + i / hd.n * Math.PI * 2, a1 = hd.rot + (i + 1) / hd.n * Math.PI * 2;
        seg(hd.x, hd.y, Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a1) * r, Math.sin(a1) * r);
      }
    };
    const blossoms = [];
    for (const hd of holes){
      if (hd.pat === 'iceplum'){
        /* 冰裂：五个结点连成不规则多边形网，再各自向外裂到窗框；三朵梅落在结点上 */
        const R = hd.r * Math.cos(Math.PI / 6) - 0.035;
        const N = { A: [-0.15, 0.09], B: [0.11, 0.19], C: [0.06, -0.14], D: [-0.21, -0.19], E: [0.27, -0.04] };
        for (const [u, v] of [['A','B'],['B','E'],['E','C'],['C','A'],['C','D'],['A','D']]) seg(hd.x, hd.y, ...N[u], ...N[v]);
        for (const [k, dx, dy] of [['A',-1,0.45],['A',-0.25,1],['B',0.35,1],['B',1,0.55],['E',1,-0.35],['C',0.25,-1],['D',-0.6,-1],['D',-1,0.05]]){
          const [px, py] = N[k]; const [qx, qy] = toRim(px, py, px + dx, py + dy, R);
          seg(hd.x, hd.y, px, py, qx, qy);
        }
        for (const k of ['A', 'E', 'D']) blossoms.push([hd.x + N[k][0], hd.y + N[k][1]]);
        polyRim(hd, 0.035);
      } else if (hd.pat === 'wan'){
        /* 万字不断头：中心一个卍，四个钩头各自续到窗框，再套一圈方框 */
        const H = hd.r * Math.SQRT1_2 - 0.04, a = 0.19;
        seg(hd.x, hd.y, 0, -a, 0, a); seg(hd.x, hd.y, -a, 0, a, 0);
        seg(hd.x, hd.y, 0, a, a, a);   seg(hd.x, hd.y, a, a, a, H);
        seg(hd.x, hd.y, a, 0, a, -a);  seg(hd.x, hd.y, a, -a, H, -a);
        seg(hd.x, hd.y, 0, -a, -a, -a); seg(hd.x, hd.y, -a, -a, -a, -H);
        seg(hd.x, hd.y, -a, 0, -a, a); seg(hd.x, hd.y, -a, a, -H, a);
        polyRim(hd, 0.04);
      } else if (hd.pat === 'haitang'){
        /* 海棠纹：中心四瓣海棠（四段外凸弧），四瓣尖各引一棂到圆框；外加一道 r≈0.30 的圈 */
        const R = hd.r - 0.035, lr = 0.085;
        for (let i = 0; i < 4; i++){
          const ang = i * Math.PI / 2;
          arc(hd.x, hd.cy, Math.cos(ang) * lr, Math.sin(ang) * lr, lr, ang - Math.PI / 2, Math.PI);
          const tipA = ang + Math.PI / 4, tr = lr * Math.SQRT2;
          seg(hd.x, hd.cy, Math.cos(tipA) * tr, Math.sin(tipA) * tr, Math.cos(tipA) * R, Math.sin(tipA) * R);
        }
        arc(hd.x, hd.cy, 0, 0, 0.30, 0, Math.PI * 2);
        arc(hd.x, hd.cy, 0, 0, R, 0, Math.PI * 2);
      }
    }
    const latMat = new THREE.MeshStandardMaterial({ color: 0x8F8B83, roughness: 0.9 });
    const lattice = new THREE.Mesh(mergeGeometries(bars), latMat);
    lattice.position.set(FG.cx, base, FG.wallZ); lattice.name = 'fgLattice'; lattice.castShadow = true;
    g.add(lattice);
    /* 冰裂窗上的梅花：五瓣小圆片 + 花心，塑在棂结点上（与棂同灰，砖细做法不另上色） */
    const pet = [];
    for (const [bx, by] of blossoms){
      for (let i = 0; i <= 5; i++){
        const c = new THREE.CylinderGeometry(i ? 0.03 : 0.022, i ? 0.03 : 0.022, BD + 0.01, 10);
        c.rotateX(Math.PI / 2);
        const a = i / 5 * Math.PI * 2 + 0.3;
        c.translate(bx + (i ? Math.cos(a) * 0.04 : 0), by + (i ? Math.sin(a) * 0.04 : 0), i ? 0 : 0.006);
        pet.push(c);
      }
    }
    const plum = new THREE.Mesh(mergeGeometries(pet), latMat);
    plum.position.copy(lattice.position); plum.name = 'fgLatticePlum';
    g.add(plum);
    const cap = makeWallCap(len + 0.3, 0.32, H); cap.position.set(FG.cx, base, FG.wallZ); g.add(cap);
    for (const sx of [FG.x0, FG.x1]){
      const rl = FG.returnLen, zc = FG.wallZ + rl / 2;
      const rH = H - 0.5;
      const r = makeWallRun({ len: rl, h: rH, t: 0.3, holes: [] });
      r.rotation.y = Math.PI / 2; r.position.set(sx, base, zc); r.name = 'fgWallReturn';
      g.add(r);
      const rc = makeWallCap(rl, 0.3, rH); rc.rotation.y = Math.PI / 2; rc.position.set(sx, base, zc); g.add(rc);
    }
  }

  /* ② 湖石：牡丹台两层叠石 + 各花境半埋勾边 + 入口一对。6 种石形，全部合成一张网格。 */
  const stoneVar = [0, 1, 2, 3, 4, 5].map(i => stoneGeo(i * 3.7));
  const rockParts = [];
  const putStone = (x, z, y, sx, sy, sz, yaw) => {
    const s = stoneVar[(prng() * stoneVar.length) | 0].clone();
    s.scale(sx, sy, sz); s.rotateY(yaw); s.translate(x, y, z);
    rockParts.push(s);
  };
  /* 牡丹台：台下最高地面 + h；勾边石下排大、上排小，错缝 */
  let terHi = -1e9;
  for (let i = 0; i < 24; i++){ const [x, z] = blobEdge(TER, i / 24 * Math.PI * 2); terHi = Math.max(terHi, gy(x, z)); }
  const terTop = terHi + FG.terrace.h;
  {
    const n = 26;
    for (let i = 0; i < n; i++){
      const a = (i + 0.5 * prng()) / n * Math.PI * 2, [x, z] = blobEdge(TER, a);
      const big = 0.30 + prng() * 0.14;
      putStone(x, z, gy(x, z) + big * 0.30, big * 1.25, big * 1.05, big * 0.95, a + prng());
      const [x2, z2] = blobEdge(TER, a + Math.PI / n);
      const sm = 0.20 + prng() * 0.1;
      const up = prng() < 0.25 ? 1.7 : 0.9;              // 间或一块竖起的，台沿起伏才像叠石不像一圈卵石
      putStone(x2 + (TER.x - x2) * 0.04, z2 + (TER.z - z2) * 0.04, terTop - 0.02 + (up > 1 ? sm * 0.4 : 0), sm * 1.2, sm * up, sm, a + prng() * 2);
    }
    /* 台上一峰小立石（台的西侧，不压正中，留给牡丹） */
    putStone(TER.x - 1.6, TER.z - 0.15, terTop + 0.36, 0.30, 1.20, 0.26, 0.6);
    putStone(TER.x - 1.35, TER.z + 0.05, terTop + 0.12, 0.26, 0.34, 0.24, 1.9);
  }
  /* 花境：每团只在两三处点几块小石成组（"三五成组"），不沿边一路摆 —— 摆满一圈像垫脚石 */
  for (const d of DRIFTS){
    if (d.id === 'NW' || d.id === 'NE') continue;
    const groups = d.rx + d.rz > 3.4 ? 3 : 2;
    for (let gi = 0; gi < groups; gi++){
      const a0 = d.ph + gi / groups * Math.PI * 2 + prng() * 0.6, [x0, z0] = blobEdge(d, a0);
      const n = 2 + ((prng() * 2) | 0);
      for (let k = 0; k < n; k++){
        const r = (k ? 0.10 : 0.17) + prng() * 0.07;
        const x = x0 + (prng() - 0.5) * 0.45, z = z0 + (prng() - 0.5) * 0.45;
        putStone(x, z, gy(x, z) + r * 0.15, r * 1.2, r * (k ? 0.9 : 1.25), r, prng() * 6);
      }
    }
  }
  /* 入口一对：2026-12-07 花圃南缘立了洞门花墙（⑥ 段，墙心线 z=−8.0，见 GATE），原位 (38.9,−7.9)/(41.2,−8.1) 正压在墙线上，
     整对挪到墙外（马厩一侧）作"门前置石"，夹着曲径的入口。只改坐标，prng 取数次数不变 ⇒ 其余石头/花木不漂。 */
  for (const [x, z, r] of [[38.75, -7.2, 0.42], [41.55, -7.22, 0.32]]) putStone(x, z, gy(x, z) + r * 0.18, r * 1.3, r * 1.25, r, prng() * 6);
  const rockMat = MAT.taihu || MAT.rock;
  const rocks = new THREE.Mesh(mergeGeometries(rockParts), rockMat);
  rocks.name = 'fgRocks'; rocks.castShadow = true; rocks.receiveShadow = true;
  g.add(rocks);
  /* 台面：深青苔土（上面再种书带草 / 牡丹） */
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x4A5634, roughness: 0.98 });
  registerWeatherRoles(mossMat, { snow: 1, wet: 1 });
  g.add(Object.assign(terraceTop(terTop, mossMat), { name: 'fgTerraceTop' }));

  /* ③ 曲径（冰裂纹）+ 台前花街小场（海棠纹 · 正中梅花）+ 两只石鼓凳 */
  const iceMat = new THREE.MeshStandardMaterial({ map: iceCrackTex(), roughness: 0.9 });
  registerWeatherRoles(iceMat, { snow: 1, wet: 1 });
  const { mesh: pathMesh, curve } = pathRibbon(FG.path, FG.pathW, 0.03, iceMat);
  pathMesh.name = 'fgPath'; g.add(pathMesh);
  /* 小场：花街铺地（海棠纹 + 正中梅花，见 huajieTex）。仍是 new 材质 + 进雪表 / 湿表：
     冬天与曲径一样落雪（雪是 upness 判据的整面覆盖，纹样被盖住正合实景），雨天卵石发亮。 */
  const pebMat = new THREE.MeshStandardMaterial({ map: huajieTex(FG.plaza.r), roughness: 0.88 });
  registerWeatherRoles(pebMat, { snow: 1, wet: 1 });
  g.add(Object.assign(plazaPatch(FG.plaza.x, FG.plaza.z, FG.plaza.r, 0.034, pebMat), { name: 'fgPlaza' }));
  for (const dx of [-1.15, 1.15]){
    const x = FG.plaza.x + dx, z = FG.plaza.z + 0.15;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.42, 16), MAT.stone);
    s.position.set(x, gy(x, z) + 0.22, z); s.name = 'fgStool'; s.castShadow = true; s.receiveShadow = true;
    g.add(s);
  }

  /* ④ 花木 */
  const species = [];
  const D = Object.fromEntries(DRIFTS.map(d => [d.id, d]));
  const onTer = (pts) => pts.map(([x, z]) => [x, z, terTop]);
  const terPts = (step, inner) => scatterDrift(TER, step, prng, inner).filter(([x, z]) => !(x < TER.x - 1.1 && Math.abs(z - TER.z) < 0.5));
  /* 春 */
  species.push(plantSpecies('peony', onTer(terPts(0.55, 0.82)), prng));
  species.push(plantSpecies('orycho', ['W', 'E', 'SW', 'SE'].flatMap(k => scatterDrift(D[k], 0.22, prng)), prng));
  /* 夏：萱草三团（W / SW / SE）、绣球一团（E，灌木，叶 4~11 月）、蜀葵立在 W / E 两团的北缘作背景 */
  species.push(plantSpecies('daylily', ['W', 'SW', 'SE'].flatMap(k => scatterDrift(D[k], 0.36, prng)), prng));
  species.push(plantSpecies('hydrangea', scatterDrift(D.E, 0.95, prng, 0.72), prng));
  species.push(plantSpecies('hollyhock', ['W', 'E'].flatMap(k => scatterDrift(D[k], 0.5, prng, 0.9).filter(([, z]) => z < D[k].z - D[k].rz * 0.4)), prng));
  /* 秋：菊三团一团一色（W 黄 / SW 白 / SE 紫）；E 团绣球叶仍绿 */
  const mumCols = (x, z) => { let best = 'W', bd = 1e9; for (const k of ['W', 'SW', 'SE']){ const r = blobR(D[k], x, z); if (r < bd){ bd = r; best = k; } } return MUM_BY_DRIFT[best]; };
  species.push(plantSpecies('mum', ['W', 'SW', 'SE'].flatMap(k => scatterDrift(D[k], 0.30, prng)), prng, mumCols));
  /* 冬 + 常绿骨架：墙角两株蜡梅、东西两株山茶、南天竹四丛（台两侧墙下 + 曲径两旁）、台前水仙 */
  /* 蜡梅只留西北角一株；东北角让给一丛芭蕉（"粉墙芭蕉"，见 GARDEN_BANANA，由 08-assemble 挂到 world 上） */
  species.push(plantSpecies('wintersweet', [[34.2, -16.6]], prng));
  species.push(plantSpecies('camellia', [[33.4, -10.9], [46.7, -10.6]], prng));
  species.push(plantSpecies('nandina', [[36.55, -16.85], [43.45, -16.85], [38.25, -11.6], [41.8, -10.7]], prng));
  const narc = [];
  for (let i = 0; i < 34; i++){
    const a = Math.PI * (0.12 + 0.76 * i / 33), [x, z] = blobEdge(TER, a);
    const nx = x + (prng() - 0.5) * 0.15, nz = z + 0.32 + prng() * 0.22;
    if (Math.hypot(nx - FG.plaza.x, nz - FG.plaza.z) < FG.plaza.r + 0.15) continue;
    narc.push([nx, nz]);
  }
  species.push(plantSpecies('narcissus', narc, prng));

  /* ⑤ 书带草（沿阶草）：常绿地被，镶在曲径两侧、各花境外缘与牡丹台台面 —— 冬天也不露土 */
  const tufts = [];
  {
    const L = curve.getLength();
    for (let s = 0.2; s < L; s += 0.22){
      const p = curve.getPointAt(s / L), t = curve.getTangentAt(s / L);
      for (const sd of [-1, 1]){
        if (prng() < 0.2) continue;
        const off = FG.pathW / 2 + 0.12 + prng() * 0.1;
        tufts.push([p.x - t.z * off * sd, p.z + t.x * off * sd]);
      }
    }
    for (const d of DRIFTS){
      const n = Math.round((d.rx + d.rz) * 7);
      for (let i = 0; i < n; i++){
        const a = i / n * Math.PI * 2 + prng() * 0.2, [x, z] = blobEdge(d, a);
        const k = 0.88 + prng() * 0.12;
        tufts.push([d.x + (x - d.x) * k, d.z + (z - d.z) * k]);
      }
    }
  }
  /* 花境团内也铺一层稀疏书带草：换季花撤了（冬天），团块仍是一片常绿种植，不是空草坪 */
  for (const k of ['W', 'E', 'SW', 'SE']) for (const pt of scatterDrift(D[k], 0.29, prng, 0.95)) tufts.push(pt);
  const ter = scatterDrift(TER, 0.24, prng, 0.9).map(([x, z]) => [x, z, terTop]);
  species.push(plantSpecies('ophio', tufts.concat(ter), prng));

  /* 0 实例的花头网格（书带草 perHead 0）不进场景：空 instanceMatrix 会让 layout-fingerprint 等
     按 getMatrixAt(0) 取样的门禁读到 undefined（2026-12-03 实测探针异常），也白占一个 draw 槽位。 */
  for (const s of species){ g.add(s.leaves); if (s.heads.count > 0) g.add(s.heads); if (s.twigs) g.add(s.twigs); }
  /* ⑥ 南缘洞门花墙（2026-12-07 · 老黄："花圃入口立一段粉墙，开个洞门，门楣嵌砖额"）
     苏式做法：曲径进园处立一段**短花墙**（粉墙黛瓦，不围死花圃，只在正对曲径的一段上作"门"），
     墙上开**长八角地穴**（砖细门框的八角洞门；比月洞门窄而高，适合"夫人带丫鬟"一前一后穿过），
     门洞朝外（马厩一侧）门楣上嵌一块**砖额**：磨砖贴面、阴刻题字（文字见 03a-names 的 SITE_LABELS.gardenGate），
     两侧墙段各开一方小漏窗（西 套方、东 菱花），从马厩一侧仍能隔墙望见花境 —— "隔而不断"。
     ── 位置为什么在 z=−8.0（花圃南缘 zS=−7.9 稍里）、门洞为什么偏东 ──
       · 墙线若放进园里（如 −8.75），丫鬟在夫人驻足 [39.2,−9.0] 时会站到 (38.7,−8.9) 一带，紧贴墙线还偏西，门洞得开到 2.3m 宽；
         放在南缘，夫人只到 −8.3（GARDEN_WALK 起点），丫鬟只有"出现时从跟随位 (40.55,−7.25) 走进来"那一下过墙，x≈40.7。
       · 门洞中心 x=40.08、净宽之半 0.9：包住 39.74~40.96（两人过墙线时的 x 加体宽），曲径（墙线处 39.09~40.35）也基本落在洞里。
         地面处两下角各抹 0.12，脚下净宽仍 1.56（39.30~40.86）。复算：outputs/_diag/gate-maid-sim-2026-12-07.mjs（按 16-actors 的
         tickRoute / tickFollow 口径），墙线 −8.0 时两人与墙体零交叠。
       · 墙两端 37.6 / 42.4：西端外是 SW 花境勾边石（x≤36.75）、东端外是 SE 花境勾边石（x≥42.5），都不碰；
         原入口一对湖石压在墙线上，挪到墙外作门前置石（见 ② 段末）。
     ── 积雪 ── 墙身 MAT.wall、墙帽 makeWallCap（MAT.wallCap/ridge）本就在 SNOW_COVER_MATS 里，与北墙同口径；
        砖细门框 / 漏窗棂（新材质）走 registerWeatherRoles 登记雪 + 湿；砖额只登记湿（竖面不积雪）。
     ── 随机 ── 砖额磨砖斑驳用私有 mulberry32 流（不吃全局 rnd()）。 */
  {
    const GATE = { z: -8.0, x0: 37.6, x1: 42.4, dx: 40.08, hw: 0.9, h: 2.1, cb: 0.12, ct: 0.40, t: 0.26, fw: 0.1 };
    const len = GATE.x1 - GATE.x0, wx = (GATE.x0 + GATE.x1) / 2, dl = GATE.dx - wx;   // dl = 门洞中心（墙局部 x）
    let lo = 1e9, hi = -1e9;
    for (let x = GATE.x0; x <= GATE.x1 + 1e-6; x += 0.25){ const y = gy(x, GATE.z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const base = lo - 0.15;
    const g0 = gy(GATE.dx, GATE.z) - base;                         // 门下地面（墙局部 y）
    const doorTop = g0 + GATE.h;
    const plH = 0.32, plW = 1.0, plY = doorTop + GATE.fw + 0.06 + plH / 2;   // 砖额中心（局部 y）
    const H = Math.max(plY + plH / 2 + 0.14, (hi - base) + 2.55);  // 墙身高：砖额上留 14cm 再起墙帽
    /* 门洞轮廓：一条从左下（墙脚以下）起、过门顶、到右下的折线（U 形）。外法线 = 行进方向的左手。
       offsetU(d)：每段沿外法线平移 d 后相邻两段求交（d>0 往墙里 = 门框外沿，d<0 往洞里）。 */
    const { hw, cb, ct } = GATE, a = hw - cb;
    const U = [[-a, 0], [-a, g0], [-hw, g0 + cb], [-hw, doorTop - ct], [-hw + ct, doorTop],
               [hw - ct, doorTop], [hw, doorTop - ct], [hw, g0 + cb], [a, g0], [a, 0]];
    const offsetU = (d) => {
      const L = [];
      for (let i = 0; i < U.length - 1; i++){
        const [x1, y1] = U[i], [x2, y2] = U[i + 1], l = Math.hypot(x2 - x1, y2 - y1);
        const nx = -(y2 - y1) / l, ny = (x2 - x1) / l;
        L.push([x1 + nx * d, y1 + ny * d, x2 - x1, y2 - y1]);
      }
      const out = [[L[0][0], 0]];
      for (let i = 0; i < L.length - 1; i++){
        const [px, py, ux, uy] = L[i], [qx, qy, vx, vy] = L[i + 1];
        const den = ux * vy - uy * vx, s = ((qx - px) * vy - (qy - py) * vx) / den;
        out.push([px + ux * s, py + uy * s]);
      }
      const e = L[L.length - 1]; out.push([e[0] + e[2], 0]);
      return out.map(([x, y]) => [x + dl, y]);
    };
    /* 两方小漏窗（墙局部坐标；方窗边长 2r，西 套方、东 菱花） */
    const wy = g0 + 1.45;
    const wins = [{ x: (-len / 2 + (dl - hw - GATE.fw)) / 2, r: 0.3, pat: 'fang' },
                  { x: ((dl + hw + GATE.fw) + len / 2) / 2, r: 0.28, pat: 'ling' }];
    /* 墙身：外轮廓带门洞缺口（地穴落地，不能当 hole），漏窗作 hole */
    const shape = new THREE.Shape();
    shape.moveTo(-len / 2, 0);
    for (const [x, y] of offsetU(0)) shape.lineTo(x, y);
    shape.lineTo(len / 2, 0); shape.lineTo(len / 2, H); shape.lineTo(-len / 2, H); shape.closePath();
    for (const w of wins){
      const p = new THREE.Path();
      p.moveTo(w.x - w.r, wy - w.r); p.lineTo(w.x + w.r, wy - w.r); p.lineTo(w.x + w.r, wy + w.r); p.lineTo(w.x - w.r, wy + w.r); p.closePath();
      shape.holes.push(p);
    }
    const wallGeo = new THREE.ExtrudeGeometry(shape, { depth: GATE.t, bevelEnabled: false, curveSegments: 4 });
    wallGeo.translate(0, 0, -GATE.t / 2);
    const wall = new THREE.Mesh(wallGeo, MAT.wall);
    wall.position.set(wx, base, GATE.z); wall.name = 'fgGateWall';
    wall.castShadow = true; wall.receiveShadow = true;
    g.add(wall);
    const cap = makeWallCap(len + 0.3, GATE.t, H); cap.position.set(wx, base, GATE.z); cap.name = 'fgGateCap';
    g.add(cap);

    /* 砖细：门框（U 形带，外沿 fw、内沿往洞里让 1.2cm 盖住墙身洞壁，免得两面共面打架）+ 漏窗窗套与棂，合一张网格 */
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x9A968D, roughness: 0.86 });
    registerWeatherRoles(brickMat, { snow: 1, wet: 1 });
    const parts = [];
    {
      const outer = offsetU(GATE.fw), inner = offsetU(-0.012).reverse();
      const fs = new THREE.Shape();
      fs.moveTo(...outer[0]); for (const p of outer.slice(1)) fs.lineTo(...p);
      for (const p of inner) fs.lineTo(...p);
      fs.closePath();
      const fg = new THREE.ExtrudeGeometry(fs, { depth: GATE.t + 0.05, bevelEnabled: false });
      fg.translate(0, 0, -(GATE.t + 0.05) / 2);
      parts.push(fg);
    }
    const BW = 0.03, BD = 0.06;
    const bar = (x1, y1, x2, y2, w = BW, d = BD) => {
      const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.02) return;
      const b = new THREE.BoxGeometry(L + w * 0.6, w, d);
      b.rotateZ(Math.atan2(y2 - y1, x2 - x1)); b.translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
      parts.push(b);
    };
    for (const w of wins){
      const r = w.r, x = w.x;
      /* 窗套：四条略宽的砖条贴两面（凸出墙面 2cm），四角对缝 */
      const k = r + 0.045;
      for (const [x1, y1, x2, y2] of [[-k, -k, k, -k], [k, -k, k, k], [k, k, -k, k], [-k, k, -k, -k]])
        bar(x + x1, wy + y1, x + x2, wy + y2, 0.09, GATE.t + 0.04);
      const R = r - 0.01;
      if (w.pat === 'fang'){
        /* 套方：方框里套一个转 45° 的方、再套一个小正方，四角各一道短棂连回外框 */
        const q = R * 0.98, s = R * 0.42;
        bar(x, wy - q, x + q, wy); bar(x + q, wy, x, wy + q); bar(x, wy + q, x - q, wy); bar(x - q, wy, x, wy - q);
        bar(x - s, wy - s, x + s, wy - s); bar(x + s, wy - s, x + s, wy + s); bar(x + s, wy + s, x - s, wy + s); bar(x - s, wy + s, x - s, wy - s);
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(x + sx * s, wy + sy * s, x + sx * R, wy + sy * R);
      } else {
        /* 菱花：两组 45° 斜棂交成菱格（每组 3 道，按方框截断） */
        for (const c of [-0.5, 0, 0.5]){
          const o = c * R * 1.15;
          /* 线 y−x = o（/）与 y+x = o（\），在 [−R,R]² 内的线段 */
          const x1 = Math.max(-R, -R - o), x2 = Math.min(R, R - o);
          if (x2 > x1) bar(x + x1, wy + x1 + o, x + x2, wy + x2 + o);
          const u1 = Math.max(-R, o - R), u2 = Math.min(R, o + R);
          if (u2 > u1) bar(x + u1, wy + o - u1, x + u2, wy + o - u2);
        }
      }
    }
    const frame = new THREE.Mesh(mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p))), brickMat);
    frame.position.copy(wall.position); frame.name = 'fgGateFrame';
    frame.castShadow = true; frame.receiveShadow = true;
    g.add(frame);

    /* 砖额：磨砖方砖拼贴的额板（磨砖底 + 凸起线脚边框 + 阴刻字），嵌在门框之上、只朝外一面。
       字按旧式**自右向左**排（题额通例）；字体同 01b 匾额（楷体回落宋体）。 */
    const text = [...SITE_LABELS.gardenGate];
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * plH / plW);
    const c2 = cv.getContext('2d'), W = cv.width, Hh = cv.height, pr = mulberry32(20261207);
    c2.fillStyle = '#A29E94'; c2.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 520; i++){                        // 磨砖面的细斑
      c2.fillStyle = (pr() < 0.5 ? 'rgba(70,68,62,' : 'rgba(215,212,204,') + (0.03 + pr() * 0.06) + ')';
      c2.fillRect(pr() * W, pr() * Hh, 1 + pr() * 3, 1 + pr() * 3);
    }
    c2.strokeStyle = 'rgba(60,58,53,.55)'; c2.lineWidth = 2;   // 方砖拼缝（三块）
    for (const f of [1 / 3, 2 / 3]){ c2.beginPath(); c2.moveTo(W * f, 0); c2.lineTo(W * f, Hh); c2.stroke(); }
    c2.lineWidth = 5; c2.strokeStyle = 'rgba(205,201,192,.9)'; c2.strokeRect(9, 9, W - 18, Hh - 18);     // 线脚受光面
    c2.lineWidth = 3; c2.strokeStyle = 'rgba(62,60,55,.8)';  c2.strokeRect(14, 14, W - 28, Hh - 28);     // 线脚背光面
    const fsz = Math.min(Hh * 0.62, (W - 80) / Math.max(1, text.length) * 0.78);
    c2.font = '600 ' + Math.round(fsz) + 'px "STKaiti","KaiTi","Songti SC","SimSun",serif';
    c2.textAlign = 'center'; c2.textBaseline = 'middle';
    const step = (W - 70) / Math.max(1, text.length);
    text.forEach((ch, i) => {
      const x = W - 35 - step * (i + 0.5), y = Hh / 2 + 3;
      c2.fillStyle = 'rgba(222,219,210,.75)'; c2.fillText(ch, x + 2, y + 2);   // 刻口下缘受光
      c2.fillStyle = '#3B3934'; c2.fillText(ch, x, y);                        // 字口
    });
    const ptex = new THREE.CanvasTexture(cv);
    ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 4;
    const faceMat = new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.82 });
    registerWeatherRoles(faceMat, { wet: 1 });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(plW, plH, 0.05), [brickMat, brickMat, brickMat, brickMat, faceMat, brickMat]);
    plaque.position.set(GATE.dx, base + plY, GATE.z + GATE.t / 2 + 0.02);
    plaque.name = 'fgGatePlaque'; plaque.castShadow = true; plaque.receiveShadow = true;
    g.add(plaque);

    /* 墙脚压到的书带草 / 花木实例（门洞外的墙体范围）缩成 0：只改矩阵、不改实例数，prng 与其它实例不动 */
    const zero = new THREE.Matrix4().makeScale(0, 0, 0), hit = new THREE.Vector3();
    for (const s of species) for (const im of [s.leaves, s.heads, s.twigs]){
      if (!im || !im.isInstancedMesh) continue;
      let n = 0;
      for (let i = 0; i < im.count; i++){
        im.getMatrixAt(i, _m4); hit.setFromMatrixPosition(_m4);
        if (Math.abs(hit.z - GATE.z) < GATE.t / 2 + 0.14 && hit.x > GATE.x0 - 0.1 && hit.x < GATE.x1 + 0.1 && Math.abs(hit.x - GATE.dx) > hw - 0.05){
          im.setMatrixAt(i, zero); n++;
        }
      }
      if (n){ im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere && im.computeBoundingSphere(); }
    }
    g.userData.gate = { x: GATE.dx, z: GATE.z, hw, h: GATE.h, x0: GATE.x0, x1: GATE.x1 };
  }

  /* ⑦ 花圃补档（polish21，见 SPECIES.jasmine 一段）：放在最后、走独立流 prng2 —— 上面每一株一位不变。
     位置都避开南缘洞门墙（z > −8.6 的点丢掉）与既有的灌木根部。 */
  if (GARDEN2_ON){
    const prng2 = mulberry32(20261213);
    const away = (pts, list, r) => pts.filter(([x, z]) => list.every(([a, b]) => Math.hypot(x - a, z - b) > r));
    const south = (pts) => pts.filter(([, z]) => z < -8.6);
    const add = [];
    /* 迎春：牡丹台东西两端的台沿上，枝条外探 */
    const jas = [0.07, 0.93].map(t => { const [x, z] = blobEdge(TER, Math.PI * t); return [x + (t < 0.5 ? 0.25 : -0.25), z - 0.05, terTop]; });
    add.push(plantSpecies('jasmine', jas, prng2));
    /* 芍药：W / E 两团的内圈（牡丹谢后接上） */
    add.push(plantSpecies('paeonia', south(['W', 'E'].flatMap(k => scatterDrift(D[k], 0.62, prng2, 0.62))), prng2));
    /* 玉簪：北墙下两小团（NW / NE），让开蜡梅、南天竹与芭蕉 */
    const shrubs = [[34.2, -16.6], [36.55, -16.85], [43.45, -16.85], [GARDEN_BANANA.x, GARDEN_BANANA.z]];
    add.push(plantSpecies('hosta', away(['NW', 'NE'].flatMap(k => scatterDrift(D[k], 0.34, prng2, 0.92)), shrubs, 0.7), prng2));
    /* 秋海棠：SW / SE 两团（萱草谢后接上） */
    add.push(plantSpecies('begonia', south(['SW', 'SE'].flatMap(k => scatterDrift(D[k], 0.34, prng2, 0.85))), prng2));
    for (const s of add){ g.add(s.leaves); if (s.heads.count > 0) g.add(s.heads); if (s.twigs) g.add(s.twigs); species.push(s); }
  }

  g.userData.species = species;
  g.userData.flowerGarden = true;
  g.userData.walk = FG.path.slice();
  g.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  FLOWER_GARDEN.group = g;
  tickFlowerGarden(true);
  return g;
}
/* 书带草：只有叶，没有花（perHead 0），四季常绿 */
SPECIES.ophio = { ch: 'always', leafCh: 'always', leaf: 0x3C5E32, head: 'small', hr: 0.01, h: [0.20, 0.28], lr: 0.21, blades: 11, bw: 0.24, bend: 0.75, cols: [0x6E5AA0], perHead: 0 };

/* 东北角一丛芭蕉：苏州宅园"粉墙芭蕉"的定式，夏有阔叶、雨有蕉声；冬季枯叶宿存下垂（06m uBananaDry）、假茎宿存。
   ⚠️ 仍挂在 world 直属（不进花圃组 / deferRoot）。原因（第 6 批）：12f applyGLBSeason 曾按"world 直接子节点"
   找植株根再缩放 crown，挂进花圃组会把整座花圃缩没。polish6 已把 BananaPlant 移出 seasonGLB，
   这条风险不复存在，但保持与园内其余 8 株同一挂法（合批 / 探针都按此假设），不要顺手挪。 */
export const GARDEN_BANANA = Object.freeze({ x: 46.55, z: -16.75, h: 2.3, s: 0.88, ry: 3.6 });
export const FLOWER_GARDEN = { group: null };
const ease = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
const chan = (p, k) => (k === 'always' ? 1 : (p[k] || 0));
/** 每帧：按物候通道写生长量（值变了才写）。常绿的叶恒为 1；雪厚时花头收一些（雪压花）。 */
export function tickFlowerGarden(force = false){
  const g = FLOWER_GARDEN.group, p = ENV_REF.cur;
  if (!g || !p) return;
  const snowHide = 1 - 0.6 * Math.max(0, Math.min(1, p.snowCover || 0));
  for (const s of g.userData.species){
    const v = ease(chan(p, s.ch));
    const head = v * (s.shrub ? 1 : snowHide);
    const leaf = s.leafCh ? ease(chan(p, s.leafCh)) : ease(Math.min(1, chan(p, s.ch) * 1.6));
    const key = Math.round(head * 200) * 1000 + Math.round(leaf * 200);
    if (!force && key === s.grow) continue;
    s.grow = key;
    s.heads.material.userData.uGrow.value = Math.max(0.001, head);
    s.leaves.material.userData.uGrow.value = Math.max(0.001, leaf);
    s.heads.visible = head > 0.02 && s.heads.count > 0;
    s.leaves.visible = leaf > 0.02;
  }
}
