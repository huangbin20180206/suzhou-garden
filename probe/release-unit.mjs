// @guards: tools/release.mjs, .github/workflows/release.yml, CHANGELOG.md, package.json
// 发版脚本 tools/release.mjs 的纯函数单测 + release.yml 结构不变量（2026-11-29 · polish5 第 3 项）。纯 node，<0.3s。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { changelogSection, checkRelease, parseArgs, SEMVER } from '../tools/release.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

const CL = `# 更新日志

## [1.2.0] - 2026-11-29

### 新增
- 自测页

## [1.1.0] - 2026-11-29

- 旧

## [1.0.0] - 基线
`;
const ok = { version: '1.2.0', pkg: { version: '1.2.0' }, lock: { version: '1.2.0', packages: { '': { version: '1.2.0' } } },
             changelog: CL, dirty: '', tags: ['v1.1.0'] };

test('changelogSection：取到下一个 ## 为止，不含标题；版本号里的点按字面匹配', () => {
  assert.equal(changelogSection(CL, '1.2.0'), '### 新增\n- 自测页');
  assert.equal(changelogSection(CL, '1.1.0'), '- 旧');
  assert.equal(changelogSection(CL, '1.0.0'), '');
  assert.equal(changelogSection(CL, '1.3.0'), null);
  assert.equal(changelogSection(CL.replace('[1.2.0]', '[1x2y0]'), '1.2.0'), null);
  assert.equal(changelogSection(CL.replace(/\n/g, '\r\n'), '1.1.0'), '- 旧');
});

test('checkRelease：全部满足 ⇒ 无问题', () => {
  assert.deepEqual(checkRelease(ok), []);
});

test('checkRelease：逐条负例各自报出', () => {
  const p = (o) => checkRelease({ ...ok, ...o }).join('\n');
  assert.match(p({ version: '1.2' }), /不是 x\.y\.z/);
  assert.match(p({ version: '1.3.0', pkg: { version: '1.3.0' }, lock: { version: '1.3.0' } }), /没有 "## \[1\.3\.0\]"/);
  assert.match(p({ version: '1.0.0', pkg: { version: '1.0.0' }, lock: { version: '1.0.0' } }), /段是空的/);
  assert.match(p({ pkg: { version: '1.1.0' } }), /package\.json 版本 1\.1\.0/);
  assert.match(p({ lock: { version: '1.1.0' } }), /package-lock\.json 版本 1\.1\.0/);
  assert.match(p({ lock: { version: '1.2.0', packages: { '': { version: '1.1.0' } } } }), /packages\[""\]/);
  assert.match(p({ dirty: ' M src/a.js\n?? x.txt\n' }), /工作区不干净[\s\S]*src\/a\.js/);
  assert.match(p({ tags: ['v1.2.0'] }), /tag v1\.2\.0 已存在/);
});

test('parseArgs：版本可带 v；未知参数报错', () => {
  assert.deepEqual(parseArgs([]), { version: null, dryRun: false, notes: false });
  assert.deepEqual(parseArgs(['v1.2.0', '--dry-run']), { version: '1.2.0', dryRun: true, notes: false });
  assert.deepEqual(parseArgs(['--notes', '1.2.0']), { version: '1.2.0', dryRun: false, notes: true });
  assert.throws(() => parseArgs(['--push']), /不认识/);
  assert.ok(SEMVER.test('10.0.12') && !SEMVER.test('1.2.0-rc1'));
});

test('仓库现状：package.json 版本在 CHANGELOG 里有非空段，lock 一致', () => {
  const pkg = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'));
  const r = checkRelease({ version: pkg.version, pkg, lock, changelog: read('CHANGELOG.md'), dirty: '', tags: [] });
  assert.deepEqual(r, []);
});

test('release.yml：v* tag 与手动触发；node 门 → build:prod → Pages → gh release，说明取 CHANGELOG', () => {
  const y = read('.github/workflows/release.yml').split('\n').filter(l => !/^\s*#/.test(l)).join('\n');   // 只看步骤，不看头注释
  assert.match(y, /tags:\s*\n\s*- 'v\*'/);
  assert.match(y, /workflow_dispatch:/);
  assert.match(y, /pages: write/);
  assert.match(y, /id-token: write/);
  const order = ['verify-all.mjs --kind=node', 'npm run build:prod', 'actions/upload-pages-artifact', 'actions/deploy-pages', 'gh release create'];
  let at = -1;
  for (const k of order){ const i = y.indexOf(k); assert.ok(i > at, `${k} 缺失或顺序不对`); at = i; }
  assert.match(y, /tools\/release\.mjs --notes/);
  assert.match(y, /path: dist/);
});
