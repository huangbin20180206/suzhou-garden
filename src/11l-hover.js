// 11l-hover.js — 11-loop 的悬停小字标签（2026-12-25 批一百零四：自 11-loop.js 原样搬出，逐行原文）。
// 「悬停小字标签（2026-10-14 · 互动②）」+ _buildHoverTargets / _hoverEnabled / pointermove / _labelOf / _tickHover
// 依赖全部经 initHover(ctx) 注入（11-loop 原地调用，求值时点与原来一致）。
import { THREE } from '../vendor.js';
import { HOOKS } from './00-config.js';
import { MAT, waterSurface } from './01-materials.js';
import { camera, renderer, scene } from './02-scene.js';
import { insidePond } from './05-water.js';
import { spawnRipple } from './06f-ripple.js';

let _ctx = null;
const _hoverEl = document.getElementById('hover-label');
const _hoverRay = new THREE.Raycaster();
const _hoverNdc = new THREE.Vector2();
let _hoverX = 0, _hoverY = 0;
let _hoverSeen = false;
let _hoverFrame = 0;
const _HOVER_INTERVAL = 6;
const _hoverTargets = [];
let _hoverTried = false;
let _hoverDirty = true;
let _hoverObjs = null;      // 目标表对应的 obj 数组（重建表时才重算，别每次 map）
let _hoverLabels = new Map();   // obj → label（_labelOf 一次查祖先即可，不再逐目标 traverseAncestors）
let _hoverCamSig = null;        // 上次射线时的相机位姿（相机动了也要重算，否则运镜时标签不跟手）
HOOKS.focusLabel = (obj) => {
  for (let o = obj; o; o = o.parent){ const lb = _hoverLabels.get(o); if (lb) return lb; }
  return '';
};
function _buildHoverTargets(){
  const { koiGroup, lanternGroups } = _ctx;
  _hoverTargets.length = 0;
  if (waterSurface) _hoverTargets.push({ obj: waterSurface, label: '池水' });
  if (koiGroup) _hoverTargets.push({ obj: koiGroup, label: '锦鲤' });
  for (const pivot of (lanternGroups||[])) _hoverTargets.push({ obj: pivot, label: '灯笼' });
  scene.traverse(o => {
    if (o.name === 'taihuHero' || o.name === 'taihuCompanion') _hoverTargets.push({ obj: o, label: '太湖石' });
    else if (o.name === 'stoneLantern') _hoverTargets.push({ obj: o, label: '石灯笼' });
    else if (o.name === 'KoiFish') _hoverTargets.push({ obj: o, label: '锦鲤' });
    else if (o.name === 'taihuPeak' || o.name === 'taihuBoulder') _hoverTargets.push({ obj: o, label: '假山' });
    else if (o.name === 'bridgeBody') _hoverTargets.push({ obj: o, label: '石拱桥' });
    else if (o.name === 'plaque') _hoverTargets.push({ obj: o, label: '匾额「远香堂」' });
    else if (o.name === 'pavilionPlaque') _hoverTargets.push({ obj: o, label: '匾额「荷风四面」' });
    else if (o.name === 'propTableTop' || o.name === 'propTablePed' || o.name === 'propStool'
          || o.name === 'propQinStool') _hoverTargets.push({ obj: o, label: '石桌石凳' });
    else if (o.name === 'lotusStem' || o.name === 'lotusCalyx') _hoverTargets.push({ obj: o, label: '荷花' });
    else if (o.name === 'lotusBud') _hoverTargets.push({ obj: o, label: '荷花苞' });
    else if (o.name === 'podHouse' || o.name === 'podFace') _hoverTargets.push({ obj: o, label: '莲蓬' });
    else if (o.name && /^horse(Cheek|Muzzle|Ear|ManeTuft|Hoof|Saddle|Girth)$/.test(o.name))
      _hoverTargets.push({ obj: o, label: '马' });
    else if (o.name && /^carriage(Bed|Side|Back|Front|Canopy|Pole|Yoke|Shaft|Axle)/.test(o.name))
      _hoverTargets.push({ obj: o, label: '马车' });
    else if (o.name && !/^stableRoad/.test(o.name)
          && /^(stable|stall|hay|feed|fence|hitch|yard|trough|plinth|stableRoof|stableRidge|stableGable|stableBeam)/.test(o.name))
      _hoverTargets.push({ obj: o, label: '马厩' });
    else if (o.name === 'terraceLower' || o.name === 'terraceUpper') _hoverTargets.push({ obj: o, label: '远香堂' });
    else {
      const mk = o.material || null;
      if (mk === MAT.willowBark || mk === MAT.willowLeaf) _hoverTargets.push({ obj: o, label: '柳树' });
      else if (mk === MAT.peachLeaf || mk === MAT.peachBlossom || mk === MAT.peachFruit) _hoverTargets.push({ obj: o, label: '桃树' });
      else if (mk === MAT.plumTrunk || mk === MAT.plumLeaf || mk === MAT.plumBlossomRed
            || mk === MAT.plumBlossomYellow || mk === MAT.plumBud) _hoverTargets.push({ obj: o, label: '梅树' });
      else if (mk === MAT.bambooB && o.name === 'bambooBranch') _hoverTargets.push({ obj: o, label: '竹子' });
      else if (mk === MAT.banana) _hoverTargets.push({ obj: o, label: '芭蕉' });
      else if (mk === MAT.marble) _hoverTargets.push({ obj: o, label: '石拱桥' });
      else if (mk === MAT.taihuLobe || mk === MAT.taihuLobeDark || mk === MAT.taihu || mk === MAT.taihuDark) _hoverTargets.push({ obj: o, label: '假山' });
      else if (mk === MAT.lotus) _hoverTargets.push({ obj: o, label: '荷花' });
      else if (mk === MAT.lily) _hoverTargets.push({ obj: o, label: '荷叶' });
      else if (mk === MAT.lotusPod || mk === MAT.lotusPodAged || mk === MAT.lotusPodDark
            || mk === MAT.lotusSeed) _hoverTargets.push({ obj: o, label: '莲蓬' });
    }
  });
  _hoverObjs = _hoverTargets.map(t => t.obj);
  _hoverLabels = new Map(_hoverTargets.map(t => [t.obj, t.label]));
  _hoverDirty = true;
}
const _mqHover = (() => { try { return matchMedia('(hover:hover)'); } catch { return null; } })();
const _mqNarrow = (() => { try { return matchMedia('(max-width:768px)'); } catch { return null; } })();
function _hoverEnabled(){
  if (!_mqHover || !_mqNarrow) return false;
  return _mqHover.matches && !_mqNarrow.matches;
}
function _labelOf(hit){
  let o = hit.object;
  while (o){
    const lb = _hoverLabels.get(o);
    if (lb !== undefined) return lb;
    o = o.parent;
  }
  return null;
}
function _tickHover(){
  if (!_hoverEl) return;
  if (!_hoverEnabled()){ _hoverEl.classList.remove('show'); return; }
  if (!_hoverSeen){ _hoverEl.classList.remove('show'); return; }
  if (!_hoverTried){
    _buildHoverTargets(); _hoverTried = true;
    import('./08-assemble.js').then(m => m.bootDonePromise).then(() => {
      _hoverTargets.length = 0;
      _buildHoverTargets();
      return new Promise(r2 => setTimeout(r2, 5000));
    }).then(() => {
      _hoverTargets.length = 0;
      _buildHoverTargets();
    }).catch(() => {});
  }
  if (!_hoverTargets.length) return;
  const camSig = camera.position.x + camera.position.y * 7.1 + camera.position.z * 13.7
               + camera.quaternion.x * 31.3 + camera.quaternion.y * 47.9 + camera.quaternion.z * 61.7;
  if (!_hoverDirty && camSig === _hoverCamSig) return;
  if (++_hoverFrame % _HOVER_INTERVAL !== 0) return;
  _hoverDirty = false; _hoverCamSig = camSig;
  _hoverRay.setFromCamera(_hoverNdc, camera);
  const objs = _hoverObjs || (_hoverObjs = _hoverTargets.map(t => t.obj));
  const hits = _hoverRay.intersectObjects(objs, true);
  if (!hits.length){ _hoverEl.classList.remove('show'); return; }
  let label = null;
  const l0 = _labelOf(hits[0]);
  if (l0 === '池水' || l0 === '荷叶'){
    const d0 = hits[0].distance;
    for (let h = 1; h < hits.length && h < 12; h++){
      if (hits[h].distance - d0 > 1.2) break;
      const lb = _labelOf(hits[h]);
      if (lb && lb !== '池水' && lb !== '荷叶'){ label = lb; break; }
    }
    if (!label) label = l0;
  } else {
    for (let h = 0; h < hits.length && h < 8; h++){
      label = _labelOf(hits[h]);
      if (label) break;
    }
  }
  if (!label){ _hoverEl.classList.remove('show'); return; }
  _hoverEl.textContent = label;
  _hoverEl.classList.add('show');
  const pad = 8, w = _hoverEl.offsetWidth || 88, h = _hoverEl.offsetHeight || 26;
  const lx = _hoverX + 14 + w > innerWidth - pad ? _hoverX - w - 14 : _hoverX + 14;
  const ly = _hoverY - 10 < pad ? _hoverY + 18 : _hoverY - 10;
  _hoverEl.style.left = Math.max(pad, Math.min(innerWidth - w - pad, lx)) + 'px';
  _hoverEl.style.top = Math.max(pad, Math.min(innerHeight - h - pad, ly)) + 'px';
}
export function initHover(ctx){
  _ctx = ctx;
  renderer.domElement.addEventListener('pointerleave', () => { _hoverSeen = false; if (_hoverEl) _hoverEl.classList.remove('show'); });
  renderer.domElement.addEventListener('pointermove', (e)=>{
    _hoverX = e.clientX; _hoverY = e.clientY;
    _hoverSeen = true;
    const r = renderer.domElement.getBoundingClientRect();
    _hoverNdc.set(((e.clientX - r.left) / r.width) * 2 - 1,
                 -((e.clientY - r.top) / r.height) * 2 + 1);
    _hoverDirty = true;
    const { _pondTap, _pondRay, frameT, lastDragRipple } = _ctx;
    if (_pondTap.dragging(e) && waterSurface){
      const now = performance.now();
      if (now - _ctx._dragAt > 70){
        _pondRay.setFromCamera(_hoverNdc, camera);
        const h = _pondRay.intersectObject(waterSurface, false)[0];
        if (h && insidePond(h.point.x, h.point.z - 3.0)){
          const dx = h.point.x - _ctx._dragX, dz = h.point.z - _ctx._dragZ;
          if (_ctx._dragAt === 0 || dx * dx + dz * dz > 0.12){
            spawnRipple(h.point.x, h.point.z, frameT, 2, 0.55, 'drag');
            _ctx._dragX = h.point.x; _ctx._dragZ = h.point.z; _ctx._dragAt = now;
            lastDragRipple.v = { at: now, x: h.point.x, z: h.point.z };
          }
        }
      }
    }
  });
  return { tickHover: _tickHover };
}
