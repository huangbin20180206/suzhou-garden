// @guards: probe/perf-ab.mjs
// perf-ab 的纯函数部分：参数解析、URL / 排程、分位数、单轮汇总、噪声判据。import 不得起浏览器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, buildUrl, schedule, percentile, median, mad, summarizeRun, judge, compareAll, formatTable, DEFAULTS, VARIANTS } from './perf-ab.mjs';

test('默认固定条件齐全，六组变体含基线', () => {
  const o = parseArgs([]);
  for (const k of ['width', 'height', 'dpr', 'tier', 'view', 'time', 'weather', 'season']) assert.ok(o[k] != null, k);
  assert.deepEqual(o.variants, ['base', 'warmpar', 'precompile1', 'instancing0', 'animlod0', 'postfxfull']);
  assert.equal(o.runs, DEFAULTS.runs);
});

test('参数解析：合法值、成对机位、变体子集总带基线', () => {
  const o = parseArgs(['--width=1920', '--height=1080', '--dpr=2', '--tier=mid', '--time=dusk', '--weather=rain',
    '--season=autumn', '--runs=7', '--sample=10', '--warmup=0', '--cam=0,6,24', '--target=0,2.5,-1', '--variants=animlod0,instancing0']);
  assert.equal(o.width, 1920); assert.equal(o.dpr, 2); assert.equal(o.tier, 'mid'); assert.equal(o.warmup, 0);
  assert.deepEqual(o.cam, [0, 6, 24]); assert.deepEqual(o.target, [0, 2.5, -1]);
  assert.deepEqual(o.variants, ['base', 'animlod0', 'instancing0']);
});

test('参数解析：非法输入一律抛错（不静默放过"以为固定了"）', () => {
  for (const bad of [['--width=10'], ['--runs=1.5'], ['--dpr=x'], ['--tier=ultra'], ['--time=noonish'], ['--season=monsoon'],
    ['--cam=1,2'], ['--cam=1,2,3'], ['--variants=foo'], ['--nope=1'], ['oops'], ['--weather=']])
    assert.throws(() => parseArgs(bad), Error, bad.join(' '));
});

test('URL：除被测开关外查询串逐字相同', () => {
  const o = parseArgs([]);
  assert.equal(buildUrl('http://h:1/', o, 'base'), 'http://h:1/index.html?intro=0&tier=high');
  assert.equal(buildUrl('http://h:1', o, 'warmpar'), 'http://h:1/index.html?intro=0&tier=high&warm=par');
  for (const v of VARIANTS) assert.ok(buildUrl('http://h', o, v.id).startsWith('http://h/index.html?intro=0&tier=high'));
  assert.throws(() => buildUrl('http://h', o, 'x'));
});

test('排程：每轮每变体各一次，起点轮转', () => {
  const s = schedule(['base', 'a', 'b'], 3);
  assert.equal(s.length, 9);
  assert.deepEqual(s.slice(0, 3).map(x => x.variant), ['base', 'a', 'b']);
  assert.deepEqual(s.slice(3, 6).map(x => x.variant), ['a', 'b', 'base']);
  for (const v of ['base', 'a', 'b']) assert.equal(s.filter(x => x.variant === v).length, 3);
});

test('分位数 / 中位数 / MAD', () => {
  assert.equal(percentile([1, 2, 3, 4], 50), 2.5);
  assert.equal(percentile([10, 20, 30, 40, 50], 95), 48);
  assert.ok(Number.isNaN(percentile([], 50)));
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(mad([1, 1, 2, 2, 4, 6, 9]), 1);
});

test('单轮汇总：过滤非正值，统计长任务与渲染计数', () => {
  const s = summarizeRun([16, 17, 0, -1, 18, 50], { longTasks: [60, 80], draws: [300, 302, 301], triangles: [2e6, 2e6, 2e6] });
  assert.equal(s.frames, 4); assert.equal(s.p50, 17.5); assert.equal(s.max, 50);
  assert.equal(s.longTasks, 2); assert.equal(s.longTaskMs, 140); assert.equal(s.draws, 301);
  assert.ok(Math.abs(s.fps - 1000 / 25.25) < 1e-9);
});

test('噪声判据：真差异判 faster/slower，噪声内判 noise，样本不足不下结论', () => {
  const base = [16.6, 16.8, 16.7, 16.9, 16.6];
  assert.equal(judge(base, [14.0, 14.1, 13.9, 14.2, 14.0]).verdict, 'faster');
  assert.equal(judge(base, [19.5, 19.6, 19.4, 19.8, 19.5]).verdict, 'slower');
  assert.equal(judge(base, [16.7, 16.6, 16.9, 16.8, 16.7]).verdict, 'noise');
  /* 离散大的组：同样 1ms 差异被噪声吞掉 */
  assert.equal(judge([14, 18, 16, 20, 15], [15, 19, 17, 21, 16]).verdict, 'noise');
  assert.equal(judge([1, 2], [3, 4]).verdict, 'insufficient');
  /* draw 计数是确定量：地板 0 时差 1 也算 */
  assert.equal(judge([364, 364, 364], [365, 365, 365], { floorMs: 0, relFloor: 0 }).verdict, 'slower');
});

test('compareAll + 表格：每个非基线变体一行', () => {
  const mk = (variant, p50) => ({ variant, summary: { p50, p95: p50 * 1.5, longTaskMs: 0, draws: 364, triangles: 2e6 } });
  const runs = [16.7, 16.8, 16.6].flatMap(x => [mk('base', x), mk('instancing0', x + 3)]);
  const c = compareAll(runs, { floorMs: 0.25, relFloor: 0.03, k: 3 });
  assert.deepEqual(Object.keys(c), ['instancing0']);
  assert.equal(c.instancing0.p50.verdict, 'slower');
  assert.equal(c.instancing0.draws.verdict, 'noise');
  const t = formatTable(c);
  assert.ok(t.includes('instancing0') && t.includes('slower'));
});
