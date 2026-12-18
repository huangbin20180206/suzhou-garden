// 03a-windows: 窗棂格心 + 小木作（从 03-factory.js 原样搬出 · 2026-12-18 工程治理第 5–8 周硬化批五）
// 纯搬家，被搬的 331 行（原 03-factory.js L467–797）除给 6 个对外符号补 export 关键字外逐字节未改。
// 为什么独立：窗棂纹样（步步锦/之字/冰裂/宫式/灯笼锦）+ 合并网格通路 + 半窗/长窗/格扇门是自成一条线的「小木作」，
//   与屋顶/斗拱/楼板这些「大木作」无共享状态；闭包只用到 THREE / mergeGeometries / mulberry32 / MAT / mesh / box / instancedBoxes。
//   搬出后 03-factory 856 → 528 行（含门面两行），降到软限 800 以内 ⇒ 从模块债台账销账。
// 依赖方向：03a → 03-factory（mesh/box/instancedBoxes）、vendor、00-config、01-materials；单向，03-factory 不 import 本文件。
// 门面：03-factory 保留 import + export 同一批绑定（门面约束见 06j-herbs 先例：不写 export ... from），调用方一行不改。
// ⚠️ 探针 audit-fix-unit 的 polish8 源码级断言（?lattice=qing / latticeSegs_denglong(iw, ih, 3, 7) / 灯笼锦不吃随机流）改读本文件。
import { THREE, mergeGeometries } from '../vendor.js';
import { mulberry32 } from './00-config.js';
import { MAT } from './01-materials.js';
import { mesh, box, instancedBoxes } from './03-factory.js';

/* ── 窗棂格心 ──
   原来的芯仔只是等距的直棂网格（cols×rows 根通长条），那是"格栅"不是"格心"。
   苏式长窗/半窗的芯仔是有画样的：步步锦（矩形套叠、回纹收头）、冰裂纹（不规则冰裂）、
   万字纹（卍字连续）等。这里实现前两种 —— 它们最能拉开近景的信息量，
   而且都是**线段集合**，共用同一条"把线段变成实体木棂再合并成一个网格"的通路。

   ⚠️ 每根棂条是一次 geometry 合并，不是一次 draw call：最终每个窗芯仍只有 1 个网格
   （材质统一为木材），所以格心复杂度几乎不影响渲染开销，只影响 init 时的构建量。 */
function latticeSegs_bujunjin(w, h){                 // 步步锦
  /* 步步锦：矩形**层层内收的套叠**（这是"步步"的本义）。
     ⚠️ 上一版我做了三级收分（0/0.24/0.48），圈间太密、看着像一个厚框，
     用户直接否掉了。现在去掉第三圈，只留"外圈 + 明显内收的内圈"，
     再叠一个中心十字花 —— 这是江南长窗芯仔最常见的朴素做法。
     ⚠️ 相对坐标 (0,0)-(w,h)，由 buildLatticeMesh 统一平移到面板中心。 */
  const segs = [], T = 0.048;
  const ring = (t)=>{
    const iw = w*(1-2*t), ih = h*(1-2*t), x0 = w*t, y0 = h*t;
    segs.push({ x: w*0.5,  y: y0,     w: iw, h: T, r: 0 });
    segs.push({ x: w*0.5,  y: h - y0, w: iw, h: T, r: 0 });
    segs.push({ x: x0,     y: h*0.5,  w: ih, h: T, r: Math.PI/2 });
    segs.push({ x: w - x0, y: h*0.5,  w: ih, h: T, r: Math.PI/2 });
  };
  ring(0.00); ring(0.17);
  // 中心十字花（内圈之内）
  const cw = w*0.56, ch = h*0.56;
  segs.push({ x: w*0.5, y: h*0.5, w: cw, h: T, r: 0 });
  segs.push({ x: w*0.5, y: h*0.5, w: ch, h: T, r: Math.PI/2 });
  return segs;
}

/* 直棂：等距横竖棂条（最朴素的芯仔，用于次级窗与室内隔断） */
function latticeSegs_zhiLing(w, h, cols = 3, rows = 4){
  const segs = [], T = 0.05;
  for (let i = 1; i < cols; i++) segs.push({ x: (w/cols)*i, y: h*0.5, w: h, h: T, r: Math.PI/2 });
  for (let j = 1; j < rows; j++) segs.push({ x: w*0.5, y: (h/rows)*j, w: w, h: T, r: 0 });
  return segs;
}
function latticeSegs_iceCrack(w, h, seed = 11){      // 冰裂纹（递归切分 + 去重）
  const rnd = mulberry32(seed);
  const cells = [];
  (function rec(x, y, cw, ch, d){
    if (d >= 4 || (cw < 0.34 && ch < 0.34) || cells.length > 26){ cells.push({ x, y, w: cw, h: ch }); return; }
    if (rnd() < 0.5){ const t = 0.32 + rnd()*0.36, a = ch*t; rec(x, y, cw, a, d+1); rec(x, y+a, cw, ch-a, d+1); }
    else            { const t = 0.32 + rnd()*0.36, a = cw*t; rec(x, y, a, ch, d+1); rec(x+a, y, cw-a, ch, d+1); }
  })(0, 0, w, h, 0);
  const segs = [], seen = new Set();
  const push = (x, y, len, rot)=>{
    const k = rot.toFixed(0) + '|' + x.toFixed(3) + '|' + y.toFixed(3) + '|' + len.toFixed(3);
    if (seen.has(k)) return;                       // 相邻格子共享的边只留一条
    seen.add(k); segs.push({ x, y, w: len, h: 0.05, r: rot });
  };
  for (const c of cells){
    push(c.x + c.w/2, c.y,       c.w, 0);
    push(c.x + c.w/2, c.y + c.h, c.w, 0);
    push(c.x,         c.y + c.h/2, c.h, Math.PI/2);
    push(c.x + c.w,   c.y + c.h/2, c.h, Math.PI/2);
  }
  return segs;
}
/* ── 清代江南隔扇芯仔：宫式方格 + 中段"菱花/海棠"葵式花心带 ──
   大户人家隔扇最常见的一种：上下两段是规整的宫式方格，中间夹一条葵式花心带，
   每个花心 = 菱形 + 内十字 + 四出海棠尖。依据是用户提供的那张远香堂立面照片
   （整排落地长窗、宫式方格夹一条菱花花心带、下面裙板）—— 不做 100% 复刻，
   只要"做法与气味"对：宫式打底、葵式点睛、木色沉、窗纸透。
   坐标系：buildLatticeMesh 的原点在**芯区左上角**，y 向下。 */
function latticeSegs_qingStyle(w, h, cols = 2, rows = 3){
  const segs = [], T = 0.048;
  const seg2 = (x1, y1, x2, y2, th = T)=>{
    segs.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2,
                w: Math.hypot(x2 - x1, y2 - y1), h: th, r: Math.atan2(y2 - y1, x2 - x1) });
  };
  /* ⚠️ 第二版（用户第二张近景照片后作废）：原来做的是"细密宫式方格 + 一条大花心带"，
     花心占满带高、近看像徽标。照片里的真实做法是**横竖棂条分成方格、每格中央一枚小小的
     如意/海棠花心**（花心只有格子的三成左右），所以改成 cols×rows 的方格 + 逐格小花心。 */
  const cw = w / cols, ch = h / rows;
  for (let j = 0; j <= rows; j++) seg2(0, j * ch, w, j * ch, T * 1.15);   // 通长横棂
  for (let i = 0; i <= cols; i++) seg2(i * cw, 0, i * cw, h, T);         // 通长竖棂
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){
    const cx = (i + 0.5) * cw, cy = (j + 0.5) * ch;
    const R = Math.min(cw, ch) * 0.30;          // 花心只占格子三成
    const s = R * 0.44, t = R * 0.30, q = R * 0.32;
    // 削角小菱形＝如意/海棠花心的直线近似（四角各削一刀，八边形）
    const pts = [[-R, 0], [-s, -R + t], [s, -R + t], [R, 0], [s, R - t], [-s, R - t]];
    for (let k = 0; k < 6; k++){
      const A = pts[k], B = pts[(k + 1) % 6];
      seg2(cx + A[0], cy + A[1], cx + B[0], cy + B[1], T * 0.85);
    }
    seg2(cx - q, cy, cx + q, cy, T * 0.8); seg2(cx, cy - q, cx, cy + q, T * 0.8);   // 内十字
  }
  return segs;
}
/* ── 灯笼锦芯仔（2026-12-04 polish8 · 老黄"造景细节廉价"）──
   旧版宫式 3×5 + 每格一枚削角菱形，棂条 4.8cm 粗 ⇒ 近看是"粗木格 + 一排红嘴唇"（截图诊断）。
   苏州厅堂长窗最常见、也最"贵气"的是**灯笼锦**：每格内收一圈"灯笼框"，四边各一根短卡子
   连回格框，格角再压一枚小方卡子花 —— 棂条细（2.4~2.8cm）、层次密，远看是匀净的灰度纹理，
   近看才见做工。仍全部合并成一个网格（buildLatticeMesh），一樘仍是 1 个 draw call。
   逃生口 ?lattice=qing（退回旧宫式花心）。 */
export const LATTICE_STYLE = (typeof location !== 'undefined' && /[?&]lattice=qing(?:&|#|$)/.test(location.search || '')) ? 'qing' : 'denglong';
export function latticeSegs_denglong(w, h, cols = 3, rows = 6){
  const segs = [], T = 0.026;
  const seg2 = (x1, y1, x2, y2, th = T)=>{
    segs.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2,
                w: Math.hypot(x2 - x1, y2 - y1), h: th, r: Math.atan2(y2 - y1, x2 - x1) });
  };
  const cw = w / cols, ch = h / rows;
  for (let j = 0; j <= rows; j++) seg2(0, j * ch, w, j * ch, T * 1.1);
  for (let i = 0; i <= cols; i++) seg2(i * cw, 0, i * cw, h, T * 1.1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){
    const x0 = i * cw, y0 = j * ch, ix = cw * 0.24, iy = ch * 0.26;
    const L = x0 + ix, R = x0 + cw - ix, U = y0 + iy, D = y0 + ch - iy;
    seg2(L, U, R, U); seg2(L, D, R, D); seg2(L, U, L, D); seg2(R, U, R, D);       // 灯笼框
    const mx = x0 + cw / 2, my = y0 + ch / 2;
    seg2(mx, y0, mx, U, T * 0.9); seg2(mx, D, mx, y0 + ch, T * 0.9);             // 上下卡子
    seg2(x0, my, L, my, T * 0.9); seg2(R, my, x0 + cw, my, T * 0.9);             // 左右卡子
  }
  /* 格角卡子花：每个内部交点一枚小方块（实心短棂两根交叉，读作"花结"） */
  for (let j = 1; j < rows; j++) for (let i = 1; i < cols; i++){
    const cx = i * cw, cy = j * ch, k = Math.min(cw, ch) * 0.09;
    seg2(cx - k, cy, cx + k, cy, k * 1.4);
  }
  return segs;
}
/* 把线段集合变成"一个合并网格"。0/90° 直接用轴对齐盒子（省一次旋转），
   其余角度（菱花花心的 45° 斜棂）旋转后同样合进这一个网格 —— 所以芯仔再花
   也只是一个 draw call。 */
function buildLatticeMesh(segs, w, h, depth, mat, name = 'winLattice'){
  const geos = [];
  const nrm = new THREE.Matrix4().makeTranslation(-w/2, -h/2, 0);     // 芯区左上角为原点
  for (const s of segs){
    let g;
    if (s.r === 0)        g = box(Math.max(1e-3, s.w), Math.max(1e-3, s.h), depth);
    else if (s.r === Math.PI/2) g = box(Math.max(1e-3, s.h), Math.max(1e-3, s.w), depth);
    else { g = box(Math.max(1e-3, s.w), Math.max(1e-3, s.h), depth);
           g.applyMatrix4(new THREE.Matrix4().makeRotationZ(s.r)); }
    g.applyMatrix4(new THREE.Matrix4().makeTranslation(s.x, s.y, 0));
    geos.push(g);
  }
  if (!geos.length) return null;
  let merged = null;
  try { merged = mergeGeometries(geos, false); } catch (e){ merged = null; }
  if (!merged) return null;
  merged.applyMatrix4(nrm);
  return mesh(merged, mat, { name });
}

/* ── 小木作：栏杆 / 美人靠 / 雀替 / 挂落 ──
   这些是中式建筑里"信息密度最高"的一层：远看只是几道线，近看却全是细节。
   统一放在这里生成，构件数用 InstancedMesh 压住，不逐个建网格。 */

/* 靠椅栏杆（含美人靠）：立柱 + 上扶手 + 中枋 + 细棂条 + 靠背斜撑
   返回一个 Group；origin 在栏段中心、y=0 落在楼/台面上。 */
  // eslint-disable-next-line no-unused-vars -- 预留：栏杆/围栏段生成器，当前场景未调用
function makeRailing(len, { h = 1.05, back = true, postEvery = 1.6,
                            matPost = MAT.woodRed, matBar = MAT.wood } = {}){
  const g = new THREE.Group();
  // 立柱
  const posts = [];
  const n = Math.max(1, Math.round(len / postEvery));
  for (let i = 0; i <= n; i++) posts.push({ x: -len/2 + (len/n)*i, y: 0, z: 0, ry: 0 });
  const postInst = instancedBoxes(posts, matPost, [0.13, h + 0.12, 0.13]);
  if (postInst){ postInst.position.y = (h + 0.12)/2; g.add(postInst); }
  // 上扶手（寻杖）
  const hand = mesh(box(len, 0.11, 0.20), matPost, { name:'railingHand' });
  hand.position.y = h; g.add(hand);
  // 中枋
  const mid = mesh(box(len, 0.08, 0.13), matBar);
  mid.position.y = h * 0.46; g.add(mid);
  // 细棂条（竖向，间距 0.2）
  const bars = [];
  const nb = Math.max(2, Math.floor(len / 0.2));
  for (let i = 0; i <= nb; i++){
    const x = -len/2 + (len/nb)*i;
    if (posts.some(p => Math.abs(p.x - x) < 0.09)) continue;   // 与立柱重合的跳过
    bars.push({ x, y: h*0.24, z: 0, ry: 0 });
  }
  const barInst = instancedBoxes(bars, matBar, [0.045, h*0.50, 0.055]);
  if (barInst) g.add(barInst);
  // 靠背：向后倾斜的条板（美人靠的"靠"）
  if (back){
    const bh = 0.46, tilt = 0.22;
    const backBar = mesh(box(len, bh, 0.075), matBar, { name:'railingBack' });
    backBar.position.set(0, h + bh*0.45, -0.16);
    backBar.rotation.x = -tilt;
    g.add(backBar);
    // 斜撑
    const struts = [];
    for (let i = 0; i <= n; i++) struts.push({ x: -len/2 + (len/n)*i, y: h + 0.06, z: -0.09, ry: 0 });
    const stInst = instancedBoxes(struts, matBar, [0.07, 0.42, 0.07]);
    if (stInst){ stInst.rotation.x = -tilt; g.add(stInst); }
  }
  return g;
}

/* 雀替：柱与额枋交角处的托木，轮廓自上而下收分，是"梁柱交接"最直观的标志 */
export function makeQueTu(w = 0.78, h = 1.45, mat = MAT.woodRed){
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(w, 0);
  s.bezierCurveTo(w*0.72, h*0.34, w*0.44, h*0.70, 0, h);   // 内凹的软曲线
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -0.08);
  return mesh(geo, mat, { name:'queti' });
}

/* 挂落：檐枋下的花牙子 —— 通长细枋 + 等距垂牙 + 每间收头小立枋 */
export function makeGuaLuo(len, { depth = 0.34, mat = MAT.woodDark, step = 0.62 } = {}){
  const g = new THREE.Group();
  const beam = mesh(box(len, 0.16, 0.13), mat, { name:'gualuoBeam' });
  beam.position.y = 0; g.add(beam);
  const drops = [];
  const n = Math.max(1, Math.floor(len / step));
  for (let i = 0; i < n; i++) drops.push({ x: -len/2 + step*(i + 0.5), y: -depth/2 - 0.08, z: 0, ry: 0 });
  const di = instancedBoxes(drops, mat, [0.11, depth, 0.10]);
  if (di) g.add(di);
  return g;
}

/* 江南半窗：下部槛墙、窗芯糊纸、格心芯仔（芯仔约占七八成）
   形制参考《园冶》长窗/半窗、营造法原地坪窗 */
export function makeJiangnanWindow(w, h, pattern = 'bujunjin'){
  const g = new THREE.Group();
  const fr = 0.16, depth = 0.16;
  // 窗芯（浅色纸背，透光感）
  const inner = mesh(box(w - fr * 1.7, h - fr * 1.7, depth * 0.4), MAT.winPaper, { name:'winPaper' });
  inner.position.z = -0.03; g.add(inner);
  // 外框
  const top = mesh(box(w, fr, depth), MAT.woodDark); top.position.y =  h/2 - fr/2; g.add(top);
  const bot = mesh(box(w, fr, depth), MAT.woodDark); bot.position.y = -h/2 + fr/2; g.add(bot);
  const lf  = mesh(box(fr, h, depth), MAT.woodDark); lf.position.x = -w/2 + fr/2; g.add(lf);
  const rf  = mesh(box(fr, h, depth), MAT.woodDark); rf.position.x =  w/2 - fr/2; g.add(rf);
  // 格心（步步锦 / 冰裂纹），合并成单个网格
  const iw = w - fr * 1.7, ih = h - fr * 1.7;
  const segs = pattern === 'ice'  ? latticeSegs_iceCrack(iw, ih, 11)
             : pattern === 'zhi'  ? latticeSegs_zhiLing(iw, ih, 3, 4)
             :                      latticeSegs_bujunjin(iw, ih);
  const lat = buildLatticeMesh(segs, iw, ih, depth * 0.55, MAT.woodDark);
  if (lat){ lat.position.z = 0.02; g.add(lat); }
  // 窗台石
  const sill = mesh(box(w + 0.34, 0.11, depth + 0.2), MAT.stoneDark, { name:'winSill' });
  sill.position.y = -h/2 - 0.055; g.add(sill);
  return g;
}

/* 落地长窗（隔扇）：上段芯仔 + 中段夹堂板 + 下段裙板。
   这是苏州厅堂——尤其四面厅——正面的做法：长窗**从台基直达额枋**，一间一樘，下端是实心裙板。
   ⚠️ 关于"还原到什么程度"必须说清楚：网上只检索到书目与抓不到正文的页面，
   **远香堂芯仔的具体图案我没能证实**；这里依据的是苏州园林的通行做法 ——
   厅堂长窗用**宫式**（规整直棂方格）+ 夹堂板 + 裙板；葵式（冰裂/乱纹）用在游廊、亭子等次要位置。
   侧面的山墙窗仍保留半窗（那才是半窗本来该在的位置）。 */
export function makeChangChuang(w, h, cols = 5, rows = 4){
  const g = new THREE.Group();
  const fr = 0.17, depth = 0.15;
  const hPanel = h * 0.34, hMid = h * 0.06, hCore = h - hPanel - hMid;
  const yBot = -h / 2;
  const iw = w - fr * 1.7, ih = hCore - 0.05, yCore = yBot + hPanel + hMid + hCore / 2;
  /* 木色：用户给的两张远香堂照片里，隔扇是**枣红**（不是近黑褐）——
     所以整樘改用与柱子同色系的 woodRed，只留窗纸与石槛做对比。 */
  const ww = MAT.woodRed;
  const paper = mesh(box(iw, ih, depth * 0.35), MAT.winPaper, { name:'ccPaper' });
  paper.position.set(0, yCore, -0.03); g.add(paper);
  const panel = mesh(box(iw, hPanel - 0.05, depth * 0.55), ww, { name:'ccPanel' });
  panel.position.set(0, yBot + hPanel / 2, 0.01); g.add(panel);          // 下段裙板
  /* 裙板起线（polish8）：板面上压一圈细木线框（"绦环线"），平板 → 有做工的裙板。
     四根细条合并为一个网格（1 draw call / 樘）。 */
  {
    const bw = iw * 0.78, bh = (hPanel - 0.05) * 0.70, bt = 0.022, bz = depth * 0.30;
    const parts = [[0,  bh / 2, bw, bt], [0, -bh / 2, bw, bt], [-bw / 2, 0, bt, bh], [bw / 2, 0, bt, bh]].map(([x, y, a, b]) => {
      const gg = box(a, b, 0.02); gg.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, 0)); return gg; });
    let mg = null; try { mg = mergeGeometries(parts, false); } catch (e){ mg = null; }
    if (mg){ const bead = mesh(mg, ww, { name:'ccPanelBead' }); bead.position.set(0, yBot + hPanel / 2, 0.01 + bz); g.add(bead); }
  }
  const mid = mesh(box(iw, hMid, depth * 0.6), ww, { name:'ccMid' });
  mid.position.set(0, yBot + hPanel + hMid / 2, 0.01); g.add(mid);       // 中段夹堂板
  /* 上段芯仔：方格 + 每格中央一枚如意/海棠花心（清代江南隔扇做法，见 latticeSegs_qingStyle）
     ⚠️ 格数 2×3 → **3×5**（2026-09-27 远香堂高精化第 4 件·槅扇纹样密化）。
        原来每樘只有 6 格，芯仔高约 2.6m ⇒ 每格近 0.9m 见方，读作"六块大玻璃"，
        不是"槅扇"。真实江南厅堂隔扇的芯仔格数远多于此（常见 3~4 列 × 5~8 行），
        密格 + 逐格小花心才有"棂花"的层层退远感。
        取 3×5 而不是更密：① 逐格花心是**实例化前的合并几何**，格数 ×每格 7 根棂
        ⇒ 15 格 × 7 = 105 根/樂，仍是**一个 draw call**（buildLatticeMesh 全合并）；
        ② 再密会让花心小于棂条粗细，"密"变成糊；③ 保持"通长横棂 + 通长竖棂"的
        宫式骨架，不改成步步锦的短棂拼接（那会让骨架读不出来）。
        代价：格心 0.29m 见方，贴脸看仍是方格——但那正是"宫式槅扇"该有的读法。 */
  const segs = LATTICE_STYLE === 'qing' ? latticeSegs_qingStyle(iw, ih, 3, 5) : latticeSegs_denglong(iw, ih, 3, 7);
  const lat = buildLatticeMesh(segs, iw, ih, depth * 0.55, ww);
  if (lat){ lat.position.set(0, yCore, 0.02); g.add(lat); }
  const top = mesh(box(w, fr, depth), ww); top.position.y = h/2 - fr/2; g.add(top);
  const bot = mesh(box(w, fr, depth), ww); bot.position.y = -h/2 + fr/2; g.add(bot);
  const lf  = mesh(box(fr, h, depth), ww); lf.position.x = -w/2 + fr/2; g.add(lf);
  const rf  = mesh(box(fr, h, depth), ww); rf.position.x =  w/2 - fr/2; g.add(rf);
  const sl  = mesh(box(w + 0.1, 0.12, depth + 0.16), MAT.stoneDark, { name:'ccSill' });
  sl.position.y = -h/2 - 0.06; g.add(sl);                                // 下槛（贴地横木）
  return g;
}

/* 格扇门 / 长窗：木框 + 细棂条 + 不透明衬板（关闭状态，不透光穿视） */
export function makeLatticePanel(w, h, cols = 4, rows = 5, frameMat = MAT.woodDark, backing = MAT.latticeBack){
  const g = new THREE.Group();
  const t = 0.09;
  // 外框（原点在面板正中 —— 所有调用点都按居中放置）
  const fr = 0.16;
  const top = mesh(box(w, fr, t*1.6), frameMat); top.position.y =  h/2 - fr/2; g.add(top);
  const bot = mesh(box(w, fr, t*1.6), frameMat); bot.position.y = -h/2 + fr/2; g.add(bot);
  const lf  = mesh(box(fr, h, t*1.6), frameMat); lf.position.x = -w/2 + fr/2; g.add(lf);
  const rf  = mesh(box(fr, h, t*1.6), frameMat); rf.position.x =  w/2 - fr/2; g.add(rf);
  // 衬板（关着的门扇：纸/木板，不透）
  const back = mesh(new THREE.PlaneGeometry(w - fr*1.4, h - fr*1.4), backing, { cast:false, name:'backing' });
  back.position.z = -t*0.35; g.add(back);
  /* 芯仔：等距直棂 → **真正的格心**。
     原来这里只是 cols×rows 的通长直棂，也就是"格栅"，不是窗花 ——
     门扇与室内隔断全用它，所以近看"没有窗花"。
     现在改为：先随机挑一档直棂（保留细分感），再叠一圈内收的矩形套叠，
     门/隔断与窗子用同一套语汇。 */
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1,1,1);
  const iw2 = w - fr*1.5, ih2 = h - fr*1.5;
  const segs = latticeSegs_bujunjin(iw2, ih2);
  const lat = buildLatticeMesh(segs, iw2, ih2, t*0.9, frameMat, 'panelLattice');
  if (lat) g.add(lat);
  // 细直棂：作为格心的次级细分（数量随 cols/rows，保持各地窗棂疏密不同）
  const gv = box(0.038, ih2, t*0.7);
  const gh = box(iw2, 0.038, t*0.7);
  const iv = new THREE.InstancedMesh(gv, frameMat, Math.max(0, cols - 1));
  const ih = new THREE.InstancedMesh(gh, frameMat, Math.max(0, rows - 1));
  for (let i = 1; i < cols; i++){ p.set(-w/2 + (w/cols)*i, 0, 0); m.compose(p,q,s); iv.setMatrixAt(i-1, m); }
  for (let j = 1; j < rows; j++){ p.set(0, -h/2 + (h/rows)*j, 0); m.compose(p,q,s); ih.setMatrixAt(j-1, m); }
  iv.instanceMatrix.needsUpdate = ih.instanceMatrix.needsUpdate = true;
  iv.castShadow = ih.castShadow = true;
  g.add(iv, ih);
  return g;
}
