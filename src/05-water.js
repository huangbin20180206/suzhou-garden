// 05-water: from index.html inline 1062..1435
import { THREE, Reflector } from '../vendor.js';
import { CFG, rnd, rr, TAU, mulberry32, bootMark, HOOKS } from './00-config.js';
import { MAT, WATER_REFLECT_SHADER, waterSurface, setWaterSurface, auxPass, makePondBedTex, WIND } from './01-materials.js';
import { scene, renderer, camera, ACTIVE_QUALITY } from './02-scene.js';
import { mesh, box, makeDrumStoneGeo, makeBalusterPostGeo, makeBalusterFinialGeo, makeBridgeRailGeo, makeKeystoneGeo, makeArchBandGeo } from './03-factory.js';
import { weldErodeStone, BOULDER_LEGACY } from './06h-rock.js';
const STEPS_LEGACY = typeof location !== 'undefined' && /[?&]steps=v2(?:&|#|$)/.test(location.search || '');
/* ══════════════════════════════════════════════════════════════
   5 · 水体 · 桥 · 驳岸
   ══════════════════════════════════════════════════════════════ */

/* 葫芦形池塘轮廓 */
function makePondShape(){
  const s = new THREE.Shape();
  s.moveTo(-16, 0);
  s.bezierCurveTo(-16, 6.4, -12.4, 9.4, -7.2, 9.4);   // 左瓣上半
  s.bezierCurveTo(-3.2, 9.4, -1.2, 5.2, 0, 4.1);       // 收腰
  s.bezierCurveTo(1.4, 3.0, 4.2, 6.2, 9.2, 6.2);       // 右瓣上半
  s.bezierCurveTo(13.2, 6.2, 15.4, 3.2, 15.4, 0);      // 右端
  s.bezierCurveTo(15.4, -3.2, 13.2, -6.2, 9.2, -6.2);  // 右瓣下半
  s.bezierCurveTo(4.2, -6.2, 1.4, -3.0, 0, -4.1);      // 收腰
  s.bezierCurveTo(-1.2, -5.2, -3.2, -9.4, -7.2, -9.4); // 左瓣下半
  s.bezierCurveTo(-12.4, -9.4, -16, -6.4, -16, 0);
  return s;
}
const POND_SHAPE = makePondShape();
export const POND_PTS = POND_SHAPE.getPoints(160);   // 用于驳岸布石

/* 池形内外判定（坐标相对池心 0,0） */
export function insidePond(x, y){
  const poly = POND_PTS;
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++){
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}

/* 池岸半径表：从池心按角度射线求到岸线的距离 */
export const POND_RADII = (()=>{
  const N = 160, res = new Float32Array(N);
  for (let k = 0; k < N; k++){
    const a = (k / N) * TAU;
    const dx = Math.cos(a), dy = Math.sin(a);
    let r = 0;
    for (let s = 0.4; s < 22; s += 0.2){
      if (!insidePond(dx * s, dy * s)) break;
      r = s;
    }
    res[k] = r * 0.92;                        // 留余量贴岸
  }
  return res;
})();

/* 地面高度函数：自然微起伏 + 池内下挖（保证不冒出水面）。
   ⚠️ 与 07-ground 的 makeGround 共用同一实现，勿两处手抄（会漂）——
      放 05 是因为它依赖 POND_RADII（05 定义），而 07 已经 import 05（反向 import 会成环）。
   ⚠️ 表达式必须与 makeGround 原实现逐字同序（否则地面网格每个顶点的 float 变了，
      所有与地形有关的像素门/装配都会跟着动）。bank（池岸草环）外缘用它贴地。 */
export function groundHeight(x, z){
  const h = Math.sin(x * 0.19) * 0.28 + Math.cos(z * 0.16) * 0.24 + Math.sin((x + z) * 0.09) * 0.16;
  const dx = x, dz = z - 3.0;
  let ang = Math.atan2(dz, dx);
  if (ang < 0) ang += TAU;
  const ri = Math.min(POND_RADII.length - 1, Math.floor(ang / TAU * POND_RADII.length));
  const d = Math.hypot(dx, dz) / Math.max(0.5, POND_RADII[ri]);
  const dip = d < 1.35 ? (1 - d / 1.35) * 2.2 : 0;
  return h - 0.34 - dip;
}

/* 池底：径向网格 + 碗形。原来是 ShapeGeometry 的**一整块平面**（还只有外轮廓顶点），
   既无法做出深度变化，也没法位移成缓坡 —— 低头看就是一块均匀的深色板。
   这里改成「角向 128 × 径向 24」的网格：中心最深、向岸抬升，并带轻微起伏。 */
function makePondBed(shoreY = 0.34, maxDepth = 1.45){
  const NA = 128, NR = 24;
  const verts = [], uvs = [], idx = [];
  for (let i = 0; i <= NR; i++){
    const u = i / NR;
    for (let k = 0; k <= NA; k++){
      const a = (k / NA) * TAU;
      /* ⚠️ 角向最后一列（k=NA, a=TAU）必须回到 k=0 的半径：原来的 min() 钳位让同一个
         角度用到了 POND_RADII[len-1]，与 k=0 的 POND_RADII[0] 差一个台阶 ——
         池底沿 +x 轴有一条径向接缝。取模就周期闭合了。 */
      const ri = Math.floor((a / TAU) * POND_RADII.length) % POND_RADII.length;
      const R = POND_RADII[ri];
      // u=0 直接收到一点，把原来 3cm 的中央开口封掉（一圈顶点重合，退化三角形无害）
      const r = R * u;
      const y = -(shoreY + (maxDepth - shoreY) * Math.sqrt(Math.max(0, 1 - u * u)));
      const wob = 0.055 * Math.sin(a * 5 + u * 7) * u;      // 轻微淤积起伏
      verts.push(Math.cos(a) * r, y + wob, Math.sin(a) * r);
      uvs.push(Math.cos(a) * r * 0.16, Math.sin(a) * r * 0.16);
    }
  }
  for (let i = 0; i < NR; i++){
    for (let k = 0; k < NA; k++){
      const a0 = i * (NA + 1) + k, b0 = a0 + 1;
      const c0 = (i + 1) * (NA + 1) + k, d0 = c0 + 1;
      idx.push(a0, b0, c0,  b0, d0, c0);       // 绕序保证法线朝上
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ══ 水面真折射（P2-5）══
   水面下其实是另一张贴图：「从水面上方俯视的池底」。用一架**只看水下层**的正交
   相机单独渲染（池底 + 锦鲤 + 泳龟 + 水草），水面 shader 再按波纹把采样 UV 掰弯
   后取它 —— 这才是「透过水面看到水底在晃」，而不是把反射图平移一下装样子。
   ⚠️ 只渲水下那一层是全部意义所在：靠 layer 隔离（折射相机只看 LAYER_REFRACT），
      水面 / 天空 / 建筑 / 睡莲叶全都不进这张贴图，否则就是「水底里映着屋顶」。
   ⚠️ 与平面反射（Reflector，把整场景再渲一遍）是两回事：折射只渲水下几十个网格、
      半分辨率、不渲阴影，核显档也开得起（Reflector 在核显档是被关掉的）。
   ⚠️ layer **不被子节点继承**：异步挂上来的锦鲤/泳龟必须在挂载的那一处补打标记
      （06-vegetation 的锦鲤回调、08 的泳龟回调），漏了就是「水底没有鱼」——静默。 */
export const LAYER_REFRACT = 3;
let refractRT = null, refractCam = null, refractReady = false;
export const REFRACT_ON = (()=>{ try { return !/[?&]refract=0/.test(location.search); } catch { return true; } })();
/* 折射贴图覆盖的世界包围盒（池心 z=+3；POND_SHAPE 外扩 0.4m，给边缘扭曲采样留余量）。
   ⚠️ 必须沿池心**对称**：正交相机的 left/right/top/bottom 是**相机空间**量，而相机
      架在 (0,10,3) 看向 (0,0,3) → 相机空间 x = −世界x、y = 世界z − 3。原来直接把
      世界包围盒 [−16.4, 15.8]×[−6.8, 12.8] 塞进去，视锥在世界 z 上就只盖 [−9.8, 9.8]
      （池北大半截在视锥外）、x 整体偏 0.6m —— 贴图没画错，是「世界→纹素」换算对不上，
      鱼全数读在池底上（复核工具 `probe/_refract-map-check.mjs`：往已知世界坐标放标记、
      扫贴图质心，对「世界坐标 / 漏池心偏移 / x 镜像」三个假设算距离 —— 一次定案）。
      沿池心对称后，相机空间与世界只差一个池心平移 + x 镜像，shader 的 UV 换算才成立。 */
const PBOX = { minX: -16.4, maxX: 16.4, minZ: -6.8, maxZ: 12.8 };
const PBW = PBOX.maxX - PBOX.minX, PBD = PBOX.maxZ - PBOX.minZ;
const REFRACT_CLEAR = 0x1C2E29;        // 包围盒外缘的深水底色（边缘扭曲采样会带到）
const BANK_ROCK_HI = (() => { try { return /[?&]bankrock=hi(?:&|#|$)/.test(location.search); } catch { return false; } })();
const REFRACT_CULL = (() => { try { return !/[?&]refractcull=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
const WATER_FOG = (() => { try { return !/[?&]waterfog=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
const _bankRockSwaps = [], _refractFrus = new THREE.Frustum(), _refractProj = new THREE.Matrix4();
const _pondBox3 = new THREE.Box3(new THREE.Vector3(PBOX.minX, -2, PBOX.minZ), new THREE.Vector3(PBOX.maxX, 1, PBOX.maxZ));
let _refractCulled = false;

export function markUnderwater(root){
  if (!root) return;
  root.traverse(o => { o.layers.enable(LAYER_REFRACT); });
}

function setupRefraction(water){
  if (!REFRACT_ON || refractRT) return;
  const texW = ACTIVE_QUALITY.refraction;
  /* UnsignedByte 而非 HalfFloat：池底视图是 LDR 内容，8 位足够；HalfFloat 贴图
     在 readPixels 时要求 Uint16Array 读回，门禁多一道转换，且显存翻倍。 */
  refractRT = new THREE.WebGLRenderTarget(texW, Math.round(texW * PBD / PBW),
                                          { type: THREE.UnsignedByteType });
  /* 折射贴图要经水面以斜角采样，没 mipmap 会让池底纹理在平视时闪成一片噪点 */
  refractRT.texture.generateMipmaps = true;
  refractRT.texture.minFilter = THREE.LinearMipmapLinearFilter;
  refractRT.texture.wrapS = refractRT.texture.wrapT = THREE.ClampToEdgeWrapping;
  /* left/right/top/bottom 是相机空间：相机在 (0,10,3) 看池心，相机空间 x=−世界x、
     y=世界z−3。要贴图沿池心对称覆盖世界包围盒，就传**半宽/半深**而不是世界边界。 */
  refractCam = new THREE.OrthographicCamera(-PBW / 2, PBW / 2, PBD / 2, -PBD / 2, 4, 18);
  refractCam.position.set(0, 10, 3);
  refractCam.up.set(0, 0, 1);
  refractCam.lookAt(0, 0, 3);
  refractCam.layers.set(LAYER_REFRACT);      // 只看水下层：水面/天空/建筑自动缺席
  refractCam.updateProjectionMatrix();
  camera.layers.enable(LAYER_REFRACT);       // 主相机照旧看得到它们（不能把鱼从主画面里弄没了）
  const u = water.material.uniforms;
  u.uRefract.value = refractRT.texture;
  u.uPondMin.value.set(PBOX.minX, PBOX.minZ);
  u.uPondSize.value.set(PBW, PBD);
}

  const _clearColor = new THREE.Color();
/* polish11 · HOT-4（2026-12-08）：折射 pass 静止节流。主相机静止时每 REFRACT_STATIC_EVERY 帧刷一次；
   首帧 / 恢复后（refractReady=false）、相机移动、或 HOOKS.waterBusy 时每帧必刷。 */
const REFRACT_STATIC_EVERY = 3;
let _reflTick = 0;
let _refractPrevCam = null;
function _mainCamStill(){
  const p = camera.position, q = camera.quaternion;
  if (!_refractPrevCam){
    /* 首帧只取快照、返回 false（必须刷）：与 05-water 反射那套 prevCam 语义一致。 */
    _refractPrevCam = new Float64Array([p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
    return false;
  }
  const still = Math.abs(p.x - _refractPrevCam[0]) < 0.02 && Math.abs(p.y - _refractPrevCam[1]) < 0.02
             && Math.abs(p.z - _refractPrevCam[2]) < 0.02
             && Math.abs(q.x - _refractPrevCam[3]) < 0.004 && Math.abs(q.y - _refractPrevCam[4]) < 0.004
             && Math.abs(q.z - _refractPrevCam[5]) < 0.004 && Math.abs(q.w - _refractPrevCam[6]) < 0.004;
  _refractPrevCam[0] = p.x; _refractPrevCam[1] = p.y; _refractPrevCam[2] = p.z;
  _refractPrevCam[3] = q.x; _refractPrevCam[4] = q.y; _refractPrevCam[5] = q.z; _refractPrevCam[6] = q.w;
  return still;
}
export function renderRefraction(){
  if (!REFRACT_ON || !refractRT) return;
  /* 节流：相机静止 ⇒ 每 REFRACT_STATIC_EVERY 帧刷一次；否则每帧刷。判据见上方长注释。 */
  const still = _mainCamStill();
  const busy = HOOKS.waterBusy?.() === true;
  if (refractReady && !busy && REFRACT_CULL){
    _refractProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _refractFrus.setFromProjectionMatrix(_refractProj);
    if (!_refractFrus.intersectsBox(_pondBox3)){ _refractCulled = true; return; }
  }
  const throttled = refractReady && still && !busy && !_refractCulled;
  _refractCulled = false;
  if (throttled && (_reflTick % REFRACT_STATIC_EVERY) !== 0){ _reflTick++; return; }
  _reflTick++;
  /* 与 Reflector 同一套保存/还原：渲完贴图把渲染器状态原样放回去。
     ⚠️ 阴影必须关掉自动更新 —— 折射相机也要跑一遍 renderer.render，
        不关等于每帧多渲一张 6144² 阴影图（池底/鱼/草本来就不投也不接收阴影）。
     ⚠️ 清屏色必须在 setRenderTarget **之前**设：r184 的 setRenderTarget 在
        autoClear=true 时会顺手按当前清屏色清一遍目标。 */
  const prevTarget = renderer.getRenderTarget();
  const prevAuto = renderer.shadowMap.autoUpdate;
  renderer.getClearColor(_clearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(REFRACT_CLEAR, 1);
  renderer.setRenderTarget(refractRT);
  renderer.state.buffers.depth.setMask(true);
  if (!BANK_ROCK_HI) for (const b of _bankRockSwaps) b.inst.geometry = b.lo;
  try { renderer.render(scene, refractCam); }
  finally {
    if (!BANK_ROCK_HI) for (const b of _bankRockSwaps) b.inst.geometry = b.hi;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(_clearColor, prevClearAlpha);
    renderer.shadowMap.autoUpdate = prevAuto;
  }
  if (!refractReady){
    refractReady = true;                     // 首张贴图到位之前水面走老逻辑（uRefractOn 仍为 0）
    if (waterSurface) waterSurface.material.uniforms.uRefractOn.value = 1;
  }
}
export function refractInfo(){
  return { on: REFRACT_ON, ready: refractReady, layer: LAYER_REFRACT,
           texW: refractRT ? refractRT.width : 0, texH: refractRT ? refractRT.height : 0,
           box: PBOX };
}
export function getRefractRT(){ return refractRT; }
/* 上下文恢复（2026-11-28 · polish3，所有者 water）：反射下一帧必刷；折射 RT 内容已空 ⇒
   先关 uRefractOn 回老逻辑，等 renderRefraction 渲完第一张新贴图再打开（与开机首帧同一条路径）。
   只置标记、不新建任何对象 ⇒ 多次恢复不增长资源。 */
export function invalidateWaterAfterContext(){
  const out = { reflect: false, refract: false };
  if (waterSurface && waterSurface.userData.invalidateReflect){ waterSurface.userData.invalidateReflect(); out.reflect = true; }
  if (refractRT){
    refractReady = false;
    _refractPrevCam = null;          // 恢复后按"首帧"处理：下一步必刷，且重新取相机快照
    _reflTick = 0;
    _refractCulled = false;
    if (waterSurface) waterSurface.material.uniforms.uRefractOn.value = 0;
    out.refract = true;
  }
  return out;
}

export function makePond(){
  const g = new THREE.Group();
  // 水面：平面反射（镜像渲染整场景），非透明材质但按菲涅尔调 alpha 以便看见水下鱼
  const wGeo = new THREE.ShapeGeometry(POND_SHAPE, 40);
  // ⚠️ 不要把旋转烘进几何。Reflector 是从 matrixWorld 推镜面法线的：
  //     normal = (0,0,1) 经 matrixWorld 的旋转部分变换。烘进几何后 matrixWorld
  //     只剩平移，法线退化成水平的 (0,0,1)，于是它的「是否背对相机」判据变成了
  //     「相机在池塘哪一侧」——相机在池北时会直接 return 不更新反射贴图，
  //     水面便采样到过期贴图（用新投影矩阵采旧画面，UV 全错）而拖出紫色。
  //     改为给 mesh 加旋转，matrixWorld 里就有正确的 up 法线了。
  const water = new Reflector(wGeo, {
    textureWidth: ACTIVE_QUALITY.reflection || 512,
    textureHeight: ACTIVE_QUALITY.reflection || 512,
    clipBias: 0.004,
    color: 0x2B4B41,          // 深水自色（0x14201E → 0x1C2E29 → 0x25443C → 0x2B4B41：2026-10-28 再提一档，俯视别再是黑洞）
    shader: WATER_REFLECT_SHADER,
  });
  water.material.transparent = true;
  water.material.depthWrite = false;
  water.material.fog = WATER_FOG;
  water.rotation.x = -Math.PI / 2;          // 旋转放在 mesh 上，而不是烘进几何
  water.position.set(0, CFG.water + 0.06, 3.0);
  water.name = 'waterSurface';
  water.receiveShadow = false;
  // 核显档：跳过平面反射的镜像渲染（这是核显上最大的一笔开销）
  // 高档位：只在**主 pass**里刷新反射，辅助 pass（AO 的法线/深度）里不刷（见 GTAO wrapper）
  const reflectOnce = water.onBeforeRender.bind(water);
  /* ── 反射按需更新（2026-09-24 · 计划书第 2 项）──────────────────────────────
     现状：高档位下水面的平面反射**每帧**把整场景再渲一遍（这是高档位最大的一笔开销之一；
     核显档直接关掉，见下）。但"观景态"（相机静止 + 水面静默）不需要每帧刷。
     ⚠️ 反过来**必须**留一条无条件的每帧路径：人对反射滞后的容忍度极低 ——
        计划书 v2.0 补注明确写着"快速拖动时'慢半拍'一定会被感知"，所以相机一动就每帧。
     三条任一成立即每帧：
       ① 相机位移/转角超过阈值（每帧比一次；阈值取得很小 ⇒ 只有真静止才算"静止"）；
       ② 水面活跃：雨（ENV.cur.rainAmount）、涟漪池（雨痕/鱼跃/点击）、时光流转（REEL.on）
          —— 判断源复用既有状态、不新增，经 HOOKS 读（05 不能 import 06/12，会成环）；
       ③ 长曝光合成：那是一次**同步堆积循环**（每步推时间再渲一帧），必须每步都刷，
          由调用方在 `waterSurface.userData.reflectEveryFrame` 上打标记。
     都不成立时才降频到每 REFLECT_STATIC_EVERY 帧一次（观景态，反射里只剩风摆植被这类慢动作）。
     停滞上限 = REFLECT_STATIC_EVERY 帧（60fps 下 ~50ms），肉眼不可辨。 */
  const REFLECT_STATIC_EVERY = 3;
  const MOVE_POS = 0.0015, MOVE_ROT = 0.0008;   // ≈9cm/s、≈2.7°/s 即视为"在动"
  const SETTLE_FRAMES = 12;                     // 停下后再保持每帧 12 帧，让最后位置/涟漪落定
  /* ⚠️ 先把主相机存成常量：`reflectAdaptive` 的参数也叫 camera（onBeforeRender 的签名），
     直接比 `camera === camera` 会永远为真（遮蔽）。 */
  const mainCam = camera;
  let prevCam = null, settle = SETTLE_FRAMES, tick = 0;
  /* polish11 · HOT-2（2026-12-08）：相机快照改预分配 Float64Array。
     旧版每帧 `prevCam = [...]` 新建 7 元数组 —— 拖动/运镜时 60 次/s 的分配，
     而这里只做"与上一帧比大小"。判据与阈值一字未动。 */
  const camSnap = new Float64Array(7);
  const reflectAdaptive = (renderer, scene, camera) => {
    if (auxPass) return;                        // 辅助 pass（AO 的法线/深度）里不刷
    /* ⚠️ 只认**主相机**（2026-09-24 修）：`onBeforeRender` 每帧会被调用多次
       （主 pass + 折射 pass 各一遍），而折射 pass 用的是**另一台**相机（refractCam，正交）。
       原来不区分相机 ⇒ "上一帧相机"在主相机与折射相机之间反复比 ⇒ **每帧都判为"在动"**
       ⇒ 降频永不生效（门禁实测：静止态仍 100% 满速）。而反射贴图是给**主画面**用的，
       折射 pass 里根本不需要它 ⇒ 直接跳过（顺带省掉一次整场景重渲）。
       门禁读的 `reflectCount` 只统计"真的渲了几次反射"，见下。 */
    if (camera !== mainCam) return;
    const p = camera.position, q = camera.quaternion;
    let moved = !prevCam;                       // 首帧必须刷
    if (prevCam){
      moved = Math.abs(p.x - prevCam[0]) > MOVE_POS || Math.abs(p.y - prevCam[1]) > MOVE_POS
           || Math.abs(p.z - prevCam[2]) > MOVE_POS
           || Math.abs(q.x - prevCam[3]) > MOVE_ROT || Math.abs(q.y - prevCam[4]) > MOVE_ROT
           || Math.abs(q.z - prevCam[5]) > MOVE_ROT || Math.abs(q.w - prevCam[6]) > MOVE_ROT;
    }
    camSnap[0] = p.x; camSnap[1] = p.y; camSnap[2] = p.z;
    camSnap[3] = q.x; camSnap[4] = q.y; camSnap[5] = q.z; camSnap[6] = q.w;
    prevCam = camSnap;                               // 只需非空标记；内容在 camSnap 里就地更新
    const busy = water.userData.reflectEveryFrame === true || HOOKS.waterBusy?.() === true;
    const doReflect = () => {
      water.userData.reflectCount = (water.userData.reflectCount || 0) + 1;   // 门禁/诊断读
      HOOKS.bankRockProxy?.(true);
      try { reflectOnce(renderer, scene, camera); } finally { HOOKS.bankRockProxy?.(false); }
    };
    if (moved || busy){ settle = SETTLE_FRAMES; doReflect(); return; }
    if (settle > 0){ settle--; doReflect(); return; }
    if ((tick++ % REFLECT_STATIC_EVERY) === 0) doReflect();
  };
  /* 上下文恢复（2026-11-28 · polish3）：镜像 RT 的 GL 句柄由 three 重建但像素是空的；
     清掉相机快照 ⇒ 下一主 pass 按"首帧"必刷，并保持 SETTLE 帧每帧刷。 */
  water.userData.invalidateReflect = () => { prevCam = null; settle = SETTLE_FRAMES; };
  if (!ACTIVE_QUALITY.reflection){
    water.onBeforeRender = () => {};
    water.material.uniforms.uReflMix.value = 0;
  } else {
    water.onBeforeRender = reflectAdaptive;
  }
  setWaterSurface(water);
  setupRefraction(water);                    // 折射相机 + 池底贴图，创建一次、接好 uniform
  g.add(water);
  pondBed(g);   // 批六十三：原 L342–378（37 行池底 + 水下焦散）原样抽去同文件私有 pondBed(g)
  pondBankRing(g);   // 批六十三：原 L379–424（46 行岸草缓坡环）原样抽去同文件私有 pondBankRing(g)
  return g;
}

/* 批六十三：池底碗形（原 makePond 内联 L342–378，37 行，原缩进逐行搬出、逐令牌未改）。
   带纹理的池底碗 + 水下焦散 onBeforeCompile（世界坐标 + WIND.uTime 驱动）/ 入折射层 markUnderwater。
   只读模块级 makePondBedTex / THREE / WIND / mesh / makePondBed / CFG / markUnderwater 与形参 g。 */
function pondBed(g){
  /* 池底：带纹理的碗形。原来是一块 color:0x1A2422 的平面 —— 低头看就是一片黑。 */
  const bedTex = makePondBedTex();
  const bedMat = new THREE.MeshStandardMaterial({
    map: bedTex, color: 0xFFFFFF, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.32,
  });
  /* 水下焦散：光斑由世界坐标 + 时间驱动，注入到 diffuse。
     这是「水下有光在晃」最便宜的实现，也让池底不再是死板的一块。 */
  bedMat.onBeforeCompile = (shader)=>{
    shader.uniforms.uTime = WIND.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBedW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBedW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const cau = [
      'varying vec3 vBedW;',
      'uniform float uTime;',
      'float causticPat(vec2 p, float t){',
      '  vec2 i = p; float c = 1.0; float inten = 0.0045;',
      '  for (int n = 0; n < 4; n++){',
      '    float ti = t * (1.0 - (3.5 / float(n + 1)));',
      '    i = p + vec2(cos(ti - i.x) + sin(ti + i.y), sin(ti - i.y) + cos(ti + i.x));',
      '    c += 1.0 / length(vec2(p.x / (sin(i.x + ti) / inten), p.y / (cos(i.y + ti) / inten)));',
      '  }',
      '  c /= 4.0; c = 1.17 - pow(c, 1.4);',
      '  return clamp(pow(abs(c), 8.0), 0.0, 1.5);',
      '}',
    ].join('\n');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + cau)
      .replace('#include <color_fragment>',
               '#include <color_fragment>\n' +
               '  float cau = causticPat(vBedW.xz * 1.25, uTime * 0.5);\n' +
               '  diffuseColor.rgb *= (0.85 + 0.60 * cau);');
  };
  const bed = mesh(makePondBed(0.95, 1.80), bedMat, { cast:false, receive:false, name:'pondBed' });
  bed.position.set(0, CFG.water, 3.0);
  markUnderwater(bed);                        // 池底入折射层（材质唯一，不会被 mergeStatics 并走）
  g.add(bed);
}
/* 批六十三：池岸缓坡草环（原 makePond 内联 L379–424，46 行，原缩进逐行搬出、逐令牌未改）。
   POND_PTS×1.14 外圈挖掉池面、逐顶点判内外缘把外缘贴回 groundHeight、noMerge 保留可独立操作。
   只读模块级 THREE / POND_PTS / groundHeight / CFG / MAT / mesh 与形参 g。 */
function pondBankRing(g){
  // 池岸缓坡：只保留岸边草环（挖掉池面），否则水下会透出草纹像草地
  const bankOuter = new THREE.Shape();
  POND_PTS.forEach((p, i)=>{
    const x = p.x * 1.14, y = p.y * 1.14;
    i === 0 ? bankOuter.moveTo(x, y) : bankOuter.lineTo(x, y);
  });
  const bankInner = new THREE.Path();
  for (let i = POND_PTS.length - 1; i >= 0; i--){
    const p = POND_PTS[i];
    i === POND_PTS.length - 1 ? bankInner.moveTo(p.x, p.y) : bankInner.lineTo(p.x, p.y);
  }
  bankOuter.holes.push(bankInner);
  const bankGeo = new THREE.ShapeGeometry(bankOuter, 8);
  bankGeo.rotateX(-Math.PI/2);
  /* 岸草环坡度（2026-09-24 · 计划书 #13）：原来整圈平铺在 y=+0.02 —— 池岸线处地面已被
     下挖（dip 区延伸到 1.24× 岸线、深达 ~0.5-0.9m），平板外缘悬在草地上方（低机位可见黑缝，
     `_bank-ab.mjs` 测得 bbox y 跨度=0、在 (0,0.02,3)）。改成真"池岸缓坡"：
     内缘（水边）留在水位 +0.02 不动（保住"遮水岸交界草纹"的原职责），外缘贴回 groundHeight
     ⇒ 与地形无缝衔接、任意方向不外露缝隙。只有外缘顶点改 y，内缘顶点保持 y=0。
     ⚠️ 逐顶点判内外缘：ShapeGeometry 的顶点只在内外两条轮廓上（无内插点），
        取"到 POND_PTS（内）/ POND_PTS×1.14（外）"最近的那个归类。 */
  const bankPos = bankGeo.attributes.position;
  const BK_Y = CFG.water + 0.02;
  for (let i = 0; i < bankPos.count; i++){
    const vx = bankPos.getX(i), vz = bankPos.getZ(i);
    const ys = -vz;                                   // 形状空间 y（rotateX 后 z = -y）
    let dIn = 1e18, dOut = 1e18;
    for (let k = 0; k < POND_PTS.length; k++){
      const q = POND_PTS[k];
      const a = vx - q.x, b = ys - q.y, c = vx - q.x * 1.14, e = ys - q.y * 1.14;
      const di = a * a + b * b, do_ = c * c + e * e;
      if (di < dIn) dIn = di;
      if (do_ < dOut) dOut = do_;
    }
    if (dOut < dIn)                                  // 外缘：贴回地面高度
      bankPos.setY(i, groundHeight(vx, 3.0 + vz) - BK_Y);
  }
  bankGeo.computeVertexNormals();
  const bank = mesh(bankGeo, MAT.grass, { cast:false });
  bank.position.set(0, BK_Y, 3.0);
  /* 岸草环与别处共用 MAT.grass，会被 mergeStatics 并进静态大网。
     不 markUnderwater：岸草环是岸边的草，不在水下，不应进入折射贴图。
     冬季 MAT.grass 变白（积雪）后，若留在折射层会在水面形成明显的白色异常。
     noMerge 保留：防止几何合并导致后续如果需要独立操作 bank 时找不到它。 */
  bank.userData.noMerge = true;
  g.add(bank);
}

/* 太湖石驳岸：沿池边实例化圆润卧石（水流冲刷感）。
   2026-09-26 要点（勿回退）：轮廓圆润而非低模碎石；色相亮度压到 0.30~0.48 防正午泛白；
   y ∈ [-0.34,-0.02]、竖向 0.5~0.75 作低矮卧石；尺寸与步距 2 不放大（放大反而更挤）。
   主/反射/阴影保留原版高模；384×229 折射 pass 临时换低模代理（?bankrock=hi 回高模）。 */
export function makeBankRocks(){
  const geos = [
    new THREE.SphereGeometry(1, 14, 10),        // 圆润主体（水流冲刷的卵石感）
    new THREE.IcosahedronGeometry(1, 2),        // 略带回棱的次体，破除"全是球"的规整
    new THREE.SphereGeometry(1, 10, 7),         // 小体量填充
  ];
  /* polish10b：旧版逐顶点随机扰动会撕开接缝；保留 rr 空转以防全局流漂移，改用焊合溶蚀（?boulder=ico 回旧）。 */
  geos.forEach((g, gi)=>{
    const p = g.attributes.position;
    if (BOULDER_LEGACY){
      for (let i = 0; i < p.count; i++){        // 轻微扰动 → 自然河石（幅度比旧版收窄）
        const n = rr(0.94, 1.07);
        p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * rr(0.62, 0.80), p.getZ(i) * n);
      }
      g.computeVertexNormals();
      return;
    }
    for (let i = 0; i < p.count; i++){ rr(0.94, 1.07); rr(0.62, 0.80); }
  });
  if (!BOULDER_LEGACY){
    geos[0] = weldErodeStone(new THREE.SphereGeometry(1, 26, 16), { seed: 41, amp: 0.09, freq: 1.6, ySq: 0.71 });
    geos[1] = weldErodeStone(new THREE.IcosahedronGeometry(1, 7),  { seed: 42, amp: 0.13, freq: 2.0, ySq: 0.71 });
    geos[2] = weldErodeStone(new THREE.SphereGeometry(1, 18, 12), { seed: 43, amp: 0.08, freq: 1.4, ySq: 0.71 });
  }
  const loGeos = !BOULDER_LEGACY && !BANK_ROCK_HI ? [
    weldErodeStone(new THREE.SphereGeometry(1, 10, 7), { seed: 41, amp: 0.09, freq: 1.6, ySq: 0.71 }),
    weldErodeStone(new THREE.IcosahedronGeometry(1, 2), { seed: 42, amp: 0.13, freq: 2.0, ySq: 0.71 }),
    weldErodeStone(new THREE.SphereGeometry(1, 8, 6),  { seed: 43, amp: 0.08, freq: 1.4, ySq: 0.71 }),
  ] : null;
  const buckets = geos.map(()=> []);
  const N = POND_PTS.length;
  for (let i = 0; i < N; i += 2){             // 步距保持 2（实测放大尺寸时改 3/4 都会更挤）
    const p = POND_PTS[i];
    const jitter = rr(0.88, 1.04);
    const x = p.x * jitter, z = p.y * jitter + 3.0;
    const k = (rnd()*3)|0;
    buckets[k].push({
      x, y: rr(-0.34, -0.02), z,                // ③ 只露低矮背脊，接近真实汀岸卧石
      s: rr(0.30, 0.58), ry: rr(0, TAU),        // ⚠️ 尺寸保持接近原版（放大反而更挤）
    });
  }
  const group = new THREE.Group();
  buckets.forEach((list, gi)=>{
    if (!list.length) return;
    const inst = new THREE.InstancedMesh(geos[gi], MAT.riverStone, list.length);
    inst.castShadow = false; inst.receiveShadow = true;
    const m = new THREE.Matrix4(), pv = new THREE.Vector3(),
          q = new THREE.Quaternion(), sv = new THREE.Vector3();
    const col = new THREE.Color();
    list.forEach((it, i)=>{
      pv.set(it.x, it.y, it.z);
      q.setFromEuler(new THREE.Euler(rr(-0.18,0.18), it.ry, rr(-0.18,0.18)));
      sv.set(it.s*rr(0.9,1.3), it.s*rr(0.5,0.75), it.s*rr(0.9,1.3));   // ③ 更扁：卧石而非立石
      m.compose(pv, q, sv); inst.setMatrixAt(i, m);
      /* ② 与汀步石同口径压暗（0.26~0.46）：汀步当年从 0.60~0.80 压到 0.28~0.54
         才把中位亮度从 83 拉到 66；驳岸石此前没压，实测同样偏白。 */
      col.setHSL(0.09, 0.06, rr(0.30, 0.48));
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
    if (loGeos) _bankRockSwaps.push({ inst, hi: geos[gi], lo: loGeos[gi] });
  });
  HOOKS.bankRockProxy = (lo) => { if (!BANK_ROCK_HI) for (const b of _bankRockSwaps) b.inst.geometry = lo ? b.lo : b.hi; };
  /* 驳岸石入折射层：jitter 取 0.86~1.06（岸线内外摆动）× y 取 -0.28~+0.12，
     所以**约三分之一落在岸线内侧、石体下半截真的沉在水里**（最深约 1m）。
     不打标记的话，透过水看池边那圈石头会在水面处被齐刷刷切断
     （探针 `probe/refract-coverage.mjs` 实测：三张实例化网格下探 0.89~1.01m）。
     代价是岸上那部分石头也会被渲进"水下世界"贴图 —— 正交俯视相机分不出水线上下，
     这是本方案固有的取舍，与池中立峰/伴石一致。 */
  markUnderwater(group);
  return group;
}


/* 汉白玉单孔拱桥 */
const BRIDGE_SEG_HI = typeof location === 'undefined' || new URLSearchParams(location.search).get('bridgeseg') !== 'low';
const BRIDGE_CRAFT_HI = typeof location === 'undefined' || new URLSearchParams(location.search).get('bridgecraft') !== 'legacy';
export function makeArchBridge(){
  const g = new THREE.Group();
  const span = 9.4, rise = 2.1, thick = 2.4;

  /* ⚠️ 拱洞高度必须**从桥身轮廓反推**，不能独立拍。桥身是贝塞尔拱（端点 rise*0.62、
     控制点 rise*0.98），拱顶 = (0.62 + 3×0.98 + 3×0.98 + 0.62)/8 × rise = 0.89·rise = 1.869。
     原来拱洞半径单独取 span*0.29 → 洞顶 = 0.05 + 2.726 = **2.776**，比桥身拱顶还高 0.9m：
     洞口穿出桥面，锁石（2.876）与拱券带浮在桥面上方 0.7m。 */
  const bodyCrown = (0.62 + 3 * 0.98 + 3 * 0.98 + 0.62) / 8 * rise;
  const ARCH_MIN = 0.30;                 // 洞顶到桥身顶面至少留的结构厚度

  // 侧面轮廓：外矩形 + 弧形桥面 + 半圆拱洞
  const s = new THREE.Shape();
  s.moveTo(-span/2, 0);
  s.lineTo(-span/2, rise * 0.62);
  // 桥面弧线
  s.bezierCurveTo(-span*0.3, rise*0.98, span*0.3, rise*0.98, span/2, rise*0.62);
  s.lineTo(span/2, 0);
  s.lineTo(span/2 - 1.1, 0);
  // 拱洞（半圆）
  const hole = new THREE.Path();
  const hcy = 0.05;
  const hr = Math.max(0.8, bodyCrown - ARCH_MIN - hcy);   // 见上方推导
  hole.moveTo(-hr, hcy);
  hole.absarc(0, hcy, hr, Math.PI, 0, true);
  hole.lineTo(hr, hcy);
  hole.lineTo(-hr, hcy);
  s.holes.push(hole);
  s.lineTo(-span/2, 0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, { depth:thick, bevelEnabled:false, curveSegments:24 });
  geo.translate(0, 0, -thick/2);
  const body = mesh(geo, MAT.marble, { name:'bridgeBody' });
  g.add(body);

  // 桥面石板（沿弧线）
  /* ⚠️ 桥面拱顶要落在**桥身拱顶之上一点点**：原来用 rise*1.0 = 2.10，比桥身拱顶 1.869
     高 0.23 —— 中间是一条透空的缝（低侧视角能看见桥面悬在桥身上）。 */
  const deckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-span/2, rise*0.62, 0),
    new THREE.Vector3(0, bodyCrown + 0.10, 0),
    new THREE.Vector3(span/2, rise*0.62, 0),
  ]);
  const N = 28;                              // 石板加密，消除台阶感
  for (let i = 0; i < N; i++){
    const t = (i + 0.5)/N;
    const pt = deckCurve.getPoint(t);
    const tan = deckCurve.getTangent(t);
    const slab = mesh(box(span/N * 1.12, 0.13, thick + 0.3), MAT.marble, { name:'deckSlab' });
    slab.position.set(pt.x, pt.y + 0.065, 0);
    slab.rotation.z = Math.atan2(tan.y, tan.x);
    g.add(slab);
  }
  // 桥身装饰：拱洞两侧的雕花束腰 + 梯形锁石
  const keyGeo = BRIDGE_CRAFT_HI ? makeKeystoneGeo() : box(0.26, 0.4, 0.18);
  const bandGeo = BRIDGE_CRAFT_HI ? makeArchBandGeo(hr) : new THREE.TorusGeometry(hr + 0.02, 0.07, BRIDGE_SEG_HI ? 12 : 6, 28, Math.PI);
  [-1, 1].forEach(zs=>{
    const band = mesh(bandGeo, MAT.marble, { name:'archBand' });
    band.position.set(0, hcy, zs * (thick / 2 + 0.02));
    g.add(band);
    const key = mesh(keyGeo, MAT.marble, { name:'keystone' });
    key.position.set(0, hcy + hr + 0.1, zs * (thick / 2 + 0.06));
    g.add(key);
  });

  bridgeOrnament(g, deckCurve, span, rise, thick, hr, hcy);   // 批五十二：原内联 64 行桥上石作（L582–645）原样抽去同文件 bridgeOrnament(…)

  return g;
}
/* 批五十二：makeArchBridge 的桥上石作（望柱/栏板、拱券石、抱鼓石、桥头平板石、桥头踏跺） */
function bridgeOrnament(g, deckCurve, span, rise, thick, hr, hcy){
  const postGeo = BRIDGE_CRAFT_HI ? makeBalusterPostGeo(BRIDGE_SEG_HI ? 16 : 8) : new THREE.CylinderGeometry(0.13, 0.15, 0.82, BRIDGE_SEG_HI ? 16 : 8);
  const finialGeo = BRIDGE_CRAFT_HI ? makeBalusterFinialGeo(BRIDGE_SEG_HI ? 16 : 10) : new THREE.SphereGeometry(0.17, BRIDGE_SEG_HI ? 16 : 10, BRIDGE_SEG_HI ? 12 : 8);
  const drumGeo = BRIDGE_CRAFT_HI ? makeDrumStoneGeo(BRIDGE_SEG_HI ? 28 : 12) : new THREE.CylinderGeometry(0.32, 0.32, 0.28, BRIDGE_SEG_HI ? 28 : 12);
  // 望柱（4 根莲花头柱）+ 开光栏板
  [-1, 1].forEach(sgn=>{
    for (let i = 0; i < 4; i++){
      const t = 0.13 + (i/3) * 0.74;
      const pt = deckCurve.getPoint(t);
      const post = mesh(postGeo, MAT.marble, { name:'baluster' });
      post.position.set(pt.x, pt.y + 0.55, sgn*(thick/2 - 0.12));
      g.add(post);
      const knob = mesh(finialGeo, MAT.marble);
      knob.position.set(pt.x, pt.y + 1.0, sgn*(thick/2 - 0.12));
      g.add(knob);
      if (i < 3){
        const t2 = t + 0.74/3, p2 = deckCurve.getPoint(t2), rLen = Math.abs(p2.x - pt.x) * 1.02;
        const rail = mesh(BRIDGE_CRAFT_HI ? makeBridgeRailGeo(rLen) : box(rLen, 0.42, 0.13), MAT.marble, { name:'railPanel' });
        rail.position.set((pt.x + p2.x)/2, (pt.y + p2.y)/2 + 0.52, sgn*(thick/2 - 0.12));
        rail.rotation.z = Math.atan2(p2.y - pt.y, p2.x - pt.x);
        g.add(rail);
      }
    }
  });

  // 拱券石：沿拱洞一圈的楔形石（复用拱洞半径 hr / 圆心高 hcy）
  const nStone = 13;
  for (let i = 0; i < nStone; i++){
    const am = Math.PI * ((i + 0.5) / nStone);
    const st = mesh(box(0.3, 0.26, thick + 0.08), MAT.marble, { name:'archStone' });
    st.position.set(Math.cos(am) * (hr + 0.14), hcy + Math.sin(am) * (hr + 0.14), 0);
    st.rotation.z = am - Math.PI / 2;
    g.add(st);
  }
  // 桥头抱鼓石（底面落在平板石顶面 rise*0.62 上，批次六起含同心浮雕鼓面与落地须弥座）
  [-1, 1].forEach(sgn=>{
    [1, -1].forEach(zs=>{
      const drum = mesh(drumGeo, MAT.marble, { name:'drumStone' });
      if (!BRIDGE_CRAFT_HI) drum.rotation.x = Math.PI / 2;
      drum.position.set(sgn * (span / 2 + 0.15), rise * 0.62 + 0.29, zs * (thick / 2 - 0.12));
      g.add(drum);
    });
  });

  // 桥头平板石（折线延伸）
  [-1, 1].forEach(sgn=>{
    const flat = mesh(box(2.2, 0.24, thick + 0.5), MAT.marble, { name:'bridgeApron' });
    flat.position.set(sgn*(span/2 + 1.0), rise*0.62 - 0.12, 0);
    g.add(flat);
  });
  // 桥头踏跺：从平板石逐级落到地面，与周边地势平接
  [-1, 1].forEach(sgn=>{
    const topY = rise * 0.62 - 0.12;
    const nStep = 6;
    for (let i = 0; i < nStep; i++){
      const y = topY - (i + 1) * (topY + 0.1) / (nStep + 0.5);
      const st = mesh(box(0.46, 0.2, thick + 0.4 - i * 0.09), MAT.marble, { name:'approachStep' });
      st.position.set(sgn * (span / 2 + 2.3 + i * 0.46), y, 0);
      g.add(st);
    }
  });
}

/* 跨水汀步：等距平直长方青石
   ⚠️ 2026-09-22（老黄报「池中的白色框一直没修掉」）：根因**不是**多了个几何体，
   而是这几块石板的顶面一直是一块**完美平面**。平顶的漫反射颜色与视角无关 ——
   于是低视高平视时，它在屏幕上就是一条**颜色完全均匀的灰带**
   （实测：60×22px、块内平均偏差 0.23 个色阶、色 rgb(140,149,151)），
   11 块顶面法线又完全相同 → 连成同一条带。读出来不是"水里的石头"，
   而是"贴在水面上的一块白盒子"（射线定案：第一命中就是本函数这 11 个实例）。
   三处一起改：
     ① **顶面不再是平面**：长方体细分后给顶面加 1~2cm 确定性起伏（边界不动 → 不会开缝），
        顶面法线不再处处相同，同色带被打散成有明暗的顶面；
     ② **每块给一点 roll/pitch**（±0.035rad）：原来 11 块顶面朝向完全一致；
     ③ **压低出水高度 + 放大转向抖动**：原来出水 12~20cm、ry 仅 ±0.09rad，
        读作一条程序化直线。
   ⚠️ **绝不新增 rr() 调用**：全局随机流被多消耗一次，之后创建的每一件（牌匾、驳岸石、
   柳枝、人物）序列整体后移 —— 那是一次不报错的全场改动。新增随机一律走本地流。 */
export function makeSteppingStones(){
  const list = [];
  const n = 11, startX = -3.6, step = 1.02, z = 5.6;   // 汀步加密，直抵桥侧
  const sr = mulberry32(20260922);                     // 本地流，见上方 ⚠️
  for (let i = 0; i < n; i++){
    list.push({
      x:  startX + i*step + rr(-0.1,0.1),
      y:  CFG.water + rr(0.03,0.11) - 0.03,            // 出水压低 3cm：露出的"边"更窄
      z:  z + rr(-0.12,0.12),
      ry: rr(-0.09,0.09) + (sr() - 0.5) * 0.30,
      /* roll/pitch ±0.035 → ±0.09rad（2° → 5.2°）：11 块顶面此前朝向几乎一致，
         正午高角度光下必然**一起亮**（实测亮部 L90 仍 128~158）。给足倾角后每块
         接光角度不同，一条同色带才真的散成 11 块深浅不一的石头。
         ⚠️ 上限受折射门禁约束：角部下沉 = 0.49·sin(0.09) ≈ 4.4cm，叠基础水下 9cm
         最深 13.4cm，仍在豁免上限 0.25m 内（probe/refract-coverage.mjs）。 */
      rx: (sr() - 0.5) * 0.18,
      rz: (sr() - 0.5) * 0.18,
    });
  }
  /* 细分长方体 + 顶面起伏，再转**非索引 → 平面着色（faceted）**：
     光有起伏不够 —— 第一版 ±1cm 在 1m 石板上只有约 1° 斜率，明暗几乎不变
     （复验实测 mdev 仅 0.23→0.49，仍是一条均匀带）。转非索引后每个三角面
     拿自己的面法线 → 起伏被放大成一格一格的明暗面，才真读得出"石面"。
     边界顶点保持原高（sin 掩码在边界为 0）→ 与侧面不开缝，无需改侧面。
     两侧正弦叠加：确定性、不消耗任何随机流、处处可复现。 */
  /* polish10d（2026-12-07）：旧版（下方 STEPS_LEGACY 分支）按边缘四次方做正弦外扩 ——
     四角被推成"风车角"，近景读作锯齿星形石板，配平面着色就是一块块低模切片。
     改为圆角板：球面焊合后做超椭圆轮廓（n=3，长宽仍 0.68×0.98）+ 低频轮廓起伏，
     竖向用 |y|^0.32 压出平顶平底、侧缘圆角；顶面起伏沿用旧公式（±5.5cm，打散正午同亮），
     平滑法线。几何不耗任何随机流。逃生口 ?steps=v2 回旧版。 */
  let geo;
  if (!STEPS_LEGACY){
    const base = new THREE.SphereGeometry(1, 44, 22);
    const w = weldErodeStone(base, { amp: 0, ySq: 1 });      // 只借焊合（amp 0 ⇒ 不起伏）
    const pos = w.attributes.position, uv = w.attributes.uv;
    for (let k = 0; k < pos.count; k++){
      const ux = pos.getX(k), uy = pos.getY(k), uz = pos.getZ(k);
      const h = Math.hypot(ux, uz), th = Math.atan2(uz, ux);
      const c = Math.abs(Math.cos(th)), sn = Math.abs(Math.sin(th));
      const R = 1 / Math.pow(Math.pow(c, 3) + Math.pow(sn, 3), 1 / 3);
      const wob = 1 + 0.06 * Math.sin(2 * th + 1.3) + 0.045 * Math.sin(3 * th + 0.4) + 0.025 * Math.sin(5 * th + 2.0);
      const hr = Math.pow(h, 0.32), hy = Math.sign(uy) * Math.pow(Math.abs(uy), 0.32);
      const X = hr * R * wob * Math.cos(th) * 0.34, Z = hr * R * wob * Math.sin(th) * 0.49;
      let Y = hy * 0.09;
      if (uy > 0){
        const u = X / 0.68 + 0.5, v = Z / 0.98 + 0.5;
        const mask = Math.max(0, 1 - Math.pow(hr, 6));
        const wv = 0.5 + 0.30 * Math.sin(u * 5.1 + v * 2.3) + 0.20 * Math.sin(u * 11.7 - v * 7.9);
        Y += (wv - 0.5) * 0.110 * mask * hy;
      }
      pos.setXYZ(k, X, Y, Z);
      uv.setXY(k, X / 0.68 + 0.5, Z / 0.98 + 0.5);
    }
    w.computeVertexNormals();
    geo = w;
  } else {
  geo = new THREE.BoxGeometry(0.68, 0.18, 0.98, 4, 1, 4).toNonIndexed();
    {
      const pos = geo.attributes.position;
      const HX = 0.34, HZ = 0.49, TOP = 0.09, BOT = -0.09;
      for (let k = 0; k < pos.count; k++){
        const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);        // 原始坐标，改之前先读
        /* ① **打断矩形轮廓**（v2 新增）：四条竖直直角边是"3D 白模"最强的信号。
           按高度分层做水平扰动 —— 顶圈外扩 1.7×、底圈内收 0.5×，侧面从竖直矩形
           变成不规则梯形，轮廓不再是一条直线。只在近边缘起作用（edge 是四次方）
           ⇒ 顶面内部的扰动 <1cm，不会把石板揉成馒头。
           ⚠️ 顶面顶点与侧面顶圈顶点吃的是**同一个 (x,z) 函数**（都用改前的原始值）
           ⇒ 两组顶点严格重合，不开缝。 */
        const gy = (y - BOT) / 0.18;                                    // 0 底 → 1 顶
        const nx = x / HX, nz = z / HZ;
        const edge = Math.pow(Math.min(1, Math.max(Math.abs(nx), Math.abs(nz))), 4);
        const wob = 0.055 * (0.5 + gy * 1.2);
        pos.setX(k, x + Math.sin(nz * 4.7 + 1.3) * edge * wob);
        pos.setZ(k, z + Math.sin(nx * 3.3 + 2.1) * edge * wob);
        if (Math.abs(y - TOP) > 1e-4) continue;                         // ② 只动顶面
        const u = x / 0.68 + 0.5, v = z / 0.98 + 0.5;
        const mask = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);     // 边界 → 0
        const w = 0.5 + 0.30 * Math.sin(u * 5.1 + v * 2.3) + 0.20 * Math.sin(u * 11.7 - v * 7.9);
        /* 起伏 ±3.5cm → ±5.5cm：v1 的量在正午高角度光下只够 1~2° 坡，顶面仍整片亮
           （实测亮部 L90 仍到 128~158）。边界 mask=0 ⇒ 与侧面顶圈一致、不开缝。 */
        pos.setY(k, TOP + (w - 0.5) * 0.110 * mask);
      }
      geo.computeVertexNormals();                                       // 非索引 → 逐面法线
    }
  }
  const g = new THREE.InstancedMesh(geo, MAT.stoneDark, n);
  g.castShadow = g.receiveShadow = true;
  /* ⚠️ **故意不起名会让门禁认不出它**：refract-coverage 的豁免条款是按网格名匹配的，
     已经给"桥头踏跺"同类开过口子（水下 ≤0.25m 的浅浸石作豁免），但汀步石原来匿名，
     于是 2026-09-22 压低出水 3cm 让它下探越过 0.15m 判定线后，门禁只能报"无名对象"。
     起名 + 在门禁里补一条**带上限的**豁免（>0.25m 仍会红），把"它该不该进折射层"这个
     判断登记下来，而不是靠"刚好没踩线"躲过去。实测见 probe/_steps-refract-tex.mjs：
     进层只把**俯视的顶面**写进池底贴图（贴图 mean 7.4 vs 基线 0.2），主画面变化落在噪声内
     （ROI 7.0 vs 基线 6.7，正控藏石头 26.2）→ 零视觉收益、还要多渲一层。 */
  g.name = 'steppingStones';
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1,1,1);
  list.forEach((it, i)=>{
    p.set(it.x, it.y, it.z); q.setFromEuler(new THREE.Euler(it.rx, it.ry, it.rz));
    s.set(0.94 + sr() * 0.12, 1, 0.94 + sr() * 0.12);                // 轮廓宽度不再一律
    m.compose(p, q, s); g.setMatrixAt(i, m);
    /* 出水石本来就该偏暗偏湿：原色 #8E8D87 渲染出来是 rgb(140,149,151)，
       贴在水面 rgb(90,110,110) 上对比过大 —— 那是"白"的来源。
       0.60~0.80 → **0.28~0.54**：上溯实测（outputs/_diag/_stones-v2-scan.mjs，冬季正午）
       压到 0.25 能把石头中位亮度从 83 拉到 66（水面 129），而**改 envMapIntensity
       毫无作用**（67.2 vs 66.2，说明"白"不是环境反射洗出来的，是本函数被直射光打亮）。
       ⚠️ 只走 instanceColor，不动 MAT.stoneDark —— 那块材质被窗台/门槛/台基共用。 */
    g.setColorAt(i, new THREE.Color().setScalar(0.28 + sr() * 0.26));
  });
  g.instanceMatrix.needsUpdate = true;
  if (g.instanceColor) g.instanceColor.needsUpdate = true;
  return g;
}

bootMark('§5 水体桥');