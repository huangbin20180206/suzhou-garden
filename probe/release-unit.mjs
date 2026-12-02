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

test('release.yml：v* tag 与手动触发；build:prod → Pages → gh release，说明取 CHANGELOG', () => {
  const y = read('.github/workflows/release.yml').split('\n').filter(l => !/^\s*#/.test(l)).join('\n');   // 只看步骤，不看头注释
  assert.match(y, /tags:\s*\["v\*\.\*\.\*"\]|tags:\s*\n\s*- ['"]v\*\.\*\.\*['"]/);
  assert.match(y, /workflow_dispatch:/);
  assert.match(y, /pages: write/);
  assert.match(y, /id-token: write/);
  const order = ['actions/upload-pages-artifact', 'actions/deploy-pages'];
  assert.match(y, /npm run build:prod|GARDEN_BASE=\/ node tools\/build-prod\.mjs/);
  let at = y.search(/npm run build:prod|GARDEN_BASE=\/ node tools\/build-prod\.mjs/);
  assert.ok(at >= 0, '缺少构建步骤');
  for (const k of order){ const i = y.indexOf(k); assert.ok(i > at, `${k} 缺失或顺序不对`); at = i; }
  assert.match(y, /tools\/release\.mjs --notes/);
  assert.match(y, /softprops\/action-gh-release|gh release create/);
  assert.match(y, /path: dist/);
});

test('release.yml：动态值只经 env 进入 shell，tag 格式先于版本比较和输出验证', () => {
  const y = read('.github/workflows/release.yml');
  const scripts = [...y.matchAll(/^        run: \|\n((?:          [^\n]*(?:\n|$)|\s*\n)*)/gm)].map(m => m[1]);
  assert.ok(scripts.length >= 4, '应提取全部多行 shell 步骤');
  for (const script of scripts) assert.doesNotMatch(script, /\$\{\{/, 'shell 中的动态值必须通过 env 传入');
  assert.match(y, /TAG_INPUT: \$\{\{ inputs\.tag \}\}/);
  assert.match(y, /TAG: \$\{\{ steps\.meta\.outputs\.tag \}\}/);
  assert.match(y, /VERSION: \$\{\{ steps\.meta\.outputs\.version \}\}/);
  assert.match(y, /PAGE_URL: \$\{\{ steps\.deployment\.outputs\.page_url \}\}/);
  const meta = scripts.find(s => s.includes('GITHUB_OUTPUT'));
  assert.ok(meta, '缺少版本解析步骤');
  assert.match(meta, /TAG="\$TAG_INPUT"/);
  const guard = meta.indexOf('[[ "$TAG" =~ ^v[0-9]+\\.[0-9]+\\.[0-9]+$ ]]');
  assert.ok(guard >= 0 && guard < meta.indexOf('"$TAG" != "v$VER"'), 'tag 应先按精确格式校验');
  assert.ok(guard < meta.indexOf('GITHUB_OUTPUT'), '校验应在输出元数据之前');
  assert.match(y, /zip -qr "\.\.\/suzhou-garden-\$TAG-dist\.zip"/);
  assert.match(y, /--notes "\$VERSION"/);
});

test('CI 与 release 的纯 Node verify 门强制 strict，FLAKY 重跑不可误绿', () => {
  const ci = read('.github/workflows/ci.yml');
  const rel = read('.github/workflows/release.yml');
  for (const [file, y] of [['.github/workflows/ci.yml', ci], ['.github/workflows/release.yml', rel]]){
    const globalEnv = y.match(/^env:\s*\n((?:  [^\n]*\n)+)/m)?.[1];
    assert.ok(globalEnv, `${file}: 缺少 workflow-level env`);
    assert.match(globalEnv, /^  VERIFY_STRICT:\s*['"]?1['"]?$/m, `${file}: 所有 verify job 必须设置 VERIFY_STRICT=1`);
  }
  // CI 必须包含构建/验证门禁；release 至少执行构建前验证/构建门禁并受 VERIFY_STRICT 约束。
  assert.match(ci, /npm run (unit:coverage|test:visual|smoke:dist|build|pixel:audit:dist)|node probe\/(check|selftest-browser|intro-guard)\.mjs/);
  assert.match(rel, /npm run build:prod|npm run unit:coverage|npm run test:visual/);
});

/* 2026-12-02：bc61d21 让 release.yml 引用了 `npm run test:visual`、probe/selftest-browser.mjs、
   probe/production-pwa-guard.mjs —— 三个都不存在，而上面的结构断言只看「写没写」，于是全绿。
   这里补「真的存在」：两个工作流里 `npm run X` 的 X 必须在 package.json scripts，
   `node <路径>.mjs|.js` 的文件必须在仓库里。 */
test('ci.yml / release.yml 引用的 npm 脚本与 node 文件都真实存在', () => {
  const pkg = JSON.parse(read('package.json'));
  const bad = [];
  for (const file of ['.github/workflows/ci.yml', '.github/workflows/release.yml']){
    const y = read(file).split('\n').filter(l => !/^\s*#/.test(l)).join('\n');
    for (const m of y.matchAll(/npm run (?:-s )?([\w:.-]+)/g)) if (!pkg.scripts[m[1]]) bad.push(`${file}: npm run ${m[1]}`);
    for (const m of y.matchAll(/\bnode ((?:probe|tools)\/[\w./-]+\.m?js)\b/g)) if (!fs.existsSync(new URL(m[1], root))) bad.push(`${file}: node ${m[1]}`);
  }
  assert.deepEqual(bad, []);
});
