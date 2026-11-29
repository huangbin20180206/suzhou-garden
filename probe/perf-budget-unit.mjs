// @guards: probe/perf-budget.mjs, probe/_baseline/perf-budget.json, src/00e-selftest.js
// 帧时间预算工具的纯函数单测（2026-11-29 · polish5 第 4 项）。纯 node，<0.3s。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pendingBaseline, parseReports, validateBaseline, updateBaseline, checkReports, BUDGET_CLASSES, PENDING, BASELINE_PATH, MARGIN } from './perf-budget.mjs';
import { buildReport, clipboardText } from '../src/00e-selftest.js';

const rep = (ua, renderer, ms, extra = {}) => buildReport({
  meta: { ua, renderer, memoryGB: extra.mem ?? 8, cores: 8 },
  segDeltas: [Array(50).fill(ms), Array(50).fill(ms * (extra.hot || 1))], segLong: [], scenes: ['overview', 'hall'],
  health: { gl: { lost: extra.lost || 0, restored: 0 }, errors: {} }, durationSec: 120, aborted: !!extra.aborted,
});
const ios = rep('iPhone', 'Apple GPU', 20);
const desk = rep('Windows NT 10.0', 'NVIDIA RTX', 10);
const low = rep('Linux; Android 12', 'Mali-G52', 40, { mem: 3 });

test('入库基线：形状合法；当前全部 pending（还没有真机数据）', () => {
  const b = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  assert.deepEqual(validateBaseline(b), []);
  for (const c of BUDGET_CLASSES) assert.ok(b.classes[c], '缺类别 ' + c);
});

test('parseReports：下载 JSON / 复制两行文本 / 多份逐行 / 数组；非报告忽略', () => {
  assert.equal(parseReports(JSON.stringify(ios, null, 2)).length, 1);
  assert.equal(parseReports(clipboardText(ios)).length, 1);
  assert.equal(parseReports(clipboardText(ios) + '\n' + clipboardText(desk)).length, 2);
  assert.equal(parseReports(JSON.stringify([ios, low])).length, 2);
  assert.equal(parseReports('{"schema":"别的"}\n随便一行').length, 0);
});

test('validateBaseline：负例逐条报出', () => {
  assert.deepEqual(validateBaseline(pendingBaseline()), []);
  assert.match(validateBaseline({}).join(), /缺 classes/);
  const b = pendingBaseline(); delete b.classes.ios;
  assert.match(validateBaseline(b).join(), /缺类别 ios/);
  const c = pendingBaseline(); c.classes.ios = { status: 'measured', p95Ms: 0, samples: 0 };
  assert.match(validateBaseline(c).join(), /p95Ms 必须 > 0/);
  const d = pendingBaseline(); d.classes.ios = { status: 'weird' };
  assert.match(validateBaseline(d).join(), /status 非法/);
});

test('pending 基线：检查只提示、不判红', () => {
  const r = checkReports(pendingBaseline(), [ios, desk, low]);
  assert.deepEqual(r.fails, []);
  assert.equal(r.notes.length, 3);
  assert.ok(r.notes.every(n => n.includes(PENDING)));
});

test('updateBaseline：每类最差 p95 × 余量向上取整；中途结束的不用；别的类保持 pending', () => {
  const b = updateBaseline(pendingBaseline(), [ios, rep('iPhone', 'Apple GPU', 25), rep('iPhone', 'x', 99, { aborted: true })]);
  assert.equal(b.classes.ios.status, 'measured');
  assert.equal(b.classes.ios.p95Ms, Math.ceil(25 * MARGIN));
  assert.equal(b.classes.ios.samples, 2);
  assert.equal(b.classes['desktop-gpu'].status, PENDING);
  assert.deepEqual(validateBaseline(b), []);
});

test('measured 基线：超预算 / 漂移超限 / GL 丢失判红，达标判绿', () => {
  const b = updateBaseline(pendingBaseline(), [ios, desk]);
  assert.deepEqual(checkReports(b, [ios, desk]).fails, []);
  assert.match(checkReports(b, [rep('iPhone', 'Apple GPU', 40)]).fails.join(), /超预算/);
  assert.match(checkReports(b, [rep('iPhone', 'Apple GPU', 12, { hot: 2 })]).fails.join(), /漂移/);
  assert.match(checkReports(b, [rep('Windows', 'NVIDIA', 10, { lost: 1 })]).fails.join(), /上下文丢失/);
  assert.match(checkReports(b, [rep('X11; Linux', 'SwiftShader', 300)]).notes.join(), /不设预算/);
});

test('CLI：无参检查基线形状为绿；--check pending 只提示退出 0', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const a = spawnSync(process.execPath, ['probe/perf-budget.mjs'], { cwd: root, encoding: 'utf8' });
  assert.equal(a.status, 0, a.stdout + a.stderr);
  const f = path.join(os.tmpdir(), `perf-budget-unit-${process.pid}.txt`);
  fs.writeFileSync(f, clipboardText(ios));
  try {
    const b = spawnSync(process.execPath, ['probe/perf-budget.mjs', '--check', f], { cwd: root, encoding: 'utf8' });
    if (JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')).classes.ios.status === PENDING){
      assert.equal(b.status, 0, b.stdout + b.stderr);
      assert.match(b.stdout, /只提示不判红/);
    }
  } finally { fs.rmSync(f, { force: true }); }
});
