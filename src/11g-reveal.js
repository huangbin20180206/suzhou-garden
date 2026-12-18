// 11g-reveal.js — 2026-12-18 硬化批四十一：自 11-loop.js 原样搬出（逐行原文，函数体与注释逐字节未改；只在 6 个顶层声明行前加 export）。
// 内容：「造园推演」分层点亮控制器 —— 原 11-loop.js L703–855 共 153 行：
//   · _revealStage/_revealSnap/_revealWaterVis/_revealFarObj/_revealFarVis/_revealSunShadow/_revealWireMat/_revealClayMat：推演状态与全园网格快照（0 关 / 1 线框骨架 / 2 素模白坯 / 3 赋彩生植；第 4 拍活水 = 回 0 并还原）。
//   · _revealAuto：独立推演（非演示）计时 { on, t, dur:12, lastBeat }；_REVEAL_STANDALONE_CAP：四拍讲者字幕。
//   · _isAlphaMat/_isDescendantOf/_enforceRevealVisibility：透明材质族判定、后代判定、每帧把水面/远水/透明物件按阶段压回隐藏（跟住季节植被的显隐改写）。
//   · setRevealStage(stage)：唯一入口（进入 1/2/3 时快照全园网格材质与可见性；回 0 时逐条还原并 applyPresence + 阴影重烘）。
//   · stopStandaloneReveal/startStandaloneReveal/tickStandaloneReveal(dt)：独立推演的开停、按 dt 推进四拍与字幕（Escape 停、F 开；键位与 demo 守卫仍留在 11-loop）。
//   · HOOKS.demoRevealSet = setRevealStage；HOOKS.demoRevealPrewarm：开场站停稳 2 秒后借 overrideMaterial 往 4×4 RT 离屏预热线框/素模材质（?revealwarm=0 关）。
// 为什么切出去：这一簇只读写自己的模块级状态 + 只读场景对象，与 11-loop 余部只通过 6 个导出名相连（setRevealStage / stopStandaloneReveal / startStandaloneReveal / tickStandaloneReveal / _enforceRevealVisibility / _revealAuto）。
// 依赖只读：vendor THREE、00-config HOOKS、02-scene PROBE_DRIVEN/renderer/camera/scene/world、01-materials waterSurface、09-lights sun、08-assemble captionEl、06f-ripple rippleInst、12-env ENV/applyPresence。
// 依赖单向：本模块不 import 11-loop；11-loop 在 import 表末尾取本模块的 6 个名字（模块求值时即挂 HOOKS.demoRevealSet/demoRevealPrewarm，早于任何运行期调用）。
import { THREE } from '../vendor.js';
import { HOOKS } from './00-config.js';
import { PROBE_DRIVEN, renderer, camera, scene, world } from './02-scene.js';
import { waterSurface } from './01-materials.js';
import { sun } from './09-lights.js';
import { captionEl } from './08-assemble.js';
import { rippleInst } from './06f-ripple.js';
import { ENV, applyPresence } from './12-env.js';

/* ── 「造园推演」分层点亮控制器（线框骨架 → 素模白坯 → 赋彩生植 → 活水生风）── */
let _revealStage = 0, _revealSnap = null, _revealWaterVis = true, _revealFarObj = null, _revealFarVis = true;
let _revealSunShadow = true, _revealWireMat = null, _revealClayMat = null;
export const _revealAuto = { on: false, t: 0, dur: 12, lastBeat: 0 };
const _REVEAL_STANDALONE_CAP = [
  ['一 · 几何骨架', '无现成场景贴图，建筑屋脊、斗拱、曲桥与太湖石全由代码算出的三维网格构成。'],
  ['二 · 素模白坯', '注入空间体块、日光阴影与环境光遮蔽，呈现建筑沙盘级比例与层次。'],
  ['三 · 赋彩生植', '粉墙黛瓦、书法匾联与竹柳荷花按程序化材质逐层着色铺开。'],
  ['四 · 活水生风', '实时池水倒影、顶点风场与游鱼飞鸟同时苏醒，静画化作活园。'],
];
function _isAlphaMat(mat){
  if (!mat) return false;
  if (Array.isArray(mat)) return mat.some(_isAlphaMat);
  return !!(mat.transparent || mat.alphaTest > 0);
}
function _isDescendantOf(obj, ancestor){
  for (let p = obj; p; p = p.parent) if (p === ancestor) return true;
  return false;
}
export function _enforceRevealVisibility(){
  if (_revealStage < 1 || _revealStage > 3 || !_revealSnap) return;
  if (waterSurface) waterSurface.visible = false;
  if (_revealFarObj) _revealFarObj.visible = _revealStage === 3 ? _revealFarVis : false;
  if (_revealStage <= 2){
    for (const rec of _revealSnap){
      if (rec.alpha) rec.obj.visible = false;
    }
  }
}
export function setRevealStage(stage){
  const next = (stage >= 1 && stage <= 3) ? stage : 0;
  if (next === _revealStage && (next === 0 || _revealSnap)) return _revealStage;
  if (next >= 1 && !_revealSnap){
    _revealFarObj = null;
    world.traverse(o => { if (o.name === 'farWater') _revealFarObj = o; });
    _revealFarVis = _revealFarObj ? _revealFarObj.visible : true;
    _revealWaterVis = waterSurface ? waterSurface.visible : true;
    _revealSunShadow = sun.castShadow;
    _revealSnap = [];
    world.traverse(o => {
      if (!o.isMesh || o === waterSurface || o === rippleInst) return;
      if (o.name === 'mistField' || o.name === 'censerSmoke') return;
      if (_revealFarObj && _isDescendantOf(o, _revealFarObj)) return;
      _revealSnap.push({ obj: o, mat: o.material, vis: o.visible, alpha: _isAlphaMat(o.material) });
    });
    if (!_revealWireMat) _revealWireMat = new THREE.MeshBasicMaterial({ color: 0x20424c, wireframe: true });
    if (!_revealClayMat) _revealClayMat = new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.86, metalness: 0.02 });
  }
  _revealStage = next;
  if (next === 0){
    if (_revealSnap){
      for (const rec of _revealSnap){
        rec.obj.material = rec.mat;
        rec.obj.visible = rec.vis;
      }
      _revealSnap = null;
    }
    if (waterSurface) waterSurface.visible = _revealWaterVis;
    if (_revealFarObj) _revealFarObj.visible = _revealFarVis;
    sun.castShadow = _revealSunShadow;
    applyPresence(ENV.cur);
    renderer.shadowMap.needsUpdate = true;
    return 0;
  }
  if (next === 1 || next === 2){
    const mat = next === 1 ? _revealWireMat : _revealClayMat;
    for (const rec of _revealSnap){
      if (rec.alpha){
        rec.obj.visible = false;
      } else {
        rec.obj.visible = rec.vis;
        rec.obj.material = mat;
      }
    }
    if (waterSurface) waterSurface.visible = false;
    if (_revealFarObj) _revealFarObj.visible = false;
    sun.castShadow = next === 2 ? _revealSunShadow : false;
    renderer.shadowMap.needsUpdate = true;
    return next;
  }
  /* next === 3：赋彩生植（暂隐水面，待第 4 拍活水落成） */
  for (const rec of _revealSnap){
    rec.obj.material = rec.mat;
    rec.obj.visible = rec.vis;
  }
  if (waterSurface) waterSurface.visible = false;
  if (_revealFarObj) _revealFarObj.visible = _revealFarVis;
  sun.castShadow = _revealSunShadow;
  applyPresence(ENV.cur);
  if (waterSurface) waterSurface.visible = false;
  renderer.shadowMap.needsUpdate = true;
  return 3;
}
export function stopStandaloneReveal(){
  if (!_revealAuto.on) return;
  _revealAuto.on = false; _revealAuto.t = 0; _revealAuto.lastBeat = 0;
  setRevealStage(0);
  const el = captionEl();
  if (el && el.dataset.owner === 'reveal'){ el.classList.remove('show'); delete el.dataset.owner; }
}
export function startStandaloneReveal(){
  if (_revealAuto.on){ stopStandaloneReveal(); return; }
  _revealAuto.on = true; _revealAuto.t = 0; _revealAuto.lastBeat = 1;
  setRevealStage(1);
  const el = captionEl();
  if (el){
    el.querySelector('b').textContent = _REVEAL_STANDALONE_CAP[0][0];
    el.querySelector('span').textContent = _REVEAL_STANDALONE_CAP[0][1];
    el.dataset.owner = 'reveal';
    el.classList.add('show');
  }
}
export function tickStandaloneReveal(dt){
  if (!_revealAuto.on) return;
  _revealAuto.t += dt;
  const beat = Math.min(4, Math.floor((_revealAuto.t / _revealAuto.dur) * 4) + 1);
  if (beat !== _revealAuto.lastBeat){
    _revealAuto.lastBeat = beat;
    setRevealStage(beat === 4 ? 0 : beat);
    const el = captionEl();
    if (el){
      el.querySelector('b').textContent = _REVEAL_STANDALONE_CAP[beat - 1][0];
      el.querySelector('span').textContent = _REVEAL_STANDALONE_CAP[beat - 1][1];
      el.dataset.owner = 'reveal';
      el.classList.add('show');
    }
  }
  if (_revealAuto.t >= _revealAuto.dur + 2.2) stopStandaloneReveal();
}
HOOKS.demoRevealSet = setRevealStage;
/* 推演预热（2026-12-16 复核）：线框材质第一次画某份几何时，three 要现建它的边索引（全园数百万三角 ⇒ CPU 一次性尖峰），
   素模的 MeshStandard 变体（实例化 / 蒙皮 / 阴影）也要现编译。原来第一次发生在第 2 站起飞那一帧。
   这里借 overrideMaterial 往 4×4 离屏目标各画一遍（视锥外的几何留到真用时再建），开场站停稳后调用一次。?revealwarm=0 关。 */
let _revealWarm = false;
const REVEAL_WARM = (() => { try { return !/[?&]revealwarm=0(?:&|#|$)/.test(location.search); } catch { return true; } })();
HOOKS.demoRevealPrewarm = () => {
  if (_revealWarm || PROBE_DRIVEN || !REVEAL_WARM) return;
  _revealWarm = true;
  if (!_revealWireMat) _revealWireMat = new THREE.MeshBasicMaterial({ color: 0x20424c, wireframe: true });
  if (!_revealClayMat) _revealClayMat = new THREE.MeshStandardMaterial({ color: 0xeee8dc, roughness: 0.86, metalness: 0.02 });
  const rt = new THREE.WebGLRenderTarget(4, 4);
  const prevRT = renderer.getRenderTarget(), prevOv = scene.overrideMaterial, prevAuto = renderer.shadowMap.autoUpdate;
  try {
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    scene.overrideMaterial = _revealWireMat; renderer.render(scene, camera);
    scene.overrideMaterial = _revealClayMat; renderer.render(scene, camera);
  } catch (e) { console.warn('[推演预热] 跳过：', e); }
  finally {
    scene.overrideMaterial = prevOv; renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = prevAuto; rt.dispose();
  }
};
