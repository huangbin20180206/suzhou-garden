// 呵气白雾（人 + 马）共享件（2026-12-04 polish7）
//
// 原来只有 15c 给辕马做了一套：只认"面板季节 == winter"、整团 0.45 不透明一直到寿命结束瞬间消失、
// 不随风、MeshBasic 不受光 ⇒ 夜里是一团团发白光的棉花。这里收成一份共享件：
//   · 浓度 = 12g breathVisibility(doy, hour, weather)（苏州气候气温 → 可见度），深秋清晨也会有、冬日正午很淡；
//   · 每个实例一条 aFade（淡入 → 淡出），不再"啪"地消失；
//   · 漂移吃全园风（WIND.uWindVec × 底值风），风大时白气被吹斜、散得快；
//   · 颜色每帧取 scene.fog.color（雾色本就跟着时段/天气走）：白天乳白、黄昏暖灰、夜里压暗。
// 纪律（同 15c 原注释）：raycast 置空、aoSkip、不写任何全局灯光、frustumCulled=false（实例散在各处）。
// 逃生口：?breath=0 ⇒ 人和马都不喷（马回到旧行为之前的"无白气"，仅供排查）。
import { THREE } from '../vendor.js';
import { WIND } from './01-materials.js';
import { scene, camera } from './02-scene.js';
import { ENV } from './12-env.js';
import { breathVisibility } from './12g-phenology.js';
import { makeSoftAlphaTex } from './15a-shared.js';

const _q = (typeof location !== 'undefined' && location.search) ? new URLSearchParams(location.search) : null;
export const BREATH = {
  on: !(_q && _q.get('breath') === '0'),
  vis: 0,            // 0..1：当前可见度（每帧 updateBreathEnv 写）
  minVis: 0.12,      // 低于此不再起新的一口
};

let _tex = null;
const _mats = [];
function breathTex(){
  return _tex || (_tex = makeSoftAlphaTex([[0.00, 'rgba(255,255,255,0.52)'],
                                           [0.45, 'rgba(255,255,255,0.20)'],
                                           [1.00, 'rgba(255,255,255,0)']]));
}

/** 建一个白气实例网格：PlaneGeometry + 每实例 aFade（0..1，乘进 alpha）。 */
export function makeBreathMesh(name, max, opacity = 0.45){
  const geo = new THREE.PlaneGeometry(1, 1);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  fade.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aFade', fade);
  const mat = new THREE.MeshBasicMaterial({ map: breathTex(), transparent: true, depthWrite: false, opacity });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' +
      sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vFade;');
  };
  mat.customProgramCacheKey = () => 'breath-fade';
  mat.userData.baseOpacity = opacity;
  _mats.push(mat);
  const im = new THREE.InstancedMesh(geo, mat, max);
  im.name = name;
  im.frustumCulled = false;
  im.raycast = () => {};
  im.userData.aoSkip = true;
  im.userData.noMerge = true;
  im.count = 0;
  return im;
}

/** 生命进度 u（0 刚呼出 → 1 散尽）→ 不透明度系数：前 12% 淡入，后 45% 淡出。 */
export function breathFade(u){
  const a = Math.min(1, Math.max(0, u / 0.12));
  const b = Math.min(1, Math.max(0, (u - 0.55) / 0.45));
  return a * a * (3 - 2 * a) * (1 - b * b * (3 - 2 * b));
}

/** 全园风推白气的速度（m/s，写进 out.x/out.z）：底值风 0 时也有 0.10 的微漂（体温上浮的对流）。 */
export function breathDrift(out){
  const g = Math.max(0, WIND.uWindGlobal.value || 0), v = WIND.uWindVec.value;
  const s = 0.10 + 0.9 * Math.min(1, g);
  out.x = v.x * s; out.z = v.y * s;
  return out;
}

/** 每帧一次：算可见度、把雾色写进白气材质。由 11-loop 在人物 / 马之前调用。 */
export function updateBreathEnv(){
  BREATH.vis = BREATH.on ? breathVisibility(ENV.doy, ENV.hour, ENV.weather) : 0;
  if (!_mats.length || !scene.fog) return;
  const fc = scene.fog.color;
  for (const m of _mats){
    m.color.setRGB(Math.min(1, fc.r * 1.08), Math.min(1, fc.g * 1.08), Math.min(1, fc.b * 1.08));
    m.opacity = m.userData.baseOpacity * (0.35 + 0.65 * BREATH.vis);
  }
}

const _M = new THREE.Matrix4(), _S = new THREE.Vector3(), _P = new THREE.Vector3();
/** 写一团白气（相机朝向的 billboard）。 */
export function writePuff(im, i, x, y, z, size, fade){
  _P.set(x, y, z); _S.set(size, size, size);
  _M.compose(_P, camera.quaternion, _S);
  im.setMatrixAt(i, _M);
  im.geometry.attributes.aFade.setX(i, fade);
}
export function flushPuffs(im, n){
  im.count = n;
  im.visible = n > 0;
  if (n > 0){ im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aFade.needsUpdate = true; }
}

/* ── 人物呵气 ────────────────────────────────────────────────────────────────
   节拍跟 11-loop 的"衣袍呼吸"同一条正弦：sin(1.7t + breathPhase) 由正转负 = 开始呼气（周期 3.7s，
   静息成人约 16 次/分）。嘴在 headG 局部 (0, −0.045, 0.085)（头球半径 0.078，脸朝 +z）。
   30m 外不喷（白气 5~20cm，远了看不见，还白占排序）。私有池，不吃任何 jr / 场景随机流。 */
const FIG_MAX = 24, FIG_LIFE = 1.6;
export const figureBreathMesh = makeBreathMesh('figureBreath', FIG_MAX, 0.40);
const _fp = [];
for (let i = 0; i < FIG_MAX; i++) _fp.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
let _fCur = 0, _fT = 0;
const _mouth = new THREE.Vector3(), _fwd = new THREE.Vector3(), _drift = { x: 0, z: 0 };
const FAR2 = 30 * 30;

export function tickFigureBreath(dt, people){
  _fT += dt;
  const im = figureBreathMesh;
  if (!im.parent) scene.add(im);
  if (BREATH.vis > BREATH.minVis && people){
    for (const f of people){
      const ud = f.userData, head = ud.head;
      if (!head || !f.visible){ ud._brPrev = undefined; continue; }
      const s = Math.sin(_fT * 1.7 + (ud.breathPhase || 0));
      const prev = ud._brPrev; ud._brPrev = s;
      if (!(prev > 0 && s <= 0)) continue;                 // 只在"开始呼气"那一刻起一口
      head.updateWorldMatrix(true, false);
      _mouth.set(0, -0.045, 0.085).applyMatrix4(head.matrixWorld);
      if (_mouth.distanceToSquared(camera.position) > FAR2) continue;
      _fwd.set(0, 0, 1).transformDirection(head.matrixWorld);
      const p = _fp[_fCur = (_fCur + 1) % FIG_MAX];
      p.life = FIG_LIFE;
      p.x = _mouth.x; p.y = _mouth.y; p.z = _mouth.z;
      p.vx = _fwd.x * 0.22; p.vy = 0.06 + _fwd.y * 0.22; p.vz = _fwd.z * 0.22;
    }
  }
  breathDrift(_drift);
  let n = 0;
  for (const p of _fp){
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) continue;
    /* 呼出的初速很快被空气吃掉（×e^(−2.2t)），之后只剩上浮 + 风 */
    const k = Math.exp(-2.2 * dt);
    p.vx *= k; p.vz *= k; p.vy = p.vy * k + 0.05 * dt;
    p.x += (p.vx + _drift.x) * dt; p.y += p.vy * dt; p.z += (p.vz + _drift.z) * dt;
    const u = 1 - p.life / FIG_LIFE;
    writePuff(im, n++, p.x, p.y, p.z, 0.05 + 0.17 * u, breathFade(u));
  }
  if (n || im.count) flushPuffs(im, n);
}
export function figureBreathLive(){ let n = 0; for (const p of _fp) if (p.life > 0) n++; return n; }
