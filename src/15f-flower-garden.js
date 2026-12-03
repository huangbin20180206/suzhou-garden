// 15f-flower-garden.js — 马厩背后的四季花圃（2026-12-02 · 老黄："马厩背后加一块大面积花圃，
// 按马厩长宽合理配置，中式审美与建造风格，花海随四季换，品种你来定；夫人携丫鬟晴好时赏花"）。
//
// ── 尺度：跟着马厩走 ──────────────────────────────────────────────────────────
//   马厩整组（厩身 + 场院）世界 x∈[32,48]、厩身后墙在 z=−6.4（15e：BZ1=4.4，院身 yaw=π）。
//   花圃与马厩**同面阔**取 14.8m（x 32.6~47.4，两侧各让出 0.6m，西距园东墙外皮 30.6 尚余 2m），
//   进深取 10m（z −7.9 ~ −17.9）：后墙外留 1.5m 檐下通道，进深 ≈ 厩身进深 3.8m 的 2.6 倍，
//   占地 150m² ≈ 厩身的 4 倍 ⇒ 站在花圃南门口回望马厩，是"前厩后圃"的规整院落关系。
//
// ── 形制：田字四畦 + 中心花台（明清宅园"花圃 / 花坞"的常见做法）─────────────────
//   · 竹篱（菱格编篱，高 0.9m）三面围合；南面正中开竹篱门（拱形竹门楣），与马厩后墙正中对齐；
//   · 中轴南北一条青砖人字纹甬路（宽 1.3m），东西一条横路（宽 1.1m），交于中心圆形花台广场
//     （卵石"海棠纹"铺地，半径 1.7m），广场中立一峰小太湖石、两只石鼓凳；
//   · 四畦青砖砌边（露明 0.14m），畦内覆土；北、东、西三面篱下各留 0.8m 的"篱下花带"种高秆花。
//
// ── 四季花海（品种按苏州花期；花历曲线在 12g PHENO，代表日 春 4/12 · 夏 7/10 · 秋 10/12 · 冬 1/22）──
//   春：二月兰（诸葛菜，紫蓝）铺满四畦作"花海"底色，畦心各一丛牡丹（胭脂 / 粉 / 白 / 紫）高出花海；
//   夏：萱草（橙）与凤仙（粉 / 红 / 白）两两对角分畦，篱下一排蜀葵（粉 / 胭脂 / 白，高 1.4~1.8m）；
//   秋：菊花四畦分色（黄 / 白 / 紫 / 橙），畦沿两侧镶一行鸡冠花（深红）；
//   冬：四畦休圃覆土（下雪即积雪），畦角与门侧 6 株山茶（常绿，冬春开红 / 粉花），中心花台一圈水仙（白）。
//   园艺上这正是"换季摆花"：一畦一季一种，花谢即换，所以每季只亮一套，其余三套缩到 0 并隐藏。
//
// ── 实现约束 ──
//   · 随机全走**私有流** mulberry32(20261202)：不吃全局 rnd()（铁律 1，布局指纹不漂）。
//   · 每个品种两张 InstancedMesh（叶丛 + 花头），花头逐实例颜色；生长量走材质 uniform uGrow
//     （每帧只写一个 float，不重写实例矩阵），uGrow≈0 时 visible=false（不进渲染队列）。
//   · 风：沿用 01-materials 的 addWind（base 模式，几何以根部 y=0 为原点）。
//   · 花头不投影（数量多、体量小），叶丛只接收。
import { THREE, mergeGeometries } from '../vendor.js';
import { mulberry32, ENV_REF } from './00-config.js';
import { MAT, addWind, registerWeatherRoles } from './01-materials.js';
import { groundHeight } from './05-water.js';
import { fbm3 } from './06h-rock.js';

/* 花圃范围与路网（世界坐标；南 = +z 一侧靠马厩） */
export const FG = Object.freeze({
  x0: 32.6, x1: 47.4, zS: -7.9, zN: -17.9,
  cx: 40.0, cz: -12.9,                  // 中心花台
  mainW: 1.3, crossW: 1.1, plazaR: 1.7,
  stripW: 0.8,                          // 篱下花带宽
  gateW: 1.6,                           // 南门洞宽
  fenceH: 0.9,
});

/* 品种表：channel = ENV.cur 上的物候通道（12g phenoChannels 产出、12a 合成、mixInto 插值）。 */
const SPECIES = {
  orycho:   { ch: 'gardenOrycho',   leaf: 0x557F3A, head: 'small', hr: 0.030, h: [0.26, 0.38], lr: 0.10,
              cols: [0x8C7CC8, 0x9A86D4, 0x7E70BE, 0xA597DA], perHead: 3 },
  peony:    { ch: 'gardenPeony',    leaf: 0x4C7A36, head: 'cup',   hr: 0.085, h: [0.62, 0.86], lr: 0.30,
              cols: [0xB3264E, 0xE88AA6, 0xF3ECE2, 0x7B3A78, 0xD24A6A], perHead: 4 },
  daylily:  { ch: 'gardenDaylily',  leaf: 0x5A8A3A, head: 'trumpet', hr: 0.050, h: [0.55, 0.78], lr: 0.16,
              cols: [0xE8742A, 0xF08C2E, 0xE0602A], perHead: 3 },
  impatiens:{ ch: 'gardenImpatiens',leaf: 0x4F8A3C, head: 'small', hr: 0.034, h: [0.28, 0.40], lr: 0.12,
              cols: [0xE85C8A, 0xD8304A, 0xF4E6EC, 0xF08AB0], perHead: 4 },
  hollyhock:{ ch: 'gardenHollyhock',leaf: 0x4E8034, head: 'cup',   hr: 0.060, h: [1.35, 1.80], lr: 0.18,
              cols: [0xE0789A, 0xA81E44, 0xF2E8E0, 0xD85C84], perHead: 5, spike: true },
  mum:      { ch: 'gardenMum',      leaf: 0x48723A, head: 'pom',   hr: 0.050, h: [0.42, 0.62], lr: 0.15,
              cols: null, perHead: 3 },        // 菊：按畦分色（见 MUM_BY_BED）
  celosia:  { ch: 'gardenCelosia',  leaf: 0x5B6E30, head: 'plume', hr: 0.050, h: [0.34, 0.50], lr: 0.09,
              cols: [0x9E1028, 0xB8152E, 0x8A0E24], perHead: 1 },
  narcissus:{ ch: 'gardenNarcissus',leaf: 0x5E8A48, head: 'small', hr: 0.030, h: [0.24, 0.32], lr: 0.07,
              cols: [0xF6F2E4, 0xFBF6EA], perHead: 2 },
  camellia: { ch: 'gardenCamellia', leaf: 0x2F5A2C, head: 'cup',   hr: 0.050, h: [1.0, 1.3], lr: 0.55,
              cols: [0xB81E2E, 0xD04A5E, 0xC22838], perHead: 14, shrub: true },
};
const MUM_BY_BED = [[0xE8B923, 0xF0C840], [0xF2EEE0, 0xE8E4D2], [0xA45AA8, 0xC07AB8], [0xE88A2A, 0xF0A040]];

/* ── 小工具 ── */
const gy = (x, z) => groundHeight(x, z);
function inPlaza(x, z, pad = 0){ return Math.hypot(x - FG.cx, z - FG.cz) < FG.plazaR + pad; }
/* 四畦（顺序：西南、东南、西北、东北 —— 夏季萱草 / 凤仙按对角分） */
function beds(){
  const m = 0.15, xa = FG.x0 + FG.stripW + 0.35, xb = FG.x1 - FG.stripW - 0.35;
  const zs = FG.zS - 0.5, zn = FG.zN + FG.stripW + 0.35;
  const wL = FG.cx - FG.mainW / 2 - m, eL = FG.cx + FG.mainW / 2 + m;
  const sC = FG.cz + FG.crossW / 2 + m, nC = FG.cz - FG.crossW / 2 - m;
  return [
    { x0: xa, x1: wL, z0: sC, z1: zs },     // 西南
    { x0: eL, x1: xb, z0: sC, z1: zs },     // 东南
    { x0: xa, x1: wL, z0: zn, z1: nC },     // 西北
    { x0: eL, x1: xb, z0: zn, z1: nC },     // 东北
  ];
}
/* 抖动网格撒点：bed 内、避开中心花台 */
function scatter(rect, step, prng, pad = 0.08){
  const out = [];
  for (let x = rect.x0 + step / 2; x < rect.x1; x += step){
    for (let z = rect.z0 + step / 2; z < rect.z1; z += step){
      const px = x + (prng() - 0.5) * step * 0.8, pz = z + (prng() - 0.5) * step * 0.8;
      if (px < rect.x0 + pad || px > rect.x1 - pad || pz < rect.z0 + pad || pz > rect.z1 - pad) continue;
      if (inPlaza(px, pz, 0.45)) continue;
      out.push([px, pz]);
    }
  }
  return out;
}

/* ── 几何 ── */
function headGeo(kind){
  let g;
  if (kind === 'cup'){ g = new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(1, 0.62, 1); }
  else if (kind === 'pom'){ g = new THREE.IcosahedronGeometry(1, 1); g.scale(1, 0.7, 1); }
  else if (kind === 'trumpet'){ g = new THREE.ConeGeometry(1, 1.5, 6, 1, true); g.rotateX(Math.PI); g.translate(0, 0.75, 0); }
  else if (kind === 'plume'){ g = new THREE.ConeGeometry(0.75, 2.6, 5); g.translate(0, 1.3, 0); }
  else { g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.6, 1); }
  return g;
}
/* 叶丛：一束 5 片窄叶（交叉竖片）+ 一根茎，根部 y=0，高 1、半径 1（实例里再缩放） */
function clumpGeo(shrub){
  if (shrub){ const g = new THREE.IcosahedronGeometry(1, 1); g.scale(1, 0.85, 1); g.translate(0, 0.85, 0); return g; }
  const parts = [];
  for (let i = 0; i < 5; i++){
    const p = new THREE.PlaneGeometry(0.55, 0.62, 1, 2);
    p.translate(0, 0.31, 0);
    const pos = p.attributes.position;
    for (let k = 0; k < pos.count; k++){ const y = pos.getY(k); pos.setX(k, pos.getX(k) * (1 - y * 0.9)); pos.setZ(k, 0.25 * y * y); }
    p.rotateY(i / 5 * Math.PI * 2);
    parts.push(p);
  }
  const stem = new THREE.CylinderGeometry(0.03, 0.04, 1, 4, 1, true); stem.translate(0, 0.5, 0);
  parts.push(stem);
  const all = parts.map(p => p.index ? p.toNonIndexed() : p);
  for (const p of all){ if (p.attributes.uv) p.deleteAttribute('uv'); }
  const g = mergeGeometries(all);
  g.computeVertexNormals();
  return g;
}

/* 生长量 uniform：在 addWind 的着色器之上再缩放一次（几何根部在 0 ⇒ 缩放即"长高 / 收拢"） */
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
     `customProgramCacheKey().indexOf('wind|')===0` 判"材质是否在风场里"，
     直接写 'fgGrow' 会让 18 份花圃材质在审计里被读成"未进风场"。
     后接 '|fgGrow' 是必需的：本材质比普通风材质多一个 uGrow 注入，不能与它们共用 program。
     同前缀全花圃共用一份 program（amp/mode 都是 uniform），program 数不增。 */
  m.customProgramCacheKey = () => 'wind|v2|fgGrow';
  return m;
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _Y = new THREE.Vector3(0, 1, 0);

/* 一个品种：给定根点表，造叶丛 + 花头两张实例网格 */
function plantSpecies(key, roots, prng, colsFor){
  const sp = SPECIES[key];
  const leafMat = growMat(new THREE.MeshStandardMaterial({ color: sp.leaf, roughness: 0.86, side: THREE.DoubleSide }), sp.shrub ? 0.02 : 0.05);
  const headMat = growMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }), sp.shrub ? 0.02 : 0.06);
  const leaves = new THREE.InstancedMesh(clumpGeo(!!sp.shrub), leafMat, roots.length);
  const nHead = roots.length * sp.perHead;
  const heads = new THREE.InstancedMesh(headGeo(sp.head), headMat, nHead);
  leaves.castShadow = !!sp.shrub; leaves.receiveShadow = true;
  heads.castShadow = false; heads.receiveShadow = false;
  let hi = 0;
  roots.forEach(([x, z], i) => {
    const y = gy(x, z) + 0.04;
    const h = sp.h[0] + (sp.h[1] - sp.h[0]) * prng();
    const yaw = prng() * Math.PI * 2;
    _q.setFromAxisAngle(_Y, yaw);
    const lr = sp.lr * (0.8 + prng() * 0.4);
    _s.set(lr, sp.shrub ? h * 0.5 : h * (sp.spike ? 1 : 0.85), lr);
    leaves.setMatrixAt(i, _m4.compose(_p.set(x, y, z), _q, _s));
    const pal = colsFor ? colsFor(x, z) : sp.cols;
    for (let k = 0; k < sp.perHead; k++){
      let hx, hy, hz;
      if (sp.shrub){
        const a = prng() * Math.PI * 2, e = 0.2 + prng() * 0.9;
        hx = x + Math.cos(a) * lr * 0.95 * Math.cos(e * 0.6); hz = z + Math.sin(a) * lr * 0.95 * Math.cos(e * 0.6);
        hy = y + h * 0.5 * (0.85 + Math.sin(e) * 0.8);
      } else if (sp.spike){
        hx = x + (prng() - 0.5) * 0.06; hz = z + (prng() - 0.5) * 0.06;
        hy = y + h * (0.45 + 0.55 * (k / Math.max(1, sp.perHead - 1)));
      } else {
        const a = prng() * Math.PI * 2, r = lr * (sp.perHead > 1 ? 0.25 + prng() * 0.7 : 0);
        hx = x + Math.cos(a) * r; hz = z + Math.sin(a) * r;
        hy = y + h * (0.78 + prng() * 0.22);
      }
      const hr = sp.hr * (0.8 + prng() * 0.45) * (sp.spike ? 1 - 0.35 * (k / sp.perHead) : 1);
      _q.setFromAxisAngle(_Y, prng() * Math.PI * 2);
      heads.setMatrixAt(hi, _m4.compose(_p.set(hx, hy, hz), _q, _s.set(hr, hr, hr)));
      heads.setColorAt(hi, _c.setHex(pal[(prng() * pal.length) | 0]));
      hi++;
    }
  });
  leaves.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  leaves.name = 'fg_' + key + '_leaf'; heads.name = 'fg_' + key + '_head';
  /* 实例分布很散：包围盒按整块花圃算，免得视锥剔除把整张网格误剔掉 */
  leaves.computeBoundingSphere(); heads.computeBoundingSphere();
  return { key, ch: sp.ch, leaves, heads, shrub: !!sp.shrub, grow: -1 };
}

/* ── 硬质景观 ── */
function canvasTex(draw, size = 256){
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/* 青砖人字纹（每张贴图 = 1m × 1m） */
function brickTex(){
  return canvasTex((g, S) => {
    g.fillStyle = '#6f716c'; g.fillRect(0, 0, S, S);
    const bw = S / 4, bh = S / 8, prng = mulberry32(77);
    for (let i = -8; i < 16; i++) for (let j = -8; j < 16; j++){
      const x = i * bw / 2 + j * bh, y = j * bh - i * bw / 2 + ((i + j) & 1 ? 0 : 0);
      g.save(); g.translate(x, y); g.rotate(((i & 1) ? 1 : -1) * Math.PI / 4);
      const v = 0x80 + ((prng() * 26) | 0);
      g.fillStyle = `rgb(${v - 6},${v - 2},${v - 6})`;
      g.fillRect(1, 1, bw - 2, bh - 2); g.restore();
    }
  });
}
/* 卵石海棠纹：同心卵石环 + 四瓣海棠 */
function pebbleTex(){
  return canvasTex((g, S) => {
    g.fillStyle = '#7d7a70'; g.fillRect(0, 0, S, S);
    const prng = mulberry32(91);
    for (let k = 0; k < 1400; k++){
      const x = prng() * S, y = prng() * S, r = 2 + prng() * 3.2, v = 150 + ((prng() * 70) | 0);
      g.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
      g.beginPath(); g.ellipse(x, y, r, r * 0.7, prng() * 3, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(92,88,80,0.55)'; g.lineWidth = 3;
    for (const [cx, cy] of [[S / 4, S / 4], [3 * S / 4, S / 4], [S / 4, 3 * S / 4], [3 * S / 4, 3 * S / 4]]){
      for (let p = 0; p < 4; p++){
        const a = p * Math.PI / 2;
        g.beginPath(); g.arc(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 9, 0, Math.PI * 2); g.stroke();
      }
    }
  });
}
/* 贴地带（平面网格逐顶点贴地形 + 抬高 lift）：rect 或圆 */
function groundPatch(x0, x1, z0, z1, lift, mat, segM = 0.5, repeat = 1){
  const w = x1 - x0, d = z1 - z0;
  const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / segM)), Math.max(1, Math.ceil(d / segM)));
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++){
    const x = pos.getX(i) + (x0 + x1) / 2, z = pos.getZ(i) + (z0 + z1) / 2;
    pos.setXYZ(i, x, gy(x, z) + lift, z);
    uv.setXY(i, x * repeat, z * repeat);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false;
  return m;
}
function groundDisc(cx, cz, r, lift, mat){
  const g = new THREE.CircleGeometry(r, 40, 0, Math.PI * 2);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++){
    const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
    pos.setXYZ(i, x, gy(x, z) + lift, z);
    uv.setXY(i, (x - cx) * 0.9, (z - cz) * 0.9);          // 每 1.1m 一张，纹样不放大成整盘大圈
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
  return m;
}
/* 竹篱：一段 A→B，立柱每 1.2m、两道横档、菱格斜片 */
function fenceRun(ax, az, bx, bz, parts){
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, H = FG.fenceH;
  const yaw = Math.atan2(ux, uz);
  const add = (geo, x, y, z, rx, ry, rz) => {
    geo.rotateX(rx || 0); geo.rotateZ(rz || 0); geo.rotateY(ry || 0); geo.translate(x, y, z); parts.push(geo);
  };
  const nPost = Math.max(1, Math.round(L / 1.2));
  for (let i = 0; i <= nPost; i++){
    const s = L * i / nPost, x = ax + ux * s, z = az + uz * s;
    add(new THREE.CylinderGeometry(0.04, 0.045, H + 0.1, 6), x, gy(x, z) + (H + 0.1) / 2, z);
  }
  /* 横档与斜片按地面走（每 1.2m 一小节，节内直线） */
  for (let i = 0; i < nPost; i++){
    const s0 = L * i / nPost, s1 = L * (i + 1) / nPost;
    const x0 = ax + ux * s0, z0 = az + uz * s0, x1 = ax + ux * s1, z1 = az + uz * s1;
    const y0 = gy(x0, z0), y1 = gy(x1, z1), seg = s1 - s0;
    const pitch = Math.atan2(y1 - y0, seg);
    for (const hh of [0.32, H - 0.06]){
      const rail = new THREE.CylinderGeometry(0.022, 0.022, seg, 5);
      rail.rotateZ(Math.PI / 2);                      // 沿 x
      rail.rotateZ(pitch);
      rail.rotateY(yaw - Math.PI / 2);
      rail.translate((x0 + x1) / 2, (y0 + y1) / 2 + hh, (z0 + z1) / 2);
      parts.push(rail);
    }
    /* 菱格：±45° 细竹片，间距 0.3m，高 0.12~H−0.1 */
    const hLat = H - 0.22, n = Math.max(1, Math.round(seg / 0.3));
    for (let k = 0; k < n; k++){
      for (const sg of [1, -1]){
        const t = (k + 0.5) / n, sx = x0 + (x1 - x0) * t, sz = z0 + (z1 - z0) * t, sy = y0 + (y1 - y0) * t;
        const len = Math.min(hLat * Math.SQRT2, seg * 1.2);
        const st = new THREE.CylinderGeometry(0.011, 0.011, len, 4);
        st.rotateZ(sg * Math.PI / 4);
        st.rotateY(yaw - Math.PI / 2);
        st.translate(sx, sy + 0.12 + hLat / 2, sz);
        parts.push(st);
      }
    }
  }
}

/** 建花圃（08-assemble 的延迟批「花圃」调用）。返回组；userData.species 供 tick 与探针读。 */
export function makeFlowerGarden(){
  const g = new THREE.Group(); g.name = 'flowerGarden';
  const prng = mulberry32(20261202);
  /* ① 路网：南北甬路、东西横路（青砖人字纹）、中心花台（卵石海棠纹） */
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.92, color: 0xffffff });
  registerWeatherRoles(brickMat, { snow: 1, wet: 1 });
  const pebbleMat = new THREE.MeshStandardMaterial({ map: pebbleTex(), roughness: 0.9 });
  registerWeatherRoles(pebbleMat, { snow: 1, wet: 1 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4E3B2A, roughness: 0.98 });
  registerWeatherRoles(soilMat, { snow: 1, wet: 1 });
  const lift = 0.035;
  g.add(Object.assign(groundPatch(FG.cx - FG.mainW / 2, FG.cx + FG.mainW / 2, FG.zN + 0.3, FG.zS + 1.2, lift, brickMat, 0.5, 1), { name: 'fgPathMain' }));
  g.add(Object.assign(groundPatch(FG.x0 + 0.3, FG.x1 - 0.3, FG.cz - FG.crossW / 2, FG.cz + FG.crossW / 2, lift - 0.004, brickMat, 0.5, 1), { name: 'fgPathCross' }));
  g.add(Object.assign(groundDisc(FG.cx, FG.cz, FG.plazaR, lift + 0.006, pebbleMat), { name: 'fgPlaza' }));
  /* ② 四畦：覆土面 + 青砖畦沿 */
  const B = beds(), curbParts = [];
  for (const b of B){
    g.add(Object.assign(groundPatch(b.x0, b.x1, b.z0, b.z1, 0.05, soilMat, 0.6), { name: 'fgBedSoil' }));
    const segs = [[b.x0, b.z0, b.x1, b.z0], [b.x1, b.z0, b.x1, b.z1], [b.x1, b.z1, b.x0, b.z1], [b.x0, b.z1, b.x0, b.z0]];
    for (const [ax, az, bx, bz] of segs){
      const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.8);
      for (let i = 0; i < n; i++){
        const t0 = i / n, t1 = (i + 1) / n;
        const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        if (inPlaza(mx, mz, 0.15)) continue;
        const seg = Math.hypot(x1 - x0, z1 - z0);
        const c = new THREE.BoxGeometry(seg + 0.02, 0.26, 0.11);
        c.rotateY(-Math.atan2(z1 - z0, x1 - x0));
        c.translate(mx, gy(mx, mz) + 0.01, mz);      // 高 0.26：露明 0.14、埋 0.12
        curbParts.push(c);
      }
    }
  }
  /* 中心花台石沿（一圈 24 块） */
  for (let i = 0; i < 24; i++){
    const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2, am = (a0 + a1) / 2, r = FG.plazaR + 0.06;
    const x = FG.cx + Math.cos(am) * r, z = FG.cz + Math.sin(am) * r;
    const pathGap = [0, Math.PI / 2, Math.PI, Math.PI * 1.5].some(p => Math.abs(Math.atan2(Math.sin(am - p), Math.cos(am - p))) < 0.36);
    if (pathGap) continue;                          // 四条路口不砌沿
    const c = new THREE.BoxGeometry(0.12, 0.2, 2 * r * Math.sin(Math.PI / 24) + 0.02);
    c.rotateY(-am);
    c.translate(x, gy(x, z) + 0.1, z);
    curbParts.push(c);
  }
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x5F625E, roughness: 0.9 });
  registerWeatherRoles(curbMat, { snow: 1, wet: 1 });
  const curbs = new THREE.Mesh(mergeGeometries(curbParts.map(p => p.index ? p.toNonIndexed() : p)), curbMat);
  curbs.name = 'fgCurbs'; curbs.castShadow = true; curbs.receiveShadow = true;
  g.add(curbs);
  /* ③ 竹篱（西、北、东三面 + 南面门两侧） + 南门竹门楣 */
  const fence = [];
  const gx0 = FG.cx - FG.gateW / 2, gx1 = FG.cx + FG.gateW / 2;
  fenceRun(FG.x0, FG.zS, FG.x0, FG.zN, fence);
  fenceRun(FG.x0, FG.zN, FG.x1, FG.zN, fence);
  fenceRun(FG.x1, FG.zN, FG.x1, FG.zS, fence);
  fenceRun(FG.x1, FG.zS, gx1, FG.zS, fence);
  fenceRun(gx0, FG.zS, FG.x0, FG.zS, fence);
  /* 门楣：两根门柱 + 半圆竹拱 + 一道横梁 */
  const gyG = gy(FG.cx, FG.zS);
  for (const x of [gx0, gx1]){ const p = new THREE.CylinderGeometry(0.06, 0.07, 2.25, 8); p.translate(x, gyG + 1.125, FG.zS); fence.push(p); }
  const arch = new THREE.TorusGeometry(FG.gateW / 2, 0.045, 6, 18, Math.PI);
  arch.translate(FG.cx, gyG + 2.2, FG.zS); fence.push(arch);
  const beam = new THREE.CylinderGeometry(0.04, 0.04, FG.gateW + 0.5, 6); beam.rotateZ(Math.PI / 2); beam.translate(FG.cx, gyG + 2.2, FG.zS); fence.push(beam);
  const fenceMat = (MAT.bambooA || MAT.wood).clone();
  fenceMat.color = new THREE.Color(0xB59A62);
  /* ⚠️ 2026-12-03（weather-coverage G4 红门）：clone 会把源材质 userData **整体浅拷**过来，
     bambooA 已被 initEnvScene 装过雪 ⇒ fenceMat.userData.snowInstalled 一出生就是 true，
     registerWeatherRoles 的晚注册补装在 installSnow 第一行守卫就被"已装过"骗过 →
     篱笆进雪表却永远收不到注入（冬天不积雪，状态全对不报错）。
     任何从雪表材质 clone 出的新材质都必须清这个标记，这是结构性纪律不是本处特例。 */
  if (fenceMat.userData) fenceMat.userData.snowInstalled = false;
  registerWeatherRoles(fenceMat, { snow: 1, wet: 1 });
  const fenceMesh = new THREE.Mesh(mergeGeometries(fence.map(p => { const q = p.index ? p.toNonIndexed() : p; if (q.attributes.uv) q.deleteAttribute('uv'); return q; })), fenceMat);
  fenceMesh.name = 'fgFence'; fenceMesh.castShadow = true; fenceMesh.receiveShadow = true;
  g.add(fenceMesh);
  /* ④ 中心小太湖石（"云头雨脚"：脚细、腰收、顶展，fbm 皱褶，高 1.45m）+ 两只石鼓凳。
     用球面网格逐顶点按剖面 + 噪声推出（索引几何 ⇒ 法线平滑，不是碎面多面体）；不调 06h 的 makeTaihuPeak ——
     那个吃全局 rr() 流，会让全园布局漂移。 */
  const rg = new THREE.SphereGeometry(1, 36, 28);
  {
    const pos = rg.attributes.position, H = 1.45, R = 0.30;
    for (let k = 0; k < pos.count; k++){
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      const t = (y + 1) / 2, a = Math.atan2(z, x);
      const prof = (0.55 + 0.45 * Math.sqrt(Math.min(1, t / 0.25))) * (1 - 0.18 * Math.sin(Math.PI * Math.min(1, t / 0.6)))
                 * (1 + 0.9 * Math.pow(Math.max(0, t - 0.45) / 0.55, 1.1)) * (1 - 0.7 * Math.pow(Math.max(0, t - 0.86) / 0.14, 1.5));
      const n = fbm3(x * 2.2, t * 3.1, z * 2.2, 1202, 4);
      const wr = R * prof * (0.78 + 0.5 * n + 0.06 * Math.sin(a * 5 + t * 9));
      const lean = 0.10 * Math.sin(t * 2.4);
      const rh = Math.hypot(x, z) || 1;
      pos.setXYZ(k, x / rh * wr * Math.sqrt(1 - y * y) * (rh > 1e-6 ? 1 : 0) + lean, t * H, z / rh * wr * Math.sqrt(1 - y * y) * (rh > 1e-6 ? 1 : 0));
    }
    rg.computeVertexNormals();
  }
  const rock = new THREE.Mesh(rg, MAT.taihu || MAT.rock);
  rock.position.set(FG.cx, gy(FG.cx, FG.cz) - 0.05, FG.cz);
  rock.name = 'fgRock'; rock.castShadow = true; rock.receiveShadow = true;
  g.add(rock);
  for (const a of [Math.PI * 0.82, Math.PI * 1.18]){
    const x = FG.cx + Math.cos(a) * 1.15, z = FG.cz + Math.sin(a) * 1.15;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.42, 14), MAT.stone);
    s.position.set(x, gy(x, z) + 0.25, z); s.name = 'fgStool'; s.castShadow = true; s.receiveShadow = true;
    g.add(s);
  }

  /* ⑤ 花：按季节分套 */
  const species = [];
  const inner = (b, m) => ({ x0: b.x0 + m, x1: b.x1 - m, z0: b.z0 + m, z1: b.z1 - m });
  const centerRect = (b, fx, fz) => {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hw = (b.x1 - b.x0) * fx / 2, hd = (b.z1 - b.z0) * fz / 2;
    return { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
  };
  const all = (fn) => B.flatMap(fn);
  /* 春：二月兰铺满 + 牡丹畦心 */
  species.push(plantSpecies('orycho', all(b => scatter(inner(b, 0.12), 0.24, prng)), prng));
  species.push(plantSpecies('peony', all(b => scatter(centerRect(b, 0.62, 0.5), 0.85, prng)), prng));
  /* 夏：萱草（西南 / 东北）、凤仙（东南 / 西北）、篱下蜀葵 */
  species.push(plantSpecies('daylily', [0, 3].flatMap(i => scatter(inner(B[i], 0.12), 0.34, prng)), prng));
  species.push(plantSpecies('impatiens', [1, 2].flatMap(i => scatter(inner(B[i], 0.12), 0.27, prng)), prng));
  const strip = [];
  for (let x = FG.x0 + 0.5; x < FG.x1 - 0.4; x += 0.72) strip.push([x + (prng() - 0.5) * 0.2, FG.zN + 0.42 + (prng() - 0.5) * 0.12]);
  for (let z = FG.zN + 1.2; z < FG.zS - 0.6; z += 0.72){
    strip.push([FG.x0 + 0.42 + (prng() - 0.5) * 0.12, z + (prng() - 0.5) * 0.2]);
    strip.push([FG.x1 - 0.42 + (prng() - 0.5) * 0.12, z + (prng() - 0.5) * 0.2]);
  }
  species.push(plantSpecies('hollyhock', strip.filter(([x, z]) => !(Math.abs(z - FG.cz) < FG.crossW / 2 + 0.2)), prng));
  /* 秋：菊花四畦分色 + 畦沿鸡冠花 */
  const bedOf = (x, z) => (x < FG.cx ? 0 : 1) + (z < FG.cz ? 2 : 0);
  species.push(plantSpecies('mum', all(b => scatter(inner(b, 0.32), 0.3, prng)), prng, (x, z) => MUM_BY_BED[bedOf(x, z)]));
  const edge = [];
  for (const b of B){
    for (let x = b.x0 + 0.2; x < b.x1 - 0.1; x += 0.3){ edge.push([x, b.z0 + 0.16]); edge.push([x, b.z1 - 0.16]); }
  }
  species.push(plantSpecies('celosia', edge.filter(([x, z]) => !inPlaza(x, z, 0.4)), prng));
  /* 冬：山茶（畦外角 4 + 门侧 2，常绿）+ 花台一圈水仙 */
  const cam = [
    [B[0].x0 + 0.5, B[0].z1 - 0.5], [B[1].x1 - 0.5, B[1].z1 - 0.5], [B[2].x0 + 0.5, B[2].z0 + 0.5], [B[3].x1 - 0.5, B[3].z0 + 0.5],
    [FG.cx - FG.gateW / 2 - 0.75, FG.zS - 0.75], [FG.cx + FG.gateW / 2 + 0.75, FG.zS - 0.75],
  ];
  species.push(plantSpecies('camellia', cam, prng));
  const ring = [];
  for (let i = 0; i < 40; i++){
    const a = i / 40 * Math.PI * 2;
    if ([0, Math.PI / 2, Math.PI, Math.PI * 1.5].some(p => Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p))) < 0.42)) continue;
    const r = FG.plazaR + 0.32 + (prng() - 0.5) * 0.08;
    ring.push([FG.cx + Math.cos(a) * r, FG.cz + Math.sin(a) * r]);
  }
  species.push(plantSpecies('narcissus', ring, prng));
  for (const s of species){ g.add(s.leaves); g.add(s.heads); }
  g.userData.species = species;
  g.userData.flowerGarden = true;
  /* 不进 mergeStatics（实例网格 + 每帧改 uniform） */
  g.traverse(o => { if (o.isMesh) o.userData.noMerge = true; });
  FLOWER_GARDEN.group = g;
  tickFlowerGarden(true);
  return g;
}

export const FLOWER_GARDEN = { group: null };
const ease = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
/** 每帧：按物候通道写生长量（值变了才写）。常绿山茶的叶丛恒在，只有花随通道开合。 */
export function tickFlowerGarden(force = false){
  const g = FLOWER_GARDEN.group, p = ENV_REF.cur;
  if (!g || !p) return;
  const snowHide = 1 - 0.75 * Math.max(0, Math.min(1, p.snowCover || 0));
  for (const s of g.userData.species){
    const v = ease(p[s.ch] || 0);
    const head = v * (s.shrub ? 1 : snowHide);
    const leaf = s.shrub ? 1 : ease(Math.min(1, (p[s.ch] || 0) * 1.6));
    const key = Math.round(head * 200) * 1000 + Math.round(leaf * 200);
    if (!force && key === s.grow) continue;
    s.grow = key;
    s.heads.material.userData.uGrow.value = Math.max(0.001, head);
    s.leaves.material.userData.uGrow.value = Math.max(0.001, leaf);
    s.heads.visible = head > 0.02;
    s.leaves.visible = leaf > 0.02;
  }
}
