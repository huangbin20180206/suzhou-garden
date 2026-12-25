// 运行时健康摘要单测（2026-11-29 · polish4 B3）：node:test，零浏览器，<0.2s。
// 守 src/00c-ux.js createHealth / percentile / parseHealthParam 的纯逻辑，以及 11-loop 的接线不变量：
//   零网络（不得出现 fetch / sendBeacon / XMLHttpRequest / WebSocket）、生产只读快照也带 health。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHealth, percentile, parseHealthParam } from '../src/00c-ux.js';

test('percentile 最近秩法；空数组为 null', () => {
  assert.equal(percentile([], 0.5), null);
  assert.equal(percentile([1, 2, 3, 4], 0.5), 2);
  assert.equal(percentile([1, 2, 3, 4], 0.95), 4);
  const a = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(percentile(a, 0.5), 50); assert.equal(percentile(a, 0.95), 95);
});

test('帧时间：只取最近 windowSec 秒；p50/p95/max 正确；坏值忽略', () => {
  const h = createHealth({ capacity: 64 });
  for (let i = 0; i < 40; i++) h.frame(100);      // 4 秒的旧帧
  for (let i = 0; i < 20; i++) h.frame(i === 19 ? 50 : 16);   // 最近：19×16ms + 1×50ms
  for (const bad of [NaN, -1, Infinity, undefined]) h.frame(bad);
  const s = h.snapshot(0.354);                    // 19*16 + 50 = 354ms ⇒ 恰好只含最近 20 帧
  assert.equal(s.frames.n, 20);
  assert.equal(s.frames.p50, 16); assert.equal(s.frames.p95, 16); assert.equal(s.frames.max, 50);
  assert.equal(s.frames.total, 60);
  const all = h.snapshot(60);
  assert.equal(all.frames.n, 60); assert.equal(all.frames.max, 100);
});

test('环形缓冲：容量满后覆盖最旧，n 不超过容量', () => {
  const h = createHealth({ capacity: 8 });
  for (let i = 1; i <= 20; i++) h.frame(i);
  const s = h.snapshot(1e6);
  assert.equal(s.frames.n, 8); assert.equal(s.frames.max, 20); assert.equal(s.frames.p50, 16);
});

test('单帧超窗仍至少取 1 帧（卡死帧不能被窗口吞掉）', () => {
  const h = createHealth();
  h.frame(30000);
  assert.equal(h.snapshot(10).frames.n, 1);
  assert.equal(h.snapshot(10).frames.p95, 30000);
});

test('计数：长任务 / GL 丢失恢复 / 未捕获错误与拒绝 / 宿主附加', () => {
  const h = createHealth({ now: () => 123.456 });
  h.longTask(80); h.longTask(120.4);
  h.ctxLost(); h.ctxLost(); h.ctxRestored();
  h.error(); h.error('uncaught'); h.error('rejection');
  h.mark('a'); h.mark('a', 999);                  // 同名只记第一次
  const s = h.snapshot(10, { errors: { loop: 3 }, more: { x: 1 } });
  assert.deepEqual(s.longTasks, { count: 2, ms: 200 });
  assert.deepEqual(s.gl, { lost: 2, restored: 1 });
  assert.deepEqual(s.errors, { uncaught: 2, rejections: 1, loop: 3 });
  assert.equal(s.boot.a, 123.5); assert.equal(s.x, 1);
  assert.deepEqual(createHealth().snapshot().frames, { window: 10, n: 0, p50: null, p95: null, max: null, total: 0 });
});

test('?health= 解析', () => {
  assert.equal(parseHealthParam('?health=log'), 'log');
  assert.equal(parseHealthParam('?a=1&health=log#x'), 'log');
  assert.equal(parseHealthParam(''), '');
  assert.equal(parseHealthParam('?xhealth=log'), '');
});

test('接线：11-loop 全量与生产快照都挂 health；健康段零网络', () => {
  const src = fs.readFileSync(new URL('../src/11-loop.js', import.meta.url), 'utf8');
  /* 批一百零四：__GARDEN_FULL 构造搬入 11m-garden-full.js（断言不变，两卷同查） */
  const fullSrc = fs.readFileSync(new URL('../src/11m-garden-full.js', import.meta.url), 'utf8');
  assert.match(fullSrc, /health: ctx\.healthSnapshot,\s+\/\/ B3（2026-11-29）运行时健康摘要/);
  assert.match(src, /health: healthSnapshot,\s+\/\/ B3（2026-11-29）只读/);
  assert.match(src, /HEALTH\.frame\(rawDt \* 1000\)/);
  const i = src.indexOf('══ 运行时健康摘要'), j = src.indexOf('function healthSnapshot');
  const seg = src.slice(i, src.indexOf('\n}\n', j) + 200);
  assert.doesNotMatch(seg, /fetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
  const ux = fs.readFileSync(new URL('../src/00c-ux.js', import.meta.url), 'utf8');
  const k = ux.indexOf('9. 运行时健康摘要');
  assert.ok(k > 0);
  assert.doesNotMatch(ux.slice(k), /fetch\(|sendBeacon|XMLHttpRequest|WebSocket/);
});
