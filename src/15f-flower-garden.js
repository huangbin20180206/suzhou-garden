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
import { MAT, registerWeatherRoles } from './01-materials.js';
import { makeWallRun, makeWallCap } from './03-factory.js';
import { SITE_LABELS } from './03a-names.js';
/* 花圃底稿簇（范围/花境/牡丹台表 + 品种表 + 花境几何与花街贴图工厂）2026-12-18 硬化批十九搬到 ./15j-garden-flora.js
   （原 L36–679 共 644 行原文逐字节未改）。这里 import 回来继续用；gy / stoneGeo / _m4 在别的模块有同名局部，
   新模块按 gardenY / gardenStoneGeo / gardenM4 别名转出、这里再 as 回原名（调用处零改动）。
   FG / DRIFTS / GARDEN2_ON 仍从本模块转出（原样再 export）；addWind / inSwingClear / fbm3 / groundHeight 只在搬走的那簇里用，随它走。 */
import {
  FG, DRIFTS, SPECIES, GARDEN2_ON, MUM_BY_DRIFT, TER,
  blobR, blobEdge, scatterDrift, plantSpecies, iceCrackTex, huajieTex,
  pathRibbon, plazaPatch, terraceTop,
  gardenY as gy, gardenStoneGeo as stoneGeo, gardenM4 as _m4,
} from './15j-garden-flora.js';
export { FG, DRIFTS, GARDEN2_ON };

/** 建花圃（08-assemble 的延迟批「花圃」调用）。返回组；userData.species 供 tick 与探针读。 */
function flowerGardenNorthWall(g, gy){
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
}

function flowerGardenRocks(g, prng, gy){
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
  return terTop;
}

function flowerGardenPath(g, gy){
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
  return curve;
}

function flowerGardenPlants(g, prng, gy, terTop){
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
  return { species, D };
}

function flowerGardenGroundcover(g, prng, gy, curve, species, D, terTop){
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
  /* 台前小场（花街卵石）是石铺地，沿阶草只镶边不嵌心：把落进铺地圆盘里的草叶剔掉（不动随机流，先判后 push）。 */
  const plazaKeep = (pt) => Math.hypot(pt[0] - FG.plaza.x, pt[1] - FG.plaza.z) >= FG.plaza.r + 0.16;
  const tuftsOut = tufts.filter(plazaKeep);
  const ter = scatterDrift(TER, 0.24, prng, 0.9).map(([x, z]) => [x, z, terTop]);
  species.push(plantSpecies('ophio', tuftsOut.concat(ter), prng));

  /* 0 实例的花头网格（书带草 perHead 0）不进场景：空 instanceMatrix 会让 layout-fingerprint 等
     按 getMatrixAt(0) 取样的门禁读到 undefined（2026-12-03 实测探针异常），也白占一个 draw 槽位。 */
  for (const s of species){ g.add(s.leaves); if (s.heads.count > 0) g.add(s.heads); if (s.twigs) g.add(s.twigs); }
}

function flowerGateOffsetU(U, d, dl){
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
}

function flowerGardenGateWall(g, gy){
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
    const offsetU = (d) => flowerGateOffsetU(U, d, dl);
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
    let barSlot = 0;
    const bar = (x1, y1, x2, y2, w = BW, d = BD) => {
      const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.02) return;
      const dd = d + (barSlot++ % 10) * 0.0025;
      const b = new THREE.BoxGeometry(L + w * 0.6, w, dd);
      b.rotateZ(Math.atan2(y2 - y1, x2 - x1)); b.translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
      parts.push(b);
    };
    for (const w of wins){
      const r = w.r, x = w.x;
      const k = r + 0.045;
      /* 砖套改为整体开孔窗套；洞口内沿收 1.2cm 盖住墙洞切面，棂条错层防共面。 */
      const outer = new THREE.Shape();
      outer.moveTo(x - k, wy - k); outer.lineTo(x + k, wy - k); outer.lineTo(x + k, wy + k); outer.lineTo(x - k, wy + k); outer.closePath();
      const hole = new THREE.Path();
      const hr0 = r - 0.012;
      hole.moveTo(x - hr0, wy - hr0); hole.lineTo(x - hr0, wy + hr0); hole.lineTo(x + hr0, wy + hr0); hole.lineTo(x + hr0, wy - hr0); hole.closePath();
      outer.holes.push(hole);
      const sleeve = new THREE.ExtrudeGeometry(outer, { depth: GATE.t + 0.04, bevelEnabled: false });
      sleeve.translate(0, 0, -(GATE.t + 0.04) / 2);
      parts.push(sleeve);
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
    return { GATE, base, plH, plW, plY, hw, brickMat };
  }
}

function flowerGardenGatePlaque(g, gy, species, _m4, gate){
  const { GATE, base, plH, plW, plY, hw, brickMat } = gate;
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

function flowerGardenExtras(g, gy, blobEdge, TER, D, species, terTop, FG, GARDEN_BANANA){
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
}

export function makeFlowerGarden(){
  const g = new THREE.Group(); g.name = 'flowerGarden';
  const prng = mulberry32(20261203);

  flowerGardenNorthWall(g, gy);
  const terTop = flowerGardenRocks(g, prng, gy);
  const curve = flowerGardenPath(g, gy);
  const { species, D } = flowerGardenPlants(g, prng, gy, terTop);
  flowerGardenGroundcover(g, prng, gy, curve, species, D, terTop);
  const gate = flowerGardenGateWall(g, gy);
  flowerGardenGatePlaque(g, gy, species, _m4, gate);
  flowerGardenExtras(g, gy, blobEdge, TER, D, species, terTop, FG, GARDEN_BANANA);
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
/** 每帧：按物候通道写生长量（值变了才写）。常绿的叶恒为 1；雪厚时花头收一些（雪压花）。
    ⚠️ 枝干（twigs）此前从不参与显隐：蜀葵谢了、玉簪叶枯后，那根裸茎还竖在花境里 ——
       老黄 2026-12-25 截图报"光秃秃的杆是什么植物"。枝与花/叶是同一株的骨架：
       花与叶都归零 ⇒ 枝也收（uGrow 同步缩到 ~0，跟叶丛一个机制，过渡期仍是缓缩不是瞬移）。
       例外：常年有骨架的灌木（南天竹 canes、迎春/蜡梅 twigs 常见裸枝越冬）不随花头收 ——
       它们的枝本身就是冬态的一部分（山茶/南天竹 leafCh='always'，叶恒绿，枝更不该收）。
       判据用 sp.twigs/sp.canes 标记（品种表里有），不看材质名。 */
export function tickFlowerGarden(force = false){
  const g = FLOWER_GARDEN.group, p = ENV_REF.cur;
  if (!g || !p) return;
  const snowHide = 1 - 0.6 * Math.max(0, Math.min(1, p.snowCover || 0));
  for (const s of g.userData.species){
    const v = ease(chan(p, s.ch));
    const head = v * (s.shrub ? 1 : snowHide);
    const leaf = s.leafCh ? ease(chan(p, s.leafCh)) : ease(Math.min(1, chan(p, s.ch) * 1.6));
    /* 草本高杆（蜀葵/玉簪的 spike 茎）：与花头同步收放；叶丛虽是常绿/长季也不留无花裸杆。
       shrub（canes/twigs 灌木）的枝是常驻骨架，不走这一判据。 */
    const stalk = s.twigs && !s.shrub ? head : null;
    const key = Math.round(head * 200) * 1000 + Math.round(leaf * 200)
              + (stalk !== null ? Math.round(stalk * 200) * 1e6 : 0);
    if (!force && key === s.grow) continue;
    s.grow = key;
    s.heads.material.userData.uGrow.value = Math.max(0.001, head);
    s.leaves.material.userData.uGrow.value = Math.max(0.001, leaf);
    if (stalk !== null && s.twigs && s.twigs.material.userData.uGrow){
      s.twigs.material.userData.uGrow.value = Math.max(0.001, stalk);
      s.twigs.visible = stalk > 0.02;
    }
    s.heads.visible = head > 0.02 && s.heads.count > 0;
    s.leaves.visible = leaf > 0.02;
  }
}
