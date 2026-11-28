// @guards: src/11e-postcard.js, src/11-loop.js
// 明信片模块（2026-11-28 从 11-loop 移出）的搬家不变量：
//   ① 工厂零 import、调用零 Math.random 消耗（11-loop 原位建实例 ⇒ 随机流顺序不变）
//   ② 活绑定（windClock / waterSurface）走取值函数：长曝堆积期间每帧读到推进后的时钟
//   ③ 11-loop 保留同名导出包装 + HOOKS 登记，门禁入口（__garden / seasonsLayout）不变
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPostcards } from '../src/11e-postcard.js';

const read = (rel) => fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/* 最小 DOM / 渲染替身：只够长曝光路径同步跑完（canvas 2d 全部空操作）。 */
function fakeCanvas(){
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ data: new Uint8ClampedArray(16) })), set: (t, k, v) => { t[k] = v; return true; } });
  return { width: 8, height: 8, getContext: () => g, toDataURL: () => 'data:image/png;base64,AA' };
}

function deps(){
  let clock = 0; const seen = []; const ws = { userData: {} };
  const uni = () => ({ value: 0 });
  const d = {
    ENV: { cur: { rainAmount: 0 }, season: 'summer', weather: 'clear' }, ENV_SEASON: { summer: { label: '夏' } },
    MIST: { uTime: uni() }, WIND: { uTime: uni(), uRain: uni() },
    advanceWindClock: (a) => { clock += a; }, getWindClock: () => clock,
    composer: { render: () => { seen.push({ wind: d.WIND.uTime.value, reflect: ws.userData.reflectEveryFrame }); } },
    renderer: { domElement: fakeCanvas() },
    skyMesh: { material: { uniforms: { uTime: uni(), uStarRot: uni() } } },
    rainbowMesh: { material: { uniforms: { uTime: uni() } } },
    waterNormalTex: { offset: { x: 0, y: 0 } }, getWaterSurface: () => ws,
    setEnv: () => {}, settleEnv: () => {}, timeLabelNow: () => '午', weatherTag: () => '晴',
  };
  return { d, seen, ws, clock: () => clock };
}

test('① 零 import，工厂调用零 Math.random', () => {
  assert.ok(!/^\s*import\s/m.test(strip(read('src/11e-postcard.js'))), '叶子模块不得 import');
  const orig = Math.random; let n = 0;
  Math.random = () => { n++; return orig(); };
  try { createPostcards(deps().d); } finally { Math.random = orig; }
  assert.equal(n, 0);
});

test('② 长曝堆积读取活时钟与活水面，结束后复位', () => {
  const g = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas() };
  try {
    const { d, seen, ws, clock } = deps();
    const PC = createPostcards(d);
    const cfg = PC.lxpConfig();
    const url = PC.longExposureData();
    assert.match(url, /^data:image\/png/);
    assert.equal(seen.length, cfg.frames);
    assert.ok(seen.every(s => s.reflect === true), '堆积期间反射每帧刷新');
    assert.ok(seen[seen.length - 1].wind > seen[0].wind, '风时钟逐帧推进（不是快照）');
    assert.ok(Math.abs(clock() - cfg.frames * cfg.dt) < 1e-9);
    assert.equal(ws.userData.reflectEveryFrame, false);
    assert.equal(d.skyMesh.material.uniforms.uStarRot.value, 0, '星野旋转归零');
    cfg.frames = 1;
    assert.notEqual(PC.lxpConfig().frames, 1, 'lxpConfig 返回副本');
  } finally { globalThis.document = g; }
});

test('③ 11-loop 包装与 HOOKS 登记保留', () => {
  const loop = read('src/11-loop.js');
  for (const name of ['queuePostcard', 'longExposureData', 'queueLongExposurePostcard', 'seasonsLayout', 'seasonsPostcardData', 'takeSeasonsPostcard'])
    assert.ok(new RegExp('export function ' + name + '\\(').test(loop), name + ' 导出包装缺失');
  for (const h of ['HOOKS.postcard = queuePostcard;', 'HOOKS.longExposure = queueLongExposurePostcard;', 'HOOKS.postcardSeasons = takeSeasonsPostcard;', 'HOOKS.postcardSeasonsData = seasonsPostcardData;'])
    assert.ok(loop.includes(h), h);
  assert.ok(loop.includes('getWindClock: () => windClock') && loop.includes('getWaterSurface: () => waterSurface'));
  const code = strip(read('src/11e-postcard.js'));
  assert.ok(!/[^.\w]windClock\b/.test(code) && !/[^.\w]waterSurface\b/.test(code), '模块内不得裸读活绑定');
});
