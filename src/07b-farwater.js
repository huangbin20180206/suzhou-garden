// 07b-farwater.js — 远山飞瀑 + 一水如带 + 帆影扁舟（2026-12-11 · polish19 · 老黄）。
//
// 老黄："在背景的远山中选一座比较显眼的，设计一条瀑布；结合群山环绕，再设计一条蜿蜒的河流，瀑布最后要
//   汇入河流中，瀑布和河流要有动态的效果；河流上再几艘大小不一的商船和扁舟。" 定调：都是远景，和群山一样**写意**。
//
// ── 构图（全在园墙外、地面网格之外，和四层远山同属"留白层"）──
//   · 主峰：在近层远山（78m，实际半径 70~86）前单立一张"双峰夹一瀑"的山卡（r 66，整张在近层之前，方位见 PEAK.az，落在开机机位画面中线偏右），
//     比近层略高（≈21m）——"比较显眼的那座"是专门画的，不从随机卡片里挑（随机卡形状不可控，也不能改它的随机流）。
//     材质直接用 MAT.distantNear（同一张材质：同样的山脚溶雾、同样跟天光压暗）。
//   · 飞瀑：两峰之间的垭口落下，一道白练，下端在山脚化成一团水雾。纵向流纹 + 雾团翻涌（shader 时间动画）。
//   · 河：上游从西边山后流出，在近层远山前（r 55~62）横过画面，到瀑底与飞瀑汇合（"肘弯"），汇后变宽，
//     向东拐进山后。两端溶进雾里。全程在地面网格之外（z < −41 或 x > 54），不与地形相交。
//     水面是一条贴近 y=0 的平带：泛天光的银灰 + 顺流移动的碎光（写意的"一水如带"，不画岸、不做倒影）。
//   · 船：两艘帆船（大 9m / 小 6m，褐帆）、两叶扁舟（3m，一舟一蓑笠人影），各自不同速度顺水/逆水缓行，
//     到河两端在雾里淡出、再从另一端淡入。全是剪影级几何（远处只读"形"）。
//
// ── 约束 ──
//   · 零随机：几何全是解析函数 + 常量，不碰全局 rnd()/rr()（布局指纹不漂）。
//   · 明暗跟天光：远山是不吃光的 MeshBasic/Shader，靠 12-env 每帧把 MAT.distantNear.color 乘 hillAmb。
//     这里**直接读那个比例**（color / baseColor），瀑布、河、船同步压暗 —— 夜里不会在山上发亮。
//   · 透明、不写深度、不投影，和远山卡片同一套（见 07-ground makeDistantHills 的 renderOrder 长注）。
//   · 逃生口：?farwater=0 整层不建；?boats=0 只去船。
import { THREE } from '../vendor.js';
import { CFG } from './00-config.js';
import { MAT } from './01-materials.js';

const QS = (() => { try { return location.search || ''; } catch { return ''; } })();
export const FARWATER_ON = !/[?&]farwater=0\b/.test(QS);
const BOATS_ON = FARWATER_ON && !/[?&]boats=0\b/.test(QS);
const SPUR_ON = FARWATER_ON && !/[?&]spur=0\b/.test(QS);

/* 主峰：方位 az（弧度，x = cos·r，z = sin·r），宽 W、高 H。垭口（瀑布口）在卡片局部 t = PEAK.col。 */
/* r 66 → 76（W/H 同比放大，屏上大小不变）：r=66 时河沿峰脚只在卡片前 1~2.6m，河宽 14~23m ⇒ 对岸半条河其实在
   卡片**后面**，而峰卡不写深度 ⇒ 河与船直接画在山脚上（Kyle 2026-12-11 指出遮挡存疑，量出来属实）。
   挪到 76 后整条河（含两岸）都在峰前 ≥1.3m（probe 见 CHANGELOG polish19b），仍在近层远山（78m）之前。 */
export const PEAK = Object.freeze({ az: -1.06, r: 76.0, W: 48, H: 17, col: 0.50 });
/* 河道中线（世界 x,z）：起点 = 瀑底（由 PEAK 推出，见 riverPts），其后的控制点都在地面网格（x ±52 / z ±39.5）之外。 */
const RIVER_TAIL = [[40, -52], [48, -47], [56, -42], [61, -33], [63, -22], [64, -10]];
const RIVER_HEAD = [[18, -58.5], [4, -55.5], [-12, -59], [-28, -54], [-46, -59]];
/* 河面抬到高度雾上沿（HFOG.uTop 2.6m）之上：贴地的河整条泡在高度雾里，60~100m 积分下来被刷成白（p19f 红河实拍：
   几何在、位置对，换回水色就看不见）。抬到 2.9m 后视线只在近处穿过雾层，河按大气透视上色，和主峰同一个浓淡。
   园墙会挡住人眼高度的视线 —— 远水本就是登高才见的景。 */
const RIVER_Y = 2.9;

const _fwU = { t: { value: 0 }, amb: { value: 1 } };   // 三张材质共用的时间 / 天光
let _boats = null, _boatMats = null, _curve = null, _len = 1;

function peakBase(){
  const c = Math.cos(PEAK.az), s = Math.sin(PEAK.az);
  return { x: c * PEAK.r, z: s * PEAK.r, c, s };
}
/* 卡片局部 x（沿卡宽，朝向原点时"右手"为 +x）→ 世界 xz。卡片 lookAt 原点 ⇒ 局部 +z 指向原点，
   局部 +x = 世界 (−sin, cos) 方向（右手系：x = y × z，y 朝上、z 指向原点 (−c,−s)）。 */
function cardToWorld(lx, lz){
  const b = peakBase();
  const zx = -b.c, zz = -b.s;            // 局部 +z（指向原点）
  const xx = zz, xz = -zx;               // 局部 +x = 上(0,1,0) × z = (−s, 0, c)（three 的 lookAt：x = up × z）
  return { x: b.x + xx * lx + zx * lz, z: b.z + xz * lx + zz * lz };
}

function ridgeAt(t){
  const env = Math.pow(Math.sin(Math.PI * t), 0.45);
  /* 两主峰圆润（宽 0.15~0.17，与随机卡同一种高斯峰写法），中间垭口约为峰高的六成 —— 瀑布口 */
  const lobes = [[0.38, 0.17, 1.0], [0.62, 0.15, 0.85], [0.15, 0.14, 0.45], [0.85, 0.13, 0.40]];
  let r = 0.15;
  for (const [c, w, h] of lobes){ const q = (t - c) / w; r += h * Math.exp(-q * q * 2.2); }
  return PEAK.H * env * Math.min(1.12, r);
}

function makePeak(){
  const { W } = PEAK;
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2, 0);
  const n = 48;
  for (let k = 0; k <= n; k++){ const t = k / n; sh.lineTo(-W / 2 + W * t, ridgeAt(t)); }
  sh.lineTo(W / 2, 0); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh);
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
  let maxY = 1e-4;
  for (let j = 0; j < pos.count; j++) maxY = Math.max(maxY, pos.getY(j));
  for (let j = 0; j < pos.count; j++){ uv[j * 2] = (pos.getX(j) + W / 2) / W; uv[j * 2 + 1] = pos.getY(j) / maxY; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(geo, MAT.distantNear);
  const b = peakBase();
  m.position.set(b.x, 0, b.z); m.lookAt(0, 0, 0);
  m.castShadow = false; m.receiveShadow = false; m.renderOrder = 0;
  m.name = 'farPeak';
  return m;
}

/* ⚠️ GLSL 的 smoothstep 要求 edge0 < edge1（反过来写是未定义行为：桌面驱动大多照公式算，
   SwiftShader / 部分移动 GPU 直接给 0 ——第一版河整条不显示就是这么来的）。一律写成 1 − smoothstep(lo, hi, x)。 */
const NOISE_GLSL = `
  float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float vn(vec2 p){
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
  }`;
function farMat(frag, extra = {}){
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: _fwU.t, uAmb: _fwU.amb, fogColor: { value: new THREE.Color(CFG.fog.color) },
                fogDensity: { value: CFG.fog.density }, ...extra },
    transparent: true, depthWrite: false, fog: true,
    vertexShader: `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uAmb;
      ${Object.keys(extra).map(k => 'uniform float ' + k + ';').join(' ')}
      varying vec2 vUv;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      void main(){
        ${frag}
        #include <fog_fragment>
      }`,
  });
  return m;
}

/* 飞瀑：一张竖卡（宽 FW、高 FH），uv.x 横、uv.y 纵（0 底 1 顶）。
   白练：中线随高度轻摆（崖面不是直的），宽度上窄下宽；纵向流纹 vn(x·22, y·7 + t·1.7) 往下走。
   水雾：底部 22% 一团横向铺开的白雾，按时间翻涌。山脚溶雾色同远山（fogColor），整体乘天光 uAmb。 */
function makeFall(){
  const top = ridgeAt(PEAK.col) - 0.4, FH = top + 1.0, FW = 16.0;
  const geo = new THREE.PlaneGeometry(FW, FH, 1, 1);
  geo.translate(0, FH / 2 - 1.0, 0);
  const mat = farMat(`
    float y = vUv.y;
    float cx = 0.5 + 0.018 * sin(y * 7.0) + 0.012 * sin(y * 17.0 + 1.3);
    float hw = mix(0.105, 0.062, smoothstep(0.0, 1.0, y));
    float d = abs(vUv.x - cx) / hw;
    /* 白练要醒目得靠"黑衬白"：瀑后一道湿崖（淡墨，比峰身深），白水压在墨上。写意里画瀑布是留白，
       留白的前提是两边有墨 —— 第一版白水直接放在浅灰峰身 + 白雾上，对比不够，静帧几乎看不见。 */
    float cliff = (1.0 - smoothstep(1.1, 2.9, d + 0.35 * vn(vec2(y * 6.0, vUv.x * 9.0)))) * smoothstep(0.10, 0.30, y) * (1.0 - smoothstep(0.90, 1.0, y));
    float core = 1.0 - smoothstep(0.55, 1.0, d);
    /* 流纹：两层速度不同的纵向噪声往下走；门限拉开，出现一截截"断白"，动起来一眼能看出在流。 */
    float s1 = vn(vec2(vUv.x * 38.0, y * 9.0 + uTime * 2.4));
    float s2 = vn(vec2(vUv.x * 90.0, y * 22.0 + uTime * 3.6));
    float streak = smoothstep(0.25, 0.85, s1 * 0.6 + s2 * 0.4);
    float a = core * (0.55 + 0.45 * streak);
    a *= 1.0 - smoothstep(0.95, 1.0, y);                       // 瀑口：从垭口里"出来"
    float mistY = 1.0 - smoothstep(0.0, 0.30, y);
    float billow = vn(vec2(vUv.x * 6.0 - uTime * 0.12, y * 5.0 - uTime * 0.45));
    float spray = vn(vec2(vUv.x * 14.0 + uTime * 0.2, y * 10.0 - uTime * 0.9));
    float mw = exp(-pow((vUv.x - 0.5) / (0.18 + 0.26 * (1.0 - y / 0.30)), 2.0));
    float mist = mistY * mw * (0.40 + 0.40 * billow + 0.20 * spray);
    vec3 white = mix(vec3(0.97, 0.98, 0.98), vec3(0.84, 0.88, 0.89), 1.0 - streak);
    vec3 ink = vec3(0.24, 0.28, 0.28);
    float aw = max(a * (1.0 - 0.55 * mistY), mist);
    float ac = cliff * 0.80 * (1.0 - aw);
    vec3 col = (white * aw + ink * ac) / max(1e-3, aw + ac);
    col *= uAmb;
    col = mix(col, fogColor, 0.12 + 0.30 * mistY * (1.0 - aw * 0.5));
    gl_FragColor = vec4(col, min(1.0, aw + ac) * 0.95);
  `);
  const m = new THREE.Mesh(geo, mat);
  const lx = (PEAK.col - 0.5) * PEAK.W;
  const w = cardToWorld(lx, 0.8);
  m.position.set(w.x, 0, w.z); m.lookAt(0, 0, 0);
  m.renderOrder = 1; m.name = 'farFall'; m.userData.noMerge = true;
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

function riverPts(){
  const lx = (PEAK.col - 0.5) * PEAK.W;
  const f = cardToWorld(lx, 8.5);            // 河心离卡 8.5m：汇入处半宽 5.5~7m，对岸仍在峰前，瀑底水雾正好压在岸上
  return [[f.x, f.z]].concat(RIVER_TAIL);
}
/* 河：中线 = 瀑底 → RIVER_TAIL（往东南绕出画面右侧）；另一支 RIVER_HEAD 是上游（从西边来、在瀑底汇合）。
   两支拼成一条连续的河：上游（西）→ 瀑底（汇入点）→ 下游（东南）。瀑布正落在河的"肘弯"上 ⇒ 汇入一目了然。 */
function makeRiver(){
  const head = RIVER_HEAD.slice().reverse();               // 西 → 东，最后一点靠近瀑底
  const pts = head.concat(riverPts()).map(([x, z]) => new THREE.Vector3(x, RIVER_Y, z));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const L = curve.getLength(), N = 220;
  const fallS = (() => {                                   // 瀑底在曲线上的弧长（宽度 / 流向参考点）
    let acc = 0; for (let i = 1; i < pts.length; i++){ acc += pts[i].distanceTo(pts[i - 1]); if (i === head.length) return acc; }
    return L * 0.5;
  })();
  const fallU = fallS / L;
  const verts = [], uvs = [], idx = [];
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i <= N; i++){
    const u = i / N;
    curve.getPointAt(u, p); curve.getTangentAt(u, t);
    const nx = -t.z, nz = t.x, nl = Math.hypot(nx, nz) || 1;
    /* 宽度：上游 11m → 瀑底 14m → 下游 23m（汇入后变宽）；两端各 12% 溶雾。远处平放的水带是掠射角，
       实宽要给足才读得出来（17m 机位、百米外 18m 宽 ≈ 屏上 25px）。 */
    const w = u < fallU ? 11 + 3 * (u / fallU) : 14 + 9 * ((u - fallU) / (1 - fallU));
    for (const sd of [-1, 1]){
      verts.push(p.x + nx / nl * w * 0.5 * sd, p.y, p.z + nz / nl * w * 0.5 * sd);
      uvs.push(sd < 0 ? 0 : 1, u * L);
    }
    if (i < N){ const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = farMat(`
    float s = vUv.y;                                       // 沿河弧长（米），上游 → 下游
    /* 地面网格之外是一片亮白的雾（天光地平带），白水放上去看不见 ⇒ 水用沉一点的青灰，
       两岸各一道淡墨"岸笔"（干笔飞白：沿河长方向的噪声把墨线打断），这是写意里画水的办法：画岸不画水。 */
    float ed = min(vUv.x, 1.0 - vUv.x) * 2.0;              // 0 岸边 → 1 河心
    float side = step(0.5, vUv.x);
    float brush = vn(vec2(s * 0.21 + side * 17.0, side * 3.0)) * 0.65 + vn(vec2(s * 0.9 + side * 5.0, 1.7)) * 0.35;
    float rim = smoothstep(0.0, 0.10, ed) * (1.0 - smoothstep(0.16, 0.34, ed)) * smoothstep(0.30, 0.62, brush);
    float water = smoothstep(0.18, 0.34, ed);
    float ends = smoothstep(0.0, uLen * 0.12, s) * (1.0 - smoothstep(uLen * 0.86, uLen, s));
    float g1 = vn(vec2(s * 0.11 - uTime * 0.16, vUv.x * 5.0));
    float g2 = vn(vec2(s * 0.37 - uTime * 0.42, vUv.x * 11.0 + 3.1));
    float glint = smoothstep(0.62, 0.92, g1 * 0.55 + g2 * 0.45) * water;
    vec3 wcol = mix(vec3(0.38, 0.47, 0.51), vec3(0.50, 0.59, 0.62), g1) + glint * 0.32;
    float nearFall = exp(-pow((s - uFallS) / 14.0, 2.0));
    wcol = mix(wcol, vec3(0.86, 0.90, 0.90), nearFall * 0.45);          // 瀑底白浪
    vec3 ink = vec3(0.17, 0.21, 0.20);
    vec3 col = mix(wcol, ink, rim * (1.0 - water)) * uAmb;
    col = mix(col, fogColor, 0.15);
    float a = max(water * (0.86 + 0.12 * glint), rim * 0.75);
    gl_FragColor = vec4(col, a * ends);
  `, { uLen: { value: L }, uFallS: { value: fallS } });
  /* ⚠️ 河要写深度：10-post 的高度雾（HFOG）按深度缓冲算雾量，不写深度的透明面会被当成"天"（几百米外）
     ⇒ 整条河被雾刷成白色、画面上只剩两道淡淡的岸笔（第一次实拍就是这样）。写了深度后按河的真实距离
     （60~100m）上雾，和主峰同一个浓淡。河在远山卡片之前、园内一切之后，写深度不挡任何东西。 */
  mat.depthWrite = true;
  mat.side = THREE.DoubleSide;           // 条带的绕序朝下（法线 −y）；双面省得再翻索引
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 0; m.name = 'farRiver'; m.userData.noMerge = true;
  m.castShadow = false; m.receiveShadow = false;
  return { mesh: m, curve, L, fallU };
}

/* ── 船：剪影级几何，世界尺度。船头 = 局部 +z。 ── */
function boatGeo(kind){
  const parts = [];
  const hull = (len, beam, h) => {
    const sh = new THREE.Shape();
    sh.moveTo(-len / 2, h * 0.9);
    sh.quadraticCurveTo(-len * 0.42, 0, -len * 0.25, 0);
    sh.lineTo(len * 0.30, 0);
    sh.quadraticCurveTo(len * 0.46, 0, len / 2, h);
    sh.lineTo(-len / 2, h * 0.9);
    const g = new THREE.ExtrudeGeometry(sh, { depth: beam, bevelEnabled: false, steps: 1 });
    g.translate(0, 0, -beam / 2); g.rotateY(-Math.PI / 2);   // 长轴转到 z
    return g;
  };
  if (kind === 'junk'){
    parts.push({ g: hull(1, 0.30, 0.16), k: 0 });
    const cabin = new THREE.BoxGeometry(0.20, 0.13, 0.34); cabin.translate(0, 0.20, -0.12);
    parts.push({ g: cabin, k: 0 });
    /* 硬帆：竖长梯形，略后倾 */
    const sh = new THREE.Shape();
    sh.moveTo(-0.17, 0); sh.lineTo(0.17, 0); sh.lineTo(0.13, 0.62); sh.lineTo(-0.15, 0.56); sh.closePath();
    const sail = new THREE.ShapeGeometry(sh); sail.rotateY(Math.PI / 2); sail.rotateX(-0.06); sail.translate(0, 0.17, 0.06);
    parts.push({ g: sail, k: 1 });
    const mast = new THREE.CylinderGeometry(0.008, 0.01, 0.74, 4); mast.translate(0, 0.52, 0.06);
    parts.push({ g: mast, k: 0 });
  } else {
    parts.push({ g: hull(1, 0.26, 0.10), k: 0 });
    /* 蓑笠人影：一个小锥（斗笠）+ 一截身子，坐在船尾 */
    const body = new THREE.CylinderGeometry(0.035, 0.06, 0.16, 5); body.translate(0, 0.16, -0.22);
    const hat = new THREE.ConeGeometry(0.075, 0.05, 6); hat.translate(0, 0.27, -0.22);
    const pole = new THREE.CylinderGeometry(0.006, 0.006, 0.62, 3); pole.rotateX(0.55); pole.translate(0, 0.28, -0.05);
    parts.push({ g: body, k: 0 }, { g: hat, k: 1 }, { g: pole, k: 0 });
  }
  return parts;
}
const BOAT_DEFS = [
  /* kind, 船长 m, 起点 u, 速度 m/s（+ 顺流 / − 逆流），离中线横偏（占半宽比例） */
  { kind: 'junk', len: 9.0, u0: 0.62, v: 0.95, lat: -0.25 },
  { kind: 'junk', len: 6.0, u0: 0.18, v: -0.55, lat: 0.28 },
  { kind: 'skiff', len: 3.2, u0: 0.40, v: 0.42, lat: 0.30 },
  { kind: 'skiff', len: 2.8, u0: 0.84, v: -0.30, lat: -0.32 },
];
function makeBoats(){
  const g = new THREE.Group(); g.name = 'farBoats'; g.userData.noMerge = true;
  const hullMat = new THREE.MeshBasicMaterial({ color: 0x2F2A26, transparent: true, depthWrite: true, fog: true });
  const sailMat = new THREE.MeshBasicMaterial({ color: 0x8A6A4A, transparent: true, depthWrite: true, fog: true, side: THREE.DoubleSide });
  hullMat.name = 'farBoatHull'; sailMat.name = 'farBoatSail';
  hullMat.userData.base = hullMat.color.clone(); sailMat.userData.base = sailMat.color.clone();
  _boatMats = [hullMat, sailMat];
  _boats = BOAT_DEFS.map((d, i) => {
    const b = new THREE.Group(); b.name = 'farBoat' + i; b.userData.noMerge = true;
    /* 每条船一份材质（各自按河端距离淡入淡出） */
    const mats = [hullMat.clone(), sailMat.clone()];
    mats.forEach((m, k) => { m.userData.base = _boatMats[k].userData.base; });
    for (const p of boatGeo(d.kind)){
      const m = new THREE.Mesh(p.g, mats[p.k]);
      m.castShadow = false; m.receiveShadow = false; m.userData.noMerge = true; m.raycast = () => {};
      b.add(m);
    }
    b.scale.setScalar(d.len);
    g.add(b);
    return { def: d, obj: b, mats, u: d.u0 };
  });
  return g;
}


/* 山嘴：上游近岸一道低矮的岬角，**不透明、写深度** —— 船从它后面驶过时被真挡住（"帆影出山"）。
   远山卡片一律半透明不写深度，挡不住任何东西；要让船"绕到山后"，挡它的那块必须写深度。
   位置：上游河心 (−28,−54) 的近岸一侧（朝园子），在地面网格（z −39.5）之外；高 7.5m 盖得住 6m 帆船的桅。
   底部 2.6m 以下落在高度雾里，自然溶进地平白雾，不会像一块硬纸板立在地上。 */
const SPUR = Object.freeze({ x: -25.0, z: -47.5, W: 24, H: 7.5 });
function makeSpur(){
  const { W, H } = SPUR;
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2, -1.0);
  const n = 40;
  for (let k = 0; k <= n; k++){
    const t = k / n;
    /* 西高东低：主丘在 0.32，往东一路拖成缓坡入水（山嘴指向下游） */
    const y = H * (Math.exp(-Math.pow((t - 0.32) / 0.20, 2.0)) * 0.95 + Math.exp(-Math.pow((t - 0.12) / 0.10, 2.0)) * 0.35
              + 0.30 * Math.max(0, 1 - Math.abs(t - 0.62) / 0.38)) * Math.pow(Math.sin(Math.PI * t), 0.6);
    sh.lineTo(-W / 2 + W * t, Math.max(-1.0, y - 0.2));
  }
  sh.lineTo(W / 2, -1.0); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh);
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
  for (let j = 0; j < pos.count; j++){ uv[j * 2] = (pos.getX(j) + W / 2) / W; uv[j * 2 + 1] = (pos.getY(j) + 1.0) / (H + 1.0); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mat = farMat(`
    float y = vUv.y;
    float tex = vn(vec2(vUv.x * 26.0, y * 9.0)) * 0.6 + vn(vec2(vUv.x * 70.0, y * 4.0)) * 0.4;
    /* 近浓远淡：山嘴（~55m）比近层远山（78m）近，墨要更重，否则读成"远处一座淡山" */
    vec3 top = vec3(0.17, 0.21, 0.21), foot = vec3(0.38, 0.44, 0.44);
    vec3 col = mix(foot, top, smoothstep(0.0, 0.55, y)) * (0.90 + 0.18 * tex);
    col = mix(col, fogColor, 0.10) * uAmb;
    gl_FragColor = vec4(col, 1.0);
  `);
  mat.transparent = false; mat.depthWrite = true; mat.side = THREE.DoubleSide;
  const m = new THREE.Mesh(geo, mat);
  m.position.set(SPUR.x, 0, SPUR.z); m.lookAt(0, 0, 0);
  m.name = 'farSpur'; m.userData.noMerge = true; m.castShadow = false; m.receiveShadow = false; m.raycast = () => {};
  return m;
}

export function makeFarWater(){
  const g = new THREE.Group(); g.name = 'farWater';
  if (!FARWATER_ON) return g;
  g.add(makePeak());
  g.add(makeFall());
  if (SPUR_ON) g.add(makeSpur());
  const R = makeRiver();
  g.add(R.mesh);
  _curve = R.curve; _len = R.L;
  if (BOATS_ON) g.add(makeBoats());
  return g;
}

const _bp = new THREE.Vector3(), _bt = new THREE.Vector3();
/** 每帧：时间 / 天光 → 瀑布与河的 uniform；船沿河推进（世界秒 dt）。 */
export function tickFarWater(dt){
  if (!FARWATER_ON) return;
  _fwU.t.value = (_fwU.t.value + Math.min(0.1, Math.max(0, dt))) % 3600;
  const dm = MAT.distantNear, base = dm && dm.userData.baseColor;
  const amb = base && base.r > 1e-4 ? dm.color.r / base.r : 1;
  _fwU.amb.value = amb;
  if (!_boats || !_curve) return;
  for (const B of _boats){
    B.u += (B.def.v * dt) / _len;
    if (B.u > 1) B.u -= 1; else if (B.u < 0) B.u += 1;
    const u = B.u;
    _curve.getPointAt(u, _bp); _curve.getTangentAt(u, _bt);
    const nx = -_bt.z, nz = _bt.x, nl = Math.hypot(nx, nz) || 1;
    const halfW = 8;
    B.obj.position.set(_bp.x + nx / nl * halfW * B.def.lat, _bp.y + 0.05, _bp.z + nz / nl * halfW * B.def.lat);
    const dir = B.def.v >= 0 ? 1 : -1;
    B.obj.rotation.y = Math.atan2(_bt.x * dir, _bt.z * dir);
    /* 河两端 12% 溶雾区：船同步淡出；中段微微起伏 */
    const fade = Math.min(1, Math.min(u, 1 - u) / 0.12);
    B.obj.position.y += 0.06 * Math.sin(_fwU.t.value * 0.8 + u * 40);
    for (const m of B.mats){
      m.opacity = fade * 0.92;
      m.color.copy(m.userData.base).multiplyScalar(Math.max(0.12, amb));
    }
    B.obj.visible = fade > 0.01;
  }
}
