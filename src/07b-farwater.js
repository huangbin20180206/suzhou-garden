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
//   · 逃生口：?farwater=0 整层不建；?boats=0 只去船；?boatpole=0 扁舟退回坐姿静篙（不撑）。
import { THREE } from '../vendor.js';
import { CFG, ENV_REF } from './00-config.js';
import { MAT } from './01-materials.js';
import { camera } from './02-scene.js';

const QS = (() => { try { return location.search || ''; } catch { return ''; } })();
export const FARWATER_ON = !/[?&]farwater=0\b/.test(QS);
const BOATS_ON = FARWATER_ON && !/[?&]boats=0\b/.test(QS);
const SPUR_ON = FARWATER_ON && !/[?&]spur=0\b/.test(QS);
/* 扁舟撑篙（2026-12-14 · polish23 · 老黄："撑杆加一个有节奏的由高到低的撑船动作，再加上撑杆由低到高的收回动作"）。
   ?boatpole=0 退回旧版：坐姿人影 + 一根斜插不动的短篙。 */
const POLE_ON = BOATS_ON && !/[?&]boatpole=0\b/.test(QS);
/* 远河再一档（2026-12-14 · polish23 · C 组）：
   ?sail=0  帆不鼓（回平板帆）　?wake=0  不拖浪痕　?boatlamp=0  夜里不点渔火 */
const SAIL_ON = BOATS_ON && !/[?&]sail=0\b/.test(QS);
const WAKE_ON = BOATS_ON && !/[?&]wake=0\b/.test(QS);
const LAMP_ON = BOATS_ON && !/[?&]boatlamp=0\b/.test(QS);
/* 帆船 v2「明清福船」（2026-12-14 · 老黄："带帆的大船像坦克"）：旧版 = 平底长方体船身 + 方盒舱 = 履带+炮塔。
   改成首尾起翘的弧形舷弧、高艉楼（带出檐屋顶）、首窄尾宽、三桅硬帆（主帆后缘外鼓、帆骨横撑）、艉舵、桅顶小旗。
   ?junk=v1 回旧外形。 */
const JUNK_V2 = !/[?&]junk=v1\b/.test(QS);
const FAR_AO_SKIP = !/[?&]farao=1\b/.test(QS);
const RIVER_EDGE_SOFT = !/[?&]riveredge=legacy\b/.test(QS);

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
    /* ⚠️ 2026-12-25 老黄截图"瀑布有个矩形的暗框"：mw 高斯在卡左右边缘（x=0/1）底部
       仍有 ≈0.275 的值 ⇒ 卡边缘残留一条 alpha≈0.11~0.28 的雾带，在远山上读作矩形暗框。
       修法：横向再乘一道卡边淡出（smoothstep，x 0→0.14 与 0.86→1 归零）。雾形本身
       是中心团、越靠边越淡，边缘归零与"横向铺开的白雾"视觉一致，只是把残留尾巴掐掉。 */
    mw *= smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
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
  if (FAR_AO_SKIP) m.userData.aoSkip = true;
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
  const riverRim = RIVER_EDGE_SOFT ? `
    float edN = clamp(ed + (brush - 0.5) * 0.16, 0.0, 1.0);
    float rim = smoothstep(0.02, 0.16, edN) * (1.0 - smoothstep(0.24, 0.48, edN)) * smoothstep(0.26, 0.66, brush);
    float water = smoothstep(0.18, 0.50, edN);` : `
    float rim = smoothstep(0.0, 0.10, ed) * (1.0 - smoothstep(0.16, 0.34, ed)) * smoothstep(0.30, 0.62, brush);
    float water = smoothstep(0.18, 0.34, ed);`;
  const riverOut = RIVER_EDGE_SOFT ? `
    float endsSoft = smoothstep(0.0, uLen * 0.18, s) * (1.0 - smoothstep(uLen * 0.80, uLen, s));
    gl_FragColor = vec4(col, a * endsSoft);` : `
    gl_FragColor = vec4(col, a * ends);`;
  const mat = farMat(`
    float s = vUv.y;                                       // 沿河弧长（米），上游 → 下游
    /* 地面网格之外是一片亮白的雾（天光地平带），白水放上去看不见 ⇒ 水用沉一点的青灰，
       两岸各一道淡墨"岸笔"（干笔飞白：沿河长方向的噪声把墨线打断），这是写意里画水的办法：画岸不画水。 */
    float ed = min(vUv.x, 1.0 - vUv.x) * 2.0;              // 0 岸边 → 1 河心
    float side = step(0.5, vUv.x);
    float brush = vn(vec2(s * 0.21 + side * 17.0, side * 3.0)) * 0.65 + vn(vec2(s * 0.9 + side * 5.0, 1.7)) * 0.35;
    ` + riverRim + `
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
    ` + riverOut + `
  `, { uLen: { value: L }, uFallS: { value: fallS } });
  /* 默认关掉 depthWrite 并把 renderOrder 提到 1（在远山 0 之后、船浪 2 之前）：
     原 depthWrite=true + renderOrder=0 会让透明河缘抢在合批远山卡片前写深度、Z-cull 背后远山，
     在高低档都切出纯白天际色硬楔形；而 10-post 的 HFOG 已对 dRaw>=0.9999 早退。?riveredge=legacy 回旧行为。 */
  mat.depthWrite = !RIVER_EDGE_SOFT;
  mat.side = THREE.DoubleSide;           // 条带的绕序朝下（法线 −y）；双面省得再翻索引
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = RIVER_EDGE_SOFT ? 1 : 0; m.name = 'farRiver'; m.userData.noMerge = true;
  if (FAR_AO_SKIP) m.userData.aoSkip = true;
  m.castShadow = false; m.receiveShadow = false;
  return { mesh: m, curve, L, fallU };
}

/* 按材质合并几何；帆骨改为帆面上的深色带，所以合并静态头帆/尾帆时也要保留顶点色。 */
function mergePos(list){
  const geos = list.map(g => g.index ? g.toNonIndexed() : g);
  const out = new Float32Array(geos.reduce((n, g) => n + g.attributes.position.array.length, 0));
  const colors = geos.some(g => g.attributes.color) ? new Float32Array(out.length).fill(1) : null;
  let o = 0;
  for (const g of geos){
    const a = g.attributes.position.array; out.set(a, o);
    if (colors && g.attributes.color) colors.set(g.attributes.color.array, o);
    o += a.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
/* 单纯 ShapeGeometry 只有轮廓点，推它会把帆缘扯走。按水平截面细分出真正的帆腹，
   两侧及上下边的权重为零；帆骨是同一曲面上的深色窄带，既不穿布也不增加绘制。 */
function sailGeometry(shape, ribbed = false){
  const pts = shape.getPoints(1), lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y));
  const ribs = ribbed ? [1, 2, 3, 4].map(k => 0.62 * k / 5) : [];
  const ys = [...new Set([...pts.map(p => p.y), ...Array.from({ length: 9 }, (_, i) => lo + (hi - lo) * i / 8),
    ...ribs.flatMap(y => [y - 0.003, y + 0.003])])].sort((a, b) => a - b);
  const positions = [], weights = [], colors = [], N = 6;
  const row = (y) => {
    const xs = [];
    for (let i = 0; i < pts.length - 1; i++){
      const a = pts[i], b = pts[i + 1];
      if (y < Math.min(a.y, b.y) - 1e-9 || y > Math.max(a.y, b.y) + 1e-9) continue;
      if (Math.abs(b.y - a.y) < 1e-9) xs.push(a.x, b.x);
      else xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
    }
    const left = Math.min(...xs), right = Math.max(...xs);
    return Array.from({ length: N + 1 }, (_, j) => [left + (right - left) * j / N, y,
      Math.sin(Math.PI * j / N) * Math.sin(Math.PI * (y - lo) / (hi - lo))]);
  };
  const emit = (p, shade) => { positions.push(p[0], p[1], 0); weights.push(p[2]); colors.push(shade, shade, shade); };
  let a = row(ys[0]);
  for (let i = 1; i < ys.length; i++){
    const b = row(ys[i]), mid = (ys[i - 1] + ys[i]) / 2;
    const shade = ribs.some(y => Math.abs(mid - y) <= 0.003 + 1e-9) ? 0.18 : 1;
    for (let j = 0; j < N; j++){
      for (const p of [a[j], a[j + 1], b[j], a[j + 1], b[j + 1], b[j]]) emit(p, shade);
    }
    a = b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (ribbed) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (SAIL_ON) g.userData.belly = new Float32Array(weights);
  /* 最大腹量为 0.035×2.2；提前扩包围球，避免后续鼓帆被旧的平面边界裁掉。 */
  g.computeVertexNormals();
  g.computeBoundingSphere(); g.boundingSphere.radius += 0.08;
  return g;
}
/* 明清福船剪影。局部单位 = 船长；船头 +z，右舷 +x，吃水线 y≈0。 */
function junkV2Parts(){
  const H = [], S = [];
  /* ① 船身：侧视轮廓（shape x = 船长向，+ 为船头）—— 艉高 0.30、艏翘 0.21、中段舷低 0.12 */
  const sh = new THREE.Shape();
  sh.moveTo(-0.50, 0.30);
  sh.lineTo(-0.47, 0.09);
  sh.quadraticCurveTo(-0.40, -0.01, -0.22, 0.0);
  sh.lineTo(0.24, 0.0);
  sh.quadraticCurveTo(0.42, 0.01, 0.53, 0.21);
  sh.lineTo(0.48, 0.22);
  sh.quadraticCurveTo(0.18, 0.11, -0.10, 0.125);
  sh.quadraticCurveTo(-0.32, 0.14, -0.43, 0.23);
  sh.lineTo(-0.50, 0.30);
  const beam = 0.26;
  const hull = new THREE.ExtrudeGeometry(sh, { depth: beam, bevelEnabled: false, steps: 1, curveSegments: 8 });
  hull.translate(0, 0, -beam / 2); hull.rotateY(-Math.PI / 2);
  {
    /* 平面收分：艏收尖（0.30）、艉略收（0.80）；剖面外飘：龙骨处窄、舷口宽 */
    const pa = hull.attributes.position;
    for (let j = 0; j < pa.count; j++){
      const z = pa.getZ(j), y = pa.getY(j);
      let w = 1;
      if (z > 0.18) w = 1 - 0.70 * Math.min(1, (z - 0.18) / 0.35);
      else if (z < -0.32) w = 1 - 0.20 * Math.min(1, (-0.32 - z) / 0.18);
      w *= 0.62 + 0.38 * Math.min(1, Math.max(0, y) / 0.14);
      pa.setX(j, pa.getX(j) * w);
    }
  }
  H.push(hull);
  /* ② 艉楼：一间矮舱 + 出檐屋面（两片斜板，檐口外挑），舱身比屋面窄 ⇒ 读成"楼"不读成"炮塔" */
  const hut = new THREE.BoxGeometry(0.17, 0.075, 0.13); hut.translate(0, 0.255, -0.39); H.push(hut);
  for (const sx of [-1, 1]){
    /* 两侧向屋脊抬高，而不是向外抬檐。 */
    const r = new THREE.BoxGeometry(0.13, 0.010, 0.19); r.rotateZ(-sx * 0.42); r.translate(sx * 0.055, 0.315, -0.39); H.push(r);
  }
  /* 半圆截面原本在 z≥0，绕 x 负转后才是甲板上方的 y≥0 弧顶。 */
  const pen = new THREE.CylinderGeometry(0.07, 0.07, 0.15, 8, 1, false, -Math.PI / 2, Math.PI);
  pen.rotateX(-Math.PI / 2); pen.scale(1, 0.55, 1); pen.translate(0, 0.125, -0.16); H.push(pen);
  /* ③ 艉舵：船尾下方一片竖板 */
  const rud = new THREE.BoxGeometry(0.012, 0.10, 0.05); rud.translate(0, 0.075, -0.495); H.push(rud);
  /* ④ 三桅：主桅居中偏前、头桅前倾、尾桅立在艉楼前 */
  const mast = (h, z, y0, rake) => {
    const m = new THREE.CylinderGeometry(0.006, 0.009, h, 4);
    m.translate(0, h / 2, 0); m.rotateX(rake); m.translate(0, y0, z); H.push(m);
  };
  mast(0.84, 0.06, 0.12, 0.0); mast(0.56, 0.31, 0.14, 0.14); mast(0.44, -0.29, 0.22, -0.04);
  /* ⑤ 硬帆（梯形斜桁帆：上桁向后上翘、后缘外弧），主帆单独一份（鼓帆），头帆/尾帆并进静态帆 */
  const sailShape = (belly) => {
    const p = new THREE.Shape();
    p.moveTo(-0.15, 0);
    if (belly) p.lineTo(0.0, 0);
    p.lineTo(0.17, 0); p.lineTo(0.215, 0.32); p.lineTo(0.20, 0.66);
    if (belly) p.lineTo(0.02, 0.62);
    p.lineTo(-0.16, 0.55); p.closePath();
    return p;
  };
  const place = (g, sc, y, z, rake) => { g.scale(sc, sc, sc); g.rotateY(Math.PI / 2); g.rotateX(-0.06 + rake); g.translate(0, y, z); return g; };
  const main = place(sailGeometry(sailShape(SAIL_ON), true), 1.0, 0.24, 0.06, 0);
  if (SAIL_ON) main.userData.base = main.attributes.position.array.slice();
  S.push(place(sailGeometry(sailShape(false), true), 0.66, 0.22, 0.32, 0.14));
  S.push(place(sailGeometry(sailShape(false), true), 0.52, 0.34, -0.29, -0.04));
  /* ⑥ 主桅顶小旗 */
  const f = new THREE.BufferGeometry();
  f.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.955, 0.06,  0, 0.935, 0.06,  0, 0.945, -0.05], 3));
  S.push(f);
  return [{ g: mergePos(H), k: 0 }, { g: mergePos(S), k: 1 }, { g: main, k: 1, rig: 'sail' }];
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
  if (kind === 'junk' && JUNK_V2){
    return junkV2Parts();
  }
  if (kind === 'junk'){
    parts.push({ g: hull(1, 0.30, 0.16), k: 0 });
    const cabin = new THREE.BoxGeometry(0.20, 0.13, 0.34); cabin.translate(0, 0.20, -0.12);
    parts.push({ g: cabin, k: 0 });
    /* 硬帆：竖长梯形，略后倾 */
    const sh = new THREE.Shape();
    if (SAIL_ON){
      /* 轮廓只决定边缘；内部细分和帆腹权重由 sailGeometry 统一生成。 */
      sh.moveTo(-0.17, 0); sh.lineTo(0.0, 0); sh.lineTo(0.17, 0); sh.lineTo(0.13, 0.62); sh.lineTo(-0.01, 0.59); sh.lineTo(-0.15, 0.56); sh.closePath();
    } else {
      sh.moveTo(-0.17, 0); sh.lineTo(0.17, 0); sh.lineTo(0.13, 0.62); sh.lineTo(-0.15, 0.56); sh.closePath();
    }
    const sail = sailGeometry(sh);
    sail.rotateY(Math.PI / 2); sail.rotateX(-0.06); sail.translate(0, 0.17, 0.06);
    if (SAIL_ON) sail.userData.base = sail.attributes.position.array.slice();
    parts.push({ g: sail, k: 1, rig: 'sail' });
    const mast = new THREE.CylinderGeometry(0.008, 0.01, 0.74, 4); mast.translate(0, 0.52, 0.06);
    parts.push({ g: mast, k: 0 });
  } else if (!POLE_ON){
    parts.push({ g: hull(1, 0.26, 0.10), k: 0 });
    /* 蓑笠人影：一个小锥（斗笠）+ 一截身子，坐在船尾 */
    const body = new THREE.CylinderGeometry(0.035, 0.06, 0.16, 5); body.translate(0, 0.16, -0.22);
    const hat = new THREE.ConeGeometry(0.075, 0.05, 6); hat.translate(0, 0.27, -0.22);
    const pole = new THREE.CylinderGeometry(0.006, 0.006, 0.62, 3); pole.rotateX(0.55); pole.translate(0, 0.28, -0.05);
    parts.push({ g: body, k: 0 }, { g: hat, k: 1 }, { g: pole, k: 0 });
  } else {
    parts.push({ g: hull(1, 0.26, 0.10), k: 0 });
    /* 撑篙人：站在船尾、面朝船头。身子与斗笠挂在 rig 'man'（脚底为原点，前倾 = 绕 x 正转），
       篙挂在 rig 'pole'（原点 = 双手握点，篙沿局部 y；滑动 = 篙在手中上下穿行）。
       网格数、几何类型与旧版一致（柱 / 锥 / 柱）⇒ 绘制估算不变。 */
    const body = new THREE.CylinderGeometry(0.032, 0.05, 0.27, 5); body.translate(0, 0.135, 0);
    const hat = new THREE.ConeGeometry(0.075, 0.05, 6); hat.translate(0, 0.295, 0);
    const pole = new THREE.CylinderGeometry(0.006, 0.006, POLE_L, 3);
    parts.push({ g: body, k: 0, rig: 'man' }, { g: hat, k: 1, rig: 'man' }, { g: pole, k: 0, rig: 'pole' });
  }
  return parts;
}
/* ── 撑篙节律 ──────────────────────────────────────────────────────────────────
   一拍 = 落篙（高→低：篙从头顶竖着落进水里）→ 撑（篙梢抵住河底、船往前走，篙越撑越斜、手越压越低、人前倾）
        → 收篙（低→高：篙从水里一把把拔起、甩回船头方向、重新竖起）。
   pose(c) 给出拍内相位 c∈[0,1) 的四个量：
     ang  篙的倾角（rad，绕 x；正 = 篙梢指向船尾、顶端指向船头）
     slide 篙在手下的部分占全长的比例（大 = 篙压得深 / 插在水里；小 = 篙高举在手上）
     hand 握点高度（船局部，单位 = 船长）
     lean 人前倾角
     push 推力（0~1，船速随它起伏：撑时快、收时缓）
   全部是解析插值，不耗随机流。 */
const POLE_L = 1.15;   // 篙长（船长单位；3.2m 扁舟 ⇒ 约 3.7m，江南撑篙常见长度）
const POLE_KEYS = [
  /*  c     ang    slide  hand   lean   push */
  [0.00, -0.10,  0.18,  0.37,  0.02,  0.0],   // 篙高举、近乎竖直（略向船头）
  [0.14,  0.22,  0.58,  0.33,  0.10,  0.6],   // 落篙：一落到底，篙梢入水
  [0.52,  0.78,  0.80,  0.25,  0.34,  1.0],   // 撑到尽：篙最斜、手最低、身最倾
  [0.66,  0.62,  0.52,  0.30,  0.18,  0.2],   // 拔篙：往上一提
  [0.88,  0.08,  0.20,  0.38,  0.04,  0.0],   // 甩回、举高
  [1.00, -0.10,  0.18,  0.37,  0.02,  0.0],
];
const _pose = { ang: 0, slide: 0, hand: 0, lean: 0, push: 0 };
const ease = (x) => x * x * (3 - 2 * x);
export function polePose(c){
  c = ((c % 1) + 1) % 1;
  let i = 0; while (i < POLE_KEYS.length - 2 && c >= POLE_KEYS[i + 1][0]) i++;
  const A = POLE_KEYS[i], B = POLE_KEYS[i + 1];
  const k = ease((c - A[0]) / Math.max(1e-6, B[0] - A[0]));
  _pose.ang = A[1] + (B[1] - A[1]) * k;
  _pose.slide = A[2] + (B[2] - A[2]) * k;
  _pose.hand = A[3] + (B[3] - A[3]) * k;
  _pose.lean = A[4] + (B[4] - A[4]) * k;
  _pose.push = A[5] + (B[5] - A[5]) * k;
  return _pose;
}
/* 推力均值（让平均航速仍等于 def.v，节律只改变"快慢起伏"不改变总进度） */
const PUSH_MEAN = (() => { let s = 0; const N = 400; for (let j = 0; j < N; j++) s += polePose(j / N).push; return s / N; })();
const SURGE = 0.45;    // 航速起伏幅度：v × (1 − SURGE + SURGE·push/PUSH_MEAN)

const BOAT_DEFS = [
  /* kind, 船长 m, 起点 u, 速度 m/s（+ 顺流 / − 逆流），离中线横偏（占半宽比例） */
  { kind: 'junk', len: 9.0, u0: 0.62, v: 0.95, lat: -0.25 },
  { kind: 'junk', len: 6.0, u0: 0.18, v: -0.55, lat: 0.28 },
  { kind: 'skiff', len: 3.2, u0: 0.40, v: 0.42, lat: 0.30, beat: 4.2, ph: 0.0 },
  { kind: 'skiff', len: 2.8, u0: 0.84, v: -0.30, lat: -0.32, beat: 4.9, ph: 0.37 },
];
/* 浪痕：船尾拖一道 V 形淡白水痕（船局部：尾在 −z）。顶点 alpha 从尾部 1 渐到末端 0。
   不写深度：落在河面上，雾按河的深度算（河写深度，见 makeRiver 长注）。 */
function makeWake(i){
  const P = [0, 0, -0.47,   -0.05, 0, -0.50,   0.05, 0, -0.50,
             -0.30, 0, -1.70,  0.30, 0, -1.70,  0, 0, -1.30];
  const C = [1, 1, 1, 0.9,   1, 1, 1, 0.8,   1, 1, 1, 0.8,
             1, 1, 1, 0.0,   1, 1, 1, 0.0,   1, 1, 1, 0.0];
  /* 两条臂（左 1-3-5，右 2-4-5）＋尾心一片，三角带 */
  const idx = [0, 1, 5,  1, 3, 5,  0, 5, 2,  2, 5, 4];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ color: 0xE4E8E2, vertexColors: true, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide });
  m.name = 'farWake';
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'farWake' + i; mesh.renderOrder = 2; mesh.userData.noMerge = true;
  if (FAR_AO_SKIP) mesh.userData.aoSkip = true;
  mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {};
  mesh.position.y = 0.012;   // 船局部（×船长）：贴着吃水线略上
  return mesh;
}
/* 渔火：扁舟船头 / 帆船船尾一盏风灯（加色光晕精灵）＋ 河面一道竖长倒影（精灵，拉长、压在水线下沿）。
   只在天光暗时出现（amb < 0.42），白天 visible=false ⇒ 零绘制。 */
let _glowTex = null;
function glowTex(){
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.25, 'rgba(255,180,96,.75)');
  gr.addColorStop(0.6, 'rgba(255,140,60,.18)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}
let _reflTex = null;
function reflTex(){
  if (_reflTex) return _reflTex;
  const c = document.createElement('canvas'); c.width = 16; c.height = 64;
  const x = c.getContext('2d');
  for (let r = 0; r < 64; r++){           // 沿长度：近灯亮、远端淡，带几道水波断续
    const k = 1 - r / 63, wave = 0.65 + 0.35 * Math.sin(r * 1.3);
    const g = x.createLinearGradient(0, 0, 16, 0);
    const a = (k * k * wave).toFixed(3);
    g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(0.5, `rgba(255,214,150,${a})`); g.addColorStop(1, 'rgba(255,200,120,0)');
    x.fillStyle = g; x.fillRect(0, r, 16, 1);
  }
  _reflTex = new THREE.CanvasTexture(c); _reflTex.colorSpace = THREE.SRGBColorSpace;
  return _reflTex;
}
function makeBoatLamp(kind, i){
  const at = kind === 'junk' ? (JUNK_V2 ? [0, 0.40, -0.47] : [0, 0.30, -0.44]) : [0, 0.17, 0.44];
  const mk = (name) => {
    const m = new THREE.SpriteMaterial({ map: glowTex(), color: 0xFFC27A, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false });
    m.name = name;
    const sp = new THREE.Sprite(m); sp.name = name + i; sp.renderOrder = 3; sp.userData.noMerge = true;
    if (FAR_AO_SKIP) sp.userData.aoSkip = true;
    sp.raycast = () => {}; sp.visible = false;
    return sp;
  };
  const glow = mk('farLamp'); glow.position.set(...at); glow.scale.set(0.16, 0.16, 1);
  /* 倒影：河写深度 ⇒ 画在水线下的东西会被河面挡掉，所以倒影不能是"水下的灯"，
     而是**贴在河面上**的一条长光带，每帧转向相机（掠射角下它在屏上就读成一道竖长倒影）。 */
  const rm = new THREE.MeshBasicMaterial({ map: reflTex(), color: 0xFFB866, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  rm.name = 'farLampRefl';
  const rg = new THREE.PlaneGeometry(1, 1); rg.rotateX(-Math.PI / 2); rg.translate(0, 0, 0.5);   // 从灯脚向 +z（朝相机）铺开
  const refl = new THREE.Mesh(rg, rm); refl.name = 'farLampRefl' + i; refl.renderOrder = 3; refl.userData.noMerge = true;
  if (FAR_AO_SKIP) refl.userData.aoSkip = true;
  refl.castShadow = refl.receiveShadow = false; refl.raycast = () => {}; refl.visible = false;
  refl.position.set(at[0], 0.014, at[2]); refl.scale.set(0.07, 1, 0.9);
  return { glow, refl };
}

function makeBoats(){
  const g = new THREE.Group(); g.name = 'farBoats'; g.userData.noMerge = true;
  const hullMat = new THREE.MeshBasicMaterial({ color: 0x2F2A26, transparent: true, depthWrite: true, fog: true });
  const sailMat = new THREE.MeshBasicMaterial({ color: 0x8A6A4A, vertexColors: true, transparent: true, depthWrite: true, fog: true, side: THREE.DoubleSide });
  hullMat.name = 'farBoatHull'; sailMat.name = 'farBoatSail';
  hullMat.userData.base = hullMat.color.clone(); sailMat.userData.base = sailMat.color.clone();
  _boatMats = [hullMat, sailMat];
  _boats = BOAT_DEFS.map((d, i) => {
    const b = new THREE.Group(); b.name = 'farBoat' + i; b.userData.noMerge = true;
    /* 每条船一份材质（各自按河端距离淡入淡出） */
    const mats = [hullMat.clone(), sailMat.clone()];
    mats.forEach((m, k) => { m.userData.base = _boatMats[k].userData.base; });
    let man = null, pole = null, poleMesh = null, sail = null;
    for (const p of boatGeo(d.kind)){
      /* 帆材质开了 vertexColors（福船帆骨），没有 color 属性的几何（扁舟斗笠、?junk=v1 的帆）会按 (0,0,0) 取色 ⇒ 全黑。
         补一份全白顶点色，颜色仍由材质色决定。（2026-12-16 复核） */
      if (p.k === 1 && !p.g.attributes.color){
        p.g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.g.attributes.position.count * 3).fill(1), 3));
      }
      const m = new THREE.Mesh(p.g, mats[p.k]);
      m.castShadow = false; m.receiveShadow = false; m.userData.noMerge = true; m.raycast = () => {};
      if (FAR_AO_SKIP) m.userData.aoSkip = true;
      if (p.rig === 'man'){
        if (!man){ man = new THREE.Group(); man.name = 'farPoler' + i; man.position.set(0, 0.10, -0.24); b.add(man); }
        man.add(m);
      } else if (p.rig === 'pole'){
        /* 篙在人身侧（右舷 x +0.09），握点随 hand 升降 */
        pole = new THREE.Group(); pole.name = 'farPole' + i; pole.position.set(0.09, 0.37, -0.18); b.add(pole);
        pole.add(m); poleMesh = m;
      } else {
        if (p.rig === 'sail' && p.g.userData.belly){ sail = m; sail.name = 'farSail' + i; }
        b.add(m);
      }
    }
    const wake = WAKE_ON ? makeWake(i) : null;
    if (wake) b.add(wake);
    const lamp = LAMP_ON ? makeBoatLamp(d.kind, i) : null;
    if (lamp){ b.add(lamp.glow); b.add(lamp.refl); }
    b.scale.setScalar(d.len);
    g.add(b);
    const B = { def: d, obj: b, mats, u: d.u0, man, pole, poleMesh, beat: 0, sail, wake, lamp, ph: i * 1.7 };
    if (pole) applyPole(B, 0);
    return B;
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
  if (FAR_AO_SKIP) m.userData.aoSkip = true;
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
/* 一拍内相位 c 落到 rig 上；返回推力（船速起伏用）。 */
function applyPole(B, c){
  const P = polePose(c);
  B.pole.rotation.x = P.ang;
  B.pole.position.y = P.hand;
  B.poleMesh.position.y = POLE_L * (0.5 - P.slide);   // 篙心相对握点：slide 大 ⇒ 篙往下穿
  B.man.rotation.x = P.lean;
  return P.push;
}
/** 探针 / 调试：读各扁舟此刻的撑篙状态（只读）。 */
export function farPoleState(){
  if (!_boats) return [];
  return _boats.filter(B => B.pole).map(B => ({
    name: B.pole.name, beat: +B.beat.toFixed(4), ang: +B.pole.rotation.x.toFixed(4),
    hand: +B.pole.position.y.toFixed(4), slide: +(0.5 - B.poleMesh.position.y / POLE_L).toFixed(4),
    lean: +B.man.rotation.x.toFixed(4),
  }));
}

/** 每帧：时间 / 天光 → 瀑布与河的 uniform；船沿河推进（世界秒 dt）。 */
export function tickFarWater(dt){
  if (!FARWATER_ON) return;
  _fwU.t.value = (_fwU.t.value + Math.min(0.1, Math.max(0, dt))) % 3600;
  const dm = MAT.distantNear, base = dm && dm.userData.baseColor;
  const amb = base && base.r > 1e-4 ? dm.color.r / base.r : 1;
  _fwU.amb.value = amb;
  if (!_boats || !_curve) return;
  for (const B of _boats){
    let vMul = 1;
    if (B.pole){
      B.beat = (B.beat + dt / B.def.beat) % 1;
      const push = applyPole(B, B.beat + B.def.ph);
      vMul = 1 - SURGE + SURGE * push / PUSH_MEAN;
    }
    B.u += (B.def.v * vMul * dt) / _len;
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
    /* 船会升沉且按船长缩放，水痕/倒影不能照搬船的局部高度；反算局部 y，把世界高度钉在河面。 */
    const waterY = (RIVER_Y + 0.012 - B.obj.position.y) / B.def.len;
    if (B.wake) B.wake.position.y = waterY;
    if (B.lamp) B.lamp.refl.position.y = waterY;
    for (const m of B.mats){
      m.opacity = fade * 0.92;
      m.color.copy(m.userData.base).multiplyScalar(Math.max(0.12, amb));
    }
    B.obj.visible = fade > 0.01;
    if (!B.obj.visible) continue;
    const tt = _fwU.t.value;
    /* 鼓帆：风大帆鼓得深，阵风让腹量慢慢呼吸 */
    if (B.sail){
      const wind = Math.min(2.2, Math.max(0.3, (ENV_REF.cur && ENV_REF.cur.windMul) || 1));
      const belly = 0.035 * wind * (0.80 + 0.20 * Math.sin(tt * 0.9 + B.ph));
      const g = B.sail.geometry, pa = g.attributes.position, base = g.userData.base, w = g.userData.belly;
      for (let j = 0; j < pa.count; j++) pa.array[j * 3] = base[j * 3] + belly * w[j];   // 帆面法线 = 船局部 x
      pa.needsUpdate = true;
    }
    /* 浪痕：随航速明暗（撑篙那一下最清楚），夜里跟天光压暗 */
    if (B.wake){
      const sp = Math.abs(B.def.v * vMul);
      B.wake.material.opacity = fade * Math.min(0.42, 0.10 + 0.32 * sp) * Math.max(0.15, amb);
      B.wake.scale.z = 0.75 + 0.35 * Math.min(1.5, sp);
    }
    /* 渔火 */
    if (B.lamp){
      const on = amb < 0.42;
      const k = on ? Math.min(1, (0.42 - amb) / 0.18) * fade : 0;
      const flick = 0.86 + 0.10 * Math.sin(tt * 7.3 + B.ph) + 0.04 * Math.sin(tt * 17.1 + B.ph * 2);
      B.lamp.glow.visible = B.lamp.refl.visible = k > 0.01;
      B.lamp.glow.material.opacity = k * flick;
      B.lamp.refl.material.opacity = k * 0.45 * flick;
      B.lamp.refl.scale.x = 0.07 * (1 + 0.25 * Math.sin(tt * 2.1 + B.ph));   // 水面轻晃
      if (B.lamp.refl.visible){
        /* 转向相机：倒影永远从灯脚朝观者铺开 */
        const yaw = Math.atan2(camera.position.x - B.obj.position.x, camera.position.z - B.obj.position.z);
        B.lamp.refl.rotation.y = yaw - B.obj.rotation.y;
      }
    }
  }
}
