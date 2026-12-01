// 纯 Node 门禁契约单测：巡游落定停留、偶得标签/实际目标一致性。
// 由 lead 纳入 npm run unit；本文件不启动浏览器、不运行 verify-all。
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTourDwellSamples } from './tour-guard.mjs';
import { randomSceneMappingMatches } from './random-guard.mjs';

function tourSamples(durations, frameMs = 100){
  const rows = [];
  let at = 0;
  rows.push({ idx: 0, on: true, fly: true, at });
  for (let idx = 0; idx < durations.length; idx++){
    at += 1400; // 飞行必须排除在落定停留时间之外
    rows.push({ idx, on: true, fly: false, at });
    const duration = durations[idx];
    for (let elapsed = frameMs; elapsed <= duration; elapsed += frameMs){
      rows.push({ idx, on: true, fly: false, at: at + elapsed });
    }
    at += duration;
    rows.push({ idx: (idx + 1) % durations.length, on: true, fly: true, at });
  }
  return rows;
}

test('巡游停留计时：10站各落定后满6秒通过，飞行时间不计入', () => {
  const result = analyzeTourDwellSamples(tourSamples(Array(10).fill(6000)));
  assert.equal(result.ok, true);
  assert.equal(result.stations.length, 10);
  assert.ok(result.stations.every(s => s.elapsedMs >= 5800 && s.ok), JSON.stringify(result.stations));
});

test('巡游停留计时：单站过早切换或页面停顿不会用墙钟空档误判为足时', () => {
  const durations = Array(10).fill(6000);
  durations[4] = 5200;
  const result = analyzeTourDwellSamples(tourSamples(durations));
  assert.equal(result.ok, false);
  assert.equal(result.stations.find(s => s.idx === 4)?.ok, false);

  const stalled = [
    { idx: 0, on: true, fly: false, at: 0 },
    { idx: 0, on: true, fly: false, at: 5000 },
    { idx: 0, on: true, fly: false, at: 6000 },
    { idx: 1, on: true, fly: true, at: 6100 },
  ];
  assert.equal(analyzeTourDwellSamples(stalled).stations[0].ok, false);
});

test('偶得结果标签的三段分别对应实际返回的season/time/weather目标', () => {
  const good = {
    season: 'winter', time: 'night', weather: 'snow',
    target: { season: 'winter', time: 'night', weather: 'snow' },
    label: '冬 · 夜 · 银装素裹',
  };
  assert.equal(randomSceneMappingMatches(good), true);
  assert.equal(randomSceneMappingMatches({ ...good, label: '秋 · 夜 · 银装素裹' }), false);
  assert.equal(randomSceneMappingMatches({ ...good, target: { ...good.target, weather: 'clear' } }), false);
  assert.equal(randomSceneMappingMatches({ ...good, time: 'dusk' }), false);
});

// nature boundary tests live in env-nature-unit.mjs because that file binds the product's real preset state.
