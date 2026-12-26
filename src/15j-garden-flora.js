// 15j-garden-flora.js — 花圃的「底稿」：范围/花境/牡丹台坐标表 + 品种表 + 花境几何与花街贴图工厂。
//   2026-12-18 硬化批十九：从 15f-flower-garden.js 原 L36–679（共 644 行）整簇原样搬出，原文逐字节未改
//   （原文件里 3 个 export const（FG / DRIFTS / GARDEN2_ON）仍是 export const；其余要给 15f 余部用的名字在文件尾统一 export 转出）。
//   搬出内容：FG（范围/北墙/牡丹台/曲径世界坐标）、DRIFTS（花境团块中心/半径/相位）、SPECIES 品种表（含 jasmine/paeonia/hosta/begonia 四条属性赋值）、
//   GARDEN2_ON（?garden2=0 逃生口）、MUM_BY_DRIFT（菊团分色）、gy / blobR / blobEdge / ss / scatterDrift / TER、
//   headGeo / bladeClump / shrubMound / wintersweetSkeleton / branchPoint / twigGeo / stoneGeo / growMat / growDepthMat / stalkGeo、
//   共享 scratch（_m4/_q/_p/_s/_c/_Y）、WINTERSWEET_BRANCHES（模块期用私有 mulberry32(41) 建一次骨架）、
//   plantSpecies / bladeClumpTop、canvasTex / iceCrackTex / PLAZA_A/RC/P / plazaOutline / huajieTex / pathRibbon / plazaPatch / terraceTop。
//   为什么能搬：这簇是纯数据表 + 纯几何/贴图工厂，自包含（只依赖 vendor THREE/mergeGeometries、00-config mulberry32、05-water groundHeight、
//   06h-rock fbm3、01-materials addWind、15g-swing inSwingClear）；顶层只有对象字面量、SPECIES 属性赋值、new THREE.Matrix4 ×5 与一次私有流骨架构建，
//   不吃全局 rnd()/rr()，不建 DOM（canvasTex 只在被调用时 createElement）。搬前它就在 makeFlowerGarden 之前；现在由 15f import 本模块，
//   ESM 深度优先先求值本模块再 15f 余部，声明顺序与原先一致（SPECIES.ophio 的补档仍在 15f 模块期写回同一对象）。
//   别名转出：gy / stoneGeo / _m4 在别的模块有同名局部（import-audit 对同名导出会误报缺口），故按 gardenY / gardenStoneGeo / gardenM4 转出，
//   15f 门面再 `as` 回原名（调用处零改动）；其余导出名已核过全仓无同名代码引用。
import { THREE, mergeGeometries } from '../vendor.js';
import { mulberry32 } from './00-config.js';
import { addWind } from './01-materials.js';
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
    /* 草本直茎（蜀葵/玉簪的 spike）与叶丛同吃 uGrow：反季整株缓收，不留裸杆（2026-12-25）。
       灌木枝（canes/twigs）是常驻骨架，不走生长量 —— 它们的冬态就是"枝上挂果/裸枝"。 */
    const tm = sp.spike
      ? growMat(new THREE.MeshStandardMaterial({ color: sp.twigCol ?? sp.leaf, roughness: 0.9 }), 0.02)
      : new THREE.MeshStandardMaterial({ color: sp.twigCol ?? (sp.canes ? 0x6B5A34 : 0x4A3626), roughness: 0.9 });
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
    const PEB = huajiePebbles(g, pr, M, LIGHT, DARK, WARM, GOLD);   // 批七十：原 L480–514 碎卵石小样段（sprite 注释 + sprite + PEB，35 行）原样抽去同文件顶层私有 huajiePebbles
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
/* 批七十：花街铺地「碎卵石小样」—— 原 huajieTex 的 canvasTex 回调内联段（原 L480–514，35 行：sprite 注释 + 可平铺小样绘制 + PEB 四张图案）逐行搬出、逐令牌未改。
   只读形参 g（主 2D 上下文）、pr（huajieTex 的私有流 mulberry32(1207)，同一函数对象、按原次序抽数）、M（像素/米）与四张石色表 LIGHT/DARK/WARM/GOLD；
   每种石色先画一张可平铺小样（createPattern 复用），返回 PEB。不建几何、不碰共享随机流、不碰 THREE。 */
function huajiePebbles(g, pr, M, LIGHT, DARK, WARM, GOLD){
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
  return PEB;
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

/* 给 15f 余部（makeFlowerGarden / tickFlowerGarden）的转出面：FG / DRIFTS / GARDEN2_ON 已是 export const；
   gy / stoneGeo / _m4 用别名避开与其它模块同名局部；其余名字全仓无同名代码引用。 */
export {
  SPECIES, MUM_BY_DRIFT, TER, blobR, blobEdge, scatterDrift, plantSpecies,
  iceCrackTex, huajieTex, pathRibbon, plazaPatch, terraceTop,
  gy as gardenY, stoneGeo as gardenStoneGeo, _m4 as gardenM4
};
