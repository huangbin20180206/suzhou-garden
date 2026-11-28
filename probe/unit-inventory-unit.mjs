// @guards: package.json, probe/verify-all.mjs
// 日常 unit 清单必须覆盖每个正式单元文件，新增测试漏登记时直接报红。
// 2026-11-28（polish3）分组收口：`npm run unit` = unit:core → unit:light → unit:actor 三组串行。
//   · core  ：环境/交互/服务器/运行边界/重播等主体单测（一条 node --test）
//   · light ：许可（art-license）、合批规划（batch-plan）、语法识别（codeonly）、选门映射、
//             清单自检、模块搬家不变量等轻量单测（一条 node --test）
//   · actor ：人物 loader 组（必须带 --import ./probe/_actor-sim/register.mjs，且只放这组）
// 判据：磁盘上每个正式单元文件恰好登记在一组；组名不重不漏；unit 只串这三组；
//       用了 node:test 却没按单元命名的文件（会被清单漏看）直接报红；
//       除 loader 组外，每个正式单元也必须进 verify-all 的 SUITES（否则 npm run verify 看不见它）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const scripts = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8')).scripts;
const isUnit = name => name === 'unit-pure.mjs' || name.endsWith('-unit.mjs');
const probeDir = fs.readdirSync(new URL('probe/', root));
const disk = probeDir.filter(isUnit).map(name => 'probe/' + name).sort();
const GROUPS = ['unit:core', 'unit:light', 'unit:actor'];
const filesOf = (s) => [...String(s || '').matchAll(/probe\/[\w-]+\.mjs/g)].map(m => m[0]).filter(p => isUnit(p.slice(6)));
const byGroup = Object.fromEntries(GROUPS.map(g => [g, filesOf(scripts[g])]));
const declared = GROUPS.flatMap(g => byGroup[g]);
const LIGHT_REQUIRED = ['probe/art-license-unit.mjs', 'probe/batch-plan-unit.mjs', 'probe/codeonly-unit.mjs', 'probe/unit-inventory-unit.mjs'];
const LOADER = '--import ./probe/_actor-sim/register.mjs';

test('unit 只串联三组，顺序固定', () => {
  const parts = scripts.unit.split('&&').map(p => p.trim());
  assert.deepEqual(parts, GROUPS.map(g => 'npm run -s ' + g));
  for (const g of GROUPS) assert.ok(scripts[g] && /node\b.*--test/.test(scripts[g]), g + ' 应是一条 node --test');
});

test('npm run unit 显式登记磁盘上所有正式单元文件', () => {
  assert.deepEqual(disk.filter(p => !declared.includes(p)), [], '缺失单元入口');
});

test('日常单元清单没有重复（跨组也不行）或已删除文件', () => {
  assert.equal(new Set(declared).size, declared.length, '重复登记会重复运行');
  assert.deepEqual(declared.filter(p => !disk.includes(p)), [], '登记文件应存在');
});

test('轻量组收口：许可 / 合批规划 / 语法识别 / 清单自检都在 light', () => {
  for (const f of LIGHT_REQUIRED) assert.ok(byGroup['unit:light'].includes(f), f + ' 应在 unit:light');
  assert.ok(!scripts['unit:light'].includes('--import'), 'light 组不得挂 loader');
  assert.ok(!scripts['unit:core'].includes('--import'), 'core 组不得挂 loader');
});

test('人物仿真测试继续使用独立 loader，避免污染其它单元', () => {
  const actor = scripts['unit:actor'];
  assert.ok(actor.includes(LOADER), '人物测试需要项目 loader');
  assert.deepEqual(byGroup['unit:actor'].sort(), ['probe/actor-shape-unit.mjs', 'probe/actor-tick-unit.mjs']);
  for (const g of ['unit:core', 'unit:light'])
    assert.ok(!byGroup[g].some(p => /probe\/actor-(tick|shape)-unit\.mjs/.test(p)), g + ' 不得混入 loader 组测试');
});

test('用了 node:test 的探针必须按单元命名（否则清单看不见）', () => {
  const stray = probeDir.filter(n => n.endsWith('.mjs') && !isUnit(n))
    .filter(n => /from\s+['"]node:test['"]/.test(fs.readFileSync(new URL('probe/' + n, root), 'utf8')));
  assert.deepEqual(stray, []);
});

test('除 loader 组外，每个正式单元都进 verify-all 的 SUITES', () => {
  const va = fs.readFileSync(new URL('probe/verify-all.mjs', root), 'utf8');
  const m = va.match(/const\s+SUITES\s*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(m, '解析不到 SUITES');
  const suites = new Set([...m[1].matchAll(/'(probe\/[^']+)'/g)].map(x => x[1]));
  const need = declared.filter(p => !byGroup['unit:actor'].includes(p));
  assert.deepEqual(need.filter(p => !suites.has(p)), [], '缺 verify-all 登记');
});
