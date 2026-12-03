// @guards: probe/_gate-tags.mjs, probe/_ci-report.mjs, probe/verify-all.mjs, .github/workflows/ci.yml
// 门分类标签 + CI 结果呈现的单测（2026-11-29 · polish5 第 2 项）。纯 node，<0.3s。
//   ① SUITES 每道门恰有一条 logic/pixel 标签，标签表没有 SUITES 之外的门；
//   ② browser 位与源码一致（起 Chromium 的门不许标成纯 node，反之亦然）；纯 node 门一律 logic；
//   ③ 分片：并集 = 全集、两两不交、格式错误响亮报错；
//   ④ ::error 注解与 $GITHUB_STEP_SUMMARY 表格的格式与转义；
//   ⑤ ci.yml 推送即跑 logic 浏览器门、pixel 门只在手动触发里出现；分片数与 matrix 一致；
//   ⑥ logic 浏览器门的「最多等多久」（≥25s 的 timeout / setDefaultTimeout / Date.now()+N 截止 / Date.now()-t0<N 轮询）一律走 scaleMs。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';
import { GATE_TAGS, gateMatches, shardOf } from './_gate-tags.mjs';
import { escapeData, escapeProp, firstReason, annotation, summaryMarkdown } from './_ci-report.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const suites = (() => {
  const s = read('probe/verify-all.mjs');
  const a = s.indexOf('const SUITES = ['), b = s.indexOf('\n];', a);
  return [...s.slice(a, b).matchAll(/\['([^']+)',\s*'(probe\/[^']+)'\]/g)].map(m => m[2]);
})();

test('SUITES 每道门都有且只有一条 logic/pixel 标签', () => {
  assert.ok(suites.length > 100, 'SUITES 解析失败');
  assert.deepEqual(suites.filter(p => !GATE_TAGS[p]), [], '缺标签的门');
  assert.deepEqual(Object.keys(GATE_TAGS).filter(p => !suites.includes(p)), [], '标签表里有 SUITES 之外的门');
  for (const [p, t] of Object.entries(GATE_TAGS)) assert.ok(['logic', 'pixel'].includes(t.tag), `${p} 标签非法：${t.tag}`);
});

test('browser 位与源码一致；纯 node 门一律 logic', () => {
  const launches = /\b(launchChromium|launchPersistent)\(|chromium\.launch\(/;
  for (const [p, t] of Object.entries(GATE_TAGS)){
    assert.equal(t.browser, launches.test(read(p)), `${p} 的 browser 位与源码不符`);
    if (!t.browser) assert.equal(t.tag, 'logic', `${p} 是纯 node 门却标了 pixel`);
  }
});

test('gateMatches 按 tag / kind 筛选，未登记的门抛错', () => {
  assert.equal(gateMatches('probe/smoke.mjs', { tag: 'logic', kind: 'browser' }), true);
  assert.equal(gateMatches('probe/smoke.mjs', { kind: 'node' }), false);
  assert.equal(gateMatches('probe/mist-guard.mjs', { tag: 'logic' }), false);
  assert.equal(gateMatches('probe/check.mjs', { tag: 'logic', kind: 'node' }), true);
  assert.throws(() => gateMatches('probe/nope.mjs', {}), /没有 logic\/pixel 标签/);
});

test('分片：并集 = 全集、两两不交、格式错误报错', () => {
  const list = suites.filter(p => gateMatches(p, { tag: 'logic', kind: 'browser' }));
  for (const n of [1, 3, 6, 7]){
    const parts = Array.from({ length: n }, (_, i) => shardOf(list, `${i + 1}/${n}`));
    assert.deepEqual(parts.flat().sort(), [...list].sort());
    assert.equal(new Set(parts.flat()).size, list.length);
  }
  assert.equal(shardOf(list, ''), list);
  assert.throws(() => shardOf(list, '0/3'), /越界/);
  assert.throws(() => shardOf(list, '4/3'), /越界/);
  assert.throws(() => shardOf(list, 'a/b'), /格式/);
});

test('::error 注解：转义 % 换行，title 里转 : 与 ,', () => {
  assert.equal(escapeData('a%b\nc\r'), 'a%25b%0Ac%0D');
  assert.equal(escapeProp('x: y, z'), 'x%3A y%2C z');
  assert.equal(annotation('无头回归 smoke', '第一行\n第二行'), '::error title=无头回归 smoke::第一行%0A第二行');
});

test('firstReason：优先 ✗ 行，其次异常行，再退回退出码 / 信号；超长截断', () => {
  assert.equal(firstReason('  ✓ a\n  ✗ 画面变黑 — mean=3\n  ✗ 第二条'), '画面变黑 — mean=3');
  assert.equal(firstReason('', 'TimeoutError: waited 120000ms'), 'TimeoutError: waited 120000ms');
  assert.equal(firstReason('', '', 1, null), 'exit=1');
  assert.match(firstReason('', '', null, 'SIGTERM'), /SIGTERM/);
  assert.equal(firstReason('✗ ' + 'x'.repeat(400)).length, 198);
});

test('汇总表：中文表头、三种结果、表格转义', () => {
  const md = summaryMarkdown([
    { name: 'smoke', ok: true, secs: 12.34 },
    { name: 'pageerror', ok: true, flaky: true, secs: 70 },
    { name: 'a|b', ok: false, secs: 1, reason: '红了 | 原因' },
  ], { title: 'CI' });
  assert.match(md, /^### CI：❌ 通过 1 · 偶发 1 · 失败 1（共 3 道）/);
  assert.match(md, /\| 门 \| 结果 \| 耗时 \|/);
  assert.match(md, /\| smoke \| ✅ 通过 \| 12\.3s \|/);
  assert.match(md, /\| pageerror \| ⚠️ 偶发（重跑通过） \| 70\.0s \|/);
  assert.match(md, /\| a\\\|b \| ❌ 失败：红了 \\\| 原因 \| 1\.0s \|/);
  assert.match(summaryMarkdown([{ name: 'x', ok: true, secs: 0 }]), /✅/);
});

test('ci.yml：推送即跑 logic 浏览器门（分片与 matrix 一致），pixel 门只能手动触发', () => {
  const y = read('.github/workflows/ci.yml');
  assert.match(y, /^on:\n  push:/m, '应在推送到任意分支时触发');
  assert.match(y, /--tag=logic --kind=browser --shard=\$\{\{ matrix\.shard \}\}\/\$\{\{ env\.SHARDS \}\}/);
  const shards = +(/SHARDS: '?(\d+)'?/.exec(y) || [])[1];
  const matrix = (/shard: \[([\d, ]+)\]/.exec(y) || [])[1];
  assert.ok(shards >= 1, 'SHARDS 未定义');
  assert.deepEqual(matrix.split(',').map(Number), Array.from({ length: shards }, (_, i) => i + 1));
  const pixelJob = y.slice(y.indexOf('browser-pixel:'));
  assert.match(pixelJob, /workflow_dispatch/, 'pixel 门 job 应只由手动触发');
  assert.match(pixelJob, /--tag=pixel/);
  assert.match(y, /--kind=node/, 'node 门应经 verify-all 跑以获得注解与汇总');
  assert.match(y, /HARK_TIMEOUT_SCALE/);
});

test('ci.yml：标签事件与常规 PR 验证、其它标签事件互不取消', () => {
  const y = read('.github/workflows/ci.yml');
  const group = /^  group: (.+)$/m.exec(y)?.[1];
  assert.ok(group, '缺少 concurrency group');
  assert.match(y, /cancel-in-progress: true/);
  // 只求值工作流实际使用的 GitHub 表达式子集，不另写一份分组逻辑。
  const key = ({ action = 'synchronize', label = '', number = 42, ref = 'refs/pull/42/merge' } = {}) => {
    const github = { workflow: 'CI', ref, event: { action, label: { name: label }, pull_request: { number } } };
    const format = (s, ...args) => s.replace(/\{(\d+)\}/g, (_, n) => args[+n]);
    return group.replace(/\$\{\{\s*(.*?)\s*\}\}/g, (_, expr) => runInNewContext(expr, { github, format }));
  };
  const checks = key(), pixel = key({ action: 'labeled', label: 'browser-gates' });
  const other = key({ action: 'labeled', label: 'documentation' });
  assert.equal(key({ action: 'opened' }), checks, '同 PR 的常规事件应合并');
  assert.notEqual(key({ number: 43 }), checks, '不同 PR 应分组');
  assert.notEqual(pixel, checks, `标签事件会取消常规验证：${pixel}`);
  assert.notEqual(other, checks, `无关标签会取消常规验证：${other}`);
  assert.notEqual(other, pixel, `无关标签会取消 pixel 验证：${other}`);
  assert.equal(key({ action: 'labeled', label: 'browser-gates' }), pixel, '同标签的重复事件应合并');
});

/* ⑥ 2026-12-02：CI #144 的 logic 浏览器门 40 条红里有 30 条是 "Timeout NNNNNms exceeded"，
   而报出的 NNNNN 正是源码里的裸数字 —— 51 道 logic 浏览器门有 44 道从没接 HARK_TIMEOUT_SCALE，
   SwiftShader 开园 160~380s，120s/180s 的裸上限必然先到。scaleMs 只放大等待上限、判据不动；
   短于 25s 的 timeout 多是"多久内必须响应"的判据本身，故不纳入（也不许 codemod 去放宽它们）。 */
test('logic 浏览器门：≥25s 的等待上限一律走 scaleMs（HARK_TIMEOUT_SCALE），不许裸数字', () => {
  const RAW = [/timeout\s*:\s*(\d{5,})(?!\d)/g, /setDefaultTimeout\(\s*(\d{4,})\s*\)/g, /Date\.now\(\)\s*\+\s*(\d{5,})(?!\d)/g,
               /Date\.now\(\)\s*-\s*\w+\s*<\s*(\d{5,})(?!\d)/g];
  const bad = [];
  for (const [p, t] of Object.entries(GATE_TAGS)) {
    if (t.tag !== 'logic' || !t.browser) continue;
    const src = read(p);
    for (const re of RAW) for (const m of src.matchAll(re)) {
      if (re.source.startsWith('setDefault') || +m[1] >= 25000) bad.push(`${p}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, [], '裸等待上限（改成 scaleMs(N)）');
});
