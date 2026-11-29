// @guards: src/00e-selftest.js, src/11-loop.js, sw.js
// 真机自测页（?selftest=1）的纯函数 + 接线不变量（2026-11-29 · polish5 第 4 项）。纯 node，<0.3s。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SELFTEST_SCHEMA, SELFTEST_SCENES, SELFTEST_ENV, parseSelftestParam, planSegments, quantile, frameStats, p95Drift,
  classifyDevice, verdictOf, buildReport, summaryLine, clipboardText, DRIFT_WARN,
} from '../src/00e-selftest.js';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

test('parseSelftestParam：只认 selftest=1；min 夹 1~30，非法回 10', () => {
  assert.deepEqual(parseSelftestParam(''), { on: false, min: 10 });
  assert.deepEqual(parseSelftestParam('?selftest=1'), { on: true, min: 10 });
  assert.deepEqual(parseSelftestParam('?a=2&selftest=1&min=3'), { on: true, min: 3 });
  assert.equal(parseSelftestParam('?selftest=10').on, false);
  assert.equal(parseSelftestParam('?selftest=true').on, false);
  assert.equal(parseSelftestParam('?selftest=1#x').on, true);
  assert.equal(parseSelftestParam('?selftest=1&min=0').min, 10);
  assert.equal(parseSelftestParam('?selftest=1&min=abc').min, 10);
  assert.equal(parseSelftestParam('?selftest=1&min=99').min, 30);
  assert.equal(parseSelftestParam('?selftest=1&min=2.6').min, 3);
});

test('planSegments：每分钟一段，机位轮转；固定 夏 · 午 · 晴', () => {
  const p = planSegments(8);
  assert.equal(p.length, 8);
  assert.deepEqual(p.map(s => s.scene).slice(0, 6), SELFTEST_SCENES);
  assert.equal(p[6].scene, SELFTEST_SCENES[0]);
  assert.deepEqual(SELFTEST_ENV, { season: 'summer', time: 'noon', weather: 'clear' });
});

test('quantile / frameStats：分位、fps、切后台空洞不计入', () => {
  assert.equal(quantile([], 0.5), 0);
  assert.equal(quantile([10, 20, 30, 40], 0.5), 25);
  const d = Array.from({ length: 100 }, (_, i) => i < 95 ? 16 : 50).concat([5000]);
  const s = frameStats(d);
  assert.equal(s.n, 100);
  assert.equal(s.gaps, 1);
  assert.equal(s.p50, 16);
  assert.ok(s.p95 > 16 && s.p95 <= 50);
  assert.equal(s.max, 50);
  assert.ok(Math.abs(s.fps - 100 * 1000 / (95 * 16 + 5 * 50)) < 0.1);
  assert.deepEqual(frameStats([]), { n: 0, p50: 0, p95: 0, max: 0, fps: 0, gaps: 0 });
});

test('p95Drift：后 1/3 比前 1/3；段数不足 ⇒ null', () => {
  assert.equal(p95Drift([{ p95: 20 }]), null);
  assert.equal(p95Drift([{ p95: 20 }, { p95: 30 }]), 1.5);
  const ten = [20, 20, 20, 22, 24, 26, 28, 30, 30, 30].map(p95 => ({ p95 }));
  assert.equal(p95Drift(ten), 1.5);
  assert.equal(p95Drift([{ p95: 0 }, { p95: 0 }]), null);
});

test('classifyDevice：ios / android-low / android / desktop-gpu / desktop-soft', () => {
  assert.equal(classifyDevice({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), 'ios');
  assert.equal(classifyDevice({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouch: 5 }), 'ios');   // iPadOS 桌面 UA
  assert.equal(classifyDevice({ ua: 'Linux; Android 12; SM-A125F', memoryGB: 3, cores: 8 }), 'android-low');
  assert.equal(classifyDevice({ ua: 'Linux; Android 14; Pixel 7', memoryGB: 8, cores: 8, renderer: 'Mali-G710' }), 'android');
  assert.equal(classifyDevice({ ua: 'Linux; Android 11', memoryGB: 8, cores: 8, renderer: 'Mali-G52 MC2' }), 'android-low');
  assert.equal(classifyDevice({ ua: 'Windows NT 10.0', renderer: 'ANGLE (NVIDIA GeForce RTX 3060 Direct3D11)' }), 'desktop-gpu');
  assert.equal(classifyDevice({ ua: 'X11; Linux', renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' }), 'desktop-soft');
});

test('verdictOf：p95 档位、漂移 / GL 丢失 / 错误降级', () => {
  assert.deepEqual(verdictOf({ overall: { p95: 20 }, drift: 1.05 }), { level: 'good', notes: ['流畅'] });
  assert.equal(verdictOf({ overall: { p95: 40 }, drift: null }).level, 'ok');
  assert.equal(verdictOf({ overall: { p95: 80 }, drift: null }).level, 'poor');
  const hot = verdictOf({ overall: { p95: 20 }, drift: DRIFT_WARN + 0.2 });
  assert.equal(hot.level, 'ok'); assert.match(hot.notes.join(), /发热降频/);
  assert.equal(verdictOf({ overall: { p95: 20 }, drift: 1, glLost: 1 }).level, 'poor');
  assert.match(verdictOf({ overall: { p95: 20 }, drift: 1, errors: 2 }).notes.join(), /运行错误 2 次/);
});

const sampleReport = () => buildReport({
  meta: { ua: 'iPhone', renderer: 'Apple GPU', dpr: 3, width: 390, height: 844, tier: 'mobile/QOS L1' },
  segDeltas: [Array(60).fill(16), Array(60).fill(18), Array(60).fill(25)],
  segLong: [{ count: 1, ms: 80 }, { count: 0, ms: 0 }, { count: 2, ms: 130.4 }],
  scenes: ['overview', 'hall', 'bridge'],
  health: { gl: { lost: 0, restored: 0 }, errors: { uncaught: 0, rejections: 1, loop: 0 }, boot: { bootDone: 4200 } },
  memory: { jsHeapMB: 120 }, startedAt: '2026-11-29T12:00:00.000Z', durationSec: 180.4,
});

test('buildReport：结构、汇总、设备类别、可 JSON 往返', () => {
  const r = sampleReport();
  assert.equal(r.schema, SELFTEST_SCHEMA);
  assert.equal(r.device, 'ios');
  assert.equal(r.segments.length, 3);
  assert.deepEqual(r.segments.map(s => s.scene), ['overview', 'hall', 'bridge']);
  assert.equal(r.overall.n, 180);
  assert.equal(r.drift, +(25 / 16).toFixed(2));
  assert.deepEqual(r.longTasks, { count: 3, ms: 210 });
  assert.deepEqual(r.errors, { uncaught: 0, rejections: 1, loop: 0 });
  assert.equal(r.durationSec, 180);
  assert.equal(r.aborted, false);
  assert.ok(['good', 'ok', 'poor'].includes(r.verdict.level));
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
  for (const k of ['schema', 'startedAt', 'durationSec', 'aborted', 'device', 'meta', 'env', 'overall', 'drift', 'segments', 'longTasks', 'gl', 'errors', 'memory', 'boot', 'verdict'])
    assert.ok(k in r, '缺字段 ' + k);
});

test('summaryLine / clipboardText：一行中文摘要 + 一行紧凑 JSON', () => {
  const r = sampleReport();
  const line = summaryLine(r);
  assert.match(line, /^【园林自测】/);
  assert.match(line, /ios｜Apple GPU｜画质 mobile\/QOS L1｜390×844@3x｜p50 /);
  assert.match(line, /错误 1｜3 分钟$/);
  assert.ok(!line.includes('\n'));
  const [l1, l2, ...rest] = clipboardText(r).split('\n');
  assert.equal(l1, line); assert.equal(rest.length, 0);
  assert.deepEqual(JSON.parse(l2), r);
  assert.match(summaryLine({ ...r, aborted: true }), /中途结束/);
});

test('接线：不带参数零开销（动态 import、正则先判）；sw.js 预缓存；模块顶层不碰浏览器全局', () => {
  const loop = read('src/11-loop.js');
  assert.doesNotMatch(loop, /^import[^\n]*00e-selftest/m, '11-loop 不得静态 import 自测模块');
  const i = loop.indexOf("import('./00e-selftest.js')");
  assert.ok(i > 0, '应动态 import');
  const guard = loop.lastIndexOf('/[?&]selftest=1(?:&|#|$)/.test(', i);
  assert.ok(guard > 0 && i - guard < 400, '动态 import 必须在 selftest=1 正则判断之内');
  assert.match(read('sw.js'), /'\.\/src\/00e-selftest\.js'/);
  const src = read('src/00e-selftest.js');
  const top = src.slice(0, src.indexOf('/* ════════════════ 以下碰 DOM')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');   // 去注释再查
  assert.doesNotMatch(top, /\b(window|document|navigator|location|performance|fetch|XMLHttpRequest|sendBeacon)\b\s*[.(]/, '纯函数段不得碰浏览器全局');
  assert.doesNotMatch(src, /\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket/, '自测报告不得联网上报');
});
