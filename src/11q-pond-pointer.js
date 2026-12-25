// 11q-pond-pointer.js — 点击水面（投石问路）+ 拖拽划水状态（2026-12-25 批一百零七：自 11-loop.js 原样搬出，逐行原文）。
// 依赖经 initPondPointer(ctx) 注入（ctx 用 getter 读 11-loop 活绑定）；_pondTap / _pondRay 返回给 11l 悬停与 11m 门禁。
import { THREE } from '../vendor.js';
import { createTapTracker } from './00c-ux.js';

export function initPondPointer(ctx){
/* ── 点击水面：投石问路（2026-09-20）──
   pointerup 射线打水面网格；按下/松开位移 >6px 视为拖拽转视角，不起圈。
   开场运镜的让位在 pointerdown 捕获阶段（08 的 introCancel），到这里运镜已结束。
   点池子以外（水面网格包围盒延伸到岸边的部分）用 insidePond 再拦一道。 */
const _pondRay = new THREE.Raycaster();
const _pondNdc = new THREE.Vector2();
/* 荷叶水珠落水时的涟漪回调（2026-11-10）：12e 不 import 06f（会成环），由这里注入。 */
// 荷叶水珠回调仍在 11-loop 绑（bindDropRipple(spawnRipple)）—— 此处只负责 pointer 链
/* 最近一次「点击水面」判定结果（供门禁验证整条链路：手势过滤 → 射线 → 池域 → spawnRipple）。
   真实 pointerup 才写；拖拽/未命中水面也记 hit=false，便于区分"没点到"和"接线断了"。 */
let lastClickRipple = null;
/* ── 拖拽划水（2026-11-10）──
   按住拖动时沿轨迹留下水痕：每 70ms、且位移超过 ~0.35m 才起一圈**小**涟漪（2 环 / 强度 0.55，
   与点击那一下的 5 环 / 1.6 明显区分）。设计取舍：拖拽本身仍然是"转视角"（08d 的 look），
   这里不抢手势、只在水面上补痕迹 —— 所以"划过水面"和"转视角"可以同时发生。
   ⚠️ 判域口径与点击那条**逐字一致**：insidePond(世界 x, 世界 z − 3.0)（池心在世界 z=+3）。 */

/* 2026-11-29（polish4 · 移动端生命周期，?lifecycle=0 回旧行为）：
   旧版按下态只在 pointerup 清 —— pointercancel（系统手势 / 浏览器接管 / 切后台）后它残留，
   下一次（桌面悬停或另一根手指）的 pointermove 就会接着"划水"；第二根手指按下会覆盖第一根的起点，
   捏合时抬起其中一根就可能被误判成点按（投石 + 撒饵）。按下态抽到 00c-ux createTapTracker（纯逻辑、
   walk-input-unit 有单测）：记 pointerId、第二根手指按下即作废、抬起只认同一根、cancel / blur / 切后台 / pagehide 清。 */
const _pondTap = createTapTracker(ctx.LIFECYCLE.on);
ctx.renderer.domElement.addEventListener('pointerdown', (e)=>{ _pondTap.down(e); });
ctx.renderer.domElement.addEventListener('pointercancel', (e)=>{ _pondTap.cancel(e); });
addEventListener('blur', ()=>_pondTap.clear());
addEventListener('pagehide', ()=>_pondTap.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden) _pondTap.clear(); });
ctx.renderer.domElement.addEventListener('pointerup', (e)=>{
  if (!ctx.waterSurface || !_pondTap.pressed) return;
  const tap = _pondTap.up(e);
  if (!tap) return;
  const moved = tap.moved;
  if (moved > 6 || ctx.introActive()) return;
  const r = ctx.renderer.domElement.getBoundingClientRect();
  _pondNdc.set(((e.clientX - r.left) / r.width) * 2 - 1,
               -((e.clientY - r.top) / r.height) * 2 + 1);
  _pondRay.setFromCamera(_pondNdc, ctx.camera);
  const hit = _pondRay.intersectObject(ctx.waterSurface, false)[0];
  /* ⚠️ 坐标系：insidePond 的多边形是**池心局部坐标**（池心在世界 z = +3），hit.point 是世界坐标。
     ⚠️ 2026-09-24 修：原来用 `waterSurface.worldToLocal(...)` 后读 `lp.z` —— 但水面 mesh 带
     `rotation.x = -π/2`，世界→局部之后**局部 z ≈ 0**（池形的 y 落在**局部 y** 上）⇒
     那等于在测 `(世界 x, 0)`，于是**岸边点击也被判"在池内"**（涟漪画到岸上，与雨滴那条同源）。
     改成与世界→池心的**唯一口径**一致：`insidePond(世界 x, 世界 z − 3)`
     （同 07-ground.js 的 `dz = z - 3.0`、06-vegetation 里 `z = 3 + sin(ang)*rad`）。 */
  let ok = false;
  if (hit) ok = ctx.insidePond(hit.point.x, hit.point.z - 3.0);
  /* 投喂（计划书 Phase 3 第 6 项）：**同一击**先出涟漪、饵落在涟漪中心 —— 与既有的
     "点水面出涟漪"共存而不是抢事件（计划书 v2.0 补注①），因此不需要新增手势，
     iPad 触摸也天然可用（pointer 事件本就覆盖触摸）。饵点由 dropBait 夹紧在池域内（防鱼上岸）。 */
  if (ok){ ctx.spawnRipple(hit.point.x, hit.point.z, ctx.frameT, 5, 1.6);
           ctx.dropBait(hit.point.x, hit.point.z, ctx.frameT);
           ctx.HOOKS.onPondClick?.(); }
  lastClickRipple = { at: performance.now(), hit: ok, bait: ok,
    x: hit ? hit.point.x : null, z: hit ? hit.point.z : null };
});

  return { _pondTap, _pondRay, _pondNdc, getLastClickRipple: () => lastClickRipple };
}
