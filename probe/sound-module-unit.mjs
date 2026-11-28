// @guards: src/11d-sound.js, src/11-loop.js
// 音景模块（2026-11-28 从 11-loop 移出）的搬家不变量：
//   ① 工厂调用不消耗 Math.random（11-loop 在原位建实例 ⇒ 随机流顺序与搬家前一致）
//   ② 工厂调用时把点水声回调登记给 06f-ripple（bindRippleSound 恰好一次，副作用不丢）
//   ③ plan() 仍是 12a soundPlan 的同一口径；未开音景时 tick/脚步/水声均为空转、不建 AudioContext
//   ④ viewYaw 走注入的取值函数（不是创建时拍下的快照）
//   ⑤ 11-loop 在原音景段位置调用 createSoundscape，且不再内联 Snd 闭包
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSoundscape, BIRD_SPECIES } from '../src/11d-sound.js';
import { soundPlan } from '../src/12a-presets.js';

function stubDeps(over = {}){
  const calls = { bind: 0, yaw: 0 };
  const deps = {
    ENV: { cur: { rainAmount: 0 }, season: 'summer', time: 'noon' },
    WIND: { uWindGlobal: { value: 0.2 }, uWindStrength: { value: 0.4 } },
    surfaceState: () => ({ wet: 0, puddle: 0, snow: 0 }),
    bindRippleSound: () => { calls.bind++; },
    assetUrl: (u) => u, withCdnFallback: (u, f) => f(u), ASSET_CDN: { base: '' },
    getViewYaw: () => { calls.yaw++; return 0; },
    ...over,
  };
  return { deps, calls };
}

test('① 工厂调用零 Math.random 消耗', () => {
  const orig = Math.random; let n = 0;
  Math.random = () => { n++; return orig(); };
  try { createSoundscape(stubDeps().deps); } finally { Math.random = orig; }
  assert.equal(n, 0);
});

test('② 工厂登记一次点水声回调', () => {
  const { deps, calls } = stubDeps();
  createSoundscape(deps);
  assert.equal(calls.bind, 1);
});

test('③ plan 与 12a soundPlan 同口径；未开音景全空转', () => {
  const { deps } = stubDeps();
  const S = createSoundscape(deps);
  const p = { rainAmount: 0, snowAmount: 0, night: 0 };
  assert.deepEqual(S.plan(p), soundPlan(p, { time: 'noon', season: 'summer', wind01: 0.2 * 0.5 + 0.4 * 0.35 }));
  assert.equal(S.on, false);
  assert.equal(S.ctxState(), 'none');
  S.tick({ rainAmount: 0 });
  S.tickFootsteps(3, 0, 0, true);
  S.tickPondProximity(0, 0, true, 1 / 60);
  assert.equal(S.ctxState(), 'none', '未开音景不得建 AudioContext');
  assert.equal(S.footsteps(), 0);
  assert.equal(BIRD_SPECIES.length, S.species().length);
});

test('④ viewYaw 是取值函数而不是快照', () => {
  const src = fs.readFileSync(new URL('../src/11d-sound.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/[^.\w]viewYaw\b/.test(code), '模块内不得再裸读 viewYaw');
  assert.ok((code.match(/getViewYaw\(\)/g) || []).length >= 4);
});

test('⑤ 11-loop 原位建实例、不再内联闭包', () => {
  const loop = fs.readFileSync(new URL('../src/11-loop.js', import.meta.url), 'utf8');
  assert.ok(!loop.includes('const Snd = (()=>{'));
  const i = loop.indexOf('const Snd = createSoundscape(');
  assert.ok(i > 0);
  assert.ok(loop.indexOf('const lensWeather = makeLensWeather(camera);') < i, '仍在氛围粒子段之后');
  assert.ok(i < loop.indexOf('export function toggleSound()'), '仍在 toggleSound 之前');
  assert.ok(loop.includes('getViewYaw: () => viewYaw'));
});
