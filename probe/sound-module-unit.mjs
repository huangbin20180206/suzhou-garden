// @guards: src/11d-sound.js, src/11-loop.js, src/08c-aquatic.js, src/15f-flower-garden.js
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

/* ⑥ 叶鼓声源（2026-12-07 · 花圃粉墙芭蕉纳入）：
   声源表由 11-loop 从 08c TERRACE_BANANAS + 15f GARDEN_BANANA 拼成（导入，不抄数字）；
   站在花圃里选中的是粉墙芭蕉；选源不消耗 Math.random。15f/08c 在 node 里 import 即炸（document），
   故坐标从源码文本读出后喂给 stub —— 读的就是运行时那两份常量。 */
function readConst(file, re){
  const src = fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const m = src.match(re); assert.ok(m, file + ' 常量未找到');
  return m[1];
}
const GB = (() => {
  const body = readConst('15f-flower-garden.js', /export const GARDEN_BANANA = Object\.freeze\(\{([^}]*)\}\)/);
  const g = (k) => +body.match(new RegExp(k + ':\\s*(-?[\\d.]+)'))[1];
  return { x: g('x'), z: g('z') };
})();
const TB = (() => {
  const body = readConst('08c-aquatic.js', /export const TERRACE_BANANAS = Object\.freeze\(\[([\s\S]*?)\]\.map/);
  return [...body.matchAll(/x:\s*(-?[\d.]+),\s*z:\s*(-?[\d.]+)/g)].map(m => ({ x: +m[1], z: +m[2] }));
})();

test('⑥a 11-loop 叶鼓声源表 = 台基芭蕉 + 花圃 GARDEN_BANANA（导入而非抄数字）', () => {
  const loop = fs.readFileSync(new URL('../src/11-loop.js', import.meta.url), 'utf8');
  assert.match(loop, /import \{[^}]*\bGARDEN_BANANA\b[^}]*\} from '\.\/15f-flower-garden\.js'/);
  assert.match(loop, /import \{[^}]*\bTERRACE_BANANAS\b[^}]*\} from '\.\/08c-aquatic\.js'/);
  assert.ok(loop.includes('x: GARDEN_BANANA.x, z: GARDEN_BANANA.z'), '花圃芭蕉坐标取自常量');
  assert.ok(!loop.includes('46.55'), '11-loop 里不得抄 GARDEN_BANANA 的数字');
  assert.ok(loop.includes('leafDrumSpots: LEAF_DRUM_SPOTS'));
  const aq = fs.readFileSync(new URL('../src/08c-aquatic.js', import.meta.url), 'utf8');
  assert.ok(aq.includes('TERRACE_BANANAS.forEach(b => world.add(makeBananaPlant('), '建株仍按同一张表');
  assert.equal(TB.length, 8);
});

test('⑥b 声源表含花圃芭蕉；花圃里选中它，台基边选台基；选源零随机', () => {
  const spots = [...TB.map((b, i) => ({ ...b, name: 'terraceBanana' + i })), { ...GB, name: 'gardenBanana' }];
  const S = createSoundscape(stubDeps({ leafDrumSpots: spots }).deps);
  const list = S.drumSources();
  assert.equal(list.length, 9);
  assert.ok(list.some(s => s.name === 'gardenBanana' && s.x === GB.x && s.z === GB.z), '新声源存在');
  const orig = Math.random; let n = 0;
  Math.random = () => { n++; return orig(); };
  try {
    assert.equal(S.drumSourceAt(GB.x - 3, GB.z + 3).name, 'gardenBanana', '花圃里（距 4m）');
    assert.equal(S.drumSourceAt(40, -12).name, 'gardenBanana', '花圃西南入口一带');
    assert.equal(S.drumSourceAt(17.6, -6.6).name, 'terraceBanana3', '台基东侧仍是台基芭蕉');
  } finally { Math.random = orig; }
  assert.equal(n, 0);
  assert.equal(S.drums(), 0, '未开音景不敲');
  assert.equal(S.drumNow(), 0, '未开音景 drumNow 空转');
  /* 缺省（不注入）= 空表，不定位、不炸 */
  assert.equal(createSoundscape(stubDeps().deps).drumSourceAt(0, 0), null);
});
