// @guards: probe/_gate-tags.mjs, probe/_ci-report.mjs, probe/_quarantine.mjs, probe/verify-all.mjs, .github/workflows/ci.yml
// 门分类标签 + CI 结果呈现的单测（2026-11-29 · polish5 第 2 项）。纯 node，<0.3s。
//   ① SUITES 每道门恰有一条 logic/pixel 标签，标签表没有 SUITES 之外的门；
//   ② browser 位与源码一致（起 Chromium 的门不许标成纯 node，反之亦然）；纯 node 门一律 logic；
//   ③ 分片：并集 = 全集、两两不交、格式错误响亮报错；
//   ④ ::error 注解与 $GITHUB_STEP_SUMMARY 表格的格式与转义；
//   ⑤ ci.yml（2026-12-17 起）：push/PR 只跑可信托管 node-gates；logic 浏览器门只在 schedule / 手动 browsers
//      时跑且**没有 continue-on-error**（红就是红）；已知红走 _quarantine.mjs 显式隔离清单（带到期日，仅 logic 浏览器门）；
//      pixel 门只在手动/标签里出现；分片数与 matrix 一致；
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

const jobBlock = (y, id) => {
  const a = y.indexOf('\n  ' + id + ':\n');
  assert.ok(a >= 0, `ci.yml 缺 job ${id}`);
  const rest = y.slice(a + 1);
  const next = rest.slice(1).search(/\n  [a-z][a-z0-9-]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
};
const uncommented = (s) => s.split('\n').filter(l => !/^\s*#/.test(l)).join('\n');

test('ci.yml：push/PR 只跑可信托管；logic 浏览器门只在夜间/手动跑且不吞红；pixel 门只能手动触发', () => {
  const y = read('.github/workflows/ci.yml');
  const yc = uncommented(y);
  assert.match(yc, /^on:\n  push:/m, '应在推送到任意分支时触发');
  assert.match(yc, /^  schedule:\n    - cron: '30 18 \* \* \*'/m, 'logic 浏览器门应有夜间定时触发');
  const logicJob = jobBlock(yc, 'browser-logic');
  const logicHead = logicJob.slice(0, logicJob.indexOf('steps:'));
  assert.match(logicHead, /github\.event_name == 'schedule'/, 'logic 门只在定时任务里跑，不再挂 push/PR');
  assert.match(logicHead, /github\.event_name == 'workflow_dispatch' && inputs\.browsers/, '手动须显式勾选 browsers');
  assert.doesNotMatch(logicJob, /continue-on-error/, 'logic 门不许再整组吞红——已知红走 _quarantine.mjs 显式清单');
  assert.doesNotMatch(uncommented(yc).slice(0, yc.indexOf('browser-logic:')), /continue-on-error/, '其它 job 也不许 continue-on-error');
  assert.match(logicJob, /run: node probe\/verify-all\.mjs --tag=logic --kind=browser --shard=\$\{\{ matrix\.shard \}\}\/\$\{\{ env\.SHARDS \}\}/);
  const shards = +(/SHARDS: '?(\d+)'?/.exec(y) || [])[1];
  const matrix = (/shard: \[([\d, ]+)\]/.exec(logicJob) || [])[1];
  assert.ok(shards >= 1, 'SHARDS 未定义');
  assert.deepEqual(matrix.split(',').map(Number), Array.from({ length: shards }, (_, i) => i + 1));
  assert.equal((logicJob.match(/shard: \[/g) || []).length, 1);
  const pixelJob = jobBlock(yc, 'browser-pixel');
  assert.match(pixelJob, /workflow_dispatch/, 'pixel 门 job 应只由手动触发');
  assert.match(pixelJob, /--tag=pixel/);
  assert.match(yc, /--kind=node/, 'node 门应经 verify-all 跑以获得注解与汇总');
  assert.match(yc, /HARK_TIMEOUT_SCALE/);
  assert.match(y, /^  VERIFY_STRICT: '1'$/m, 'VERIFY_STRICT 必须保留');
});

test('隔离清单：只收 logic 浏览器门、条目齐全（owner/到期日/证据/reason）、到期自动失效', async () => {
  const { QUARANTINE, quarantineState, findQuarantine, quarantineActive } = await import('./_quarantine.mjs');
  const { GATE_TAGS, gateMatches } = await import('./_gate-tags.mjs');
  assert.ok(QUARANTINE.length < suites.length / 2, '隔离清单不应吞掉半个门禁');
  if (QUARANTINE.length === 0){
    const status = read('docs/STATUS.md');
    assert.match(status, /当前隔离清单为空/);
    assert.match(status, /14 条均在 2026-12-18 真 GPU 全量中通过/);
  }
  const seen = new Set();
  for (const q of QUARANTINE){
    assert.ok(!seen.has(q.rel), `隔离清单重复：${q.rel}`); seen.add(q.rel);
    assert.ok(Array.isArray(suites) && suites.includes(q.rel), `${q.rel} 不在 SUITES 里`);
    assert.ok(gateMatches(q.rel, { tag: 'logic', kind: 'browser' }), `${q.rel} 不是 logic 浏览器门——纯 node / pixel 门不许隔离`);
    assert.ok(GATE_TAGS[q.rel] && GATE_TAGS[q.rel].browser === true);
    assert.ok(q.owner && q.expires, `${q.rel} 缺 owner/expires`);
    assert.match(q.expires, /^\d{4}-\d{2}-\d{2}$/, `${q.rel} expires 格式`);
    assert.ok(q.reason && q.reason.length > 8 && q.reason.length < 200, `${q.rel} reason`);
    assert.ok(q.shard >= 1 && q.shard <= 6 && Number.isInteger(q.run), `${q.rel} 缺 shard/run 证据`);
    assert.equal(quarantineState(q, Date.parse(q.expires + 'T00:00:00Z') - 1), 'active', `${q.rel} 到期前应有效`);
    assert.equal(quarantineState(q, Date.parse(q.expires + 'T00:00:00Z')), 'expired', `${q.rel} 到期日 UTC 00:00 起应失效`);
  }
  const sample = QUARANTINE[0];
  assert.equal(findQuarantine('probe/not-in-list.mjs', Date.parse('2026-12-17T00:00:00Z')), null);
  if (sample){
    assert.equal(quarantineActive(sample.rel, Date.parse('2026-12-17T00:00:00Z')), true);
    assert.equal(quarantineActive(sample.rel, Date.parse('2030-01-01T00:00:00Z')), false, '过期后不得再豁免');
  } else {
    assert.equal(quarantineActive('probe/runtime-edge-guard.mjs', Date.parse('2026-12-17T00:00:00Z')), false, '清空清单后任何门都不得继续豁免');
  }
  const fixture = { rel: 'fixture', expires: '2027-01-31' };
  assert.equal(quarantineState(fixture, Date.parse(fixture.expires + 'T00:00:00Z') - 1), 'active');
  assert.equal(quarantineState(fixture, Date.parse(fixture.expires + 'T00:00:00Z')), 'expired');
  assert.throws(() => quarantineState({ rel: 'x', expires: '2027-13-99' }), /expires 非法/);
  // verify-all 真的接线了：只在失败分支、且「隔离≠通过」
  const va = read('probe/verify-all.mjs');
  assert.match(va, /import \{ findQuarantine \} from '\.\/_quarantine\.mjs'/);
  assert.match(va, /if \(!ok && qActive\) quarantined\.push/);
  assert.match(va, /quarantined: qActive/);
  assert.doesNotMatch(va, /say\('\[verify-all\] ALL GATES PASS ✓'\);/, '有隔离项时不得打印无条件的 ALL GATES PASS');
  assert.match(va, /quarantined\.length \? '\[verify-all\] ✅ 可信托管全过/, '有隔离项时只许说"可信托管全过"');
});

test('隔离项呈现：汇总表单列「⏸ 隔离」，不计失败、不算通过；::warning 注解', async () => {
  const { summaryMarkdown, annotation } = await import('./_ci-report.mjs');
  const md = summaryMarkdown([
    { name: 'smoke', ok: true, secs: 12 },
    { name: 'macaw-guard', ok: false, quarantined: true, secs: 30, reason: '采样不足' },
  ], { title: 'logic 分片 4/6' });
  assert.match(md, /^### logic 分片 4\/6：⚠️ 通过 1 · 偶发 0 · 失败 0 · 隔离 1（共 2 道）/);
  assert.match(md, /\| macaw-guard \| ⏸ 隔离（已知红，不计失败）：采样不足 \| 30\.0s \|/);
  assert.doesNotMatch(md, /❌/);
  // 同一行若 quarantined=false 仍按真红呈现
  const red = summaryMarkdown([{ name: 'x', ok: false, secs: 1, reason: 'r' }], { title: 'T' });
  assert.match(red, /^### T：❌ 通过 0 · 偶发 0 · 失败 1（共 1 道）/);
  assert.equal(annotation('macaw-guard', '已知红', 'warning'), '::warning title=macaw-guard::已知红');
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
