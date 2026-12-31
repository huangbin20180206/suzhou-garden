// 03-factory: from index.html inline 616..1300
// 2026-12-18 硬化批五：窗棂格心 + 小木作（原 L467–797）整簇搬到 src/03a-windows.js；这里只保留门面转出（import + export 同一批绑定），调用方零改动。
import { THREE, mergeGeometries } from '../vendor.js';
import { registry, TAU, bootMark } from './00-config.js';
import { MAT } from './01-materials.js';
/* ══════════════════════════════════════════════════════════════
   3 · 通用构件工厂
   ══════════════════════════════════════════════════════════════ */
export function mesh(geo, mat, { cast = true, receive = true, name } = {}){
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  if (name) m.name = name;
  registry.meshes++; registry.geos++;
  return m;
}
export const box = (w,h,d)=> new THREE.BoxGeometry(w,h,d);

/* 立柱（微收分） */
export function makeColumn(h, r = 0.24, mat = MAT.wood, seg = 10){
  const g = new THREE.CylinderGeometry(r*0.92, r, h, seg);
  return mesh(g, mat, { name:'column' });
}

/* 椽头 / 斗拱小方块 —— 用实例化批量生成 */
export function instancedBoxes(list, mat, size = [0.26,0.26,0.34]){
  if (!list.length) return null;
  const g = box(...size);
  const inst = new THREE.InstancedMesh(g, mat, list.length);
  inst.castShadow = true; inst.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
        p = new THREE.Vector3(), s = new THREE.Vector3(1,1,1);
  list.forEach((it, i)=>{
    p.set(it.x, it.y, it.z);
    q.setFromEuler(new THREE.Euler(0, it.ry || 0, 0));
    s.set(1, 1, it.sz || 1);
    m.compose(p, q, s); inst.setMatrixAt(i, m);
  });
  inst.instanceMatrix.needsUpdate = true;
  registry.meshes++; registry.geos++;
  return inst;
}

/* 圆形椽（飞椽/檐椽）—— 2026-09-27 远香堂高精化 D1。
   原来檐下椽子走 instancedBoxes，截面是 **0.18×0.18 的纯方块**（游廊/水榭也一样）。
   真实江南的檐椽是**圆截面**，椽头还沿圆周**斜削**一刀（"飞椽头"那种斜面）——
   方块椽在檐口一排读作"贴了排方块"，圆柱 + 斜削才读得出"一根根圆木顶出来"。
   ⚠️ **新函数、不改 instancedBoxes**：后者被檐檩/吊坠等共用，改它会波及游廊与水榭，
        而那些位置的方块是对的（垫块/短构件本来就不该是圆）。
   ⚠️ 斜削用手工顶点位移（把 +z 端（外端）的上半截面按 y 削掉 45° 的一刀），
      不用 Extrude/Shape —— 圆截面 + 一次斜切用 Lathe 不划算，而位移只有几个顶点。 */
export function makeRoundRafterGeo(r = 0.09, len = 1.3, seg = 8){
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
  /* 圆柱默认沿 y，转成沿 z（与方块椽的轴向一致，调用处的 ry 旋转语义不变）。 */
  g.rotateX(Math.PI / 2);
  /* 椽头斜削：外端（+z）朝上的那一侧切一刀。削掉的高度取半径的 55%，
     斜面跨 45° 纵向长度 —— 读作"圆木被斜切了一刀"，正是飞椽头的做法。
     ⚠️ 只动**外端那一圈**顶点（z > 0.55·len），内端与中段一字不改 ⇒ 椽身仍是完整圆柱。 */
  const p = g.attributes.position, cutZ = len * 0.55, drop = r * 0.55;
  for (let i = 0; i < p.count; i++){
    const z = p.getZ(i);
    if (z < cutZ) continue;
    const y = p.getY(i);
    if (y > 0) p.setY(i, y - drop * ((z - cutZ) / (len * 0.5 - cutZ) + 0.35));
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}
/* 圆形椽的实例化摆位（与 instancedBoxes 同一套 list 语义：x/y/z/ry/sz） */
export function instancedRoundRafters(list, mat, r = 0.09, len = 1.3, opt = {}){
  if (!list.length) return null;
  const inst = new THREE.InstancedMesh(makeRoundRafterGeo(r, len, opt.seg || 8), mat, list.length);
  inst.castShadow = opt.cast !== false; inst.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
        p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  list.forEach((it, i)=>{
    p.set(it.x, it.y, it.z);
    q.setFromEuler(new THREE.Euler(0, it.ry || 0, 0));
    s.set(1, 1, it.sz || 1);
    m.compose(p, q, s); inst.setMatrixAt(i, m);
  });
  inst.instanceMatrix.needsUpdate = true;
  registry.meshes++; registry.geos++;
  return inst;
}

/* 通用实例化：任意几何 + 摆位列表（支持 rx/ry/rz 与三轴缩放） */
export function instancedGeo(geo, list, mat, { cast = true, receive = true } = {}){
  if (!list.length) return null;
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  inst.castShadow = cast; inst.receiveShadow = receive;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
        p = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach((it, i)=>{
    p.set(it.x, it.y, it.z);
    q.setFromEuler(new THREE.Euler(it.rx || 0, it.ry || 0, it.rz || 0));
    s.set(it.sx || 1, it.sy || 1, it.sz || 1);
    m.compose(p, q, s); inst.setMatrixAt(i, m);
  });
  inst.instanceMatrix.needsUpdate = true;
  registry.meshes++; registry.geos++;
  return inst;
}

/* 带瓦垄波纹的板：给游廊这类直线坡屋面用。
   波纹只作用在顶面，沿局部 X 排列（= 垂直于走廊走向），与瓦垄实际走向一致 */
export function makeCorrugatedSlab(w, h, d, tileW = 0.36, amp = 0.05){
  const segW = Math.max(8, Math.round(w / (tileW / 4)));
  const geo = new THREE.BoxGeometry(w, h, d, segW, 1, 6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++){
    if (p.getY(i) <= 0) continue;                 // 只顶面起伏
    const x = p.getX(i);
    p.setY(i, p.getY(i) + amp * Math.abs(Math.sin(x * Math.PI / tileW)));
  }
  geo.computeVertexNormals();
  return geo;
}

/* 一攒斗拱：坐斗 → 十字拱 → 三升 → 向外挑出的昂。
   合并成单一 BufferGeometry，整排只占一次 instanced draw call。
   ⚠️ 原点放在**底部**（y 从 0 到 DOUGONG_H）：斗拱在真实结构里的作用就是
   「填满额枋顶面到屋面之间的净空」，所以每攒按自己的净空做 Y 向缩放，
   底坐落在额枋上、顶顶住屋面 —— 这样它不可能悬空。 */
export const DOUGONG_H = 0.43;
export function makeDougongGeo(){
  const parts = [];
  const put = (w, h, d, x, y, z)=>{ const gg = box(w, h, d); gg.translate(x, y, z); parts.push(gg); };
  put(0.44, 0.20, 0.44,  0.00, 0.10,  0.00);     // 坐斗（大斗）
  put(1.02, 0.12, 0.15,  0.00, 0.26,  0.00);     // 横拱（沿面宽）
  put(0.15, 0.12, 1.02,  0.00, 0.26,  0.00);     // 纵拱（沿进深）
  put(0.20, 0.11, 0.20, -0.46, 0.375, 0.00);     // 三升：拱端小斗
  put(0.20, 0.11, 0.20,  0.46, 0.375, 0.00);
  put(0.20, 0.11, 0.20,  0.00, 0.375, -0.46);
  put(0.20, 0.11, 0.20,  0.00, 0.375,  0.46);
  put(0.15, 0.12, 0.62,  0.00, 0.24,  0.40);     // 昂：向檐外挑
  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  return merged;
}

/* 中式屋顶：曲面举折（凹曲屋面）+ 翼角起翘 + 山花 + 脊饰
   以矩形平面参数化高度场生成四坡曲面，法线朝上，再叠加角部起翘 */
function addRoofSurfacePatches(group, W, D, L, profile, lift, corner, xHip, TS, tileAmp, tileW, hipFade, segX, mat, tRows){
  const makePatch = (rows, nCols, at, flip, name)=>{
    const pos = [], uvs = [], idx = [];
    for (let i = 0; i < rows.length; i++)
      for (let j = 0; j <= nCols; j++){
        const q = at(rows[i], j, nCols);
        pos.push(q[0], q[1], q[2]); uvs.push(q[3], q[4]);
      }
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < nCols; j++){
        const a = i * (nCols + 1) + j, b = a + 1, c = a + nCols + 1, e = c + 1;
        if (flip) idx.push(a, b, c,  b, e, c);
        else      idx.push(a, c, b,  b, c, e);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return mesh(g, mat, { name, cast:false });
  };

  /* 瓦垄截面（2026-09-27 远香堂高精化第 2 件）。
     原式 `Math.abs(Math.sin(x·π/tileW))` 是**对称**的：每个周期被 0 点均分、脊在 ±tileW/2。
     真实筒瓦的截面**不对称** —— 一垄由「半圆筒瓦头（高）」+「两片板瓦搭接（缓坡）」构成，
     读出来的感觉是"一侧圆凸、一侧平缓"，而不是"两边对称的波纹"。
     这里把它改成不对称的周期函数（u∈[0,1) 为该垄内的相位）：
       u ∈ [0, 0.5]  → 板瓦侧：从 0 平缓升到脊（smoothstep，避免折线感）
       u ∈ [0.5, 1)  → 筒瓦侧：从脊快速落到谷底，并略微多落一点（筒瓦头压过板瓦）
     峰值仍为 1 ⇒ 与 tileAmp 的量纲/观感不变，只是**波形**从对称变不对称。
     谷底额外下压 8% 制造"板瓦侧微凹"，这是"读得出搭接"的关键那一笔。 */
  const tileProfile = (u)=>{
    u = u - Math.floor(u);                       // 归一到 [0,1)
    if (u < 0.5){ const k = u / 0.5; return 0.92 * (k * k * (3 - 2 * k)); }
    const k = (u - 0.5) / 0.5;
    return 1.0 - 1.08 * (k * k * (3 - 2 * k));  // 谷底压到 -0.08（微凹）
  };
  // 主坡：行=举折折点（正脊→檐口），列在各自的半宽内均分 —— 半宽随垂脊外扩，列均匀 ⇒ 瓦垄间距恒定
  const mainAt = (sgn)=> (t, j, nCols)=>{
    const xh = xHip(t), z = sgn * t * D, x = ((j / nCols) * 2 - 1) * xh;
    const rip = tileAmp * tileProfile(x / tileW) * hipFade(xh - Math.abs(x));
    return [x, profile(t) + lift * corner(x, z) + rip, z, x * 0.34, z * 0.34];
  };
  group.add(makePatch(tRows, segX, mainAt(1),  false, 'roofMainS'));
  group.add(makePatch(tRows, segX, mainAt(-1), true,  'roofMainN'));

  // 撒头：每个 x 一行，行内 z 均分；沿 x 走同一条举折剖面
  const segV = Math.max(24, Math.min(160, Math.round(2 * D / 0.09)));
  const endRows = tRows.filter(t => t >= TS - 1e-9);
  const endAt = (sgn)=> (t, k, nCols)=>{
    const x = sgn * (L + (W - L) * (t - TS) / (1 - TS));
    const z = -t * D + 2 * t * D * (k / nCols);
    /* ⚠️ 撒头必须用**同一个** tileProfile：主坡换成不对称波形后，两坡若还用旧的
       |sin|，垂脊两侧的瓦垄形状就会对不上 —— 那是屋顶上最刺眼的一类破绽。 */
    const rip = tileAmp * tileProfile(z / tileW) * hipFade(t * D - Math.abs(z));
    return [x, profile(t) + lift * corner(x, z) + rip, z, x * 0.34, z * 0.34];
  };
  /* ⚠️ 撒头的绕序与主坡**相反**：撒头的行沿 +x、列沿 +z，用主坡那套绕序算出的法线朝下
     （法线 = 行向量 × 列向量 = x̂ × ẑ = −ŷ）；主坡是行沿 +z、列沿 +x → +ŷ。
     原来照抄了主坡的 flip，两片端坡法线都朝下：MAT.roof 是 DoubleSide，靠 gl_FrontFacing
     把光照"兜"回了正面（所以肉眼没炸），但 ① GTAO 的法线 pass 读到的仍是朝下的法线
     ② 积雪判据 upness = smoothstep(0.30,0.78, −0.9) = 0 → **端坡永远不积雪**。 */
  group.add(makePatch(endRows, segV, endAt(1),  true,  'roofEndE'));
  group.add(makePatch(endRows, segV, endAt(-1), false, 'roofEndW'));

}

function addRoofRidgeAndGable(group, hRidge, W, D, L, xHip, TS, zsG, ysG, profile, lift, corner){
  /* ③ 正脊 + 两端脊饰
     苏式厅堂正脊不用北方鸱吻 —— 鸱吻/龙吻脊属高等级做法（寺庙主殿、品官府第、家祠），
     园林厅堂习用「纹头脊」：两端以攀脊砌高、作钩子头，脊端翘起而形体低矮 */
  const ridge = mesh(box(2*L + 0.4, 0.36, 0.46), MAT.ridge, { name:'mainRidge' });
  ridge.position.set(0, hRidge + 0.1, 0);
  group.add(ridge);
  const ornS = hRidge / 3.0;                       // 脊饰随屋顶尺度缩放
  const wenShape = new THREE.Shape();
  wenShape.moveTo(-0.44, 0);
  wenShape.lineTo( 0.44, 0);
  wenShape.bezierCurveTo( 0.50, 0.22,  0.34, 0.46,  0.06, 0.50);   // 缓升到顶
  wenShape.bezierCurveTo(-0.16, 0.52, -0.36, 0.36, -0.44, 0.14);   // 钩子头回收
  wenShape.closePath();
  const wenGeo = new THREE.ExtrudeGeometry(wenShape, { depth: 0.34, bevelEnabled: false, curveSegments: 12 });
  wenGeo.translate(0, 0, -0.17);
  [-1, 1].forEach(sgn=>{
    const orn = mesh(wenGeo, MAT.ridge, { name:'wenTouJi' });
    orn.position.set(sgn * (L + 0.16), hRidge - 0.06, 0);
    orn.rotation.y = sgn > 0 ? 0 : Math.PI;
    orn.scale.setScalar(ornS);
    group.add(orn);
    const pan = mesh(box(0.9, 0.2, 0.46), MAT.ridge, { name:'panRidge' });   // 攀脊
    pan.position.set(sgn * (L - 0.3), hRidge + 0.24, 0);
    group.add(pan);
  });

  /* ④ 垂脊：正脊端 → 檐角（贴着高度场的脊线） */
  /* 歇山的垂脊**不从正脊端起**，而是从山花底角（x=±L, |z|=TS·D）起，
     沿"主坡与撒头交线"一直压到檐角 —— 这正好是两条坡面共享的那条折线。 */
  const hipRidge = (sx, sz)=>{
    const pts = [];
    const steps = 14;
    for (let i = 0; i <= steps; i++){
      const t = TS + (1 - TS) * (i / steps);
      const x = sx * xHip(t);
      const z = sz * (D * t);
      pts.push(new THREE.Vector3(x, profile(t) + lift * corner(x, z) + 0.14, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return mesh(new THREE.TubeGeometry(curve, 14, 0.1, 5, false), MAT.ridge, { name:'hipRidge' });
  };
  group.add(hipRidge(-1,-1), hipRidge(1,-1), hipRidge(-1,1), hipRidge(1,1));

  /* ⑤ 竖直山花面 + 博风板 —— 这一次有真拓扑可依附。
     ⚠️ 这里失败过两次：当时 x=±L 处曲面沿 x 是平的，硬塞一块"下缘=heightAt(L,z)、
     上缘=正脊标高"的板，从上看就是两块平铺在瓦面上的褐板（用户："屋顶出现莫名其妙的线和框"）。
     现在的拓扑在 x=±L **天然断开**：主坡(|x|≤L)止于此、撒头(|x|>L)从这里外扩，
     落差 = profile(|z|/D) − profile(TS)，山花面就是封住这段落差的竖直面，
     博风板压在它的上边缘。依附关系是几何自带的，不再靠"算出来的贴合"。 */
  const gsN = 24;
  [[1, false], [-1, true]].forEach(([sgn, flip])=>{
    // —— 竖直山花面（白粉，与山墙同色）——
    const gp = [], gu = [], gi = [];
    for (let i = 0; i <= gsN; i++){
      const z = -zsG + 2 * zsG * (i / gsN);
      const c = lift * corner(sgn * L, z);
      gp.push(sgn * L, ysG + c, z);                          gu.push(i / gsN, 0);
      gp.push(sgn * L, profile(Math.abs(z) / D) + c, z);     gu.push(i / gsN, 1);
    }
    for (let i = 0; i < gsN; i++){
      const a = i * 2, b = a + 1, c2 = a + 2, d = a + 3;
      if (flip) gi.push(a, c2, b,  b, c2, d); else gi.push(a, b, c2,  b, d, c2);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2));
    gg.setIndex(gi); gg.computeVertexNormals();
    group.add(mesh(gg, MAT.wall, { name:'roofGable', cast:false }));

    // —— 博风板：沿山花上边缘的木封檐板（悬出屋面 0.12、压住山花上沿 0.26）——
    const bp = [], bi = [];
    for (let i = 0; i <= gsN; i++){
      const z = -zsG + 2 * zsG * (i / gsN);
      const yT = profile(Math.abs(z) / D) + lift * corner(sgn * L, z);
      const xi = sgn * (L - 0.03), xo = sgn * (L + 0.12);
      bp.push(xi, yT - 0.26, z,  xo, yT - 0.26, z,  xo, yT + 0.10, z,  xi, yT + 0.10, z);
    }
    for (let i = 0; i < gsN; i++){
      const r0 = i * 4, r1 = (i + 1) * 4;
      for (let k = 0; k < 4; k++){
        const a = r0 + k, b = r0 + ((k + 1) % 4), c = r1 + k, d = r1 + ((k + 1) % 4);
        bi.push(a, b, c,  b, d, c);
      }
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    bg.setIndex(bi); bg.computeVertexNormals();
    group.add(mesh(bg, MAT.gableBoard, { name:'roofBarge', cast:false }));
  });

}

function addRoofEaveTiles(group, W, D, tileW, tileAmp, heightAt){
  /* ⑥ 檐口瓦当（筒瓦端头圆盘，实例化） */
  {
    const spacing = tileW;              // 与瓦垄同间距，瓦当才落在垄头上
    const list = [];
    const addRow = (p0, p1)=>{
      const dx = p1.x - p0.x, dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      const n = Math.max(1, Math.round(len / spacing));
      const nx = -dz / len, nz = dx / len;          // 水平外法线
      const ry = Math.atan2(nx, nz);
      for (let i = 0; i < n; i++){
        const t = (i + 0.5) / n;
        const x = p0.x + dx * t, z = p0.z + dz * t;
        list.push({ x, y: heightAt(x, z) - 0.035 + tileAmp * 0.75, z, ry });
        if (i < n - 1){                              // 两枚瓦当之间的滴水（板瓦端头）
          const t2 = (i + 1) / n, x2 = p0.x + dx * t2, z2 = p0.z + dz * t2;
          drips.push({ x: x2 + nx * 0.02, y: heightAt(x2, z2) - 0.035 + tileAmp * 0.2, z: z2 + nz * 0.02, ry });
        }
      }
    };
    const drips = [];
    addRow({x:-W, z: D}, {x: W, z: D});
    addRow({x: W, z: D}, {x: W, z:-D});
    addRow({x: W, z:-D}, {x:-W, z:-D});
    addRow({x:-W, z:-D}, {x:-W, z: D});
    /* ⚠️ 半径 0.078 → **0.105**（2026-09-27，远香堂高精化第一件）。
       原值是按"嵌在封边里、只露一点弧顶"取的，量下来**瓦当 : 垄距 = 0.078 : 0.36 ≈ 1 : 4.6**，
       而真实筒瓦的瓦当直径约 0.16~0.20m、垄距 0.30~0.36m ⇒ 真实比例约 **1 : 2**。
       也就是说原来的瓦当小了将近一半，檐口特写机位下每个只有几个像素 ——
       **"存在但看不见"等于没有**：功能（筒瓦端头）在，工艺读不出来。
       0.105 ⇒ 比例 1 : 3.4，落在真实区间内且不过分；同一排 206 个实例，
       三角面增量 = 206 × 10 段 × 2 面 ≈ 4k（全场景 3.0M 的 0.14%，可忽略）。
       配套把落点从"檐口线下 0.07"提到"线下 0.035"（见上），让圆头真的露在封边之外。 */
    /* polish8：素圆柱 → **有纹的瓦当**（外沿凸棱 + 内圈凹地 + 中心乳钉），回转体一次成型。
       旧版是一枚平头圆柱，近景读作"一排黑球"（截图诊断），是檐口"廉价感"的主因。
       侧面 14 段（旧 10 段）；206 枚 × ~200 面 ≈ 4 万面，仍是一个 InstancedMesh。逃生口 ?eavetile=plain。 */
    const PLAIN = typeof location !== 'undefined' && /[?&]eavetile=plain(?:&|#|$)/.test(location.search || '');
    const tg = PLAIN ? new THREE.CylinderGeometry(0.105, 0.105, 0.1, 10) : new THREE.LatheGeometry([   // 自下而上（轴心底 → 外沿 → 正面纹样 → 乳钉），法线朝外
      new THREE.Vector2(0.0, -0.05),
      new THREE.Vector2(0.105, -0.05),
      new THREE.Vector2(0.105, 0.050),
      new THREE.Vector2(0.100, 0.060),
      new THREE.Vector2(0.088, 0.060),
      new THREE.Vector2(0.082, 0.050),
      new THREE.Vector2(0.074, 0.044),
      new THREE.Vector2(0.034, 0.048),
      new THREE.Vector2(0.026, 0.064),
      new THREE.Vector2(0.0, 0.066)], 14);
    const inst = new THREE.InstancedMesh(tg, MAT.ridge, list.length);
    /* polish9 复核：起个名字，合批台账按它认瓦当（LatheGeometry 的 parameters 里没有 radiusTop，
       smoke 那三条檐口门禁原本按 0.105 认，换几何后当场"没找到瓦当"）。 */
    inst.name = 'eaveCap';
    inst.castShadow = false;
    const qA = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), Math.PI/2);
    const qB = new THREE.Quaternion();
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1,1,1);
    list.forEach((it, i)=>{
      p.set(it.x, it.y, it.z);
      qB.setFromAxisAngle(new THREE.Vector3(0,1,0), it.ry);
      q.copy(qB).multiply(qA);
      m.compose(p, q, s); inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    /* 滴水（polish8）：板瓦端头下垂的如意形舌片，夹在两枚瓦当之间 —— 江南檐口"一圆一尖"
       的节奏就是这两样交替出来的。一个 ExtrudeGeometry 实例化，薄 0.02m。 */
    if (!PLAIN && drips.length){
      const sh = new THREE.Shape();
      sh.moveTo(-0.11, 0); sh.lineTo(0.11, 0);
      sh.quadraticCurveTo(0.10, -0.06, 0.045, -0.085);
      sh.quadraticCurveTo(0.012, -0.095, 0, -0.13);
      sh.quadraticCurveTo(-0.012, -0.095, -0.045, -0.085);
      sh.quadraticCurveTo(-0.10, -0.06, -0.11, 0);
      const dg = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false, curveSegments: 4 });
      const dInst = new THREE.InstancedMesh(dg, MAT.ridge, drips.length);
      dInst.castShadow = false; dInst.name = 'eaveDrip';
      drips.forEach((it, i)=>{
        p.set(it.x, it.y, it.z);
        q.setFromAxisAngle(new THREE.Vector3(0,1,0), it.ry);
        m.compose(p, q, s); dInst.setMatrixAt(i, m);
      });
      dInst.instanceMatrix.needsUpdate = true;
      group.add(dInst);
    }
  }

}

export function makeChineseRoof({ w, d, hRidge, ridgeLen, lift = 1.5,
                           segX = 200, segZ = 120, mat = MAT.roof,
                           tileW = 0.36, tileAmp = 0.055 }){
  const W = w / 2, D = d / 2;
  const L = Math.max(0.8, Math.min(ridgeLen / 2, W - 0.8));
  const group = new THREE.Group();

  /* ── 举折剖面 ──
     中式屋面不是一条幂曲线，而是按檩位分段、逐段加陡的折线（举架：檐口最缓、近脊最陡）。
     这里用四条折线段代替原来的 (1-t)^1.55：形状几乎一样，但"分片"是真的 ——
     折点落在各檩位上，与下面的分片拓扑一致。
     P_T 是从正脊量起的归一化进深，P_H 是同位置的高度比例（0=正脊、1=檐口）。 */
  const P_T = [0, 0.25, 0.50, 0.75, 1.00];
  const P_H = [1, 0.67241, 0.39655, 0.17241, 0];
  const profile = (t)=>{
    t = Math.max(0, Math.min(1, t));
    for (let i = 0; i < P_T.length - 1; i++){
      if (t <= P_T[i + 1]){
        const k = (t - P_T[i]) / (P_T[i + 1] - P_T[i]);
        return hRidge * (P_H[i] + (P_H[i + 1] - P_H[i]) * k);
      }
    }
    return 0;
  };
  /* 歇山拓扑：正脊只到 x=±L；端坡（撒头）**不到脊** —— 它在 x=±L 处断开，
     断口由竖直山花面封住（见 ⑤）。TS 是山花底的相对位置（0.5 = 正脊到檐口的一半）。
       · 主坡：高度只随进深 z 变（沿 x 是一整片柱面）→ 平整的大坡。
       · 撒头：高度只随 x 变，沿 x 也走同一条举折 → 与主坡在垂脊处**逐点同高**。 */
  const TS = 0.5, zsG = TS * D, ysG = profile(TS);
  const xHip = (t)=> t <= TS ? L : L + (W - L) * (t - TS) / (1 - TS);
  const corner = (x, z)=> Math.pow(Math.min(1, Math.abs(x) / W) * Math.min(1, Math.abs(z) / D), 1.7);
  const heightAt = (x, z)=>{
    const ax = Math.abs(x), az = Math.abs(z), tz = Math.min(1, az / D);
    const t = ax <= xHip(tz) ? tz
            : TS + (1 - TS) * Math.min(1, (ax - L) / Math.max(0.001, W - L));
    return profile(t) + lift * corner(x, z);      // 后一项 = 角部起翘
  };

  /* ① 屋面：**按举折分片的真拓扑** —— 主坡（正脊两侧）+ 撒头（两端坡）+ 竖直山花面。
     主坡与撒头在垂脊处共用同一组 t 采样（tRows 里保证有一行正好落在 TS），
     所以两者的边界**逐点重合**，垂脊正好压在那条接缝上，不会漏光。
     瓦垄仍是同一张网格的顶点位移（零额外 draw call）：主坡随 x、撒头随 z，垄向与真实铺瓦一致。
     靠近垂脊 0.28m 内把波纹收到 0 —— 瓦在这里本来就要裁齐，也让接缝两侧同高。 */
  const tRows = [];
  for (let i = 0; i <= segZ; i++) tRows.push(i / segZ);
  if (!tRows.some(t => Math.abs(t - TS) < 1e-9)){ tRows.push(TS); tRows.sort((a, b)=> a - b); }
  const hipFade = (d)=>{ const q = Math.max(0, Math.min(1, d / 0.28)); return q * q * (3 - 2 * q); };

  addRoofSurfacePatches(group, W, D, L, profile, lift, corner, xHip, TS, tileAmp, tileW, hipFade, segX, mat, tRows);

  /* ② 檐口封边（滴水瓦口）：沿四周向下拉一圈，让屋顶有厚度、不再"透视" */
  const fasciaH = 0.38, N = 18;
  const fv = [], fi = [];
  const addStrip = (p1, p2)=>{
    const y1 = heightAt(p1.x, p1.z), y2 = heightAt(p2.x, p2.z);
    const b = fv.length / 3;
    fv.push(p1.x, y1, p1.z,  p2.x, y2, p2.z,  p2.x, y2 - fasciaH, p2.z,  p1.x, y1 - fasciaH, p1.z);
    fi.push(b, b+2, b+1,  b, b+3, b+2);
  };
  for (let s = 0; s < N; s++){
    const t0 = s / N, t1 = (s + 1) / N;
    const x0 = -W + 2*W*t0, x1 = -W + 2*W*t1;
    const z0 = -D + 2*D*t0, z1 = -D + 2*D*t1;
    addStrip({x:x0, z: D}, {x:x1, z: D});
    addStrip({x:x1, z:-D}, {x:x0, z:-D});
    addStrip({x:-W, z:z1}, {x:-W, z:z0});
    addStrip({x: W, z:z0}, {x: W, z:z1});
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fv, 3));
  fGeo.setIndex(fi);
  fGeo.computeVertexNormals();
  group.add(mesh(fGeo, mat, { name:'eaveFascia' }));

  addRoofRidgeAndGable(group, hRidge, W, D, L, xHip, TS, zsG, ysG, profile, lift, corner);

  addRoofEaveTiles(group, W, D, tileW, tileAmp, heightAt);

  // 把屋面高度场导出：檐椽/斗拱/挂落等檐下构件必须贴着它定位，
  // 否则翼角起翘（本屋顶 lift=1.15）会把檐口抬高近 1 米，而固定高度的构件就会在四角悬空。
  group.userData.heightAt = heightAt;

  return group;
}
export function makeCeiling(w, d, y, mat = MAT.woodDark){
  const m = mesh(new THREE.PlaneGeometry(w, d), mat, { cast:false, name:'ceiling' });
  m.rotation.x = Math.PI / 2;        // 法线朝下
  m.position.y = y;
  return m;
}

import { makeQueTu, makeGuaLuo, makeJiangnanWindow, makeChangChuang, makeLatticePanel, LATTICE_STYLE } from './03a-windows.js';
export { makeQueTu, makeGuaLuo, makeJiangnanWindow, makeChangChuang, makeLatticePanel, LATTICE_STYLE };   // 硬化批五：窗棂 + 小木作已搬去 03a-windows.js；导出的是同一批绑定（门面约束：import 后 export，不写 export ... from）

/* 带孔洞的墙体：一次挤出成型（真镂空） */
export function makeWallRun({ len, h, t, holes = [] }){
  const shape = new THREE.Shape();
  shape.moveTo(-len/2, 0);
  shape.lineTo( len/2, 0);
  shape.lineTo( len/2, h);
  shape.lineTo(-len/2, h);
  shape.closePath();

  for (const hd of holes){
    const p = new THREE.Path();
    if (hd.type === 'circle'){
      /* ⚠️ 月洞门是**能走人的整圆洞**，不是上半圆漏窗。
         原来只 absarc 了 π→0（上半圆）再沿弦线闭合：洞口下沿停在 y = r+0.22 = 1.84，
         下面 1.8 米是**一整堵实墙** —— 人过不去，而墙外还摆着"下沉门槛石阶"。
         圆心抬到 r+0.22 是为了让洞口下沿与 0.22 高的门槛石齐平，形状改成整圆。 */
      const { x, r } = hd, cy = hd.cy ?? r + 0.22;
      p.absarc(x, cy, r, 0, TAU, false);
    } else {                                          // 多边形漏窗
      const { x, y, r, n = 8, rot = 0 } = hd;
      for (let i = 0; i <= n; i++){
        const a = rot + (i/n) * TAU;
        const px = x + Math.cos(a)*r, py = y + Math.sin(a)*r;
        i === 0 ? p.moveTo(px, py) : p.lineTo(px, py);
      }
      p.closePath();
    }
    shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth:t, bevelEnabled:false, curveSegments:14 });
  geo.translate(0, 0, -t/2);
  return mesh(geo, MAT.wall, { name:'wall' });
}

/* 墙顶小青瓦披檐（人字坡）
   ⚠️ 2026-10-19（老黄截图："围墙的屋檐和墙体之间有个巨大的缝隙，是真实建筑还是 bug？"）：
   是 bug —— 墙体挤出到 h（4.5m），而坡板中心放在 h+0.30、坡板竖向半高约 0.18
   ⇒ 坡板**底面在 4.62m**，与墙顶之间留了一条 **12cm 的通缝**（从外面低机位看，
   缝隙里能透出园内的屋顶/天空，像整圈檐口浮在墙上方）。
   清代《营造法原》的粉墙墙帽是**直接坐在墙顶**的（下面最多一层瓦条/砂浆），
   没有通缝。这里把坡板与脊条整体下移 0.13m：坡板底面 4.49m（压进墙顶 1cm），
   脊条底面 4.79m、与坡板顶面 4.67m 搭接 —— 从任何角度看都是"瓦顶扣在墙上"。 */
export function makeWallCap(len, t, y){
  const g = new THREE.Group();
  const half = t/2 + 0.24;
  [-1, 1].forEach(sgn=>{
    const slope = mesh(box(len, 0.14, half*1.06), MAT.wallCap, { name:'wallCap' });
    slope.position.set(0, y + 0.17, sgn*half*0.5);
    /* ⚠️ 符号反了：-sgn 让两块坡板**朝外翘**，横断面成"凹"（中间汇水）、
       脊条浮在凹谷上方。正号才是中间高、两侧低的人字披檐。 */
    slope.rotation.x = sgn * 0.42;
    g.add(slope);
  });
  const ridge = mesh(box(len, 0.2, 0.2), MAT.ridge);
  ridge.position.y = y + 0.39; g.add(ridge);
  return g;
}

/* 批次六：古典单孔拱桥石作几何（抱鼓石浮雕与落地须弥座 / 望柱基座与收颈 / 莲花望柱头 / 寻杖开光栏板 / 梯形锁石）。
   全部纯几何零随机，合并时保留各部件原始法线（不二次重算，以免车削曲面与硬棱方座互相抹平）。 */
export function mergeIndexedParts(parts){
  const norm = parts.map(raw => {
    const g = raw.index ? raw : raw.toNonIndexed();
    const keep = new THREE.BufferGeometry();
    keep.setAttribute('position', g.attributes.position);
    keep.setAttribute('normal', g.attributes.normal);
    keep.setAttribute('uv', g.attributes.uv || new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (g.index) keep.setIndex(g.index);
    return keep;
  });
  const merged = mergeGeometries(norm, false);
  norm.forEach(g => g.dispose());
  parts.forEach(g => g.dispose());
  return merged;
}
export function latheProfile(pts, seg){
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}
export function makeDrumStoneGeo(seg = 28){
  /* 对称双面同心浮雕鼓身（底极→外缘→顶极，确保 Lathe 法线朝外），绕 X 转 90° 后鼓面朝 ±Z */
  const drum = latheProfile([
    [0.000, -0.158], [0.065, -0.154], [0.115, -0.142], [0.145, -0.122],
    [0.165, -0.136], [0.225, -0.136], [0.242, -0.118], [0.268, -0.118],
    [0.280, -0.140], [0.300, -0.140], [0.320, -0.124],
    [0.320,  0.124], [0.300,  0.140], [0.280,  0.140],
    [0.268,  0.118], [0.242,  0.118], [0.225,  0.136], [0.165,  0.136],
    [0.145,  0.122], [0.115,  0.142], [0.065,  0.154], [0.000,  0.158],
  ], seg);
  drum.rotateX(Math.PI / 2);
  const plinth = box(0.62, 0.085, 0.32); plinth.translate(0, -0.2475, 0);
  const collar = box(0.50, 0.085, 0.27); collar.translate(0, -0.175, 0);
  return mergeIndexedParts([drum, plinth, collar]);
}
export function makeBalusterPostGeo(seg = 16){
  return latheProfile([
    [0.000, -0.410], [0.178, -0.410], [0.178, -0.350], [0.156, -0.320], [0.148, -0.300],
    [0.128,  0.350], [0.142,  0.365], [0.142,  0.395], [0.122,  0.410], [0.000,  0.410],
  ], seg);
}
export function makeBalusterFinialGeo(seg = 16){
  return latheProfile([
    [0.000, -0.070], [0.148, -0.070], [0.148, -0.040], [0.114, -0.010],
    [0.168,  0.025], [0.174,  0.055], [0.156,  0.095], [0.120,  0.138],
    [0.068,  0.176], [0.026,  0.194], [0.000,  0.200],
  ], seg);
}
export function makeBridgeRailGeo(len){
  const bot = box(len, 0.065, 0.145); bot.translate(0, -0.1775, 0);
  const core = box(len, 0.265, 0.095); core.translate(0, -0.0125, 0);
  const tablet = box(len * 0.66, 0.16, 0.125); tablet.translate(0, -0.0125, 0);
  const top = box(len * 1.01, 0.09, 0.175); top.translate(0, 0.165, 0);
  return mergeIndexedParts([bot, core, tablet, top]);
}
export function makeKeystoneGeo(){
  const low = box(0.22, 0.18, 0.18); low.translate(0, -0.11, 0);
  const mid = box(0.28, 0.15, 0.20); mid.translate(0, 0.055, 0);
  const cap = box(0.32, 0.07, 0.22); cap.translate(0, 0.165, 0);
  return mergeIndexedParts([low, mid, cap]);
}
export function makeArchBandGeo(hr){
  /* 双线券脸眉石：外主圆弧眉線 + 内收细线 + 两端券脚石座（Z 对称，桥两侧可直接复用） */
  const outer = new THREE.TorusGeometry(hr + 0.025, 0.068, 14, 44, Math.PI);
  const inner = new THREE.TorusGeometry(hr - 0.032, 0.032, 10, 40, Math.PI);
  const capL = box(0.19, 0.14, 0.16); capL.translate(-(hr + 0.02), 0.06, 0);
  const capR = box(0.19, 0.14, 0.16); capR.translate(hr + 0.02, 0.06, 0);
  return mergeIndexedParts([outer, inner, capL, capR]);
}

bootMark('§3 构件工厂');